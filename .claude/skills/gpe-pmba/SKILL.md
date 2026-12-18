---
name: gpe-pmba
description: Implanta o GPE (Gestão de Pessoal e Efetivo, sistema da P1/RH de unidades da PMBA, em gespef.com.br) para outra unidade, seja criando a OPM na instalação atual ou clonando para Supabase + Vercel próprios, e faz manutenção e publicação de mudanças no GPE. Use quando pedirem o GPE/gespef para outra unidade/OPM/batalhão/CIPM, clonar ou replicar o sistema de pessoal da PM, ou alterar e publicar o GPE.
---

# GPE — Gestão de Pessoal e Efetivo (PMBA)

Sistema web multiunidade da Seção de Pessoal (P1): Pecúlio, Portal do PM (autoatendimento com foto, Identidade/CNH, PIN, férias),
Mapas CET/Substituição, Mapa de Efetivo mensal (Excel no molde), Férias, Afastamentos, Entregas com PIN, Certidões, Inscrições em
Cursos (ficha Anexo IV + certidão), Relatórios, Estatísticas do Efetivo, Arquivo (backup ZIP), Eleição do PM Padrão, Elogios,
Modo TV, usuários com senha provisória e app instalável (PWA). Responda ao usuário em português.

## Onde está

| Item | Valor |
|---|---|
| Repositório | `nexcoretecnologia1-sketch/PRIME-UTILIDADES`, pasta **`sso-pmba`** |
| Branch estável | `claude/determined-hamilton-uh4s5c` (validada em produção em dez/2026, commit `e5bb7d5` + documentação) |
| Produção | https://gespef.com.br (www e *.vercel.app antigos redirecionam) |
| Supabase | projeto "sso-pmba", ref `wuuunuwpbyigoapiowuz` |
| Vercel | projeto `gpe-sso` (`prj_quRtOOHGimiwvLt8Zhx72MG2Cnep`), time `team_iT2F3PHvJfPuzLy0XJ04NiJl`, Root Directory `sso-pmba` |
| Guia para pessoas | `sso-pmba/docs/NOVA_UNIDADE.md`; banco em `sso-pmba/docs/BANCO_DE_DADOS.md`; visão geral no `sso-pmba/README.md` |

Stack: Vite 8, React 19, TypeScript, Tailwind 4, react-router 7, jsPDF + autotable, pdf-lib, SheetJS (xlsx), docx, JSZip, Supabase.
`src/lib/backend.ts` tem duas implementações com a mesma regra: Supabase e **modo demonstração** (sem variáveis de ambiente,
dados fictícios no navegador). Toda mudança de regra precisa ir nas duas.

## Regras que não se negociam
- **Nunca** peça, aceite, copie ou use a chave *service_role/secret* do Supabase. No navegador e na Vercel só a chave pública
  (anon/publishable). A função `gerir-usuario` usa a chave de serviço que o próprio Supabase injeta no servidor.
- Dados pessoais reais (planilhas, PDFs, CPFs, matrículas que o usuário enviar) servem só para entender a estrutura: nunca vão para
  commits, dados de demonstração, artefatos ou páginas publicadas. `.env.local` nunca é commitado.
- Não pedir antecedentes nem comprovante de residência (documentos com validade) em formulários.
- Criar projeto pago, comprar domínio ou trocar plano: só com aprovação explícita do usuário, mostrando o custo antes.
- Não colocar dados do GPE em outros projetos Supabase do usuário que não sejam do GPE.

## 1. Outra unidade — escolha o caminho

Pergunte só se não estiver claro. **Recomende o caminho A.**

**A. Mesma instalação (gespef.com.br)**: imediato, sem custo e sem código. O sistema já é multiunidade e cada OPM fica isolada por
RLS (`current_opm_id()`). Oriente o usuário:
1. O futuro Administrador abre gespef.com.br → **Criar conta** (e-mail funcional) → confirma o e-mail → **Criar unidade** (nome e sigla).
   Postos, setores, tipos de afastamento e modelos são semeados pelo gatilho `seed_opm`.
2. **Configurações da OPM**: identificação, brasão/logo, Comandante, Subcomandante, Chefe da P1, padrão de documentos.
3. **Usuários e Acessos → Criar usuário**: Comandante, Subcomandante, Chefe, Auxiliares (senha provisória trocada no 1º acesso).
4. Efetivo por **Importação em Massa** (aceita o próprio Mapa de Efetivo) ou link do **Portal do PM**.

**B. Instalação independente**: banco, endereço e contas próprios. Execute:
1. **Supabase**: crie o projeto (confirme o custo antes; região `sa-east-1`). Habilite `pg_cron`.
   Aplique `sso-pmba/supabase/schema.sql` inteiro (~95 KB, idempotente) com a ferramenta de migração ou o SQL Editor.
   Publique a Edge Function `gerir-usuario` a partir de `sso-pmba/supabase/functions/gerir-usuario/index.ts` com **verify_jwt = true**.
   Pegue a URL e a chave **pública** com as ferramentas do Supabase.
2. **Auth** (o usuário faz no painel, *Authentication → URL Configuration*): Site URL = endereço oficial, Redirect URLs = `https://ENDERECO/**`,
   **Confirm email** ligado.
3. **Vercel**: projeto novo ligado ao repositório, Root Directory `sso-pmba`, framework Vite, variáveis de produção
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (pública) e `VITE_URL_PUBLICA` (sem barra final). Se a cópia for para outro
   repositório, ajuste `sso-pmba/vercel.json`: os `redirects` atuais apontam endereços antigos para gespef.com.br; troque pelos
   endereços da nova instalação ou remova a lista (mantenha o `rewrites` da SPA).
4. Domínio próprio é opcional: verifique disponibilidade/preço e só registre/compre com aprovação. Depois, atualize
   `VITE_URL_PUBLICA`, a Site URL do Supabase e republique.
5. Confira com o usuário: criar conta e unidade; link do Portal e do Modo TV com o novo endereço; *Criar usuário* gera senha;
   envio pelo Portal com anexo chega ao Pecúlio; Estatísticas e Mapa de Efetivo abrem.

## 2. Manutenção e publicação (instalação gespef.com.br)
1. Trabalhe na branch estável dentro de `sso-pmba`; `npm install` se preciso. Checagem: `npx tsc -b` e `npx vite build`.
2. Teste no modo demonstração: `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite --port 5190 --strictPort`; no Playwright,
   entre gravando `sessionStorage.setItem('sso-demo-sessao','demo-admin')` (também `demo-cmt`, `demo-scmt`, `demo-chefe`, `demo-aux`).
   Portal de demonstração: `/portal/demo` (PIN 1234).
3. Mudança no banco: aplique como migração no projeto `wuuunuwpbyigoapiowuz` **e acrescente o mesmo SQL ao fim de
   `supabase/schema.sql`** (ele precisa continuar montando uma instalação nova do zero). Teste regras com um bloco `do $$ … raise exception $$`
   para tudo ser desfeito. Novas colunas em `policiais`: atualizar `types.ts`, demonstração, `portal_enviar` se o PM puder enviar, e importação.
4. Commit com mensagem em português, push na branch estável. Publicar: `create_deployment` da Vercel com teamId acima,
   `forceNew: "1"`, `{ name: "gpe-sso", project: "gpe-sso", target: "production", gitSource: { type: "github",
   org: "nexcoretecnologia1-sketch", repo: "PRIME-UTILIDADES", ref: <branch>, sha: <commit> } }`; acompanhe com `get_deployment`
   até READY com o alias gespef.com.br (costuma levar 2 a 4 minutos).
5. Este ambiente às vezes não acessa gespef.com.br nem *.supabase.co diretamente; use as ferramentas da Vercel e do Supabase e peça
   ao usuário o teste final no endereço real.

## Mapa rápido do código (`sso-pmba/src`)
- `lib/backend.ts` dados (Supabase + demonstração) • `context/AppData.tsx` estado, `emitir()` de documentos numerados e arquivados
- `lib/documentos.ts` PDF/Excel/Word no padrão institucional • `lib/mapaEfetivo.ts` molde do mapa mensal • `lib/pdfAnexos.ts` anexos na ficha
- `lib/permissoes.ts` matriz de perfis (espelha `pode_gerir_perfil` e RLS) • `lib/status.ts` status e pendências de cadastro
- `lib/hierarquia.ts` ordem hierárquica (peso do posto, admissão, nascimento) • `lib/marca.ts` nome padrão e domínio oficial
- `pages/` telas; `pages/Portal.tsx` portal público do PM; `components/Layout.tsx` menu
- `supabase/schema.sql` banco completo; `supabase/functions/gerir-usuario` criação de usuários e senha provisória
