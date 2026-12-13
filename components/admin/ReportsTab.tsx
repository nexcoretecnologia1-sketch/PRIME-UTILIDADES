import { db } from "@/lib/supabase";
import { brl, fmtDate, fmtDateTime, fmtPhone, onlyDigits, SALE_LABEL, STATUS_LABEL } from "@/lib/format";
import { buildReport } from "@/lib/reports";

const PERIODS = [
  ["hoje", "Hoje"],
  ["7d", "Últimos 7 dias"],
  ["mes", "Mensal"],
  ["ano", "Anual"],
  ["custom", "Personalizado"],
] as const;

export async function ReportsTab({ sp }: { sp: Record<string, string | undefined> }) {
  const filters = { period: sp.period ?? "hoje", from: sp.from, to: sp.to, seller: sp.seller, type: sp.type };
  const [report, { data: sellers }] = await Promise.all([
    buildReport(filters),
    db().from("sellers").select("id, name").order("name"),
  ]);
  const { kpis, ranking, period } = report;

  const exportQs = new URLSearchParams(
    Object.entries(filters).filter(([, v]) => !!v) as [string, string][]
  ).toString();

  return (
    <div className="space-y-6">
      {/* Filtros */}
      <form action="/admin" className="card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="tab" value="relatorios" />
        <div>
          <label className="label">Período</label>
          <select name="period" defaultValue={period.key} className="input">
            {PERIODS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">De (personalizado)</label>
          <input type="date" name="from" defaultValue={sp.from ?? period.start} className="input" />
        </div>
        <div>
          <label className="label">Até</label>
          <input type="date" name="to" defaultValue={sp.to ?? period.end} className="input" />
        </div>
        <div>
          <label className="label">Vendedor</label>
          <select name="seller" defaultValue={sp.seller ?? ""} className="input">
            <option value="">Todos</option>
            {(sellers ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Tipo de venda</label>
          <select name="type" defaultValue={sp.type ?? ""} className="input">
            <option value="">Atacado + Varejo</option>
            <option value="RETAIL">Varejo</option>
            <option value="WHOLESALE">Atacado</option>
          </select>
        </div>
        <button className="btn-primary">Aplicar</button>
        <a href={`/api/admin/export?${exportQs}`} className="btn-ghost ml-auto">⬇️ Exportar CSV (Excel)</a>
      </form>

      <p className="text-xs text-slate-500">
        Período: {period.start.split("-").reverse().join("/")} a {period.end.split("-").reverse().join("/")} (horário de
        Brasília). Faturamento considera apenas pedidos com pagamento confirmado.
      </p>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Faturamento confirmado" value={brl(kpis.revenue)} />
        <Kpi label="Pedidos pagos" value={String(kpis.paidCount)} />
        <Kpi label="Ticket médio" value={brl(kpis.avgTicket)} />
        <Kpi label="Aguardando pagamento" value={brl(kpis.waitingTotal)} hint={`${kpis.waitingCount} pedido(s)`} />
      </div>

      {/* Ranking */}
      <section className="card overflow-x-auto">
        <h2 className="px-4 pt-4 font-extrabold">🏆 Ranking de vendedores</h2>
        <table className="table mt-2">
          <thead>
            <tr>
              <th>#</th><th>Vendedor</th><th className="text-right">Faturamento</th><th className="text-right">Varejo</th>
              <th className="text-right">Atacado</th><th className="text-right">Pedidos</th><th className="text-right">Ticket médio</th>
              <th className="text-right">Comissão</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((r, i) => (
              <tr key={r.seller + i}>
                <td>{i + 1}</td>
                <td className="font-semibold">{r.seller}</td>
                <td className="text-right font-bold">{brl(r.total)}</td>
                <td className="text-right">{brl(r.retail)}</td>
                <td className="text-right">{brl(r.wholesale)}</td>
                <td className="text-right">{r.orders}</td>
                <td className="text-right">{brl(r.avg)}</td>
                <td className="text-right">{brl(r.commission)} <span className="text-xs text-slate-400">({r.rate}%)</span></td>
              </tr>
            ))}
            {!ranking.length && (
              <tr><td colSpan={8} className="py-6 text-center text-slate-500">Sem vendas pagas no período.</td></tr>
            )}
          </tbody>
        </table>
      </section>

      <CustomerReport q={sp.cq} />
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

type CustOrder = {
  order_number: number;
  created_at: string;
  paid_at: string | null;
  status: string;
  sale_type: string;
  total_amount: number;
  sellers: { name: string } | null;
};

async function CustomerReport({ q }: { q?: string }) {
  const term = (q ?? "").trim();
  let customers: {
    id: string;
    name: string;
    phone: string;
    first_order_at: string | null;
    last_order_at: string | null;
    orders: CustOrder[];
  }[] = [];

  if (term.length >= 2) {
    const digits = onlyDigits(term);
    const safe = term.replace(/[%*,()]/g, " ");
    const filter = digits.length >= 4 ? `name.ilike.*${safe}*,phone.ilike.*${digits}*` : `name.ilike.*${safe}*`;
    const { data } = await db()
      .from("customers")
      .select(
        "id, name, phone, first_order_at, last_order_at, orders(order_number, created_at, paid_at, status, sale_type, total_amount, sellers(name))"
      )
      .or(filter)
      .order("last_order_at", { ascending: false, nullsFirst: false })
      .limit(20);
    customers = (data ?? []) as unknown as typeof customers;
  }

  return (
    <section className="card p-4">
      <h2 className="font-extrabold">👥 Relatório por cliente</h2>
      <form action="/admin" className="mt-3 flex gap-2">
        <input type="hidden" name="tab" value="relatorios" />
        <input name="cq" defaultValue={term} placeholder="Buscar por nome ou WhatsApp…" className="input" />
        <button className="btn-primary">Buscar</button>
      </form>

      {term.length >= 2 && !customers.length && <p className="mt-4 text-sm text-slate-500">Nenhum cliente encontrado.</p>}

      <div className="mt-4 space-y-4">
        {customers.map((c) => {
          const orders = [...(c.orders ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
          const paid = orders.filter((o) => o.paid_at && o.status !== "CANCELADO");
          const spent = paid.reduce((s, o) => s + Number(o.total_amount), 0);
          return (
            <div key={c.id} className="rounded-xl border border-slate-200">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-slate-100 bg-slate-50 px-4 py-3 text-sm">
                <b className="text-base">{c.name}</b>
                <a className="text-emerald-700 underline" href={`https://wa.me/${c.phone}`} target="_blank">{fmtPhone(c.phone)}</a>
                <span>Total gasto: <b>{brl(spent)}</b></span>
                <span>Compras: <b>{paid.length}</b></span>
                <span>Última compra: <b>{fmtDate(paid[0]?.paid_at ?? c.last_order_at)}</b></span>
              </div>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr><th>Pedido</th><th>Data</th><th>Vendedor</th><th>Tabela</th><th>Status</th><th className="text-right">Total</th></tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.order_number}>
                        <td>#{o.order_number}</td>
                        <td>{fmtDateTime(o.created_at)}</td>
                        <td>{o.sellers?.name ?? "—"}</td>
                        <td>{SALE_LABEL[o.sale_type]}</td>
                        <td>{STATUS_LABEL[o.status]}</td>
                        <td className="text-right">{brl(o.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
