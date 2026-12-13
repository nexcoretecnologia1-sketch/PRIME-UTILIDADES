import { apiGuard } from "@/lib/auth";
import { fmtDateTime, PAYMENT_LABEL, SALE_LABEL, STATUS_LABEL } from "@/lib/format";
import { buildReport } from "@/lib/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const money = (n: number) => n.toFixed(2).replace(".", ",");

/** GET /api/admin/export?period=&from=&to=&seller=&type= -> CSV (;) compatível com Excel pt-BR */
export async function GET(req: Request) {
  const denied = await apiGuard();
  if (denied) return denied;
  const sp = new URL(req.url).searchParams;
  const r = await buildReport({
    period: sp.get("period") ?? undefined,
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    seller: sp.get("seller") ?? undefined,
    type: sp.get("type") ?? undefined,
  });

  const header = [
    "Pedido", "Criado em", "Pago em", "Status", "Vendedor", "Tabela", "Cliente", "WhatsApp",
    "Pagamento", "Entrega", "Total (R$)",
  ];
  const rows = [...r.paid, ...r.waiting].map((o) => [
    o.order_number,
    fmtDateTime(o.created_at),
    o.paid_at ? fmtDateTime(o.paid_at) : "",
    STATUS_LABEL[o.status] ?? o.status,
    o.sellers?.name ?? "",
    SALE_LABEL[o.sale_type] ?? o.sale_type,
    o.customers?.name ?? "",
    o.customers?.phone ?? "",
    PAYMENT_LABEL[o.payment_method] ?? o.payment_method,
    o.delivery_type === "ENTREGA" ? "Entrega" : "Retirada",
    money(o.total_amount),
  ]);

  const summary = [
    [],
    ["RESUMO", `${r.period.start} a ${r.period.end}`],
    ["Faturamento confirmado", money(r.kpis.revenue)],
    ["Pedidos pagos", r.kpis.paidCount],
    ["Ticket médio", money(r.kpis.avgTicket)],
    ["Aguardando pagamento", money(r.kpis.waitingTotal)],
    [],
    ["RANKING DE VENDEDORES"],
    ["Vendedor", "Faturamento", "Varejo", "Atacado", "Pedidos", "Ticket médio", "Comissão (%)", "Comissão estimada"],
    ...r.ranking.map((s) => [
      s.seller, money(s.total), money(s.retail), money(s.wholesale), s.orders, money(s.avg), s.rate, money(s.commission),
    ]),
  ];

  const csv =
    "﻿" + // BOM para o Excel reconhecer UTF-8
    [header, ...rows, ...summary].map((line) => line.map(cell).join(";")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="relatorio-${r.period.start}_${r.period.end}.csv"`,
    },
  });
}
