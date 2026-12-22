-- Mercado: quantidade e preço de cada item da lista, para saber o total antes do caixa
alter table public.shopping_items
  add column if not exists qty numeric(10,3) not null default 1 check (qty > 0),
  add column if not exists unit_price numeric(12,2) check (unit_price >= 0);
