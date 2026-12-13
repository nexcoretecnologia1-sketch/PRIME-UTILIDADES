import { brl, fmtPhone, PAYMENT_LABEL } from "./format";

export type WhatsOrder = {
  orderNumber: number;
  sellerName: string;
  saleType: "RETAIL" | "WHOLESALE";
  customerName: string;
  customerPhone: string;
  items: { name: string; sku: string | null; quantity: number; unit_price: number; subtotal: number }[];
  total: number;
  paymentMethod: string;
  deliveryType: "ENTREGA" | "RETIRADA";
  deliveryAddress?: string | null;
  storeName: string;
  photosUrl?: string | null;
};

/**
 * Mensagem do pedido. Sem emojis de propósito: em algumas versões do
 * WhatsApp Web/Desktop eles chegavam como "�" via link wa.me.
 */
export function buildOrderMessage(o: WhatsOrder) {
  const lines: string[] = [];
  lines.push(
    `*NOVO PEDIDO #${o.orderNumber} | VENDEDOR: ${o.sellerName.toUpperCase()} | TABELA: ${
      o.saleType === "WHOLESALE" ? "ATACADO" : "VAREJO"
    }*`
  );
  lines.push("");
  lines.push("*CLIENTE*");
  lines.push(`Nome: ${o.customerName}`);
  lines.push(`WhatsApp: ${fmtPhone(o.customerPhone)}`);
  lines.push("");
  lines.push("*ITENS*");
  o.items.forEach((it, i) => {
    lines.push(`${i + 1}. ${it.quantity} x ${it.name}`);
    lines.push(`    Ref: ${it.sku ?? "-"} | ${brl(it.unit_price)} un. = *${brl(it.subtotal)}*`);
  });
  lines.push("");
  lines.push(`Total de peças: ${o.items.reduce((s, i) => s + i.quantity, 0)}`);
  lines.push(`*VALOR TOTAL: ${brl(o.total)}*`);
  lines.push(`Pagamento: ${PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod}`);
  lines.push(o.deliveryType === "ENTREGA" ? `Entrega: ${o.deliveryAddress ?? ""}` : "Retirada na loja");
  if (o.photosUrl) {
    lines.push("");
    lines.push("*FOTOS E REFERÊNCIAS PARA SEPARAR:*");
    lines.push(o.photosUrl);
  }
  lines.push("");
  lines.push(`_${o.storeName}_`);
  return lines.join("\n");
}

export function whatsappUrl(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://api.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(text)}`;
}
