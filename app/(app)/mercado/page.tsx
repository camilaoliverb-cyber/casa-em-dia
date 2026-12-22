'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { brl, moneyInput, parseMoney, sum } from '@/lib/money';
import { fmtDate, monthKey, monthName, shiftMonth } from '@/lib/dates';
import { Empty, Field, MoneyInput, PageHead } from '@/components/ui';
import type { ShoppingItem } from '@/lib/types';
import { Icon } from '@/components/Icon';

export default function Mercado() {
  const s = useStore();
  const [name, setName] = useState('');
  const key = monthKey(s.today);
  const cat = s.categories.find((c) => c.name.toLowerCase() === 'supermercado');

  const { thisMonth, lastMonth, purchases } = useMemo(() => {
    const list = s.purchases.filter((p) => cat && p.category_id === cat.id);
    return {
      purchases: list.filter((p) => monthKey(p.purchase_date) === key).sort((a, b) => b.purchase_date.localeCompare(a.purchase_date)),
      thisMonth: sum(list.filter((p) => monthKey(p.purchase_date) === key).map((p) => p.amount)),
      lastMonth: sum(list.filter((p) => monthKey(p.purchase_date) === shiftMonth(key, -1)).map((p) => p.amount)),
    };
  }, [s.purchases, cat, key]);

  const items = [...s.shopping_items].sort((a, b) => Number(a.checked) - Number(b.checked) || b.created_at.localeCompare(a.created_at));
  const checkedCount = items.filter((i) => i.checked).length;
  const line = (i: ShoppingItem) => (i.unit_price == null ? 0 : Math.round(Number(i.unit_price) * Number(i.qty) * 100) / 100);
  const cartTotal = sum(items.filter((i) => i.checked).map(line));
  const listTotal = sum(items.map(line));
  const noPrice = items.filter((i) => i.unit_price == null).length;

  // Onde e quando está comprando (fica guardado neste celular até finalizar)
  const [place, setPlace] = useState('');
  const [when, setWhen] = useState(s.today);
  useEffect(() => {
    setPlace(localStorage.getItem('mercado-local') ?? '');
    setWhen(localStorage.getItem('mercado-data') || s.today);
  }, [s.today]);
  useEffect(() => { localStorage.setItem('mercado-local', place); }, [place]);
  useEffect(() => { localStorage.setItem('mercado-data', when); }, [when]);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const text = name.trim();
    if (!text) return;
    setName('');
    // aceita vários itens separados por vírgula; "2 leite" já entra com quantidade 2
    const now = new Date().toISOString();
    const rows: ShoppingItem[] = text.split(/[,\n]/).map((t) => t.trim()).filter(Boolean).map((t) => {
      const m = t.match(/^(\d+(?:[.,]\d+)?)\s*(?:x\s*)?(.+)$/i);
      return {
        id: newId(),
        name: m ? m[2].trim() : t,
        qty: m ? Number(m[1].replace(',', '.')) || 1 : 1,
        unit_price: null,
        checked: false,
        quantity: null,
        created_by: s.me?.user_id ?? null,
        created_at: now,
      };
    });
    s.shop({ k: 'insert', rows });
  }
  function update(id: string, patch: Partial<Pick<ShoppingItem, 'checked' | 'qty' | 'unit_price'>>) {
    s.shop({ k: 'update', id, patch });
  }
  function removeItem(i: ShoppingItem) {
    if (!confirm(`Tirar "${i.name}" da lista?`)) return;
    s.shop({ k: 'delete', ids: [i.id] });
  }
  function clearChecked() {
    if (!confirm(`Tirar ${checkedCount} itens já comprados da lista?`)) return;
    s.shop({ k: 'delete', ids: items.filter((i) => i.checked).map((i) => i.id) });
  }
  const finishHref =
    `/nova-compra?categoria=Supermercado&mercado=1&valor=${cartTotal}` +
    `&descricao=${encodeURIComponent(place.trim() || 'Mercado')}&data=${when}`;

  return (
    <main className="page">
      <PageHead title="Mercado" />
      <section className="card hero">
        <div className="muted" style={{ fontWeight: 700 }}>Supermercado em {monthName(key)}</div>
        <div className="big num">{brl(thisMonth)}</div>
        <div className="small muted">Mês passado: {brl(lastMonth)}</div>
        <Link href="/nova-compra?categoria=Supermercado" className="btn primary block section">
          <Icon name="plus" /> Registrar compra do mercado
        </Link>
      </section>

      <section className="section">
        <h2>Lista de compras</h2>
        <form onSubmit={add} className="row">
          <input className="input grow" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: arroz, leite, café" aria-label="Novo item" />
          <button className="btn primary" aria-label="Adicionar"><Icon name="plus" stroke={3} /></button>
        </form>
        <div className="section">
          <Field label="Onde está comprando"><input className="input" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Ex.: Atacadão, DB…" /></Field>
          <Field label="Data da compra" hint={fmtDate(when)}><input className="input" type="date" value={when} onChange={(e) => setWhen(e.target.value || s.today)} /></Field>
        </div>
        <p className="hint" style={{ marginTop: -6 }}>Coloque a quantidade e o preço de cada item. Ao pegar o item, toque no quadradinho: ele entra no carrinho e o total aparece no quadro azul.</p>
        {items.length > 0 && (
          <div className="card section" style={{ position: 'sticky', top: 'calc(env(safe-area-inset-top) + 4px)', zIndex: 5, border: '2px solid var(--primary)', padding: '10px 14px' }} data-testid="carrinho">
            <div className="row between" style={{ gap: 8 }}>
              <div>
                <div className="small muted" style={{ fontWeight: 700 }}>No carrinho ({checkedCount} {checkedCount === 1 ? 'item' : 'itens'})</div>
                <div className="num" style={{ fontSize: 26, fontWeight: 800 }} data-testid="total-carrinho">{brl(cartTotal)}</div>
              </div>
              <div className="small muted" style={{ textAlign: 'right' }}>
                Lista toda: <strong className="num">{brl(listTotal)}</strong>
                {noPrice > 0 && <><br />{noPrice} sem preço</>}
              </div>
            </div>
            {s.pending > 0 && <div className="small muted" style={{ marginTop: 6 }}>⏳ {s.pending} {s.pending === 1 ? 'mudança' : 'mudanças'} esperando a internet para enviar</div>}
            {checkedCount > 0 && cartTotal > 0 && (
              <Link href={finishHref} className="btn primary block" style={{ marginTop: 8 }}>
                <Icon name="check" /> Finalizar compra de {brl(cartTotal)}
              </Link>
            )}
          </div>
        )}
        <div className="list section">
          {items.length === 0 && <Empty>A lista está vazia. Os itens que um adicionar aparecem na hora para o outro.</Empty>}
          {items.map((i) => <ItemRow key={i.id} i={i} total={line(i)} onUpdate={update} onRemove={removeItem} who={s.memberName(i.created_by)} />)}
        </div>
        {checkedCount > 0 && <button className="btn block section" onClick={clearChecked}>Limpar itens marcados ({checkedCount})</button>}
      </section>

      {purchases.length > 0 && (
        <section className="section">
          <h2>Compras de mercado do mês</h2>
          <div className="list">
            {purchases.map((p) => (
              <Link key={p.id} href={`/nova-compra?id=${p.id}`} className="list-item">
                <div className="grow">
                  <div style={{ fontWeight: 700 }}>{p.description}</div>
                  <div className="small muted">{fmtDate(p.purchase_date)} · {s.memberName(p.bought_by)}</div>
                </div>
                <span className="num" style={{ fontWeight: 700 }}>{brl(p.amount)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function ItemRow({ i, total, who, onUpdate, onRemove }: {
  i: ShoppingItem;
  total: number;
  who: string;
  onUpdate: (id: string, patch: Partial<Pick<ShoppingItem, 'checked' | 'qty' | 'unit_price'>>) => void;
  onRemove: (i: ShoppingItem) => void;
}) {
  const qty = Number(i.qty) || 1;
  const fmtQty = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
  const [qtyText, setQtyText] = useState(fmtQty(qty));
  const [price, setPrice] = useState(i.unit_price == null ? '' : moneyInput(Number(i.unit_price)));
  // Atualiza quando o outro celular muda o item
  useEffect(() => setQtyText(fmtQty(qty)), [qty]);
  useEffect(() => setPrice(i.unit_price == null ? '' : moneyInput(Number(i.unit_price))), [i.unit_price]);

  function saveQty(n: number) {
    const v = Math.max(0.001, Math.round(n * 1000) / 1000);
    setQtyText(fmtQty(v));
    if (v !== qty) onUpdate(i.id, { qty: v });
  }
  function savePrice() {
    const v = price.trim() ? parseMoney(price) : null;
    if (v != null && (Number.isNaN(v) || v < 0)) return setPrice(i.unit_price == null ? '' : moneyInput(Number(i.unit_price)));
    if (v !== (i.unit_price == null ? null : Number(i.unit_price))) onUpdate(i.id, { unit_price: v });
  }

  return (
    <div className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8, minWidth: 0, opacity: i.checked ? 0.7 : undefined }}>
      <div className="row" style={{ gap: 10 }}>
        <button
          type="button"
          aria-label={i.checked ? `Tirar ${i.name} do carrinho` : `Pôr ${i.name} no carrinho`}
          aria-pressed={i.checked}
          onClick={() => onUpdate(i.id, { checked: !i.checked })}
          style={{ width: 32, height: 32, borderRadius: 8, border: '2px solid var(--primary)', display: 'grid', placeItems: 'center', background: i.checked ? 'var(--primary)' : 'transparent', color: 'var(--primary-text)', flex: 'none', cursor: 'pointer' }}
        >
          {i.checked && <Icon name="check" size={20} stroke={3} />}
        </button>
        <span className="grow" style={{ textDecoration: i.checked ? 'line-through' : undefined, fontWeight: 600 }}>{i.name}</span>
        <span className="small muted">{who}</span>
        <button type="button" className="link-btn" aria-label={`Tirar ${i.name} da lista`} onClick={() => onRemove(i)} style={{ fontSize: 20, padding: '0 4px' }}>×</button>
      </div>
      <div className="row" style={{ gap: 4, alignItems: 'center', minWidth: 0, flexWrap: 'nowrap' }}>
        <button type="button" className="btn small" style={{ minWidth: 36, padding: '0 8px' }} aria-label={`Menos ${i.name}`} onClick={() => saveQty(qty - 1 >= 1 ? qty - 1 : qty)}>−</button>
        <input
          className="input"
          style={{ width: 46, minWidth: 0, textAlign: 'center', padding: '8px 2px' }}
          inputMode="decimal"
          aria-label={`Quantidade de ${i.name}`}
          value={qtyText}
          onChange={(e) => setQtyText(e.target.value.replace(/[^\d,.]/g, ''))}
          onBlur={() => saveQty(Number(qtyText.replace(',', '.')) || qty)}
        />
        <button type="button" className="btn small" style={{ minWidth: 36, padding: '0 8px' }} aria-label={`Mais ${i.name}`} onClick={() => saveQty(qty + 1)}>+</button>
        <span className="muted">×</span>
        <div style={{ width: 84, minWidth: 0 }}>
          <input
            className="input"
            style={{ padding: '8px 6px', width: '100%' }}
            inputMode="decimal"
            placeholder="Preço"
            aria-label={`Preço de ${i.name}`}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            onBlur={savePrice}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          />
        </div>
        <span className="grow num" style={{ textAlign: 'right', fontWeight: 700, minWidth: 0, whiteSpace: 'nowrap' }}>{i.unit_price == null ? '' : brl(total)}</span>
      </div>
    </div>
  );
}

function newId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
