import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { CheckCircle2, Download, FileSpreadsheet, FileUp, TriangleAlert } from "lucide-react";
import { useApp } from "@/context/AppData";
import type { Policial } from "@/lib/types";
import { Botao, Cabecalho, Cartao, Selecao, Selo, Vazio, cx } from "@/components/ui";
import { backend } from "@/lib/backend";
import { encontrarPosto, ordenarEfetivo } from "@/lib/hierarquia";
import { cpfValido, fmtCPF, normalizar, soDigitos, toISO } from "@/lib/format";
import { baixar } from "@/lib/imagem";

type Campo = keyof Policial | "posto" | "setor" | "ignorar";
const CAMPOS: { k: Campo; rotulo: string; sinonimos: string[]; obrig?: boolean }[] = [
  { k: "posto", rotulo: "Posto/Graduação", sinonimos: ["POSTO", "GRAD", "POSTO/GRAD", "POSTO GRADUACAO", "PG"], obrig: true },
  { k: "nome_completo", rotulo: "Nome completo", sinonimos: ["NOME", "NOME COMPLETO"], obrig: true },
  { k: "nome_guerra", rotulo: "Nome de guerra", sinonimos: ["GUERRA", "NOME DE GUERRA", "NOME GUERRA"] },
  { k: "matricula", rotulo: "Matrícula", sinonimos: ["MATRICULA", "MAT", "MAT."], obrig: true },
  { k: "cpf", rotulo: "CPF", sinonimos: ["CPF"], obrig: true },
  { k: "rg", rotulo: "RG", sinonimos: ["RG", "IDENTIDADE"] },
  { k: "data_nascimento", rotulo: "Data de nascimento", sinonimos: ["NASCIMENTO", "DATA NASCIMENTO", "DT NASC", "NASC"] },
  { k: "data_admissao", rotulo: "Data de admissão", sinonimos: ["ADMISSAO", "DATA ADMISSAO", "INCLUSAO", "DATA INCLUSAO", "DT ADM"] },
  { k: "telefone", rotulo: "Telefone", sinonimos: ["TELEFONE", "CELULAR", "WHATSAPP", "FONE"] },
  { k: "email", rotulo: "E-mail", sinonimos: ["EMAIL", "E-MAIL"] },
  { k: "tipo_sanguineo", rotulo: "Tipo sanguíneo", sinonimos: ["TIPO SANGUINEO", "SANGUE", "FATOR RH", "TS"] },
  { k: "setor", rotulo: "Setor/Lotação", sinonimos: ["SETOR", "LOTACAO", "PELOTAO", "LOCAL"] },
  { k: "logradouro", rotulo: "Endereço", sinonimos: ["ENDERECO", "LOGRADOURO", "RUA"] },
  { k: "bairro", rotulo: "Bairro", sinonimos: ["BAIRRO"] },
  { k: "cidade", rotulo: "Cidade", sinonimos: ["CIDADE", "MUNICIPIO"] },
  { k: "cnh_numero", rotulo: "CNH nº", sinonimos: ["CNH", "REGISTRO CNH", "N CNH"] },
  { k: "cnh_categoria", rotulo: "Categoria CNH", sinonimos: ["CATEGORIA", "CAT CNH", "CATEGORIA CNH"] },
  { k: "cnh_validade", rotulo: "Validade CNH", sinonimos: ["VALIDADE CNH", "VALIDADE", "VENC CNH"] },
];

function dataPlanilha(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return toISO(v);
  if (typeof v === "number") { const d = XLSX.SSF.parse_date_code(v); return d ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : null; }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? (Number(m[3]) > 40 ? "19" : "20") + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export default function Importacao() {
  const { postos_graduacoes, setores, efetivo, recarregar, toast, mp } = useApp();
  const [linhas, setLinhas] = useState<Record<string, unknown>[]>([]);
  const [colunas, setColunas] = useState<string[]>([]);
  const [mapa, setMapa] = useState<Record<string, Campo>>({});
  const [arquivo, setArquivo] = useState("");
  const [importando, setImportando] = useState(false);

  const ler = async (f?: File) => {
    if (!f) return;
    const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const dados = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "", raw: true });
    const cols = Object.keys(dados[0] ?? {});
    const auto: Record<string, Campo> = {};
    cols.forEach((c) => {
      const n = normalizar(c).replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
      const achou = CAMPOS.find((x) => x.sinonimos.some((s) => n === s || n.replace(/ /g, "") === s.replace(/[ ./-]/g, "")))
        ?? CAMPOS.find((x) => x.sinonimos.some((s) => s.length > 3 && n.includes(s)));
      auto[c] = achou && !Object.values(auto).includes(achou.k) ? achou.k : "ignorar";
    });
    setArquivo(f.name); setLinhas(dados); setColunas(cols); setMapa(auto);
  };

  const convertidos = useMemo(() => linhas.map((l) => {
    const p: Partial<Policial> & { _erros: string[]; _postoTexto?: string } = { _erros: [], situacao_cadastro: "aprovado", origem: "importacao", status_funcional: "Ativo", recebe_cet: false, recebe_substituicao: false };
    for (const [col, campo] of Object.entries(mapa)) {
      const v = l[col];
      if (campo === "ignorar" || v === "" || v === undefined) continue;
      if (campo === "posto") { p._postoTexto = String(v); p.posto_id = encontrarPosto(String(v), postos_graduacoes)?.id ?? null; }
      else if (campo === "setor") p.setor_id = setores.find((s) => normalizar(s.nome) === normalizar(String(v)))?.id ?? null;
      else if (campo.startsWith("data_") || campo === "cnh_validade") (p as Record<string, unknown>)[campo] = dataPlanilha(v);
      else if (campo === "cpf") p.cpf = soDigitos(String(v)).padStart(11, "0");
      else if (campo === "nome_completo" || campo === "nome_guerra") (p as Record<string, unknown>)[campo] = String(v).trim().toUpperCase();
      else if (campo === "cnh_categoria") p.cnh_categoria = String(v).trim().toUpperCase() as Policial["cnh_categoria"];
      else (p as Record<string, unknown>)[campo] = String(v).trim();
    }
    if (!p.nome_completo) p._erros.push("sem nome");
    if (!p.matricula) p._erros.push("sem matrícula");
    if (!p.cpf || !cpfValido(p.cpf)) p._erros.push("CPF inválido");
    if (!p.posto_id) p._erros.push(`posto não reconhecido${p._postoTexto ? ` (“${p._postoTexto}”)` : ""}`);
    if (p.cnh_categoria && !["A", "B", "AB", "C", "D", "E", "AC", "AD", "AE"].includes(p.cnh_categoria)) { p._erros.push("categoria CNH inválida"); }
    return p;
  }), [linhas, mapa, postos_graduacoes, setores]);

  const validos = convertidos.filter((p) => !p._erros.length) as (Policial & { _erros: string[] })[];
  const ordenados = useMemo(() => ordenarEfetivo(validos, postos_graduacoes), [validos, postos_graduacoes]);
  const existentes = new Set(efetivo.map((p) => p.matricula));

  const importar = async () => {
    setImportando(true);
    try {
      await backend.salvarVarios("policiais", ordenados.map(({ _erros, ...p }) => { void _erros; const { _postoTexto, ...r } = p as typeof p & { _postoTexto?: string }; void _postoTexto; return r; }));
      await recarregar("policiais");
      toast(`${ordenados.length} registro(s) importado(s) e ordenado(s) pela hierarquia PMBA.`);
      setLinhas([]); setColunas([]);
    } catch (e) { toast((e as Error).message, "erro"); } finally { setImportando(false); }
  };

  const modelo = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["POSTO/GRAD", "NOME COMPLETO", "NOME DE GUERRA", "MATRÍCULA", "CPF", "RG", "DATA NASCIMENTO", "DATA ADMISSÃO", "TELEFONE", "E-MAIL", "TIPO SANGUÍNEO", "SETOR", "CNH", "CATEGORIA CNH", "VALIDADE CNH"],
      ["1º SGT PM", "NOME DE EXEMPLO DA SILVA", "SILVA", "30000000", "000.000.000-00", "0000000-00", "15/03/1985", "01/02/2008", "(71) 90000-0000", "", "O+", "Sede", "", "", ""],
    ]);
    ws["!cols"] = Array(15).fill({ wch: 18 });
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Efetivo");
    baixar(new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })]), "Modelo_Importacao_Efetivo.xlsx");
  };

  return (
    <>
      <Cabecalho titulo="Importação em Massa" icone={<FileUp />} sub="Planilhas Excel/CSV existentes • mapeamento de colunas • organização automática pela hierarquia"
        acoes={<Botao variante="secundario" icone={<Download className="size-4" />} onClick={modelo}>Baixar modelo</Botao>} />
      {!linhas.length ? (
        <Cartao>
          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-caqui-200 bg-fundo px-6 py-14 text-center hover:border-caqui">
            <FileSpreadsheet className="size-12 text-caqui" />
            <span className="text-lg font-semibold text-storm-dark">Selecione a planilha do efetivo (.xlsx, .xls ou .csv)</span>
            <span className="max-w-lg text-sm text-caqui-claro">A primeira linha deve conter os títulos das colunas. Postos escritos de formas diferentes (“1 SGT”, “Sd 1ª Cl”, “Cabo”) são reconhecidos. Matrículas já existentes são atualizadas.</span>
            <input type="file" hidden accept=".xlsx,.xls,.csv" onChange={(e) => ler(e.target.files?.[0])} />
          </label>
        </Cartao>
      ) : (
        <div className="space-y-5">
          <Cartao titulo={`1. Mapeamento de colunas — ${arquivo}`} sub={`${linhas.length} linha(s) lidas • ajuste o campo de destino de cada coluna`}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {colunas.map((c) => (
                <label key={c} className="rounded-lg border border-caqui-100 p-2">
                  <span className="block truncate text-xs font-bold text-storm-dark" title={c}>{c}</span>
                  <span className="mb-1 block truncate text-[11px] text-caqui-claro">ex.: {String(linhas[0][c] instanceof Date ? (linhas[0][c] as Date).toLocaleDateString("pt-BR") : linhas[0][c] ?? "")}</span>
                  <Selecao value={mapa[c]} onChange={(e) => setMapa({ ...mapa, [c]: e.target.value as Campo })} className={cx("!py-1", mapa[c] !== "ignorar" && "!border-caqui")}>
                    <option value="ignorar">— ignorar —</option>
                    {CAMPOS.map((x) => <option key={x.k} value={x.k}>{x.rotulo}{x.obrig ? " *" : ""}</option>)}
                  </Selecao>
                </label>
              ))}
            </div>
          </Cartao>
          <Cartao titulo="2. Pré-visualização na ordem hierárquica" className="[&>div]:p-0"
            acoes={<>
              <Selo cor="bg-emerald-50 text-emerald-800 ring-emerald-200"><CheckCircle2 className="size-3" />{validos.length} válido(s)</Selo>
              {convertidos.length - validos.length > 0 && <Selo cor="bg-red-50 text-red-700 ring-red-200"><TriangleAlert className="size-3" />{convertidos.length - validos.length} com erro</Selo>}
              <Botao variante="secundario" onClick={() => { setLinhas([]); setColunas([]); }}>Cancelar</Botao>
              <Botao carregando={importando} disabled={!validos.length} onClick={importar}>Importar {validos.length} registro(s)</Botao>
            </>}>
            {!ordenados.length ? <Vazio icone={<TriangleAlert />} titulo="Nenhuma linha válida" texto="Confira o mapeamento das colunas obrigatórias (*)." /> : (
              <div className="max-h-[480px] overflow-auto">
                <table className="tabela">
                  <thead className="sticky top-0"><tr><th className="text-center">Nº</th><th>Posto</th><th>Nome</th><th>Matrícula</th><th>CPF</th><th>Admissão</th><th>Ação</th></tr></thead>
                  <tbody>{ordenados.map((p, i) => (
                    <tr key={i}><td className="text-center text-caqui-claro">{i + 1}</td><td className="font-semibold">{mp.get(p.posto_id ?? "")?.sigla}</td><td>{p.nome_completo}</td>
                      <td>{p.matricula}</td><td>{fmtCPF(p.cpf)}</td><td>{p.data_admissao ? p.data_admissao.split("-").reverse().join("/") : "—"}</td>
                      <td>{existentes.has(p.matricula) ? <Selo cor="bg-sky-50 text-sky-800 ring-sky-200">atualizar</Selo> : <Selo cor="bg-emerald-50 text-emerald-800 ring-emerald-200">novo</Selo>}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Cartao>
          {convertidos.some((p) => p._erros.length) && (
            <Cartao titulo="Linhas com erro (não serão importadas)">
              <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
                {convertidos.map((p, i) => p._erros.length ? <li key={i} className="text-red-800"><strong>Linha {i + 2}:</strong> {p.nome_completo ?? "—"} — {p._erros.join(", ")}</li> : null)}
              </ul>
            </Cartao>
          )}
        </div>
      )}
    </>
  );
}
