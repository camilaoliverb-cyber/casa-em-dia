-- Pix ou dinheiro para pagar depois: aparece como conta a pagar no Início
alter table public.purchases add column if not exists pay_later boolean not null default false;
