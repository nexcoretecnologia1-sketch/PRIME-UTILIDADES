"use client";

import { useActionState } from "react";
import { login } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, null as { error?: string } | null);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-900 p-6">
      <form action={action} className="card w-full max-w-sm p-6">
        <h1 className="text-xl font-extrabold">Painel administrativo</h1>
        <p className="mt-1 text-sm text-slate-500">Digite a senha para continuar.</p>
        <input name="password" type="password" autoFocus required className="input mt-4" placeholder="Senha" />
        {state?.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
        <button disabled={pending} className="btn-primary mt-4 w-full">
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}
