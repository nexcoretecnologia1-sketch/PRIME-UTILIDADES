# GPE para outra unidade

Há dois caminhos. Comece pelo **A**: é imediato, sem custo e sem mexer em código.

| | A. Mesma instalação (gespef.com.br) | B. Instalação independente |
|---|---|---|
| Quando usar | Qualquer OPM que aceite usar o endereço gespef.com.br | A unidade exige banco, domínio ou conta próprios |
| Custo | Nenhum adicional | Novo projeto Supabase (pode ser pago) e, se quiser, domínio |
| Dados | Banco compartilhado, **isolados por unidade** (RLS em todas as tabelas e arquivos) | Banco só da unidade |
| Atualizações | Automáticas: toda melhoria publicada vale para todas | É preciso republicar cada instalação |
| Tempo | ~5 minutos | ~30 a 60 minutos |

## A. Nova unidade em gespef.com.br

1. O futuro **Administrador** da unidade abre https://gespef.com.br e escolhe **Criar conta** com o e-mail funcional dele.
2. Confirma o e-mail (link recebido), entra e preenche **Criar unidade** (nome oficial e sigla da OPM).
   Ele vira Administrador; postos/graduações, setores, tipos de afastamento e modelos de documento são criados automaticamente.
3. **Configurações da OPM:** nome, sigla, CPR, endereço, brasão/logo, Comandante, Subcomandante e Chefe da P1, rodapé e padrão dos documentos.
4. **Usuários e Acessos → Criar usuário:** Comandante, Subcomandante, Chefe do Setor e Auxiliares (senha provisória, troca no 1º acesso).
5. **Efetivo:** importar a planilha em **Importação em Massa** (o próprio Mapa de Efetivo mensal serve) ou mandar o link do **Portal do PM**.
6. Opcional: **Modo TV** em Configurações e instalar o app (botão *Instalar app*).

Cada unidade só enxerga os próprios dados: as regras estão no banco (`current_opm_id()`), não só nas telas.

## B. Instalação independente (Supabase + Vercel próprios)

Pré-requisitos: acesso ao repositório `nexcoretecnologia1-sketch/PRIME-UTILIDADES` (pasta `sso-pmba`), conta Supabase e conta Vercel.

### 1. Supabase
1. Criar o projeto (região São Paulo, `sa-east-1`). Anote a **URL** e a **chave pública** (*anon/publishable*).
2. *Database → Extensions*: habilitar **pg_cron** (status diário). `pgcrypto` e `unaccent` o script já habilita.
3. *SQL Editor*: colar e rodar `sso-pmba/supabase/schema.sql` inteiro. Pode rodar de novo sem perder dados.
4. *Edge Functions → Deploy new function*: nome **`gerir-usuario`**, código de `sso-pmba/supabase/functions/gerir-usuario/index.ts`,
   **Verify JWT ligado**. A chave de serviço é injetada pelo próprio Supabase: não copie a *service_role* para lugar nenhum.
5. *Authentication → URL Configuration*: **Site URL** = endereço oficial (ex.: `https://gpe-unidade.vercel.app` ou o domínio próprio);
   *Redirect URLs*: `https://ENDERECO/**`. *Providers → Email*: **Confirm email** ligado.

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
1. Abrir o endereço, **Criar conta**, confirmar e-mail, **Criar unidade** (vira Administrador) e seguir os passos 3 a 6 do caminho A.
2. Conferir: link do Portal do PM e do Modo TV mostram o novo endereço; *Criar usuário* gera senha provisória; envio pelo Portal com anexo
   aparece no Pecúlio como "Aguardando Conferência"; Estatísticas e Mapa de Efetivo abrem.

## Regras que valem em qualquer instalação
- Só a chave **pública** vai para o navegador e para a Vercel. A *service_role/secret* fica apenas dentro do Supabase.
- `.env.local` nunca vai para o repositório. Dados pessoais reais (planilhas, PDFs, CPFs) nunca vão para o código, a demonstração ou o Git.
- O modo demonstração (sem variáveis) usa só dados fictícios e serve para treinar e apresentar o sistema.

## Versão estável
Validada em produção (gespef.com.br) em dez/2026: branch `claude/determined-hamilton-uh4s5c`, commit `e5bb7d5`
("Portal coleta dados e anexos…; Estatísticas do Efetivo") mais a documentação de replicação.
Para voltar a ela: Vercel → *Deployments* → deployment desse commit → *Promote to Production*.
