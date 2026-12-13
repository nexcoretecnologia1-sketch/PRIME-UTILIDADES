import "server-only";
import { BUCKET, db } from "./supabase";

export type SerperImage = { imageUrl: string; thumbnailUrl?: string; title?: string; source?: string };

/** Consulta https://google.serper.dev/images */
export async function searchImages(query: string, num = 4): Promise<SerperImage[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) throw new Error("Configure SERPER_API_KEY.");
  const res = await fetch("https://google.serper.dev/images", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, gl: "br", hl: "pt", num }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Serper respondeu ${res.status}`);
  const json = (await res.json()) as { images?: SerperImage[] };
  return (json.images ?? []).filter((i) => typeof i.imageUrl === "string" && i.imageUrl.startsWith("http"));
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const MAX_BYTES = 5 * 1024 * 1024;

function isPublicHttpUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    // Bloqueia destinos internos (proteção básica contra SSRF)
    if (
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.startsWith("[")
    )
      return false;
    return true;
  } catch {
    return false;
  }
}

/** Baixa uma imagem remota validando tipo e tamanho. Retorna null se inválida. */
export async function downloadImage(url: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  if (!isPublicHttpUrl(url)) return null;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CatalogoBot/1.0)", Accept: "image/*" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!EXT[type]) return null;
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX_BYTES) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength < 1500 || bytes.byteLength > MAX_BYTES) return null; // descarta ícones/placeholders
    return { bytes, type };
  } catch {
    return null;
  }
}

/** Envia bytes ao bucket product-images e retorna a URL pública. */
export async function uploadToStorage(sku: string, bytes: ArrayBuffer | Blob, type: string) {
  const ext = EXT[type] ?? "jpg";
  const safe = sku.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || "produto";
  const path = `products/${safe}-${Date.now()}.${ext}`;
  const { error } = await db().storage.from(BUCKET).upload(path, bytes, {
    contentType: type,
    upsert: true,
    cacheControl: "31536000",
  });
  if (error) throw error;
  return db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Remove do bucket o arquivo antigo (se for do nosso Storage). */
export async function removeStoredImage(publicUrl: string | null | undefined) {
  if (!publicUrl) return;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = publicUrl.indexOf(marker);
  if (i === -1) return;
  const path = decodeURIComponent(publicUrl.slice(i + marker.length));
  await db().storage.from(BUCKET).remove([path]);
}

/** Tenta as imagens em ordem e salva a primeira válida. */
export async function storeFirstValid(sku: string, candidates: string[]) {
  for (const url of candidates) {
    const img = await downloadImage(url);
    if (!img) continue;
    try {
      return await uploadToStorage(sku, img.bytes, img.type);
    } catch (e) {
      console.error("upload", e);
    }
  }
  return null;
}

export const imageQuery = (name: string, category?: string | null) => `${name} ${category ?? ""}`.trim();
