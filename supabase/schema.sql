-- =====================================================================
-- DEPÓSITO DOS IMPORTADOS — Catálogo Digital + Gestão Comercial
-- Script completo para o SQL Editor do Supabase.
-- Pré-requisito: bucket PÚBLICO "product-images" já criado no Storage
-- (o script também tenta criá-lo).
-- O script é idempotente (pode ser executado mais de uma vez).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABELAS
-- ---------------------------------------------------------------------

create table if not exists public.sellers (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  code             text not null unique check (code ~ '^[a-z0-9_-]+$'),
  commission_rate  numeric(5,2) not null default 0,   -- percentual (ex.: 5 = 5%)
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);

create table if not exists public.customers (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  phone           text not null unique check (phone ~ '^[0-9]+$'),  -- apenas dígitos
  document        text,
  address         text,
  first_order_at  timestamptz,
  last_order_at   timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists customers_name_idx on public.customers (lower(name));

create table if not exists public.products (
  id               uuid primary key default gen_random_uuid(),
  sku              text not null unique,
  ean              text,
  name             text not null,
  category         text,
  price_retail     numeric(12,2) not null default 0 check (price_retail >= 0),
  price_wholesale  numeric(12,2) not null default 0 check (price_wholesale >= 0),
  stock            integer not null default 0,
  image_url        text,
  image_source     text not null default 'NONE'
                   check (image_source in ('MANUAL','AUTO_WEB','NONE')),
  active           boolean not null default true,
  updated_at       timestamptz not null default now()
);
create index if not exists products_active_idx on public.products (active);
create index if not exists products_image_source_idx on public.products (image_source);
create index if not exists products_category_idx on public.products (category);

create table if not exists public.wholesale_tokens (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique,
  seller_id   uuid not null references public.sellers(id),
  label       text,
  expires_at  timestamptz,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.orders (
  id                uuid primary key default gen_random_uuid(),
  order_number      serial unique,
  customer_id       uuid not null references public.customers(id),
  seller_id         uuid references public.sellers(id),
  sale_type         text not null check (sale_type in ('RETAIL','WHOLESALE')),
  total_amount      numeric(12,2) not null default 0,
  payment_method    text not null check (payment_method in ('PIX','CARTAO','DINHEIRO')),
  delivery_type     text not null check (delivery_type in ('ENTREGA','RETIRADA')),
  delivery_address  text,
  status            text not null default 'AGUARDANDO_PAGAMENTO'
                    check (status in ('AGUARDANDO_PAGAMENTO','PAGO_SEPARAR','SAIU_ENTREGA','CONCLUIDO','CANCELADO')),
  wholesale_token_id uuid references public.wholesale_tokens(id),
  stock_deducted    boolean not null default false,  -- controle interno da baixa de estoque
  created_at        timestamptz not null default now(),
  paid_at           timestamptz
);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_seller_idx on public.orders (seller_id);
create index if not exists orders_customer_idx on public.orders (customer_id);
create index if not exists orders_created_idx on public.orders (created_at);
create index if not exists orders_paid_idx on public.orders (paid_at);

create table if not exists public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  product_id    uuid references public.products(id),
  product_name  text not null,
  quantity      integer not null check (quantity > 0),
  unit_price    numeric(12,2) not null,
  subtotal      numeric(12,2) not null
);
create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.settings (
  id                   integer primary key default 1 check (id = 1),  -- linha única
  store_name           text not null default 'Minha Loja',
  store_whatsapp       text not null default '5500000000000',          -- DDI 55 + DDD + número
  wholesale_min_order  numeric(12,2) not null default 300.00
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- v2: aparência, WhatsApp por vendedor, tokens de varejo e referência nos itens
alter table public.settings
  add column if not exists logo_url text,
  add column if not exists background_url text,
  add column if not exists theme text not null default 'light',
  add column if not exists accent_color text not null default '#f59e0b',
  add column if not exists tagline text not null default 'Importados & variedades',
  add column if not exists marquee_text text,
  add column if not exists marquee_enabled boolean not null default false,
  add column if not exists carousel_enabled boolean not null default true;
-- v3: controle do fundo, cores dos cards/textos e temas personalizados
alter table public.settings
  add column if not exists bg_overlay smallint not null default 25,      -- % de escurecimento/clareamento do fundo
  add column if not exists panel_opacity smallint not null default 75,   -- % de opacidade dos cards e barras
  add column if not exists surface_color text,                           -- cor dos cards/barras (null = padrão do tema)
  add column if not exists text_color text,                              -- cor dos textos (null = padrão do tema)
  add column if not exists custom_themes jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists promo boolean not null default false;
alter table public.sellers add column if not exists whatsapp text;          -- 55 + DDD + número
alter table public.wholesale_tokens add column if not exists kind text not null default 'WHOLESALE';
alter table public.order_items add column if not exists product_sku text;
alter table public.order_items add column if not exists product_image_url text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='settings_theme_chk') then
    alter table public.settings add constraint settings_theme_chk check (theme in ('light','dark'));
  end if;
  if not exists (select 1 from pg_constraint where conname='settings_visual_chk') then
    alter table public.settings add constraint settings_visual_chk
      check (bg_overlay between 0 and 90 and panel_opacity between 20 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname='wholesale_tokens_kind_chk') then
    alter table public.wholesale_tokens add constraint wholesale_tokens_kind_chk check (kind in ('WHOLESALE','RETAIL'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. SEGURANÇA (RLS)
-- Todo acesso aos dados passa pelo servidor Next.js com a
-- SUPABASE_SERVICE_ROLE_KEY (que ignora RLS). Por isso NENHUMA política
-- é criada para anon/authenticated: com a chave anon (pública) não é
-- possível ler nada — inclusive price_wholesale.
-- ---------------------------------------------------------------------
alter table public.sellers          enable row level security;
alter table public.customers        enable row level security;
alter table public.products         enable row level security;
alter table public.wholesale_tokens enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;
alter table public.settings         enable row level security;

-- Camada extra: remove privilégios diretos das roles públicas.
revoke all on public.sellers, public.customers, public.products, public.wholesale_tokens,
              public.orders, public.order_items, public.settings
  from anon, authenticated;

-- O servidor (service_role) precisa de acesso total.
grant all on public.sellers, public.customers, public.products, public.wholesale_tokens,
             public.orders, public.order_items, public.settings
  to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------
-- 3. STORAGE — bucket "product-images"
-- Leitura pública das imagens; escrita apenas pelo servidor (service_role).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
  on conflict (id) do update set public = true;

drop policy if exists "product-images: leitura publica" on storage.objects;
create policy "product-images: leitura publica"
  on storage.objects for select
  to public
  using (bucket_id = 'product-images');

drop policy if exists "product-images: upload servidor" on storage.objects;
create policy "product-images: upload servidor"
  on storage.objects for insert
  to service_role
  with check (bucket_id = 'product-images');

drop policy if exists "product-images: update servidor" on storage.objects;
create policy "product-images: update servidor"
  on storage.objects for update
  to service_role
  using (bucket_id = 'product-images')
  with check (bucket_id = 'product-images');

drop policy if exists "product-images: delete servidor" on storage.objects;
create policy "product-images: delete servidor"
  on storage.objects for delete
  to service_role
  using (bucket_id = 'product-images');

-- ---------------------------------------------------------------------
-- 4. TRIGGERS
-- ---------------------------------------------------------------------

-- 4.1 updated_at automático em products
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.touch_updated_at();

-- 4.2 Baixa automática de estoque quando o pedido vira PAGO_SEPARAR.
--     Também preenche paid_at e devolve o estoque se um pedido já
--     baixado for CANCELADO.
create or replace function public.handle_order_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Pagamento confirmado: baixa estoque uma única vez
  if new.status = 'PAGO_SEPARAR'
     and old.status is distinct from 'PAGO_SEPARAR'
     and not old.stock_deducted then

    update public.products p
       set stock = p.stock - oi.qty
      from (select product_id, sum(quantity) as qty
              from public.order_items
             where order_id = new.id and product_id is not null
             group by product_id) oi
     where p.id = oi.product_id;

    new.stock_deducted := true;
    if new.paid_at is null then
      new.paid_at := now();
    end if;
  end if;

  -- Cancelamento de pedido que já tinha baixado estoque: estorna
  if new.status = 'CANCELADO'
     and old.status is distinct from 'CANCELADO'
     and old.stock_deducted then

    update public.products p
       set stock = p.stock + oi.qty
      from (select product_id, sum(quantity) as qty
              from public.order_items
             where order_id = new.id and product_id is not null
             group by product_id) oi
     where p.id = oi.product_id;

    new.stock_deducted := false;
  end if;

  return new;
end $$;

drop trigger if exists trg_orders_stock on public.orders;
create trigger trg_orders_stock
  before update of status on public.orders
  for each row execute function public.handle_order_stock();

-- ---------------------------------------------------------------------
-- 5. FUNÇÃO TRANSACIONAL DE CRIAÇÃO DE PEDIDO
-- Chamada SOMENTE pelo servidor (service_role). Os preços são lidos do
-- banco — o navegador envia apenas product_id e quantidade.
-- p_items: [{"product_id":"uuid","quantity":2}, ...]
-- ---------------------------------------------------------------------
create or replace function public.create_order(
  p_customer_name     text,
  p_customer_phone    text,
  p_seller_id         uuid,
  p_sale_type         text,
  p_payment_method    text,
  p_delivery_type     text,
  p_delivery_address  text,
  p_items             jsonb,
  p_wholesale_token_id uuid default null
)
returns table (order_id uuid, order_number integer, total_amount numeric)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_customer_id uuid;
  v_order_id    uuid;
  v_number      integer;
  v_total       numeric(12,2) := 0;
  v_min         numeric(12,2);
  v_item        record;
  v_phone       text := regexp_replace(coalesce(p_customer_phone,''), '\D', '', 'g');
begin
  if length(v_phone) < 10 then
    raise exception 'TELEFONE_INVALIDO';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'CARRINHO_VAZIO';
  end if;
  if p_sale_type not in ('RETAIL','WHOLESALE') then
    raise exception 'TIPO_VENDA_INVALIDO';
  end if;

  -- Cliente (upsert pelo telefone)
  insert into public.customers (name, phone, address, first_order_at, last_order_at)
  values (trim(p_customer_name), v_phone,
          case when p_delivery_type = 'ENTREGA' then p_delivery_address end,
          now(), now())
  on conflict (phone) do update
     set name = excluded.name,
         address = coalesce(excluded.address, public.customers.address),
         first_order_at = coalesce(public.customers.first_order_at, excluded.first_order_at),
         last_order_at = now()
  returning id into v_customer_id;

  insert into public.orders (customer_id, seller_id, sale_type, payment_method,
                             delivery_type, delivery_address, wholesale_token_id)
  values (v_customer_id, p_seller_id, p_sale_type, p_payment_method, p_delivery_type,
          case when p_delivery_type = 'ENTREGA' then p_delivery_address end,
          p_wholesale_token_id)
  returning id, orders.order_number into v_order_id, v_number;

  for v_item in
    select p.id, p.name, p.sku, p.image_url, p.stock,
           case when p_sale_type = 'WHOLESALE' then p.price_wholesale else p.price_retail end as price,
           sum(greatest((i->>'quantity')::int, 0))::int as qty
      from jsonb_array_elements(p_items) i
      join public.products p on p.id = (i->>'product_id')::uuid and p.active
     group by p.id, p.name, p.sku, p.image_url, p.stock, p.price_wholesale, p.price_retail
  loop
    if v_item.qty <= 0 then continue; end if;
    if v_item.qty > v_item.stock then
      raise exception 'ESTOQUE_INSUFICIENTE: %', v_item.name;
    end if;
    insert into public.order_items (order_id, product_id, product_name, product_sku, product_image_url, quantity, unit_price, subtotal)
    values (v_order_id, v_item.id, v_item.name, v_item.sku, v_item.image_url, v_item.qty, v_item.price, v_item.price * v_item.qty);
    v_total := v_total + v_item.price * v_item.qty;
  end loop;

  if v_total <= 0 then
    raise exception 'CARRINHO_VAZIO';
  end if;

  if p_sale_type = 'WHOLESALE' then
    select wholesale_min_order into v_min from public.settings where id = 1;
    if v_total < coalesce(v_min, 0) then
      raise exception 'PEDIDO_MINIMO_ATACADO';
    end if;
  end if;

  update public.orders set total_amount = v_total where id = v_order_id;

  return query select v_order_id, v_number, v_total;
end $$;

revoke all on function public.create_order(text,text,uuid,text,text,text,text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.create_order(text,text,uuid,text,text,text,text,jsonb,uuid) to service_role;
revoke all on function public.handle_order_stock() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. DADOS INICIAIS (opcional — edite à vontade)
-- ---------------------------------------------------------------------
insert into public.sellers (name, code, commission_rate)
values ('Loja (balcão)', 'loja', 0)
on conflict (code) do nothing;
-- ---------------------------------------------------------------------
-- v4: senha do painel no banco, exclusão de pedidos e zerar testes
-- ---------------------------------------------------------------------
create table if not exists public.admin_auth (
  id            integer primary key default 1 check (id = 1),
  password_hash text not null,                 -- scrypt (gerado pelo servidor)
  updated_at    timestamptz not null default now()
);
alter table public.admin_auth enable row level security;
revoke all on public.admin_auth from anon, authenticated;
grant all on public.admin_auth to service_role;

-- Exclui UM pedido. Se p_restock e o pedido tinha baixado estoque, devolve os itens.
create or replace function public.admin_delete_order(p_id uuid, p_restock boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_restock then
    update public.products p
       set stock = p.stock + x.qty
      from (select oi.product_id, sum(oi.quantity) as qty
              from public.order_items oi
              join public.orders o on o.id = oi.order_id
             where o.id = p_id and o.stock_deducted and oi.product_id is not null
             group by oi.product_id) x
     where p.id = x.product_id;
  end if;
  delete from public.orders where id = p_id;      -- itens saem junto (on delete cascade)
  get diagnostics n = row_count;
  return n;
end $$;

-- Zera TODOS os pedidos (dados de teste). Produtos, fotos, vendedores, tokens e aparência ficam.
create or replace function public.admin_reset_sales(p_restock boolean, p_delete_customers boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_restock then
    update public.products p
       set stock = p.stock + x.qty
      from (select oi.product_id, sum(oi.quantity) as qty
              from public.order_items oi
              join public.orders o on o.id = oi.order_id
             where o.stock_deducted and oi.product_id is not null
             group by oi.product_id) x
     where p.id = x.product_id;
  end if;
  delete from public.order_items where true;
  delete from public.orders where true;
  get diagnostics n = row_count;
  if p_delete_customers then
    delete from public.customers where true;
  end if;
  -- numeração volta a começar do #1
  perform setval(pg_get_serial_sequence('public.orders', 'order_number'), 1, false);
  return n;
end $$;

revoke all on function public.admin_delete_order(uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_reset_sales(boolean, boolean) from public, anon, authenticated;
grant execute on function public.admin_delete_order(uuid, boolean) to service_role;
grant execute on function public.admin_reset_sales(boolean, boolean) to service_role;
