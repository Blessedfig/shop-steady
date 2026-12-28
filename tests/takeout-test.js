// "Download all your data" (app/takeout.js): with a stand-in database, every record, picture and upload is in the zip,
// page by page; a part that fails is named, never skipped quietly; and the real button downloads a zip that opens.
// Run: node tests/takeout-test.js [screenshot folder]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { build, crc32 } = require('../app/takeout.js');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'takeout-'));
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
// Python's zipfile reads it back and checks every checksum: a reader we did not write.
const open = file =>
  JSON.parse(
    execFileSync(
      'python3',
      [
        '-I',
        '-c',
        'import sys,zipfile,json,base64\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps({n:base64.b64encode(z.read(n)).decode() for n in z.namelist()}))',
        file,
      ],
      { maxBuffer: 1e9 },
    ).toString(),
  );
const text = (z, n) => Buffer.from(z[n] || '', 'base64').toString();

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
function shop(o = {}) {
  const T = {
    app_photos: Array.from({ length: 12 }, (_, i) => ({ id: 'ph/' + i, data: 'data:image/png;base64,' + PNG })),
    purchase_orders: Array.from({ length: 1201 }, (_, i) => ({ id: i, po_number: 'PO-' + i })),
    receipts: [{ exp_id: 'e1', image: 'data:image/jpeg;base64,' + PNG }],
    team_voice: [{ id: 'v1', said: 'Café printer jams' }],
    vendors: [],
  };
  const files = {
    'business-papers': { 'w9/form.pdf': 'pdf-one', 'w9/Form.pdf': 'pdf-two', 'lease.pdf': 'lease' },
    'book-intake': { 'photos/a.jpg': 'aaa' },
    'social-photos': {},
    'vendor-feeds': {},
  };
  for (let i = 0; i < 130; i++) files['social-photos']['post-' + String(i).padStart(3, '0') + '.jpg'] = 'pic' + i;
  return {
    rpc: async (f, a) => {
      if (o.old) return { error: { message: 'Could not find the function' } };
      if (f === 'takeout_parts') return { data: Object.keys(T).map(t => ({ t, n: T[t].length })) };
      if (o.bad === a.p_table && a.p_from > 0) return { error: { message: 'timeout' } };
      return { data: JSON.parse(JSON.stringify(T[a.p_table].slice(a.p_from, a.p_from + a.p_n))) };
    },
    storage: {
      from: b => ({
        list: async (dir, { limit, offset }) => {
          const pre = dir ? dir + '/' : '',
            seen = new Map();
          Object.keys(files[b])
            .filter(k => k.startsWith(pre))
            .forEach(k => {
              const [n, ...rest] = k.slice(pre.length).split('/');
              seen.set(n, rest.length ? null : 'id-' + k);
            });
          return {
            data: [...seen]
              .sort()
              .map(([name, id]) => ({ name, id }))
              .slice(offset, offset + limit),
          };
        },
        download: async p => (o.badFile === p ? { error: { message: 'gone' } } : { data: new Blob([files[b][p]]) }),
      }),
    },
  };
}
const save = async (r, n) => {
  const f = path.join(TMP, n);
  fs.writeFileSync(f, Buffer.from(await r.blob.arrayBuffer()));
  return open(f);
};

(async () => {
  ok(crc32(Buffer.from('123456789')) === 0xcbf43926, 'the checksum matches the published test value');
  const state = { people: [{ n: 'Zoë' }] };
  let r = await build({ sb: shop(), state, by: 'Olive' }),
    z = await save(r, 'all.zip');
  const names = Object.keys(z);
  ok(
    !r.missing.length && /Every part downloaded/.test(text(z, 'READ-ME.txt')),
    'nothing missing, and the READ-ME says so',
  );
  ok(JSON.parse(text(z, 'records/purchase_orders.json')).length === 1201, 'supplier orders: every page');
  ok(
    /Café printer jams/.test(text(z, 'records/team_voice.json')) && /Zoë/.test(text(z, 'this-device.json')),
    "team posts and this device's copy, accents intact",
  );
  ok(
    names.filter(n => n.startsWith('photos/')).length === 12 &&
      z['photos/ph_0.png'] === PNG &&
      names.includes('receipt-photos/e1.jpg'),
    'photos and receipts come out as pictures',
  );
  ok(!/base64/.test(text(z, 'records/app_photos.json')), 'the photo records point to the pictures');
  ok(names.filter(n => n.startsWith('files/social-photos/')).length === 130, 'more than one page of uploads');
  const papers = names.filter(n => n.startsWith('files/business-papers/'));
  ok(
    papers.length === 3 && new Set(papers.map(n => n.toLowerCase())).size === 3,
    'two papers whose names differ only by a capital both survive: ' + papers.join(', '),
  );

  r = await build({ sb: shop({ bad: 'purchase_orders', badFile: 'lease.pdf' }), state, by: 'Olive' });
  z = await save(r, 'part.zip');
  ok(
    r.missing.length === 2 &&
      /NOT COMPLETE/.test(text(z, 'READ-ME.txt')) &&
      /purchase_orders \(500 of 1201/.test(text(z, 'READ-ME.txt')) &&
      /lease\.pdf: gone/.test(text(z, 'READ-ME.txt')),
    'parts that fail are named: ' + r.missing.join(' | '),
  );
  r = await build({ sb: shop({ old: true }), state, by: 'Olive' });
  ok(
    r.missing.some(x => /^Records/.test(x)),
    'a database without this update: said, not hidden',
  );

  // ---------- the real button, in the demo ----------
  const b = await chromium.launch();
  const ctx = await b.newContext({
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: OUT ? 2 : 1,
    acceptDownloads: true,
  });
  await ctx.route('https://shop.test/**', q => {
    const u = new URL(q.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return q.fulfill({ status: 404, body: 'nf' });
    q.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, q => q.abort());
  const page = await ctx.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded() && SSApp.state().shifts, null, { timeout: 30000 });
  await page.evaluate(() => {
    SSApp.state().tier = 'owner';
    location.hash = '#/setup';
    SSApp.route();
  });
  const btn = page.locator('main button', { hasText: 'Download everything (.zip)' });
  await btn.waitFor();
  if (OUT)
    await page
      .locator('main .card', { hasText: 'Download all your data' })
      .screenshot({ path: path.join(OUT, 'takeout.png') });
  let [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  const f = path.join(TMP, 'demo.zip');
  await dl.saveAs(f);
  z = open(f);
  const dev = JSON.parse(text(z, 'this-device.json'));
  ok(
    /^downtown-stube-data-.*\.zip$/.test(dl.suggestedFilename()) && dev.data.shifts && !('tier' in dev.data),
    'the button downloads a zip that opens: ' + dl.suggestedFilename(),
  );
  await page.waitForTimeout(500);
  ok(/Last complete download on this device/.test(await page.locator('main').innerText()), 'and the screen says when');
  // signed in, with one part failing
  await page.evaluate(() => {
    SSApp.demo = false;
    SSApp.sb = {
      rpc: async f => (f === 'takeout_parts' ? { data: [{ t: 'vendors', n: 1 }] } : { error: { message: 'timeout' } }),
      storage: { from: () => ({ list: async () => ({ data: [] }) }) },
    };
  });
  [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  await page.waitForTimeout(400);
  ok(
    /not complete, so it does not count\. Missing: vendors/.test(await page.locator('main').innerText()),
    'signed in with a failing part: the screen says it is not complete and names the part',
  );
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  fs.rmSync(TMP, { recursive: true });
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
