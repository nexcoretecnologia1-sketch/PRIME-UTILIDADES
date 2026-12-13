import Link from "next/link";
import { db } from "@/lib/supabase";
import { getSettings } from "@/lib/data";
import type { AdminProduct, Seller, WholesaleToken } from "@/lib/types";
import { ProductsManager } from "./ProductsManager";
import { Importer } from "./Importer";
import { SellersManager } from "./SellersManager";
import { TokensManager } from "./TokensManager";
import { SettingsForm } from "./SettingsForm";
import { DangerZone, PasswordForm } from "./MaintenanceForms";

const SECTIONS = [
  ["produtos", "Produtos & Fotos"],
  ["importar", "Importar Excel"],
  ["vendedores", "Vendedores & Links"],
  ["tokens", "Tokens de Atacado"],
  ["tokens-varejo", "Tokens de Varejo"],
  ["config", "Configurações"],
] as const;

export async function CatalogTab({ sp }: { sp: Record<string, string | undefined> }) {
  const sec = SECTIONS.some(([k]) => k === sp.sec) ? sp.sec! : "produtos";

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto">
        {SECTIONS.map(([k, l]) => (
          <Link
            key={k}
            href={`/admin?tab=catalogo&sec=${k}`}
            className={`chip ${k === sec ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700"}`}
          >
            {l}
          </Link>
        ))}
      </div>
      {sec === "produtos" && <ProductsSection sp={sp} />}
      {sec === "importar" && <Importer />}
      {sec === "vendedores" && <SellersSection />}
      {sec === "tokens" && <TokensSection kind="WHOLESALE" />}
      {sec === "tokens-varejo" && <TokensSection kind="RETAIL" />}
      {sec === "config" && (
        <div className="space-y-4">
          <SettingsForm initial={await getSettings()} />
          <PasswordForm />
          <DangerZone />
        </div>
      )}
    </div>
  );
}

async function ProductsSection({ sp }: { sp: Record<string, string | undefined> }) {
  const filter = sp.img === "semfoto" || sp.img === "auto" ? sp.img : "todos";
  const q = (sp.q ?? "").trim();

  let query = db()
    .from("products")
    .select("id, sku, ean, name, category, price_retail, price_wholesale, stock, image_url, image_source, active, promo, updated_at", {
      count: "exact",
    })
    .order("name")
    .limit(500);
  if (filter === "semfoto") query = query.is("image_url", null);
  if (filter === "auto") query = query.eq("image_source", "AUTO_WEB");
  if (q) {
    const safe = q.replace(/[%*,()]/g, " ");
    query = query.or(`name.ilike.*${safe}*,sku.ilike.*${safe}*,ean.ilike.*${safe}*,category.ilike.*${safe}*`);
  }

  const [{ data, count }, pending] = await Promise.all([
    query,
    db().from("products").select("id", { count: "exact", head: true }).eq("image_source", "NONE").eq("active", true),
  ]);

  return (
    <ProductsManager
      products={(data ?? []) as AdminProduct[]}
      total={count ?? 0}
      filter={filter}
      q={q}
      pendingImages={pending.count ?? 0}
    />
  );
}

async function SellersSection() {
  const { data } = await db().from("sellers").select("id, name, code, commission_rate, active, whatsapp").order("name");
  return <SellersManager sellers={(data ?? []) as Seller[]} />;
}

async function TokensSection({ kind }: { kind: "WHOLESALE" | "RETAIL" }) {
  const [{ data: tokens }, { data: sellers }] = await Promise.all([
    db()
      .from("wholesale_tokens")
      .select("id, token, kind, seller_id, label, expires_at, active, created_at, sellers(name)")
      .eq("kind", kind)
      .order("created_at", { ascending: false }),
    db().from("sellers").select("id, name, code, commission_rate, active, whatsapp").eq("active", true).order("name"),
  ]);
  return (
    <TokensManager
      key={kind}
      kind={kind}
      tokens={(tokens ?? []) as unknown as WholesaleToken[]}
      sellers={(sellers ?? []) as Seller[]}
    />
  );
}
