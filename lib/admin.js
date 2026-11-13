import { h, send, redirect, readForm, safeEqual, clientIp, money, waNumber, now, day } from './util.js';
import { STATUSES } from './db.js';

const LABEL = {
  new: 'Nouvelle',
  no_answer: 'Pas de réponse',
  confirmed: 'Confirmée',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  returned: 'Retournée',
  cancelled: 'Annulée',
};
// Which buttons make sense from each status.
const NEXT = {
  new: ['confirmed', 'no_answer', 'cancelled'],
  no_answer: ['confirmed', 'no_answer', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned'],
  returned: [],
  cancelled: ['new'],
};

const fails = new Map(); // ip -> {n, until}

function auth(req, res) {
  const user = process.env.ADMIN_USER;
  const pass = process.env.ADMIN_PASSWORD;
  if (!user || !pass) {
    send(res, 503, 'Admin désactivé : définir ADMIN_USER et ADMIN_PASSWORD.', 'text/plain; charset=utf-8');
    return false;
  }
  const ip = clientIp(req);
  if (fails.size > 5000) for (const [k, v] of fails) if (v.until < Date.now()) fails.delete(k);
  const f = fails.get(ip);
  if (f && f.until > Date.now()) {
    send(res, 429, 'Trop d’essais. Réessayez dans 15 minutes.', 'text/plain; charset=utf-8');
    return false;
  }
  const m = /^Basic (.+)$/.exec(req.headers.authorization || '');
  if (m) {
    const [u, ...rest] = Buffer.from(m[1], 'base64').toString().split(':');
    if (safeEqual(u, user) && safeEqual(rest.join(':'), pass)) {
      fails.delete(ip);
      return true;
    }
    const n = (f?.n || 0) + 1;
    fails.set(ip, { n, until: n >= 8 ? Date.now() + 15 * 60e3 : 0 });
  }
  send(res, 401, 'Authentification requise', 'text/plain; charset=utf-8', { 'WWW-Authenticate': 'Basic realm="shops", charset="UTF-8"' });
  return false;
}

// Basic Auth credentials are sent automatically by the browser, so reject cross-site POSTs.
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try {
    return new URL(o).host === req.headers.host;
  } catch {
    return false;
  }
}

function page(title, body, active) {
  const nav = [
    ['/admin', 'Commandes', 'orders'],
    ['/admin/stats', 'Stats', 'stats'],
    ['/admin/stores', 'Boutiques', 'stores'],
  ]
    .map(([href, l, k]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${l}</a>`)
    .join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${h(title)} · Admin</title><link rel="stylesheet" href="/assets/admin.css?v=1"></head>
<body><nav class="nav">${nav}</nav><main class="wrap">${body}</main></body></html>`;
}

function confirmMessage(store, o) {
  if (store?.lang === 'fr') {
    return `Bonjour ${o.name}, ici ${store.name}. Nous avons bien reçu votre commande : ${o.product_title} × ${o.qty} pour ${o.total} DH, livraison à ${o.city}. Pouvez-vous nous confirmer pour qu'on l'envoie ? Merci !`;
  }
  return `السلام عليكم ${o.name}، معاك ${store?.name || ''}. توصلنا بالطلب ديالك: ${o.product_title} × ${o.qty} بثمن ${o.total} درهم، التوصيل لـ ${o.city}. واش نأكدو ليك الطلب باش نصيفطوه؟ شكرا!`;
}

function storeSelect(stores, cur, name = 'store', all = 'Toutes les boutiques') {
  return `<select name="${name}"><option value="">${all}</option>${[...stores.values()]
    .map((s) => `<option value="${s.slug}"${s.slug === cur ? ' selected' : ''}>${h(s.name)}</option>`)
    .join('')}</select>`;
}

function ordersPage(ctx, url) {
  const { db, stores } = ctx;
  const q = Object.fromEntries(url.searchParams);
  const where = [];
  const args = [];
  if (q.store) (where.push('store = ?'), args.push(q.store));
  if (q.status === 'todo') where.push(`status IN ('new','no_answer')`);
  else if (STATUSES.includes(q.status)) (where.push('status = ?'), args.push(q.status));
  if (q.q) {
    where.push('(ref LIKE ? OR phone LIKE ? OR name LIKE ? OR city LIKE ?)');
    const like = `%${q.q.trim()}%`;
    args.push(like, like, like, like);
  }
  const sql = `SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 300`;
  const rows = db.prepare(sql).all(...args);
  const counts = Object.fromEntries(
    db.prepare(`SELECT status, COUNT(*) n FROM orders ${q.store ? 'WHERE store = ?' : ''} GROUP BY status`)
      .all(...(q.store ? [q.store] : []))
      .map((r) => [r.status, r.n]),
  );
  const todo = (counts.new || 0) + (counts.no_answer || 0);
  const back = url.pathname + url.search;
  const tab = (st, label, n) => {
    const p = new URLSearchParams({ ...(q.store ? { store: q.store } : {}), ...(st ? { status: st } : {}) });
    const cur = (q.status || '') === st;
    return `<a class="tab"${cur ? ' aria-current="true"' : ''} href="/admin?${p}">${label}${n != null ? ` <b>${n}</b>` : ''}</a>`;
  };
  const body = `
<h1>Commandes</h1>
<form class="filters" method="get" action="/admin">
  ${storeSelect(stores, q.store)}
  <input type="hidden" name="status" value="${h(q.status || '')}">
  <input name="q" value="${h(q.q || '')}" placeholder="Réf, téléphone, nom, ville">
  <button>Filtrer</button>
</form>
<div class="tabs">
  ${tab('todo', 'À appeler', todo)}
  ${tab('confirmed', 'À expédier', counts.confirmed || 0)}
  ${tab('shipped', 'En livraison', counts.shipped || 0)}
  ${tab('delivered', 'Livrées', counts.delivered || 0)}
  ${tab('returned', 'Retours', counts.returned || 0)}
  ${tab('cancelled', 'Annulées', counts.cancelled || 0)}
  ${tab('', 'Tout')}
</div>
<p class="muted">${rows.length} commande(s)${rows.length === 300 ? ' (300 max affichées)' : ''} ·
  <a href="/admin/export.csv?${new URLSearchParams({ ...(q.store ? { store: q.store } : {}), status: q.status && q.status !== 'todo' ? q.status : 'confirmed' })}">Exporter CSV pour le livreur</a></p>
${rows.length ? rows.map((o) => orderCard(o, stores.get(o.store), back)).join('') : '<p class="empty">Rien ici pour le moment.</p>'}`;
  return page('Commandes', body, 'orders');
}

function orderCard(o, store, back) {
  const d = new Date(o.created_at);
  const when = d.toLocaleString('fr-FR', { timeZone: 'Africa/Casablanca', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const wa = `https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(confirmMessage(store, o))}`;
  return `<article class="ord st-${o.status}">
  <header><b dir="ltr">${h(o.ref)}</b><span class="pill st">${LABEL[o.status]}</span>
    ${o.dup ? '<span class="pill warn" title="Même téléphone, même produit, moins de 24 h">doublon ?</span>' : ''}
    ${o.attempts ? `<span class="pill">${o.attempts} appel(s) sans réponse</span>` : ''}
    <time>${when}</time></header>
  <p class="line"><b><bdi>${h(o.product_title)}</bdi> × ${o.qty}</b> · ${money(o.total, 'fr')} · <span class="muted">${h(store?.name || o.store)}</span></p>
  <p class="line"><bdi>${h(o.name)}</bdi> · <a href="tel:${h(o.phone)}" dir="ltr">${h(o.phone)}</a> · ${h(o.city)}</p>
  ${o.address ? `<p class="line muted"><bdi>${h(o.address)}</bdi></p>` : ''}
  ${o.source ? `<p class="line muted small">source : ${h(o.source)}</p>` : ''}
  <div class="acts">
    <a class="b call" href="tel:${h(o.phone)}">Appeler</a>
    <a class="b wa" href="${h(wa)}" target="_blank" rel="noopener">WhatsApp</a>
    ${NEXT[o.status]
      .map(
        (st) => `<form method="post" action="/admin/orders/${o.id}/status"><input type="hidden" name="to" value="${st}">
      <input type="hidden" name="back" value="${h(back)}"><button class="b to-${st}">${LABEL[st]}</button></form>`,
      )
      .join('')}
  </div>
  <form class="note" method="post" action="/admin/orders/${o.id}/note"><input type="hidden" name="back" value="${h(back)}">
    <input name="note" value="${h(o.admin_note)}" placeholder="Note interne (ex : rappeler après 18h)" maxlength="300"><button>OK</button></form>
</article>`;
}

function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop Excel/LibreOffice running it as a formula
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv(ctx, url, res) {
  const store = url.searchParams.get('store');
  const status = STATUSES.includes(url.searchParams.get('status')) ? url.searchParams.get('status') : 'confirmed';
  const rows = ctx.db
    .prepare(`SELECT * FROM orders WHERE status = ? ${store ? 'AND store = ?' : ''} ORDER BY id`)
    .all(...[status, ...(store ? [store] : [])]);
  const head = ['ref', 'date', 'boutique', 'nom', 'telephone', 'ville', 'adresse', 'produit', 'quantite', 'montant_a_encaisser', 'note'];
  const lines = rows.map((o) =>
    [o.ref, o.created_at.slice(0, 10), o.store, o.name, o.phone, o.city, o.address, o.product_title, o.qty, o.total, o.admin_note]
      .map(csvCell)
      .join(';'),
  );
  // BOM + ';' so Excel/LibreOffice in French locale open it cleanly
  send(res, 200, '﻿' + [head.join(';'), ...lines].join('\r\n'), 'text/csv; charset=utf-8', {
    'Content-Disposition': `attachment; filename="commandes-${status}-${day()}.csv"`,
  });
}

function pct(a, b) {
  return b ? Math.round((100 * a) / b) + ' %' : '–';
}

function statsPage(ctx, url) {
  const { db, stores } = ctx;
  const days = [7, 14, 30, 90].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 14;
  const since = day(new Date(Date.now() - (days - 1) * 864e5));
  const views = db.prepare('SELECT store, product, SUM(n) n FROM views WHERE day >= ? GROUP BY store, product').all(since);
  const spend = db.prepare('SELECT store, product, SUM(amount) n FROM spend WHERE day >= ? GROUP BY store, product').all(since);
  const orders = db
    .prepare(
      `SELECT store, product, COUNT(*) total,
        SUM(status IN ('confirmed','shipped','delivered','returned')) conf,
        SUM(status IN ('confirmed','shipped','delivered','returned','cancelled')) decided,
        SUM(status = 'delivered') deliv,
        SUM(status = 'returned') ret,
        SUM(CASE WHEN status = 'delivered' THEN total ELSE 0 END) revenue
       FROM orders WHERE substr(created_at,1,10) >= ? AND (dup = 0 OR status NOT IN ('new','no_answer','cancelled')) GROUP BY store, product`,
    )
    .all(since);
  const key = (r) => `${r.store}/${r.product}`;
  const map = new Map();
  for (const s of stores.values()) for (const p of s.products) map.set(`${s.slug}/${p.slug}`, { s, p, v: 0, sp: 0, o: null });
  for (const r of views) map.get(key(r)) && (map.get(key(r)).v = r.n);
  for (const r of spend) map.get(key(r)) && (map.get(key(r)).sp = r.n);
  for (const r of orders) map.get(key(r)) && (map.get(key(r)).o = r);
  const rows = [...map.values()]
    .map((x) => {
      const o = x.o || { total: 0, conf: 0, decided: 0, deliv: 0, ret: 0, revenue: 0 };
      return `<tr>
      <th scope="row">${h(x.p.title)}<br><span class="muted small">${h(x.s.name)}</span></th>
      <td>${x.v}</td><td>${o.total}</td><td>${pct(o.total, x.v)}</td>
      <td>${o.conf} <span class="muted small">${pct(o.conf, o.decided)}</span></td>
      <td>${o.deliv} <span class="muted small">${pct(o.deliv, o.deliv + o.ret)}</span></td>
      <td>${money(o.revenue, 'fr')}</td>
      <td>${x.sp ? money(x.sp, 'fr') : '–'}</td>
      <td>${x.sp && o.total ? money(Math.round(x.sp / o.total), 'fr') : '–'}</td>
      <td><b>${x.sp && o.deliv ? money(Math.round(x.sp / o.deliv), 'fr') : '–'}</b></td>
    </tr>`;
    })
    .join('');
  const opts = [...stores.values()]
    .flatMap((s) => s.products.map((p) => `<option value="${s.slug}/${p.slug}">${h(s.name)} · ${h(p.title)}</option>`))
    .join('');
  const body = `
<h1>Stats</h1>
<p class="tabs">${[7, 14, 30, 90].map((d) => `<a class="tab" href="?days=${d}"${d === days ? ' aria-current="true"' : ''}>${d} jours</a>`).join('')}</p>
<div class="scroll"><table class="stats">
<thead><tr><th>Produit</th><th>Visites</th><th>Commandes</th><th>Conv.</th><th>Confirmées</th><th>Livrées</th><th>Encaissé</th><th>Pub</th><th>Coût / cmd</th><th>Coût / livrée</th></tr></thead>
<tbody>${rows}</tbody></table></div>
<p class="muted small">Doublons non confirmés exclus. Taux de confirmation = confirmées / commandes traitées (les « à appeler » ne comptent pas). Taux de livraison = livrées / (livrées + retours), les colis en route ne comptent pas. Le chiffre qui décide si un produit vaut le coup : <b>coût pub / commande livrée</b>, à comparer à ta marge par commande.</p>
<h2>Ajouter la dépense pub du jour</h2>
<form class="filters" method="post" action="/admin/spend">
  <input type="date" name="day" value="${day()}" required>
  <select name="target" required>${opts}</select>
  <input type="number" name="amount" min="0" step="1" placeholder="Montant en DH" required>
  <button>Enregistrer</button>
</form>
<p class="muted small">Une ligne par jour et par produit : une nouvelle saisie remplace l’ancienne.</p>`;
  return page('Stats', body, 'stats');
}

function storesPage(ctx) {
  const rows = [...ctx.stores.values()]
    .map(
      (s) => `<article class="ord">
    <header><b>${h(s.name)}</b>${s.demo ? '<span class="pill warn">démo</span>' : '<span class="pill st">en ligne</span>'}
      <span class="pill">${s.lang.toUpperCase()}</span></header>
    <p class="line"><a href="/${s.slug}/" target="_blank">/${s.slug}/</a>${s.domains.map((d) => ` · <a href="https://${h(d)}" target="_blank">${h(d)}</a>`).join('')}</p>
    <p class="line muted small">Pixel Meta : ${s.pixels.meta ? 'oui' : 'non'} · TikTok : ${s.pixels.tiktok ? 'oui' : 'non'} · WhatsApp : ${s.whatsapp ? '+' + s.whatsapp : 'non défini'}</p>
    <ul class="plain">${s.products
      .map((p) => `<li><a href="/${s.slug}/p/${p.slug}" target="_blank">${h(p.title)}</a> · ${money(p.price, 'fr')}${p.hidden ? ' <span class="pill">masqué</span>' : ''}</li>`)
      .join('')}</ul>
  </article>`,
    )
    .join('');
  return page('Boutiques', `<h1>Boutiques</h1>${rows}<p class="muted small">Pour modifier une boutique : éditer stores/&lt;slug&gt;/store.json puis redémarrer le service.</p>`, 'stores');
}

const safeBack = (b) => (typeof b === 'string' && /^\/admin(\/|\?|$)/.test(b) ? b : '/admin');

export async function handleAdmin(req, res, url, ctx) {
  if (!auth(req, res)) return;
  const p = url.pathname.replace(/\/+$/, '') || '/admin';
  const H = { 'Cache-Control': 'no-store' };
  if (req.method === 'GET') {
    if (p === '/admin') return send(res, 200, ordersPage(ctx, url), undefined, H);
    if (p === '/admin/stats') return send(res, 200, statsPage(ctx, url), undefined, H);
    if (p === '/admin/stores') return send(res, 200, storesPage(ctx), undefined, H);
    if (p === '/admin/export.csv') return exportCsv(ctx, url, res);
    return send(res, 404, page('Introuvable', '<h1>Introuvable</h1>'));
  }
  if (req.method !== 'POST') return send(res, 405, 'Method not allowed', 'text/plain');
  if (!sameOrigin(req)) return send(res, 403, 'Origine refusée', 'text/plain; charset=utf-8');
  const f = await readForm(req);
  let m;
  if ((m = /^\/admin\/orders\/(\d+)\/status$/.exec(p))) {
    const o = ctx.db.prepare('SELECT status FROM orders WHERE id = ?').get(+m[1]);
    if (o && NEXT[o.status].includes(f.to)) {
      if (f.to === 'no_answer') ctx.db.prepare('UPDATE orders SET status = ?, attempts = attempts + 1, updated_at = ? WHERE id = ?').run(f.to, now(), +m[1]);
      else ctx.db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(f.to, now(), +m[1]);
    }
    return redirect(res, safeBack(f.back));
  }
  if ((m = /^\/admin\/orders\/(\d+)\/note$/.exec(p))) {
    ctx.db.prepare('UPDATE orders SET admin_note = ?, updated_at = ? WHERE id = ?').run(String(f.note || '').slice(0, 300), now(), +m[1]);
    return redirect(res, safeBack(f.back));
  }
  if (p === '/admin/spend') {
    const [store, product] = String(f.target || '').split('/');
    const amount = Math.round(Number(f.amount));
    if (ctx.stores.get(store)?.bySlug.has(product) && /^\d{4}-\d\d-\d\d$/.test(f.day) && amount >= 0) {
      ctx.db
        .prepare('INSERT INTO spend(day, store, product, amount) VALUES (?,?,?,?) ON CONFLICT(day, store, product) DO UPDATE SET amount = excluded.amount')
        .run(f.day, store, product, amount);
    }
    return redirect(res, '/admin/stats');
  }
  return send(res, 404, 'Not found', 'text/plain');
}
