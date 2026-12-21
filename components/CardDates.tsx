'use client';

import { statementFor } from '@/lib/finance';
import { fmtDate, parse } from '@/lib/dates';
import type { Card } from '@/lib/types';
import { Field } from '@/components/ui';

/** Datas da próxima fatura de um cartão (para mostrar nos campos). */
export function nextCardDates(card: Pick<Card, 'closing_day' | 'due_day' | 'due_offset'> | null | undefined, today: string) {
  if (!card?.closing_day || !card.due_day) return { closing: '', due: '' };
  const n = statementFor(today, card.closing_day, card.due_day, card.due_offset);
  return { closing: n.closingDate, due: n.dueDate };
}

/** Converte as datas completas em dia de fechamento, dia de vencimento e meses entre eles. */
export function cardFieldsFromDates(closing: string, due: string) {
  const pc = closing ? parse(closing) : null;
  const pd = due ? parse(due) : null;
  const offset = pc && pd ? pd.y * 12 + pd.m - (pc.y * 12 + pc.m) : -1;
  const valid = !!pc && !!pd && due > closing && offset >= 0 && offset <= 2;
  return { valid, filled: !!pc && !!pd, closing_day: pc?.d ?? 0, due_day: pd?.d ?? 0, due_offset: offset };
}

export function CardDates({ closing, due, onClosing, onDue }: { closing: string; due: string; onClosing: (v: string) => void; onDue: (v: string) => void }) {
  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
      <div className="grow" style={{ minWidth: 0 }}>
        <Field label="Fecha em" hint={fmtDate(closing)}>
          <input className="input" type="date" value={closing} onChange={(e) => onClosing(e.target.value)} />
        </Field>
      </div>
      <div className="grow" style={{ minWidth: 0 }}>
        <Field label="Vence em" hint={fmtDate(due)}>
          <input className="input" type="date" value={due} onChange={(e) => onDue(e.target.value)} />
        </Field>
      </div>
    </div>
  );
}
