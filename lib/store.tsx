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
        return next;
      });
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const userId = session?.user.id;
  const accessToken = session?.access_token;
  useEffect(() => {
    if (!userId) {
      setTables(empty);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        // Gera as contas fixas do mês atual e dos próximos 2 meses (se falhar, segue e carrega o resto)
        const m = monthKey(todayISO());
        await supabase().rpc('ensure_bills', { p_from: monthStart(shiftMonth(m, -1)), p_to: monthStart(shiftMonth(m, 2)) });
      } catch { /* sem internet: o reload abaixo mostra o aviso */ }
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
        reload();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      supabase().removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, reload]);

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
  }, [tables, session, authReady, loading, error, userId, today, reload, toast, toasts]);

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
