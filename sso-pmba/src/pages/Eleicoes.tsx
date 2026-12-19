import { useEffect, useMemo, useState } from "react";
import { urlPublica } from "@/lib/url";
import {
  Award, BarChart3, CheckCircle2, Copy, Crown, ExternalLink, Lock, MessageCircle, Plus, RefreshCw, Trash2, Trophy, Vote,
} from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import { backend } from "@/lib/backend";
import type { Apuracao, CandidatoEleicao, CategoriaPM, Eleicao, Policial } from "@/lib/types";
import { Abas, AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, Foto, Modal, Selecao, Selo, Vazio, confirmar, cx } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { fmtData, fmtDataHora, MESES, normalizar, fmtMatricula } from "@/lib/format";

type Aba = "eleicoes" | "galeria";
export const NOME_CATEGORIA: Record<CategoriaPM, string> = { oficial: "Oficial", praca: "Praça" };

export function tituloEleicao(e: Pick<Eleicao, "periodo" | "mes" | "ano" | "categoria">) {
  const quando = e.periodo === "mes" ? `${MESES[(e.mes ?? 1) - 1]}/${e.ano}` : `Ano ${e.ano}`;
  return `PM Padrão ${e.periodo === "mes" ? "do Mês" : "do Ano"} — ${NOME_CATEGORIA[e.categoria]} — ${quando}`;
}

export default function Eleicoes() {
  const { eleicoes, pode } = useApp();
  const [aba, setAba] = useState<Aba>("eleicoes");
  const [nova, setNova] = useState(false);
  const eleitos = eleicoes.filter((e) => e.status === "encerrada" && e.vencedor_id);
  return (
    <>
      <Cabecalho titulo="Eleição do PM Padrão" icone={<Award />}
        sub="Mês e Ano • Oficial e Praça • votação do efetivo por link ou designação pelo Comando"
        acoes={pode("comando") && <Botao icone={<Plus className="size-4" />} onClick={() => setNova(true)}>Nova eleição</Botao>} />
      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: "eleicoes", rotulo: "Eleições", icone: <Vote className="size-4" />, contador: eleicoes.filter((e) => e.status === "aberta").length || undefined },
        { id: "galeria", rotulo: "Galeria de eleitos", icone: <Trophy className="size-4" />, contador: eleitos.length || undefined },
      ]} />
      {aba === "eleicoes" ? <Lista onNova={() => setNova(true)} /> : <Galeria />}
      {nova && <NovaEleicao aoFechar={() => setNova(false)} />}
    </>
  );
}

// -------------------------------------------------------------------
function categoriaDe(p: Policial, mp: ReturnType<typeof useApp>["mp"]): CategoriaPM | null {
  const g = mp.get(p.posto_id ?? "");
  if (!g || g.civil) return null;
  return g.peso < 70 ? "oficial" : "praca";
}

function NovaEleicao({ aoFechar }: { aoFechar: () => void }) {
  const { efetivo, mp, salvar, toast, eleicoes } = useApp();
  const hoje = new Date();
  const [f, setF] = useState({ periodo: "mes" as "mes" | "ano", mes: hoje.getMonth() + 1, ano: hoje.getFullYear(),
    categoria: "praca" as CategoriaPM, modo: "votacao" as "votacao" | "designacao", fecha_em: "", justificativa: "", vencedor_id: "" });
  const [sel, setSel] = useState<CandidatoEleicao[]>([]);
  const [busca, setBusca] = useState("");
  const [salvando, setSalvando] = useState(false);

  const elegiveis = useMemo(() => efetivo.filter((p) => p.situacao_cadastro === "aprovado" && categoriaDe(p, mp) === f.categoria), [efetivo, mp, f.categoria]);
  const lista = elegiveis.filter((p) => !busca || normalizar(`${p.nome_completo} ${p.nome_guerra} ${fmtMatricula(p.matricula)}`).includes(normalizar(busca)));
  const jaExiste = eleicoes.some((e) => e.periodo === f.periodo && (e.mes ?? 0) === (f.periodo === "mes" ? f.mes : 0) && e.ano === f.ano && e.categoria === f.categoria);
  const marcar = (p: Policial) => setSel((s) => s.some((c) => c.policial_id === p.id) ? s.filter((c) => c.policial_id !== p.id) : [...s, { policial_id: p.id, motivo: "" }]);

  const gravar = async () => {
    if (f.modo === "votacao" && sel.length < 3) return toast("Indique pelo menos 3 nomes para a votação.", "erro");
    if (f.modo === "designacao" && !f.vencedor_id) return toast("Escolha o policial designado.", "erro");
    setSalvando(true);
    try {
      await salvar("eleicoes", {
        periodo: f.periodo, mes: f.periodo === "mes" ? f.mes : null, ano: f.ano, categoria: f.categoria, modo: f.modo,
        candidatos: f.modo === "votacao" ? sel : [], vencedor_id: f.modo === "designacao" ? f.vencedor_id : null,
        justificativa: f.justificativa.trim() || null,
        fecha_em: f.modo === "votacao" && f.fecha_em ? new Date(`${f.fecha_em}T23:59:59`).toISOString() : null,
      });
      toast(f.modo === "votacao" ? "Votação aberta. Copie o link e envie ao efetivo." : "Eleito designado e registrado.");
      aoFechar();
    } catch (e) { toast((e as Error).message, "erro"); } finally { setSalvando(false); }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo="Nova eleição do PM Padrão" largura="max-w-3xl" rodape={<>
      <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
      <Botao carregando={salvando} disabled={jaExiste} icone={f.modo === "votacao" ? <Vote className="size-4" /> : <Crown className="size-4" />} onClick={gravar}>
        {f.modo === "votacao" ? "Abrir votação" : "Registrar eleito"}
      </Botao>
    </>}>
      <div className="grid gap-3 sm:grid-cols-4">
        <Campo rotulo="Período">
          <Selecao value={f.periodo} onChange={(e) => setF({ ...f, periodo: e.target.value as "mes" | "ano" })}>
            <option value="mes">PM Padrão do Mês</option><option value="ano">PM Padrão do Ano</option>
          </Selecao>
        </Campo>
        {f.periodo === "mes" && (
          <Campo rotulo="Mês"><Selecao value={f.mes} onChange={(e) => setF({ ...f, mes: Number(e.target.value) })}>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Selecao></Campo>
        )}
        <Campo rotulo="Ano"><Entrada type="number" value={f.ano} onChange={(e) => setF({ ...f, ano: Number(e.target.value) })} /></Campo>
        <Campo rotulo="Categoria">
          <Selecao value={f.categoria} onChange={(e) => { setF({ ...f, categoria: e.target.value as CategoriaPM, vencedor_id: "" }); setSel([]); }}>
            <option value="praca">Praça</option><option value="oficial">Oficial</option>
          </Selecao>
        </Campo>
      </div>
      {jaExiste && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Já existe eleição para este período e categoria.</p>}

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {([["votacao", "Votação do efetivo", "Indique pelo menos 3 nomes; o efetivo vota pelo link com matrícula e CPF (um voto por PM)."],
          ["designacao", "Designação pelo Comando", "O Comandante ou Subcomandante elege diretamente o PM Padrão."]] as const).map(([id, t, d]) => (
          <button key={id} type="button" onClick={() => setF({ ...f, modo: id })}
            className={cx("rounded-xl border p-3 text-left", f.modo === id ? "border-caqui bg-caqui-50 ring-2 ring-caqui" : "border-caqui-100 hover:bg-fundo")}>
            <p className="font-semibold text-storm-dark">{t}</p><p className="text-xs text-storm">{d}</p>
          </button>
        ))}
      </div>

      <Campo rotulo={`Buscar ${f.categoria === "oficial" ? "oficial" : "praça"}`} className="mt-4">
        <Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, nome de guerra ou matrícula" />
      </Campo>
      <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-caqui-100">
        {!lista.length && <p className="p-3 text-sm text-caqui-claro">Nenhum {f.categoria === "oficial" ? "oficial" : "praça"} aprovado no Pecúlio.</p>}
        {lista.map((p) => {
          const ativo = f.modo === "votacao" ? sel.some((c) => c.policial_id === p.id) : f.vencedor_id === p.id;
          return (
            <button key={p.id} type="button" onClick={() => f.modo === "votacao" ? marcar(p) : setF({ ...f, vencedor_id: p.id })}
              className={cx("flex w-full items-center gap-2 border-b border-caqui-100 px-3 py-2 text-left text-sm last:border-0", ativo ? "bg-storm-dark text-white" : "hover:bg-fundo")}>
              {ativo ? <CheckCircle2 className="size-4 shrink-0" /> : <span className="size-4 shrink-0 rounded-full border border-caqui-200" />}
              <span className="w-20 shrink-0 font-semibold">{mp.get(p.posto_id ?? "")?.sigla}</span>
              <span className="truncate">{p.nome_completo}</span><span className="ml-auto text-xs opacity-70">{fmtMatricula(p.matricula)}</span>
            </button>
          );
        })}
      </div>

      {f.modo === "votacao" ? (
        <>
          <p className="rotulo mt-4">Indicados ({sel.length}{sel.length < 3 ? " — mínimo 3" : ""}) e motivo da indicação</p>
          <div className="space-y-2">
            {sel.map((c) => {
              const p = efetivo.find((x) => x.id === c.policial_id);
              return (
                <div key={c.policial_id} className="grid gap-2 rounded-lg bg-fundo p-2 sm:grid-cols-[220px_1fr]">
                  <p className="self-center text-sm font-semibold text-storm-dark">{mp.get(p?.posto_id ?? "")?.sigla} {p?.nome_guerra || p?.nome_completo}</p>
                  <Entrada placeholder="Motivo da indicação (aparece para o efetivo)" value={c.motivo ?? ""}
                    onChange={(e) => setSel((s) => s.map((x) => x.policial_id === c.policial_id ? { ...x, motivo: e.target.value } : x))} />
                </div>
              );
            })}
          </div>
          <Campo rotulo="Votação aberta até (opcional)" className="mt-3 sm:w-60" dica="Sem data, fica aberta até o Comando encerrar.">
            <Entrada type="date" value={f.fecha_em} onChange={(e) => setF({ ...f, fecha_em: e.target.value })} />
          </Campo>
        </>
      ) : (
        <Campo rotulo="Justificativa da designação" className="mt-4">
          <AreaTexto rows={3} value={f.justificativa} onChange={(e) => setF({ ...f, justificativa: e.target.value })} placeholder="Fatos e méritos que motivaram a escolha" />
        </Campo>
      )}
    </Modal>
  );
}

// -------------------------------------------------------------------
function Lista({ onNova }: { onNova: () => void }) {
  const { eleicoes, pode } = useApp();
  const ord = [...eleicoes].sort((a, b) => (a.status === b.status ? 0 : a.status === "aberta" ? -1 : 1)
    || b.ano - a.ano || (b.mes ?? 13) - (a.mes ?? 13) || a.categoria.localeCompare(b.categoria));
  if (!ord.length) return (
    <Cartao><Vazio icone={<Vote />} titulo="Nenhuma eleição registrada" texto="O Comandante ou o Subcomandante abre a eleição do mês ou do ano, para Oficiais e para Praças."
      acao={pode("comando") && <Botao className="mt-2" icone={<Plus className="size-4" />} onClick={onNova}>Nova eleição</Botao>} /></Cartao>
  );
  return <div className="grid gap-4 xl:grid-cols-2">{ord.map((e) => <CartaoEleicao key={e.id} e={e} />)}</div>;
}

function CartaoEleicao({ e }: { e: Eleicao }) {
  const { pode, toast, excluir, recarregar, opm, emitir, efetivo, fotoUrl } = useApp();
  const comando = pode("comando");
  const [ap, setAp] = useState<Apuracao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [desempate, setDesempate] = useState<string[] | null>(null);
  const link = urlPublica(`/eleicao/${e.token}`);
  const titulo = tituloEleicao(e);
  const aberta = e.status === "aberta";

  const atualizar = async () => { if (comando && e.modo === "votacao") setAp(await backend.eleicaoApuracao(e.id).catch(() => null)); };
  useEffect(() => { if (aberta) atualizar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [e.id, aberta]);

  const votos = (pid: string) => e.resultado?.find((r) => r.policial_id === pid)?.votos ?? ap?.votos[pid] ?? 0;
  const total = e.status === "encerrada" ? e.total_votos : ap?.total ?? 0;

  const encerrar = async (vencedor?: string) => {
    if (!vencedor && !confirmar("Encerrar a votação e apurar o resultado? O link deixa de aceitar votos.")) return;
    setOcupado(true);
    try {
      const r = await backend.eleicaoEncerrar(e.id, vencedor ?? null);
      await recarregar("eleicoes");
      if (r.empate) { setDesempate(r.mais_votados); toast("Empate entre os mais votados: o Comando decide o desempate.", "info"); }
      else if (r.sem_votos && !vencedor) { setDesempate(e.candidatos.map((c) => c.policial_id)); toast("Votação sem votos: o Comando pode designar um dos indicados.", "info"); }
      else { setDesempate(null); toast("Votação apurada e eleito registrado."); }
    } catch (er) { toast((er as Error).message, "erro"); } finally { setOcupado(false); }
  };
  const reabrir = async () => {
    if (!confirmar("Reabrir a votação? Os votos já recebidos são mantidos.")) return;
    try { await backend.salvar("eleicoes", { id: e.id, status: "aberta", encerrada_em: null, vencedor_id: null }); await recarregar("eleicoes"); }
    catch (er) { toast((er as Error).message, "erro"); }
  };

  const ata = (formato: Formato) => {
    if (!opm) return;
    const nomeCand = (pid: string) => { const c = e.candidatos.find((x) => x.policial_id === pid); return `${c?.posto ?? ""} ${c?.nome ?? ""}`.trim(); };
    const par: string[] = e.modo === "votacao" ? [
      `Aos ${fmtData(e.encerrada_em ?? new Date().toISOString())}, foi encerrada a eleição do ${titulo.replace(" — ", ", categoria ").replace(" — ", ", referente a ")}, ` +
      `realizada por votação eletrônica do efetivo da ${opm.nome_oficial}, mediante identificação por matrícula e CPF, com um voto por policial militar.`,
      `Foram indicados pelo Comando: ${e.candidatos.map((c) => `${c.posto ?? ""} ${c.nome}${c.motivo ? ` (${c.motivo})` : ""}`).join("; ")}.`,
      `Apurados ${e.total_votos} voto(s), o resultado foi: ${(e.resultado ?? []).map((r) => `${nomeCand(r.policial_id)}: ${r.votos} voto(s)`).join("; ")}.`,
      e.vencedor_id ? `Foi eleito(a) o(a) ${e.vencedor_posto ?? ""} ${e.vencedor_nome}, matrícula nº ${fmtMatricula(e.vencedor_matricula)}, com ${e.votos_vencedor ?? 0} voto(s)` +
        `${e.justificativa ? `. Observação: ${e.justificativa}` : ""}.` : "Não houve eleito.",
      "Nada mais havendo a tratar, lavrou-se a presente ata.",
    ] : [
      `O Comando da ${opm.nome_oficial} DESIGNA o(a) ${e.vencedor_posto ?? ""} ${e.vencedor_nome}, matrícula nº ${fmtMatricula(e.vencedor_matricula)}, como ${titulo}.`,
      e.justificativa ? `Justificativa: ${e.justificativa}` : "Designação feita diretamente pelo Comando da unidade.",
      "Publique-se em Boletim Interno e registre-se nos assentamentos funcionais do(a) designado(a).",
    ];
    return emitir({ tipo: "ELEICAO", formato, titulo: e.modo === "votacao" ? "ATA DE ELEIÇÃO DO PM PADRÃO" : "DESIGNAÇÃO DO PM PADRÃO", subtitulo: titulo,
      arquivo: `PM_Padrao_${e.periodo === "mes" ? `${e.mes}-${e.ano}` : e.ano}_${e.categoria}`, policialId: e.vencedor_id,
      texto: { paragrafos: par, assinatura: { nome: [opm.comandante_posto, opm.comandante_nome].filter(Boolean).join(" "), cargo: `Comandante da ${opm.sigla ?? opm.nome_oficial}` } } });
  };

  const venc = efetivo.find((p) => p.id === e.vencedor_id);
  const msg = `${titulo}\nVote pelo link abaixo usando sua matrícula e CPF (um voto por policial):\n${link}`;

  return (
    <Cartao titulo={titulo} sub={e.modo === "votacao" ? `Votação do efetivo • criada em ${fmtData(e.created_at)}${e.fecha_em ? ` • até ${fmtDataHora(e.fecha_em)}` : ""}` : "Designação pelo Comando"}
      acoes={<Selo cor={aberta ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-stone-100 text-stone-600 ring-stone-200"}>{aberta ? "Votação aberta" : "Encerrada"}</Selo>}>
      {e.vencedor_id && (
        <div className="mb-3 flex items-center gap-3 rounded-xl bg-storm-dark p-3 text-white">
          <Foto url={fotoUrl(venc)} nome={e.vencedor_nome ?? ""} tamanho="size-14" />
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-caqui-200"><Trophy className="size-3.5" /> Eleito</p>
            <p className="truncate text-lg font-bold">{e.vencedor_posto} {e.vencedor_nome}</p>
            <p className="text-xs text-caqui-200">Mat. {fmtMatricula(e.vencedor_matricula)}{e.modo === "votacao" ? ` • ${e.votos_vencedor ?? 0} de ${e.total_votos} voto(s)` : ""}</p>
          </div>
        </div>
      )}
      {e.modo === "votacao" && (
        <ul className="space-y-1.5">
          {e.candidatos.map((c) => {
            const v = votos(c.policial_id), pct = total ? Math.round((v / total) * 100) : 0;
            return (
              <li key={c.policial_id} className="rounded-lg bg-fundo px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-storm-dark">{c.posto} {c.nome_guerra || c.nome}</span>
                  {e.vencedor_id === c.policial_id && <Crown className="size-4 text-amber-600" />}
                  {(comando || !aberta) && <span className="ml-auto text-xs font-semibold text-storm">{v} voto(s)</span>}
                </div>
                {c.motivo && <p className="text-xs text-caqui-claro">{c.motivo}</p>}
                {(comando || !aberta) && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-caqui-100"><div className="h-full bg-caqui" style={{ width: `${pct}%` }} /></div>}
              </li>
            );
          })}
        </ul>
      )}
      {e.modo === "designacao" && e.justificativa && <p className="text-sm text-storm"><strong>Justificativa:</strong> {e.justificativa}</p>}
      {e.modo === "votacao" && comando && ap && aberta && (
        <p className="mt-2 flex items-center gap-1 text-xs text-storm"><BarChart3 className="size-3.5" /> Parcial: {ap.total} de {ap.eleitores} policiais já votaram
          <button className="ml-1 rounded p-0.5 hover:bg-caqui-100" onClick={atualizar} aria-label="Atualizar parcial"><RefreshCw className="size-3.5" /></button></p>
      )}

      {desempate && comando && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-semibold text-amber-900">Desempate pelo Comando: escolha o eleito</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {desempate.map((pid) => { const c = e.candidatos.find((x) => x.policial_id === pid);
              return <Botao key={pid} variante="secundario" carregando={ocupado} onClick={() => encerrar(pid)}>{c?.posto} {c?.nome_guerra || c?.nome}</Botao>; })}
          </div>
        </div>
      )}
      {!aberta && e.modo === "votacao" && !e.vencedor_id && comando && !desempate && (
        <Botao variante="secundario" className="mt-3" onClick={() => {
          const r = e.resultado ?? []; const max = r[0]?.votos ?? 0;
          setDesempate(max ? r.filter((x) => x.votos === max).map((x) => x.policial_id) : e.candidatos.map((c) => c.policial_id));
        }}>Definir eleito (desempate)</Botao>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-caqui-100 pt-3">
        {e.modo === "votacao" && aberta && (<>
          <Botao variante="secundario" icone={<Copy className="size-4" />} onClick={async () => { await navigator.clipboard.writeText(link); toast("Link da votação copiado."); }}>Copiar link</Botao>
          <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer"><Botao variante="secundario" icone={<MessageCircle className="size-4" />}>WhatsApp</Botao></a>
          <a href={link} target="_blank" rel="noreferrer"><Botao variante="fantasma" icone={<ExternalLink className="size-4" />}>Abrir</Botao></a>
          {comando && <Botao variante="escuro" carregando={ocupado} icone={<Lock className="size-4" />} onClick={() => encerrar()}>Encerrar e apurar</Botao>}
        </>)}
        {!aberta && e.modo === "votacao" && comando && <Botao variante="fantasma" icone={<RefreshCw className="size-4" />} onClick={reabrir}>Reabrir</Botao>}
        {e.vencedor_id && <Exportar onExportar={ata} formatos={["pdf", "docx"]} rotulo={e.modo === "votacao" ? "Ata" : "Designação"} />}
        {comando && <Botao variante="perigo" className="ml-auto" icone={<Trash2 className="size-4" />}
          onClick={async () => { if (confirmar(`Excluir "${titulo}"${e.total_votos || ap?.total ? " e todos os votos" : ""}?`)) { try { await excluir("eleicoes", e.id); } catch (er) { toast((er as Error).message, "erro"); } } }}>Excluir</Botao>}
      </div>
    </Cartao>
  );
}

// -------------------------------------------------------------------
function Galeria() {
  const { eleicoes, efetivo, fotoUrl } = useApp();
  const eleitos = eleicoes.filter((e) => e.status === "encerrada" && e.vencedor_id);
  const anos = [...new Set(eleitos.map((e) => e.ano))].sort((a, b) => b - a);
  if (!eleitos.length) return <Cartao><Vazio icone={<Trophy />} titulo="Nenhum eleito ainda" texto="Os eleitos aparecem aqui e ficam guardados no histórico da unidade." /></Cartao>;
  return (
    <div className="space-y-6">
      {anos.map((ano) => (
        <section key={ano}>
          <h2 className="mb-3 text-lg font-bold text-storm-dark">{ano}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {eleitos.filter((e) => e.ano === ano).sort((a, b) => (a.periodo === "ano" ? -1 : 1) - (b.periodo === "ano" ? -1 : 1) || (b.mes ?? 0) - (a.mes ?? 0) || a.categoria.localeCompare(b.categoria))
              .map((e) => {
                const p = efetivo.find((x) => x.id === e.vencedor_id);
                return (
                  <div key={e.id} className={cx("flex gap-3 rounded-xl border p-3 shadow-sm", e.periodo === "ano" ? "border-amber-300 bg-amber-50" : "border-caqui-100 bg-white")}>
                    <Foto url={fotoUrl(p)} nome={e.vencedor_nome ?? ""} tamanho="size-16" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-caqui">{e.periodo === "ano" ? `PM Padrão do Ano ${e.ano}` : `${MESES[(e.mes ?? 1) - 1]}/${e.ano}`}</p>
                      <p className="text-xs font-semibold text-storm">{NOME_CATEGORIA[e.categoria]}</p>
                      <p className="truncate font-bold text-storm-dark">{e.vencedor_posto} {p?.nome_guerra || e.vencedor_nome}</p>
                      <p className="text-[11px] text-caqui-claro">{e.modo === "votacao" ? `${e.votos_vencedor ?? 0} voto(s)` : "Designado pelo Comando"}</p>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
