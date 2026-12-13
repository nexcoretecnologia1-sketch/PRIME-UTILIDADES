import { apiGuard } from "@/lib/auth";
import { imageQuery, searchImages, storeFirstValid } from "@/lib/images";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const BATCH = 5;

/**
 * POST /api/admin/fetch-images
 * Body opcional: { ids: string[] } (até 5). Sem ids, pega os próximos 5
 * produtos ativos com image_source = 'NONE'.
 * Para cada um: Serper -> baixa a 1ª imagem válida -> Storage -> AUTO_WEB.
 */
export async function POST(req: Request) {
  const denied = await apiGuard();
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as { ids?: string[] };
  let q = db().from("products").select("id, sku, name, category").eq("image_source", "NONE");
  if (Array.isArray(body.ids) && body.ids.length) q = q.in("id", body.ids.slice(0, BATCH));
  else q = q.eq("active", true).limit(BATCH);
  const { data: products, error } = await q;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const results = await Promise.all(
    (products ?? []).map(async (p) => {
      try {
        const imgs = await searchImages(imageQuery(p.name, p.category), 4);
        const url = await storeFirstValid(
          p.sku,
          imgs.map((i) => i.imageUrl)
        );
        if (!url) return { id: p.id, sku: p.sku, ok: false, reason: "Nenhuma imagem válida" };
        await db()
          .from("products")
          .update({ image_url: url, image_source: "AUTO_WEB" })
          .eq("id", p.id)
          .eq("image_source", "NONE"); // nunca sobrescreve foto manual
        return { id: p.id, sku: p.sku, ok: true, url };
      } catch (e) {
        return { id: p.id, sku: p.sku, ok: false, reason: e instanceof Error ? e.message : "erro" };
      }
    })
  );

  return Response.json({ processed: results.length, results });
}

/** GET: lista os ids pendentes (sem foto, image_source = NONE) para a barra de progresso. */
export async function GET() {
  const denied = await apiGuard();
  if (denied) return denied;
  const ids: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db()
      .from("products")
      .select("id")
      .eq("image_source", "NONE")
      .eq("active", true)
      .order("name")
      .range(from, from + 999);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    ids.push(...(data ?? []).map((d) => d.id));
    if (!data || data.length < 1000) break;
  }
  return Response.json({ ids });
}
