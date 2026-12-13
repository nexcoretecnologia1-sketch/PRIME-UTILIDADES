import { apiGuard } from "@/lib/auth";
import { BUCKET, db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** multipart/form-data: kind (logo|background) + file -> URL pública no bucket product-images/branding */
export async function POST(req: Request) {
  const denied = await apiGuard();
  if (denied) return denied;
  const form = await req.formData();
  const kind = String(form.get("kind") || "");
  const file = form.get("file");
  if (!["logo", "background"].includes(kind) || !(file instanceof File)) {
    return Response.json({ error: "Envie kind (logo|background) e file" }, { status: 400 });
  }
  if (!EXT[file.type]) {
    return Response.json({ error: "Formato não suportado" }, { status: 415 });
  }
  if (file.size > 4 * 1024 * 1024) return Response.json({ error: "Imagem acima de 4 MB" }, { status: 413 });
  const path = `branding/${kind}-${Date.now()}.${EXT[file.type]}`;
  const { error } = await db()
    .storage.from(BUCKET)
    .upload(path, await file.arrayBuffer(), { contentType: file.type, cacheControl: "31536000" });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ url: db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl });
}
