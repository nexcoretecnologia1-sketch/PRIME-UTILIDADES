"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, createSession, destroySession, renewSessionAfterPasswordChange, requireAdmin, setPassword } from "@/lib/auth";
import { onlyDigits, parseNumber } from "@/lib/format";
import { db } from "@/lib/supabase";
import type { CustomTheme } from "@/lib/types";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const done = (message?: string): Result => {
  revalidatePath("/admin");
  return { ok: true, message };
};
const fail = (e: unknown): Result => ({
  ok: false,
  error: e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String(e.message) : "Erro",
});

// ---------------- Login ----------------
export async function login(_: unknown, form: FormData) {
  await new Promise((r) => setTimeout(r, 500)); // desacelera força bruta
  const pwd = String(form.get("password") || "");
  let ok = false;
  try {
    ok = !!pwd && (await checkPassword(pwd));
  } catch {
    return { error: "Não foi possível validar a senha agora. Tente de novo." };
  }
  if (!ok) return { error: "Senha incorreta." };
  await createSession();
  redirect("/admin");
}

/** Troca a senha do painel: exige a senha atual. */
export async function changePassword(current: string, next: string, confirm: string): Promise<Result> {
  await requireAdmin();
  await new Promise((r) => setTimeout(r, 400));
  let ok = false;
  try {
    ok = await checkPassword(current ?? "");
  } catch {
    return { ok: false, error: "Não foi possível validar a senha agora. Tente de novo." };
  }
  if (!ok) return { ok: false, error: "A senha atual está incorreta." };
  if ((next ?? "").length < 8) return { ok: false, error: "A nova senha precisa ter pelo menos 8 caracteres." };
  if (next.length > 128) return { ok: false, error: "A nova senha é longa demais." };
  if (next !== confirm) return { ok: false, error: "A nova senha e a confirmação não são iguais." };
  if (next === current) return { ok: false, error: "A nova senha deve ser diferente da atual." };
  try {
    await setPassword(next);
  } catch (e) {
    return fail(e);
  }
  // Sessões antigas (outros aparelhos) deixam de valer; este aparelho continua logado.
  await renewSessionAfterPasswordChange();
  return { ok: true, message: "Senha alterada! A partir de agora o login exige a nova senha." };
}

export async function logout() {
  await destroySession();
  redirect("/admin/login");
}

// ---------------- Pedidos ----------------
const STATUSES = ["AGUARDANDO_PAGAMENTO", "PAGO_SEPARAR", "SAIU_ENTREGA", "CONCLUIDO", "CANCELADO"] as const;

/** Confirmar Pagamento e Liberar Entrega: paid_at = now() + PAGO_SEPARAR (trigger baixa o estoque). */
export async function confirmPayment(orderId: string): Promise<Result> {
  await requireAdmin();
  const { data, error } = await db()
    .from("orders")
    .update({ status: "PAGO_SEPARAR", paid_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("status", "AGUARDANDO_PAGAMENTO")
    .select("id");
  if (error) return fail(error);
  if (!data?.length) return { ok: false, error: "Pedido não está aguardando pagamento." };
  return done("Pagamento confirmado e estoque baixado.");
}

export async function setOrderStatus(orderId: string, status: string): Promise<Result> {
  await requireAdmin();
  if (!STATUSES.includes(status as (typeof STATUSES)[number])) return { ok: false, error: "Status inválido" };
  if (status === "PAGO_SEPARAR") return confirmPayment(orderId);
  const patch: Record<string, unknown> = { status };
  if (status === "AGUARDANDO_PAGAMENTO") patch.paid_at = null; // reabertura
  const { error } = await db().from("orders").update(patch).eq("id", orderId);
  if (error) return fail(error);
  return done();
}

const NEEDS_SQL: Result = {
  ok: false,
  error: "Falta aplicar a atualização do banco (arquivo atualizacao-v4.sql) no Supabase → SQL Editor.",
};

/** Exclui um pedido de vez (itens juntos). Opcionalmente devolve o estoque baixado. */
export async function deleteOrder(orderId: string, restock: boolean): Promise<Result> {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return { ok: false, error: "Pedido inválido." };
  const { data, error } = await db().rpc("admin_delete_order", { p_id: orderId, p_restock: !!restock });
  if (error) return error.code === "PGRST202" ? NEEDS_SQL : fail(error);
  if (!data) return { ok: false, error: "Pedido não encontrado (talvez já tenha sido excluído)." };
  revalidatePath("/admin");
  return done("Pedido excluído. Os relatórios já foram recalculados.");
}

/** Zona de perigo: apaga todos os pedidos de teste. Exige a palavra ZERAR. */
export async function resetSales(word: string, restock: boolean, deleteCustomers: boolean): Promise<Result> {
  await requireAdmin();
  if ((word ?? "").trim() !== "ZERAR") return { ok: false, error: 'Digite ZERAR (em maiúsculas) para confirmar.' };
  const { data, error } = await db().rpc("admin_reset_sales", { p_restock: !!restock, p_delete_customers: !!deleteCustomers });
  if (error) return error.code === "PGRST202" ? NEEDS_SQL : fail(error);
  revalidatePath("/admin");
  return done(`Pronto: ${data ?? 0} pedidos apagados. Produtos, fotos, vendedores e aparência foram mantidos.`);
}

// ---------------- Produtos ----------------
export type ProductInput = {
  id?: string;
  sku: string;
  ean?: string | null;
  name: string;
  category?: string | null;
  price_retail: number;
  price_wholesale: number;
  stock: number;
  active: boolean;
  promo?: boolean;
};

export async function saveProduct(p: ProductInput): Promise<Result> {
  await requireAdmin();
  const row = {
    sku: p.sku.trim(),
    ean: p.ean?.trim() || null,
    name: p.name.trim(),
    category: p.category?.trim() || null,
    price_retail: Number(p.price_retail) || 0,
    price_wholesale: Number(p.price_wholesale) || 0,
    stock: Math.trunc(Number(p.stock) || 0),
    active: !!p.active,
    promo: !!p.promo,
  };
  if (!row.sku || !row.name) return { ok: false, error: "SKU e nome são obrigatórios." };
  const { error } = p.id
    ? await db().from("products").update(row).eq("id", p.id)
    : await db().from("products").insert({ ...row, image_source: "NONE" });
  if (error) return fail(error.code === "23505" ? new Error("Já existe um produto com este SKU.") : error);
  return done("Produto salvo.");
}

export async function setProductPromo(id: string, promo: boolean): Promise<Result> {
  await requireAdmin();
  const { error } = await db().from("products").update({ promo }).eq("id", id);
  return error ? fail(error) : done();
}

export async function setProductActive(id: string, active: boolean): Promise<Result> {
  await requireAdmin();
  const { error } = await db().from("products").update({ active }).eq("id", id);
  return error ? fail(error) : done();
}

/**
 * Importação da planilha (em lotes enviados pelo navegador).
 * Upsert pelo SKU: atualiza nome/categoria/preços/estoque/EAN e NÃO envia
 * colunas de imagem — fotos existentes (inclusive MANUAL) são preservadas.
 * Produtos novos recebem image_source = 'NONE' (default da tabela).
 */
export async function importProducts(
  rows: Record<string, unknown>[]
): Promise<{ ok: boolean; inserted: number; updated: number; errors: string[] }> {
  await requireAdmin();
  const errors: string[] = [];
  const clean = new Map<string, Record<string, unknown>>();

  rows.slice(0, 1000).forEach((r, i) => {
    const sku = String(r.sku ?? "").trim();
    const name = String(r.name ?? "").trim();
    if (!sku) return errors.push(`Linha ${r.__row ?? i + 2}: sku vazio`);
    if (!name) return errors.push(`Linha ${r.__row ?? i + 2} (${sku}): name vazio`);
    const pr = parseNumber(r.price_retail);
    const pw = parseNumber(r.price_wholesale);
    const st = parseNumber(r.stock);
    clean.set(sku, {
      sku,
      ean: r.ean === undefined || r.ean === null || r.ean === "" ? null : String(r.ean).trim(),
      name,
      category: String(r.category ?? "").trim() || null,
      price_retail: pr ?? 0,
      price_wholesale: pw ?? 0,
      stock: Math.trunc(st ?? 0),
      updated_at: new Date().toISOString(),
    });
  });

  const list = Array.from(clean.values());
  if (!list.length) return { ok: errors.length === 0, inserted: 0, updated: 0, errors };

  const skus = list.map((r) => r.sku as string);
  const { data: existing, error: exErr } = await db().from("products").select("sku").in("sku", skus);
  if (exErr) return { ok: false, inserted: 0, updated: 0, errors: [exErr.message] };
  const existingSet = new Set((existing ?? []).map((e) => e.sku));

  const { error } = await db().from("products").upsert(list, { onConflict: "sku" });
  if (error) return { ok: false, inserted: 0, updated: 0, errors: [...errors, error.message] };

  revalidatePath("/admin");
  revalidatePath("/");
  const updated = skus.filter((s) => existingSet.has(s)).length;
  return { ok: true, inserted: list.length - updated, updated, errors };
}

// ---------------- Vendedores ----------------
export async function saveSeller(s: {
  id?: string;
  name: string;
  code: string;
  commission_rate: number;
  active: boolean;
  whatsapp?: string | null;
}): Promise<Result> {
  await requireAdmin();
  let whatsapp = onlyDigits(s.whatsapp ?? "");
  if (whatsapp && !whatsapp.startsWith("55")) whatsapp = `55${whatsapp}`;
  if (whatsapp && (whatsapp.length < 12 || whatsapp.length > 13)) {
    return { ok: false, error: "WhatsApp do vendedor: use DDD + número (ex.: 77988887777)." };
  }
  const code = s.code
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_-]/g, "");
  if (!s.name.trim() || !code) return { ok: false, error: "Nome e código são obrigatórios." };
  const row = {
    name: s.name.trim(),
    code,
    commission_rate: Number(s.commission_rate) || 0,
    active: s.active,
    whatsapp: whatsapp || null,
  };
  const { error } = s.id
    ? await db().from("sellers").update(row).eq("id", s.id)
    : await db().from("sellers").insert(row);
  if (error) return fail(error.code === "23505" ? new Error("Código já usado por outro vendedor.") : error);
  return done("Vendedor salvo.");
}

// ---------------- Tokens de atacado ----------------
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I

function newToken(len = 10) {
  const bytes = randomBytes(len);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export async function createToken(t: {
  seller_id: string;
  label: string;
  expires_at?: string | null;
  kind: "WHOLESALE" | "RETAIL";
}): Promise<Result> {
  await requireAdmin();
  if (!t.seller_id) return { ok: false, error: "Escolha o vendedor." };
  const kind = t.kind === "RETAIL" ? "RETAIL" : "WHOLESALE";
  const expires = t.expires_at ? new Date(`${t.expires_at}T23:59:59-03:00`).toISOString() : null;
  const { error } = await db()
    .from("wholesale_tokens")
    .insert({ token: newToken(), kind, seller_id: t.seller_id, label: t.label.trim() || null, expires_at: expires, active: true });
  return error ? fail(error) : done(kind === "RETAIL" ? "Link de varejo criado." : "Link de atacado criado.");
}

export async function setTokenActive(id: string, active: boolean): Promise<Result> {
  await requireAdmin();
  const { error } = await db().from("wholesale_tokens").update({ active }).eq("id", id);
  return error ? fail(error) : done(active ? "Token reativado." : "Token revogado.");
}

// ---------------- Configurações ----------------
export type SettingsInput = {
  store_name: string;
  store_whatsapp: string;
  wholesale_min_order: number;
  logo_url: string | null;
  background_url: string | null;
  theme: "light" | "dark";
  accent_color: string;
  tagline: string;
  marquee_text: string | null;
  marquee_enabled: boolean;
  carousel_enabled: boolean;
  bg_overlay: number;
  panel_opacity: number;
  surface_color: string | null;
  text_color: string | null;
};

const safeUrl = (u: string | null | undefined) => {
  const v = (u ?? "").trim();
  return /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null;
};

export async function saveSettings(s: SettingsInput): Promise<Result> {
  await requireAdmin();
  const phone = onlyDigits(s.store_whatsapp);
  if (!phone.startsWith("55") || phone.length < 12) {
    return { ok: false, error: "WhatsApp deve ter DDI 55 + DDD + número (ex.: 5511987654321)." };
  }
  const { error } = await db()
    .from("settings")
    .upsert({
      id: 1,
      store_name: s.store_name.trim() || "Minha Loja",
      store_whatsapp: phone,
      wholesale_min_order: Number(s.wholesale_min_order) || 0,
      logo_url: safeUrl(s.logo_url),
      background_url: safeUrl(s.background_url),
      theme: s.theme === "dark" ? "dark" : "light",
      accent_color: /^#[0-9a-fA-F]{6}$/.test(s.accent_color) ? s.accent_color : "#f59e0b",
      tagline: (s.tagline ?? "").trim().slice(0, 120),
      marquee_text: (s.marquee_text ?? "").trim().slice(0, 500) || null,
      marquee_enabled: !!s.marquee_enabled,
      carousel_enabled: !!s.carousel_enabled,
      bg_overlay: clamp(s.bg_overlay, 0, 90, 25),
      panel_opacity: clamp(s.panel_opacity, 20, 100, 75),
      surface_color: hex(s.surface_color),
      text_color: hex(s.text_color),
    });
  if (error) return fail(error);
  revalidatePath("/");
  return done("Configurações salvas.");
}

const hex = (v: string | null | undefined) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : null);
const clamp = (v: unknown, min: number, max: number, dflt: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : dflt;
};

/** Grava a lista de temas personalizados (criar/excluir). */
export async function saveCustomThemes(list: CustomTheme[]): Promise<Result & { themes?: CustomTheme[] }> {
  await requireAdmin();
  if (!Array.isArray(list) || list.length > 40) return { ok: false, error: "Limite de 40 temas personalizados." };
  const clean: CustomTheme[] = [];
  for (const t of list) {
    const name = String(t?.name ?? "").trim().slice(0, 40);
    if (!name) return { ok: false, error: "Dê um nome ao tema." };
    clean.push({
      id: /^[a-z0-9]{4,20}$/.test(String(t.id)) ? String(t.id) : Math.random().toString(36).slice(2, 10),
      name,
      logo_url: safeUrl(t.logo_url),
      background_url: safeUrl(t.background_url),
      theme: t.theme === "dark" ? "dark" : "light",
      accent_color: hex(t.accent_color) ?? "#f59e0b",
      surface_color: hex(t.surface_color),
      text_color: hex(t.text_color),
      marquee_text: (t.marquee_text ?? "").toString().trim().slice(0, 500) || null,
      bg_overlay: clamp(t.bg_overlay, 0, 90, 25),
      panel_opacity: clamp(t.panel_opacity, 20, 100, 75),
    });
  }
  const { error } = await db().from("settings").update({ custom_themes: clean }).eq("id", 1);
  if (error) return fail(error);
  return { ok: true, message: "Temas atualizados.", themes: clean };
}
