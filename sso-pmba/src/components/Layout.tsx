import { lazy, useEffect, useMemo, useState, type ReactNode } from "react";
import { useIconeSistema } from "@/lib/iconeSistema";
import type { UnidadeArvore } from "@/lib/types";
import { emArvore, rotuloUnidade } from "@/lib/unidades";
const Unidades = lazy(() => import("@/pages/Unidades"));
import { AlterarSenha } from "./DefinirSenha";
import { InstalarApp } from "./InstalarApp";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  GraduationCap, Sheet, KeyRound, Link2, PieChart,
  Bell, CalendarDays, ClipboardSignature, FileBadge2, FileUp, LayoutDashboard, LogOut, Map, Menu, PackageCheck,
  Settings, Stethoscope, Users, X, BarChart3, ShieldAlert, UserCog, Tv, Sun, Moon, Archive, Award, Medal, Network, Undo2, Eye,
} from "lucide-react";
import { NOME_PERFIL, pode as podePerfil, type Acao } from "@/lib/permissoes";
import { useApp } from "@/context/AppData";
import { cx, Toasts } from "./ui";
import { backend, reiniciarDemo } from "@/lib/backend";
import { addDias, diffDias, fmtData, hojeISO } from "@/lib/format";
import { statusFerias } from "@/lib/status";
import { SISTEMA_NOME_PADRAO, SISTEMA_SIGLA_PADRAO } from "../lib/marca";
import { useTema } from "@/lib/tema";
import { pendenciasCadastro } from "@/lib/status";

const MENU: { to: string; rotulo: string; icone: typeof Users; grupo?: string; acao?: Acao }[] = [
  { to: "/", rotulo: "Painel", icone: LayoutDashboard },
  { to: "/peculio", rotulo: "Pecúlio Digital", icone: Users, grupo: "Efetivo" },
  { to: "/importacao", rotulo: "Importação em Massa", icone: FileUp },
  { to: "/portal-pm", rotulo: "Portal do PM", icone: Link2 },
  { to: "/mapas", rotulo: "Mapas CET / Substituição", icone: Map, grupo: "Gestão" },
  { to: "/mapa-efetivo", rotulo: "Mapa de Efetivo mensal", icone: Sheet },
  { to: "/ferias", rotulo: "Plano de Férias", icone: CalendarDays },
  { to: "/afastamentos", rotulo: "Afastamentos", icone: Stethoscope },
  { to: "/entregas", rotulo: "Protocolo e Entregas", icone: PackageCheck },
  { to: "/certidoes", rotulo: "Certidões", icone: FileBadge2, grupo: "Documentos" },
  { to: "/cursos", rotulo: "Inscrições em Cursos", icone: GraduationCap },
  { to: "/relatorios", rotulo: "Relatórios", icone: BarChart3 },
  { to: "/estatisticas", rotulo: "Estatísticas do Efetivo", icone: PieChart },
  { to: "/arquivos", rotulo: "Arquivo de Documentos", icone: Archive },
  { to: "/eleicoes", rotulo: "Eleição do PM Padrão", icone: Award, grupo: "Valorização" },
  { to: "/elogios", rotulo: "Elogios", icone: Medal },
  { to: "/configuracoes", rotulo: "Configurações da OPM", icone: Settings, grupo: "Sistema", acao: "configurar" },
  { to: "/usuarios", rotulo: "Usuários e Acessos", icone: UserCog, acao: "usuarios" },
  { to: "/unidades", rotulo: "Unidades", icone: Network, acao: "unidades" },
];

/** Telas com visão consolidada do grande comando (as demais são só da própria unidade) */
export const CONSOLIDADAS = new Set(["/", "/peculio", "/ferias", "/afastamentos", "/mapa-efetivo", "/estatisticas", "/relatorios"]);

export interface Alerta { texto: string; detalhe?: string; to: string; nivel: "alto" | "medio" }

export function useAlertas(): Alerta[] {
  const { efetivo, afastamentos, ferias, tiposMap, polMap, mp } = useApp();
  return useMemo(() => {
    const hoje = hojeISO();
    const out: Alerta[] = [];
    const pend = efetivo.filter((p) => p.situacao_cadastro === "aguardando_conferencia").length;
    if (pend) out.push({ texto: `${pend} cadastro(s) aguardando conferência do RH`, to: "/peculio?situacao=pendente", nivel: "alto" });
    const semFoto = efetivo.filter((p) => pendenciasCadastro(p, mp).includes("Foto 3x4")).length;
    if (semFoto) out.push({ texto: `${semFoto} cadastro(s) pendente(s) de foto 3x4`, detalhe: "O cadastro foi aceito; falta a foto", to: "/peculio?alerta=foto", nivel: "medio" });
    const ana = ferias.filter((f) => f.status === "Aguardando Análise").length;
    if (ana) out.push({ texto: `${ana} solicitação(ões) de férias aguardando análise`, to: "/ferias?status=Aguardando%20An%C3%A1lise", nivel: "medio" });
    for (const a of afastamentos) {
      const ret = addDias(a.data_fim, 1);
      const d = diffDias(hoje, ret);
      if (d >= 0 && d <= 3) {
        const p = polMap.get(a.policial_id);
        out.push({ texto: `Retorno ${d === 0 ? "HOJE" : `em ${d} dia(s)`}: ${p ? `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_guerra ?? p.nome_completo}` : "—"}`,
          detalhe: `${tiposMap.get(a.tipo_id)?.nome} • retorno ${fmtData(ret)}`, to: "/afastamentos", nivel: "alto" });
      }
    }
    for (const f of ferias) {
      if (statusFerias(f) !== "Em Férias" || !f.data_inicio || !f.dias) continue;
      const ret = addDias(f.data_inicio, f.dias);
      const d = diffDias(hoje, ret);
      if (d >= 0 && d <= 3) {
        const p = polMap.get(f.policial_id);
        out.push({ texto: `Retorno de férias em ${d} dia(s): ${p?.nome_guerra ?? p?.nome_completo ?? ""}`, detalhe: `retorno ${fmtData(ret)}`, to: "/ferias", nivel: "medio" });
      }
    }
    const cnhVenc = efetivo.filter((p) => p.cnh_validade && p.cnh_validade < hoje && p.recebe_cet).length;
    if (cnhVenc) out.push({ texto: `${cnhVenc} motorista(s) com CET e CNH vencida`, to: "/peculio?alerta=cnh", nivel: "alto" });
    return out;
  }, [efetivo, afastamentos, ferias, tiposMap, polMap, mp]);
}

export function Layout() {
  const iconeSis = useIconeSistema();
  const { opm, sessao, toasts, modo, recarregarSessao, somenteLeitura } = useApp();
  // o menu segue o perfil (na visão de consulta as telas só da própria unidade mostram um aviso)
  const menu_ = MENU.filter((m) => !m.acao || podePerfil(sessao?.perfil, m.acao));
  // o título do grupo fica no primeiro item visível do grupo
  const itens = menu_.map((m) => ({ ...m, grupo: m.grupo ?? (MENU.slice(0, MENU.indexOf(m)).reverse().find((x) => x.grupo)?.grupo) }))
    .map((m, i, arr) => ({ ...m, grupo: i === 0 || arr[i - 1].grupo !== m.grupo ? m.grupo : undefined }));
  const [menu, setMenu] = useState(false);
  const [sino, setSino] = useState(false);
  const [senha, setSenha] = useState(false);
  const alertas = useAlertas();
  const nav = useNavigate();
  const tema = useTema();

  const marca = (
    <div className="flex items-center gap-3 px-4 py-5">
      {opm?.logo_url
        ? <img src={opm.logo_url} alt="Logo da unidade" className="size-11 rounded-lg bg-white/10 object-contain p-0.5" />
        : <img src={iconeSis} alt="" className="size-11" />}
      <div className="min-w-0">
        <p className="text-lg font-extrabold leading-none tracking-wide text-white">{opm?.sistema_sigla || SISTEMA_SIGLA_PADRAO}</p>
        <p className="truncate text-[11px] font-medium text-caqui-200">{opm?.sigla ?? opm?.nome_oficial}</p>
      </div>
    </div>
  );

  const links = (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
      {itens.map((m) => (
        <div key={m.to}>
          {m.grupo && <p className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-caqui-claro">{m.grupo}</p>}
          <NavLink to={m.to} end={m.to === "/"} onClick={() => setMenu(false)}
            className={({ isActive }) => cx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive ? "bg-caqui text-white shadow-sm" : "text-caqui-100 hover:bg-storm hover:text-white")}>
            <m.icone className="size-[18px] shrink-0" />
            <span className="flex-1">{m.rotulo}</span>
            {somenteLeitura && !CONSOLIDADAS.has(m.to) && <span className="text-[9px] font-bold uppercase tracking-wide text-caqui-claro" title="Só da própria unidade">própria</span>}
          </NavLink>
        </div>
      ))}
    </nav>
  );

  const rodape = (
    <div className="border-t border-white/10 p-3">
      <p className="truncate px-2 text-sm font-semibold text-white">{sessao?.nome || sessao?.email}</p>
      <p className="truncate px-2 text-[11px] text-caqui-200">{sessao?.perfil ? NOME_PERFIL[sessao.perfil] : ""}{sessao?.nome ? ` • ${sessao.email}` : ""}</p>
      <button onClick={() => setSenha(true)} className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-caqui-100 hover:bg-storm">
        <KeyRound className="size-4" /> Alterar minha senha
      </button>
      <button onClick={async () => { await backend.sair(); await recarregarSessao(); nav("/"); }}
        className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-caqui-100 hover:bg-storm">
        <LogOut className="size-4" /> Sair
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-storm-dark lg:flex">{marca}{links}{rodape}</aside>
      {/* Sidebar mobile */}
      {menu && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-storm-dark shadow-xl">
            <button className="absolute right-3 top-5 text-white" onClick={() => setMenu(false)} aria-label="Fechar menu"><X /></button>
            {marca}{links}{rodape}
          </aside>
        </div>
      )}

      <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-caqui-100 bg-white/90 px-4 backdrop-blur">
        <button className="lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menu"><Menu className="text-storm-dark" /></button>
        <div className="min-w-0 flex-1">
          <SeletorUnidade />
          <p className="truncate text-[11px] text-caqui-claro">{opm?.sistema_nome || SISTEMA_NOME_PADRAO}{opm?.cpr ? ` • ${opm.cpr}` : ""}</p>
        </div>
        {modo === "demo" && (
          <button onClick={() => { if (confirm("Apagar os dados da demonstração e recomeçar?")) { reiniciarDemo(); location.reload(); } }}
            className="hidden rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 sm:block" title="Clique para reiniciar a demonstração">
            MODO DEMONSTRAÇÃO • dados fictícios
          </button>
        )}
        <div className="relative">
          <button onClick={() => setSino(!sino)} className="relative rounded-lg p-2 text-storm-dark hover:bg-caqui-50" aria-label={`${alertas.length} alertas`}>
            <Bell className="size-5" />
            {alertas.length > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-red-600 text-[10px] font-bold text-white">{alertas.length}</span>}
          </button>
          {sino && (
            <div className="absolute right-0 top-11 w-80 overflow-hidden rounded-xl border border-caqui-100 bg-white shadow-xl">
              <p className="bg-storm-dark px-4 py-2.5 text-sm font-semibold text-white">Alertas do RH</p>
              <ul className="max-h-96 divide-y divide-caqui-100 overflow-y-auto">
                {alertas.length === 0 && <li className="p-4 text-sm text-caqui-claro">Nenhum alerta no momento.</li>}
                {alertas.map((a, i) => (
                  <li key={i}>
                    <button onClick={() => { setSino(false); nav(a.to); }} className="flex w-full gap-2 p-3 text-left hover:bg-fundo">
                      <ShieldAlert className={cx("mt-0.5 size-4 shrink-0", a.nivel === "alto" ? "text-red-600" : "text-amber-600")} />
                      <span><span className="block text-sm font-medium text-storm-dark">{a.texto}</span>
                        {a.detalhe && <span className="text-xs text-caqui-claro">{a.detalhe}</span>}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <button onClick={tema.alternar} className="rounded-lg p-2 text-storm-dark hover:bg-caqui-50"
          title={tema.escuro ? "Mudar para o tema claro" : "Mudar para o tema escuro"} aria-label={tema.escuro ? "Tema claro" : "Tema escuro"}>
          {tema.escuro ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        <InstalarApp className="hidden sm:inline-flex" />
        {opm?.tv_ativo && (
          <a href={`/tv/${opm.tv_token}`} target="_blank" rel="noreferrer" title="Abrir o Modo TV (painel para a TV corporativa)"
            className="hidden items-center gap-1.5 rounded-lg border border-caqui-200 px-3 py-1.5 text-sm font-semibold text-storm-dark hover:bg-caqui-50 md:flex">
            <Tv className="size-4" /> Modo TV
          </a>
        )}
        <NavLink to="/entregas" className="hidden items-center gap-1.5 rounded-lg bg-caqui px-3 py-1.5 text-sm font-semibold text-white hover:bg-storm md:flex">
          <ClipboardSignature className="size-4" /> Assinaturas
        </NavLink>
      </header>

      <FaixaConsulta />
      <main className="mx-auto max-w-[1400px] p-4 md:p-6">
        <Outlet />
      </main>
      <Toasts itens={toasts} />
      <AlterarSenha aberto={senha} aoFechar={() => setSenha(false)} />
    </div>
  );
}

/** Seletor único do topo.
 *  Grande comando: própria (opera) / todo o orgânico / cada subordinada (consulta).
 *  Administrador/Desenvolvedor operando em outra unidade: troca da unidade de trabalho. */
function SeletorUnidade() {
  const { opm, sessao, toast, visao, mudarVisao, subordinadas } = useApp();
  const gestorGeral = sessao?.perfil === "admin" || sessao?.perfil === "desenvolvedor";
  const [lista, setLista] = useState<UnidadeArvore[]>([]);
  const comando = opm?.tipo === "comando";
  useEffect(() => { if (gestorGeral && !comando) backend.unidades().then(setLista).catch(() => setLista([])); }, [gestorGeral, comando]);
  const fora = !!sessao?.lotacaoId && sessao.opmId !== sessao.lotacaoId;
  const operar = async (id: string | null) => {
    try { await backend.definirUnidadeAtiva(id); location.assign("/"); } catch (e) { toast((e as Error).message, "erro"); }
  };
  const botaoDev = sessao?.perfil === "desenvolvedor" && (
    <button onClick={() => operar(null)} title="Sair desta unidade e voltar ao painel do Desenvolvedor"
      className="hidden shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-storm hover:bg-caqui-50 sm:flex">
      <Undo2 className="size-3.5" /> Painel do Desenvolvedor
    </button>
  );
  const sigla = (u: { sigla: string | null; nome_oficial: string }) => u.sigla || u.nome_oficial;

  if (comando && subordinadas.length) {
    return (
      <div className="flex min-w-0 items-center gap-2">
        <select aria-label="Visão: própria unidade, todo o orgânico ou uma subordinada" value={visao} data-testid="seletor-visao"
          onChange={(e) => mudarVisao(e.target.value)}
          className={cx("min-w-0 max-w-full truncate rounded-lg border bg-white py-1 pl-2 pr-7 text-sm font-semibold text-storm-dark",
            visao === "propria" ? "border-caqui-200" : "border-sky-400 bg-sky-50")}>
          <option value="propria">{opm ? sigla(opm) : ""} (própria)</option>
          <option value="organico">Todo o orgânico ({1 + subordinadas.length} unidades)</option>
          <optgroup label="Unidades subordinadas (consulta)">
            {subordinadas.map((u) => <option key={u.id} value={u.id}>{sigla(u)}</option>)}
          </optgroup>
        </select>
        {botaoDev}
      </div>
    );
  }
  if (!gestorGeral || (lista.length < 2 && sessao?.perfil !== "desenvolvedor")) return <p className="truncate text-sm font-semibold text-storm-dark">{opm?.nome_oficial}</p>;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <select aria-label="Unidade em que você está trabalhando" value={opm?.id ?? ""} onChange={(e) => operar(e.target.value === sessao?.lotacaoId ? null : e.target.value)}
        className={cx("min-w-0 max-w-full truncate rounded-lg border bg-white py-1 pl-2 pr-7 text-sm font-semibold text-storm-dark",
          fora ? "border-amber-400 bg-amber-50" : "border-caqui-200")}>
        {emArvore(lista).map((u) => (
          <option key={u.id} value={u.id}>{"\u00a0\u00a0".repeat(u.nivel)}{rotuloUnidade(u)}{u.id === sessao?.lotacaoId ? " (lotação)" : ""}</option>
        ))}
      </select>
      {botaoDev}
      {fora && (
        <button onClick={() => operar(null)} title="Voltar a trabalhar na sua unidade de lotação"
          className="hidden shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50 sm:flex">
          <Undo2 className="size-3.5" /> Voltar à lotação
        </button>
      )}
    </div>
  );
}

/** Faixa da visão de consulta (orgânico ou subordinada) */
function FaixaConsulta() {
  const { visao, mudarVisao, rotuloVisao, sessao, modo, toast } = useApp();
  if (visao === "propria") return null;
  const operarSub = visao !== "organico" && modo !== "demo" && (sessao?.perfil === "admin" || sessao?.perfil === "desenvolvedor");
  return (
    <div className="no-print sticky top-14 z-10 flex flex-wrap items-center gap-2 border-b border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-900" data-testid="faixa-consulta">
      <Eye className="size-4 shrink-0" />
      <span className="min-w-0 flex-1"><strong>Visão de consulta: {rotuloVisao}.</strong> Lançamentos e alterações só na visão própria. Fotos, anexos e documentos ficam com cada unidade.</span>
      {operarSub && (
        <button onClick={async () => { try { await backend.definirUnidadeAtiva(visao); location.assign("/"); } catch (e) { toast((e as Error).message, "erro"); } }}
          className="rounded-lg border border-sky-300 bg-white px-3 py-1 text-xs font-semibold hover:bg-sky-100">Operar nesta unidade</button>
      )}
      <button onClick={() => mudarVisao("propria")} className="rounded-lg bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-800">Voltar à visão própria</button>
    </div>
  );
}

/** Desenvolvedor sem unidade escolhida: vê todas as unidades e escolhe onde trabalhar */
export function InicioDesenvolvedor() {
  const iconeSis = useIconeSistema();
  const { sessao, recarregarSessao, toasts } = useApp();
  return (
    <div className="min-h-dvh bg-fundo">
      <header className="flex h-14 items-center gap-3 bg-storm-dark px-4 text-white">
        <img src={iconeSis} alt="" className="size-8" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{SISTEMA_SIGLA_PADRAO} • Painel do Desenvolvedor</p>
          <p className="truncate text-[11px] text-caqui-200">{sessao?.email} • escolha uma unidade em “Trabalhar nesta” ou crie um grande comando</p>
        </div>
        <button onClick={async () => { await backend.sair(); await recarregarSessao(); }}
          className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-caqui-100 hover:bg-storm"><LogOut className="size-4" /> Sair</button>
      </header>
      <main className="mx-auto max-w-[1400px] p-4 md:p-6"><Unidades /></main>
      <Toasts itens={toasts} />
    </div>
  );
}

export function TelaCheia({ children }: { children: ReactNode }) {
  const { toasts } = useApp();
  return <div className="min-h-dvh bg-fundo">{children}<Toasts itens={toasts} /></div>;
}
