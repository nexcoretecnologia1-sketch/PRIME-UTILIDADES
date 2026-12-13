"use client";

import { useState, useTransition } from "react";
import { changePassword, resetSales } from "@/app/admin/actions";

/** Segurança e acesso ao painel: troca de senha. */
export function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const mismatch = confirm.length > 0 && next !== confirm;

  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-extrabold">🔒 Segurança e Acesso ao Painel</h2>
      <form
        className="grid gap-3 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          setMsg(null);
          start(async () => {
            const r = await changePassword(current, next, confirm);
            setMsg(r.ok ? { ok: true, text: r.message ?? "Senha alterada." } : { ok: false, text: r.error });
            if (r.ok) {
              setCurrent("");
              setNext("");
              setConfirm("");
            }
          });
        }}
      >
        <div>
          <label className="label">Senha atual *</label>
          <input className="input" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div>
          <label className="label">Nova senha *</label>
          <div className="relative">
            <input
              className="input pr-10"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              required
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Ocultar senha" : "Mostrar senha"}
              title={show ? "Ocultar senha" : "Mostrar senha"}
              className="absolute inset-y-0 right-0 px-3 text-slate-500 hover:text-slate-900"
            >
              {show ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">Mínimo de 8 caracteres.</p>
        </div>
        <div>
          <label className="label">Confirmar nova senha *</label>
          <input
            className={`input ${mismatch ? "border-red-400" : ""}`}
            type={show ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          {mismatch && <p className="mt-1 text-xs text-red-600">As senhas não são iguais.</p>}
        </div>
        <div className="flex items-center gap-3 sm:col-span-3">
          <button className="btn-primary" disabled={pending || mismatch || next.length < 8 || !current}>
            {pending ? "Salvando…" : "Salvar Nova Senha"}
          </button>
          {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
        </div>
      </form>
    </section>
  );
}

/** Zona de perigo: zerar pedidos e relatórios de teste. */
export function DangerZone() {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [restock, setRestock] = useState(true);
  const [delCustomers, setDelCustomers] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="card space-y-3 border-2 border-red-200 p-5">
      <h2 className="font-extrabold text-red-700">⚠️ Zona de Perigo / Manutenção de Testes</h2>
      <p className="text-sm text-slate-700">
        Use antes de começar a vender de verdade, para apagar os pedidos feitos em testes.
      </p>
      {!open ? (
        <button className="btn-danger" onClick={() => setOpen(true)}>
          Zerar Pedidos e Relatórios de Teste
        </button>
      ) : (
        <div className="space-y-3 rounded-xl bg-red-50 p-4 text-sm text-red-900">
          <p>
            <b>Atenção:</b> serão apagados <b>todos os pedidos</b>, os relatórios financeiros e o histórico de vendas. A numeração dos
            pedidos volta para o #1.
          </p>
          <p>
            <b>Serão mantidos:</b> produtos, fotos, estoque, vendedores, tokens e configurações visuais.
          </p>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
            <span>Devolver ao estoque os itens dos pedidos que já tinham sido pagos (recomendado para pedidos de teste).</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5" checked={delCustomers} onChange={(e) => setDelCustomers(e.target.checked)} />
            <span>Apagar também os clientes cadastrados pelos pedidos de teste.</span>
          </label>
          <div>
            <label className="label text-red-800">Para confirmar, digite ZERAR</label>
            <input className="input max-w-xs font-mono uppercase" value={word} onChange={(e) => setWord(e.target.value)} placeholder="ZERAR" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-danger"
              disabled={word.trim() !== "ZERAR" || pending}
              onClick={() =>
                start(async () => {
                  const r = await resetSales(word, restock, delCustomers);
                  setMsg(r.ok ? { ok: true, text: r.message ?? "Dados zerados." } : { ok: false, text: r.error });
                  if (r.ok) {
                    setWord("");
                    setOpen(false);
                  }
                })
              }
            >
              {pending ? "Apagando…" : "Apagar definitivamente"}
            </button>
            <button className="btn-ghost" onClick={() => { setOpen(false); setWord(""); }} disabled={pending}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </section>
  );
}
