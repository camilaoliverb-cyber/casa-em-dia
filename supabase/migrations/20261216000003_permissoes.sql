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
