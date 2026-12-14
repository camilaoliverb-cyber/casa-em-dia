'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { supabase, errorMessage } from '@/lib/supabase';
import { brl, sum } from '@/lib/money';
import { fmtDate, monthKey, monthName, shiftMonth } from '@/lib/dates';
import { Empty, Fab, PageHead } from '@/components/ui';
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

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const text = name.trim();
    if (!text) return;
    setName('');
    // aceita vários itens separados por vírgula
    const rows = text.split(/[,\n]/).map((t) => t.trim()).filter(Boolean).map((t) => ({ name: t }));
    const { error } = await supabase().from('shopping_items').insert(rows);
    if (error) s.toast(errorMessage(error));
    s.reload('shopping_items');
  }
  async function toggle(id: string, checked: boolean) {
    await supabase().from('shopping_items').update({ checked: !checked }).eq('id', id);
    s.reload('shopping_items');
  }
  async function clearChecked() {
    if (!confirm(`Tirar ${checkedCount} itens já comprados da lista?`)) return;
    await supabase().from('shopping_items').delete().eq('checked', true);
    s.reload('shopping_items');
  }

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
        <div className="list section">
          {items.length === 0 && <Empty>A lista está vazia. Os itens que um adicionar aparecem na hora para o outro.</Empty>}
          {items.map((i) => (
            <button key={i.id} className="list-item" onClick={() => toggle(i.id, i.checked)} style={i.checked ? { opacity: 0.55 } : undefined}>
              <span style={{ width: 28, height: 28, borderRadius: 8, border: '2px solid var(--primary)', display: 'grid', placeItems: 'center', background: i.checked ? 'var(--primary)' : 'transparent', color: 'var(--primary-text)', flex: 'none' }}>
                {i.checked && <Icon name="check" size={20} stroke={3} />}
              </span>
              <span className="grow" style={{ textDecoration: i.checked ? 'line-through' : undefined, fontWeight: 600 }}>{i.name}</span>
              <span className="small muted">{s.memberName(i.created_by)}</span>
            </button>
          ))}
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
      <Fab href="/nova-compra?categoria=Supermercado" label="Mercado" />
    </main>
  );
}
