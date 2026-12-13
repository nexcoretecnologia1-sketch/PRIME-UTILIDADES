import { OrdersTab } from "@/components/admin/OrdersTab";
import { ReportsTab } from "@/components/admin/ReportsTab";
import { CatalogTab } from "@/components/admin/CatalogTab";

export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;

export default async function AdminPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "pedidos";
  if (tab === "relatorios") return <ReportsTab sp={sp} />;
  if (tab === "catalogo") return <CatalogTab sp={sp} />;
  return <OrdersTab sp={sp} />;
}
