# Catálogo Digital + Gestão Comercial (modelo multi-loja)

Next.js 16 (App Router) + Supabase + Serper.dev, pronto para GitHub e Vercel.

## 1. Banco de dados (Supabase)

1. Crie o bucket **público** `product-images` em *Storage*.
2. Abra *SQL Editor*, cole `supabase/schema.sql` e execute (pode rodar de novo sem problemas).
3. Em `settings`, ou pelo painel (*Catálogo & Vendas → Configurações*), defina o nome da loja, o
   **WhatsApp oficial** (ex.: `5511987654321`) e o **pedido mínimo do atacado**.

O script cria as tabelas, índices, RLS (nenhum acesso pela chave anon), políticas do bucket,
o trigger de baixa/estorno de estoque e a função transacional `create_order`.

## 2. Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública (reservada; o app não lê dados com ela) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Somente servidor** (Server Components, Server Actions, API Routes) |
| `SERPER_API_KEY` | Busca automática de imagens |
| `ADMIN_PASSWORD` | Senha inicial do `/admin` (depois de trocada pelo painel, vale a nova; para voltar a usar esta, apague a linha da tabela `admin_auth` no Supabase) |

Copie `.env.example` para `.env.local` para rodar localmente.

## 3. Rodando

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # build de produção
```

Na Vercel: importe o repositório, configure as variáveis e faça o deploy (framework: Next.js).

## Como clonar para outra loja

Nada da loja está escrito no código: nome, logo, fundo, cores, temas, WhatsApp, vendedores, produtos e a
configuração do Modo TV ficam no banco (ou na própria TV). Cada loja nova tem **banco, senha e site separados**
e recebe **todas** as funções: vitrine, atacado/varejo com tokens, WhatsApp por vendedor, painel, relatórios,
importador, busca de fotos, temas e o Modo TV (`/tv`). Leva uns 15 minutos.

### Passo 1 — Banco (Supabase)
1. Em [supabase.com/dashboard](https://supabase.com/dashboard) → **New project** (região *South America (São Paulo)*).
2. Abra **SQL Editor**, cole o arquivo [`supabase/schema.sql`](supabase/schema.sql) inteiro e clique em **Run**.
   É um arquivo único, já atualizado com tudo (cria tabelas, segurança, funções e o bucket de fotos).
3. Em **Project Settings → API Keys**, deixe abertas as 3 chaves: *Project URL*, *anon/publishable* e
   *service_role/secret*.

### Passo 2 — Site (Vercel), com um clique
[![Deploy na Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnexcoretecnologia1-sketch%2Fdeposito-dos-importados&repository-name=catalogo-nova-loja&project-name=catalogo-nova-loja&env=NEXT_PUBLIC_SUPABASE_URL%2CNEXT_PUBLIC_SUPABASE_ANON_KEY%2CSUPABASE_SERVICE_ROLE_KEY%2CSERPER_API_KEY%2CADMIN_PASSWORD&envDescription=Chaves+do+projeto+Supabase+NOVO+%28Settings+%3E+API+Keys%29%2C+chave+Serper+e+uma+senha+nova+para+o+painel&envLink=https%3A%2F%2Fgithub.com%2Fnexcoretecnologia1-sketch%2Fdeposito-dos-importados%23como-clonar-para-outra-loja)

O botão cria um repositório novo no seu GitHub, um projeto novo na Vercel e pede as 5 variáveis:

| Variável | De onde vem |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase novo → *Project URL* |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase novo → chave *anon / publishable* |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase novo → chave *service_role / secret* (nunca compartilhe) |
| `SERPER_API_KEY` | Pode ser a mesma chave do Serper.dev |
| `ADMIN_PASSWORD` | Uma senha nova, só desta loja (depois dá para trocar pelo painel) |

Se o botão não abrir o repositório (ele é privado), use o caminho manual: no GitHub, **Use this template →
Create a new repository** (para isso, marque antes *Settings → Template repository* neste repositório);
depois, na Vercel, **Add New → Project**, escolha o repositório novo e cadastre as mesmas 5 variáveis.

### Passo 3 — Configurar a loja (no navegador)
1. Abra `https://SEU-PROJETO.vercel.app/admin` e entre com a senha.
2. **Catálogo & Vendas → Configurações:** nome, frase, WhatsApp da loja, pedido mínimo, logo, fundo, cores e
   faixa de avisos. Troque a senha em *Segurança e Acesso ao Painel*.
3. **Vendedores & Links:** cadastre os vendedores com o WhatsApp de cada um.
4. **Importar planilha:** baixe o modelo, preencha e importe. Depois use *Buscar fotos*.
5. **Tokens de Atacado / Varejo:** crie os links dos clientes (e um token de atacado "TV da loja", se a TV for
   mostrar atacado).
6. **Modo TV:** na TV da loja, abra `https://SEU-PROJETO.vercel.app/tv`, toque na engrenagem e configure.
7. Se a loja fez pedidos de teste, use **Zona de Perigo → Zerar Pedidos e Relatórios de Teste**.

Domínio próprio (ex.: `catalogo.loja.com.br`): Vercel → projeto → *Settings → Domains*.

Melhorias feitas neste repositório **não** vão sozinhas para as cópias. Para atualizar uma cópia, aplique as
mesmas mudanças no repositório dela (e rode no Supabase dela o SQL novo, se houver).

## 4. Rotas

| Rota | O que faz |
|---|---|
| `/` | Vitrine de **varejo** (só `price_retail`). Seletor obrigatório de vendedor no checkout. |
| `/?v=joao` | Varejo com vendedor **travado**. |
| `/vip/[token]` | Vitrine de **atacado**. Token validado no servidor; vendedor travado; barra de progresso do pedido mínimo. |
| `/r/[token]` | Link exclusivo de **varejo**: preços de varejo, vendedor travado, sem pedido mínimo. |
| `/pedido/[id]` | Página de separação (fotos + referências) enviada no WhatsApp do pedido. |
| `/tv` | Modo TV da loja física (sem login): slides de produtos com estoque, vídeos, som ambiente, QR Code e modo offline. Configure pela engrenagem. Varejo é público; atacado (`/tv?tabela=atacado` ou `ambos`) exige `&token=` de um token de ATACADO válido. |
| Rodapé “•” | Modal discreto: digitar o código (token) leva à vitrine VIP. |
| `/admin` | Painel (senha inicial `ADMIN_PASSWORD`; pode ser trocada no próprio painel). |
| `POST /api/admin/fetch-images` | Busca fotos para 5 produtos por vez (Serper → Storage → `AUTO_WEB`). |
| `POST /api/admin/image-suggestions` | Sugestões de imagem para o modal. |
| `POST /api/admin/apply-image` | Aplica sugestão ou remove foto (`MANUAL`). |
| `POST /api/admin/upload-image` | Upload de foto real (`MANUAL`). |
| `GET /api/admin/export` | CSV do relatório filtrado (separador `;`, UTF-8 com BOM, abre direto no Excel). |

## 5. Segurança atacado × varejo

- Todas as tabelas têm RLS ligado **sem políticas** para `anon`/`authenticated` e os privilégios foram
  revogados: com a chave pública não é possível ler nada.
- Toda leitura é feita no servidor com a service role (`lib/supabase.ts` usa `server-only`; o build quebra
  se algum componente de cliente importar esse arquivo).
- `getCatalogProducts("RETAIL")` nem seleciona a coluna `price_wholesale`. A vitrine recebe apenas um campo
  `price` já resolvido.
- Em `/vip/[token]` o token é validado (ativo, não expirado, vendedor ativo) **antes** de consultar o preço de
  atacado. Token inválido → página “Link indisponível”, sem consulta de preços.
- No checkout o navegador envia apenas `product_id` + quantidade. Preço, tabela, vendedor e pedido mínimo são
  recalculados no servidor (`app/actions.ts` + função SQL `create_order`).

## 6. Regras de negócio implementadas

- **Pedido**: cliente é criado/atualizado pelo telefone (só dígitos, com 55), pedido `AGUARDANDO_PAGAMENTO`,
  itens gravados (com referência e foto) e redirecionamento para o WhatsApp **do vendedor** (ou o da loja, se o
  vendedor não tiver número) com o resumo, as referências e o link da página de fotos para separar.
- **Aparência**: logo, imagem de fundo, tema claro/escuro, cor de destaque, faixa rolante e vitrine de destaques
  animada, tudo em *Configurações*. Há temas prontos (Natal, Black Friday etc.). O painel usa o mesmo fundo e logo.
- **Confirmar Pagamento e Liberar Entrega**: grava `paid_at = now()` e muda para `PAGO_SEPARAR`; o trigger baixa o
  estoque (uma única vez). Se um pedido já baixado for **cancelado**, o estoque é devolvido.
- **Relatórios**: faturamento, pedidos pagos, ticket médio e ranking usam pedidos com `paid_at` no período
  (exceto cancelados). “Aguardando pagamento” usa pedidos criados no período. Fuso: America/Sao_Paulo.
- **Comissão estimada** = faturamento pago × `commission_rate` / 100 (ex.: 5 = 5%).
- **Importação**: upsert pelo `sku`, sem tocar em `image_url`/`image_source`; novos entram com `NONE`.
  A planilha é lida no navegador do administrador (biblioteca `xlsx`) e enviada em lotes de 300 linhas.
- **Fotos automáticas**: só produtos com `image_source = 'NONE'` são processados; foto manual nunca é sobrescrita.
  No modal, subir foto, aplicar sugestão ou remover foto marcam `MANUAL`.

## 7. Observação sobre a biblioteca `xlsx`

A versão do npm (`0.18.5`) tem alertas de segurança conhecidos. Aqui ela só roda no navegador do
administrador, lendo planilhas dele mesmo, então o risco é baixo. Se quiser a versão mais nova, troque no
`package.json` por: `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"`.

## Estrutura

```
app/
  page.tsx                      vitrine varejo
  vip/[token]/page.tsx          vitrine atacado
  actions.ts                    submitOrder, resolvePin (Server Actions públicas)
  admin/login/page.tsx          login
  admin/(painel)/layout.tsx     proteção + menu
  admin/(painel)/page.tsx       abas
  admin/actions.ts              Server Actions do painel (todas exigem sessão)
  api/admin/*                   rotas de imagens e exportação
components/
  catalog/Catalog.tsx           grade, carrinho, checkout, modal de PIN
  admin/*                       pedidos, relatórios, produtos, fotos, importador, vendedores, tokens, config
lib/
  supabase.ts  auth.ts  data.ts  images.ts  reports.ts  period.ts  whatsapp.ts  format.ts  types.ts
supabase/schema.sql
```
