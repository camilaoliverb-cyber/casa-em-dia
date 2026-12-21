'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStore } from '@/lib/store';
import { supabase, errorMessage } from '@/lib/supabase';
import { moneyInput, parseMoney } from '@/lib/money';
import { statementFor } from '@/lib/finance';
import { parse } from '@/lib/dates';
import { fmtDate } from '@/lib/dates';
import { Chips, Field, MoneyInput, PageHead } from '@/components/ui';

const COLORS = ['#820ad1', '#11c76f', '#00b1ea', '#1e3a8a', '#e4002b', '#e6007e', '#f59e0b', '#0f766e', '#334155'];

export default function Page() {
  return <Suspense><EditCard /></Suspense>;
}

function EditCard() {
  const s = useStore();
  const router = useRouter();
  const id = useSearchParams().get('id');
  const card = id ? s.cardById.get(id) : undefined;
  const [name, setName] = useState('');
  const [holder, setHolder] = useState<string | null>(null);
  const [closing, setClosing] = useState('');
  const [due, setDue] = useState('');
  const [limit, setLimit] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (card) {
      setName(card.name);
      setHolder(card.holder_user_id);
      if (card.closing_day && card.due_day) {
        // Mostra o próximo fechamento e o vencimento dessa fatura
        const next = statementFor(s.today, card.closing_day, card.due_day, card.due_offset);
        setClosing(next.closingDate);
        setDue(next.dueDate);
      }
      setLimit(card.credit_limit != null ? moneyInput(card.credit_limit) : '');
      setColor(card.color);
    }
  }, [card?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Datas completas (dia, mês e ano); guardamos o dia de cada uma e quantos meses há entre elas
  const pc = closing ? parse(closing) : null;
  const pd = due ? parse(due) : null;
  const c = pc?.d ?? 0;
  const d = pd?.d ?? 0;
  const offset = pc && pd ? pd.y * 12 + pd.m - (pc.y * 12 + pc.m) : -1;
  const valid = !!pc && !!pd && due > closing && offset >= 0 && offset <= 2;
  const example = valid ? statementFor(s.today, c, d, offset) : null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Informe o nome do cartão.');
    if (!pc || !pd) return setError('Informe a data do fechamento e a data do vencimento.');
    if (!valid) return setError('O vencimento precisa ser depois do fechamento (até 2 meses depois).');
    const lim = limit ? parseMoney(limit) : null;
    if (lim != null && Number.isNaN(lim)) return setError('Limite inválido.');
    setBusy(true);
    const row = { name: name.trim(), holder_user_id: holder, closing_day: c, due_day: d, due_offset: offset, credit_limit: lim, color };
    const daysChanged = card && (card.closing_day !== c || card.due_day !== d || (card.due_offset ?? null) !== offset);
    const res = card ? await supabase().from('cards').update(row).eq('id', card.id) : await supabase().from('cards').insert(row);
    if (res.error) {
      setBusy(false);
      return setError(errorMessage(res.error));
    }
    if (daysChanged && card.closing_day && card.due_day) {
      s.toast('Dias alterados. As compras já lançadas continuam nas faturas onde estavam.');
    }
    await s.reload('cards');
    router.back();
  }

  async function archive() {
    if (!card || !confirm(`Esconder o cartão ${card.name}? As compras antigas continuam guardadas.`)) return;
    await supabase().from('cards').update({ archived: true }).eq('id', card.id);
    await s.reload('cards');
    router.replace('/cartoes');
  }

  const hasPurchases = !!card && s.purchases.some((p) => p.card_id === card.id);
  async function removeCard() {
    if (!card) return;
    if (hasPurchases) {
      alert(`O cartão ${card.name} tem compras lançadas. Exclua as compras dele primeiro, ou use "Esconder cartão".`);
      return;
    }
    if (!confirm(`Excluir o cartão ${card.name}?`)) return;
    const res = await supabase().from('cards').delete().eq('id', card.id);
    if (res.error) return setError(errorMessage(res.error));
    await s.reload('cards');
    router.replace('/cartoes');
  }

  return (
    <main className="page">
      <PageHead
        title={card ? `Editar ${card.name}` : 'Novo cartão'}
        back
        right={card ? <button type="button" className="btn small danger" onClick={removeCard}>Excluir</button> : undefined}
      />
      <form onSubmit={save}>
        <Field label="Nome do cartão">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank" />
        </Field>
        <div className="field">
          <span>Titular</span>
          <Chips value={holder} onChange={setHolder} options={s.household_members.map((m) => ({ value: m.user_id, label: m.display_name }))} />
        </div>
        <div>
          <div className="grow">
            <Field label="Próximo fechamento" hint={fmtDate(closing)}>
              <input className="input" type="date" value={closing} onChange={(e) => setClosing(e.target.value)} />
            </Field>
          </div>
          <div className="grow">
            <Field label="Vencimento dessa fatura" hint={fmtDate(due)}>
              <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
          </div>
        </div>
        <p className="hint" style={{ marginTop: -8 }}>
          Onde encontrar: no app do cartão, abra a fatura. Aparece “fecha em” (ou “melhor dia de compra”) e “vence em”. Nos outros meses o app repete os mesmos dias.
        </p>
        {example && (
          <div className="card" style={{ background: 'var(--surface-2)', marginBottom: 16 }}>
            Uma compra feita hoje cai na fatura que fecha em <strong>{fmtDate(example.closingDate)}</strong> e vence em <strong>{fmtDate(example.dueDate)}</strong>.
          </div>
        )}
        <Field label="Limite total (opcional)">
          <MoneyInput value={limit} onChange={setLimit} />
        </Field>
        <div className="field">
          <span>Cor</span>
          <div className="chips">
            {COLORS.map((col) => (
              <button key={col} type="button" className="chip" aria-pressed={color === col} aria-label={`Cor ${col}`} onClick={() => setColor(col)} style={{ background: col, borderColor: color === col ? 'var(--text)' : col, width: 44, borderWidth: 3 }} />
            ))}
          </div>
        </div>
        {error && <div className="error-box">{error}</div>}
        <button className="btn primary block huge" disabled={busy}>Salvar cartão</button>
        {card && <button type="button" className="btn danger block" style={{ marginTop: 12 }} onClick={archive}>Esconder cartão</button>}
        {card && <button type="button" className="btn danger block" style={{ marginTop: 12 }} onClick={removeCard}>Excluir cartão</button>}
      </form>
    </main>
  );
}
