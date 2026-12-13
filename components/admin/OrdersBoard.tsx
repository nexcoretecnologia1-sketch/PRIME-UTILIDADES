"use client";

import { useState, useTransition } from "react";
import { confirmPayment, deleteOrder, setOrderStatus } from "@/app/admin/actions";
import { brl, fmtDateTime, fmtPhone, PAYMENT_LABEL, SALE_LABEL, STATUS_LABEL } from "@/lib/format";

export type AdminOrder = {
  id: string;
  order_number: number;
  sale_type: "RETAIL" | "WHOLESALE";
  total_amount: number;
  payment_method: string;
  delivery_type: "ENTREGA" | "RETIRADA";
  delivery_address: string | null;
  status: string;
  stock_deducted?: boolean;
  created_at: string;
  paid_at: string | null;
  sellers: { name: string } | null;
  customers: { name: string; phone: string } | null;
  order_items: { product_name: string; product_sku: string | null; product_image_url: string | null; quantity: number; unit_price: number; subtotal: number }[];
};

function romaneioText(o: AdminOrder) {
  const lines = [
    `ROMANEIO DE SEPARAÇÃO — PEDIDO #${o.order_number}`,
    `Data: ${fmtDateTime(o.created_at)}   Tabela: ${SALE_LABEL[o.sale_type]}`,
    `Vendedor: ${o.sellers?.name ?? "—"}`,
    `Cliente: ${o.customers?.name ?? ""} — ${fmtPhone(o.customers?.phone ?? "")}`,
    o.delivery_type === "ENTREGA" ? `ENTREGA: ${o.delivery_address ?? ""}` : "RETIRADA NA LOJA",
    `Pagamento: ${PAYMENT_LABEL[o.payment_method]}${o.paid_at ? ` (pago em ${fmtDateTime(o.paid_at)})` : ""}`,
    "",
    "[ ] QTD  x  PRODUTO  |  REF",
    ...o.order_items.map((i) => `[ ] ${i.quantity} x ${i.product_name}  |  Ref: ${i.product_sku ?? "-"}`),
    "",
    `Total de peças: ${o.order_items.reduce((s, i) => s + i.quantity, 0)}`,
    `Valor total: ${brl(o.total_amount)}`,
  ];
  return lines.join("\n");
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function printRomaneio(o: AdminOrder) {
  const w = window.open("", "_blank", "width=520,height=720");
  if (!w) return;
  const header = romaneioText(o).split("[ ] QTD")[0];
  const rows = o.order_items
    .map(
      (i) =>
        `<tr><td style="width:24px">&#9744;</td><td style="width:64px">${
          i.product_image_url ? `<img src="${escapeHtml(i.product_image_url)}" style="width:56px;height:56px;object-fit:contain">` : ""
        }</td><td><b>${i.quantity}x</b> ${escapeHtml(i.product_name)}<br><small>Ref: ${escapeHtml(i.product_sku ?? "-")}</small></td></tr>`
    )
    .join("");
  w.document.write(
    `<html><head><title>Romaneio #${o.order_number}</title><style>body{font:14px/1.45 system-ui,sans-serif;padding:16px}pre{font:13px/1.5 monospace;white-space:pre-wrap;margin:0 0 8px}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #ddd;padding:6px 4px;vertical-align:middle}</style></head><body><pre>${escapeHtml(
      header
    )}</pre><table>${rows}</table><p><b>Total de peças: ${o.order_items.reduce((s, i) => s + i.quantity, 0)} · Valor: ${brl(o.total_amount)}</b></p></body></html>`
  );
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 800); // espera as fotos carregarem
}

export function OrdersBoard({ orders }: { orders: AdminOrder[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [toDelete, setToDelete] = useState<AdminOrder | null>(null);
  function run(id: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(id);
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? r.message ?? "Atualizado." : r.error ?? "Erro");
      setBusy(null);
    });
  }

  if (!orders.length) return <p className="card p-10 text-center text-sm text-slate-500">Nenhum pedido nesta fila.</p>;

  return (
    <div>
      {toDelete && (
        <DeleteOrderDialog
          order={toDelete}
          busy={busy === toDelete.id}
          onCancel={() => setToDelete(null)}
          onConfirm={(restock) => {
            const o = toDelete;
            setBusy(o.id);
            start(async () => {
              const r = await deleteOrder(o.id, restock);
              setMsg(r.ok ? r.message ?? "Pedido excluído." : r.error);
              setBusy(null);
              setToDelete(null);
            });
          }}
        />
      )}
      {msg && (
        <p className="mb-3 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white" onClick={() => setMsg(null)}>
          {msg}
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {orders.map((o) => (
          <article key={o.id} className={`card p-4 ${busy === o.id && pending ? "opacity-50" : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold">#{o.order_number}</h3>
                <p className="text-xs text-slate-500">{fmtDateTime(o.created_at)}</p>
              </div>
              <div className="text-right">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    o.sale_type === "WHOLESALE" ? "bg-purple-100 text-purple-800" : "bg-sky-100 text-sky-800"
                  }`}
                >
                  {SALE_LABEL[o.sale_type].toUpperCase()}
                </span>
                <p className="mt-1 text-lg font-extrabold">{brl(o.total_amount)}</p>
              </div>
            </div>
            <dl className="mt-3 space-y-0.5 text-sm">
              <div><b>Cliente:</b> {o.customers?.name}</div>
              <div>
                <b>WhatsApp:</b>{" "}
                <a className="text-emerald-700 underline" target="_blank" href={`https://wa.me/${o.customers?.phone}`}>
                  {fmtPhone(o.customers?.phone ?? "")}
                </a>
              </div>
              <div><b>Vendedor:</b> {o.sellers?.name ?? "—"}</div>
              <div><b>Pagamento:</b> {PAYMENT_LABEL[o.payment_method]}</div>
              <div>
                <b>{o.delivery_type === "ENTREGA" ? "Entrega:" : "Retirada"}</b> {o.delivery_address}
              </div>
              {o.paid_at && <div><b>Pago em:</b> {fmtDateTime(o.paid_at)}</div>}
            </dl>
            <ol className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-2 text-sm">
              {o.order_items.map((i, k) => (
                <li key={k} className="flex items-center gap-2">
                  <span className="w-5 text-right text-xs font-bold text-slate-400">{k + 1}.</span>
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {i.product_image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.product_image_url} alt="" className="h-full w-full object-contain" />
                    ) : (
                      <span className="flex h-full items-center justify-center">📦</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p>
                      <b>{i.quantity}x</b> {i.product_name}
                    </p>
                    <p className="font-mono text-xs text-slate-500">Ref: {i.product_sku ?? "—"}</p>
                  </div>
                  <b className="whitespace-nowrap">{brl(i.subtotal)}</b>
                </li>
              ))}
            </ol>

            <div className="mt-3 flex flex-wrap gap-2">
              {o.status === "AGUARDANDO_PAGAMENTO" && (
                <button
                  className="btn-green w-full"
                  onClick={() =>
                    run(o.id, () => confirmPayment(o.id), `Confirmar pagamento do pedido #${o.order_number}? O estoque será baixado.`)
                  }
                >
                  ✅ Confirmar Pagamento e Liberar Entrega
                </button>
              )}
              {o.status === "PAGO_SEPARAR" && (
                <button className="btn-brand flex-1" onClick={() => run(o.id, () => setOrderStatus(o.id, "SAIU_ENTREGA"))}>
                  🚚 {o.delivery_type === "ENTREGA" ? "Saiu para entrega" : "Pronto / retirado"}
                </button>
              )}
              {o.status === "SAIU_ENTREGA" && (
                <button className="btn-green flex-1" onClick={() => run(o.id, () => setOrderStatus(o.id, "CONCLUIDO"))}>
                  🏁 Concluir
                </button>
              )}
              <button
                className="btn-ghost"
                onClick={async () => {
                  await navigator.clipboard.writeText(romaneioText(o));
                  setMsg(`Romaneio #${o.order_number} copiado.`);
                }}
              >
                📋 Copiar romaneio
              </button>
              <button className="btn-ghost" onClick={() => printRomaneio(o)}>
                🖨️ Imprimir
              </button>
              <button
                className="btn-ghost px-3 text-red-600 hover:bg-red-50"
                title="Excluir pedido"
                aria-label={`Excluir pedido #${o.order_number}`}
                onClick={() => setToDelete(o)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
                </svg>
              </button>
              {o.status !== "CANCELADO" && o.status !== "CONCLUIDO" && (
                <button
                  className="btn-ghost text-red-600"
                  onClick={() =>
                    run(o.id, () => setOrderStatus(o.id, "CANCELADO"), `Cancelar o pedido #${o.order_number}? Se já estava pago, o estoque volta.`)
                  }
                >
                  Cancelar
                </button>
              )}
              {o.status === "CANCELADO" && (
                <button className="btn-ghost" onClick={() => run(o.id, () => setOrderStatus(o.id, "AGUARDANDO_PAGAMENTO"))}>
                  Reabrir
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Status: {STATUS_LABEL[o.status]}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function DeleteOrderDialog({
  order,
  busy,
  onCancel,
  onConfirm,
}: {
  order: AdminOrder;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (restock: boolean) => void;
}) {
  const [restock, setRestock] = useState(true);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div className="card w-full max-w-md p-5 text-slate-900" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-modal>
        <h2 className="text-lg font-extrabold text-red-700">Excluir pedido #{order.order_number}?</h2>
        <p className="mt-2 text-sm text-slate-700">
          Tem certeza que deseja excluir permanentemente o pedido <b>#{order.order_number}</b>
          {order.customers?.name ? ` de ${order.customers.name}` : ""} ({brl(Number(order.total_amount))})? Essa ação não pode ser
          desfeita. Os relatórios são recalculados na hora.
        </p>
        {order.stock_deducted && (
          <label className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
            <input type="checkbox" className="mt-0.5" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
            <span>Devolver os itens ao estoque (o estoque deste pedido já tinha sido baixado no pagamento).</span>
          </label>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button className="btn-danger" onClick={() => onConfirm(!!order.stock_deducted && restock)} disabled={busy}>
            {busy ? "Excluindo…" : "Excluir permanentemente"}
          </button>
        </div>
      </div>
    </div>
  );
}
