import { useState } from "react";
import { FileSpreadsheet, FileText, FileType2, Loader2 } from "lucide-react";
import type { Formato } from "@/context/AppData";
import { cx } from "./ui";

const OPCOES: { f: Formato; rotulo: string; icone: typeof FileText; cor: string }[] = [
  { f: "pdf", rotulo: "PDF", icone: FileText, cor: "text-red-700" },
  { f: "xlsx", rotulo: "Excel", icone: FileSpreadsheet, cor: "text-emerald-700" },
  { f: "docx", rotulo: "Word", icone: FileType2, cor: "text-sky-700" },
];

/** Grupo de botões de exportação no padrão institucional (PDF / Excel / Word). */
export function Exportar({ onExportar, formatos = ["pdf", "xlsx", "docx"], rotulo = "Exportar", desabilitado }:
  { onExportar: (f: Formato) => Promise<unknown> | void; formatos?: Formato[]; rotulo?: string; desabilitado?: boolean }) {
  const [gerando, setGerando] = useState<Formato | null>(null);
  return (
    <div className="flex items-center overflow-hidden rounded-lg border border-caqui-200 bg-white shadow-xs">
      <span className="hidden border-r border-caqui-100 bg-fundo px-2.5 py-2 text-xs font-semibold uppercase tracking-wide text-storm sm:block">{rotulo}</span>
      {OPCOES.filter((o) => formatos.includes(o.f)).map((o) => (
        <button key={o.f} type="button" disabled={!!gerando || desabilitado}
          onClick={async () => { setGerando(o.f); try { await onExportar(o.f); } finally { setGerando(null); } }}
          className="flex items-center gap-1.5 border-r border-caqui-100 px-3 py-2 text-sm font-semibold text-storm-dark last:border-r-0 hover:bg-caqui-50 disabled:opacity-50"
          title={`Gerar ${o.rotulo}`}>
          {gerando === o.f ? <Loader2 className="size-4 animate-spin" /> : <o.icone className={cx("size-4", o.cor)} />}
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
