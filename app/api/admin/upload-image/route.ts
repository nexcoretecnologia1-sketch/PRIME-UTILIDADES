import { apiGuard } from "@/lib/auth";
import { removeStoredImage, uploadToStorage } from "@/lib/images";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

/** multipart/form-data: productId + file -> foto real (celular/PC), image_source = MANUAL */
export async function POST(req: Request) {
  const denied = await apiGuard();
  if (denied) return denied;
  const form = await req.formData();
  const productId = String(form.get("productId") || "");
  const file = form.get("file");
  if (!productId || !(file instanceof File)) return Response.json({ error: "Envie productId e file" }, { status: 400 });
  if (!ALLOWED.includes(file.type)) return Response.json({ error: "Formato não suportado" }, { status: 415 });
  if (file.size > 4 * 1024 * 1024) return Response.json({ error: "Imagem acima de 4 MB" }, { status: 413 });

  const { data: p } = await db().from("products").select("id, sku, image_url").eq("id", productId).maybeSingle();
  if (!p) return Response.json({ error: "Produto não encontrado" }, { status: 404 });

  try {
    const url = await uploadToStorage(p.sku, await file.arrayBuffer(), file.type);
    await db().from("products").update({ image_url: url, image_source: "MANUAL" }).eq("id", p.id);
    await removeStoredImage(p.image_url);
    return Response.json({ ok: true, image_url: url, image_source: "MANUAL" });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}
