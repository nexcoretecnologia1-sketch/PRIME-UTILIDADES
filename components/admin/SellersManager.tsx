"use client";

import { useEffect, useState, useTransition } from "react";
import { saveSeller } from "@/app/admin/actions";
import type { Seller } from "@/lib/types";
import { fmtPhone } from "@/lib/format";

const empty = { name: "", code: "", commission_rate: 0, active: true, whatsapp: "" as string | null };

export function SellersManager({ sellers }: { sellers: Seller[] }) {
  const [form, setForm] = useState<Partial<Seller> & typeof empty>(empty);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  function submit(s: typeof form) {
    start(async () => {
      const r = await saveSeller(s);
      setMsg(r.ok ? r.message ?? "Salvo." : r.error);
      if (r.ok) setForm(empty);
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
      <form
        className="card h-fit space-y-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit(form);
        }}
      >
        <h2 className="font-extrabold">{form.id ? "Editar vendedor" : "Novo vendedor"}</h2>
        <div>
          <label className="label">Nome</label>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div>
          <label className="label">Código do link (?v=)</label>
          <input
            className="input font-mono"
            placeholder="joao"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })}
            required
          />
        </div>
        <div>
          <label className="label">WhatsApp do vendedor (recebe os pedidos dos links dele)</label>
          <input
            className="input"
            inputMode="tel"
            placeholder="(77) 98888-7777"
            value={form.whatsapp ?? ""}
            onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Comissão (%)</label>
          <input
            className="input"
            type="number"
            step="0.1"
            min="0"
            value={form.commission_rate}
            onChange={(e) => setForm({ ...form, commission_rate: Number(e.target.value) })}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Ativo
        </label>
        {msg && <p className="text-sm">{msg}</p>}
        <div className="flex gap-2">
          <button disabled={pending} className="btn-primary flex-1">Salvar</button>
          {form.id && (
            <button type="button" className="btn-ghost" onClick={() => setForm(empty)}>Cancelar</button>
          )}
        </div>
      </form>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr><th>Vendedor</th><th>WhatsApp</th><th>Comissão</th><th>Link de varejo</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {sellers.map((s) => {
              const link = `${origin}/?v=${s.code}`;
              return (
                <tr key={s.id} className={s.active ? "" : "opacity-50"}>
                  <td className="font-semibold">{s.name}<div className="font-mono text-xs text-slate-400">{s.code}</div></td>
                  <td className="whitespace-nowrap text-xs">{s.whatsapp ? fmtPhone(s.whatsapp) : <span className="text-slate-400">usa o da loja</span>}</td>
                  <td>{Number(s.commission_rate)}%</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <code className="truncate text-xs">{link}</code>
                      <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { navigator.clipboard.writeText(link); setMsg("Link copiado!"); }}>
                        Copiar
                      </button>
                    </div>
                  </td>
                  <td>{s.active ? "Ativo" : "Inativo"}</td>
                  <td className="whitespace-nowrap text-right">
                    <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setForm({ ...s, commission_rate: Number(s.commission_rate) })}>
                      Editar
                    </button>{" "}
                    <button className="btn-ghost px-2 py-1 text-xs" onClick={() => submit({ ...s, commission_rate: Number(s.commission_rate), active: !s.active })}>
                      {s.active ? "Desativar" : "Ativar"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
