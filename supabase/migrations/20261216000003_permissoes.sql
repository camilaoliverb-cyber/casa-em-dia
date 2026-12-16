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
