// Camada de dados: Supabase (produção) ou navegador (modo demonstração).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  Carimbo, DocumentoEmitido, EntregaItem, Opm, Perfil, Policial, PortalAcesso, PortalInfo,
  ResultadoAssinatura, Sessao, TableName, Tabelas,
} from "./types";
import { criarDemo, type DemoDB } from "./demoSeed";
import { addDias, soDigitos, uid } from "./format";
import { lerArquivo } from "./imagem";

export interface Backend {
  modo: "supabase" | "demo";
  sessao(): Promise<Sessao | null>;
  entrar(email: string, senha: string): Promise<void>;
  cadastrar(email: string, senha: string): Promise<void>;
  sair(): Promise<void>;
  criarOpmInicial(nome: string, sigla: string): Promise<void>;
  opm(): Promise<Opm>;
  salvarOpm(patch: Partial<Opm>): Promise<Opm>;
  listar<T extends TableName>(t: T): Promise<Tabelas[T][]>;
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
  portalAssinar(token: string, matricula: string, cpf: string, itemId: string, pin: string): Promise<ResultadoAssinatura>;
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
    const { data: perfil } = await this.sb.from("usuarios").select("opm_id, perfil").eq("id", u.id).maybeSingle();
    this.opmId = perfil?.opm_id ?? null;
    return { userId: u.id, email: u.email ?? "", opmId: this.opmId, perfil: (perfil?.perfil as Perfil) ?? null };
  }
  async entrar(email: string, senha: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password: senha });
    if (error) throw new Error(error.message === "Invalid login credentials" ? "E-mail ou senha inválidos" : error.message);
  }
  async cadastrar(email: string, senha: string) {
    const { error } = await this.sb.auth.signUp({ email, password: senha });
    if (error) throw error;
  }
  async sair() { await this.sb.auth.signOut(); }
  async criarOpmInicial(nome: string, sigla: string) {
    const { error } = await this.sb.rpc("criar_opm_inicial", { p_nome: nome, p_sigla: sigla });
    if (error) throw error;
  }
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
      const { data, error } = await this.sb.from(t).select("*").range(de, de + 999);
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
  async portalAssinar(token: string, matricula: string, cpf: string, itemId: string, pin: string) {
    const { data, error } = await this.sb.rpc("portal_assinar", { p_token: token, p_matricula: matricula, p_cpf: cpf, p_item: itemId, p_pin: pin });
    if (error) return { erro: error.message };
    return data as ResultadoAssinatura;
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
    return sessionStorage.getItem("sso-demo-sessao")
      ? { userId: "demo", email: "gestor@demo", opmId: this.db.opm.id, perfil: "admin" }
      : null;
  }
  async entrar() { sessionStorage.setItem("sso-demo-sessao", "1"); }
  async cadastrar() { sessionStorage.setItem("sso-demo-sessao", "1"); }
  async sair() { sessionStorage.removeItem("sso-demo-sessao"); }
  async criarOpmInicial() {}
  async opm() { return structuredClone(this.db.opm); }
  async salvarOpm(patch: Partial<Opm>) {
    this.db.opm = { ...this.db.opm, ...patch, id: this.db.opm.id };
    this.gravar();
    return structuredClone(this.db.opm);
  }
  async listar<T extends TableName>(t: T) {
    await this.pronto;
    return structuredClone(this.db[t]) as unknown as Tabelas[T][];
  }
  async salvar<T extends TableName>(t: T, row: Partial<Tabelas[T]>) {
    const lista = this.db[t] as unknown as Record<string, unknown>[];
    const r = { ...(row as Record<string, unknown>) };
    if (t === "policiais") {
      const dup = lista.find((x) => x.matricula === r.matricula && x.id !== r.id);
      if (dup) throw new Error("Registro duplicado (ex.: matrícula já cadastrada nesta unidade).");
    }
    if (t === "entregas_itens" && r.id) {
      // carimbo só pela assinatura (mesma proteção do banco)
      delete r.assinado_em; delete r.hash; delete r.carimbo; delete r.canal;
    }
    let final: Record<string, unknown>;
    const idx = r.id ? lista.findIndex((x) => x.id === r.id) : -1;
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
      const existente = t === "policiais"
        ? lista.find((x) => x.matricula === r.matricula)
        : lista.find((x) => x.id === r.id);
      if (existente) Object.assign(existente, r, { id: existente.id });
      else lista.push({ ...r, id: r.id ?? uid(), opm_id: this.db.opm.id, created_at: new Date().toISOString() });
    }
    this.gravar();
  }
  async excluir(t: TableName, id: string) {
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
      postos: this.db.postos_graduacoes.filter((p) => p.ativo).sort((a, b) => a.peso - b.peso).map(({ id, sigla, peso }) => ({ id, sigla, peso })),
      setores: this.db.setores.filter((s) => s.ativo).map(({ id, nome }) => ({ id, nome })),
    };
  }
  private acharPortal(token: string, matricula: string, cpf: string): Policial | undefined {
    if (token !== this.db.opm.portal_token || !this.db.opm.portal_ativo) return undefined;
    return this.db.policiais.find((p) => p.matricula === matricula.trim() && soDigitos(p.cpf) === soDigitos(cpf));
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
    const mat = String(d.matricula ?? "").trim(), cpf = String(d.cpf ?? "");
    if (!mat || soDigitos(cpf).length !== 11) throw new Error("Matrícula e CPF são obrigatórios");
    let p = this.db.policiais.find((x) => x.matricula === mat);
    if (p && soDigitos(p.cpf) !== soDigitos(cpf)) throw new Error("Matrícula já cadastrada com outro CPF. Procure a P1.");
    const campos = ["nome_completo", "nome_guerra", "posto_id", "rg", "data_nascimento", "data_admissao", "tipo_sanguineo", "telefone",
      "email", "cep", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "setor_id", "cnh_numero", "cnh_categoria", "cnh_validade", "foto_url"];
    const dados: Record<string, unknown> = {};
    for (const c of campos) if (c in d) dados[c] = d[c] === "" ? null : d[c];
    if (dados.nome_completo) dados.nome_completo = String(dados.nome_completo).toUpperCase();
    if (dados.nome_guerra) dados.nome_guerra = String(dados.nome_guerra).toUpperCase();
    if (!dados.foto_url) delete dados.foto_url;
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
  async portalAssinar(token: string, matricula: string, cpf: string, itemId: string, pin: string) {
    const p = this.acharPortal(token, matricula, cpf);
    const item = this.db.entregas_itens.find((i) => i.id === itemId);
    if (!p || !item || item.policial_id !== p.id) return { erro: "Acesso negado" };
    return this.assinar(itemId, pin, "link");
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
