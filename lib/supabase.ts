import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

const TIMEOUT_MS = 20_000;
function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit) {
  if (init?.signal || typeof AbortController === 'undefined') return fetch(input, init);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(t));
}

export function supabase() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY');
    client = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Sem a trava do navegador: no Android ela às vezes fica presa depois que o app fica em segundo plano,
        // e aí nada carrega. O app roda numa aba só, então a trava não faz falta.
        lock: async (_name: string, _timeout: number, fn: () => Promise<unknown>) => fn(),
      },
      // Se a internet travar, a busca desiste depois de 20 segundos (em vez de ficar carregando para sempre)
      global: { fetch: fetchWithTimeout },
    } as Parameters<typeof createClient>[2]);
  }
  return client;
}

/** Traduz as mensagens de erro mais comuns */
export function errorMessage(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail primeiro: abra o link que chegou na sua caixa de entrada.';
  if (/não foi convidado|Database error saving new user/i.test(msg)) return 'Este e-mail não tem permissão para usar o app.';
  if (/User already registered/i.test(msg)) return 'Este e-mail já tem conta. Use "Entrar".';
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/rate limit/i.test(msg)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  if (/Failed to fetch|NetworkError|Load failed|abort/i.test(msg)) return 'A internet está fraca ou caiu. Tente de novo.';
  return msg;
}
