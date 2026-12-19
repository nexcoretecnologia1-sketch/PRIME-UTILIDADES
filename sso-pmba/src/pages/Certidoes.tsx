import { useMemo, useRef, useState } from "react";
import { FileBadge2, FilePlus2, PencilLine, Save, Trash2 } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import type { ModeloDocumento } from "@/lib/types";
import { Abas, AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, Selecao, Vazio, confirmar, cx } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { aplicarVariaveis, ehModeloElogio, MODELOS_PADRAO, valoresVariaveis, VARIAVEIS } from "@/lib/modelos";
import { normalizar, tempoEntre, fmtMatricula } from "@/lib/format";

type Aba = "emitir" | "modelos";

export default function Certidoes() {
  const [aba, setAba] = useState<Aba>("emitir");
  return (
    <>
      <Cabecalho titulo="Certidões e Declarações" icone={<FileBadge2 />} sub="Dados puxados automaticamente do Pecúlio • tempo de serviço calculado" />
      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: "emitir", rotulo: "Emitir documento", icone: <FileBadge2 className="size-4" /> },
        { id: "modelos", rotulo: "Editor de modelos", icone: <PencilLine className="size-4" /> },
      ]} />
      {aba === "emitir" ? <Emitir /> : <Modelos />}
    </>
  );
}

function Emitir() {
  const app = useApp();
  const { efetivo, mp, modelos_documentos, setoresMap, status, opm, ferias, afastamentos, tiposMap, emitir } = app;
  const [busca, setBusca] = useState("");
  const [pid, setPid] = useState("");
  const modelos = modelos_documentos.filter((m) => !ehModeloElogio(m.codigo));
  const [mid, setMid] = useState(modelos[0]?.id ?? "");
  const pol = efetivo.find((p) => p.id === pid);
  const modelo = modelos_documentos.find((m) => m.id === mid);
  const opcoes = efetivo.filter((p) => p.situacao_cadastro === "aprovado" && (!busca || normalizar(`${p.nome_completo} ${p.nome_guerra} ${fmtMatricula(p.matricula)}`).includes(normalizar(busca))));

  const texto = useMemo(() => {
    if (!pol || !modelo || !opm) return "";
    const v = valoresVariaveis({ policial: pol, posto: mp.get(pol.posto_id ?? "")?.sigla ?? "", setor: setoresMap.get(pol.setor_id ?? "")?.nome ?? "—",
      status: status(pol), opm, ferias, afastamentos, tipos: tiposMap });
    return aplicarVariaveis(modelo.corpo, v);
  }, [pol, modelo, opm, mp, setoresMap, status, ferias, afastamentos, tiposMap]);
  const t = pol?.data_admissao ? tempoEntre(pol.data_admissao) : null;

  const exportar = (formato: Formato) => {
    if (!pol || !modelo || !opm) return;
    return emitir({
      tipo: `CERTIDAO_${modelo.codigo}`, formato, titulo: modelo.titulo, policialId: pol.id,
      arquivo: `${modelo.codigo}_${pol.matricula}`,
      texto: {
        paragrafos: texto.split(/\n\s*\n/).map((p) => p.replace(/\n/g, " ").trim()).filter(Boolean),
        assinatura: { nome: [opm.comandante_posto, opm.comandante_nome].filter(Boolean).join(" "), cargo: `Comandante da ${opm.sigla ?? opm.nome_oficial}` },
      },
    });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <Cartao titulo="1. Policial e modelo">
        <Campo rotulo="Buscar policial"><Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou matrícula" /></Campo>
        <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-caqui-100">
          {opcoes.map((p) => (
            <button key={p.id} onClick={() => setPid(p.id)} className={cx("flex w-full items-center gap-2 border-b border-caqui-100 px-3 py-2 text-left text-sm last:border-0", pid === p.id ? "bg-storm-dark text-white" : "hover:bg-fundo")}>
              <span className="w-20 shrink-0 font-semibold">{mp.get(p.posto_id ?? "")?.sigla}</span><span className="truncate">{p.nome_completo}</span>
            </button>
          ))}
        </div>
        <Campo rotulo="Tipo de documento" className="mt-4">
          <Selecao value={mid} onChange={(e) => setMid(e.target.value)}>{modelos.map((m) => <option key={m.id} value={m.id}>{m.titulo}</option>)}</Selecao>
        </Campo>
        {t && (
          <div className="mt-4 rounded-xl bg-storm-dark p-4 text-white">
            <p className="text-[11px] font-bold uppercase tracking-widest text-caqui-200">Tempo de serviço efetivo</p>
            <p className="mt-1 text-2xl font-bold">{t.anos}a {t.meses}m {t.dias}d</p>
            <p className="text-xs text-caqui-200">{t.totalDias.toLocaleString("pt-BR")} dias desde a admissão</p>
          </div>
        )}
      </Cartao>
      <Cartao titulo="2. Pré-visualização" acoes={<Exportar onExportar={exportar} formatos={["pdf", "docx"]} desabilitado={!pol || !modelo} />}>
        {!pol || !modelo ? <Vazio icone={<FileBadge2 />} titulo="Selecione o policial e o modelo" /> : (
          <article className="mx-auto max-w-2xl rounded-lg border border-caqui-100 bg-white p-8 font-serif shadow-inner">
            <div className="mb-6 border-b-2 border-double border-caqui pb-3 text-center font-sans">
              <p className="text-[10px] text-storm">GOVERNO DO ESTADO DA BAHIA</p>
              <p className="text-xs font-bold text-storm-dark">{opm?.instituicao}</p>
              <p className="text-[11px] font-bold text-storm-dark">{opm?.nome_oficial?.toUpperCase()}</p>
            </div>
            <h3 className="mb-5 text-center font-sans text-base font-bold text-storm-dark">{modelo.titulo}</h3>
            {texto.split(/\n\s*\n/).map((p, i) => <p key={i} className="mb-3 indent-10 text-justify leading-relaxed">{p}</p>)}
            <p className="mt-10 border-t border-storm-dark pt-1 text-center font-sans text-sm font-bold">{[opm?.comandante_posto, opm?.comandante_nome].filter(Boolean).join(" ") || "Comandante"}</p>
            <p className="text-center font-sans text-xs">Comandante da {opm?.sigla ?? opm?.nome_oficial}</p>
          </article>
        )}
      </Cartao>
    </div>
  );
}

function Modelos() {
  const { modelos_documentos: todos, salvar, excluir, toast, pode } = useApp();
  const modelos_documentos = todos.filter((m) => !ehModeloElogio(m.codigo));
  const [atual, setAtual] = useState<Partial<ModeloDocumento> | null>(modelos_documentos[0] ?? null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const inserir = (chave: string) => {
    const el = ref.current;
    if (!el || !atual) return;
    const v = `{{${chave}}}`, ini = el.selectionStart, fim = el.selectionEnd;
    const corpo = (atual.corpo ?? "").slice(0, ini) + v + (atual.corpo ?? "").slice(fim);
    setAtual({ ...atual, corpo });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(ini + v.length, ini + v.length); });
  };
  const gravar = async () => {
    if (!atual?.titulo || !atual.corpo || !atual.codigo) return toast("Preencha código, título e texto.", "erro");
    try { const s = await salvar("modelos_documentos", { ...atual, codigo: atual.codigo.toUpperCase().replace(/\W+/g, "_") }); setAtual(s); toast("Modelo salvo."); }
    catch (e) { toast((e as Error).message, "erro"); }
  };
  const restaurar = async () => {
    const padrao = MODELOS_PADRAO.find((m) => m.codigo === atual?.codigo);
    if (padrao && atual && confirmar("Restaurar o texto padrão deste modelo?")) setAtual({ ...atual, corpo: padrao.corpo, titulo: padrao.titulo });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
      <Cartao titulo="Modelos" acoes={<Botao variante="secundario" className="!px-2 !py-1" icone={<FilePlus2 className="size-4" />} onClick={() => setAtual({ codigo: "", titulo: "", corpo: "" })}>Novo</Botao>}>
        <ul className="space-y-1">
          {modelos_documentos.map((m) => (
            <li key={m.id}><button onClick={() => setAtual(m)} className={cx("w-full rounded-lg px-3 py-2 text-left text-sm", atual?.id === m.id ? "bg-storm-dark text-white" : "hover:bg-fundo")}>
              <span className="block font-semibold">{m.titulo}</span><span className="text-[11px] opacity-70">{m.codigo}</span></button></li>
          ))}
        </ul>
      </Cartao>
      {atual ? (
        <Cartao titulo={atual.id ? "Editar modelo" : "Novo modelo"} acoes={<>
          {MODELOS_PADRAO.some((m) => m.codigo === atual.codigo) && <Botao variante="fantasma" onClick={restaurar}>Restaurar padrão</Botao>}
          {atual.id && pode("excluir") && <Botao variante="perigo" icone={<Trash2 className="size-4" />} onClick={async () => { if (confirmar("Excluir modelo?")) { await excluir("modelos_documentos", atual.id!); setAtual(null); } }}>Excluir</Botao>}
          <Botao icone={<Save className="size-4" />} onClick={gravar}>Salvar</Botao>
        </>}>
          <div className="grid gap-4 sm:grid-cols-4">
            <Campo rotulo="Código"><Entrada value={atual.codigo ?? ""} onChange={(e) => setAtual({ ...atual, codigo: e.target.value })} placeholder="CTS" /></Campo>
            <Campo rotulo="Título do documento" className="sm:col-span-3"><Entrada value={atual.titulo ?? ""} onChange={(e) => setAtual({ ...atual, titulo: e.target.value })} /></Campo>
          </div>
          <p className="rotulo mt-4">Variáveis dinâmicas (clique para inserir no cursor)</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {VARIAVEIS.map((v) => (
              <button key={v.chave} type="button" title={v.descricao} onClick={() => inserir(v.chave)}
                className="rounded-md bg-caqui-50 px-2 py-1 font-mono text-[11px] font-semibold text-storm-dark ring-1 ring-caqui-200 hover:bg-caqui hover:text-white">{`{{${v.chave}}}`}</button>
            ))}
          </div>
          <AreaTexto ref={ref} rows={14} className="font-serif leading-relaxed" value={atual.corpo ?? ""} onChange={(e) => setAtual({ ...atual, corpo: e.target.value })}
            placeholder="Cole aqui o texto oficial da unidade. Separe parágrafos com uma linha em branco." />
          <p className="mt-2 text-xs text-caqui-claro">Parágrafos separados por linha em branco. Cabeçalho, rodapé, local/data e assinatura do Comandante são inseridos automaticamente no padrão da unidade.</p>
        </Cartao>
      ) : <Cartao><Vazio icone={<PencilLine />} titulo="Selecione ou crie um modelo" /></Cartao>}
    </div>
  );
}
