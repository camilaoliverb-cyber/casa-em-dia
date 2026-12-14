// Envia uma notificação de teste para os aparelhos de quem pediu.
import { NextResponse } from 'next/server';
import { admin, sendPush } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace('Bearer ', '');
  if (!token) return NextResponse.json({ error: 'não autorizado' }, { status: 401 });
  const sb = admin();
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: 'não autorizado' }, { status: 401 });
  const { data: subs } = await sb.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', data.user.id);
  const sent = await sendPush(subs ?? [], { title: 'Casa em Dia', body: 'Pronto! As notificações estão funcionando neste aparelho. ✅', url: '/', tag: 'teste' });
  return NextResponse.json({ sent, devices: subs?.length ?? 0 });
}
