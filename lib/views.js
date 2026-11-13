import { h, money } from './util.js';
import { T, CITIES } from './i18n.js';
import { DESIGNS, designOf } from './designs.js';

function pixels(s) {
  let out = '';
  if (/^\d{5,20}$/.test(s.pixels.meta)) {
    out += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${s.pixels.meta}');fbq('track','PageView');</script>`;
  }
  if (/^[A-Z0-9]{10,30}$/.test(s.pixels.tiktok)) {
    out += `<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${s.pixels.tiktok}');ttq.page();}(window,document,'ttq');</script>`;
  }
  return out;
}

const hasPixels = (s) => !!(s.pixels.meta || s.pixels.tiktok);

// Optional mark: "logoStar": true draws an 8-point star before the name, "nameAr" adds a second script.
const STAR = '<svg class="brand-star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="5" width="14" height="14"/><rect x="5" y="5" width="14" height="14" transform="rotate(45 12 12)"/><circle cx="12" cy="12" r="2.6"/></svg>';
function brandMark(s) {
  if (!s.logoStar && !s.nameAr) return h(s.name);
  return `${s.logoStar ? STAR : ''}<span class="brand-n">${h(s.name)}</span>${s.nameAr ? `<span class="brand-ar" lang="ar" dir="rtl">${h(s.nameAr)}</span>` : ''}`;
}

export function layout(s, base, { title, body, desc = '', track = null, noindex = false, sticky = '' }) {
  const t = T[s.lang];
  const th = s.theme;
  const d = designOf(s);
  const font = DESIGNS[d].fonts?.[s.lang];
  const robots = noindex || s.demo || process.env.NOINDEX === '1' ? '<meta name="robots" content="noindex">' : '';
  return `<!doctype html>
<html lang="${s.lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)}</title>
${desc ? `<meta name="description" content="${h(desc)}">` : ''}
${robots}
<meta name="theme-color" content="${h(th.chrome || th.primary)}">
${font ? `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${font}">` : ''}
<link rel="stylesheet" href="/assets/shop.css?v=4">
${d !== 'base' ? `<link rel="stylesheet" href="/assets/themes/${d}.css?v=1">` : ''}
<style>:root{--primary:${h(th.primary)};--accent:${h(th.accent)};--bg:${h(th.bg)};--ink:${h(th.ink)}}</style>
${pixels(s)}
</head>
<body class="design-${d} lang-${s.lang}${sticky ? ' has-sticky' : ''}">
${s.demo ? `<div class="demo">${h(s.notice || t.demo)}</div>` : ''}
<div class="topbar">${h(s.topbar || `${t.cod} · ${s.delivery.fee ? t.trust2 : t.freeDelivery}`)}</div>
<header class="head"><a class="brand" href="${base}/">${brandMark(s)}</a></header>
<main>${body}</main>
<footer class="foot">
  <div class="trust"><span>${h(t.trust1)}</span><span>${h(t.trust2)}</span>${s.whatsapp ? `<span>${h(t.trust3)}</span>` : ''}</div>
  ${s.whatsapp ? `<a class="btn ghost" href="https://wa.me/${s.whatsapp}">${h(t.contact)}</a>` : ''}
  <p><a href="${base}/infos">${h(t.legal)}</a> · © ${new Date().getFullYear()} ${h(s.name)}</p>
</footer>
${sticky}
<script>window.SHOP=${JSON.stringify({ track }).replace(/</g, '\\u003c')};</script>
<script src="/assets/shop.js?v=3" defer></script>
</body>
</html>`;
}

function img(s, base, file, alt, cls = '') {
  if (!file) return `<div class="ph ${cls}" role="img" aria-label="${h(alt)}"><span>${h(alt)}</span></div>`;
  const src = /^https?:\/\//.test(file) ? file : `${base}/img/${encodeURIComponent(file)}`;
  const tag = `<img class="${cls}" src="${h(src)}" alt="${h(alt)}" loading="lazy" decoding="async">`;
  // demo stores use stock illustration photos, so each one is labelled as such
  return s.demo ? `<figure class="illus">${tag}<span class="illus-b">${h(T[s.lang].illus)}</span></figure>` : tag;
}

function priceTag(s, p) {
  return `<div class="price"><b>${money(p.price, s.lang)}</b>${p.compareAt > p.price ? `<s>${money(p.compareAt, s.lang)}</s>` : ''}</div>`;
}

export function home(s, base) {
  const t = T[s.lang];
  const items = s.products.filter((p) => !p.hidden);
  const body = `
<section class="wrap">
  ${s.tagline ? `<h1 class="tag"><span>${h(s.tagline)}</span></h1>` : ''}
  <div class="grid">
    ${items
      .map(
        (p) => `<a class="card" href="${base}/p/${p.slug}">
      ${img(s, base, p.images[0], p.title, 'cover')}
      <div class="card-b"><h2>${h(p.title)}</h2>${priceTag(s, p)}<span class="btn sm">${h(t.view)}</span></div>
    </a>`,
      )
      .join('')}
  </div>
</section>`;
  return layout(s, base, { title: s.name + (s.tagline ? ' · ' + s.tagline : ''), desc: s.tagline, body });
}

function offerLabel(s, o) {
  const t = T[s.lang];
  return o.label || `${o.qty} ${o.qty > 1 ? t.units : t.unit}`;
}

function orderForm(s, base, p, err = {}, val = {}) {
  const t = T[s.lang];
  const chosen = Number.isInteger(+val.offer) && p.offers[+val.offer] ? +val.offer : 0;
  const fee = s.delivery.fee || 0;
  return `<form class="order" id="order" method="post" action="${base}/order" novalidate
    data-fee="${fee}" data-cur="${s.lang === 'ar' ? 'درهم' : 'DH'}">
  <input type="hidden" name="product" value="${h(p.slug)}">
  <input type="hidden" name="source" value="${h(val.source || '')}">
  <div class="hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>
  <h2>${h(t.order)} · ${h(t.cod)}</h2>
  ${err._ ? `<p class="err">${h(err._)}</p>` : ''}
  <fieldset class="offers"><legend>${h(p.optionName || t.offer)}</legend>
  ${p.offers
    .map(
      (o, i) => `<label class="offer"><input type="radio" name="offer" value="${i}" data-price="${o.price}" ${i === chosen ? 'checked' : ''}>
      <span class="o-l">${h(offerLabel(s, o))}</span>
      ${o.badge ? `<span class="badge">${h(o.badge)}</span>` : ''}
      <span class="o-p">${money(o.price, s.lang)}</span></label>`,
    )
    .join('')}
  </fieldset>
  ${field('name', t.name, 'text', 'name', err, val)}
  ${field('phone', t.phone, 'tel', 'tel', err, val, 'inputmode="tel" placeholder="06XXXXXXXX" dir="ltr"')}
  ${field('city', t.city, 'text', 'address-level2', err, val, 'list="cities"')}
  ${field('address', t.address, 'text', 'street-address', err, val)}
  <datalist id="cities">${CITIES.map((c) => `<option value="${c}">`).join('')}</datalist>
  <div class="sum"><span>${h(t.total)}</span><b id="total">${money(p.offers[chosen].price + fee, s.lang)}</b></div>
  ${fee ? `<p class="muted">${h(t.deliveryFee)}: ${money(fee, s.lang)}</p>` : `<p class="muted">${h(t.freeDelivery)}</p>`}
  <button class="btn big" type="submit" data-sending="${h(t.sending)}">${h(t.submit)}</button>
  <p class="muted small">${h(t.codLong)} · ${p.preorder ? h(p.preorder) : `${h(t.deliveryIn)} ${h(s.delivery.days)}`}</p>
</form>`;
}

function field(name, label, type, ac, err, val, extra = '') {
  return `<label class="f${err[name] ? ' bad' : ''}"><span>${h(label)}</span>
  <input name="${name}" type="${type}" autocomplete="${ac}" required maxlength="160" value="${h(val[name] || '')}" ${extra}>
  ${err[name] ? `<em>${h(err[name])}</em>` : ''}</label>`;
}

export function product(s, base, p, err = {}, val = {}) {
  const t = T[s.lang];
  const gallery = p.images.length
    ? `<div class="gallery">${p.images.map((f, i) => img(s, base, f, `${p.title} ${i + 1}`)).join('')}</div>`
    : `<div class="gallery">${img(s, base, '', p.title)}</div>`;
  const body = `
<article class="wrap prod">
  <div class="prod-top">
    ${gallery}
    <div class="prod-info">
      <h1>${h(p.title)}</h1>
      ${p.subtitle ? `<p class="sub">${h(p.subtitle)}</p>` : ''}
      ${priceTag(s, p)}
      ${p.preorder ? `<p class="preorder">${h(p.preorder)}</p>` : ''}
      ${p.bullets.length ? `<ul class="bullets">${p.bullets.map((b) => `<li>${h(b)}</li>`).join('')}</ul>` : ''}
      ${orderForm(s, base, p, err, val)}
    </div>
  </div>
  ${p.sections
    .map(
      (sec) => `<section class="sec">${sec.image ? img(s, base, sec.image, sec.title || p.title) : ''}
      <div>${sec.title ? `<h2>${h(sec.title)}</h2>` : ''}${sec.text ? `<p>${h(sec.text)}</p>` : ''}</div></section>`,
    )
    .join('')}
  ${
    p.faq.length
      ? `<section class="faq"><h2>${h(t.faq)}</h2>${p.faq
          .map((f) => `<details><summary>${h(f.q)}</summary><p>${h(f.a)}</p></details>`)
          .join('')}</section>`
      : ''
  }
</article>`;
  const sticky = `<a class="sticky btn big" href="#order" data-label="${h(t.order)}">${h(t.order)} · ${money(p.offers[0].price, s.lang)}</a>`;
  return layout(s, base, {
    title: `${p.title} · ${s.name}`,
    desc: p.subtitle || p.bullets[0] || '',
    body,
    sticky,
    track: { view: { id: p.slug, name: p.title, value: p.price } },
  });
}

export function thanks(s, base, o) {
  const t = T[s.lang];
  const msg =
    s.lang === 'ar'
      ? `السلام عليكم، عندي طلب رقم ${o.ref}`
      : `Bonjour, j'ai passé la commande n° ${o.ref}`;
  const body = `<section class="wrap narrow thanks">
  <h1>${h(t.thanksTitle)}</h1>
  <p>${h(t.thanksText)}</p>
  <dl class="recap">
    <dt>${h(t.ref)}</dt><dd dir="ltr">${h(o.ref)}</dd>
    <dt>${h(t.products)}</dt><dd>${h(o.product_title)} × ${o.qty}</dd>
    <dt>${h(t.total)}</dt><dd>${money(o.total, s.lang)}</dd>
  </dl>
  ${s.whatsapp ? `<a class="btn big" href="https://wa.me/${s.whatsapp}?text=${encodeURIComponent(msg)}">${h(t.contact)}</a>` : ''}
  <p><a href="${base}/">${h(t.back)}</a></p>
</section>`;
  return layout(s, base, {
    title: t.thanksTitle,
    body,
    noindex: true,
    // fired once per order: shop.js keys it by ref in sessionStorage
    track: { purchase: { ref: o.ref, id: o.product, value: o.total, qty: o.qty } },
  });
}

export function infos(s, base) {
  const t = T[s.lang];
  const L = s.legal;
  const rows = [
    ['Raison sociale', L.company],
    ['ICE', L.ice],
    ['RC', L.rc],
    ['Adresse', L.address],
    ['Email', L.email],
    ['WhatsApp', s.whatsapp ? '+' + s.whatsapp : ''],
  ].filter((r) => r[1]);
  const body = `<section class="wrap narrow prose">
  <h1>${h(t.legal)}</h1>
  ${rows.length ? `<dl class="recap">${rows.map(([k, v]) => `<dt>${h(k)}</dt><dd>${h(v)}</dd>`).join('')}</dl>` : ''}
  <h2>${h(t.cod)}</h2><p>${h(t.codLong)}. ${h(t.deliveryIn)} ${h(s.delivery.days)}.</p>
  <h2>${h(t.returns)}</h2><p>${h(L.returns || (s.lang === 'ar' ? 'إلى وصلك منتج فيه عيب، تواصل معانا فـ 48 ساعة ونبدلوه ليك.' : 'Produit défectueux à la réception : contactez-nous sous 48 h, nous l’échangeons.'))}</p>
  <h2>${h(t.privacy)}</h2><p>${h(t.privacyText)}</p>
  ${hasPixels(s) ? `<p>${h(t.pixelNote)}</p>` : ''}
</section>`;
  return layout(s, base, { title: `${t.legal} · ${s.name}`, body });
}

export function notFound(s, base) {
  const t = T[s.lang];
  return layout(s, base, {
    title: t.notFound,
    noindex: true,
    body: `<section class="wrap narrow"><h1>${h(t.notFound)}</h1><p><a href="${base}/">${h(t.back)}</a></p></section>`,
  });
}

export function hub(stores) {
  const list = [...stores.values()].filter((s) => !s.hidden);
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Boutiques</title><link rel="stylesheet" href="/assets/admin.css?v=1"></head>
<body><main class="wrap"><h1>Boutiques</h1><ul class="plain">${list
    .map((s) => `<li><a href="/${s.slug}/">${h(s.name)}</a>${s.demo ? ' <span class="pill">démo</span>' : ''}</li>`)
    .join('')}</ul></main></body></html>`;
}
