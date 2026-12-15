"""Gera a planilha "Casa em Dia - Controle Financeiro Familiar" (.xlsx).

Uso: python gerar_planilha.py <saida.xlsx> [--vazia]
  --vazia  gera a versão sem os dados de exemplo (para o cliente começar do zero)
"""
import sys
import datetime as dt
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.formatting.rule import FormulaRule, CellIsRule
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.chart import BarChart, PieChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.comments import Comment

OUT = sys.argv[1]
VAZIA = '--vazia' in sys.argv

# ---------------------------------------------------------------- estilos
FONT = 'Arial'
TEAL = '0F766E'
TEAL_LIGHT = 'CCFBF1'
INPUT = 'FFF9DB'      # células para preencher
CALC = 'F1F5F9'       # células calculadas (não editar)
GRAY_TXT = '5B6270'
thin = Side(style='thin', color='DDE1E7')
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
BRL = '"R$" #,##0.00;-"R$" #,##0.00;"-"'
BRL0 = '"R$" #,##0;-"R$" #,##0;"-"'
DATE = 'dd/mm/yyyy;;'
MONTHFMT = 'mm/yyyy;;'

def f(size=10, bold=False, color='15181D', italic=False):
    return Font(name=FONT, size=size, bold=bold, color=color, italic=italic)

def fill(c):
    return PatternFill('solid', start_color=c, end_color=c)

def header(ws, row, col, labels, widths=None):
    for i, lab in enumerate(labels):
        c = ws.cell(row=row, column=col + i, value=lab)
        c.font = f(10, True, 'FFFFFF')
        c.fill = fill(TEAL)
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        c.border = BORDER
    ws.row_dimensions[row].height = 32
    if widths:
        for i, w in enumerate(widths):
            ws.column_dimensions[ws.cell(row=1, column=col + i).column_letter].width = w

def title(ws, text, sub=None):
    ws['A1'] = text
    ws['A1'].font = f(18, True, TEAL)
    ws.row_dimensions[1].height = 30
    if sub:
        ws['A2'] = sub
        ws['A2'].font = f(10, False, GRAY_TXT, italic=True)
    ws.sheet_view.showGridLines = False

def style_range(ws, rng, kind, fmt=None, align=None):
    for row in ws[rng]:
        for c in row:
            c.font = f()
            c.border = BORDER
            c.fill = fill(INPUT if kind == 'input' else CALC)
            if fmt:
                c.number_format = fmt
            if align:
                c.alignment = Alignment(horizontal=align, vertical='center')

MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

wb = Workbook()
ws_inicio = wb.active
ws_inicio.title = 'Início'
ws_painel = wb.create_sheet('Painel')
ws_lanc = wb.create_sheet('Lançamentos')
ws_cf = wb.create_sheet('Contas Fixas')
ws_fat = wb.create_sheet('Faturas')
ws_merc = wb.create_sheet('Mercado')
ws_cfg = wb.create_sheet('Configurações')
ws_calc = wb.create_sheet('Cálculos')

# Referências fixas
ANO = "'Configurações'!$C$4"
PESSOAS = "'Configurações'!$B$8:$B$11"
CATS = "'Configurações'!$D$8:$D$22"
CARD_NAMES = "'Configurações'!$F$8:$F$17"
CARD_CLOSE = "'Configurações'!$H$8:$H$17"
CARD_DUE = "'Configurações'!$I$8:$I$17"
REF = "'Cálculos'!$C$4"        # 1º dia do mês do painel
REF_END = "'Cálculos'!$C$5"
MESNUM = "'Cálculos'!$C$3"
HOJE = "'Cálculos'!$C$6"
L0, L1 = 6, 505                 # linhas de dados em Lançamentos
CF0, CF1 = 6, 35                # linhas de dados em Contas Fixas
def LR(col):
    return f"'Lançamentos'!${col}${L0}:${col}${L1}"
def CFR(col):
    return f"'Contas Fixas'!${col}${CF0}:${col}${CF1}"

# =====================================================================
# Configurações
# =====================================================================
ws = ws_cfg
title(ws, 'Configurações', 'Preencha uma vez: ano da planilha, pessoas da casa, categorias e cartões.')
ws['B4'] = 'Ano desta planilha:'
ws['B4'].font = f(11, True)
ws['C4'] = 2026
style_range(ws, 'C4:C4', 'input', '0', 'center')
ws['C4'].font = f(12, True)
ws['C4'].comment = Comment('Use uma planilha por ano. As colunas de janeiro a dezembro valem para este ano.', 'Casa em Dia')

header(ws, 7, 2, ['Pessoas da casa'], [24])
pessoas = ['Ana', 'Bruno', '', ''] if not VAZIA else ['Pessoa 1', 'Pessoa 2', '', '']
for i, p in enumerate(pessoas):
    ws.cell(row=8 + i, column=2, value=p or None)
style_range(ws, 'B8:B11', 'input')

header(ws, 7, 4, ['Categorias'], [24])
cats = ['Supermercado', 'Alimentação', 'Casa', 'Contas da casa', 'Filhos', 'Escola e cursos', 'Saúde', 'Transporte',
        'Roupas', 'Lazer', 'Pessoal', 'Pets', 'Outros', '', '']
for i, c in enumerate(cats):
    ws.cell(row=8 + i, column=4, value=c or None)
style_range(ws, 'D8:D22', 'input')

header(ws, 7, 6, ['Cartão', 'Titular', 'Dia do fechamento', 'Dia do vencimento', 'Limite total'], [22, 16, 14, 14, 16])
cards = [
    ('Cartão Roxo', 'Ana', 3, 10, 6000),
    ('Cartão Azul', 'Bruno', 25, 5, 4000),
    ('Cartão Loja', 'Ana', 15, 25, 1500),
] if not VAZIA else []
for i, row in enumerate(cards):
    for j, v in enumerate(row):
        ws.cell(row=8 + i, column=6 + j, value=v)
style_range(ws, 'F8:G17', 'input')
style_range(ws, 'H8:I17', 'input', '0', 'center')
style_range(ws, 'J8:J17', 'input', BRL)
ws['F19'] = ('Dica: o dia do fechamento e o do vencimento aparecem na fatura do cartão ("fecha em" / "vence em"). '
             'Compra feita no dia do fechamento ou depois vai para a fatura seguinte.')
ws['F19'].font = f(9, italic=True, color=GRAY_TXT)
ws['F19'].alignment = Alignment(wrap_text=True, vertical='top')
ws.merge_cells('F19:J21')
ws.column_dimensions['A'].width = 3
ws.column_dimensions['C'].width = 12
ws.column_dimensions['E'].width = 3

dv = DataValidation(type='list', formula1=PESSOAS, allow_blank=True)
ws.add_data_validation(dv)
dv.add('G8:G17')
dv = DataValidation(type='whole', operator='between', formula1='1', formula2='31', allow_blank=True,
                    showErrorMessage=True, error='Digite um dia de 1 a 31.', errorTitle='Dia inválido')
ws.add_data_validation(dv)
dv.add('H8:I17')

# =====================================================================
# Cálculos (apoio do painel - não editar)
# =====================================================================
ws = ws_calc
title(ws, 'Cálculos do painel', 'Esta aba é preenchida automaticamente. Não é preciso mexer aqui.')
ws.sheet_properties.tabColor = '94A3B8'
for r, (lab, formula, fmt) in enumerate([
    ('Mês escolhido (nº)', "=IFERROR(MATCH('Painel'!$C$4,$E$10:$E$21,0),1)", '0'),
    ('Início do mês', f'=DATE({ANO},C3,1)', 'dd/mm/yyyy'),
    ('Fim do mês', '=EOMONTH(C4,0)', 'dd/mm/yyyy'),
    ('Hoje', '=TODAY()', 'dd/mm/yyyy'),
], start=3):
    ws.cell(row=r, column=2, value=lab).font = f()
    c = ws.cell(row=r, column=3, value=formula)
    c.number_format = fmt
    c.font = f()

ws['A9'] = 'Formas de pagamento'
ws['A9'].font = f(10, True)
for i in range(10):
    c = ws.cell(row=10 + i, column=1, value=f"=IF('Configurações'!F{8+i}=\"\",\"\",'Configurações'!F{8+i})")
    c.font = f()
for i, v in enumerate(['Pix', 'Dinheiro', 'Débito', 'Boleto']):
    ws.cell(row=20 + i, column=1, value=v).font = f()
FORMAS = "'Cálculos'!$A$10:$A$23"
ws['E9'] = 'Meses'
ws['E9'].font = f(10, True)
for i, m in enumerate(MESES):
    ws.cell(row=10 + i, column=5, value=m).font = f()
ws['G9'] = 'Sim/Não'
ws['G9'].font = f(10, True)
ws['G10'] = 'Sim'
ws['G11'] = 'Não'
ws['H9'] = 'Tipo'
ws['H9'].font = f(10, True)
ws['H10'] = 'Casa'
ws['H11'] = 'Pessoal'
for c in ('G10', 'G11', 'H10', 'H11'):
    ws[c].font = f()
for col, w in zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ', [26, 22, 14, 14, 14, 14, 10, 10, 14, 14, 14, 14, 14, 14]):
    ws.column_dimensions[col].width = w

# Montante de compras (parcelas) que vence no mês M, com filtro extra
def compras_mes(month_cell, extra=''):
    return f"SUMPRODUCT(({LR('L')}<={month_cell})*({LR('M')}>={month_cell}){extra}*{LR('I')})"

# --- Tabela 1: gastos por categoria no mês do painel (linhas 27..41)
ws['A26'] = 'Categoria'
ws['B26'] = 'Gasto no mês'
for c in ('A26', 'B26'):
    ws[c].font = f(10, True)
for i in range(15):
    r = 27 + i
    ws.cell(row=r, column=1, value=f"=IF('Configurações'!D{8+i}=\"\",\"\",'Configurações'!D{8+i})").font = f()
    c = ws.cell(row=r, column=2, value=(
        f"=IF(A{r}=\"\",0,{compras_mes(REF, f'*({LR(chr(67))}=A{r})')}"
        f"+SUMIFS({CFR('AE')},{CFR('B')},A{r}))"))
    c.number_format = BRL
    c.font = f()
# Linha extra: lançamentos sem categoria
ws['A42'] = 'Sem categoria'
ws['B42'] = (f"={compras_mes(REF)}+SUM({CFR('AE')})-SUM(B27:B41)")
ws['B42'].number_format = BRL
for c in ('A42', 'B42'):
    ws[c].font = f()
ws['A43'] = 'Total do mês'
ws['B43'] = '=SUM(B27:B42)'
ws['B43'].number_format = BRL
ws['A43'].font = f(10, True)
ws['B43'].font = f(10, True)

# --- Tabela 2: por pessoa (linhas 47..51)
ws['A46'] = 'Pessoa'
ws['B46'] = 'Gasto no mês'
for c in ('A46', 'B46'):
    ws[c].font = f(10, True)
ws['J9'] = 'Pessoas + casa'
ws['J9'].font = f(10, True)
for i in range(4):
    ws.cell(row=10 + i, column=10, value=f"=IF('Configurações'!B{8+i}=\"\",\"\",'Configurações'!B{8+i})").font = f()
ws['J14'] = 'Contas da casa'
for i in range(5):
    ws.cell(row=10 + i, column=11, value=f'=IF(J{10+i}="","",ROW())').font = f(8, color='94A3B8')
NAO_PESSOA = f"SUM({CFR('AE')})+{compras_mes(REF)}-{compras_mes(REF, f'*ISNUMBER(MATCH({LR(chr(71))},{PESSOAS},0))')}"
for i in range(5):
    r = 47 + i
    ws.cell(row=r, column=1, value=f'=IFERROR(INDEX($J$1:$J$14,SMALL($K$10:$K$14,{i+1})),"")').font = f()
    c = ws.cell(row=r, column=2, value=(f"=IF(A{r}=\"\",0,IF(A{r}=\"Contas da casa\",{NAO_PESSOA},"
                                         f"{compras_mes(REF, f'*({LR(chr(71))}=A{r})')}))"))
    c.number_format = BRL
    c.font = f()

# --- Tabela 3: por forma de pagamento (linhas 55..69)
ws['A54'] = 'Forma de pagamento'
ws['B54'] = 'Gasto no mês'
for c in ('A54', 'B54'):
    ws[c].font = f(10, True)
ws['A24'] = 'Contas fixas'
ws['A24'].font = f()
for i in range(15):
    ws.cell(row=10 + i, column=2, value=f'=IF(A{10+i}="","",ROW())').font = f(8, color='94A3B8')
for i in range(15):
    r = 55 + i
    ws.cell(row=r, column=1, value=f'=IFERROR(INDEX($A$1:$A$24,SMALL($B$10:$B$24,{i+1})),"")').font = f()
    c = ws.cell(row=r, column=2, value=(f"=IF(A{r}=\"\",0,IF(A{r}=\"Contas fixas\",SUM({CFR('AE')}),"
                                         f"{compras_mes(REF, f'*({LR(chr(68))}=A{r})')}))"))
    c.number_format = BRL
    c.font = f()

# --- Tabela 4: evolução no ano (linhas 73..84)
ws['A72'] = 'Mês'
ws['B72'] = 'Compras'
ws['C72'] = 'Contas fixas'
ws['D72'] = 'Total'
for c in ('A72', 'B72', 'C72', 'D72'):
    ws[c].font = f(10, True)
CF_MONTH_COLS = ['S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD']
for i in range(12):
    r = 73 + i
    ws.cell(row=r, column=1, value=MES_CURTO[i]).font = f()
    ws.cell(row=r, column=9, value=f'=DATE({ANO},{i+1},1)').number_format = 'dd/mm/yyyy'
    ws.cell(row=r, column=2, value=f'={compras_mes(f"$I{r}")}')
    ws.cell(row=r, column=3, value=f"=SUM({CFR(CF_MONTH_COLS[i])})")
    ws.cell(row=r, column=4, value=f'=B{r}+C{r}')
    for col in (2, 3, 4):
        ws.cell(row=r, column=col).number_format = BRL
        ws.cell(row=r, column=col).font = f()
ws['I72'] = '(1º dia)'
ws['I72'].font = f(9, italic=True, color=GRAY_TXT)

# --- Tabela 5: previsão próximos 6 meses (linhas 89..94)
ws['A88'] = 'Mês'
ws['B88'] = 'Parcelas e faturas'
ws['C88'] = 'Contas fixas'
ws['D88'] = 'Total'
for c in ('A88', 'B88', 'C88', 'D88'):
    ws[c].font = f(10, True)
for i in range(6):
    r = 89 + i
    ws.cell(row=r, column=9, value=f'=EDATE({REF},{i+1})').number_format = 'dd/mm/yyyy'
    ws.cell(row=r, column=1, value=f'=INDEX($A$73:$A$84,MONTH(I{r}))&"/"&RIGHT(YEAR(I{r}),2)').font = f()
    ws.cell(row=r, column=2, value=f'={compras_mes(f"$I{r}")}')
    # Contas fixas: no ano da planilha usa a coluna do mês; depois usa o valor previsto das contas ativas
    ws.cell(row=r, column=3, value=(
        f"=IF(YEAR(I{r})={ANO},INDEX($C$73:$C$84,MONTH(I{r})),"
        f"SUMIFS({CFR('D')},{CFR('E')},\"Sim\"))"))
    ws.cell(row=r, column=4, value=f'=B{r}+C{r}')
    for col in (2, 3, 4):
        ws.cell(row=r, column=col).number_format = BRL
        ws.cell(row=r, column=col).font = f()

# --- Tabela 6: contas a pagar (mês do painel = bloco 1, mês seguinte = bloco 2), linhas 100..179
ws['A98'] = 'Contas a pagar (apoio da lista do painel e dos alertas)'
ws['A98'].font = f(10, True)
heads = ['Conta', 'Vencimento', 'Valor', 'Paga?', 'Dias', 'Chave (ordem)', 'Tipo']
for j, h in enumerate(heads):
    ws.cell(row=99, column=1 + j, value=h).font = f(10, True)
PAY0 = 100
row = PAY0
for block in (0, 1):
    mref = REF if block == 0 else f'EDATE({REF},1)'
    # Contas fixas
    for i in range(CF1 - CF0 + 1):
        src = CF0 + i
        r = row
        ws.cell(row=r, column=1, value=f"=IF('Contas Fixas'!$A{src}=\"\",\"\",'Contas Fixas'!$A{src})")
        ws.cell(row=r, column=2, value=(
            f"=IF(OR(A{r}=\"\",'Contas Fixas'!$C{src}=\"\"),0,DATE(YEAR({mref}),MONTH({mref}),"
            f"MIN('Contas Fixas'!$C{src},DAY(EOMONTH({mref},0)))))"))
        ws.cell(row=r, column=3, value=(
            f"=IF(A{r}=\"\",0,IF(YEAR({mref})={ANO},INDEX('Contas Fixas'!$S{src}:$AD{src},MONTH({mref})),"
            f"IF('Contas Fixas'!$E{src}=\"Sim\",'Contas Fixas'!$D{src},0)))"))
        ws.cell(row=r, column=4, value=(
            f"=IF(A{r}=\"\",\"\",IF(YEAR({mref})<>{ANO},\"Não\",IF(INDEX('Contas Fixas'!$G{src}:$R{src},MONTH({mref}))<>\"\",\"Sim\",\"Não\")))"))
        ws.cell(row=r, column=7, value='Conta fixa')
        row += 1
    # Faturas de cartão
    for i in range(10):
        src = 8 + i
        r = row
        ws.cell(row=r, column=1, value=f"=IF('Configurações'!$F{src}=\"\",\"\",\"Fatura \"&'Configurações'!$F{src})")
        ws.cell(row=r, column=2, value=(
            f"=IF(OR(A{r}=\"\",'Configurações'!$I{src}=\"\"),0,DATE(YEAR({mref}),MONTH({mref}),"
            f"MIN('Configurações'!$I{src},DAY(EOMONTH({mref},0)))))"))
        ws.cell(row=r, column=3, value=(
            f"=IF(A{r}=\"\",0,{compras_mes(mref, f'*({LR(chr(68))}=' + chr(39) + 'Configurações' + chr(39) + f'!$F{src})')})"))
        ws.cell(row=r, column=4, value=(
            f"=IF(A{r}=\"\",\"\",IF(YEAR({mref})<>{ANO},\"Não\",IF(INDEX('Faturas'!$C{24+i}:$N{24+i},MONTH({mref}))<>\"\",\"Sim\",\"Não\")))"))
        ws.cell(row=r, column=7, value='Fatura')
        row += 1
    r = row
    hcol = 'S' if block == 0 else 'T'
    ws.cell(row=r, column=1, value='Boletos e carnês')
    ws.cell(row=r, column=3, value=f'={compras_mes(mref, f"*({LR(chr(68))}=\"Boleto\")")}')
    ws.cell(row=r, column=2, value=f'=IF(C{r}=0,0,IFERROR(_xlfn.AGGREGATE(15,6,{LR(hcol)}/(({LR("D")}="Boleto")*({LR(hcol)}>0)),1),0))')
    ws.cell(row=r, column=4, value=(
        f"=IF(YEAR({mref})<>{ANO},\"Não\",IF(INDEX('Faturas'!$C$34:$N$34,MONTH({mref}))<>\"\",\"Sim\",\"Não\"))"))
    ws.cell(row=r, column=7, value='Boleto')
    row += 1
PAY1 = row - 1
BLOCK = (PAY1 - PAY0 + 1) // 2
for r in range(PAY0, PAY1 + 1):
    ws.cell(row=r, column=2).number_format = 'dd/mm/yyyy;;'
    ws.cell(row=r, column=3).number_format = BRL
    ws.cell(row=r, column=5, value=f'=IF(B{r}=0,"",B{r}-{HOJE})')
    # chave para ordenar por data (só itens com valor), bloco 1 apenas
    if r < PAY0 + BLOCK:
        ws.cell(row=r, column=6, value=f'=IF(AND(A{r}<>"",C{r}>0,B{r}>0),B{r}+ROW()/100000,"")')
    for col in range(1, 8):
        ws.cell(row=r, column=col).font = f(9)

# =====================================================================
# Lançamentos
# =====================================================================
ws = ws_lanc
title(ws, 'Lançamentos (compras)', 'Uma linha por compra. Preencha só as colunas amarelas; as cinzas são calculadas. Parcelado no cartão? O valor é dividido e cada parcela vai para a fatura certa.')
heads = ['Data da compra', 'Descrição', 'Categoria', 'Forma de pagamento', 'Valor total', 'Nº de parcelas', 'Quem comprou', 'Casa ou pessoal',
         'Valor da parcela', '1ª parcela vence', 'Última parcela', 'Mês da 1ª', 'Mês da última', 'Situação no mês do painel', 'Falta pagar']
header(ws, 5, 1, heads, [13, 30, 16, 18, 13, 10, 14, 12, 13, 13, 13, 10, 10, 20, 13])
for col in 'PQRST':
    ws.column_dimensions[col].hidden = True
ws['P5'] = 'fech'
ws['Q5'] = 'venc'
ws['R5'] = 'desloc'
ws['A4'] = 'Exemplo de preenchimento na primeira linha. Apague as linhas de exemplo antes de usar (selecione as células amarelas e tecle Delete).' if not VAZIA else 'Preencha a partir da linha 6. Ex.: 15/01/2026 | Farmácia | Saúde | Pix | 85,90 | 1 | Ana | Casa'
ws['A4'].font = f(9, italic=True, color=GRAY_TXT)
for r in range(L0, L1 + 1):
    ws[f'I{r}'] = f'=IF(OR(A{r}="",E{r}=""),0,ROUND(E{r}/MAX(1,F{r}),2))'
    ws[f'P{r}'] = f'=IFERROR(INDEX({CARD_CLOSE},MATCH(D{r},{CARD_NAMES},0)),"")'
    ws[f'Q{r}'] = f'=IFERROR(INDEX({CARD_DUE},MATCH(D{r},{CARD_NAMES},0)),"")'
    ws[f'R{r}'] = (f'=IF(OR(P{r}="",Q{r}="",A{r}=""),0,IF(DAY(A{r})>=MIN(P{r},DAY(EOMONTH(A{r},0))),1,0)+IF(Q{r}<=P{r},1,0))')
    ws[f'J{r}'] = (f'=IF(I{r}=0,0,IF(OR(P{r}="",Q{r}=""),A{r},DATE(YEAR(A{r}),MONTH(A{r})+R{r},'
                   f'MIN(Q{r},DAY(EOMONTH(DATE(YEAR(A{r}),MONTH(A{r})+R{r},1),0))))))')
    ws[f'K{r}'] = f'=IF(J{r}=0,0,EDATE(J{r},MAX(1,F{r})-1))'
    ws[f'L{r}'] = f'=IF(J{r}=0,0,DATE(YEAR(J{r}),MONTH(J{r}),1))'
    ws[f'M{r}'] = f'=IF(L{r}=0,0,EDATE(L{r},MAX(1,F{r})-1))'
    ws[f'N{r}'] = (f'=IF(L{r}=0,"",IF(MAX(1,F{r})=1,IF({REF}=L{r},"Neste mês",IF({REF}<L{r},"Mês que vem","Paga")),'
                   f'IF({REF}<L{r},"Começa "&MONTH(L{r})&"/"&YEAR(L{r}),IF({REF}>M{r},"Quitada",'
                   f'"Parcela "&((YEAR({REF})-YEAR(L{r}))*12+MONTH({REF})-MONTH(L{r})+1)&" de "&MAX(1,F{r})))))')
    for col, mm in (('S', REF), ('T', f'EDATE({REF},1)')):
        ws[f'{col}{r}'] = (f'=IF(OR(L{r}=0,L{r}>{mm},M{r}<{mm}),0,DATE(YEAR({mm}),MONTH({mm}),MIN(DAY(J{r}),DAY(EOMONTH({mm},0)))))')
    ws[f'O{r}'] = (f'=IF(L{r}=0,0,I{r}*MAX(0,MIN(MAX(1,F{r}),(YEAR(M{r})-YEAR({REF}))*12+MONTH(M{r})-MONTH({REF})+1)))')
style_range(ws, f'A{L0}:A{L1}', 'input', 'dd/mm/yyyy', 'center')
style_range(ws, f'B{L0}:D{L1}', 'input')
style_range(ws, f'E{L0}:E{L1}', 'input', BRL)
style_range(ws, f'F{L0}:F{L1}', 'input', '0', 'center')
style_range(ws, f'G{L0}:H{L1}', 'input')
style_range(ws, f'I{L0}:I{L1}', 'calc', BRL)
style_range(ws, f'J{L0}:K{L1}', 'calc', DATE, 'center')
style_range(ws, f'L{L0}:M{L1}', 'calc', MONTHFMT, 'center')
style_range(ws, f'N{L0}:N{L1}', 'calc')
style_range(ws, f'O{L0}:O{L1}', 'calc', BRL)
ws.freeze_panes = f'C{L0}'
for rng, src in ((f'C{L0}:C{L1}', CATS), (f'D{L0}:D{L1}', FORMAS), (f'G{L0}:G{L1}', PESSOAS), (f'H{L0}:H{L1}', "'Cálculos'!$H$10:$H$11")):
    dv = DataValidation(type='list', formula1=src, allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(rng)
dv = DataValidation(type='whole', operator='between', formula1='1', formula2='48', allow_blank=True,
                    showErrorMessage=True, errorTitle='Parcelas', error='Use de 1 a 48 parcelas (vazio = à vista).')
ws.add_data_validation(dv)
dv.add(f'F{L0}:F{L1}')
dv = DataValidation(type='date', operator='greaterThan', formula1='36526', allow_blank=True,
                    showErrorMessage=True, errorTitle='Data', error='Digite uma data, ex.: 15/01/2026')
ws.add_data_validation(dv)
dv.add(f'A{L0}:A{L1}')
ws.auto_filter.ref = f'A5:O{L1}'

if not VAZIA:
    D = dt.date
    exemplos = [
        (D(2026, 9, 12), 'Geladeira nova', 'Casa', 'Cartão Roxo', 3600, 12, 'Ana', 'Casa'),
        (D(2026, 10, 3), 'Supermercado do mês', 'Supermercado', 'Cartão Azul', 1150.40, 1, 'Bruno', 'Casa'),
        (D(2026, 10, 18), 'Tênis das crianças', 'Filhos', 'Cartão Roxo', 480, 3, 'Ana', 'Casa'),
        (D(2026, 11, 2), 'Supermercado do mês', 'Supermercado', 'Cartão Azul', 1238.75, 1, 'Bruno', 'Casa'),
        (D(2026, 11, 9), 'Farmácia', 'Saúde', 'Pix', 96.30, 1, 'Ana', 'Casa'),
        (D(2026, 11, 20), 'Material escolar', 'Escola e cursos', 'Cartão Loja', 720, 4, 'Ana', 'Casa'),
        (D(2026, 11, 28), 'Jantar de aniversário', 'Lazer', 'Cartão Azul', 310, 1, 'Bruno', 'Casa'),
        (D(2026, 12, 1), 'Supermercado do mês', 'Supermercado', 'Cartão Azul', 1312.60, 1, 'Bruno', 'Casa'),
        (D(2026, 12, 4), 'Feira', 'Alimentação', 'Dinheiro', 140, 1, 'Ana', 'Casa'),
        (D(2026, 12, 6), 'Corte de cabelo', 'Pessoal', 'Pix', 60, 1, 'Bruno', 'Pessoal'),
        (D(2026, 12, 8), 'Presentes de Natal', 'Outros', 'Cartão Roxo', 900, 3, 'Ana', 'Casa'),
        (D(2026, 12, 10), 'Ração e banho', 'Pets', 'Débito', 185, 1, 'Ana', 'Casa'),
        (D(2026, 12, 12), 'Combustível', 'Transporte', 'Cartão Azul', 250, 1, 'Bruno', 'Casa'),
        (D(2026, 12, 14), 'Vestido', 'Roupas', 'Cartão Loja', 260, 2, 'Ana', 'Pessoal'),
        (D(2026, 12, 15), 'Curso de inglês (matrícula)', 'Escola e cursos', 'Boleto', 450, 3, 'Ana', 'Casa'),
    ]
    for i, row in enumerate(exemplos):
        for j, v in enumerate(row):
            ws.cell(row=L0 + i, column=1 + j, value=v)

# =====================================================================
# Contas Fixas
# =====================================================================
ws = ws_cf
title(ws, 'Contas fixas', 'Contas que se repetem todo mês. Preencha o valor previsto; quando pagar, digite o valor pago na coluna do mês (célula preenchida = paga).')
header(ws, 5, 1, ['Conta', 'Categoria', 'Dia do vencimento', 'Valor previsto', 'Ativa?', 'Começa em (opcional)'], [26, 16, 11, 13, 8, 13])
ws['G4'] = 'Valor pago em cada mês (deixe vazio enquanto não pagar)'
ws['G4'].font = f(10, True, TEAL)
header(ws, 5, 7, [m[:3] for m in MESES])
for col in range(7, 19):
    ws.column_dimensions[ws.cell(row=1, column=col).column_letter].width = 10
ws['S4'] = 'Valor que conta em cada mês (calculado)'
ws['S4'].font = f(10, True, GRAY_TXT)
header(ws, 5, 19, [m[:3] for m in MESES] + ['Mês do painel'])
for col in range(19, 32):
    ws.column_dimensions[ws.cell(row=1, column=col).column_letter].width = 10
for r in range(CF0, CF1 + 1):
    for i, col in enumerate(CF_MONTH_COLS):
        paid = ws.cell(row=r, column=7 + i).coordinate
        ws[f'{col}{r}'] = (f'=IF(OR(A{r}="",E{r}<>"Sim"),IF({paid}<>"",{paid},0),'
                           f'IF(AND(F{r}<>"",F{r}>DATE({ANO},{i+1},1)),IF({paid}<>"",{paid},0),IF({paid}<>"",{paid},D{r})))')
    ws[f'AE{r}'] = (f'=IF(YEAR({REF})={ANO},INDEX(S{r}:AD{r},MONTH({REF})),IF(AND(A{r}<>"",E{r}="Sim"),D{r},0))')
style_range(ws, f'A{CF0}:B{CF1}', 'input')
style_range(ws, f'C{CF0}:C{CF1}', 'input', '0', 'center')
style_range(ws, f'D{CF0}:D{CF1}', 'input', BRL)
style_range(ws, f'E{CF0}:E{CF1}', 'input', None, 'center')
style_range(ws, f'F{CF0}:F{CF1}', 'input', 'mm/yyyy', 'center')
style_range(ws, f'G{CF0}:R{CF1}', 'input', BRL0)
style_range(ws, f'S{CF0}:AE{CF1}', 'calc', BRL0)
ws.freeze_panes = f'B{CF0}'
for rng, src in ((f'B{CF0}:B{CF1}', CATS), (f'E{CF0}:E{CF1}', "'Cálculos'!$G$10:$G$11")):
    dv = DataValidation(type='list', formula1=src, allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(rng)
dv = DataValidation(type='whole', operator='between', formula1='1', formula2='31', allow_blank=True)
ws.add_data_validation(dv)
dv.add(f'C{CF0}:C{CF1}')
# mês pago fica verde
ws.conditional_formatting.add(f'G{CF0}:R{CF1}', FormulaRule(formula=[f'G{CF0}<>""'], fill=fill('DCFCE7'), font=Font(name=FONT, color='14532D', bold=True)))

if not VAZIA:
    fixas = [
        ('Aluguel / financiamento', 'Casa', 5, 1800), ('Energia', 'Contas da casa', 16, 260), ('Água', 'Contas da casa', 20, 95),
        ('Internet e celular', 'Contas da casa', 12, 180), ('Escola', 'Escola e cursos', 10, 950), ('Plano de saúde', 'Saúde', 8, 620),
        ('Academia', 'Pessoal', 15, 110), ('Babá / diarista', 'Filhos', 30, 900), ('Reforço escolar', 'Escola e cursos', 10, 250),
        ('Combustível', 'Transporte', 28, 400),
    ]
    # meses já pagos do exemplo (janeiro a novembro pagos; dezembro parcialmente)
    for i, (n, c, d, v) in enumerate(fixas):
        r = CF0 + i
        ws[f'A{r}'], ws[f'B{r}'], ws[f'C{r}'], ws[f'D{r}'], ws[f'E{r}'] = n, c, d, v, 'Sim'
        for m in range(11):
            ajuste = {1: [1.0, 1.08, 0.95, 1.02, 0.97, 1.1, 1.12, 1.05, 0.98, 1.0, 1.06], 2: [1, 1.1, 0.9, 1, 1.05, 1, 0.95, 1.02, 1, 1.08, 1]}.get(i, [1] * 11)
            ws.cell(row=r, column=7 + m, value=round(v * ajuste[m], 2))
        if d < 12:
            ws.cell(row=r, column=18, value=v)  # dezembro: as que vencem até dia 11 já foram pagas

# =====================================================================
# Faturas
# =====================================================================
ws = ws_fat
title(ws, 'Faturas dos cartões', 'Valor de cada fatura mês a mês (calculado pelas compras). Quando pagar, marque "Sim" na tabela de baixo.')
ws['A4'] = '=\"Ano: \"&' + ANO
ws['A4'].font = f(11, True)
header(ws, 6, 1, ['Cartão', 'Vence dia'] + [m[:3] for m in MESES] + ['Limite', 'Parcelas em aberto*', 'Limite disponível'],
       [20, 9] + [11] * 12 + [13, 15, 15])
for i in range(10):
    r = 7 + i
    src = 8 + i
    ws[f'A{r}'] = f"=IF('Configurações'!F{src}=\"\",\"\",'Configurações'!F{src})"
    ws[f'B{r}'] = f"=IF('Configurações'!I{src}=\"\",\"\",'Configurações'!I{src})"
    for m in range(12):
        c = ws.cell(row=r, column=3 + m)
        c.value = f'=IF($A{r}="",0,{compras_mes(f"DATE({ANO},{m+1},1)", f"*({LR(chr(68))}=$A{r})")})'
    ws[f'O{r}'] = f"=IF('Configurações'!J{src}=\"\",0,'Configurações'!J{src})"
    ws[f'P{r}'] = f'=IF($A{r}="",0,SUMPRODUCT(({LR("D")}=$A{r})*{LR("O")}))'
    ws[f'Q{r}'] = f'=IF(O{r}=0,0,O{r}-P{r})'
ws['A17'] = 'Boletos e carnês'
for m in range(12):
    ws.cell(row=17, column=3 + m, value=f'={compras_mes(f"DATE({ANO},{m+1},1)", f"*({LR(chr(68))}=\"Boleto\")")}')
style_range(ws, 'A7:B17', 'calc', None)
style_range(ws, 'C7:Q17', 'calc', BRL0)
ws['A18'] = '* Parcelas a partir do mês escolhido no Painel (inclusive). O limite disponível considera que as faturas anteriores já foram pagas.'
ws['A18'].font = f(9, italic=True, color=GRAY_TXT)
ws['A21'] = 'Fatura paga? (marque Sim quando pagar)'
ws['A21'].font = f(12, True, TEAL)
header(ws, 23, 1, ['Cartão', ''] + [m[:3] for m in MESES])
for i in range(11):
    r = 24 + i
    ws[f'A{r}'] = f'=A{7+i}'
style_range(ws, 'A24:B34', 'calc')
style_range(ws, 'C24:N34', 'input', None, 'center')
dv = DataValidation(type='list', formula1="'Cálculos'!$G$10:$G$11", allow_blank=True)
ws.add_data_validation(dv)
dv.add('C24:N34')
ws.conditional_formatting.add('C24:N34', CellIsRule(operator='equal', formula=['"Sim"'], fill=fill('DCFCE7'), font=Font(name=FONT, color='14532D', bold=True)))
ws.conditional_formatting.add('C7:N17', FormulaRule(formula=['C24="Sim"'], fill=fill('DCFCE7')))
ws.freeze_panes = 'C7'
if not VAZIA:
    for i in range(3):
        for m in range(12 if i < 2 else 11):  # dezembro: Roxo e Azul já pagos, Loja vence dia 25
            ws.cell(row=24 + i, column=3 + m, value='Sim')

# =====================================================================
# Mercado
# =====================================================================
ws = ws_merc
title(ws, 'Lista do mercado', 'Monte a lista, estime os preços e marque ✓ no que já foi para o carrinho.')
header(ws, 5, 1, ['Item', 'Quantidade', 'Preço estimado (un.)', 'No carrinho?', 'Subtotal'], [30, 12, 16, 13, 14])
for r in range(6, 106):
    ws[f'E{r}'] = f'=IF(A{r}="",0,IF(B{r}="",1,B{r})*C{r})'
style_range(ws, 'A6:A105', 'input')
style_range(ws, 'B6:B105', 'input', '0', 'center')
style_range(ws, 'C6:C105', 'input', BRL)
style_range(ws, 'D6:D105', 'input', None, 'center')
style_range(ws, 'E6:E105', 'calc', BRL)
dv = DataValidation(type='list', formula1='"✓"', allow_blank=True)
ws.add_data_validation(dv)
dv.add('D6:D105')
ws.conditional_formatting.add('A6:E105', FormulaRule(formula=['$D6="✓"'], font=Font(name=FONT, color='94A3B8', strike=True)))
ws['G5'] = 'Resumo'
ws['G5'].font = f(12, True, TEAL)
resumo = [
    ('Total estimado da lista', '=SUM(E6:E105)'),
    ('Já no carrinho', '=SUMIF(D6:D105,"✓",E6:E105)'),
    ('Falta pegar', '=H6-H7'),
    ('Supermercado no mês do painel', f"=SUMIFS('Cálculos'!B27:B41,'Cálculos'!A27:A41,\"Supermercado\")"),
]
for i, (lab, form) in enumerate(resumo):
    ws.cell(row=6 + i, column=7, value=lab).font = f()
    c = ws.cell(row=6 + i, column=8, value=form)
    c.number_format = BRL
    c.font = f(11, True)
ws.column_dimensions['F'].width = 3
ws.column_dimensions['G'].width = 30
ws.column_dimensions['H'].width = 16
if not VAZIA:
    itens = [('Arroz 5kg', 1, 27.9, '✓'), ('Feijão 1kg', 2, 8.49, '✓'), ('Café 500g', 1, 19.9, ''), ('Leite 1L', 12, 4.79, '✓'),
             ('Ovos (dúzia)', 2, 13.5, ''), ('Frango 1kg', 2, 16.9, ''), ('Banana (kg)', 1, 6.99, ''), ('Detergente', 3, 2.79, '')]
    for i, row in enumerate(itens):
        for j, v in enumerate(row):
            ws.cell(row=6 + i, column=1 + j, value=v if v != '' else None)

# =====================================================================
# Painel (dashboard)
# =====================================================================
ws = ws_painel
ws.sheet_view.showGridLines = False
ws.sheet_properties.tabColor = TEAL
for col, w in zip('ABCDEFGHIJKLMNOPQRSTU', [2, 16, 16, 2, 16, 16, 2, 16, 16, 2, 16, 16, 2, 4, 30, 13, 13, 12, 13, 2]):
    ws.column_dimensions[col].width = w
ws['B1'] = 'Casa em Dia'
ws['B1'].font = f(22, True, TEAL)
ws['E1'] = 'Controle financeiro familiar'
ws['E1'].font = f(12, False, GRAY_TXT)
ws['E1'].alignment = Alignment(vertical='bottom')
ws.row_dimensions[1].height = 34
ws['B4'] = 'Mês:'
ws['B4'].font = f(12, True)
ws['B4'].alignment = Alignment(horizontal='right', vertical='center')
ws['C4'] = 'Dezembro'
ws['C4'].font = f(13, True, TEAL)
ws['C4'].fill = fill(INPUT)
ws['C4'].border = BORDER
ws['C4'].alignment = Alignment(horizontal='center', vertical='center')
ws['C4'].comment = Comment('Escolha o mês na setinha. O ano fica em Configurações.', 'Casa em Dia')
ws.merge_cells('C4:C4')
ws['E4'] = '=" de "&' + ANO + '&"  ·  hoje: "&TEXT(TODAY(),"dd/mm/yyyy")'
ws['E4'] = f'="de "&{ANO}'
ws['E4'].font = f(13, True)
ws['E4'].alignment = Alignment(vertical='center')
ws.row_dimensions[4].height = 26
dv = DataValidation(type='list', formula1="'Cálculos'!$E$10:$E$21", allow_blank=False)
ws.add_data_validation(dv)
dv.add('C4')

# Cartões de números (KPIs)
def tile(col, label, formula, color='15181D', note=None):
    c1 = f'{col}6'
    c2 = f'{col}7'
    col2 = chr(ord(col) + 1)
    ws.merge_cells(f'{col}6:{col2}6')
    ws.merge_cells(f'{col}7:{col2}8')
    ws[c1] = label
    ws[c1].font = f(9, True, GRAY_TXT)
    ws[c1].alignment = Alignment(horizontal='left', vertical='bottom', indent=1)
    ws[c2] = formula
    ws[c2].font = f(17, True, color)
    ws[c2].number_format = BRL
    ws[c2].alignment = Alignment(horizontal='left', vertical='center', indent=1)
    for r in (6, 7, 8):
        for cc in (col, col2):
            ws[f'{cc}{r}'].fill = fill('F8FAFC')
    top = Side(style='medium', color=TEAL)
    for cc in (col, col2):
        ws[f'{cc}6'].border = Border(top=top)
    if note:
        ws[f'{col}9'] = note
        ws[f'{col}9'].font = f(8, italic=True, color=GRAY_TXT)

PAYR = lambda col: f"'Cálculos'!${col}${PAY0}:${col}${PAY1}"
PAYB1 = lambda col: f"'Cálculos'!${col}${PAY0}:${col}${PAY0 + BLOCK - 1}"
tile('B', 'PREVISTO NO MÊS', f"='Cálculos'!B43")
tile('E', 'JÁ PAGO', f"=SUMIFS({PAYB1('C')},{PAYB1('D')},\"Sim\")+SUMPRODUCT(({LR('D')}='Cálculos'!$A$20)+({LR('D')}='Cálculos'!$A$21)+({LR('D')}='Cálculos'!$A$22),({LR('J')}>={REF})*({LR('J')}<={REF_END})*{LR('I')})", '16A34A',
     'contas e faturas pagas + Pix/dinheiro/débito')
tile('H', 'FALTA PAGAR NO MÊS', '=MAX(0,C7-F7)', 'EA580C')
tile('K', 'VENCE NOS PRÓXIMOS 15 DIAS', (f"=SUMPRODUCT(({PAYR('D')}=\"Não\")*({PAYR('B')}>={REF})*({PAYR('B')}<={HOJE}+15)*{PAYR('C')})"), 'DC2626',
     'inclui o que já venceu e não foi pago')
# Ajusta referências dos tiles (valor está mesclado a partir da coluna do tile)
ws['H7'] = '=MAX(0,B7-E7)'

# Lista de contas do mês, ordenada por vencimento
ws['O4'] = 'Contas do mês (por vencimento)'
ws['O4'].font = f(13, True, TEAL)
header(ws, 5, 15, ['Conta', 'Vencimento', 'Valor', 'Situação', 'Dias'])
NLIST = 22
for k in range(NLIST):
    r = 6 + k
    idx = f"IFERROR(MATCH(SMALL({PAYB1('F')},{k+1}),{PAYB1('F')},0),0)"
    ws[f'T{r}'] = f'={idx}'  # posição (coluna auxiliar oculta)
    ws[f'O{r}'] = f"=IF($T{r}=0,\"\",INDEX({PAYB1('A')},$T{r}))"
    ws[f'P{r}'] = f"=IF($T{r}=0,\"\",INDEX({PAYB1('B')},$T{r}))"
    ws[f'Q{r}'] = f"=IF($T{r}=0,\"\",INDEX({PAYB1('C')},$T{r}))"
    ws[f'R{r}'] = (f"=IF($T{r}=0,\"\",IF(INDEX({PAYB1('D')},$T{r})=\"Sim\",\"Paga\",IF(P{r}<{HOJE},\"Vencida\","
                   f"IF(P{r}-{HOJE}<=3,\"Urgente\",IF(P{r}-{HOJE}<=15,\"Em breve\",\"No prazo\")))))")
    ws[f'S{r}'] = (f"=IF(OR($T{r}=0,R{r}=\"Paga\"),\"\",IF(P{r}=Cálculos!$C$6,\"hoje\",IF(P{r}<{HOJE},\"há \"&({HOJE}-P{r})&\" d\",\"em \"&(P{r}-{HOJE})&\" d\")))")
    ws[f'S{r}'] = (f"=IF(OR($T{r}=0,R{r}=\"Paga\"),\"\",IF(P{r}={HOJE},\"hoje\",IF(P{r}<{HOJE},\"há \"&({HOJE}-P{r})&\" d\",\"em \"&(P{r}-{HOJE})&\" d\")))")
    for col in 'OPQRS':
        c = ws[f'{col}{r}']
        c.font = f(10)
        c.border = Border(bottom=thin)
    ws[f'P{r}'].number_format = 'dd/mm/yyyy'
    ws[f'P{r}'].alignment = Alignment(horizontal='center')
    ws[f'Q{r}'].number_format = BRL
    ws[f'R{r}'].alignment = Alignment(horizontal='center')
    ws[f'S{r}'].alignment = Alignment(horizontal='center')
ws.column_dimensions['T'].hidden = True
LIST = f'O6:S{6 + NLIST - 1}'
for status, bg, fg in (('Paga', 'DCFCE7', '14532D'), ('Vencida', 'FEE2E2', '7F1D1D'), ('Urgente', 'FFEDD5', '7C2D12'), ('Em breve', 'FEF9C3', '713F12')):
    ws.conditional_formatting.add(LIST, FormulaRule(formula=[f'$R6="{status}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=(status != 'Paga'))))
ws[f'O{6 + NLIST}'] = 'Cores: amarelo = vence em até 15 dias · laranja = até 3 dias · vermelho = vencida · verde = paga'
ws[f'O{6 + NLIST}'].font = f(8, italic=True, color=GRAY_TXT)
ws[f'O{7 + NLIST}'] = 'Para marcar como paga: conta fixa → digite o valor pago na aba Contas Fixas; fatura ou boleto → "Sim" na aba Faturas.'
ws[f'O{7 + NLIST}'].font = f(8, italic=True, color=GRAY_TXT)


def style_chart(ch, t):
    ch.title = t
    ch.roundedCorners = False
    ch.style = 10
    if ch.legend is not None:
        ch.legend.overlay = False
    try:
        ch.x_axis.delete = False
        ch.y_axis.delete = False
    except AttributeError:
        pass


CALC_WS = ws_calc
# Gráfico 1: por categoria (barras horizontais)
ch = BarChart()
ch.type = 'bar'
style_chart(ch, 'Gastos por categoria no mês')
ch.add_data(Reference(CALC_WS, min_col=2, min_row=26, max_row=42), titles_from_data=True)
ch.set_categories(Reference(CALC_WS, min_col=1, min_row=27, max_row=42))
ch.legend = None
ch.y_axis.numFmt = '"R$" #,##0'
ch.y_axis.majorGridlines = None
ch.x_axis.scaling.orientation = 'maxMin'
ch.series[0].graphicalProperties.solidFill = '257DE0'
ch.series[0].graphicalProperties.line.noFill = True
ch.gapWidth = 40
ch.height, ch.width = 9.5, 12.5
ws.add_chart(ch, 'B11')

# Gráfico 2: por pessoa (pizza)
ch = PieChart()
style_chart(ch, 'Quem gastou no mês')
ch.add_data(Reference(CALC_WS, min_col=2, min_row=46, max_row=51), titles_from_data=True)
ch.set_categories(Reference(CALC_WS, min_col=1, min_row=47, max_row=51))
ch.dataLabels = DataLabelList()
ch.dataLabels.showPercent = True
ch.dataLabels.showVal = False
ch.dataLabels.showCatName = False
ch.dataLabels.showSerName = False
ch.dataLabels.showLeaderLines = False
from openpyxl.chart.series import DataPoint
for idx, col in enumerate(['257DE0', 'F47230', '00B894', 'F2A600', '94A3B8']):
    pt = DataPoint(idx=idx)
    pt.graphicalProperties.solidFill = col
    pt.graphicalProperties.line.solidFill = 'FFFFFF'
    ch.series[0].dPt.append(pt)
ch.height, ch.width = 9.5, 11.5
ch.legend.position = 'r'
ws.add_chart(ch, 'H11')

# Gráfico 3: evolução no ano
ch = BarChart()
style_chart(ch, 'Gastos mês a mês no ano')
ch.grouping = 'stacked'
ch.overlap = 100
ch.add_data(Reference(CALC_WS, min_col=2, max_col=3, min_row=72, max_row=84), titles_from_data=True)
ch.set_categories(Reference(CALC_WS, min_col=1, min_row=73, max_row=84))
ch.y_axis.numFmt = '"R$" #,##0'
ch.series[0].graphicalProperties.solidFill = '257DE0'
ch.series[1].graphicalProperties.solidFill = 'F47230'
for s in ch.series:
    s.graphicalProperties.line.noFill = True
ch.legend.position = 'b'
ch.gapWidth = 50
ch.height, ch.width = 9, 12.5
ws.add_chart(ch, 'B31')

# Gráfico 4: previsão próximos meses
ch = BarChart()
style_chart(ch, 'Previsão: próximos 6 meses')
ch.grouping = 'stacked'
ch.overlap = 100
ch.add_data(Reference(CALC_WS, min_col=2, max_col=3, min_row=88, max_row=94), titles_from_data=True)
ch.set_categories(Reference(CALC_WS, min_col=1, min_row=89, max_row=94))
ch.y_axis.numFmt = '"R$" #,##0'
ch.series[0].graphicalProperties.solidFill = '257DE0'
ch.series[1].graphicalProperties.solidFill = 'F47230'
for s in ch.series:
    s.graphicalProperties.line.noFill = True
ch.legend.position = 'b'
ch.gapWidth = 50
ch.height, ch.width = 9, 11.5
ws.add_chart(ch, 'H31')

# Gráfico 5: por forma de pagamento
ch = BarChart()
ch.type = 'bar'
style_chart(ch, 'Por cartão e forma de pagamento')
ch.add_data(Reference(CALC_WS, min_col=2, min_row=54, max_row=69), titles_from_data=True)
ch.set_categories(Reference(CALC_WS, min_col=1, min_row=55, max_row=69))
ch.legend = None
ch.y_axis.numFmt = '"R$" #,##0'
ch.y_axis.majorGridlines = None
ch.x_axis.scaling.orientation = 'maxMin'
ch.series[0].graphicalProperties.solidFill = '257DE0'
ch.series[0].graphicalProperties.line.noFill = True
ch.gapWidth = 40
ch.height, ch.width = 9, 15
ws.add_chart(ch, 'O31')

# =====================================================================
# Início (capa e instruções)
# =====================================================================
ws = ws_inicio
ws.sheet_view.showGridLines = False
ws.column_dimensions['A'].width = 3
ws.column_dimensions['B'].width = 6
ws.column_dimensions['C'].width = 95
ws['B2'] = 'Casa em Dia'
ws['B2'].font = f(28, True, TEAL)
ws['B3'] = 'Planilha de controle financeiro familiar: contas, cartões, parcelas e mercado em um só lugar'
ws['B3'].font = f(12, False, GRAY_TXT)
ws.row_dimensions[2].height = 40
passos = [
    ('1', 'Configurações', 'Coloque o ano, os nomes de quem mora na casa, as categorias e seus cartões (dia do fechamento, dia do vencimento e limite).'),
    ('2', 'Contas Fixas', 'Liste as contas de todo mês (aluguel, energia, escola, plano de saúde…) com o dia e o valor previsto. Quando pagar, digite o valor pago na coluna do mês.'),
    ('3', 'Lançamentos', 'Anote cada compra: data, descrição, categoria, forma de pagamento, valor e nº de parcelas. A planilha calcula sozinha em qual fatura cai cada parcela.'),
    ('4', 'Faturas', 'Veja quanto vai vir em cada fatura, mês a mês, e o limite disponível. Quando pagar a fatura, marque "Sim".'),
    ('5', 'Painel', 'Escolha o mês e veja: total previsto, quanto já pagou, o que vence nos próximos 15 dias (com cores) e gráficos por categoria, pessoa e cartão, além da previsão dos próximos meses.'),
    ('6', 'Mercado', 'Monte a lista do supermercado com preços estimados e acompanhe o total enquanto compra.'),
]
ws['B5'] = 'Como usar em 6 passos'
ws['B5'].font = f(14, True)
for i, (n, aba, txt) in enumerate(passos):
    r = 6 + i
    ws[f'B{r}'] = n
    ws[f'B{r}'].font = f(14, True, 'FFFFFF')
    ws[f'B{r}'].fill = fill(TEAL)
    ws[f'B{r}'].alignment = Alignment(horizontal='center', vertical='center')
    ws[f'C{r}'] = f'{aba}: {txt}'
    ws[f'C{r}'].font = f(11)
    ws[f'C{r}'].alignment = Alignment(wrap_text=True, vertical='center', indent=1)
    ws.row_dimensions[r].height = 36
ws['B13'] = 'Legenda'
ws['B13'].font = f(14, True)
ws['B14'].fill = fill(INPUT)
ws['B14'].border = BORDER
ws['C14'] = 'Células amarelas: você preenche.'
ws['B15'].fill = fill(CALC)
ws['B15'].border = BORDER
ws['C15'] = 'Células cinzas: calculadas automaticamente. Não apague.'
for c in ('C14', 'C15'):
    ws[c].font = f(11)
    ws[c].alignment = Alignment(indent=1)
regras = [
    'Regra da fatura: compra feita ANTES do dia do fechamento entra na fatura do mês; no dia do fechamento ou depois, vai para a seguinte.',
    'Nos gráficos, compras no cartão contam no mês em que a fatura vence (quando o dinheiro sai da conta). Pix, dinheiro e débito contam na data da compra. Boleto parcelado: uma parcela por mês a partir da data informada.',
    'Valores parcelados são divididos igualmente (arredondados em centavos).',
    'Use uma planilha por ano: para o ano seguinte, faça uma cópia do arquivo, mude o ano em Configurações e limpe os meses pagos.',
    'Funciona no Excel (2010 ou mais novo) e no Google Planilhas. No celular, use o app do Excel ou do Google Planilhas.',
]
ws['B17'] = 'Bom saber'
ws['B17'].font = f(14, True)
for i, t in enumerate(regras):
    r = 18 + i
    ws[f'B{r}'] = '•'
    ws[f'B{r}'].alignment = Alignment(horizontal='center', vertical='top')
    ws[f'C{r}'] = t
    ws[f'C{r}'].font = f(10)
    ws[f'C{r}'].alignment = Alignment(wrap_text=True, vertical='top')
    ws.row_dimensions[r].height = 30
if not VAZIA:
    ws['B24'] = 'Esta versão vem com dados de EXEMPLO (família fictícia Ana e Bruno) para você ver tudo funcionando. Para começar a sua, use a versão "em branco" ou apague as células amarelas das abas.'
    ws['B24'].font = f(10, True, 'B45309')
    ws['B24'].alignment = Alignment(wrap_text=True)
    ws.merge_cells('B24:C25')

# Ordem das abas, aba ativa e impressão
for w in wb.worksheets:
    for row in w.iter_rows():
        for c in row:
            if c.font is None or c.font.name != FONT:
                c.font = Font(name=FONT, size=c.font.size if c.font and c.font.size else 10, bold=c.font.bold if c.font else False,
                              color=c.font.color if c.font else None, italic=c.font.italic if c.font else False)
    w.page_setup.orientation = 'landscape'
    w.page_setup.fitToWidth = 1
    w.sheet_properties.pageSetUpPr.fitToPage = True
    w.page_setup.fitToHeight = 0
wb.active = 0
wb.save(OUT)
print('ok', OUT, 'linhas a pagar', PAY0, PAY1, BLOCK)
