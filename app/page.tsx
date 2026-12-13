import { Catalog } from "@/components/catalog/Catalog";
import { brandingOf, getActiveSellers, getCatalogProducts, getSellerByCode, getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ v?: string }>;
}) {
  const { v } = await searchParams;
  // Varejo: somente price_retail é lido do banco.
  const [settings, products, sellers, lockedSeller] = await Promise.all([
    getSettings(),
    getCatalogProducts("RETAIL"),
    getActiveSellers(),
    getSellerByCode(v),
  ]);

  return (
    <Catalog
      mode="RETAIL"
      branding={brandingOf(settings)}
      minOrder={0}
      products={products}
      sellers={lockedSeller ? [] : sellers}
      lockedSeller={lockedSeller}
      sellerCode={lockedSeller?.code ?? null}
    />
  );
}
