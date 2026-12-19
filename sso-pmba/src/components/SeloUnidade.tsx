import { useApp } from "@/context/AppData";

/** Na visão "Todo o orgânico", mostra a unidade do registro (nada nas outras visões). */
export function SeloUnidade({ opmId, className = "" }: { opmId: string | null | undefined; className?: string }) {
  const { unidadeDe } = useApp();
  const s = unidadeDe(opmId);
  if (!s) return null;
  return <span className={`ml-1.5 inline-flex shrink-0 items-center rounded bg-sky-100 px-1.5 py-0.5 align-middle text-[10px] font-bold text-sky-900 ${className}`} data-testid="selo-unidade">{s}</span>;
}
