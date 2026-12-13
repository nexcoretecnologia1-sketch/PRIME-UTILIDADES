import type { Metadata } from "next";
import Link from "next/link";
import { BrandShell } from "@/components/BrandShell";
import { requireAdmin } from "@/lib/auth";
import { brandingOf, getSettings } from "@/lib/data";
import { logout } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Painel administrativo", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const settings = await getSettings();
  const b = brandingOf(settings);
  return (
    // Painel: logo da loja, mas fundo neutro e sólido (sem a imagem da vitrine) para leitura dos relatórios.
    <BrandShell branding={{ ...b, theme: "light", background_url: null }}>
      <header className="no-print sticky top-0 z-30 bg-slate-900/90 text-white backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2">
          <div className="mr-4 flex items-center gap-2">
            {b.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo_url} alt="" className="h-10 w-auto max-w-[140px] object-contain" />
            )}
            <span className="font-extrabold">Painel</span>
          </div>
          <nav className="flex flex-1 gap-1 overflow-x-auto text-sm">
            <Link className="rounded-lg px-3 py-1.5 hover:bg-white/10" href="/admin?tab=pedidos">📦 Expedição & Pedidos</Link>
            <Link className="rounded-lg px-3 py-1.5 hover:bg-white/10" href="/admin?tab=relatorios">📊 Relatórios</Link>
            <Link className="rounded-lg px-3 py-1.5 hover:bg-white/10" href="/admin?tab=catalogo">🗂️ Catálogo & Vendas</Link>
          </nav>
          <a href="/" target="_blank" className="text-xs text-slate-300 hover:text-white">Ver loja ↗</a>
          <form action={logout}>
            <button className="text-xs text-slate-300 hover:text-white">Sair</button>
          </form>
        </div>
      </header>
      <div className="mx-auto max-w-7xl p-4">{children}</div>
    </BrandShell>
  );
}
