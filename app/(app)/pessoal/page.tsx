'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { brl, sum } from '@/lib/money';
import { fmtDate, monthKey, monthName } from '@/lib/dates';
import { Chips, Empty, Fab, MonthPicker, PageHead } from '@/components/ui';
import { METHOD_LABEL } from '@/lib/types';

export default function Pessoal() {
  const s = useStore();
  const [month, setMonth] = useState(monthKey(s.today));
  const [who, setWho] = useState<string>(s.me!.user_id);

  const list = useMemo(
    () => s.purchases.filter((p) => p.scope === 'pessoal' && monthKey(p.purchase_date) === month).sort((a, b) => b.purchase_date.localeCompare(a.purchase_date)),
    [s.purchases, month],
  );
  const mine = list.filter((p) => p.bought_by === who);

  return (
    <main className="page">
      <PageHead title="Gastos pessoais" />
      <MonthPicker value={month} onChange={setMonth} label={monthName(month)} />

      <div className="stats section" style={{ gridTemplateColumns: `repeat(${s.household_members.length}, 1fr)` }}>
        {s.household_members.map((m) => (
          <div key={m.user_id} className="stat">
            <div className="label">{m.display_name}</div>
            <div className="value num">{brl(sum(list.filter((p) => p.bought_by === m.user_id).map((p) => p.amount)))}</div>
          </div>
        ))}
      </div>

      <div className="section">
        <Chips value={who} onChange={setWho} options={s.household_members.map((m) => ({ value: m.user_id, label: m.display_name }))} />
      </div>

      <div className="list section">
        {mine.length === 0 && <Empty>Nenhum gasto pessoal neste mês. Ao lançar uma compra, escolha “Pessoal”.</Empty>}
        {mine.map((p) => (
          <Link key={p.id} href={`/nova-compra?id=${p.id}`} className="list-item">
            <div className="grow">
              <div style={{ fontWeight: 700 }} className="ellipsis">{p.description}</div>
              <div className="small muted">
                {fmtDate(p.purchase_date)} · {s.categoryById.get(p.category_id ?? '')?.name ?? 'Sem categoria'} · {p.card_id ? s.cardById.get(p.card_id)?.name : METHOD_LABEL[p.method]}
                {p.installments_count > 1 ? ` · ${p.installments_count}x` : ''}
              </div>
            </div>
            <span className="num" style={{ fontWeight: 700 }}>{brl(p.amount)}</span>
          </Link>
        ))}
      </div>
      <Fab href="/nova-compra?escopo=pessoal" label="Gasto pessoal" />
    </main>
  );
}
