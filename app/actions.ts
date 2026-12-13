"use server";

import { headers } from "next/headers";
import { db } from "@/lib/supabase";
import { getSellerByCode, getSettings, validateToken } from "@/lib/data";
import { onlyDigits } from "@/lib/format";
import { buildOrderMessage, whatsappUrl } from "@/lib/whatsapp";

export type SubmitOrderInput = {
  mode: "RETAIL" | "WHOLESALE";
  token?: string | null; // obrigatório no atacado; opcional no varejo (token de varejo)
  sellerCode?: string | null; // vendedor travado via ?v=codigo
  sellerId?: string | null; // vendedor escolhido no seletor
  customerName: string;
  customerPhone: string;
  deliveryType: "ENTREGA" | "RETIRADA";
  deliveryAddress?: string;
  paymentMethod: "PIX" | "CARTAO" | "DINHEIRO";
  items: { productId: string; quantity: number }[];
};

export type SubmitOrderResult =
  | { ok: true; orderNumber: number; url: string }
  | { ok: false; error: string };

const ERRORS: Record<string, string> = {
  TELEFONE_INVALIDO: "Informe um WhatsApp válido com DDD.",
  CARRINHO_VAZIO: "Seu carrinho está vazio.",
  PEDIDO_MINIMO_ATACADO: "O pedido não atingiu o valor mínimo do atacado.",
  ESTOQUE_INSUFICIENTE: "Estoque insuficiente para um dos itens",
};

export async function submitOrder(input: SubmitOrderInput): Promise<SubmitOrderResult> {
  try {
    const name = (input.customerName || "").trim();
    const phoneRaw = onlyDigits(input.customerPhone);
    const phone = phoneRaw.startsWith("55") && phoneRaw.length >= 12 ? phoneRaw : `55${phoneRaw}`;
    if (name.length < 3) return { ok: false, error: "Informe seu nome completo." };
    if (phone.length < 12 || phone.length > 13) return { ok: false, error: ERRORS.TELEFONE_INVALIDO };
    if (!["ENTREGA", "RETIRADA"].includes(input.deliveryType))
      return { ok: false, error: "Escolha o tipo de entrega." };
    if (!["PIX", "CARTAO", "DINHEIRO"].includes(input.paymentMethod))
      return { ok: false, error: "Escolha a forma de pagamento." };
    const address = (input.deliveryAddress || "").trim();
    if (input.deliveryType === "ENTREGA" && address.length < 8)
      return { ok: false, error: "Informe o endereço completo para entrega." };

    const items = (input.items || [])
      .filter((i) => typeof i.productId === "string" && Number.isInteger(i.quantity) && i.quantity > 0)
      .slice(0, 300)
      .map((i) => ({ product_id: i.productId, quantity: Math.min(i.quantity, 100000) }));
    if (items.length === 0) return { ok: false, error: ERRORS.CARRINHO_VAZIO };

    // --- Tabela de preço e vendedor: SEMPRE decididos no servidor ---
    let saleType: "RETAIL" | "WHOLESALE" = "RETAIL";
    let seller: { id: string; name: string } | null = null;
    let tokenId: string | null = null;

    if (input.mode === "WHOLESALE") {
      const tk = await validateToken(input.token, "WHOLESALE");
      if (!tk) return { ok: false, error: "Link de atacado inválido ou expirado." };
      saleType = "WHOLESALE";
      seller = tk.seller; // vendedor travado pelo token
      tokenId = tk.id;
    } else if (input.token) {
      // Token de VAREJO: preço de varejo, vendedor travado
      const tk = await validateToken(input.token, "RETAIL");
      if (!tk) return { ok: false, error: "Link inválido ou expirado." };
      seller = tk.seller;
      tokenId = tk.id;
    } else if (input.sellerCode) {
      seller = await getSellerByCode(input.sellerCode);
    }
    if (!seller && input.sellerId) {
      const { data } = await db()
        .from("sellers")
        .select("id, name")
        .eq("id", input.sellerId)
        .eq("active", true)
        .maybeSingle();
      seller = data;
    }
    if (!seller) return { ok: false, error: "Selecione o vendedor que está te atendendo." };

    const { data, error } = await db().rpc("create_order", {
      p_customer_name: name,
      p_customer_phone: phone,
      p_seller_id: seller.id,
      p_sale_type: saleType,
      p_payment_method: input.paymentMethod,
      p_delivery_type: input.deliveryType,
      p_delivery_address: input.deliveryType === "ENTREGA" ? address : null,
      p_items: items,
      p_wholesale_token_id: tokenId,
    });
    if (error) {
      const key = Object.keys(ERRORS).find((k) => error.message.includes(k));
      if (key === "ESTOQUE_INSUFICIENTE") {
        return { ok: false, error: `${ERRORS[key]}: ${error.message.split(":").slice(1).join(":").trim()}` };
      }
      console.error("create_order", error);
      return { ok: false, error: key ? ERRORS[key] : "Não foi possível registrar o pedido. Tente novamente." };
    }
    const row = Array.isArray(data) ? data[0] : data;

    const [{ data: orderItems }, settings, { data: sellerRow }] = await Promise.all([
      db()
        .from("order_items")
        .select("product_name, product_sku, quantity, unit_price, subtotal")
        .eq("order_id", row.order_id),
      getSettings(),
      db().from("sellers").select("whatsapp").eq("id", seller.id).maybeSingle(),
    ]);

    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = h.get("x-forwarded-proto") ?? "https";
    const photosUrl = host ? `${proto}://${host}/pedido/${row.order_id}` : null;

    // Pedido vai para o WhatsApp do vendedor; sem número cadastrado, vai para o da loja.
    const sellerPhone = (sellerRow?.whatsapp ?? "").replace(/\D/g, "");
    const targetPhone = sellerPhone.length >= 12 ? sellerPhone : settings.store_whatsapp;

    const text = buildOrderMessage({
      orderNumber: row.order_number,
      sellerName: seller.name,
      saleType,
      customerName: name,
      customerPhone: phone,
      items: (orderItems ?? []).map((i) => ({
        name: i.product_name,
        sku: i.product_sku ?? null,
        quantity: i.quantity,
        unit_price: Number(i.unit_price),
        subtotal: Number(i.subtotal),
      })),
      total: Number(row.total_amount),
      paymentMethod: input.paymentMethod,
      deliveryType: input.deliveryType,
      deliveryAddress: address,
      storeName: settings.store_name,
      photosUrl,
    });

    return { ok: true, orderNumber: row.order_number, url: whatsappUrl(targetPhone, text) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Erro inesperado. Tente novamente." };
  }
}

/** PIN discreto do rodapé: valida o código e devolve a URL da vitrine certa. */
export async function resolvePin(pin: string): Promise<{ ok: boolean; url?: string }> {
  await new Promise((r) => setTimeout(r, 400)); // desacelera tentativas
  const tk = await validateToken((pin || "").trim().toUpperCase(), "ANY");
  if (!tk) return { ok: false };
  const base = tk.kind === "WHOLESALE" ? "/vip" : "/r";
  return { ok: true, url: `${base}/${encodeURIComponent(tk.token)}` };
}
