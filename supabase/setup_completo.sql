-- =====================================================================
-- Casa em Dia - INSTALAÇÃO COMPLETA DO BANCO DE DADOS
-- Cole TODO este arquivo no Supabase: SQL Editor > New query > Run
-- (gerado a partir de supabase/migrations + supabase/seed.sql)
-- =====================================================================

-- >>> supabase/migrations/20261214000001_base.sql
-- =====================================================================
-- Casa em Dia - estrutura do banco de dados (etapa 1)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Casa e membros
-- ---------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  display_name text not null,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create unique index household_members_one_house on public.household_members (user_id);

-- Somente e-mails convidados conseguem criar conta.
create table public.household_invites (
  email text primary key check (email = lower(email)),
  household_id uuid not null references public.households on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);

-- Casa do usuário logado (usada em todas as regras de segurança)
create or replace function public.my_household()
returns uuid language sql stable security definer set search_path = public as $$
  select household_id from public.household_members where user_id = auth.uid()
$$;

-- Bloqueia cadastro de quem não foi convidado
create or replace function public.check_invite_before_signup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.household_invites where email = lower(new.email)) then
    raise exception 'Este e-mail não foi convidado para nenhuma casa.';
  end if;
  return new;
end $$;

create trigger before_signup_check_invite
  before insert on auth.users
  for each row execute function public.check_invite_before_signup();

-- Coloca o novo usuário na casa para a qual foi convidado
create or replace function public.join_household_after_signup()
returns trigger language plpgsql security definer set search_path = public as $$
declare inv public.household_invites;
begin
  select * into inv from public.household_invites where email = lower(new.email);
  if found then
    insert into public.household_members (household_id, user_id, display_name, email)
    values (inv.household_id, new.id, inv.display_name, lower(new.email))
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger after_signup_join_household
  after insert on auth.users
  for each row execute function public.join_household_after_signup();

-- ---------------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  name text not null,
  color text not null default '#64748b',
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  name text not null,
  holder_user_id uuid references auth.users on delete set null,
  closing_day int check (closing_day between 1 and 31),
  due_day int check (due_day between 1 and 31),
  credit_limit numeric(12,2),
  color text not null default '#7c3aed',
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Compras e parcelas
-- ---------------------------------------------------------------------
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  purchase_date date not null,
  category_id uuid references public.categories on delete set null,
  method text not null check (method in ('card','pix','cash','debit','boleto')),
  card_id uuid references public.cards on delete restrict,
  installments_count int not null default 1 check (installments_count between 1 and 48),
  bought_by uuid references auth.users on delete set null,
  scope text not null default 'casa' check (scope in ('casa','pessoal')),
  notes text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  check ((method = 'card') = (card_id is not null))
);
create index on public.purchases (household_id, purchase_date);

-- Cada parcela (compra à vista = 1 parcela). Para cartão, due_date = vencimento da fatura.
create table public.installments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  purchase_id uuid not null references public.purchases on delete cascade,
  number int not null,
  amount numeric(12,2) not null,
  due_date date not null,
  card_id uuid references public.cards on delete restrict,
  paid_at date,
  unique (purchase_id, number)
);
create index on public.installments (household_id, due_date);
create index on public.installments (card_id, due_date);

-- Pagamento da fatura de um cartão (cartão + data de vencimento)
create table public.statement_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  card_id uuid not null references public.cards on delete cascade,
  due_date date not null,
  paid_at date not null default current_date,
  paid_by uuid default auth.uid() references auth.users on delete set null,
  amount numeric(12,2),
  unique (card_id, due_date)
);

-- ---------------------------------------------------------------------
-- Contas fixas (modelo) e contas do mês
-- ---------------------------------------------------------------------
create table public.recurring_bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  name text not null,
  category_id uuid references public.categories on delete set null,
  due_day int not null check (due_day between 1 and 31),
  expected_amount numeric(12,2) not null default 0,
  active boolean not null default true,
  start_month date not null default date_trunc('month', current_date)::date,
  created_at timestamptz not null default now()
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  recurring_bill_id uuid references public.recurring_bills on delete set null,
  description text not null,
  category_id uuid references public.categories on delete set null,
  due_date date not null,
  amount numeric(12,2) not null default 0,
  paid_at date,
  paid_by uuid references auth.users on delete set null,
  skipped boolean not null default false,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (recurring_bill_id, due_date)
);
create index on public.bills (household_id, due_date);

-- Gera as contas fixas dos meses entre p_from e p_to (inclusive) que ainda não existem.
create or replace function public.ensure_bills(p_from date, p_to date, p_household uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  hh uuid := coalesce(p_household, public.my_household());
  m date;
  n int := 0;
  added int;
begin
  -- Usuário comum só pode gerar para a própria casa
  if auth.uid() is not null and hh is distinct from public.my_household() then
    raise exception 'sem permissão';
  end if;
  if hh is null then return 0; end if;
  m := date_trunc('month', p_from)::date;
  while m <= date_trunc('month', p_to)::date loop
    insert into public.bills (household_id, recurring_bill_id, description, category_id, due_date, amount, created_by)
    select rb.household_id, rb.id, rb.name, rb.category_id,
           make_date(extract(year from m)::int, extract(month from m)::int,
                     least(rb.due_day, extract(day from (m + interval '1 month - 1 day'))::int)),
           rb.expected_amount, null
      from public.recurring_bills rb
     where rb.household_id = hh and rb.active and rb.start_month <= m
    on conflict (recurring_bill_id, due_date) do nothing;
    get diagnostics added = row_count;
    n := n + added;
    m := (m + interval '1 month')::date;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Lista de compras do mercado
-- ---------------------------------------------------------------------
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  name text not null,
  quantity text,
  checked boolean not null default false,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- SEGURANÇA: cada pessoa só enxerga e altera os dados da própria casa
-- =====================================================================
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.categories enable row level security;
alter table public.cards enable row level security;
alter table public.purchases enable row level security;
alter table public.installments enable row level security;
alter table public.statement_payments enable row level security;
alter table public.recurring_bills enable row level security;
alter table public.bills enable row level security;
alter table public.shopping_items enable row level security;

create policy "casa: ver" on public.households for select to authenticated using (id = public.my_household());
create policy "casa: editar" on public.households for update to authenticated using (id = public.my_household()) with check (id = public.my_household());

create policy "membros: ver" on public.household_members for select to authenticated using (household_id = public.my_household());
create policy "membros: editar a si mesmo" on public.household_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and household_id = public.my_household());

create policy "convites: ver" on public.household_invites for select to authenticated using (household_id = public.my_household());
create policy "convites: criar" on public.household_invites for insert to authenticated with check (household_id = public.my_household());
create policy "convites: apagar" on public.household_invites for delete to authenticated using (household_id = public.my_household());

do $$
declare t text;
begin
  foreach t in array array['categories','cards','purchases','installments','statement_payments','recurring_bills','bills','shopping_items'] loop
    execute format('create policy "casa: tudo" on public.%I for all to authenticated using (household_id = public.my_household()) with check (household_id = public.my_household())', t);
  end loop;
end $$;

-- Ninguém anônimo acessa nada
revoke all on all tables in schema public from anon;
revoke execute on function public.ensure_bills(date, date, uuid) from anon, public;
grant execute on function public.ensure_bills(date, date, uuid) to authenticated, service_role;

-- Sincronização em tempo real
alter publication supabase_realtime add table
  public.households, public.household_members, public.categories, public.cards,
  public.purchases, public.installments, public.statement_payments,
  public.recurring_bills, public.bills, public.shopping_items;

-- >>> supabase/migrations/20261214000002_alertas.sql
-- =====================================================================
-- Casa em Dia - etapa 3: notificações e importação
-- =====================================================================

-- Preferências de aviso de cada pessoa
alter table public.household_members
  add column notify_push boolean not null default true,
  add column notify_email boolean not null default false;

-- Celulares/navegadores que aceitaram receber notificações
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "push: ver os meus" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "push: criar os meus" on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid() and household_id = public.my_household());
create policy "push: apagar os meus" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- Registro dos avisos já enviados: nunca repete o mesmo aviso
create table public.notification_log (
  household_id uuid not null references public.households on delete cascade,
  item_key text not null,      -- ex.: "b:<id da conta>" ou "s:<cartão>|<vencimento>"
  due_date date not null,
  days_before int not null,    -- 15, 7, 3, 0 ou -1 (vencida)
  sent_at timestamptz not null default now(),
  primary key (household_id, item_key, due_date, days_before)
);
alter table public.notification_log enable row level security;
-- (sem regras para o app: só a tarefa automática do servidor acessa)

-- Importação da planilha: marca a origem para evitar importar duas vezes
alter table public.bills add column source text;

-- Permite que um membro edite as próprias preferências (já coberto pela regra "editar a si mesmo")
revoke all on public.push_subscriptions, public.notification_log from anon;

-- >>> supabase/migrations/20261216000003_permissoes.sql
-- Permissões explícitas para o app (funciona mesmo se o projeto Supabase
-- foi criado sem "conceder acesso à API para novas tabelas automaticamente").
-- Quem pode ver o quê continua sendo decidido pelas regras de segurança (RLS).
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on function public.my_household() to authenticated, service_role;
grant execute on function public.ensure_bills(date, date, uuid) to authenticated, service_role;
revoke all on all tables in schema public from anon;

-- Funções internas: ninguém chama pela API (os gatilhos continuam funcionando)
revoke execute on function public.check_invite_before_signup() from public, anon, authenticated;
revoke execute on function public.join_household_after_signup() from public, anon, authenticated;
-- my_household: só quem está logado (usada nas regras de segurança)
revoke execute on function public.my_household() from public, anon;
grant execute on function public.my_household() to authenticated, service_role;

-- >>> supabase/migrations/20261221000004_fatura_escolhida.sql
-- Permite escolher manualmente a fatura (vencimento) da 1ª parcela de uma compra no cartão.
-- Vazio = automático, pelo dia de fechamento do cartão.
alter table public.purchases add column if not exists first_due_date date;

-- Conta fixa com o dia trocado num mês não deve ser criada de novo naquele mês.
create or replace function public.ensure_bills(p_from date, p_to date, p_household uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  hh uuid := coalesce(p_household, public.my_household());
  m date;
  n int := 0;
  added int;
begin
  if auth.uid() is not null and hh is distinct from public.my_household() then
    raise exception 'sem permissão';
  end if;
  if hh is null then return 0; end if;
  m := date_trunc('month', p_from)::date;
  while m <= date_trunc('month', p_to)::date loop
    insert into public.bills (household_id, recurring_bill_id, description, category_id, due_date, amount, created_by)
    select rb.household_id, rb.id, rb.name, rb.category_id,
           make_date(extract(year from m)::int, extract(month from m)::int,
                     least(rb.due_day, extract(day from (m + interval '1 month - 1 day'))::int)),
           rb.expected_amount, null
      from public.recurring_bills rb
     where rb.household_id = hh and rb.active and rb.start_month <= m
       and not exists (
         select 1 from public.bills b
          where b.recurring_bill_id = rb.id
            and date_trunc('month', b.due_date) = m)
    on conflict (recurring_bill_id, due_date) do nothing;
    get diagnostics added = row_count;
    n := n + added;
    m := (m + interval '1 month')::date;
  end loop;
  return n;
end $$;
revoke execute on function public.ensure_bills(date, date, uuid) from public, anon;
grant execute on function public.ensure_bills(date, date, uuid) to authenticated, service_role;

-- >>> supabase/migrations/20261221000005_cartao_datas.sql
-- Meses entre o fechamento e o vencimento da fatura (0 = mesmo mês). Vazio = deduzido pelos dias.
alter table public.cards add column if not exists due_offset smallint check (due_offset between 0 and 2);

-- >>> supabase/migrations/20261221000006_pagar_depois.sql
-- Pix ou dinheiro para pagar depois: aparece como conta a pagar no Início
alter table public.purchases add column if not exists pay_later boolean not null default false;

-- >>> supabase/migrations/20261222000007_mercado_precos.sql
-- Mercado: quantidade e preço de cada item da lista, para saber o total antes do caixa
alter table public.shopping_items
  add column if not exists qty numeric(10,3) not null default 1 check (qty > 0),
  add column if not exists unit_price numeric(12,2) check (unit_price >= 0);

-- >>> supabase/seed.sql
-- =====================================================================
-- Casa em Dia - dados iniciais da casa da Camila e do Italo
-- =====================================================================
do $$
declare hh uuid;
begin
  if exists (select 1 from public.households) then
    raise notice 'Casa já criada, nada a fazer.';
    return;
  end if;

  insert into public.households (name) values ('Casa da Camila e do Italo') returning id into hh;

  insert into public.household_invites (email, household_id, display_name) values
    ('camilaoliverb@outlook.com.br', hh, 'Camila'),
    ('italoduartefranco@gmail.com', hh, 'Italo');

  insert into public.categories (household_id, name, color, sort) values
    (hh, 'Supermercado',     '#16a34a', 1),
    (hh, 'Alimentação',      '#ea580c', 2),
    (hh, 'Casa',             '#0891b2', 3),
    (hh, 'Contas da casa',   '#2563eb', 4),
    (hh, 'Filhos',           '#db2777', 5),
    (hh, 'Saúde',            '#dc2626', 6),
    (hh, 'Transporte',       '#ca8a04', 7),
    (hh, 'Roupas',           '#9333ea', 8),
    (hh, 'Lazer',            '#0d9488', 9),
    (hh, 'Pessoal',          '#c026d3', 10),
    (hh, 'Outros',           '#64748b', 11);

  -- Dias de fechamento/vencimento ainda não informados: completar no app (Cartões)
  insert into public.cards (household_id, name, color) values
    (hh, 'Nubank',        '#820ad1'),
    (hh, 'Picpay',        '#11c76f'),
    (hh, 'Mercado Pago',  '#00b1ea'),
    (hh, 'Cartão DB',     '#1e3a8a'),
    (hh, 'Riachuelo',     '#e4002b'),
    (hh, 'Renner',        '#c8102e'),
    (hh, 'Marisa',        '#e6007e'),
    (hh, 'Bemol',         '#f59e0b');
end $$;

