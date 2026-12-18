import { useEffect, useRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { Loader2, X, UserRound } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variante = "primario" | "secundario" | "fantasma" | "perigo" | "escuro";
export function Botao({ variante = "primario", carregando, icone, className, children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; carregando?: boolean; icone?: ReactNode }) {
  const v: Record<Variante, string> = {
    primario: "bg-caqui text-white hover:bg-storm shadow-sm",
    escuro: "bg-storm-dark text-white hover:bg-storm shadow-sm",
    secundario: "bg-white text-storm-dark border border-caqui-200 hover:bg-caqui-50 hover:border-caqui",
    fantasma: "text-storm hover:bg-caqui-100",
    perigo: "bg-white text-red-700 border border-red-200 hover:bg-red-50",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || carregando}
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55", v[variante], className)}
    >
      {carregando ? <Loader2 className="size-4 animate-spin" /> : icone}
      {children}
    </button>
  );
}

export function Cartao({ titulo, acoes, children, className, sub }: { titulo?: ReactNode; sub?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-xl border border-caqui-100 bg-white shadow-sm", className)}>
      {(titulo || acoes) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-caqui-100 px-4 py-3">
          <div>
            {titulo && <h2 className="text-sm font-bold uppercase tracking-wide text-storm-dark">{titulo}</h2>}
            {sub && <p className="text-xs text-caqui-claro">{sub}</p>}
          </div>
          {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Cabecalho({ titulo, sub, acoes, icone }: { titulo: string; sub?: string; acoes?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        {icone && <div className="grid size-11 place-items-center rounded-xl bg-storm-dark text-caqui-100">{icone}</div>}
        <div>
          <h1 className="text-xl font-bold text-storm-dark md:text-2xl">{titulo}</h1>
          {sub && <p className="text-sm text-caqui-claro">{sub}</p>}
        </div>
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}

export function Campo({ rotulo, erro, children, className, dica }: { rotulo: string; erro?: string; dica?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="rotulo">{rotulo}</span>
      {children}
      {dica && !erro && <span className="mt-1 block text-xs text-caqui-claro">{dica}</span>}
      {erro && <span className="mt-1 block text-xs font-medium text-red-700">{erro}</span>}
    </label>
  );
}

export function Entrada(props: ComponentProps<"input">) {
  return <input {...props} className={cx("campo", props.className)} />;
}
export function Selecao(props: ComponentProps<"select">) {
  return <select {...props} className={cx("campo pr-8", props.className)} />;
}
export function AreaTexto(props: ComponentProps<"textarea">) {
  return <textarea {...props} className={cx("campo", props.className)} />;
}

export function Chave({ marcado, onChange, rotulo }: { marcado: boolean; onChange: (v: boolean) => void; rotulo: string }) {
  return (
    <button type="button" role="switch" aria-checked={marcado} onClick={() => onChange(!marcado)} className="flex items-center gap-3 text-sm font-medium text-storm-dark">
      <span className={cx("relative h-6 w-11 rounded-full transition-colors", marcado ? "bg-caqui" : "bg-caqui-200")}>
        <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", marcado ? "left-5.5" : "left-0.5")} />
      </span>
      {rotulo}
    </button>
  );
}

export function Modal({ aberto, aoFechar, titulo, children, rodape, largura = "max-w-2xl" }:
  { aberto: boolean; aoFechar: () => void; titulo: ReactNode; children: ReactNode; rodape?: ReactNode; largura?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [aberto, aoFechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-storm-darker/60 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" className={cx("flex max-h-[94vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl outline-none sm:rounded-2xl", largura)}>
        <header className="flex items-center justify-between rounded-t-2xl border-b border-caqui-100 bg-storm-dark px-5 py-3.5 text-white">
          <h3 className="font-semibold">{titulo}</h3>
          <button onClick={aoFechar} className="rounded-md p-1 hover:bg-storm" aria-label="Fechar"><X className="size-5" /></button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {rodape && <footer className="flex flex-wrap justify-end gap-2 border-t border-caqui-100 bg-fundo px-5 py-3 sm:rounded-b-2xl">{rodape}</footer>}
      </div>
    </div>
  );
}

const CORES_STATUS: Record<string, string> = {
  Ativo: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "Em Férias": "bg-sky-50 text-sky-800 ring-sky-200",
  "Licença Médica": "bg-amber-50 text-amber-800 ring-amber-200",
  "Licença Prêmio": "bg-caqui-100 text-storm-dark ring-caqui-200",
  Curso: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  "Aguardando Análise": "bg-amber-50 text-amber-800 ring-amber-200",
  Programado: "bg-caqui-100 text-storm-dark ring-caqui-200",
  "Concluído": "bg-stone-100 text-stone-600 ring-stone-200",
  Indeferido: "bg-red-50 text-red-700 ring-red-200",
  Aberto: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  Encerrado: "bg-stone-100 text-stone-600 ring-stone-200",
};

export function Selo({ children, cor, className }: { children: ReactNode; cor?: string; className?: string }) {
  const k = typeof children === "string" ? CORES_STATUS[children] : undefined;
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
      cor ?? k ?? "bg-orange-50 text-orange-800 ring-orange-200", className)}>
      {children}
    </span>
  );
}

export function Vazio({ icone, titulo, texto, acao }: { icone: ReactNode; titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-caqui-50 text-caqui">{icone}</div>
      <p className="font-semibold text-storm-dark">{titulo}</p>
      {texto && <p className="max-w-sm text-sm text-caqui-claro">{texto}</p>}
      {acao}
    </div>
  );
}

export function Foto({ url, nome, tamanho = "size-10" }: { url: string | null; nome?: string; tamanho?: string }) {
  return url ? (
    <img src={url} alt={nome ? `Foto de ${nome}` : "Foto"} className={cx("aspect-[3/4] h-auto shrink-0 rounded-md object-cover ring-1 ring-caqui-200", tamanho.replace("size-", "w-"))} />
  ) : (
    <div className={cx("grid aspect-[3/4] shrink-0 place-items-center rounded-md bg-caqui-50 text-caqui-claro ring-1 ring-caqui-100", tamanho.replace("size-", "w-"))}>
      <UserRound className="size-1/2" />
    </div>
  );
}

export function Abas<T extends string>({ abas, ativa, onChange }: { abas: { id: T; rotulo: string; icone?: ReactNode; contador?: number }[]; ativa: T; onChange: (id: T) => void }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-caqui-100 bg-white p-1 shadow-sm" role="tablist">
      {abas.map((a) => (
        <button key={a.id} role="tab" aria-selected={ativa === a.id} onClick={() => onChange(a.id)}
          className={cx("flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors",
            ativa === a.id ? "bg-storm-dark text-white" : "text-storm hover:bg-caqui-50")}>
          {a.icone}{a.rotulo}
          {a.contador ? <span className={cx("rounded-full px-1.5 text-[11px]", ativa === a.id ? "bg-caqui-claro text-white" : "bg-caqui-100 text-storm-dark")}>{a.contador}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Kpi({ rotulo, valor, icone, destaque, onClick, sub }: { rotulo: string; valor: ReactNode; icone: ReactNode; destaque?: string; onClick?: () => void; sub?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick}
      className="group flex items-center gap-3 rounded-xl border border-caqui-100 bg-white p-4 text-left shadow-sm transition enabled:hover:border-caqui enabled:hover:shadow-md">
      <div className={cx("grid size-11 shrink-0 place-items-center rounded-lg", destaque ?? "bg-storm-dark text-caqui-100")}>{icone}</div>
      <div className="min-w-0">
        <p className="text-2xl font-bold leading-tight text-storm-dark tabular-nums">{valor}</p>
        <p className="truncate text-xs font-semibold uppercase tracking-wide text-caqui-claro">{rotulo}</p>
        {sub && <p className="text-[11px] text-storm/70">{sub}</p>}
      </div>
    </button>
  );
}

export function Toasts({ itens }: { itens: { id: number; msg: string; tipo: "ok" | "erro" | "info" }[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {itens.map((t) => (
        <div key={t.id} className={cx("pointer-events-auto max-w-md rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-lg",
          t.tipo === "erro" ? "bg-red-700" : t.tipo === "info" ? "bg-storm" : "bg-storm-dark")}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

export function confirmar(msg: string) {
  return window.confirm(msg);
}
