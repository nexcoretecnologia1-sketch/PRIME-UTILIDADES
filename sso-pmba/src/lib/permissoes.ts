// Matriz de permissões por perfil (espelha as políticas RLS do banco em supabase/schema.sql).
import type { Perfil } from "./types";

export type Acao =
  | "operar"       // cadastrar, alterar, aprovar conferências, lançar férias/afastamentos, entregas, emitir documentos
  | "excluir"      // apagar registros
  | "configurar"   // Configurações da OPM, postos/setores, padrão de documentos, portal e Modo TV
  | "usuarios";    // convidar usuários, mudar perfil, ativar/desativar acessos

const MATRIZ: Record<Perfil, Acao[]> = {
  admin: ["operar", "excluir", "configurar", "usuarios"],
  chefe: ["operar", "excluir"],
  auxiliar: ["operar"],
  pm: [],
};

export const PERFIS: { id: Exclude<Perfil, "pm">; nome: string; descricao: string }[] = [
  { id: "admin", nome: "Administrador", descricao: "Gerencia o sistema: configurações da OPM, usuários e acessos. Também opera tudo." },
  { id: "chefe", nome: "Chefe do Setor", descricao: "Gerencia e opera o RH: cadastros, aprovações, férias, afastamentos, entregas e documentos, inclusive exclusões." },
  { id: "auxiliar", nome: "Auxiliar", descricao: "Opera o dia a dia: cadastra, altera, confere, lança e emite. Não exclui registros nem altera configurações." },
];

export const NOME_PERFIL: Record<Perfil, string> = {
  admin: "Administrador", chefe: "Chefe do Setor", auxiliar: "Auxiliar", pm: "Policial",
};

export function pode(perfil: Perfil | null | undefined, acao: Acao): boolean {
  return !!perfil && MATRIZ[perfil].includes(acao);
}
