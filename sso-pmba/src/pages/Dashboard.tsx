import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AlertTriangle, ArrowUpRight, Briefcase, CalendarDays, Cake, Camera, CarFront, ClipboardCheck, HeartPulse, Radio, ShieldCheck,
  Tv, Users, UserRoundCheck,
} from "lucide-react";
import { useApp } from "@/context/AppData";
import { useAlertas } from "@/components/Layout";
import { Cartao, Selo, cx, Selecao } from "@/components/ui";
import { addDias, diffDias, fmtData, hojeISO, MESES, MESES_CURTOS, parseISO, fmtMatricula } from "@/lib/format";
import { ehCivil, grupoStatus, pendenciasCadastro, statusFerias, feriasFim } from "@/lib/status";
import { useCoresGrafico } from "@/lib/tema";

const semMovimento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Número que "conta" até o valor (efeito de painel vivo). */
function useContador(alvo: number, ms = 1100) {
  const [v, setV] = useState(() => (semMovimento() ? alvo : 0));
  const de = useRef(v);
  useEffect(() => {
    if (semMovimento()) { setV(alvo); return; }
    const inicio = performance.now(), origem = de.current;
    let raf = 0;
    const passo = (t: number) => {
      const k = Math.min(1, (t - inicio) / ms), e = 1 - Math.pow(1 - k, 3);
      const atual = Math.round(origem + (alvo - origem) * e);
      setV(atual); de.current = atual;
      if (k < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [alvo, ms]);
  return v;
}

function useRelogio() {
  const [d, setD] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setD(new Date()), 1000); return () => clearInterval(t); }, []);
  return d;
}

function Numero({ valor }: { valor: number }) {
  return <>{useContador(valor).toLocaleString("pt-BR")}</>;
}

/** Medidor circular de prontidão. */
function Medidor({ pct }: { pct: number }) {
  const r = 52, c = 2 * Math.PI * r;
  const [p, setP] = useState(semMovimento() ? pct : 0);
  useEffect(() => { const t = setTimeout(() => setP(pct), 120); return () => clearTimeout(t); }, [pct]);
  const v = useContador(pct);
  return (
    <div className="relative size-36 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(255 255 255 / .14)" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="url(#gpeMedidor)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} style={{ transition: "stroke-dashoffset 1.4s cubic-bezier(.2,.7,.2,1)" }} />
        <defs><linearGradient id="gpeMedidor" x1="0" x2="1"><stop offset="0" stopColor="#86EFAC" /><stop offset="1" stopColor="#E9E4DB" /></linearGradient></defs>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center text-white">
        <div><p className="text-4xl font-extrabold leading-none tabular-nums">{v}%</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[.18em] text-caqui-200">prontidão</p></div>
      </div>
    </div>
  );
}

function Tile({ rotulo, valor, total, icone, cor, onClick, sub, atraso }: {
  rotulo: string; valor: number; total?: number; icone: ReactNode; cor: string; onClick?: () => void; sub?: string; atraso: number;
}) {
  const pct = total ? Math.round((valor / total) * 100) : null;
  return (
    <button type="button" onClick={onClick} style={{ animationDelay: `${atraso}ms` }}
      className="surgir group relative overflow-hidden rounded-2xl border border-caqui-100 bg-white p-4 text-left shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg">
      <span className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full opacity-15 transition-transform duration-500 group-hover:scale-125" style={{ background: cor }} />
      <div className="relative flex items-start justify-between gap-2">
        <span className="grid size-10 place-items-center rounded-xl text-white shadow-sm" style={{ background: cor }}>{icone}</span>
        <ArrowUpRight className="size-4 text-caqui-claro opacity-0 transition group-hover:opacity-100" />
      </div>
      <p className="relative mt-3 text-3xl font-extrabold leading-none text-storm-dark tabular-nums"><Numero valor={valor} /></p>
      <p className="relative mt-1 truncate text-[11px] font-bold uppercase tracking-wider text-caqui-claro">{rotulo}</p>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-caqui-100">
        <div className="crescer-x h-full rounded-full" style={{ width: `${pct ?? 100}%`, background: cor, animationDelay: `${atraso + 200}ms` }} />
      </div>
      <p className="relative mt-1.5 text-[11px] text-storm">{sub ?? (pct !== null ? `${pct}% do efetivo` : "\u00a0")}</p>
    </button>
  );
}

export default function Dashboard() {
  const { efetivo, mp, status, ferias, afastamentos, tiposMap, polMap, setoresMap, opm, fotoUrl, unidadeDe, visao, rotuloVisao } = useApp();
  const organico = visao === "organico";
  const nav = useNavigate();
  const alertas = useAlertas();
  const cor = useCoresGrafico();
  const agora = useRelogio();
  const hoje = hojeISO();
  const anoAtual = new Date().getFullYear();
  const [exercicio, setExercicio] = useState(() => {
    const anos = [...new Set(ferias.map((f) => f.exercicio))].sort();
    return anos.includes(anoAtual + 1) ? anoAtual + 1 : anos.at(-1) ?? anoAtual;
  });
  const [mesAniv, setMesAniv] = useState(new Date().getMonth());

  const aprovados = useMemo(() => efetivo.filter((p) => p.situacao_cadastro === "aprovado"), [efetivo]);
  const comStatus = useMemo(() => aprovados.map((p) => ({ p, s: status(p) })), [aprovados, status]);
  // na visão do orgânico o nome leva a unidade, ex.: "SD PM SILVA (CIPRv/BRUMADO)"
  const nome = (p: { posto_id: string | null; nome_guerra: string | null; nome_completo: string; opm_id?: string }) => {
    const u = unidadeDe(p.opm_id);
    return `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_guerra ?? p.nome_completo}${u ? ` (${u})` : ""}`.trim();
  };

  const g = useMemo(() => {
    const r = { Prontos: 0, "Férias": 0, Afastados: 0 };
    comStatus.forEach(({ s }) => { r[grupoStatus(s)] += 1; });
    return r;
  }, [comStatus]);
  const porGrupo = [
    { nome: "Prontos", valor: g.Prontos, cor: cor.prontos },
    { nome: "Férias", valor: g["Férias"], cor: cor.ferias },
    { nome: "Afastados", valor: g.Afastados, cor: cor.afastados },
  ];
  const total = aprovados.length;
  const prontidao = total ? Math.round((g.Prontos / total) * 100) : 0;
  const civis = aprovados.filter((p) => ehCivil(p, mp)).length;

  const porPosto = useMemo(() => {
    const m = new Map<string, number>();
    // agrupa pela sigla (na visão do orgânico cada unidade tem seus próprios postos)
    const peso = new Map<string, number>();
    aprovados.forEach((p) => {
      const g = mp.get(p.posto_id ?? "");
      const k = g?.sigla ?? "";
      m.set(k, (m.get(k) ?? 0) + 1);
      if (g) peso.set(k, g.peso);
    });
    return [...m.entries()]
      .map(([id, qtd]) => ({ id, sigla: (id || "Sem posto").replace(" PM", ""), peso: peso.get(id) ?? 9e9, qtd }))
      .sort((a, b) => a.peso - b.peso);
  }, [aprovados, mp]);

  const porSetor = useMemo(() => {
    const m = new Map<string, { nome: string; total: number; prontos: number }>();
    comStatus.forEach(({ p, s }) => {
      // orgânico: prontidão por unidade; própria: por setor (agrupado pelo nome)
      const k = organico ? (unidadeDe(p.opm_id) ?? "") : (setoresMap.get(p.setor_id ?? "")?.nome ?? "");
      const x = m.get(k) ?? { nome: k || "Sem setor", total: 0, prontos: 0 };
      x.total += 1; if (grupoStatus(s) === "Prontos") x.prontos += 1;
      m.set(k, x);
    });
    return [...m.entries()].map(([id, x]) => ({ id, ...x })).sort((a, b) => b.total - a.total);
  }, [comStatus, setoresMap, organico, unidadeDe]);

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
  const aniversarioHoje = aprovados.filter((p) => p.data_nascimento && p.data_nascimento.slice(5) === hoje.slice(5));

  const retornos = useMemo(() => {
    const lista: { nome: string; tipo: string; retorno: string; dias: number }[] = [];
    afastamentos.forEach((a) => {
      const r = addDias(a.data_fim, 1), d = diffDias(hoje, r);
      const p = polMap.get(a.policial_id);
      if (p && d >= 0 && d <= 15) lista.push({ nome: nome(p), tipo: tiposMap.get(a.tipo_id)?.nome ?? "", retorno: r, dias: d });
    });
    ferias.forEach((f) => {
      if (statusFerias(f) !== "Em Férias") return;
      const r = addDias(feriasFim(f)!, 1), d = diffDias(hoje, r);
      const p = polMap.get(f.policial_id);
      if (p && d >= 0 && d <= 15) lista.push({ nome: nome(p), tipo: "Férias", retorno: r, dias: d });
    });
    return lista.sort((a, b) => a.dias - b.dias);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [afastamentos, ferias, polMap, mp, tiposMap, hoje]);

  const vencimentos = useMemo(() => {
    const lista: { nome: string; doc: string; data: string; dias: number }[] = [];
    aprovados.forEach((p) => {
      if (p.cnh_validade) { const d = diffDias(hoje, p.cnh_validade); if (d <= 60) lista.push({ nome: nome(p), doc: `CNH ${p.cnh_categoria ?? ""}${p.recebe_cet ? " • CET" : ""}`, data: p.cnh_validade, dias: d }); }
      if (p.taf_validade && !ehCivil(p, mp)) { const d = diffDias(hoje, p.taf_validade); if (d <= 30) lista.push({ nome: nome(p), doc: "TAF", data: p.taf_validade, dias: d }); }
    });
    return lista.sort((a, b) => a.dias - b.dias);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aprovados, mp, hoje]);

  const aConferir = efetivo.length - aprovados.length;
  const comPendencia = useMemo(() => efetivo.map((p) => ({ p, pend: pendenciasCadastro(p, mp) })).filter((x) => x.pend.length), [efetivo, mp]);
  const semFoto = comPendencia.filter((x) => x.pend.includes("Foto 3x4")).length;
  const motoristasCet = aprovados.filter((p) => p.recebe_cet).length;

  const avisos = [
    ...aniversarioHoje.map((p) => `🎂 Aniversário hoje: ${nome(p)}`),
    ...alertas.map((a) => a.texto),
    ...retornos.filter((r) => r.dias <= 3).map((r) => `Retorno ${r.dias === 0 ? "hoje" : `em ${r.dias}d`}: ${r.nome} (${r.tipo})`),
  ];
  const tooltip = {
    contentStyle: { borderRadius: 10, border: `1px solid ${cor.grade}`, fontSize: 12, background: cor.cartao, color: cor.texto },
    labelStyle: { color: cor.texto, fontWeight: 700 }, itemStyle: { color: cor.texto }, cursor: { fill: cor.cursor },
  };
  const tvLink = opm?.tv_ativo ? `/tv/${opm.tv_token}` : null;
  const saudacao = agora.getHours() < 12 ? "Bom dia" : agora.getHours() < 18 ? "Boa tarde" : "Boa noite";

  return (
    <>
      {/* ======= CABEÇALHO VIVO ======= */}
      <section className="surgir brilho relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-storm-darker via-storm-dark to-caqui p-5 text-white shadow-xl md:p-7">
        <span className="flutuar pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-caqui-claro/30 blur-3xl" />
        <span className="flutuar pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-white/10 blur-3xl" style={{ animationDelay: "-6s" }} />
        <div className="relative flex flex-wrap items-center gap-6">
          <Medidor pct={prontidao} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-caqui-200">
              <span className="pulsar size-2 rounded-full bg-emerald-400" /> Painel ao vivo • {visao === "propria" ? (opm?.sigla ?? opm?.nome_oficial) : rotuloVisao}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight md:text-3xl">{saudacao}! Situação do efetivo agora</h1>
            <p className="mt-1 text-sm text-caqui-100">
              {g.Prontos} prontos de {total} • {g["Férias"]} em férias • {g.Afastados} afastados{civis ? ` • ${total - civis} militares e ${civis} civis` : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {tvLink ? (
                <a href={tvLink} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-storm-dark shadow-md transition hover:scale-[1.03]">
                  <Tv className="size-4" /> Exibir na TV
                </a>
              ) : (
                <Link to="/configuracoes?aba=tv" className="flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold ring-1 ring-white/25 transition hover:bg-white/25">
                  <Tv className="size-4" /> Ativar painel na TV
                </Link>
              )}
              <button onClick={() => nav("/peculio")} className="flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold ring-1 ring-white/25 transition hover:bg-white/25">
                <Users className="size-4" /> Abrir Pecúlio
              </button>
            </div>
          </div>
          <div className="text-right">
            <p className="text-5xl font-extrabold leading-none tabular-nums md:text-6xl">
              {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              <span className="text-2xl text-caqui-200">:{String(agora.getSeconds()).padStart(2, "0")}</span>
            </p>
            <p className="mt-1 text-sm text-caqui-100">{((t) => t.charAt(0).toUpperCase() + t.slice(1))(agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }))}</p>
          </div>
        </div>
      </section>

      {/* ======= LETREIRO DE AVISOS ======= */}
      {avisos.length > 0 && (
        <div className="surgir mb-5 flex items-center overflow-hidden rounded-2xl border border-amber-200 bg-amber-50" style={{ animationDelay: "80ms" }}>
          <span className="z-10 flex shrink-0 items-center gap-2 self-stretch bg-amber-500 px-4 text-xs font-extrabold uppercase tracking-wider text-white">
            <Radio className="size-4" /> Avisos
          </span>
          <div className="relative flex-1 overflow-hidden py-2.5">
            <div className="letreiro flex w-max gap-10 whitespace-nowrap pl-6 text-sm font-semibold text-amber-900">
              {[...avisos, ...avisos].map((a, i) => <span key={i} className="flex items-center gap-2"><AlertTriangle className="size-3.5 shrink-0" />{a}</span>)}
            </div>
          </div>
        </div>
      )}

      {/* ======= INDICADORES ======= */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile atraso={0} rotulo="Efetivo" valor={total} icone={<Users className="size-5" />} cor="#4A463C" onClick={() => nav("/peculio")}
          sub={civis ? `${total - civis} militares • ${civis} civis` : "policiais militares"} />
        <Tile atraso={70} rotulo="Prontos" valor={g.Prontos} total={total} icone={<ShieldCheck className="size-5" />} cor="#2F7D5B" onClick={() => nav("/peculio?grupo=Prontos")} />
        <Tile atraso={140} rotulo="Em férias" valor={g["Férias"]} total={total} icone={<CalendarDays className="size-5" />} cor="#A68B5B" onClick={() => nav("/peculio?grupo=F%C3%A9rias")} />
        <Tile atraso={210} rotulo="Afastados" valor={g.Afastados} total={total} icone={<HeartPulse className="size-5" />} cor="#C46A2F" onClick={() => nav("/peculio?grupo=Afastados")} />
        <Tile atraso={280} rotulo="Motoristas CET" valor={motoristasCet} total={total} icone={<CarFront className="size-5" />} cor="#5D5953" onClick={() => nav("/mapas")} />
        <Tile atraso={350} rotulo="Pendências" valor={aConferir + semFoto} icone={<ClipboardCheck className="size-5" />} cor={aConferir + semFoto ? "#B91C1C" : "#7D7364"}
          onClick={() => nav(aConferir ? "/peculio?situacao=pendente" : "/peculio?alerta=foto")} sub={`${aConferir} a conferir • ${semFoto} sem foto`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Cartao titulo="Efetivo por Posto/Graduação" sub="Ordem de precedência • clique para abrir no Pecúlio" className="surgir xl:col-span-2">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={porPosto} margin={{ top: 18, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gpeBarra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cor.destaque} /><stop offset="1" stopColor={cor.primaria} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={cor.grade} />
                <XAxis dataKey="sigla" tick={{ fontSize: 11, fill: cor.secundaria }} interval={0} angle={-25} textAnchor="end" height={50} tickLine={false} axisLine={{ stroke: cor.eixo }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: cor.secundaria }} tickLine={false} axisLine={false} />
                <Tooltip {...tooltip} formatter={(v) => [v, "Integrantes"]} />
                <Bar dataKey="qtd" radius={[6, 6, 0, 0]} maxBarSize={44} animationDuration={1200} label={{ position: "top", fontSize: 11, fill: cor.texto, fontWeight: 700 }}>
                  {porPosto.map((d) => <Cell key={d.id} fill="url(#gpeBarra)" className="cursor-pointer hover:opacity-80" onClick={() => nav(`/peculio?posto=${encodeURIComponent(d.id)}`)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>

        <Cartao titulo="Situação atual" sub="Prontos × Férias × Afastados" className="surgir">
          <div className="relative h-56">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={porGrupo} dataKey="valor" nameKey="nome" innerRadius={62} outerRadius={92} paddingAngle={3} cornerRadius={6}
                  stroke={cor.cartao} strokeWidth={3} animationDuration={1300}>
                  {porGrupo.map((d) => <Cell key={d.nome} fill={d.cor} className="cursor-pointer" onClick={() => nav(`/peculio?grupo=${encodeURIComponent(d.nome)}`)} />)}
                </Pie>
                <Tooltip {...tooltip} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div><p className="text-4xl font-extrabold text-storm-dark tabular-nums"><Numero valor={total} /></p><p className="text-[11px] font-semibold uppercase tracking-wider text-caqui-claro">efetivo</p></div>
            </div>
          </div>
          <ul className="mt-2 space-y-1.5">
            {porGrupo.map((x) => (
              <li key={x.nome}>
                <button onClick={() => nav(`/peculio?grupo=${encodeURIComponent(x.nome)}`)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-fundo">
                  <span className="size-3 rounded-full" style={{ background: x.cor }} />{x.nome}
                  <span className="mx-2 h-1.5 flex-1 overflow-hidden rounded-full bg-caqui-100">
                    <span className="crescer-x block h-full rounded-full" style={{ width: `${total ? (x.valor / total) * 100 : 0}%`, background: x.cor }} />
                  </span>
                  <span className="w-8 text-right font-bold tabular-nums text-storm-dark">{x.valor}</span>
                </button>
              </li>
            ))}
          </ul>
        </Cartao>

        <Cartao titulo={organico ? "Prontidão por unidade" : "Prontidão por setor"} sub={organico ? "Prontos sobre o efetivo de cada unidade do orgânico" : "Prontos sobre o efetivo de cada setor"} className="surgir">
          <ul className="space-y-3">
            {porSetor.slice(0, 8).map((s, i) => {
              const pct = s.total ? Math.round((s.prontos / s.total) * 100) : 0;
              return (
                <li key={s.id}>
                  <button onClick={() => s.id && !organico && nav(`/peculio?setor=${encodeURIComponent(s.id)}`)} className="w-full text-left" data-testid={`prontidao-${s.nome}`}>
                    <span className="flex justify-between text-sm"><span className="font-semibold text-storm-dark">{s.nome}</span>
                      <span className="tabular-nums text-storm"><b className="text-storm-dark">{s.prontos}</b>/{s.total} • {pct}%</span></span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-caqui-100">
                      <span className="crescer-x block h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 75 ? cor.prontos : pct >= 50 ? cor.ferias : cor.afastados, animationDelay: `${i * 80}ms` }} />
                    </span>
                  </button>
                </li>
              );
            })}
            {porSetor.length === 0 && <li className="py-6 text-center text-sm text-caqui-claro">Sem lotações cadastradas.</li>}
          </ul>
        </Cartao>

        <Cartao titulo="Previsão mensal de férias" sub="Programados e 1ª opção pendente • clique no mês" className="surgir xl:col-span-2"
          acoes={<Selecao value={exercicio} onChange={(e) => setExercicio(Number(e.target.value))} className="!w-28 !py-1">{exercicios.map((a) => <option key={a}>{a}</option>)}</Selecao>}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={feriasMes} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={cor.grade} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: cor.secundaria }} tickLine={false} axisLine={{ stroke: cor.eixo }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: cor.secundaria }} tickLine={false} axisLine={false} />
                <Tooltip {...tooltip} />
                <Bar dataKey="programados" name="Programados" stackId="a" fill={cor.primaria} maxBarSize={36} animationDuration={1200}>
                  {feriasMes.map((d) => <Cell key={d.mes} className="cursor-pointer" onClick={() => nav(`/ferias?exercicio=${exercicio}&mes=${d.idx}`)} />)}
                </Bar>
                <Bar dataKey="pedidos" name="Pedidos (1ª opção)" stackId="a" fill={cor.ferias} radius={[6, 6, 0, 0]} maxBarSize={36} animationDuration={1200}>
                  {feriasMes.map((d) => <Cell key={d.mes} className="cursor-pointer" onClick={() => nav(`/ferias?exercicio=${exercicio}&mes=${d.idx}`)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-xs text-storm">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: cor.primaria }} />Programados</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: cor.ferias }} />Pedidos aguardando análise (1ª opção)</span>
          </div>
        </Cartao>

        <Cartao titulo="Pendências de cadastro" sub="Aceitos, mas incompletos • a P1 deve completar" className="surgir">
          <ul className="max-h-64 divide-y divide-caqui-100 overflow-y-auto">
            {comPendencia.length === 0 && <li className="py-6 text-center text-sm text-caqui-claro">Todos os cadastros completos.</li>}
            {comPendencia.slice(0, 30).map(({ p, pend }) => (
              <li key={p.id}>
                <button onClick={() => nav(`/peculio?alerta=pendencias`)} className="flex w-full items-center gap-3 py-2 text-left">
                  <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-caqui-100 text-storm">
                    {fotoUrl(p) ? <img src={fotoUrl(p)!} alt="" className="size-full object-cover" /> : <Camera className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1 text-sm"><span className="block truncate font-semibold text-storm-dark">{nome(p)}</span>
                    <span className="text-xs text-amber-700">Falta: {pend.join(", ")}</span></span>
                  {ehCivil(p, mp) && <Briefcase className="size-4 text-caqui-claro" aria-label="Funcionário civil" />}
                </button>
              </li>
            ))}
          </ul>
        </Cartao>

        <Cartao titulo="Aniversariantes" className="surgir" acoes={<Selecao value={mesAniv} onChange={(e) => setMesAniv(Number(e.target.value))} className="!w-36 !py-1">{MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}</Selecao>}>
          <ul className="max-h-64 divide-y divide-caqui-100 overflow-y-auto">
            {aniversariantes.length === 0 && <li className="py-6 text-center text-sm text-caqui-claro">Nenhum aniversariante.</li>}
            {aniversariantes.map((p) => {
              const d = parseISO(p.data_nascimento)!;
              const hojeAniv = d.getMonth() === new Date().getMonth() && d.getDate() === new Date().getDate();
              return (
                <li key={p.id} className={cx("flex items-center gap-3 py-2", hojeAniv && "rounded-lg bg-caqui-50 px-2")}>
                  <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg text-sm font-bold", hojeAniv ? "bg-caqui text-white" : "bg-caqui-100 text-storm-dark")}>{String(d.getDate()).padStart(2, "0")}</span>
                  <span className="min-w-0 text-sm"><span className="block truncate font-semibold text-storm-dark">{nome(p)}</span>
                    <span className="text-xs text-caqui-claro">Mat. {fmtMatricula(p.matricula)}</span></span>
                  {hojeAniv && <Cake className="pulsar ml-auto size-4 text-caqui" />}
                </li>
              );
            })}
          </ul>
        </Cartao>

        <Cartao titulo="Retornos de afastamento / férias" sub="Próximos 15 dias" className="surgir">
          <ul className="max-h-64 divide-y divide-caqui-100 overflow-y-auto">
            {retornos.length === 0 && <li className="py-6 text-center text-sm text-caqui-claro">Nenhum retorno previsto.</li>}
            {retornos.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2"><UserRoundCheck className="size-4 shrink-0 text-caqui-claro" />
                  <span className="min-w-0"><span className="block truncate font-semibold text-storm-dark">{r.nome}</span><span className="text-xs text-caqui-claro">{r.tipo} • retorno {fmtData(r.retorno)}</span></span></span>
                <Selo cor={r.dias <= 3 ? "bg-red-50 text-red-700 ring-red-200" : "bg-caqui-100 text-storm-dark ring-caqui-200"}>{r.dias === 0 ? "hoje" : `${r.dias}d`}</Selo>
              </li>
            ))}
          </ul>
        </Cartao>

        <Cartao titulo="Vencimento de CNH / TAF" sub="CNH em 60 dias • TAF em 30 dias" className="surgir">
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
