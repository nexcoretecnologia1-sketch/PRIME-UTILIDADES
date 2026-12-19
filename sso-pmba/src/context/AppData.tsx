import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { backend } from "@/lib/backend";
import type {
  Afastamento, DocumentoEmitido, Eleicao, Elogio, InscricaoCurso, EntregaItem, EntregaLote, Ferias, ModeloDocumento, Opm, Policial, PostoGrad,
  Sessao, Setor, TableName, Tabelas, TipoAfastamento, UnidadeArvore,
} from "@/lib/types";
import { mapaPostos, ordenarEfetivo, type MapaPostos } from "@/lib/hierarquia";
import { statusEfetivo, type Contexto } from "@/lib/status";
import { baixar, imagemParaDoc } from "@/lib/imagem";
import type { Cabecalho, Tabela, Texto } from "@/lib/documentos";
import { pode as podePerfil, type Acao } from "@/lib/permissoes";

type Dados = {
  postos_graduacoes: PostoGrad[];
  setores: Setor[];
  tipos_afastamento: TipoAfastamento[];
  policiais: Policial[];
  ferias: Ferias[];
  afastamentos: Afastamento[];
  entregas_lotes: EntregaLote[];
  entregas_itens: EntregaItem[];
  modelos_documentos: ModeloDocumento[];
  documentos_emitidos: DocumentoEmitido[];
  eleicoes: Eleicao[];
  elogios: Elogio[];
  inscricoes_cursos: InscricaoCurso[];
};
const TABELAS = ["postos_graduacoes", "setores", "tipos_afastamento", "policiais", "ferias", "afastamentos",
  "entregas_lotes", "entregas_itens", "modelos_documentos", "documentos_emitidos", "eleicoes", "elogios", "inscricoes_cursos"] as const;

/** Tabelas que o grande comando lê das subordinadas (o resto é sempre só da própria unidade) */
const CONSOLIDAVEIS = new Set<TableName>(["postos_graduacoes", "setores", "tipos_afastamento", "policiais", "ferias", "afastamentos"]);

/** "propria" = a unidade em que está (opera); "organico" = ela + subordinadas; ou o id de uma subordinada (consulta) */
export type Visao = "propria" | "organico" | string;

const VAZIO: Dados = Object.fromEntries(TABELAS.map((t) => [t, []])) as unknown as Dados;

export type Formato = "pdf" | "xlsx" | "docx";

export interface PedidoEmissao {
  tipo: string;               // PECULIO, MAPA_CET, ...
  titulo: string;
  subtitulo?: string;
  formato: Formato;
  arquivo: string;            // nome base do arquivo
  tabela?: Tabela;
  texto?: Texto;
  /** Gera o arquivo por conta própria (ex.: modelo Word anexado), recebendo o cabeçalho já numerado */
  gerar?: (cab: Cabecalho) => Promise<Blob>;
  policialId?: string | null;
  /** Não baixar automaticamente (ex.: geração em lote) */
  semBaixar?: boolean;
}

/** Pasta do arquivo de documentos por tipo */
export function categoriaDoc(tipo: string): string {
  if (tipo.startsWith("CURSO_")) return "Inscrições em Cursos";
  if (tipo === "MAPA_EFETIVO") return "Mapa de Efetivo";
  if (tipo.startsWith("CERTIDAO")) return "Certidões e Declarações";
  if (tipo.startsWith("MAPA")) return "Mapas CET / Substituição";
  return ({ PECULIO: "Pecúlio", FERIAS: "Férias", ANIVERSARIANTES: "Aniversariantes", ENTREGA: "Protocolo e Entregas",
    PLANO_FERIAS: "Férias", AFASTAMENTOS: "Afastamentos", TESTE: "Testes do padrão", ELOGIO: "Elogios", ELEICAO: "Eleição do PM Padrão", ESTATISTICA: "Estatísticas" } as Record<string, string>)[tipo] ?? "Outros";
}
const MIME: Record<Formato, string> = { pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };

interface Toast { id: number; msg: string; tipo: "ok" | "erro" | "info" }

interface Ctx extends Dados {
  modo: "supabase" | "demo";
  sessao: Sessao | null;
  opm: Opm | null;
  carregando: boolean;
  mp: MapaPostos;
  tiposMap: Map<string, TipoAfastamento>;
  setoresMap: Map<string, Setor>;
  polMap: Map<string, Policial>;
  efetivo: Policial[];               // SEMPRE ordenado pela hierarquia PMBA
  ctxStatus: Contexto;
  status: (p: Policial, data?: string) => string;
  fotoUrl: (p: Pick<Policial, "foto_url"> | undefined | null) => string | null;
  recarregar: (...t: TableName[]) => Promise<void>;
  recarregarSessao: () => Promise<void>;
  salvar: <T extends TableName>(t: T, row: Partial<Tabelas[T]>) => Promise<Tabelas[T]>;
  excluir: (t: TableName, id: string) => Promise<void>;
  salvarOpm: (patch: Partial<Opm>) => Promise<void>;
  emitir: (p: PedidoEmissao) => Promise<string | null>;
  toast: (msg: string, tipo?: Toast["tipo"]) => void;
  toasts: Toast[];
  /** Permissão do perfil logado (falsa para tudo fora da visão própria) */
  pode: (acao: Acao) => boolean;
  // Visão do grande comando
  visao: Visao;
  mudarVisao: (v: Visao) => Promise<void>;
  /** Unidades subordinadas diretas (vazio se a unidade atual não é grande comando) */
  subordinadas: UnidadeArvore[];
  /** Fora da visão própria: só consulta */
  somenteLeitura: boolean;
  /** Sigla da unidade de um registro, para o selo na visão do orgânico (null na visão de uma unidade só) */
  unidadeDe: (opmId: string | null | undefined) => string | null;
  rotuloVisao: string;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp fora do provedor");
  return c;
}

async function codigoVerificacao(txt: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [opm, setOpm] = useState<Opm | null>(null);
  const [dados, setDados] = useState<Dados>(VAZIO);
  const [carregando, setCarregando] = useState(true);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [visao, setVisao] = useState<Visao>("propria");
  const [unidades, setUnidades] = useState<UnidadeArvore[]>([]);
  // ids lidos na visão atual (null = própria unidade); ref para o recarregar não ficar com valor antigo
  const idsVisao = useRef<string[] | null>(null);

  const toast = useCallback((msg: string, tipo: Toast["tipo"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, tipo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipo === "erro" ? 6500 : 3500);
  }, []);

  const resolverFotos = useCallback(async (pols: Policial[]) => {
    const caminhos = pols.map((p) => p.foto_url).filter(Boolean) as string[];
    if (!caminhos.length) return;
    const urls = await backend.urlsFotos(caminhos);
    setFotos((f) => ({ ...f, ...urls }));
  }, []);

  const recarregar = useCallback(async (...ts: TableName[]) => {
    const lista = ts.length ? ts : [...TABELAS];
    const ids = idsVisao.current;
    const res = await Promise.all(lista.map((t) => (ids && CONSOLIDAVEIS.has(t) ? backend.listarDe(t, ids) : backend.listar(t))));
    setDados((d) => {
      const novo = { ...d } as Record<string, unknown>;
      lista.forEach((t, i) => { novo[t] = res[i]; });
      return novo as Dados;
    });
    const iPol = lista.indexOf("policiais");
    // fotos só da própria unidade (o comando não vê fotos e anexos das subordinadas)
    if (iPol >= 0 && !ids) resolverFotos(res[iPol] as Policial[]);
  }, [resolverFotos]);

  const recarregarSessao = useCallback(async () => {
    setCarregando(true);
    try {
      const s = await backend.sessao();
      setSessao(s);
      // ao entrar, sempre a visão própria
      idsVisao.current = null;
      setVisao("propria");
      if (s?.opmId && s.ativo && s.perfil && s.perfil !== "pm") {
        const o = await backend.opm();
        setOpm(o);
        setUnidades(o.tipo === "comando" ? await backend.unidades().catch(() => []) : []);
        await recarregar();
      } else {
        setOpm(null);
        setUnidades([]);
        setDados(VAZIO);
      }
    } catch (e) {
      toast((e as Error).message, "erro");
    } finally {
      setCarregando(false);
    }
  }, [recarregar, toast]);

  useEffect(() => { recarregarSessao(); }, [recarregarSessao]);

  const mp = useMemo(() => mapaPostos(dados.postos_graduacoes), [dados.postos_graduacoes]);
  const tiposMap = useMemo(() => new Map(dados.tipos_afastamento.map((t) => [t.id, t])), [dados.tipos_afastamento]);
  const setoresMap = useMemo(() => new Map(dados.setores.map((s) => [s.id, s])), [dados.setores]);
  const polMap = useMemo(() => new Map(dados.policiais.map((p) => [p.id, p])), [dados.policiais]);
  const efetivo = useMemo(() => ordenarEfetivo(dados.policiais, mp), [dados.policiais, mp]);
  const ctxStatus = useMemo<Contexto>(() => ({ afastamentos: dados.afastamentos, ferias: dados.ferias, tipos: tiposMap }),
    [dados.afastamentos, dados.ferias, tiposMap]);
  const status = useCallback((p: Policial, data?: string) => statusEfetivo(p, ctxStatus, data), [ctxStatus]);
  const fotoUrl = useCallback((p: Pick<Policial, "foto_url"> | undefined | null) => {
    const f = p?.foto_url;
    if (!f) return null;
    if (f.startsWith("data:") || f.startsWith("http")) return f;
    return fotos[f] ?? null;
  }, [fotos]);

  const somenteLeitura = visao !== "propria";
  const bloquear = useCallback(() => {
    if (idsVisao.current) throw new Error("Visão de consulta: volte para a visão própria para lançar ou alterar.");
  }, []);

  const salvar = useCallback(async <T extends TableName>(t: T, row: Partial<Tabelas[T]>) => {
    bloquear();
    const r = await backend.salvar(t, row);
    // atualizações de afastamento/férias mexem no status do Pecúlio (trigger no banco)
    await recarregar(t, ...(t === "afastamentos" || t === "ferias" ? (["policiais"] as TableName[]) : []));
    return r;
  }, [recarregar, bloquear]);

  const excluir = useCallback(async (t: TableName, id: string) => {
    bloquear();
    await backend.excluir(t, id);
    const dep: Partial<Record<TableName, TableName[]>> = {
      policiais: ["ferias", "afastamentos", "entregas_itens", "inscricoes_cursos"], entregas_lotes: ["entregas_itens"],
      afastamentos: ["policiais"], ferias: ["policiais"],
    };
    await recarregar(t, ...(dep[t] ?? []));
  }, [recarregar, bloquear]);

  const salvarOpm = useCallback(async (patch: Partial<Opm>) => {
    setOpm(await backend.salvarOpm(patch));
  }, []);

  const emitir = useCallback(async (p: PedidoEmissao) => {
    if (!opm) return null;
    try {
      const numero = await backend.registrarDocumento(p.tipo, p.titulo, p.formato, p.policialId);
      const emitidoEm = new Date();
      const [brasao, logo] = await Promise.all([imagemParaDoc(opm.brasao_url), imagemParaDoc(opm.logo_url)]);
      const cab: Cabecalho = {
        opm, numero, emitidoEm, titulo: p.titulo, subtitulo: p.subtitulo, brasao, logo,
        codigo: await codigoVerificacao(`${opm.id}|${numero}|${emitidoEm.toISOString()}`),
      };
      // jsPDF / docx / SheetJS só são carregados na primeira emissão
      const { docxTabela, docxTexto, pdfTabela, pdfTexto, xlsxTabela } = await import("@/lib/documentos");
      let blob: Blob;
      if (p.gerar) blob = await p.gerar(cab);
      else if (p.texto) blob = p.formato === "docx" ? await docxTexto(cab, p.texto) : pdfTexto(cab, p.texto);
      else if (p.tabela) {
        blob = p.formato === "pdf" ? pdfTabela(cab, p.tabela) : p.formato === "xlsx" ? xlsxTabela(cab, p.tabela) : await docxTabela(cab, p.tabela);
      } else throw new Error("Nada para emitir");
      const seguro = p.arquivo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "_");
      const nome = `${seguro}_${numero.replace("/", "-")}.${p.formato}`;
      if (!p.semBaixar) baixar(blob, nome);
      // guarda uma cópia no Arquivo (pesquisa e backup)
      let arquivado = true;
      try {
        const pasta = categoriaDoc(p.tipo).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "_");
        const arq = new Blob([blob], { type: MIME[p.formato] });
        const caminho = await backend.enviarArquivo(`docs/${numero.split("/")[1]}/${pasta}/${nome}`, arq);
        await backend.anexarArquivoDocumento(numero, caminho, nome, arq.size);
      } catch { arquivado = false; }
      toast(arquivado ? `Documento nº ${numero} emitido (${p.formato.toUpperCase()}) e guardado no Arquivo.`
        : `Documento nº ${numero} emitido, mas não foi possível guardar a cópia no Arquivo.`, arquivado ? "ok" : "info");
      recarregar("documentos_emitidos");
      return numero;
    } catch (e) {
      toast(`Falha ao emitir: ${(e as Error).message}`, "erro");
      return null;
    }
  }, [opm, recarregar, toast]);

  const pode = useCallback((a: Acao) => !somenteLeitura && podePerfil(sessao?.ativo ? sessao.perfil : null, a), [sessao, somenteLeitura]);

  const subordinadas = useMemo(() => (opm ? unidades.filter((u) => u.parent_id === opm.id) : []), [unidades, opm]);
  const siglas = useMemo(() => new Map(unidades.map((u) => [u.id, u.sigla || u.nome_oficial])), [unidades]);
  const mudarVisao = useCallback(async (v: Visao) => {
    if (!opm) return;
    idsVisao.current = v === "propria" ? null : v === "organico" ? [opm.id, ...subordinadas.map((u) => u.id)] : [v];
    setVisao(v);
    try { await recarregar(...CONSOLIDAVEIS); } catch (e) { toast((e as Error).message, "erro"); }
  }, [opm, subordinadas, recarregar, toast]);
  const unidadeDe = useCallback((id: string | null | undefined) => (visao === "organico" && id ? siglas.get(id) ?? "—" : null), [visao, siglas]);
  const rotuloVisao = visao === "propria" ? `${opm?.sigla || opm?.nome_oficial || ""} (própria)`
    : visao === "organico" ? `Todo o orgânico (${1 + subordinadas.length} unidades)` : siglas.get(visao) ?? "";

  const valor: Ctx = {
    ...dados, modo: backend.modo, sessao, opm, carregando, mp, tiposMap, setoresMap, polMap, efetivo, ctxStatus, status, fotoUrl,
    recarregar, recarregarSessao, salvar, excluir, salvarOpm, emitir, toast, toasts, pode,
    visao, mudarVisao, subordinadas, somenteLeitura, unidadeDe, rotuloVisao,
  };
  return <AppCtx.Provider value={valor}>{children}</AppCtx.Provider>;
}
