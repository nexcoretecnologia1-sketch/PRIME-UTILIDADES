// Dados FICTÍCIOS para o modo demonstração (nenhum dado real).
import type { Afastamento, Convite, EntregaItem, EntregaLote, Ferias, ModeloDocumento, Opm, Policial, PostoGrad, Setor, TipoAfastamento, Usuario } from "./types";
import { POSTOS_PADRAO } from "./hierarquia";
import { MODELOS_PADRAO } from "./modelos";
import { addDias, hojeISO, uid } from "./format";
import { SISTEMA_NOME_PADRAO, SISTEMA_SIGLA_PADRAO } from "./marca";

export interface DemoDB {
  opm: Opm;
  postos_graduacoes: PostoGrad[];
  setores: Setor[];
  tipos_afastamento: TipoAfastamento[];
  policiais: Policial[];
  ferias: Ferias[];
  afastamentos: Afastamento[];
  entregas_lotes: EntregaLote[];
  entregas_itens: EntregaItem[];
  modelos_documentos: ModeloDocumento[];
  documentos_emitidos: import("./types").DocumentoEmitido[];
  pins: Record<string, { hash: string; salt: string; tentativas: number; bloqueado_ate: string | null }>;
  usuarios: Usuario[];
  convites: Convite[];
  numeracao: Record<string, number>;
  eleicoes: import("./types").Eleicao[];
  eleicao_votos: { eleicao_id: string; eleitor_id: string; candidato_id: string; votado_em: string }[];
  elogios: import("./types").Elogio[];
  inscricoes_cursos: import("./types").InscricaoCurso[];
}

const NOMES = ["CARLOS", "ANA", "JOSÉ", "MARIA", "PAULO", "JULIANA", "RAFAEL", "FERNANDA", "MARCOS", "PATRÍCIA",
  "RODRIGO", "LUCIANA", "ANDERSON", "CAMILA", "EDUARDO", "TATIANE", "GILSON", "VANESSA", "ROBERTO", "ALINE",
  "SÉRGIO", "DANIELA", "WAGNER", "PRISCILA", "LEANDRO", "MÁRCIA", "EVERTON", "SIMONE"];
const SOBRENOMES = ["SANTOS", "OLIVEIRA", "SOUZA", "LIMA", "PEREIRA", "CARVALHO", "ALMEIDA", "RIBEIRO", "BARBOSA",
  "ROCHA", "DIAS", "MOREIRA", "NASCIMENTO", "ARAÚJO", "CONCEIÇÃO", "BISPO", "PASSOS", "CERQUEIRA", "MATOS", "TELES"];

function cpfFicticio(i: number): string {
  const base = String(100000000 + i * 7919).slice(0, 9).split("").map(Number);
  const dv = (arr: number[]) => {
    const s = arr.reduce((acc, n, idx) => acc + n * (arr.length + 1 - idx), 0);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = dv(base);
  const d2 = dv([...base, d1]);
  return [...base, d1, d2].join("");
}

/** Foto fictícia (iniciais sobre fundo da paleta) para a demonstração. */
function avatarDemo(nome: string, i: number): string {
  const cores = ["#4A463C", "#5D5953", "#7D7364", "#90816A"];
  const ini = nome.split(" ").map((x) => x[0]).join("").slice(0, 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="${cores[i % 4]}"/>` +
    `<circle cx="150" cy="150" r="70" fill="#E9E4DB" opacity=".35"/><rect x="60" y="240" width="180" height="200" rx="90" fill="#E9E4DB" opacity=".35"/>` +
    `<text x="150" y="172" font-family="Arial" font-size="64" font-weight="700" fill="#fff" text-anchor="middle">${ini}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function criarDemo(): DemoDB {
  const opmId = uid();
  const opm: Opm = {
    id: opmId,
    sistema_nome: SISTEMA_NOME_PADRAO,
    sistema_sigla: SISTEMA_SIGLA_PADRAO,
    instituicao: "POLÍCIA MILITAR DA BAHIA",
    cpr: "Comando de Policiamento Regional (exemplo)",
    nome_oficial: "99ª Companhia Independente de Polícia Militar",
    sigla: "99ª CIPM",
    endereco: "Rua Exemplo, s/n — Centro",
    cidade_uf: "Cidade Exemplo/BA",
    telefone: "(71) 0000-0000",
    email: "p1.unidade@exemplo.ba.gov.br",
    logo_url: null,
    brasao_url: null,
    comandante_nome: "NOME DO COMANDANTE",
    comandante_posto: "MAJ PM",
    subcomandante_nome: "NOME DO SUBCOMANDANTE",
    subcomandante_posto: "CAP PM",
    chefe_p1_nome: "NOME DO CHEFE DA P1",
    chefe_p1_posto: "1º TEN PM",
    cet_percentuais: [10, 15, 20, 25, 30],
    portal_token: "demo",
    portal_ativo: true,
    tv_token: "demo-tv",
    tv_ativo: true,
    rodape_texto: "Documento gerado eletronicamente pelo GPE — dados fictícios de demonstração.",
  };
  const postos: PostoGrad[] = POSTOS_PADRAO.map((p) => ({ ...p, id: uid(), opm_id: opmId }));
  const P = (sigla: string) => postos.find((p) => p.sigla === sigla)!.id;
  const setores: Setor[] = ["Sede", "P1", "P3", "P4", "SPO", "1º Pelotão", "2º Pelotão", "Companhia Destacada", "Guarnição/VTR"]
    .map((nome) => ({ id: uid(), opm_id: opmId, nome, ativo: true }));
  const S = (n: string) => setores.find((s) => s.nome === n)!.id;
  const tipos: TipoAfastamento[] = [
    { id: uid(), opm_id: opmId, nome: "Licença Médica", status_resultante: "Licença Médica", cor: "#B45309", sistema: true },
    { id: uid(), opm_id: opmId, nome: "Licença Prêmio", status_resultante: "Licença Prêmio", cor: "#7D7364", sistema: true },
    { id: uid(), opm_id: opmId, nome: "Curso / Estágio", status_resultante: "Curso", cor: "#4A6A8A", sistema: true },
    { id: uid(), opm_id: opmId, nome: "Dispensa Recompensa", status_resultante: "Dispensado", cor: "#5D5953", sistema: false },
  ];

  const distrib: [string, number][] = [
    ["MAJ PM", 1], ["CAP PM", 1], ["1º TEN PM", 2], ["ST PM", 1], ["1º SGT PM", 3], ["CB PM", 6], ["SD 1ª CL PM", 10], ["AL SD PM", 2], ["FUNC CIVIL", 3],
  ];
  const CARGOS_CIVIS = ["Auxiliar Administrativo", "Assistente Social", "Técnico em Informática"];
  const setorCiclo = ["Sede", "P1", "P3", "P4", "SPO", "1º Pelotão", "2º Pelotão", "Companhia Destacada", "Guarnição/VTR"];
  const cats = ["AB", "B", "D", "AD", "E", "B"] as const;
  const policiais: Policial[] = [];
  let i = 0;
  const hoje = new Date();
  for (const [sigla, qtd] of distrib) {
    for (let k = 0; k < qtd; k++, i++) {
      const nome = NOMES[i % NOMES.length];
      const s1 = SOBRENOMES[(i * 3) % SOBRENOMES.length], s2 = SOBRENOMES[(i * 7 + 5) % SOBRENOMES.length];
      const anoAdm = sigla.startsWith("AL") ? 2026 : 1996 + ((i * 5) % 26);
      const civil = sigla === "FUNC CIVIL";
      const motorista = !civil && (i % 3 === 1 || sigla === "SD 1ª CL PM" && k < 4);
      const cnhVal = new Date(hoje.getFullYear() + ((i % 5) - 1), (i * 2) % 12, 10 + (i % 15));
      policiais.push({
        id: uid(), opm_id: opmId, foto_url: i % 9 === 4 ? null : avatarDemo(i % 2 ? s1 : nome, i), posto_id: P(sigla),
        cargo_funcao: civil ? CARGOS_CIVIS[k % CARGOS_CIVIS.length] : null,
        nome_completo: `${nome} ${s1} ${s2}`, nome_guerra: civil ? null : i % 2 ? s1 : nome,
        matricula: String(304000000 + i * 13731), cpf: cpfFicticio(i), rg: String(10000000 + i * 911) + "-0",
        data_nascimento: `${anoAdm - 22 - (i % 6)}-${String((i % 12) + 1).padStart(2, "0")}-${String((i * 3) % 27 + 1).padStart(2, "0")}`,
        data_admissao: `${anoAdm}-${String(((i * 5) % 12) + 1).padStart(2, "0")}-${String((i % 20) + 1).padStart(2, "0")}`,
        tipo_sanguineo: ["O+", "A+", "B+", "AB+", "O-", "A-"][i % 6], telefone: `(71) 9${String(80000000 + i * 4321).slice(0, 4)}-${String(1000 + i * 37).slice(0, 4)}`,
        email: null, cep: "40000-000", logradouro: "Rua Fictícia", numero: String(10 + i), complemento: null, bairro: "Centro",
        cidade: "Cidade Exemplo", uf: "BA", status_funcional: "Ativo", setor_id: S(setorCiclo[i % setorCiclo.length]),
        cnh_numero: !civil && (motorista || i % 2) ? String(5000000000 + i * 98765) : null,
        cnh_categoria: !civil && (motorista || i % 2) ? cats[i % cats.length] : null,
        cnh_validade: !civil && (motorista || i % 2) ? cnhVal.toISOString().slice(0, 10) : null,
        taf_validade: civil ? null : addDias(hojeISO(), ((i * 37) % 300) - 40),
        recebe_cet: motorista, cet_percentual: motorista ? [10, 15, 20, 25, 30][i % 5] : null,
        cet_portaria: motorista ? `Portaria nº ${100 + i}/2026 — BIO nº ${20 + i}` : null,
        cet_viatura: motorista ? `VTR 9.${String(9100 + i)}` : null,
        recebe_substituicao: false, subst_cargo: null, subst_posto_id: null, subst_titular_id: null, subst_titular_nome: null,
        subst_inicio: null, subst_fim: null, subst_portaria: null,
        situacao_cadastro: i === 20 || i === 24 ? "aguardando_conferencia" : "aprovado",
        origem: i === 20 || i === 24 ? "portal" : "rh", observacoes: null,
      });
    }
  }
  // Substituições: 1º TEN substitui CAP; ST substitui chefe P1
  const cap = policiais.find((p) => p.posto_id === P("CAP PM"))!;
  const ten = policiais.find((p) => p.posto_id === P("1º TEN PM"))!;
  Object.assign(ten, { recebe_substituicao: true, subst_cargo: "Subcomandante da Unidade", subst_posto_id: P("CAP PM"),
    subst_titular_id: cap.id, subst_inicio: addDias(hojeISO(), -10), subst_fim: addDias(hojeISO(), 20),
    subst_portaria: "BIO nº 45/2026" });
  const st = policiais.find((p) => p.posto_id === P("ST PM"))!;
  Object.assign(st, { recebe_substituicao: true, subst_cargo: "Chefe da P1", subst_posto_id: P("1º TEN PM"),
    subst_titular_nome: "Titular em curso", subst_inicio: addDias(hojeISO(), -30), subst_fim: addDias(hojeISO(), 30),
    subst_portaria: "BIO nº 51/2026" });

  const ano = hoje.getFullYear() + 1;
  const ferias: Ferias[] = policiais.slice(0, 18).map((p, k) => {
    const m1 = (k % 12) + 1, m2 = ((k + 4) % 12) + 1, m3 = ((k + 7) % 12) + 1;
    const programado = k % 3 === 0;
    return {
      id: uid(), opm_id: opmId, policial_id: p.id, exercicio: ano, parcelamento: k % 4 === 0 ? "15+15" : "30",
      opcoes: [{ mes: m1 }, { mes: m2 }, { mes: m3 }],
      opcao_escolhida: programado ? 1 : null,
      data_inicio: programado ? `${ano}-${String(m1).padStart(2, "0")}-01` : null,
      dias: programado ? (k % 4 === 0 ? 15 : 30) : null,
      justificativa: null, boletim: programado ? `BIO nº ${k + 2}/${ano}` : null,
      status: programado ? "Programado" : "Aguardando Análise",
    };
  });
  // Um PM em férias agora
  ferias.push({
    id: uid(), opm_id: opmId, policial_id: policiais[19].id, exercicio: hoje.getFullYear(), parcelamento: "30",
    opcoes: [{ mes: hoje.getMonth() + 1 }, { mes: 1 }, { mes: 2 }], opcao_escolhida: 1,
    data_inicio: addDias(hojeISO(), -5), dias: 30, justificativa: null, boletim: "BIO nº 88/2026", status: "Programado",
  });

  const afastamentos: Afastamento[] = [
    { id: uid(), opm_id: opmId, policial_id: policiais[9].id, tipo_id: tipos[0].id, data_inicio: addDias(hojeISO(), -12),
      data_fim: addDias(hojeISO(), 2), boletim: "BIO nº 90/2026", observacoes: "Atestado de 15 dias" },
    { id: uid(), opm_id: opmId, policial_id: policiais[5].id, tipo_id: tipos[1].id, data_inicio: addDias(hojeISO(), -40),
      data_fim: addDias(hojeISO(), 50), boletim: "BGO nº 210/2026", observacoes: null },
    { id: uid(), opm_id: opmId, policial_id: policiais[13].id, tipo_id: tipos[2].id, data_inicio: addDias(hojeISO(), -3),
      data_fim: addDias(hojeISO(), 25), boletim: "BIO nº 92/2026", observacoes: "Curso de Operações" },
  ];

  const lote: EntregaLote = { id: uid(), opm_id: opmId, titulo: "Festa de Aniversário da Unidade",
    item_descricao: "Copo térmico personalizado (1 unidade)", quantidade: 1, data_entrega: hojeISO(), status: "Aberto" };
  const itens: EntregaItem[] = policiais.slice(0, 12).map((p) => ({ id: uid(), opm_id: opmId, lote_id: lote.id, policial_id: p.id,
    assinado_em: null, hash: null, carimbo: null, canal: null }));

  return {
    opm, postos_graduacoes: postos, setores, tipos_afastamento: tipos, policiais, ferias, afastamentos,
    entregas_lotes: [lote], entregas_itens: itens,
    modelos_documentos: MODELOS_PADRAO.map((m) => ({ ...m, id: uid(), opm_id: opmId })),
    documentos_emitidos: [], pins: {}, numeracao: {},
    usuarios: usuariosDemo(opmId), convites: [],
    eleicoes: [], eleicao_votos: [], elogios: [], inscricoes_cursos: [],
  };
}

/** Usuários fictícios: um de cada perfil, para testar as permissões na demonstração. */
export function usuariosDemo(opmId: string): Usuario[] {
  return [
    { id: "demo-admin", opm_id: opmId, nome: "ADMINISTRADOR (DEMO)", email: "admin@demo", perfil: "admin", ativo: true },
    { id: "demo-cmt", opm_id: opmId, nome: "COMANDANTE (DEMO)", email: "comandante@demo", perfil: "comandante", ativo: true },
    { id: "demo-scmt", opm_id: opmId, nome: "SUBCOMANDANTE (DEMO)", email: "subcomandante@demo", perfil: "subcomandante", ativo: true },
    { id: "demo-chefe", opm_id: opmId, nome: "CHEFE DA P1 (DEMO)", email: "chefe@demo", perfil: "chefe", ativo: true },
    { id: "demo-aux", opm_id: opmId, nome: "AUXILIAR DA P1 (DEMO)", email: "auxiliar@demo", perfil: "auxiliar", ativo: true },
  ];
}
