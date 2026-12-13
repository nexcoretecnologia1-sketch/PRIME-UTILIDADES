import type { Metadata } from "next";
import { Catalog } from "@/components/catalog/Catalog";
import { LinkUnavailable } from "@/components/catalog/LinkUnavailable";
import { brandingOf, getCatalogProducts, getSettings, validateToken } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Link exclusivo de VAREJO: preços de varejo, vendedor travado pelo token. */
export default async function RetailTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const access = await validateToken(decodeURIComponent(token), "RETAIL");
  if (!access) return <LinkUnavailable />;

  const [settings, products] = await Promise.all([getSettings(), getCatalogProducts("RETAIL")]);

  return (
    <Catalog
      mode="RETAIL"
      branding={brandingOf(settings)}
      minOrder={0}
      products={products}
      sellers={[]}
      lockedSeller={access.seller}
      token={access.token}
      tokenLabel={access.label}
    />
  );
}
