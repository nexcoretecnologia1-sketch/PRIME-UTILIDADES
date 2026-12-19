// Camada de dados: Supabase (produção) ou navegador (modo demonstração).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  Apuracao, Carimbo, Convite, DocumentoEmitido, Eleicao, EleicaoPublica, EntregaItem, Opm, Perfil, Policial, PortalAcesso, PortalInfo,
  ResultadoAssinatura, ResultadoEncerramento, Sessao, SistemaConfig, TableName, Tabelas, TvPainel, UnidadeArvore, Usuario,
} from "./types";
import { idbGravar, idbLer } from "./idb";
import { criarDemo, usuariosDemo, type DemoDB } from "./demoSeed";
import { addDias, hojeISO, soDigitos, uid } from "./format";
import { lerArquivo, type IconesSistema } from "./imagem";
import { feriasFim, statusEfetivo, statusFerias } from "./status";
import { LIMITE, NOME_PERFIL, UNICOS, pode, podeGerir, type PerfilEquipe } from "./permissoes";

/** Dados para criar um usuário da equipe (o Desenvolvedor nunca é criado pela tela) */
export type NovoUsuario = { email: string; nome: string | null; perfil: Exclude<Perfil, "pm" | "desenvolvedor"> };

export interface Backend {
  modo: "supabase" | "demo";
  sessao(): Promise<Sessao | null>;
  entrar(email: string, senha: string): Promise<void>;
  sair(): Promise<void>;
  opm(): Promise<Opm>;
  salvarOpm(patch: Partial<Opm>): Promise<Opm>;
  listar<T extends TableName>(t: T): Promise<Tabelas[T][]>;
  /** Leitura consolidada (grande comando): só policiais, férias, afastamentos, postos, setores e tipos de afastamento */
  listarDe<T extends TableName>(t: T, opmIds: string[]): Promise<Tabelas[T][]>;
  salvar<T extends TableName>(t: T, row: Partial<Tabelas[T]>): Promise<Tabelas[T]>;
  salvarVarios<T extends TableName>(t: T, rows: Partial<Tabelas[T]>[]): Promise<void>;
  excluir(t: TableName, id: string): Promise<void>;
  enviarInstitucional(arquivo: Blob, nome: string): Promise<string>;
  enviarFoto(arquivo: Blob, policialId: string): Promise<string>;
  urlsFotos(caminhos: string[]): Promise<Record<string, string>>;
  registrarDocumento(tipo: string, titulo: string, formato: string, policialId?: string | null): Promise<string>;
  assinarRecebimento(itemId: string, pin: string): Promise<ResultadoAssinatura>;
  redefinirPin(policialId: string, pin: string): Promise<void>;
  temPin(policialId: string): Promise<boolean>;
  // Portal do PM (público)
  portalInfo(token: string): Promise<PortalInfo | null>;
  portalAcessar(token: string, matricula: string, cpf: string): Promise<PortalAcesso | null>;
  portalEnviar(token: string, dados: Record<string, unknown>): Promise<string>;
  portalEnviarFoto(opmId: string, arquivo: Blob): Promise<string>;
  /** Anexo (Identidade Funcional / CNH) enviado pelo próprio PM: devolve o caminho completo no bucket "arquivos". */
  portalEnviarDocumento(opmId: string, arquivo: File): Promise<string>;
  portalAssinar(token: string, matricula: string, cpf: string, itemId: string, pin: string): Promise<ResultadoAssinatura>;
  // Usuários e acessos (Administrador)
  listarUsuarios(): Promise<{ usuarios: Usuario[]; convites: Convite[] }>;
  // Unidades (árvore do grande comando)
  unidades(): Promise<UnidadeArvore[]>;
  /** Administrador/Desenvolvedor: passa a trabalhar em outra unidade do seu alcance (null = lotação) */
  definirUnidadeAtiva(id: string | null): Promise<void>;
  criarUnidade(nome: string, sigla: string, tipo: UnidadeArvore["tipo"], superiorId: string | null): Promise<string>;
  /** Somente Desenvolvedor */
  moverUnidade(id: string, superiorId: string | null, tipo: UnidadeArvore["tipo"]): Promise<void>;
  /** Somente Desenvolvedor e somente unidade vazia */
  removerUnidade(id: string): Promise<void>;
  // Ícone do sistema (público para leitura; só o Desenvolvedor altera; null = volta ao escudo padrão)
  sistemaConfig(): Promise<SistemaConfig | null>;
  definirIconeSistema(icones: IconesSistema | null): Promise<void>;
  convidarUsuario(c: Pick<Convite, "email" | "nome" | "perfil">): Promise<void>;
  removerConvite(id: string): Promise<void>;
  /** Cria o usuário já confirmado, com senha provisória (trocada no 1º acesso) */
  criarUsuario(c: NovoUsuario): Promise<{ email: string; senha: string }>;
  /** Gera nova senha provisória para um usuário da equipe */
  redefinirSenha(id: string): Promise<{ email: string; senha: string }>;
  /** O próprio usuário define a senha definitiva */
  definirSenha(nova: string): Promise<void>;
  alterarUsuario(id: string, patch: Partial<Pick<Usuario, "perfil" | "ativo" | "nome">>): Promise<void>;
  removerUsuario(id: string): Promise<void>;
  // Modo TV (público, somente leitura)
  tvPainel(token: string): Promise<TvPainel | null>;
  // Arquivo de documentos (bucket privado "arquivos": <opm>/<caminho>)
  enviarArquivo(caminho: string, arquivo: Blob): Promise<string>;
  baixarArquivo(caminhoCompleto: string): Promise<Blob>;
  anexarArquivoDocumento(numero: string, caminhoCompleto: string, nome: string, tamanho: number): Promise<void>;
  importarDocumento(doc: Partial<DocumentoEmitido>): Promise<boolean>;
  // Eleição do PM Padrão
  eleicaoInfo(token: string): Promise<EleicaoPublica | null>;
  eleicaoVotar(token: string, matricula: string, cpf: string, candidatoId: string): Promise<string>;
  eleicaoApuracao(id: string): Promise<Apuracao | null>;
  eleicaoEncerrar(id: string, vencedorId?: string | null): Promise<ResultadoEncerramento>;
  urlsFotosPublicas(caminhos: string[]): Promise<Record<string, string>>;
}

// Colunas calculadas pelo banco (não podem ser gravadas)
const GERADAS: Partial<Record<TableName, string[]>> = {
  ferias: ["data_fim"],
  afastamentos: ["data_retorno"],
};

function limpar<T extends TableName>(t: T, row: Record<string, unknown>) {
  const out = { ...row };
  for (const c of GERADAS[t] ?? []) delete out[c];
  delete out.created_at;
  delete out.updated_at;
  return out;
}

// =====================================================================
// SUPABASE
// =====================================================================
class SupabaseBackend implements Backend {
  modo = "supabase" as const;
  private opmId: string | null = null;
  constructor(private sb: SupabaseClient) {}

  async sessao(): Promise<Sessao | null> {
    const { data } = await this.sb.auth.getSession();
    const u = data.session?.user;
    if (!u) return null;
    const ler = () => this.sb.from("usuarios").select("opm_id, opm_ativa, perfil, nome, ativo, trocar_senha").eq("id", u.id).maybeSingle();
    let { data: perfil } = await ler();
    if (!perfil) {
      // convidado pelo Administrador? vincula automaticamente à OPM do convite
      const { data: opmConvite } = await this.sb.rpc("aceitar_convite");
      if (opmConvite) ({ data: perfil } = await ler());
    }
    this.opmId = perfil?.opm_ativa ?? perfil?.opm_id ?? null;
    return { userId: u.id, email: u.email ?? "", nome: perfil?.nome ?? null, opmId: this.opmId, lotacaoId: perfil?.opm_id ?? null,
      perfil: (perfil?.perfil as Perfil) ?? null, ativo: perfil?.ativo ?? true, trocarSenha: !!perfil?.trocar_senha };
  }
  private async funcaoUsuario(corpo: Record<string, unknown>) {
    const { data, error } = await this.sb.functions.invoke("gerir-usuario", { body: corpo });
    if (error) {
      const ctx = (error as { context?: Response }).context;
      const msg = ctx && typeof ctx.json === "function" ? await ctx.json().then((x: { erro?: string }) => x.erro).catch(() => null) : null;
      throw new Error(msg || "Não foi possível concluir. Tente novamente.");
    }
    if (data?.erro) throw new Error(data.erro);
    return data as { email: string; senha: string };
  }
  async criarUsuario(c: NovoUsuario) { return this.funcaoUsuario({ acao: "criar", ...c }); }
  async redefinirSenha(id: string) { return this.funcaoUsuario({ acao: "redefinir", id }); }
  async definirSenha(nova: string) {
    const { error } = await this.sb.auth.updateUser({ password: nova });
    if (error) throw new Error(/different from the old|same/i.test(error.message) ? "A nova senha deve ser diferente da provisória." : error.message);
    const { error: e2 } = await this.sb.rpc("senha_trocada");
    if (e2) throw traduzErro(e2);
  }
  async entrar(email: string, senha: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password: senha });
    if (error) throw new Error(error.message === "Invalid login credentials" ? "E-mail ou senha inválidos" : error.message);
  }
  async sair() { await this.sb.auth.signOut(); }
  async opm() {
    const { data, error } = await this.sb.from("opm").select("*").single();
    if (error) throw error;
    return data as Opm;
  }
  async salvarOpm(patch: Partial<Opm>) {
    const { id: _ignora, ...resto } = patch;
    void _ignora;
    const { data, error } = await this.sb.from("opm").update(resto).eq("id", this.opmId!).select().single();
    if (error) throw error;
    return data as Opm;
  }
  async listar<T extends TableName>(t: T) {
    const todos: Tabelas[T][] = [];
    for (let de = 0; ; de += 1000) {
      // só a própria unidade: o comando também enxerga as subordinadas (RLS), mas elas são carregadas à parte
      const { data, error } = await this.sb.from(t).select("*").eq("opm_id", this.opmId!).range(de, de + 999);
      if (error) throw error;
      todos.push(...(data as Tabelas[T][]));
      if (!data || data.length < 1000) break;
    }
    return todos;
  }
  async listarDe<T extends TableName>(t: T, opmIds: string[]) {
    const todos: Tabelas[T][] = [];
    if (!opmIds.length) return todos;
    for (let de = 0; ; de += 1000) {
      const { data, error } = await this.sb.from(t).select("*").in("opm_id", opmIds).order("id").range(de, de + 999);
      if (error) throw error;
      todos.push(...(data as Tabelas[T][]));
      if (!data || data.length < 1000) break;
    }
    return todos;
  }
  async salvar<T extends TableName>(t: T, row: Partial<Tabelas[T]>) {
    const r = limpar(t, row as Record<string, unknown>);
    const id = r.id as string | undefined;
    const q = id
      ? this.sb.from(t).update(r).eq("id", id).select().single()
      : this.sb.from(t).insert({ ...r, opm_id: this.opmId }).select().single();
    const { data, error } = await q;
    if (error) throw traduzErro(error);
    return data as Tabelas[T];
  }
  async salvarVarios<T extends TableName>(t: T, rows: Partial<Tabelas[T]>[]) {
    const payload = rows.map((row) => ({ ...limpar(t, row as Record<string, unknown>), opm_id: this.opmId }));
    for (let i = 0; i < payload.length; i += 500) {
      const lote = payload.slice(i, i + 500);
      const { error } = t === "policiais"
        ? await this.sb.from(t).upsert(lote, { onConflict: "opm_id,matricula" })
        : await this.sb.from(t).upsert(lote);
      if (error) throw traduzErro(error);
    }
  }
  async excluir(t: TableName, id: string) {
    const { error } = await this.sb.from(t).delete().eq("id", id);
    if (error) throw traduzErro(error);
  }
  async enviarInstitucional(arquivo: Blob, nome: string) {
    const caminho = `${this.opmId}/${nome}-${Date.now()}.png`;
    const { error } = await this.sb.storage.from("institucional").upload(caminho, arquivo, { upsert: true, contentType: arquivo.type });
    if (error) throw error;
    return this.sb.storage.from("institucional").getPublicUrl(caminho).data.publicUrl;
  }
  async enviarFoto(arquivo: Blob, policialId: string) {
    const caminho = `${this.opmId}/${policialId}-${Date.now()}.jpg`;
    const { error } = await this.sb.storage.from("fotos").upload(caminho, arquivo, { upsert: true, contentType: "image/jpeg" });
    if (error) throw error;
    return caminho;
  }
  async urlsFotos(caminhos: string[]) {
    const lista = [...new Set(caminhos.filter((c) => c && !c.startsWith("data:") && !c.startsWith("http")))];
    const out: Record<string, string> = {};
    for (let i = 0; i < lista.length; i += 100) {
      const { data } = await this.sb.storage.from("fotos").createSignedUrls(lista.slice(i, i + 100), 60 * 60 * 8);
      data?.forEach((d) => { if (d.signedUrl && d.path) out[d.path] = d.signedUrl; });
    }
    return out;
  }
  async registrarDocumento(tipo: string, titulo: string, formato: string, policialId?: string | null) {
    const { data, error } = await this.sb.rpc("registrar_documento", { p_tipo: tipo, p_titulo: titulo, p_formato: formato, p_policial_id: policialId ?? null });
    if (error) throw error;
    return data as string;
  }
  async assinarRecebimento(itemId: string, pin: string) {
    const { data, error } = await this.sb.rpc("assinar_recebimento", { p_item: itemId, p_pin: pin });
    if (error) return { erro: error.message };
    return data as ResultadoAssinatura;
  }
  async redefinirPin(policialId: string, pin: string) {
    const { error } = await this.sb.rpc("redefinir_pin", { p_policial: policialId, p_pin: pin });
    if (error) throw error;
  }
  async temPin() { return true; /* não exposto ao navegador em produção */ }
  async portalInfo(token: string) {
    const { data, error } = await this.sb.rpc("portal_info", { p_token: token });
    if (error) throw error;
    return (data as PortalInfo) ?? null;
  }
  async portalAcessar(token: string, matricula: string, cpf: string) {
    const { data, error } = await this.sb.rpc("portal_acessar", { p_token: token, p_matricula: matricula, p_cpf: cpf });
    if (error) throw error;
    return (data as PortalAcesso) ?? null;
  }
  async portalEnviar(token: string, dados: Record<string, unknown>) {
    const { data, error } = await this.sb.rpc("portal_enviar", { p_token: token, p_dados: dados });
    if (error) throw new Error(error.message);
    return data as string;
  }
  async portalEnviarFoto(opmId: string, arquivo: Blob) {
    const caminho = `pendentes/${opmId}/${uid()}.jpg`;
    const { error } = await this.sb.storage.from("fotos").upload(caminho, arquivo, { contentType: "image/jpeg" });
    if (error) throw error;
    return caminho;
  }
  async portalEnviarDocumento(opmId: string, arquivo: File) {
    const caminho = `${opmId}/portal/${uid().replace(/[^A-Za-z0-9_-]/g, "")}.${extensaoDoc(arquivo)}`;
    const { error } = await this.sb.storage.from("arquivos").upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) throw new Error(`Falha ao enviar o documento: ${error.message}`);
    return caminho;
  }
  async portalAssinar(token: string, matricula: string, cpf: string, itemId: string, pin: string) {
    const { data, error } = await this.sb.rpc("portal_assinar", { p_token: token, p_matricula: matricula, p_cpf: cpf, p_item: itemId, p_pin: pin });
    if (error) return { erro: error.message };
    return data as ResultadoAssinatura;
  }
  async unidades() {
    const { data, error } = await this.sb.rpc("opms_arvore");
    if (error) throw traduzErro(error);
    return (data as UnidadeArvore[]) ?? [];
  }
  async definirUnidadeAtiva(id: string | null) {
    const { error } = await this.sb.rpc("definir_unidade_ativa", { p_opm: id });
    if (error) throw traduzErro(error);
  }
  async criarUnidade(nome: string, sigla: string, tipo: UnidadeArvore["tipo"], superiorId: string | null) {
    const { data, error } = await this.sb.rpc("criar_unidade", { p_nome: nome, p_sigla: sigla, p_tipo: tipo, p_parent: superiorId });
    if (error) throw traduzErro(error);
    return data as string;
  }
  async moverUnidade(id: string, superiorId: string | null, tipo: UnidadeArvore["tipo"]) {
    const { error } = await this.sb.rpc("mover_unidade", { p_id: id, p_parent: superiorId, p_tipo: tipo });
    if (error) throw traduzErro(error);
  }
  async removerUnidade(id: string) {
    const { error } = await this.sb.rpc("remover_unidade", { p_id: id });
    if (error) throw traduzErro(error);
  }
  async sistemaConfig() {
    const { data, error } = await this.sb.from("sistema_config").select("icone_192, icone_512, icone_maskable, icone_apple, atualizado_em").maybeSingle();
    if (error) throw traduzErro(error);
    return (data as SistemaConfig) ?? null;
  }
  async definirIconeSistema(icones: IconesSistema | null) {
    let urls: (string | null)[] = [null, null, null, null];
    if (icones) {
      const ts = Date.now();
      urls = await Promise.all(([["192", icones.i192], ["512", icones.i512], ["maskable", icones.maskable], ["apple", icones.apple]] as const).map(async ([nome, b]) => {
        const caminho = `sistema/icone-${ts}-${nome}.png`;
        const { error } = await this.sb.storage.from("institucional").upload(caminho, b, { upsert: true, contentType: "image/png" });
        if (error) throw new Error(`Falha ao enviar o ícone: ${error.message}`);
        return this.sb.storage.from("institucional").getPublicUrl(caminho).data.publicUrl;
      }));
    }
    const { error } = await this.sb.rpc("definir_icone_sistema", { p_192: urls[0], p_512: urls[1], p_maskable: urls[2], p_apple: urls[3] });
    if (error) throw traduzErro(error);
  }
  async listarUsuarios() {
    const [u, c] = await Promise.all([
      this.sb.from("usuarios").select("id, opm_id, nome, email, perfil, ativo, created_at").eq("opm_id", this.opmId!).neq("perfil", "pm").order("created_at"),
      this.sb.from("usuarios_convites").select("*").order("created_at"),
    ]);
    if (u.error) throw traduzErro(u.error);
    if (c.error) throw traduzErro(c.error);
    return { usuarios: u.data as Usuario[], convites: c.data as Convite[] };
  }
  async convidarUsuario(c: Pick<Convite, "email" | "nome" | "perfil">) {
    const email = c.email.trim().toLowerCase();
    const { error } = await this.sb.from("usuarios_convites").insert({ ...c, email, opm_id: this.opmId });
    if (error) throw error.code === "23505" ? new Error("Já existe convite para este e-mail.") : traduzErro(error);
  }
  async removerConvite(id: string) {
    const { error } = await this.sb.from("usuarios_convites").delete().eq("id", id);
    if (error) throw traduzErro(error);
  }
  async alterarUsuario(id: string, patch: Partial<Pick<Usuario, "perfil" | "ativo" | "nome">>) {
    const { data, error } = await this.sb.from("usuarios").update(patch).eq("id", id).select("id");
    if (error) throw traduzErro(error);
    if (!data?.length) throw new Error("Sem permissão para alterar este usuário.");
  }
  async removerUsuario(id: string) {
    const { error } = await this.sb.from("usuarios").delete().eq("id", id);
    if (error) throw traduzErro(error);
  }
  async tvPainel(token: string) {
    const { data, error } = await this.sb.rpc("tv_painel", { p_token: token });
    if (error) throw error;
    return (data as TvPainel) ?? null;
  }
  async enviarArquivo(caminho: string, arquivo: Blob) {
    const completo = `${this.opmId}/${caminho}`;
    const { error } = await this.sb.storage.from("arquivos").upload(completo, arquivo, { upsert: true, contentType: arquivo.type || undefined });
    if (error) throw new Error(`Falha ao guardar o arquivo: ${error.message}`);
    return completo;
  }
  async baixarArquivo(caminhoCompleto: string) {
    const { data, error } = await this.sb.storage.from("arquivos").download(caminhoCompleto);
    if (error || !data) throw new Error("Arquivo não encontrado no armazenamento.");
    return data;
  }
  async anexarArquivoDocumento(numero: string, caminhoCompleto: string, nome: string, tamanho: number) {
    const { error } = await this.sb.from("documentos_emitidos")
      .update({ arquivo_path: caminhoCompleto, arquivo_nome: nome, tamanho_bytes: tamanho }).eq("numero_controle", numero);
    if (error) throw traduzErro(error);
  }
  async importarDocumento(doc: Partial<DocumentoEmitido>) {
    const { data, error } = await this.sb.rpc("importar_documento", { p: doc });
    if (error) throw new Error(error.message);
    return !!data;
  }
  async eleicaoInfo(token: string) {
    const { data, error } = await this.sb.rpc("eleicao_info", { p_token: token });
    if (error) throw error;
    return (data as EleicaoPublica) ?? null;
  }
  async eleicaoVotar(token: string, matricula: string, cpf: string, candidatoId: string) {
    const { data, error } = await this.sb.rpc("eleicao_votar", { p_token: token, p_matricula: matricula, p_cpf: cpf, p_candidato: candidatoId });
    if (error) throw new Error(error.message);
    return data as string;
  }
  async eleicaoApuracao(id: string) {
    const { data, error } = await this.sb.rpc("eleicao_apuracao", { p_id: id });
    if (error) throw new Error(error.message);
    return (data as Apuracao) ?? null;
  }
  async eleicaoEncerrar(id: string, vencedorId?: string | null) {
    const { data, error } = await this.sb.rpc("eleicao_encerrar", { p_id: id, p_vencedor: vencedorId ?? null });
    if (error) throw new Error(error.message);
    return data as ResultadoEncerramento;
  }
  async urlsFotosPublicas(caminhos: string[]) {
    const out: Record<string, string> = {};
    await Promise.all([...new Set(caminhos.filter(Boolean))].map(async (c) => {
      if (c.startsWith("data:") || c.startsWith("http")) { out[c] = c; return; }
      const { data } = await this.sb.storage.from("fotos").createSignedUrl(c, 60 * 60 * 2);
      if (data?.signedUrl) out[c] = data.signedUrl;
    }));
    return out;
  }
}

function traduzErro(e: { message: string; code?: string }) {
  if (e.code === "23505") return new Error("Registro duplicado (ex.: matrícula já cadastrada nesta unidade).");
  if (e.code === "23503") return new Error("Registro em uso por outros dados; não pode ser excluído.");
  return new Error(e.message);
}

// =====================================================================
// MODO DEMONSTRAÇÃO (localStorage) — mesma regra de negócio do banco
// =====================================================================
const CHAVE = "sso-demo-v1";

async function sha256(txt: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

class DemoBackend implements Backend {
  modo = "demo" as const;
  private db: DemoDB;
  private pronto: Promise<void>;

  constructor() {
    const salvo = localStorage.getItem(CHAVE);
    this.db = salvo ? (JSON.parse(salvo) as DemoDB) : criarDemo();
    // demonstrações gravadas antes dos perfis/Modo TV
    this.db.usuarios ??= usuariosDemo(this.db.opm.id);
    // demonstrações gravadas antes dos perfis de Comando: inclui Comandante e Subcomandante uma única vez
    const db = this.db as DemoDB & { perfisComando?: boolean };
    if (!db.perfisComando) {
      for (const u of usuariosDemo(db.opm.id)) {
        if (!db.usuarios.some((x) => x.id === u.id || (x.perfil === u.perfil && u.perfil !== "auxiliar"))) db.usuarios.push(u);
      }
      db.perfisComando = true;
    }
    this.db.convites ??= [];
    this.db.eleicoes ??= [];
    this.db.eleicao_votos ??= [];
    this.db.elogios ??= [];
    this.db.inscricoes_cursos ??= [];
    this.db.opm.tv_token ??= "demo-tv";
    this.db.opm.tv_ativo ??= true;
    // a demonstração é um grande comando com uma subordinada fictícia (visão do orgânico)
    this.db.opm.tipo = "comando";
    this.pronto = salvo ? Promise.resolve() : this.semearPins();
  }
  private async semearPins() {
    // Todos os PMs fictícios aprovados recebem o PIN 1234 na demonstração
    for (const p of this.db.policiais.filter((x) => x.situacao_cadastro === "aprovado")) {
      const salt = uid();
      this.db.pins[p.id] = { salt, hash: await sha256(salt + "1234"), tentativas: 0, bloqueado_ate: null };
    }
    this.gravar();
  }
  private gravar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(this.db));
    } catch {
      throw new Error("Armazenamento do navegador cheio (modo demonstração). Use imagens menores ou reinicie a demonstração.");
    }
  }
  static reiniciar() { localStorage.removeItem(CHAVE); }

  private calcular<T extends TableName>(t: T, r: Record<string, unknown>) {
    if (t === "ferias") r.data_fim = r.data_inicio && r.dias ? addDias(r.data_inicio as string, (r.dias as number) - 1) : null;
    if (t === "afastamentos") r.data_retorno = addDias(r.data_fim as string, 1);
  }

  async sessao(): Promise<Sessao | null> {
    await this.pronto;
    const id = sessionStorage.getItem("sso-demo-sessao");
    const u = this.db.usuarios.find((x) => x.id === id);
    return u ? { userId: u.id, email: u.email ?? "", nome: u.nome, opmId: this.db.opm.id, lotacaoId: this.db.opm.id, perfil: u.perfil, ativo: u.ativo, trocarSenha: !!u.trocar_senha } : null;
  }
  /** Na demonstração o e-mail escolhe o usuário fictício (Administrador, Chefe ou Auxiliar). */
  async entrar(email: string) {
    const u = this.db.usuarios.find((x) => x.email === email.trim().toLowerCase()) ?? this.db.usuarios.find((x) => x.perfil === "admin")!;
    if (!u.ativo) throw new Error("Acesso desativado pelo Administrador.");
    sessionStorage.setItem("sso-demo-sessao", u.id);
  }
  async sair() { sessionStorage.removeItem("sso-demo-sessao"); }
  async opm() { return structuredClone(this.db.opm); }
  async salvarOpm(patch: Partial<Opm>) {
    if (!pode(this.perfilAtual(), "configurar")) throw new Error("Apenas o Administrador altera as configurações da OPM.");
    this.db.opm = { ...this.db.opm, ...patch, id: this.db.opm.id };
    this.gravar();
    return structuredClone(this.db.opm);
  }
  async listar<T extends TableName>(t: T) {
    await this.pronto;
    return structuredClone(this.db[t]) as unknown as Tabelas[T][];
  }
  /** Subordinada fictícia (só leitura) para demonstrar a visão do grande comando */
  private sub: DemoDB | null = null;
  private subordinada() {
    if (!this.sub) {
      const s = criarDemo();
      s.opm = { ...s.opm, nome_oficial: "1º Pelotão Destacado (demonstração)", sigla: "1º PEL DEMO", tipo: "unidade", parent_id: this.db.opm.id, cidade_uf: "Cidade Vizinha - BA" };
      const manter = new Set(s.policiais.slice(0, 18).map((p) => p.id));
      s.policiais = s.policiais.filter((p) => manter.has(p.id)).map((p) => ({ ...p, foto_url: null, matricula: String(Number(p.matricula) + 100000000) }));
      s.ferias = s.ferias.filter((f) => manter.has(f.policial_id));
      s.afastamentos = s.afastamentos.filter((a) => manter.has(a.policial_id));
      this.sub = s;
    }
    return this.sub;
  }
  async listarDe<T extends TableName>(t: T, opmIds: string[]) {
    await this.pronto;
    const out: unknown[] = [];
    if (opmIds.includes(this.db.opm.id)) out.push(...(this.db[t] as unknown[]));
    const s = this.subordinada();
    if (opmIds.includes(s.opm.id)) out.push(...(s[t] as unknown[]));
    return structuredClone(out) as Tabelas[T][];
  }
  async salvar<T extends TableName>(t: T, row: Partial<Tabelas[T]>) {
    const lista = this.db[t] as unknown as Record<string, unknown>[];
    const r = { ...(row as Record<string, unknown>) };
    if (t === "policiais") {
      if ("matricula" in r) r.matricula = soDigitos(String(r.matricula ?? ""));  // mesma normalização do banco
      const dup = lista.find((x) => x.matricula === r.matricula && x.id !== r.id);
      if (dup) throw new Error("Registro duplicado (ex.: matrícula já cadastrada nesta unidade).");
    }
    if (t === "entregas_itens" && r.id) {
      // carimbo só pela assinatura (mesma proteção do banco)
      delete r.assinado_em; delete r.hash; delete r.carimbo; delete r.canal;
    }
    let final: Record<string, unknown>;
    const idx = r.id ? lista.findIndex((x) => x.id === r.id) : -1;
    if (t === "eleicoes") {
      if (!pode(this.perfilAtual(), "comando")) throw new Error("Somente o Comandante, o Subcomandante ou o Administrador conduzem a eleição.");
      const anterior = idx >= 0 ? (lista[idx] as unknown as Eleicao) : null;
      const base = anterior ? { ...anterior, ...r } : { status: "aberta", token: uid().replace(/-/g, "").slice(0, 24), resultado: null, total_votos: 0,
        votos_vencedor: null, vencedor_id: null, fecha_em: null, justificativa: null, encerrada_em: null, candidatos: [], ...r,
        id: (r.id as string) ?? uid(), opm_id: this.db.opm.id, created_at: new Date().toISOString() };
      final = this.validarEleicao(base as unknown as Eleicao, anterior) as unknown as Record<string, unknown>;
      if (idx >= 0) lista[idx] = final; else lista.push(final);
      this.gravar();
      return structuredClone(final) as unknown as Tabelas[T];
    }
    if (idx >= 0) {
      final = { ...lista[idx], ...r, updated_at: new Date().toISOString() };
      this.calcular(t, final);
      lista[idx] = final;
    } else {
      final = { ...r, id: (r.id as string) ?? uid(), opm_id: this.db.opm.id, created_at: new Date().toISOString() };
      if (t === "entregas_itens") Object.assign(final, { assinado_em: null, hash: null, carimbo: null, canal: null });
      this.calcular(t, final);
      lista.push(final);
    }
    this.gravar();
    return structuredClone(final) as unknown as Tabelas[T];
  }
  async salvarVarios<T extends TableName>(t: T, rows: Partial<Tabelas[T]>[]) {
    const lista = this.db[t] as unknown as Record<string, unknown>[];
    for (const row of rows) {
      const r = { ...(row as Record<string, unknown>) };
      if (t === "policiais" && "matricula" in r) r.matricula = soDigitos(String(r.matricula ?? ""));
      const existente = t === "policiais"
        ? lista.find((x) => x.matricula === r.matricula)
        : lista.find((x) => x.id === r.id);
      if (existente) Object.assign(existente, r, { id: existente.id });
      else lista.push({ ...r, id: r.id ?? uid(), opm_id: this.db.opm.id, created_at: new Date().toISOString() });
    }
    this.gravar();
  }
  private perfilAtual() {
    return this.db.usuarios.find((x) => x.id === sessionStorage.getItem("sso-demo-sessao"))?.perfil ?? null;
  }
  async excluir(t: TableName, id: string) {
    const pf = this.perfilAtual();
    const soAdmin = t === "postos_graduacoes" || t === "setores" || t === "documentos_emitidos";
    if (t === "eleicoes" ? !pode(pf, "comando") : soAdmin ? !pode(pf, "configurar") : !pode(pf, "excluir")) throw new Error("Seu perfil não permite excluir este registro.");
    if (t === "eleicoes") this.db.eleicao_votos = this.db.eleicao_votos.filter((v) => v.eleicao_id !== id);
    if (t === "tipos_afastamento" && this.db.afastamentos.some((a) => a.tipo_id === id)) {
      throw new Error("Registro em uso por outros dados; não pode ser excluído.");
    }
    const lista = this.db[t] as unknown as { id: string }[];
    (this.db[t] as unknown) = lista.filter((x) => x.id !== id);
    // cascatas
    if (t === "policiais") {
      this.db.ferias = this.db.ferias.filter((x) => x.policial_id !== id);
      this.db.afastamentos = this.db.afastamentos.filter((x) => x.policial_id !== id);
      this.db.entregas_itens = this.db.entregas_itens.filter((x) => x.policial_id !== id);
      this.db.inscricoes_cursos = this.db.inscricoes_cursos.filter((x) => x.policial_id !== id);
      delete this.db.pins[id];
    }
    if (t === "entregas_lotes") this.db.entregas_itens = this.db.entregas_itens.filter((x) => x.lote_id !== id);
    this.gravar();
  }
  async enviarInstitucional(arquivo: Blob) {
    return lerArquivo(arquivo);
  }
  async enviarFoto(arquivo: Blob) {
    return lerArquivo(arquivo);
  }
  async urlsFotos() { return {}; }
  async registrarDocumento(tipo: string, titulo: string, formato: string, policialId?: string | null) {
    const ano = new Date().getFullYear();
    const n = (this.db.numeracao[ano] ?? 0) + 1;
    this.db.numeracao[ano] = n;
    const numero = `${String(n).padStart(4, "0")}/${ano}`;
    const doc: DocumentoEmitido = { id: uid(), numero_controle: numero, tipo, titulo, formato: formato as DocumentoEmitido["formato"],
      policial_id: policialId ?? null, emitido_em: new Date().toISOString() };
    this.db.documentos_emitidos.push(doc);
    this.gravar();
    return numero;
  }
  private async assinar(itemId: string, pin: string, canal: Carimbo["canal"]): Promise<ResultadoAssinatura> {
    const item = this.db.entregas_itens.find((i) => i.id === itemId);
    if (!item) return { erro: "Item de entrega não encontrado" };
    if (item.assinado_em) return { erro: "Recebimento já assinado" };
    const lote = this.db.entregas_lotes.find((l) => l.id === item.lote_id)!;
    if (lote.status !== "Aberto") return { erro: "Lote encerrado" };
    const p = this.db.policiais.find((x) => x.id === item.policial_id)!;
    const reg = this.db.pins[p.id];
    if (!reg) return { erro: "Policial sem Assinatura Eletrônica (PIN) cadastrada" };
    const agora = new Date();
    if (reg.bloqueado_ate && new Date(reg.bloqueado_ate) > agora) return { erro: "PIN bloqueado por tentativas incorretas. Aguarde 15 minutos." };
    if ((await sha256(reg.salt + pin)) !== reg.hash) {
      reg.tentativas += 1;
      if (reg.tentativas >= 5) reg.bloqueado_ate = new Date(agora.getTime() + 15 * 60000).toISOString();
      this.gravar();
      return { erro: reg.tentativas >= 5 ? "PIN incorreto. Assinatura bloqueada por 15 minutos." : `PIN incorreto. Tentativa ${reg.tentativas} de 5.` };
    }
    reg.tentativas = 0; reg.bloqueado_ate = null;
    const posto = this.db.postos_graduacoes.find((x) => x.id === p.posto_id)?.sigla ?? null;
    const hash = await sha256([item.id, lote.id, p.id, p.matricula, lote.item_descricao, agora.toISOString(), reg.hash].join("|"));
    const carimbo: Carimbo = { posto, nome: p.nome_completo, nome_guerra: p.nome_guerra, matricula: p.matricula,
      data_hora: agora.toISOString(), hash, canal };
    Object.assign(item, { assinado_em: agora.toISOString(), hash, carimbo, canal });
    this.gravar();
    return carimbo;
  }
  assinarRecebimento(itemId: string, pin: string) { return this.assinar(itemId, pin, "presencial"); }
  async redefinirPin(policialId: string, pin: string) {
    if (!/^\d{4,6}$/.test(pin)) throw new Error("PIN deve ter de 4 a 6 dígitos");
    const salt = uid();
    this.db.pins[policialId] = { salt, hash: await sha256(salt + pin), tentativas: 0, bloqueado_ate: null };
    this.gravar();
  }
  async temPin(policialId: string) { return !!this.db.pins[policialId]; }

  async portalInfo(token: string): Promise<PortalInfo | null> {
    await this.pronto;
    const o = this.db.opm;
    if (token !== o.portal_token || !o.portal_ativo) return null;
    return {
      opm: { id: o.id, sistema_sigla: o.sistema_sigla, sistema_nome: o.sistema_nome, nome_oficial: o.nome_oficial, sigla: o.sigla,
        cpr: o.cpr, logo_url: o.logo_url, brasao_url: o.brasao_url, instituicao: o.instituicao },
      postos: this.db.postos_graduacoes.filter((p) => p.ativo).sort((a, b) => a.peso - b.peso).map(({ id, sigla, peso, civil }) => ({ id, sigla, peso, civil })),
      setores: this.db.setores.filter((s) => s.ativo).map(({ id, nome }) => ({ id, nome })),
    };
  }
  private acharPortal(token: string, matricula: string, cpf: string): Policial | undefined {
    if (token !== this.db.opm.portal_token || !this.db.opm.portal_ativo) return undefined;
    return this.db.policiais.find((p) => soDigitos(p.matricula) === soDigitos(matricula) && soDigitos(p.cpf) === soDigitos(cpf));
  }
  async portalAcessar(token: string, matricula: string, cpf: string): Promise<PortalAcesso | null> {
    await this.pronto;
    const p = this.acharPortal(token, matricula, cpf);
    if (!p) return null;
    const lotesAbertos = new Map(this.db.entregas_lotes.filter((l) => l.status === "Aberto").map((l) => [l.id, l]));
    return structuredClone({
      policial: p,
      tem_pin: !!this.db.pins[p.id],
      ferias: this.db.ferias.filter((f) => f.policial_id === p.id),
      entregas: this.db.entregas_itens.filter((i) => i.policial_id === p.id && lotesAbertos.has(i.lote_id)).map((i) => {
        const l = lotesAbertos.get(i.lote_id)!;
        return { id: i.id, titulo: l.titulo, item_descricao: l.item_descricao, quantidade: l.quantidade, assinado_em: i.assinado_em, hash: i.hash };
      }),
    });
  }
  async portalEnviar(token: string, d: Record<string, unknown>) {
    if (token !== this.db.opm.portal_token || !this.db.opm.portal_ativo) throw new Error("Link inválido ou desativado");
    const mat = soDigitos(String(d.matricula ?? "")), cpf = String(d.cpf ?? "");
    if (!mat || soDigitos(cpf).length !== 11) throw new Error("Matrícula e CPF são obrigatórios");
    let p = this.db.policiais.find((x) => soDigitos(x.matricula) === mat);
    if (p && soDigitos(p.cpf) !== soDigitos(cpf)) throw new Error("Matrícula já cadastrada com outro CPF. Procure a P1.");
    const campos = ["nome_completo", "nome_guerra", "posto_id", "rg", "data_nascimento", "data_admissao", "tipo_sanguineo", "telefone",
      "email", "cep", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "setor_id", "cnh_numero", "cnh_categoria", "cnh_validade", "foto_url", "cargo_funcao",
      "sexo", "quadro", "plano_saude", "plano_saude_numero", "doc_identidade_path", "doc_cnh_path"];
    const dados: Record<string, unknown> = {};
    for (const c of campos) if (c in d) dados[c] = d[c] === "" ? null : d[c];
    if (dados.nome_completo) dados.nome_completo = String(dados.nome_completo).toUpperCase();
    if (dados.nome_guerra) dados.nome_guerra = String(dados.nome_guerra).toUpperCase();
    for (const c of ["foto_url", "sexo", "quadro", "doc_identidade_path", "doc_cnh_path"]) if (!dados[c]) delete dados[c];
    if (p) Object.assign(p, dados, { situacao_cadastro: "aguardando_conferencia" });
    else {
      p = { ...(dados as Partial<Policial>), id: uid(), opm_id: this.db.opm.id, matricula: mat, cpf, status_funcional: "Ativo",
        recebe_cet: false, recebe_substituicao: false, situacao_cadastro: "aguardando_conferencia", origem: "portal" } as Policial;
      this.db.policiais.push(p);
    }
    const pin = String(d.pin ?? "");
    if (pin) {
      if (!/^\d{4,6}$/.test(pin)) throw new Error("PIN deve ter de 4 a 6 dígitos");
      const atual = this.db.pins[p.id];
      if (atual && (await sha256(atual.salt + String(d.pin_atual ?? ""))) !== atual.hash) throw new Error("PIN atual incorreto");
      const salt = uid();
      this.db.pins[p.id] = { salt, hash: await sha256(salt + pin), tentativas: 0, bloqueado_ate: null };
    }
    const fer = d.ferias as { exercicio: number; parcelamento: string; opcoes: unknown } | undefined;
    if (fer) {
      const ex = this.db.ferias.find((f) => f.policial_id === p!.id && f.exercicio === Number(fer.exercicio));
      if (!ex) {
        this.db.ferias.push({ id: uid(), opm_id: this.db.opm.id, policial_id: p.id, exercicio: Number(fer.exercicio),
          parcelamento: fer.parcelamento as never, opcoes: fer.opcoes as never, opcao_escolhida: null, data_inicio: null, dias: null,
          justificativa: null, boletim: null, status: "Aguardando Análise" });
      } else if (ex.status === "Aguardando Análise") {
        Object.assign(ex, { parcelamento: fer.parcelamento, opcoes: fer.opcoes });
      }
    }
    this.gravar();
    return p.id;
  }
  async portalEnviarFoto(_opmId: string, arquivo: Blob) {
    return lerArquivo(arquivo);
  }
  async portalEnviarDocumento(_opmId: string, arquivo: File) {
    return this.enviarArquivo(`portal/${uid().replace(/[^A-Za-z0-9_-]/g, "")}.${extensaoDoc(arquivo)}`, arquivo);
  }
  async portalAssinar(token: string, matricula: string, cpf: string, itemId: string, pin: string) {
    const p = this.acharPortal(token, matricula, cpf);
    const item = this.db.entregas_itens.find((i) => i.id === itemId);
    if (!p || !item || item.policial_id !== p.id) return { erro: "Acesso negado" };
    return this.assinar(itemId, pin, "link");
  }

  // ---- usuários e acessos (mesmas regras do banco) ----
  private eu() {
    const u = this.db.usuarios.find((x) => x.id === sessionStorage.getItem("sso-demo-sessao"));
    if (!u || !u.ativo) throw new Error("Sessão inválida.");
    return u;
  }
  private exigirGerir(alvo: Perfil) {
    const u = this.eu();
    if (!podeGerir(u.perfil, alvo)) throw new Error(`Seu perfil não pode gerenciar o perfil ${NOME_PERFIL[alvo]}.`);
    return u;
  }
  private exigirVaga(perfil: Perfil, semEmail?: string | null, semId?: string) {
    const limite = LIMITE[perfil as PerfilEquipe];
    if (limite) {
      if (this.db.usuarios.filter((x) => x.perfil === perfil && x.id !== semId).length >= limite)
        throw new Error(`Esta unidade já tem ${limite} ${NOME_PERFIL[perfil]}es (máximo).`);
      return;
    }
    if (!UNICOS.includes(perfil as PerfilEquipe)) return;
    const ocupado = this.db.usuarios.some((x) => x.perfil === perfil && x.id !== semId)
      || this.db.convites.some((x) => x.perfil === perfil && x.email !== semEmail);
    if (ocupado) throw new Error(`Esta unidade já tem um ${NOME_PERFIL[perfil]} (ou convite pendente). Remova o atual antes de designar outro.`);
  }
  async unidades(): Promise<UnidadeArvore[]> {
    return [this.db.opm, this.subordinada().opm].map((o) => ({ id: o.id, nome_oficial: o.nome_oficial, sigla: o.sigla,
      tipo: o.tipo ?? "unidade", parent_id: o.parent_id ?? null, cidade_uf: o.cidade_uf }));
  }
  async definirUnidadeAtiva() {}
  async criarUnidade(): Promise<string> { throw new Error("A demonstração tem uma única unidade. Em produção, o Administrador cria as unidades do seu grande comando aqui."); }
  async moverUnidade() { throw new Error("A demonstração tem uma única unidade."); }
  async removerUnidade() { throw new Error("A demonstração tem uma única unidade."); }
  async sistemaConfig() { return null; }
  async definirIconeSistema() { throw new Error("Na demonstração o ícone do sistema não pode ser alterado."); }
  async listarUsuarios() {
    return structuredClone({ usuarios: this.db.usuarios, convites: this.db.convites });
  }
  async convidarUsuario(c: Pick<Convite, "email" | "nome" | "perfil">) {
    this.exigirGerir(c.perfil);
    const email = c.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error("E-mail inválido.");
    if (this.db.convites.some((x) => x.email === email)) throw new Error("Já existe convite para este e-mail.");
    if (this.db.usuarios.some((x) => x.email === email)) throw new Error("Este e-mail já tem acesso.");
    this.exigirVaga(c.perfil);
    this.db.convites.push({ id: uid(), opm_id: this.db.opm.id, email, nome: c.nome || null, perfil: c.perfil, created_at: new Date().toISOString() });
    this.gravar();
  }
  private senhaDemo() {
    const p = ["Alfa", "Bravo", "Delta", "Eco", "Lima", "Tango"];
    return `${p[Math.floor(Math.random() * p.length)]}@${1000 + Math.floor(Math.random() * 9000)}`;
  }
  async criarUsuario(c: NovoUsuario) {
    this.exigirGerir(c.perfil);
    const email = c.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error("E-mail inválido.");
    if (this.db.usuarios.some((x) => x.email === email)) throw new Error("Este e-mail já tem acesso ao sistema.");
    this.db.convites = this.db.convites.filter((x) => x.email !== email);
    this.exigirVaga(c.perfil);
    this.db.usuarios.push({ id: uid(), opm_id: this.db.opm.id, email, nome: c.nome?.toUpperCase() || null, perfil: c.perfil, ativo: true, trocar_senha: true, created_at: new Date().toISOString() });
    this.gravar();
    return { email, senha: this.senhaDemo() };
  }
  async redefinirSenha(id: string) {
    const alvo = this.db.usuarios.find((x) => x.id === id);
    if (!alvo) throw new Error("Usuário não encontrado.");
    const eu = this.exigirGerir(alvo.perfil);
    if (eu.id === id) throw new Error("Para trocar a própria senha use “Alterar minha senha”.");
    alvo.trocar_senha = true;
    this.gravar();
    return { email: alvo.email ?? "", senha: this.senhaDemo() };
  }
  async definirSenha(nova: string) {
    if (nova.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
    const u = this.db.usuarios.find((x) => x.id === sessionStorage.getItem("sso-demo-sessao"));
    if (u) { u.trocar_senha = false; this.gravar(); }
  }
  async removerConvite(id: string) {
    const c = this.db.convites.find((x) => x.id === id);
    if (!c) return;
    this.exigirGerir(c.perfil);
    this.db.convites = this.db.convites.filter((x) => x.id !== id);
    this.gravar();
  }
  async alterarUsuario(id: string, patch: Partial<Pick<Usuario, "perfil" | "ativo" | "nome">>) {
    const alvo = this.db.usuarios.find((x) => x.id === id);
    if (!alvo) throw new Error("Usuário não encontrado.");
    const eu = this.exigirGerir(alvo.perfil);
    if (eu.id === id) throw new Error("Você não pode alterar o próprio acesso.");
    if (patch.perfil && patch.perfil !== alvo.perfil) { this.exigirGerir(patch.perfil); this.exigirVaga(patch.perfil, alvo.email, id); }
    Object.assign(alvo, patch);
    this.gravar();
  }
  async removerUsuario(id: string) {
    const alvo = this.db.usuarios.find((x) => x.id === id);
    if (!alvo) return;
    const eu = this.exigirGerir(alvo.perfil);
    if (eu.id === id) throw new Error("Você não pode remover o próprio acesso.");
    this.db.usuarios = this.db.usuarios.filter((x) => x.id !== id);
    this.gravar();
  }

  // ---- Eleição do PM Padrão (espelha t_eleicao_valida / eleicao_* do banco) ----
  private categoria(postoId: string | null | undefined) {
    const g = this.db.postos_graduacoes.find((x) => x.id === postoId);
    return !g || g.civil ? null : g.peso < 70 ? "oficial" : "praca";
  }
  private validarEleicao(e: Eleicao, anterior: Eleicao | null): Eleicao {
    if (anterior && (anterior.modo !== e.modo || anterior.categoria !== e.categoria)) throw new Error("Modo e categoria da eleição não podem ser alterados");
    if (anterior && (e.resultado !== anterior.resultado || e.total_votos !== anterior.total_votos)) {
      e.resultado = anterior.resultado; e.total_votos = anterior.total_votos; e.votos_vencedor = anterior.votos_vencedor;
    }
    const outra = this.db.eleicoes.find((x) => x.id !== e.id && x.periodo === e.periodo && (x.mes ?? 0) === (e.mes ?? 0) && x.ano === e.ano && x.categoria === e.categoria);
    if (outra) throw new Error("Registro duplicado: já existe eleição para este período e categoria.");
    if (!anterior || JSON.stringify(anterior.candidatos) !== JSON.stringify(e.candidatos)) {
      if (anterior && this.db.eleicao_votos.some((v) => v.eleicao_id === e.id)) throw new Error("A votação já recebeu votos: os candidatos não podem ser alterados");
      const vistos = new Set<string>();
      const cand = (e.candidatos ?? []).filter((c) => !vistos.has(c.policial_id) && vistos.add(c.policial_id));
      e.candidatos = cand.flatMap((c) => {
        const p = this.db.policiais.find((x) => x.id === c.policial_id && x.situacao_cadastro === "aprovado");
        if (!p || this.categoria(p.posto_id) !== e.categoria) return [];
        return [{ policial_id: p.id, posto: this.db.postos_graduacoes.find((g) => g.id === p.posto_id)?.sigla ?? null, nome: p.nome_completo,
          nome_guerra: p.nome_guerra, matricula: p.matricula, motivo: c.motivo?.trim() || null }];
      });
      if (e.candidatos.length !== cand.length) throw new Error(`Há indicado(s) fora da categoria (${e.categoria === "oficial" ? "Oficiais" : "Praças"}) ou fora do efetivo aprovado da unidade`);
      if (e.modo === "votacao" && cand.length < 3) throw new Error("Indique pelo menos 3 nomes para a votação");
    }
    if (!e.vencedor_id) Object.assign(e, { vencedor_nome: null, vencedor_posto: null, vencedor_matricula: null });
    else if (!anterior || anterior.vencedor_id !== e.vencedor_id) {
      const p = this.db.policiais.find((x) => x.id === e.vencedor_id);
      if (!p || this.categoria(p.posto_id) !== e.categoria) throw new Error("O eleito precisa ser da categoria da eleição");
      if (e.modo === "votacao" && !e.candidatos.some((c) => c.policial_id === p.id)) throw new Error("O eleito precisa estar entre os indicados");
      Object.assign(e, { vencedor_nome: p.nome_completo, vencedor_posto: this.db.postos_graduacoes.find((g) => g.id === p.posto_id)?.sigla ?? null,
        vencedor_matricula: p.matricula });
    }
    if (e.modo === "designacao") {
      if (!e.vencedor_id) throw new Error("Informe o policial designado");
      e.status = "encerrada"; e.encerrada_em ??= new Date().toISOString();
    }
    return e;
  }
  async eleicaoInfo(token: string): Promise<EleicaoPublica | null> {
    await this.pronto;
    const e = this.db.eleicoes.find((x) => x.token === token && x.modo === "votacao");
    if (!e) return null;
    const o = this.db.opm;
    return structuredClone({
      opm: { sistema_sigla: o.sistema_sigla, nome_oficial: o.nome_oficial, sigla: o.sigla, cpr: o.cpr, logo_url: o.logo_url, instituicao: o.instituicao },
      eleicao: { periodo: e.periodo, mes: e.mes, ano: e.ano, categoria: e.categoria, fecha_em: e.fecha_em,
        aberta: e.status === "aberta" && (!e.fecha_em || new Date(e.fecha_em) > new Date()) },
      candidatos: e.candidatos.map((c) => ({ policial_id: c.policial_id, posto: c.posto ?? null, nome: c.nome ?? "", nome_guerra: c.nome_guerra ?? null,
        motivo: c.motivo ?? null, foto: this.db.policiais.find((p) => p.id === c.policial_id)?.foto_url ?? null })),
      vencedor: e.status === "encerrada" && e.vencedor_id ? { posto: e.vencedor_posto, nome: e.vencedor_nome ?? "" } : null,
    });
  }
  async eleicaoVotar(token: string, matricula: string, cpf: string, candidatoId: string) {
    const info = await this.eleicaoInfo(token);
    const e = this.db.eleicoes.find((x) => x.token === token && x.modo === "votacao");
    if (!info || !e) throw new Error("Votação não encontrada");
    if (!info.eleicao.aberta) throw new Error("Esta votação está encerrada");
    const p = this.db.policiais.find((x) => soDigitos(x.matricula) === soDigitos(matricula) && soDigitos(x.cpf) === soDigitos(cpf) && x.situacao_cadastro === "aprovado");
    if (!p) throw new Error("Matrícula e CPF não conferem com o Pecúlio da unidade");
    if (!this.categoria(p.posto_id)) throw new Error("Somente policiais militares do efetivo votam");
    if (!e.candidatos.some((c) => c.policial_id === candidatoId)) throw new Error("Candidato inválido");
    if (candidatoId === p.id) throw new Error("Não é permitido votar em si mesmo");
    if (this.db.eleicao_votos.some((v) => v.eleicao_id === e.id && v.eleitor_id === p.id)) throw new Error("Seu voto já foi registrado nesta eleição");
    const agora = new Date();
    this.db.eleicao_votos.push({ eleicao_id: e.id, eleitor_id: p.id, candidato_id: candidatoId, votado_em: agora.toISOString() });
    this.gravar();
    return `${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  async eleicaoApuracao(id: string): Promise<Apuracao | null> {
    if (!pode(this.perfilAtual(), "comando")) throw new Error("Sem permissão");
    const votos: Record<string, number> = {};
    const lista = this.db.eleicao_votos.filter((v) => v.eleicao_id === id);
    lista.forEach((v) => { votos[v.candidato_id] = (votos[v.candidato_id] ?? 0) + 1; });
    return { total: lista.length, votos,
      eleitores: this.db.policiais.filter((p) => p.situacao_cadastro === "aprovado" && this.categoria(p.posto_id)).length };
  }
  async eleicaoEncerrar(id: string, vencedorId?: string | null): Promise<ResultadoEncerramento> {
    const ap = await this.eleicaoApuracao(id);
    const e = this.db.eleicoes.find((x) => x.id === id);
    if (!e || !ap || e.modo !== "votacao") throw new Error("Votação não encontrada");
    const r = e.candidatos.map((c) => ({ policial_id: c.policial_id, votos: ap.votos[c.policial_id] ?? 0 })).sort((a, b) => b.votos - a.votos);
    const max = r[0]?.votos ?? 0, top = r.filter((x) => x.votos === max).map((x) => x.policial_id);
    let venc = vencedorId ?? null;
    if (venc && max > 0 && !top.includes(venc)) throw new Error("O desempate só pode escolher entre os mais votados");
    if (!venc && max > 0 && top.length === 1) venc = top[0];
    const p = venc ? this.db.policiais.find((x) => x.id === venc) : null;
    Object.assign(e, { status: "encerrada", encerrada_em: new Date().toISOString(), resultado: r, total_votos: ap.total, vencedor_id: venc,
      votos_vencedor: venc ? r.find((x) => x.policial_id === venc)!.votos : null,
      vencedor_nome: p?.nome_completo ?? null, vencedor_matricula: p?.matricula ?? null,
      vencedor_posto: p ? this.db.postos_graduacoes.find((g) => g.id === p.posto_id)?.sigla ?? null : null });
    this.gravar();
    return { empate: !venc && max > 0, sem_votos: max === 0, mais_votados: top, total: ap.total };
  }
  async urlsFotosPublicas(caminhos: string[]) {
    return Object.fromEntries(caminhos.filter(Boolean).map((c) => [c, c]));
  }
  // ---- Arquivo de documentos (IndexedDB) ----
  async enviarArquivo(caminho: string, arquivo: Blob) {
    const completo = `${this.db.opm.id}/${caminho}`;
    await idbGravar(completo, arquivo);
    return completo;
  }
  async baixarArquivo(caminhoCompleto: string) {
    const b = await idbLer(caminhoCompleto);
    if (!b) throw new Error("Arquivo não encontrado no armazenamento.");
    return b;
  }
  async anexarArquivoDocumento(numero: string, caminhoCompleto: string, nome: string, tamanho: number) {
    const d = this.db.documentos_emitidos.find((x) => x.numero_controle === numero);
    if (d) Object.assign(d, { arquivo_path: caminhoCompleto, arquivo_nome: nome, tamanho_bytes: tamanho });
    this.gravar();
  }
  async importarDocumento(doc: Partial<DocumentoEmitido>) {
    if (!pode(this.perfilAtual(), "restaurar")) throw new Error("Apenas o Administrador restaura backups");
    const num = doc.numero_controle ?? "";
    if (!/^\d{1,6}\/\d{4}$/.test(num)) throw new Error(`Número de controle inválido: ${num}`);
    const ex = this.db.documentos_emitidos.find((x) => x.numero_controle === num);
    if (ex) {
      ex.arquivo_path ??= doc.arquivo_path ?? null; ex.arquivo_nome ??= doc.arquivo_nome ?? null; ex.tamanho_bytes ??= doc.tamanho_bytes ?? null;
      this.gravar();
      return false;
    }
    this.db.documentos_emitidos.push({ id: uid(), numero_controle: num, tipo: doc.tipo ?? "OUTROS", titulo: doc.titulo ?? "Documento restaurado",
      formato: doc.formato ?? "pdf", emitido_em: doc.emitido_em ?? new Date().toISOString(),
      policial_id: this.db.policiais.some((p) => p.id === doc.policial_id) ? doc.policial_id! : null,
      arquivo_path: doc.arquivo_path ?? null, arquivo_nome: doc.arquivo_nome ?? null, tamanho_bytes: doc.tamanho_bytes ?? null });
    const [n, ano] = num.split("/").map(Number);
    this.db.numeracao[ano] = Math.max(this.db.numeracao[ano] ?? 0, n);
    this.gravar();
    return true;
  }

  // ---- Modo TV (espelha public.tv_painel) ----
  async tvPainel(token: string): Promise<TvPainel | null> {
    await this.pronto;
    const o = this.db.opm;
    if (token !== o.tv_token || !o.tv_ativo) return null;
    const hoje = hojeISO();
    const postos = new Map(this.db.postos_graduacoes.map((p) => [p.id, p]));
    const setores = new Map(this.db.setores.map((x) => [x.id, x]));
    const ctx = { afastamentos: this.db.afastamentos, ferias: this.db.ferias, tipos: new Map(this.db.tipos_afastamento.map((t) => [t.id, t])) };
    const pol = this.db.policiais.filter((p) => p.situacao_cadastro === "aprovado").map((p) => {
      const g = postos.get(p.posto_id ?? "");
      return { p, nome: p.nome_guerra || p.nome_completo, posto: g?.sigla ?? null, peso: g?.peso ?? 999, status: statusEfetivo(p, ctx, hoje) };
    });
    const porId = new Map(pol.map((x) => [x.p.id, x]));
    const agrupar = <K,>(chave: (x: (typeof pol)[number]) => K) => {
      const m = new Map<K, { total: number; prontos: number; peso: number }>();
      for (const x of pol) {
        const k = chave(x), r = m.get(k) ?? { total: 0, prontos: 0, peso: x.peso };
        r.total += 1; if (x.status === "Ativo") r.prontos += 1; m.set(k, r);
      }
      return [...m.entries()];
    };
    const status: Record<string, number> = {};
    pol.forEach((x) => { status[x.status] = (status[x.status] ?? 0) + 1; });
    const mes = hoje.slice(5, 7), lim30 = addDias(hoje, 30), lim7 = addDias(hoje, 7);
    const retornos: TvPainel["retornos"] = [];
    for (const a of this.db.afastamentos) {
      const x = porId.get(a.policial_id), d = addDias(a.data_fim, 1);
      if (x && d >= hoje && d <= lim7) retornos.push({ posto: x.posto, nome: x.nome, data: d });
    }
    const ferias: TvPainel["ferias"] = [];
    for (const f of this.db.ferias) {
      const x = porId.get(f.policial_id), st = statusFerias(f, hoje);
      if (!x || !f.data_inicio || (st !== "Programado" && st !== "Em Férias")) continue;
      const fim = feriasFim(f)!, ret = addDias(fim, 1);
      if (fim >= hoje && f.data_inicio <= lim30) ferias.push({ posto: x.posto, nome: x.nome, inicio: f.data_inicio, fim, em_gozo: st === "Em Férias" });
      if (ret >= hoje && ret <= lim7) retornos.push({ posto: x.posto, nome: x.nome, data: ret });
    }
    const peso = (n: string) => pol.find((x) => x.nome === n)?.peso ?? 999;
    return {
      opm: { sistema_sigla: o.sistema_sigla, sistema_nome: o.sistema_nome, nome_oficial: o.nome_oficial, sigla: o.sigla, cpr: o.cpr,
        instituicao: o.instituicao, logo_url: o.logo_url, brasao_url: o.brasao_url },
      gerado_em: new Date().toISOString(), hoje, status,
      postos: agrupar((x) => x.posto).sort((a, b) => a[1].peso - b[1].peso).map(([sigla, r]) => ({ sigla, total: r.total, prontos: r.prontos })),
      setores: agrupar((x) => setores.get(x.p.setor_id ?? "")?.nome ?? "Sem setor").sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]))
        .map(([nome, r]) => ({ nome, total: r.total, prontos: r.prontos })),
      aniversariantes: pol.filter((x) => x.p.data_nascimento?.slice(5, 7) === mes)
        .map((x) => ({ posto: x.posto, nome: x.nome, dia: Number(x.p.data_nascimento!.slice(8, 10)), peso: x.peso }))
        .sort((a, b) => a.dia - b.dia || a.peso - b.peso).map(({ peso: _p, ...r }) => { void _p; return r; }),
      ferias: ferias.sort((a, b) => a.inicio.localeCompare(b.inicio) || peso(a.nome) - peso(b.nome)),
      retornos: retornos.sort((a, b) => a.data.localeCompare(b.data) || peso(a.nome) - peso(b.nome)),
    };
  }
}

export function reiniciarDemo() {
  DemoBackend.reiniciar();
}

const URL_SB = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY_SB = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const backend: Backend = URL_SB && KEY_SB && !URL_SB.includes("SEU-PROJETO")
  ? new SupabaseBackend(createClient(URL_SB, KEY_SB))
  : new DemoBackend();

export type { EntregaItem };

function extensaoDoc(f: File) {
  return f.type === "application/pdf" ? "pdf" : (f.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
}
