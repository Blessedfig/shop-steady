// The selling screens, the quick-note page and the customer's rewards card with no internet, bad wifi and no AI: nothing
// claims what didn't happen, nothing typed is lost, and a waiting note arrives once. Run: node tests/offline-selling-test.js
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const { chromium } = require('playwright');
const { open, ok, end, ROOT } = require('./helpers-signedin.js');
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const json = (r, x, status) => r.fulfill({ status: status || 200, headers: cors, contentType: 'application/json', body: JSON.stringify(x) });
const until = async (fn, ms = 9000) => {
  for (const stop = Date.now() + ms; Date.now() < stop; await new Promise(r => setTimeout(r, 120))) if (await fn()) return true;
  return false;
};

async function signedIn() {
  const sales = [{ order_id: 1, name: '#2001', day: '', at: new Date().toISOString(), total: 21.5, sales: 20, tax: 1.5, tips: 0, payments: [], codes: [] }];
  const db = {
    roles: { 'o@test.local': 'owner' },
    docs: { setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'bookstore' } } } },
    rpc: {
      shopify_status: () => ({ connected: true, shop: 'x.myshopify.com', orders_at: new Date().toISOString() }),
      jot_links_list: () => [{ id: 7, label: 'Lost phone', made_at: '2026-12-01', uses: 3 }],
      facts_read: () => ({ rank: 4, facts: [], spaces: [], routines: [] }),
    },
  };
  const t = await open(db),
    p = t.p;
  await t.ctx.route(/\/rest\/v1\/shopify_orders/, r => (db.mode === 'net' ? r.abort() : json(r, sales)));
  const net = async how => {
    db.mode = how === 'on' ? 'ok' : 'net';
    await t.ctx.setOffline(how === 'off');
  };
  const go = async v => {
    await p.evaluate(v => SSApp.go(v), v);
    await p.waitForTimeout(500);
  };
  const main = () => p.evaluate(() => document.querySelector('main').innerText);
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.innerText).join(' | '));
  ok(await t.start('o@test.local'), 'signed in');

  // Checkout: first time ever with no connection, then after one visit
  await net('down');
  await go('checkout');
  ok(await until(async () => /Live sales from Shopify need the internet/i.test(await main())), 'checkout, never seen before: says it needs the internet');
  ok(!/not connected yet/.test(await main()), 'checkout: never "Shopify is not connected"');
  await net('on');
  await go('home');
  await go('checkout');
  ok(await until(async () => /#2001|21\.50/.test(await main())), 'checkout online shows the sale');
  for (const how of ['off', 'down']) {
    await net(how);
    await go('home');
    await go('checkout');
    ok(await until(async () => /last saw/.test(await main()) && /21\.50/.test(await main())), 'checkout ' + how + ': the last sales, with their time');
  }

  // Stop this link said "Stopped" when nothing was
  await net('on');
  await go('wants');
  const card = p.locator('details', { hasText: 'Quick-note link' }).first();
  await card.evaluate(d => (d.open = true));
  await p.getByRole('button', { name: 'Stop this link' }).click({ timeout: 5000, trial: true });
  await net('down');
  await p.getByRole('button', { name: 'Stop this link' }).click();
  ok(await until(async () => /NOT stopped/.test(await toasts())), 'stopping a lost phone’s link with no connection says it still works');
  await p.getByRole('button', { name: 'Make a link' }).click();
  ok(await until(async () => /No link was made/.test(await toasts())), 'making a link with no connection says none was made');

  // the assistant can't be reached: guides on this device answer, and the way to the owner is offered
  await go('ask');
  await p.locator('main textarea, main input[type=text]').first().fill('What is the wholesale code for zebra lamps?');
  await p.keyboard.press('Enter');
  ok(await until(async () => /From your guides and rules/.test(await main()), 12000), 'Ask in bad wifi: the guides on this device answer');
  ok(!/isn't on\b/.test(await main()), 'Ask in bad wifi: never says the assistant is switched off');

  // Fast order in bad wifi: the counts on this device, and it says so
  await p.evaluate(() => {
    const s = SSApp.state();
    s.inv = s.inv || {};
    s.inv[s.site] = [{ t: 'Jane Eyre', isbn: '9780141441146', have: 3, price: 12 }];
  });
  await go('fast');
  await p.locator('main textarea').first().fill('one copy of Jane Eyre');
  ok(await until(async () => /using the counts saved on this device/.test(await main()), 12000), 'Fast order in bad wifi says whose counts these are');
  ok(/12\.00/.test(await main()), 'and prices the book from them');

  // pay links and customer lists
  await p.evaluate(() => {
    const s = SSApp.state();
    s.wants = s.wants || {};
    s.wants.list = [{ id: 'w1', site: s.site, status: 'request', title: 'Dune', at: new Date().toISOString(), pay: { id: 'd1', url: 'https://x.test/1' } }];
    return SSWantBook.checkPaid(true);
  });
  ok(await until(async () => /don't know yet who paid/.test(await toasts())), 'Check now on a pay link says it couldn’t ask, not silence');
  await p.evaluate(() => {
    const s = SSApp.state();
    s.listorders = { [s.site]: { lists: [{ id: 'L1', at: '2026-12-30', cust: 'School', lines: [{ id: 'a', ask: 'Emma', title: 'Emma', isbn: '9780141439587', qty: 1, do: '', cant: true, shelf: null }] }], set: { target: 0.5, channels: {} } } };
  });
  await go('listorder/L1');
  await p.getByRole('button', { name: 'Look it up again' }).click();
  ok(await until(async () => /Still no connection/.test(await toasts()), 20000), 'a customer’s list: looking again with no connection says so');
  ok(/Couldn’t look this one up/.test(await main()) && !/not in the store yet/.test(await main()), 'and never reads as "not in the store"');
  await go('whois');
  ok(await until(async () => /Bringing in Shopify customers needs the internet/.test(await main()), 15000), 'Who’s this? in plain words');

  // the register check
  await go('posguide');
  await p.getByLabel('Order number').fill('#1042');
  await p.getByRole('button', { name: 'Check it' }).click();
  ok(await until(async () => /By hand: in Shopify POS tap Orders/.test(await main())), 'Done right? gives the by-hand way');
  ok(!t.errs.length, 'no page errors ' + t.errs.join(' | '));
  await t.b.close();
}

// The separate pages with their real service worker, on a local server that can be shut
async function pages() {
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, 'app', new URL(q.url, 'http://x').pathname);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const at = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  const sent = [];
  const notes = [];
  let net = true,
    say = 'ok';
  const member = { member: { name: 'Sam', email: 's@test.local', member_no: '40128833', joined_at: '2026-10-02' }, balance: 172, year_points: 172, tier: { name: 'Reader', mult: 1 }, codes: [], history: [], holds: [], program: { name: 'Fig Rewards', on_air: true, tiers: [], rewards: [{ id: 'a', points: 100, title: '$5 off' }] } };
  await ctx.route(/supabase\.co\//, r => {
    const u = r.request().url();
    if (!net) return r.abort();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (/jot_add/.test(u)) {
      const a = JSON.parse(r.request().postData());
      sent.push(a);
      if (say === 'lost') return r.abort(); // it got there, the answer did not
      if (say === 'old' && 'p_ref' in a) return r.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: '{"code":"PGRST202"}' });
      if (say === 'old') return (notes.push(a.p_text), json(r, 'ok'));
      if (say === 'ok') notes.push(JSON.parse(r.request().postData()).p_text);
      return json(r, say);
    }
    return json(r, /rewards_me/.test(u) ? member : null);
  });
  await ctx.route(/fonts\.g/, r => r.abort());
  const errs = [];
  const off = async y => {
    net = !y;
    await ctx.setOffline(y);
  };
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  const text = () => p.evaluate(() => document.body.innerText);
  const ready = () => p.evaluate(() => navigator.serviceWorker.ready.then(r => r.active.scriptURL));

  await p.goto(at + 'jot.html#k=' + 'a'.repeat(36));
  ok(/page-sw/.test(await ready()), 'quick note: its own small offline copy');
  await p.waitForTimeout(600);
  await off(true);
  await p.reload();
  ok(/A customer wants/.test(await text()), 'quick note opens with no internet');
  await p.fill('#what', 'Half a th');
  await p.reload();
  ok((await p.inputValue('#what')) === 'Half a th', 'what was half typed is still there');
  await p.fill('#what', 'Abby wants Dune');
  await p.fill('#name', 'Abby');
  await p.click('[type=submit]');
  ok(await until(async () => /not at the store yet/.test(await text())), 'saved with no internet: says it waits on this phone');
  await p.reload();
  ok(/1 note waiting/.test(await text()) && /Abby wants Dune/.test(await text()), 'still waiting after the page was closed');
  await off(false);
  ok(await until(() => notes.length === 1), 'back online it goes by itself');
  await p.reload();
  await p.waitForTimeout(500);
  ok(notes.length === 1 && !/waiting on this phone/.test(await text()), 'and only once');
  // the answer gets lost: it goes again with the same number, so the store can tell it is the same note
  sent.length = 0;
  say = 'lost';
  await p.fill('#what', 'Ben wants Emma');
  await p.click('[type=submit]');
  ok(await until(async () => /1 note waiting/.test(await text())), 'the answer got lost: the note waits');
  say = 'ok';
  await p.reload();
  ok(await until(() => notes.includes('Ben wants Emma')), 'and goes again by itself');
  ok(sent.length > 1 && !!sent[0].p_ref && sent.every(a => a.p_ref === sent[0].p_ref), 'with the same number each time');
  say = 'old';
  await p.fill('#what', 'Cy wants Holes');
  await p.click('[type=submit]');
  ok(await until(async () => /Saved/.test(await text())), 'a database without the number still takes a note');
  ok(notes.filter(t => t === 'Cy wants Holes').length === 1, 'once');
  say = 'no';
  await p.fill('#what', 'Kept words');
  await p.click('[type=submit]');
  ok(await until(async () => /link has been stopped/.test(await text())), 'a stopped link says so');
  ok((await p.inputValue('#what')) === 'Kept words' && !/waiting on/.test(await text()), 'and the words stay in the box, once');

  // a note still waiting when the link is stopped can be taken off this phone
  await off(true);
  await p.fill('#what', 'Private name');
  await p.click('[type=submit]');
  await until(async () => /1 note waiting/.test(await text()));
  await off(false);
  ok(await until(async () => /This link was stopped/.test(await text()), 35000), 'a waiting note whose link was stopped says so');
  await p.getByRole('button', { name: /^Remove/ }).click();
  ok(await p.evaluate(() => !JSON.stringify(Object.values(localStorage)).includes('Private name')), 'Remove takes it off this phone');

  // rewards
  const ref = fs.readFileSync(path.join(ROOT, 'app/config.js'), 'utf8').match(/https:\/\/([a-z0-9]{20})/)[1];
  ok(!!ref, 'config has a store');
  const r = await ctx.newPage();
  r.on('pageerror', e => errs.push(e.message));
  const rt = () => r.evaluate(() => document.body.innerText);
  await r.goto(at + 'jot.html');
  await r.evaluate(s => localStorage.setItem('fig-rewards-auth', JSON.stringify(s)), require('./helpers-signedin.js').session('s@test.local'));
  await r.goto(at + 'rewards.html');
  ok(await until(async () => /172/.test(await rt())), 'rewards online');
  await r.evaluate(() => navigator.serviceWorker.ready);
  await r.waitForTimeout(600);
  await off(true);
  await r.goto(at + 'rewards.html#/card');
  await r.reload();
  ok(await until(async () => /40128833/.test(await rt()) && /last saw/.test(await rt())), 'the member card shows with no internet, with its time');
  await r.evaluate(() => (location.hash = '#/hold'));
  await r.fill('#hTitle', 'The Wild Robot');
  await r.getByRole('button', { name: 'Ask the store' }).click();
  ok(await until(async () => /did not go through/.test(await rt())), 'a hold request with no internet says it did not go');
  await r.reload();
  ok(await until(async () => (await r.inputValue('#hTitle').catch(() => '')) === 'The Wild Robot'), 'and is still typed in after a reload');
  await r.evaluate(() => (location.hash = '#/me'));
  await r.getByRole('button', { name: 'Sign out' }).click();
  ok(await until(() => r.evaluate(() => !localStorage.getItem('fig-rewards-last') && !localStorage.getItem('fig-rewards-hold'))), 'signing out takes the kept card off the phone');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  srv.close();
}
(async () => {
  await signedIn();
  await pages();
  end();
})();
