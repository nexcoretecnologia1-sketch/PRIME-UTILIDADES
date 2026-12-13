"use client";

import { useEffect, useState, useTransition } from "react";
import { createToken, setTokenActive } from "@/app/admin/actions";
import { fmtDate } from "@/lib/format";
import type { Seller, WholesaleToken } from "@/lib/types";

export function TokensManager({
  tokens,
  sellers,
  kind,
}: {
  tokens: WholesaleToken[];
  sellers: Seller[];
  kind: "WHOLESALE" | "RETAIL";
}) {
  const isRetail = kind === "RETAIL";
  const [form, setForm] = useState({ seller_id: "", label: "", expires_at: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
      <form
        className="card h-fit space-y-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await createToken({ ...form, expires_at: form.expires_at || null, kind });
            setMsg(r.ok ? r.message ?? "Criado." : r.error);
            if (r.ok) setForm({ seller_id: form.seller_id, label: "", expires_at: "" });
          });
        }}
      >
        <h2 className="font-extrabold">{isRetail ? "Novo link exclusivo de varejo" : "Novo link exclusivo de atacado"}</h2>
        <p className="text-xs text-slate-500">
          {isRetail
            ? "Preços de VAREJO, vendedor travado e pedido enviado ao WhatsApp dele. Sem pedido mínimo."
            : "Preços de ATACADO, vendedor travado, pedido mínimo e envio ao WhatsApp do vendedor."}
        </p>
        <div>
          <label className="label">Vendedor responsável</label>
          <select className="input" value={form.seller_id} onChange={(e) => setForm({ ...form, seller_id: e.target.value })} required>
            <option value="">Selecione…</option>
            {sellers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Identificação (cliente ou campanha)</label>
          <input className="input" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Ex.: Mercadinho Silva" />
        </div>
        <div>
          <label className="label">Expira em (opcional)</label>
          <input className="input" type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
        </div>
        {msg && <p className="text-sm">{msg}</p>}
        <button disabled={pending} className="btn-primary w-full">Gerar token</button>
        <p className="text-xs text-slate-500">
          O token também funciona como código de acesso no rodapé discreto da vitrine.
        </p>
      </form>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr><th>Token</th><th>Identificação</th><th>Vendedor</th><th>Expira</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {tokens.map((t) => {
              const expired = !!t.expires_at && new Date(t.expires_at) < new Date();
              const link = `${origin}/${isRetail ? "r" : "vip"}/${t.token}`;
              const valid = t.active && !expired;
              return (
                <tr key={t.id} className={valid ? "" : "opacity-50"}>
                  <td className="font-mono font-bold">{t.token}</td>
                  <td>{t.label ?? "—"}</td>
                  <td>{t.sellers?.name ?? "—"}</td>
                  <td>{t.expires_at ? fmtDate(t.expires_at) : "Nunca"}</td>
                  <td>{!t.active ? "Revogado" : expired ? "Expirado" : "Ativo"}</td>
                  <td className="whitespace-nowrap text-right">
                    <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { navigator.clipboard.writeText(link); setMsg("Link copiado!"); }}>
                      Copiar link
                    </button>{" "}
                    <button
                      className={`btn-ghost px-2 py-1 text-xs ${t.active ? "text-red-600" : ""}`}
                      onClick={() =>
                        start(async () => {
                          const r = await setTokenActive(t.id, !t.active);
                          setMsg(r.ok ? r.message ?? "" : r.error);
                        })
                      }
                    >
                      {t.active ? "Revogar" : "Reativar"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {!tokens.length && <tr><td colSpan={6} className="py-6 text-center text-slate-500">Nenhum token criado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
