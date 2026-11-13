// node tools/new_store.js <slug> "<Name>" [ar|fr]
// Creates stores/<slug>/store.json with one placeholder product, marked demo until real content is in.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [slug, name, lang = 'ar'] = process.argv.slice(2);
if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(slug || '') || !name || !['ar', 'fr'].includes(lang)) {
  console.error('usage: node tools/new_store.js <slug> "<Name>" [ar|fr]');
  process.exit(1);
}
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'stores', slug);
if (fs.existsSync(dir)) {
  console.error(`stores/${slug} already exists`);
  process.exit(1);
}
const ar = lang === 'ar';
const store = {
  slug,
  name,
  lang,
  demo: true,
  tagline: '',
  domains: [],
  whatsapp: '',
  theme: { primary: '#0F5C4D', accent: '#F2B33D', bg: '#FFFDF8', ink: '#1B1B1B' },
  delivery: { fee: 0, days: ar ? '24 حتى 72 ساعة' : '24 à 72 h' },
  pixels: { meta: '', tiktok: '' },
  legal: { company: '', ice: '', email: '' },
  products: [
    {
      slug: 'produit-1',
      title: ar ? 'سمية المنتج' : 'Nom du produit',
      subtitle: ar ? 'جملة وحدة كتقول شنو كيحل ليك' : 'Une phrase : quel problème il règle',
      images: [],
      price: 199,
      compareAt: null,
      offers: [{ qty: 1, price: 199 }, { qty: 2, price: 349, badge: ar ? 'وفر 49 درهم' : '-49 DH' }],
      bullets: [],
      sections: [],
      faq: [],
    },
  ],
};
fs.mkdirSync(path.join(dir, 'img'), { recursive: true });
fs.writeFileSync(path.join(dir, 'store.json'), JSON.stringify(store, null, 2) + '\n');
console.log(`created stores/${slug}/store.json · put photos in stores/${slug}/img/ · set "demo": false when it's real`);
