// Matriz de permissões por perfil (espelha as políticas RLS do banco em supabase/schema.sql).
import type { Perfil } from "./types";

export type Acao =
  | "operar"       // cadastrar, alterar, aprovar conferências, lançar férias/afastamentos, entregas, emitir documentos
  | "excluir"      // apagar registros
  | "configurar"   // Configurações da OPM, postos/setores, padrão de documentos, portal e Modo TV
  | "usuarios"     // criar e remover usuários dos perfis abaixo na hierarquia
  | "comando"      // conduzir a eleição do PM Padrão (indicar, abrir, apurar, designar)
  | "restaurar"    // restaurar backup do arquivo de documentos
  | "unidades";    // criar unidades e trabalhar nas subordinadas (Administrador e Desenvolvedor)

export type PerfilEquipe = Exclude<Perfil, "pm">;

const MATRIZ: Record<Perfil, Acao[]> = {
  desenvolvedor: ["operar", "excluir", "configurar", "usuarios", "comando", "restaurar", "unidades"],
  admin: ["operar", "excluir", "configurar", "usuarios", "comando", "restaurar", "unidades"],
  comandante: ["operar", "excluir", "comando"],
  subcomandante: ["operar", "excluir", "comando"],
  chefe: ["operar", "excluir", "usuarios"],
  auxiliar: ["operar"],
  pm: [],
};

/** Quem cada perfil pode criar, alterar e remover (igual a public.pode_gerir_perfil). */
export const GERE: Record<Perfil, PerfilEquipe[]> = {
  desenvolvedor: ["admin", "comandante", "subcomandante", "chefe", "auxiliar"],
  admin: ["comandante", "subcomandante", "chefe", "auxiliar"],
  comandante: [],
  subcomandante: [],
  chefe: ["auxiliar"],
  auxiliar: [],
  pm: [],
};

/** Perfis com um único titular por unidade (o Administrador admite até 2). */
export const UNICOS: PerfilEquipe[] = ["comandante", "subcomandante", "chefe"];
/** Limite de titulares por unidade para perfis não únicos */
export const LIMITE: Partial<Record<PerfilEquipe, number>> = { admin: 2 };

/** Perfis visíveis (o Desenvolvedor não aparece em listas). */
export const PERFIS: { id: Exclude<PerfilEquipe, "desenvolvedor">; nome: string; descricao: string }[] = [
  { id: "admin", nome: "Administrador", descricao: "Até 2 por grande comando. Cria unidades e usuários, configura e opera em todas as unidades do seu grande comando." },
  { id: "comandante", nome: "Comandante", descricao: "Único. Opera e acompanha a unidade; no grande comando, vê o consolidado das subordinadas." },
  { id: "subcomandante", nome: "Subcomandante", descricao: "Único. Mesmas prerrogativas do Comandante." },
  { id: "chefe", nome: "Chefe da Seção", descricao: "Único. Gerencia e opera o RH, inclusive exclusões, e cria ou remove os Auxiliares." },
  { id: "auxiliar", nome: "Auxiliar", descricao: "Opera o dia a dia: cadastra, altera, confere, lança e emite. Não exclui registros." },
];

export const NOME_PERFIL: Record<Perfil, string> = {
  desenvolvedor: "Desenvolvedor", admin: "Administrador", comandante: "Comandante", subcomandante: "Subcomandante",
  chefe: "Chefe da Seção", auxiliar: "Auxiliar", pm: "Policial",
};

export function pode(perfil: Perfil | null | undefined, acao: Acao): boolean {
  return !!perfil && MATRIZ[perfil].includes(acao);
}

export function podeGerir(meu: Perfil | null | undefined, alvo: Perfil): boolean {
  return !!meu && alvo !== "pm" && GERE[meu].includes(alvo);
}
