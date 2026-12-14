// Tarefa automática diária (Vercel Cron): verifica vencimentos e envia os avisos.
import { NextResponse } from 'next/server';
import { admin, appUrl, emailEnabled, sendEmail, sendPush, todayInTZ, type Sub } from '@/lib/server';
import { buildPayables } from '@/lib/finance';
import { buildMessage, decideAlerts, sentKey } from '@/lib/alerts';
import { addMonths, monthStart, monthKey } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function all<T>(q: () => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q().range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'não autorizado' }, { status: 401 });
  }
  const sb = admin();
  const today = new URL(req.url).searchParams.get('hoje') ?? todayInTZ(); // "hoje" só para testes
  const report: unknown[] = [];

  const { data: houses, error } = await sb.from('households').select('id, name');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  for (const h of houses ?? []) {
    // Garante que as contas fixas dos próximos meses existam
    await sb.rpc('ensure_bills', { p_from: monthStart(monthKey(today)), p_to: addMonths(today, 1), p_household: h.id });

    const by = (t: string) => () => sb.from(t).select('*').eq('household_id', h.id);
    const [cards, purchases, installments, statementPayments, bills, members, subs, log] = await Promise.all([
      all<any>(by('cards')), all<any>(by('purchases')), all<any>(by('installments')), all<any>(by('statement_payments')),
      all<any>(by('bills')), all<any>(by('household_members')), all<any>(by('push_subscriptions')),
      all<any>(() => sb.from('notification_log').select('item_key, due_date, days_before').eq('household_id', h.id).gte('due_date', addMonths(today, -2))),
    ]);
    const payables = buildPayables({ cards, purchases, installments, statementPayments, bills });
    const sent = new Set(log.map((l) => sentKey(l.item_key, l.due_date, l.days_before)));
    const alerts = decideAlerts(payables, today, sent);
    if (alerts.length === 0) {
      report.push({ casa: h.name, avisos: 0 });
      continue;
    }
    const msg = buildMessage(alerts, today);

    const pushUsers = new Set(members.filter((m) => m.notify_push).map((m) => m.user_id));
    const pushed = await sendPush(subs.filter((s: Sub & { user_id: string }) => pushUsers.has(s.user_id)), { title: msg.title, body: msg.body, url: '/', tag: `alerta-${today}` });

    let emailed = false;
    const emails = members.filter((m) => m.notify_email).map((m) => m.email);
    if (emailEnabled() && emails.length) {
      const link = appUrl();
      emailed = await sendEmail(emails, msg.title, `${msg.lines.join('\n')}\n\n${link ? `Abrir o app: ${link}\n` : ''}— Casa em Dia`).catch((e) => {
        console.error('e-mail falhou', e);
        return false;
      });
    }

    // Registra para nunca repetir (mesmo que ninguém tenha ativado as notificações ainda)
    await sb.from('notification_log').upsert(
      alerts.map((a) => ({ household_id: h.id, item_key: a.item_key, due_date: a.due_date, days_before: a.days_before })),
      { onConflict: 'household_id,item_key,due_date,days_before', ignoreDuplicates: true },
    );
    report.push({ casa: h.name, avisos: alerts.length, celulares: pushed, email: emailed, titulo: msg.title });
  }
  return NextResponse.json({ hoje: today, report });
}
