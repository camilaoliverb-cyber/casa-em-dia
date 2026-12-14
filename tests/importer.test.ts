import { describe, expect, it } from 'vitest';
import { monthFromSheetName, parseWorkbook, toISODate } from '../lib/importer';
import { buildMessage, decideAlerts } from '../lib/alerts';
import type { Payable } from '../lib/finance';

describe('importação da planilha', () => {
  it('descobre o mês pelo nome da aba', () => {
    expect(monthFromSheetName('Janeiro 2026')).toBe('2026-01');
    expect(monthFromSheetName('MARÇO-26')).toBe('2026-03');
    expect(monthFromSheetName('11/2025')).toBe('2025-11');
    expect(monthFromSheetName('Planilha1')).toBeNull();
  });
  it('entende vários formatos de data', () => {
    expect(toISODate(new Date(Date.UTC(2026, 0, 10)), null)).toBe('2026-01-10');
    expect(toISODate('05/02/2026', null)).toBe('2026-02-05');
    expect(toISODate(46032, null)).toBe('2026-01-10');
    expect(toISODate(15, '2026-03')).toBe('2026-03-15');
    expect(toISODate('31', '2026-04')).toBe('2026-04-30');
  });
  it('lê as abas com as colunas da Camila', () => {
    const r = parseWorkbook([
      { sheet: 'Janeiro 2026', data: [
        ['Controle de pagamentos'],
        ['Vencimento', 'O que será pago', 'Categoria', 'Valor (R$)', 'Data do pagamento', 'Status'],
        [new Date(Date.UTC(2026, 0, 10)), 'Energia', 'Contas', 250.5, new Date(Date.UTC(2026, 0, 9)), 'Pago'],
        ['15/01/2026', 'Babá', 'Filhos', 'R$ 1.200,00', null, 'Pendente'],
        ['20/01/2026', 'Água', 'Contas', '80,00', null, 'Pago'],
        [null, null, null, null, null, null],
        ['TOTAL', null, null, 1530.5, null, null],
        ['xx', 'Sem data', '', 10, null, ''],
      ] },
      { sheet: 'Resumo', data: [['algo']] },
    ]);
    expect(r.rows.map((x) => [x.due_date, x.description, x.amount, x.paid_at])).toEqual([
      ['2026-01-10', 'Energia', 250.5, '2026-01-09'],
      ['2026-01-15', 'Babá', 1200, null],
      ['2026-01-20', 'Água', 80, '2026-01-20'],
    ]);
    expect(r.problems.length).toBe(2);
  });
});

describe('alertas', () => {
  const P = (key: string, due: string, extra: Partial<Payable> = {}): Payable => ({ key, kind: 'bill', title: key, subtitle: '', due_date: due, amount: 100, paid: false, paid_at: null, ...extra });
  const today = '2026-12-14';
  it('avisa nos marcos 15, 7, 3 e no dia, uma vez só', () => {
    const list = [P('a', '2026-12-29'), P('b', '2026-12-21'), P('c', '2026-12-17'), P('d', '2026-12-14'), P('e', '2026-12-30'), P('f', '2026-12-20', { paid: true }), P('g', '2026-12-13')];
    const alerts = decideAlerts(list, today, new Set());
    expect(alerts.map((a) => [a.item_key, a.days_before])).toEqual([['a', 15], ['b', 7], ['c', 3], ['d', 0], ['g', -1]]);
    const sent = new Set(alerts.map((a) => `${a.item_key}|${a.due_date}|${a.days_before}`));
    expect(decideAlerts(list, today, sent)).toEqual([]); // nunca repete
    expect(decideAlerts(list, '2026-12-15', sent).map((a) => [a.item_key, a.days_before])).toEqual([['d', -1], ['e', 15]]); // d venceu sem pagar; e entra no marco de 15 dias
  });
  it('mensagem', () => {
    const m = buildMessage(decideAlerts([P('Energia', '2026-12-14', { amount: 250 })], today, new Set()), today);
    expect(m.title).toBe('⚠️ Energia vence HOJE');
    expect(m.body).toBe('R$ 250,00 · vencimento 14/12/2026');
  });
});
