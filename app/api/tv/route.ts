import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";
import { brandingOf, getSettings, validateToken } from "@/lib/data";

export const dynamic = "force-dynamic";

/**
 * Dados do Modo TV.
 * - Varejo: público (mesmos preços da vitrine aberta).
 * - Atacado / ambos: SÓ com token de ATACADO válido. Sem token, price_wholesale
 *   nem é selecionado no banco.
 * Retorna apenas produtos ativos e com estoque.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const tabela = sp.get("tabela");
  const wantsWholesale = tabela === "atacado" || tabela === "ambos";

  let wholesaleOk = false;
  if (wantsWholesale) {
    const access = await validateToken(sp.get("token"), "WHOLESALE");
    if (!access) {
      return NextResponse.json(
        { error: "Para mostrar preços de atacado, informe um token de atacado válido." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
    wholesaleOk = true;
  }

  const cols = `id, sku, name, category, image_url, promo, price_retail${wholesaleOk ? ", price_wholesale" : ""}`;
  const rows: Record<string, unknown>[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db()
      .from("products")
      .select(cols)
      .eq("active", true)
      .gt("stock", 0)
      .order("category", { ascending: true, nullsFirst: false })
      .order("name")
      .range(from, from + pageSize - 1);
    if (error) return NextResponse.json({ error: "Falha ao carregar produtos." }, { status: 500 });
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < pageSize) break;
  }

  const products = rows
    .map((p) => ({
      id: p.id as string,
      sku: p.sku as string,
      name: p.name as string,
      category: (p.category as string) ?? null,
      image_url: (p.image_url as string) ?? null,
      promo: !!p.promo,
      retail: Number(p.price_retail ?? 0),
      wholesale: wholesaleOk ? Number(p.price_wholesale ?? 0) : null,
    }))
    .filter((p) => (tabela === "atacado" ? (p.wholesale ?? 0) > 0 : p.retail > 0 || (p.wholesale ?? 0) > 0));

  const branding = brandingOf(await getSettings());
  return NextResponse.json(
    { branding, products, wholesale: wholesaleOk, updated_at: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
