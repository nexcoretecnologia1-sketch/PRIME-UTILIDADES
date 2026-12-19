import { useMemo, useRef, useState } from "react";
import { CheckCircle2, Download, FilePlus2, FileType2, Medal, Paperclip, PencilLine, Save, ScrollText, Trash2, Upload, X } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import { backend } from "@/lib/backend";
import type { ModeloDocumento, Policial } from "@/lib/types";
import type { Cabecalho as CabDoc } from "@/lib/documentos";
import { Abas, AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, Selecao, Selo, Vazio, confirmar, cx } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import {
  aplicarVariaveis, ehModeloElogio, MODELOS_ELOGIO, NATUREZAS_ELOGIO, valoresVariaveis, VARIAVEIS, VARIAVEIS_ELOGIO,
} from "@/lib/modelos";
import { dataExtenso, fmtData, hojeISO, normalizar, fmtMatricula } from "@/lib/format";
import { baixar } from "@/lib/imagem";
import { MIME_DOCX, preencherDocx, variaveisDocx } from "@/lib/docxModelo";

type Aba = "novo" | "registro" | "modelos";

/** Modelos de elogio da unidade + os padrões ainda não salvos (id "padrao:CODIGO"). */
function useModelosElogio(): ModeloDocumento[] {
  const { modelos_documentos } = useApp();
  return useMemo(() => {
    const da = modelos_documentos.filter((m) => ehModeloElogio(m.codigo));
    const faltam = MODELOS_ELOGIO.filter((p) => !da.some((m) => m.codigo === p.codigo)).map((p) => ({ ...p, id: `padrao:${p.codigo}`, arquivo_path: null }));
    return [...da, ...faltam];
  }, [modelos_documentos]);
}

export default function Elogios() {
  const { elogios } = useApp();
  const [aba, setAba] = useState<Aba>("novo");
  return (
    <>
      <Cabecalho titulo="Elogios" icone={<Medal />} sub="Gerados a partir do modelo padrão da unidade (texto ou Word anexado) • numerados e guardados no Arquivo" />
      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: "novo", rotulo: "Novo elogio", icone: <FilePlus2 className="size-4" /> },
        { id: "registro", rotulo: "Elogios registrados", icone: <ScrollText className="size-4" />, contador: elogios.length || undefined },
        { id: "modelos", rotulo: "Modelos", icone: <PencilLine className="size-4" /> },
      ]} />
      {aba === "novo" ? <Novo aoConcluir={() => setAba("registro")} /> : aba === "registro" ? <Registro /> : <Modelos />}
    </>
  );
}

// -------------------------------------------------------------------
function Novo({ aoConcluir }: { aoConcluir: () => void }) {
  const app = useApp();
  const { efetivo, mp, setoresMap, status, opm, ferias, afastamentos, tiposMap, emitir, salvar, toast } = app;
  const modelos = useModelosElogio();
  const [tipo, setTipo] = useState<"individual" | "coletivo">("individual");
  const [natureza, setNatureza] = useState(NATUREZAS_ELOGIO[0]);
  const [data, setData] = useState(hojeISO());
  const [motivo, setMotivo] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [busca, setBusca] = useState("");
  const [mid, setMid] = useState("");
  const modelo = modelos.find((m) => m.id === mid) ?? modelos.find((m) => m.codigo === (tipo === "coletivo" ? "ELOGIO_COLETIVO" : "ELOGIO")) ?? modelos[0];
  const pols = sel.map((id) => efetivo.find((p) => p.id === id)).filter(Boolean) as Policial[];
  const opcoes = efetivo.filter((p) => p.situacao_cadastro === "aprovado" && (!busca || normalizar(`${p.nome_completo} ${p.nome_guerra} ${fmtMatricula(p.matricula)}`).includes(normalizar(busca))));
  const posto = (p: Policial) => mp.get(p.posto_id ?? "")?.sigla ?? "";
  const lista = pols.map((p) => `${posto(p)} ${p.nome_completo}, mat. ${fmtMatricula(p.matricula)}`).join("\n");

  const valores = (p: Policial, numero = "") => ({
    ...(opm ? valoresVariaveis({ policial: p, posto: posto(p), setor: setoresMap.get(p.setor_id ?? "")?.nome ?? "—", status: status(p), opm, ferias, afastamentos, tipos: tiposMap }) : {}),
    MOTIVO: motivo.trim(), NATUREZA_ELOGIO: natureza, DATA_ELOGIO: dataExtenso(new Date(`${data}T12:00:00`)), LISTA_POLICIAIS: lista, NUMERO_DOCUMENTO: numero,
  });
  const previa = modelo && pols[0] ? aplicarVariaveis(modelo.corpo, valores(pols[0], "(nº gerado na emissão)")) : "";

  const gerarUm = async (formato: Formato, p: Policial, coletivo: boolean) => {
    if (!modelo || !opm) return null;
    const anexo = modelo.arquivo_path ? await backend.baixarArquivo(modelo.arquivo_path) : null;
    return emitir({
      tipo: "ELOGIO", formato, titulo: modelo.titulo, subtitulo: natureza, policialId: coletivo ? null : p.id,
      arquivo: coletivo ? `Elogio_coletivo_${data}` : `Elogio_${p.matricula}`,
      gerar: async (cab: CabDoc) => {
        const v = { ...valores(p, cab.numero), CODIGO_VERIFICACAO: cab.codigo };
        if (anexo) return preencherDocx(anexo, v);
        const { docxTexto, pdfTexto } = await import("@/lib/documentos");
        const t = { paragrafos: aplicarVariaveis(modelo.corpo, v).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean),
          assinatura: { nome: [opm.comandante_posto, opm.comandante_nome].filter(Boolean).join(" "), cargo: `Comandante da ${opm.sigla ?? opm.nome_oficial}` } };
        return formato === "docx" ? docxTexto(cab, t) : pdfTexto(cab, t);
      },
    });
  };

  const gerar = async (formato: Formato) => {
    if (!pols.length) return toast("Selecione o(s) policial(is) elogiado(s).", "erro");
    if (!motivo.trim()) return toast("Descreva o motivo do elogio.", "erro");
    if (modelo?.arquivo_path && formato !== "docx") return toast("Este modelo é um arquivo Word anexado: gere em Word.", "erro");
    try {
      const numeros: string[] = [];
      if (tipo === "coletivo") { const n = await gerarUm(formato, pols[0], true); if (n) numeros.push(n); }
      else for (const p of pols) { const n = await gerarUm(formato, p, false); if (n) numeros.push(n); }
      if (!numeros.length) return;
      await salvar("elogios", { tipo, natureza, policiais: pols.map((p) => p.id), nomes: pols.map((p) => `${posto(p)} ${p.nome_guerra || p.nome_completo}`).join("; "),
        motivo: motivo.trim(), data, modelo_codigo: modelo?.codigo ?? null, numeros: numeros.join(", ") });
      toast(`Elogio registrado (${numeros.join(", ")}).`);
      setSel([]); setMotivo(""); aoConcluir();
    } catch (e) { toast((e as Error).message, "erro"); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
      <Cartao titulo="1. Elogiado(s) e motivo">
        <div className="grid grid-cols-2 gap-2">
          {(["individual", "coletivo"] as const).map((t) => (
            <button key={t} type="button" onClick={() => { setTipo(t); setMid(""); setNatureza(t === "coletivo" ? "Elogio Coletivo" : "Elogio Individual"); }}
              className={cx("rounded-lg border px-3 py-2 text-sm font-semibold", tipo === t ? "border-caqui bg-caqui-50 ring-2 ring-caqui" : "border-caqui-100")}>
              {t === "individual" ? "Individual" : "Coletivo"}</button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-caqui-claro">{tipo === "individual" ? "Gera um documento para cada policial selecionado." : "Gera um único documento com a relação dos elogiados."}</p>
        <Campo rotulo="Buscar policial" className="mt-3"><Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou matrícula" /></Campo>
        <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-caqui-100">
          {opcoes.map((p) => { const on = sel.includes(p.id);
            return (
              <button key={p.id} type="button" onClick={() => setSel((s) => on ? s.filter((x) => x !== p.id) : [...s, p.id])}
                className={cx("flex w-full items-center gap-2 border-b border-caqui-100 px-3 py-2 text-left text-sm last:border-0", on ? "bg-storm-dark text-white" : "hover:bg-fundo")}>
                {on ? <CheckCircle2 className="size-4 shrink-0" /> : <span className="size-4 shrink-0 rounded border border-caqui-200" />}
                <span className="w-16 shrink-0 font-semibold">{posto(p)}</span><span className="truncate">{p.nome_completo}</span>
              </button>
            ); })}
        </div>
        {!!pols.length && <p className="mt-2 text-xs text-storm"><strong>{pols.length}</strong> selecionado(s): {pols.map((p) => p.nome_guerra || p.nome_completo).join(", ")}</p>}
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Campo rotulo="Natureza"><Selecao value={natureza} onChange={(e) => setNatureza(e.target.value)}>{NATUREZAS_ELOGIO.map((n) => <option key={n}>{n}</option>)}</Selecao></Campo>
          <Campo rotulo="Data"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
        </div>
        <Campo rotulo="Motivo / fato elogiado" className="mt-3">
          <AreaTexto rows={5} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Descreva a ação meritória: data, local, ocorrência e resultado." />
        </Campo>
        <Campo rotulo="Modelo" className="mt-3">
          <Selecao value={modelo?.id ?? ""} onChange={(e) => setMid(e.target.value)}>
            {modelos.map((m) => <option key={m.id} value={m.id}>{m.titulo}{m.arquivo_path ? " (Word anexado)" : ""}</option>)}
          </Selecao>
        </Campo>
      </Cartao>
      <Cartao titulo="2. Pré-visualização" acoes={<Exportar onExportar={gerar} formatos={modelo?.arquivo_path ? ["docx"] : ["pdf", "docx"]} rotulo="Gerar elogio" desabilitado={!pols.length || !motivo.trim()} />}>
        {modelo?.arquivo_path && <p className="mb-3 flex items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800"><Paperclip className="size-4" /> Será usado o modelo Word anexado; as variáveis {"{{...}}"} do arquivo são preenchidas automaticamente.</p>}
        {!pols.length || !modelo ? <Vazio icone={<Medal />} titulo="Selecione o(s) elogiado(s)" texto="O texto do modelo é preenchido com os dados do Pecúlio e o motivo informado." /> : (
          <article className="mx-auto max-w-2xl rounded-lg border border-caqui-100 bg-white p-8 font-serif shadow-inner">
            <div className="mb-6 border-b-2 border-double border-caqui pb-3 text-center font-sans">
              <p className="text-[10px] text-storm">GOVERNO DO ESTADO DA BAHIA</p>
              <p className="text-xs font-bold text-storm-dark">{opm?.instituicao}</p>
              <p className="text-[11px] font-bold text-storm-dark">{opm?.nome_oficial?.toUpperCase()}</p>
            </div>
            <h3 className="mb-1 text-center font-sans text-base font-bold text-storm-dark">{modelo.titulo}</h3>
            <p className="mb-5 text-center font-sans text-xs text-storm">{natureza}</p>
            {previa.split(/\n\s*\n/).map((p, i) => <p key={i} className="mb-3 whitespace-pre-line text-justify leading-relaxed">{p}</p>)}
            <p className="mt-10 border-t border-storm-dark pt-1 text-center font-sans text-sm font-bold">{[opm?.comandante_posto, opm?.comandante_nome].filter(Boolean).join(" ") || "Comandante"}</p>
            <p className="text-center font-sans text-xs">Comandante da {opm?.sigla ?? opm?.nome_oficial}</p>
            {tipo === "individual" && pols.length > 1 && <p className="mt-4 text-center font-sans text-xs text-caqui-claro">Prévia do 1º de {pols.length} documentos.</p>}
          </article>
        )}
      </Cartao>
    </div>
  );
}

// -------------------------------------------------------------------
function Registro() {
  const { elogios, excluir, pode, toast } = useApp();
  const [busca, setBusca] = useState("");
  const lista = [...elogios].sort((a, b) => b.data.localeCompare(a.data) || (b.created_at ?? "").localeCompare(a.created_at ?? ""))
    .filter((e) => !busca || normalizar(`${e.nomes} ${e.motivo} ${e.natureza} ${e.numeros}`).includes(normalizar(busca)));
  return (
    <Cartao titulo="Elogios registrados" acoes={<Entrada className="w-64" placeholder="Pesquisar nome, motivo ou nº" value={busca} onChange={(e) => setBusca(e.target.value)} />}>
      {!lista.length ? <Vazio icone={<ScrollText />} titulo="Nenhum elogio" texto="Os elogios gerados ficam registrados aqui; os documentos ficam no Arquivo." /> : (
        <div className="overflow-x-auto">
          <table className="tabela">
            <thead><tr><th>Data</th><th>Natureza</th><th>Elogiado(s)</th><th>Motivo</th><th>Documento(s)</th><th /></tr></thead>
            <tbody>
              {lista.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{fmtData(e.data)}</td>
                  <td><Selo cor="bg-caqui-50 text-storm-dark ring-caqui-200">{e.natureza}</Selo></td>
                  <td className="max-w-xs text-sm font-semibold">{e.nomes}</td>
                  <td className="max-w-md text-sm text-storm">{e.motivo}</td>
                  <td className="whitespace-nowrap font-mono text-xs">{e.numeros}</td>
                  <td>{pode("excluir") && <button className="rounded p-1 text-red-700 hover:bg-red-50" aria-label="Excluir registro"
                    onClick={async () => { if (confirmar("Excluir o registro deste elogio? O documento continua no Arquivo.")) { try { await excluir("elogios", e.id); } catch (er) { toast((er as Error).message, "erro"); } } }}>
                    <Trash2 className="size-4" /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cartao>
  );
}

// -------------------------------------------------------------------
function Modelos() {
  const { salvar, excluir, toast, pode, opm } = useApp();
  const modelos = useModelosElogio();
  const [atualId, setAtualId] = useState(modelos[0]?.id ?? "");
  const base = modelos.find((m) => m.id === atualId);
  const [edicao, setEdicao] = useState<Partial<ModeloDocumento> | null>(null);
  const atual = edicao ?? base;
  const [vars, setVars] = useState<string[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const set = (p: Partial<ModeloDocumento>) => setEdicao({ ...atual, ...p });

  const gravar = async (extra: Partial<ModeloDocumento> = {}) => {
    if (!atual?.titulo || !atual.corpo || !atual.codigo) { toast("Preencha código, título e texto.", "erro"); return null; }
    let codigo = atual.codigo.toUpperCase().replace(/\W+/g, "_");
    if (!ehModeloElogio(codigo)) codigo = `ELOGIO_${codigo}`;
    const { id, ...resto } = { ...atual, ...extra };
    try {
      const s = await salvar("modelos_documentos", { ...resto, ...(id && !id.startsWith("padrao:") ? { id } : {}), codigo });
      setEdicao(null); setAtualId(s.id); toast("Modelo salvo.");
      return s;
    } catch (e) { toast((e as Error).message, "erro"); return null; }
  };

  const anexar = async (f: File) => {
    if (!/\.docx$/i.test(f.name)) return toast("Anexe um arquivo Word no formato .docx.", "erro");
    setEnviando(true);
    try {
      const encontradas = await variaveisDocx(f);
      const m = atual?.id && !atual.id.startsWith("padrao:") ? atual : await gravar();
      if (!m) return;
      const caminho = await backend.enviarArquivo(`modelos/${m.codigo}-${Date.now()}.docx`, new Blob([f], { type: MIME_DOCX }));
      await gravar({ ...m, arquivo_path: caminho });
      setVars(encontradas);
      toast(encontradas.length ? `Modelo Word anexado (${encontradas.length} variável(is) encontrada(s)).` : "Modelo anexado, mas nenhuma variável {{...}} foi encontrada no arquivo.", encontradas.length ? "ok" : "info");
    } catch (e) { toast((e as Error).message, "erro"); } finally { setEnviando(false); if (input.current) input.current.value = ""; }
  };

  const exemplo = async () => {
    if (!atual?.corpo || !opm) return;
    const { docxTexto } = await import("@/lib/documentos");
    const blob = await docxTexto({ opm, numero: "{{NUMERO_DOCUMENTO}}", codigo: "{{CODIGO_VERIFICACAO}}", emitidoEm: new Date(), titulo: atual.titulo ?? "ELOGIO", brasao: null, logo: null },
      { paragrafos: atual.corpo.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean),
        assinatura: { nome: [opm.comandante_posto, opm.comandante_nome].filter(Boolean).join(" ") || "{{COMANDANTE_UNIDADE}}", cargo: `Comandante da ${opm.sigla ?? opm.nome_oficial}` } });
    baixar(blob, `Modelo_${atual.codigo || "ELOGIO"}.docx`);
  };

  const inserir = (chave: string) => {
    const el = ref.current;
    if (!el || !atual) return;
    const v = `{{${chave}}}`, ini = el.selectionStart, fim = el.selectionEnd;
    set({ corpo: (atual.corpo ?? "").slice(0, ini) + v + (atual.corpo ?? "").slice(fim) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(ini + v.length, ini + v.length); });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
      <Cartao titulo="Modelos de elogio" acoes={<Botao variante="secundario" className="!px-2 !py-1" icone={<FilePlus2 className="size-4" />}
        onClick={() => { setAtualId(""); setEdicao({ codigo: "ELOGIO_", titulo: "", corpo: "" }); setVars(null); }}>Novo</Botao>}>
        <ul className="space-y-1">
          {modelos.map((m) => (
            <li key={m.id}><button onClick={() => { setAtualId(m.id); setEdicao(null); setVars(null); }} className={cx("w-full rounded-lg px-3 py-2 text-left text-sm", atual?.id === m.id ? "bg-storm-dark text-white" : "hover:bg-fundo")}>
              <span className="block font-semibold">{m.titulo}</span>
              <span className="text-[11px] opacity-70">{m.codigo}{m.id.startsWith("padrao:") ? " • padrão" : ""}{m.arquivo_path ? " • Word anexado" : ""}</span></button></li>
          ))}
        </ul>
      </Cartao>
      {atual ? (
        <Cartao titulo={atual.id && !atual.id.startsWith("padrao:") ? "Editar modelo" : "Novo modelo"} acoes={<>
          {atual.id && !atual.id.startsWith("padrao:") && pode("excluir") && <Botao variante="perigo" icone={<Trash2 className="size-4" />}
            onClick={async () => { if (confirmar("Excluir este modelo?")) { await excluir("modelos_documentos", atual.id!); setAtualId(""); setEdicao(null); } }}>Excluir</Botao>}
          <Botao icone={<Save className="size-4" />} onClick={() => gravar()}>Salvar</Botao>
        </>}>
          <div className="grid gap-4 sm:grid-cols-4">
            <Campo rotulo="Código"><Entrada value={atual.codigo ?? ""} onChange={(e) => set({ codigo: e.target.value })} /></Campo>
            <Campo rotulo="Título do documento" className="sm:col-span-3"><Entrada value={atual.titulo ?? ""} onChange={(e) => set({ titulo: e.target.value })} /></Campo>
          </div>

          <div className="mt-4 rounded-xl border border-dashed border-caqui-200 bg-fundo p-4">
            <p className="flex items-center gap-2 font-semibold text-storm-dark"><FileType2 className="size-4" /> Modelo Word (.docx) anexado</p>
            <p className="mt-1 text-xs text-storm">Anexe o elogio no padrão da unidade feito no Word, escrevendo as variáveis entre chaves duplas (ex.: {"{{POSTO_GRAD}} {{NOME_COMPLETO}}, {{MOTIVO}}"}).
              Na geração, o sistema preenche o arquivo e mantém a formatação. Sem anexo, usa o texto abaixo no cabeçalho institucional.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input ref={input} type="file" accept=".docx" className="hidden" onChange={(e) => e.target.files?.[0] && anexar(e.target.files[0])} />
              <Botao variante="secundario" carregando={enviando} icone={<Upload className="size-4" />} onClick={() => input.current?.click()}>{atual.arquivo_path ? "Trocar anexo" : "Anexar modelo .docx"}</Botao>
              {atual.arquivo_path && <>
                <Selo cor="bg-emerald-50 text-emerald-800 ring-emerald-200"><Paperclip className="size-3" /> Anexado</Selo>
                <Botao variante="fantasma" icone={<Download className="size-4" />} onClick={async () => { try { baixar(await backend.baixarArquivo(atual.arquivo_path!), `Modelo_${atual.codigo}.docx`); } catch (e) { toast((e as Error).message, "erro"); } }}>Baixar anexo</Botao>
                <Botao variante="fantasma" icone={<X className="size-4" />} onClick={() => { if (confirmar("Remover o anexo? O modelo volta a usar o texto abaixo.")) gravar({ arquivo_path: null }); }}>Remover anexo</Botao>
              </>}
              <Botao variante="fantasma" icone={<Download className="size-4" />} onClick={exemplo}>Baixar exemplo editável (.docx)</Botao>
            </div>
            {vars && <p className="mt-2 text-xs text-storm">Variáveis no anexo: {vars.length ? vars.map((v) => <code key={v} className="mr-1 rounded bg-white px-1">{v}</code>) : "nenhuma"}</p>}
          </div>

          <p className="rotulo mt-4">Variáveis (clique para inserir no cursor)</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {[...VARIAVEIS_ELOGIO, ...VARIAVEIS].map((v) => (
              <button key={v.chave} type="button" title={v.descricao} onClick={() => inserir(v.chave)}
                className={cx("rounded-md px-2 py-1 font-mono text-[11px] font-semibold ring-1 hover:bg-caqui hover:text-white",
                  VARIAVEIS_ELOGIO.includes(v) ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-caqui-50 text-storm-dark ring-caqui-200")}>{`{{${v.chave}}}`}</button>
            ))}
          </div>
          <AreaTexto ref={ref} rows={12} className="font-serif leading-relaxed" value={atual.corpo ?? ""} onChange={(e) => set({ corpo: e.target.value })} />
          <p className="mt-2 text-xs text-caqui-claro">Parágrafos separados por linha em branco. Cabeçalho, numeração, local/data e assinatura do Comandante são inseridos automaticamente.</p>
        </Cartao>
      ) : <Cartao><Vazio icone={<PencilLine />} titulo="Selecione ou crie um modelo" /></Cartao>}
    </div>
  );
}
