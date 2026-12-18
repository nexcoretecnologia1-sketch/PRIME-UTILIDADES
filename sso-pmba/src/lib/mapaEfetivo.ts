// Mapa de Efetivo mensal — planilha no molde enviado ao CPR/Comando (colunas A–N + listas de referência)
import * as XLSX from "xlsx";
import type { Policial, PostoGrad } from "./types";
import { chavePosto } from "./hierarquia";

export const CABECALHO_MAPA = ["UOE", "LOCAL", "GH", "NOME COMPLETO", "MATRÍCULA", "DT NASC", "SEXO", "QUADRO", "CONDIÇÃO",
  "SITUAÇÃO", "ESCALA", "TRANSFERÊNCIA", "DT PRAÇA", "Coluna1"] as const;

const LARGURAS = [7.17, 7.17, 9.67, 40.67, 11.83, 11.33, 7.83, 6.17, 14.67, 11.67, 13, 13, 10.33, 9];

const GH_MOLDE: Record<string, string> = {
  CEL: "Cel PM", TENCEL: "Ten Cel PM", MAJ: "Maj PM", CAP: "Cap PM", "1TEN": "1º Ten PM", TEN: "1º Ten PM", "2TEN": "2º Ten PM",
  ALOF: "Al Of PM", ASP: "Asp PM", ST: "Subten PM", STRR: "Subten PM RR", "1SGT": "1º Sgt PM", SGTRR: "1º Sgt PM RR", "1SGTRR": "1º Sgt PM RR",
  "2SGT": "2º Sgt PM", "3SGT": "3º Sgt PM", ALSGT: "Al Sgt PM", CB: "Cb PM", ALCB: "Al Cb PM", SD1CL: "Sd 1ª Cl PM", SD: "Sd 1ª Cl PM", ALSD: "Al Sd PM",
};

/** Converte a sigla do sistema (ex.: "ST PM") na grafia do mapa (ex.: "Subten PM"); acrescenta RR quando na reserva. */
export function ghMolde(posto: PostoGrad | undefined, reserva: boolean): string {
  if (!posto) return "";
  let gh = GH_MOLDE[chavePosto(posto.sigla)];
  if (!gh) {
    gh = posto.sigla.toLowerCase().replace(/(^|\s)(\S)/g, (_m, a: string, b: string) => a + b.toUpperCase()).replace(/\bPm\b/g, "PM");
  }
  if (reserva && !/\bRR\b/.test(gh)) gh += " RR";
  return gh;
}

/** Situação do mapa a partir do status do Pecúlio na data de referência */
export function situacaoMolde(status: string): string {
  const s = status.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (s === "ativo") return "Ordinário";
  if (s.includes("ferias")) return "Férias";
  if (s.includes("medica") || s.includes("jms") || s.includes("saude")) return "JMS";
  if (s.startsWith("licenca")) return "Licença";
  if (s.includes("curso") || s.includes("estagio")) return "Curso";
  if (s.includes("disposicao") || s.includes("cedido")) return "Cedido";
  if (s.includes("agregado")) return "Agregado";
  if (s.includes("recebido")) return "Recebido";
  return "Outros";
}

export interface LinhaMapa {
  policialId: string;
  uoe: string;
  local: string;
  gh: string;
  nome: string;
  matricula: string;
  nascimento: string | null;
  sexo: string;
  quadro: string;
  condicao: string;
  situacao: string;
  escala: string;
  transferencia: string;
  praca: string | null;
  pendencias: string[];
}

export function linhaMapa(p: Policial, posto: PostoGrad | undefined, status: string, uoe: string, local: string): LinhaMapa {
  const reserva = status === "Reserva Remunerada" || p.status_funcional === "Reserva Remunerada";
  const situacao = situacaoMolde(status === "Reserva Remunerada" ? "Ativo" : status);
  const oficial = (posto?.peso ?? 999) < 70;
  const afastado = ["JMS", "Licença", "Curso", "Cedido"].includes(situacao);
  const pendencias: string[] = [];
  if (!p.sexo) pendencias.push("sexo");
  if (!p.data_nascimento) pendencias.push("data de nascimento");
  if (!p.data_admissao) pendencias.push("data de praça");
  if (!p.escala && !afastado) pendencias.push("escala");
  if (!local) pendencias.push("local");
  return {
    policialId: p.id, uoe, local, gh: ghMolde(posto, reserva), nome: p.nome_completo, matricula: p.matricula,
    nascimento: p.data_nascimento, sexo: p.sexo ?? "", quadro: p.quadro || (oficial ? "QOPM" : "QPPM"),
    condicao: p.condicao_saude || "Apto", situacao, escala: p.escala || (afastado ? "Afastado" : ""),
    transferencia: p.transferencia || "Regularizada", praca: p.data_admissao, pendencias,
  };
}

function data(iso: string | null): Date | string {
  if (!iso) return "";
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

/** Planilha no molde: cabeçalho A–N, uma linha por policial e, abaixo, as listas de referência (colunas U–AD) */
export function planilhaMapa(linhas: LinhaMapa[], uoe: string, locais: string[], nomeAba: string, tipo: "xlsx" | "xls" = "xlsx"): Blob {
  const aoa: (string | number | Date)[][] = [[...CABECALHO_MAPA]];
  for (const l of linhas) {
    const mat = /^\d+$/.test(l.matricula) ? Number(l.matricula) : l.matricula;
    aoa.push([l.uoe, l.local, l.gh, l.nome, mat, data(l.nascimento), l.sexo, l.quadro, l.condicao, l.situacao, l.escala, l.transferencia, data(l.praca), ""]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true, UTC: true } as XLSX.AOA2SheetOpts);
  // formato de data dd/mm/aaaa
  for (let r = 1; r < aoa.length; r++) {
    for (const c of [5, 12]) {
      const cel = ws[XLSX.utils.encode_cell({ r, c })];
      if (cel && cel.t === "d") cel.z = "dd/mm/yyyy";
    }
  }
  // listas de referência (mesma posição relativa do molde: 3 linhas após o efetivo)
  const ref: [number, string, string[]][] = [
    [20, "OPM", [uoe]],
    [21, "LOCAL", locais],
    [22, "GH", ["Cel PM", "Ten Cel PM", "Maj PM", "Cap PM", "1º Ten PM", "Al Of PM", "Asp PM", "Subten PM", "Subten PM RR", "1º Sgt PM",
      "1º Sgt PM RR", "Al Sgt PM", "Cb PM", "Al Cb PM", "Sd 1ª Cl PM"]],
    [23, "SEXO", ["F", "M"]],
    [24, "CONDIÇÃO", ["Apto", "Restrição operacional", "Inapto"]],
    [25, "ESCALA", ["Administrativa", "Afastado", "Apoio operacional", "Operacional"]],
    [26, "SITUAÇÃO", ["Ordinário", "Agregado", "Cedido", "Curso", "Férias", "JMS", "Licença", "Recebido", "Outros"]],
    [27, "TRANSFERÊNCIA", ["Regularizada", "Pendente"]],
    [29, "QUADRO", ["QOPM", "QOAPM", "QETAPM", "QPPM"]],
  ];
  const ini = aoa.length + 2;
  for (const [col, titulo, itens] of ref) {
    [titulo, ...itens].forEach((v, i) => { ws[XLSX.utils.encode_cell({ r: ini + i, c: col })] = { t: "s", v }; });
  }
  const maxLin = ini + Math.max(...ref.map((x) => x[2].length));
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(maxLin, aoa.length - 1), c: 29 } });
  ws["!cols"] = LARGURAS.map((wch) => ({ wch }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(aoa.length - 1, 1), c: 13 } }) };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, nomeAba.replace(/[\\/?*[\]:]/g, "-").slice(0, 31) || "Mapa");
  const buf = XLSX.write(wb, { bookType: tipo === "xls" ? "biff8" : "xlsx", type: "array", cellDates: false });
  return new Blob([buf], { type: tipo === "xls" ? "application/vnd.ms-excel" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
