'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useFinanceData, useStore } from '@/lib/store';
import { cardOverview, type StatementInfo } from '@/lib/finance';
import { brl } from '@/lib/money';
import { fmtDate, fmtDay, monthShort, monthKey } from '@/lib/dates';
import { Fab, PageHead, PayableRow } from '@/components/ui';

export default function CardDetail() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const data = useFinanceData();
  const card = s.cardById.get(id);
  const o = useMemo(() => (card ? cardOverview(card, data, s.today) : null), [card, data, s.today]);
  const [open, setOpen] = useState<string | null>(null);

  if (!card || !o) return <main className="page"><PageHead title="Cartão" back="/cartoes" /><p>Cartão não encontrado.</p></main>;
  const limit = card.credit_limit != null ? Number(card.credit_limit) : null;
  const usedPct = limit ? Math.min(100, Math.round((o.committed / limit) * 100)) : 0;

  const toPayable = (st: StatementInfo) => ({
    key: st.due_date, kind: 'statement' as const, title: `Fatura ${card.name}`, subtitle: '', due_date: st.due_date,
    amount: st.amount, paid: st.paid, paid_at: st.paid_at, card_id: card.id,
  });

  return (
    <main className="page">
      <PageHead title={card.name} back="/cartoes" right={<Link href={`/cartoes/editar?id=${card.id}`} className="btn small">Editar</Link>} />
      <p className="small muted" style={{ marginTop: -8 }}>
        Titular: {s.memberName(card.holder_user_id)} · fecha dia {card.closing_day} · vence dia {card.due_day}
      </p>

      {o.closedUnpaid.map((st) => (
        <div key={st.due_date} className="section">
          <div className="small" style={{ fontWeight: 700, marginBottom: 6 }}>Fatura fechada</div>
          <PayableRow p={toPayable(st)} />
        </div>
      ))}

      <section className="card hero section">
        <div className="muted" style={{ fontWeight: 700 }}>Fatura atual (aberta)</div>
        <div className="big num">{brl(o.current?.amount ?? 0)}</div>
        <div className="small muted">
          Fecha em {fmtDate(o.current?.closing_date)} · vence em {fmtDate(o.current?.due_date)}
        </div>
        <div className="small muted">Compras feitas a partir de agora entram nesta fatura até o fechamento.</div>
        {limit != null && (
          <>
            <hr />
            <div className="row between"><span>Limite disponível</span><strong className="num">{brl(o.available)}</strong></div>
            <div className="progress" style={{ marginTop: 8 }}><div style={{ width: `${usedPct}%`, background: usedPct > 85 ? 'var(--red-bar)' : undefined }} /></div>
            <div className="small muted" style={{ marginTop: 4 }}>{brl(o.committed)} comprometidos de {brl(limit)}</div>
          </>
        )}
      </section>

      <StatementItems st={o.current} />

      {o.future.length > 0 && (
        <section className="section">
          <h2>Próximas faturas (parcelas já assumidas)</h2>
          <div className="list">
            {o.future.map((st) => (
              <div key={st.due_date}>
                <button className="list-item" aria-expanded={open === st.due_date} onClick={() => setOpen(open === st.due_date ? null : st.due_date)}>
                  <span className="grow">{monthShort(monthKey(st.due_date))} · vence {fmtDay(st.due_date)} <span className="small muted">{open === st.due_date ? '▲' : '▼ ver compras'}</span></span>
                  <strong className="num">{brl(st.amount)}</strong>
                </button>
                {open === st.due_date && <StatementItems st={st} />}
              </div>
            ))}
          </div>
        </section>
      )}

      <PastStatements statements={o.statements.filter((st) => st.paid)} />
      <Fab />
    </main>
  );
}

function StatementItems({ st }: { st: StatementInfo | null }) {
  const s = useStore();
  if (!st) return null;
  if (st.items.length === 0) return <p className="muted small">Nenhuma compra nesta fatura ainda.</p>;
  return (
    <div className="list" style={{ marginTop: 10 }}>
      <div className="hint">Toque numa compra para editar, mudar de fatura ou apagar.</div>
      {st.items.map(({ installment: i, purchase: p }) => (
        <Link key={i.id} href={`/nova-compra?id=${i.purchase_id}`} className="list-item">
          <div className="grow">
            <div className="ellipsis" style={{ fontWeight: 700 }}>{p?.description}</div>
            <div className="small muted">
              {fmtDate(p?.purchase_date)} · {s.memberName(p?.bought_by)}
              {p && p.installments_count > 1 ? ` · parcela ${i.number}/${p.installments_count}` : ''}
            </div>
          </div>
          <span className="num" style={{ fontWeight: 700 }}>{brl(i.amount)}</span>
        </Link>
      ))}
    </div>
  );
}

function PastStatements({ statements }: { statements: StatementInfo[] }) {
  if (statements.length === 0) return null;
  return (
    <details className="card section">
      <summary>Faturas pagas ({statements.length})</summary>
      <div className="list" style={{ marginTop: 10 }}>
        {[...statements].reverse().map((st) => (
          <div key={st.due_date} className="row between small">
            <span>Venc. {fmtDate(st.due_date)} · paga em {fmtDate(st.paid_at)}</span>
            <strong className="num">{brl(st.amount)}</strong>
          </div>
        ))}
      </div>
    </details>
  );
}
