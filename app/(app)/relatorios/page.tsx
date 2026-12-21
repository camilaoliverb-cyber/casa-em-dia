'use client';

import { useMemo, useState } from 'react';
import { useFinanceData, useStore } from '@/lib/store';
import { byCategory, byPayment, byPerson, forecast, monthlyTotals, spendRows } from '@/lib/reports';
import { buildXlsx, deliverFile } from '@/lib/excel';
import { brl, sum } from '@/lib/money';
import { fmtDay, monthKey, monthName, monthShort, shiftMonth } from '@/lib/dates';
import { MonthPicker, PageHead, Segmented } from '@/components/ui';
import { BarList, Columns } from '@/components/charts';
import { Icon } from '@/components/Icon';

type Filter = 'tudo' | 'casa' | 'pessoal';

export default function Relatorios() {
  const s = useStore();
  const data = useFinanceData();
  const [month, setMonth] = useState(monthKey(s.today));
  const [filter, setFilter] = useState<Filter>('tudo');

  const rows = useMemo(() => {
    const all = spendRows(data, month);
    return filter === 'tudo' ? all : all.filter((r) => r.scope === filter);
  }, [data, month, filter]);
  const prevTotal = useMemo(() => sum(spendRows(data, shiftMonth(month, -1)).filter((r) => filter === 'tudo' || r.scope === filter).map((r) => r.amount)), [data, month, filter]);
  const total = sum(rows.map((r) => r.amount));
  const paid = sum(rows.filter((r) => r.paid).map((r) => r.amount));
  const delta = prevTotal > 0 ? (total - prevTotal) / prevTotal : null;

  const cats = useMemo(() => byCategory(rows, s.categories), [rows, s.categories]);
  const payments = useMemo(() => byPayment(rows), [rows]);
  const people = useMemo(() => byPerson(rows, s.memberName), [rows, s.memberName]);
  const history = useMemo(() => monthlyTotals(data, month, 6), [data, month]);
  const avg = sum(history.slice(0, -1).map((h) => h.amount)) / 5;
  const next = useMemo(() => forecast(data, s.recurring_bills, shiftMonth(monthKey(s.today), 1), 6), [data, s.recurring_bills, s.today]);

  const [exporting, setExporting] = useState(false);
  async function exportXlsx() {
    setExporting(true);
    try {
      const blob = await buildXlsx(rows, s.categories, s.memberName, monthName(month));
      const r = await deliverFile(blob, `casa-em-dia-${month}.xlsx`);
      if (r === 'downloaded') s.toast('Planilha baixada (veja em Downloads)');
    } catch (err) {
      console.error(err);
      alert('Não deu para gerar a planilha. Tente de novo.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="page">
      <PageHead title="Relatórios" back="/mais" />
      <MonthPicker value={month} onChange={setMonth} label={monthName(month)} />
      <div className="section">
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'tudo', label: 'Tudo' }, { value: 'casa', label: 'Casa' }, { value: 'pessoal', label: 'Pessoal' }]} />
      </div>

      <section className="card hero section">
        <div className="muted" style={{ fontWeight: 700 }}>Gastos de {monthName(month)}</div>
        <div className="big" data-testid="total-mes">{brl(total)}</div>
        <div className="small muted">
          Pago {brl(paid)} · pendente {brl(Math.round((total - paid) * 100) / 100)}
        </div>
        {delta != null && (
          <div className="small" style={{ marginTop: 4, fontWeight: 700 }}>
            {delta > 0 ? '▲' : delta < 0 ? '▼' : '='} {Math.abs(Math.round(delta * 100))}% {delta > 0 ? 'a mais' : delta < 0 ? 'a menos' : ''} que {monthName(shiftMonth(month, -1))} ({brl(prevTotal)})
          </div>
        )}
        <p className="hint" style={{ marginBottom: 0 }}>Compras no cartão contam no mês em que a fatura vence.</p>
      </section>

      <section className="card">
        <h2>Por categoria</h2>
        <BarList groups={cats} />
      </section>

      <section className="card">
        <h2>Por cartão e forma de pagamento</h2>
        <BarList groups={payments} />
      </section>

      <section className="card">
        <h2>Por pessoa</h2>
        <BarList groups={people} />
        <p className="hint" style={{ marginBottom: 0 }}>“Contas da casa” são as contas fixas e avulsas (energia, água…), que não têm um comprador.</p>
      </section>

      <section className="card">
        <h2>Comparação com meses anteriores</h2>
        <div className="cols-wrap">
          <Columns
            key={month}
            series={['Gastos']}
            selectedKey={month}
            cols={history.map((h) => ({ key: h.key, label: monthShort(h.key), values: [h.amount], highlight: h.key === month }))}
          />
        </div>
        {avg > 0 && <p className="small muted" style={{ margin: '8px 0 0' }}>Média dos 5 meses anteriores: {brl(avg)}</p>}
      </section>

      <section className="card">
        <h2>Previsão dos próximos meses</h2>
        <p className="hint" style={{ marginTop: -6 }}>Parcelas e faturas já lançadas + contas fixas previstas. Novas compras vão somar a isso.</p>
        <div className="cols-wrap">
          <Columns
            series={['Cartões e parcelas', 'Contas fixas']}
            selectedKey={next[0]?.key}
            cols={next.map((m) => ({ key: m.key, label: monthShort(m.key), values: [m.compras, m.contas] }))}
          />
        </div>
        <details style={{ marginTop: 8 }}>
          <summary className="link-btn" style={{ display: 'inline-block' }}>Ver em tabela</summary>
          <table className="data">
            <thead><tr><th>Mês</th><th>Parcelas</th><th>Contas</th><th>Total</th></tr></thead>
            <tbody>
              {next.map((m) => (
                <tr key={m.key}><td>{monthShort(m.key)}</td><td className="v">{brl(m.compras)}</td><td className="v">{brl(m.contas)}</td><td className="v"><strong>{brl(m.total)}</strong></td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section className="card">
        <h2>Lançamentos do mês</h2>
        <button className="btn primary block" onClick={exportXlsx} disabled={rows.length === 0 || exporting}>
          <Icon name="upload" /> {exporting ? 'Gerando planilha…' : 'Baixar planilha (Excel)'}
        </button>
        {rows.length === 0 && <p className="hint">Sem lançamentos neste mês. Troque o mês lá em cima.</p>}
        <details style={{ marginTop: 8 }}>
          <summary className="link-btn" style={{ display: 'inline-block' }}>Ver os {rows.length} lançamentos</summary>
          <table className="data">
            <thead><tr><th>Venc.</th><th>Descrição</th><th style={{ textAlign: 'right' }}>Valor</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{fmtDay(r.date)}</td>
                  <td>
                    {r.description}{r.installment && ` (${r.installment})`}
                    <div className="small muted">{r.payment}{r.paid ? ' · pago' : ''}</div>
                  </td>
                  <td className="v">{brl(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
    </main>
  );
}
