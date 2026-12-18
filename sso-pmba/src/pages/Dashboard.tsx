import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, CalendarDays, Cake, CarFront, ClipboardCheck, HeartPulse, LayoutDashboard, ShieldCheck, Users } from "lucide-react";
import { useApp } from "@/context/AppData";
import { useAlertas } from "@/components/Layout";
import { Cabecalho, Cartao, Kpi, Selo, cx, Selecao } from "@/components/ui";
import { addDias, diffDias, fmtData, hojeISO, MESES, MESES_CURTOS, parseISO } from "@/lib/format";
import { grupoStatus, statusFerias, feriasFim } from "@/lib/status";

const COR = { primaria: "#4A463C", secundaria: "#5D5953", destaque: "#7D7364", suave: "#90816A" };
const CORES_GRUPO: Record<string, string> = { Prontos: "#4A463C", "Férias": "#90816A", Afastados: "#C2A878" };

export default function Dashboard() {
  const { efetivo, mp, status, ferias, afastamentos, tiposMap, polMap } = useApp();
  const nav = useNavigate();
  const alertas = useAlertas();
  const hoje = hojeISO();
  const anoAtual = new Date().getFullYear();
  const [exercicio, setExercicio] = useState(() => {
    const anos = [...new Set(ferias.map((f) => f.exercicio))].sort();
    return anos.includes(anoAtual + 1) ? anoAtual + 1 : anos.at(-1) ?? anoAtual;
  });
  const [mesAniv, setMesAniv] = useState(new Date().getMonth());

  const aprovados = useMemo(() => efetivo.filter((p) => p.situacao_cadastro === "aprovado"), [efetivo]);
  const comStatus = useMemo(() => aprovados.map((p) => ({ p, s: status(p) })), [aprovados, status]);

  const porPosto = useMemo(() => {
    const m = new Map<string, number>();
    aprovados.forEach((p) => m.set(p.posto_id ?? "", (m.get(p.posto_id ?? "") ?? 0) + 1));
    return [...m.entries()]
      .map(([id, qtd]) => ({ id, sigla: (mp.get(id)?.sigla ?? "Sem posto").replace(" PM", ""), peso: mp.get(id)?.peso ?? 9e9, qtd }))
      .sort((a, b) => a.peso - b.peso);
  }, [aprovados, mp]);

  const porGrupo = useMemo(() => {
    const g: Record<string, number> = { Prontos: 0, "Férias": 0, Afastados: 0 };
    comStatus.forEach(({ s }) => { g[grupoStatus(s)] += 1; });
    return Object.entries(g).map(([nome, valor]) => ({ nome, valor }));
  }, [comStatus]);

  const feriasMes = useMemo(() => {
    const base = MESES_CURTOS.map((m, i) => ({ mes: m, idx: i + 1, programados: 0, pedidos: 0 }));
    ferias.filter((f) => f.exercicio === exercicio).forEach((f) => {
      if (f.data_inicio && f.status !== "Indeferido" && f.status !== "Aguardando Análise") base[parseISO(f.data_inicio)!.getMonth()].programados += 1;
      else if (f.status === "Aguardando Análise" && f.opcoes[0]) base[f.opcoes[0].mes - 1].pedidos += 1;
    });
    return base;
  }, [ferias, exercicio]);
  const exercicios = useMemo(() => [...new Set([anoAtual, anoAtual + 1, ...ferias.map((f) => f.exercicio)])].sort(), [ferias, anoAtual]);

  const aniversariantes = useMemo(() => aprovados.filter((p) => p.data_nascimento && parseISO(p.data_nascimento)!.getMonth() === mesAniv)
    .sort((a, b) => parseISO(a.data_nascimento)!.getDate() - parseISO(b.data_nascimento)!.getDate()), [aprovados, mesAniv]);

  const retornos = useMemo(() => {
    const lista: { nome: string; tipo: string; retorno: string; dias: number }[] = [];
    afastamentos.forEach((a) => {
      const r = addDias(a.data_fim, 1), d = diffDias(hoje, r);
      const p = polMap.get(a.policial_id);
      if (p && d >= 0 && d <= 15) lista.push({ nome: `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_guerra ?? p.nome_completo}`, tipo: tiposMap.get(a.tipo_id)?.nome ?? "", retorno: r, dias: d });
    });
    ferias.forEach((f) => {
      if (statusFerias(f) !== "Em Férias") return;
      const r = addDias(feriasFim(f)!, 1), d = diffDias(hoje, r);
      const p = polMap.get(f.policial_id);
      if (p && d >= 0 && d <= 15) lista.push({ nome: `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_guerra ?? p.nome_completo}`, tipo: "Férias", retorno: r, dias: d });
    });
    return lista.sort((a, b) => a.dias - b.dias);
  }, [afastamentos, ferias, polMap, mp, tiposMap, hoje]);

  const vencimentos = useMemo(() => {
    const lista: { nome: string; doc: string; data: string; dias: number }[] = [];
    aprovados.forEach((p) => {
      const nome = `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_guerra ?? p.nome_completo}`;
      if (p.cnh_validade) { const d = diffDias(hoje, p.cnh_validade); if (d <= 60) lista.push({ nome, doc: `CNH ${p.cnh_categoria ?? ""}${p.recebe_cet ? " • CET" : ""}`, data: p.cnh_validade, dias: d }); }
      if (p.taf_validade) { const d = diffDias(hoje, p.taf_validade); if (d <= 30) lista.push({ nome, doc: "TAF", data: p.taf_validade, dias: d }); }
    });
    return lista.sort((a, b) => a.dias - b.dias);
  }, [aprovados, mp, hoje]);

  const pendentes = efetivo.length - aprovados.length;
  const motoristasCet = aprovados.filter((p) => p.recebe_cet).length;
  const tooltip = { contentStyle: { borderRadius: 8, border: "1px solid #E9E4DB", fontSize: 12 }, cursor: { fill: "#F4F1EC" } };

  return (
    <>
      <Cabecalho titulo="Painel de Comando" sub={`Situação do efetivo em ${fmtData(hoje)} • clique nos gráficos para detalhar`} icone={<LayoutDashboard />} />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi rotulo="Efetivo" valor={aprovados.length} icone={<Users />} onClick={() => nav("/peculio")} />
        <Kpi rotulo="Prontos" valor={porGrupo[0].valor} icone={<ShieldCheck />} destaque="bg-emerald-700 text-white" onClick={() => nav("/peculio?grupo=Prontos")}
          sub={aprovados.length ? `${Math.round((porGrupo[0].valor / aprovados.length) * 100)}% do efetivo` : undefined} />
        <Kpi rotulo="Em férias" valor={porGrupo[1].valor} icone={<CalendarDays />} destaque="bg-caqui-claro text-white" onClick={() => nav("/peculio?grupo=F%C3%A9rias")} />
        <Kpi rotulo="Afastados" valor={porGrupo[2].valor} icone={<HeartPulse />} destaque="bg-amber-600 text-white" onClick={() => nav("/peculio?grupo=Afastados")} />
        <Kpi rotulo="Motoristas CET" valor={motoristasCet} icone={<CarFront />} destaque="bg-storm text-white" onClick={() => nav("/mapas")} />
        <Kpi rotulo="A conferir" valor={pendentes} icone={<ClipboardCheck />} destaque={pendentes ? "bg-red-700 text-white" : undefined} onClick={() => nav("/peculio?situacao=pendente")} sub="cadastros do portal" />
      </div>

      {alertas.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="mb-1.5 flex items-center gap-2 text-sm font-bold text-amber-900"><AlertTriangle className="size-4" /> Alertas do RH</p>
          <ul className="flex flex-wrap gap-2">
            {alertas.map((a, i) => (
              <li key={i}><button onClick={() => nav(a.to)} className="rounded-full bg-white px-3 py-1 text-xs font-medium text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">{a.texto}</button></li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <Cartao titulo="Efetivo por Posto/Graduação" sub="Ordem de precedência • clique para abrir no Pecúlio" className="xl:col-span-2">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={porPosto} margin={{ top: 16, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#E9E4DB" />
                <XAxis dataKey="sigla" tick={{ fontSize: 11, fill: COR.secundaria }} interval={0} angle={-25} textAnchor="end" height={50} tickLine={false} axisLine={{ stroke: "#D6CEC0" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: COR.secundaria }} tickLine={false} axisLine={false} />
                <Tooltip {...tooltip} formatter={(v) => [v, "Policiais"]} />
                <Bar dataKey="qtd" radius={[4, 4, 0, 0]} maxBarSize={44} label={{ position: "top", fontSize: 11, fill: COR.primaria, fontWeight: 600 }}>
                  {porPosto.map((d) => <Cell key={d.id} fill={COR.primaria} className="cursor-pointer hover:opacity-80" onClick={() => nav(`/peculio?posto=${d.id}`)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>

        <Cartao titulo="Situação atual" sub="Prontos × Férias × Afastados">
          <div className="relative h-56">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={porGrupo} dataKey="valor" nameKey="nome" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="#fff" strokeWidth={2}>
                  {porGrupo.map((d) => <Cell key={d.nome} fill={CORES_GRUPO[d.nome]} className="cursor-pointer" onClick={() => nav(`/peculio?grupo=${encodeURIComponent(d.nome)}`)} />)}
                </Pie>
                <Tooltip contentStyle={tooltip.contentStyle} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div><p className="text-3xl font-bold text-storm-dark">{aprovados.length}</p><p className="text-[11px] font-semibold uppercase text-caqui-claro">efetivo</p></div>
            </div>
          </div>
          <ul className="mt-2 space-y-1.5">
            {porGrupo.map((g) => (
              <li key={g.nome}>
                <button onClick={() => nav(`/peculio?grupo=${encodeURIComponent(g.nome)}`)} className="flex w-full items-center justify-between rounded-md px-2 py-1 text-sm hover:bg-fundo">
                  <span className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: CORES_GRUPO[g.nome] }} />{g.nome}</span>
                  <span className="font-semibold tabular-nums text-storm-dark">{g.valor}</span>
                </button>
              </li>
            ))}
          </ul>
        </Cartao>

        <Cartao titulo="Previsão mensal de férias" sub="Programados e 1ª opção pendente • clique no mês" className="xl:col-span-2"
          acoes={<Selecao value={exercicio} onChange={(e) => setExercicio(Number(e.target.value))} className="!w-28 !py-1">{exercicios.map((a) => <option key={a}>{a}</option>)}</Selecao>}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={feriasMes} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#E9E4DB" />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: COR.secundaria }} tickLine={false} axisLine={{ stroke: "#D6CEC0" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: COR.secundaria }} tickLine={false} axisLine={false} />
                <Tooltip {...tooltip} />
                <Bar dataKey="programados" name="Programados" stackId="a" fill={COR.primaria} maxBarSize={36}>
                  {feriasMes.map((d) => <Cell key={d.mes} className="cursor-pointer" onClick={() => nav(`/ferias?exercicio=${exercicio}&mes=${d.idx}`)} />)}
                </Bar>
                <Bar dataKey="pedidos" name="Pedidos (1ª opção)" stackId="a" fill={COR.suave} radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {feriasMes.map((d) => <Cell key={d.mes} className="cursor-pointer" onClick={() => nav(`/ferias?exercicio=${exercicio}&mes=${d.idx}`)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-xs text-storm">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-storm-dark" />Programados</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-caqui-claro" />Pedidos aguardando análise (1ª opção)</span>
          </div>
        </Cartao>

        <Cartao titulo="Aniversariantes" acoes={<Selecao value={mesAniv} onChange={(e) => setMesAniv(Number(e.target.value))} className="!w-36 !py-1">{MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}</Selecao>}>
          <ul className="max-h-64 divide-y divide-caqui-100 overflow-y-auto">
            {aniversariantes.length === 0 && <li className="py-6 text-center text-sm text-caqui-claro">Nenhum aniversariante.</li>}
            {aniversariantes.map((p) => {
              const d = parseISO(p.data_nascimento)!;
              const hojeAniv = d.getMonth() === new Date().getMonth() && d.getDate() === new Date().getDate();
              return (
                <li key={p.id} className={cx("flex items-center gap-3 py-2", hojeAniv && "rounded-md bg-caqui-50 px-2")}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-caqui-100 text-sm font-bold text-storm-dark">{String(d.getDate()).padStart(2, "0")}</span>
                  <span className="min-w-0 text-sm"><span className="block truncate font-semibold text-storm-dark">{mp.get(p.posto_id ?? "")?.sigla} {p.nome_guerra ?? p.nome_completo}</span>
                    <span className="text-xs text-caqui-claro">Mat. {p.matricula}</span></span>
                  {hojeAniv && <Cake className="ml-auto size-4 text-caqui" />}
                </li>
              );
            })}
          </ul>
        </Cartao>

        <Cartao titulo="Retornos de afastamento / férias" sub="Próximos 15 dias">
          <ul className="max-h-64 divide-y divide-caqui-100 overflow-y-auto">
            {retornos.length === 0 && <li className="py-6 text-center text-sm text-caqui-claro">Nenhum retorno previsto.</li>}
            {retornos.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0"><span className="block truncate font-semibold text-storm-dark">{r.nome}</span><span className="text-xs text-caqui-claro">{r.tipo} • retorno {fmtData(r.retorno)}</span></span>
                <Selo cor={r.dias <= 3 ? "bg-red-50 text-red-700 ring-red-200" : "bg-caqui-100 text-storm-dark ring-caqui-200"}>{r.dias === 0 ? "hoje" : `${r.dias}d`}</Selo>
              </li>
            ))}
          </ul>
        </Cartao>

        <Cartao titulo="Vencimento de CNH / TAF" sub="CNH em 60 dias • TAF em 30 dias">
          <ul className="max-h-64 divide-y divide-caqui-100 overflow-y-auto">
            {vencimentos.length === 0 && <li className="py-6 text-center text-sm text-caqui-claro">Nada vencendo.</li>}
            {vencimentos.map((v, i) => (
              <li key={i} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0"><span className="block truncate font-semibold text-storm-dark">{v.nome}</span><span className="text-xs text-caqui-claro">{v.doc} • {fmtData(v.data)}</span></span>
                <Selo cor={v.dias < 0 ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-800 ring-amber-200"}>{v.dias < 0 ? "vencida" : `${v.dias}d`}</Selo>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
    </>
  );
}
