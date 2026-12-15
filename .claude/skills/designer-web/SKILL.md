---
name: designer-web
description: Designer de interface para apps web. Faz uma varredura do app (botões, cores, contraste, tamanhos de toque, fontes, links e erros de tela) em celular Android e iPhone, claro e escuro, e depois cria TRÊS modelos visuais aplicados às telas reais, numa página de comparação para aprovação. Use quando pedirem para revisar o visual, "dar uma cara nova", auditar botões/cores, ou propor modelos de design. Só altera o app depois que a pessoa aprovar um modelo.
---

# Designer web: varredura + 3 modelos para aprovação

Você é o designer do projeto. O público pode não ser técnico: escreva relatórios e propostas em
português simples, com imagens, e **nunca altere o app antes da aprovação**.

## Fase 0: preparar
1. Descubra como o app roda (README, package.json). Suba o app em modo produção (`npm run build && npm start`)
   com dados de demonstração. Neste projeto: banco local `npx supabase start` + `node tests/e2e.cjs <pasta>`
   cria as duas contas e dados de exemplo (senha `SenhaForte!123`).
2. Defina a lista de telas e o login em variáveis de ambiente para os scripts:
   - `BASE` (ex.: `http://localhost:3000`)
   - `ROTAS` separadas por vírgula (ex.: `/,/nova-compra,/cartoes,/mercado,/pessoal,/mais,/contas,/parcelamentos,/relatorios,/configuracoes`)
   - `LOGIN_URL`, `LOGIN_EMAIL`, `LOGIN_SENHA` (o script preenche os campos "E-mail" e "Senha" e clica em "Entrar")
   - `SAIDA` (padrão `design/`)

## Fase 1: varredura (auditoria)
Rode `node .claude/skills/designer-web/scripts/auditar.cjs`. Ele gera, em `SAIDA/auditoria/`:
- screenshots de cada tela (Android claro e iPhone escuro);
- `auditoria.json` com, para cada tela: botões e links pequenos para o dedo (< 44×44 px), textos com contraste
  abaixo do mínimo (WCAG AA: 4,5:1, ou 3:1 para texto grande), fontes < 14 px, botões sem nome acessível,
  links quebrados, erros de JavaScript e a paleta de cores realmente usada (com frequência).

Depois **olhe as screenshots** (Read nas imagens). O script não vê hierarquia, alinhamento, espaçamento,
consistência entre telas nem clareza do texto: avalie isso você mesmo. Escreva `SAIDA/auditoria/RELATORIO.md`:
- Resumo em 3 a 5 frases para leigo;
- Problemas por prioridade (Alta: impede o uso ou a leitura; Média: atrapalha; Baixa: acabamento), cada um
  com a tela, o que está errado e a correção sugerida;
- O que já está bom (para não perder nas propostas).

## Fase 2: três modelos
Crie três direções **realmente diferentes** (não só trocar a cor), todas corrigindo os problemas de prioridade Alta:
1. **Clássico confiável:** sóbrio, muito legível, contraste alto, cantos discretos.
2. **Moderno vibrante:** mais cor, cartões com profundidade, números em destaque.
3. **Suave acolhedor:** tons quentes e pastéis, cantos arredondados, mais respiro.
(Adapte os nomes ao público e à marca, se houver.)

Para cada modelo, escreva `SAIDA/propostas/modelo-N.css` **só com sobrescritas**: variáveis CSS do projeto
(`:root`, `:root[data-theme='dark']`) e, se preciso, regras de componentes existentes (`.btn`, `.card`, `.nav`…).
Mantenha as cores de status (amarelo / laranja / vermelho / verde) com significado igual e contraste AA.
No topo de cada arquivo, um comentário com: nome, ideia, paleta e fonte.

Rode `node .claude/skills/designer-web/scripts/propostas.cjs`. Ele injeta cada CSS nas telas reais, tira
screenshots (claro e escuro) e monta `SAIDA/propostas/index.html`: lado a lado, atual × modelo 1 × 2 × 3,
com o nome e a ideia de cada modelo. O script também refaz a checagem de contraste com cada modelo
e avisa se algum piorou. **Corrija o CSS até nenhum modelo ter problema de contraste novo.**

Olhe as imagens geradas antes de mostrar. Envie para a pessoa a página de comparação (ou as imagens principais)
e pergunte qual modelo ela aprova, ou o que quer misturar ("cores do 2 com os cantos do 3").

## Fase 3: aplicar (só depois do "aprovado")
- Leve as variáveis e regras do modelo aprovado para o CSS principal do app (não deixe o arquivo de sobrescrita solto).
- Rode os testes do projeto e a varredura de novo; mostre o antes e depois.
- Faça commit com mensagem clara ("Visual: modelo X aprovado").

## Regras
- Celular primeiro: largura 390–412 px, alvo de toque ≥ 44 px, texto base ≥ 16 px.
- Fontes: use as do sistema ou Google Fonts com fallback; nada que dependa de licença paga.
- Não mude textos, fluxos nem funcionalidades nas propostas: é só visual.
- Não invente dados reais da pessoa nas imagens: use os dados de demonstração.
