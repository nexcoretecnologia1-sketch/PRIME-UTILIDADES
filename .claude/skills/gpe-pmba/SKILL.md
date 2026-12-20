---
name: gpe-pmba
description: Implanta, mantém e evolui o GPE (Gestão de Pessoal e Efetivo, sistema da P1/RH de unidades da PMBA, em gespef.com.br). Cobre criar grandes comandos e unidades na instalação atual, clonar para Supabase + Vercel próprios, perfis (Desenvolvedor, Administrador, Comandante, Chefe, Auxiliar), visão consolidada do grande comando e a publicação de mudanças. Use quando pedirem o GPE/gespef para outra unidade/OPM/batalhão/CIPM/grande comando, clonar ou replicar o sistema de pessoal da PM, ou alterar, corrigir e publicar o GPE.
---

# GPE — Gestão de Pessoal e Efetivo (PMBA)

Sistema web da Seção de Pessoal (P1) para várias unidades, organizadas em **grandes comandos**: Pecúlio, Portal do PM
(autoatendimento com foto, Identidade/CNH, PIN, férias), Mapas CET/Substituição, Mapa de Efetivo mensal (Excel no molde), Férias,
Afastamentos, Entregas com PIN, Certidões, Inscrições em Cursos, Relatórios, Estatísticas, Arquivo (backup ZIP), Eleição do PM Padrão,
Elogios, Modo TV, usuários com senha provisória e app instalável (PWA). Responda ao usuário em português.

**Antes de mudar qualquer regra, avalie e apresente a proposta ao usuário; implemente só depois da aprovação** (pedido dele).

## Onde está

| Item | Valor |
|---|---|
| Repositório | `nexcoretecnologia1-sketch/PRIME-UTILIDADES`, pasta **`sso-pmba`** |
| Branch estável | `claude/determined-hamilton-uh4s5c` (produção em dez/2026: visão do grande comando, commit `65484ec`) |
| Produção | https://gespef.com.br (www e *.vercel.app antigos redirecionam) |
| Supabase | projeto "sso-pmba", ref `wuuunuwpbyigoapiowuz` |
| Vercel | projeto `gpe-sso` (`prj_quRtOOHGimiwvLt8Zhx72MG2Cnep`), time `team_iT2F3PHvJfPuzLy0XJ04NiJl`, Root Directory `sso-pmba` |
| Guias para pessoas | `sso-pmba/docs/NOVA_UNIDADE.md`, `sso-pmba/docs/BANCO_DE_DADOS.md`, `sso-pmba/README.md` |

Stack: Vite 8, React 19, TypeScript, Tailwind 4, react-router 7, jsPDF + autotable, pdf-lib, SheetJS (xlsx), docx, JSZip, Supabase.
`src/lib/backend.ts` tem duas implementações com a mesma regra: Supabase e **modo demonstração** (sem variáveis de ambiente,
dados fictícios no navegador; um grande comando "99ª CIPM" com o subordinado fictício "1º PEL DEMO"). Toda regra nova vai nas duas.

## Regras que não se negociam
- **Nunca** peça, aceite, copie ou use a chave *service_role/secret* do Supabase. No navegador e na Vercel só a chave pública
  (anon/publishable). A função `gerir-usuario` usa a chave de serviço que o próprio Supabase injeta no servidor.
- Dados pessoais reais (planilhas, PDFs, CPFs, matrículas enviados) servem só para entender a estrutura: nunca vão para commits,
  dados de demonstração, artefatos ou páginas publicadas. `.env.local` nunca é commitado.
- Não pedir antecedentes nem comprovante de residência em formulários.
- Projeto pago, domínio ou troca de plano: só com aprovação explícita, mostrando o custo antes.
- Não colocar dados do GPE em outros projetos Supabase do usuário.

## Estrutura e perfis (decisões do usuário — mantenha)

**Árvore de unidades** (`opm.tipo`, `opm.parent_id`): `comando` (grande comando, sem superior) → `unidade`/`subunidade`
(CIPM, batalhão, pelotão, base comunitária). **Só um grande comando pode ser superior**; unidades nunca são superiores.
Ex. atual: CEPRv (Comando Especializado de Policiamento Rodoviário) → CIPRv/BRUMADO.

| Perfil | Regras |
|---|---|
| **Desenvolvedor** | Acesso total, **oculto** em todas as listas, **no máximo 2** no sistema, **sem lotação** (painel próprio para escolher a unidade). Único que cria/remove grande comando, move unidade entre comandos, remove unidade (só vazia, confirmando a sigla) e troca o ícone do sistema. Cria Administradores. |
| **Administrador** | Até **2 por unidade**. Alcance: o seu grande comando e as subordinadas. Cria unidades/subunidades já vinculadas e os usuários (Comandante, Subcomandante, Chefe, Auxiliar); opera nas subordinadas trocando a unidade ativa. |
| **Comandante / Subcomandante** | Únicos por unidade. Operam e conduzem a eleição; **não criam usuários**. |
| **Chefe da Seção** | Único por unidade. Opera, exclui e cria/remove os **Auxiliares**. |
| **Auxiliar** | Opera o dia a dia; não exclui. |

- **Sem autocadastro**: a tela inicial só tem "Entrar"; `criar_opm_inicial` recusa. Contas são criadas dentro do sistema (senha provisória).
- Regra no banco: `pode_gerir_perfil`, `t_perfil_unico`, `t_usuarios_guarda`, `usuarios_lotacao_ck`; unidade ativa só por
  `definir_unidade_ativa`; árvore por `criar_unidade`, `mover_unidade`, `remover_unidade`. A tela (`permissoes.ts`) espelha o banco.
- **Matrícula**: só dígitos, 9 para militar (ex.: 30.490.085-7), única no sistema inteiro.
- **Visão do grande comando** (seletor no topo, `AppData.visao`): *própria* (opera; sempre ao entrar), *todo o orgânico* e *cada
  subordinada* (só consulta). Consolidadas: Painel, Pecúlio, Férias, Afastamentos, Mapa de Efetivo, Estatísticas, Relatórios
  (`CONSOLIDADAS` em `Layout.tsx`). As demais telas são só da própria unidade. O comando **não vê fotos, anexos nem documentos** das
  subordinadas. O banco permite a leitura pelas políticas `<tabela>_ler` + `opms_visiveis()`; gravação só em `current_opm_id()`.
- **Ícone do sistema** (tela de login e app instalado): só o Desenvolvedor troca, em Unidades → "Ícone do sistema"
  (`sistema_config`, `definir_icone_sistema`, `api/manifest.js`).

## 1. Outra unidade — escolha o caminho

**Recomende o caminho A.**

**A. Mesma instalação (gespef.com.br)** — imediato, sem custo e sem código:
1. Grande comando novo: o **Desenvolvedor** entra → Painel do Desenvolvedor → *Criar unidade* com tipo **Grande comando** →
   *Trabalhar nesta* → **Usuários** → cria o **Administrador** do comando.
2. Unidade nova num comando existente: o **Administrador** do comando → **Unidades** → *Criar unidade* (tipo Unidade/Subunidade,
   superior = o comando). Postos, setores, tipos de afastamento e modelos são semeados pelo gatilho `seed_opm`.
3. Na nova unidade (*Trabalhar nesta* / seletor do topo): **Configurações da OPM** (identificação, brasão, Comandante, Chefe da P1,
   padrão de documentos) e **Usuários** (Comandante, Subcomandante, Chefe da Seção; o Chefe cria os Auxiliares).
4. Efetivo por **Importação em Massa** (aceita o próprio Mapa de Efetivo) ou link do **Portal do PM**.

**B. Instalação independente** (banco, endereço e contas próprios):
1. **Supabase**: crie o projeto (confirme o custo; região `sa-east-1`), habilite `pg_cron`, aplique `sso-pmba/supabase/schema.sql`
   inteiro (idempotente) e publique a Edge Function `gerir-usuario` (`supabase/functions/gerir-usuario/index.ts`, **verify_jwt = true**).
2. **Auth** (o usuário faz no painel): Site URL = endereço oficial; Redirect URLs = `https://ENDERECO/**`;
   **desligar "Allow new users to sign up"**.
3. **Primeiro Desenvolvedor** (o usuário faz): *Authentication → Users → Add user* (e-mail, senha, *Auto Confirm*); depois, no
   SQL Editor: `insert into public.usuarios (id, opm_id, perfil, nome, email, trocar_senha) select id, null, 'desenvolvedor',
   upper(split_part(email,'@',1)), lower(email), true from auth.users where email = 'EMAIL';`
   (confira as colunas de `usuarios` em `schema.sql` antes). Daí em diante, tudo pelo sistema (caminho A).
4. **Vercel**: projeto ligado ao repositório, Root Directory `sso-pmba`, framework Vite, variáveis `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY` (pública) e `VITE_URL_PUBLICA` (sem barra final). Em outro repositório, ajuste os `redirects` de
   `sso-pmba/vercel.json` (mantenha o `rewrites`, que exclui `/api/`). A função `api/manifest.js` lê as mesmas variáveis.
5. Domínio próprio é opcional e só com aprovação. Conferir com o usuário: login do Desenvolvedor, criar comando/unidade/usuários,
   Portal com anexo chega ao Pecúlio, seletor de visão no comando, Estatísticas e Mapa de Efetivo.

## 2. Manutenção e publicação (gespef.com.br)
1. Trabalhe na branch estável dentro de `sso-pmba`. Checagem: `npx tsc --noEmit -p .` e `npm run build`.
2. Demonstração: `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite --port 5190 --strictPort`; no Playwright, a sessão é
   `sessionStorage['sso-demo-sessao']` = `demo-admin` / `demo-cmt` / `demo-scmt` / `demo-chefe` / `demo-aux` (não há Desenvolvedor
   na demonstração). Portal: `/portal/demo` (PIN 1234). Seletor de visão: `data-testid="seletor-visao"`.
3. Banco: aplique como migração no projeto `wuuunuwpbyigoapiowuz` **e acrescente o mesmo SQL ao fim de `supabase/schema.sql`**.
   Teste regras num bloco `do $$ … raise exception 'RESULTADO: %' … $$` (tudo é desfeito), simulando usuários com
   `set_config('request.jwt.claims', …)` e `set_config('role','authenticated', true)`. Funções novas: `revoke … from public, anon`
   e `grant … to authenticated`. Novas colunas em `policiais`: `types.ts`, demonstração, `portal_enviar` e importação.
4. Commit em português, push na branch estável. Publicar: `create_deployment` da Vercel (teamId acima, `forceNew: "1"`,
   `{ name: "gpe-sso", project: "gpe-sso", target: "production", gitSource: { type: "github", org: "nexcoretecnologia1-sketch",
   repo: "PRIME-UTILIDADES", ref: <branch>, sha: <commit> } }`) e acompanhe com `get_deployment` até READY com o alias gespef.com.br.
   Publique só mudanças pedidas e aprovadas; **pergunte antes** se o usuário só pediu avaliação.
5. Este ambiente às vezes não acessa gespef.com.br nem *.supabase.co; use as ferramentas da Vercel/Supabase e peça o teste final.

## Mapa rápido do código (`sso-pmba`)
- `src/lib/backend.ts` dados (Supabase + demonstração) • `src/context/AppData.tsx` estado, visão do comando, `emitir()` de documentos
- `src/lib/permissoes.ts` matriz de perfis • `src/lib/unidades.ts` árvore • `src/lib/iconeSistema.ts` ícone
- `src/components/Layout.tsx` menu, seletor do topo, faixa de consulta, painel do Desenvolvedor • `src/components/SeloUnidade.tsx`
- `src/pages/Unidades.tsx` criar/mover/remover unidades e ícone do sistema • `src/pages/Usuarios.tsx` • `src/pages/Portal.tsx`
- `src/lib/documentos.ts` PDF/Excel/Word • `src/lib/mapaEfetivo.ts` molde do mapa • `src/lib/status.ts` status e pendências
- `supabase/schema.sql` banco completo • `supabase/functions/gerir-usuario` usuários • `api/manifest.js` manifesto do app com o ícone

## Decisões em aberto
- Lista de telas consolidadas do grande comando: **em teste pelo usuário**, ele decidirá depois.
- Sugeridos e não iniciados: 2FA e registro de ações do Desenvolvedor; movimentação de PM entre unidades; padrões herdados do comando.

## Histórico de versões
- **1.1.0** (dez/2026): Desenvolvedor/Administrador, sem autocadastro, árvore de grandes comandos, visão consolidada, ícone do sistema.
- **1.0.0**: implantação por OPM única com autocadastro (obsoleto).

## 3. Como atualizar esta skill
Quando uma regra, um perfil, um caminho de implantação ou um passo de publicação mudar:
1. Edite **as duas cópias iguais**: `plugins/gpe-pmba/skills/gpe-pmba/SKILL.md` e `.claude/skills/gpe-pmba/SKILL.md`.
2. Suba a versão em `plugins/gpe-pmba/.claude-plugin/plugin.json` (ex.: 1.1.0 → 1.2.0 para regra nova; 1.1.1 para correção) e
   registre em "Histórico de versões"; atualize "Decisões em aberto".
3. Atualize também `sso-pmba/README.md` e `sso-pmba/docs/NOVA_UNIDADE.md` se o passo a passo para pessoas mudou.
4. Commit e push na branch estável. Para o usuário reinstalar, gere o pacote: dentro de `plugins/gpe-pmba`,
   `zip -r <saida>/gpe-pmba.plugin .claude-plugin skills` e envie o arquivo (ele clica em "Save plugin").
