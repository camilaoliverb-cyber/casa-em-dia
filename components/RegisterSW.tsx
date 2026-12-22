'use client';

import { useEffect } from 'react';
import { APP_VERSION } from '@/lib/version';

export function RegisterSW() {
  useEffect(() => {
    if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
      navigator.serviceWorker
        .register('/sw.js')
        .then(async (r) => {
          await r.update().catch(() => {});
          // guarda as telas desta versão para abrir sem internet
          const sw = (await navigator.serviceWorker.ready).active;
          sw?.postMessage({ type: 'warm' });
        })
        .catch(() => {});
    }
    // Se publicaram uma versão nova, recarrega o app (no celular ele fica aberto em segundo plano por dias)
    const mine = APP_VERSION;
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 30_000) return;
      last = Date.now();
      try {
        const r = await fetch('/api/versao', { cache: 'no-store' });
        const { v } = await r.json();
        // não recarrega no meio de um formulário: só se nada estiver sendo digitado
        const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
        // só recarrega uma vez por versão (nunca fica num ciclo de recarregar)
        if (v && mine !== 'dev' && v !== mine && !typing && sessionStorage.getItem('recarregou-para') !== v) {
          sessionStorage.setItem('recarregou-para', v);
          location.reload();
        }
      } catch { /* sem internet: tenta na próxima */ }
    };
    check();
    document.addEventListener('visibilitychange', check);
    const t = setInterval(check, 10 * 60_000);
    return () => { document.removeEventListener('visibilitychange', check); clearInterval(t); };
  }, []);
  return null;
}

/** Tema: 'claro' | 'escuro' | 'auto' */
export function applyTheme(t: string) {
  localStorage.setItem('tema', t);
  const dark = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
