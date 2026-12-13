import "server-only";
import { db } from "./supabase";
import type { Branding, CatalogProduct, SellerLite, Settings } from "./types";

export async function getSettings(): Promise<Settings> {
  const { data } = await db().from("settings").select("*").eq("id", 1).maybeSingle();
  return {
    store_name: data?.store_name ?? "Minha Loja",
    store_whatsapp: data?.store_whatsapp ?? "",
    wholesale_min_order: Number(data?.wholesale_min_order ?? 0),
    logo_url: data?.logo_url ?? null,
    background_url: data?.background_url ?? null,
    theme: data?.theme === "dark" ? "dark" : "light",
    accent_color: /^#[0-9a-fA-F]{6}$/.test(data?.accent_color ?? "") ? data!.accent_color : "#f59e0b",
    tagline: data?.tagline ?? "Importados & variedades",
    marquee_text: data?.marquee_text ?? null,
    marquee_enabled: !!data?.marquee_enabled,
    carousel_enabled: data?.carousel_enabled ?? true,
    bg_overlay: clampInt(data?.bg_overlay, 0, 90, 25),
    panel_opacity: clampInt(data?.panel_opacity, 20, 100, 75),
    surface_color: hexOrNull(data?.surface_color),
    text_color: hexOrNull(data?.text_color),
    custom_themes: Array.isArray(data?.custom_themes) ? data!.custom_themes : [],
  };
}

const hexOrNull = (v: unknown) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : null);
const clampInt = (v: unknown, min: number, max: number, dflt: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : dflt;
};

/** Só os campos visuais (seguros para enviar ao navegador). */
export function brandingOf(s: Settings): Branding {
  return {
    store_name: s.store_name,
    logo_url: s.logo_url,
    background_url: s.background_url,
    theme: s.theme,
    accent_color: s.accent_color,
    tagline: s.tagline,
    marquee_text: s.marquee_text,
    marquee_enabled: s.marquee_enabled,
    carousel_enabled: s.carousel_enabled,
    bg_overlay: s.bg_overlay,
    panel_opacity: s.panel_opacity,
    surface_color: s.surface_color,
    text_color: s.text_color,
  };
}

export async function getActiveSellers(): Promise<SellerLite[]> {
  const { data } = await db()
    .from("sellers")
    .select("id, name, code")
    .eq("active", true)
    .order("name");
  return data ?? [];
}

export async function getSellerByCode(code: string | undefined | null): Promise<SellerLite | null> {
  if (!code) return null;
  const { data } = await db()
    .from("sellers")
    .select("id, name, code")
    .eq("code", code.toLowerCase().trim())
    .eq("active", true)
    .maybeSingle();
  return data ?? null;
}

/**
 * Valida um token (atacado ou varejo). Só retorna algo se o token existir,
 * for do tipo pedido, estiver ativo, não expirado e o vendedor estiver ativo.
 */
export async function validateToken(token: string | undefined | null, kind: "WHOLESALE" | "RETAIL" | "ANY") {
  if (!token || token.length < 4 || token.length > 64) return null;
  const { data } = await db()
    .from("wholesale_tokens")
    .select("id, token, kind, label, expires_at, active, sellers!inner(id, name, code, active)")
    .eq("token", token.trim())
    .eq("active", true)
    .maybeSingle();
  if (data && kind !== "ANY" && data.kind !== kind) return null;
  if (!data) return null;
  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return null;
  const seller = data.sellers as unknown as SellerLite & { active: boolean };
  if (!seller?.active) return null;
  return {
    id: data.id as string,
    token: data.token as string,
    kind: data.kind as "WHOLESALE" | "RETAIL",
    label: data.label as string | null,
    seller: { id: seller.id, name: seller.name, code: seller.code },
  };
}

/** Atalho: somente tokens de ATACADO liberam price_wholesale. */
export const validateWholesaleToken = (token: string | undefined | null) => validateToken(token, "WHOLESALE");

/**
 * Carrega os produtos da vitrine.
 * SEGURANÇA: a coluna price_wholesale só é selecionada quando o chamador
 * passa "WHOLESALE" — o que acontece apenas depois de validateWholesaleToken.
 */
export async function getCatalogProducts(mode: "RETAIL" | "WHOLESALE"): Promise<CatalogProduct[]> {
  const priceCol = mode === "WHOLESALE" ? "price_wholesale" : "price_retail";
  const rows: CatalogProduct[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db()
      .from("products")
      .select(`id, sku, name, category, stock, image_url, promo, ${priceCol}`)
      .eq("active", true)
      .gt(priceCol, 0)
      .order("category", { ascending: true, nullsFirst: false })
      .order("name")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    for (const p of (data ?? []) as unknown as Record<string, unknown>[]) {
      rows.push({
        id: p.id as string,
        sku: p.sku as string,
        name: p.name as string,
        category: (p.category as string) ?? null,
        stock: Number(p.stock ?? 0),
        image_url: (p.image_url as string) ?? null,
        promo: !!p.promo,
        price: Number(p[priceCol] ?? 0),
      });
    }
    if (!data || data.length < pageSize) break;
  }
  return rows;
}
