'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStore } from '@/lib/store';
import { buildInstallments, statementFor } from '@/lib/finance';
import { brl, moneyInput, parseMoney } from '@/lib/money';
import { fmtDate, makeDate, monthKey, parse, shiftMonth } from '@/lib/dates';
import { deletePurchase, savePurchase } from '@/lib/actions';
import { supabase, errorMessage } from '@/lib/supabase';
import { Chips, Field, MoneyInput, PageHead, Segmented } from '@/components/ui';
import { CardDates, cardFieldsFromDates, nextCardDates } from '@/components/CardDates';
import type { Card, Method } from '@/lib/types';

export default function Page() {
  return (
    <Suspense>
      <NewPurchase />
    </Suspense>
  );
}

const NEW_CARD = 'novo-cartao';
const CARD_COLORS = ['#820ad1', '#11c76f', '#00b1ea', '#1e3a8a', '#e4002b', '#e6007e', '#f59e0b', '#334155'];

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
  const [pay, setPay] = useState<string | null>(null); // "card:<id>" | NEW_CARD | método
  const [parcelado, setParcelado] = useState<'avista' | 'parcelado'>('avista');
  const [count, setCount] = useState(2);
  const [boughtBy, setBoughtBy] = useState(s.me!.user_id);
  const [scope, setScope] = useState<'casa' | 'pessoal'>(params.get('escopo') === 'pessoal' ? 'pessoal' : 'casa');
  // Cartão: datas de fechamento e vencimento (podem ser ajustadas aqui mesmo)
  const [closing, setClosing] = useState('');
  const [due, setDue] = useState('');
  const [newCardName, setNewCardName] = useState('');
  const [fatura, setFatura] = useState<string | null>(null); // vencimento escolhido; null = automático
  const prevCardRef = useRef<string | null | undefined>(undefined);
  // Pix, dinheiro, boleto: pagar depois (com vencimento) ou já pago
  const [when, setWhen] = useState<'depois' | 'pago'>('depois');
  const [payDate, setPayDate] = useState(s.today);
  // Parcelas ajustadas à mão (valor e vencimento de cada uma); null = cálculo automático
  const [custom, setCustom] = useState<{ amount: string; due: string }[] | null>(null);
  const customInit = useRef<string | null>(null);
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
      setFatura(editing.method === 'card' ? editing.first_due_date ?? null : null);
      const later = editing.method === 'boleto' || !!editing.pay_later;
      setWhen(later ? 'depois' : 'pago');
      const first = s.installments.filter((i) => i.purchase_id === editing.id).sort((a, b) => a.number - b.number)[0];
      setPayDate(later ? editing.first_due_date ?? first?.due_date ?? editing.purchase_date : editing.purchase_date);
    } else {
      const cat = params.get('categoria');
      if (cat) setCategoryId(s.categories.find((c) => c.name.toLowerCase() === cat.toLowerCase())?.id ?? null);
      // Vindo do Mercado: total do carrinho, local e data já preenchidos
      const v = Number(params.get('valor'));
      if (v > 0) setAmount(moneyInput(v));
      const d = params.get('descricao');
      if (d) setDescription(d);
      const dt = params.get('data');
      if (dt && /^\d{4}-\d{2}-\d{2}$/.test(dt)) setDate(dt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);

  const fromMarket = params.get('mercado') === '1';
  const marketNotes = fromMarket
    ? s.shopping_items
        .filter((i) => i.checked)
        .map((i) => `${String(Number(i.qty)).replace('.', ',')}x ${i.name}${i.unit_price != null ? ` ${brl(Number(i.unit_price) * Number(i.qty))}` : ''}`)
        .join('; ') || null
    : null;

  const isNewCard = pay === NEW_CARD;
  const method: Method | null = pay ? (pay.startsWith('card:') || isNewCard ? 'card' : (pay as Method)) : null;
  const savedCard = pay?.startsWith('card:') ? s.cardById.get(pay.slice(5)) ?? null : null;

  // Ao escolher um cartão, mostra as datas da próxima fatura dele
  useEffect(() => {
    const d = nextCardDates(savedCard, s.today);
    setClosing(d.closing);
    setDue(d.due);
    // Só volta para a fatura automática quando a pessoa troca de cartão
    // (ao abrir uma compra para editar, mantém a fatura que foi escolhida)
    const id = isNewCard ? 'novo' : savedCard?.id ?? null;
    const prev = prevCardRef.current;
    prevCardRef.current = id;
    if (prev !== undefined && prev !== id && !(editing && id === editing.card_id && prev === null)) setFatura(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedCard?.id, isNewCard]);

  const dates = cardFieldsFromDates(closing, due);
  // Cartão "em uso" para os cálculos: o salvo com as datas da tela, ou o novo
  const card: Pick<Card, 'id' | 'closing_day' | 'due_day' | 'due_offset'> | null =
    method === 'card' && dates.valid
      ? { id: savedCard?.id ?? 'novo', closing_day: dates.closing_day, due_day: dates.due_day, due_offset: dates.due_offset }
      : null;
  const datesChanged =
    !!savedCard && dates.valid &&
    (savedCard.closing_day !== dates.closing_day || savedCard.due_day !== dates.due_day || (savedCard.due_offset ?? null) !== dates.due_offset);

  const payLater = method !== 'card' && (method === 'boleto' || when === 'depois');
  const canInstall = method === 'card' || payLater;
  const n = canInstall && parcelado === 'parcelado' ? count : 1;
  const value = parseMoney(amount);

  // Fatura: a automática (pelo fechamento do cartão) e as vizinhas, para a pessoa poder escolher
  const autoDue = card ? statementFor(date, card.closing_day!, card.due_day!, card.due_offset).dueDate : null;
  const faturaOptions = useMemo(() => {
    if (!autoDue || !card) return [];
    const { y, m } = parse(autoDue);
    const opts = [-1, 0, 1, 2, 3].map((k) => makeDate(y, m + k, card.due_day!));
    if (fatura && !opts.includes(fatura)) opts.push(fatura);
    return opts.sort();
  }, [autoDue, card, fatura]);
  const chosenDue = method === 'card' && fatura && fatura !== autoDue ? fatura : null;
  const firstDue = method === 'card' ? chosenDue : payLater ? payDate : null;

  const preview = useMemo(() => {
    if (!method || Number.isNaN(value) || value <= 0) return null;
    if (method === 'card' && !card) return null;
    try {
      return buildInstallments({ amount: value, count: n, purchaseDate: date, method, card, firstDue, payLater });
    } catch {
      return null;
    }
  }, [method, value, n, date, card, firstDue, payLater]);

  // Ao abrir uma compra que teve parcelas ajustadas à mão, mostra os valores e datas que estão salvos
  const existing = useMemo(
    () => (editing ? s.installments.filter((i) => i.purchase_id === editing.id).sort((a, b) => a.number - b.number) : []),
    [editing, s.installments],
  );
  useEffect(() => {
    if (!editing || !preview || customInit.current === editing.id) return;
    customInit.current = editing.id;
    const differs =
      existing.length === preview.length &&
      existing.some((e, i) => Math.round(Number(e.amount) * 100) !== Math.round(preview[i].amount * 100) || e.due_date !== preview[i].due_date);
    if (differs) setCustom(existing.map((e) => ({ amount: moneyInput(Number(e.amount)), due: e.due_date })));
  }, [editing, preview, existing]);
  // Mudou o número de parcelas: volta para o cálculo automático
  useEffect(() => {
    if (custom && custom.length !== n) setCustom(null);
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  function startCustom() {
    if (!preview) return;
    const same = existing.length === preview.length;
    setCustom(preview.map((r, i) => ({
      amount: moneyInput(same && editing ? Number(existing[i].amount) : r.amount),
      due: same && editing ? existing[i].due_date : r.due_date,
    })));
  }
  function setCustomAt(i: number, patch: Partial<{ amount: string; due: string }>) {
    setCustom((c) => c && c.map((row, k) => (k === i ? { ...row, ...patch } : row)));
  }
  const customTotal = custom ? custom.reduce((t, r) => t + (parseMoney(r.amount) || 0), 0) : 0;
  // Vencimentos possíveis de uma parcela no cartão: as faturas dele
  const cardDueOptions = useMemo(() => {
    if (!card?.due_day) return [];
    const base = monthKey(s.today);
    const opts = new Set<string>();
    for (let k = -6; k <= 30; k++) {
      const { y, m } = parse(`${shiftMonth(base, k)}-01`);
      opts.add(makeDate(y, m, card.due_day));
    }
    custom?.forEach((r) => r.due && opts.add(r.due));
    return [...opts].sort();
  }, [card?.due_day, s.today, custom]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (Number.isNaN(value) || value <= 0) return setError('Informe o valor da compra.');
    if (!description.trim()) return setError('Escreva onde comprou ou o que foi (ex.: "Farmácia").');
    if (!method) return setError('Escolha como vai pagar.');
    if (isNewCard && !newCardName.trim()) return setError('Escreva o nome do cartão novo.');
    if (method === 'card' && !dates.filled) return setError('Informe quando o cartão fecha e quando vence.');
    if (method === 'card' && !dates.valid) return setError('O vencimento precisa ser depois do fechamento (até 2 meses depois).');
    if (payLater && !payDate) return setError('Informe a data do vencimento.');
    if (custom) {
      if (custom.some((r) => !(parseMoney(r.amount) > 0))) return setError('Informe o valor de todas as parcelas.');
      if (custom.some((r) => !r.due)) return setError('Informe o vencimento de todas as parcelas.');
      if (Math.round(customTotal * 100) !== Math.round(value * 100))
        return setError(`A soma das parcelas (${brl(customTotal)}) está diferente do valor total (${brl(value)}). Corrija uma delas.`);
    }
    setBusy(true);
    try {
      const sb = supabase();
      const cardFields = { closing_day: dates.closing_day, due_day: dates.due_day, due_offset: dates.due_offset };
      let useCard: Card | null = savedCard;
      if (isNewCard) {
        const color = CARD_COLORS[s.cards.length % CARD_COLORS.length];
        const res = await sb.from('cards').insert({ name: newCardName.trim(), holder_user_id: s.me!.user_id, color, ...cardFields }).select('*').single();
        if (res.error) throw res.error;
        useCard = res.data as Card;
      } else if (savedCard && (datesChanged || !savedCard.closing_day || !savedCard.due_day)) {
        const res = await sb.from('cards').update(cardFields).eq('id', savedCard.id);
        if (res.error) throw res.error;
        useCard = { ...savedCard, ...cardFields };
      }
      await savePurchase(
        {
          description: description.trim(),
          amount: value,
          purchase_date: date,
          category_id: categoryId,
          method,
          card_id: method === 'card' ? useCard?.id ?? null : null,
          installments_count: n,
          first_due_date: firstDue,
          pay_later: payLater,
          bought_by: boughtBy,
          scope,
          notes: fromMarket && !editing ? marketNotes : editing?.notes ?? null,
        },
        method === 'card' ? useCard : null,
        editing?.id,
        custom?.map((r) => ({ amount: parseMoney(r.amount), due_date: r.due })),
      );
      await s.reload('cards', 'purchases', 'installments');
      if (fromMarket && !editing) {
        // Itens que estavam no carrinho saem da lista (ficam anotados na compra)
        await supabase().from('shopping_items').delete().eq('checked', true);
        await s.reload('shopping_items');
      }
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

  const methodOptions = [
    ...cards.map((c) => ({ value: `card:${c.id}`, label: c.name, color: c.color })),
    { value: NEW_CARD, label: '+ Outro cartão' },
    { value: 'pix', label: 'Pix' },
    { value: 'cash', label: 'Dinheiro' },
    { value: 'boleto', label: 'Boleto / carnê' },
    ...(editing?.method === 'debit' ? [{ value: 'debit', label: 'Débito' }] : []),
  ];

  return (
    <main className="page">
      <PageHead
        title={editing ? 'Editar compra' : 'Nova compra'}
        back
        right={editing ? <button type="button" className="btn small danger" onClick={remove} disabled={busy}>Excluir</button> : undefined}
      />
      <form onSubmit={save}>
        <Field label="Valor total (R$)">
          <MoneyInput big value={amount} onChange={setAmount} />
        </Field>
        <Field label="Onde comprou / o que foi">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Farmácia, tênis do Pedro…" autoCapitalize="sentences" />
        </Field>
        <Field label="Data da compra" hint={fmtDate(date)}>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value || s.today)} />
        </Field>

        <div className="field">
          <span>Como vai pagar?</span>
          <Chips value={pay} onChange={setPay} options={methodOptions} />
        </div>

        {/* Cartão: datas de fechamento e vencimento aqui mesmo */}
        {method === 'card' && (
          <div className="card section" style={{ marginBottom: 16, background: 'var(--surface-2)' }}>
            {isNewCard && (
              <Field label="Nome do cartão">
                <input className="input" value={newCardName} onChange={(e) => setNewCardName(e.target.value)} placeholder="Ex.: Itaú, C&A…" />
              </Field>
            )}
            <CardDates closing={closing} due={due} onClosing={setClosing} onDue={setDue} />
            <p className="hint" style={{ marginTop: -6 }}>
              {isNewCard || !savedCard?.closing_day
                ? 'Veja no app do cartão quando a próxima fatura fecha e quando vence. Fica guardado para as próximas compras.'
                : datesChanged
                  ? 'As datas novas ficam guardadas no cartão ao salvar.'
                  : 'Datas da próxima fatura deste cartão. Se mudou, é só corrigir.'}
            </p>
          </div>
        )}

        {/* Pix, dinheiro, boleto: pagar depois ou já pago */}
        {method && method !== 'card' && (
          <div className="field">
            {method !== 'boleto' && (
              <Segmented value={when} onChange={setWhen} options={[{ value: 'depois', label: 'Pagar depois' }, { value: 'pago', label: 'Já paguei' }]} />
            )}
            {payLater && (
              <div style={{ marginTop: 12 }}>
                <Field label={n > 1 ? 'Vencimento da 1ª parcela' : 'Vencimento'} hint={fmtDate(payDate)}>
                  <input className="input" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value || s.today)} />
                </Field>
              </div>
            )}
          </div>
        )}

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

        {preview && !custom && (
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
            ) : payLater ? (
              <span>Fica <strong>a pagar</strong> em {fmtDate(preview[0].due_date)} (aparece no Início)</span>
            ) : (
              <span>Já conta como <strong>pago</strong> em {fmtDate(date)}</span>
            )}
          </div>
        )}

        {method === 'card' && !custom && faturaOptions.length > 0 && (
          <div className="field">
            <span>Em qual fatura entra? (toque para trocar)</span>
            <Chips
              value={chosenDue ?? autoDue}
              onChange={(v) => setFatura(v === autoDue ? null : v)}
              options={faturaOptions.map((d) => ({ value: d, label: `Vence ${fmtDate(d)}${d === autoDue ? ' (automática)' : ''}` }))}
            />
          </div>
        )}

        {preview && !custom && (
          <button type="button" className="btn block" style={{ marginBottom: 16 }} onClick={startCustom}>
            {preview.length > 1 ? 'Mudar valor ou vencimento de cada parcela' : 'Mudar valor ou vencimento'}
          </button>
        )}
        {custom && (
          <div className="card section" style={{ marginBottom: 16, background: 'var(--surface-2)' }}>
            <div className="row between" style={{ marginBottom: 8 }}>
              <strong>{custom.length > 1 ? 'Parcelas' : 'Pagamento'}</strong>
              <button type="button" className="link-btn" onClick={() => setCustom(null)}>Voltar ao automático</button>
            </div>
            {custom.map((r, i) => (
              <div key={i} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                <div style={{ width: 110 }}>
                  <Field label={custom.length > 1 ? `Parcela ${i + 1} (R$)` : 'Valor (R$)'}>
                    <MoneyInput value={r.amount} onChange={(v) => setCustomAt(i, { amount: v })} />
                  </Field>
                </div>
                <div className="grow">
                  {method === 'card' ? (
                    <label className="field">
                      <span>{custom.length > 1 ? `Fatura da parcela ${i + 1}` : 'Fatura'}</span>
                      <select className="input" value={r.due} onChange={(e) => setCustomAt(i, { due: e.target.value })}>
                        {cardDueOptions.map((d) => <option key={d} value={d}>Vence {fmtDate(d)}</option>)}
                      </select>
                    </label>
                  ) : (
                    <Field label={custom.length > 1 ? `Vencimento da parcela ${i + 1}` : 'Vencimento'}>
                      <input className="input" type="date" value={r.due} onChange={(e) => setCustomAt(i, { due: e.target.value })} />
                    </Field>
                  )}
                </div>
              </div>
            ))}
            <div className="small" style={{ color: Math.round(customTotal * 100) === Math.round((value || 0) * 100) ? 'var(--green-fg)' : 'var(--danger)' }}>
              Soma das parcelas: <strong>{brl(customTotal)}</strong>
              {Math.round(customTotal * 100) !== Math.round((value || 0) * 100) && <> · valor total: {brl(value || 0)}</>}
            </div>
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
          <button type="button" className="btn danger block" style={{ marginTop: 12 }} onClick={remove} disabled={busy}>Excluir compra</button>
        )}
        {editing?.notes && (
          <div className="card section" style={{ background: 'var(--surface-2)' }}>
            <strong className="small">Itens da compra</strong>
            <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {editing.notes.split('; ').map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </div>
        )}
        {editing && (
          <p className="small muted center">Lançada por {s.memberName(editing.created_by)}</p>
        )}
      </form>
    </main>
  );
}
