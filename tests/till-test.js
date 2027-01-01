// Run: node tests/till-test.js <node_modules folder with esbuild and preact> [screenshot folder]
// Talk on the phone, ring it up on the register (Dec 26 2026), both ends for real: the app's "Listen for an order" screen
// sends the order, the pos-api Edge Function (on a pretend database) hands it over, and the Customer order button's own
// screen puts it in a pretend Shopify cart. Made-up books and people only.
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  crypto = require('crypto');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..'),
  NM = path.resolve(process.argv[2] || 'node_modules'),
  OUT = process.argv[3] || '';
const esbuild = require(path.join(NM, 'esbuild')),
  pw = require('playwright');
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'till-'));

// ---------- the store's database, and pos-api on top of it ----------
const variant = (id, title, isbn, price, have) => ({
  variant_id: id,
  product_id: id,
  inventory_item_id: id,
  product_title: title,
  variant_title: 'Default Title',
  price,
  available: have,
  barcode: isbn,
  sku: '',
  vendor: 'VIZ',
  product_type: 'Manga',
  status: 'ACTIVE',
});
const DB = {
  shopify_conn: [{ id: 1, shop: 'test.myshopify.com' }],
  shopify_variants: [
    variant(1, 'After God, Vol. 1', '9781974700004', 14.99, 2),
    variant(2, 'After God, Vol. 2', '9781974700011', 14.99, 0),
    variant(3, 'Ready Player One', '9780307887443', 18, 1),
  ],
  shopify_costs: [1, 2, 3].map(n => ({ inventory_item_id: n, cost: 7.5 })),
  app_docs: [{ key: 'wants', version: 1, data: { list: [] } }],
};
const wants = () => DB.app_docs.find(x => x.key === 'wants').data;
function from(table) {
  let rows = (DB[table] || []).slice();
  const api = {
    select: () => api,
    order: () => api,
    eq: (k, v) => ((rows = rows.filter(r => r[k] === v)), api),
    in: (k, v) => ((rows = rows.filter(r => v.includes(r[k]))), api),
    like: (k, p) => ((rows = rows.filter(r => String(r[k]).startsWith(p.replace(/%/g, '')))), api),
    ilike: (k, p) => ((rows = rows.filter(r => new RegExp(p.replace(/%/g, '.*'), 'i').test(String(r[k])))), api),
    or: e => {
      const sets = [...e.matchAll(/(\w+)\.in\.\(([^)]*)\)/g)];
      rows = rows.filter(r => sets.some(m => m[2].split(',').includes(String(r[m[1]]))));
      return api;
    },
    limit: n => ((rows = rows.slice(0, n)), api),
    single: () => Promise.resolve({ data: structuredClone(rows[0] || null) }),
    maybeSingle: () => api.single(),
    then: f => Promise.resolve({ data: structuredClone(rows) }).then(f),
    update: v => {
      const f = [],
        u = {
          eq: (k, x) => (f.push([k, x]), u),
          select: () => {
            const r = DB[table].find(y => f.every(([k, x]) => y[k] === x));
            if (r) Object.assign(r, structuredClone(v));
            return Promise.resolve({ data: r ? [r] : [], error: null });
          },
        };
      return u;
    },
  };
  return api;
}
let handler;
async function server() {
  globalThis.__fakeFrom = from;
  const env = { SHOPIFY_CLIENT_SECRET: 's', SHOPIFY_CLIENT_ID: 'c', SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'y' };
  globalThis.Deno = { env: { get: k => env[k] }, serve: f => (handler = f) };
  fs.writeFileSync(path.join(TMP, 'sb.mjs'), 'export const createClient = () => ({ from: globalThis.__fakeFrom });');
  fs.copyFileSync(path.join(ROOT, 'supabase/functions/_shared/orderrules.js'), path.join(TMP, 'rules.mjs'));
  const ts = fs
    .readFileSync(path.join(ROOT, 'supabase/functions/pos-api/index.ts'), 'utf8')
    .replace('npm:@supabase/supabase-js@2', './sb.mjs')
    .replace('../_shared/orderrules.js', './rules.mjs')
    .replace('../_shared/shopify-token.ts', './token.mjs');
  const tok = fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/shopify-token.ts'), 'utf8');
  fs.writeFileSync(path.join(TMP, 'token.mjs'), esbuild.transformSync(tok, { loader: 'ts' }).code);
  fs.writeFileSync(path.join(TMP, 'fn.mjs'), esbuild.transformSync(ts, { loader: 'ts' }).code);
  await import(pathToFileURL(path.join(TMP, 'fn.mjs')).href);
}
const b64 = x => Buffer.from(x).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000),
    shop = 'https://test.myshopify.com',
    body = { iss: shop + '/admin', dest: shop, aud: 'c', sub: '1', exp: now + 60, nbf: now - 5 },
    t = b64('{"alg":"HS256","typ":"JWT"}') + '.' + b64(JSON.stringify(body));
  return t + '.' + crypto.createHmac('sha256', 's').update(t).digest('base64url');
}
const api = async body => {
  const r = await handler(
    new Request('https://fn/', { method: 'POST', headers: { Authorization: 'Bearer ' + token() }, body }),
  );
  return { status: r.status, body: await r.text() };
};

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.svg': 'image/svg+xml',
};
async function phone(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
  });
  await ctx.route('https://shop.test/**', q => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.request().url()).pathname).replace(/\/$/, '/index.html'));
    return fs.existsSync(f)
      ? q.fulfill({
          status: 200,
          body: fs.readFileSync(f),
          contentType: types[path.extname(f)] || 'application/octet-stream',
        })
      : q.fulfill({ status: 404, body: '' });
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.__rec = this;
      }
      stop() {
        if (this.onend) this.onend();
      }
    };
    window.__say = l =>
      window.__rec.onresult({ results: l.map(x => Object.assign([{ transcript: x }], { isFinal: true })) });
  });
  await page.goto('https://shop.test/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.evaluate(
    inv => {
      const s = SSApp.state();
      s.tier = 'owner';
      s.inv[s.site] = inv;
      s.wants = { list: [] };
      SSApp.save(true);
      location.hash = '#/fast';
    },
    DB.shopify_variants.map(v => ({
      t: v.product_title,
      isbn: v.barcode,
      have: v.available,
      price: v.price,
      cost: 7.5,
      vendor: 'VIZ',
    })),
  );
  return page;
}
// The register: the button's real screen, with Shopify's parts pretended
async function register(browser, js) {
  const page = await (
    await browser.newContext({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 })
  ).newPage();
  page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  await page.route('**/functions/v1/pos-api', async q => {
    if (page.offline) return q.abort();
    const a = await api(q.request().postData());
    if (page.lose) return ((page.lose = false), q.abort());
    return q.fulfill({
      status: a.status,
      body: a.body,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  await page.route('https://reg.test/', q =>
    q.fulfill({
      contentType: 'text/html',
      body: '<style>body{font:16px sans-serif;margin:20px}s-section,s-stack,s-box,s-text,s-heading,s-banner,s-clickable,s-button{display:block;margin:8px 0}s-heading{font-weight:bold}s-banner::before{content:attr(heading)}s-button{border:1px solid;border-radius:8px;padding:12px;text-align:center}s-button[variant=primary]{background:#1f4d3a;color:#fff}s-button[disabled]{opacity:.4}s-clickable{border:1px solid #bbb;border-radius:8px;padding:8px}</style><body></body>',
    }),
  );
  await page.addInitScript(
    ({ variants, token }) => {
      const cart = (window.__cart = []);
      window.close = () => (window.__closed = true);
      window.shopify = {
        session: { getSessionToken: async () => token },
        toast: { show: t => (window.__toast = t) },
        scanner: { scannerData: { current: { subscribe: f => ((window.__scan = d => f({ data: d })), () => {}) } } },
        cart: {
          addLineItem: async (id, qty) => (cart.push({ id, qty }), 'u' + cart.length),
          addCustomSale: async x => (cart.push(x), 'u' + cart.length),
          removeLineItem: async () => {},
        },
        productSearch: {
          fetchProductVariantsWithIds: async ids => ({
            fetchedResources: variants
              .filter(v => ids.includes(v.variant_id))
              .map(v => ({ id: v.variant_id, inventoryIsTracked: true, inventoryAtLocation: v.available })),
          }),
          searchProducts: async ({ queryString: s }) => ({
            items: variants
              .filter(v => v.barcode === s || v.product_title.toLowerCase().includes(s.toLowerCase()))
              .map(v => ({
                title: v.product_title,
                hasOnlyDefaultVariant: true,
                variants: [
                  {
                    id: v.variant_id,
                    price: v.price,
                    barcode: v.barcode,
                    inventoryIsTracked: true,
                    inventoryAtLocation: v.available,
                  },
                ],
              })),
          }),
        },
      };
    },
    { variants: DB.shopify_variants, token: token() },
  );
  await page.goto('https://reg.test/');
  await page.addScriptTag({ type: 'module', content: js });
  await page.waitForFunction(() => window.__scan);
  page.tap = t => page.locator('s-button,s-clickable', { hasText: t }).first().click();
  page.off = t =>
    page
      .locator('s-button', { hasText: t })
      .first()
      .evaluate(b => !!(b.disabled || b.hasAttribute('disabled')));
  return page;
}

(async () => {
  await server();
  const js = (
    await esbuild.build({
      stdin: {
        contents: 'import go from "./shopify-app/extensions/customer-order/src/Modal.jsx"; go();',
        resolveDir: ROOT,
      },
      bundle: true,
      write: false,
      format: 'esm',
      jsx: 'automatic',
      jsxImportSource: 'preact',
      nodePaths: [NM],
    })
  ).outputFiles[0].text;
  const browser = await pw.chromium.launch();
  const shot = (p, n) => (OUT ? p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);

  // the iPad is already open when the phone sends
  const reg = await register(browser, js);
  const app = await phone(browser);
  const talk = async lines => {
    await app.getByRole('button', { name: 'Listen for an order' }).click();
    await app.evaluate(l => window.__say(l), lines);
    await app.waitForTimeout(900);
    await app.getByRole('button', { name: 'Stop listening' }).click();
    await app.waitForSelector('.fastsay');
  };
  // what the app's sync does: the shared area goes to the database, and comes back
  const sync = async () => {
    Object.assign(wants(), await app.evaluate(() => SSApp.state().wants));
  };
  const send = () => app.getByRole('button', { name: 'Send to the register' }).click();
  await talk([
    'Hi there, the roads are all ice today.',
    'Can you order After God volume one and two for me?',
    'Sure. When do you need it by?',
    'No rush. We are off to Duluth for the weekend.',
    "What's your name?",
    "It's Dana.",
  ]);
  await send();
  ok(
    !(await app.evaluate(() => (SSApp.state().wants.till || []).length)),
    'phone: nothing is sent without a way to reach them',
  );
  await app.getByLabel('Phone or email').fill('555-0100');
  await app.getByLabel('Phone or email').blur();
  await app.waitForTimeout(300);
  if ((await app.getByRole('button', { name: 'No rush' }).getAttribute('aria-pressed')) !== 'true') {
    await app.getByRole('button', { name: 'No rush' }).click();
    await app.waitForTimeout(300);
  }
  await shot(app, 'phone-1-ready');
  await send();
  await app.waitForTimeout(300);
  await sync();
  const sent = wants().till[0];
  ok(wants().till.length === 1 && sent.name === 'Dana' && sent.count === 2 && sent.norush, 'phone: one tap sends it');
  ok(
    !/Duluth|ice|roads/.test(JSON.stringify(await app.evaluate(() => SSApp.state().wants))),
    'phone: the talk itself is not sent or kept',
  );
  ok(
    /Waiting at the register/.test(await app.locator('main').innerText()) && !wants().list.length,
    'phone: it says the order is waiting, and it is not saved twice',
  );
  await shot(app, 'phone-2-sent');

  await reg.locator('s-clickable', { hasText: 'From the phone: Dana' }).waitFor({ timeout: 9000 });
  ok(true, 'iPad: the order shows up by itself');
  await shot(reg, 'ipad-1-waiting');
  const reg2 = await register(browser, js); // a second iPad opens the same one
  await reg2.tap('From the phone: Dana');
  await reg.tap('From the phone: Dana');
  await reg.locator('s-button', { hasText: 'with a deposit' }).waitFor();
  await reg.waitForTimeout(400);
  const t = await reg.locator('body').innerText();
  ok(
    /After God, Vol\. 1/.test(t) &&
      /On the shelf \(2 here\)/.test(t) &&
      /After God, Vol\. 2/.test(t) &&
      /No rush/.test(t) &&
      !/undefined|NaN/.test(t),
    'iPad: every book filled in, no typing',
  );
  ok(
    !(await reg.locator('s-text-area').count()) && !(await reg.locator('s-banner[tone=warning]').count()),
    'iPad: no keyboard box, same total as the phone',
  );
  await shot(reg, 'ipad-2-filled');
  reg.lose = true; // the answer to the save gets lost on the way back
  await reg.tap('with a deposit');
  await reg.waitForFunction(() => window.__closed, null, { timeout: 9000 });
  const cart = await reg.evaluate(() => window.__cart);
  ok(
    cart.length === 2 && cart[0].id === 1 && /^Special order deposit: After God, Vol\. 2/.test(cart[1].title),
    'iPad: one tap: the shelf book and the deposit are in the cart, Checkout is next',
  );
  const l = wants().list;
  ok(
    l.length === 1 &&
      l[0].name === 'Dana' &&
      l[0].contact === '555-0100' &&
      l[0].agreed &&
      l[0].via === 'phone, then Shopify POS',
    'saved once on the order list, even with a lost answer',
  );
  ok(wants().till[0].done && !wants().till[0].name && !wants().till[0].books, 'what waited is cleared, name and all');
  await reg2.waitForTimeout(300);
  await reg2.tap('with a deposit');
  await reg2.waitForSelector('s-banner[tone=critical]', { state: 'attached' });
  ok(
    !(await reg2.evaluate(() => window.__cart.length)) && wants().list.length === 1,
    'a second iPad can’t ring the same one again',
  );

  // all off the shelf: no name needed, nothing to save, and it still only goes once
  await app.evaluate(w => (SSApp.state().wants = w), structuredClone(wants()));
  await app.getByLabel('What do they want').fill('ready player one');
  await app.waitForSelector('.fastsay');
  await send();
  await app.waitForTimeout(300);
  await sync();
  await reg2.tap('Go back, leave it waiting');
  await reg2.tap('From the phone: No name');
  await reg2.locator('s-button', { hasText: 'Put 1 book in the sale' }).waitFor();
  await reg2.waitForTimeout(400);
  DB.shopify_variants[2].price = 20; // the price changes before the second look
  await reg2.evaluate(() => window.__scan('9781974700004'));
  await reg2.locator('s-button', { hasText: 'Put 2 books in the sale' }).waitFor();
  await reg2.waitForTimeout(300);
  ok(
    /It was \$18\.00 on the phone and is \$34\.99 now/.test(
      await reg2.locator('s-banner[tone=warning]').getAttribute('heading'),
    ),
    'iPad: a scan adds to it, and a new total is called out',
  );
  await reg2.tap('Put 2 books in the sale');
  await reg2.waitForFunction(() => window.__closed);
  ok(
    (await reg2.evaluate(() => window.__cart.map(x => x.id).join())) === '3,1' &&
      wants().till.every(x => x.done) &&
      wants().list.length === 1,
    'iPad: shelf books go straight in',
  );

  // they changed their mind; and one taken back on the phone
  await app.evaluate(w => (SSApp.state().wants = w), structuredClone(wants()));
  await app.evaluate(() => SSApp.route());
  await app.getByLabel('What do they want').fill('after god 2 by january 30 for Sam');
  await app.waitForSelector('.fastsay');
  await app.getByLabel('Phone or email').fill('555-0101');
  await app.getByLabel('Phone or email').blur();
  await app.waitForTimeout(300);
  await send();
  await app.waitForTimeout(300);
  await sync();
  const reg3 = await register(browser, js);
  await reg3.tap('From the phone: Sam');
  await reg3.locator('s-button', { hasText: 'with a deposit' }).waitFor();
  await reg3.waitForTimeout(300);
  await reg3.tap('They don');
  await reg3.tap('Too expensive');
  await reg3.waitForFunction(() => window.__closed);
  ok(
    wants().list[0].status === 'declined' &&
      wants().list[0].why === 'price' &&
      !(await reg3.evaluate(() => window.__cart.length)),
    'iPad: a no is kept with its reason, nothing in the cart',
  );
  await app.evaluate(w => (SSApp.state().wants = w), structuredClone(wants()));
  await app.evaluate(() => SSApp.route());
  await app.getByLabel('What do they want').fill('after god 1');
  await app.waitForSelector('.fastsay');
  await send();
  await app.waitForTimeout(300);
  await app.getByRole('button', { name: 'Take it back' }).click();
  await app.waitForTimeout(200);
  ok(await app.evaluate(() => SSApp.state().wants.till.every(x => x.done)), 'phone: a sent order can be taken back');

  // Stock check folded in: one scanned book on the shelf shows at once
  const reg4 = await register(browser, js);
  await reg4.evaluate(() => window.__scan('9781974700004'));
  await reg4.locator('s-button', { hasText: 'They want it: add to the sale' }).waitFor();
  await reg4.waitForTimeout(400);
  ok(
    /\$14\.99 · 2 here/.test(await reg4.locator('body').innerText()) &&
      !(await reg4.evaluate(() => window.__cart.length)),
    'iPad: a scan shows price and count, and sells nothing by itself',
  );
  await shot(reg4, 'ipad-3-scan');
  await reg4.tap('Not the right one');
  ok(
    await reg4.locator('s-button', { hasText: 'Put 1 book in the sale' }).count(),
    'iPad: the normal order screen is right behind it',
  );
  await reg4.evaluate(() => window.__scan('9780307887443'));
  await reg4.locator('s-button', { hasText: 'Put 2 books in the sale' }).waitFor();
  ok(true, 'iPad: a second scan makes a list');
  const errs = [reg, reg2, reg3, reg4].flatMap(p => p.errs);
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.log('FAIL ' + e.message);
  process.exit(1);
});
