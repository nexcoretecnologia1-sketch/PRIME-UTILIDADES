import { useMemo, useState } from "react";
import { SeloUnidade } from "@/components/SeloUnidade";
import { useSearchParams } from "react-router-dom";
import { CalendarCheck2, CalendarDays, Plus, Trash2 } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import type { Ferias as TFerias, OpcaoFerias, Parcelamento } from "@/lib/types";
import { AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, Modal, Selecao, Selo, Vazio, confirmar, cx } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { fmtData, MESES, MESES_CURTOS, parseISO, fmtMatricula } from "@/lib/format";
import { feriasFim, statusFerias } from "@/lib/status";
import { ordenarPor } from "@/lib/hierarquia";

export const PARCELAMENTOS: { v: Parcelamento; rotulo: string; primeira: number }[] = [
  { v: "30", rotulo: "Integral (30 dias)", primeira: 30 },
  { v: "15+15", rotulo: "2 períodos (15 + 15)", primeira: 15 },
  { v: "10+20", rotulo: "2 períodos (10 + 20)", primeira: 10 },
  { v: "20+10", rotulo: "2 períodos (20 + 10)", primeira: 20 },
  { v: "10+10+10", rotulo: "3 períodos (10 + 10 + 10)", primeira: 10 },
];

function mesDaFerias(f: TFerias): number | null {
  if (f.data_inicio && f.status !== "Aguardando Análise" && f.status !== "Indeferido") return parseISO(f.data_inicio)!.getMonth() + 1;
  return null;
}

export default function Ferias() {
  const { ferias, efetivo, polMap, mp, postos_graduacoes, emitir, opm, somenteLeitura, unidadeDe, visao } = useApp();
  const organico = visao === "organico";
  const [params, setParams] = useSearchParams();
  const anoAtual = new Date().getFullYear();
  const exercicio = Number(params.get("exercicio")) || (ferias.some((f) => f.exercicio === anoAtual + 1) ? anoAtual + 1 : anoAtual);
  const mesFiltro = Number(params.get("mes")) || 0;
  const statusFiltro = params.get("status") ?? "";
  const setP = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n, { replace: true }); };
  const [analisando, setAnalisando] = useState<TFerias | null>(null);
  const [nova, setNova] = useState(false);

  const aprovados = efetivo.filter((p) => p.situacao_cadastro === "aprovado");
  const doExercicio = useMemo(() => ordenarPor(ferias.filter((f) => f.exercicio === exercicio), (f) => polMap.get(f.policial_id), postos_graduacoes),
    [ferias, exercicio, polMap, postos_graduacoes]);

  // Carga por mês: programados + pedidos (1ª opção) — evita desfalque
  const carga = useMemo(() => {
    const c = Array.from({ length: 12 }, () => ({ prog: 0, ped: 0 }));
    doExercicio.forEach((f) => {
      const m = mesDaFerias(f);
      if (m) c[m - 1].prog += 1;
      else if (f.status === "Aguardando Análise" && f.opcoes[0]) c[f.opcoes[0].mes - 1].ped += 1;
    });
    return c;
  }, [doExercicio]);
  // Visão do orgânico: programados de cada mês divididos por unidade
  const cargaUnidade = useMemo(() => {
    const c = Array.from({ length: 12 }, () => new Map<string, number>());
    if (!organico) return c;
    doExercicio.forEach((f) => {
      const m = mesDaFerias(f);
      const u = unidadeDe(polMap.get(f.policial_id)?.opm_id);
      if (m && u) c[m - 1].set(u, (c[m - 1].get(u) ?? 0) + 1);
    });
    return c;
  }, [doExercicio, organico, unidadeDe, polMap]);
  const limite = Math.max(1, Math.ceil(aprovados.length / 12));

  const lista = doExercicio.filter((f) => {
    if (statusFiltro && statusFerias(f) !== statusFiltro) return false;
    if (mesFiltro) {
      const m = mesDaFerias(f);
      if (m !== mesFiltro && !(f.status === "Aguardando Análise" && f.opcoes.some((o) => o.mes === mesFiltro))) return false;
    }
    return true;
  });
  const semSolicitacao = aprovados.filter((p) => !doExercicio.some((f) => f.policial_id === p.id));

  const exportar = (formato: Formato) => {
    const prog = doExercicio.filter((f) => f.data_inicio && f.status !== "Indeferido" && f.status !== "Aguardando Análise");
    return emitir({
      tipo: "PLANO_FERIAS", formato, arquivo: `Plano_Ferias_${exercicio}`, titulo: `Plano Anual de Férias — Exercício ${exercicio}`,
      subtitulo: `${prog.length} período(s) programado(s) • ${doExercicio.filter((f) => f.status === "Aguardando Análise").length} aguardando análise • ${semSolicitacao.length} sem solicitação`,
      tabela: {
        colunas: [
          { key: "n", label: "Nº", largura: 0.45, centro: true }, ...(organico ? [{ key: "unid", label: "Unidade", largura: 1.1 }] : []),
          { key: "posto", label: "Posto/Grad.", largura: 1.2 },
          { key: "nome", label: "Nome", largura: 3 }, { key: "mat", label: "Matrícula", largura: 1.1 },
          { key: "mes", label: "Mês", largura: 1 }, { key: "per", label: "Período de gozo", largura: 2 },
          { key: "dias", label: "Dias", largura: 0.55, centro: true }, { key: "parc", label: "Parcel.", largura: 0.9 },
          { key: "op", label: "Opção", largura: 0.9, centro: true }, { key: "bol", label: "Boletim", largura: 1.3 }, { key: "st", label: "Status", largura: 1.2 },
        ],
        linhas: prog.map((f, i) => {
          const p = polMap.get(f.policial_id)!;
          return { n: String(i + 1), unid: unidadeDe(p.opm_id) ?? "", posto: mp.get(p.posto_id ?? "")?.sigla ?? "", nome: p.nome_completo, mat: fmtMatricula(p.matricula),
            mes: MESES[parseISO(f.data_inicio)!.getMonth()], per: `${fmtData(f.data_inicio)} a ${fmtData(feriasFim(f))}`, dias: String(f.dias ?? ""),
            parc: f.parcelamento, op: f.opcao_escolhida ? `${f.opcao_escolhida}ª` : "Altern.", bol: f.boletim ?? "", st: statusFerias(f) };
        }),
        paisagem: true,
        notas: [`Distribuição mensal: ${MESES_CURTOS.map((m, i) => `${m} ${carga[i].prog}`).join(" • ")}`],
        assinaturas: [
          { nome: [opm?.chefe_p1_posto, opm?.chefe_p1_nome].filter(Boolean).join(" "), cargo: "Chefe da P1 / Seção de Pessoal" },
          { nome: [opm?.comandante_posto, opm?.comandante_nome].filter(Boolean).join(" "), cargo: "Comandante da Unidade" },
        ],
      },
    });
  };

  const exercicios = [...new Set([anoAtual, anoAtual + 1, ...ferias.map((f) => f.exercicio)])].sort();

  return (
    <>
      <Cabecalho titulo="Plano Anual de Férias" icone={<CalendarDays />} sub="O PM envia 3 opções pelo portal • o RH escolhe 1 e programa"
        acoes={<>
          <Selecao value={exercicio} onChange={(e) => setP("exercicio", e.target.value)} className="!w-32" aria-label="Exercício">
            {exercicios.map((a) => <option key={a} value={a}>Exercício {a}</option>)}
          </Selecao>
          {!somenteLeitura && <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => setNova(true)}>Lançar pelo RH</Botao>}
          <Exportar onExportar={exportar} rotulo="Plano anual" />
        </>} />

      <Cartao titulo="Mapa de efetivo em férias por mês" sub={`Referência para evitar desfalque: até ${limite} por mês (efetivo ÷ 12) • clique para filtrar`} className="mb-4">
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
          {MESES_CURTOS.map((m, i) => {
            const c = carga[i], total = c.prog + c.ped, nivel = total / limite;
            return (
              <button key={m} onClick={() => setP("mes", mesFiltro === i + 1 ? "" : String(i + 1))}
                className={cx("rounded-xl border p-2.5 text-left transition", mesFiltro === i + 1 ? "border-storm-dark ring-2 ring-storm-dark" : "border-caqui-100 hover:border-caqui",
                  nivel > 1.25 ? "bg-red-50" : nivel > 1 ? "bg-amber-50" : "bg-white")}>
                <p className="text-xs font-bold text-storm">{m}</p>
                <p className="text-xl font-bold tabular-nums text-storm-dark">{c.prog}</p>
                <p className="text-[11px] text-caqui-claro">+{c.ped} pedido(s)</p>
                {cargaUnidade[i].size > 0 && (
                  <p className="mt-0.5 text-[10px] leading-tight text-sky-900" data-testid={`mes-unidades-${i + 1}`}>
                    {[...cargaUnidade[i]].sort((a, b) => b[1] - a[1]).map(([u, n]) => (
                      <span key={u} className="flex justify-between gap-1"><span className="truncate">{u}</span><b className="tabular-nums">{n}</b></span>))}
                  </p>
                )}
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-caqui-100">
                  <div className={cx("h-full rounded-full", nivel > 1.25 ? "bg-red-600" : nivel > 1 ? "bg-amber-500" : "bg-storm-dark")} style={{ width: `${Math.min(100, nivel * 100)}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </Cartao>

      <Cartao className="[&>div]:p-0" titulo={`Solicitações — exercício ${exercicio}${mesFiltro ? ` • ${MESES[mesFiltro - 1]}` : ""}`}
        acoes={<Selecao value={statusFiltro} onChange={(e) => setP("status", e.target.value)} className="!w-48 !py-1.5" aria-label="Status">
          <option value="">Todos os status</option>{["Aguardando Análise", "Programado", "Em Férias", "Concluído", "Indeferido"].map((s) => <option key={s}>{s}</option>)}
        </Selecao>}>
        {lista.length === 0 ? <Vazio icone={<CalendarDays />} titulo="Nenhuma solicitação" texto="Os policiais enviam as 3 opções pelo Portal do PM." /> : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Policial</th><th>Parcelamento</th><th>1ª opção</th><th>2ª opção</th><th>3ª opção</th><th>Período definido</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {lista.map((f) => {
                  const p = polMap.get(f.policial_id);
                  const st = statusFerias(f);
                  return (
                    <tr key={f.id}>
                      <td><span className="font-semibold text-storm-dark">{mp.get(p?.posto_id ?? "")?.sigla}</span> {p?.nome_guerra ?? p?.nome_completo}<SeloUnidade opmId={p?.opm_id} />
                        <span className="block text-xs text-caqui-claro">Mat. {fmtMatricula(p?.matricula)}</span></td>
                      <td className="whitespace-nowrap">{f.parcelamento}</td>
                      {[0, 1, 2].map((i) => {
                        const o = f.opcoes[i];
                        return <td key={i}>{o ? (
                          <span className={cx("inline-flex flex-col rounded-md px-2 py-0.5", f.opcao_escolhida === i + 1 && "bg-storm-dark text-white")}>
                            <span className="font-semibold">{MESES_CURTOS[o.mes - 1]}</span>
                            {o.inicio && <span className="text-[11px] opacity-80">a partir de {fmtData(o.inicio)}</span>}
                            <span className={cx("text-[10px]", f.opcao_escolhida === i + 1 ? "text-caqui-200" : "text-caqui-claro")}>{carga[o.mes - 1].prog} programado(s)</span>
                          </span>) : "—"}</td>;
                      })}
                      <td className="whitespace-nowrap">{f.data_inicio ? <>{fmtData(f.data_inicio)} a {fmtData(feriasFim(f))}<span className="block text-xs text-caqui-claro">{f.dias} dias{f.opcao_escolhida === 0 ? " • alternativa do RH" : ""}</span></> : "—"}</td>
                      <td><Selo>{st}</Selo></td>
                      <td>{!somenteLeitura && <Botao variante={f.status === "Aguardando Análise" ? "primario" : "secundario"} className="!px-2.5 !py-1.5 !text-xs" onClick={() => setAnalisando(f)}>
                        {f.status === "Aguardando Análise" ? "Analisar" : "Editar"}</Botao>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {semSolicitacao.length > 0 && (
        <Cartao className="mt-4" titulo={`Sem solicitação no exercício ${exercicio}`} sub={`${semSolicitacao.length} policial(is) — reenvie o link do portal ou lance pelo RH`}>
          <div className="flex flex-wrap gap-1.5">
            {semSolicitacao.map((p) => <Selo key={p.id} cor="bg-fundo text-storm ring-caqui-100">{mp.get(p.posto_id ?? "")?.sigla} {p.nome_guerra ?? p.nome_completo}</Selo>)}
          </div>
        </Cartao>
      )}

      {analisando && <AnaliseFerias f={analisando} carga={carga} limite={limite} aoFechar={() => setAnalisando(null)} />}
      {nova && <NovaFerias exercicio={exercicio} aoFechar={() => setNova(false)} />}
    </>
  );
}

function AnaliseFerias({ f, carga, limite, aoFechar }: { f: TFerias; carga: { prog: number; ped: number }[]; limite: number; aoFechar: () => void }) {
  const { polMap, mp, salvar, excluir, toast, pode } = useApp();
  const p = polMap.get(f.policial_id);
  const primeira = PARCELAMENTOS.find((x) => x.v === f.parcelamento)?.primeira ?? 30;
  const inicioPadrao = (o?: OpcaoFerias) => o?.inicio ?? (o ? `${f.exercicio}-${String(o.mes).padStart(2, "0")}-01` : "");
  const [opcao, setOpcao] = useState<number>(f.opcao_escolhida ?? 1);
  const [inicio, setInicio] = useState(f.data_inicio ?? inicioPadrao(f.opcoes[0]));
  const [dias, setDias] = useState(f.dias ?? primeira);
  const [justificativa, setJust] = useState(f.justificativa ?? "");
  const [boletim, setBoletim] = useState(f.boletim ?? "");
  const [salvando, setSalvando] = useState(false);

  const escolher = (i: number) => { setOpcao(i); if (i > 0) setInicio(inicioPadrao(f.opcoes[i - 1])); };
  const confirmarProg = async (status: TFerias["status"]) => {
    if (status === "Programado" && !inicio) return toast("Informe a data de início.", "erro");
    if ((opcao === 0 || status === "Indeferido") && !justificativa.trim()) return toast("Justificativa obrigatória para alternativa ou indeferimento.", "erro");
    setSalvando(true);
    try {
      await salvar("ferias", { id: f.id, opcao_escolhida: status === "Indeferido" ? null : opcao, data_inicio: status === "Indeferido" ? null : inicio,
        dias: status === "Indeferido" ? null : dias, justificativa: justificativa || null, boletim: boletim || null, status });
      toast(status === "Programado" ? "Férias programadas." : "Solicitação indeferida.");
      aoFechar();
    } catch (e) { toast((e as Error).message, "erro"); } finally { setSalvando(false); }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Análise de férias — ${mp.get(p?.posto_id ?? "")?.sigla ?? ""} ${p?.nome_guerra ?? p?.nome_completo ?? ""}`}
      rodape={<>
        {pode("excluir") ? <Botao variante="perigo" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={async () => { if (confirmar("Excluir esta solicitação?")) { await excluir("ferias", f.id); aoFechar(); } }}>Excluir</Botao> : <span className="mr-auto" />}
        <Botao variante="secundario" carregando={salvando} onClick={() => confirmarProg("Indeferido")}>Indeferir</Botao>
        <Botao icone={<CalendarCheck2 className="size-4" />} carregando={salvando} onClick={() => confirmarProg("Programado")}>Confirmar programação</Botao>
      </>}>
      <p className="mb-3 text-sm text-storm">Exercício <strong>{f.exercicio}</strong> • parcelamento <strong>{f.parcelamento}</strong>. Escolha 1 das 3 opções do policial ou defina uma alternativa com justificativa.</p>
      <div className="grid gap-2 sm:grid-cols-4">
        {[1, 2, 3].map((i) => {
          const o = f.opcoes[i - 1];
          if (!o) return null;
          const c = carga[o.mes - 1].prog, cheio = c >= limite;
          return (
            <button key={i} type="button" onClick={() => escolher(i)}
              className={cx("rounded-xl border-2 p-3 text-left", opcao === i ? "border-storm-dark bg-caqui-50" : "border-caqui-100 hover:border-caqui")}>
              <p className="text-[11px] font-bold uppercase text-caqui-claro">{i}ª opção</p>
              <p className="text-lg font-bold text-storm-dark">{MESES[o.mes - 1]}</p>
              {o.inicio && <p className="text-xs text-storm">a partir de {fmtData(o.inicio)}</p>}
              <p className={cx("mt-1 text-xs font-semibold", cheio ? "text-red-700" : "text-emerald-700")}>{c} já programado(s){cheio ? " • mês cheio" : ""}</p>
            </button>
          );
        })}
        <button type="button" onClick={() => setOpcao(0)} className={cx("rounded-xl border-2 border-dashed p-3 text-left", opcao === 0 ? "border-storm-dark bg-caqui-50" : "border-caqui-200 hover:border-caqui")}>
          <p className="text-[11px] font-bold uppercase text-caqui-claro">Alternativa</p>
          <p className="text-sm font-bold text-storm-dark">Definida pelo RH</p>
          <p className="text-xs text-storm">exige justificativa</p>
        </button>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Campo rotulo="Data de início"><Entrada type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
        <Campo rotulo="Dias (1º período)"><Entrada type="number" min={1} max={30} value={dias} onChange={(e) => setDias(Number(e.target.value))} /></Campo>
        <Campo rotulo="Boletim (BIO/BGO)"><Entrada value={boletim} onChange={(e) => setBoletim(e.target.value)} placeholder="BIO nº 00/2027" /></Campo>
        <Campo rotulo={`Justificativa${opcao === 0 ? " *" : ""}`} className="sm:col-span-3"><AreaTexto rows={2} value={justificativa} onChange={(e) => setJust(e.target.value)} /></Campo>
      </div>
      <p className="mt-2 text-xs text-caqui-claro">Na data de início o status muda automaticamente para “Em Férias” e retorna para “Ativo” ao término.</p>
    </Modal>
  );
}

function NovaFerias({ exercicio, aoFechar }: { exercicio: number; aoFechar: () => void }) {
  const { efetivo, mp, ferias, salvar, toast } = useApp();
  const [pid, setPid] = useState("");
  const [parc, setParc] = useState<Parcelamento>("30");
  const [meses, setMeses] = useState([1, 2, 3]);
  const disponiveis = efetivo.filter((p) => p.situacao_cadastro === "aprovado" && !ferias.some((f) => f.policial_id === p.id && f.exercicio === exercicio));
  const gravar = async () => {
    if (!pid) return toast("Selecione o policial.", "erro");
    await salvar("ferias", { policial_id: pid, exercicio, parcelamento: parc, opcoes: meses.map((mes) => ({ mes })), status: "Aguardando Análise",
      opcao_escolhida: null, data_inicio: null, dias: null, justificativa: null, boletim: null });
    toast("Solicitação lançada.");
    aoFechar();
  };
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Lançar solicitação — exercício ${exercicio}`} rodape={<Botao onClick={gravar}>Lançar</Botao>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Policial" className="sm:col-span-2">
          <Selecao value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">Selecione…</option>
            {disponiveis.map((p) => <option key={p.id} value={p.id}>{mp.get(p.posto_id ?? "")?.sigla} {p.nome_completo} — {fmtMatricula(p.matricula)}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Parcelamento" className="sm:col-span-2">
          <Selecao value={parc} onChange={(e) => setParc(e.target.value as Parcelamento)}>{PARCELAMENTOS.map((x) => <option key={x.v} value={x.v}>{x.rotulo}</option>)}</Selecao>
        </Campo>
        {[0, 1, 2].map((i) => (
          <Campo key={i} rotulo={`${i + 1}ª opção`}>
            <Selecao value={meses[i]} onChange={(e) => setMeses((m) => m.map((x, j) => (j === i ? Number(e.target.value) : x)))}>
              {MESES.map((m, j) => <option key={m} value={j + 1}>{m}</option>)}
            </Selecao>
          </Campo>
        ))}
      </div>
    </Modal>
  );
}
