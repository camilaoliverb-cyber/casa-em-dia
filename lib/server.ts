// Código que roda só no servidor (Vercel). Usa a chave secreta do Supabase.
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import * as webpush from 'web-push';
import nodemailer from 'nodemailer';

export function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Data de hoje no fuso da casa (padrão: Manaus) */
export function todayInTZ() {
  const tz = process.env.APP_TIMEZONE || 'America/Manaus';
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

let vapidReady = false;
function setupVapid() {
  if (vapidReady) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:avisos@casa-em-dia.app', pub, priv);
  vapidReady = true;
  return true;
}

export type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

/** Envia para todos os aparelhos; apaga os que não existem mais. Retorna quantos receberam. */
export async function sendPush(subs: Sub[], payload: { title: string; body: string; url?: string; tag?: string }) {
  if (!setupVapid() || subs.length === 0) return 0;
  let ok = 0;
  const dead: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
        ok++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(s.id);
        else console.error('push falhou', code, (e as Error).message);
      }
    }),
  );
  if (dead.length) await admin().from('push_subscriptions').delete().in('id', dead);
  return ok;
}

export function emailEnabled() {
  return !!(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendEmail(to: string[], subject: string, text: string) {
  if (!emailEnabled() || to.length === 0) return false;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({ from: `Casa em Dia <${process.env.SMTP_USER}>`, to, subject, text });
  return true;
}

export function appUrl() {
  return process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
}
