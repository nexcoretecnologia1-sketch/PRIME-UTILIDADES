import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import fs from "node:fs";

/** Em desenvolvimento, /api/manifest (função da Vercel) devolve o manifesto padrão. */
const manifestoLocal: Plugin = {
  name: "gpe-manifesto-local",
  configureServer(server) {
    server.middlewares.use("/api/manifest", (_req, res) => {
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      res.end(fs.readFileSync(path.resolve(__dirname, "public/manifest.webmanifest")));
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), manifestoLocal],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  build: { chunkSizeWarningLimit: 2500 },
});
