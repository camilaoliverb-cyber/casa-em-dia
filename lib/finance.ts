import { addMonths, diffDays, makeDate, monthKey, parse } from './dates';
import { sum } from './money';
import { METHOD_LABEL, type Bill, type Card, type Installment, type Method, type Purchase, type StatementPayment } from './types';

// ---------------------------------------------------------------------
// Fatura do cartão
// ---------------------------------------------------------------------

/**
 * Em qual fatura cai uma compra feita em `date`.
 * Regra: compra no dia do fechamento ou depois vai para a fatura seguinte.
 */
/** Meses entre fechamento e vencimento: informado no cartão ou deduzido pelos dias. */
export function dueOffset(closingDay: number, dueDay: number, offset?: number | null) {
  return offset ?? (dueDay > closingDay ? 0 : 1);
}

export function statementFor(date: string, closingDay: number, dueDay: number, offset?: number | null) {
  const { y, m, d } = parse(date);
  const closeThisMonth = parse(makeDate(y, m, closingDay)).d;
  const closeMonth = d >= closeThisMonth ? m + 1 : m;
  const closingDate = makeDate(y, closeMonth, closingDay);
  // Se o vencimento é depois do fechamento no mês, vence no mesmo mês; senão, no mês seguinte.
  const dueMonth = closeMonth + dueOffset(closingDay, dueDay, offset);
  const dueDate = makeDate(y, dueMonth, dueDay);
  return { closingDate, dueDate };
}

/** Fechamento de uma fatura a partir do seu vencimento */
export function closingForDue(dueDate: string, closingDay: number, dueDay: number, offset?: number | null) {
  const { y, m } = parse(dueDate);
  const closeMonth = m - dueOffset(closingDay, dueDay, offset);
  return makeDate(y, closeMonth, closingDay);
}

export function cardReady(card: Pick<Card, 'closing_day' | 'due_day'> | null | undefined) {
  return !!card && !!card.closing_day && !!card.due_day;
}

// ---------------------------------------------------------------------
// Parcelas
// ---------------------------------------------------------------------

export type NewInstallment = { number: number; amount: number; due_date: string; card_id: string | null; paid_at: string | null };

/** Divide o valor em parcelas; centavos que sobram ficam na 1ª parcela. */
export function splitAmount(total: number, n: number) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const first = cents - base * (n - 1);
  return Array.from({ length: n }, (_, i) => (i === 0 ? first : base) / 100);
}

export function buildInstallments(input: {
  amount: number;
  count: number;
  purchaseDate: string;
  method: Method;
  card?: Pick<Card, 'id' | 'closing_day' | 'due_day' | 'due_offset'> | null;
  /** Vencimento escolhido para a 1ª parcela. Cartão: a fatura; outros: a data de pagamento. Vazio = automático. */
  firstDue?: string | null;
  /** Pix/dinheiro/débito para pagar depois (fica "a pagar" no Início). Boleto é sempre a pagar. */
  payLater?: boolean;
}): NewInstallment[] {
  const n = Math.max(1, Math.floor(input.count));
  const values = splitAmount(input.amount, n);
  if (input.method === 'card') {
    const card = input.card;
    if (!card || !card.closing_day || !card.due_day) throw new Error('Cartão sem dia de fechamento/vencimento');
    const first = input.firstDue || statementFor(input.purchaseDate, card.closing_day, card.due_day, card.due_offset).dueDate;
    const { y, m } = parse(first);
    return values.map((amount, i) => ({
      number: i + 1,
      amount,
      due_date: makeDate(y, m + i, card.due_day!),
      card_id: card.id,
      paid_at: null,
    }));
  }
  if (input.method === 'boleto' || input.payLater) {
    // Pagamento futuro (boleto, Pix ou dinheiro depois): 1ª no vencimento informado, as demais a cada mês. Ficam "a pagar".
    const base = input.firstDue || input.purchaseDate;
    return values.map((amount, i) => ({ number: i + 1, amount, due_date: addMonths(base, i), card_id: null, paid_at: null }));
  }
  // Pix, dinheiro, débito: já pago no dia (parcelado aqui não faz sentido, mas tratamos mês a mês)
  return values.map((amount, i) => {
    const due = addMonths(input.purchaseDate, i);
    return { number: i + 1, amount, due_date: due, card_id: null, paid_at: i === 0 ? input.purchaseDate : null };
  });
}

// ---------------------------------------------------------------------
// Contas a pagar (Início)
// ---------------------------------------------------------------------

export type Payable = {
  key: string;
  kind: 'statement' | 'bill' | 'installment';
  title: string;
  subtitle: string;
  due_date: string;
  amount: number;
  paid: boolean;
  paid_at: string | null;
  card_id?: string;
  bill_id?: string;
  installment_id?: string;
  color?: string;
};

export type Status = 'paid' | 'overdue' | 'urgent' | 'soon' | 'later';

export function statusOf(p: Pick<Payable, 'paid' | 'due_date'>, today: string): Status {
  if (p.paid) return 'paid';
  const d = diffDays(today, p.due_date);
  if (d < 0) return 'overdue';
  if (d <= 3) return 'urgent';
  if (d <= 15) return 'soon';
  return 'later';
}

export type Data = {
  cards: Card[];
  purchases: Purchase[];
  installments: Installment[];
  statementPayments: StatementPayment[];
  bills: Bill[];
};

/** Todas as contas a pagar: faturas de cartão (somadas), contas do mês e parcelas de boleto. */
export function buildPayables(data: Data): Payable[] {
  const cardById = new Map(data.cards.map((c) => [c.id, c]));
  const purchaseById = new Map(data.purchases.map((p) => [p.id, p]));
  const payments = new Map(data.statementPayments.map((s) => [`${s.card_id}|${s.due_date}`, s]));
  const statements = new Map<string, { card_id: string; due_date: string; amount: number; count: number }>();
  const out: Payable[] = [];

  for (const i of data.installments) {
    if (i.card_id) {
      const k = `${i.card_id}|${i.due_date}`;
      const s = statements.get(k) ?? { card_id: i.card_id, due_date: i.due_date, amount: 0, count: 0 };
      s.amount += Number(i.amount);
      s.count += 1;
      statements.set(k, s);
    } else {
      const p = purchaseById.get(i.purchase_id);
      if (!p || (p.method !== 'boleto' && !p.pay_later)) continue;
      const how = METHOD_LABEL[p.method] ?? 'Boleto';
      out.push({
        key: `i:${i.id}`,
        kind: 'installment',
        title: p.description,
        subtitle: p.installments_count > 1 ? `${how} · parcela ${i.number} de ${p.installments_count}` : how,
        due_date: i.due_date,
        amount: Number(i.amount),
        paid: !!i.paid_at,
        paid_at: i.paid_at,
        installment_id: i.id,
      });
    }
  }
  // Faturas pagas também aparecem mesmo que todas as compras tenham sido apagadas depois
  for (const s of data.statementPayments) {
    const k = `${s.card_id}|${s.due_date}`;
    if (!statements.has(k)) statements.set(k, { card_id: s.card_id, due_date: s.due_date, amount: Number(s.amount ?? 0), count: 0 });
  }
  for (const [k, s] of statements) {
    const card = cardById.get(s.card_id);
    const pay = payments.get(k);
    out.push({
      key: `s:${k}`,
      kind: 'statement',
      title: `Fatura ${card?.name ?? 'cartão'}`,
      subtitle: `${s.count} ${s.count === 1 ? 'lançamento' : 'lançamentos'}`,
      due_date: s.due_date,
      amount: Math.round(s.amount * 100) / 100,
      paid: !!pay,
      paid_at: pay?.paid_at ?? null,
      card_id: s.card_id,
      color: card?.color,
    });
  }
  for (const b of data.bills) {
    if (b.skipped) continue;
    out.push({
      key: `b:${b.id}`,
      kind: 'bill',
      title: b.description,
      subtitle: b.recurring_bill_id ? 'Conta fixa' : 'Conta',
      due_date: b.due_date,
      amount: Number(b.amount),
      paid: !!b.paid_at,
      paid_at: b.paid_at,
      bill_id: b.id,
    });
  }
  return out.sort((a, b) => a.due_date.localeCompare(b.due_date) || a.title.localeCompare(b.title));
}

/** Itens para o card principal: vencidos não pagos + até `days` dias à frente + pagos recentemente nessa janela. */
export function upcoming(payables: Payable[], today: string, days = 15) {
  const limit = days;
  const list = payables.filter((p) => {
    const d = diffDays(today, p.due_date);
    if (p.paid) return d >= -7 && d <= limit && p.amount > 0; // mostra pagos da última semana em verde
    return d <= limit && p.amount > 0;
  });
  const total = sum(list.filter((p) => !p.paid).map((p) => p.amount));
  return { list, total };
}

/** Resumo do mês: previsto, pago e pendente (inclui compras no Pix/dinheiro/débito). */
export function monthSummary(payables: Payable[], data: Data, key: string) {
  const inMonth = payables.filter((p) => monthKey(p.due_date) === key);
  const purchaseById = new Map(data.purchases.map((p) => [p.id, p]));
  const direct = data.installments.filter((i) => {
    if (i.card_id || monthKey(i.due_date) !== key) return false;
    const p = purchaseById.get(i.purchase_id);
    // Pix/dinheiro "pagar depois" já entram como conta a pagar (payables)
    return !!p && !p.pay_later && (p.method === 'pix' || p.method === 'cash' || p.method === 'debit');
  });
  const previsto = sum([...inMonth.map((p) => p.amount), ...direct.map((i) => i.amount)]);
  const pago = sum([...inMonth.filter((p) => p.paid).map((p) => p.amount), ...direct.filter((i) => i.paid_at).map((i) => i.amount)]);
  return { previsto, pago, pendente: Math.round((previsto - pago) * 100) / 100 };
}

// ---------------------------------------------------------------------
// Cartões
// ---------------------------------------------------------------------

export type StatementInfo = {
  due_date: string;
  closing_date: string | null;
  amount: number;
  paid: boolean;
  paid_at: string | null;
  items: Array<{ installment: Installment; purchase?: Purchase }>;
};

export function cardOverview(card: Card, data: Data, today: string) {
  const purchaseById = new Map(data.purchases.map((p) => [p.id, p]));
  const paidSet = new Map(data.statementPayments.filter((s) => s.card_id === card.id).map((s) => [s.due_date, s]));
  const map = new Map<string, StatementInfo>();
  for (const i of data.installments) {
    if (i.card_id !== card.id) continue;
    const s =
      map.get(i.due_date) ??
      ({
        due_date: i.due_date,
        closing_date: card.closing_day && card.due_day ? closingForDue(i.due_date, card.closing_day, card.due_day, card.due_offset) : null,
        amount: 0,
        paid: paidSet.has(i.due_date),
        paid_at: paidSet.get(i.due_date)?.paid_at ?? null,
        items: [],
      } as StatementInfo);
    s.amount = Math.round((s.amount + Number(i.amount)) * 100) / 100;
    s.items.push({ installment: i, purchase: purchaseById.get(i.purchase_id) });
    map.set(i.due_date, s);
  }
  const statements = [...map.values()].sort((a, b) => a.due_date.localeCompare(b.due_date));
  for (const s of statements) s.items.sort((a, b) => (b.purchase?.purchase_date ?? '').localeCompare(a.purchase?.purchase_date ?? ''));

  let current: StatementInfo | null = null;
  if (cardReady(card)) {
    const { dueDate, closingDate } = statementFor(today, card.closing_day!, card.due_day!, card.due_offset);
    current = map.get(dueDate) ?? { due_date: dueDate, closing_date: closingDate, amount: 0, paid: paidSet.has(dueDate), paid_at: null, items: [] };
  }
  const closedUnpaid = statements.filter((s) => !s.paid && current && s.due_date < current.due_date);
  const future = statements.filter((s) => current && s.due_date > current.due_date);
  const committed = sum(statements.filter((s) => !s.paid).map((s) => s.amount));
  const available = card.credit_limit != null ? Math.round((Number(card.credit_limit) - committed) * 100) / 100 : null;
  return { statements, current, closedUnpaid, future, committed, available };
}

// ---------------------------------------------------------------------
// Parcelamentos
// ---------------------------------------------------------------------

export function installmentPlans(data: Data, today: string) {
  const paidStatements = new Set(data.statementPayments.map((s) => `${s.card_id}|${s.due_date}`));
  const byPurchase = new Map<string, Installment[]>();
  for (const i of data.installments) {
    const arr = byPurchase.get(i.purchase_id) ?? [];
    arr.push(i);
    byPurchase.set(i.purchase_id, arr);
  }
  const isPaid = (i: Installment) => (i.card_id ? paidStatements.has(`${i.card_id}|${i.due_date}`) : !!i.paid_at);
  return data.purchases
    .filter((p) => p.installments_count > 1)
    .map((p) => {
      const list = (byPurchase.get(p.id) ?? []).sort((a, b) => a.number - b.number);
      const unpaid = list.filter((i) => !isPaid(i));
      // parcela "atual" = a próxima ainda não paga
      const next = unpaid[0] ?? null;
      const current = next ? next.number : list.length;
      const remaining = sum(unpaid.map((i) => i.amount));
      const last = list[list.length - 1];
      return {
        purchase: p,
        current,
        total: p.installments_count,
        installmentValue: Number(list[list.length - 1]?.amount ?? p.amount / p.installments_count),
        remaining,
        remainingCount: unpaid.length,
        nextDue: next?.due_date ?? null,
        endDate: last?.due_date ?? null,
        finished: unpaid.length === 0,
        overdue: !!next && next.due_date < today,
      };
    })
    .sort((a, b) => Number(a.finished) - Number(b.finished) || (a.endDate ?? '').localeCompare(b.endDate ?? ''));
}
