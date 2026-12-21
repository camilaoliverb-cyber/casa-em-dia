import { describe, expect, it } from 'vitest';
import { buildInstallments, buildPayables, cardOverview, installmentPlans, monthSummary, splitAmount, statementFor, statusOf, upcoming } from '../lib/finance';
import { parseMoney } from '../lib/money';
import { relativeDays, fmtDate, makeDate } from '../lib/dates';
import type { Card, Purchase } from '../lib/types';

const card = (closing: number, due: number, extra: Partial<Card> = {}): Card => ({
  id: 'c1', name: 'Nubank', holder_user_id: null, closing_day: closing, due_day: due, credit_limit: 1000, color: '#000', archived: false, ...extra,
});

describe('fatura do cartão', () => {
  it('compra antes do fechamento cai na fatura do mês', () => {
    expect(statementFor('2026-12-02', 3, 10)).toEqual({ closingDate: '2026-12-03', dueDate: '2026-12-10' });
  });
  it('compra no dia do fechamento ou depois cai na fatura seguinte', () => {
    expect(statementFor('2026-12-03', 3, 10).dueDate).toBe('2027-01-10');
    expect(statementFor('2026-12-20', 3, 10).dueDate).toBe('2027-01-10');
  });
  it('vencimento no mês seguinte ao fechamento', () => {
    expect(statementFor('2026-12-10', 28, 5)).toEqual({ closingDate: '2026-12-28', dueDate: '2027-01-05' });
    expect(statementFor('2026-12-29', 28, 5)).toEqual({ closingDate: '2027-01-28', dueDate: '2027-02-05' });
  });
  it('dias que não existem no mês (31 em fevereiro)', () => {
    expect(statementFor('2027-02-27', 31, 8)).toEqual({ closingDate: '2027-02-28', dueDate: '2027-03-08' });
    expect(statementFor('2027-02-28', 31, 8).dueDate).toBe('2027-04-08');
    expect(makeDate(2027, 14, 31)).toBe('2028-02-29');
  });
});

describe('parcelas', () => {
  it('divide centavos sem perder nada', () => {
    expect(splitAmount(100, 3)).toEqual([33.34, 33.33, 33.33]);
  });
  it('gera parcelas nas faturas certas', () => {
    const p = buildInstallments({ amount: 300, count: 3, purchaseDate: '2026-12-20', method: 'card', card: card(3, 10) });
    expect(p.map((x) => x.due_date)).toEqual(['2027-01-10', '2027-02-10', '2027-03-10']);
    expect(p.every((x) => x.paid_at === null && x.card_id === 'c1')).toBe(true);
  });
  it('pix já entra como pago', () => {
    const p = buildInstallments({ amount: 50, count: 1, purchaseDate: '2026-12-14', method: 'pix' });
    expect(p).toEqual([{ number: 1, amount: 50, due_date: '2026-12-14', card_id: null, paid_at: '2026-12-14' }]);
  });
  it('cartão sem dias configurados dá erro', () => {
    expect(() => buildInstallments({ amount: 50, count: 1, purchaseDate: '2026-12-14', method: 'card', card: card(0, 0, { closing_day: null, due_day: null }) })).toThrow();
  });
});

describe('telas', () => {
  const c = card(3, 10);
  const purchases: Purchase[] = [
    { id: 'p1', description: 'TV', amount: 1000, purchase_date: '2026-11-20', category_id: null, method: 'card', card_id: 'c1', installments_count: 10, bought_by: null, scope: 'casa', notes: null, created_by: null, created_at: '' },
    { id: 'p2', description: 'Pão', amount: 20, purchase_date: '2026-12-01', category_id: null, method: 'pix', card_id: null, installments_count: 1, bought_by: null, scope: 'casa', notes: null, created_by: null, created_at: '' },
  ];
  const installments = [
    ...buildInstallments({ amount: 1000, count: 10, purchaseDate: '2026-11-20', method: 'card', card: c }).map((x, i) => ({ ...x, id: `i${i}`, purchase_id: 'p1' })),
    ...buildInstallments({ amount: 20, count: 1, purchaseDate: '2026-12-01', method: 'pix' }).map((x) => ({ ...x, id: 'ix', purchase_id: 'p2' })),
  ];
  const data = {
    cards: [c],
    purchases,
    installments,
    statementPayments: [{ id: 's', card_id: 'c1', due_date: '2026-12-10', paid_at: '2026-12-09', paid_by: null, amount: 100 }],
    bills: [{ id: 'b1', recurring_bill_id: 'r', description: 'Energia', category_id: null, due_date: '2026-12-16', amount: 250, paid_at: null, paid_by: null, skipped: false, created_by: null }],
  };
  const today = '2026-12-14';
  const payables = buildPayables(data);

  it('início mostra próximos 15 dias e total a pagar', () => {
    const { list, total } = upcoming(payables, today);
    expect(list.map((p) => p.title)).toEqual(['Fatura Nubank', 'Energia']); // fatura paga dia 10 (verde) + energia
    expect(total).toBe(250);
    expect(statusOf(list[1], today)).toBe('urgent');
    expect(statusOf({ paid: false, due_date: '2026-12-29' }, today)).toBe('soon');
    expect(statusOf({ paid: false, due_date: '2026-12-13' }, today)).toBe('overdue');
  });
  it('resumo do mês', () => {
    expect(monthSummary(payables, data, '2026-12')).toEqual({ previsto: 370, pago: 120, pendente: 250 });
  });
  it('cartão: fatura atual, futuras e limite', () => {
    const o = cardOverview(c, data, today);
    expect(o.current?.due_date).toBe('2027-01-10');
    expect(o.current?.amount).toBe(100);
    expect(o.future.length).toBe(8);
    expect(o.available).toBe(100); // 1000 - 900 em aberto
  });
  it('parcelamentos', () => {
    const [plan] = installmentPlans(data, today);
    expect(plan.current).toBe(2);
    expect(plan.remaining).toBe(900);
    expect(plan.endDate).toBe('2027-09-10');
  });
});

describe('formatos', () => {
  it('valores em reais', () => {
    expect(parseMoney('1.234,56')).toBe(1234.56);
    expect(parseMoney('12,5')).toBe(12.5);
    expect(parseMoney('R$ 30')).toBe(30);
    expect(parseMoney('1.500')).toBe(1500);
    expect(parseMoney('19.90')).toBe(19.9);
    expect(parseMoney('abc')).toBeNaN();
  });
  it('datas', () => {
    expect(fmtDate('2026-01-05')).toBe('05/01/2026');
    expect(relativeDays(0)).toBe('vence hoje');
    expect(relativeDays(-2)).toBe('venceu há 2 dias');
  });
});

describe('fatura escolhida', () => {
  it('usa o vencimento escolhido para a 1ª parcela e segue mês a mês', () => {
    const card = { id: 'c', closing_day: 1, due_day: 5 };
    const auto = buildInstallments({ amount: 300, count: 3, purchaseDate: '2026-12-18', method: 'card', card });
    expect(auto.map((i) => i.due_date)).toEqual(['2027-01-05', '2027-02-05', '2027-03-05']);
    const escolhida = buildInstallments({ amount: 300, count: 3, purchaseDate: '2026-12-18', method: 'card', card, firstDue: '2027-02-05' });
    expect(escolhida.map((i) => i.due_date)).toEqual(['2027-02-05', '2027-03-05', '2027-04-05']);
  });
});

describe('vencimento com meses informados', () => {
  it('fecha dia 5 e vence dia 15 do mês seguinte', () => {
    expect(statementFor('2026-12-03', 5, 15, 1)).toEqual({ closingDate: '2026-12-05', dueDate: '2027-01-15' });
    expect(statementFor('2026-12-03', 5, 15)).toEqual({ closingDate: '2026-12-05', dueDate: '2026-12-15' });
  });
});
