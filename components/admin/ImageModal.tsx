"use client";

import { useEffect, useState } from "react";
import type { AdminProduct } from "@/lib/types";

type Suggestion = { imageUrl: string; thumbnailUrl: string; title: string };

/** Reduz fotos grandes do celular para no máx. 1400px (JPEG) antes do upload. */
async function compress(file: File): Promise<Blob> {
  if (file.size < 600 * 1024) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.85));
}

export function ImageModal({
  product,
  onClose,
  onChanged,
}: {
  product: AdminProduct;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [query, setQuery] = useState(`${product.name} ${product.category ?? ""}`.trim());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadSuggestions(q?: string) {
    setErr(null);
    setSuggestions(null);
    setBusy("search");
    const r = await fetch("/api/admin/image-suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: product.id, query: q }),
    });
    const json = await r.json();
    setBusy(null);
    if (!r.ok) return setErr(json.error ?? "Erro ao buscar sugestões");
    // não repete a imagem atual
    setSuggestions((json.images as Suggestion[]).slice(0, 8));
  }

  useEffect(() => {
    loadSuggestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function apply(body: object, key: string) {
    setErr(null);
    setBusy(key);
    const r = await fetch("/api/admin/apply-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: product.id, ...body }),
    });
    const json = await r.json();
    setBusy(null);
    if (!r.ok) return setErr(json.error ?? "Erro");
    onChanged();
  }

  async function upload(file: File) {
    setErr(null);
    setBusy("upload");
    try {
      const blob = await compress(file);
      const fd = new FormData();
      fd.append("productId", product.id);
      fd.append("file", new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: blob.type || file.type }));
      const r = await fetch("/api/admin/upload-image", { method: "POST", body: fd });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error ?? "Erro no upload");
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-extrabold">{product.name}</h2>
            <p className="font-mono text-xs text-slate-400">
              {product.sku} · foto atual: {product.image_source}
            </p>
          </div>
          <button onClick={onClose} className="text-2xl leading-none text-slate-400" aria-label="Fechar">×</button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
          <div className="aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            {product.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.image_url} alt="" className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full items-center justify-center text-4xl">📷</div>
            )}
          </div>
          <div className="space-y-2">
            <label className="btn-primary w-full cursor-pointer">
              {busy === "upload" ? "Enviando…" : "📱 Subir foto do celular/PC"}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={!!busy}
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
            </label>
            {product.image_source === "AUTO_WEB" && product.image_url && (
              <button
                disabled={!!busy}
                className="btn-green w-full"
                onClick={() => apply({ imageUrl: product.image_url }, "keep")}
              >
                ✅ Aprovar foto atual
              </button>
            )}
            {product.image_url && (
              <button disabled={!!busy} className="btn-ghost w-full text-red-600" onClick={() => apply({ remove: true }, "remove")}>
                {busy === "remove" ? "Removendo…" : "🗑️ Remover foto"}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Sugestões da web</h3>
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              loadSuggestions(query);
            }}
          >
            <input className="input py-1.5" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button className="btn-ghost py-1.5" disabled={busy === "search"}>Buscar</button>
          </form>
          {busy === "search" && <p className="mt-3 text-sm text-slate-500">Buscando…</p>}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(suggestions ?? []).map((s, i) => (
              <button
                key={i}
                disabled={!!busy}
                onClick={() => apply({ imageUrl: s.imageUrl }, `s${i}`)}
                className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50 hover:border-slate-900"
                title={s.title}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.thumbnailUrl} alt={s.title} className="h-full w-full object-contain" referrerPolicy="no-referrer" />
                <span className="absolute inset-x-0 bottom-0 bg-slate-900/80 py-1 text-[11px] font-semibold text-white opacity-0 group-hover:opacity-100">
                  {busy === `s${i}` ? "Aplicando…" : "Usar esta"}
                </span>
              </button>
            ))}
          </div>
          {suggestions && !suggestions.length && <p className="mt-2 text-sm text-slate-500">Nenhuma sugestão.</p>}
        </div>

        {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      </div>
    </div>
  );
}
