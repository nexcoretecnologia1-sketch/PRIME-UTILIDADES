// Tema claro/escuro: preferência salva no navegador; "sistema" segue o aparelho.
import { useEffect, useState, useSyncExternalStore } from "react";

export type Tema = "claro" | "escuro" | "sistema";
const CHAVE = "gpe-tema";
const ouvintes = new Set<() => void>();
const mq = () => window.matchMedia("(prefers-color-scheme: dark)");

export function temaSalvo(): Tema {
  const v = localStorage.getItem(CHAVE);
  return v === "claro" || v === "escuro" ? v : "sistema";
}
function escuroEfetivo(t: Tema) { return t === "escuro" || (t === "sistema" && mq().matches); }
export function aplicarTema(t: Tema = temaSalvo()) {
  document.documentElement.classList.toggle("dark", escuroEfetivo(t));
  ouvintes.forEach((f) => f());
}
export function definirTema(t: Tema) {
  if (t === "sistema") localStorage.removeItem(CHAVE); else localStorage.setItem(CHAVE, t);
  aplicarTema(t);
}

function assinar(f: () => void) {
  ouvintes.add(f);
  const m = mq(); const onMq = () => aplicarTema();
  m.addEventListener("change", onMq);
  return () => { ouvintes.delete(f); m.removeEventListener("change", onMq); };
}

/** Tema escolhido e se o escuro está em vigor agora. */
export function useTema() {
  const escuro = useSyncExternalStore(assinar, () => document.documentElement.classList.contains("dark"));
  const [tema, setTema] = useState<Tema>(temaSalvo);
  useEffect(() => assinar(() => setTema(temaSalvo())), []);
  return { tema, escuro, definir: definirTema, alternar: () => definirTema(escuro ? "claro" : "escuro") };
}

/** Cores para gráficos (SVG não lê as variáveis do tema). */
export function useCoresGrafico() {
  const { escuro } = useTema();
  return escuro
    ? { primaria: "#D8CDB8", secundaria: "#A99B83", destaque: "#BBAA8E", suave: "#7D7364", grade: "#36312A", eixo: "#4A443A",
        texto: "#ECE6DA", cartao: "#221F1A", cursor: "#2B2721", prontos: "#6FBF8E", ferias: "#C9B48A", afastados: "#E0915F" }
    : { primaria: "#4A463C", secundaria: "#5D5953", destaque: "#7D7364", suave: "#90816A", grade: "#E9E4DB", eixo: "#D6CEC0",
        texto: "#2B2924", cartao: "#FFFFFF", cursor: "#F4F1EC", prontos: "#2F7D5B", ferias: "#B39A6B", afastados: "#C46A2F" };
}
