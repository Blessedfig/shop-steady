// Opens every screen a person can reach and lists the words that belong to another kind of business (Jan 2027).
//   PGDATABASE=pt_k02 node tests/playtest/wordsweep.js owner@test.local cafe out.json
// Words inside closed folds count too (they are one tap away). Reads the local test database only.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const B = require('../data-safety/bridge.js');
const ROOT = path.resolve(__dirname, '../..');
const [email, kind, OUT] = process.argv.slice(2);
// "books" as in accounts, a guide book, booked/booking are fine
const BOOK = /\b(books?(?!\s*(?:keep|ed|ing))|bookstores?|bookshops?|bookseller\w*|ISBNs?|publishers?|paperbacks?|hardcovers?|manga|novels?|authors?|bestsellers?|backlist|Penguin|HarperCollins|Bookazine|Faire|spines?)\b/i;
const COUNTER = /\b(cash drawer|drawer|register|shelf|shelves|shelving|barcode|scanner|ring up|counter)\b/i;
const ACCOUNTS = /\b(the|your|my|clean|close|closing|keep|keeping|own|real|on the|in the|of|tax) books\b|\bbooks (and taxes|balance|are|so far|say|match|for (the|your) (year|month|accountant))|by the book\b|QuickBooks|book ?keep|book (a|an|your|the) (time|visit|call|appointment|meeting|room|stay)|Facebook/gi;
(async () => {
  const br = await chromium.launch(), ctx = await B.newDevice(br, ROOT, {viewport:{width:390, height:844}}), page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(page.url() + ' ' + e.message)); page.on('dialog', d => d.dismiss());
  await B.signIn(page, email, '#/home'); await page.waitForTimeout(3500);
  const views = await page.evaluate(() => Object.keys(SSApp.VIEWS).filter(k => SSApp.viewOn(k)).map(k => ({id:k, t:SSApp.VIEWS[k].t, listed:SSApp.listed(k)})));
  const out = [];
  for (const v of views.sort((a, b) => (a.id === 'kiosk') - (b.id === 'kiosk'))){
    await page.evaluate(id => { location.hash = '#/' + id; }, v.id); await page.waitForTimeout(650);
    const lines = await page.evaluate(() => { const m = document.getElementById('view') || document.querySelector('main'), L = [];
      m.querySelectorAll('details').forEach(d => { d.open = true; });
      const w = document.createTreeWalker(m, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())){ const p = n.parentElement; if (!p || p.closest('[hidden], script, style, option')) continue; const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t.length > 1) L.push(t); }
      m.querySelectorAll('[placeholder], [aria-label]').forEach(e => ['placeholder', 'aria-label'].forEach(a => e.getAttribute(a) && L.push('[' + a + '] ' + e.getAttribute(a))));
      m.querySelectorAll('option').forEach(o => L.push('[option] ' + o.text));
      return [...new Set(L)]; });
    const hits = lines.filter(t => BOOK.test(t.replace(ACCOUNTS, '')) || (kind === 'cleaning' && COUNTER.test(t)));
    if (hits.length) out.push({id:v.id, t:v.t, listed:v.listed, hits:hits.map(t => t.slice(0, 260))});
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({kind, email, views:views.length, out, errs}, null, 1));
  console.log(kind, email, views.length + ' screens, ' + out.length + ' with wrong words, ' + out.reduce((n, x) => n + x.hits.length, 0) + ' lines', errs.length ? 'ERRORS ' + errs.length : '');
  await br.close(); await B.pool.end();
})().catch(e => { console.error(e); process.exit(1); });
