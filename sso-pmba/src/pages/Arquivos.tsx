import { useMemo, useRef, useState } from "react";
import { Archive, Download, FileSpreadsheet, FileText, FileType2, FolderOpen, Loader2, Search, Upload } from "lucide-react";
import { categoriaDoc, useApp } from "@/context/AppData";
import { backend } from "@/lib/backend";
import type { DocumentoEmitido, Eleicao, Elogio } from "@/lib/types";
import { Botao, Cabecalho, Campo, Cartao, Entrada, Selecao, Selo, Vazio, confirmar, cx } from "@/components/ui";
import { fmtDataHora, hojeISO, normalizar } from "@/lib/format";
import { baixar } from "@/lib/imagem";

const ICONE = { pdf: FileText, docx: FileType2, xlsx: FileSpreadsheet } as const;
const COR = { pdf: "text-red-700", docx: "text-sky-700", xlsx: "text-emerald-700" } as const;
const MIME: Record<string, string> = { pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };

const tamanho = (b?: number | null) => !b ? "—" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
const pastaZip = (c: string) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "_");

interface IndiceBackup {
  formato: "gpe-arquivos";
  versao: 1;
  gerado_em: string;
  unidade: string;
  documentos: (DocumentoEmitido & { categoria: string; arquivo_zip: string | null })[];
  eleicoes: Eleicao[];
  elogios: Elogio[];
}

export default function Arquivos() {
  const { documentos_emitidos, polMap, mp, opm, eleicoes, elogios, pode, toast, recarregar } = useApp();
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("");
  const [ano, setAno] = useState("");
  const [fmt, setFmt] = useState("");
  const [progresso, setProgresso] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const docs = useMemo(() => [...documentos_emitidos].sort((a, b) => b.emitido_em.localeCompare(a.emitido_em)), [documentos_emitidos]);
  const categorias = useMemo(() => {
    const m = new Map<string, number>();
    docs.forEach((d) => m.set(categoriaDoc(d.tipo), (m.get(categoriaDoc(d.tipo)) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [docs]);
  const anos = [...new Set(docs.map((d) => d.emitido_em.slice(0, 4)))].sort().reverse();
  const nomePol = (id: string | null) => { const p = id ? polMap.get(id) : null; return p ? `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_guerra || p.nome_completo}`.trim() : ""; };
  const filtrados = docs.filter((d) => (!cat || categoriaDoc(d.tipo) === cat) && (!ano || d.emitido_em.startsWith(ano)) && (!fmt || d.formato === fmt)
    && (!busca || normalizar(`${d.numero_controle} ${d.titulo} ${d.tipo} ${nomePol(d.policial_id)} ${d.arquivo_nome ?? ""}`).includes(normalizar(busca))));
  const comArquivo = docs.filter((d) => d.arquivo_path).length;

  const abrir = async (d: DocumentoEmitido) => {
    try { baixar(new Blob([await backend.baixarArquivo(d.arquivo_path!)], { type: MIME[d.formato] }), d.arquivo_nome ?? `${d.numero_controle.replace("/", "-")}.${d.formato}`); }
    catch (e) { toast((e as Error).message, "erro"); }
  };

  const backup = async () => {
    const lista = filtrados;
    if (!lista.length) return toast("Nada para incluir no backup.", "erro");
    setProgresso("Preparando backup…");
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const indice: IndiceBackup = { formato: "gpe-arquivos", versao: 1, gerado_em: new Date().toISOString(), unidade: opm?.sigla ?? opm?.nome_oficial ?? "",
        documentos: [], eleicoes, elogios };
      let falhas = 0;
      for (const [i, d] of lista.entries()) {
        setProgresso(`Juntando arquivos ${i + 1} de ${lista.length}…`);
        let arquivo_zip: string | null = null;
        if (d.arquivo_path) {
          try {
            arquivo_zip = `arquivos/${pastaZip(categoriaDoc(d.tipo))}/${d.arquivo_nome ?? `${d.numero_controle.replace("/", "-")}.${d.formato}`}`;
            zip.file(arquivo_zip, await backend.baixarArquivo(d.arquivo_path));
          } catch { arquivo_zip = null; falhas++; }
        }
        indice.documentos.push({ ...d, categoria: categoriaDoc(d.tipo), arquivo_zip });
      }
      zip.file("indice.json", JSON.stringify(indice, null, 2));
      setProgresso("Compactando…");
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      baixar(blob, `GPE_backup_arquivos_${(opm?.sigla ?? "unidade").replace(/\W+/g, "_")}_${hojeISO()}.zip`);
      toast(`Backup gerado: ${lista.length} documento(s)${falhas ? `, ${falhas} arquivo(s) não encontrado(s)` : ""}.`, falhas ? "info" : "ok");
    } catch (e) { toast((e as Error).message, "erro"); } finally { setProgresso(null); }
  };

  const restaurar = async (f: File) => {
    setProgresso("Lendo backup…");
    try {
      const { default: JSZip } = await import("jszip");
      const zip = await JSZip.loadAsync(f);
      const txt = await zip.file("indice.json")?.async("string");
      const ind = txt ? (JSON.parse(txt) as IndiceBackup) : null;
      if (!ind || ind.formato !== "gpe-arquivos") throw new Error("Este arquivo não é um backup do Arquivo do GPE.");
      if (!confirmar(`Restaurar ${ind.documentos.length} documento(s), ${ind.elogios?.length ?? 0} elogio(s) e ${ind.eleicoes?.length ?? 0} eleição(ões) do backup de ${fmtDataHora(ind.gerado_em)} (${ind.unidade})?\nO que já existe é mantido.`)) return;
      let novos = 0, arquivos = 0, falhas = 0;
      for (const [i, d] of ind.documentos.entries()) {
        setProgresso(`Restaurando ${i + 1} de ${ind.documentos.length}…`);
        try {
          let caminho: string | null = null;
          const z = d.arquivo_zip ? zip.file(d.arquivo_zip) : null;
          if (z) {
            const rel = d.arquivo_path ? d.arquivo_path.split("/").slice(1).join("/") : `restaurados/${d.arquivo_zip}`;
            caminho = await backend.enviarArquivo(rel, new Blob([await z.async("blob")], { type: MIME[d.formato] }));
            arquivos++;
          }
          const { categoria: _c, arquivo_zip: _z, id: _i, ...meta } = d;
          void _c; void _z; void _i;
          if (await backend.importarDocumento({ ...meta, arquivo_path: caminho })) novos++;
        } catch { falhas++; }
      }
      setProgresso("Restaurando elogios e eleições…");
      const elogiosAtuais = new Set(elogios.map((e) => e.id));
      for (const e of ind.elogios ?? []) {
        if (elogiosAtuais.has(e.id)) continue;
        try { const { opm_id: _o, created_at: _c, ...r } = e; void _o; void _c; await backend.salvarVarios("elogios", [r]); novos++; } catch { falhas++; }
      }
      const elAtuais = new Set(eleicoes.map((e) => `${e.periodo}|${e.mes ?? 0}|${e.ano}|${e.categoria}`));
      for (const e of ind.eleicoes ?? []) {
        if (elAtuais.has(`${e.periodo}|${e.mes ?? 0}|${e.ano}|${e.categoria}`)) continue;
        try {
          await backend.salvar("eleicoes", { periodo: e.periodo, mes: e.mes, ano: e.ano, categoria: e.categoria, modo: e.modo, status: e.status,
            candidatos: e.candidatos, vencedor_id: e.vencedor_id, justificativa: e.justificativa, fecha_em: e.fecha_em, encerrada_em: e.encerrada_em });
          novos++;
        } catch { falhas++; }
      }
      await recarregar("documentos_emitidos", "elogios", "eleicoes");
      toast(`Backup restaurado: ${novos} registro(s) novo(s), ${arquivos} arquivo(s)${falhas ? `, ${falhas} falha(s)` : ""}.`, falhas ? "info" : "ok");
    } catch (e) { toast((e as Error).message, "erro"); } finally { setProgresso(null); if (input.current) input.current.value = ""; }
  };

  return (
    <>
      <Cabecalho titulo="Arquivo de Documentos" icone={<Archive />} sub="Todos os documentos gerados pelo sistema • pesquisa por categoria • backup e restauração"
        acoes={<>
          <Botao variante="secundario" icone={<Download className="size-4" />} disabled={!!progresso} onClick={backup}>
            Backup {filtrados.length !== docs.length ? `(${filtrados.length} filtrados)` : "(.zip)"}</Botao>
          {pode("restaurar") && <>
            <input ref={input} type="file" accept=".zip" className="hidden" onChange={(e) => e.target.files?.[0] && restaurar(e.target.files[0])} />
            <Botao variante="escuro" icone={<Upload className="size-4" />} disabled={!!progresso} onClick={() => input.current?.click()}>Importar backup</Botao>
          </>}
        </>} />
      {progresso && <p className="mb-4 flex items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800"><Loader2 className="size-4 animate-spin" /> {progresso}</p>}

      <div className="mb-4 flex flex-wrap gap-2">
        <button onClick={() => setCat("")} className={cx("rounded-full px-3 py-1.5 text-sm font-semibold ring-1", !cat ? "bg-storm-dark text-white ring-storm-dark" : "bg-white text-storm-dark ring-caqui-200 hover:bg-caqui-50")}>
          Todas <span className="opacity-70">{docs.length}</span></button>
        {categorias.map(([c, n]) => (
          <button key={c} onClick={() => setCat(c === cat ? "" : c)} className={cx("rounded-full px-3 py-1.5 text-sm font-semibold ring-1", cat === c ? "bg-storm-dark text-white ring-storm-dark" : "bg-white text-storm-dark ring-caqui-200 hover:bg-caqui-50")}>
            {c} <span className="opacity-70">{n}</span></button>
        ))}
      </div>

      <Cartao titulo={`${filtrados.length} documento(s)`} sub={`${comArquivo} de ${docs.length} com arquivo guardado • documentos emitidos antes do Arquivo têm só o registro`}
        acoes={<div className="flex flex-wrap items-end gap-2">
          <Campo rotulo="Pesquisar"><div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-caqui-claro" />
            <Entrada className="w-64 pl-8" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nº, título, policial…" /></div></Campo>
          <Campo rotulo="Ano"><Selecao value={ano} onChange={(e) => setAno(e.target.value)}><option value="">Todos</option>{anos.map((a) => <option key={a}>{a}</option>)}</Selecao></Campo>
          <Campo rotulo="Formato"><Selecao value={fmt} onChange={(e) => setFmt(e.target.value)}><option value="">Todos</option><option value="pdf">PDF</option><option value="docx">Word</option><option value="xlsx">Excel</option></Selecao></Campo>
        </div>}>
        {!filtrados.length ? <Vazio icone={<FolderOpen />} titulo="Nenhum documento encontrado" texto="Todo documento emitido (Pecúlio, mapas, certidões, elogios, atas…) passa a ser guardado aqui automaticamente." /> : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Nº controle</th><th>Emitido em</th><th>Categoria</th><th>Título</th><th>Policial</th><th>Arquivo</th><th /></tr></thead>
              <tbody>
                {filtrados.map((d) => {
                  const Ic = ICONE[d.formato] ?? FileText;
                  return (
                    <tr key={d.id}>
                      <td className="font-mono font-semibold">{d.numero_controle}</td>
                      <td className="whitespace-nowrap text-sm">{fmtDataHora(d.emitido_em)}</td>
                      <td><Selo cor="bg-caqui-50 text-storm-dark ring-caqui-200">{categoriaDoc(d.tipo)}</Selo></td>
                      <td className="max-w-sm text-sm">{d.titulo}</td>
                      <td className="text-sm">{nomePol(d.policial_id) || "—"}</td>
                      <td className="whitespace-nowrap text-xs"><span className="inline-flex items-center gap-1"><Ic className={cx("size-4", COR[d.formato])} />{d.formato.toUpperCase()} • {tamanho(d.tamanho_bytes)}</span></td>
                      <td>{d.arquivo_path
                        ? <Botao variante="secundario" className="!px-2 !py-1" icone={<Download className="size-4" />} onClick={() => abrir(d)}>Baixar</Botao>
                        : <span className="text-xs text-caqui-claro">só registro</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
    </>
  );
}
