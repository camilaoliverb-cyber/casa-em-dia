'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useFinanceData, useStore } from '@/lib/store';
import { installmentPlans } from '@/lib/finance';
import { brl, sum } from '@/lib/money';
import { fmtDate, monthName, monthKey } from '@/lib/dates';
import { Empty, PageHead, Segmented } from '@/components/ui';
import { METHOD_LABEL } from '@/lib/types';

export default function Parcelamentos() {
  const s = useStore();
  const data = useFinanceData();
  const [show, setShow] = useState<'andamento' | 'finalizados'>('andamento');
  const plans = useMemo(() => installmentPlans(data, s.today), [data, s.today]);
  const active = plans.filter((p) => !p.finished);
  const list = show === 'andamento' ? active : plans.filter((p) => p.finished);
  const totalRemaining = sum(active.map((p) => p.remaining));
  const monthly = sum(active.map((p) => p.installmentValue));

  return (
    <main className="page">
      <PageHead title="Parcelamentos" back="/mais" />
      <section className="card hero">
        <div className="muted" style={{ fontWeight: 700 }}>Falta pagar em parcelas</div>
        <div className="big num">{brl(totalRemaining)}</div>
        <div className="small muted">{active.length} compras parceladas · cerca de {brl(monthly)} por mês</div>
      </section>
      <div className="section">
        <Segmented value={show} onChange={setShow} options={[{ value: 'andamento', label: 'Em andamento' }, { value: 'finalizados', label: 'Finalizados' }]} />
      </div>
      <div className="list section">
        {list.length === 0 && <Empty>{show === 'andamento' ? 'Nenhuma compra parcelada em andamento.' : 'Nenhum parcelamento finalizado.'}</Empty>}
        {list.map((p) => {
          const pct = Math.round(((p.total - p.remainingCount) / p.total) * 100);
          const where = p.purchase.card_id ? s.cardById.get(p.purchase.card_id)?.name : METHOD_LABEL[p.purchase.method];
          return (
            <Link key={p.purchase.id} href={`/nova-compra?id=${p.purchase.id}`} className="card" style={{ display: 'block', marginTop: 0 }}>
              <div className="row between">
                <strong className="ellipsis grow">{p.purchase.description}</strong>
                <span className="badge">{p.finished ? 'Quitado' : `Parcela ${p.current} de ${p.total}`}</span>
              </div>
              <div className="small muted">{where} · {s.memberName(p.purchase.bought_by)} · comprado em {fmtDate(p.purchase.purchase_date)}</div>
              <div className="progress" style={{ margin: '10px 0 6px' }}><div style={{ width: `${pct}%` }} /></div>
              <div className="row between small">
                <span>Parcela: <strong className="num">{brl(p.installmentValue)}</strong></span>
                <span>Falta: <strong className="num">{brl(p.remaining)}</strong></span>
              </div>
              {p.endDate && <div className="small muted" style={{ marginTop: 4 }}>Termina em {monthName(monthKey(p.endDate))}</div>}
            </Link>
          );
        })}
      </div>
    </main>
  );
}
