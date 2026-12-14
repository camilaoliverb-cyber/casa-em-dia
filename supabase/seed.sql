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
