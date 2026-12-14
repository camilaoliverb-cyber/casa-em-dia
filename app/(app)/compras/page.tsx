'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { brl, sum } from '@/lib/money';
import { fmtDate, monthKey, monthName } from '@/lib/dates';
import { Empty, Fab, MonthPicker, PageHead } from '@/components/ui';
import { METHOD_LABEL } from '@/lib/types';

export default function Compras() {
  const s = useStore();
  const [month, setMonth] = useState(monthKey(s.today));
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const text = q.trim().toLowerCase();
    return s.purchases
      .filter((p) => (text ? p.description.toLowerCase().includes(text) : monthKey(p.purchase_date) === month))
      .sort((a, b) => b.purchase_date.localeCompare(a.purchase_date) || b.created_at.localeCompare(a.created_at));
  }, [s.purchases, month, q]);

  return (
    <main className="page">
      <PageHead title="Todas as compras" back="/mais" />
      <input className="input" placeholder="Buscar compra…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
      {!q && <MonthPicker value={month} onChange={setMonth} label={monthName(month)} />}
      <p className="muted small">{list.length} compras · {brl(sum(list.map((p) => p.amount)))}</p>
      <div className="list">
        {list.length === 0 && <Empty>Nenhuma compra encontrada.</Empty>}
        {list.map((p) => {
          const cat = s.categoryById.get(p.category_id ?? '');
          return (
            <Link key={p.id} href={`/nova-compra?id=${p.id}`} className="list-item">
              <span className="swatch" style={{ background: cat?.color ?? 'var(--border)' }} />
              <div className="grow">
                <div style={{ fontWeight: 700 }} className="ellipsis">{p.description}</div>
                <div className="small muted">
                  {fmtDate(p.purchase_date)} · {p.card_id ? s.cardById.get(p.card_id)?.name : METHOD_LABEL[p.method]}
                  {p.installments_count > 1 ? ` · ${p.installments_count}x` : ''} · {s.memberName(p.bought_by)}
                </div>
              </div>
              <span className="num" style={{ fontWeight: 700 }}>{brl(p.amount)}</span>
            </Link>
          );
        })}
      </div>
      <Fab />
    </main>
  );
}
