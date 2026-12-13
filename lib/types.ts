/** Produto como chega à vitrine: um único campo "price", já resolvido no servidor. */
export type CatalogProduct = {
  id: string;
  sku: string;
  name: string;
  category: string | null;
  price: number;
  stock: number;
  image_url: string | null;
  promo: boolean;
};

export type SellerLite = { id: string; name: string; code: string };

export type Branding = {
  store_name: string;
  logo_url: string | null;
  background_url: string | null;
  theme: "light" | "dark";
  accent_color: string;
  tagline: string;
  marquee_text: string | null;
  marquee_enabled: boolean;
  carousel_enabled: boolean;
  bg_overlay: number; // 0..90
  panel_opacity: number; // 20..100
  surface_color: string | null;
  text_color: string | null;
};

/** Tema salvo manualmente no painel (ex.: "Dia dos Pais"). */
export type CustomTheme = {
  id: string;
  name: string;
  logo_url: string | null;
  background_url: string | null;
  theme: "light" | "dark";
  accent_color: string;
  surface_color: string | null;
  text_color: string | null;
  marquee_text: string | null;
  bg_overlay: number;
  panel_opacity: number;
};

export type Settings = Branding & {
  custom_themes: CustomTheme[];
  store_whatsapp: string;
  wholesale_min_order: number;
};

export type SaleMode = "RETAIL" | "WHOLESALE";

export type AdminProduct = {
  id: string;
  sku: string;
  ean: string | null;
  name: string;
  category: string | null;
  price_retail: number;
  price_wholesale: number;
  stock: number;
  image_url: string | null;
  image_source: "MANUAL" | "AUTO_WEB" | "NONE";
  active: boolean;
  promo: boolean;
  updated_at: string;
};

export type Seller = SellerLite & { commission_rate: number; active: boolean; whatsapp: string | null };

export type WholesaleToken = {
  id: string;
  token: string;
  seller_id: string;
  label: string | null;
  expires_at: string | null;
  active: boolean;
  kind: "WHOLESALE" | "RETAIL";
  created_at: string;
  sellers?: { name: string } | null;
};
