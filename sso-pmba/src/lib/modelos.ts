// Modelos de certidões/declarações e variáveis dinâmicas
import type { Afastamento, Ferias, Opm, Policial, TipoAfastamento } from "./types";
import { dataExtenso, fmtCPF, fmtData, tempoEntre, tempoServicoExtenso } from "./format";
import { feriasFim } from "./status";

export const VARIAVEIS: { chave: string; descricao: string }[] = [
  { chave: "POSTO_GRAD", descricao: "Posto/Graduação" },
  { chave: "NOME_COMPLETO", descricao: "Nome completo" },
  { chave: "NOME_GUERRA", descricao: "Nome de guerra" },
  { chave: "MATRICULA", descricao: "Matrícula" },
  { chave: "CPF", descricao: "CPF" },
  { chave: "RG", descricao: "RG" },
  { chave: "DATA_NASCIMENTO", descricao: "Data de nascimento" },
  { chave: "DATA_ADMISSAO", descricao: "Data de admissão" },
  { chave: "TEMPO_SERVICO", descricao: "Tempo de serviço (curto)" },
  { chave: "TEMPO_SERVICO_EXTENSO", descricao: "Tempo de serviço por extenso" },
  { chave: "SETOR", descricao: "Setor/Lotação" },
  { chave: "STATUS", descricao: "Situação funcional" },
  { chave: "FERIAS_PERIODOS", descricao: "Períodos de férias registrados" },
  { chave: "LICENCAS_PREMIO", descricao: "Licenças prêmio registradas" },
  { chave: "UNIDADE", descricao: "Nome oficial da unidade" },
  { chave: "SIGLA_UNIDADE", descricao: "Sigla da unidade" },
  { chave: "CPR", descricao: "Comando Regional" },
  { chave: "COMANDANTE_UNIDADE", descricao: "Posto e nome do Comandante" },
  { chave: "CHEFE_P1", descricao: "Posto e nome do Chefe da P1" },
  { chave: "CIDADE", descricao: "Cidade/UF da unidade" },
  { chave: "DATA_ATUAL_EXTENSO", descricao: "Data de hoje por extenso" },
];

export const MODELOS_PADRAO: { codigo: string; titulo: string; corpo: string }[] = [
  {
    codigo: "CTS",
    titulo: "CERTIDÃO DE TEMPO DE SERVIÇO",
    corpo:
      "CERTIFICO, para os devidos fins, que o(a) {{POSTO_GRAD}} {{NOME_COMPLETO}}, matrícula nº {{MATRICULA}}, " +
      "CPF nº {{CPF}}, RG nº {{RG}}, nascido(a) em {{DATA_NASCIMENTO}}, foi admitido(a) nas fileiras da Polícia Militar da Bahia " +
      "em {{DATA_ADMISSAO}}, contando, até a presente data, com {{TEMPO_SERVICO_EXTENSO}} de efetivo serviço.\n\n" +
      "CERTIFICO, ainda, que o(a) referido(a) policial militar encontra-se lotado(a) nesta {{UNIDADE}} ({{SIGLA_UNIDADE}}), " +
      "subordinada ao {{CPR}}, na situação funcional de {{STATUS}}.\n\n" +
      "O referido é verdade e dou fé.",
  },
  {
    codigo: "VINCULO",
    titulo: "DECLARAÇÃO DE VÍNCULO E LOTAÇÃO",
    corpo:
      "DECLARO, para os devidos fins, que o(a) {{POSTO_GRAD}} {{NOME_COMPLETO}}, matrícula nº {{MATRICULA}}, CPF nº {{CPF}}, " +
      "é integrante do efetivo da {{UNIDADE}} ({{SIGLA_UNIDADE}}), com lotação no setor {{SETOR}}, mantendo vínculo ativo " +
      "com a Polícia Militar da Bahia desde {{DATA_ADMISSAO}}.\n\nPor ser expressão da verdade, firmo a presente declaração.",
  },
  {
    codigo: "NADA_CONSTA",
    titulo: "DECLARAÇÃO DE NADA CONSTA",
    corpo:
      "DECLARO, para os devidos fins, que, após consulta aos assentamentos funcionais arquivados na Seção de Pessoal (P1) desta " +
      "{{UNIDADE}}, NADA CONSTA que desabone a conduta do(a) {{POSTO_GRAD}} {{NOME_COMPLETO}}, matrícula nº {{MATRICULA}}, " +
      "CPF nº {{CPF}}, até a presente data.\n\nPor ser expressão da verdade, firmo a presente declaração.",
  },
  {
    codigo: "FERIAS_LP",
    titulo: "CERTIDÃO DE FÉRIAS E LICENÇA PRÊMIO",
    corpo:
      "CERTIFICO, para os devidos fins, que, conforme os assentamentos desta Seção de Pessoal, o(a) {{POSTO_GRAD}} " +
      "{{NOME_COMPLETO}}, matrícula nº {{MATRICULA}}, possui os seguintes registros:\n\n" +
      "Férias: {{FERIAS_PERIODOS}}.\n\nLicença Prêmio: {{LICENCAS_PREMIO}}.\n\nO referido é verdade e dou fé.",
  },
];

export interface DadosVariaveis {
  policial: Policial;
  posto: string;
  setor: string;
  status: string;
  opm: Opm;
  ferias: Ferias[];
  afastamentos: Afastamento[];
  tipos: Map<string, TipoAfastamento>;
}

export function valoresVariaveis(d: DadosVariaveis): Record<string, string> {
  const p = d.policial;
  const fer = d.ferias
    .filter((f) => f.policial_id === p.id && f.data_inicio && f.status !== "Indeferido")
    .sort((a, b) => a.exercicio - b.exercicio)
    .map((f) => `exercício ${f.exercicio}: ${fmtData(f.data_inicio)} a ${fmtData(feriasFim(f))} (${f.dias} dias)`);
  const lp = d.afastamentos
    .filter((a) => a.policial_id === p.id && /pr[eê]mio/i.test(d.tipos.get(a.tipo_id)?.nome ?? ""))
    .map((a) => `${fmtData(a.data_inicio)} a ${fmtData(a.data_fim)}${a.boletim ? ` (${a.boletim})` : ""}`);
  const t = p.data_admissao ? tempoEntre(p.data_admissao) : null;
  return {
    POSTO_GRAD: d.posto,
    NOME_COMPLETO: p.nome_completo,
    NOME_GUERRA: p.nome_guerra ?? "",
    MATRICULA: p.matricula,
    CPF: fmtCPF(p.cpf),
    RG: p.rg ?? "—",
    DATA_NASCIMENTO: fmtData(p.data_nascimento),
    DATA_ADMISSAO: fmtData(p.data_admissao),
    TEMPO_SERVICO: t ? `${t.anos} anos, ${t.meses} meses e ${t.dias} dias` : "—",
    TEMPO_SERVICO_EXTENSO: tempoServicoExtenso(p.data_admissao),
    SETOR: d.setor,
    STATUS: d.status,
    FERIAS_PERIODOS: fer.length ? fer.join("; ") : "não há registros",
    LICENCAS_PREMIO: lp.length ? lp.join("; ") : "não há registros",
    UNIDADE: d.opm.nome_oficial,
    SIGLA_UNIDADE: d.opm.sigla ?? "",
    CPR: d.opm.cpr ?? "",
    COMANDANTE_UNIDADE: [d.opm.comandante_posto, d.opm.comandante_nome].filter(Boolean).join(" "),
    CHEFE_P1: [d.opm.chefe_p1_posto, d.opm.chefe_p1_nome].filter(Boolean).join(" "),
    CIDADE: d.opm.cidade_uf ?? "",
    DATA_ATUAL_EXTENSO: dataExtenso(),
  };
}

export function aplicarVariaveis(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, (m, k) => (k in valores ? valores[k] : m));
}
