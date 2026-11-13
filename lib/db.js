import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const STATUSES = ['new', 'no_answer', 'confirmed', 'shipped', 'delivered', 'returned', 'cancelled'];

export function openDb(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'shops.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY,
      ref TEXT UNIQUE NOT NULL,
      store TEXT NOT NULL,
      product TEXT NOT NULL,
      product_title TEXT NOT NULL,
      qty INTEGER NOT NULL,
      total INTEGER NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      attempts INTEGER NOT NULL DEFAULT 0,
      dup INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS orders_store_day ON orders(store, created_at);
    CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone);
    -- cookie-free page-view counter per product per day (for conversion rate)
    CREATE TABLE IF NOT EXISTS views (
      day TEXT NOT NULL, store TEXT NOT NULL, product TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, store, product)
    );
    -- ad spend entered by hand from Meta/TikTok, in MAD
    CREATE TABLE IF NOT EXISTS spend (
      day TEXT NOT NULL, store TEXT NOT NULL, product TEXT NOT NULL, amount INTEGER NOT NULL,
      PRIMARY KEY (day, store, product)
    );
  `);
  return db;
}
