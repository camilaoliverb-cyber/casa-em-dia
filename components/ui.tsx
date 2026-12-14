'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { useStore } from '@/lib/store';
import { diffDays, fmtDate, relativeDays } from '@/lib/dates';
import { brl, moneyInput, parseMoney } from '@/lib/money';
import { statusOf, type Payable } from '@/lib/finance';
import { setPaid } from '@/lib/actions';
import { errorMessage } from '@/lib/supabase';

export function PageHead({ title, back, right }: { title: string; back?: string | true; right?: ReactNode }) {
  const router = useRouter();
  return (
    <header className="page-head">
      {back &&
        (back === true ? (
          <button className="back btn-reset" onClick={() => router.back()} aria-label="Voltar" style={{ background: 'none', border: 'none' }}>
            <Icon name="back" size={28} />
          </button>
        ) : (
          <Link className="back" href={back} aria-label="Voltar">
            <Icon name="back" size={28} />
          </Link>
        ))}
      <h1>{title}</h1>
      {right}
    </header>
  );
}

const NAV = [
  { href: '/', label: 'Início', icon: 'home' },
  { href: '/cartoes', label: 'Cartões', icon: 'card' },
  { href: '/mercado', label: 'Mercado', icon: 'cart' },
  { href: '/pessoal', label: 'Pessoal', icon: 'person' },
  { href: '/mais', label: 'Mais', icon: 'menu' },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Menu principal">
      <div className="nav-inner">
        {NAV.map((n) => {
          const active = n.href === '/' ? path === '/' : path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}>
              <Icon name={n.icon} />
              {n.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Fab({ href = '/nova-compra', label = 'Compra' }: { href?: string; label?: string }) {
  return (
    <Link className="fab" href={href}>
      <Icon name="plus" size={26} stroke={3} /> {label}
    </Link>
  );
}

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          <span className="grow">{t.text}</span>
          {t.action && <button onClick={t.action.run}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

/** Campo de valor em R$ que aceita "1.234,56" */
export function MoneyInput({ value, onChange, big, id, placeholder = '0,00' }: { value: string; onChange: (v: string) => void; big?: boolean; id?: string; placeholder?: string }) {
  return (
    <input
      id={id}
      className={`input ${big ? 'money' : ''}`}
      inputMode="decimal"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
      onBlur={() => {
        const n = parseMoney(value);
        if (!Number.isNaN(n)) onChange(moneyInput(n));
      }}
    />
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: ReactNode; color?: string }>;
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className="chips" role="group">
      {options.map((o) => (
        <button type="button" key={o.value} className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.color && <span className="dot" style={{ ['--c' as string]: o.color }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: Array<{ value: T; label: string }>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group">
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const STATUS_LABEL = { paid: 'Paga', overdue: 'Vencida', urgent: 'Urgente', soon: 'Em breve', later: '' } as const;

/** Linha de conta a pagar com a cor do prazo e botão de pagar com um toque */
export function PayableRow({ p, showDays = true }: { p: Payable; showDays?: boolean }) {
  const { today, session, toast, reload } = useStore();
  const [busy, setBusy] = useState(false);
  const status = statusOf(p, today);
  const days = diffDays(today, p.due_date);

  async function toggle() {
    if (!session) return;
    setBusy(true);
    try {
      await setPaid(p, !p.paid, today, session.user.id);
      await reload('statement_payments', 'bills', 'installments');
      if (!p.paid) {
        toast(`${p.title} marcada como paga`, {
          label: 'Desfazer',
          run: async () => {
            await setPaid(p, false, today, session.user.id);
            reload('statement_payments', 'bills', 'installments');
          },
        });
      }
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const href = p.kind === 'statement' ? `/cartoes/${p.card_id}` : p.kind === 'bill' ? `/contas?editar=${p.bill_id}` : undefined;
  const body = (
    <>
      <div className="ellipsis" style={{ fontWeight: 800 }}>{p.title}</div>
      <div className="small muted">
        {fmtDate(p.due_date)} · {p.paid ? `paga em ${fmtDate(p.paid_at)}` : showDays ? relativeDays(days) : p.subtitle}
      </div>
    </>
  );
  return (
    <div className={`list-item status status-${status}`}>
      {href ? (
        <Link href={href} className="grow">{body}</Link>
      ) : (
        <div className="grow">{body}</div>
      )}
      <div style={{ textAlign: 'right' }}>
        <div className="num" style={{ fontWeight: 800 }}>{brl(p.amount)}</div>
        {STATUS_LABEL[status] && <span className="badge">{STATUS_LABEL[status]}</span>}
      </div>
      <button className={`pay-btn ${p.paid ? 'done' : ''}`} onClick={toggle} disabled={busy} aria-label={p.paid ? `Desmarcar ${p.title}` : `Marcar ${p.title} como paga`}>
        {p.paid ? '✓ Paga' : 'Pagar'}
      </button>
    </div>
  );
}

export function StatusLegend() {
  return (
    <div className="legend">
      <span style={{ ['--c' as string]: 'var(--yellow-bar)' }}>até 15 dias</span>
      <span style={{ ['--c' as string]: 'var(--orange-bar)' }}>até 3 dias</span>
      <span style={{ ['--c' as string]: 'var(--red-bar)' }}>vencida</span>
      <span style={{ ['--c' as string]: 'var(--green-bar)' }}>paga</span>
    </div>
  );
}

export function MonthPicker({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="row between card" style={{ padding: 8 }}>
      <button className="btn small" onClick={() => onChange(shift(value, -1))} aria-label="Mês anterior">‹</button>
      <strong>{label}</strong>
      <button className="btn small" onClick={() => onChange(shift(value, 1))} aria-label="Próximo mês">›</button>
    </div>
  );
}
function shift(key: string, n: number) {
  const [y, m] = key.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty card">{children}</div>;
}
