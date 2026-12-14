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
