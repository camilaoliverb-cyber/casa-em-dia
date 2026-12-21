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
