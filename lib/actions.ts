import { supabase } from './supabase';
import { buildInstallments, type Payable } from './finance';
import type { Card, Method } from './types';

function check<T>(res: { data: T; error: unknown }) {
  if (res.error) throw res.error;
  return res.data;
}

export async function setPaid(p: Payable, paid: boolean, today: string, userId: string) {
  const sb = supabase();
  if (p.kind === 'statement') {
    if (paid) {
      check(await sb.from('statement_payments').upsert(
        { card_id: p.card_id, due_date: p.due_date, paid_at: today, paid_by: userId, amount: p.amount },
        { onConflict: 'card_id,due_date' },
      ));
    } else {
      check(await sb.from('statement_payments').delete().eq('card_id', p.card_id!).eq('due_date', p.due_date));
    }
  } else if (p.kind === 'bill') {
    check(await sb.from('bills').update({ paid_at: paid ? today : null, paid_by: paid ? userId : null }).eq('id', p.bill_id!));
  } else {
    check(await sb.from('installments').update({ paid_at: paid ? today : null }).eq('id', p.installment_id!));
  }
}

export type PurchaseInput = {
  description: string;
  amount: number;
  purchase_date: string;
  category_id: string | null;
  method: Method;
  card_id: string | null;
  installments_count: number;
  first_due_date: string | null;
  pay_later: boolean;
  bought_by: string;
  scope: 'casa' | 'pessoal';
  notes: string | null;
};

export type CustomInstallment = { amount: number; due_date: string };

/** Cria ou atualiza uma compra e (re)gera as parcelas. `custom` troca valor e vencimento de cada parcela. */
export async function savePurchase(input: PurchaseInput, card: Card | null, id?: string, custom?: CustomInstallment[] | null) {
  const sb = supabase();
  const rows = buildInstallments({
    amount: input.amount,
    count: input.installments_count,
    purchaseDate: input.purchase_date,
    method: input.method,
    card,
    firstDue: input.first_due_date,
    payLater: input.pay_later,
  });
  if (custom && custom.length === rows.length) {
    rows.forEach((r, i) => { r.amount = custom[i].amount; r.due_date = custom[i].due_date; });
  }
  let purchaseId = id;
  if (id) {
    // Guarda quais parcelas de boleto já estavam pagas, para não perder isso ao editar
    const old = check(await sb.from('installments').select('number, paid_at').eq('purchase_id', id)) as { number: number; paid_at: string | null }[];
    check(await sb.from('purchases').update(input).eq('id', id));
    check(await sb.from('installments').delete().eq('purchase_id', id));
    if (input.method === 'boleto' || input.pay_later) {
      for (const r of rows) r.paid_at = old.find((o) => o.number === r.number)?.paid_at ?? null;
    }
  } else {
    const created = check(await sb.from('purchases').insert(input).select('id').single()) as { id: string };
    purchaseId = created.id;
  }
  const res = await sb.from('installments').insert(rows.map((r) => ({ ...r, purchase_id: purchaseId })));
  if (res.error) {
    if (!id) await sb.from('purchases').delete().eq('id', purchaseId!);
    throw res.error;
  }
  return purchaseId!;
}

export async function deletePurchase(id: string) {
  check(await supabase().from('purchases').delete().eq('id', id));
}
