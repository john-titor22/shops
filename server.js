import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './lib/db.js';
import { loadStores } from './lib/stores.js';
import * as V from './lib/views.js';
import { T } from './lib/i18n.js';
import { handleAdmin } from './lib/admin.js';
import { send, redirect, readForm, normPhone, makeRef, clientIp, limiter, isBot, now, day, money } from './lib/util.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const STORES_DIR = process.env.STORES_DIR || path.join(ROOT, 'stores');

const db = openDb(DATA_DIR);
let { stores, byDomain } = loadStores(STORES_DIR);
process.on('SIGHUP', () => {
  try {
    ({ stores, byDomain } = loadStores(STORES_DIR));
  } catch (e) {
    console.error('[stores] reload failed, keeping old config:', e.message);
  }
});

const ipLimit = limiter(20, 10 * 60e3);
const phoneLimit = limiter(4, 10 * 60e3);
const MIME = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.mp4': 'video/mp4' };

function serveFile(res, dir, name, maxAge = 3600) {
  const file = path.join(dir, path.basename(name));
  const type = MIME[path.extname(file).toLowerCase()];
  if (!type || !file.startsWith(dir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': `public, max-age=${maxAge}`, 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  return true;
}

const countView = db.prepare(
  'INSERT INTO views(day, store, product, n) VALUES (?,?,?,1) ON CONFLICT(day, store, product) DO UPDATE SET n = n + 1',
);
const insertOrder = db.prepare(`INSERT INTO orders
  (ref, store, product, product_title, qty, total, name, phone, city, address, dup, source, created_at, updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const recentSame = db.prepare(
  `SELECT 1 FROM orders WHERE phone = ? AND store = ? AND product = ? AND created_at > ? LIMIT 1`,
);

async function notify(s, o) {
  const hook = process.env.DISCORD_WEBHOOK;
  if (!hook) return;
  const content = `🛒 **${s.name}** · ${o.product_title} × ${o.qty} · ${money(o.total, 'fr')}\n${o.name} · ${o.phone} · ${o.city}${o.dup ? ' · doublon ?' : ''}\nRéf ${o.ref}`;
  try {
    await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(5000) });
  } catch (e) {
    console.error('[notify]', e.message);
  }
}

async function placeOrder(req, res, s, base) {
  const t = T[s.lang];
  const f = await readForm(req);
  const p = s.bySlug.get(f.product);
  if (!p) return send(res, 400, V.notFound(s, base));
  if (f.website) return redirect(res, `${base}/`); // honeypot

  const err = {};
  const name = String(f.name || '').trim().slice(0, 80);
  const city = String(f.city || '').trim().slice(0, 60);
  const address = String(f.address || '').trim().slice(0, 160);
  const phone = normPhone(f.phone);
  const offer = p.offers[+f.offer];
  if (name.length < 2) err.name = t.errName;
  if (!phone) err.phone = t.errPhone;
  if (city.length < 2) err.city = t.errCity;
  if (address.length < 3) err.address = t.errAddress;
  if (!offer) err._ = t.errOffer;
  if (!Object.keys(err).length && (!ipLimit(clientIp(req)) || !phoneLimit(phone))) err._ = t.errRate;
  if (Object.keys(err).length) return send(res, 422, V.product(s, base, p, err, f));

  const ts = now();
  const dup = recentSame.get(phone, s.slug, p.slug, new Date(Date.now() - 864e5).toISOString()) ? 1 : 0;
  const total = offer.price + (s.delivery.fee || 0);
  const source = String(f.source || '').slice(0, 80);
  let ref;
  for (let i = 0; i < 5; i++) {
    ref = makeRef();
    try {
      insertOrder.run(ref, s.slug, p.slug, offer.variant ? `${p.title} — ${offer.variant}` : p.title, offer.qty, total, name, phone, city, address, dup, source, ts, ts);
      break;
    } catch (e) {
      if (!/UNIQUE/.test(e.message) || i === 4) throw e;
    }
  }
  notify(s, { ref, product_title: offer.variant ? `${p.title} — ${offer.variant}` : p.title, qty: offer.qty, total, name, phone, city, dup });
  return redirect(res, `${base}/merci/${ref}`);
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let p;
  try {
    p = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, 'Bad request', 'text/plain');
  }
  if (p === '/healthz') return send(res, 200, 'ok', 'text/plain');
  if (p.startsWith('/assets/')) return (p.startsWith('/assets/themes/') ? serveFile(res, path.join(ROOT, 'public', 'themes'), p.slice(15), 300) : serveFile(res, path.join(ROOT, 'public'), p.slice(8), 300)) || send(res, 404, 'Not found', 'text/plain');
  if (p === '/admin' || p.startsWith('/admin/')) return handleAdmin(req, res, url, { db, stores });
  if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /admin\n', 'text/plain');

  // A store is chosen by its own domain, or by the /<slug>/ prefix on the shared host.
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  let s = byDomain.get(host);
  let base = '';
  let rest = p;
  if (!s) {
    const m = /^\/([a-z0-9-]+)(\/.*)?$/.exec(p);
    if (m && stores.has(m[1])) {
      s = stores.get(m[1]);
      base = '/' + m[1];
      rest = m[2] || '';
      if (!rest) return redirect(res, base + '/' + url.search, 301);
    }
  }
  if (!s) return p === '/' ? send(res, 200, V.hub(stores)) : send(res, 404, 'Not found', 'text/plain');

  let m;
  if (req.method === 'POST' && rest === '/order') return placeOrder(req, res, s, base);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
  if (rest === '/') return send(res, 200, V.home(s, base));
  if ((m = /^\/p\/([a-z0-9-]+)\/?$/.exec(rest)) && s.bySlug.has(m[1])) {
    const prod = s.bySlug.get(m[1]);
    if (req.method === 'GET' && !isBot(req.headers['user-agent'])) countView.run(day(), s.slug, prod.slug);
    const src = url.searchParams.get('utm_source') || (url.searchParams.has('fbclid') ? 'facebook' : url.searchParams.has('ttclid') ? 'tiktok' : '');
    const camp = url.searchParams.get('utm_campaign');
    return send(res, 200, V.product(s, base, prod, {}, { source: [src, camp].filter(Boolean).join(' / ') }));
  }
  if ((m = /^\/merci\/([A-Z0-9]{6})$/.exec(rest))) {
    const o = db.prepare('SELECT ref, product, product_title, qty, total FROM orders WHERE ref = ? AND store = ?').get(m[1], s.slug);
    return o ? send(res, 200, V.thanks(s, base, o), undefined, { 'Cache-Control': 'no-store' }) : send(res, 404, V.notFound(s, base));
  }
  if ((m = /^\/img\/([^/]+)$/.exec(rest))) return serveFile(res, path.join(s.dir, 'img'), m[1], 86400) || send(res, 404, 'Not found', 'text/plain');
  if (rest === '/infos') return send(res, 200, V.infos(s, base));
  return send(res, 404, V.notFound(s, base));
}

http
  .createServer((req, res) =>
    handle(req, res).catch((e) => {
      console.error(e);
      if (!res.headersSent) send(res, e.status || 500, 'Erreur serveur', 'text/plain; charset=utf-8');
    }),
  )
  .listen(PORT, () => console.log(`[shops] http://localhost:${PORT}`));
