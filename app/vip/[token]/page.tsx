import type { Metadata } from "next";
import { Catalog } from "@/components/catalog/Catalog";
import { LinkUnavailable } from "@/components/catalog/LinkUnavailable";
import { brandingOf, getCatalogProducts, getSettings, validateToken } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function VipPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  // 1) Valida o token de ATACADO no servidor antes de qualquer leitura de preço de atacado.
  const access = await validateToken(decodeURIComponent(token), "WHOLESALE");
  if (!access) return <LinkUnavailable />; // nenhuma consulta a price_wholesale

  // 2) Só agora a tabela de atacado é carregada.
  const [settings, products] = await Promise.all([getSettings(), getCatalogProducts("WHOLESALE")]);

  return (
    <Catalog
      mode="WHOLESALE"
      branding={brandingOf(settings)}
      minOrder={settings.wholesale_min_order}
      products={products}
      sellers={[]}
      lockedSeller={access.seller}
      token={access.token}
      tokenLabel={access.label}
    />
  );
}
