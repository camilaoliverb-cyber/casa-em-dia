'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, errorMessage } from '@/lib/supabase';
import { Field } from '@/components/ui';

export default function ResetPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase().auth.updateUser({ password });
    setBusy(false);
    if (error) setError(errorMessage(error));
    else router.replace('/');
  }

  return (
    <main className="page">
      <h1 style={{ marginBottom: 16 }}>Nova senha</h1>
      <form className="card" onSubmit={submit}>
        <Field label="Digite a nova senha (mínimo 6 caracteres)">
          <input className="input" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <div className="error-box">{error}</div>}
        <button className="btn primary block huge" disabled={busy}>Salvar senha</button>
      </form>
    </main>
  );
}
