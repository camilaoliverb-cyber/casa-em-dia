import { diffDays, fmtDate } from './dates';
import { brl } from './money';
import type { Payable } from './finance';

export const THRESHOLDS = [15, 7, 3, 0];

export type Alert = { item_key: string; due_date: string; days_before: number; payable: Payable };

/**
 * Decide quais avisos mandar hoje. Cada conta recebe no máximo um aviso por marco
 * (15, 7, 3 dias, no dia e "venceu"), mesmo que a tarefa rode mais de uma vez.
 * Se um dia for pulado, o aviso do marco seguinte é enviado uma vez só.
 */
export function decideAlerts(payables: Payable[], today: string, alreadySent: Set<string>): Alert[] {
  const out: Alert[] = [];
  for (const p of payables) {
    if (p.paid || p.amount <= 0) continue;
    const d = diffDays(today, p.due_date);
    let t: number | undefined;
    if (d < 0) t = d >= -3 ? -1 : undefined; // avisa uma vez que venceu (só se venceu há pouco)
    else t = THRESHOLDS.slice().sort((a, b) => a - b).find((x) => d <= x);
    if (t === undefined) continue;
    const key = sentKey(p.key, p.due_date, t);
    if (alreadySent.has(key)) continue;
    out.push({ item_key: p.key, due_date: p.due_date, days_before: t, payable: p });
  }
  return out;
}

export function sentKey(itemKey: string, due: string, days: number) {
  return `${itemKey}|${due}|${days}`;
}

function when(today: string, due: string) {
  const d = diffDays(today, due);
  if (d < 0) return d === -1 ? 'venceu ontem' : `venceu há ${-d} dias`;
  if (d === 0) return 'vence HOJE';
  if (d === 1) return 'vence amanhã';
  return `vence em ${d} dias`;
}

/** Monta a mensagem (uma notificação por dia, com todas as contas do aviso) */
export function buildMessage(alerts: Alert[], today: string) {
  const sorted = [...alerts].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const lines = sorted.map((a) => `${a.payable.title} ${when(today, a.due_date)} (${fmtDate(a.due_date)}): ${brl(a.payable.amount)}`);
  const urgent = sorted.some((a) => a.days_before <= 0);
  const title =
    sorted.length === 1
      ? `${urgent ? '⚠️ ' : ''}${sorted[0].payable.title} ${when(today, sorted[0].due_date)}`
      : `${urgent ? '⚠️ ' : ''}${sorted.length} contas para pagar`;
  const body = sorted.length === 1 ? `${brl(sorted[0].payable.amount)} · vencimento ${fmtDate(sorted[0].due_date)}` : lines.join('\n');
  return { title, body, lines };
}
