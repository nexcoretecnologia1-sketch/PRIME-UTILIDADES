import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brandingOf, getSettings } from "@/lib/data";
import { brl, fmtDateTime, SALE_LABEL } from "@/lib/format";
import { db } from "@/lib/supabase";
import { BrandShell } from "@/components/BrandShell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pedido para separação", robots: { index: false, follow: false } };

type Item = {
  product_name: string;
  product_sku: string | null;
  product_image_url: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

/**
 * Página de separação aberta pelo link do WhatsApp. O id do pedido é um UUID
 * aleatório (impossível de adivinhar). Mostra só o necessário para separar.
 */
export default async function OrderPicking({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [{ data: order }, settings] = await Promise.all([
    db()
      .from("orders")
      .select(
        "order_number, sale_type, total_amount, delivery_type, created_at, sellers(name), customers(name), order_items(product_name, product_sku, product_image_url, quantity, unit_price, subtotal)"
      )
      .eq("id", id)
      .maybeSingle(),
    getSettings(),
  ]);
  if (!order) notFound();

  const items = (order.order_items ?? []) as Item[];
  const seller = order.sellers as unknown as { name: string } | null;
  const customer = order.customers as unknown as { name: string } | null;
  const dark = settings.theme === "dark";

  return (
    <BrandShell branding={brandingOf(settings)}>
      <div className="mx-auto max-w-3xl p-4">
        <div className={`rounded-2xl p-4 shadow ${dark ? "bg-slate-900/90 text-white" : "bg-white/95"}`}>
          <h1 className="text-xl font-extrabold">Pedido #{order.order_number}</h1>
          <p className="text-sm opacity-70">
            {fmtDateTime(order.created_at)} · {SALE_LABEL[order.sale_type]} · Vendedor: {seller?.name ?? "—"} · Cliente:{" "}
            {customer?.name ?? "—"} · {order.delivery_type === "ENTREGA" ? "Entrega" : "Retirada"}
          </p>
          <ul className="mt-4 divide-y divide-slate-200/40">
            {items.map((it, i) => (
              <li key={i} className="flex items-center gap-4 py-3">
                <span className="w-6 text-center text-sm font-bold opacity-60">{i + 1}</span>
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-white">
                  {it.product_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.product_image_url} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-3xl">📦</div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{it.product_name}</p>
                  <p className="font-mono text-sm">Ref: {it.product_sku ?? "—"}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-extrabold">{it.quantity}x</p>
                  <p className="text-xs opacity-70">{brl(it.subtotal)}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-slate-200/40 pt-3 font-extrabold">
            <span>{items.reduce((s, i) => s + i.quantity, 0)} peças</span>
            <span>{brl(order.total_amount)}</span>
          </div>
        </div>
      </div>
    </BrandShell>
  );
}
