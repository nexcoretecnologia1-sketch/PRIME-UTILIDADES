# GPE para outra unidade

Há dois caminhos. Comece pelo **A**: é imediato, sem custo e sem mexer em código.

| | A. Mesma instalação (gespef.com.br) | B. Instalação independente |
|---|---|---|
| Quando usar | Qualquer OPM que aceite usar o endereço gespef.com.br | A unidade exige banco, domínio ou conta próprios |
| Custo | Nenhum adicional | Novo projeto Supabase (pode ser pago) e, se quiser, domínio |
| Dados | Banco compartilhado, **isolados por unidade** (RLS em todas as tabelas e arquivos) | Banco só da unidade |
| Atualizações | Automáticas: toda melhoria publicada vale para todas | É preciso republicar cada instalação |
| Tempo | ~5 minutos | ~30 a 60 minutos |

## Quem faz o quê
Não existe "Criar conta" na tela inicial: toda conta é criada dentro do sistema, com senha provisória.

| Perfil | Pode |
|---|---|
| **Desenvolvedor** (até 2, oculto, sem lotação) | Tudo. Único que cria/remove **grande comando**, move unidade entre comandos, remove unidade vazia e troca o ícone do sistema. Cria Administradores. |
| **Administrador** (até 2 por unidade) | Seu grande comando e as subordinadas: cria unidades/subunidades e os usuários (Comandante, Subcomandante, Chefe, Auxiliar). |
| **Comandante / Subcomandante** (únicos) | Operam, excluem e conduzem a eleição. Não criam usuários. |
| **Chefe da Seção** (único) | Opera, exclui e cria/remove os Auxiliares. |
| **Auxiliar** | Opera o dia a dia; não exclui. |

Só um **grande comando** pode ser superior. CIPM, batalhão, pelotão e base comunitária são sempre unidade ou subunidade.

## A. Nova unidade em gespef.com.br

1. **Grande comando novo** (só o Desenvolvedor): Painel do Desenvolvedor → **Criar unidade** com tipo *Grande comando* →
   **Trabalhar nesta** → **Usuários e Acessos** → criar o **Administrador** do comando.
2. **Unidade nova num comando existente** (Administrador do comando): **Unidades → Criar unidade**, tipo *Unidade* ou *Subunidade*,
   superior = o comando. Postos/graduações, setores, tipos de afastamento e modelos de documento são criados automaticamente.
3. Entrar na unidade (**Trabalhar nesta** ou o seletor do topo) e preencher **Configurações da OPM**: nome, sigla, CPR, endereço,
   brasão/logo, Comandante, Subcomandante e Chefe da P1, rodapé e padrão dos documentos.
4. **Usuários e Acessos → Criar usuário:** Comandante, Subcomandante e Chefe da Seção; o Chefe cria os Auxiliares.
5. **Efetivo:** importar a planilha em **Importação em Massa** (o próprio Mapa de Efetivo mensal serve) ou mandar o link do **Portal do PM**.
6. Opcional: **Modo TV** em Configurações e instalar o app (botão *Instalar app*).

Cada unidade grava só nos próprios dados. O grande comando, pelo seletor do topo, consulta também as subordinadas
(*todo o orgânico* ou uma a uma) no Painel, Pecúlio, Férias, Afastamentos, Mapa de Efetivo, Estatísticas e Relatórios, sem fotos,
anexos ou documentos delas. As regras estão no banco, não só nas telas.

## B. Instalação independente (Supabase + Vercel próprios)

Pré-requisitos: acesso ao repositório `nexcoretecnologia1-sketch/PRIME-UTILIDADES` (pasta `sso-pmba`), conta Supabase e conta Vercel.

### 1. Supabase
1. Criar o projeto (região São Paulo, `sa-east-1`). Anote a **URL** e a **chave pública** (*anon/publishable*).
2. *Database → Extensions*: habilitar **pg_cron** (status diário). `pgcrypto` e `unaccent` o script já habilita.
3. *SQL Editor*: colar e rodar `sso-pmba/supabase/schema.sql` inteiro. Pode rodar de novo sem perder dados.
4. *Edge Functions → Deploy new function*: nome **`gerir-usuario`**, código de `sso-pmba/supabase/functions/gerir-usuario/index.ts`,
   **Verify JWT ligado**. A chave de serviço é injetada pelo próprio Supabase: não copie a *service_role* para lugar nenhum.
5. *Authentication → URL Configuration*: **Site URL** = endereço oficial (ex.: `https://gpe-unidade.vercel.app` ou o domínio próprio);
   *Redirect URLs*: `https://ENDERECO/**`. *Sign In / Providers*: **desligar "Allow new users to sign up"**.
6. **Primeiro Desenvolvedor:** *Authentication → Users → Add user* (e-mail, senha, marcar *Auto Confirm User*). Depois, no *SQL Editor*
   (troque o e-mail):
   ```sql
   insert into public.usuarios (id, opm_id, perfil, nome, email, trocar_senha)
   select id, null, 'desenvolvedor', upper(split_part(email, '@', 1)), lower(email), true
   from auth.users where email = 'email.do.desenvolvedor@exemplo.com';
   ```

### 2. Vercel
1. *Add New → Project*, importar o repositório. **Root Directory = `sso-pmba`**, framework **Vite**, branch de produção = a branch estável.
2. *Environment Variables* (Production):
   - `VITE_SUPABASE_URL` = URL do projeto
   - `VITE_SUPABASE_ANON_KEY` = chave **pública**
   - `VITE_URL_PUBLICA` = endereço oficial, sem barra no fim
3. Em `sso-pmba/vercel.json`, os redirecionamentos atuais só valem para os endereços da instalação gespef. Numa cópia em outro
   repositório, troque-os pelos endereços da nova instalação (ou apague a lista `redirects`, mantendo o `rewrites`).
4. *Deploy*. Domínio próprio é opcional (*Settings → Domains*); depois de ligá-lo, atualize `VITE_URL_PUBLICA` e a Site URL do Supabase.

### 3. Primeiro acesso e conferência
1. Entrar com o Desenvolvedor (troca a senha no 1º acesso), criar o grande comando e seu Administrador e seguir o caminho A.
2. Conferir: link do Portal do PM e do Modo TV mostram o novo endereço; *Criar usuário* gera senha provisória; envio pelo Portal com anexo
   aparece no Pecúlio como "Aguardando Conferência"; o seletor do topo do comando mostra as subordinadas; Estatísticas e Mapa de Efetivo abrem.

## Regras que valem em qualquer instalação
- Só a chave **pública** vai para o navegador e para a Vercel. A *service_role/secret* fica apenas dentro do Supabase.
- `.env.local` nunca vai para o repositório. Dados pessoais reais (planilhas, PDFs, CPFs) nunca vão para o código, a demonstração ou o Git.
- O modo demonstração (sem variáveis) usa só dados fictícios e serve para treinar e apresentar o sistema.

## Versão estável
Em produção (gespef.com.br) em dez/2026: branch `claude/determined-hamilton-uh4s5c`, commit `65484ec`
(perfis Desenvolvedor/Administrador, grandes comandos, visão consolidada do comando, ícone do sistema).
Para voltar a uma versão anterior: Vercel → *Deployments* → deployment do commit → *Promote to Production*.
