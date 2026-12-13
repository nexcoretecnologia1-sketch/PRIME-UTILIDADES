import Link from "next/link";
import { db } from "@/lib/supabase";
import { STATUS_LABEL } from "@/lib/format";
import { OrdersBoard, type AdminOrder } from "./OrdersBoard";

const STATUSES = ["AGUARDANDO_PAGAMENTO", "PAGO_SEPARAR", "SAIU_ENTREGA", "CONCLUIDO", "CANCELADO"];

export async function OrdersTab({ sp }: { sp: Record<string, string | undefined> }) {
  const status = STATUSES.includes(sp.status ?? "") ? sp.status! : "AGUARDANDO_PAGAMENTO";
  const seller = sp.seller ?? "";

  const countQuery = (s: string) => {
    let q = db().from("orders").select("id", { count: "exact", head: true }).eq("status", s);
    if (seller) q = q.eq("seller_id", seller);
    return q;
  };

  let ordersQ = db()
    .from("orders")
    .select(
      "id, order_number, sale_type, total_amount, payment_method, delivery_type, delivery_address, status, stock_deducted, created_at, paid_at, sellers(name), customers(name, phone), order_items(product_name, product_sku, product_image_url, quantity, unit_price, subtotal)"
    )
    .eq("status", status)
    .order("created_at", { ascending: status === "AGUARDANDO_PAGAMENTO" || status === "PAGO_SEPARAR" })
    .limit(200);
  if (seller) ordersQ = ordersQ.eq("seller_id", seller);

  const [counts, { data: orders, error }, { data: sellers }] = await Promise.all([
    Promise.all(STATUSES.map(async (s) => [s, (await countQuery(s)).count ?? 0] as const)),
    ordersQ,
    db().from("sellers").select("id, name").order("name"),
  ]);

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ tab: "pedidos", status, ...(seller ? { seller } : {}), ...patch });
    for (const [k, v] of Array.from(p.entries())) if (!v) p.delete(k);
    return `/admin?${p}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {counts.map(([s, n]) => (
          <Link
            key={s}
            href={qs({ status: s })}
            className={`chip ${s === status ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700"}`}
          >
            {STATUS_LABEL[s]} <span className="ml-1 opacity-70">({n})</span>
          </Link>
        ))}
        <form className="ml-auto flex items-center gap-2" action="/admin">
          <input type="hidden" name="tab" value="pedidos" />
          <input type="hidden" name="status" value={status} />
          <select name="seller" defaultValue={seller} className="input w-48 py-1.5">
            <option value="">Todos os vendedores</option>
            {(sellers ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <button className="btn-ghost py-1.5">Filtrar</button>
        </form>
      </div>
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      <OrdersBoard orders={(orders ?? []) as unknown as AdminOrder[]} />
    </div>
  );
}
