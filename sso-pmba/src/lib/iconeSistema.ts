// Ícone do sistema (login, aba do navegador e app instalado), definido pelo Desenvolvedor.
import { useEffect, useSyncExternalStore } from "react";
import { backend } from "./backend";
import type { SistemaConfig } from "./types";

export const ICONE_PADRAO = "/escudo.svg";
let config: SistemaConfig | null = null;
let pedido: Promise<void> | null = null;
const ouvintes = new Set<() => void>();

function link(rel: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) { el = document.createElement("link"); el.rel = rel; document.head.appendChild(el); }
  return el;
}
function aplicarNaPagina(c: SistemaConfig | null) {
  const fav = link("icon");
  if (c?.icone_192) { fav.type = "image/png"; fav.href = c.icone_192; } else { fav.type = "image/svg+xml"; fav.href = ICONE_PADRAO; }
  link("apple-touch-icon").href = c?.icone_apple || "/icons/apple-touch-icon.png";
}

export function carregarIconeSistema(forcar = false) {
  if (!pedido || forcar) {
    pedido = backend.sistemaConfig().then((c) => {
      config = c;
      aplicarNaPagina(c);
      ouvintes.forEach((f) => f());
    }).catch(() => { /* sem rede: fica o padrão */ });
  }
  return pedido;
}

export function useConfigSistema(): SistemaConfig | null {
  useEffect(() => { carregarIconeSistema(); }, []);
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => config);
}

/** Endereço do ícone para exibir na tela (o padrão é o escudo). */
export function useIconeSistema(): string {
  return useConfigSistema()?.icone_512 || ICONE_PADRAO;
}
