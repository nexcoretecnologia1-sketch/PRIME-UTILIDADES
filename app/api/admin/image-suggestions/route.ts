import { apiGuard } from "@/lib/auth";
import { imageQuery, searchImages } from "@/lib/images";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { productId, query? } -> até 4 sugestões do Serper */
export async function POST(req: Request) {
  const denied = await apiGuard();
  if (denied) return denied;
  const { productId, query } = (await req.json().catch(() => ({}))) as { productId?: string; query?: string };
  if (!productId) return Response.json({ error: "productId obrigatório" }, { status: 400 });
  const { data: p } = await db().from("products").select("name, category").eq("id", productId).maybeSingle();
  if (!p) return Response.json({ error: "Produto não encontrado" }, { status: 404 });
  try {
    const q = query?.trim() || imageQuery(p.name, p.category);
    const images = (await searchImages(q, 8)).slice(0, 8).map((i) => ({
      imageUrl: i.imageUrl,
      thumbnailUrl: i.thumbnailUrl ?? i.imageUrl,
      title: i.title ?? "",
    }));
    return Response.json({ query: q, images });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "erro" }, { status: 502 });
  }
}
