// Automação de status funcional (espelha public.atualizar_status_funcional no banco)
import type { Afastamento, Ferias, FeriasStatus, Policial, PostoGrad, TipoAfastamento } from "./types";
import { addDias, hojeISO, sobrepoe } from "./format";

export const STATUS_MANUAIS = ["Ativo", "À Disposição", "Agregado", "Reserva Remunerada", "Inativo"];
export const STATUS_AUTOMATICOS = ["Em Férias"];

export function feriasFim(f: Pick<Ferias, "data_inicio" | "dias" | "data_fim">): string | null {
  if (f.data_fim) return f.data_fim;
  if (!f.data_inicio || !f.dias) return null;
  return addDias(f.data_inicio, f.dias - 1);
}

/** Status real das férias na data (Programado -> Em Férias -> Concluído). */
export function statusFerias(f: Ferias, hoje = hojeISO()): FeriasStatus {
  if ((f.status === "Programado" || f.status === "Em Férias") && f.data_inicio) {
    const fim = feriasFim(f)!;
    if (hoje >= f.data_inicio && hoje <= fim) return "Em Férias";
    if (hoje > fim) return "Concluído";
    return "Programado";
  }
  return f.status;
}

export interface Contexto {
  afastamentos: Afastamento[];
  ferias: Ferias[];
  tipos: Map<string, TipoAfastamento>;
}

/** Status efetivo do PM na data: afastamento vigente > férias em gozo > status manual. */
export function statusEfetivo(p: Policial, ctx: Contexto, data = hojeISO()): string {
  const af = ctx.afastamentos
    .filter((a) => a.policial_id === p.id && data >= a.data_inicio && data <= a.data_fim)
    .sort((a, b) => b.data_inicio.localeCompare(a.data_inicio))[0];
  if (af) return ctx.tipos.get(af.tipo_id)?.status_resultante ?? "Afastado";
  const fe = ctx.ferias.find((f) => f.policial_id === p.id && statusFerias(f, data) === "Em Férias");
  if (fe) return "Em Férias";
  const s = p.status_funcional;
  if (!s || STATUS_AUTOMATICOS.includes(s) || !STATUS_MANUAIS.includes(s)) return "Ativo";
  return s;
}

export type Grupo = "Prontos" | "Férias" | "Afastados";
export function grupoStatus(s: string): Grupo {
  if (s === "Ativo") return "Prontos";
  if (s === "Em Férias") return "Férias";
  return "Afastados";
}

/** Ocorrências (férias/afastamentos) que tocam um período — usado nos Mapas de CET. */
export function ocorrenciasNoPeriodo(p: Policial, ctx: Contexto, ini: string, fim: string): string[] {
  const out: string[] = [];
  for (const a of ctx.afastamentos) {
    if (a.policial_id === p.id && sobrepoe(a.data_inicio, a.data_fim, ini, fim)) {
      out.push(`${ctx.tipos.get(a.tipo_id)?.nome ?? "Afastamento"} ${br(a.data_inicio)}–${br(a.data_fim)}`);
    }
  }
  for (const f of ctx.ferias) {
    if (f.policial_id !== p.id || !f.data_inicio || f.status === "Indeferido" || f.status === "Aguardando Análise") continue;
    const ff = feriasFim(f)!;
    if (sobrepoe(f.data_inicio, ff, ini, fim)) out.push(`Férias ${br(f.data_inicio)}–${br(ff)}`);
  }
  return out;
}

function br(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** Funcionário civil: vínculo definido pelo "posto" marcado como civil em Configurações. */
export function ehCivil(p: { posto_id?: string | null }, mp: Map<string, PostoGrad>): boolean {
  return !!(p.posto_id && mp.get(p.posto_id)?.civil);
}

/**
 * Pendências que não impedem o cadastro, mas ficam em alerta para a P1.
 * A foto 3x4 vale para todos; posto e admissão só para militares.
 */
export function pendenciasCadastro(p: Policial, mp: Map<string, PostoGrad>): string[] {
  const out: string[] = [];
  if (!p.foto_url) out.push("Foto 3x4");
  if (!ehCivil(p, mp)) {
    if (!p.posto_id) out.push("Posto/graduação");
    if (!p.data_admissao) out.push("Data de admissão");
    if (!p.sexo) out.push("Sexo");
    if (!p.doc_identidade_path) out.push("Identidade Funcional (anexo)");
  }
  if ((p.cnh_numero || p.cnh_categoria) && !p.doc_cnh_path) out.push("CNH (anexo)");
  return out;
}
