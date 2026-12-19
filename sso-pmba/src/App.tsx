import { lazy, Suspense } from "react";
import { PrimeiroAcesso } from "./components/DefinirSenha";
import { Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useApp } from "./context/AppData";
import { InicioDesenvolvedor, Layout } from "./components/Layout";
import Login from "./pages/Login";
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Peculio = lazy(() => import("./pages/Peculio"));
const Importacao = lazy(() => import("./pages/Importacao"));
const Mapas = lazy(() => import("./pages/Mapas"));
const Ferias = lazy(() => import("./pages/Ferias"));
const Afastamentos = lazy(() => import("./pages/Afastamentos"));
const Entregas = lazy(() => import("./pages/Entregas"));
const EntregaTerminal = lazy(() => import("./pages/EntregaTerminal"));
const Certidoes = lazy(() => import("./pages/Certidoes"));
const Relatorios = lazy(() => import("./pages/Relatorios"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));
const Portal = lazy(() => import("./pages/Portal"));
const Usuarios = lazy(() => import("./pages/Usuarios"));
const PortalPM = lazy(() => import("./pages/PortalPM"));
const Estatisticas = lazy(() => import("./pages/Estatisticas"));
const ModoTv = lazy(() => import("./pages/ModoTv"));
const Eleicoes = lazy(() => import("./pages/Eleicoes"));
const Votacao = lazy(() => import("./pages/Votacao"));
const Elogios = lazy(() => import("./pages/Elogios"));
const Arquivos = lazy(() => import("./pages/Arquivos"));
const Cursos = lazy(() => import("./pages/Cursos"));
const MapaEfetivo = lazy(() => import("./pages/MapaEfetivo"));
const Unidades = lazy(() => import("./pages/Unidades"));

export default function App() {
  const { sessao, opm, carregando } = useApp();
  return (
    <Suspense fallback={<Carregando />}>
    <Routes>
      {/* Portal público do PM (link enviado por WhatsApp) */}
      <Route path="/portal/:token" element={<Portal />} />
      {/* Modo TV público (somente leitura) para a TV corporativa */}
      <Route path="/tv/:token" element={<ModoTv />} />
      <Route path="/eleicao/:token" element={<Votacao />} />
      <Route path="*" element={
        abrirPortalInstalado(!!sessao, carregando) ? <Navigate to={localStorage.getItem("gpe-portal")!} replace /> :
        carregando ? (
          <div className="grid min-h-dvh place-items-center bg-storm-dark text-caqui-100"><Loader2 className="size-8 animate-spin" /></div>
        ) : sessao?.ativo && sessao.perfil === "desenvolvedor" && !opm ? (sessao.trocarSenha ? <PrimeiroAcesso /> : <InicioDesenvolvedor />)
        : !sessao || !opm || !sessao.ativo ? <Login /> : sessao.trocarSenha ? <PrimeiroAcesso /> : <AreaRestrita />
      } />
    </Routes>
    </Suspense>
  );
}

/** App instalado pelo PM a partir do Portal: sem login de gestor, abre direto no Portal da unidade */
function abrirPortalInstalado(logado: boolean, carregando: boolean) {
  if (carregando || logado || location.pathname !== "/" || !new URLSearchParams(location.search).has("origem")) return false;
  try { return !!localStorage.getItem("gpe-portal"); } catch { return false; }
}

function Carregando() {
  return <div className="grid min-h-[50vh] place-items-center text-caqui"><Loader2 className="size-7 animate-spin" /></div>;
}

function AreaRestrita() {
  const { pode } = useApp();
  return (
    <Routes>
      <Route path="/entregas/:id/terminal" element={<EntregaTerminal />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="peculio" element={<Peculio />} />
        <Route path="importacao" element={<Importacao />} />
        <Route path="mapas" element={<Mapas />} />
        <Route path="mapa-efetivo" element={<MapaEfetivo />} />
        <Route path="cursos" element={<Cursos />} />
        <Route path="ferias" element={<Ferias />} />
        <Route path="afastamentos" element={<Afastamentos />} />
        <Route path="entregas" element={<Entregas />} />
        <Route path="entregas/:id" element={<Entregas />} />
        <Route path="certidoes" element={<Certidoes />} />
        <Route path="relatorios" element={<Relatorios />} />
        <Route path="eleicoes" element={<Eleicoes />} />
        <Route path="elogios" element={<Elogios />} />
        <Route path="arquivos" element={<Arquivos />} />
        <Route path="portal-pm" element={<PortalPM />} />
        <Route path="estatisticas" element={<Estatisticas />} />
        <Route path="configuracoes" element={pode("configurar") ? <Configuracoes /> : <Navigate to="/" replace />} />
        <Route path="usuarios" element={pode("usuarios") ? <Usuarios /> : <Navigate to="/" replace />} />
        <Route path="unidades" element={pode("unidades") ? <Unidades /> : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
