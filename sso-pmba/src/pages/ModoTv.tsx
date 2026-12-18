// Modo TV: painel público, somente leitura, para a TV corporativa (slide "App / página web").
// Palco fixo 1920x1080 escalado para caber em qualquer tela ou moldura (iframe), sem rolagem.
// Parâmetros opcionais na URL:  ?painel=efetivo,setores,aniversariantes,ferias   ?tempo=15 (segundos por painel)
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Cake, CalendarDays, CalendarClock, MonitorOff, ShieldCheck, Users, WifiOff } from "lucide-react";
import { backend } from "@/lib/backend";
import type { TvPainel } from "@/lib/types";
import { grupoStatus } from "@/lib/status";

const W = 1920, H = 1080;
const ATUALIZA_MS = 5 * 60 * 1000;
const T = {
  fundo: "#2b2823", cartao: "#3a362f", borda: "#5D5953", titulo: "#cbbfa8", texto: "#f3efe7", suave: "#b3a998", destaque: "#90816A",
  prontos: "#7FB77E", ferias: "#C9B48A", afastados: "#D98E5F",
};
const COR_GRUPO = { Prontos: T.prontos, "Férias": T.ferias, Afastados: T.afastados } as const;

type Id = "efetivo" | "setores" | "aniversariantes" | "ferias";
const PAINEIS: { id: Id; titulo: string; icone: ReactNode }[] = [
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
        @media (prefers-reduced-motion: reduce) { .tv-entrada, .tv-barra { animation: none; } }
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
  const marca = d.opm.logo_url || d.opm.brasao_url || "/escudo.svg";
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
  return <section style={{ background: T.cartao, border: `2px solid ${T.borda}`, borderRadius: 28, padding: 40, ...style }}>{children}</section>;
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
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 24 }}>
          {([["Efetivo", total, T.texto], ["Prontos", g.Prontos, T.prontos], ["Férias", g["Férias"], T.ferias], ["Afastados", g.Afastados, T.afastados]] as const).map(([r, v, c]) => (
            <Cartao key={r} style={{ padding: "28px 24px", borderTop: `10px solid ${c}` }}>
              <p style={{ fontSize: 28, color: T.suave, fontWeight: 600 }}>{r}</p>
              <p style={{ fontSize: 112, fontWeight: 800, lineHeight: 1, color: c, fontVariantNumeric: "tabular-nums" }}>{n(v)}</p>
              <p style={{ fontSize: 30, color: T.suave, marginTop: 10, whiteSpace: "nowrap" }}>{r === "Efetivo" ? "policiais" : `${pct(v)}%`}</p>
            </Cartao>
          ))}
        </div>
        <Cartao>
          <Rotulo>Situação do efetivo</Rotulo>
          <div style={{ display: "flex", height: 64, borderRadius: 16, overflow: "hidden", gap: 4, background: T.fundo }}>
            {(Object.keys(g) as (keyof typeof g)[]).filter((k) => g[k] > 0).map((k) => (
              <div key={k} style={{ flex: g[k], background: COR_GRUPO[k], display: "grid", placeItems: "center", color: T.fundo, fontSize: 28, fontWeight: 800 }}>
                {pct(g[k]) >= 8 ? `${pct(g[k])}%` : ""}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 40, marginTop: 20, fontSize: 28 }}>
            {(Object.keys(g) as (keyof typeof g)[]).map((k) => (
              <span key={k} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ width: 22, height: 22, borderRadius: 6, background: COR_GRUPO[k] }} />{k}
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
                <span style={{ position: "absolute", inset: 0, width: `${(p.prontos / maxPosto) * 100}%`, background: T.prontos, borderRadius: 10 }} />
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
                <div style={{ position: "absolute", inset: 0, width: `${(s.prontos / max) * 100}%`, background: T.prontos, borderRadius: 10 }} />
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
