# SSO — Sistema de Gestão de Pessoal (P1/RH) • PMBA

Aplicação web multiunidade para a Seção de Pessoal de unidades da PMBA: Pecúlio Digital, Mapas de CET e Substituição,
Plano Anual de Férias com 3 opções, Afastamentos, Protocolo de entregas com Assinatura Eletrônica (PIN), Certidões,
Dashboard e Relatórios em PDF, Excel e Word com o padrão institucional da unidade.

Tecnologias: React 19, Vite, TypeScript, Tailwind CSS 4 (paleta PMBA em `src/index.css`), Lucide, Recharts, jsPDF + autotable,
SheetJS, docx e Supabase (Postgres, Auth, Storage, RLS).

## Rodar agora (modo demonstração)

```bash
npm install
npm run dev
```

Sem as variáveis do Supabase, o sistema abre em **modo demonstração**, com uma unidade e um efetivo **fictícios** salvos só no navegador.
O PIN de todos os policiais é `1234`, e o portal do PM fica em `/portal/demo`.

## Produção com Supabase

1. Crie o projeto no Supabase. Em *Database → Extensions*, habilite **pg_cron**, que atualiza o status diariamente (opcional: o status também é recalculado a cada gravação).
2. No *SQL Editor*, cole e rode [`supabase/schema.sql`](supabase/schema.sql). O script pode ser rodado de novo sem perder dados.
3. Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Na Vercel: *Root Directory* = `sso-pmba`, framework Vite. Adicione as duas variáveis e o rewrite de SPA (`vercel.json` já incluso).
5. No primeiro acesso, crie a conta do gestor. O sistema pede o nome da OPM e cria postos, setores, tipos de afastamento e modelos.
6. Para mais gestores na mesma OPM: crie o usuário em *Authentication* e insira em `usuarios (id, opm_id, perfil)` com perfil `gestor`.

Estrutura do banco: [docs/BANCO_DE_DADOS.md](docs/BANCO_DE_DADOS.md).

## Regra de ouro (hierarquia)

`src/lib/hierarquia.ts` (`comparaHierarquia`) e a view `v_efetivo_ordenado` ordenam por **peso do posto** (editável em
Configurações), depois pela **data de admissão** e pela **data de nascimento** (as mais antigas primeiro). Todas as telas, mapas, importações e documentos
usam essa ordem.

## Mapa do código

| Caminho | Conteúdo |
|---|---|
| `src/lib/backend.ts` | Camada de dados: Supabase ou demonstração (mesma regra de negócio) |
| `src/lib/documentos.ts` | Cabeçalho e rodapé institucional únicos para PDF, Excel e Word |
| `src/lib/status.ts` | Automação de status (férias e afastamentos) |
| `src/lib/modelos.ts` | Modelos de certidão e variáveis `{{...}}` |
| `src/pages/*` | Telas: Painel, Pecúlio, Importação, Mapas, Férias, Afastamentos, Entregas, Terminal, Certidões, Relatórios, Configurações, Portal |
