// Run: node tests/guides-test.js [screenshot folder]. Demo-mode check of the how-to guides: every guide renders for every role, ticking steps shows progress, New/Expert, the last-checked line and "looks different" notes, helpers show on their screens, no page errors.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 390, height: 900 },
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  await ctx.route('https://shop.test/**', r => {
    let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '');
    if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      headers: { 'content-type': types[path.extname(f)] || 'application/octet-stream' },
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => {
    if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  await p.goto('https://shop.test/shop-steady/app/?demo');
  await p.waitForTimeout(1200);
  const setTier = async t => {
    await p.evaluate(t => {
      const s = SSApp.state();
      s.tier = t;
      SSApp.save(true);
    }, t);
  };
  const ids = await p.evaluate(() => Object.keys(SSApp.guideData.guides));
  for (const tier of ['staff', 'lead', 'manager', 'owner']) {
    await setTier(tier);
    for (const id of ids) {
      await p.evaluate(id => {
        location.hash = '#/guide/' + id;
      }, id);
      await p.waitForTimeout(60);
      const txt = await p.evaluate(() => document.querySelector('main').innerText);
      if (/not found/i.test(txt) || txt.length < 80) errs.push(tier + ' ' + id + ': empty or not found');
    }
  }
  // customer version
  await setTier('owner');
  await p.evaluate(() => {
    location.hash = '#/guide/orderin';
  });
  await p.waitForTimeout(150);
  await p.selectOption('main select', 'customer');
  await p.waitForTimeout(100);
  await p.screenshot({ path: OUT + '/orderin-customer.png', fullPage: true });
  await setTier('staff');
  await p.evaluate(() => {
    location.hash = '#/guide/prh';
  });
  await p.waitForTimeout(150);
  await p.screenshot({ path: OUT + '/prh-staff.png', fullPage: true });
  await setTier('owner');
  await p.evaluate(() => {
    location.hash = '#/guide/s211';
  });
  await p.waitForTimeout(150);
  await p.screenshot({ path: OUT + '/s211-owner.png', fullPage: true });
  await p.evaluate(() => {
    location.hash = '#/guide/stripe';
  });
  await p.waitForTimeout(150);
  const ticks = p.locator('main .gtick');
  await ticks.nth(0).check();
  await ticks.nth(1).check();
  await p.waitForTimeout(100);
  const prog = await p.evaluate(() => document.querySelector('main .gprog').innerText);
  if (!/2 of/.test(prog)) errs.push('progress: ' + prog);
  await p.screenshot({ path: OUT + '/stripe-owner.png', fullPage: true });
  await p.evaluate(() => {
    location.hash = '#/guides';
  });
  await p.waitForTimeout(150);
  if (!(await p.evaluate(() => document.querySelector('main').innerText)).includes('Pick up where you left off'))
    errs.push('no pick-up card');
  await p.screenshot({ path: OUT + '/list.png', fullPage: true });
  await p.fill('main input[type=search]', 'resale');
  await p.waitForTimeout(100);
  const hits = await p.evaluate(() => document.querySelectorAll('main .item').length);
  if (!hits) errs.push('search resale: no hits');
  await p.evaluate(() => {
    location.hash = '#/vendorbasics';
  });
  await p.waitForTimeout(150);
  await p.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  await p.screenshot({ path: OUT + '/basics.png', fullPage: true });
  // helpers on their screens
  const where = {
    vendors: 'How to open this account',
    customers: 'How ordering a book in works',
    phone: 'Where to find this info',
    social: '',
    bizinfo: 'Where to find it',
    taxsum: 'QuickBooks',
    training: 'How vendor accounts work',
    shopify: 'Connect Shopify, step by step',
  };
  // the phone line is paused by default (data.js D.PAUSED): turn it on for this store, as an owner would in Settings
  await p.evaluate(() => {
    const s = SSApp.state();
    s.mods[s.site] = s.mods[s.site] || {};
    s.mods[s.site].phone = { on: true, tiers: ['manager', 'owner'] };
    SSApp.save(true);
  });
  for (const [v, want] of Object.entries(where)) {
    await p.evaluate(v => {
      location.hash = '#/' + v;
    }, v);
    await p.waitForTimeout(400);
    if (v === 'phone') {
      await p.evaluate(() => {
        const t = [...document.querySelectorAll('main [role=tab]')].find(x => /Settings/.test(x.textContent));
        t && t.click();
      });
      await p.waitForTimeout(400);
    }
    const txt = await p.evaluate(() => document.querySelector('main').innerText);
    if (want && !txt.includes(want)) errs.push('#/' + v + ': missing "' + want + '"');
    if (v === 'phone') await p.screenshot({ path: OUT + '/phone-settings.png', fullPage: true });
  }
  // New / Expert (the switch itself lives in ramp.js; stand in for it here), last-checked line, "looks different" note
  await setTier('owner');
  await p.evaluate(() => {
    let lv = 'new';
    SSApp.helpLevel = () => lv;
    SSApp.setHelpLevel = l => {
      lv = l;
    };
    SSApp.guideData.guides.faire.checked = '2026-01-01';
  });
  await p.evaluate(() => {
    location.hash = '#/guide/faire';
  });
  await p.waitForTimeout(200);
  if (!(await p.evaluate(() => document.querySelector('main .gfresh.old')))) errs.push('faire: no out-of-date line');
  await p.click('main .gseg:nth-child(2)');
  await p.waitForTimeout(150);
  if (!(await p.evaluate(() => document.querySelector('main .gsteps.compact')))) errs.push('expert: no quick steps');
  await p.screenshot({ path: OUT + '/faire-expert.png', fullPage: true });
  await p.click('main .gfresh button');
  await p.fill('main .gfresh input', 'Resale moved under Account');
  await p.click('main .gfresh .btn.sm:not(.quiet)');
  await p.waitForTimeout(100);
  await p.evaluate(() => {
    location.hash = '#/guides';
  });
  await p.waitForTimeout(200);
  if (!(await p.evaluate(() => document.querySelector('main').innerText)).includes('Resale moved'))
    errs.push('looks-different note not listed for the owner');
  if (!(await p.evaluate(() => SSApp.guideLink('stripe') && !SSApp.guideLink('nope')))) errs.push('guideLink');
  // a guide that was only partly read says so
  await p.evaluate(() => {
    location.hash = '#/guide/acd';
  });
  await p.waitForTimeout(200);
  if (!/Parts of it were checked again/.test(await p.evaluate(() => document.querySelector('main').innerText)))
    errs.push('acd: no partly-checked line');
  // the permissions the Shopify guide tells owners to paste are the ones the server asks for
  const scopes = f => (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/SCOPES\s*=\s*['"]([^'"]+)['"]/) || [])[1];
  if (
    !scopes('app/guides-data.js') ||
    scopes('app/guides-data.js') !== scopes('supabase/functions/shopify-auth/index.ts')
  )
    errs.push('shopify guide: scopes differ from shopify-auth');
  // connect form: the shop's name is shown in a picture, and the form says back what it understood
  // (stand in for a signed-in owner who has not connected yet)
  await p.evaluate(() => {
    SSApp.myRole = 'owner';
    SSApp.demo = false;
    SSApp.sb = { rpc: async () => ({ data: { connected: false } }), from: () => ({}) };
    location.hash = '#/shopify';
  });
  const nameBox = p.locator('.shopform input').first();
  const said = async v => {
    await nameBox.fill(v);
    return p.locator('.shopsaid').first().innerText();
  };
  if (!(await p.locator('.shopway[open] .shopbar mark').first().isVisible()))
    errs.push('connect form: no picture of the name');
  for (const v of ['https://admin.shopify.com/store/blessed-fig/orders', 'blessed-fig.myshopify.com', 'blessed-fig'])
    if (!/name is blessed-fig\./.test(await said(v))) errs.push('connect form: did not understand ' + v);
  await p
    .locator('.shopform')
    .first()
    .screenshot({ path: OUT + '/connect-form.png' });
  if (!/won't work here/.test(await said('www.myshop.com'))) errs.push('connect form: took a web address');
  console.log(ids.length + ' guides x 4 roles checked');
  console.log(errs.length ? errs.join('\n') : 'no errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
