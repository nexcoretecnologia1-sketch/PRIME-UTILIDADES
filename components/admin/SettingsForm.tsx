"use client";

import { useState, useTransition } from "react";
import { saveCustomThemes, saveSettings } from "@/app/admin/actions";
import { rgba, surfaceOf } from "@/components/BrandShell";
import type { CustomTheme, Settings } from "@/lib/types";

const PRESETS: { name: string; accent: string; theme: "light" | "dark"; marquee: string }[] = [
  { name: "Padrão", accent: "#f59e0b", theme: "light", marquee: "" },
  { name: "Natal", accent: "#dc2626", theme: "dark", marquee: "🎄 Ofertas de Natal! Garanta já os presentes de fim de ano 🎁" },
  { name: "Black Friday", accent: "#facc15", theme: "dark", marquee: "🔥 BLACK FRIDAY: descontos em toda a loja por tempo limitado 🔥" },
  { name: "Dia das Mães", accent: "#ec4899", theme: "light", marquee: "💐 Presentes especiais para o Dia das Mães" },
  { name: "Volta às aulas", accent: "#2563eb", theme: "light", marquee: "✏️ Volta às aulas com preços especiais" },
];

export function SettingsForm({ initial }: { initial: Settings }) {
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [themes, setThemes] = useState<CustomTheme[]>(initial.custom_themes ?? []);
  const [newName, setNewName] = useState<string | null>(null);
  const [themeBusy, startTheme] = useTransition();

  function persistThemes(next: CustomTheme[], okMsg: string) {
    startTheme(async () => {
      const r = await saveCustomThemes(next);
      if (r.ok) {
        setThemes(r.themes ?? next);
        setMsg(okMsg);
      } else setMsg(r.error);
    });
  }
  function createTheme() {
    const name = (newName ?? "").trim();
    if (!name) return setMsg("Digite o nome do tema.");
    const t: CustomTheme = {
      id: Math.random().toString(36).slice(2, 10),
      name,
      logo_url: s.logo_url,
      background_url: s.background_url,
      theme: s.theme,
      accent_color: s.accent_color,
      surface_color: s.surface_color,
      text_color: s.text_color,
      marquee_text: s.marquee_text,
      bg_overlay: s.bg_overlay,
      panel_opacity: s.panel_opacity,
    };
    setNewName(null);
    persistThemes([...themes, t], `Tema "${name}" salvo. Ele aparece na lista de temas prontos.`);
  }
  function applyTheme(t: CustomTheme) {
    setS({
      ...s,
      logo_url: t.logo_url,
      background_url: t.background_url,
      theme: t.theme,
      accent_color: t.accent_color,
      surface_color: t.surface_color,
      text_color: t.text_color,
      marquee_text: t.marquee_text,
      marquee_enabled: !!t.marquee_text,
      bg_overlay: t.bg_overlay,
      panel_opacity: t.panel_opacity,
    });
    setMsg(`Tema "${t.name}" aplicado no formulário. Clique em Salvar para publicar.`);
  }

  async function upload(kind: "logo" | "background", file: File) {
    setMsg(null);
    setUploading(kind);
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", file);
    const r = await fetch("/api/admin/upload-branding", { method: "POST", body: fd });
    const json = await r.json();
    setUploading(null);
    if (!r.ok) return setMsg(json.error ?? "Erro no upload");
    setS((prev) => ({ ...prev, [kind === "logo" ? "logo_url" : "background_url"]: json.url }));
    setMsg("Imagem enviada. Clique em Salvar para aplicar.");
  }

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });

  return (
    <form
      className="grid gap-4 lg:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveSettings(s);
          setMsg(r.ok ? r.message ?? "Salvo." : r.error);
        });
      }}
    >
      <section className="card space-y-4 p-5">
        <h2 className="font-extrabold">Loja</h2>
        <div>
          <label className="label">Nome da loja</label>
          <input className="input" value={s.store_name} onChange={(e) => set("store_name", e.target.value)} />
        </div>
        <div>
          <label className="label">Frase abaixo do nome</label>
          <input className="input" value={s.tagline} onChange={(e) => set("tagline", e.target.value)} />
        </div>
        <div>
          <label className="label">WhatsApp da loja (usado quando o vendedor não tem número)</label>
          <input
            className="input"
            inputMode="numeric"
            placeholder="5511987654321"
            value={s.store_whatsapp}
            onChange={(e) => set("store_whatsapp", e.target.value.replace(/\D/g, ""))}
          />
        </div>
        <div>
          <label className="label">Pedido mínimo do atacado (R$)</label>
          <input
            className="input"
            type="number"
            step="0.01"
            min="0"
            value={s.wholesale_min_order}
            onChange={(e) => set("wholesale_min_order", Number(e.target.value))}
          />
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-extrabold">Aparência da vitrine e do painel</h2>
        <div>
          <label className="label">Temas prontos (datas comemorativas)</label>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                type="button"
                key={p.name}
                className="chip border-slate-200 bg-white"
                onClick={() =>
                  setS({ ...s, accent_color: p.accent, theme: p.theme, surface_color: null, text_color: null, marquee_text: p.marquee || s.marquee_text, marquee_enabled: !!p.marquee || s.marquee_enabled })
                }
              >
                <span className="mr-1 inline-block h-3 w-3 rounded-full align-middle" style={{ background: p.accent }} />
                {p.name}
              </button>
            ))}
            {themes.map((t) => (
              <span key={t.id} className="chip inline-flex items-center gap-1 border-slate-300 bg-white pr-1">
                <button type="button" onClick={() => applyTheme(t)} className="inline-flex items-center">
                  <span className="mr-1 inline-block h-3 w-3 rounded-full align-middle" style={{ background: t.accent_color }} />
                  {t.name}
                </button>
                <button
                  type="button"
                  title="Excluir tema"
                  disabled={themeBusy}
                  onClick={() => {
                    if (confirm(`Excluir o tema "${t.name}"?`)) persistThemes(themes.filter((x) => x.id !== t.id), `Tema "${t.name}" excluído.`);
                  }}
                  className="ml-1 rounded-full px-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  ×
                </button>
              </span>
            ))}
            {newName === null ? (
              <button type="button" onClick={() => setNewName("")} className="chip border-dashed border-slate-400 bg-white text-slate-700">
                + Novo Tema
              </button>
            ) : (
              <span className="inline-flex items-center gap-1">
                <input
                  autoFocus
                  className="input w-44 py-1.5"
                  placeholder="Ex.: Dia dos Pais"
                  maxLength={40}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      createTheme();
                    }
                    if (e.key === "Escape") setNewName(null);
                  }}
                />
                <button type="button" disabled={themeBusy} onClick={createTheme} className="btn-primary px-3 py-1.5 text-xs">
                  Salvar tema
                </button>
                <button type="button" onClick={() => setNewName(null)} className="btn-ghost px-2 py-1.5 text-xs">
                  Cancelar
                </button>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            &quot;+ Novo Tema&quot; guarda a aparência atual (logo, fundo, cores, transparências e texto da faixa). Depois de escolher
            um tema, clique em Salvar para publicar.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <ImageField
            label="Logo"
            url={s.logo_url}
            busy={uploading === "logo"}
            onFile={(f) => upload("logo", f)}
            onClear={() => set("logo_url", null)}
            contain
          />
          <ImageField
            label="Imagem de fundo"
            url={s.background_url}
            busy={uploading === "background"}
            onFile={(f) => upload("background", f)}
            onClear={() => set("background_url", null)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Tema</label>
            <div className="grid grid-cols-2 gap-1">
              {(["light", "dark"] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => set("theme", t)}
                  className={`btn py-2 ${s.theme === t ? "bg-slate-900 text-white" : "btn-ghost"}`}
                >
                  {t === "light" ? "☀️ Claro" : "🌙 Escuro"}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Cor de destaque</label>
            <input
              type="color"
              className="h-[42px] w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
              value={s.accent_color}
              onChange={(e) => set("accent_color", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <ColorField
            label="Cor dos cards e barras"
            value={s.surface_color}
            fallback={surfaceOf(s).surface}
            onChange={(v) => set("surface_color", v)}
          />
          <ColorField label="Cor dos textos" value={s.text_color} fallback={surfaceOf(s).ink} onChange={(v) => set("text_color", v)} />
        </div>

        <Slider
          label="Escurecimento do fundo"
          hint={s.theme === "dark" ? "0% = imagem pura · 90% = quase preto" : "0% = imagem pura · 90% = quase branco"}
          min={0}
          max={90}
          value={s.bg_overlay}
          onChange={(v) => set("bg_overlay", v)}
        />
        <Slider
          label="Opacidade dos cards e do cabeçalho (vidro fosco)"
          hint="Menos = fundo mais visível · Mais = leitura mais forte"
          min={20}
          max={100}
          value={s.panel_opacity}
          onChange={(v) => set("panel_opacity", v)}
        />
        <Preview s={s} />

        <div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={s.marquee_enabled} onChange={(e) => set("marquee_enabled", e.target.checked)} />
            Faixa rolante de avisos e promoções
          </label>
          <input
            className="input mt-2"
            placeholder="Ex.: Frete grátis acima de R$ 200 • Novidades toda semana!"
            value={s.marquee_text ?? ""}
            onChange={(e) => set("marquee_text", e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={s.carousel_enabled} onChange={(e) => set("carousel_enabled", e.target.checked)} />
          Vitrine de destaques em movimento (produtos com foto e estoque)
        </label>
      </section>

      <div className="flex items-center gap-3 lg:col-span-2">
        <button disabled={pending || !!uploading} className="btn-primary px-8">
          {pending ? "Salvando…" : "Salvar"}
        </button>
        <a href="/" target="_blank" className="btn-ghost">Ver vitrine ↗</a>
        {msg && <p className="text-sm">{msg}</p>}
      </div>
    </form>
  );
}

function ColorField({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: string | null;
  fallback: string;
  onChange: (v: string | null) => void;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="flex gap-1">
        <input
          type="color"
          className="h-[42px] w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
          value={value ?? fallback}
          onChange={(e) => onChange(e.target.value)}
        />
        {value && (
          <button type="button" onClick={() => onChange(null)} className="btn-ghost px-2 text-xs" title="Voltar ao padrão do tema">
            Padrão
          </button>
        )}
      </div>
    </div>
  );
}

function Slider({
  label,
  hint,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  min: number;
  max: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="label flex justify-between">
        <span>{label}</span>
        <span className="text-slate-700">{value}%</span>
      </label>
      <input type="range" min={min} max={max} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-slate-900" />
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}

/** Prévia ao vivo: fundo + véu + card de vidro com as cores escolhidas. */
function Preview({ s }: { s: Settings }) {
  const { surface, ink, opacity } = surfaceOf(s);
  const dark = s.theme === "dark";
  return (
    <div>
      <label className="label">Prévia</label>
      <div
        className="relative h-40 overflow-hidden rounded-xl border border-slate-200 bg-cover bg-center"
        style={{ backgroundImage: s.background_url ? `url("${s.background_url.replace(/"/g, "%22")}")` : undefined, backgroundColor: dark ? "#020617" : "#f8fafc" }}
      >
        <div className="absolute inset-0" style={{ background: dark ? `rgb(2 6 23 / ${s.bg_overlay / 100})` : `rgb(255 255 255 / ${s.bg_overlay / 100})` }} />
        <div
          className="relative flex items-center gap-2 px-3 py-2 text-sm font-extrabold"
          style={{ background: rgba(surface, opacity), color: ink, backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)" }}
        >
          {s.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.logo_url} alt="" className="h-7 w-auto" />
          )}
          {s.store_name}
        </div>
        <div className="relative flex gap-2 p-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="w-28 overflow-hidden rounded-xl border border-white/20"
              style={{ background: rgba(surface, opacity), color: ink, backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)" }}
            >
              <div className="h-8 bg-white" />
              <div className="p-1.5 text-[10px] font-semibold leading-tight">
                Produto exemplo
                <div className="text-xs font-extrabold">R$ 19,90</div>
                <div className="mt-1 rounded py-0.5 text-center text-[9px] font-bold text-slate-900" style={{ background: s.accent_color }}>
                  Adicionar
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ImageField({
  label,
  url,
  busy,
  onFile,
  onClear,
  contain,
}: {
  label: string;
  url: string | null;
  busy: boolean;
  onFile: (f: File) => void;
  onClear: () => void;
  contain?: boolean;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className={`h-full w-full ${contain ? "object-contain p-2" : "object-cover"}`} />
        ) : (
          <span className="text-xs text-slate-400">Sem imagem</span>
        )}
      </div>
      <div className="mt-1 flex gap-1">
        <label className="btn-ghost flex-1 cursor-pointer px-2 py-1.5 text-xs">
          {busy ? "Enviando…" : "Enviar"}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        {url && (
          <button type="button" onClick={onClear} className="btn-ghost px-2 py-1.5 text-xs text-red-600">
            Remover
          </button>
        )}
      </div>
    </div>
  );
}
