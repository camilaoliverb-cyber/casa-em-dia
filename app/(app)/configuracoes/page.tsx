'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { supabase, errorMessage } from '@/lib/supabase';
import { applyTheme } from '@/components/RegisterSW';
import { Field, PageHead, Segmented } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { NotificationSettings } from '@/components/NotificationSettings';
import type { Category } from '@/lib/types';

const PALETTE = ['#16a34a', '#ea580c', '#0891b2', '#2563eb', '#db2777', '#dc2626', '#ca8a04', '#9333ea', '#0d9488', '#c026d3', '#64748b', '#78350f'];

export default function Configuracoes() {
  const s = useStore();
  const [theme, setTheme] = useState('auto');
  useEffect(() => setTheme(localStorage.getItem('tema') ?? 'auto'), []);

  return (
    <main className="page">
      <PageHead title="Configurações" back="/mais" />

      <section className="card">
        <h2>Aparência</h2>
        <Segmented
          value={theme}
          onChange={(t) => { setTheme(t); applyTheme(t); }}
          options={[{ value: 'claro', label: 'Claro' }, { value: 'escuro', label: 'Escuro' }, { value: 'auto', label: 'Automático' }]}
        />
      </section>

      <Profile />
      <Members />
      <Categories />

      <section className="card">
        <Link href="/cartoes" className="row between" style={{ minHeight: 44 }}>
          <strong>Cartões</strong><Icon name="chevron" />
        </Link>
        <hr style={{ margin: '8px 0' }} />
        <Link href="/contas" className="row between" style={{ minHeight: 44 }}>
          <strong>Contas fixas</strong><Icon name="chevron" />
        </Link>
      </section>

      <NotificationSettings />

      <section className="card">
        <Link href="/importar" className="row between" style={{ minHeight: 44 }}>
          <span><strong>Importar planilha</strong><div className="small muted">Trazer o histórico do Excel</div></span><Icon name="chevron" />
        </Link>
      </section>

      <button className="btn block section" onClick={() => supabase().auth.signOut()}>Sair da conta</button>
      <p className="center small muted">Conectado como {s.session?.user.email}</p>
    </main>
  );
}

function Profile() {
  const s = useStore();
  const [name, setName] = useState(s.me?.display_name ?? '');
  const [house, setHouse] = useState(s.household?.name ?? '');
  async function save() {
    const sb = supabase();
    const r1 = await sb.from('household_members').update({ display_name: name.trim() }).eq('user_id', s.me!.user_id);
    const r2 = await sb.from('households').update({ name: house.trim() }).eq('id', s.household!.id);
    const err = r1.error ?? r2.error;
    s.toast(err ? errorMessage(err) : 'Salvo!');
    s.reload('household_members', 'households');
  }
  return (
    <section className="card">
      <h2>Perfil</h2>
      <Field label="Meu nome"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Nome da casa"><input className="input" value={house} onChange={(e) => setHouse(e.target.value)} /></Field>
      <button className="btn primary block" onClick={save}>Salvar</button>
    </section>
  );
}

function Members() {
  const s = useStore();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const joined = new Set(s.household_members.map((m) => m.email));
  const pendingInvites = s.household_invites.filter((i) => !joined.has(i.email));

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !name.trim()) return;
    const { error } = await supabase().from('household_invites').insert({ email: email.trim().toLowerCase(), display_name: name.trim(), household_id: s.household!.id });
    s.toast(error ? errorMessage(error) : 'Convite criado. A pessoa já pode criar a conta com este e-mail.');
    setEmail('');
    setName('');
    s.reload('household_invites');
  }
  async function cancel(mail: string) {
    await supabase().from('household_invites').delete().eq('email', mail);
    s.reload('household_invites');
  }

  return (
    <section className="card">
      <h2>Membros da casa</h2>
      <div className="list">
        {s.household_members.map((m) => (
          <div key={m.user_id} className="row between">
            <div><strong>{m.display_name}</strong><div className="small muted">{m.email}</div></div>
            <span className="badge">Ativo</span>
          </div>
        ))}
        {pendingInvites.map((i) => (
          <div key={i.email} className="row between">
            <div><strong>{i.display_name}</strong><div className="small muted">{i.email}</div></div>
            <button className="btn small" onClick={() => cancel(i.email)}>Cancelar convite</button>
          </div>
        ))}
      </div>
      <p className="hint">Somente e-mails desta lista conseguem criar conta e ver os dados da casa.</p>
      <details>
        <summary className="link-btn" style={{ display: 'inline-block' }}>+ Convidar outra pessoa</summary>
        <form onSubmit={invite} style={{ marginTop: 8 }}>
          <Field label="Nome"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="E-mail"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <button className="btn primary block">Convidar</button>
        </form>
      </details>
    </section>
  );
}

function Categories() {
  const s = useStore();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]);

  function open(c: Category | 'new') {
    setEditing(c);
    setName(c === 'new' ? '' : c.name);
    setColor(c === 'new' ? PALETTE[s.categories.length % PALETTE.length] : c.color);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const sb = supabase();
    const r = editing === 'new'
      ? await sb.from('categories').insert({ name: name.trim(), color, sort: s.categories.length + 1 })
      : await sb.from('categories').update({ name: name.trim(), color }).eq('id', (editing as Category).id);
    if (r.error) s.toast(errorMessage(r.error));
    setEditing(null);
    s.reload('categories');
  }
  async function toggleArchive(c: Category) {
    await supabase().from('categories').update({ archived: !c.archived }).eq('id', c.id);
    setEditing(null);
    s.reload('categories');
  }

  return (
    <section className="card">
      <h2>Categorias</h2>
      <div className="chips">
        {s.categories.map((c) => (
          <button key={c.id} className="chip" onClick={() => open(c)} style={c.archived ? { opacity: 0.45, textDecoration: 'line-through' } : undefined}>
            <span className="dot" style={{ ['--c' as string]: c.color }} />{c.name}
          </button>
        ))}
        <button className="chip" onClick={() => open('new')}>+ Nova</button>
      </div>
      {editing && (
        <form onSubmit={save} style={{ marginTop: 16 }}>
          <Field label={editing === 'new' ? 'Nova categoria' : 'Nome da categoria'}>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <div className="chips" style={{ marginBottom: 12 }}>
            {PALETTE.map((col) => (
              <button key={col} type="button" className="chip" aria-label={`Cor ${col}`} aria-pressed={color === col} onClick={() => setColor(col)} style={{ background: col, width: 44, borderColor: color === col ? 'var(--text)' : col, borderWidth: 3 }} />
            ))}
          </div>
          <div className="row">
            <button className="btn primary grow">Salvar</button>
            {editing !== 'new' && (
              <button type="button" className="btn" onClick={() => toggleArchive(editing)}>{editing.archived ? 'Reativar' : 'Esconder'}</button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
