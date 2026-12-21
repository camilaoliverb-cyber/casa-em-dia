-- Meses entre o fechamento e o vencimento da fatura (0 = mesmo mês). Vazio = deduzido pelos dias.
alter table public.cards add column if not exists due_offset smallint check (due_offset between 0 and 2);
