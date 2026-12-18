import { useEffect, useState } from "react";
import { Download, MoreVertical, PlusSquare, Share } from "lucide-react";
import { Botao, Modal, cx } from "./ui";
import { DOMINIO_OFICIAL } from "@/lib/marca";

interface ConviteInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
declare global {
  interface Window { __gpeInstalar?: ConviteInstalacao | null }
}

export function ehIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
export function rodandoInstalado() {
  return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Botão "Instalar aplicativo": usa o convite nativo (Chrome/Edge/Android) ou mostra o passo a passo (iPhone/iPad e demais). */
export function InstalarApp({ variante = "claro", className, rotulo = "Instalar app" }:
  { variante?: "claro" | "escuro"; className?: string; rotulo?: string }) {
  const [convite, setConvite] = useState<ConviteInstalacao | null>(() => window.__gpeInstalar ?? null);
  const [instalado, setInstalado] = useState(rodandoInstalado);
  const [ajuda, setAjuda] = useState(false);

  useEffect(() => {
    const pegar = () => setConvite(window.__gpeInstalar ?? null);
    const ok = () => { setInstalado(true); window.__gpeInstalar = null; setConvite(null); };
    window.addEventListener("gpe-instalavel", pegar);
    window.addEventListener("appinstalled", ok);
    return () => { window.removeEventListener("gpe-instalavel", pegar); window.removeEventListener("appinstalled", ok); };
  }, []);

  if (instalado) return null;

  const instalar = async () => {
    if (!convite) { setAjuda(true); return; }
    await convite.prompt();
    const r = await convite.userChoice.catch(() => null);
    if (r?.outcome === "accepted") setInstalado(true);
    window.__gpeInstalar = null;
    setConvite(null);
  };

  const ios = ehIOS();
  return (
    <>
      <button type="button" onClick={instalar} title="Instalar o GPE no computador ou no celular"
        className={cx("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors",
          variante === "escuro" ? "bg-white/10 text-white hover:bg-white/20" : "border border-caqui-200 bg-white text-storm-dark hover:bg-caqui-50",
          className)}>
        <Download className="size-4" /> {rotulo}
      </button>
      <Modal aberto={ajuda} aoFechar={() => setAjuda(false)} titulo="Instalar o GPE" largura="max-w-md"
        rodape={<Botao onClick={() => setAjuda(false)}>Entendi</Botao>}>
        <div className="space-y-4 text-sm text-storm-dark">
          <p>O GPE funciona como aplicativo: ícone na tela inicial, abre em tela cheia e sem a barra do navegador.</p>
          <div className={cx("rounded-xl border p-3", ios ? "border-caqui bg-caqui-50" : "border-caqui-100")}>
            <p className="mb-1 font-bold">iPhone / iPad (Safari)</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Toque em <Share className="inline size-4" /> <strong>Compartilhar</strong> (barra inferior ou superior).</li>
              <li>Role e escolha <PlusSquare className="inline size-4" /> <strong>Adicionar à Tela de Início</strong>.</li>
              <li>Toque em <strong>Adicionar</strong>.</li>
            </ol>
          </div>
          <div className={cx("rounded-xl border p-3", !ios ? "border-caqui bg-caqui-50" : "border-caqui-100")}>
            <p className="mb-1 font-bold">Android, computador (Chrome ou Edge)</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Abra o menu <MoreVertical className="inline size-4" /> do navegador.</li>
              <li>Escolha <strong>Instalar aplicativo</strong> / <strong>Adicionar à tela inicial</strong> (no computador também aparece um ícone de instalação na barra de endereço).</li>
              <li>Confirme em <strong>Instalar</strong>.</li>
            </ol>
          </div>
          <p className="text-xs text-caqui-claro">Use sempre o endereço oficial <strong>{DOMINIO_OFICIAL.replace(/^https?:\/\//, "")}</strong>. Os dados continuam protegidos pelo login de cada usuário.</p>
        </div>
      </Modal>
    </>
  );
}
