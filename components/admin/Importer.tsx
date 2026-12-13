"use client";

import { useState } from "react";
import * as XLSX from "xlsx";
import { importProducts } from "@/app/admin/actions";

const COLUMNS = ["sku", "ean", "name", "category", "price_retail", "price_wholesale", "stock"] as const;
const CHUNK = 300;

function downloadTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    [...COLUMNS],
    ["FONE-BT-001", "7891234567890", "Fone Bluetooth TWS Pro", "Áudio", 89.9, 55, 40],
    ["CABO-USBC-1M", "", "Cabo USB-C 1 metro reforçado", "Acessórios", 19.9, 9.5, 200],
  ]);
  ws["!cols"] = [{ wch: 16 }, { wch: 15 }, { wch: 36 }, { wch: 16 }, { wch: 13 }, { wch: 15 }, { wch: 8 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "produtos");
  XLSX.writeFile(wb, "planilha-modelo-produtos.xlsx");
}

export function Importer() {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ inserted: number; updated: number; errors: string[] } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  async function onFile(file: File) {
    setResult(null);
    setParseError(null);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", raw: false, codepage: 65001 });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "", raw: true });
      // normaliza cabeçalhos (minúsculas, sem espaços)
      const norm = json.map((r, i) => {
        const o: Record<string, unknown> = { __row: i + 2 };
        for (const [k, v] of Object.entries(r)) o[k.trim().toLowerCase().replace(/\s+/g, "_")] = v;
        return o;
      });
      const missing = ["sku", "name"].filter((c) => norm.length && !(c in norm[0]));
      if (missing.length) {
        setParseError(`Colunas obrigatórias ausentes: ${missing.join(", ")}. Use a planilha modelo.`);
        setRows([]);
        return;
      }
      setRows(norm);
    } catch (e) {
      setParseError("Não foi possível ler o arquivo. Envie .xlsx ou .csv.");
      console.error(e);
    }
  }

  async function runImport() {
    setRunning(true);
    setProgress(0);
    const total = { inserted: 0, updated: 0, errors: [] as string[] };
    for (let i = 0; i < rows.length; i += CHUNK) {
      const r = await importProducts(rows.slice(i, i + CHUNK));
      total.inserted += r.inserted;
      total.updated += r.updated;
      total.errors.push(...r.errors);
      setProgress(Math.min(100, Math.round(((i + CHUNK) / rows.length) * 100)));
    }
    setResult(total);
    setRunning(false);
  }

  return (
    <div className="card max-w-3xl space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-extrabold">Importar planilha de produtos</h2>
          <p className="text-sm text-slate-500">
            Atualiza pelo <b>sku</b>: preços, nome, categoria, EAN e estoque. Fotos existentes são mantidas. Novos
            produtos entram sem foto.
          </p>
        </div>
        <button onClick={downloadTemplate} className="btn-ghost">⬇️ Baixar Planilha Modelo (.xlsx)</button>
      </div>

      <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center hover:bg-slate-50">
        <span className="text-3xl">📄</span>
        <span className="mt-2 text-sm font-semibold">{fileName || "Clique para escolher .xlsx ou .csv"}</span>
        <span className="text-xs text-slate-500">Colunas: {COLUMNS.join(", ")}</span>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        />
      </label>

      {parseError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{parseError}</p>}

      {rows.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="table">
              <thead><tr>{COLUMNS.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {rows.slice(0, 8).map((r, i) => (
                  <tr key={i}>{COLUMNS.map((c) => <td key={c}>{String(r[c] ?? "")}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-slate-500">{rows.length} linha(s) lida(s). Pré-visualização das 8 primeiras.</p>
          <button disabled={running} onClick={runImport} className="btn-primary">
            {running ? `Importando… ${progress}%` : `Importar ${rows.length} produto(s)`}
          </button>
          {running && (
            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}
        </>
      )}

      {result && (
        <div className="rounded-xl bg-emerald-50 p-4 text-sm">
          <p>✅ <b>{result.inserted}</b> novo(s) · <b>{result.updated}</b> atualizado(s)</p>
          {result.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-red-700">
              {result.errors.slice(0, 30).map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
          <p className="mt-2 text-slate-600">
            Próximo passo: em <a className="underline" href="/admin?tab=catalogo&sec=produtos&img=semfoto">Produtos &amp; Fotos</a>, use
            “Buscar fotos automaticamente”.
          </p>
        </div>
      )}
    </div>
  );
}
