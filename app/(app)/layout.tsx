'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from '@/lib/store';
import { supabase, errorMessage } from '@/lib/supabase';
import { BottomNav, Toasts } from '@/components/ui';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, authReady, loading, me, error, offline } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (authReady && !session) router.replace('/login');
  }, [authReady, session, router]);

  // Se demorar demais, oferece tentar de novo (em vez de ficar só "Carregando…")
  const waiting = !authReady || !session || loading;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 12_000);
    return () => clearTimeout(t);
  }, [waiting]);

  if (waiting) {
    return (
      <div className="loading-screen" style={{ flexDirection: 'column', gap: 16, padding: 24, textAlign: 'center' }}>
        <div>Carregando…</div>
        {slow && <StuckHelp />}
      </div>
    );
  }
  if (!me && error) {
    return (
      <main className="page">
        <div className="card">
          <h2>Não deu para carregar</h2>
          <p>{errorMessage({ message: error })}</p>
          <StuckHelp />
        </div>
      </main>
    );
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
      {offline && (
        <div role="status" style={{ position: 'sticky', top: 0, zIndex: 20, background: 'var(--yellow-bg)', color: 'var(--yellow-fg)', padding: 'calc(env(safe-area-inset-top) + 6px) 12px 6px', fontSize: '0.875rem', fontWeight: 600, textAlign: 'center' }}>
          Sem internet: mostrando os dados salvos no celular. O Mercado funciona normal; o resto salva quando a internet voltar.
        </div>
      )}
      {children}
      <Toasts />
      <BottomNav />
    </>
  );
}

/** Ajuda quando o app não abre: tentar de novo ou entrar de novo */
function StuckHelp() {
  async function relogin() {
    try { await supabase().auth.signOut({ scope: 'local' }); } catch { /* segue mesmo assim */ }
    try { Object.keys(localStorage).filter((k) => k.startsWith('sb-')).forEach((k) => localStorage.removeItem(k)); } catch { /* ignora */ }
    location.href = '/login';
  }
  return (
    <div style={{ display: 'grid', gap: 10, width: '100%', maxWidth: 360 }}>
      <p className="small muted" style={{ margin: 0 }}>Está demorando. Confira se o celular está com internet.</p>
      <button className="btn primary block" onClick={() => location.reload()}>Tentar de novo</button>
      <button className="btn block" onClick={relogin}>Sair e entrar de novo</button>
    </div>
  );
}
