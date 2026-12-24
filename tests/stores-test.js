// Run: node tests/stores-test.js [screenshot folder]
// One app, many stores (app/stores.js, app/store.html). Two made-up stores; their servers are stand-ins, nothing online is touched.
//   A. a device with no store opens the home store exactly as before
//   B. a store code opens that store: its sign-in goes only to its own server
//   C. what one store saves on the device can't be seen from the other, and comes back when you switch back
//   D. a link never switches a device already in use without a tap; unknown codes and foreign servers are refused
//   E. sign-in links, installed apps and shared links keep the store
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '', APP = 'https://shop.test/shop-steady/app/';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png', '.webp':'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const HOME = fs.readFileSync(path.join(ROOT, 'app/config.js'), 'utf8').match(/https:\/\/([a-z0-9]{20})/)[1];
const A = 'a'.repeat(20), B = 'b'.repeat(20);
const DIR = { 'maple-42': { code:'maple-42', url:`https://${A}.supabase.co`, key:'sb_publishable_maplemaple' }, 'cedar-7': { code:'cedar-7', url:`https://${B}.supabase.co`, key:'sb_publishable_cedarcedar' },
  'evil-1': { code:'evil-1', url:'https://evil.example.com', key:'sb_publishable_evilevil1' } };

(async () => {
  const b = await chromium.launch(), hosts = [], errs = [];
  const device = async () => {
    const ctx = await b.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block', deviceScaleFactor:OUT ? 2 : 1 });
    await ctx.route(/supabase\.co/, r => { hosts.push(new URL(r.request().url()).host.split('.')[0]); r.fulfill({ status:400, contentType:'application/json', headers:{ 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' }, body:'{"error":"invalid_grant","msg":"Invalid login credentials"}' }); });
    await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/shop-steady/, ''); if (p.endsWith('/')) p += 'index.html';
      const m = p.match(/^\/app\/stores\/([a-z0-9-]+)\.json$/); if (m) return DIR[m[1]] ? r.fulfill({ status:200, contentType:'application/json', body:JSON.stringify(DIR[m[1]]) }) : r.fulfill({ status:404, body:'nf' });
      const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status:404, body:'nf' }); r.fulfill({ status:200, body:fs.readFileSync(f), contentType:types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(page.url() + ' ' + e.message)); return page; };
  // Our own wait: older Playwright's waitForFunction retries with eval, which the pages' security rules refuse.
  const until = async (p, fn) => { for (let i = 0; i < 200; i++){ if (await p.evaluate(fn).catch(() => false)) return; await p.waitForTimeout(50); } throw new Error('timed out: ' + fn); };
  const ready = p => until(p, () => !!(window.SSApp && window.SSApp.sb));
  const signIn = async p => { hosts.length = 0; await p.fill('#email', 'ann@maple.test'); await p.fill('#password', 'not-a-real-one'); await p.click('#pwForm button'); await until(p, () => !document.getElementById('gateMsg').hidden); return [...new Set(hosts)].join(); };
  const code = p => p.evaluate(() => window.STUBE.code);

  // A
  let p = await device(); await p.goto(APP); await ready(p);
  ok(await code(p) === 'home' && await signIn(p) === HOME, 'A. no store saved: the home store, on its own server');
  ok(await p.evaluate(() => { localStorage.setItem('probe', '1'); return Object.prototype.hasOwnProperty.call(localStorage, 'probe'); }), 'A. the home store\'s saved data keeps its usual names');
  ok(/Not your store/.test(await p.innerText('#gate')), 'A. the sign-in screen says whose it is and offers another store');
  if (OUT) await p.screenshot({ path:path.join(OUT, 'home-signin.png') });

  // B
  p = await device(); await p.goto(APP + 'store.html'); if (OUT) await p.screenshot({ path:path.join(OUT, 'open-your-store.png') });
  await p.fill('#code', 'Maple-42'); await p.click('#f button'); await ready(p);
  ok(await code(p) === 'maple-42' && await signIn(p) === A, 'B. a typed code opens that store, and sign-in goes only there');
  ok(await p.evaluate(() => SSApp.D.SITES.length === 1 && SSApp.site().name === 'Your store'), 'B. it starts as one unnamed store, not ours');
  if (OUT) await p.screenshot({ path:path.join(OUT, 'store-signin.png') });
  await p.goto(APP); await ready(p); ok(await code(p) === 'maple-42', 'B. the device remembers it');

  // C
  const put = v => p.evaluate(async v => { SSApp.state().probe = v; SSApp.save(true); sessionStorage.setItem('probe', v);
    await new Promise((y, n) => { const r = indexedDB.open('shop-steady-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onerror = n; r.onsuccess = () => { const t = r.result.transaction('b', 'readwrite'); t.objectStore('b').put(v, 'probe'); t.oncomplete = () => { r.result.close(); y(); }; }; }); }, v);
  const get = () => p.evaluate(async () => [SSApp.state().probe, sessionStorage.getItem('probe'), await new Promise(y => { const r = indexedDB.open('shop-steady-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => { const q = r.result.transaction('b').objectStore('b').get('probe'); q.onsuccess = () => { r.result.close(); y(q.result); }; }; })].map(x => x || null).join());
  await put('maple');
  await p.goto(APP + '?store=cedar-7'); await p.waitForURL(/store\.html/);
  ok(/set up for another store/.test(await p.innerText('main')), 'D. a link asks before switching a device in use');
  await p.goto(APP); await ready(p); ok(await code(p) === 'maple-42' && await get() === 'maple,maple,maple', 'D. leaving that page changes nothing');
  await p.goto(APP + '?store=cedar-7'); await p.waitForURL(/store\.html/); await p.click('#f button'); await ready(p);
  ok(await code(p) === 'cedar-7' && await get() === ',,', 'C. the second store sees none of the first one\'s saved data');
  await put('cedar'); ok(await signIn(p) === B, 'C. and signs in on its own server');
  await p.evaluate(() => localStorage.clear());
  await p.goto(APP + 'store.html'); await p.fill('#code', 'maple-42'); await p.click('#f button'); await ready(p);
  ok(await get() === 'maple,maple,maple', 'C. switching back brings the first store\'s data back, even after the other cleared its own');
  await p.goto(APP + 'store.html'); await p.fill('#code', 'home'); await p.click('#f button'); await ready(p);
  ok(await code(p) === 'home' && await get() === ',,', 'C. the home store sees neither');

  // D
  p = await device(); await p.goto(APP + '?store=nope-1'); await p.waitForSelector('#msg:not([hidden])'); ok(/don't have a store/.test(await p.innerText('#msg')), 'D. an unknown code says so');
  await p.goto(APP + '?store=evil-1'); await p.waitForSelector('#msg:not([hidden])'); ok(/isn't ready/.test(await p.innerText('#msg')) && await p.evaluate(() => !localStorage.getItem('stube-store')), 'D. a server that isn\'t ours is never saved');

  // E
  p = await device(); await p.goto(APP + 'jot.html?store=maple-42#k=' + '0a'.repeat(18)); await p.waitForURL(/jot\.html\?store=maple-42/); await until(p, () => !!window.STUBE && STUBE.code === 'maple-42');
  await p.fill('#what', 'a book'); hosts.length = 0; await p.click('#f [type=submit]'); await p.waitForSelector('#msg:not([hidden])');
  ok(hosts.join() === A && /#k=0a0a/.test(p.url()), 'E. a private note link opens the right store with its key');
  p = await device(); await p.goto(APP + '?store=maple-42#access_token=made-up'); await p.waitForURL(/index\.html\?store=maple-42/); await ready(p);
  ok(await code(p) === 'maple-42', 'E. an emailed sign-in link lands in its store on a new phone');
  ok(await p.evaluate(() => SSApp.storeLink() === 'https://shop.test/shop-steady/app/?store=maple-42' && SSApp.storeLink('jot.html').endsWith('/jot.html?store=maple-42') && document.querySelector('link[rel=manifest]').getAttribute('href') === 'stores/maple-42.webmanifest'), 'E. links to share and the installed app carry the store');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
})();
