// Runs supabase/functions/shopify-sync/index.ts in Node with a fake database and a fake Shopify whose bulk exports are
// switched off (the real first connect, Dec 28 2026): products load page by page, the place is kept between runs,
// a busy Shopify is no error, deleted products drop out, and a store with bulk exports on still uses them.
// Run: node --experimental-strip-types --no-warnings tests/shopify-pages-fn-test.mjs
import fs from 'fs';
import assert from 'assert';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs
  .readFileSync(path.join(here, '../supabase/functions/shopify-sync/index.ts'), 'utf8')
  .replace(/^import \{ createClient \} from "npm:[^"]+";/m, 'const createClient = (globalThis as any).__createClient;')
  .replace(/^import \{ WB \} from "[^"]+";/m, 'const WB = { paidFromSales: () => 0 };')
  .replace('"../_shared/shopify-token.ts"', JSON.stringify(pathToFileURL(path.join(here, '../supabase/functions/_shared/shopify-token.ts')).href));
assert.ok(!/["']npm:/.test(src), 'a new npm: import in the function needs a stand-in in this test');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'spage-')), 'fn.ts');
fs.writeFileSync(tmp, src);

const T = {
  shopify_conn: [
    { id: 1, cron_key: 'k', access_token: 't', shop: 's.myshopify.com', scope: '', bulk_id: null, full_at: null },
  ],
  shopify_variants: [{ variant_id: 9999, product_title: 'Deleted in Shopify', updated_at: '2026-01-01T00:00:00Z' }],
  shopify_costs: [],
  shopify_sync_log: [],
  online_rules: [],
};
const PK = { shopify_variants: 'variant_id', shopify_costs: 'inventory_item_id' };
class Q {
  constructor(t) {
    Object.assign(this, { t, f: [], op: 'select' });
  }
  select(_, o) {
    this.count = o?.count;
    return this;
  }
  eq(c, v) {
    this.f.push(r => r[c] === v);
    return this;
  }
  lt(c, v) {
    this.f.push(r => r[c] < v);
    return this;
  }
  gte(c, v) {
    this.f.push(r => r[c] >= v);
    return this;
  }
  single() {
    this.one = true;
    return this;
  }
  maybeSingle() {
    return this.single();
  }
  insert(rows) {
    return Object.assign(this, { op: 'upsert', rows: [].concat(rows) });
  }
  upsert(rows) {
    return this.insert(rows);
  }
  update(patch) {
    return Object.assign(this, { op: 'update', patch });
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  then(res) {
    const tab = T[this.t],
      pk = PK[this.t];
    if (this.op === 'upsert') {
      for (const r of this.rows) {
        const old = pk && tab.find(x => x[pk] === r[pk]);
        if (old) Object.assign(old, r);
        else tab.push({ ...r });
      }
      return res({ data: null, error: null });
    }
    const hit = tab.filter(r => this.f.every(f => f(r)));
    if (this.op === 'delete') T[this.t] = tab.filter(r => !hit.includes(r));
    const data = hit.map(r => ({ ...r }));
    if (this.op === 'update') hit.forEach(r => Object.assign(r, this.patch));
    return res({ data: this.one ? (data[0] ?? null) : data, count: hit.length, error: null });
  }
}
globalThis.__createClient = () => ({ from: t => new Q(t), rpc: async () => ({ data: 0, error: null }) });

const TOTAL = 230;
let bulkOn = false,
  busyAfter = Infinity,
  pages = 0,
  sizes = [];
const variant = i => ({
  id: `gid://shopify/ProductVariant/${i}`,
  title: 'Default Title',
  sku: `'978${i}`,
  barcode: `978${i}`,
  price: '9.99',
  product: { id: `gid://shopify/Product/${i}`, title: `Book ${i}`, vendor: 'VIZ', status: 'ACTIVE', tags: ['manga'] },
  inventoryItem: {
    id: `gid://shopify/InventoryItem/${i}`,
    tracked: true,
    unitCost: i === 1 ? null : { amount: '5.00' },
    inventoryLevels: {
      pageInfo: { hasNextPage: false },
      nodes: [2, 1].map(n => ({
        quantities: [
          { name: 'available', quantity: n },
          { name: 'on_hand', quantity: n + 1 },
        ],
      })),
    },
  },
});
globalThis.fetch = async (_, o) => {
  const { query, variables: v } = JSON.parse(o.body);
  const J = b => ({ ok: true, status: 200, json: async () => b });
  const no = (message, code) => J({ errors: [{ message, extensions: { code } }] });
  if (query.includes('bulkOperationRunQuery'))
    return bulkOn
      ? J({ data: { bulkOperationRunQuery: { bulkOperation: { id: 'gid://shopify/BulkOperation/7' }, userErrors: [] } } })
      : no('Access denied for bulkOperationRunQuery field.', 'ACCESS_DENIED');
  if (query.includes('locations(')) return J({ data: { locations: { nodes: [{ id: 'a' }, { id: 'b' }] } } });
  if (query.includes('orders('))
    return J({
      data: { shop: { ianaTimezone: 'America/Chicago' }, orders: { pageInfo: { hasNextPage: false }, edges: [] } },
    });
  if (query.includes('productVariants(')) {
    if (v.n > 40) return no('Query cost is 1300, which exceeds the single query max cost limit (1000).', 'MAX_COST_EXCEEDED');
    if (pages >= busyAfter) return no('Throttled', 'THROTTLED');
    pages++;
    sizes.push(v.n);
    const from = Number(v.after ?? 0),
      to = Math.min(TOTAL, from + v.n);
    const nodes = Array.from({ length: to - from }, (_, i) => variant(from + i + 1));
    return J({ data: { productVariants: { pageInfo: { hasNextPage: to < TOTAL, endCursor: String(to) }, nodes } } });
  }
  throw new Error('unexpected query ' + query.slice(0, 80));
};
const wait = globalThis.setTimeout;
globalThis.setTimeout = (f, ms) => wait(f, Math.min(ms, 1)); // no real waiting when Shopify is busy
let handler;
globalThis.Deno = { env: { get: k => (k === 'SUPABASE_URL' ? 'http://db' : undefined) }, serve: f => (handler = f) };
await import(pathToFileURL(tmp));
const run = async action =>
  (
    await handler(
      new Request('http://f', { method: 'POST', headers: { 'x-sync-key': 'k' }, body: JSON.stringify({ action }) }),
    )
  ).json();
const conn = () => T.shopify_conn[0];

// bulk exports are off and Shopify gets busy after two pages: no error, and the place is saved
busyAfter = 2;
let r = await run('tick');
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal(r.more, true);
assert.ok(r.loaded > 0 && r.loaded < TOTAL);
assert.ok(conn().bulk_id.startsWith('page:') && conn().bulk_id.length > 5, conn().bulk_id);
assert.ok(!conn().full_at, 'not finished yet');
assert.ok(conn().orders_at, 'sales came in too');
assert.ok(sizes[0] <= 40, 'a page Shopify calls too big is made smaller');
assert.ok(
  T.shopify_variants.some(x => x.variant_id === 9999),
  'nothing is dropped before every page was seen',
);
// the next run carries on from there and finishes
busyAfter = Infinity;
r = await run('products');
assert.equal(r.more, false, JSON.stringify(r));
assert.equal(r.loaded, TOTAL);
assert.equal(pages, Math.ceil(TOTAL / sizes[0]), 'it did not start over');
assert.equal(conn().bulk_id, null);
assert.ok(conn().full_at);
assert.equal(T.shopify_variants.length, TOTAL, 'every product once, the deleted one gone');
const one = T.shopify_variants.find(x => x.variant_id === 2);
assert.deepEqual([one.available, one.on_hand, one.sku, one.price, one.tags], [3, 5, '9782', 9.99, 'manga']);
assert.equal(T.shopify_costs.find(x => x.inventory_item_id === 2).cost, 5);
assert.equal(T.shopify_costs.find(x => x.inventory_item_id === 1).cost, null);
// fresh products are left alone until the hour is up; with bulk exports on, those are used
const calm = pages;
await run('tick');
assert.equal(pages, calm);
bulkOn = true;
r = await run('full');
assert.equal(conn().bulk_id, 'gid://shopify/BulkOperation/7');
assert.equal(pages, calm);
assert.ok(!r.more);
console.log('All passed');
