import fs from 'node:fs';
import path from 'node:path';

const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;

function check(cond, msg) {
  if (!cond) throw new Error(msg);
}

function normalise(s, dir) {
  check(SLUG.test(s.slug || ''), 'bad slug');
  check(s.slug === path.basename(dir), `slug "${s.slug}" must match folder name`);
  check(['ar', 'fr'].includes(s.lang), 'lang must be "ar" or "fr"');
  check(Array.isArray(s.products) && s.products.length, 'needs at least one product');
  s.name ||= s.slug;
  s.domains = (s.domains || []).map((d) => d.toLowerCase());
  s.theme = { primary: '#0F5C4D', accent: '#F2B33D', bg: '#FFFDF8', ink: '#1B1B1B', ...(s.theme || {}) };
  s.pixels = { meta: '', tiktok: '', ...(s.pixels || {}) };
  s.delivery = { fee: 0, days: '24-72h', ...(s.delivery || {}) };
  s.legal ||= {};
  s.whatsapp = (s.whatsapp || '').replace(/\D/g, '');
  s.dir = dir;
  s.bySlug = new Map();
  for (const p of s.products) {
    check(SLUG.test(p.slug || ''), `bad product slug in ${s.slug}`);
    check(!s.bySlug.has(p.slug), `duplicate product ${p.slug}`);
    // "options": one choice with its own price (e.g. a size). It replaces quantity offers: 1 piece per order.
    if (p.options?.values?.length) {
      p.optionName = p.options.name || '';
      p.offers = p.options.values.map((v) => ({ qty: 1, price: v.price, label: v.label, badge: v.badge || '', variant: v.label, image: v.image || '' }));
      p.price ??= Math.min(...p.offers.map((o) => o.price));
    }
    check(Number.isInteger(p.price) && p.price > 0, `${p.slug}: price must be a whole number of MAD`);
    p.offers = (p.offers?.length ? p.offers : [{ qty: 1, price: p.price }])
      .map((o) => ({ label: '', badge: '', ...o }))
      .sort((a, b) => a.qty - b.qty);
    for (const o of p.offers) check(Number.isInteger(o.qty) && o.qty > 0 && Number.isInteger(o.price), `${p.slug}: bad offer`);
    p.images ||= [];
    p.bullets ||= [];
    p.sections ||= [];
    p.faq ||= [];
    p.hidden = !!p.hidden;
    p.preorder ||= '';
    s.bySlug.set(p.slug, p);
  }
  return s;
}

export function loadStores(root) {
  const stores = new Map();
  const byDomain = new Map();
  for (const name of fs.readdirSync(root)) {
    const dir = path.join(root, name);
    const file = path.join(dir, 'store.json');
    if (!fs.existsSync(file)) continue;
    try {
      const s = normalise(JSON.parse(fs.readFileSync(file, 'utf8')), dir);
      if (s.disabled) continue;
      stores.set(s.slug, s);
      for (const d of s.domains) byDomain.set(d, s);
    } catch (e) {
      console.error(`[stores] skipped ${name}: ${e.message}`);
    }
  }
  console.log(`[stores] loaded: ${[...stores.keys()].join(', ') || '(none)'}`);
  return { stores, byDomain };
}
