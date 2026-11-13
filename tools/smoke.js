// End-to-end check against a throwaway data dir: node tools/smoke.js
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 18080 + Math.floor(Math.random() * 500);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'shops-'));
const B = `http://127.0.0.1:${PORT}`;
const AUTH = 'Basic ' + Buffer.from('admin:test-pass').toString('base64');
const srv = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, PORT, DATA_DIR: DATA, ADMIN_USER: 'admin', ADMIN_PASSWORD: 'test-pass' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let ok = 0, bad = 0;
const check = (name, cond, extra = '') => (cond ? ok++ : bad++, console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + extra}`));
const get = (p, o = {}) => fetch(B + p, { redirect: 'manual', ...o });
const post = (p, data, o = {}) =>
  fetch(B + p, { method: 'POST', redirect: 'manual', body: new URLSearchParams(data), headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(o.headers || {}) } });

await new Promise((r) => srv.stdout.on('data', (d) => /http:/.test(d) && r()));
try {
  let r = await get('/');
  check('hub lists stores', r.status === 200 && /Darna/.test(await r.text()));
  r = await get('/darna');
  check('slug without slash redirects', r.status === 301);
  r = await get('/darna/');
  let t = await r.text();
  check('store home RTL', r.status === 200 && /dir="rtl"/.test(t) && /hachoir-sans-fil/.test(t));
  check('demo noindex', /noindex/.test(t));
  r = await get('/darna/p/hachoir-sans-fil?utm_source=facebook&utm_campaign=test1');
  t = await r.text();
  check('product page', r.status === 200 && /name="offer"/.test(t) && /facebook \/ test1/.test(t));
  r = await get('/autoline/p/support-magnetique');
  check('french product page', /dir="ltr"/.test(await r.text()));

  r = await post('/darna/order', { product: 'hachoir-sans-fil', offer: '1', name: 'A', phone: '123', city: '', address: '' });
  t = await r.text();
  check('invalid order rejected with errors', r.status === 422 && /class="f bad"/.test(t));
  r = await post('/darna/order', { product: 'hachoir-sans-fil', offer: '1', name: 'Youssef Test', phone: '+212 6 12 34 56 78', city: 'Essaouira', address: 'Rue 1', source: 'facebook / test1' });
  const loc = r.headers.get('location') || '';
  check('valid order redirects to merci', r.status === 303 && /^\/darna\/merci\/[A-Z0-9]{6}$/.test(loc), loc);
  r = await get(loc);
  t = await r.text();
  check('merci page shows total 349', r.status === 200 && /349/.test(t));
  r = await post('/darna/order', { product: 'hachoir-sans-fil', offer: '0', name: 'Youssef Test', phone: '0612345678', city: 'Essaouira', address: 'Rue 1' });
  check('second order ok', r.status === 303);
  r = await post('/darna/order', { product: 'hachoir-sans-fil', offer: '0', name: 'x', phone: '0612345678', city: 'x', address: 'xxx', website: 'spam' });
  check('honeypot silently drops', r.status === 303 && r.headers.get('location') === '/darna/');

  r = await get('/admin');
  check('admin needs auth', r.status === 401);
  r = await get('/admin', { headers: { Authorization: AUTH } });
  t = await r.text();
  check('admin lists orders', r.status === 200 && /Youssef Test/.test(t) && /0612345678/.test(t));
  check('duplicate flagged', /doublon/.test(t));
  check('whatsapp link 212', /wa\.me\/212612345678/.test(t));
  const id = /\/admin\/orders\/(\d+)\/status/.exec(t)[1];
  r = await post(`/admin/orders/${id}/status`, { to: 'confirmed', back: '/admin' }, { headers: { Authorization: AUTH, Origin: 'https://evil.example' } });
  check('cross-site admin POST blocked', r.status === 403);
  r = await post(`/admin/orders/${id}/status`, { to: 'confirmed', back: '/admin' }, { headers: { Authorization: AUTH } });
  check('status change', r.status === 303);
  r = await get('/admin/export.csv?status=confirmed', { headers: { Authorization: AUTH } });
  t = await r.text();
  check('csv export has confirmed order', /montant_a_encaisser/.test(t) && /Essaouira/.test(t));
  for (const to of ['shipped', 'delivered']) await post(`/admin/orders/${id}/status`, { to, back: '/admin' }, { headers: { Authorization: AUTH } });
  r = await post(`/admin/orders/${id}/status`, { to: 'new', back: '/admin' }, { headers: { Authorization: AUTH } });
  t = await (await get('/admin?status=delivered', { headers: { Authorization: AUTH } })).text();
  check('illegal transition ignored (delivered stays delivered)', /Livrée/.test(t) && /Youssef Test/.test(t));
  r = await post('/admin/spend', { day: new Date().toISOString().slice(0, 10), target: 'darna/hachoir-sans-fil', amount: '120' }, { headers: { Authorization: AUTH } });
  r = await get('/admin/stats', { headers: { Authorization: AUTH } });
  t = await r.text();
  check('stats: spend, cost per order + per delivered', />60 DH</.test(t) && (t.match(/>120 DH</g) || []).length === 2 && />199 DH</.test(t));
  // reviewer findings
  let blocked = 0;
  for (let i = 0; i < 6; i++) {
    r = await post('/darna/order', { product: 'organisateur-epices', offer: '0', name: 'Spam', phone: '0700000001', city: 'Rabat', address: 'xxx' }, { headers: { 'X-Forwarded-For': `9.9.9.${i}`, 'CF-Connecting-IP': `8.8.8.${i}` } });
    if (r.status === 422) blocked++;
  }
  check('forged IP headers do not bypass the order limit', blocked >= 2, `blocked=${blocked}`);
  r = await post('/darna/order', { product: 'hachoir-sans-fil', offer: '0', name: '=HYPERLINK("http://x","clic")', phone: '0711111111', city: 'Fès', address: 'Rue 2' });
  const csvId = /\/admin\/orders\/(\d+)\/status/.exec(await (await get('/admin?q=0711111111', { headers: { Authorization: AUTH } })).text())[1];
  await post(`/admin/orders/${csvId}/status`, { to: 'confirmed', back: '/admin' }, { headers: { Authorization: AUTH } });
  t = await (await get('/admin/export.csv?status=confirmed', { headers: { Authorization: AUTH } })).text();
  check('csv neutralises formulas', /"'=HYPERLINK/.test(t) && !/;=HYPERLINK/.test(t));
  r = await get('/admin', { headers: { Authorization: AUTH } });
  check('admin not frameable', r.headers.get('x-frame-options') === 'DENY');
  r = await post('/darna/order', { product: 'hachoir-sans-fil', offer: '99', name: 'Ali', phone: '0722222222', city: 'Rabat', address: 'Rue 3' });
  check('tampered offer index -> form error, not crash', r.status === 422);
  r = await post('/zerbiya/order', { product: 'zellige-neon', offer: '1', name: 'Gamer Test', phone: '0633333333', city: 'Rabat', address: 'Agdal' });
  check('size option order accepted', r.status === 303);
  t = await (await get(r.headers.get('location'))).text();
  check('size option price on merci (199)', /199/.test(t) && /L · 80 × 30 cm/.test(t));
  t = await (await get('/admin?q=0633333333', { headers: { Authorization: AUTH } })).text();
  check('admin shows chosen size', /Zellige Neon — L · 80 × 30 cm/.test(t));
  t = await (await get('/zerbiya/p/zellige-neon')).text();
  check('preorder line shown', /Précommande · expédition sous 10 à 14 jours/.test(t));
  r = await get('/darna/img/..%2F..%2Fserver.js');
  check('no path traversal', r.status === 404);
} finally {
  srv.kill();
  await new Promise((r) => srv.on('exit', r));
  try { fs.rmSync(DATA, { recursive: true, force: true }); } catch {}
}
console.log(`\n${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
