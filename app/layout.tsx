import type { Metadata, Viewport } from "next";
import { getSettings } from "@/lib/data";
import "./globals.css";

/** Título da aba vem do nome da loja cadastrado no painel (serve para qualquer loja clonada). */
export async function generateMetadata(): Promise<Metadata> {
  try {
    const s = await getSettings();
    return { title: `${s.store_name} — Catálogo`, description: s.tagline || "Catálogo digital" };
  } catch {
    return { title: "Catálogo digital", description: "Catálogo digital" };
  }
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f172a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
