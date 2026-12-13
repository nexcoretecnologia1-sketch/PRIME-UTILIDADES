import "server-only";
import { db } from "./supabase";
import { resolvePeriod } from "./period";

export type ReportFilters = {
  period?: string;
  from?: string;
  to?: string;
  seller?: string;
  type?: string; // RETAIL | WHOLESALE
};

export type ReportOrder = {
  id: string;
  order_number: number;
  sale_type: "RETAIL" | "WHOLESALE";
  total_amount: number;
  payment_method: string;
  delivery_type: string;
  status: string;
  created_at: string;
  paid_at: string | null;
  seller_id: string | null;
  sellers: { name: string; commission_rate: number } | null;
  customers: { name: string; phone: string } | null;
};

const SELECT =
  "id, order_number, sale_type, total_amount, payment_method, delivery_type, status, created_at, paid_at, seller_id, sellers(name, commission_rate), customers(name, phone)";

async function fetchAll(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const out: ReportOrder[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    const rows = (data as ReportOrder[]) ?? [];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out.map((o) => ({ ...o, total_amount: Number(o.total_amount) }));
}

/**
 * Regras:
 * - Faturamento confirmado / pedidos pagos / ranking: pedidos com paid_at
 *   dentro do período e status diferente de CANCELADO.
 * - Aguardando pagamento: pedidos AGUARDANDO_PAGAMENTO criados no período.
 */
export async function buildReport(f: ReportFilters) {
  const p = resolvePeriod(f.period, f.from, f.to);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scope = (q: any) => {
    let r = q;
    if (f.seller) r = r.eq("seller_id", f.seller);
    if (f.type === "RETAIL" || f.type === "WHOLESALE") r = r.eq("sale_type", f.type);
    return r;
  };

  const [paid, waiting] = await Promise.all([
    fetchAll((a, b) =>
      scope(
        db()
          .from("orders")
          .select(SELECT)
          .not("paid_at", "is", null)
          .neq("status", "CANCELADO")
          .gte("paid_at", p.startIso)
          .lt("paid_at", p.endIso)
      )
        .order("paid_at", { ascending: false })
        .range(a, b)
    ),
    fetchAll((a, b) =>
      scope(
        db()
          .from("orders")
          .select(SELECT)
          .eq("status", "AGUARDANDO_PAGAMENTO")
          .gte("created_at", p.startIso)
          .lt("created_at", p.endIso)
      )
        .order("created_at", { ascending: false })
        .range(a, b)
    ),
  ]);

  const revenue = paid.reduce((s, o) => s + o.total_amount, 0);
  const kpis = {
    revenue,
    paidCount: paid.length,
    avgTicket: paid.length ? revenue / paid.length : 0,
    waitingTotal: waiting.reduce((s, o) => s + o.total_amount, 0),
    waitingCount: waiting.length,
  };

  const map = new Map<
    string,
    { seller: string; total: number; retail: number; wholesale: number; orders: number; rate: number }
  >();
  for (const o of paid) {
    const key = o.seller_id ?? "—";
    const row = map.get(key) ?? {
      seller: o.sellers?.name ?? "Sem vendedor",
      total: 0,
      retail: 0,
      wholesale: 0,
      orders: 0,
      rate: Number(o.sellers?.commission_rate ?? 0),
    };
    row.total += o.total_amount;
    row.orders += 1;
    if (o.sale_type === "WHOLESALE") row.wholesale += o.total_amount;
    else row.retail += o.total_amount;
    map.set(key, row);
  }
  const ranking = Array.from(map.values())
    .map((r) => ({ ...r, avg: r.orders ? r.total / r.orders : 0, commission: (r.total * r.rate) / 100 }))
    .sort((a, b) => b.total - a.total);

  return { period: p, kpis, ranking, paid, waiting };
}
