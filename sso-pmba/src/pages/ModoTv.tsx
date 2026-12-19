// Modo TV: painel público, somente leitura, para a TV corporativa (slide "App / página web").
// Palco fixo 1920x1080 escalado para caber em qualquer tela ou moldura (iframe), sem rolagem.
// Parâmetros opcionais na URL:  ?painel=painel,efetivo,setores,aniversariantes,ferias   ?tempo=15 (segundos por painel)
//                               ?tema=claro (padrão: escuro)
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useIconeSistema } from "@/lib/iconeSistema";
import { useParams, useSearchParams } from "react-router-dom";
import { Activity, Cake, CalendarDays, CalendarClock, LayoutDashboard, MonitorOff, ShieldCheck, Users, WifiOff } from "lucide-react";
import { backend } from "@/lib/backend";
import type { TvPainel } from "@/lib/types";
import { grupoStatus } from "@/lib/status";

const W = 1920, H = 1080;
const ATUALIZA_MS = 5 * 60 * 1000;
const TEMAS = {
  escuro: {
    fundo: "#211f1b", cartao: "#322e28", borda: "#5D5953", titulo: "#cbbfa8", texto: "#f3efe7", suave: "#b3a998", destaque: "#90816A",
    prontos: "#7FB77E", ferias: "#C9B48A", afastados: "#D98E5F", trilho: "#2a2722", brilho1: "rgba(144,129,106,.35)", brilho2: "rgba(127,183,126,.16)",
  },
  claro: {
    fundo: "#F4F1EC", cartao: "#FFFFFF", borda: "#D6CEC0", titulo: "#5D5953", texto: "#2B2924", suave: "#7D7364", destaque: "#7D7364",
    prontos: "#2F7D5B", ferias: "#A68B5B", afastados: "#C46A2F", trilho: "#ECE7DF", brilho1: "rgba(144,129,106,.25)", brilho2: "rgba(47,125,91,.12)",
  },
};
// Tema da página (a TV exibe uma página por vez); definido a cada render pelo parâmetro ?tema=
let T = TEMAS.escuro;
const corGrupo = () => ({ Prontos: T.prontos, "Férias": T.ferias, Afastados: T.afastados }) as const;

/** Número que conta até o valor quando o painel entra. */
function Conta({ v }: { v: number }) {
  const [x, setX] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setX(v); return; }
    const t0 = performance.now(); let raf = 0;
    const f = (t: number) => { const k = Math.min(1, (t - t0) / 1300); setX(Math.round(v * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [v]);
  return <>{n(x)}</>;
}

type Id = "painel" | "efetivo" | "setores" | "aniversariantes" | "ferias";
const PAINEIS: { id: Id; titulo: string; icone: ReactNode }[] = [
  { id: "painel", titulo: "Painel da Seção", icone: <LayoutDashboard size={44} /> },
  { id: "efetivo", titulo: "Efetivo hoje", icone: <ShieldCheck size={44} /> },
  { id: "setores", titulo: "Prontidão por setor", icone: <Users size={44} /> },
  { id: "aniversariantes", titulo: "Aniversariantes do mês", icone: <Cake size={44} /> },
  { id: "ferias", titulo: "Férias e retornos", icone: <CalendarDays size={44} /> },
];

const n = (v: number) => v.toLocaleString("pt-BR");
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pessoa = (x: { posto: string | null; nome: string }) => `${x.posto ? `${x.posto} ` : ""}${x.nome}`;

function useEscala() {
  const calc = () => Math.min(window.innerWidth / W, window.innerHeight / H);
  const [e, setE] = useState(calc);
  useEffect(() => {
    const f = () => setE(calc());
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return e;
}

function useRelogio() {
  const [d, setD] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setD(new Date()), 1000); return () => clearInterval(t); }, []);
  return d;
}

export default function ModoTv() {
  const { token = "" } = useParams();
  const [qs] = useSearchParams();
  const escala = useEscala();
  const agora = useRelogio();
  const [dados, setDados] = useState<TvPainel | null>(null);
  const [estado, setEstado] = useState<"carregando" | "ok" | "invalido">("carregando");
  const [offline, setOffline] = useState(false);

  const lista = useMemo(() => {
    const pedidos = (qs.get("painel") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const sel = PAINEIS.filter((p) => !pedidos.length || pedidos.includes(p.id));
    return sel.length ? sel : PAINEIS;
  }, [qs]);
  const tempo = Math.min(120, Math.max(5, Number(qs.get("tempo")) || 15));
  T = qs.get("tema") === "claro" ? TEMAS.claro : TEMAS.escuro;
  const [i, setI] = useState(0);

  useEffect(() => {
    let vivo = true;
    const carregar = async () => {
      try {
        const r = await backend.tvPainel(token);
        if (!vivo) return;
        setOffline(false);
        if (r) { setDados(r); setEstado("ok"); document.title = `${r.opm.sistema_sigla} • Modo TV`; }
        else setEstado("invalido");
      } catch {
        if (vivo) setOffline(true); // mantém os últimos dados na tela
      }
    };
    carregar();
    const t = setInterval(carregar, ATUALIZA_MS);
    return () => { vivo = false; clearInterval(t); };
  }, [token]);

  useEffect(() => {
    if (lista.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % lista.length), tempo * 1000);
    return () => clearInterval(t);
  }, [lista.length, tempo]);

  const atual = lista[i % lista.length];

  return (
    <div style={{ position: "fixed", inset: 0, background: T.fundo, overflow: "hidden", cursor: "none" }}>
      <div className="tv-fundo1" style={{ position: "absolute", width: 900, height: 900, borderRadius: "50%", background: T.brilho1, filter: "blur(120px)", top: -300, right: -200 }} />
      <div className="tv-fundo2" style={{ position: "absolute", width: 800, height: 800, borderRadius: "50%", background: T.brilho2, filter: "blur(120px)", bottom: -350, left: -150 }} />
      <div style={{ width: W, height: H, position: "absolute", left: "50%", top: "50%", color: T.texto,
        transform: `translate(-50%, -50%) scale(${escala})`, transformOrigin: "center", fontFamily: "'Inter Variable', system-ui, sans-serif" }}>
        {estado === "invalido" ? (
          <Aviso icone={<MonitorOff size={120} />} titulo="Modo TV desativado ou link inválido"
            texto="O Administrador pode ativar o painel e gerar o link em Configurações da OPM › Modo TV." />
        ) : !dados ? (
          <Aviso icone={<ShieldCheck size={120} />} titulo="Carregando painel…" />
        ) : (
          <>
            <Topo d={dados} agora={agora} titulo={atual.titulo} icone={atual.icone} />
            <main key={atual.id} className="tv-entrada" style={{ position: "absolute", left: 64, right: 64, top: 200, bottom: 110 }}>
              {atual.id === "painel" && <PainelSecao d={dados} />}
              {atual.id === "efetivo" && <Efetivo d={dados} />}
              {atual.id === "setores" && <Setores d={dados} />}
              {atual.id === "aniversariantes" && <Aniversariantes d={dados} />}
              {atual.id === "ferias" && <FeriasRetornos d={dados} />}
            </main>
            <Rodape d={dados} lista={lista.map((p) => p.id)} ativo={atual.id} tempo={tempo} offline={offline} chave={i} />
          </>
        )}
      </div>
      <style>{`
        .tv-entrada { animation: tvIn .6s ease-out both; }
        @keyframes tvIn { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
        .tv-barra { animation: tvBarra linear both; }
        @keyframes tvBarra { from { width: 0; } to { width: 100%; } }
        .tv-cresce { transform-origin: left; animation: tvCresce 1.3s cubic-bezier(.2,.7,.2,1) both; }
        @keyframes tvCresce { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        .tv-sobe > * { animation: tvIn .7s cubic-bezier(.2,.7,.2,1) both; }
        .tv-sobe > *:nth-child(2) { animation-delay: .1s } .tv-sobe > *:nth-child(3) { animation-delay: .2s } .tv-sobe > *:nth-child(4) { animation-delay: .3s }
        .tv-pulso { animation: tvPulso 1.8s ease-in-out infinite; }
        @keyframes tvPulso { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.7); } }
        .tv-fundo1, .tv-fundo2 { animation: tvFlutua 18s ease-in-out infinite; }
        .tv-fundo2 { animation-delay: -9s; }
        @keyframes tvFlutua { 0%,100% { transform: translate(0,0); } 50% { transform: translate(60px,-40px); } }
        .tv-letreiro { animation: tvLetreiro 45s linear infinite; }
        @keyframes tvLetreiro { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @media (prefers-reduced-motion: reduce) { .tv-entrada, .tv-barra, .tv-cresce, .tv-sobe > *, .tv-pulso, .tv-fundo1, .tv-fundo2, .tv-letreiro { animation: none; } }
      `}</style>
    </div>
  );
}

function Aviso({ icone, titulo, texto }: { icone: ReactNode; titulo: string; texto?: string }) {
  return (
    <div style={{ height: "100%", display: "grid", placeItems: "center", textAlign: "center" }}>
      <div>
        <div style={{ color: T.destaque, display: "flex", justifyContent: "center" }}>{icone}</div>
        <p style={{ fontSize: 64, fontWeight: 800, marginTop: 32 }}>{titulo}</p>
        {texto && <p style={{ fontSize: 34, color: T.suave, marginTop: 16 }}>{texto}</p>}
      </div>
    </div>
  );
}

function Topo({ d, agora, titulo, icone }: { d: TvPainel; agora: Date; titulo: string; icone: ReactNode }) {
  const iconeSis = useIconeSistema();
  const marca = d.opm.logo_url || d.opm.brasao_url || iconeSis;
  return (
    <header style={{ position: "absolute", left: 64, right: 64, top: 40, height: 130, display: "flex", alignItems: "center", gap: 32,
      borderBottom: `2px solid ${T.borda}` }}>
      <img src={marca} alt="" style={{ width: 96, height: 96, objectFit: "contain" }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 26, letterSpacing: 4, color: T.titulo, fontWeight: 700, textTransform: "uppercase" }}>
          {d.opm.sistema_sigla} • {d.opm.sigla ?? d.opm.nome_oficial}
        </p>
        <p style={{ fontSize: 60, fontWeight: 800, lineHeight: 1.1, display: "flex", alignItems: "center", gap: 20 }}>
          <span style={{ color: T.destaque, display: "flex" }}>{icone}</span>{titulo}
        </p>
      </div>
      <div style={{ textAlign: "right" }}>
        <p style={{ fontSize: 72, fontWeight: 800, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
          {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
        </p>
        <p style={{ fontSize: 26, color: T.suave, marginTop: 6 }}>
          {((t) => t.charAt(0).toUpperCase() + t.slice(1))(agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }))}
        </p>
      </div>
    </header>
  );
}

function Rodape({ d, lista, ativo, tempo, offline, chave }: { d: TvPainel; lista: Id[]; ativo: Id; tempo: number; offline: boolean; chave: number }) {
  return (
    <footer style={{ position: "absolute", left: 64, right: 64, bottom: 36, height: 50, display: "flex", alignItems: "center", gap: 24,
      fontSize: 24, color: T.suave }}>
      <span style={{ display: "flex", gap: 12 }}>
        {lista.length > 1 && lista.map((id) => (
          <span key={id} style={{ width: id === ativo ? 44 : 14, height: 14, borderRadius: 8, background: id === ativo ? T.titulo : T.borda, transition: "all .4s" }} />
        ))}
      </span>
      <span style={{ flex: 1, height: 4, borderRadius: 2, background: T.cartao, overflow: "hidden" }}>
        {lista.length > 1 && <span key={chave} className="tv-barra" style={{ display: "block", height: "100%", background: T.destaque, animationDuration: `${tempo}s` }} />}
      </span>
      {offline && <span style={{ display: "flex", alignItems: "center", gap: 8, color: T.afastados }}><WifiOff size={26} /> sem conexão — exibindo últimos dados</span>}
      <span>Atualizado às {new Date(d.gerado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} • {d.opm.instituicao}</span>
    </footer>
  );
}

function Cartao({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  return <section style={{ background: T.cartao, border: `2px solid ${T.borda}`, borderRadius: 28, padding: 40,
    boxShadow: T === TEMAS.claro ? "0 10px 30px rgba(74,70,60,.10)" : "0 10px 40px rgba(0,0,0,.25)", ...style }}>{children}</section>;
}
function Rotulo({ children }: { children: ReactNode }) {
  return <p style={{ fontSize: 28, fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", color: T.titulo, marginBottom: 24 }}>{children}</p>;
}

function Efetivo({ d }: { d: TvPainel }) {
  const total = Object.values(d.status).reduce((a, b) => a + b, 0);
  const g = { Prontos: 0, "Férias": 0, Afastados: 0 };
  for (const [s, v] of Object.entries(d.status)) g[grupoStatus(s)] += v;
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  const detalhes = Object.entries(d.status).filter(([s]) => grupoStatus(s) === "Afastados").sort((a, b) => b[1] - a[1]);
  const maxPosto = Math.max(1, ...d.postos.map((p) => p.total));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1fr", gap: 40, height: "100%" }}>
      <div style={{ display: "grid", gridTemplateRows: "auto 1fr", gap: 40 }}>
        <div className="tv-sobe" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 24 }}>
          {([["Efetivo", total, T.texto], ["Prontos", g.Prontos, T.prontos], ["Férias", g["Férias"], T.ferias], ["Afastados", g.Afastados, T.afastados]] as const).map(([r, v, c]) => (
            <Cartao key={r} style={{ padding: "28px 24px", borderTop: `10px solid ${c}` }}>
              <p style={{ fontSize: 28, color: T.suave, fontWeight: 600 }}>{r}</p>
              <p style={{ fontSize: 112, fontWeight: 800, lineHeight: 1, color: c, fontVariantNumeric: "tabular-nums" }}><Conta v={v} /></p>
              <p style={{ fontSize: 30, color: T.suave, marginTop: 10, whiteSpace: "nowrap" }}>{r === "Efetivo" ? "policiais" : `${pct(v)}%`}</p>
            </Cartao>
          ))}
        </div>
        <Cartao>
          <Rotulo>Situação do efetivo</Rotulo>
          <div style={{ display: "flex", height: 64, borderRadius: 16, overflow: "hidden", gap: 4, background: T.fundo }}>
            {(Object.keys(g) as (keyof typeof g)[]).filter((k) => g[k] > 0).map((k) => (
              <div key={k} style={{ flex: g[k], background: corGrupo()[k], display: "grid", placeItems: "center", color: T.fundo, fontSize: 28, fontWeight: 800 }}>
                {pct(g[k]) >= 8 ? `${pct(g[k])}%` : ""}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 40, marginTop: 20, fontSize: 28 }}>
            {(Object.keys(g) as (keyof typeof g)[]).map((k) => (
              <span key={k} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ width: 22, height: 22, borderRadius: 6, background: corGrupo()[k] }} />{k}
              </span>
            ))}
          </div>
          {detalhes.length > 0 && (
            <div style={{ marginTop: 36, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 48px", fontSize: 30 }}>
              {detalhes.slice(0, 6).map(([s, v]) => (
                <p key={s} style={{ display: "flex", justifyContent: "space-between", borderBottom: `1px solid ${T.borda}`, paddingBottom: 10 }}>
                  <span style={{ color: T.suave }}>{s}</span><strong style={{ fontVariantNumeric: "tabular-nums" }}>{v}</strong>
                </p>
              ))}
            </div>
          )}
        </Cartao>
      </div>
      <Cartao style={{ overflow: "hidden" }}>
        <Rotulo>Prontos por posto / graduação</Rotulo>
        <div style={{ display: "grid", gap: 14 }}>
          {d.postos.slice(0, 12).map((p) => (
            <div key={p.sigla ?? "—"} style={{ display: "grid", gridTemplateColumns: "200px 1fr 120px", alignItems: "center", gap: 20, fontSize: 30 }}>
              <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{p.sigla ?? "Sem posto"}</span>
              <span style={{ height: 34, background: T.fundo, borderRadius: 10, position: "relative", overflow: "hidden" }}>
                <span style={{ position: "absolute", inset: 0, width: `${(p.total / maxPosto) * 100}%`, background: T.borda, borderRadius: 10 }} />
                <span className="tv-cresce" style={{ position: "absolute", inset: 0, width: `${(p.prontos / maxPosto) * 100}%`, background: T.prontos, borderRadius: 10 }} />
              </span>
              <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}><strong>{p.prontos}</strong><span style={{ color: T.suave }}> / {p.total}</span></span>
            </div>
          ))}
        </div>
      </Cartao>
    </div>
  );
}

function Setores({ d }: { d: TvPainel }) {
  const lista = d.setores.slice(0, 12);
  const max = Math.max(1, ...lista.map((s) => s.total));
  return (
    <Cartao style={{ height: "100%" }}>
      <Rotulo>Prontos por setor • barra clara = efetivo do setor</Rotulo>
      <div style={{ display: "grid", gridTemplateColumns: lista.length > 6 ? "1fr 1fr" : "1fr", gap: "26px 64px" }}>
        {lista.map((s) => {
          const pct = s.total ? Math.round((s.prontos / s.total) * 100) : 0;
          return (
            <div key={s.nome}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 34, marginBottom: 10 }}>
                <strong>{s.nome}</strong>
                <span style={{ fontVariantNumeric: "tabular-nums" }}><strong>{s.prontos}</strong><span style={{ color: T.suave }}> / {s.total} • {pct}%</span></span>
              </div>
              <div style={{ height: 30, background: T.fundo, borderRadius: 10, position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", inset: 0, width: `${(s.total / max) * 100}%`, background: T.borda, borderRadius: 10 }} />
                <div className="tv-cresce" style={{ position: "absolute", inset: 0, width: `${(s.prontos / max) * 100}%`, background: T.prontos, borderRadius: 10 }} />
              </div>
            </div>
          );
        })}
      </div>
    </Cartao>
  );
}

function Aniversariantes({ d }: { d: TvPainel }) {
  const diaHoje = Number(d.hoje.slice(8, 10));
  const mes = new Date(`${d.hoje}T12:00:00`).toLocaleDateString("pt-BR", { month: "long" });
  if (!d.aniversariantes.length) return <Aviso icone={<Cake size={110} />} titulo={`Sem aniversariantes em ${mes}`} />;
  const lista = d.aniversariantes.slice(0, 24);
  const hoje = lista.filter((a) => a.dia === diaHoje);
  return (
    <div style={{ display: "grid", gridTemplateColumns: hoje.length ? "560px 1fr" : "1fr", gap: 40, height: "100%" }}>
      {hoje.length > 0 && (
        <Cartao style={{ background: T.destaque, borderColor: T.titulo, display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center" }}>
          <Cake size={110} style={{ margin: "0 auto", color: T.fundo }} />
          <p style={{ fontSize: 44, fontWeight: 800, color: T.fundo, marginTop: 24 }}>Parabéns!</p>
          {hoje.map((a) => <p key={a.nome} style={{ fontSize: 46, fontWeight: 800, marginTop: 14, lineHeight: 1.15 }}>{pessoa(a)}</p>)}
          <p style={{ fontSize: 30, color: T.fundo, marginTop: 24, fontWeight: 600 }}>aniversário hoje</p>
        </Cartao>
      )}
      <Cartao>
        <Rotulo>Aniversariantes de {mes}</Rotulo>
        <div style={{ display: "grid", gridTemplateColumns: lista.length > 8 ? "1fr 1fr" : "1fr", gap: "16px 56px" }}>
          {lista.map((a, k) => (
            <p key={k} style={{ display: "flex", alignItems: "center", gap: 24, fontSize: 34, opacity: a.dia < diaHoje ? 0.5 : 1 }}>
              <span style={{ minWidth: 88, padding: "6px 0", textAlign: "center", borderRadius: 12, fontWeight: 800, fontVariantNumeric: "tabular-nums",
                background: a.dia === diaHoje ? T.titulo : T.fundo, color: a.dia === diaHoje ? T.fundo : T.titulo }}>{String(a.dia).padStart(2, "0")}</span>
              <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pessoa(a)}</span>
            </p>
          ))}
        </div>
      </Cartao>
    </div>
  );
}

function FeriasRetornos({ d }: { d: TvPainel }) {
  const emGozo = d.ferias.filter((f) => f.em_gozo);
  const proximas = d.ferias.filter((f) => !f.em_gozo);
  const linha = (txt: string, dir: ReactNode, k: number) => (
    <p key={k} style={{ display: "flex", justifyContent: "space-between", gap: 24, fontSize: 32, borderBottom: `1px solid ${T.borda}`, paddingBottom: 12 }}>
      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{txt}</span>
      <span style={{ color: T.suave, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{dir}</span>
    </p>
  );
  const vazio = (t: string) => <p style={{ fontSize: 30, color: T.suave }}>{t}</p>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 32, height: "100%" }}>
      <Cartao style={{ borderTop: `10px solid ${T.ferias}` }}>
        <Rotulo>Em férias agora ({emGozo.length})</Rotulo>
        <div style={{ display: "grid", gap: 14 }}>
          {emGozo.length ? emGozo.slice(0, 11).map((f, k) => linha(pessoa(f), `até ${dm(f.fim)}`, k)) : vazio("Ninguém em férias hoje.")}
        </div>
      </Cartao>
      <Cartao style={{ borderTop: `10px solid ${T.destaque}` }}>
        <Rotulo><CalendarClock size={30} style={{ display: "inline", marginRight: 10, verticalAlign: -4 }} />Próximos 30 dias</Rotulo>
        <div style={{ display: "grid", gap: 14 }}>
          {proximas.length ? proximas.slice(0, 11).map((f, k) => linha(pessoa(f), `${dm(f.inicio)} a ${dm(f.fim)}`, k)) : vazio("Nenhuma férias programada.")}
        </div>
      </Cartao>
      <Cartao style={{ borderTop: `10px solid ${T.prontos}` }}>
        <Rotulo>Retornos em 7 dias</Rotulo>
        <div style={{ display: "grid", gap: 14 }}>
          {d.retornos.length ? d.retornos.slice(0, 11).map((r, k) => linha(pessoa(r), r.data === d.hoje ? "HOJE" : dm(r.data), k)) : vazio("Nenhum retorno previsto.")}
        </div>
      </Cartao>
    </div>
  );
}

/** Painel da Seção: visão geral no estilo do painel do sistema, para a TV. */
function PainelSecao({ d }: { d: TvPainel }) {
  const total = Object.values(d.status).reduce((a, b) => a + b, 0);
  const g = { Prontos: 0, "Férias": 0, Afastados: 0 };
  for (const [s, v] of Object.entries(d.status)) g[grupoStatus(s)] += v;
  const pct = total ? Math.round((g.Prontos / total) * 100) : 0;
  const r = 150, c = 2 * Math.PI * r;
  const [arco, setArco] = useState(0);
  useEffect(() => { const t = setTimeout(() => setArco(pct), 150); return () => clearTimeout(t); }, [pct]);
  const diaHoje = Number(d.hoje.slice(8, 10));
  const avisos = [
    ...d.aniversariantes.filter((a) => a.dia === diaHoje).map((a) => `Parabéns, ${pessoa(a)}! Aniversário hoje`),
    ...d.retornos.map((x) => `Retorno ${x.data === d.hoje ? "hoje" : `em ${dm(x.data)}`}: ${pessoa(x)}`),
    ...d.ferias.filter((f) => !f.em_gozo).slice(0, 6).map((f) => `Férias a partir de ${dm(f.inicio)}: ${pessoa(f)}`),
  ];
  const setores = d.setores.slice(0, 5);
  const maxS = Math.max(1, ...setores.map((s) => s.total));
  const cores = corGrupo();
  return (
    <div style={{ display: "grid", gridTemplateRows: "minmax(0, 1fr) 84px", gap: 28, height: "100%" }}>
      <div style={{ display: "grid", gridTemplateColumns: "540px 1fr 1fr", gap: 28, minHeight: 0 }}>
        <Cartao style={{ display: "grid", placeItems: "center", textAlign: "center", padding: 28, minHeight: 0, overflow: "hidden" }}>
          <div style={{ position: "relative", width: 340, height: 340 }}>
            <svg viewBox="0 0 360 360" style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }}>
              <circle cx="180" cy="180" r={r} fill="none" stroke={T.trilho} strokeWidth="28" />
              <circle cx="180" cy="180" r={r} fill="none" stroke={T.prontos} strokeWidth="28" strokeLinecap="round"
                strokeDasharray={c} strokeDashoffset={c * (1 - arco / 100)} style={{ transition: "stroke-dashoffset 1.6s cubic-bezier(.2,.7,.2,1)" }} />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
              <div>
                <p style={{ fontSize: 84, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}><Conta v={pct} />%</p>
                <p style={{ fontSize: 22, letterSpacing: 6, color: T.suave, fontWeight: 700, marginTop: 8 }}>PRONTIDÃO</p>
              </div>
            </div>
          </div>
          <p style={{ fontSize: 32, color: T.suave, marginTop: 8 }}><strong style={{ color: T.texto }}>{n(g.Prontos)}</strong> prontos de {n(total)}</p>
        </Cartao>
        <div className="tv-sobe" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr 1fr", gap: 28, minHeight: 0 }}>
          {([["Efetivo", total, T.texto, <Users size={44} key="u" />], ["Prontos", g.Prontos, cores.Prontos, <ShieldCheck size={44} key="s" />],
            ["Em férias", g["Férias"], cores["Férias"], <CalendarDays size={44} key="c" />], ["Afastados", g.Afastados, cores.Afastados, <Activity size={44} key="a" />]] as const).map(([rot, v, cor, ic]) => (
            <Cartao key={rot} style={{ padding: 28, position: "relative", overflow: "hidden", minHeight: 0 }}>
              <span style={{ position: "absolute", right: -40, top: -40, width: 160, height: 160, borderRadius: "50%", background: cor, opacity: .12 }} />
              <span style={{ color: cor, display: "flex" }}>{ic}</span>
              <p style={{ fontSize: 92, fontWeight: 800, lineHeight: 1.05, color: cor, fontVariantNumeric: "tabular-nums", marginTop: 8 }}><Conta v={v} /></p>
              <p style={{ fontSize: 28, color: T.suave, fontWeight: 700, textTransform: "uppercase", letterSpacing: 2 }}>{rot}</p>
            </Cartao>
          ))}
        </div>
        <Cartao style={{ padding: 32, minHeight: 0, overflow: "hidden" }}>
          <Rotulo>Prontidão por setor</Rotulo>
          <div style={{ display: "grid", gap: 20 }}>
            {setores.map((s) => (
              <div key={s.nome}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, marginBottom: 8 }}>
                  <strong style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.nome}</strong>
                  <span style={{ color: T.suave, fontVariantNumeric: "tabular-nums" }}><strong style={{ color: T.texto }}>{s.prontos}</strong>/{s.total}</span>
                </div>
                <div style={{ height: 22, background: T.trilho, borderRadius: 11, position: "relative", overflow: "hidden" }}>
                  <div style={{ position: "absolute", inset: 0, width: `${(s.total / maxS) * 100}%`, background: T.borda, borderRadius: 11 }} />
                  <div className="tv-cresce" style={{ position: "absolute", inset: 0, width: `${(s.prontos / maxS) * 100}%`, background: T.prontos, borderRadius: 11 }} />
                </div>
              </div>
            ))}
          </div>
        </Cartao>
      </div>
      <div style={{ display: "flex", alignItems: "center", height: 84, borderRadius: 24, overflow: "hidden", background: T.cartao, border: `2px solid ${T.borda}` }}>
        <span style={{ display: "flex", alignItems: "center", gap: 14, padding: "0 32px", height: "100%", background: T.destaque, color: "#fff", fontSize: 26, fontWeight: 800, letterSpacing: 3 }}>
          <span className="tv-pulso" style={{ width: 16, height: 16, borderRadius: 8, background: "#86EFAC" }} /> AO VIVO
        </span>
        <div style={{ flex: 1, overflow: "hidden" }}>
          {avisos.length ? (
            <div className="tv-letreiro" style={{ display: "flex", gap: 80, width: "max-content", paddingLeft: 40, fontSize: 32, fontWeight: 600, whiteSpace: "nowrap" }}>
              {[...avisos, ...avisos].map((a, k) => <span key={k}>• {a}</span>)}
            </div>
          ) : <p style={{ paddingLeft: 40, fontSize: 32, color: T.suave }}>Sem avisos no momento • {d.opm.sigla ?? d.opm.nome_oficial}</p>}
        </div>
      </div>
    </div>
  );
}
