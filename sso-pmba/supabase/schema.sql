-- =====================================================================
-- GPE — Gestão de Pessoal e Efetivo (P1/RH) — Multiunidade PMBA
-- Banco: Supabase (PostgreSQL 15+). Execute inteiro no SQL Editor.
-- Idempotente: pode ser executado novamente sem perder dados.
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists unaccent;

-- ---------------------------------------------------------------------
-- 1. UNIDADE (OPM) — configuração e padrão único de documentos
-- ---------------------------------------------------------------------
create table if not exists public.opm (
  id                    uuid primary key default gen_random_uuid(),
  sistema_nome          text not null default 'Gestão de Pessoal e Efetivo',
  sistema_sigla         text not null default 'GPE',
  instituicao           text not null default 'POLÍCIA MILITAR DA BAHIA',
  cpr                   text,                      -- Comando Regional
  nome_oficial          text not null default 'Unidade Policial Militar',
  sigla                 text,                      -- ex.: 99ª CIPM
  endereco              text,
  cidade_uf             text,
  telefone              text,
  email                 text,
  logo_url              text,                      -- logo da unidade (bucket institucional)
  brasao_url            text,                      -- brasão Bahia/PMBA (bucket institucional)
  comandante_nome       text,
  comandante_posto      text,
  subcomandante_nome    text,
  subcomandante_posto   text,
  chefe_p1_nome         text,
  chefe_p1_posto        text,
  cet_percentuais       int[] not null default '{10,15,20,25,30}',
  portal_token          text not null unique default encode(gen_random_bytes(12), 'hex'),
  portal_ativo          boolean not null default true,
  rodape_texto          text default 'Documento gerado eletronicamente pelo GPE.',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- Modo TV (painel público somente leitura para a TV corporativa)
alter table public.opm add column if not exists tv_token text unique default encode(gen_random_bytes(12), 'hex');
alter table public.opm add column if not exists tv_ativo boolean not null default false;
update public.opm set tv_token = encode(gen_random_bytes(12), 'hex') where tv_token is null;
alter table public.opm alter column tv_token set not null;

-- Perfis de acesso (1 usuário do Supabase Auth -> 1 OPM)
--   admin    = Administrador: gerencia o sistema (configurações da OPM, usuários e acessos) e opera tudo
--   chefe    = Chefe do Setor: gerencia e opera (inclui excluir registros)
--   auxiliar = Auxiliar: opera (cadastra, altera, aprova, emite), sem excluir registros
--   pm       = policial (reservado; o PM usa o Portal por link)
create table if not exists public.usuarios (
  id          uuid primary key references auth.users(id) on delete cascade,
  opm_id      uuid not null references public.opm(id) on delete cascade,
  nome        text,
  email       text,
  perfil      text not null default 'auxiliar',
  ativo       boolean not null default true,
  policial_id uuid,                                  -- quando perfil = 'pm'
  created_at  timestamptz not null default now()
);
-- migração de instalações anteriores ('gestor' -> 'chefe')
alter table public.usuarios add column if not exists email text;
alter table public.usuarios add column if not exists ativo boolean not null default true;
alter table public.usuarios drop constraint if exists usuarios_perfil_check;
update public.usuarios set perfil = 'chefe' where perfil = 'gestor';
alter table public.usuarios add constraint usuarios_perfil_check check (perfil in ('admin','comandante','subcomandante','chefe','auxiliar','pm'));
alter table public.usuarios alter column perfil set default 'auxiliar';
update public.usuarios u set email = lower(a.email) from auth.users a where a.id = u.id and u.email is null;

-- Convites: o Administrador cadastra e-mail + perfil; a pessoa cria a conta com esse e-mail
-- e é vinculada automaticamente à OPM (função aceitar_convite). Dispensa chave de serviço no navegador.
create table if not exists public.usuarios_convites (
  id         uuid primary key default gen_random_uuid(),
  opm_id     uuid not null references public.opm(id) on delete cascade,
  email      text not null unique check (email = lower(btrim(email)) and email like '%_@_%'),
  nome       text,
  perfil     text not null check (perfil in ('comandante','subcomandante','chefe','auxiliar')),
  criado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. TABELAS DE APOIO (configuráveis por OPM)
-- ---------------------------------------------------------------------
-- Postos e graduações com PESO de precedência (menor peso = maior posto)
create table if not exists public.postos_graduacoes (
  id        uuid primary key default gen_random_uuid(),
  opm_id    uuid not null references public.opm(id) on delete cascade,
  sigla     text not null,
  descricao text,
  peso      int  not null,
  ativo     boolean not null default true,
  civil     boolean not null default false,   -- "Funcionário Civil": dispensa dados exclusivos de militar
  unique (opm_id, sigla)
);
alter table public.postos_graduacoes add column if not exists civil boolean not null default false;

create table if not exists public.setores (
  id      uuid primary key default gen_random_uuid(),
  opm_id  uuid not null references public.opm(id) on delete cascade,
  nome    text not null,
  ativo   boolean not null default true,
  unique (opm_id, nome)
);

create table if not exists public.tipos_afastamento (
  id                uuid primary key default gen_random_uuid(),
  opm_id            uuid not null references public.opm(id) on delete cascade,
  nome              text not null,
  status_resultante text not null,           -- status gravado no Pecúlio durante o afastamento
  cor               text not null default '#90816A',
  sistema           boolean not null default false,  -- tipos padrão não podem ser excluídos
  unique (opm_id, nome)
);

-- ---------------------------------------------------------------------
-- 3. PECÚLIO DIGITAL (efetivo)
-- ---------------------------------------------------------------------
create table if not exists public.policiais (
  id                    uuid primary key default gen_random_uuid(),
  opm_id                uuid not null references public.opm(id) on delete cascade,
  -- pessoais / funcionais
  foto_url              text,                           -- caminho no bucket privado "fotos"
  posto_id              uuid references public.postos_graduacoes(id) on delete set null,
  cargo_funcao          text,                           -- cargo/função (funcionário civil)
  nome_completo         text not null,
  nome_guerra           text,
  matricula             text not null,
  cpf                   text not null,
  rg                    text,
  data_nascimento       date,
  data_admissao         date,
  tipo_sanguineo        text check (tipo_sanguineo in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  telefone              text,
  email                 text,
  cep                   text,
  logradouro            text,
  numero                text,
  complemento           text,
  bairro                text,
  cidade                text,
  uf                    text default 'BA',
  status_funcional      text not null default 'Ativo',
  setor_id              uuid references public.setores(id) on delete set null,
  -- habilitação
  cnh_numero            text,
  cnh_categoria         text check (cnh_categoria in ('A','B','AB','C','D','E','AC','AD','AE')),
  cnh_validade          date,
  taf_validade          date,
  -- gratificações
  recebe_cet            boolean not null default false,
  cet_percentual        int,
  cet_portaria          text,
  cet_viatura           text,
  recebe_substituicao   boolean not null default false,
  subst_cargo           text,
  subst_posto_id        uuid references public.postos_graduacoes(id) on delete set null,
  subst_titular_id      uuid references public.policiais(id) on delete set null,
  subst_titular_nome    text,
  subst_inicio          date,
  subst_fim             date,
  subst_portaria        text,
  -- fluxo de conferência
  situacao_cadastro     text not null default 'aprovado'
                        check (situacao_cadastro in ('aprovado','aguardando_conferencia')),
  origem                text not null default 'rh' check (origem in ('rh','portal','importacao')),
  observacoes           text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (opm_id, matricula),
  constraint cet_coerente check (not recebe_cet or cet_percentual is not null)
);
create index if not exists policiais_opm_idx on public.policiais(opm_id);
alter table public.policiais add column if not exists cargo_funcao text;

-- Assinatura eletrônica (PIN): tabela isolada, com RLS e SEM políticas =>
-- inacessível pelo navegador; só as funções SECURITY DEFINER leem/gravam.
create table if not exists public.assinaturas_pin (
  policial_id     uuid primary key references public.policiais(id) on delete cascade,
  pin_hash        text not null,                 -- bcrypt (pgcrypto)
  tentativas      int  not null default 0,
  bloqueado_ate   timestamptz,
  atualizado_em   timestamptz not null default now()
);
create index if not exists policiais_posto_idx on public.policiais(posto_id);

-- ---------------------------------------------------------------------
-- 4. FÉRIAS (3 opções -> definição do RH)
-- ---------------------------------------------------------------------
create table if not exists public.ferias (
  id                uuid primary key default gen_random_uuid(),
  opm_id            uuid not null references public.opm(id) on delete cascade,
  policial_id       uuid not null references public.policiais(id) on delete cascade,
  exercicio         int  not null,
  parcelamento      text not null default '30' check (parcelamento in ('30','15+15','10+20','20+10','10+10+10')),
  opcoes            jsonb not null default '[]',   -- [{"mes":1,"inicio":"2027-01-05"}, x3]
  opcao_escolhida   int check (opcao_escolhida between 0 and 3),  -- 0 = alternativa do RH
  data_inicio       date,
  dias              int default 30,
  data_fim          date generated always as (data_inicio + (dias - 1)) stored,
  justificativa     text,
  boletim           text,
  status            text not null default 'Aguardando Análise'
                    check (status in ('Aguardando Análise','Programado','Em Férias','Concluído','Indeferido')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (policial_id, exercicio)
);
create index if not exists ferias_opm_idx on public.ferias(opm_id, exercicio);

-- ---------------------------------------------------------------------
-- 5. AFASTAMENTOS
-- ---------------------------------------------------------------------
create table if not exists public.afastamentos (
  id            uuid primary key default gen_random_uuid(),
  opm_id        uuid not null references public.opm(id) on delete cascade,
  policial_id   uuid not null references public.policiais(id) on delete cascade,
  tipo_id       uuid not null references public.tipos_afastamento(id),
  data_inicio   date not null,
  data_fim      date not null,
  data_retorno  date generated always as (data_fim + 1) stored,
  boletim       text,
  observacoes   text,
  created_at    timestamptz not null default now(),
  check (data_fim >= data_inicio)
);
create index if not exists afast_opm_idx on public.afastamentos(opm_id, data_fim);

-- ---------------------------------------------------------------------
-- 6. PROTOCOLO DIGITAL / ENTREGAS COM ASSINATURA POR PIN
-- ---------------------------------------------------------------------
create table if not exists public.entregas_lotes (
  id              uuid primary key default gen_random_uuid(),
  opm_id          uuid not null references public.opm(id) on delete cascade,
  titulo          text not null,
  item_descricao  text not null,
  quantidade      int  not null default 1,
  data_entrega    date not null default current_date,
  status          text not null default 'Aberto' check (status in ('Aberto','Encerrado')),
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now()
);

create table if not exists public.entregas_itens (
  id            uuid primary key default gen_random_uuid(),
  opm_id        uuid not null references public.opm(id) on delete cascade,
  lote_id       uuid not null references public.entregas_lotes(id) on delete cascade,
  policial_id   uuid not null references public.policiais(id) on delete cascade,
  assinado_em   timestamptz,
  hash          text,                            -- SHA-256 do carimbo
  carimbo       jsonb,                           -- snapshot: posto, nome, matrícula, data/hora
  canal         text check (canal in ('presencial','link')),
  unique (lote_id, policial_id)
);

-- ---------------------------------------------------------------------
-- 7. CERTIDÕES / MODELOS / NUMERAÇÃO DE CONTROLE
-- ---------------------------------------------------------------------
create table if not exists public.modelos_documentos (
  id          uuid primary key default gen_random_uuid(),
  opm_id      uuid not null references public.opm(id) on delete cascade,
  codigo      text not null,            -- CTS, VINCULO, NADA_CONSTA, FERIAS_LP, ou personalizado
  titulo      text not null,
  corpo       text not null,            -- texto com {{VARIAVEIS}}
  created_at  timestamptz not null default now(),
  unique (opm_id, codigo)
);

create table if not exists public.controle_numeracao (
  opm_id  uuid not null references public.opm(id) on delete cascade,
  ano     int  not null,
  ultimo  int  not null default 0,
  primary key (opm_id, ano)
);

create table if not exists public.documentos_emitidos (
  id              uuid primary key default gen_random_uuid(),
  opm_id          uuid not null references public.opm(id) on delete cascade,
  numero_controle text not null,
  tipo            text not null,          -- PECULIO, MAPA_CET, MAPA_SUBST, FERIAS, CERTIDAO, ANIVERSARIANTES, ENTREGA
  titulo          text not null,
  formato         text not null check (formato in ('pdf','xlsx','docx')),
  policial_id     uuid references public.policiais(id) on delete set null,
  emitido_por     uuid references auth.users(id),
  emitido_em      timestamptz not null default now(),
  unique (opm_id, numero_controle)
);

-- =====================================================================
-- FUNÇÕES AUXILIARES DE SEGURANÇA
-- =====================================================================
create or replace function public.current_opm_id() returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select opm_id from public.usuarios where id = auth.uid()
$$;

-- Operador do RH ativo: Administrador, Chefe do Setor ou Auxiliar (lê, cadastra, altera, aprova, emite)
create or replace function public.is_gestor() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo and perfil in ('admin','chefe','auxiliar'))
$$;

-- Pode excluir registros: Administrador e Chefe do Setor
create or replace function public.pode_excluir() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo and perfil in ('admin','chefe'))
$$;

-- Administrador: configurações da OPM, tabelas de apoio, usuários e acessos
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo and perfil = 'admin')
$$;

create or replace function public.current_policial_id() returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select policial_id from public.usuarios where id = auth.uid()
$$;

-- updated_at automático
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists t_opm_touch on public.opm;
create trigger t_opm_touch before update on public.opm for each row execute function public.touch_updated_at();
drop trigger if exists t_pol_touch on public.policiais;
create trigger t_pol_touch before update on public.policiais for each row execute function public.touch_updated_at();
drop trigger if exists t_fer_touch on public.ferias;
create trigger t_fer_touch before update on public.ferias for each row execute function public.touch_updated_at();

-- Seeds padrão ao criar uma OPM (postos PMBA, setores, tipos de afastamento, modelos)
create or replace function public.seed_opm() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.postos_graduacoes (opm_id, sigla, descricao, peso) values
    (new.id,'CEL PM','Coronel',10),(new.id,'TEN CEL PM','Tenente-Coronel',20),
    (new.id,'MAJ PM','Major',30),(new.id,'CAP PM','Capitão',40),
    (new.id,'1º TEN PM','Primeiro-Tenente',50),(new.id,'TEN PM','Tenente',50),
    (new.id,'ASP PM','Aspirante a Oficial',60),(new.id,'ST PM','Subtenente',70),
    (new.id,'1º SGT PM','Primeiro-Sargento',80),(new.id,'SGT RR PM','Sargento (RR)',90),
    (new.id,'AL SGT PM','Aluno Sargento',100),(new.id,'CB PM','Cabo',110),
    (new.id,'AL CB PM','Aluno Cabo',120),(new.id,'SD 1ª CL PM','Soldado de 1ª Classe',130),
    (new.id,'AL SD PM','Aluno Soldado',140)
  on conflict do nothing;
  insert into public.postos_graduacoes (opm_id, sigla, descricao, peso, civil)
  values (new.id,'FUNC CIVIL','Funcionário Civil',900,true) on conflict do nothing;

  insert into public.setores (opm_id, nome)
  select new.id, s from unnest(array['Sede','P1','P3','P4','SPO','1º Pelotão','2º Pelotão',
    'Companhia Destacada','Guarnição/VTR']) s
  on conflict do nothing;

  insert into public.tipos_afastamento (opm_id, nome, status_resultante, cor, sistema) values
    (new.id,'Licença Médica','Licença Médica','#B45309',true),
    (new.id,'Licença Prêmio','Licença Prêmio','#7D7364',true),
    (new.id,'Curso / Estágio','Curso','#4A6A8A',true)
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists t_seed_opm on public.opm;
create trigger t_seed_opm after insert on public.opm for each row execute function public.seed_opm();

-- Primeiro acesso: o usuário autenticado cria sua OPM e vira admin
create or replace function public.criar_opm_inicial(p_nome text, p_sigla text default null)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if exists(select 1 from public.usuarios where id = auth.uid()) then
    raise exception 'Usuário já vinculado a uma OPM';
  end if;
  insert into public.opm (nome_oficial, sigla) values (p_nome, p_sigla) returning id into v_id;
  insert into public.usuarios (id, opm_id, perfil, nome, email)
    select auth.uid(), v_id, 'admin', u.email, lower(u.email) from auth.users u where u.id = auth.uid();
  return v_id;
end $$;

-- Vincula o usuário autenticado à OPM que o convidou (chamada no login). Exige e-mail confirmado.
create or replace function public.aceitar_convite() returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_email text; c public.usuarios_convites;
begin
  if auth.uid() is null then return null; end if;
  if exists(select 1 from public.usuarios where id = auth.uid()) then
    return (select opm_id from public.usuarios where id = auth.uid());
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then return null; end if;
  select * into c from public.usuarios_convites where email = v_email;
  if not found then return null; end if;
  insert into public.usuarios (id, opm_id, nome, email, perfil) values (auth.uid(), c.opm_id, c.nome, v_email, c.perfil);
  delete from public.usuarios_convites where id = c.id;
  return c.opm_id;
end $$;

-- Proteções da tabela de usuários: sempre ao menos 1 Administrador ativo; usuário não troca de OPM
create or replace function public.t_usuarios_guarda() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'UPDATE' and new.opm_id is distinct from old.opm_id then
    raise exception 'Não é permitido mover o usuário para outra unidade';
  end if;
  if old.perfil = 'admin' and old.ativo
     and (tg_op = 'DELETE' or new.perfil <> 'admin' or not new.ativo)
     and exists(select 1 from public.opm where id = old.opm_id)
     and not exists(select 1 from public.usuarios where opm_id = old.opm_id and perfil = 'admin' and ativo and id <> old.id) then
    raise exception 'A unidade precisa de pelo menos um Administrador ativo';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists t_usuarios_guarda on public.usuarios;
create trigger t_usuarios_guarda before update or delete on public.usuarios
  for each row execute function public.t_usuarios_guarda();

-- Numeração de controle sequencial por OPM/ano: 0001/2026
create or replace function public.registrar_documento(
  p_tipo text, p_titulo text, p_formato text, p_policial_id uuid default null
) returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_opm uuid := public.current_opm_id(); v_ano int := extract(year from now()); v_n int; v_num text;
begin
  if not public.is_gestor() then raise exception 'Sem permissão'; end if;
  insert into public.controle_numeracao (opm_id, ano, ultimo) values (v_opm, v_ano, 1)
  on conflict (opm_id, ano) do update set ultimo = controle_numeracao.ultimo + 1
  returning ultimo into v_n;
  v_num := lpad(v_n::text, 4, '0') || '/' || v_ano;
  insert into public.documentos_emitidos (opm_id, numero_controle, tipo, titulo, formato, policial_id, emitido_por)
  values (v_opm, v_num, p_tipo, p_titulo, p_formato, p_policial_id, auth.uid());
  return v_num;
end $$;

-- =====================================================================
-- AUTOMAÇÃO DE STATUS (férias e afastamentos) — rodar diariamente
-- =====================================================================
-- Status lançados à mão pelo RH são mantidos quando não há afastamento/férias vigente
create or replace function public._status_manual(p_status text) returns text
language sql immutable as $$
  select case when p_status in ('À Disposição','Agregado','Reserva Remunerada','Inativo') then p_status else 'Ativo' end
$$;

create or replace function public.atualizar_status_funcional() returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.ferias set status = 'Em Férias'
   where status = 'Programado' and current_date between data_inicio and data_fim;
  update public.ferias set status = 'Concluído'
   where status in ('Programado','Em Férias') and current_date > data_fim;

  update public.policiais p set status_funcional = coalesce(
    (select t.status_resultante from public.afastamentos a
       join public.tipos_afastamento t on t.id = a.tipo_id
      where a.policial_id = p.id and current_date between a.data_inicio and a.data_fim
      order by a.data_inicio desc limit 1),
    (select 'Em Férias' from public.ferias f
      where f.policial_id = p.id and f.status = 'Em Férias' limit 1),
    public._status_manual(p.status_funcional))
  where p.status_funcional is distinct from coalesce(
    (select t.status_resultante from public.afastamentos a
       join public.tipos_afastamento t on t.id = a.tipo_id
      where a.policial_id = p.id and current_date between a.data_inicio and a.data_fim
      order by a.data_inicio desc limit 1),
    (select 'Em Férias' from public.ferias f
      where f.policial_id = p.id and f.status = 'Em Férias' limit 1),
    public._status_manual(p.status_funcional));
end $$;

-- Recalcula também quando um afastamento/férias é gravado
create or replace function public.t_recalcular_status() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;   -- evita recursão
  perform public.atualizar_status_funcional();
  return null;
end $$;

drop trigger if exists t_afast_status on public.afastamentos;
create trigger t_afast_status after insert or update or delete on public.afastamentos
  for each statement execute function public.t_recalcular_status();
drop trigger if exists t_ferias_status on public.ferias;
create trigger t_ferias_status after insert or update of data_inicio, dias, status on public.ferias
  for each statement execute function public.t_recalcular_status();

-- Agendamento diário 00:05 (habilite a extensão pg_cron em Database > Extensions)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'sso_status_diario';
    perform cron.schedule('sso_status_diario', '5 3 * * *', 'select public.atualizar_status_funcional()');
  end if;
end $$;

-- =====================================================================
-- VIEW: efetivo ordenado pela REGRA DE OURO (hierarquia + antiguidade)
-- =====================================================================
create or replace view public.v_efetivo_ordenado with (security_invoker = true) as
select p.*, pg.sigla as posto_sigla, pg.peso as posto_peso, s.nome as setor_nome,
       row_number() over (partition by p.opm_id
         order by pg.peso nulls last, p.data_admissao nulls last, p.data_nascimento nulls last, p.nome_completo) as ordem
from public.policiais p
left join public.postos_graduacoes pg on pg.id = p.posto_id
left join public.setores s on s.id = p.setor_id;

-- =====================================================================
-- PORTAL DO PM (acesso anônimo por link da unidade + Matrícula + CPF)
-- =====================================================================
create or replace function public._so_digitos(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t,''), '\D', '', 'g') $$;

create or replace function public.portal_info(p_token text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'opm', jsonb_build_object('id', o.id, 'sistema_sigla', o.sistema_sigla, 'sistema_nome', o.sistema_nome,
       'nome_oficial', o.nome_oficial, 'sigla', o.sigla, 'cpr', o.cpr, 'logo_url', o.logo_url,
       'brasao_url', o.brasao_url, 'instituicao', o.instituicao),
    'postos', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'sigla',sigla,'peso',peso,'civil',civil) order by peso),'[]')
                 from public.postos_graduacoes where opm_id = o.id and ativo),
    'setores', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'nome',nome) order by nome),'[]')
                 from public.setores where opm_id = o.id and ativo))
  from public.opm o where o.portal_token = p_token and o.portal_ativo
$$;

create or replace function public._portal_policial(p_token text, p_matricula text, p_cpf text)
returns public.policiais language sql stable security definer set search_path = public, extensions as $$
  select p.* from public.policiais p join public.opm o on o.id = p.opm_id
   where o.portal_token = p_token and o.portal_ativo
     and p.matricula = trim(p_matricula) and public._so_digitos(p.cpf) = public._so_digitos(p_cpf)
$$;

create or replace function public.portal_acessar(p_token text, p_matricula text, p_cpf text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare p public.policiais;
begin
  p := public._portal_policial(p_token, p_matricula, p_cpf);
  if p.id is null then return null; end if;
  return jsonb_build_object(
    'policial', to_jsonb(p),
    'tem_pin', exists(select 1 from public.assinaturas_pin where policial_id = p.id),
    'ferias', (select coalesce(jsonb_agg(to_jsonb(f) order by exercicio desc),'[]') from public.ferias f where f.policial_id = p.id),
    'entregas', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'titulo', l.titulo,
                   'item_descricao', l.item_descricao, 'quantidade', l.quantidade, 'assinado_em', i.assinado_em, 'hash', i.hash)),'[]')
                 from public.entregas_itens i join public.entregas_lotes l on l.id = i.lote_id
                 where i.policial_id = p.id and l.status = 'Aberto'));
end $$;

-- Envio/atualização cadastral pelo próprio PM. Entra "Aguardando Conferência RH".
create or replace function public.portal_enviar(p_token text, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_opm uuid; v_id uuid; v_mat text := trim(p_dados->>'matricula'); v_cpf text := p_dados->>'cpf';
        v_existente public.policiais; v_pin_atual text;
begin
  select id into v_opm from public.opm where portal_token = p_token and portal_ativo;
  if v_opm is null then raise exception 'Link inválido ou desativado'; end if;
  if coalesce(v_mat,'') = '' or length(public._so_digitos(v_cpf)) <> 11 then
    raise exception 'Matrícula e CPF são obrigatórios';
  end if;

  select * into v_existente from public.policiais where opm_id = v_opm and matricula = v_mat;
  if v_existente.id is not null and public._so_digitos(v_existente.cpf) <> public._so_digitos(v_cpf) then
    raise exception 'Matrícula já cadastrada com outro CPF. Procure a P1.';
  end if;

  insert into public.policiais as p (opm_id, matricula, cpf, nome_completo, nome_guerra, posto_id, rg,
      data_nascimento, data_admissao, tipo_sanguineo, telefone, email, cep, logradouro, numero, complemento,
      bairro, cidade, uf, setor_id, cnh_numero, cnh_categoria, cnh_validade, foto_url,
      cargo_funcao, situacao_cadastro, origem)
  values (v_opm, v_mat, v_cpf, upper(p_dados->>'nome_completo'), upper(p_dados->>'nome_guerra'),
      nullif(p_dados->>'posto_id','')::uuid, p_dados->>'rg',
      nullif(p_dados->>'data_nascimento','')::date, nullif(p_dados->>'data_admissao','')::date,
      nullif(p_dados->>'tipo_sanguineo',''), p_dados->>'telefone', p_dados->>'email', p_dados->>'cep',
      p_dados->>'logradouro', p_dados->>'numero', p_dados->>'complemento', p_dados->>'bairro',
      p_dados->>'cidade', coalesce(p_dados->>'uf','BA'), nullif(p_dados->>'setor_id','')::uuid,
      p_dados->>'cnh_numero', nullif(p_dados->>'cnh_categoria',''), nullif(p_dados->>'cnh_validade','')::date,
      nullif(p_dados->>'foto_url',''), nullif(trim(p_dados->>'cargo_funcao'),''), 'aguardando_conferencia', 'portal')
  on conflict (opm_id, matricula) do update set
      nome_completo = excluded.nome_completo, nome_guerra = excluded.nome_guerra,
      posto_id = coalesce(excluded.posto_id, p.posto_id), rg = excluded.rg,
      data_nascimento = excluded.data_nascimento, data_admissao = excluded.data_admissao,
      tipo_sanguineo = excluded.tipo_sanguineo, telefone = excluded.telefone, email = excluded.email,
      cep = excluded.cep, logradouro = excluded.logradouro, numero = excluded.numero,
      complemento = excluded.complemento, bairro = excluded.bairro, cidade = excluded.cidade, uf = excluded.uf,
      setor_id = coalesce(excluded.setor_id, p.setor_id), cnh_numero = excluded.cnh_numero,
      cnh_categoria = excluded.cnh_categoria, cnh_validade = excluded.cnh_validade,
      foto_url = coalesce(excluded.foto_url, p.foto_url),
      cargo_funcao = excluded.cargo_funcao,
      situacao_cadastro = 'aguardando_conferencia'
  returning id into v_id;

  -- PIN (assinatura eletrônica): 4 a 6 dígitos, gravado apenas como hash bcrypt
  if coalesce(p_dados->>'pin','') <> '' then
    if p_dados->>'pin' !~ '^\d{4,6}$' then raise exception 'PIN deve ter de 4 a 6 dígitos'; end if;
    select pin_hash into v_pin_atual from public.assinaturas_pin where policial_id = v_id;
    if v_pin_atual is not null and crypt(coalesce(p_dados->>'pin_atual',''), v_pin_atual) <> v_pin_atual then
      raise exception 'PIN atual incorreto';
    end if;
    insert into public.assinaturas_pin (policial_id, pin_hash) values (v_id, crypt(p_dados->>'pin', gen_salt('bf', 10)))
    on conflict (policial_id) do update set pin_hash = excluded.pin_hash, tentativas = 0, bloqueado_ate = null, atualizado_em = now();
  end if;

  -- 3 opções de férias
  if p_dados ? 'ferias' and jsonb_typeof(p_dados->'ferias') = 'object' then
    insert into public.ferias (opm_id, policial_id, exercicio, parcelamento, opcoes, status)
    values (v_opm, v_id, (p_dados->'ferias'->>'exercicio')::int,
            coalesce(p_dados->'ferias'->>'parcelamento','30'), p_dados->'ferias'->'opcoes', 'Aguardando Análise')
    on conflict (policial_id, exercicio) do update
      set opcoes = excluded.opcoes, parcelamento = excluded.parcelamento
      where public.ferias.status = 'Aguardando Análise';
  end if;
  return v_id;
end $$;

-- Validação de PIN + carimbo eletrônico (uso interno)
create or replace function public._assinar(p_item uuid, p_pin text, p_canal text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare i public.entregas_itens; p public.policiais; a public.assinaturas_pin; pg text; l public.entregas_lotes;
        v_agora timestamptz := now(); v_hash text; v_carimbo jsonb;
begin
  select * into i from public.entregas_itens where id = p_item for update;
  if i.id is null then raise exception 'Item de entrega não encontrado'; end if;
  if i.assinado_em is not null then raise exception 'Recebimento já assinado em %', to_char(i.assinado_em at time zone 'America/Bahia','DD/MM/YYYY HH24:MI'); end if;
  select * into l from public.entregas_lotes where id = i.lote_id;
  if l.status <> 'Aberto' then raise exception 'Lote encerrado'; end if;
  select * into p from public.policiais where id = i.policial_id;
  select * into a from public.assinaturas_pin where policial_id = p.id for update;
  if a.policial_id is null then raise exception 'Policial sem Assinatura Eletrônica (PIN) cadastrada'; end if;
  if a.bloqueado_ate is not null and a.bloqueado_ate > v_agora then
    raise exception 'PIN bloqueado por tentativas incorretas até %', to_char(a.bloqueado_ate at time zone 'America/Bahia','HH24:MI');
  end if;
  if crypt(coalesce(p_pin,''), a.pin_hash) <> a.pin_hash then
    -- a exceção desfaria o contador; por isso o erro é devolvido sem exceção
    update public.assinaturas_pin set tentativas = tentativas + 1,
      bloqueado_ate = case when tentativas + 1 >= 5 then v_agora + interval '15 minutes' end
     where policial_id = p.id;
    return jsonb_build_object('erro', case when a.tentativas + 1 >= 5
      then 'PIN incorreto. Assinatura bloqueada por 15 minutos.'
      else 'PIN incorreto. Tentativa ' || (a.tentativas + 1) || ' de 5.' end);
  end if;
  update public.assinaturas_pin set tentativas = 0, bloqueado_ate = null where policial_id = p.id;
  perform set_config('sso.assinando', 'on', true);
  select sigla into pg from public.postos_graduacoes where id = p.posto_id;
  v_hash := upper(encode(digest(concat_ws('|', i.id, l.id, p.id, p.matricula, l.item_descricao,
            to_char(v_agora at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US'), a.pin_hash), 'sha256'), 'hex'));
  v_carimbo := jsonb_build_object('posto', pg, 'nome', p.nome_completo, 'nome_guerra', p.nome_guerra,
     'matricula', p.matricula, 'data_hora', v_agora, 'hash', v_hash, 'canal', p_canal);
  update public.entregas_itens set assinado_em = v_agora, hash = v_hash, carimbo = v_carimbo, canal = p_canal
   where id = i.id;
  return v_carimbo;
end $$;
revoke all on function public._assinar(uuid, text, text) from public, anon, authenticated;

-- Assinatura presencial (terminal do setor, sessão do gestor)
create or replace function public.assinar_recebimento(p_item uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_gestor() or not exists(select 1 from public.entregas_itens where id = p_item and opm_id = public.current_opm_id())
    then raise exception 'Sem permissão'; end if;
  return public._assinar(p_item, p_pin, 'presencial');
end $$;

-- Assinatura via link individual (Matrícula + CPF + PIN)
create or replace function public.portal_assinar(p_token text, p_matricula text, p_cpf text, p_item uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare p public.policiais;
begin
  p := public._portal_policial(p_token, p_matricula, p_cpf);
  if p.id is null or not exists(select 1 from public.entregas_itens where id = p_item and policial_id = p.id)
    then raise exception 'Acesso negado'; end if;
  return public._assinar(p_item, p_pin, 'link');
end $$;

-- Gestor redefine o PIN de um policial (ex.: esquecimento) — PIN temporário
create or replace function public.redefinir_pin(p_policial uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_gestor() then raise exception 'Sem permissão'; end if;
  if p_pin !~ '^\d{4,6}$' then raise exception 'PIN deve ter de 4 a 6 dígitos'; end if;
  if not exists(select 1 from public.policiais where id = p_policial and opm_id = public.current_opm_id()) then
    raise exception 'Policial não encontrado';
  end if;
  insert into public.assinaturas_pin (policial_id, pin_hash) values (p_policial, crypt(p_pin, gen_salt('bf', 10)))
  on conflict (policial_id) do update set pin_hash = excluded.pin_hash, tentativas = 0, bloqueado_ate = null, atualizado_em = now();
end $$;

grant execute on function public.portal_info(text), public.portal_acessar(text,text,text),
  public.portal_enviar(text,jsonb), public.portal_assinar(text,text,text,uuid,text) to anon, authenticated;
grant execute on function public.assinar_recebimento(uuid,text), public.redefinir_pin(uuid,text),
  public.registrar_documento(text,text,text,uuid), public.criar_opm_inicial(text,text) to authenticated;


-- =====================================================================
-- MODO TV — resumo do efetivo para a TV corporativa (público via token, somente leitura).
-- Não expõe CPF, matrícula, contatos, fotos nem o MOTIVO de afastamentos individuais.
-- =====================================================================
create or replace function public.tv_painel(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare o public.opm; v_hoje date := (now() at time zone 'America/Bahia')::date; r jsonb;
begin
  select * into o from public.opm where tv_token = p_token and tv_ativo;
  if not found then return null; end if;
  with pol as (
    select p.id, coalesce(nullif(p.nome_guerra,''), p.nome_completo) as nome, p.data_nascimento, p.setor_id,
           coalesce(g.sigla, '') as posto, coalesce(g.peso, 999) as peso,
           coalesce(
             (select t.status_resultante from public.afastamentos a join public.tipos_afastamento t on t.id = a.tipo_id
               where a.policial_id = p.id and v_hoje between a.data_inicio and a.data_fim order by a.data_inicio desc limit 1),
             (select 'Em Férias' from public.ferias f where f.policial_id = p.id and f.status in ('Programado','Em Férias')
               and v_hoje between f.data_inicio and f.data_fim limit 1),
             public._status_manual(p.status_funcional)) as status
      from public.policiais p left join public.postos_graduacoes g on g.id = p.posto_id
     where p.opm_id = o.id and p.situacao_cadastro = 'aprovado'
  ), ret as (
    select pol.posto, pol.nome, pol.peso, a.data_fim + 1 as data from public.afastamentos a join pol on pol.id = a.policial_id
     where a.data_fim + 1 between v_hoje and v_hoje + 7
    union all
    select pol.posto, pol.nome, pol.peso, f.data_fim + 1 from public.ferias f join pol on pol.id = f.policial_id
     where f.status in ('Programado','Em Férias') and f.data_fim + 1 between v_hoje and v_hoje + 7
  )
  select jsonb_build_object(
    'opm', jsonb_build_object('sistema_sigla', o.sistema_sigla, 'sistema_nome', o.sistema_nome, 'nome_oficial', o.nome_oficial,
       'sigla', o.sigla, 'cpr', o.cpr, 'instituicao', o.instituicao, 'logo_url', o.logo_url, 'brasao_url', o.brasao_url),
    'gerado_em', now(), 'hoje', v_hoje,
    'status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from pol group by status) x),
    'postos', (select coalesce(jsonb_agg(jsonb_build_object('sigla', nullif(posto,''), 'total', n, 'prontos', pr) order by peso), '[]')
                 from (select posto, peso, count(*) n, count(*) filter (where status = 'Ativo') pr from pol group by posto, peso) x),
    'setores', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', n, 'prontos', pr) order by n desc, nome), '[]')
                 from (select coalesce(s.nome, 'Sem setor') nome, count(*) n, count(*) filter (where pol.status = 'Ativo') pr
                         from pol left join public.setores s on s.id = pol.setor_id group by 1) x),
    'aniversariantes', (select coalesce(jsonb_agg(jsonb_build_object('posto', nullif(posto,''), 'nome', nome,
                           'dia', extract(day from data_nascimento)::int) order by extract(day from data_nascimento), peso, nome), '[]')
                          from pol where extract(month from data_nascimento) = extract(month from v_hoje)),
    'ferias', (select coalesce(jsonb_agg(jsonb_build_object('posto', nullif(pol.posto,''), 'nome', pol.nome, 'inicio', f.data_inicio,
                  'fim', f.data_fim, 'em_gozo', v_hoje between f.data_inicio and f.data_fim) order by f.data_inicio, pol.peso), '[]')
                 from public.ferias f join pol on pol.id = f.policial_id
                where f.status in ('Programado','Em Férias') and f.data_inicio is not null
                  and f.data_fim >= v_hoje and f.data_inicio <= v_hoje + 30),
    'retornos', (select coalesce(jsonb_agg(jsonb_build_object('posto', nullif(posto,''), 'nome', nome, 'data', data) order by data, peso), '[]') from ret)
  ) into r;
  return r;
end $$;
grant execute on function public.tv_painel(text) to anon, authenticated;
grant execute on function public.aceitar_convite() to authenticated;

-- =====================================================================
-- ROW LEVEL SECURITY — isolamento por OPM e por perfil
-- =====================================================================
alter table public.opm                 enable row level security;
alter table public.usuarios            enable row level security;
alter table public.postos_graduacoes   enable row level security;
alter table public.setores             enable row level security;
alter table public.tipos_afastamento   enable row level security;
alter table public.policiais           enable row level security;
alter table public.ferias              enable row level security;
alter table public.afastamentos        enable row level security;
alter table public.entregas_lotes      enable row level security;
alter table public.entregas_itens      enable row level security;
alter table public.modelos_documentos  enable row level security;
alter table public.controle_numeracao  enable row level security;
alter table public.assinaturas_pin     enable row level security;   -- sem políticas: fechado ao navegador
alter table public.documentos_emitidos enable row level security;

-- OPM: membros leem, admin altera
drop policy if exists opm_select on public.opm;
create policy opm_select on public.opm for select to authenticated using (id = public.current_opm_id());
drop policy if exists opm_update on public.opm;
create policy opm_update on public.opm for update to authenticated
  using (id = public.current_opm_id() and public.is_admin()) with check (id = public.current_opm_id());

-- Usuários: cada um vê os da sua OPM; o Administrador altera perfil/ativo e remove (inclusão só por convite)
drop policy if exists usu_select on public.usuarios;
create policy usu_select on public.usuarios for select to authenticated using (opm_id = public.current_opm_id());
drop policy if exists usu_admin on public.usuarios;
drop policy if exists usu_admin_upd on public.usuarios;
create policy usu_admin_upd on public.usuarios for update to authenticated
  using (opm_id = public.current_opm_id() and public.is_admin())
  with check (opm_id = public.current_opm_id() and public.is_admin());
drop policy if exists usu_admin_del on public.usuarios;
create policy usu_admin_del on public.usuarios for delete to authenticated
  using (opm_id = public.current_opm_id() and public.is_admin() and id <> auth.uid());

alter table public.usuarios_convites enable row level security;
drop policy if exists conv_admin on public.usuarios_convites;
create policy conv_admin on public.usuarios_convites for all to authenticated
  using (opm_id = public.current_opm_id() and public.is_admin())
  with check (opm_id = public.current_opm_id() and public.is_admin());

-- Permissões por ação em cada tabela da OPM:
--   leitura / inclusão / alteração : operadores (Administrador, Chefe do Setor, Auxiliar)
--   exclusão                       : Administrador e Chefe do Setor
--   postos e setores (tabelas do sistema): escrita só do Administrador; leitura de todos da OPM
--   histórico de documentos e numeração : exclusão só do Administrador
do $$ declare t text; cfg boolean; del text; begin
  foreach t in array array['postos_graduacoes','setores','tipos_afastamento','modelos_documentos','entregas_lotes',
                           'documentos_emitidos','controle_numeracao','policiais','ferias','afastamentos','entregas_itens'] loop
    cfg := t in ('postos_graduacoes','setores');
    del := case when cfg or t in ('documentos_emitidos','controle_numeracao') then 'public.is_admin()' else 'public.pode_excluir()' end;
    execute format('drop policy if exists %1$s_gestor on public.%1$s', t);
    execute format('drop policy if exists %1$s_ler on public.%1$s', t);
    execute format('drop policy if exists %1$s_incluir on public.%1$s', t);
    execute format('drop policy if exists %1$s_alterar on public.%1$s', t);
    execute format('drop policy if exists %1$s_excluir on public.%1$s', t);
    execute format('create policy %1$s_ler on public.%1$s for select to authenticated
                    using (opm_id = public.current_opm_id() and public.is_gestor())', t);
    execute format('create policy %1$s_incluir on public.%1$s for insert to authenticated
                    with check (opm_id = public.current_opm_id() and %2$s)', t, case when cfg then 'public.is_admin()' else 'public.is_gestor()' end);
    execute format('create policy %1$s_alterar on public.%1$s for update to authenticated
                    using (opm_id = public.current_opm_id() and %2$s)
                    with check (opm_id = public.current_opm_id() and %2$s)', t, case when cfg then 'public.is_admin()' else 'public.is_gestor()' end);
    execute format('create policy %1$s_excluir on public.%1$s for delete to authenticated
                    using (opm_id = public.current_opm_id() and %2$s)', t, del);
  end loop;
  foreach t in array array['postos_graduacoes','setores','tipos_afastamento'] loop
    execute format('drop policy if exists %1$s_leitura on public.%1$s', t);
    execute format('create policy %1$s_leitura on public.%1$s for select to authenticated
                    using (opm_id = public.current_opm_id())', t);
  end loop;
end $$;
drop policy if exists policiais_proprio on public.policiais;
create policy policiais_proprio on public.policiais for select to authenticated using (id = public.current_policial_id());
drop policy if exists ferias_proprio on public.ferias;
create policy ferias_proprio on public.ferias for select to authenticated using (policial_id = public.current_policial_id());
drop policy if exists afast_proprio on public.afastamentos;
create policy afast_proprio on public.afastamentos for select to authenticated using (policial_id = public.current_policial_id());
drop policy if exists itens_proprio on public.entregas_itens;
create policy itens_proprio on public.entregas_itens for select to authenticated using (policial_id = public.current_policial_id());

revoke all on public.assinaturas_pin from anon, authenticated;

-- Carimbo eletrônico só pode ser gravado pela função _assinar (impede assinatura "na mão")
create or replace function public.t_protege_carimbo() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('sso.assinando', true), '') <> 'on' and (
     new.assinado_em is distinct from old.assinado_em or new.hash is distinct from old.hash
     or new.carimbo is distinct from old.carimbo) then
    raise exception 'O carimbo eletrônico só pode ser gerado pela assinatura com PIN';
  end if;
  return new;
end $$;
drop trigger if exists t_itens_carimbo on public.entregas_itens;
create trigger t_itens_carimbo before update on public.entregas_itens for each row execute function public.t_protege_carimbo();

create or replace function public.t_itens_novos() returns trigger language plpgsql as $$
begin new.assinado_em := null; new.hash := null; new.carimbo := null; new.canal := null; return new; end $$;
drop trigger if exists t_itens_ins on public.entregas_itens;
create trigger t_itens_ins before insert on public.entregas_itens for each row execute function public.t_itens_novos();

-- =====================================================================
-- STORAGE
--   fotos          (PRIVADO)  <opm_id>/<policial_id>.jpg  e  pendentes/<opm_id>/<uuid>.jpg (portal)
--   institucional  (PÚBLICO)  <opm_id>/logo.png, <opm_id>/brasao.png
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos','fotos', false, 2097152, array['image/jpeg','image/png','image/webp']),
       ('institucional','institucional', true, 2097152, array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists fotos_gestor on storage.objects;
create policy fotos_gestor on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and public.is_gestor() and (
         (storage.foldername(name))[1] = public.current_opm_id()::text or
         ((storage.foldername(name))[1] = 'pendentes' and (storage.foldername(name))[2] = public.current_opm_id()::text)))
  with check (bucket_id = 'fotos' and public.is_gestor() and (storage.foldername(name))[1] = public.current_opm_id()::text);

-- o visitante do portal (anon) não enxerga a tabela opm via RLS: a checagem roda como definer
create or replace function public.portal_upload_permitido(p_opm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.opm where id::text = p_opm and portal_ativo);
$$;
revoke all on function public.portal_upload_permitido(text) from public;
grant execute on function public.portal_upload_permitido(text) to anon, authenticated;

drop policy if exists fotos_portal_upload on storage.objects;
create policy fotos_portal_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = 'pendentes'
              and public.portal_upload_permitido((storage.foldername(name))[2]));

drop policy if exists inst_leitura on storage.objects;
create policy inst_leitura on storage.objects for select using (bucket_id = 'institucional');
drop policy if exists inst_admin on storage.objects;
create policy inst_admin on storage.objects for all to authenticated
  using (bucket_id = 'institucional' and public.is_admin() and (storage.foldername(name))[1] = public.current_opm_id()::text)
  with check (bucket_id = 'institucional' and public.is_admin() and (storage.foldername(name))[1] = public.current_opm_id()::text);

-- =====================================================================
-- ENDURECIMENTO: search_path fixo e EXECUTE só para quem precisa
-- =====================================================================
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('touch_updated_at','_status_manual','_so_digitos','t_protege_carimbo','t_itens_novos')
  loop execute format('alter function %s set search_path = public, extensions', f.sig); end loop;

  -- internas (triggers, cron e auxiliares): ninguém chama pela API
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('_portal_policial','atualizar_status_funcional','seed_opm','t_recalcular_status','t_usuarios_guarda')
  loop execute format('revoke all on function %s from public, anon, authenticated', f.sig); end loop;

  -- só usuários logados
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('aceitar_convite','assinar_recebimento','redefinir_pin','registrar_documento',
             'criar_opm_inicial','current_opm_id','current_policial_id','is_gestor','is_admin','pode_excluir')
  loop execute format('revoke all on function %s from public, anon', f.sig);
       execute format('grant execute on function %s to authenticated', f.sig); end loop;
end $$;

-- =====================================================================
-- NOME DA APLICAÇÃO: GPE — Gestão de Pessoal e Efetivo
-- Bancos já criados: troca os padrões e atualiza só as unidades que ainda usam o nome antigo sem alteração.
-- =====================================================================
alter table public.opm alter column sistema_sigla set default 'GPE';
alter table public.opm alter column sistema_nome  set default 'Gestão de Pessoal e Efetivo';
alter table public.opm alter column rodape_texto  set default 'Documento gerado eletronicamente pelo GPE.';
update public.opm set sistema_sigla = 'GPE' where sistema_sigla = 'SSO';
update public.opm set sistema_nome = 'Gestão de Pessoal e Efetivo' where sistema_nome = 'Sistema de Gestão de Pessoal';
update public.opm set rodape_texto = 'Documento gerado eletronicamente pelo GPE.' where rodape_texto = 'Documento gerado eletronicamente pelo SSO.';

-- =====================================================================
-- FUNCIONÁRIO CIVIL (bancos já criados)
-- =====================================================================
insert into public.postos_graduacoes (opm_id, sigla, descricao, peso, civil)
select id, 'FUNC CIVIL', 'Funcionário Civil', 900, true from public.opm
on conflict (opm_id, sigla) do update set civil = true;

-- =====================================================================
-- HIERARQUIA DE USUÁRIOS (GPE)
--   admin         = Administrador (único): cria e remove qualquer usuário; configurações da OPM
--   comandante    = Comandante (único): prerrogativas do Chefe do Setor + cria/remove o Chefe do Setor
--   subcomandante = Subcomandante (único): prerrogativas do Chefe do Setor
--   chefe         = Chefe do Setor (único): opera e exclui registros; cria/remove Auxiliares
--   auxiliar      = Auxiliar: opera o dia a dia, sem excluir
-- Comandante e Subcomandante também criam/removem Auxiliares (prerrogativa do Chefe do Setor).
-- Ninguém se cadastra sozinho numa unidade existente: o acesso nasce de um convite.
-- =====================================================================
alter table public.usuarios drop constraint if exists usuarios_perfil_check;
alter table public.usuarios add constraint usuarios_perfil_check
  check (perfil in ('admin','comandante','subcomandante','chefe','auxiliar','pm'));

alter table public.usuarios_convites drop constraint if exists usuarios_convites_perfil_check;
alter table public.usuarios_convites add constraint usuarios_convites_perfil_check
  check (perfil in ('comandante','subcomandante','chefe','auxiliar'));

-- Perfil do usuário logado (ativo)
create or replace function public.perfil_atual() returns text
language sql stable security definer set search_path = public, extensions as $$
  select perfil from public.usuarios where id = auth.uid() and ativo
$$;

-- Quem gerencia quem
create or replace function public.pode_gerir_perfil(p_alvo text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select case public.perfil_atual()
    when 'admin'         then p_alvo in ('admin','comandante','subcomandante','chefe','auxiliar')
    when 'comandante'    then p_alvo in ('chefe','auxiliar')
    when 'subcomandante' then p_alvo = 'auxiliar'
    when 'chefe'         then p_alvo = 'auxiliar'
    else false end
$$;

-- Operadores do RH e quem pode excluir registros
create or replace function public.is_gestor() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo
                and perfil in ('admin','comandante','subcomandante','chefe','auxiliar'))
$$;
create or replace function public.pode_excluir() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo
                and perfil in ('admin','comandante','subcomandante','chefe'))
$$;

-- Um único Administrador, Comandante, Subcomandante e Chefe do Setor por unidade
create unique index if not exists usuarios_perfil_unico
  on public.usuarios (opm_id, perfil) where perfil in ('admin','comandante','subcomandante','chefe');
create unique index if not exists convites_perfil_unico
  on public.usuarios_convites (opm_id, perfil) where perfil in ('comandante','subcomandante','chefe');

create or replace function public.t_perfil_unico() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_nome text;
begin
  if new.perfil not in ('admin','comandante','subcomandante','chefe') then return new; end if;
  v_nome := case new.perfil when 'admin' then 'Administrador' when 'comandante' then 'Comandante'
                            when 'subcomandante' then 'Subcomandante' else 'Chefe do Setor' end;
  if tg_table_name = 'usuarios' then
    if exists(select 1 from public.usuarios where opm_id = new.opm_id and perfil = new.perfil and id <> new.id)
       or exists(select 1 from public.usuarios_convites where opm_id = new.opm_id and perfil = new.perfil and email <> coalesce(lower(new.email), '')) then
      raise exception 'Esta unidade já tem um %. Remova o atual antes de designar outro.', v_nome using errcode = 'P0001';
    end if;
  else
    if exists(select 1 from public.usuarios where opm_id = new.opm_id and perfil = new.perfil)
       or exists(select 1 from public.usuarios_convites where opm_id = new.opm_id and perfil = new.perfil and id <> new.id) then
      raise exception 'Esta unidade já tem um % (ou convite pendente). Remova o atual antes de designar outro.', v_nome using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists t_perfil_unico on public.usuarios;
create trigger t_perfil_unico before insert or update of perfil on public.usuarios
  for each row execute function public.t_perfil_unico();
drop trigger if exists t_perfil_unico on public.usuarios_convites;
create trigger t_perfil_unico before insert or update of perfil on public.usuarios_convites
  for each row execute function public.t_perfil_unico();

-- Usuários: cada um vê os da OPM; altera/remove só quem tem hierarquia sobre o perfil (antes e depois)
drop policy if exists usu_admin_upd on public.usuarios;
drop policy if exists usu_gerir_upd on public.usuarios;
create policy usu_gerir_upd on public.usuarios for update to authenticated
  using (opm_id = public.current_opm_id() and public.pode_gerir_perfil(perfil) and id <> auth.uid())
  with check (opm_id = public.current_opm_id() and public.pode_gerir_perfil(perfil));
drop policy if exists usu_admin_del on public.usuarios;
drop policy if exists usu_gerir_del on public.usuarios;
create policy usu_gerir_del on public.usuarios for delete to authenticated
  using (opm_id = public.current_opm_id() and public.pode_gerir_perfil(perfil) and id <> auth.uid());

-- Convites: cada gestor convida e cancela os perfis que pode gerir
drop policy if exists conv_admin on public.usuarios_convites;
drop policy if exists conv_gerir on public.usuarios_convites;
create policy conv_gerir on public.usuarios_convites for all to authenticated
  using (opm_id = public.current_opm_id() and public.pode_gerir_perfil(perfil))
  with check (opm_id = public.current_opm_id() and public.pode_gerir_perfil(perfil));

revoke all on function public.t_perfil_unico() from public, anon, authenticated;
grant execute on function public.perfil_atual() to authenticated;
grant execute on function public.pode_gerir_perfil(text) to authenticated;

-- =====================================================================
-- ELEIÇÃO DO PM PADRÃO, ELOGIOS E ARQUIVO DE DOCUMENTOS (GPE)
-- =====================================================================
-- Comando da unidade: Administrador, Comandante e Subcomandante (conduzem as eleições)
create or replace function public.is_comando() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo and perfil in ('admin','comandante','subcomandante'))
$$;

create table if not exists public.eleicoes (
  id                 uuid primary key default gen_random_uuid(),
  opm_id             uuid not null references public.opm(id) on delete cascade,
  periodo            text not null check (periodo in ('mes','ano')),
  mes                int  check (mes between 1 and 12),
  ano                int  not null check (ano between 2000 and 2100),
  categoria          text not null check (categoria in ('oficial','praca')),
  modo               text not null check (modo in ('votacao','designacao')),
  status             text not null default 'aberta' check (status in ('aberta','encerrada')),
  token              text not null unique default encode(gen_random_bytes(12), 'hex'),
  candidatos         jsonb not null default '[]',  -- [{policial_id, posto, nome, nome_guerra, matricula, motivo}] (gerado pelo banco)
  resultado          jsonb,                        -- [{policial_id, votos}] (gerado pela apuração)
  fecha_em           timestamptz,
  vencedor_id        uuid references public.policiais(id) on delete set null,
  vencedor_nome      text,
  vencedor_posto     text,
  vencedor_matricula text,
  votos_vencedor     int,
  total_votos        int not null default 0,
  justificativa      text,
  criado_por         uuid default auth.uid(),
  created_at         timestamptz not null default now(),
  encerrada_em       timestamptz,
  constraint eleicoes_mes_ck check ((periodo = 'mes') = (mes is not null))
);
create unique index if not exists eleicoes_unica on public.eleicoes (opm_id, periodo, coalesce(mes, 0), ano, categoria);

-- Votos: secretos. Ninguém lê pela API; a contagem sai só pela apuração do Comando.
create table if not exists public.eleicao_votos (
  id           uuid primary key default gen_random_uuid(),
  eleicao_id   uuid not null references public.eleicoes(id) on delete cascade,
  eleitor_id   uuid references public.policiais(id) on delete set null,
  candidato_id uuid not null,
  votado_em    timestamptz not null default now(),
  unique (eleicao_id, eleitor_id)
);
alter table public.eleicao_votos enable row level security;
revoke all on public.eleicao_votos from anon, authenticated;

create or replace function public._categoria_pm(p_posto uuid) returns text
language sql stable security definer set search_path = public, extensions as $$
  select case when g.civil then null when g.peso < 70 then 'oficial' else 'praca' end
    from public.postos_graduacoes g where g.id = p_posto
$$;

create or replace function public.t_eleicao_valida() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_qtd int; p record;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('gpe.apurando', true), '') <> 'on' and (
     new.resultado is distinct from old.resultado or new.total_votos is distinct from old.total_votos
     or new.votos_vencedor is distinct from old.votos_vencedor) then
    raise exception 'O resultado da votação só é gerado pela apuração';
  end if;
  if tg_op = 'INSERT' then new.resultado := null; new.total_votos := 0; new.votos_vencedor := null; end if;
  if tg_op = 'UPDATE' and (new.opm_id <> old.opm_id or new.modo <> old.modo or new.categoria <> old.categoria) then
    raise exception 'Unidade, modo e categoria da eleição não podem ser alterados';
  end if;
  if tg_op = 'INSERT' or new.candidatos is distinct from old.candidatos then
    if tg_op = 'UPDATE' and exists(select 1 from public.eleicao_votos where eleicao_id = new.id) then
      raise exception 'A votação já recebeu votos: os candidatos não podem ser alterados';
    end if;
    v_qtd := (select count(distinct x.e->>'policial_id') from jsonb_array_elements(coalesce(new.candidatos, '[]')) x(e));
    new.candidatos := coalesce((
      select jsonb_agg(jsonb_build_object('policial_id', pol.id, 'posto', g.sigla, 'nome', pol.nome_completo,
               'nome_guerra', pol.nome_guerra, 'matricula', pol.matricula, 'motivo', nullif(trim(x.e->>'motivo'), '')) order by x.ord)
        from (select distinct on (e->>'policial_id') e, ord from jsonb_array_elements(coalesce(new.candidatos, '[]')) with ordinality t(e, ord)
               order by e->>'policial_id', ord) x
        join public.policiais pol on pol.id = (x.e->>'policial_id')::uuid and pol.opm_id = new.opm_id and pol.situacao_cadastro = 'aprovado'
        join public.postos_graduacoes g on g.id = pol.posto_id
       where public._categoria_pm(g.id) = new.categoria), '[]');
    if jsonb_array_length(new.candidatos) <> v_qtd then
      raise exception 'Há indicado(s) fora da categoria (%) ou fora do efetivo aprovado da unidade', case new.categoria when 'oficial' then 'Oficiais' else 'Praças' end;
    end if;
    if new.modo = 'votacao' and v_qtd < 3 then raise exception 'Indique pelo menos 3 nomes para a votação'; end if;
  end if;
  if new.vencedor_id is null then
    new.vencedor_nome := null; new.vencedor_posto := null; new.vencedor_matricula := null;
  elsif tg_op = 'INSERT' or new.vencedor_id is distinct from old.vencedor_id then
    select pol.nome_completo, g.sigla, pol.matricula, public._categoria_pm(g.id) as cat into p
      from public.policiais pol join public.postos_graduacoes g on g.id = pol.posto_id
     where pol.id = new.vencedor_id and pol.opm_id = new.opm_id;
    if p.cat is distinct from new.categoria then raise exception 'O eleito precisa ser da categoria da eleição'; end if;
    if new.modo = 'votacao' and not exists(select 1 from jsonb_array_elements(new.candidatos) c where (c->>'policial_id')::uuid = new.vencedor_id) then
      raise exception 'O eleito precisa estar entre os indicados';
    end if;
    new.vencedor_nome := p.nome_completo; new.vencedor_posto := p.sigla; new.vencedor_matricula := p.matricula;
  end if;
  if new.modo = 'designacao' then
    if new.vencedor_id is null then raise exception 'Informe o policial designado'; end if;
    new.status := 'encerrada'; new.encerrada_em := coalesce(new.encerrada_em, now());
  end if;
  return new;
end $$;
drop trigger if exists t_eleicao_valida on public.eleicoes;
create trigger t_eleicao_valida before insert or update on public.eleicoes for each row execute function public.t_eleicao_valida();

alter table public.eleicoes enable row level security;
drop policy if exists eleicoes_ler on public.eleicoes;
create policy eleicoes_ler on public.eleicoes for select to authenticated
  using (opm_id = public.current_opm_id() and public.is_gestor());
drop policy if exists eleicoes_comando on public.eleicoes;
create policy eleicoes_comando on public.eleicoes for all to authenticated
  using (opm_id = public.current_opm_id() and public.is_comando())
  with check (opm_id = public.current_opm_id() and public.is_comando());

-- Página pública de votação (link enviado ao efetivo)
create or replace function public.eleicao_info(p_token text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'opm', jsonb_build_object('sistema_sigla', o.sistema_sigla, 'nome_oficial', o.nome_oficial, 'sigla', o.sigla, 'cpr', o.cpr,
                              'logo_url', o.logo_url, 'instituicao', o.instituicao),
    'eleicao', jsonb_build_object('periodo', e.periodo, 'mes', e.mes, 'ano', e.ano, 'categoria', e.categoria, 'fecha_em', e.fecha_em,
                                  'aberta', e.status = 'aberta' and (e.fecha_em is null or e.fecha_em > now())),
    'candidatos', (select coalesce(jsonb_agg(jsonb_build_object('policial_id', c->>'policial_id', 'posto', c->>'posto', 'nome', c->>'nome',
                     'nome_guerra', c->>'nome_guerra', 'motivo', c->>'motivo', 'foto', pol.foto_url) order by ord), '[]')
                   from jsonb_array_elements(e.candidatos) with ordinality t(c, ord)
                   left join public.policiais pol on pol.id = (c->>'policial_id')::uuid),
    'vencedor', case when e.status = 'encerrada' and e.vencedor_id is not null
                     then jsonb_build_object('posto', e.vencedor_posto, 'nome', e.vencedor_nome) end)
  from public.eleicoes e join public.opm o on o.id = e.opm_id
  where e.token = p_token and e.modo = 'votacao'
$$;

create or replace function public.eleicao_votar(p_token text, p_matricula text, p_cpf text, p_candidato uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare e public.eleicoes; p public.policiais;
begin
  select * into e from public.eleicoes where token = p_token and modo = 'votacao';
  if e.id is null then raise exception 'Votação não encontrada'; end if;
  if e.status <> 'aberta' or (e.fecha_em is not null and e.fecha_em <= now()) then raise exception 'Esta votação está encerrada'; end if;
  select * into p from public.policiais
   where opm_id = e.opm_id and matricula = trim(p_matricula) and public._so_digitos(cpf) = public._so_digitos(p_cpf)
     and situacao_cadastro = 'aprovado';
  if p.id is null then raise exception 'Matrícula e CPF não conferem com o Pecúlio da unidade'; end if;
  if public._categoria_pm(p.posto_id) is null then raise exception 'Somente policiais militares do efetivo votam'; end if;
  if not exists(select 1 from jsonb_array_elements(e.candidatos) c where (c->>'policial_id')::uuid = p_candidato) then
    raise exception 'Candidato inválido';
  end if;
  if p_candidato = p.id then raise exception 'Não é permitido votar em si mesmo'; end if;
  insert into public.eleicao_votos (eleicao_id, eleitor_id, candidato_id) values (e.id, p.id, p_candidato)
  on conflict (eleicao_id, eleitor_id) do nothing;
  if not found then raise exception 'Seu voto já foi registrado nesta eleição'; end if;
  return to_char(now() at time zone 'America/Bahia', 'DD/MM/YYYY "às" HH24:MI');
end $$;

-- Parcial (só o Comando)
create or replace function public.eleicao_apuracao(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare e public.eleicoes;
begin
  if not public.is_comando() then raise exception 'Sem permissão'; end if;
  select * into e from public.eleicoes where id = p_id and opm_id = public.current_opm_id();
  if e.id is null then return null; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.eleicao_votos where eleicao_id = e.id),
    'eleitores', (select count(*) from public.policiais pol where pol.opm_id = e.opm_id and pol.situacao_cadastro = 'aprovado'
                   and public._categoria_pm(pol.posto_id) is not null),
    'votos', (select coalesce(jsonb_object_agg(candidato_id, n), '{}') from
               (select candidato_id, count(*) n from public.eleicao_votos where eleicao_id = e.id group by 1) x));
end $$;

-- Encerra e apura. Em empate, o Comando desempata entre os mais votados (p_vencedor).
create or replace function public.eleicao_encerrar(p_id uuid, p_vencedor uuid default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e public.eleicoes; r jsonb; v_total int; v_max int; v_top uuid[];
begin
  if not public.is_comando() then raise exception 'Sem permissão'; end if;
  select * into e from public.eleicoes where id = p_id and opm_id = public.current_opm_id() for update;
  if e.id is null or e.modo <> 'votacao' then raise exception 'Votação não encontrada'; end if;
  with c as (
    select (x.c->>'policial_id')::uuid as pid, x.ord, coalesce(v.n, 0)::int as votos
      from jsonb_array_elements(e.candidatos) with ordinality x(c, ord)
      left join (select candidato_id, count(*) n from public.eleicao_votos where eleicao_id = e.id group by 1) v
        on v.candidato_id = (x.c->>'policial_id')::uuid)
  select jsonb_agg(jsonb_build_object('policial_id', pid, 'votos', votos) order by votos desc, ord), coalesce(sum(votos), 0), max(votos)
    into r, v_total, v_max from c;
  select array_agg((x->>'policial_id')::uuid) into v_top from jsonb_array_elements(r) x where (x->>'votos')::int = v_max;
  if p_vencedor is not null then
    if v_max > 0 and not (p_vencedor = any(v_top)) then raise exception 'O desempate só pode escolher entre os mais votados'; end if;
  elsif v_max > 0 and array_length(v_top, 1) = 1 then
    p_vencedor := v_top[1];
  end if;
  perform set_config('gpe.apurando', 'on', true);
  update public.eleicoes set status = 'encerrada', encerrada_em = now(), resultado = r, total_votos = v_total,
         vencedor_id = p_vencedor, votos_vencedor = case when p_vencedor is null then null else
           (select (x->>'votos')::int from jsonb_array_elements(r) x where (x->>'policial_id')::uuid = p_vencedor) end
   where id = e.id;
  perform set_config('gpe.apurando', 'off', true);
  return jsonb_build_object('empate', p_vencedor is null and v_max > 0, 'sem_votos', v_max = 0,
                            'mais_votados', to_jsonb(coalesce(v_top, '{}')), 'total', v_total);
end $$;

-- Foto dos indicados visível na página pública enquanto a votação está aberta
create or replace function public.foto_de_candidato(p_nome text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.eleicoes e cross join jsonb_array_elements(e.candidatos) c
                  join public.policiais pol on pol.id = (c->>'policial_id')::uuid
                 where e.modo = 'votacao' and e.status = 'aberta' and pol.foto_url = p_nome)
$$;
drop policy if exists fotos_eleicao on storage.objects;
create policy fotos_eleicao on storage.objects for select to anon, authenticated
  using (bucket_id = 'fotos' and public.foto_de_candidato(name));

-- ELOGIOS
create table if not exists public.elogios (
  id              uuid primary key default gen_random_uuid(),
  opm_id          uuid not null references public.opm(id) on delete cascade,
  tipo            text not null default 'individual' check (tipo in ('individual','coletivo')),
  natureza        text not null default 'Elogio Individual',
  policiais       uuid[] not null default '{}',
  nomes           text,                -- "SD PM FULANO; CB PM BELTRANO" (fica mesmo se o cadastro sair)
  motivo          text not null,
  data            date not null default current_date,
  modelo_codigo   text,
  numeros         text,                -- números de controle dos documentos gerados
  criado_por      uuid default auth.uid(),
  created_at      timestamptz not null default now()
);
alter table public.elogios enable row level security;
drop policy if exists elogios_ler on public.elogios;
create policy elogios_ler on public.elogios for select to authenticated using (opm_id = public.current_opm_id() and public.is_gestor());
drop policy if exists elogios_incluir on public.elogios;
create policy elogios_incluir on public.elogios for insert to authenticated with check (opm_id = public.current_opm_id() and public.is_gestor());
drop policy if exists elogios_alterar on public.elogios;
create policy elogios_alterar on public.elogios for update to authenticated
  using (opm_id = public.current_opm_id() and public.is_gestor()) with check (opm_id = public.current_opm_id() and public.is_gestor());
drop policy if exists elogios_excluir on public.elogios;
create policy elogios_excluir on public.elogios for delete to authenticated using (opm_id = public.current_opm_id() and public.pode_excluir());

-- Modelo Word (.docx) anexado e arquivo gerado de cada documento
alter table public.modelos_documentos add column if not exists arquivo_path text;
alter table public.documentos_emitidos add column if not exists arquivo_path text;
alter table public.documentos_emitidos add column if not exists arquivo_nome text;
alter table public.documentos_emitidos add column if not exists tamanho_bytes bigint;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('arquivos', 'arquivos', false, 20971520, array['application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (bucket_id = 'arquivos' and public.is_gestor() and (storage.foldername(name))[1] = public.current_opm_id()::text);
drop policy if exists arquivos_incluir on storage.objects;
create policy arquivos_incluir on storage.objects for insert to authenticated
  with check (bucket_id = 'arquivos' and public.is_gestor() and (storage.foldername(name))[1] = public.current_opm_id()::text);
drop policy if exists arquivos_alterar on storage.objects;
create policy arquivos_alterar on storage.objects for update to authenticated
  using (bucket_id = 'arquivos' and public.is_gestor() and (storage.foldername(name))[1] = public.current_opm_id()::text)
  with check (bucket_id = 'arquivos' and public.is_gestor() and (storage.foldername(name))[1] = public.current_opm_id()::text);
drop policy if exists arquivos_excluir on storage.objects;
create policy arquivos_excluir on storage.objects for delete to authenticated
  using (bucket_id = 'arquivos' and public.is_admin() and (storage.foldername(name))[1] = public.current_opm_id()::text);

-- Restauração de backup (só o Administrador): mantém número de controle e data originais
create or replace function public.importar_documento(p jsonb) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_opm uuid := public.current_opm_id(); v_num text := p->>'numero_controle'; v_path text := nullif(p->>'arquivo_path', '');
begin
  if not public.is_admin() then raise exception 'Apenas o Administrador restaura backups'; end if;
  if v_num is null or v_num !~ '^\d{1,6}/\d{4}$' then raise exception 'Número de controle inválido: %', v_num; end if;
  if v_path is not null and split_part(v_path, '/', 1) <> v_opm::text then raise exception 'Caminho de arquivo inválido'; end if;
  if exists(select 1 from public.documentos_emitidos where opm_id = v_opm and numero_controle = v_num) then
    update public.documentos_emitidos set arquivo_path = coalesce(arquivo_path, v_path), arquivo_nome = coalesce(arquivo_nome, p->>'arquivo_nome'),
           tamanho_bytes = coalesce(tamanho_bytes, nullif(p->>'tamanho_bytes', '')::bigint)
     where opm_id = v_opm and numero_controle = v_num;
    return false;
  end if;
  insert into public.documentos_emitidos (opm_id, numero_controle, tipo, titulo, formato, policial_id, emitido_por, emitido_em,
                                          arquivo_path, arquivo_nome, tamanho_bytes)
  values (v_opm, v_num, coalesce(p->>'tipo', 'OUTROS'), coalesce(p->>'titulo', 'Documento restaurado'), p->>'formato',
          (select id from public.policiais where id::text = p->>'policial_id' and opm_id = v_opm), auth.uid(),
          coalesce((p->>'emitido_em')::timestamptz, now()), v_path, p->>'arquivo_nome', nullif(p->>'tamanho_bytes', '')::bigint);
  insert into public.controle_numeracao (opm_id, ano, ultimo)
  values (v_opm, split_part(v_num, '/', 2)::int, split_part(v_num, '/', 1)::int)
  on conflict (opm_id, ano) do update set ultimo = greatest(controle_numeracao.ultimo, excluded.ultimo);
  return true;
end $$;

-- Execução das funções
revoke all on function public._categoria_pm(uuid) from public, anon, authenticated;
revoke all on function public.t_eleicao_valida() from public, anon, authenticated;
revoke all on function public.is_comando() from public, anon;
grant execute on function public.is_comando() to authenticated;
revoke all on function public.eleicao_apuracao(uuid), public.eleicao_encerrar(uuid, uuid), public.importar_documento(jsonb) from public, anon;
grant execute on function public.eleicao_apuracao(uuid), public.eleicao_encerrar(uuid, uuid), public.importar_documento(jsonb) to authenticated;
revoke all on function public.eleicao_info(text), public.eleicao_votar(text, text, text, uuid), public.foto_de_candidato(text) from public;
grant execute on function public.eleicao_info(text), public.eleicao_votar(text, text, text, uuid), public.foto_de_candidato(text) to anon, authenticated;

-- =====================================================================
-- INSCRIÇÕES EM CURSOS E MAPA DE EFETIVO MENSAL (GPE)
-- =====================================================================
-- Dados funcionais usados no Mapa de Efetivo e na ficha de inscrição
alter table public.policiais add column if not exists sexo text;
alter table public.policiais add column if not exists quadro text;
alter table public.policiais add column if not exists condicao_saude text;
alter table public.policiais add column if not exists escala text;
alter table public.policiais add column if not exists transferencia text;
alter table public.policiais add column if not exists comportamento text;
alter table public.policiais add column if not exists plano_saude text;
alter table public.policiais add column if not exists plano_saude_numero text;
alter table public.policiais add column if not exists doc_identidade_path text;  -- Identidade Funcional (bucket arquivos)
alter table public.policiais add column if not exists doc_cnh_path text;         -- CNH (bucket arquivos)
do $$ begin
  alter table public.policiais add constraint policiais_sexo_ck check (sexo in ('M','F'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.policiais add constraint policiais_condicao_ck check (condicao_saude in ('Apto','Restrição operacional','Inapto'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.policiais add constraint policiais_escala_ck check (escala in ('Administrativa','Operacional','Apoio operacional','Afastado'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.policiais add constraint policiais_transf_ck check (transferencia in ('Regularizada','Pendente'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.policiais add constraint policiais_comport_ck check (comportamento in ('Excepcional','Ótimo','Bom','Insuficiente','Mau'));
exception when duplicate_object then null; end $$;

create table if not exists public.inscricoes_cursos (
  id                 uuid primary key default gen_random_uuid(),
  opm_id             uuid not null references public.opm(id) on delete cascade,
  policial_id        uuid not null references public.policiais(id) on delete cascade,
  curso              text not null,
  edital             text,
  edital_item        text,
  data               date not null default current_date,
  respostas          jsonb not null default '{}',
  numero_formulario  text,
  numero_certidao    text,
  criado_por         uuid default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists inscricoes_cursos_pol on public.inscricoes_cursos (policial_id);
alter table public.inscricoes_cursos enable row level security;
drop policy if exists inscricoes_cursos_ler on public.inscricoes_cursos;
create policy inscricoes_cursos_ler on public.inscricoes_cursos for select to authenticated
  using (opm_id = public.current_opm_id() and public.is_gestor());
drop policy if exists inscricoes_cursos_incluir on public.inscricoes_cursos;
create policy inscricoes_cursos_incluir on public.inscricoes_cursos for insert to authenticated
  with check (opm_id = public.current_opm_id() and public.is_gestor()
              and exists(select 1 from public.policiais p where p.id = policial_id and p.opm_id = public.current_opm_id()));
drop policy if exists inscricoes_cursos_alterar on public.inscricoes_cursos;
create policy inscricoes_cursos_alterar on public.inscricoes_cursos for update to authenticated
  using (opm_id = public.current_opm_id() and public.is_gestor())
  with check (opm_id = public.current_opm_id() and public.is_gestor()
              and exists(select 1 from public.policiais p where p.id = policial_id and p.opm_id = public.current_opm_id()));
drop policy if exists inscricoes_cursos_excluir on public.inscricoes_cursos;
create policy inscricoes_cursos_excluir on public.inscricoes_cursos for delete to authenticated
  using (opm_id = public.current_opm_id() and public.pode_excluir());
drop trigger if exists t_inscricoes_touch on public.inscricoes_cursos;
create trigger t_inscricoes_touch before update on public.inscricoes_cursos for each row execute function public.touch_updated_at();

-- Identidade Funcional e CNH (imagem ou PDF) também ficam no bucket privado "arquivos"
update storage.buckets set allowed_mime_types = array['application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel', 'image/jpeg', 'image/png', 'image/webp']
where id = 'arquivos';

-- Subcomandante na identificação da unidade
alter table public.opm add column if not exists subcomandante_posto text;
alter table public.opm add column if not exists subcomandante_nome text;

-- =====================================================================
-- USUÁRIO CRIADO PELO SISTEMA COM SENHA PROVISÓRIA (função gerir-usuario)
-- =====================================================================
alter table public.usuarios add column if not exists trocar_senha boolean not null default false;

create or replace function public.senha_trocada() returns void
language sql security definer set search_path = public, extensions as $$
  update public.usuarios set trocar_senha = false where id = auth.uid();
$$;
revoke all on function public.senha_trocada() from public, anon;
grant execute on function public.senha_trocada() to authenticated;

create or replace function public.gpe_auth_id(p_email text) returns uuid
language sql stable security definer set search_path = public, auth, extensions as $$
  select id from auth.users where lower(email) = lower(btrim(p_email)) limit 1
$$;
revoke all on function public.gpe_auth_id(text) from public, anon, authenticated;
grant execute on function public.gpe_auth_id(text) to service_role;
-- =====================================================================
-- Portal do PM: dados para os documentos automáticos + anexos (Identidade Funcional e CNH)
-- =====================================================================
-- O policial envia os anexos pelo portal para <opm>/portal/<aleatório>.<ext> no bucket privado "arquivos"
-- (só PDF ou imagem). Ninguém de fora lê: a leitura continua restrita aos gestores da OPM.
drop policy if exists arquivos_portal_upload on storage.objects;
create policy arquivos_portal_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'arquivos' and (storage.foldername(name))[2] = 'portal'
              and array_length(storage.foldername(name), 1) = 2
              and lower(storage.extension(name)) in ('pdf','jpg','jpeg','png','webp')
              and public.portal_upload_permitido((storage.foldername(name))[1]));

create or replace function public._portal_doc(p_opm uuid, p_caminho text) returns text
language sql immutable as $$
  select case when p_caminho ~ ('^' || p_opm::text || '/portal/[A-Za-z0-9_-]+\.(pdf|jpg|jpeg|png|webp)$') then p_caminho end
$$;

create or replace function public.portal_enviar(p_token text, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_opm uuid; v_id uuid; v_mat text := trim(p_dados->>'matricula'); v_cpf text := p_dados->>'cpf';
        v_existente public.policiais; v_pin_atual text;
        v_sexo text := nullif(p_dados->>'sexo','');
begin
  select id into v_opm from public.opm where portal_token = p_token and portal_ativo;
  if v_opm is null then raise exception 'Link inválido ou desativado'; end if;
  if coalesce(v_mat,'') = '' or length(public._so_digitos(v_cpf)) <> 11 then
    raise exception 'Matrícula e CPF são obrigatórios';
  end if;
  if v_sexo is not null and v_sexo not in ('M','F') then v_sexo := null; end if;

  select * into v_existente from public.policiais where opm_id = v_opm and matricula = v_mat;
  if v_existente.id is not null and public._so_digitos(v_existente.cpf) <> public._so_digitos(v_cpf) then
    raise exception 'Matrícula já cadastrada com outro CPF. Procure a P1.';
  end if;

  insert into public.policiais as p (opm_id, matricula, cpf, nome_completo, nome_guerra, posto_id, rg,
      data_nascimento, data_admissao, tipo_sanguineo, telefone, email, cep, logradouro, numero, complemento,
      bairro, cidade, uf, setor_id, cnh_numero, cnh_categoria, cnh_validade, foto_url,
      cargo_funcao, sexo, quadro, plano_saude, plano_saude_numero, doc_identidade_path, doc_cnh_path,
      situacao_cadastro, origem)
  values (v_opm, v_mat, v_cpf, upper(p_dados->>'nome_completo'), upper(p_dados->>'nome_guerra'),
      nullif(p_dados->>'posto_id','')::uuid, p_dados->>'rg',
      nullif(p_dados->>'data_nascimento','')::date, nullif(p_dados->>'data_admissao','')::date,
      nullif(p_dados->>'tipo_sanguineo',''), p_dados->>'telefone', p_dados->>'email', p_dados->>'cep',
      p_dados->>'logradouro', p_dados->>'numero', p_dados->>'complemento', p_dados->>'bairro',
      p_dados->>'cidade', coalesce(p_dados->>'uf','BA'), nullif(p_dados->>'setor_id','')::uuid,
      p_dados->>'cnh_numero', nullif(p_dados->>'cnh_categoria',''), nullif(p_dados->>'cnh_validade','')::date,
      nullif(p_dados->>'foto_url',''), nullif(trim(p_dados->>'cargo_funcao'),''),
      v_sexo, nullif(trim(p_dados->>'quadro'),''), nullif(trim(p_dados->>'plano_saude'),''),
      nullif(trim(p_dados->>'plano_saude_numero'),''),
      public._portal_doc(v_opm, p_dados->>'doc_identidade_path'), public._portal_doc(v_opm, p_dados->>'doc_cnh_path'),
      'aguardando_conferencia', 'portal')
  on conflict (opm_id, matricula) do update set
      nome_completo = excluded.nome_completo, nome_guerra = excluded.nome_guerra,
      posto_id = coalesce(excluded.posto_id, p.posto_id), rg = excluded.rg,
      data_nascimento = excluded.data_nascimento, data_admissao = excluded.data_admissao,
      tipo_sanguineo = excluded.tipo_sanguineo, telefone = excluded.telefone, email = excluded.email,
      cep = excluded.cep, logradouro = excluded.logradouro, numero = excluded.numero,
      complemento = excluded.complemento, bairro = excluded.bairro, cidade = excluded.cidade, uf = excluded.uf,
      setor_id = coalesce(excluded.setor_id, p.setor_id), cnh_numero = excluded.cnh_numero,
      cnh_categoria = excluded.cnh_categoria, cnh_validade = excluded.cnh_validade,
      foto_url = coalesce(excluded.foto_url, p.foto_url),
      cargo_funcao = excluded.cargo_funcao,
      sexo = coalesce(excluded.sexo, p.sexo), quadro = coalesce(excluded.quadro, p.quadro),
      plano_saude = excluded.plano_saude, plano_saude_numero = excluded.plano_saude_numero,
      doc_identidade_path = coalesce(excluded.doc_identidade_path, p.doc_identidade_path),
      doc_cnh_path = coalesce(excluded.doc_cnh_path, p.doc_cnh_path),
      situacao_cadastro = 'aguardando_conferencia'
  returning id into v_id;

  -- PIN (assinatura eletrônica): 4 a 6 dígitos, gravado apenas como hash bcrypt
  if coalesce(p_dados->>'pin','') <> '' then
    if p_dados->>'pin' !~ '^\d{4,6}$' then raise exception 'PIN deve ter de 4 a 6 dígitos'; end if;
    select pin_hash into v_pin_atual from public.assinaturas_pin where policial_id = v_id;
    if v_pin_atual is not null and crypt(coalesce(p_dados->>'pin_atual',''), v_pin_atual) <> v_pin_atual then
      raise exception 'PIN atual incorreto';
    end if;
    insert into public.assinaturas_pin (policial_id, pin_hash) values (v_id, crypt(p_dados->>'pin', gen_salt('bf', 10)))
    on conflict (policial_id) do update set pin_hash = excluded.pin_hash, tentativas = 0, bloqueado_ate = null, atualizado_em = now();
  end if;

  -- 3 opções de férias
  if p_dados ? 'ferias' and jsonb_typeof(p_dados->'ferias') = 'object' then
    insert into public.ferias (opm_id, policial_id, exercicio, parcelamento, opcoes, status)
    values (v_opm, v_id, (p_dados->'ferias'->>'exercicio')::int,
            coalesce(p_dados->'ferias'->>'parcelamento','30'), p_dados->'ferias'->'opcoes', 'Aguardando Análise')
    on conflict (policial_id, exercicio) do update
      set opcoes = excluded.opcoes, parcelamento = excluded.parcelamento
      where public.ferias.status = 'Aguardando Análise';
  end if;
  return v_id;
end $$;

-- =====================================================================
-- Fase 1 (etapa 1): árvore de unidades, leitura consolidada pelo comando e matrícula única
-- =====================================================================
alter table public.opm add column if not exists parent_id uuid references public.opm(id) on delete set null;
alter table public.opm add column if not exists tipo text not null default 'unidade';
do $$ begin
  alter table public.opm add constraint opm_tipo_ck check (tipo in ('comando','unidade','subunidade'));
exception when duplicate_object then null; end $$;
create index if not exists opm_parent_idx on public.opm(parent_id);

-- Vínculo só muda pelas funções de vínculo (etapa 2) ou pelo suporte; nunca em círculo.
create or replace function public.t_opm_vinculo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is distinct from old.parent_id or new.tipo is distinct from old.tipo then
    if auth.uid() is not null and coalesce(current_setting('gpe.vinculo', true), '') <> 'on' then
      raise exception 'O vínculo entre unidades é alterado pela tela de vínculo, com aprovação do comando.';
    end if;
  end if;
  if new.parent_id is not null then
    if new.parent_id = new.id or exists(
      with recursive acima as (
        select o.id, o.parent_id from public.opm o where o.id = new.parent_id
        union select o.id, o.parent_id from public.opm o join acima a on o.id = a.parent_id)
      select 1 from acima where id = new.id) then
      raise exception 'Vínculo inválido: a unidade não pode ficar subordinada a si mesma.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists t_opm_vinculo on public.opm;
create trigger t_opm_vinculo before update of parent_id, tipo on public.opm for each row execute function public.t_opm_vinculo();

-- Minha unidade + todas as subordinadas (qualquer profundidade)
create or replace function public.opms_visiveis() returns uuid[]
language sql stable security definer set search_path = public as $$
  with recursive t as (
    select public.current_opm_id() as id
    union select o.id from public.opm o join t on o.parent_id = t.id)
  select coalesce(array_agg(id), '{}') from t where id is not null
$$;
revoke all on function public.opms_visiveis() from public, anon;
grant execute on function public.opms_visiveis() to authenticated;

-- Identificação das unidades visíveis (sem tokens nem dados de configuração)
create or replace function public.opms_arvore() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nome_oficial', o.nome_oficial, 'sigla', o.sigla,
           'tipo', o.tipo, 'parent_id', o.parent_id, 'cidade_uf', o.cidade_uf) order by o.nome_oficial), '[]')
    from public.opm o where public.is_gestor() and o.id = any(public.opms_visiveis())
$$;
revoke all on function public.opms_arvore() from public, anon;
grant execute on function public.opms_arvore() to authenticated;

-- Leitura consolidada (o comando só vê; gravar continua restrito à própria unidade).
-- Fotos, anexos e documentos emitidos continuam só da própria unidade.
do $$ declare t text; begin
  foreach t in array array['policiais','ferias','afastamentos','postos_graduacoes','setores','tipos_afastamento'] loop
    execute format('drop policy if exists %1$s_ler on public.%1$s', t);
    execute format('create policy %1$s_ler on public.%1$s for select to authenticated
      using (opm_id in (select unnest(public.opms_visiveis())) and public.is_gestor())', t);
  end loop;
end $$;

-- Matrícula: só números; 9 dígitos para policial militar (ex.: 30.490.085-7); única no sistema inteiro.
create or replace function public.t_policial_matricula() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_civil boolean; v_outra text;
begin
  new.matricula := public._so_digitos(new.matricula);
  if new.matricula = '' then raise exception 'Informe a matrícula.'; end if;
  select civil into v_civil from public.postos_graduacoes where id = new.posto_id;
  if coalesce(v_civil, false) then
    if length(new.matricula) not between 3 and 15 then raise exception 'Matrícula inválida.'; end if;
  elsif length(new.matricula) <> 9 then
    raise exception 'Matrícula % inválida: a matrícula do policial tem 9 dígitos (ex.: 30.490.085-7).', new.matricula;
  end if;
  select coalesce(o.sigla, o.nome_oficial) into v_outra from public.policiais p join public.opm o on o.id = p.opm_id
   where p.matricula = new.matricula and p.opm_id <> new.opm_id and p.id <> new.id limit 1;
  if v_outra is not null then
    raise exception 'Matrícula % já cadastrada em outra unidade (%).', new.matricula, v_outra;
  end if;
  return new;
end $$;
drop trigger if exists t_policial_matricula on public.policiais;
create trigger t_policial_matricula before insert or update of matricula, posto_id, opm_id on public.policiais
  for each row execute function public.t_policial_matricula();
create unique index if not exists policiais_matricula_unica on public.policiais (matricula);

create or replace function public._portal_policial(p_token text, p_matricula text, p_cpf text)
returns public.policiais language sql stable security definer set search_path = public, extensions as $$
  select p.* from public.policiais p join public.opm o on o.id = p.opm_id
   where o.portal_token = p_token and o.portal_ativo
     and p.matricula = public._so_digitos(p_matricula) and public._so_digitos(p.cpf) = public._so_digitos(p_cpf)
$$;

create or replace function public.eleicao_votar(p_token text, p_matricula text, p_cpf text, p_candidato uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare e public.eleicoes; p public.policiais;
begin
  select * into e from public.eleicoes where token = p_token and modo = 'votacao';
  if e.id is null then raise exception 'Votação não encontrada'; end if;
  if e.status <> 'aberta' or (e.fecha_em is not null and e.fecha_em <= now()) then raise exception 'Esta votação está encerrada'; end if;
  select * into p from public.policiais
   where opm_id = e.opm_id and matricula = public._so_digitos(p_matricula) and public._so_digitos(cpf) = public._so_digitos(p_cpf)
     and situacao_cadastro = 'aprovado';
  if p.id is null then raise exception 'Matrícula e CPF não conferem com o Pecúlio da unidade'; end if;
  if public._categoria_pm(p.posto_id) is null then raise exception 'Somente policiais militares do efetivo votam'; end if;
  if not exists(select 1 from jsonb_array_elements(e.candidatos) c where (c->>'policial_id')::uuid = p_candidato) then
    raise exception 'Candidato inválido';
  end if;
  if p_candidato = p.id then raise exception 'Não é permitido votar em si mesmo'; end if;
  insert into public.eleicao_votos (eleicao_id, eleitor_id, candidato_id) values (e.id, p.id, p_candidato)
  on conflict (eleicao_id, eleitor_id) do nothing;
  if not found then raise exception 'Seu voto já foi registrado nesta eleição'; end if;
  return to_char(now() at time zone 'America/Bahia', 'DD/MM/YYYY "às" HH24:MI');
end $$;

create or replace function public.portal_enviar(p_token text, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_opm uuid; v_id uuid; v_mat text := public._so_digitos(p_dados->>'matricula'); v_cpf text := p_dados->>'cpf';
        v_existente public.policiais; v_pin_atual text;
        v_sexo text := nullif(p_dados->>'sexo','');
begin
  select id into v_opm from public.opm where portal_token = p_token and portal_ativo;
  if v_opm is null then raise exception 'Link inválido ou desativado'; end if;
  if coalesce(v_mat,'') = '' or length(public._so_digitos(v_cpf)) <> 11 then
    raise exception 'Matrícula e CPF são obrigatórios';
  end if;
  if v_sexo is not null and v_sexo not in ('M','F') then v_sexo := null; end if;

  if exists(select 1 from public.policiais where matricula = v_mat and opm_id <> v_opm) then
    raise exception 'Esta matrícula já está cadastrada em outra unidade. Procure a P1 da sua unidade.';
  end if;
  select * into v_existente from public.policiais where opm_id = v_opm and matricula = v_mat;
  if v_existente.id is not null and public._so_digitos(v_existente.cpf) <> public._so_digitos(v_cpf) then
    raise exception 'Matrícula já cadastrada com outro CPF. Procure a P1.';
  end if;

  insert into public.policiais as p (opm_id, matricula, cpf, nome_completo, nome_guerra, posto_id, rg,
      data_nascimento, data_admissao, tipo_sanguineo, telefone, email, cep, logradouro, numero, complemento,
      bairro, cidade, uf, setor_id, cnh_numero, cnh_categoria, cnh_validade, foto_url,
      cargo_funcao, sexo, quadro, plano_saude, plano_saude_numero, doc_identidade_path, doc_cnh_path,
      situacao_cadastro, origem)
  values (v_opm, v_mat, v_cpf, upper(p_dados->>'nome_completo'), upper(p_dados->>'nome_guerra'),
      nullif(p_dados->>'posto_id','')::uuid, p_dados->>'rg',
      nullif(p_dados->>'data_nascimento','')::date, nullif(p_dados->>'data_admissao','')::date,
      nullif(p_dados->>'tipo_sanguineo',''), p_dados->>'telefone', p_dados->>'email', p_dados->>'cep',
      p_dados->>'logradouro', p_dados->>'numero', p_dados->>'complemento', p_dados->>'bairro',
      p_dados->>'cidade', coalesce(p_dados->>'uf','BA'), nullif(p_dados->>'setor_id','')::uuid,
      p_dados->>'cnh_numero', nullif(p_dados->>'cnh_categoria',''), nullif(p_dados->>'cnh_validade','')::date,
      nullif(p_dados->>'foto_url',''), nullif(trim(p_dados->>'cargo_funcao'),''),
      v_sexo, nullif(trim(p_dados->>'quadro'),''), nullif(trim(p_dados->>'plano_saude'),''),
      nullif(trim(p_dados->>'plano_saude_numero'),''),
      public._portal_doc(v_opm, p_dados->>'doc_identidade_path'), public._portal_doc(v_opm, p_dados->>'doc_cnh_path'),
      'aguardando_conferencia', 'portal')
  on conflict (opm_id, matricula) do update set
      nome_completo = excluded.nome_completo, nome_guerra = excluded.nome_guerra,
      posto_id = coalesce(excluded.posto_id, p.posto_id), rg = excluded.rg,
      data_nascimento = excluded.data_nascimento, data_admissao = excluded.data_admissao,
      tipo_sanguineo = excluded.tipo_sanguineo, telefone = excluded.telefone, email = excluded.email,
      cep = excluded.cep, logradouro = excluded.logradouro, numero = excluded.numero,
      complemento = excluded.complemento, bairro = excluded.bairro, cidade = excluded.cidade, uf = excluded.uf,
      setor_id = coalesce(excluded.setor_id, p.setor_id), cnh_numero = excluded.cnh_numero,
      cnh_categoria = excluded.cnh_categoria, cnh_validade = excluded.cnh_validade,
      foto_url = coalesce(excluded.foto_url, p.foto_url),
      cargo_funcao = excluded.cargo_funcao,
      sexo = coalesce(excluded.sexo, p.sexo), quadro = coalesce(excluded.quadro, p.quadro),
      plano_saude = excluded.plano_saude, plano_saude_numero = excluded.plano_saude_numero,
      doc_identidade_path = coalesce(excluded.doc_identidade_path, p.doc_identidade_path),
      doc_cnh_path = coalesce(excluded.doc_cnh_path, p.doc_cnh_path),
      situacao_cadastro = 'aguardando_conferencia'
  returning id into v_id;

  -- PIN (assinatura eletrônica): 4 a 6 dígitos, gravado apenas como hash bcrypt
  if coalesce(p_dados->>'pin','') <> '' then
    if p_dados->>'pin' !~ '^\d{4,6}$' then raise exception 'PIN deve ter de 4 a 6 dígitos'; end if;
    select pin_hash into v_pin_atual from public.assinaturas_pin where policial_id = v_id;
    if v_pin_atual is not null and crypt(coalesce(p_dados->>'pin_atual',''), v_pin_atual) <> v_pin_atual then
      raise exception 'PIN atual incorreto';
    end if;
    insert into public.assinaturas_pin (policial_id, pin_hash) values (v_id, crypt(p_dados->>'pin', gen_salt('bf', 10)))
    on conflict (policial_id) do update set pin_hash = excluded.pin_hash, tentativas = 0, bloqueado_ate = null, atualizado_em = now();
  end if;

  -- 3 opções de férias
  if p_dados ? 'ferias' and jsonb_typeof(p_dados->'ferias') = 'object' then
    insert into public.ferias (opm_id, policial_id, exercicio, parcelamento, opcoes, status)
    values (v_opm, v_id, (p_dados->'ferias'->>'exercicio')::int,
            coalesce(p_dados->'ferias'->>'parcelamento','30'), p_dados->'ferias'->'opcoes', 'Aguardando Análise')
    on conflict (policial_id, exercicio) do update
      set opcoes = excluded.opcoes, parcelamento = excluded.parcelamento
      where public.ferias.status = 'Aguardando Análise';
  end if;
  return v_id;
end $$;

-- =====================================================================
-- Perfis: Desenvolvedor (oculto, até 2), Administrador (até 2 por unidade),
-- unidade ativa, criação de unidades pelo sistema (sem autocadastro)
-- =====================================================================
-- =====================================================================
-- Perfis e unidades (Fase 1): Desenvolvedor oculto, Administrador do grande comando,
-- unidade ativa, criação de unidades pelo sistema e fim do autocadastro.
-- =====================================================================
alter table public.usuarios drop constraint if exists usuarios_perfil_check;
alter table public.usuarios add constraint usuarios_perfil_check
  check (perfil in ('desenvolvedor','admin','comandante','subcomandante','chefe','auxiliar','pm'));
-- Unidade em que o Administrador/Desenvolvedor está trabalhando (nula = a própria lotação)
alter table public.usuarios add column if not exists opm_ativa uuid references public.opm(id) on delete set null;

create or replace function public.opm_lotacao() returns uuid
language sql stable security definer set search_path = public as $$
  select opm_id from public.usuarios where id = auth.uid()
$$;

-- Unidade de trabalho: todas as regras de acesso e funções usam esta
create or replace function public.current_opm_id() returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(opm_ativa, opm_id) from public.usuarios where id = auth.uid()
$$;

create or replace function public.is_dev() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo and perfil = 'desenvolvedor')
$$;
create or replace function public.is_gestor() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo
                and perfil in ('desenvolvedor','admin','comandante','subcomandante','chefe','auxiliar'))
$$;
create or replace function public.pode_excluir() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo
                and perfil in ('desenvolvedor','admin','comandante','subcomandante','chefe'))
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo and perfil in ('desenvolvedor','admin'))
$$;
create or replace function public.is_comando() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and ativo
                and perfil in ('desenvolvedor','admin','comandante','subcomandante'))
$$;

-- Quem cria quem: Desenvolvedor -> Administrador e abaixo; Administrador -> Comandante, Subcomandante, Chefe e Auxiliar;
-- Chefe de Seção -> Auxiliar. Comandante e Subcomandante não cadastram usuários. Ninguém cria Desenvolvedor pelo sistema.
create or replace function public.pode_gerir_perfil(p_alvo text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select case public.perfil_atual()
    when 'desenvolvedor' then p_alvo in ('admin','comandante','subcomandante','chefe','auxiliar')
    when 'admin'         then p_alvo in ('comandante','subcomandante','chefe','auxiliar')
    when 'chefe'         then p_alvo = 'auxiliar'
    else false end
$$;

-- Unidades visíveis: a lotação e todas as subordinadas (Desenvolvedor: todas)
create or replace function public.opms_visiveis() returns uuid[]
language sql stable security definer set search_path = public as $$
  select case when public.is_dev() then (select coalesce(array_agg(id), '{}') from public.opm)
  else (with recursive t as (
          select public.opm_lotacao() as id
          union select o.id from public.opm o join t on o.parent_id = t.id)
        select coalesce(array_agg(id), '{}') from t where id is not null) end
$$;

-- Limites: até 2 Desenvolvedores no sistema; até 2 Administradores por unidade;
-- Comandante, Subcomandante e Chefe de Seção: 1 por unidade.
create or replace function public.t_perfil_unico() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_nome text;
begin
  if tg_table_name = 'usuarios' and new.perfil = 'desenvolvedor' then
    if (select count(*) from public.usuarios where perfil = 'desenvolvedor' and id <> new.id) >= 2 then
      raise exception 'O sistema já tem 2 Desenvolvedores.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if tg_table_name = 'usuarios' and new.perfil = 'admin' then
    if (select count(*) from public.usuarios where opm_id = new.opm_id and perfil = 'admin' and id <> new.id) >= 2 then
      raise exception 'Esta unidade já tem 2 Administradores.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.perfil not in ('comandante','subcomandante','chefe') then return new; end if;
  v_nome := case new.perfil when 'comandante' then 'Comandante' when 'subcomandante' then 'Subcomandante' else 'Chefe de Seção' end;
  if tg_table_name = 'usuarios' then
    if exists(select 1 from public.usuarios where opm_id = new.opm_id and perfil = new.perfil and id <> new.id)
       or exists(select 1 from public.usuarios_convites where opm_id = new.opm_id and perfil = new.perfil and email <> coalesce(lower(new.email), '')) then
      raise exception 'Esta unidade já tem um %. Remova o atual antes de designar outro.', v_nome using errcode = 'P0001';
    end if;
  else
    if exists(select 1 from public.usuarios where opm_id = new.opm_id and perfil = new.perfil)
       or exists(select 1 from public.usuarios_convites where opm_id = new.opm_id and perfil = new.perfil and id <> new.id) then
      raise exception 'Esta unidade já tem um % (ou convite pendente). Remova o atual antes de designar outro.', v_nome using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- Proteções: usuário não troca de lotação; unidade ativa só pela função; o sistema mantém um Desenvolvedor ativo;
-- ninguém vira Desenvolvedor pelo sistema.
create or replace function public.t_usuarios_guarda() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'UPDATE' and new.opm_id is distinct from old.opm_id then
    raise exception 'Não é permitido mover o usuário para outra unidade';
  end if;
  if tg_op = 'UPDATE' and new.opm_ativa is distinct from old.opm_ativa
     and auth.uid() is not null and coalesce(current_setting('gpe.unidade_ativa', true), '') <> 'on' then
    raise exception 'A unidade de trabalho é trocada pelo seletor de unidade.';
  end if;
  if auth.uid() is not null and tg_op in ('INSERT','UPDATE') and new.perfil = 'desenvolvedor'
     and (tg_op = 'INSERT' or old.perfil <> 'desenvolvedor') then
    raise exception 'Perfil reservado.';
  end if;
  if old.perfil = 'desenvolvedor' and old.ativo
     and (tg_op = 'DELETE' or new.perfil <> 'desenvolvedor' or not new.ativo)
     and not exists(select 1 from public.usuarios where perfil = 'desenvolvedor' and ativo and id <> old.id) then
    raise exception 'O sistema precisa de pelo menos um Desenvolvedor ativo.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists t_usuarios_guarda on public.usuarios;
create trigger t_usuarios_guarda before insert or update or delete on public.usuarios
  for each row execute function public.t_usuarios_guarda();

-- Desenvolvedor fica oculto nas listas de usuários
drop policy if exists usu_select on public.usuarios;
create policy usu_select on public.usuarios for select to authenticated
  using (opm_id = public.current_opm_id() and (perfil <> 'desenvolvedor' or public.is_dev() or id = auth.uid()));

-- Troca da unidade de trabalho (Administrador: lotação e subordinadas; Desenvolvedor: qualquer uma)
create or replace function public.definir_unidade_ativa(p_opm uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_lot uuid := public.opm_lotacao();
begin
  if not public.is_admin() then raise exception 'Somente o Administrador troca de unidade.'; end if;
  if p_opm is not null and p_opm <> v_lot and not (p_opm = any(public.opms_visiveis())) then
    raise exception 'Unidade fora do seu alcance.';
  end if;
  perform set_config('gpe.unidade_ativa', 'on', true);
  update public.usuarios set opm_ativa = case when p_opm = v_lot then null else p_opm end where id = auth.uid();
  return coalesce(p_opm, v_lot);
end $$;

-- Criação de unidade já vinculada (Administrador: abaixo da sua árvore; grande comando sem superior: só Desenvolvedor)
create or replace function public.criar_unidade(p_nome text, p_sigla text, p_tipo text, p_parent uuid) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'Somente o Administrador cria unidades.'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Informe o nome oficial da unidade.'; end if;
  if p_tipo not in ('comando','unidade','subunidade') then raise exception 'Tipo de unidade inválido.'; end if;
  if p_parent is null and not public.is_dev() then raise exception 'Escolha a unidade superior.'; end if;
  if p_parent is not null and not (p_parent = any(public.opms_visiveis())) then raise exception 'Unidade superior fora do seu alcance.'; end if;
  insert into public.opm (nome_oficial, sigla, tipo, parent_id) values (upper(trim(p_nome)), nullif(upper(trim(p_sigla)), ''), p_tipo, p_parent)
  returning id into v_id;
  return v_id;
end $$;

-- Mover unidade de um grande comando para outro (somente Desenvolvedor)
create or replace function public.mover_unidade(p_id uuid, p_parent uuid, p_tipo text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_dev() then raise exception 'Somente o Desenvolvedor move unidades.'; end if;
  perform set_config('gpe.vinculo', 'on', true);
  update public.opm set parent_id = p_parent, tipo = coalesce(p_tipo, tipo) where id = p_id;
  -- quem trabalhava nela a partir de outra árvore volta para a própria lotação
  perform set_config('gpe.unidade_ativa', 'on', true);
  update public.usuarios u set opm_ativa = null
   where u.opm_ativa = p_id and u.perfil <> 'desenvolvedor';
end $$;

-- Autocadastro desativado: unidades e usuários são criados pelo sistema
create or replace function public.criar_opm_inicial(p_nome text, p_sigla text default null) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'O cadastro de unidades é feito pelo Administrador dentro do sistema.';
end $$;

do $$ declare f text; begin
  foreach f in array array['opm_lotacao()','is_dev()','definir_unidade_ativa(uuid)','criar_unidade(text,text,text,uuid)',
    'mover_unidade(uuid,uuid,text)','criar_opm_inicial(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Administrador deixa de ser único (até 2, controlado por t_perfil_unico)
drop index if exists public.usuarios_perfil_unico;
create unique index if not exists usuarios_perfil_unico
  on public.usuarios (opm_id, perfil) where perfil in ('comandante','subcomandante','chefe');

-- Cada usuário sempre lê a própria linha (mesmo trabalhando em outra unidade ativa)
drop policy if exists usu_select on public.usuarios;
create policy usu_select on public.usuarios for select to authenticated
  using (id = auth.uid() or (opm_id = public.current_opm_id() and (perfil <> 'desenvolvedor' or public.is_dev())));

-- =====================================================================
-- Desenvolvedor sem lotação: trabalha na unidade que escolher (painel próprio quando nenhuma)
-- =====================================================================
alter table public.usuarios alter column opm_id drop not null;
alter table public.usuarios drop constraint if exists usuarios_lotacao_ck;
alter table public.usuarios add constraint usuarios_lotacao_ck check (opm_id is not null or perfil = 'desenvolvedor');

create or replace function public.t_usuarios_guarda() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'UPDATE' and new.opm_id is distinct from old.opm_id and auth.uid() is not null then
    raise exception 'Não é permitido mover o usuário para outra unidade';
  end if;
  if tg_op = 'UPDATE' and new.opm_ativa is distinct from old.opm_ativa
     and auth.uid() is not null and coalesce(current_setting('gpe.unidade_ativa', true), '') <> 'on' then
    raise exception 'A unidade de trabalho é trocada pelo seletor de unidade.';
  end if;
  if auth.uid() is not null and tg_op in ('INSERT','UPDATE') and new.perfil = 'desenvolvedor'
     and (tg_op = 'INSERT' or old.perfil <> 'desenvolvedor') then
    raise exception 'Perfil reservado.';
  end if;
  if old.perfil = 'desenvolvedor' and old.ativo
     and (tg_op = 'DELETE' or new.perfil <> 'desenvolvedor' or not new.ativo)
     and not exists(select 1 from public.usuarios where perfil = 'desenvolvedor' and ativo and id <> old.id) then
    raise exception 'O sistema precisa de pelo menos um Desenvolvedor ativo.';
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.definir_unidade_ativa(p_opm uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_lot uuid := public.opm_lotacao();
begin
  if not public.is_admin() then raise exception 'Somente o Administrador troca de unidade.'; end if;
  if p_opm is not null and p_opm is distinct from v_lot and not (p_opm = any(public.opms_visiveis())) then
    raise exception 'Unidade fora do seu alcance.';
  end if;
  if p_opm is null and v_lot is null and not public.is_dev() then raise exception 'Escolha uma unidade.'; end if;
  perform set_config('gpe.unidade_ativa', 'on', true);
  update public.usuarios set opm_ativa = case when p_opm is not distinct from v_lot then null else p_opm end where id = auth.uid();
  return coalesce(p_opm, v_lot);
end $$;
revoke all on function public.definir_unidade_ativa(uuid) from public, anon;
grant execute on function public.definir_unidade_ativa(uuid) to authenticated;

-- =====================================================================
-- Árvore: só o grande comando é superior (CIPM, batalhão, pelotão e base nunca são);
-- grande comando só pelo Desenvolvedor; remoção só pelo Desenvolvedor e só de unidade vazia
-- =====================================================================
create or replace function public._validar_vinculo(p_id uuid, p_parent uuid, p_tipo text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_tipo not in ('comando','unidade','subunidade') then raise exception 'Tipo de unidade inválido.'; end if;
  if p_tipo = 'comando' and p_parent is not null then raise exception 'Grande comando não tem unidade superior.'; end if;
  if p_parent is not null and coalesce((select tipo from public.opm where id = p_parent), '') <> 'comando' then
    raise exception 'A unidade superior precisa ser um grande comando.';
  end if;
  if p_id is not null and p_tipo <> 'comando' and exists(select 1 from public.opm where parent_id = p_id) then
    raise exception 'Esta unidade tem subordinadas: mova-as antes de deixar de ser grande comando.';
  end if;
end $$;
revoke all on function public._validar_vinculo(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.criar_unidade(p_nome text, p_sigla text, p_tipo text, p_parent uuid) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'Somente o Administrador cria unidades.'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Informe o nome oficial da unidade.'; end if;
  if p_tipo = 'comando' and not public.is_dev() then raise exception 'Somente o Desenvolvedor cria grande comando.'; end if;
  if p_tipo <> 'comando' and p_parent is null then raise exception 'Escolha o grande comando ao qual a unidade pertence.'; end if;
  perform public._validar_vinculo(null, p_parent, p_tipo);
  if p_parent is not null and not (p_parent = any(public.opms_visiveis())) then raise exception 'Grande comando fora do seu alcance.'; end if;
  insert into public.opm (nome_oficial, sigla, tipo, parent_id) values (upper(trim(p_nome)), nullif(trim(p_sigla), ''), p_tipo, p_parent)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.mover_unidade(p_id uuid, p_parent uuid, p_tipo text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_tipo text;
begin
  if not public.is_dev() then raise exception 'Somente o Desenvolvedor move unidades.'; end if;
  select coalesce(p_tipo, tipo) into v_tipo from public.opm where id = p_id;
  if v_tipo is null then raise exception 'Unidade não encontrada.'; end if;
  perform public._validar_vinculo(p_id, p_parent, v_tipo);
  perform set_config('gpe.vinculo', 'on', true);
  update public.opm set parent_id = p_parent, tipo = v_tipo where id = p_id;
  perform set_config('gpe.unidade_ativa', 'on', true);
  update public.usuarios u set opm_ativa = null
   where u.opm_ativa = p_id and u.perfil <> 'desenvolvedor';
end $$;

create or replace function public.remover_unidade(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if not public.is_dev() then raise exception 'Somente o Desenvolvedor remove unidades.'; end if;
  if not exists(select 1 from public.opm where id = p_id) then raise exception 'Unidade não encontrada.'; end if;
  if exists(select 1 from public.opm where parent_id = p_id) then
    raise exception 'Esta unidade tem subordinadas. Mova ou remova as subordinadas antes.';
  end if;
  select count(*) into n from public.usuarios where opm_id = p_id;
  if n > 0 then raise exception 'Esta unidade tem % usuário(s). Remova os usuários antes.', n; end if;
  select count(*) into n from public.policiais where opm_id = p_id;
  if n > 0 then raise exception 'Esta unidade tem % policial(is) cadastrado(s): não pode ser removida.', n; end if;
  if exists(select 1 from public.documentos_emitidos where opm_id = p_id) then
    raise exception 'Esta unidade já emitiu documentos: não pode ser removida.';
  end if;
  perform set_config('gpe.unidade_ativa', 'on', true);
  update public.usuarios set opm_ativa = null where opm_ativa = p_id;
  delete from public.opm where id = p_id;
end $$;

do $$ declare f text; begin
  foreach f in array array['criar_unidade(text,text,text,uuid)','mover_unidade(uuid,uuid,text)','remover_unidade(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- Ícone do sistema (login, aba do navegador e app instalado): definido pelo Desenvolvedor
-- =====================================================================
create table if not exists public.sistema_config (
  id smallint primary key default 1 check (id = 1),
  icone_192 text, icone_512 text, icone_maskable text, icone_apple text,
  atualizado_em timestamptz not null default now()
);
insert into public.sistema_config (id) values (1) on conflict do nothing;
alter table public.sistema_config enable row level security;
drop policy if exists sistema_config_ler on public.sistema_config;
create policy sistema_config_ler on public.sistema_config for select to anon, authenticated using (true);
grant select on public.sistema_config to anon, authenticated;

create or replace function public.definir_icone_sistema(p_192 text, p_512 text, p_maskable text, p_apple text) returns void
language plpgsql security definer set search_path = public as $$
declare v_base text := '/storage/v1/object/public/institucional/sistema/';
begin
  if not public.is_dev() then raise exception 'Somente o Desenvolvedor altera o ícone do sistema.'; end if;
  if (p_192 is null) <> (p_512 is null) or (p_192 is null) <> (p_maskable is null) or (p_192 is null) <> (p_apple is null) then
    raise exception 'Envie todos os tamanhos do ícone.';
  end if;
  if p_192 is not null and not (position(v_base in p_192) > 0 and position(v_base in p_512) > 0
       and position(v_base in p_maskable) > 0 and position(v_base in p_apple) > 0) then
    raise exception 'Endereço de ícone inválido.';
  end if;
  update public.sistema_config set icone_192 = p_192, icone_512 = p_512, icone_maskable = p_maskable, icone_apple = p_apple,
    atualizado_em = now() where id = 1;
end $$;
revoke all on function public.definir_icone_sistema(text, text, text, text) from public, anon;
grant execute on function public.definir_icone_sistema(text, text, text, text) to authenticated;

drop policy if exists inst_sistema_dev on storage.objects;
create policy inst_sistema_dev on storage.objects for all to authenticated
  using (bucket_id = 'institucional' and (storage.foldername(name))[1] = 'sistema' and public.is_dev())
  with check (bucket_id = 'institucional' and (storage.foldername(name))[1] = 'sistema' and public.is_dev()
    and lower(storage.extension(name)) = 'png');
