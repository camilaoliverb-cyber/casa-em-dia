# Guia do Casa em Dia

Este guia explica, passo a passo, como colocar o app no ar, instalar nos celulares da Camila e do Italo e ativar os avisos.
Tudo é **gratuito** e leva uns 30 minutos. É mais fácil fazer pelo **computador**; só a instalação nos celulares é feita em cada celular.

Você vai precisar de 3 contas gratuitas, todas com o mesmo login do GitHub:

| Serviço | Para que serve |
|---|---|
| **GitHub** (já criada) | Guarda o código do app |
| **Supabase** | Guarda os dados e cuida do login |
| **Vercel** | Deixa o app no ar, com um endereço na internet |

> 🔒 Algumas informações deste guia são **secretas** (chaves e senhas). Trate como senha de banco: não mande para ninguém e não poste em lugar nenhum.

---

## Parte 1 — Criar o banco de dados (Supabase)

1. Entre em **supabase.com** e toque em **Start your project**.
2. Escolha **Continue with GitHub** e autorize.
3. Se pedir para criar uma organização, coloque qualquer nome (ex.: `Casa`) e escolha o plano **Free**.
4. Toque em **New project** e preencha:
   - **Project name:** `casa-em-dia`
   - **Database password:** toque em **Generate a password**, depois **copie e guarde** num lugar seguro.
   - **Region:** **South America (São Paulo)**.
5. Toque em **Create new project** e espere uns 2 minutos, até terminar de preparar.

### Instalar a estrutura do app no banco

6. No GitHub, abra seu repositório `casa-em-dia`, entre na pasta **supabase** e abra o arquivo **setup_completo.sql**.
7. Toque no botão de **copiar** (ícone de duas folhas, "Copy raw file"), no canto direito acima do texto.
8. Volte ao Supabase. No menu da esquerda, toque em **SQL Editor** e depois em **New query**.
9. **Cole** o texto e toque em **Run** (canto inferior direito).
10. Deve aparecer **"Success. No rows returned"**. ✅
    - Se aparecer um aviso perguntando se quer mesmo rodar ("destructive operation"), confirme.

Pronto: o banco já tem a casa de vocês, os 8 cartões, as categorias e a regra que permite **só os e-mails da Camila e do Italo** criarem conta.

### Pegar as chaves do Supabase (você vai usar na Parte 2)

11. No menu da esquerda, toque em **Project Settings** (engrenagem) e depois em **Data API** (ou **API**).
12. Copie e guarde estes 3 valores:
    - **Project URL**: algo como `https://abcdefgh.supabase.co`
    - **anon public** (ou **Publishable key**): uma chave grande que **pode** ficar no app
    - **service_role** (ou **Secret key**; toque em "Reveal" para mostrar): 🔒 **secreta**

---

## Parte 2 — Colocar o app no ar (Vercel)

1. Entre em **vercel.com** e toque em **Sign Up**.
2. Escolha **Hobby** (gratuito), coloque seu nome e escolha **Continue with GitHub**.
3. Toque em **Add New… → Project**.
4. Na lista, ache **casa-em-dia** e toque em **Import**.
   - Se ele não aparecer, toque em **Adjust GitHub App Permissions** e libere o repositório `casa-em-dia`.
5. Na tela de configuração, abra **Environment Variables** e adicione uma por uma (**Key** = nome, **Value** = valor):

| Key (nome) | Value (valor) |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | o **Project URL** do Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | a chave **anon public / Publishable** |
| `SUPABASE_SERVICE_ROLE_KEY` | a chave **service_role / Secret** 🔒 |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | enviada pelo Claude na conversa |
| `VAPID_PRIVATE_KEY` | enviada pelo Claude na conversa 🔒 |
| `CRON_SECRET` | enviada pelo Claude na conversa 🔒 |
| `APP_TIMEZONE` | `America/Manaus` |

> Dica: as chaves `VAPID` e o `CRON_SECRET` são os que fazem os avisos funcionarem. Copie exatamente, sem espaços no começo ou no fim.

6. Toque em **Deploy** e espere uns 2 minutos. Vão aparecer confetes 🎉.
7. Toque em **Continue to Dashboard**. Em **Domains** aparece o endereço do app, algo como **`casa-em-dia-xyz.vercel.app`**. **Guarde esse endereço.**
   - Quer um endereço mais bonito? Em **Settings → Domains**, toque em **Edit** e troque para, por exemplo, `casaemdia-camila.vercel.app` (se estiver livre).

### Avisar o Supabase sobre o endereço do app

8. Volte ao **Supabase → Authentication → URL Configuration**.
9. Em **Site URL**, coloque o endereço do app com `https://` (ex.: `https://casa-em-dia-xyz.vercel.app`) e toque em **Save**.
10. Em **Redirect URLs**, toque em **Add URL**, coloque o mesmo endereço seguido de `/**` (ex.: `https://casa-em-dia-xyz.vercel.app/**`) e salve.

Isso faz os links de "confirmar e-mail" e "esqueci minha senha" abrirem o app certo.

> Se você trocar o endereço do app depois (passo 7), repita os passos 8 a 10 com o endereço novo.

---

## Parte 3 — Primeiro acesso (cada um faz no seu celular)

1. Abra o endereço do app no navegador do celular: **Chrome** no Android, **Safari** no iPhone.
2. Toque em **Primeiro acesso**.
3. Coloque o seu e-mail e crie uma senha:
   - Camila: `camilaoliverb@outlook.com.br`
   - Italo: `italoduartefranco@gmail.com`
4. Abra o e-mail que chegou (de **Supabase Auth**) e toque em **Confirm your mail**. Se não achar, olhe também na pasta de **spam / lixo eletrônico**.
5. Volte ao app, toque em **Entrar** e use o e-mail e a senha.

Qualquer outro e-mail é recusado: só vocês dois conseguem entrar.

---

## Parte 4 — Instalar o app na tela inicial

### Android (Camila)
1. Com o app aberto no **Chrome**, toque nos **três pontinhos ⋮** (canto superior direito).
2. Toque em **Instalar app** (ou **Adicionar à tela inicial**) e confirme.
3. O ícone verde com a casinha **Casa em Dia** aparece na tela inicial. A partir de agora, **abra sempre por ele**.

### iPhone (Italo)
1. Com o app aberto no **Safari**, toque no botão **Compartilhar** (quadrado com uma seta para cima, na barra de baixo).
2. Role as opções e toque em **Adicionar à Tela de Início**.
3. Toque em **Adicionar** (canto superior direito).
4. **Abra sempre pelo ícone** da tela de início. No iPhone, os avisos só funcionam assim.
5. Se o app pedir para entrar de novo, entre com o e-mail e a senha (o iPhone guarda o login separado do Safari).

---

## Parte 5 — Ativar as notificações (cada um no seu celular)

1. Abra o **Casa em Dia pelo ícone** da tela inicial.
2. Toque em **Mais → Configurações**.
3. Em **Notificações**, toque em **🔔 Ativar notificações neste celular**.
4. Quando o celular perguntar, toque em **Permitir**.
5. Uma **notificação de teste** chega em alguns segundos. ✅

Depois disso, todo dia por volta das **8h (horário de Manaus)** o app verifica as contas e avisa os dois:
- **15 dias**, **7 dias** e **3 dias** antes do vencimento, e **no dia**;
- e uma vez quando uma conta **vence sem estar paga**.

O mesmo aviso **nunca** é enviado duas vezes. Conta marcada como paga não gera mais aviso.

**iPhone:** precisa de **iOS 16.4 ou mais novo** (em Ajustes → Geral → Sobre → Versão do iOS).

**Não chegou o teste?**
- Android: Configurações do celular → Apps → Casa em Dia (ou Chrome) → Notificações → ligar.
- iPhone: Ajustes → Notificações → Casa em Dia → Permitir Notificações.
- Depois, no app: **Desativar neste celular** e **Ativar** de novo.

---

## Parte 6 (opcional) — Receber os avisos também por e-mail

Os e-mails saem de uma conta do **Gmail** (pode ser a do Italo ou uma nova, só para o app).

1. Na conta Google que vai enviar os e-mails, ative a **Verificação em duas etapas**: **myaccount.google.com → Segurança**.
2. Entre em **myaccount.google.com/apppasswords**.
3. Em nome do app, escreva `Casa em Dia` e toque em **Criar**.
4. Copie a **senha de 16 letras** que aparecer 🔒.
5. Na **Vercel**, abra o projeto → **Settings → Environment Variables** e adicione:
   - `SMTP_USER` = o endereço desse Gmail (ex.: `italoduartefranco@gmail.com`)
   - `SMTP_PASS` = a senha de 16 letras (sem espaços)
6. Vá em **Deployments**, toque nos **três pontinhos** do primeiro da lista e em **Redeploy**.
7. No app, cada um entra em **Configurações → Notificações** e liga **Receber também por e-mail**.

---

## Parte 7 — Primeiros passos no app

1. **Cartões:** na tela Início aparece um aviso amarelo. Toque nele e, para cada cartão, informe o **dia de fechamento**, o **dia de vencimento**, o **titular** e o **limite**.
   - Onde achar: no app de cada cartão, na fatura, aparece "fecha em" (ou "melhor dia de compra") e "vence em".
   - Cartão que vocês não usam mais: abra e toque em **Esconder cartão**.
2. **Contas fixas:** **Mais → Contas fixas e do mês**. Use as sugestões (Escola, Babá, Energia, Plano de saúde…) e coloque o **dia** e o **valor**. Elas entram sozinhas em todo mês.
   - Para contas que mudam (energia, água), coloque um valor médio e, quando chegar a conta, toque nela no mês e corrija o valor.
3. **Importar a planilha:** **Mais → Configurações → Importar planilha** → escolha o arquivo `controle_pagamentos_mensal.xlsx`.
   - Os meses que já passaram vêm marcados. O mês atual e os próximos vêm desmarcados, porque o app já cuida deles pelas contas fixas e pelos cartões.
   - Pode importar de novo sem medo: o que já existe é pulado. Se algo ficar estranho, há o botão **Desfazer importação**.
4. **Lançar compras:** botão **+ Nova compra**. Escolha o cartão, se foi parcelado, a categoria e quem comprou. O app coloca cada parcela na fatura certa.

---

## Perguntas frequentes

**Quanto custa?** Nada. Supabase, Vercel e GitHub têm planos gratuitos que sobram para uma casa.

**O app some se ninguém usar?** O Supabase gratuito pausa projetos sem uso por 7 dias. A verificação diária dos avisos já acessa o banco todos os dias, o que deve mantê-lo ativo. Se um dia o app mostrar erro de conexão, entre em **supabase.com**, abra o projeto e toque em **Restore project**.

**Esqueci a senha.** Na tela de entrar, toque em **Esqueci minha senha** e siga o link que chega por e-mail.

**Alguém mais consegue ver nossos dados?** Não. O banco só entrega os dados para quem está logado **e** é membro da casa. Só os e-mails convidados conseguem criar conta. Para convidar mais alguém (ex.: uma babá que lança o mercado), use **Configurações → Membros da casa**.

**Como funciona a fatura?** Compra feita **antes** do dia de fechamento entra na fatura do mês. Compra feita **no dia do fechamento ou depois** vai para a fatura seguinte. Nos relatórios, compras no cartão contam no mês em que a fatura vence.

**Mudei algo no código (ou o Claude mudou). Como atualizo o app?** Não precisa fazer nada: quando o código novo chega ao GitHub, a Vercel publica sozinha em 1 ou 2 minutos.

**Preciso mudar a estrutura do banco depois?** Se uma atualização futura trouxer um arquivo novo na pasta `supabase/migrations`, cole só esse arquivo novo no **SQL Editor** do Supabase e toque em **Run**.
