// Árvore de unidades: grande comando → unidades → subunidades
import type { UnidadeArvore } from "./types";

export const NOME_TIPO: Record<UnidadeArvore["tipo"], string> = {
  comando: "Grande comando", unidade: "Unidade", subunidade: "Subunidade",
};

/** Lista em ordem de árvore (pai antes dos filhos), com o nível de cada unidade. */
export function emArvore(lista: UnidadeArvore[]): (UnidadeArvore & { nivel: number })[] {
  const ids = new Set(lista.map((u) => u.id));
  const filhos = new Map<string | null, UnidadeArvore[]>();
  for (const u of lista) {
    const pai = u.parent_id && ids.has(u.parent_id) ? u.parent_id : null; // raiz do que o usuário enxerga
    filhos.set(pai, [...(filhos.get(pai) ?? []), u]);
  }
  const ordem = { comando: 0, unidade: 1, subunidade: 2 } as const;
  const out: (UnidadeArvore & { nivel: number })[] = [];
  const visitar = (pai: string | null, nivel: number) => {
    for (const u of (filhos.get(pai) ?? []).sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || (a.sigla ?? a.nome_oficial).localeCompare(b.sigla ?? b.nome_oficial, "pt-BR"))) {
      out.push({ ...u, nivel });
      visitar(u.id, nivel + 1);
    }
  };
  visitar(null, 0);
  return out;
}

export const rotuloUnidade = (u: Pick<UnidadeArvore, "sigla" | "nome_oficial">) => u.sigla || u.nome_oficial;
