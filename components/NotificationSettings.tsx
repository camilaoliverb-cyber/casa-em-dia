'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { supabase, errorMessage } from '@/lib/supabase';

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

type State = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function NotificationSettings() {
  const s = useStore();
  const [state, setState] = useState<State>('checking');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (isIOS() && !isStandalone()) return setState('ios-install');
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? 'on' : 'off');
    })();
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error('Notificações ainda não configuradas no servidor (falta a chave VAPID).');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setState(perm === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
      const json = sub.toJSON();
      const { error } = await supabase().from('push_subscriptions').upsert(
        { endpoint: sub.endpoint, p256dh: json.keys!.p256dh, auth: json.keys!.auth, device: navigator.userAgent.slice(0, 200) },
        { onConflict: 'endpoint' },
      );
      if (error) throw error;
      setState('on');
      await test();
    } catch (e) {
      s.toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await supabase().from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
    setState('off');
    setBusy(false);
  }

  async function test() {
    const token = s.session?.access_token;
    const r = await fetch('/api/push/teste', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    s.toast(r.ok && j.sent > 0 ? 'Notificação de teste enviada!' : 'Não consegui enviar o teste. Tente desativar e ativar de novo.');
  }

  async function setPref(field: 'notify_push' | 'notify_email', value: boolean) {
    const { error } = await supabase().from('household_members').update({ [field]: value }).eq('user_id', s.me!.user_id);
    if (error) s.toast(errorMessage(error));
    s.reload('household_members');
  }

  const me = s.me as typeof s.me;

  return (
    <section className="card">
      <h2>Notificações</h2>
      <p className="small muted" style={{ marginTop: -4 }}>Avisos 15, 7 e 3 dias antes de cada vencimento e no dia, todos os dias por volta das 8h.</p>

      {state === 'ios-install' && (
        <div className="info-box">
          <strong>No iPhone, instale o app primeiro:</strong> no Safari, toque em <strong>Compartilhar</strong> (quadrado com seta) → <strong>Adicionar à Tela de Início</strong>. Depois abra o Casa em Dia pelo ícone e volte aqui.
        </div>
      )}
      {state === 'unsupported' && <div className="info-box">Este navegador não aceita notificações. No Android use o Chrome; no iPhone, instale o app na tela de início.</div>}
      {state === 'denied' && (
        <div className="info-box">
          As notificações foram bloqueadas. Para liberar: nas <strong>Configurações do celular</strong> → <strong>Notificações</strong> → <strong>Casa em Dia</strong> (ou Chrome) → permitir. Depois volte aqui.
        </div>
      )}
      {state === 'off' && <button className="btn primary block huge" onClick={enable} disabled={busy}>🔔 Ativar notificações neste celular</button>}
      {state === 'on' && (
        <>
          <div className="row between" style={{ marginBottom: 12 }}>
            <strong style={{ color: 'var(--green-bar)' }}>✓ Ativadas neste celular</strong>
            <button className="btn small" onClick={test}>Enviar teste</button>
          </div>
          <button className="btn block small" onClick={disable} disabled={busy}>Desativar neste celular</button>
        </>
      )}

      <hr />
      <label className="row between" style={{ minHeight: 44 }}>
        <span>Receber no celular</span>
        <input type="checkbox" style={{ width: 26, height: 26 }} checked={me?.notify_push ?? true} onChange={(e) => setPref('notify_push', e.target.checked)} />
      </label>
      <label className="row between" style={{ minHeight: 44 }}>
        <span>Receber também por e-mail<br /><span className="small muted">{s.me?.email}</span></span>
        <input type="checkbox" style={{ width: 26, height: 26 }} checked={me?.notify_email ?? false} onChange={(e) => setPref('notify_email', e.target.checked)} />
      </label>
    </section>
  );
}
