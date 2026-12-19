/** desenvolvedor = acesso total, oculto • admin = Administrador • chefe = Chefe da Seção • auxiliar = Auxiliar • pm = policial (portal) */
export type Perfil = "desenvolvedor" | "admin" | "comandante" | "subcomandante" | "chefe" | "auxiliar" | "pm";

export interface Opm {
  id: string;
  sistema_nome: string;
  sistema_sigla: string;
  instituicao: string;
  cpr: string | null;
  nome_oficial: string;
  sigla: string | null;
  endereco: string | null;
  cidade_uf: string | null;
  telefone: string | null;
  email: string | null;
  logo_url: string | null;
  brasao_url: string | null;
  comandante_nome: string | null;
  comandante_posto: string | null;
  subcomandante_nome?: string | null;
  subcomandante_posto?: string | null;
  chefe_p1_nome: string | null;
  chefe_p1_posto: string | null;
  cet_percentuais: number[];
  portal_token: string;
  /** Unidade superior (grande comando) e tipo na árvore de unidades. Só o Desenvolvedor move uma unidade. */
  parent_id?: string | null;
  tipo?: "comando" | "unidade" | "subunidade";
  portal_ativo: boolean;
  tv_token: string;
  tv_ativo: boolean;
  rodape_texto: string | null;
}

export interface PostoGrad {
  id: string;
  opm_id?: string;
  sigla: string;
  descricao: string | null;
  peso: number;
  ativo: boolean;
  /** Vínculo civil (Funcionário Civil): dispensa dados exclusivos de militar. */
  civil?: boolean;
}

export interface Setor {
  id: string;
  opm_id?: string;
  nome: string;
  ativo: boolean;
}

export interface TipoAfastamento {
  id: string;
  opm_id?: string;
  nome: string;
  status_resultante: string;
  cor: string;
  sistema: boolean;
}

export type CnhCategoria = "A" | "B" | "AB" | "C" | "D" | "E" | "AC" | "AD" | "AE";
export type SituacaoCadastro = "aprovado" | "aguardando_conferencia";

export interface Policial {
  id: string;
  opm_id?: string;
  foto_url: string | null;
  posto_id: string | null;
  /** Cargo ou função (usado sobretudo para funcionário civil). */
  cargo_funcao: string | null;
  nome_completo: string;
  nome_guerra: string | null;
  matricula: string;
  cpf: string;
  rg: string | null;
  data_nascimento: string | null;
  data_admissao: string | null;
  tipo_sanguineo: string | null;
  telefone: string | null;
  email: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  status_funcional: string;
  setor_id: string | null;
  cnh_numero: string | null;
  cnh_categoria: CnhCategoria | null;
  cnh_validade: string | null;
  taf_validade: string | null;
  recebe_cet: boolean;
  cet_percentual: number | null;
  cet_portaria: string | null;
  cet_viatura: string | null;
  recebe_substituicao: boolean;
  subst_cargo: string | null;
  subst_posto_id: string | null;
  subst_titular_id: string | null;
  subst_titular_nome: string | null;
  subst_inicio: string | null;
  subst_fim: string | null;
  subst_portaria: string | null;
  situacao_cadastro: SituacaoCadastro;
  origem: "rh" | "portal" | "importacao";
  observacoes: string | null;
  /** Dados do Mapa de Efetivo mensal e da ficha de inscrição em cursos */
  sexo?: "M" | "F" | null;
  quadro?: string | null;
  condicao_saude?: CondicaoSaude | null;
  escala?: Escala | null;
  transferencia?: "Regularizada" | "Pendente" | null;
  comportamento?: Comportamento | null;
  plano_saude?: string | null;
  plano_saude_numero?: string | null;
  doc_identidade_path?: string | null;
  doc_cnh_path?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type CondicaoSaude = "Apto" | "Restrição operacional" | "Inapto";
export type Escala = "Administrativa" | "Operacional" | "Apoio operacional" | "Afastado";
export type Comportamento = "Excepcional" | "Ótimo" | "Bom" | "Insuficiente" | "Mau";
export const QUADROS = ["QOPM", "QOAPM", "QOEPM", "QETAPM", "QPPM", "QPMP-0", "QPEPM"] as const;
export const CONDICOES: CondicaoSaude[] = ["Apto", "Restrição operacional", "Inapto"];
export const ESCALAS: Escala[] = ["Administrativa", "Operacional", "Apoio operacional", "Afastado"];
export const COMPORTAMENTOS: Comportamento[] = ["Excepcional", "Ótimo", "Bom", "Insuficiente", "Mau"];

/** Inscrição de policial em curso (ficha Anexo IV + certidão do Comandante) */
export interface InscricaoCurso {
  id: string;
  opm_id?: string;
  policial_id: string;
  curso: string;
  edital: string | null;
  edital_item: string | null;
  data: string;
  respostas: Record<string, unknown>;
  numero_formulario: string | null;
  numero_certidao: string | null;
  created_at?: string;
  updated_at?: string;
}

export type FeriasStatus = "Aguardando Análise" | "Programado" | "Em Férias" | "Concluído" | "Indeferido";
export type Parcelamento = "30" | "15+15" | "10+20" | "20+10" | "10+10+10";

export interface OpcaoFerias {
  mes: number; // 1..12
  inicio?: string | null; // data sugerida (opcional)
}

export interface Ferias {
  id: string;
  opm_id?: string;
  policial_id: string;
  exercicio: number;
  parcelamento: Parcelamento;
  opcoes: OpcaoFerias[];
  opcao_escolhida: number | null; // 1..3 ou 0 = alternativa
  data_inicio: string | null;
  dias: number | null;
  data_fim?: string | null; // calculada no banco
  justificativa: string | null;
  boletim: string | null;
  status: FeriasStatus;
  created_at?: string;
}

export interface Afastamento {
  id: string;
  opm_id?: string;
  policial_id: string;
  tipo_id: string;
  data_inicio: string;
  data_fim: string;
  data_retorno?: string; // calculada no banco
  boletim: string | null;
  observacoes: string | null;
  created_at?: string;
}

export interface EntregaLote {
  id: string;
  opm_id?: string;
  titulo: string;
  item_descricao: string;
  quantidade: number;
  data_entrega: string;
  status: "Aberto" | "Encerrado";
  created_at?: string;
}

export interface Carimbo {
  posto: string | null;
  nome: string;
  nome_guerra?: string | null;
  matricula: string;
  data_hora: string;
  hash: string;
  canal: "presencial" | "link";
}

export interface EntregaItem {
  id: string;
  opm_id?: string;
  lote_id: string;
  policial_id: string;
  assinado_em: string | null;
  hash: string | null;
  carimbo: Carimbo | null;
  canal: "presencial" | "link" | null;
}

export interface ModeloDocumento {
  id: string;
  opm_id?: string;
  codigo: string;
  titulo: string;
  corpo: string;
  arquivo_path?: string | null;   // modelo Word (.docx) anexado
}

export interface DocumentoEmitido {
  id: string;
  numero_controle: string;
  tipo: string;
  titulo: string;
  formato: "pdf" | "xlsx" | "docx";
  policial_id: string | null;
  emitido_em: string;
  arquivo_path?: string | null;
  arquivo_nome?: string | null;
  tamanho_bytes?: number | null;
}

export type CategoriaPM = "oficial" | "praca";

export interface CandidatoEleicao {
  policial_id: string;
  posto?: string | null;
  nome?: string;
  nome_guerra?: string | null;
  matricula?: string;
  motivo?: string | null;
}

export interface Eleicao {
  id: string;
  opm_id?: string;
  periodo: "mes" | "ano";
  mes: number | null;
  ano: number;
  categoria: CategoriaPM;
  modo: "votacao" | "designacao";
  status: "aberta" | "encerrada";
  token: string;
  candidatos: CandidatoEleicao[];
  resultado: { policial_id: string; votos: number }[] | null;
  fecha_em: string | null;
  vencedor_id: string | null;
  vencedor_nome: string | null;
  vencedor_posto: string | null;
  vencedor_matricula: string | null;
  votos_vencedor: number | null;
  total_votos: number;
  justificativa: string | null;
  created_at?: string;
  encerrada_em: string | null;
}

export interface Elogio {
  id: string;
  opm_id?: string;
  tipo: "individual" | "coletivo";
  natureza: string;
  policiais: string[];
  nomes: string | null;
  motivo: string;
  data: string;
  modelo_codigo: string | null;
  numeros: string | null;
  created_at?: string;
}

export interface EleicaoPublica {
  opm: { sistema_sigla: string; nome_oficial: string; sigla: string | null; cpr: string | null; logo_url: string | null; instituicao: string | null };
  eleicao: { periodo: "mes" | "ano"; mes: number | null; ano: number; categoria: CategoriaPM; fecha_em: string | null; aberta: boolean };
  candidatos: { policial_id: string; posto: string | null; nome: string; nome_guerra: string | null; motivo: string | null; foto: string | null }[];
  vencedor: { posto: string | null; nome: string } | null;
}

export interface Apuracao { total: number; eleitores: number; votos: Record<string, number> }
export interface ResultadoEncerramento { empate: boolean; sem_votos: boolean; mais_votados: string[]; total: number }

export interface Sessao {
  userId: string;
  email: string;
  nome: string | null;
  /** Unidade em que está trabalhando agora (Administrador pode trocar para uma subordinada) */
  opmId: string | null;
  /** Unidade de lotação do usuário */
  lotacaoId: string | null;
  perfil: Perfil | null;
  ativo: boolean;
  /** Senha provisória: obriga a criar senha própria antes de usar o sistema */
  trocarSenha?: boolean;
}

export interface Usuario {
  id: string;
  opm_id?: string;
  nome: string | null;
  email: string | null;
  perfil: Perfil;
  ativo: boolean;
  trocar_senha?: boolean;
  created_at?: string;
}

export interface Convite {
  id: string;
  opm_id?: string;
  email: string;
  nome: string | null;
  perfil: Exclude<Perfil, "pm" | "admin" | "desenvolvedor">;
  created_at?: string;
}

/** Resumo público (somente leitura) exibido no Modo TV / TV corporativa */
export interface TvPainel {
  opm: Pick<Opm, "sistema_sigla" | "sistema_nome" | "nome_oficial" | "sigla" | "cpr" | "instituicao" | "logo_url" | "brasao_url">;
  gerado_em: string;
  hoje: string;
  status: Record<string, number>;
  postos: { sigla: string | null; total: number; prontos: number }[];
  setores: { nome: string; total: number; prontos: number }[];
  aniversariantes: { posto: string | null; nome: string; dia: number }[];
  ferias: { posto: string | null; nome: string; inicio: string; fim: string; em_gozo: boolean }[];
  retornos: { posto: string | null; nome: string; data: string }[];
}

export interface Tabelas {
  postos_graduacoes: PostoGrad;
  setores: Setor;
  tipos_afastamento: TipoAfastamento;
  policiais: Policial;
  ferias: Ferias;
  afastamentos: Afastamento;
  entregas_lotes: EntregaLote;
  entregas_itens: EntregaItem;
  modelos_documentos: ModeloDocumento;
  documentos_emitidos: DocumentoEmitido;
  eleicoes: Eleicao;
  elogios: Elogio;
  inscricoes_cursos: InscricaoCurso;
}
export type TableName = keyof Tabelas;

export interface PortalInfo {
  opm: Pick<Opm, "id" | "sistema_sigla" | "sistema_nome" | "nome_oficial" | "sigla" | "cpr" | "logo_url" | "brasao_url" | "instituicao">;
  postos: Pick<PostoGrad, "id" | "sigla" | "peso" | "civil">[];
  setores: Pick<Setor, "id" | "nome">[];
}

export interface PortalEntrega {
  id: string;
  titulo: string;
  item_descricao: string;
  quantidade: number;
  assinado_em: string | null;
  hash: string | null;
}

export interface PortalAcesso {
  policial: Policial;
  tem_pin: boolean;
  ferias: Ferias[];
  entregas: PortalEntrega[];
}

export type ResultadoAssinatura = Carimbo | { erro: string };

/** Nó da árvore de unidades (grande comando → unidades → subunidades) */
export interface UnidadeArvore {
  id: string;
  nome_oficial: string;
  sigla: string | null;
  tipo: "comando" | "unidade" | "subunidade";
  parent_id: string | null;
  cidade_uf: string | null;
}

/** Configuração geral do sistema (uma só linha), definida pelo Desenvolvedor */
export interface SistemaConfig {
  icone_192: string | null;
  icone_512: string | null;
  icone_maskable: string | null;
  icone_apple: string | null;
  atualizado_em?: string;
}
