// Testa as regras de segurança no banco local (precisa de `supabase start`).
import { createClient } from '@supabase/supabase-js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const URL = process.env.SB_URL ?? 'http://127.0.0.1:54321';
const ANON = process.env.SB_ANON;
const SERVICE = process.env.SB_SERVICE;
const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
const client = () => createClient(URL, ANON, { auth: { persistSession: false } });
const pw = 'SenhaForte!123';

async function signIn(email) {
  const c = client();
  let { error } = await c.auth.signUp({ email, password: pw });
  if (error && !/already/i.test(error.message)) throw error;
  ({ error } = await c.auth.signInWithPassword({ email, password: pw }));
  if (error) throw error;
  return c;
}

test('segurança', async () => {
  // casa estranha, para testar isolamento
  const { data: other } = await admin.from('households').insert({ name: 'Outra casa' }).select().single();
  await admin.from('household_invites').upsert({ email: 'intruso@example.com', household_id: other.id, display_name: 'Intruso' });

  // e-mail não convidado não consegue criar conta
  const { error: e1 } = await client().auth.signUp({ email: 'qualquer@example.com', password: pw });
  assert.ok(e1, 'cadastro de não convidado deveria falhar');

  const camila = await signIn('camilaoliverb@outlook.com.br');
  const italo = await signIn('italoduartefranco@gmail.com');
  const intruso = await signIn('intruso@example.com');

  const { data: cards } = await camila.from('cards').select('*');
  assert.equal(cards.length, 8);
  const { data: members } = await italo.from('household_members').select('*');
  assert.equal(members.length, 2);

  // Camila lança, Italo vê
  const { data: p, error: pe } = await camila.from('purchases').insert({ description: 'Teste', amount: 10, purchase_date: '2026-12-01', method: 'pix' }).select().single();
  assert.ifError(pe);
  const { data: seen } = await italo.from('purchases').select('*').eq('id', p.id);
  assert.equal(seen.length, 1);

  // Intruso não vê nada da casa
  assert.equal((await intruso.from('cards').select('*')).data.length, 0);
  assert.equal((await intruso.from('purchases').select('*')).data.length, 0);
  // nem consegue apagar/alterar
  await intruso.from('purchases').delete().eq('id', p.id);
  await intruso.from('purchases').update({ amount: 999 }).eq('id', p.id);
  const { data: still } = await camila.from('purchases').select('*').eq('id', p.id).single();
  assert.equal(Number(still.amount), 10);
  // nem inserir na casa deles
  const hh = cards[0].household_id;
  const { error: e2 } = await intruso.from('purchases').insert({ household_id: hh, description: 'x', amount: 1, purchase_date: '2026-12-01', method: 'pix' });
  assert.ok(e2);
  // nem gerar contas para outra casa
  const { error: e3 } = await intruso.rpc('ensure_bills', { p_from: '2026-12-01', p_to: '2026-12-01', p_household: hh });
  assert.ok(e3);
  // anônimo não vê nada
  assert.equal(((await client().from('cards').select('*')).data ?? []).length, 0);

  // contas fixas geradas automaticamente, sem duplicar
  const { data: rb } = await camila.from('recurring_bills').insert({ name: 'Energia', due_day: 31, expected_amount: 250 }).select().single();
  await camila.rpc('ensure_bills', { p_from: '2026-12-01', p_to: '2027-02-01' });
  await italo.rpc('ensure_bills', { p_from: '2026-12-01', p_to: '2027-02-01' });
  const { data: bills } = await camila.from('bills').select('*').eq('recurring_bill_id', rb.id).order('due_date');
  assert.deepEqual(bills.map(b => b.due_date), ['2026-12-31', '2027-01-31', '2027-02-28']);

  await camila.from('purchases').delete().eq('id', p.id);
  await admin.from('recurring_bills').delete().eq('id', rb.id);
  await admin.from('bills').delete().is('recurring_bill_id', null).eq('description', 'Energia');
});

test('segurança dos avisos', async () => {
  const camila = await signIn('camilaoliverb@outlook.com.br');
  const italo = await signIn('italoduartefranco@gmail.com');
  const { error } = await camila.from('push_subscriptions').insert({ endpoint: 'https://exemplo/1', p256dh: 'x', auth: 'y' });
  assert.ifError(error);
  // Italo não vê nem apaga o aparelho da Camila
  assert.equal((await italo.from('push_subscriptions').select('*')).data.length, 0);
  // ninguém do app lê o registro de avisos
  assert.equal(((await camila.from('notification_log').select('*')).data ?? []).length, 0);
  // e ninguém altera as preferências do outro
  await italo.from('household_members').update({ notify_email: true }).eq('email', 'camilaoliverb@outlook.com.br');
  const { data } = await camila.from('household_members').select('notify_email').eq('email', 'camilaoliverb@outlook.com.br').single();
  assert.equal(data.notify_email, false);
  await admin.from('push_subscriptions').delete().eq('endpoint', 'https://exemplo/1');
});
