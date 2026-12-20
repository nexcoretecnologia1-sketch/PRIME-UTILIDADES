# GPE — Gestão de Pessoal e Efetivo (P1/RH) • PMBA

Aplicação web **multiunidade** para a Seção de Pessoal (P1) de unidades da PMBA. Em produção em **https://gespef.com.br**.

**Módulos:** Painel animado e Modo TV • Pecúlio Digital e importação em massa • Portal do PM (autoatendimento com foto 3x4,
anexos de Identidade Funcional e CNH, PIN e férias) • Mapas de CET e Substituição • Mapa de Efetivo mensal (Excel no molde) •
Plano de Férias com 3 opções • Afastamentos • Protocolo de entregas com Assinatura Eletrônica (PIN) • Certidões •
Inscrições em Cursos (ficha Anexo IV + certidão do Comandante, com anexos juntados) • Relatórios e Estatísticas do Efetivo •
Arquivo de Documentos (backup ZIP) • Eleição do PM Padrão e Elogios • Usuários com senha provisória • App instalável (PWA).

Tecnologias: React 19, Vite, TypeScript, Tailwind CSS 4 (paleta em `src/index.css`), Lucide, Recharts, jsPDF + autotable,
pdf-lib, SheetJS, docx, JSZip e Supabase (Postgres, Auth, Storage, RLS, Edge Functions).

> **Para outra unidade:** veja [docs/NOVA_UNIDADE.md](docs/NOVA_UNIDADE.md). Na maioria dos casos basta criar a unidade em
> gespef.com.br; uma instalação independente (Supabase + Vercel próprios) também está descrita passo a passo.

## Rodar agora (modo demonstração)

```bash
npm install
npm run dev
```

Sem as variáveis do Supabase, o sistema abre em **modo demonstração**, com uma unidade e um efetivo **fictícios** salvos só no navegador.
O PIN de todos os policiais é `1234`, o portal do PM fica em `/portal/demo` e o Modo TV em `/tv/demo-tv`.
Na tela de entrada escolha o perfil (Administrador, Comandante, Subcomandante, Chefe da Seção ou Auxiliar) para ver as permissões de cada um; a unidade fictícia "99ª CIPM" é um grande comando com o subordinado "1º PEL DEMO".

## Produção com Supabase

Resumo (passo a passo completo em [docs/NOVA_UNIDADE.md](docs/NOVA_UNIDADE.md)):

1. Crie o projeto no Supabase e habilite **pg_cron** (*Database → Extensions*).
2. Rode [`supabase/schema.sql`](supabase/schema.sql) no *SQL Editor*. O script é completo e pode ser rodado de novo sem perder dados.
3. Publique a função [`supabase/functions/gerir-usuario`](supabase/functions/gerir-usuario/index.ts) (*Edge Functions*, com verificação de JWT).
   Ela cria usuários já confirmados com senha provisória e usa a chave de serviço **só no servidor**.
4. *Authentication → URL Configuration*: **Site URL** = endereço oficial; em *Redirect URLs* inclua `https://SEU-DOMINIO/**`.
   Desligue **Allow new users to sign up**: as contas são criadas pelo próprio sistema, já confirmadas.
5. Vercel: *Root Directory* = `sso-pmba`, framework Vite, variáveis `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (chave pública) e
   `VITE_URL_PUBLICA` (ex.: `https://gespef.com.br`). Ajuste os redirecionamentos de `vercel.json` para os endereços desta instalação.
6. Crie o primeiro **Desenvolvedor** no painel do Supabase e no SQL Editor (passo 6 do caminho B em
   [docs/NOVA_UNIDADE.md](docs/NOVA_UNIDADE.md)). Ele cria o grande comando e o Administrador; o Administrador cria as unidades e os
   usuários. Cada unidade nova recebe postos, setores, tipos de afastamento e modelos automaticamente.

## Perfis de acesso

Não há autocadastro: só "Entrar" na tela inicial. Só um **grande comando** pode ser superior; as demais são unidades/subunidades.

| Perfil | Pode |
|---|---|
| **Desenvolvedor** (até 2, oculto, sem lotação) | Tudo; único que cria/remove grande comando, move/remove unidades e troca o ícone do sistema. Cria Administradores. |
| **Administrador** (até 2 por unidade) | Seu grande comando e as subordinadas: cria unidades/subunidades e usuários; opera em qualquer uma delas. |
| **Comandante** (único) | Opera e exclui; conduz a Eleição do PM Padrão. Não cria usuários. |
| **Subcomandante** (único) | Opera e exclui; conduz a eleição. Não cria usuários. |
| **Chefe da Seção** (único) | Gere e opera o RH, inclusive exclusões; cria Auxiliares. |
| **Auxiliar** | Opera o dia a dia: cadastra, altera, confere, lança e emite. **Não exclui** registros nem altera configurações. |

O grande comando tem um seletor no topo: *própria* (opera), *todo o orgânico* ou cada subordinada (só consulta) no Painel, Pecúlio,
Férias, Afastamentos, Mapa de Efetivo, Estatísticas e Relatórios.

As regras valem no banco (RLS, `is_gestor()`, `pode_excluir()`, `is_admin()`), não só na tela. Desativar um usuário bloqueia o acesso na hora;
o sistema sempre mantém ao menos um Desenvolvedor ativo. A matriz do front-end fica em `src/lib/permissoes.ts`.

## Modo TV (TV corporativa)

`/tv/<token>` é uma página pública, somente leitura, em 16:9, que gira sozinha entre **Efetivo hoje**, **Prontidão por setor**,
**Aniversariantes do mês** e **Férias e retornos**, e se atualiza a cada 5 minutos. Parâmetros opcionais:
`?painel=efetivo,setores` (quais painéis) e `?tempo=20` (segundos por painel). Os dados vêm da função `tv_painel(token)`,
que não expõe CPF, matrícula, contatos, fotos nem o motivo de afastamentos individuais.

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
| `src/pages/*` | Telas: Painel, Pecúlio, Importação, Mapas, Mapa de Efetivo, Férias, Afastamentos, Entregas, Terminal, Certidões, Cursos, Relatórios, Estatísticas, Arquivos, Eleições, Elogios, Portal do PM, Configurações, Usuários, Portal público, Modo TV |
| `src/lib/mapaEfetivo.ts` | Mapa de Efetivo mensal no molde (.xlsx/.xls) |
| `src/lib/pdfAnexos.ts` | Junta Identidade/CNH ao PDF da ficha de curso |
| `src/lib/marca.ts` | Nome padrão do sistema e domínio oficial (`VITE_URL_PUBLICA`) |
| `supabase/functions/gerir-usuario` | Cria usuário com senha provisória e redefine senha (servidor) |
