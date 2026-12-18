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
O PIN de todos os policiais é `1234`, o portal do PM fica em `/portal/demo` e o Modo TV em `/tv/demo-tv`.
Na tela de entrada escolha **Administrador**, **Chefe do Setor** ou **Auxiliar** para ver as permissões de cada perfil.

## Produção com Supabase

1. Crie o projeto no Supabase. Em *Database → Extensions*, habilite **pg_cron**, que atualiza o status diariamente (opcional: o status também é recalculado a cada gravação).
2. No *SQL Editor*, cole e rode [`supabase/schema.sql`](supabase/schema.sql). O script pode ser rodado de novo sem perder dados.
3. Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Na Vercel: *Root Directory* = `sso-pmba`, framework Vite. Adicione as duas variáveis e o rewrite de SPA (`vercel.json` já incluso).
5. No primeiro acesso, crie a conta. Quem cria a OPM vira **Administrador**; o sistema cria postos, setores, tipos de afastamento e modelos.
6. Equipe: em **Usuários e Acessos**, o Administrador registra o e-mail e o perfil (Chefe do Setor, Auxiliar ou outro Administrador).
   A pessoa cria a conta com esse e-mail e entra direto na OPM. Mantenha **Confirm email** ligado em *Authentication → Providers → Email*:
   o vínculo só acontece com o e-mail confirmado.
7. TV corporativa: em **Configurações → Modo TV**, ative o painel, copie o link e adicione-o na TV como slide **“App / página web”**.

## Perfis de acesso

| Perfil | Pode |
|---|---|
| **Administrador** | Gerenciar o sistema: Configurações da OPM (dados, padrão de documentos, postos, setores, CET, Portal, Modo TV) e Usuários e Acessos. Também opera tudo. |
| **Chefe do Setor** | Gerir e operar o RH: Pecúlio, importação, aprovações, mapas, férias, afastamentos, entregas, certidões e relatórios, **inclusive excluir registros**. |
| **Auxiliar** | Operar o dia a dia: cadastrar, alterar, conferir, lançar e emitir. **Não exclui** registros nem altera configurações. |

As regras valem no banco (RLS, `is_gestor()`, `pode_excluir()`, `is_admin()`), não só na tela. Desativar um usuário bloqueia o acesso na hora;
a unidade sempre mantém ao menos um Administrador ativo. A matriz do front-end fica em `src/lib/permissoes.ts`.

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
| `src/pages/*` | Telas: Painel, Pecúlio, Importação, Mapas, Férias, Afastamentos, Entregas, Terminal, Certidões, Relatórios, Configurações, Usuários, Portal, Modo TV |
