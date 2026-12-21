'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useFinanceData, useStore } from '@/lib/store';
import { buildPayables } from '@/lib/finance';
import { brl, moneyInput, parseMoney, sum } from '@/lib/money';
import { fmtDate, monthKey, monthName, monthStart, monthEnd, shiftMonth, parse } from '@/lib/dates';
import { supabase, errorMessage } from '@/lib/supabase';
import { Chips, Empty, Field, MoneyInput, MonthPicker, PageHead, PayableRow } from '@/components/ui';
import { Icon } from '@/components/Icon';
import type { Bill, RecurringBill } from '@/lib/types';

const SUGESTOES: Array<[string, string]> = [
  ['Academia', 'Pessoal'], ['Babá', 'Filhos'], ['Internet / celular', 'Contas da casa'], ['Energia', 'Contas da casa'],
  ['Água', 'Contas da casa'], ['Consórcio', 'Casa'], ['Reforço escolar', 'Filhos'], ['Combustível', 'Transporte'],
  ['Plano de saúde', 'Saúde'], ['Mensalidade do curso', 'Filhos'], ['Escola', 'Filhos'],
];

type Editing = { kind: 'template'; item: RecurringBill | null; name?: string; category?: string } | { kind: 'bill'; item: Bill | null } | null;

export default function Page() {
  return <Suspense><Contas /></Suspense>;
}

function Contas() {
  const s = useStore();
  const data = useFinanceData();
  const params = useSearchParams();
  const router = useRouter();
  const [month, setMonth] = useState(monthKey(s.today));
  const [editing, setEditing] = useState<Editing>(null);

  // Abrir direto a conta tocada na tela de Início
  useEffect(() => {
    const id = params.get('editar');
    const bill = id ? s.bills.find((b) => b.id === id) : undefined;
    if (bill) {
      setMonth(monthKey(bill.due_date));
      setEditing({ kind: 'bill', item: bill });
      router.replace('/contas');
    }
  }, [params, s.bills, router]);

  // Garante que as contas fixas do mês escolhido existam
  useEffect(() => {
    if (month > monthKey(s.today)) {
      supabase().rpc('ensure_bills', { p_from: monthStart(month), p_to: monthStart(month) }).then(({ data }) => {
        if (data) s.reload('bills');
      });
    }
  }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  const payables = useMemo(
    () => buildPayables({ ...data, installments: [], statementPayments: [] }).filter((p) => monthKey(p.due_date) === month),
    [data, month],
  );
  const templates = s.recurring_bills.filter((r) => r.active);
  const existingNames = new Set(templates.map((t) => t.name.toLowerCase()));
  const total = sum(payables.map((p) => p.amount));
  const paid = sum(payables.filter((p) => p.paid).map((p) => p.amount));

  return (
    <main className="page">
      <PageHead title="Contas" back="/mais" />
      <MonthPicker value={month} onChange={setMonth} label={monthName(month)} />

      {editing && <EditForm editing={editing} month={month} onClose={() => setEditing(null)} />}

      <section className="section">
        <div className="row between" style={{ marginBottom: 8 }}>
          <span className="muted">Total {brl(total)} · pago {brl(paid)}</span>
        </div>
        <div className="list">
          {payables.length === 0 && <Empty>Nenhuma conta neste mês.</Empty>}
          {payables.map((p) => (
            <div key={p.key} onClickCapture={(e) => {
              // tocar no nome abre a edição desta conta do mês
              if ((e.target as HTMLElement).closest('a')) {
                e.preventDefault();
                setEditing({ kind: 'bill', item: s.bills.find((b) => b.id === p.bill_id) ?? null });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}>
              <PayableRow p={p} />
            </div>
          ))}
        </div>
        <button className="btn block section" onClick={() => { setEditing({ kind: 'bill', item: null }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
          <Icon name="plus" /> Conta só deste mês
        </button>
      </section>

      <section className="section">
        <h2>Contas fixas (entram todo mês)</h2>
        <div className="list">
          {templates.map((t) => (
            <button key={t.id} className="list-item" onClick={() => { setEditing({ kind: 'template', item: t }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
              <div className="grow">
                <strong>{t.name}</strong>
                <div className="small muted">Dia {t.due_day} · {s.categoryById.get(t.category_id ?? '')?.name ?? 'Sem categoria'}</div>
              </div>
              <span className="num" style={{ fontWeight: 700 }}>{brl(t.expected_amount)}</span>
            </button>
          ))}
        </div>
        <button className="btn primary block section" onClick={() => { setEditing({ kind: 'template', item: null }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
          <Icon name="plus" /> Nova conta fixa
        </button>
        <div className="section">
          <div className="small muted" style={{ marginBottom: 8 }}>Sugestões (toque para adicionar):</div>
          <div className="chips">
            {SUGESTOES.filter(([n]) => !existingNames.has(n.toLowerCase())).map(([n, cat]) => (
              <button key={n} className="chip" onClick={() => { setEditing({ kind: 'template', item: null, name: n, category: cat }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                + {n}
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function EditForm({ editing, month, onClose }: { editing: NonNullable<Editing>; month: string; onClose: () => void }) {
  const s = useStore();
  const isTemplate = editing.kind === 'template';
  const t = isTemplate ? (editing.item as RecurringBill | null) : null;
  const b = !isTemplate ? (editing.item as Bill | null) : null;
  const initialCat = isTemplate && editing.category ? s.categories.find((c) => c.name === editing.category)?.id ?? null : null;

  const [name, setName] = useState(t?.name ?? b?.description ?? (isTemplate ? editing.name ?? '' : ''));
  const [amount, setAmount] = useState(moneyInput(t?.expected_amount ?? b?.amount ?? null));
  const [day, setDay] = useState(String(t?.due_day ?? (b ? parse(b.due_date).d : '')));
  // Conta do mês: data completa (dia, mês e ano)
  const [dueDate, setDueDate] = useState(b?.due_date ?? (month === monthKey(s.today) ? s.today : monthStart(month)));
  // Conta fixa: a partir de qual mês começa
  const [start, setStart] = useState(monthKey(t?.start_month ?? monthStart(month < monthKey(s.today) ? monthKey(s.today) : month)));
  const [categoryId, setCategoryId] = useState<string | null>(t?.category_id ?? b?.category_id ?? initialCat);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const sb = supabase();
  const thisMonth = monthStart(monthKey(s.today));

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      await s.reload('recurring_bills', 'bills');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const ok = <T,>(r: { error: unknown; data?: T }) => {
    if (r.error) throw r.error;
    return r.data as T;
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const value = amount ? parseMoney(amount) : 0;
    const d = Number(day);
    if (!name.trim()) return setError('Informe o nome da conta.');
    if (isTemplate && !(d >= 1 && d <= 31)) return setError('Informe o dia do vencimento (1 a 31).');
    if (!isTemplate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return setError('Informe a data do vencimento.');
    if (Number.isNaN(value)) return setError('Valor inválido.');
    await run(async () => {
      if (isTemplate) {
        const row = { name: name.trim(), expected_amount: value, due_day: d, category_id: categoryId, start_month: monthStart(start) };
        if (t) {
          ok(await sb.from('recurring_bills').update(row).eq('id', t.id));
          // Atualiza as contas ainda não pagas deste mês em diante
          ok(await sb.from('bills').delete().eq('recurring_bill_id', t.id).is('paid_at', null).gte('due_date', thisMonth));
        } else {
          ok(await sb.from('recurring_bills').insert(row));
        }
        ok(await sb.rpc('ensure_bills', { p_from: thisMonth, p_to: monthStart(shiftMonth(start > monthKey(s.today) ? start : monthKey(s.today), 2)) }));
      } else {
        const row = { description: name.trim(), amount: value, due_date: dueDate, category_id: categoryId };
        if (b) ok(await sb.from('bills').update(row).eq('id', b.id));
        else ok(await sb.from('bills').insert(row));
      }
    });
  }

  // Apaga a conta fixa: some de todos os meses; as que já foram pagas continuam no histórico
  async function deleteTemplate(id: string, nome: string) {
    if (!confirm(`Apagar a conta fixa "${nome}"? Ela some de todos os meses. As que já foram pagas continuam no histórico.`)) return;
    await run(async () => {
      ok(await sb.from('recurring_bills').update({ active: false }).eq('id', id));
      ok(await sb.from('bills').delete().eq('recurring_bill_id', id).is('paid_at', null));
    });
  }

  async function removeBill() {
    if (!b) return;
    if (b.recurring_bill_id) {
      if (!confirm(`Tirar "${b.description}" só deste mês?`)) return;
      await run(async () => { ok(await sb.from('bills').update({ skipped: true }).eq('id', b.id)); });
    } else {
      if (!confirm(`Apagar "${b.description}"?`)) return;
      await run(async () => { ok(await sb.from('bills').delete().eq('id', b.id)); });
    }
  }

  const title = isTemplate ? (t ? 'Editar conta fixa' : 'Nova conta fixa') : b ? `Conta de ${monthName(monthKey(b.due_date))}` : `Conta de ${monthName(month)}`;

  return (
    <form className="card hero section" onSubmit={save}>
      <div className="row between"><h2 style={{ margin: 0 }}>{title}</h2><button type="button" className="link-btn" onClick={onClose}>Fechar</button></div>
      {b?.recurring_bill_id && <p className="hint">Mudanças aqui valem só para este mês. Para mudar todos os meses, edite a conta fixa lá embaixo.</p>}
      {isTemplate && <p className="hint">Esta conta aparece automaticamente em todos os meses. Para contas que mudam (energia, água), coloque um valor médio e ajuste o valor real em cada mês.</p>}
      <Field label="Nome"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow"><Field label={isTemplate ? 'Valor previsto' : 'Valor'}><MoneyInput value={amount} onChange={setAmount} /></Field></div>
        {isTemplate && <div style={{ width: 110 }}><Field label="Dia venc."><input className="input" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} /></Field></div>}
      </div>
      {!isTemplate && (
        <Field label="Vencimento" hint={b?.recurring_bill_id ? `${fmtDate(dueDate)} · conta fixa: muda só o dia dentro deste mês` : fmtDate(dueDate)}>
          <input
            className="input"
            type="date"
            value={dueDate}
            min={b?.recurring_bill_id ? monthStart(monthKey(b.due_date)) : undefined}
            max={b?.recurring_bill_id ? monthEnd(monthKey(b.due_date)) : undefined}
            onChange={(e) => e.target.value && setDueDate(e.target.value)}
          />
        </Field>
      )}
      {isTemplate && (
        <div className="field"><span>Começa em</span>
          <Chips
            value={start}
            onChange={setStart}
            options={[...new Set([monthKey(t?.start_month ?? s.today), ...[0, 1, 2, 3].map((k) => shiftMonth(monthKey(s.today), k))])]
              .sort()
              .map((k) => ({ value: k, label: monthName(k) }))}
          />
        </div>
      )}
      <div className="field"><span>Categoria</span>
        <Chips value={categoryId} onChange={setCategoryId} options={s.categories.filter((c) => !c.archived).map((c) => ({ value: c.id, label: c.name, color: c.color }))} />
      </div>
      {error && <div className="error-box">{error}</div>}
      <button className="btn primary block huge" disabled={busy}>Salvar</button>
      {t && <button type="button" className="btn danger block" style={{ marginTop: 12 }} onClick={() => deleteTemplate(t.id, t.name)} disabled={busy}>Apagar conta fixa</button>}
      {b && <button type="button" className="btn danger block" style={{ marginTop: 12 }} onClick={removeBill} disabled={busy}>{b.recurring_bill_id ? 'Tirar só deste mês' : 'Apagar conta'}</button>}
      {b?.recurring_bill_id && (
        <button type="button" className="btn danger block" style={{ marginTop: 12 }} onClick={() => deleteTemplate(b.recurring_bill_id!, b.description)} disabled={busy}>Apagar conta fixa (todos os meses)</button>
      )}
    </form>
  );
}
