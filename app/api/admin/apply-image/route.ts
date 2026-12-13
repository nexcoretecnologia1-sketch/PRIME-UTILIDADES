import { apiGuard } from "@/lib/auth";
import { downloadImage, removeStoredImage, uploadToStorage } from "@/lib/images";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { productId, imageUrl } -> aplica uma sugestão (baixa e salva no Storage)
 * POST { productId, remove: true } -> remove a foto
 * Em ambos os casos image_source passa a 'MANUAL'.
 */
export async function POST(req: Request) {
  const denied = await apiGuard();
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { productId?: string; imageUrl?: string; remove?: boolean };
  if (!body.productId) return Response.json({ error: "productId obrigatório" }, { status: 400 });

  const { data: p } = await db().from("products").select("id, sku, image_url").eq("id", body.productId).maybeSingle();
  if (!p) return Response.json({ error: "Produto não encontrado" }, { status: 404 });

  if (body.remove) {
    await removeStoredImage(p.image_url);
    await db().from("products").update({ image_url: null, image_source: "MANUAL" }).eq("id", p.id);
    return Response.json({ ok: true, image_url: null, image_source: "MANUAL" });
  }

  if (!body.imageUrl) return Response.json({ error: "imageUrl obrigatório" }, { status: 400 });
  const img = await downloadImage(body.imageUrl);
  if (!img) return Response.json({ error: "Não foi possível baixar esta imagem. Tente outra." }, { status: 422 });
  try {
    const url = await uploadToStorage(p.sku, img.bytes, img.type);
    await db().from("products").update({ image_url: url, image_source: "MANUAL" }).eq("id", p.id);
    await removeStoredImage(p.image_url);
    return Response.json({ ok: true, image_url: url, image_source: "MANUAL" });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}
