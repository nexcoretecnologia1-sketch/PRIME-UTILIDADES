import type { Metadata } from "next";
import { TvMode } from "@/components/tv/TvMode";
import { brandingOf, getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Modo TV", robots: { index: false, follow: false } };

/** Modo TV de exibição na loja física (sem login). Os produtos são carregados pelo navegador via /api/tv. */
export default async function TvPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const tabela = sp.tabela === "atacado" || sp.tabela === "ambos" || sp.tabela === "varejo" ? sp.tabela : null;
  let branding = null;
  try {
    branding = brandingOf(await getSettings());
  } catch {}
  return <TvMode initialBranding={branding} urlTabela={tabela} urlToken={sp.token ?? null} />;
}
