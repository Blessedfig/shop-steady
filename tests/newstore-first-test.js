// The first look at a store we made for someone, and its first days. Names and numbers are made up.
// Run: node tests/newstore-first-test.js [screenshot folder]
//   A. an empty store: a welcome with the name filled in, no backup line and no "Moved 1 store fact"
//   B. name, town and state are kept where Store facts keeps them; the backup line comes with the first record
//   C. the Connect Shopify card: Later, and "another register" takes the Shopify tips away
//   D. "Not open yet": the last step says what comes next
//   E. Set it all up leaves nothing to set up, and Today still opens
//   F. Store facts, Stock, Backups and "What people find confusing"
//   G. (demo) a manager's Clock in, no zero counts, and Open the store first around opening time
const path = require('path');
const { chromium } = require('playwright');
const { open, ok, end, APP } = require('./helpers-signedin.js');

const OUT = process.argv[2] || '',
  REF = 'z'.repeat(20),
  STORE = { code: 'zed-9', url: `https://${REF}.supabase.co`, key: 'sb_publishable_zedzedzedzed' },
  ME = 'zed@zed.test';

(async () => {
  const facts = {};
  const keep = (k, val, by) => (facts[k] = { site: 'main', key: k, val, source: 'typed', at: '2026-12-30T12:00:00Z', by });
  keep('ai.help', 'off', null); // came with the store (tools/new-store.mjs)
  const x = await open({
    roles: { [ME]: 'owner' },
    docs: {},
    rpc: {
      facts_read: () => ({ rank: 4, facts: Object.values(facts), spaces: [], routines: [] }),
      fact_set: a => {
        if (a.p_val == null) delete facts[a.p_key];
        else keep(a.p_key, a.p_val, ME);
        return true;
      },
      safekeep_status: () => ({ last_backup: null }),
      shopify_status: () => ({ connected: false }),
    },
  });
  const { p } = x;
  await x.ctx.route(/\/rest\/v1\/rewards_program/, r =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: r.request().method() === 'OPTIONS' ? '' : JSON.stringify([{ store_name: 'Zed Books' }]),
    }),
  );
  // A slow start: the app is on the screen while its last files still load, and the server says who this is only after
  // them. That wiped the owner's own level, and Today read "You are viewing as Front desk".
  const until = async fn => {
    for (let i = 0; i < 100 && !(await p.evaluate(fn).catch(() => 0)); i++) await new Promise(z => setTimeout(z, 100));
  };
  await x.ctx.route(/\/app\/knowhow\.js/, async r => {
    await until(() => !document.getElementById('app').hidden);
    await r.fallback();
  });
  await x.ctx.route(/\/rpc\/my_role$/, async r => {
    await until(() => window.SSApp && SSApp.allLoaded());
    await new Promise(z => setTimeout(z, 300));
    await r.fallback();
  });
  const main = () => p.locator('main').innerText();
  const go = async hash => {
    await p.evaluate(hh => {
      if (location.hash === hh) SSApp.route();
      else location.hash = hh;
    }, hash);
    await p.waitForTimeout(900);
    return main();
  };
  const shot = n => OUT && p.screenshot({ path: path.join(OUT, 'first-' + n + '.png'), fullPage: true });
  const fact = k => p.evaluate(key => SSApp.facts.get(key, 'main'), k);

  // ---------- A ----------
  // every toast is noted from the first moment: it is gone again in seconds
  await p.addInitScript(() => {
    window.__said = '';
    document.addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => {
        document.querySelectorAll('.toast').forEach(t => (window.__said += t.textContent + '\n'));
      }).observe(document.body, { childList: true, subtree: true, characterData: true }),
    );
  });
  await x.blank();
  await p.evaluate(s => localStorage.setItem('stube-store', JSON.stringify(s)), STORE);
  await x.setLogin(ME, 3600, 'store:zed-9:', REF);
  await p.goto(APP);
  ok((await x.wait('in')) && (await p.evaluate(() => STUBE.other && STUBE.code === 'zed-9')), 'A. the new store opens');
  await p.waitForTimeout(1500);
  let t = await main();
  await shot('a');
  ok(/What’s your store called\?/.test(t) && !/isn't set up yet/.test(t), 'A. the first card is a welcome');
  ok((await p.locator('main .sitename').inputValue()) === 'Zed Books', 'A. with the name it was made with filled in');
  ok(!(await p.locator('main .backupline').count()), 'A. no backup line in an empty store');
  ok(!/Moved \d+ store fact/.test(await p.evaluate(() => window.__said)), 'A. no "Moved 1 store fact"');
  ok(!/From your team: nothing new/.test(t), 'A. nothing says the team has nothing new');

  // ---------- B ----------
  await p.fill('main .sitetown', 'Antigo');
  await p.selectOption('main .sitestate', 'MI');
  await p.locator('main .sitesetup .qstype', { hasText: 'Bookstore' }).first().click();
  await p.locator('main .sitesetup button', { hasText: /^Save/ }).first().click().catch(() => {});
  await p.waitForTimeout(1500);
  ok((await fact('business.city')) === 'Antigo' && (await fact('business.state')) === 'MI', 'B. town and state are in Store facts');
  ok((facts['business.city'] || {}).val === 'Antigo', 'B. and on the server');
  ok(await p.evaluate(() => SSApp.site().name === 'Zed Books' && !SSApp.siteUnset('main')), 'B. the store has its name');

  // ---------- C ----------
  t = await go('#/home');
  await shot('c');
  ok(
    /Which register do you use\?/.test(t) && (await p.locator('main .nextchoice').allInnerTexts()).join('|') === 'Shopify|Another register or paper|None yet',
    'C. asked which register first, three equal choices',
  );
  await p.evaluate(() => SSApp.registerSay('shopify'));
  t = await go('#/home');
  ok(/Connect Shopify/.test(t) && (await p.locator('main .nextlater').count()) === 1, 'C. Connect Shopify has a Later');
  await p.click('main .nextlater');
  await p.waitForTimeout(900);
  ok(/Get your store running/.test(await p.locator('main .nexttitle').innerText()), 'C. Later: the next step leads');
  await p.evaluate(() => SSApp.registerLater(true));
  t = await go('#/home');
  ok(!/Connect Shopify/.test(t), 'C. another register: Today no longer offers Shopify');
  ok(!/Shopify/.test(await go('#/stock')), 'C. nor does Stock');

  // ---------- D ----------
  await p.evaluate(() => {
    const s = SSApp.state();
    s.tax = Object.assign(s.tax || {}, { notOpen: SSApp.isoDay(new Date()) });
    s.setup.main.quick = { step: 4 };
    SSApp.save(true);
  });
  t = await go('#/start');
  await shot('d');
  ok(/Next: opening steps/.test(t) && !/is running/.test(t), 'D. not open yet: it does not say the store is running');
  ok((await p.locator('main .qsopening a').count()) > 0, 'D. and links to what it takes to open');

  // ---------- E ----------
  await p.evaluate(() => {
    delete SSApp.state().shifts; // an owner who skipped "You" has no schedule yet
    SSApp.save(true);
  });
  await go('#/easysetup');
  await p.fill('main input[type=number]', '6');
  await p.locator('main .easyday', { hasText: 'Mon' }).click();
  await p.fill('main input[aria-label="Opens"]', '10:00');
  await p.fill('main input[aria-label="Closes"]', '18:00');
  await p.locator('main button', { hasText: 'Set it all up' }).first().click();
  await p.waitForTimeout(2500);
  t = await go('#/easysetup');
  await shot('e');
  ok(!/\b0 store rules/.test(t) && !/Set it all up/.test(t), 'E. after it ran, there is no "0 store rules" to set up');
  t = await go('#/home');
  ok(/Zed Books/i.test(t) && (await p.locator('main .head').count()) > 0, 'E. Today opens');
  ok(!x.errs.length, 'E. no page errors ' + x.errs.slice(0, 2).join(' | '));

  // ---------- F ----------
  t = await go('#/facts');
  await shot('f');
  ok(/\d+ steps \(starter list\)/.test(t) && !/\b0 steps/.test(t), 'F. Opening routine counts the starter steps');
  ok(/Set when your store was made/.test(t), 'F. a value that came with the store is not "You typed it"');
  await go('#/stock');
  await shot('stock');
  ok((await p.locator('main .areatop .tile').count()) === 6, 'F. empty Stock starts with six tiles');
  ok((await p.locator('main details.areamore:not([open])').count()) > 0, 'F. and folds the rest');
  ok(/copied every day/.test(await go('#/backups')), 'F. Backups says the records are copied every day');
  t = await go('#/trial');
  ok(/What people find confusing/.test(t) && !/Store trial|Goals for the app/.test(t), 'F. no "Store trial"');
  await p.evaluate(() => {
    SSApp.state().exp = [{ id: 'e1', site: 'main', date: '2026-12-02', cat: 'Supplies', amt: 9 }];
    SSApp.save(true);
  });
  await go('#/home');
  await p.waitForTimeout(600);
  ok((await p.locator('main .backupline').count()) === 1, 'B. the backup line comes with the first record');
  await x.b.close();

  // ---------- G ----------
  const b = await chromium.launch();
  const at = async (hm, tier) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const { ROOT } = require('./helpers-signedin.js');
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    await ctx.route('https://shop.test/**', r => {
      const f = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '').replace(/\/$/, '/index.html');
      r.fulfill({ path: path.join(ROOT, f) }).catch(() => r.fulfill({ status: 404, body: '' }));
    });
    const q = await ctx.newPage();
    await q.clock.setFixedTime(new Date('2027-01-04T' + hm + ':00'));
    await q.goto(APP + '?demo#/home');
    await q.locator('main .view').first().waitFor();
    await q.waitForTimeout(800);
    await q.evaluate(async who => {
      const A = SSApp,
        day = ['10:00', '18:00'];
      await A.facts.set('hours.week', { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: null });
      A.state().shifts.sched.main = [];
      A.state().shifts.punches.main = [];
      A.state().setup.main.quick = { done: true };
      A.state().handbook = { main: { who: 'Everyone' } };
      A.state().tier = who;
      A.save(true);
      A.route();
    }, tier);
    await q.waitForTimeout(700);
    return q;
  };
  let q = await at('09:30', 'manager');
  if (OUT) await q.screenshot({ path: path.join(OUT, 'first-g.png'), fullPage: true });
  ok((await q.locator('main .head + .myclock').count()) === 1, 'G. a manager not clocked in: Clock in is right under the greeting');
  ok((await q.locator('main .myclock + .workingline').count()) === 1, 'G. then who is working');
  ok(!/0 waiting/.test(await q.locator('main').innerText()), 'G. no line that counts zero');
  q = await at('09:30', 'owner');
  const first = () => q.locator('main .needs').innerText().then(s => s.slice(0, 260));
  ok(/^[^]{0,60}Open the store/.test(await first()), 'G. 9:30, open at 10: Open the store is first: ' + (await first()).replace(/\n+/g, ' / ').slice(0, 90));
  await b.close();
  end();
})();
