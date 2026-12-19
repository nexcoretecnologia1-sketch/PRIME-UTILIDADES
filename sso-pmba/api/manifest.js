// GPE — manifesto do aplicativo instalável com o ícone definido pelo Desenvolvedor (tabela pública sistema_config).
// Sem configuração, sem rede ou com erro, devolve os ícones padrão (escudo).
// Cópia de public/manifest.webmanifest (mantenha as duas iguais)
const padrao = {
  "id": "/",
  "name": "GPE — Gestão de Pessoal e Efetivo",
  "short_name": "GPE",
  "description": "Pecúlio, férias, afastamentos, documentos e Portal do PM da unidade.",
  "lang": "pt-BR",
  "start_url": "/?origem=app",
  "scope": "/",
  "display": "standalone",
  "display_override": [
    "window-controls-overlay",
    "standalone"
  ],
  "orientation": "any",
  "background_color": "#F7F6F4",
  "theme_color": "#4A463C",
  "categories": [
    "business",
    "productivity"
  ],
  "icons": [
    {
      "src": "/icons/icon-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/icons/icon-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/icons/maskable-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    },
    {
      "src": "/escudo.svg",
      "sizes": "any",
      "type": "image/svg+xml",
      "purpose": "any"
    }
  ],
  "shortcuts": [
    {
      "name": "Pecúlio Digital",
      "url": "/peculio",
      "icons": [
        {
          "src": "/icons/icon-192.png",
          "sizes": "192x192"
        }
      ]
    },
    {
      "name": "Plano de Férias",
      "url": "/ferias",
      "icons": [
        {
          "src": "/icons/icon-192.png",
          "sizes": "192x192"
        }
      ]
    },
    {
      "name": "Arquivo de Documentos",
      "url": "/arquivos",
      "icons": [
        {
          "src": "/icons/icon-192.png",
          "sizes": "192x192"
        }
      ]
    }
  ]
};

export async function GET() {
  const manifesto = structuredClone(padrao);
  const url = process.env.VITE_SUPABASE_URL, chave = process.env.VITE_SUPABASE_ANON_KEY;
  if (url && chave) {
    try {
      const r = await fetch(`${url}/rest/v1/sistema_config?select=icone_192,icone_512,icone_maskable&id=eq.1`, {
        headers: { apikey: chave, Authorization: `Bearer ${chave}` },
        signal: AbortSignal.timeout(3000),
      });
      const [c] = r.ok ? await r.json() : [];
      if (c?.icone_192 && c.icone_512 && c.icone_maskable) {
        manifesto.icons = [
          { src: c.icone_192, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: c.icone_512, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: c.icone_maskable, sizes: "512x512", type: "image/png", purpose: "maskable" },
        ];
        for (const s of manifesto.shortcuts ?? []) s.icons = [{ src: c.icone_192, sizes: "192x192" }];
      }
    } catch { /* fica o padrão */ }
  }
  return new Response(JSON.stringify(manifesto), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" },
  });
}
