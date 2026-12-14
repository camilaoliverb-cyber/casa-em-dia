// Teste dos avisos: um "celular falso" recebe as notificações push.
// Rodar depois do tests/e2e.cjs (que cria as contas). Precisa do servidor na porta 3000.
import https from 'node:https';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const BASE = 'http://localhost:3000';
const received = [];
const server = https.createServer({ key: fs.readFileSync(process.env.PUSH_KEY), cert: fs.readFileSync(process.env.PUSH_CERT) }, (req, res) => {
  let body = [];
  req.on('data', (c) => body.push(c));
  req.on('end', () => { received.push({ headers: req.headers, size: Buffer.concat(body).length }); res.writeHead(201); res.end(); });
}).listen(9999);

const ecdh = crypto.createECDH('prime256v1');
ecdh.generateKeys();
const p256dh = ecdh.getPublicKey().toString('base64url');
const auth = crypto.randomBytes(16).toString('base64url');

const sb = createClient(process.env.SB_URL, process.env.SB_ANON, { auth: { persistSession: false } });
await sb.auth.signInWithPassword({ email: 'italoduartefranco@gmail.com', password: 'SenhaForte!123' });
const { error } = await sb.from('push_subscriptions').upsert({ endpoint: 'https://localhost:9999/push/italo', p256dh, auth, device: 'teste' }, { onConflict: 'endpoint' });
assert.ifError(error);
const token = (await sb.auth.getSession()).data.session.access_token;

const cron = (q = '') => fetch(`${BASE}/api/cron/alertas${q}`, { headers: { authorization: 'Bearer teste-local-123' } }).then((r) => r.json());

// Sem a senha, ninguém dispara
assert.equal((await fetch(`${BASE}/api/cron/alertas`)).status, 401);

// Notificação de teste
const t = await fetch(`${BASE}/api/push/teste`, { method: 'POST', headers: { authorization: `Bearer ${token}` } }).then((r) => r.json());
assert.equal(t.sent, 1);

const r1 = await cron('?hoje=2026-12-14');
console.log(JSON.stringify(r1));
assert.equal(r1.report[0].avisos, 2); // Babá (15 dias) + Internet (vencida)
assert.equal(r1.report[0].celulares, 1);
assert.match(r1.report[0].titulo, /2 contas/);

const r2 = await cron('?hoje=2026-12-14');
assert.equal(r2.report[0].avisos, 0, 'não pode repetir');

const r3 = await cron('?hoje=2026-12-22'); // Babá a 7 dias
assert.equal(r3.report[0].avisos, 1);
assert.match(r3.report[0].titulo, /Babá vence em 7 dias/);

assert.equal(received.length, 3); // teste + 2 avisos
assert.equal(received[0].headers['content-encoding'], 'aes128gcm');
console.log('ALERTAS OK');
server.close();
process.exit(0);
