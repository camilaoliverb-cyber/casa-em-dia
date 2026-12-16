'use client';

import Link from 'next/link';
import { useFinanceData, useStore } from '@/lib/store';
import { cardOverview, cardReady } from '@/lib/finance';
import { brl } from '@/lib/money';
import { isLight } from '@/lib/color';
import { fmtDay } from '@/lib/dates';
import { Fab, PageHead } from '@/components/ui';
import { Icon } from '@/components/Icon';

export default function CardsPage() {
  const s = useStore();
  const data = useFinanceData();
  const cards = s.cards.filter((c) => !c.archived);

  return (
    <main className="page">
      <PageHead title="Cartões" right={<Link href="/cartoes/editar" className="btn small"><Icon name="plus" size={18} /> Novo</Link>} />
      <div className="list">
        {cards.map((c) => {
          const ready = cardReady(c);
          const o = cardOverview(c, data, s.today);
          return (
            <Link key={c.id} href={ready ? `/cartoes/${c.id}` : `/cartoes/editar?id=${c.id}`} className="list-item" style={{ alignItems: 'flex-start' }}>
              <div className={`card-logo${isLight(c.color) ? ' claro' : ''}`} style={{ background: c.color }}>{c.name.slice(0, 2).toUpperCase()}</div>
              <div className="grow">
                <div className="row between">
                  <strong>{c.name}</strong>
                  {ready && <span className="num" style={{ fontWeight: 800 }}>{brl(o.current?.amount ?? 0)}</span>}
                </div>
                {ready ? (
                  <>
                    <div className="small muted">
                      Fatura atual · fecha {fmtDay(o.current!.closing_date!)} · vence {fmtDay(o.current!.due_date)}
                    </div>
                    {o.closedUnpaid.length > 0 && (
                      <div className="small" style={{ color: 'var(--danger)', fontWeight: 700 }}>
                        Fatura fechada a pagar: {brl(o.closedUnpaid.reduce((a, x) => a + x.amount, 0))}
                      </div>
                    )}
                    {o.available != null && <div className="small muted">Limite disponível: {brl(o.available)}</div>}
                  </>
                ) : (
                  <div className="small" style={{ color: 'var(--orange-fg)', fontWeight: 700 }}>Toque para informar fechamento e vencimento</div>
                )}
              </div>
              <Icon name="chevron" />
            </Link>
          );
        })}
      </div>
      <Fab />
    </main>
  );
}
