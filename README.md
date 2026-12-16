# shops

One codebase, many cash-on-delivery stores. Each store is a folder (`stores/<slug>/store.json` + images): its products, language (Arabic RTL or French) and its own design theme. Orders land in one shared admin where a phone team confirms, ships or cancels them.

Built for the Moroccan COD model: no online payment, the customer pays the courier, so the confirmation call is the real checkout.

## What's in it
- **Storefronts**: one-product landing pages, Arabic (RTL) or French, four themes (`mono`, `souk`, `pop`, `zerbiya`) so stores don't look alike.
- **Order form**: name, phone, city; Moroccan phone numbers normalised; a repeat order (same phone, same product, within 24 h) is flagged.
- **Admin** (`/admin`, basic auth): every store's orders in one list, filters by store and status, a "to do" queue (new + no answer), only the next steps that make sense from each status, a one-tap WhatsApp confirmation message, and a CSV export for the courier.
- **Storage**: one SQLite file (`node:sqlite`, no native build), no framework, no build step.
- **Config is checked at start**: a bad `store.json` (slug, language, products) stops the server with a clear message instead of a broken page.

## Run
```sh
cp .env.example .env    # ADMIN_USER, ADMIN_PASSWORD
npm start               # Node >= 24
npm test                # end-to-end smoke test on a throwaway data dir (31 checks)
```
or `docker compose up -d`.

Demo product photos are from Unsplash (credits in each store's `img/CREDITS.txt`).
