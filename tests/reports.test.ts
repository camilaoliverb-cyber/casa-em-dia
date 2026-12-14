import { describe, expect, it } from 'vitest';
import { buildInstallments } from '../lib/finance';
import { byCategory, byPerson, forecast, monthlyTotals, spendRows, toCSV } from '../lib/reports';
import type { Card, Purchase } from '../lib/types';

const card: Card = { id: 'c1', name: 'Nubank', holder_user_id: null, closing_day: 3, due_day: 10, credit_limit: null, color: '#000', archived: false };
const P = (id: string, extra: Partial<Purchase>): Purchase => ({ id, description: id, amount: 0, purchase_date: '2026-12-01', category_id: 'cat1', method: 'pix', card_id: null, installments_count: 1, bought_by: 'u1', scope: 'casa', notes: null, created_by: null, created_at: '', ...extra });
const purchases = [
  P('TV', { amount: 300, method: 'card', card_id: 'c1', installments_count: 3, purchase_date: '2026-11-20', bought_by: 'u2' }),
  P('Pão', { amount: 20, category_id: 'cat2' }),
];
const installments = [
  ...buildInstallments({ amount: 300, count: 3, purchaseDate: '2026-11-20', method: 'card', card }).map((x, i) => ({ ...x, id: `a${i}`, purchase_id: 'TV' })),
  ...buildInstallments({ amount: 20, count: 1, purchaseDate: '2026-12-01', method: 'pix' }).map((x) => ({ ...x, id: 'b', purchase_id: 'Pão' })),
];
const data = {
  cards: [card], purchases, installments, statementPayments: [],
  bills: [{ id: 'x', recurring_bill_id: 'r1', description: 'Energia', category_id: 'cat2', due_date: '2026-12-16', amount: 250, paid_at: '2026-12-15', paid_by: 'u1', skipped: false, created_by: null }],
};
const cats = [{ id: 'cat1', name: 'Casa', color: '#f00', sort: 1, archived: false }, { id: 'cat2', name: 'Contas', color: '#0f0', sort: 2, archived: false }];

describe('relatórios', () => {
  const rows = spendRows(data, '2026-12');
  it('mês conta parcelas pela fatura, pix e contas', () => {
    expect(rows.map((r) => [r.description, r.amount])).toEqual([['Pão', 20], ['TV', 100], ['Energia', 250]]);
  });
  it('agrupa por categoria e pessoa', () => {
    expect(byCategory(rows, cats).map((g) => [g.label, g.amount])).toEqual([['Contas', 270], ['Casa', 100]]);
    expect(byPerson(rows, (id) => (id === 'u1' ? 'Camila' : 'Italo')).map((g) => g.label)).toEqual(['Contas da casa', 'Italo', 'Camila']);
  });
  it('histórico e previsão', () => {
    expect(monthlyTotals(data, '2027-01', 3).map((m) => m.amount)).toEqual([0, 370, 100]);
    const f = forecast(data, [{ id: 'r1', name: 'Energia', category_id: null, due_day: 16, expected_amount: 200, active: true, start_month: '2026-12-01' }], '2027-01', 3);
    expect(f.map((m) => m.total)).toEqual([300, 300, 200]);
  });
  it('planilha CSV', () => {
    const csv = toCSV(rows, cats, () => 'Camila');
    expect(csv.split('\r\n')[2]).toBe('10/12/2026;TV;Casa;Nubank;1/3;Camila;Casa;100,00;;Pendente');
  });
});
