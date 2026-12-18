// Matriz de permissões por perfil (espelha as políticas RLS do banco em supabase/schema.sql).
import type { Perfil } from "./types";

export type Acao =
  | "operar"       // cadastrar, alterar, aprovar conferências, lançar férias/afastamentos, entregas, emitir documentos
  | "excluir"      // apagar registros
  | "configurar"   // Configurações da OPM, postos/setores, padrão de documentos, portal e Modo TV
  | "usuarios"     // convidar e remover usuários dos perfis abaixo na hierarquia
  | "comando"      // conduzir a eleição do PM Padrão (indicar, abrir, apurar, designar)
  | "restaurar";   // restaurar backup do arquivo de documentos

export type PerfilEquipe = Exclude<Perfil, "pm">;

const MATRIZ: Record<Perfil, Acao[]> = {
  admin: ["operar", "excluir", "configurar", "usuarios", "comando", "restaurar"],
  comandante: ["operar", "excluir", "usuarios", "comando"],
  subcomandante: ["operar", "excluir", "usuarios", "comando"],
  chefe: ["operar", "excluir", "usuarios"],
  auxiliar: ["operar"],
  pm: [],
};

/** Quem cada perfil pode convidar, alterar e remover (igual a public.pode_gerir_perfil). */
export const GERE: Record<Perfil, PerfilEquipe[]> = {
  admin: ["admin", "comandante", "subcomandante", "chefe", "auxiliar"],
  comandante: ["chefe", "auxiliar"],
  subcomandante: ["auxiliar"],
  chefe: ["auxiliar"],
  auxiliar: [],
  pm: [],
};

/** Perfis com um único titular por unidade. */
export const UNICOS: PerfilEquipe[] = ["admin", "comandante", "subcomandante", "chefe"];

export const PERFIS: { id: PerfilEquipe; nome: string; descricao: string }[] = [
  { id: "admin", nome: "Administrador", descricao: "Único. Cria e remove qualquer usuário e cuida das configurações da unidade. Também opera tudo." },
  { id: "comandante", nome: "Comandante", descricao: "Único. Tem as prerrogativas do Chefe do Setor e cria ou remove o Chefe do Setor." },
  { id: "subcomandante", nome: "Subcomandante", descricao: "Único. Tem as prerrogativas do Chefe do Setor: opera, exclui e gerencia os Auxiliares." },
  { id: "chefe", nome: "Chefe do Setor", descricao: "Único. Gerencia e opera o RH, inclusive exclusões, e cria ou remove os Auxiliares." },
  { id: "auxiliar", nome: "Auxiliar", descricao: "Opera o dia a dia: cadastra, altera, confere, lança e emite. Não exclui registros." },
];

export const NOME_PERFIL: Record<Perfil, string> = {
  admin: "Administrador", comandante: "Comandante", subcomandante: "Subcomandante",
  chefe: "Chefe do Setor", auxiliar: "Auxiliar", pm: "Policial",
};

export function pode(perfil: Perfil | null | undefined, acao: Acao): boolean {
  return !!perfil && MATRIZ[perfil].includes(acao);
}

export function podeGerir(meu: Perfil | null | undefined, alvo: Perfil): boolean {
  return !!meu && alvo !== "pm" && GERE[meu].includes(alvo);
}
