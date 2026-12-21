import { fmtDate, monthKey, monthStart, shiftMonth } from './dates';
import { sum } from './money';
import type { Data } from './finance';
import type { Category, RecurringBill } from './types';
import { METHOD_LABEL } from './types';

/**
 * Regra dos relatórios: cada gasto conta no mês em que é pago/vence.
 * Compras no cartão contam no mês de vencimento da fatura (é quando o dinheiro sai).
 */
export type SpendRow = {
  date: string;
  description: string;
  category_id: string | null;
  card_id: string | null;
  payment: string; // nome do cartão ou forma de pagamento
  person: string | null; // user_id de quem comprou (null = conta da casa)
  installment: string; // "2/10" ou ""
  amount: number;
  paid: boolean;
  paid_at: string | null;
  kind: 'compra' | 'conta';
  scope: 'casa' | 'pessoal';
};

export function spendRows(data: Data, key: string): SpendRow[] {
  const purchaseById = new Map(data.purchases.map((p) => [p.id, p]));
  const cardById = new Map(data.cards.map((c) => [c.id, c]));
  const statementPaid = new Map(data.statementPayments.map((s) => [`${s.card_id}|${s.due_date}`, s.paid_at]));
  const rows: SpendRow[] = [];
  for (const i of data.installments) {
    if (monthKey(i.due_date) !== key) continue;
    const p = purchaseById.get(i.purchase_id);
    if (!p) continue;
    const paidAt = i.card_id ? statementPaid.get(`${i.card_id}|${i.due_date}`) ?? null : i.paid_at;
    rows.push({
      date: i.due_date,
      description: p.description,
      category_id: p.category_id,
      card_id: i.card_id,
      payment: i.card_id ? cardById.get(i.card_id)?.name ?? 'Cartão' : METHOD_LABEL[p.method],
      person: p.bought_by,
      installment: p.installments_count > 1 ? `${i.number}/${p.installments_count}` : '',
      amount: Number(i.amount),
      paid: !!paidAt,
      paid_at: paidAt,
      kind: 'compra',
      scope: p.scope,
    });
  }
  for (const b of data.bills) {
    if (b.skipped || monthKey(b.due_date) !== key || Number(b.amount) === 0) continue;
    rows.push({
      date: b.due_date,
      description: b.description,
      category_id: b.category_id,
      card_id: null,
      payment: b.recurring_bill_id ? 'Conta fixa' : 'Conta',
      person: null,
      installment: '',
      amount: Number(b.amount),
      paid: !!b.paid_at,
      paid_at: b.paid_at,
      kind: 'conta',
      scope: 'casa',
    });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));
}

export type Group = { key: string; label: string; amount: number; color?: string; share: number };

function groupBy(rows: SpendRow[], keyOf: (r: SpendRow) => string, labelOf: (k: string) => string, colorOf?: (k: string) => string | undefined): Group[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(keyOf(r), (map.get(keyOf(r)) ?? 0) + r.amount);
  const total = sum([...map.values()]);
  return [...map.entries()]
    .map(([k, amount]) => ({ key: k, label: labelOf(k), amount: Math.round(amount * 100) / 100, color: colorOf?.(k), share: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

export function byCategory(rows: SpendRow[], categories: Category[]) {
  const cats = new Map(categories.map((c) => [c.id, c]));
  return groupBy(rows, (r) => r.category_id ?? '-', (k) => cats.get(k)?.name ?? 'Sem categoria', (k) => cats.get(k)?.color);
}

export function byPayment(rows: SpendRow[]) {
  return groupBy(rows, (r) => r.payment, (k) => k);
}

export function byPerson(rows: SpendRow[], name: (id: string) => string) {
  return groupBy(rows, (r) => r.person ?? '-', (k) => (k === '-' ? 'Contas da casa' : name(k)));
}

/** Total de cada um dos últimos `n` meses (terminando em `key`) */
export function monthlyTotals(data: Data, key: string, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const k = shiftMonth(key, i - (n - 1));
    return { key: k, amount: sum(spendRows(data, k).map((r) => r.amount)) };
  });
}

/** Previsão dos próximos meses: parcelas/faturas já lançadas + contas fixas previstas */
export function forecast(data: Data, recurring: RecurringBill[], fromKey: string, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const k = shiftMonth(fromKey, i);
    const rows = spendRows(data, k);
    const compras = sum(rows.filter((r) => r.kind === 'compra').map((r) => r.amount));
    let contas = sum(rows.filter((r) => r.kind === 'conta').map((r) => r.amount));
    // Contas fixas que ainda não foram geradas para esse mês entram pelo valor previsto
    const generated = new Set(data.bills.filter((b) => monthKey(b.due_date) === k && b.recurring_bill_id).map((b) => b.recurring_bill_id));
    contas += sum(recurring.filter((r) => r.active && r.start_month <= monthStart(k) && !generated.has(r.id)).map((r) => r.expected_amount));
    contas = Math.round(contas * 100) / 100;
    return { key: k, compras, contas, total: Math.round((compras + contas) * 100) / 100 };
  });
}

/** Planilha CSV no formato do Excel brasileiro (separador ";", vírgula decimal) */
export function toCSV(rows: SpendRow[], categories: Category[], name: (id: string) => string) {
  const cats = new Map(categories.map((c) => [c.id, c.name]));
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = ['Vencimento', 'O que será pago', 'Categoria', 'Forma de pagamento', 'Parcela', 'Quem comprou', 'Tipo', 'Valor (R$)', 'Data do pagamento', 'Status'];
  const lines = rows.map((r) =>
    [
      fmtDate(r.date),
      r.description,
      cats.get(r.category_id ?? '') ?? '',
      r.payment,
      r.installment,
      r.person ? name(r.person) : 'Casa',
      r.scope === 'pessoal' ? 'Pessoal' : 'Casa',
      r.amount.toFixed(2).replace('.', ','),
      fmtDate(r.paid_at),
      r.paid ? 'Pago' : 'Pendente',
    ].map((v) => esc(String(v))).join(';'),
  );
  return '﻿' + [header.join(';'), ...lines].join('\r\n');
}

/** Linhas da planilha Excel (.xlsx): cabeçalho + lançamentos. Datas como Date (UTC) e valores como número. */
export const SHEET_HEADER = ['Vencimento', 'O que será pago', 'Categoria', 'Forma de pagamento', 'Parcela', 'Quem comprou', 'Tipo', 'Valor (R$)', 'Data do pagamento', 'Status'];
export function toSheetRows(rows: SpendRow[], categories: Category[], name: (id: string) => string) {
  const cats = new Map(categories.map((c) => [c.id, c.name]));
  const asDate = (iso: string | null) => {
    if (!iso) return null;
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  return rows.map((r) => [
    asDate(r.date),
    r.description,
    cats.get(r.category_id ?? '') ?? '',
    r.payment,
    r.installment,
    r.person ? name(r.person) : 'Casa',
    r.scope === 'pessoal' ? 'Pessoal' : 'Casa',
    Math.round(r.amount * 100) / 100,
    asDate(r.paid_at),
    r.paid ? 'Pago' : 'Pendente',
  ] as const);
}
