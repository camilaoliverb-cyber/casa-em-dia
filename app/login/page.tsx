'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, errorMessage } from '@/lib/supabase';
import { useStore } from '@/lib/store';
import { Field, Segmented } from '@/components/ui';

type Mode = 'entrar' | 'criar' | 'esqueci';

export default function LoginPage() {
  const { session, authReady } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (authReady && session) router.replace('/');
  }, [authReady, session, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    const sb = supabase();
    const mail = email.trim().toLowerCase();
    try {
      if (mode === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email: mail, password });
        if (error) throw error;
        router.replace('/');
      } else if (mode === 'criar') {
        const { data, error } = await sb.auth.signUp({ email: mail, password, options: { emailRedirectTo: `${location.origin}/` } });
        if (error) throw error;
        if (data.session) router.replace('/');
        else setInfo('Conta criada! Abra o e-mail que enviamos e toque no link de confirmação. Depois volte aqui e toque em "Entrar".');
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: `${location.origin}/redefinir-senha` });
        if (error) throw error;
        setInfo('Enviamos um link para criar uma nova senha. Confira seu e-mail.');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page" style={{ paddingBottom: 40 }}>
      <div className="center" style={{ margin: '24px 0 28px' }}>
        <img src="/icons/icon-192.png" alt="" width={88} height={88} style={{ borderRadius: 22 }} />
        <h1 style={{ marginTop: 12, fontSize: '2rem' }}>Casa em Dia</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>As contas da casa na palma da mão</p>
      </div>

      <div className="card">
        {mode !== 'esqueci' && (
          <div style={{ marginBottom: 20 }}>
            <Segmented<Mode>
              value={mode}
              onChange={(m) => { setMode(m); setError(''); setInfo(''); }}
              options={[{ value: 'entrar', label: 'Entrar' }, { value: 'criar', label: 'Primeiro acesso' }]}
            />
          </div>
        )}
        {mode === 'esqueci' && <h2>Esqueci minha senha</h2>}
        {mode === 'criar' && <p className="hint" style={{ marginTop: 0 }}>Use o e-mail cadastrado para a casa e escolha uma senha.</p>}

        <form onSubmit={submit}>
          <Field label="E-mail">
            <input className="input" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {mode !== 'esqueci' && (
            <Field label={mode === 'criar' ? 'Crie uma senha (mínimo 6 caracteres)' : 'Senha'}>
              <input className="input" type="password" autoComplete={mode === 'criar' ? 'new-password' : 'current-password'} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {error && <div className="error-box" role="alert">{error}</div>}
          {info && <div className="info-box">{info}</div>}
          <button className="btn primary block huge" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar minha conta' : 'Enviar link'}
          </button>
        </form>
        <div className="center" style={{ marginTop: 12 }}>
          {mode === 'esqueci' ? (
            <button className="link-btn" onClick={() => setMode('entrar')}>Voltar para entrar</button>
          ) : (
            <button className="link-btn" onClick={() => setMode('esqueci')}>Esqueci minha senha</button>
          )}
        </div>
      </div>
    </main>
  );
}
