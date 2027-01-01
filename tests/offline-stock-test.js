// Stock and ordering screens with no connection, and with one that is up but doesn't answer ("bad wifi"): each says so
// plainly, gives a way to do it by hand, shows the last answer when it has one, and a typed vendor arrives once.
// Run: node tests/offline-stock-test.js
const { open, ok, end } = require('./helpers-signedin.js');
const today = new Date().toISOString();
const book = { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'bookstore' } } };
const sold = [{ variant_id: 1, barcode: '9781974700523', title: 'Chainsaw Man, Vol. 1', qty: 4, net: 48, available: 0, cost: 6, price: 12 }];
const order = { id: 'o1', vendor: { name: 'Viz' }, status: 'draft', po_number: 'P1', lines: [{ id: 'l1', item_key: '9781974700523', qty: 2, qty_received: 0, title: 'Chainsaw Man, Vol. 1' }], created_at: today };
(async () => {
  const vendors = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Viz', status: 'Applying', setup_steps: [{ step: 'Send the form', who: 'owner', done: false }] }],
    sent = [];
  const db = {
    roles: { 'o@test.local': 'owner' },
    docs: { setup: book },
    rpc: {
      facts_read: () => ({ rank: 4, facts: [], spaces: [], routines: [] }),
      buying_sold: () => sold,
      list_orders: () => [order],
      search_titles: () => [{ item_key: '9781974700523', title: 'Chainsaw Man, Vol. 1', offers: [] }],
      ok_list: () => ({ items: [], fixes: 0, drafts: 0 }),
    },
    fn: { 'shopify-sync': b => (sent.push(b.action), { lines: (b.lines || []).map(l => ({ code: l.code, ok: true })), location: 'Shop' }) },
  };
  const t = await open(db),
    p = t.p;
  await t.ctx.route(/\/rest\/v1\/vendors/, async r => {
    const q = r.request(),
      cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (db.mode === 'net') return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (q.method() === 'POST') vendors.push(Object.assign({ id: 'v' + vendors.length }, JSON.parse(q.postData())));
    if (q.method() === 'PATCH') Object.assign(vendors.find(v => q.url().includes(v.id)), JSON.parse(q.postData()));
    return q.method() === 'GET' ? r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(vendors) }) : r.fulfill({ status: 201, headers: cors, body: '' });
  });
  const off = async (y, wifi) => {
    db.mode = y ? 'net' : 'ok';
    await t.ctx.setOffline(!!y && !wifi);
  };
  const text = () => p.evaluate(() => document.querySelector('main').innerText);
  const until = async (fn, ms = 15000) => {
    for (const z = Date.now() + ms; Date.now() < z; await p.waitForTimeout(150)) if (await fn()) return true;
    return false;
  };
  const go = async v => {
    await p.evaluate(v => {
      document.querySelectorAll('.toast').forEach(x => x.remove());
      if (location.hash === '#/' + v) SSApp.route();
      else location.hash = '#/' + v;
    }, v);
    await p.waitForTimeout(250);
  };
  const shows = (re, ms) => until(async () => re.test(await text()), ms);
  const click = name => p.evaluate(n => [...document.querySelectorAll('main button, .toast button')].find(b => b.textContent.trim() === n).click(), name);
  const toast = re => until(() => p.evaluate(s => [...document.querySelectorAll('.toast')].some(x => new RegExp(s, 'i').test(x.textContent)), re.source), 5000);
  const NEEDS = {
    orders: /The list of vendor orders needs the internet/,
    buyhistory: /Purchase history needs the internet/,
    restock: /The restock list needs the internet/,
    productfix: /The list of product fixes needs the internet/,
    catalogs: /vendor list and loading title lists need the internet/,
    buybudget: /What sold, which sets this budget, needs the internet/,
    shopify: /internet|connection/,
    okay: /waiting for your OK needs the internet|last saw/, // Today asks for this list first, so a copy is often kept
  };
  const BAD = /TypeError|Failed to fetch|isn't switched on|Loading…|Checking…|Checking Shopify…/;

  await t.ctx.routeWebSocket(/supabase/, ws => ws.close()); // nothing leaves this computer
  ok(await t.start('o@test.local'), 'signed in');
  for (const wifi of [false, true]) {
    await off(true, wifi);
    for (const v in NEEDS) {
      await go(v);
      const y = await shows(NEEDS[v], wifi ? 15000 : 3000),
        s = await text();
      ok(y && !BAD.test(s), (wifi ? 'bad wifi' : 'offline') + ', never opened before: ' + v + ' says so, with a way by hand' + (y && !BAD.test(s) ? '' : ' :: ' + s.slice(0, 500)));
    }
  }
  await go('count');
  ok(/Scan/.test(await text()) && !/Loading/.test(await text()), 'count: ready to scan without waiting for the download');

  // one visit online, then the last answer shows with its time
  await off(false);
  for (const [v, re] of [['orders', /Viz/], ['buybudget', /restock money/], ['vendorsetup', /Accounts in progress/]]) {
    await go(v);
    ok(await shows(re), 'online: ' + v + ' loads' + (re.test(await text()) ? '' : (await text()).slice(0, 700)));
  }
  await off(true);
  await p.reload(); // nothing left in memory: what shows comes from the device
  await t.wait('in');
  for (const [v, re] of [['orders', /Viz/], ['buybudget', /restock money/], ['vendorsetup', /Accounts in progress/]]) {
    await go(v);
    ok((await shows(re, 3000)) && /last saw/.test(await text()), 'offline after one visit: ' + v + ' shows what it last saw');
  }
  await go('restock');
  ok(await shows(NEEDS.restock, 3000), 'restock never makes an order from old numbers');

  // a vendor typed by hand with no connection
  await go('vendorsetup');
  await p.evaluate(() => {
    const f = [...document.querySelectorAll('main form')].find(x => x.elements.apply_url);
    f.closest('details').open = true;
    f.elements.name.value = 'Yen Press';
    f.elements.steps.value = 'Fill in the form\nSend the certificate';
    f.requestSubmit();
  });
  ok(await shows(/Yen Press/, 4000), 'a vendor added by hand shows right away');
  await p.evaluate(() => [...document.querySelectorAll('main input[type=checkbox]')].find(c => c.getAttribute('aria-label') === 'Send the form').click());
  await p.waitForTimeout(300);
  await p.reload();
  await t.wait('in');
  await go('vendorsetup');
  ok(await shows(/Yen Press/, 5000), 'still there after a reload');
  await off(false);
  await p.evaluate(() => SSApp.sync.push());
  ok(await until(() => vendors.filter(v => v.name === 'Yen Press').length === 1 && vendors[0].setup_steps[0].done), 'back online: it arrives once, and the ticked step too');
  await p.evaluate(() => SSApp.sync.push());
  await p.waitForTimeout(500);
  ok(vendors.length === 2 && vendors[1].setup_steps.length === 2, 'and only once');

  // title search: the book still gets on the order list
  await off(true);
  await go('titles');
  const find = q => p.evaluate(q => { const f = document.querySelector('main form[role=search]'); f.querySelector('input').value = q; f.requestSubmit(); }, q);
  await find('Frieren 3');
  ok(await shows(/Searching the vendors’ lists needs the internet/, 4000), 'title search: says it needs the internet');
  await click('Put it on the order list');
  await click('Put it on the order list');
  ok(await p.evaluate(() => SSListOrder.ui.Q().filter(x => x.title === 'Frieren 3').length === 1), 'the book goes on the order list, once');

  // a used book nobody could look up is not "never heard of it"
  await go('usedin');
  await p.evaluate(() => { const i = document.querySelector('main input[aria-label="ISBN of the used book"]'); i.value = '9780306406157'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  ok((await shows(/type the title from the cover/, 6000)) && !/Not found/.test(await text()), 'used book scanned offline: type the title, not "rare"');

  // one-off item: saved, plain words, then sent once
  await off(true, true);
  await go('oneoff');
  await p.evaluate(() => {
    const set = (q, v) => { const i = document.querySelector(q); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
    set('#oo-price', '12');
    const n = [...document.querySelectorAll('#oo-form label')].find(l => /What is it/.test(l.textContent)).querySelector('input');
    n.value = 'Brass lamp';
    n.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click('Add, print later');
  ok((await toast(/not in Shopify yet/)) && !(await p.evaluate(() => /switched on/.test(document.body.innerText))), 'one-off item: waits here, and bad wifi is not called "not switched on"');
  ok(/Brass lamp/.test(await text()), 'and it is in today\'s batch');

  // AI off: the vendor form is right there
  await off(false);
  db.rpc.facts_read = () => ({ rank: 4, facts: [{ site: 'main', key: 'ai.help', val: 'off', source: 'typed', at: today }], spaces: [], routines: [] });
  await p.reload();
  await t.wait('in');
  await until(() => p.evaluate(() => !SSApp.ai.ready()), 6000);
  await go('vendorsetup');
  ok(await p.evaluate(() => { const f = [...document.querySelectorAll('main form')].find(x => x.elements.apply_url); return !!f && f.closest('details').open && f.offsetParent !== null; }), 'AI off: adding a vendor by hand is open on the screen');
  ok(!t.errs.length, 'no page errors' + (t.errs.length ? ': ' + t.errs[0] : ''));
  await t.b.close();
  end();
})();
