'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useFinanceData, useStore } from '@/lib/store';
import { buildPayables, cardReady, monthSummary, upcoming } from '@/lib/finance';
import { diffDays, monthEnd, monthKey, monthName, monthStart, shiftMonth } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { brl } from '@/lib/money';
import { PayableRow, StatusLegend } from '@/components/ui';
import { Icon } from '@/components/Icon';

export default function Home() {
  const s = useStore();
  const { me, today, cards } = s;
  const data = useFinanceData();
  const payables = useMemo(() => buildPayables(data), [data]);
  // "A pagar neste mês": tudo que vence até o último dia do mês (e o que já venceu sem pagar)
  const next = useMemo(() => upcoming(payables, today, diffDays(today, monthEnd(monthKey(today)))), [payables, today]);
  // Resumo do mês: começa no mês atual e dá para ver os próximos (e os anteriores)
  const [key, setKey] = useState(monthKey(today));
  useEffect(() => {
    // Garante que as contas fixas dos meses à frente já existam
    if (key > shiftMonth(monthKey(today), 2)) {
      supabase().rpc('ensure_bills', { p_from: monthStart(key), p_to: monthStart(key) }).then(({ data: n }) => {
        if (n) s.reload('bills');
      });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const summary = useMemo(() => monthSummary(payables, data, key), [payables, data, key]);
  const pending = next.list.filter((p) => !p.paid);
  const paid = next.list.filter((p) => p.paid);
  const overdueCount = pending.filter((p) => p.due_date < today).length;
  const cardsMissing = cards.filter((c) => !c.archived && !cardReady(c)).length;
  const pct = summary.previsto > 0 ? Math.round((summary.pago / summary.previsto) * 100) : 0;

  return (
    <main className="page">
      <header className="page-head">
        <h1>Olá, {me?.display_name}!</h1>
        <Link href="/configuracoes" className="back" aria-label="Configurações"><Icon name="gear" /></Link>
      </header>

      {cardsMissing > 0 && (
        <Link href="/cartoes" className="info-box" style={{ display: 'block' }}>
          <strong>Complete seus cartões:</strong> faltam os dias de fechamento e vencimento de {cardsMissing} {cardsMissing === 1 ? 'cartão' : 'cartões'}. Toque aqui.
        </Link>
      )}

      <section className="card hero">
        <div className="muted" style={{ fontWeight: 700 }}>A pagar neste mês</div>
        <div className="big num" data-testid="total-15">{brl(next.total)}</div>
        <div className="small muted">
          {pending.length === 0 ? 'Nada pendente. Tudo em dia! 🎉' : `${pending.length} ${pending.length === 1 ? 'conta' : 'contas'}`}
          {overdueCount > 0 && <strong style={{ color: 'var(--danger)' }}> · {overdueCount} vencida{overdueCount > 1 ? 's' : ''}</strong>}
        </div>
        <StatusLegend />
      </section>

      <div className="list section">
        {pending.map((p) => <PayableRow key={p.key} p={p} />)}
        {paid.map((p) => <PayableRow key={p.key} p={p} />)}
      </div>

      <Link href="/nova-compra" className="btn primary block huge section">
        <Icon name="plus" size={28} stroke={3} /> Nova compra
      </Link>

      <section className="card section">
        <div className="row between">
          <button type="button" className="btn small" onClick={() => setKey(shiftMonth(key, -1))} aria-label="Mês anterior">‹</button>
          <h2 style={{ margin: 0, textAlign: 'center', flex: 1 }}>{monthName(key)}</h2>
          <button type="button" className="btn small" onClick={() => setKey(shiftMonth(key, 1))} aria-label="Próximo mês">›</button>
        </div>
        <div className="row between small" style={{ marginTop: 4 }}>
          {key !== monthKey(today) ? <button type="button" className="link-btn" onClick={() => setKey(monthKey(today))}>Voltar para o mês atual</button> : <span className="muted">Toque nas setas para ver os próximos meses</span>}
          <Link href="/contas" className="link-btn">Ver contas</Link>
        </div>
        <div className="stats" style={{ marginTop: 12 }}>
          <div className="stat"><div className="label">Previsto</div><div className="value num">{brl(summary.previsto)}</div></div>
          <div className="stat"><div className="label">Pago</div><div className="value num" style={{ color: 'var(--green-fg)' }}>{brl(summary.pago)}</div></div>
          <div className="stat"><div className="label">Pendente</div><div className="value num" style={{ color: summary.pendente > 0 ? 'var(--orange-fg)' : undefined }}>{brl(summary.pendente)}</div></div>
        </div>
        <div className="progress" style={{ marginTop: 12 }} aria-label={`${pct}% pago`}><div style={{ width: `${pct}%` }} /></div>
        <div className="small muted" style={{ marginTop: 4 }}>{pct}% {key === monthKey(today) ? 'do mês já pago' : 'já pago'}</div>
      </section>
    </main>
  );
}
