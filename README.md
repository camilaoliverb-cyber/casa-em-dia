# Casa em Dia

Controle financeiro da casa (PWA) para a Camila e o Italo: contas a pagar, cartões e faturas, parcelamentos, contas fixas, mercado, gastos pessoais, relatórios, avisos no celular e importação da planilha antiga.

👉 **Para publicar e instalar, siga o [GUIA.md](GUIA.md).**

## Tecnologia
- **Next.js 15** (App Router), instalável como app (manifest + service worker em `public/`)
- **Supabase**: login por e-mail e senha, Postgres com RLS (cada pessoa só acessa a própria casa) e Realtime (sincronização na hora)
- **Vercel**: hospedagem, mais um Cron diário (`vercel.json`) que chama `/api/cron/alertas`
- Notificações **Web Push** (VAPID, biblioteca `web-push`) e e-mail opcional via SMTP (`nodemailer`)

## Estrutura
| Pasta / arquivo | Conteúdo |
|---|---|
| `app/(app)/` | Telas: Início, Nova compra, Cartões, Contas, Parcelamentos, Mercado, Pessoal, Relatórios, Configurações, Importar |
| `app/api/` | Tarefa diária de avisos e envio de notificação de teste |
| `lib/finance.ts` | Regras de fatura (fechamento/vencimento), parcelas, contas a pagar e resumo do mês |
| `lib/reports.ts` | Relatórios, previsão e exportação CSV |
| `lib/alerts.ts` | Quais avisos mandar (15/7/3/0 dias e vencida), sem repetir |
| `lib/importer.ts` | Leitura da planilha `.xlsx` (uma aba por mês) |
| `supabase/migrations/` | Estrutura do banco e regras de segurança |
| `supabase/seed.sql` | Casa, convites (e-mails permitidos), categorias e cartões iniciais |
| `supabase/setup_completo.sql` | Migrations + seed num arquivo só, para colar no SQL Editor |

## Variáveis de ambiente
Veja `.env.example`. Em produção (Vercel): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, `APP_TIMEZONE` e, opcionalmente, `SMTP_USER`/`SMTP_PASS` (com `SMTP_HOST`/`SMTP_PORT`, se não for Gmail).

## Desenvolvimento e testes
```bash
npm install
npx supabase start            # banco local (precisa de Docker)
cp .env.example .env.local    # preencher com os valores de `npx supabase status`
npm run dev
npm test                      # regras de fatura, parcelas, relatórios, importação e avisos
```
Testes de ponta a ponta (banco local + `npm run build && npm start` rodando):
- `node --test tests/security.test.mjs`: regras de segurança (precisa de `SB_ANON` e `SB_SERVICE`)
- `node tests/e2e.cjs <pasta>`: dois celulares simulados usando o app ao mesmo tempo (tira screenshots)
- `node tests/alerts.e2e.mjs`: tarefa diária com um receptor de push falso

Ao mudar o banco, crie um arquivo novo em `supabase/migrations/` e gere de novo o `setup_completo.sql`.
