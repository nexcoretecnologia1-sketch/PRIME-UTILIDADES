"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { resolvePin, submitOrder } from "@/app/actions";
import { brl } from "@/lib/format";
import type { Branding, CatalogProduct, SaleMode, SellerLite } from "@/lib/types";
import { BrandShell } from "@/components/BrandShell";

type Props = {
  mode: SaleMode;
  branding: Branding;
  minOrder: number;
  products: CatalogProduct[];
  sellers: SellerLite[];
  lockedSeller: SellerLite | null;
  sellerCode?: string | null;
  token?: string;
  tokenLabel?: string | null;
};

type Cart = Record<string, number>;

export function Catalog(props: Props) {
  const { mode, products, minOrder, lockedSeller, sellers } = props;
  const isWholesale = mode === "WHOLESALE";
  const b = props.branding;
  const dark = b.theme === "dark";
  const t = theme(dark);
  const cartKey = isWholesale ? `cart:vip:${props.token}` : "cart:retail";

  const [cart, setCart] = useState<Cart>({});
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("Todos");
  const [sheet, setSheet] = useState<null | "cart" | "checkout">(null);
  const [pinOpen, setPinOpen] = useState(false);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Carrinho persistido no aparelho (somente ids e quantidades; preços vêm do servidor)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(cartKey);
      if (raw) setCart(JSON.parse(raw));
    } catch {}
    setLoaded(true);
  }, [cartKey]);
  useEffect(() => {
    if (loaded) localStorage.setItem(cartKey, JSON.stringify(cart));
  }, [cart, cartKey, loaded]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.category && set.add(p.category));
    return ["Todos", ...Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"))];
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (category === "Todos" || p.category === category) &&
        (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
    );
  }, [products, query, category]);

  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: byId.get(id), qty }))
    .filter((l): l is { product: CatalogProduct; qty: number } => !!l.product && l.qty > 0);
  const total = lines.reduce((s, l) => s + l.product.price * l.qty, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const missing = Math.max(0, minOrder - total);
  const minReached = !isWholesale || missing <= 0;

  function setQty(id: string, qty: number) {
    const p = byId.get(id);
    if (!p) return;
    const q = Math.max(0, Math.min(qty, p.stock));
    setCart((c) => {
      const next = { ...c };
      if (q <= 0) delete next[id];
      else next[id] = q;
      return next;
    });
  }

  return (
    <BrandShell branding={b}>
    <div className="mx-auto min-h-dvh max-w-5xl pb-32">
      {/* Cabeçalho com logo */}
      <header className={`sticky top-0 z-20 px-4 pb-3 pt-4 shadow-lg ${t.header}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {b.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo_url} alt={b.store_name} className="h-14 w-auto max-w-[45vw] shrink-0 object-contain sm:h-16" />
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold leading-tight">{b.store_name}</h1>
              <p className="truncate text-xs opacity-75">
                {props.tokenLabel ? `${isWholesale ? "Tabela exclusiva" : "Atendimento exclusivo"} · ${props.tokenLabel}` : isWholesale ? "Tabela exclusiva" : b.tagline}
              </p>
            </div>
          </div>
          {lockedSeller && (
            <span className="soft-fill shrink-0 rounded-full px-3 py-1 text-xs">
              Vendedor: <b>{lockedSeller.name}</b>
            </span>
          )}
        </div>
        <input
          className="soft-fill mt-3 w-full rounded-xl border-0 px-3 py-2.5 text-sm text-inherit outline-none placeholder:text-current placeholder:opacity-60"
          placeholder="Buscar produto ou código…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`chip ${category === c ? "border-transparent bg-[var(--accent)] text-slate-900" : "soft-border"}`}
            >
              {c}
            </button>
          ))}
        </div>
        {/* Barra de progresso do pedido mínimo (atacado) */}
        {isWholesale && (
          <div className="mt-3 rounded-xl bg-white px-3 py-2 text-slate-900">
            <MinOrderBar total={total} minOrder={minOrder} />
          </div>
        )}
      </header>

      {/* Faixa rolante de avisos/promoções */}
      {b.marquee_enabled && b.marquee_text && (
        <div className="overflow-hidden whitespace-nowrap bg-[var(--accent)] py-1.5 text-sm font-semibold text-slate-900">
          <div className="animate-marquee inline-flex">
            {[0, 1].map((k) => (
              <span key={k} className="flex shrink-0">
                {Array.from({ length: 4 }).map((_, i) => (
                  <span key={i} className="px-8">{b.marquee_text}</span>
                ))}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Vitrine animada de destaques */}
      {b.carousel_enabled && !query && category === "Todos" && (
        <Highlights products={products} dark={dark} onAdd={(id) => setQty(id, (cart[id] ?? 0) + 1)} />
      )}

      {/* Grade de produtos */}
      <main className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 lg:grid-cols-4">
        {filtered.map((p) => {
          const qty = cart[p.id] ?? 0;
          const out = p.stock <= 0;
          return (
            <article key={p.id} className={`animate-fade-up flex flex-col overflow-hidden rounded-2xl border shadow-sm ${t.card} ${p.promo && !out ? "animate-promo" : ""}`}>
              <div className="relative aspect-square bg-white">
                {p.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image_url} alt={p.name} loading="lazy" className={`h-full w-full object-contain p-2 ${p.promo && !out ? "animate-sway" : ""}`} />
                ) : (
                  <div className="flex h-full items-center justify-center text-4xl text-slate-300">📦</div>
                )}
                {p.promo && !out && <PromoBadge />}
                {out && (
                  <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
                    ESGOTADO
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-3">
                <h2 className="line-clamp-2 text-sm font-semibold leading-snug">{p.name}</h2>
                <p className="mt-0.5 text-[11px] opacity-60">Ref. {p.sku}</p>
                <p className="mt-auto pt-2 text-base font-extrabold">{brl(p.price)}</p>
                {qty === 0 ? (
                  <button disabled={out} onClick={() => setQty(p.id, 1)} className={`btn mt-2 w-full py-2 ${t.primary}`}>
                    {out ? "Indisponível" : "Adicionar"}
                  </button>
                ) : (
                  <Stepper qty={qty} max={p.stock} onChange={(q) => setQty(p.id, q)} dark={dark} />
                )}
              </div>
            </article>
          );
        })}
        {filtered.length === 0 && (
          <p className={`col-span-full rounded-2xl py-16 text-center text-sm ${t.card}`}>Nenhum produto encontrado.</p>
        )}
      </main>

      {/* Rodapé (com acesso discreto por código) */}
      <footer className="px-4 pb-8 pt-4 text-center text-xs opacity-70">
        © {new Date().getFullYear()} {b.store_name}
        {!isWholesale && (
          <button
            aria-label="Acesso com código"
            onClick={() => setPinOpen(true)}
            className="ml-2 align-middle opacity-50 hover:opacity-100"
          >
            •
          </button>
        )}
      </footer>

      {/* Barra flutuante do carrinho */}
      {count > 0 && !sheet && (
        <div className="fixed inset-x-0 bottom-0 z-30 p-3">
          <button
            onClick={() => setSheet("cart")}
            className="mx-auto flex w-full max-w-xl items-center justify-between rounded-2xl bg-slate-900 px-5 py-4 text-white shadow-xl ring-2 ring-[var(--accent)]"
          >
            <span className="text-sm">
              🛒 {count} {count === 1 ? "item" : "itens"}
            </span>
            <span className="font-bold">{brl(total)} · Ver carrinho</span>
          </button>
        </div>
      )}

      {sheet && (
        <Sheet onClose={() => setSheet(null)} title={sheet === "cart" ? "Seu carrinho" : "Finalizar pedido"}>
          {sheet === "cart" ? (
            <div>
              {lines.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Carrinho vazio.</p>}
              <ul className="divide-y divide-slate-100">
                {lines.map(({ product: p, qty }) => (
                  <li key={p.id} className="flex items-center gap-3 py-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {p.image_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.image_url} alt="" className="h-full w-full object-contain" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{p.name}</p>
                      <p className="font-mono text-[11px] text-slate-400">Ref. {p.sku}</p>
                      <p className="text-xs text-slate-500">
                        {brl(p.price)} · subtotal <b>{brl(p.price * qty)}</b>
                      </p>
                    </div>
                    <div className="w-32">
                      <Stepper qty={qty} max={p.stock} onChange={(q) => setQty(p.id, q)} compact />
                    </div>
                    <button
                      onClick={() => setQty(p.id, 0)}
                      aria-label={`Remover ${p.name}`}
                      title="Remover item"
                      className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <TrashIcon />
                    </button>
                  </li>
                ))}
              </ul>
              {isWholesale && (
                <div className="mt-3">
                  <MinOrderBar total={total} minOrder={minOrder} />
                </div>
              )}
              <div className="mt-4 flex items-center justify-between text-lg font-extrabold">
                <span>Total</span>
                <span>{brl(total)}</span>
              </div>
              {lines.length > 0 && <ClearCart onClear={() => setCart({})} />}
              <button
                disabled={lines.length === 0 || !minReached}
                onClick={() => setSheet("checkout")}
                className="btn-brand mt-4 w-full py-3.5 text-base"
              >
                {minReached ? "Continuar" : `Faltam ${brl(missing)} para o mínimo`}
              </button>
            </div>
          ) : (
            <CheckoutForm
              {...props}
              lines={lines}
              total={total}
              minReached={minReached}
              sellers={sellers}
              onBack={() => setSheet("cart")}
              onDone={() => setCart({})}
            />
          )}
        </Sheet>
      )}

      {pinOpen && <PinModal onClose={() => setPinOpen(false)} />}
    </div>
    </BrandShell>
  );
}

function theme(dark: boolean) {
  return dark
    ? {
        header: "glass text-[var(--ink)]",
        card: "glass border-white/10 text-[var(--ink)]",
        primary: "bg-[var(--accent)] text-slate-900 hover:brightness-110",
      }
    : {
        header: "glass text-[var(--ink)]",
        card: "glass border-white/60 text-[var(--ink)]",
        primary: "bg-slate-900 text-white hover:bg-slate-800",
      };
}

function PromoBadge() {
  return (
    <span className="absolute right-2 top-2 z-10 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-extrabold text-slate-900 shadow">
      PROMOÇÃO
    </span>
  );
}

/**
 * Destaques: carrossel contínuo que roda sozinho, mas o cliente pode arrastar
 * (dedo ou mouse) e ele pausa enquanto o mouse/dedo está em cima.
 * Produtos em promoção aparecem primeiro.
 */
function Highlights({ products, dark, onAdd }: { products: CatalogProduct[]; dark: boolean; onAdd: (id: string) => void }) {
  const items = useMemo(() => {
    const ok = products.filter((p) => p.image_url && p.stock > 0);
    return [...ok.filter((p) => p.promo), ...ok.filter((p) => !p.promo)].slice(0, 20);
  }, [products]);
  const [added, setAdded] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const hover = useRef(false);
  const resumeAt = useRef(0);
  const drag = useRef<{ startX: number; startLeft: number; moved: boolean; id: number } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const el = scroller.current;
    const tr = track.current;
    if (!el || !tr || items.length < 4) return;
    const speed = 45; // px por segundo
    let pos = el.scrollLeft;
    let last = performance.now();
    let raf = 0;
    const loopWidth = () => {
      const first = tr.children[0] as HTMLElement | undefined;
      const dup = tr.children[items.length] as HTMLElement | undefined;
      return first && dup ? dup.offsetLeft - first.offsetLeft : el.scrollWidth / 2;
    };
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const loop = loopWidth();
      const auto = !hover.current && !drag.current && now >= resumeAt.current;
      if (auto) {
        pos += (speed * dt) / 1000;
        if (pos >= loop) pos -= loop;
        el.scrollLeft = pos;
      } else {
        // o cliente está mexendo: acompanha a posição dele e mantém o loop infinito
        let cur = el.scrollLeft;
        if (cur > loop + 1) cur -= loop;
        else if (cur < 1) cur += loop;
        if (cur !== el.scrollLeft) {
          if (drag.current) drag.current.startLeft += cur - el.scrollLeft;
          el.scrollLeft = cur;
        }
        pos = cur;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [items.length]);

  if (items.length < 4) return null;
  // cópias suficientes para preencher telas largas e permitir o loop infinito
  const copies = Math.max(2, Math.ceil(1400 / (items.length * 156)) + 1);

  const pauseFor = (ms: number) => (resumeAt.current = performance.now() + ms);

  return (
    <section className="mt-3">
      <h2 className="px-4 text-xs font-extrabold uppercase tracking-wider text-white [text-shadow:0_1px_3px_rgba(0,0,0,.8)]">
        Destaques
      </h2>
      <div
        ref={scroller}
        className="no-scrollbar mt-2 cursor-grab overflow-x-auto active:cursor-grabbing"
        onMouseEnter={() => (hover.current = true)}
        onMouseLeave={() => {
          hover.current = false;
          pauseFor(400);
        }}
        onTouchStart={() => (hover.current = true)}
        onTouchEnd={() => {
          hover.current = false;
          pauseFor(2500);
        }}
        onWheel={() => pauseFor(1500)}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || e.button !== 0) return;
          drag.current = { startX: e.clientX, startLeft: scroller.current!.scrollLeft, moved: false, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          const dx = e.clientX - d.startX;
          if (!d.moved && Math.abs(dx) > 5) {
            d.moved = true;
            scroller.current!.setPointerCapture(e.pointerId);
          }
          if (d.moved) scroller.current!.scrollLeft = d.startLeft - dx;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d) return;
          suppressClick.current = d.moved;
          if (d.moved) scroller.current!.releasePointerCapture(e.pointerId);
          drag.current = null;
          pauseFor(1200);
        }}
        onPointerCancel={() => (drag.current = null)}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressClick.current = false;
          }
        }}
      >
        <div ref={track} className="flex w-max select-none gap-3 px-3 pb-2 pt-1">
          {Array.from({ length: copies }, () => items).flat().map((p, i) => (
            <button
              key={`${p.id}-${i}`}
              onClick={() => {
                onAdd(p.id);
                setAdded(p.id);
                setTimeout(() => setAdded(null), 900);
              }}
              className={`relative w-36 shrink-0 overflow-hidden rounded-2xl border text-left shadow-md transition hover:-translate-y-0.5 ${
                `glass text-[var(--ink)] ${dark ? "border-white/10" : "border-white/60"}`
              } ${p.promo ? "animate-promo" : ""}`}
            >
              {p.promo && <PromoBadge />}
              <div className="aspect-square bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.image_url!}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  className={`h-full w-full object-contain p-1.5 ${p.promo ? "animate-sway" : ""}`}
                />
              </div>
              <div className="p-2">
                <p className="line-clamp-2 text-[11px] font-semibold leading-tight">{p.name}</p>
                <p className="mt-1 text-sm font-extrabold">{added === p.id ? "✓ adicionado" : brl(p.price)}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function MinOrderBar({ total, minOrder }: { total: number; minOrder: number }) {
  const pct = minOrder > 0 ? Math.min(100, (total / minOrder) * 100) : 100;
  const missing = Math.max(0, minOrder - total);
  return (
    <div>
      <div className="flex justify-between text-xs font-semibold">
        <span>{missing > 0 ? `Faltam ${brl(missing)} para o pedido mínimo` : "✅ Pedido mínimo atingido"}</span>
        <span className="text-slate-500">mín. {brl(minOrder)}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${missing > 0 ? "bg-brand-500" : "bg-emerald-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function Stepper({
  qty,
  max,
  onChange,
  compact,
  dark,
}: {
  qty: number;
  max: number;
  onChange: (q: number) => void;
  compact?: boolean;
  dark?: boolean;
}) {
  // Texto livre enquanto digita; confirma ao sair do campo ou apertar Enter.
  const [text, setText] = useState(String(qty));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(String(qty));
  }, [qty, editing]);
  const commit = () => {
    setEditing(false);
    const n = parseInt(text.replace(/\D/g, "") || "0", 10);
    onChange(Math.min(n, max));
    setText(String(Math.min(n, max)));
  };
  return (
    <div>
      <div
        className={`flex items-center justify-between rounded-xl border ${dark ? "border-slate-700" : "border-slate-200"} ${compact ? "" : "mt-2"}`}
      >
        <button className="px-3 py-1.5 text-lg font-bold" onClick={() => onChange(qty - 1)} aria-label="Diminuir">
          −
        </button>
        <input
          inputMode="numeric"
          aria-label="Quantidade"
          className="w-14 rounded-md bg-transparent text-center text-base font-bold outline-none focus:bg-black/5"
          value={text}
          onFocus={(e) => {
            setEditing(true);
            e.currentTarget.select();
          }}
          onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 6))}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
        <button
          className="px-3 py-1.5 text-lg font-bold disabled:opacity-30"
          disabled={qty >= max}
          onClick={() => onChange(qty + 1)}
          aria-label="Aumentar"
        >
          +
        </button>
      </div>
      {editing && <p className="mt-0.5 text-center text-[10px] opacity-60">máx. {max} em estoque</p>}
    </div>
  );
}

function TrashIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
    </svg>
  );
}

/** "Esvaziar carrinho" com confirmação simples (sem janela do navegador). */
function ClearCart({ onClear }: { onClear: () => void }) {
  const [ask, setAsk] = useState(false);
  return ask ? (
    <div className="mt-3 flex items-center justify-end gap-2 text-sm">
      <span className="text-slate-700">Apagar todos os itens?</span>
      <button onClick={() => setAsk(false)} className="rounded-lg border border-slate-300 px-3 py-1 font-semibold text-slate-700">
        Não
      </button>
      <button onClick={onClear} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">
        Sim, esvaziar
      </button>
    </div>
  ) : (
    <div className="mt-3 text-right">
      <button onClick={() => setAsk(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 underline-offset-2 hover:text-red-600 hover:underline">
        <TrashIcon /> Esvaziar carrinho
      </button>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        className="modal-light max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} className="rounded-full px-3 py-1 text-2xl leading-none text-slate-500" aria-label="Fechar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CheckoutForm(
  props: Props & {
    lines: { product: CatalogProduct; qty: number }[];
    total: number;
    minReached: boolean;
    onBack: () => void;
    onDone: () => void;
  }
) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [delivery, setDelivery] = useState<"RETIRADA" | "ENTREGA">("RETIRADA");
  const [address, setAddress] = useState("");
  const [payment, setPayment] = useState<"PIX" | "CARTAO" | "DINHEIRO">("PIX");
  const [sellerId, setSellerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("checkout:customer") || "{}");
      if (saved.name) setName(saved.name);
      if (saved.phone) setPhone(saved.phone);
      if (saved.address) setAddress(saved.address);
    } catch {}
  }, []);

  const needsSeller = !props.lockedSeller;

  function maskPhone(v: string) {
    const d = v.replace(/\D/g, "").slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (needsSeller && !sellerId) return setError("Selecione o vendedor que está te atendendo.");
    if (!props.minReached) return setError("O pedido mínimo do atacado ainda não foi atingido.");
    start(async () => {
      const res = await submitOrder({
        mode: props.mode,
        token: props.token ?? null,
        sellerCode: props.sellerCode ?? null,
        sellerId: needsSeller ? sellerId : null,
        customerName: name,
        customerPhone: phone,
        deliveryType: delivery,
        deliveryAddress: address,
        paymentMethod: payment,
        items: props.lines.map((l) => ({ productId: l.product.id, quantity: l.qty })),
      });
      if (!res.ok) return setError(res.error);
      localStorage.setItem("checkout:customer", JSON.stringify({ name, phone, address }));
      props.onDone();
      window.location.href = res.url;
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {needsSeller ? (
        <div>
          <label className="label">Vendedor que está te atendendo *</label>
          <select className="input" value={sellerId} onChange={(e) => setSellerId(e.target.value)} required>
            <option value="">Selecione…</option>
            {props.sellers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm">
          Vendedor: <b>{props.lockedSeller!.name}</b>
        </p>
      )}

      <div>
        <label className="label">Nome completo *</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={3} autoComplete="name" />
      </div>
      <div>
        <label className="label">WhatsApp (com DDD) *</label>
        <input
          className="input"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(11) 98765-4321"
          value={maskPhone(phone)}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
          required
        />
      </div>

      <div>
        <label className="label">Entrega *</label>
        <div className="grid grid-cols-2 gap-2">
          {(["RETIRADA", "ENTREGA"] as const).map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setDelivery(t)}
              className={`btn ${delivery === t ? "bg-slate-900 text-white" : "btn-ghost"}`}
            >
              {t === "RETIRADA" ? "🏬 Retirada" : "🚚 Entrega"}
            </button>
          ))}
        </div>
        {delivery === "ENTREGA" && (
          <textarea
            className="input mt-2"
            rows={2}
            placeholder="Rua, número, bairro, cidade e referência"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
          />
        )}
      </div>

      <div>
        <label className="label">Forma de pagamento *</label>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["PIX", "Pix"],
              ["CARTAO", "Cartão na entrega"],
              ["DINHEIRO", "Dinheiro"],
            ] as const
          ).map(([k, l]) => (
            <button
              type="button"
              key={k}
              onClick={() => setPayment(k)}
              className={`btn px-2 text-xs ${payment === k ? "bg-slate-900 text-white" : "btn-ghost"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-3 font-extrabold">
        <span>Total ({props.mode === "WHOLESALE" ? "Atacado" : "Varejo"})</span>
        <span>{brl(props.total)}</span>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex gap-2">
        <button type="button" onClick={props.onBack} className="btn-ghost">
          Voltar
        </button>
        <button type="submit" disabled={pending || !props.minReached} className="btn-green flex-1 py-3.5 text-base">
          {pending ? "Enviando…" : "Enviar Pedido para o Vendedor"}
        </button>
      </div>
      <p className="text-center text-xs text-slate-500">
        Você será direcionado ao WhatsApp da loja com o resumo do pedido. O pagamento é combinado com o vendedor.
      </p>
    </form>
  );
}

function PinModal({ onClose }: { onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await resolvePin(pin);
            if (r.ok && r.url) window.location.href = r.url;
            else setErr(true);
          });
        }}
        className="card modal-light w-full max-w-xs p-5"
      >
        <label className="label">Código de acesso</label>
        <input
          autoFocus
          className="input text-center font-mono tracking-widest uppercase"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setErr(false);
          }}
        />
        {err && <p className="mt-2 text-xs text-red-600">Código inválido.</p>}
        <button disabled={pending || !pin} className="btn-primary mt-3 w-full">
          {pending ? "…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
