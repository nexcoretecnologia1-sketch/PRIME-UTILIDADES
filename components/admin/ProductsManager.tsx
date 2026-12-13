"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { saveProduct, setProductActive, setProductPromo, type ProductInput } from "@/app/admin/actions";
import { brl } from "@/lib/format";
import type { AdminProduct } from "@/lib/types";
import { ImageModal } from "./ImageModal";

const FILTERS = [
  ["todos", "Todos"],
  ["semfoto", "Sem Foto"],
  ["auto", "Foto Automática (Revisar)"],
] as const;

const SOURCE_BADGE: Record<string, string> = {
  MANUAL: "bg-emerald-100 text-emerald-800",
  AUTO_WEB: "bg-amber-100 text-amber-800",
  NONE: "bg-slate-100 text-slate-500",
};

export function ProductsManager({
  products,
  total,
  filter,
  q,
  pendingImages,
}: {
  products: AdminProduct[];
  total: number;
  filter: string;
  q: string;
  pendingImages: number;
}) {
  const router = useRouter();
  const [imageFor, setImageFor] = useState<AdminProduct | null>(null);
  const [editing, setEditing] = useState<ProductInput | null>(null);

  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ tab: "catalogo", sec: "produtos", img: filter, ...(q ? { q } : {}), ...patch });
    return `/admin?${p}`;
  };

  return (
    <div className="space-y-4">
      <AutoImages pending={pendingImages} onDone={() => router.refresh()} />

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, l]) => (
          <Link
            key={k}
            href={href({ img: k })}
            className={`chip ${k === filter ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700"}`}
          >
            {l}
          </Link>
        ))}
        <form action="/admin" className="ml-auto flex gap-2">
          <input type="hidden" name="tab" value="catalogo" />
          <input type="hidden" name="sec" value="produtos" />
          <input type="hidden" name="img" value={filter} />
          <input name="q" defaultValue={q} placeholder="Buscar nome, SKU, EAN…" className="input w-56 py-1.5" />
          <button className="btn-ghost py-1.5">Buscar</button>
        </form>
        <button
          className="btn-primary py-1.5"
          onClick={() =>
            setEditing({ sku: "", ean: "", name: "", category: "", price_retail: 0, price_wholesale: 0, stock: 0, active: true, promo: false })
          }
        >
          + Novo produto
        </button>
      </div>

      <p className="text-xs text-slate-500">
        {total} produto(s){total > products.length ? ` · mostrando ${products.length} (refine a busca)` : ""}. Clique na foto
        para revisar.
      </p>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Foto</th><th>Produto</th><th>Categoria</th><th className="text-right">Varejo</th>
              <th className="text-right">Atacado</th><th className="text-right">Estoque</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                <td>
                  <button
                    onClick={() => setImageFor(p)}
                    className="relative block h-14 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                    title="Revisar foto"
                  >
                    {p.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image_url} alt="" className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-xl">📷</span>
                    )}
                  </button>
                  <span className={`mt-1 inline-block rounded px-1 text-[9px] font-bold ${SOURCE_BADGE[p.image_source]}`}>
                    {p.image_source === "AUTO_WEB" ? "AUTO" : p.image_source}
                  </span>
                </td>
                <td>
                  <div className="font-semibold">{p.name}</div>
                  <div className="font-mono text-xs text-slate-400">
                    {p.sku}
                    {p.ean ? ` · ${p.ean}` : ""}
                  </div>
                </td>
                <td>{p.category ?? "—"}</td>
                <td className="text-right">{brl(p.price_retail)}</td>
                <td className="text-right">{brl(p.price_wholesale)}</td>
                <td className={`text-right ${p.stock <= 0 ? "font-bold text-red-600" : ""}`}>{p.stock}</td>
                <td>
                  {p.active ? "Ativo" : "Inativo"}
                  {p.promo && <span className="ml-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">PROMO</span>}
                </td>
                <td className="whitespace-nowrap text-right">
                  <button
                    className="btn-ghost px-2 py-1 text-xs"
                    onClick={() =>
                      setEditing({
                        id: p.id,
                        sku: p.sku,
                        ean: p.ean,
                        name: p.name,
                        category: p.category,
                        price_retail: Number(p.price_retail),
                        price_wholesale: Number(p.price_wholesale),
                        stock: p.stock,
                        active: p.active,
                        promo: p.promo,
                      })
                    }
                  >
                    Editar
                  </button>{" "}
                  <TogglePromo id={p.id} promo={p.promo} />{" "}
                  <ToggleActive id={p.id} active={p.active} />
                </td>
              </tr>
            ))}
            {!products.length && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500">Nenhum produto.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {imageFor && (
        <ImageModal
          product={imageFor}
          onClose={() => setImageFor(null)}
          onChanged={() => {
            setImageFor(null);
            router.refresh();
          }}
        />
      )}
      {editing && <ProductForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TogglePromo({ id, promo }: { id: string; promo: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      className={`btn px-2 py-1 text-xs ${promo ? "bg-red-600 text-white hover:bg-red-500" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"}`}
      title="Produtos em promoção ganham selo, animação e prioridade nos Destaques"
      onClick={() => start(async () => void (await setProductPromo(id, !promo)))}
    >
      {promo ? "★ Promo" : "☆ Promo"}
    </button>
  );
}

function ToggleActive({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      className="btn-ghost px-2 py-1 text-xs"
      onClick={() => start(async () => void (await setProductActive(id, !active)))}
    >
      {active ? "Desativar" : "Ativar"}
    </button>
  );
}

function ProductForm({ initial, onClose }: { initial: ProductInput; onClose: () => void }) {
  const [p, setP] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const field = (k: keyof ProductInput, label: string, type = "text") => (
    <div>
      <label className="label">{label}</label>
      <input
        className="input"
        type={type}
        step={type === "number" ? "0.01" : undefined}
        value={String(p[k] ?? "")}
        onChange={(e) => setP({ ...p, [k]: type === "number" ? Number(e.target.value) : e.target.value })}
      />
    </div>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveProduct(p);
            if (r.ok) onClose();
            else setErr(r.error);
          });
        }}
        className="card grid w-full max-w-lg grid-cols-2 gap-3 p-5"
      >
        <h2 className="col-span-2 font-extrabold">{p.id ? "Editar produto" : "Novo produto"}</h2>
        {field("sku", "SKU")}
        {field("ean", "EAN")}
        <div className="col-span-2">{field("name", "Nome")}</div>
        {field("category", "Categoria")}
        {field("stock", "Estoque", "number")}
        {field("price_retail", "Preço varejo", "number")}
        {field("price_wholesale", "Preço atacado", "number")}
        <label className="col-span-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} /> Ativo na
          vitrine
        </label>
        <label className="col-span-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!p.promo} onChange={(e) => setP({ ...p, promo: e.target.checked })} /> Em promoção
          (selo, animação e prioridade nos Destaques)
        </label>
        {err && <p className="col-span-2 text-sm text-red-600">{err}</p>}
        <div className="col-span-2 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button disabled={pending} className="btn-primary">{pending ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </div>
  );
}

/** Busca automática de fotos em lotes de 5, com barra de progresso. */
function AutoImages({ pending, onDone }: { pending: number; onDone: () => void }) {
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [ok, setOk] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [stop, setStop] = useState(false);
  const stopRef = useRef(false);

  async function start() {
    setRunning(true);
    setStop(false);
    stopRef.current = false;
    setDone(0);
    setOk(0);
    setFailed([]);
    const res = await fetch("/api/admin/fetch-images");
    const { ids = [] } = (await res.json()) as { ids?: string[] };
    setTotal(ids.length);
    let processed = 0;
    for (let i = 0; i < ids.length; i += 5) {
      if (stopRef.current) break;
      const batch = ids.slice(i, i + 5);
      try {
        const r = await fetch("/api/admin/fetch-images", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: batch }),
        });
        const json = (await r.json()) as { results?: { ok: boolean; sku: string; reason?: string }[]; error?: string };
        const results = json.results ?? [];
        setOk((n) => n + results.filter((x) => x.ok).length);
        setFailed((f) => [
          ...f,
          ...results.filter((x) => !x.ok).map((x) => `${x.sku}: ${x.reason}`),
          ...(json.error ? [json.error] : []),
        ]);
      } catch {
        setFailed((f) => [...f, `Lote ${i / 5 + 1}: falha de rede`]);
      }
      processed += batch.length;
      setDone(processed);
    }
    setRunning(false);
    onDone();
  }

  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h3 className="font-extrabold">🔎 Busca automática de fotos</h3>
          <p className="text-xs text-slate-500">
            {pending} produto(s) ativo(s) sem foto e ainda não revisados. Processa 5 por vez (Serper → Storage).
          </p>
        </div>
        {!running ? (
          <button className="btn-brand" disabled={pending === 0} onClick={start}>
            Buscar fotos automaticamente
          </button>
        ) : (
          <button
            className="btn-ghost"
            disabled={stop}
            onClick={() => {
              stopRef.current = true;
              setStop(true);
            }}
          >
            {stop ? "Parando…" : "Parar"}
          </button>
        )}
      </div>
      {(running || total > 0) && (
        <div className="mt-3">
          <div className="flex justify-between text-xs font-semibold">
            <span>
              {done}/{total} processados · {ok} com foto · {failed.length} sem resultado
            </span>
            <span>{pct}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
          {!running && failed.length > 0 && (
            <details className="mt-2 text-xs text-slate-500">
              <summary>Ver itens sem foto encontrada</summary>
              <ul className="mt-1 list-disc pl-5">
                {failed.slice(0, 100).map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
