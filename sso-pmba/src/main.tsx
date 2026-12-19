import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/inter";
import "./index.css";
import App from "./App";
import { AppProvider } from "./context/AppData";
import { carregarIconeSistema } from "./lib/iconeSistema";

// ícone definido pelo Desenvolvedor: aba do navegador e "Adicionar à Tela de Início" do iPhone
carregarIconeSistema();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);

// aplicativo instalável (PWA): só no site publicado
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => undefined); });
}
