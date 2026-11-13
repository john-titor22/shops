import crypto from 'node:crypto';

export const h = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const now = () => new Date().toISOString();
export const day = (d = new Date()) => d.toISOString().slice(0, 10);

export function send(res, status, body, type = 'text/html; charset=utf-8', extra = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extra,
  });
  res.end(body);
}

export const redirect = (res, to, status = 303) => {
  res.writeHead(status, { Location: to });
  res.end();
};

export function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('body too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export async function readForm(req) {
  return Object.fromEntries(new URLSearchParams(await readBody(req)));
}

// Moroccan mobile/landline: 05/06/07 + 8 digits, also +212 / 00212 / 212 prefixes.
export function normPhone(raw) {
  let p = String(raw || '').replace(/[\s.\-()]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('212')) p = '0' + p.slice(3);
  return /^0[5-7]\d{8}$/.test(p) ? p : null;
}

export const waNumber = (phone0) => '212' + phone0.slice(1);

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeRef(n = 6) {
  const bytes = crypto.randomBytes(n);
  let s = '';
  for (const b of bytes) s += REF_ALPHABET[b % REF_ALPHABET.length];
  return s;
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function clientIp(req) {
  // Behind tailscale serve / cloudflared the socket address is the local proxy.
  const fwd = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'];
  return String(fwd || req.socket.remoteAddress || '').split(',')[0].trim();
}

// Sliding-window limiter kept in memory (fine for a single process).
export function limiter(max, windowMs) {
  const hits = new Map();
  return (key) => {
    const t = Date.now();
    const arr = (hits.get(key) || []).filter((x) => t - x < windowMs);
    arr.push(t);
    hits.set(key, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (t - v[v.length - 1] > windowMs) hits.delete(k);
    return arr.length <= max;
  };
}

export const isBot = (ua = '') => /bot|crawl|spider|preview|facebookexternalhit|curl|wget|python|headless/i.test(ua);

export const money = (n, lang) => `${Number(n).toLocaleString('fr-MA')} ${lang === 'ar' ? 'درهم' : 'DH'}`;
