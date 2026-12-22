'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { monthKey, monthStart, shiftMonth, todayISO } from './dates';
import type { Bill, Card, Category, Household, Installment, Invite, Member, Purchase, RecurringBill, ShoppingItem, StatementPayment } from './types';

type Tables = {
  households: Household[];
  household_members: Member[];
  household_invites: Invite[];
  categories: Category[];
  cards: Card[];
  purchases: Purchase[];
  installments: Installment[];
  statement_payments: StatementPayment[];
  recurring_bills: RecurringBill[];
  bills: Bill[];
  shopping_items: ShoppingItem[];
};
type TableName = keyof Tables;

const TABLES: TableName[] = [
  'households', 'household_members', 'household_invites', 'categories', 'cards', 'purchases',
  'installments', 'statement_payments', 'recurring_bills', 'bills', 'shopping_items',
];
const ORDER: Partial<Record<TableName, string>> = {
  categories: 'sort', cards: 'name', purchases: 'purchase_date', installments: 'due_date', bills: 'due_date', recurring_bills: 'due_day', shopping_items: 'created_at',
};

const empty: Tables = {
  households: [], household_members: [], household_invites: [], categories: [], cards: [], purchases: [],
  installments: [], statement_payments: [], recurring_bills: [], bills: [], shopping_items: [],
};

// ---------------------------------------------------------------------
// Sem internet: cópia dos dados no celular + fila das mudanças do Mercado
// ---------------------------------------------------------------------
export type ShopOp =
  | { k: 'insert'; rows: ShoppingItem[] }
  | { k: 'update'; id: string; patch: Partial<Pick<ShoppingItem, 'checked' | 'qty' | 'unit_price' | 'name'>> }
  | { k: 'delete'; ids: string[] };

const QUEUE_KEY = 'fila-mercado';
const cacheKey = (userId: string) => `dados-${userId}`;

function readQueue(): ShopOp[] {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch { return []; }
}
function writeQueue(q: ShopOp[]) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch { /* sem espaço */ }
}
/** Aplica as mudanças ainda não enviadas por cima da lista (para a tela já mostrar o que a pessoa fez) */
export function applyOps(items: ShoppingItem[], ops: ShopOp[]): ShoppingItem[] {
  let out = items;
  for (const op of ops) {
    if (op.k === 'insert') {
      const have = new Set(out.map((i) => i.id));
      out = [...out, ...op.rows.filter((r) => !have.has(r.id))];
    } else if (op.k === 'update') {
      out = out.map((i) => (i.id === op.id ? { ...i, ...op.patch } : i));
    } else {
      const del = new Set(op.ids);
      out = out.filter((i) => !del.has(i.id));
    }
  }
  return out;
}
function isNetworkError(e: unknown) {
  const msg = (e as { message?: string })?.message ?? String(e);
  return /fetch|network|abort|Load failed|timeout/i.test(msg) || (typeof navigator !== 'undefined' && !navigator.onLine);
}
function readCache(userId: string): Tables | null {
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    return raw ? { ...empty, ...JSON.parse(raw) } : null;
  } catch { return null; }
}

/** Busca todas as linhas (o Supabase entrega no máximo 1000 por vez) */
async function fetchAll<T>(table: TableName): Promise<T[]> {
  const out: T[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    let q = supabase().from(table).select('*').range(from, from + page - 1);
    const col = ORDER[table];
    if (col) q = q.order(col, { ascending: true });
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < page) break;
  }
  return out;
}

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

type Store = Tables & {
  session: Session | null;
  authReady: boolean;
  loading: boolean;
  error: string | null;
  /** Sem internet: mostrando a cópia salva no celular */
  offline: boolean;
  /** Mudanças do Mercado esperando a internet voltar */
  pending: number;
  shop: (op: ShopOp) => void;
  me: Member | null;
  household: Household | null;
  today: string;
  reload: (...tables: TableName[]) => Promise<void>;
  memberName: (userId: string | null | undefined) => string;
  categoryById: Map<string, Category>;
  cardById: Map<string, Card>;
  toast: (text: string, action?: Toast['action']) => void;
  toasts: Toast[];
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [tables, setTables] = useState<Tables>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(0);
  const flushing = useRef(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [today, setToday] = useState(todayISO());
  const toastId = useRef(0);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const reload = useCallback(async (...names: TableName[]) => {
    const list = names.length ? names : TABLES;
    try {
      const results = await Promise.all(list.map((t) => fetchAll(t)));
      setTables((prev) => {
        const next = { ...prev };
        list.forEach((t, i) => ((next as Record<string, unknown>)[t] = results[i]));
        // o que foi mexido no Mercado sem internet continua aparecendo até ser enviado
        next.shopping_items = applyOps(next.shopping_items, readQueue());
        return next;
      });
      setError(null);
      setOffline(false);
    } catch (e) {
      if (isNetworkError(e)) setOffline(true);
      setError((e as Error).message);
    }
  }, []);

  /** Envia as mudanças do Mercado que ficaram na fila */
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      let q = readQueue();
      while (q.length) {
        const op = q[0];
        const t = supabase().from('shopping_items');
        const res =
          op.k === 'insert'
            ? await t.upsert(op.rows.map((r) => ({ id: r.id, name: r.name, qty: r.qty, unit_price: r.unit_price, checked: r.checked })), { onConflict: 'id', ignoreDuplicates: true })
            : op.k === 'update'
              ? await t.update(op.patch).eq('id', op.id)
              : await t.delete().in('id', op.ids);
        if (res.error && isNetworkError(res.error)) {
          setOffline(true);
          break; // sem internet: tenta de novo depois
        }
        q = readQueue().slice(1);
        writeQueue(q);
      }
      setPending(readQueue().length);
    } finally {
      flushing.current = false;
    }
  }, []);

  const shop = useCallback((op: ShopOp) => {
    writeQueue([...readQueue(), op]);
    setPending(readQueue().length);
    setTables((prev) => ({ ...prev, shopping_items: applyOps(prev.shopping_items, [op]) }));
    flush();
  }, [flush]);

  const userId = session?.user.id;
  const accessToken = session?.access_token;
  useEffect(() => {
    if (!userId) {
      setTables(empty);
      setLoading(false);
      return;
    }
    let cancelled = false;
    // Abre na hora com a cópia salva no celular (funciona sem internet); depois atualiza
    const cached = readCache(userId);
    if (cached) {
      setTables({ ...cached, shopping_items: applyOps(cached.shopping_items, readQueue()) });
      setLoading(false);
    } else {
      setLoading(true);
    }
    setPending(readQueue().length);
    (async () => {
      try {
        // Gera as contas fixas do mês atual e dos próximos 2 meses (se falhar, segue e carrega o resto)
        const m = monthKey(todayISO());
        await supabase().rpc('ensure_bills', { p_from: monthStart(shiftMonth(m, -1)), p_to: monthStart(shiftMonth(m, 2)) });
      } catch { /* sem internet: o reload abaixo mostra o aviso */ }
      await flush();
      await reload();
      if (!cancelled) setLoading(false);
    })();

    // Tempo real: qualquer mudança feita pelo outro aparece na hora
    const pending = new Set<TableName>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Garante que o canal use o login da pessoa (senão as regras de segurança escondem os eventos)
    if (accessToken) supabase().realtime.setAuth(accessToken);
    const channel = supabase()
      .channel(`casa-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
        pending.add(payload.table as TableName);
        clearTimeout(timer);
        timer = setTimeout(() => {
          const names = [...pending];
          pending.clear();
          reload(...names);
        }, 300);
      })
      .subscribe();

    // Ao voltar para o app, atualiza tudo (e a data de hoje)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setToday(todayISO());
        flush().then(() => reload());
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    // Internet voltou: envia o que ficou na fila e atualiza
    const onOnline = () => { flush().then(() => reload()); };
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      cancelled = true;
      clearTimeout(timer);
      supabase().removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, reload, flush]);

  // Guarda uma cópia dos dados no celular para abrir sem internet
  useEffect(() => {
    if (!userId || loading) return;
    const t = setTimeout(() => {
      try { localStorage.setItem(cacheKey(userId), JSON.stringify(tables)); } catch { /* sem espaço: segue sem cópia */ }
    }, 500);
    return () => clearTimeout(t);
  }, [tables, userId, loading]);

  // Saiu da conta: apaga a cópia e a fila deste celular
  useEffect(() => {
    if (!authReady || session) return;
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('dados-')).forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem(QUEUE_KEY);
    } catch { /* ignora */ }
  }, [authReady, session]);

  const toast = useCallback((text: string, action?: Toast['action']) => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 3000);
  }, []);

  const value = useMemo<Store>(() => {
    const me = tables.household_members.find((m) => m.user_id === userId) ?? null;
    const members = new Map(tables.household_members.map((m) => [m.user_id, m.display_name]));
    return {
      ...tables,
      session,
      authReady,
      loading,
      error,
      offline,
      pending,
      shop,
      me,
      household: tables.households[0] ?? null,
      today,
      reload,
      memberName: (id) => (id ? members.get(id) ?? '—' : '—'),
      categoryById: new Map(tables.categories.map((c) => [c.id, c])),
      cardById: new Map(tables.cards.map((c) => [c.id, c])),
      toast,
      toasts,
    };
  }, [tables, session, authReady, loading, error, offline, pending, shop, userId, today, reload, toast, toasts]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fora do StoreProvider');
  return s;
}

/** Dados no formato usado pelos cálculos de lib/finance */
export function useFinanceData() {
  const s = useStore();
  return useMemo(
    () => ({ cards: s.cards, purchases: s.purchases, installments: s.installments, statementPayments: s.statement_payments, bills: s.bills }),
    [s.cards, s.purchases, s.installments, s.statement_payments, s.bills],
  );
}
