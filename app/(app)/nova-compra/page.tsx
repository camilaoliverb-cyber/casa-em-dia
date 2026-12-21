'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStore } from '@/lib/store';
import { buildInstallments, cardReady, statementFor } from '@/lib/finance';
import { brl, moneyInput, parseMoney } from '@/lib/money';
import { fmtDate, makeDate, parse } from '@/lib/dates';
import { deletePurchase, savePurchase } from '@/lib/actions';
import { errorMessage } from '@/lib/supabase';
import { Chips, Field, MoneyInput, PageHead, Segmented } from '@/components/ui';
import type { Method } from '@/lib/types';

export default function Page() {
  return (
    <Suspense>
      <NewPurchase />
    </Suspense>
  );
}

function NewPurchase() {
  const s = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get('id');
  const editing = editId ? s.purchases.find((p) => p.id === editId) : undefined;

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(s.today);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [pay, setPay] = useState<string | null>(null); // "card:<id>" | método
  const [parcelado, setParcelado] = useState<'avista' | 'parcelado'>('avista');
  const [count, setCount] = useState(2);
  const [boughtBy, setBoughtBy] = useState(s.me!.user_id);
  const [scope, setScope] = useState<'casa' | 'pessoal'>(params.get('escopo') === 'pessoal' ? 'pessoal' : 'casa');
  const [fatura, setFatura] = useState<string | null>(null); // vencimento escolhido; null = automático
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const categories = s.categories.filter((c) => !c.archived || c.id === editing?.category_id);
  const cards = s.cards.filter((c) => !c.archived || c.id === editing?.card_id);

  // Preenche ao editar ou com categoria sugerida
  useEffect(() => {
    if (editing) {
      setAmount(moneyInput(editing.amount));
      setDescription(editing.description);
      setDate(editing.purchase_date);
      setCategoryId(editing.category_id);
      setPay(editing.method === 'card' ? `card:${editing.card_id}` : editing.method);
      setParcelado(editing.installments_count > 1 ? 'parcelado' : 'avista');
      setCount(Math.max(2, editing.installments_count));
      setBoughtBy(editing.bought_by ?? s.me!.user_id);
      setScope(editing.scope);
      setFatura(editing.first_due_date ?? null);
    } else {
      const cat = params.get('categoria');
      if (cat) setCategoryId(s.categories.find((c) => c.name.toLowerCase() === cat.toLowerCase())?.id ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);

  const method: Method | null = pay ? (pay.startsWith('card:') ? 'card' : (pay as Method)) : null;
  const card = pay?.startsWith('card:') ? s.cardById.get(pay.slice(5)) ?? null : null;
  const canInstall = method === 'card' || method === 'boleto';
  const n = canInstall && parcelado === 'parcelado' ? count : 1;
  const value = parseMoney(amount);

  // Fatura: a automática (pelo fechamento do cartão) e as vizinhas, para a pessoa poder escolher
  const autoDue = method === 'card' && card && cardReady(card) ? statementFor(date, card.closing_day!, card.due_day!, card.due_offset).dueDate : null;
  const faturaOptions = useMemo(() => {
    if (!autoDue || !card) return [];
    const { y, m } = parse(autoDue);
    const opts = [-1, 0, 1, 2, 3].map((k) => makeDate(y, m + k, card.due_day!));
    if (fatura && !opts.includes(fatura)) opts.push(fatura);
    return opts.sort();
  }, [autoDue, card, fatura]);
  const chosenDue = method === 'card' && fatura && fatura !== autoDue ? fatura : null;

  const preview = useMemo(() => {
    if (!method || Number.isNaN(value) || value <= 0) return null;
    if (method === 'card' && !cardReady(card)) return null;
    try {
      return buildInstallments({ amount: value, count: n, purchaseDate: date, method, card, firstDue: chosenDue });
    } catch {
      return null;
    }
  }, [method, value, n, date, card, chosenDue]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (Number.isNaN(value) || value <= 0) return setError('Informe o valor da compra.');
    if (!description.trim()) return setError('Escreva uma descrição (ex.: "Farmácia").');
    if (!method) return setError('Escolha como foi pago.');
    if (method === 'card' && !cardReady(card)) return setError(`Antes, informe o dia de fechamento e de vencimento do cartão ${card?.name}.`);
    setBusy(true);
    try {
      await savePurchase(
        {
          description: description.trim(),
          amount: value,
          purchase_date: date,
          category_id: categoryId,
          method,
          card_id: card?.id ?? null,
          installments_count: n,
          first_due_date: chosenDue,
          bought_by: boughtBy,
          scope,
          notes: null,
        },
        card,
        editing?.id,
      );
      await s.reload('purchases', 'installments');
      s.toast(editing ? 'Compra atualizada' : 'Compra salva!');
      router.back();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing || !confirm(`Apagar a compra "${editing.description}" e todas as parcelas?`)) return;
    setBusy(true);
    try {
      await deletePurchase(editing.id);
      await s.reload('purchases', 'installments');
      s.toast('Compra apagada');
      router.back();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  if (editId && !editing) {
    return (
      <main className="page">
        <PageHead title="Compra" back />
        <p>Compra não encontrada.</p>
      </main>
    );
  }

  return (
    <main className="page">
      <PageHead title={editing ? 'Editar compra' : 'Nova compra'} back />
      <form onSubmit={save}>
        <Field label="Valor total (R$)">
          <MoneyInput big value={amount} onChange={setAmount} />
        </Field>
        <Field label="Descrição">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Farmácia, tênis do Pedro…" autoCapitalize="sentences" />
        </Field>
        <Field label="Data da compra" hint={fmtDate(date)}>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value || s.today)} />
        </Field>

        <div className="field">
          <span>Como pagou?</span>
          <Chips
            value={pay}
            onChange={setPay}
            options={[
              ...cards.map((c) => ({ value: `card:${c.id}`, label: c.name, color: c.color })),
              { value: 'pix', label: 'Pix' },
              { value: 'cash', label: 'Dinheiro' },
              { value: 'debit', label: 'Débito' },
              { value: 'boleto', label: 'Boleto / carnê' },
            ]}
          />
          {method === 'card' && card && !cardReady(card) && (
            <div className="info-box" style={{ marginTop: 8 }}>
              O cartão {card.name} ainda não tem dia de fechamento e vencimento. <Link href={`/cartoes/editar?id=${card.id}`} style={{ textDecoration: 'underline' }}>Completar agora</Link>
            </div>
          )}
        </div>

        {canInstall && (
          <div className="field">
            <span>Forma</span>
            <Segmented value={parcelado} onChange={setParcelado} options={[{ value: 'avista', label: 'À vista' }, { value: 'parcelado', label: 'Parcelado' }]} />
            {parcelado === 'parcelado' && (
              <div className="row" style={{ marginTop: 8 }}>
                <button type="button" className="btn" onClick={() => setCount((c) => Math.max(2, c - 1))} aria-label="Menos parcelas">−</button>
                <input className="input center" style={{ width: 90, fontWeight: 800 }} inputMode="numeric" value={count} onChange={(e) => setCount(Math.min(48, Math.max(2, Number(e.target.value.replace(/\D/g, '')) || 2)))} aria-label="Número de parcelas" />
                <button type="button" className="btn" onClick={() => setCount((c) => Math.min(48, c + 1))} aria-label="Mais parcelas">+</button>
                <span className="muted">parcelas</span>
              </div>
            )}
          </div>
        )}

        {faturaOptions.length > 0 && (
          <div className="field">
            <span>Em qual fatura entra?</span>
            <Chips
              value={chosenDue ?? autoDue}
              onChange={(v) => setFatura(v === autoDue ? null : v)}
              options={faturaOptions.map((d) => ({ value: d, label: `Vence ${fmtDate(d)}${d === autoDue ? ' (automática)' : ''}` }))}
            />
            <span className="hint">A automática segue o dia de fechamento do cartão. Mude se o banco colocou em outra fatura.</span>
          </div>
        )}

        {preview && (
          <div className="card" style={{ marginBottom: 16, background: 'var(--surface-2)' }}>
            {preview.length > 1 ? (
              <>
                <strong>{preview.length}x de {brl(preview[preview.length - 1].amount)}</strong>
                {preview[0].amount !== preview[preview.length - 1].amount && <span className="muted"> (1ª de {brl(preview[0].amount)})</span>}
                <div className="small muted">
                  {method === 'card' ? 'Primeira na fatura' : 'Primeira parcela'} de {fmtDate(preview[0].due_date)}, última em {fmtDate(preview[preview.length - 1].due_date)}
                </div>
              </>
            ) : method === 'card' ? (
              <span>Vai para a fatura que vence em <strong>{fmtDate(preview[0].due_date)}</strong></span>
            ) : method === 'boleto' ? (
              <span>Vence em <strong>{fmtDate(preview[0].due_date)}</strong> (aparece no Início)</span>
            ) : (
              <span>Já conta como <strong>pago</strong> em {fmtDate(date)}</span>
            )}
          </div>
        )}

        <div className="field">
          <span>Categoria</span>
          <Chips value={categoryId} onChange={setCategoryId} options={categories.map((c) => ({ value: c.id, label: c.name, color: c.color }))} />
        </div>

        <div className="field">
          <span>Quem comprou?</span>
          <Chips value={boughtBy} onChange={setBoughtBy} options={s.household_members.map((m) => ({ value: m.user_id, label: m.display_name }))} />
        </div>

        <div className="field">
          <span>É gasto</span>
          <Segmented value={scope} onChange={setScope} options={[{ value: 'casa', label: 'Da casa' }, { value: 'pessoal', label: 'Pessoal' }]} />
        </div>

        {error && <div className="error-box" role="alert">{error}</div>}
        <button className="btn primary block huge" disabled={busy}>{busy ? 'Salvando…' : 'Salvar compra'}</button>
        {editing && (
          <button type="button" className="btn danger block" style={{ marginTop: 12 }} onClick={remove} disabled={busy}>Apagar compra</button>
        )}
        {editing && (
          <p className="small muted center">Lançada por {s.memberName(editing.created_by)}</p>
        )}
      </form>
    </main>
  );
}
