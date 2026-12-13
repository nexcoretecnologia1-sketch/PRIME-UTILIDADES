"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { BrandShell } from "@/components/BrandShell";
import { brl } from "@/lib/format";
import type { Branding } from "@/lib/types";
import { deleteMedia, getMedia, putMedia } from "@/lib/mediaStore";

/* ---------------- Tipos e configuração ---------------- */
type Tabela = "varejo" | "atacado" | "ambos";
type TvProduct = {
  id: string;
  sku: string;
  name: string;
  category: string | null;
  image_url: string | null;
  promo: boolean;
  retail: number;
  wholesale: number | null;
};
type Media = { id: string; type: "file" | "url"; name: string; url?: string };
type Config = {
  tabela: Tabela;
  token: string;
  filtro: "todos" | "promo" | "categorias";
  categorias: string[];
  porSlide: 1 | 2 | 3 | 4;
  segundos: number;
  aleatorio: boolean;
  soComFoto: boolean;
  videos: Media[];
  videoACada: number; // a cada X slides de produtos
  youtubeSegundos: number;
  audio: Media | null;
  volume: number; // 0..1
  somLigado: boolean;
  letreiro: string; // vazio = usa o texto do sistema
  atualizarMin: number;
};
type Cache = { key: string; branding: Branding | null; products: TvProduct[]; updated_at: string };

const CFG_KEY = "tv:config";
const CACHE_KEY = "tv:cache";
const DEFAULT: Config = {
  tabela: "varejo",
  token: "",
  filtro: "todos",
  categorias: [],
  porSlide: 3,
  segundos: 8,
  aleatorio: false,
  soComFoto: true,
  videos: [],
  videoACada: 5,
  youtubeSegundos: 30,
  audio: null,
  volume: 0.5,
  somLigado: false,
  letreiro: "",
  atualizarMin: 5,
};
const TABELA_LABEL: Record<Tabela, string> = { varejo: "Preços de varejo", atacado: "Preços de atacado", ambos: "Varejo e atacado" };

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* armazenamento cheio: segue sem cache */
  }
}
const uid = () => Math.random().toString(36).slice(2, 10);

function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/);
  return m ? m[1] : null;
}

/* ---------------- Componente principal ---------------- */
export function TvMode({
  initialBranding,
  urlTabela,
  urlToken,
}: {
  initialBranding: Branding | null;
  urlTabela: Tabela | null;
  urlToken: string | null;
}) {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [branding, setBranding] = useState<Branding | null>(initialBranding);
  const [products, setProducts] = useState<TvProduct[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [idle, setIdle] = useState(false);

  // Carrega configuração salva (URL tem prioridade para tabela/token)
  useEffect(() => {
    const saved = { ...DEFAULT, ...(load<Config>(CFG_KEY) ?? {}) };
    if (urlTabela) saved.tabela = urlTabela;
    if (urlToken) saved.token = urlToken;
    setCfg(saved);
    const cache = load<Cache>(CACHE_KEY);
    if (cache) {
      setProducts(cache.products);
      setUpdatedAt(cache.updated_at);
      if (cache.branding) setBranding((b) => b ?? cache.branding);
    }
  }, [urlTabela, urlToken]);

  useEffect(() => {
    if (cfg) save(CFG_KEY, cfg);
  }, [cfg]);

  // Busca produtos/preços em segundo plano
  const refresh = useCallback(async (c: Config) => {
    const key = `${c.tabela}|${c.token}`;
    const get = async (tabela: Tabela) => {
      const qs = new URLSearchParams({ tabela });
      if (tabela !== "varejo" && c.token) qs.set("token", c.token);
      return fetch(`/api/tv?${qs}`, { cache: "no-store" });
    };
    try {
      let res = await get(c.tabela);
      if (res.status === 401) {
        setAviso("Token de atacado ausente ou inválido. Mostrando preços de varejo.");
        res = await get("varejo");
      } else setAviso(null);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { branding: Branding; products: TvProduct[]; updated_at: string };
      setProducts(data.products);
      setBranding(data.branding);
      setUpdatedAt(data.updated_at);
      setOffline(false);
      save(CACHE_KEY, { key, branding: data.branding, products: data.products, updated_at: data.updated_at } satisfies Cache);
    } catch {
      setOffline(true); // sem internet: continua com o último cache
    }
  }, []);

  const cfgKey = cfg ? `${cfg.tabela}|${cfg.token}|${cfg.atualizarMin}` : "";
  useEffect(() => {
    if (!cfg) return;
    refresh(cfg);
    const t = setInterval(() => refresh(cfg), Math.max(1, cfg.atualizarMin) * 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfgKey, refresh]);

  // Esconde o cursor quando parado
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 3000);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  const tabelaAtiva: Tabela = cfg && !aviso ? cfg.tabela : "varejo";
  const priceOk = useCallback(
    (p: TvProduct) =>
      tabelaAtiva === "varejo" ? p.retail > 0 : tabelaAtiva === "atacado" ? (p.wholesale ?? 0) > 0 : p.retail > 0 || (p.wholesale ?? 0) > 0,
    [tabelaAtiva]
  );

  const categories = useMemo(() => {
    const s = new Set<string>();
    products.forEach((p) => p.category && s.add(p.category));
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [products]);

  const shown = useMemo(() => {
    if (!cfg) return [];
    let list = products.filter((p) => priceOk(p) && (!cfg.soComFoto || !!p.image_url));
    if (cfg.filtro === "promo") {
      const promos = list.filter((p) => p.promo);
      if (promos.length) list = promos;
    } else if (cfg.filtro === "categorias" && cfg.categorias.length) {
      const set = new Set(cfg.categorias);
      const sel = list.filter((p) => p.category && set.has(p.category));
      if (sel.length) list = sel;
    }
    if (cfg.aleatorio) {
      list = [...list];
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, priceOk, cfg?.filtro, cfg?.categorias, cfg?.aleatorio, cfg?.soComFoto]);

  if (!cfg) return <div className="h-dvh bg-slate-950" />;

  const b: Branding = branding ?? {
    store_name: "Catálogo",
    logo_url: null,
    background_url: null,
    theme: "dark",
    accent_color: "#ef4444",
    tagline: "",
    marquee_text: null,
    marquee_enabled: false,
    carousel_enabled: true,
    bg_overlay: 25,
    panel_opacity: 75,
    surface_color: null,
    text_color: null,
  };
  const marquee = cfg.letreiro.trim() || (b.marquee_enabled ? b.marquee_text ?? "" : "");

  return (
    <BrandShell branding={b}>
      <div className={`flex h-dvh flex-col overflow-hidden ${idle && !panel ? "cursor-none" : ""}`}>
        {/* Topo: logo e tabela ativa */}
        <header className="flex items-center justify-between gap-4 glass px-[2vw] py-[1.2vh] text-[var(--ink)]">
          <div className="flex min-w-0 items-center gap-4">
            {b.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo_url} alt="" className="h-[7vh] w-auto object-contain" />
            )}
            <div className="min-w-0">
              <h1 className="truncate text-[clamp(1.2rem,2.4vw,3rem)] font-extrabold leading-tight">{b.store_name}</h1>
              {b.tagline && <p className="truncate text-[clamp(.8rem,1vw,1.3rem)] opacity-75">{b.tagline}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="soft-fill rounded-full px-3 py-1 text-[clamp(.7rem,.9vw,1.1rem)] font-semibold">
              {TABELA_LABEL[tabelaAtiva]}
            </span>
            {offline && (
              <span className="rounded-full bg-amber-500/90 px-3 py-1 text-[clamp(.7rem,.9vw,1.1rem)] font-semibold text-slate-900">
                Offline
              </span>
            )}
            <button
              onClick={() => setPanel(true)}
              aria-label="Configurar Modo TV"
              className={`rounded-full p-2 text-xl transition hover:opacity-100 ${idle ? "opacity-0" : "opacity-40 hover:opacity-100"}`}
            >
              ⚙︎
            </button>
          </div>
        </header>

        {/* Slides */}
        <Show cfg={cfg} products={shown} tabela={tabelaAtiva} />

        {/* Letreiro no rodapé */}
        {marquee && (
          <div className="overflow-hidden whitespace-nowrap bg-red-600 py-[1vh] text-[clamp(1rem,2vw,2.5rem)] font-bold text-white">
            <div className="animate-marquee inline-flex">
              {[0, 1].map((k) => (
                <span key={k} className="flex shrink-0">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <span key={i} className="px-[4vw]">{marquee}</span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        )}

        <QrCorner bottomOffset={!!marquee} />
        <BackgroundAudio cfg={cfg} />
      </div>

      {panel && (
        <SettingsPanel
          cfg={cfg}
          setCfg={setCfg}
          categories={categories}
          aviso={aviso}
          updatedAt={updatedAt}
          offline={offline}
          total={shown.length}
          onRefresh={() => refresh(cfg)}
          onClose={() => setPanel(false)}
        />
      )}
    </BrandShell>
  );
}

/* ---------------- Apresentação: slides + vídeos intercalados ---------------- */
// Avisa o áudio de fundo quando um vídeo está passando
const videoEvents = typeof window !== "undefined" ? new EventTarget() : null;

function Show({ cfg, products, tabela }: { cfg: Config; products: TvProduct[]; tabela: Tabela }) {
  const per = cfg.porSlide;
  const slides = useMemo(() => {
    const out: TvProduct[][] = [];
    for (let i = 0; i < products.length; i += per) out.push(products.slice(i, i + per));
    return out;
  }, [products, per]);

  const [idx, setIdx] = useState(0);
  const [video, setVideo] = useState<Media | null>(null);
  const sinceVideo = useRef(0);
  const videoTurn = useRef(0);

  const next = useCallback(() => {
    if (video) {
      setVideo(null);
      videoEvents?.dispatchEvent(new Event("end"));
      return;
    }
    sinceVideo.current += 1;
    if (cfg.videos.length && sinceVideo.current >= Math.max(1, cfg.videoACada)) {
      sinceVideo.current = 0;
      const v = cfg.videos[videoTurn.current % cfg.videos.length];
      videoTurn.current += 1;
      setVideo(v);
      videoEvents?.dispatchEvent(new Event("start"));
      return;
    }
    setIdx((i) => (slides.length ? (i + 1) % slides.length : 0));
  }, [video, cfg.videos, cfg.videoACada, slides.length]);

  // Timer dos slides de produtos
  useEffect(() => {
    if (video) return;
    const t = setTimeout(next, Math.max(3, cfg.segundos) * 1000);
    return () => clearTimeout(t);
  }, [video, idx, next, cfg.segundos]);

  // Pré-carrega as fotos do próximo slide
  useEffect(() => {
    const n = slides[(idx + 1) % Math.max(1, slides.length)] ?? [];
    n.forEach((p) => {
      if (p.image_url) new Image().src = p.image_url;
    });
  }, [idx, slides]);

  if (video) return <VideoSlide media={video} youtubeSegundos={cfg.youtubeSegundos} onEnd={next} />;

  const slide = slides[idx % Math.max(1, slides.length)];
  if (!slide)
    return (
      <main className="flex flex-1 items-center justify-center text-[clamp(1.2rem,2.5vw,3rem)] font-bold text-white [text-shadow:0_2px_8px_rgba(0,0,0,.8)]">
        Carregando produtos…
      </main>
    );

  return (
    <main key={`${idx}-${slide[0].id}`} className="tv-in flex min-h-0 flex-1 items-stretch gap-[2vw] py-[3vh] pl-[3vw]" style={{ paddingRight: "calc(clamp(110px,11vw,220px) + 3vw)" }}>
      {slide.map((p, i) => (
        <ProductCard key={p.id} p={p} tabela={tabela} big={per === 1} delay={i * 0.35} />
      ))}
    </main>
  );
}

function ProductCard({ p, tabela, big, delay }: { p: TvProduct; tabela: Tabela; big: boolean; delay: number }) {
  const prices =
    tabela === "ambos"
      ? [
          { label: "Varejo", value: p.retail },
          { label: "Atacado", value: p.wholesale ?? 0 },
        ].filter((x) => x.value > 0)
      : [{ label: "", value: tabela === "atacado" ? p.wholesale ?? 0 : p.retail }];
  return (
    <article
      className={`relative flex min-w-0 flex-1 overflow-hidden rounded-[2vw] border border-white/40 bg-white/90 text-slate-900 shadow-2xl backdrop-blur ${
        big ? "flex-row" : "flex-col"
      } ${p.promo ? "animate-promo" : ""}`}
    >
      {p.promo && (
        <span className="absolute left-[1vw] top-[1vw] z-10 rounded-full bg-red-600 px-[1vw] py-[.4vw] text-[clamp(.8rem,1.2vw,1.6rem)] font-extrabold text-white shadow-lg">
          PROMOÇÃO
        </span>
      )}
      <div className={`flex min-h-0 items-center justify-center bg-white ${big ? "w-1/2" : "flex-1"}`}>
        {p.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.image_url}
            alt=""
            className="animate-float max-h-full max-w-full object-contain p-[1.5vw]"
            style={{ animationDelay: `${delay}s` }}
          />
        ) : (
          <span className="text-[8vw] opacity-30">📦</span>
        )}
      </div>
      <div className={`flex flex-col justify-center gap-[.6vh] p-[1.5vw] ${big ? "w-1/2" : ""}`}>
        <h2
          className={`font-extrabold leading-tight ${big ? "line-clamp-4 text-[clamp(1.6rem,3.6vw,4.5rem)]" : "line-clamp-2 text-[clamp(1rem,1.8vw,2.4rem)]"}`}
        >
          {p.name}
        </h2>
        <p className="text-[clamp(.7rem,.9vw,1.2rem)] opacity-50">Ref. {p.sku}</p>
        {prices.map((x) => (
          <p key={x.label} className="leading-none">
            {x.label && <span className="mr-2 text-[clamp(.8rem,1.1vw,1.5rem)] font-bold uppercase opacity-60">{x.label}</span>}
            <span
              className={`font-black tracking-tight text-red-600 ${
                big ? "text-[clamp(3rem,7vw,9rem)]" : prices.length > 1 ? "text-[clamp(1.6rem,3vw,4rem)]" : "text-[clamp(2rem,4.2vw,5.5rem)]"
              }`}
            >
              {brl(x.value)}
            </span>
          </p>
        ))}
      </div>
    </article>
  );
}

function VideoSlide({ media, youtubeSegundos, onEnd }: { media: Media; youtubeSegundos: number; onEnd: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const yt = media.type === "url" && media.url ? youtubeId(media.url) : null;
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let url: string | null = null;
    if (media.type === "file") {
      getMedia(media.id)
        .then((blob) => {
          if (!blob) return onEnd();
          url = URL.createObjectURL(blob);
          setSrc(url);
        })
        .catch(onEnd);
    } else if (!yt) setSrc(media.url ?? null);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media.id]);

  // YouTube não avisa quando termina: passa depois de X segundos. Trava de segurança de 10 min para os outros.
  useEffect(() => {
    const t = setTimeout(onEnd, yt ? Math.max(5, youtubeSegundos) * 1000 : 10 * 60_000);
    return () => clearTimeout(t);
  }, [yt, youtubeSegundos, onEnd]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !src) return;
    v.play().catch(() => {
      // sem interação do usuário o navegador só permite vídeo mudo
      v.muted = true;
      v.play().catch(onEnd);
    });
  }, [src, onEnd]);

  return (
    <main className="tv-in relative flex min-h-0 flex-1 items-center justify-center bg-black">
      {yt ? (
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&mute=1&controls=0&loop=1&playlist=${yt}&rel=0&modestbranding=1`}
          allow="autoplay; encrypted-media"
          title={media.name}
        />
      ) : (
        src && <video ref={ref} src={src} className="h-full w-full object-contain" playsInline onEnded={onEnd} onError={onEnd} />
      )}
    </main>
  );
}

/* ---------------- Áudio ambiente ---------------- */
function BackgroundAudio({ cfg }: { cfg: Config }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [inVideo, setInVideo] = useState(false);
  const a = cfg.audio;

  useEffect(() => {
    let url: string | null = null;
    setSrc(null);
    if (!a) return;
    if (a.type === "file") {
      getMedia(a.id).then((blob) => {
        if (blob) {
          url = URL.createObjectURL(blob);
          setSrc(url);
        }
      });
    } else setSrc(a.url ?? null);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [a?.id, a?.url, a?.type, a]);

  useEffect(() => {
    if (!videoEvents) return;
    const on = () => setInVideo(true);
    const off = () => setInVideo(false);
    videoEvents.addEventListener("start", on);
    videoEvents.addEventListener("end", off);
    return () => {
      videoEvents.removeEventListener("start", on);
      videoEvents.removeEventListener("end", off);
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    el.volume = Math.min(1, Math.max(0, cfg.volume));
    if (cfg.somLigado && !inVideo) {
      el.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    } else el.pause();
  }, [src, cfg.somLigado, cfg.volume, inVideo]);

  if (!a || !src) return null;
  return (
    <>
      <audio ref={ref} src={src} loop preload="auto" />
      {blocked && cfg.somLigado && (
        <button
          onClick={() => ref.current?.play().then(() => setBlocked(false)).catch(() => {})}
          className="fixed left-4 top-[12vh] z-30 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white"
        >
          🔊 Toque aqui para ativar o som
        </button>
      )}
    </>
  );
}

/* ---------------- QR Code ---------------- */
function QrCorner({ bottomOffset }: { bottomOffset: boolean }) {
  const [img, setImg] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/`, { margin: 1, width: 360, errorCorrectionLevel: "M" })
      .then(setImg)
      .catch(() => {});
  }, []);
  if (!img) return null;
  return (
    <div
      className="pointer-events-none fixed right-[1.5vw] z-20 flex w-[clamp(110px,11vw,220px)] flex-col items-center rounded-2xl bg-white p-[.6vw] text-center shadow-2xl"
      style={{ bottom: bottomOffset ? "calc(clamp(1rem,2vw,2.5rem) + 4vh)" : "1.5vw" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img} alt="QR Code da loja online" className="w-full" />
      <p className="mt-1 text-[clamp(.6rem,.8vw,1.05rem)] font-bold leading-tight text-slate-900">Aponte a câmera e peça pelo celular</p>
    </div>
  );
}

/* ---------------- Painel de configuração (engrenagem) ---------------- */
function SettingsPanel({
  cfg,
  setCfg,
  categories,
  aviso,
  updatedAt,
  offline,
  total,
  onRefresh,
  onClose,
}: {
  cfg: Config;
  setCfg: React.Dispatch<React.SetStateAction<Config | null>>;
  categories: string[];
  aviso: string | null;
  updatedAt: string | null;
  offline: boolean;
  total: number;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const set = (patch: Partial<Config>) => setCfg((c) => (c ? { ...c, ...patch } : c));
  const [videoUrl, setVideoUrl] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [tokenDraft, setTokenDraft] = useState(cfg.token);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function addVideoFile(f: File | undefined) {
    if (!f) return;
    setErr(null);
    setBusy(true);
    try {
      const id = uid();
      await putMedia(id, f);
      set({ videos: [...cfg.videos, { id, type: "file", name: f.name }] });
    } catch {
      setErr("Não foi possível guardar o vídeo neste aparelho (pouco espaço?).");
    }
    setBusy(false);
  }
  async function setAudioFile(f: File | undefined) {
    if (!f) return;
    setErr(null);
    setBusy(true);
    try {
      if (cfg.audio?.type === "file") await deleteMedia(cfg.audio.id);
      const id = uid();
      await putMedia(id, f);
      set({ audio: { id, type: "file", name: f.name }, somLigado: true });
    } catch {
      setErr("Não foi possível guardar o áudio neste aparelho.");
    }
    setBusy(false);
  }
  const isHttp = (u: string) => /^https?:\/\//i.test(u.trim());

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-md overflow-y-auto bg-white p-5 text-sm text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Configurar Modo TV</h2>
          <button onClick={onClose} className="btn-ghost px-3 py-1">Fechar</button>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Tudo fica salvo nesta TV e continua valendo se a internet cair ou o aparelho reiniciar.
        </p>

        <Section title="Tabela de preço">
          <Seg
            value={cfg.tabela}
            options={[
              ["varejo", "Apenas varejo"],
              ["atacado", "Apenas atacado"],
              ["ambos", "Ambos"],
            ]}
            onChange={(v) => set({ tabela: v as Tabela })}
          />
          {cfg.tabela !== "varejo" && (
            <div className="mt-3">
              <label className="label">Token de atacado</label>
              <div className="flex gap-2">
                <input
                  className="input"
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value.trim())}
                  placeholder="Cole aqui o token"
                />
                <button className="btn-primary" onClick={() => set({ token: tokenDraft })}>Salvar</button>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Por segurança, o preço de atacado só aparece com um token de atacado válido (crie um em Painel → Tokens de
                Atacado, por exemplo &quot;TV da loja&quot;).
              </p>
            </div>
          )}
          {aviso && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{aviso}</p>}
        </Section>

        <Section title="Produtos exibidos">
          <Seg
            value={cfg.filtro}
            options={[
              ["todos", "Todo o catálogo"],
              ["promo", "Promoções"],
              ["categorias", "Categorias"],
            ]}
            onChange={(v) => set({ filtro: v as Config["filtro"] })}
          />
          {cfg.filtro === "categorias" && (
            <div className="mt-3 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
              {categories.map((c) => {
                const on = cfg.categorias.includes(c);
                return (
                  <button
                    key={c}
                    onClick={() => set({ categorias: on ? cfg.categorias.filter((x) => x !== c) : [...cfg.categorias, c] })}
                    className={`chip ${on ? "border-transparent bg-slate-900 text-white" : "border-slate-300"}`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            {total} produtos com estoque na exibição. Produtos esgotados ficam ocultos automaticamente.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <label className="label">Produtos por tela</label>
              <select className="input" value={cfg.porSlide} onChange={(e) => set({ porSlide: Number(e.target.value) as Config["porSlide"] })}>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Segundos por tela</label>
              <input className="input" type="number" min={3} max={120} value={cfg.segundos} onChange={(e) => set({ segundos: Number(e.target.value) || 8 })} />
            </div>
          </div>
          <label className="mt-3 flex items-center gap-2">
            <input type="checkbox" checked={cfg.aleatorio} onChange={(e) => set({ aleatorio: e.target.checked })} /> Ordem aleatória
          </label>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" checked={cfg.soComFoto} onChange={(e) => set({ soComFoto: e.target.checked })} /> Mostrar só produtos com foto
          </label>
        </Section>

        <Section title="Vídeos promocionais">
          {cfg.videos.length > 0 && (
            <ul className="mb-3 space-y-1">
              {cfg.videos.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1">
                  <span className="truncate">{v.type === "file" ? "📁" : "🔗"} {v.name}</span>
                  <button
                    className="text-xs font-semibold text-red-600"
                    onClick={async () => {
                      if (v.type === "file") await deleteMedia(v.id).catch(() => {});
                      set({ videos: cfg.videos.filter((x) => x.id !== v.id) });
                    }}
                  >
                    remover
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input className="input" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="Link do vídeo (MP4 ou YouTube)" />
            <button
              className="btn-primary"
              disabled={!isHttp(videoUrl)}
              onClick={() => {
                set({ videos: [...cfg.videos, { id: uid(), type: "url", name: videoUrl.trim(), url: videoUrl.trim() }] });
                setVideoUrl("");
              }}
            >
              Adicionar
            </button>
          </div>
          <label className="btn-ghost mt-2 w-full cursor-pointer">
            {busy ? "Guardando…" : "Escolher arquivo de vídeo (MP4)"}
            <input type="file" accept="video/*" className="hidden" onChange={(e) => addVideoFile(e.target.files?.[0])} />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <label className="label">Vídeo a cada (telas)</label>
              <input className="input" type="number" min={1} max={100} value={cfg.videoACada} onChange={(e) => set({ videoACada: Number(e.target.value) || 5 })} />
            </div>
            <div>
              <label className="label">Duração YouTube (s)</label>
              <input className="input" type="number" min={5} max={600} value={cfg.youtubeSegundos} onChange={(e) => set({ youtubeSegundos: Number(e.target.value) || 30 })} />
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Arquivos ficam guardados nesta TV e tocam mesmo sem internet. Vídeos do YouTube precisam de internet e passam sem som.
          </p>
        </Section>

        <Section title="Som ambiente">
          {cfg.audio && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1">
              <span className="truncate">{cfg.audio.type === "file" ? "📁" : "📻"} {cfg.audio.name}</span>
              <button
                className="text-xs font-semibold text-red-600"
                onClick={async () => {
                  if (cfg.audio?.type === "file") await deleteMedia(cfg.audio.id).catch(() => {});
                  set({ audio: null });
                }}
              >
                remover
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <input className="input" value={audioUrl} onChange={(e) => setAudioUrl(e.target.value)} placeholder="Link de MP3 ou rádio (streaming)" />
            <button
              className="btn-primary"
              disabled={!isHttp(audioUrl)}
              onClick={async () => {
                if (cfg.audio?.type === "file") await deleteMedia(cfg.audio.id).catch(() => {});
                set({ audio: { id: uid(), type: "url", name: audioUrl.trim(), url: audioUrl.trim() }, somLigado: true });
                setAudioUrl("");
              }}
            >
              Usar
            </button>
          </div>
          <label className="btn-ghost mt-2 w-full cursor-pointer">
            Escolher arquivo de música (MP3)
            <input type="file" accept="audio/*" className="hidden" onChange={(e) => setAudioFile(e.target.files?.[0])} />
          </label>
          <div className="mt-3 flex items-center gap-3">
            <button className={`btn ${cfg.somLigado ? "bg-emerald-600 text-white" : "bg-slate-200"}`} onClick={() => set({ somLigado: !cfg.somLigado })}>
              {cfg.somLigado ? "🔊 Ligado" : "🔇 Mudo"}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={cfg.volume}
              onChange={(e) => set({ volume: Number(e.target.value) })}
              className="flex-1"
              aria-label="Volume"
            />
            <span className="w-10 text-right text-xs">{Math.round(cfg.volume * 100)}%</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">A música pausa sozinha enquanto um vídeo promocional está passando.</p>
        </Section>

        <Section title="Letreiro do rodapé">
          <input
            className="input"
            value={cfg.letreiro}
            onChange={(e) => set({ letreiro: e.target.value })}
            placeholder="Vazio = usa o aviso configurado no painel"
          />
        </Section>

        <Section title="Atualização">
          <div className="flex items-center gap-2">
            <span>Atualizar preços a cada</span>
            <input className="input w-20" type="number" min={1} max={120} value={cfg.atualizarMin} onChange={(e) => set({ atualizarMin: Number(e.target.value) || 5 })} />
            <span>min</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {offline ? "Sem conexão agora, exibindo os últimos dados salvos. " : ""}
            {updatedAt ? `Última atualização: ${new Date(updatedAt).toLocaleString("pt-BR")}` : "Ainda não atualizado."}
          </p>
          <div className="mt-3 flex gap-2">
            <button className="btn-ghost flex-1" onClick={onRefresh}>Atualizar agora</button>
            <button
              className="btn-primary flex-1"
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
            >
              Tela cheia
            </button>
          </div>
        </Section>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 border-t border-slate-100 pt-4">
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

function Seg({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
      {options.map(([v, l]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`rounded-lg px-2 py-2 text-xs font-semibold ${value === v ? "bg-white shadow" : "text-slate-600"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
