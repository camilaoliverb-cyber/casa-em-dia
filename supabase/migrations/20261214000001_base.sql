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
