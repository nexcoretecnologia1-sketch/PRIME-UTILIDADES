import { useEffect, useState } from "react";
import { Delete, KeyRound } from "lucide-react";
import { Botao, cx } from "./ui";

/** Teclado numérico para Assinatura Eletrônica (PIN). Aceita teclado físico também. */
export function PinPad({ onConfirmar, carregando, erro, min = 4, max = 6, rotulo = "Assinar recebimento" }:
  { onConfirmar: (pin: string) => void; carregando?: boolean; erro?: string | null; min?: number; max?: number; rotulo?: string }) {
  const [pin, setPin] = useState("");
  useEffect(() => { if (erro) setPin(""); }, [erro]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (carregando) return;
      if (/^\d$/.test(e.key)) setPin((p) => (p.length < max ? p + e.key : p));
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter" && pin.length >= min) onConfirmar(pin);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [pin, min, max, onConfirmar, carregando]);

  const tecla = (t: string) => setPin((p) => (p.length < max ? p + t : p));
  return (
    <div className="mx-auto w-full max-w-xs">
      <div className="mb-3 flex justify-center gap-2.5" aria-label={`${pin.length} dígitos digitados`}>
        {Array.from({ length: max }).map((_, i) => (
          <span key={i} className={cx("size-4 rounded-full border-2 transition", i < pin.length ? "border-storm-dark bg-storm-dark" : "border-caqui-200",
            i >= min && i >= pin.length && "opacity-40")} />
        ))}
      </div>
      {erro && <p className="mb-2 rounded-md bg-red-50 px-3 py-2 text-center text-sm font-medium text-red-700" role="alert">{erro}</p>}
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((t) => (
          <button key={t} type="button" onClick={() => tecla(t)} className="h-14 rounded-xl bg-fundo text-xl font-bold text-storm-dark ring-1 ring-caqui-100 active:bg-caqui-100">{t}</button>
        ))}
        <button type="button" onClick={() => setPin("")} className="h-14 rounded-xl text-xs font-semibold uppercase text-storm">Limpar</button>
        <button type="button" onClick={() => tecla("0")} className="h-14 rounded-xl bg-fundo text-xl font-bold text-storm-dark ring-1 ring-caqui-100 active:bg-caqui-100">0</button>
        <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} className="grid h-14 place-items-center rounded-xl text-storm" aria-label="Apagar"><Delete /></button>
      </div>
      <Botao className="mt-3 w-full py-3" icone={<KeyRound className="size-4" />} disabled={pin.length < min} carregando={carregando} onClick={() => onConfirmar(pin)}>
        {rotulo}
      </Botao>
    </div>
  );
}
