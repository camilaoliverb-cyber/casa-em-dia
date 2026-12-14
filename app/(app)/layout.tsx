'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { BottomNav, Toasts } from '@/components/ui';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, authReady, loading, me, error } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (authReady && !session) router.replace('/login');
  }, [authReady, session, router]);

  if (!authReady || !session || loading) {
    return <div className="loading-screen">Carregando…</div>;
  }
  if (!me) {
    return (
      <main className="page">
        <div className="card">
          <h2>Sem acesso</h2>
          <p>{error ? `Erro: ${error}` : 'Sua conta ainda não está ligada a nenhuma casa.'}</p>
          <button className="btn block" onClick={() => supabase().auth.signOut()}>Sair</button>
        </div>
      </main>
    );
  }
  return (
    <>
      {children}
      <Toasts />
      <BottomNav />
    </>
  );
}
