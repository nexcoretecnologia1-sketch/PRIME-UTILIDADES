// REGRA DE OURO: precedência hierárquica PMBA + antiguidade
import type { Policial, PostoGrad } from "./types";
import { normalizar } from "./format";

/** Postos/graduações padrão (menor peso = maior precedência). Editáveis em Configurações. */
export const POSTOS_PADRAO: Omit<PostoGrad, "id">[] = [
  { sigla: "CEL PM", descricao: "Coronel", peso: 10, ativo: true },
  { sigla: "TEN CEL PM", descricao: "Tenente-Coronel", peso: 20, ativo: true },
  { sigla: "MAJ PM", descricao: "Major", peso: 30, ativo: true },
  { sigla: "CAP PM", descricao: "Capitão", peso: 40, ativo: true },
  { sigla: "1º TEN PM", descricao: "Primeiro-Tenente", peso: 50, ativo: true },
  { sigla: "TEN PM", descricao: "Tenente", peso: 50, ativo: true },
  { sigla: "ASP PM", descricao: "Aspirante a Oficial", peso: 60, ativo: true },
  { sigla: "ST PM", descricao: "Subtenente", peso: 70, ativo: true },
  { sigla: "1º SGT PM", descricao: "Primeiro-Sargento", peso: 80, ativo: true },
  { sigla: "SGT RR PM", descricao: "Sargento (RR)", peso: 90, ativo: true },
  { sigla: "AL SGT PM", descricao: "Aluno Sargento", peso: 100, ativo: true },
  { sigla: "CB PM", descricao: "Cabo", peso: 110, ativo: true },
  { sigla: "AL CB PM", descricao: "Aluno Cabo", peso: 120, ativo: true },
  { sigla: "SD 1ª CL PM", descricao: "Soldado de 1ª Classe", peso: 130, ativo: true },
  { sigla: "AL SD PM", descricao: "Aluno Soldado", peso: 140, ativo: true },
  { sigla: "FUNC CIVIL", descricao: "Funcionário Civil", peso: 900, ativo: true, civil: true },
];

export type MapaPostos = Map<string, PostoGrad>;

export function mapaPostos(postos: PostoGrad[]): MapaPostos {
  return new Map(postos.map((p) => [p.id, p]));
}

const SEM_POSTO = 10_000;

/**
 * Compara dois policiais: 1) peso do posto/graduação, 2) data de admissão mais antiga,
 * 3) data de nascimento mais antiga, 4) nome.
 */
export function comparaHierarquia(mp: MapaPostos) {
  return (a: Pick<Policial, "posto_id" | "data_admissao" | "data_nascimento" | "nome_completo">,
          b: Pick<Policial, "posto_id" | "data_admissao" | "data_nascimento" | "nome_completo">) => {
    const pa = a.posto_id ? mp.get(a.posto_id)?.peso ?? SEM_POSTO : SEM_POSTO;
    const pb = b.posto_id ? mp.get(b.posto_id)?.peso ?? SEM_POSTO : SEM_POSTO;
    if (pa !== pb) return pa - pb;
    const ad = (a.data_admissao ?? "9999") .localeCompare(b.data_admissao ?? "9999");
    if (ad !== 0) return ad;
    const nd = (a.data_nascimento ?? "9999").localeCompare(b.data_nascimento ?? "9999");
    if (nd !== 0) return nd;
    return a.nome_completo.localeCompare(b.nome_completo, "pt-BR");
  };
}

export function ordenarEfetivo<T extends Pick<Policial, "posto_id" | "data_admissao" | "data_nascimento" | "nome_completo">>(
  lista: T[], postos: PostoGrad[] | MapaPostos,
): T[] {
  const mp = postos instanceof Map ? postos : mapaPostos(postos);
  return [...lista].sort(comparaHierarquia(mp));
}

/** Ordena qualquer lista que tenha um policial associado. */
export function ordenarPor<T>(lista: T[], getPol: (x: T) => Policial | undefined, postos: PostoGrad[] | MapaPostos): T[] {
  const mp = postos instanceof Map ? postos : mapaPostos(postos);
  const cmp = comparaHierarquia(mp);
  return [...lista].sort((a, b) => {
    const pa = getPol(a), pb = getPol(b);
    if (!pa || !pb) return pa ? -1 : pb ? 1 : 0;
    return cmp(pa, pb);
  });
}

/** Normaliza texto de posto vindo de planilhas: "1 SGT", "1º Sgt PM", "SD 1 CL" etc. */
export function chavePosto(s: string): string {
  return normalizar(s)
    .replace(/[º°ª]/g, "")
    .replace(/\bPM\b/g, "")
    .replace(/\bPRIMEIRO\b/g, "1")
    .replace(/\bTENENTE[- ]CORONEL\b/g, "TEN CEL")
    .replace(/\bTC\b/g, "TEN CEL")
    .replace(/\bCORONEL\b/g, "CEL")
    .replace(/\bMAJOR\b/g, "MAJ")
    .replace(/\bCAPITAO\b/g, "CAP")
    .replace(/\bTENENTE\b/g, "TEN")
    .replace(/\bASPIRANTE\b/g, "ASP")
    .replace(/\bSUBTENENTE\b/g, "ST")
    .replace(/\bSUBTEN\b/g, "ST")
    .replace(/\bSARGENTO\b/g, "SGT")
    .replace(/\bCABO\b/g, "CB")
    .replace(/\bSOLDADO\b/g, "SD")
    .replace(/\bALUNO\b/g, "AL")
    .replace(/\bCLASSE\b/g, "CL")
    .replace(/[^A-Z0-9]/g, "");
}

export function encontrarPosto(texto: string | null | undefined, postos: PostoGrad[]): PostoGrad | undefined {
  if (!texto) return undefined;
  if (/\bCIVIL\b|SERVIDOR/.test(normalizar(texto))) return postos.find((p) => p.civil);
  const k = chavePosto(texto);
  const exato = postos.find((p) => chavePosto(p.sigla) === k);
  if (exato) return exato;
  // "SD" sozinho -> SD 1ª CL; "SGT" -> 1º SGT; "TEN" -> TEN
  if (k === "SD") return postos.find((p) => chavePosto(p.sigla) === "SD1CL");
  if (k === "SGT") return postos.find((p) => chavePosto(p.sigla) === "1SGT");
  return postos.find((p) => k.startsWith(chavePosto(p.sigla)) && chavePosto(p.sigla).length >= 2);
}

export function siglaPosto(mp: MapaPostos, id: string | null | undefined): string {
  return (id && mp.get(id)?.sigla) || "—";
}
