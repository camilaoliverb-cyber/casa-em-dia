# Auditoria de design — Casa em Dia (15/12/2026)

Telas verificadas: Início, Nova compra, Cartões, Mercado, Pessoal, Contas fixas, Parcelamentos, Relatórios, Configurações.
Em dois celulares simulados: Android no modo claro e iPhone no modo escuro.

## O que está bom
- Todos os links e botões funcionam (nenhum link quebrado, nenhum erro na tela).
- Nada sai da largura da tela (sem rolagem para o lado).
- Quase todos os botões têm o tamanho certo para o dedo (44 px ou mais).
- As cores de status (amarelo, laranja, vermelho, verde) são claras e consistentes.

## Problemas encontrados

| Prioridade | Problema | Onde | Correção |
|---|---|---|---|
| Alta | Botão "✓ Paga" quase ilegível no modo escuro (texto branco sobre verde claro, contraste 1,7) | Início | Verde escuro com texto claro |
| Alta | Valores "Pago" (verde) e "Pendente" (laranja) com pouco contraste (2,5 a 2,9) | Início, resumo do mês | Usar o tom escuro de cada cor no texto |
| Alta | Aviso "Toque para informar fechamento" em laranja claro sobre branco (2,8) | Cartões | Tom laranja escuro |
| Média | Sigla do cartão (BE, ME, PI) em branco sobre cores claras (2,2 a 2,5) | Cartões | Texto escuro quando a cor do cartão for clara |
| Média | Setas de mês anterior/próximo e botão "Novo" um pouco pequenos (32 a 40 px) | Pessoal, Contas, Relatórios, Cartões | Mínimo de 44 px |
| Baixa | Textos pequenos (12 a 13 px) na legenda, etiquetas e menu de baixo | Várias | Subir para 13 a 14 px |
| Baixa | Um botão sem nome para leitores de tela | Configurações | Conferir ao aplicar |

As correções de prioridade Alta e Média entram em **qualquer** modelo escolhido.

## Aplicado em 16/12/2026: Modelo 1 "Clássico confiável"
- Cores azul-marinho (claro e escuro), fonte Inter, cantos discretos, ícone do app em azul-marinho.
- Todas as correções Alta e Média feitas no código: botão "Paga" legível, valores Pago/Pendente e o aviso dos cartões com
  tom escuro, sigla do cartão escolhe texto claro ou escuro conforme a cor (`lib/color.ts`), botões pequenos com 44 px,
  legenda/etiquetas/menu maiores.
- Nova varredura: 0 problemas de contraste e 0 botões pequenos em todas as telas, nos dois celulares.
- O "botão sem nome" em Configurações não se repetiu ao conferir manualmente (aconteceu só durante o carregamento).
- Testes: 26 de unidade, segurança, ponta a ponta: todos passando.
