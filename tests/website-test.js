// Run: node tests/website-test.js [screenshot folder]
// Website screen (app/website.js): the store's website next to its social media.
//   A. rules: merging edits into site.json (same rules as the site-publish function), moving sections, address checks
//   B. demo app (Playwright): the owner reorders the home page, hides a section, adds a notice and publishes; a person
//      the owner lets "change the website" can, one who isn't allowed sees it read-only; the hub shows the website card
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const W = require(path.join(ROOT, 'app', 'website.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const cur = {sections:[{id:'bookjar'}, {id:'visit'}, {id:'stay'}], order:['bookjar','visit','stay'], hidden:[], notice:{text:'', link:'', until:''}};
const m = W.merge(cur, {order:['stay','zzz'], hidden:['visit'], notice:{text:' Closed  Dec 25 ', link:'#visit', until:'2026-12-26'}}, '2026-12-21');
ok(m.order.join() === 'stay,bookjar,visit' && m.hidden.join() === 'visit' && m.notice.text === 'Closed Dec 25' && m.updated === '2026-12-21', 'edits merge, unknown ids dropped');
ok(W.merge(cur, {hidden:['bookjar','visit','stay']}, 'd').error && W.merge(cur, {notice:{text:'x', link:'javascript:alert(1)'}}, 'd').error, 'all hidden or a bad link refused');
ok(W.move(['a','b','c'], 'b', -1).join() === 'b,a,c' && W.move(['a','b','c'], 'a', -1).join() === 'a,b,c' && W.move(['a','b','c'], 'c', 1).join() === 'a,b,c', 'move up and down, ends stay put');
ok(W.okRepo('Blessedfig/blessedfig-shop') && !W.okRepo('blessedfig') && W.okUrl('https://www.theblessedfigtree.com') && !W.okUrl('http://x.com') && !W.okUrl('javascript:1'), 'repository and address checks');
const sp = W.storePage({name:'Fig <Tree>', kind:'Bookstore', street:'100 Main St', city:'Anytown', state:'WI', zip:'54409', phone:'715-555-0100', hours:'Tue–Sun 10 am–6 pm', links:[{t:'Facebook', url:'https://www.facebook.com/x'}, {t:'Bad', url:'javascript:alert(1)'}]});
ok(/Fig &lt;Tree&gt;/.test(sp.html) && /tel:7155550100/.test(sp.html) && /maps\/search/.test(sp.html) && /Tue–Sun/.test(sp.html) && /facebook\.com\/x/.test(sp.html) && !/javascript:/.test(sp.html) && !sp.missing.length, 'store page: escaped, phone, map, hours, only https links');
ok(W.storePage({}).missing.join() === 'store name,street address,hours,phone', 'store page says what is missing');
ok(W.KINDS.wordpress.edit({url:'https://x.com/'}) === 'https://x.com/wp-admin/' && W.KINDS.github.edit({repo:'a/b'}) === 'https://github.com/a/b', 'editor links per builder');

(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  const ctx = await b.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const go = async (tier, hash, name) => { await page.evaluate(o => { const A = SSApp; A.myName = o.name || ''; A.state().tier = o.tier; A.save(true); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash, name }); await page.waitForTimeout(500); };
  const txt = () => page.locator('main').innerText();
  // no website yet: the simple page comes first
  await page.evaluate(() => { const h = SSApp.socialHub.hub(); h.web = {kind:'none', url:'', repo:'', branch:'main'}; SSApp.save(true); });
  await go('owner', '#/website'); await page.waitForTimeout(400);
  let t = await txt();
  ok(/No website yet\? Start with one simple page/.test(t) && await page.locator('#nosite iframe').count() === 1 && /domain/i.test(await page.locator('#nosite').innerHTML()) && !/Is it up\?/.test(t), 'no website: simple page + plain words, no status card');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'website-nosite.png'), fullPage: true });
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download the page' }).click(); ok((await dl).suggestedFilename() === 'index.html', 'download the page');
  await page.evaluate(() => { const h = SSApp.socialHub.hub(); h.web = {kind:'github', url:'https://www.example.com', repo:'samplebookshop/website', branch:'main'}; SSApp.save(true); });
  await go('owner', '#/website'); await page.waitForTimeout(400);
  t = await txt();
  ok(/Is it up\?/.test(t) && /Up/.test(t) && /Home page/.test(t) && /1\. Book jar/.test(t), 'owner sees status and the home page sections');
  await page.getByRole('button', { name: 'Move Stay upstairs up' }).click(); await page.waitForTimeout(150);
  await page.getByRole('button', { name: 'Move Stay upstairs up' }).click(); await page.waitForTimeout(150);
  await page.getByLabel('Show Shop online').uncheck(); await page.waitForTimeout(150);
  await page.getByLabel('Notice', { exact: true }).fill('Closed Christmas Day. Open Dec 26, 10 to 6.'); await page.getByLabel('Notice', { exact: true }).dispatchEvent('change');
  t = await txt();
  ok(/2\. Stay upstairs/.test(t) && /off for now/.test(t) && /Not on the website yet/.test(t), 'reordered, one off, waiting to publish');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'website-owner.png'), fullPage: true });
  await page.getByRole('button', { name: 'Publish' }).click(); await page.waitForTimeout(300);
  const live = await page.evaluate(() => SSApp.website.status().json);
  ok(live.order.slice(0, 2).join() === 'bookjar,stay' && live.hidden.join() === 'shop' && /Christmas/.test(live.notice.text) && /what the website shows now/.test(await txt()), 'published (demo) and shown as current');
  // the hub links it
  await go('owner', '#/socialhub'); await page.waitForTimeout(400);
  ok(/Your website/.test(await txt()) && /Notice: Closed Christmas/.test(await txt()), 'the social hub shows the website card');
  // team: Sam may change it, Jo may not
  await page.evaluate(() => { const h = SSApp.socialHub.hub(); h.team = [{who:'Sam', reply:true, post:false, site:true}, {who:'Jo', reply:true, post:false, site:false}]; SSApp.save(true); });
  await go('staff', '#/website', 'Sam');
  ok(await page.getByRole('button', { name: 'Move Book jar down' }).count() === 1, 'Sam (may change the website) gets the controls');
  await go('staff', '#/website', 'Jo');
  ok(await page.getByRole('button', { name: 'Move Book jar down' }).count() === 0 && /Only the owner, or someone/.test(await txt()), 'Jo sees it read-only, and why');
  await go('staff', '#/website', 'Alex');
  ok(/owner/i.test(await txt()) && await page.getByText('Is it up?').count() === 0, 'someone not on the team gets no website screen');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
