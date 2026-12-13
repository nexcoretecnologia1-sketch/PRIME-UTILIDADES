import type { Branding } from "@/lib/types";

/** Converte #rrggbb + opacidade (0..1) em rgb() com alfa. */
export function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${Math.max(0, Math.min(1, alpha))})`;
}

/** Cores efetivas (cor escolhida no painel ou o padrão do tema). */
export function surfaceOf(b: Branding) {
  const dark = b.theme === "dark";
  const surface = b.surface_color ?? (dark ? "#0f172a" : "#ffffff");
  const ink = b.text_color ?? (dark ? "#f1f5f9" : "#0f172a");
  return { surface, ink, opacity: (b.panel_opacity ?? 75) / 100 };
}

/**
 * Fundo com imagem (tela inteira: cover + center + fixed), véu de escurecimento
 * ajustável e variáveis de cor usadas pelos cards/barras com efeito de vidro fosco:
 *   --accent, --surface (com opacidade), --surface-solid, --ink
 */
export function BrandShell({ branding, children }: { branding: Branding; children: React.ReactNode }) {
  const dark = branding.theme === "dark";
  const { surface, ink, opacity } = surfaceOf(branding);
  const overlay = (branding.bg_overlay ?? 25) / 100;
  return (
    <div
      className={`relative min-h-dvh ${dark ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"}`}
      style={{
        ["--accent" as string]: branding.accent_color,
        ["--surface" as string]: rgba(surface, opacity),
        ["--surface-solid" as string]: surface,
        ["--ink" as string]: ink,
      }}
    >
      {branding.background_url && (
        <div
          aria-hidden
          className="page-bg pointer-events-none"
          style={{ backgroundImage: `url("${branding.background_url.replace(/"/g, "%22")}")` }}
        />
      )}
      {branding.background_url && overlay > 0 && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0"
          style={{ background: dark ? `rgb(2 6 23 / ${overlay})` : `rgb(255 255 255 / ${overlay})` }}
        />
      )}
      <div className="relative">{children}</div>
    </div>
  );
}
