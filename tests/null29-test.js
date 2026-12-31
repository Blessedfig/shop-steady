// Round 29 (Dec 19, zv147, zv148, council r58): no stray "null" on screen (Something else, How we do it here > Ask),
// and a hold title keeps the whole book name ("Hold The Hobbit until next Friday" was saved as "The Hobb").
// Run: node tests/null29-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { localStorage.setItem('ss-draft:' + SSApp.me() + ':other', JSON.stringify({ t: '', at: Date.now() })); location.hash = '#/away/other'; SSApp.route(); }); await page.waitForTimeout(500);
  ok(!/\bnull\b/.test(await page.locator('main').innerText()), 'Something else shows no "null"');
  await page.evaluate(() => { location.hash = '#/knowhow'; SSApp.route(); }); await page.waitForTimeout(500);
  const kq = page.locator('main input[aria-label="Ask how we do something"]');
  if (await kq.count()) { await kq.fill('do we buy used comics zzqx'); await kq.press('Enter'); await page.waitForTimeout(400); }
  ok(!/\bnull\b/.test(await page.locator('main').innerText()), 'How we do it here > Ask with no answer shows no "null"');
  const cases = { 'Hold The Hobbit until next Friday, paid 5 dollar deposit': 'The Hobbit', 'hold the hobbit til fri': 'the hobbit', 'Rabbit Hole until next Tuesday': 'Rabbit Hole', 'The Habit needed by next monday': 'The Habit', 'Wants it by next Friday: Dune': 'Dune' };
  for (const [t, want] of Object.entries(cases)) {
    const got = await page.evaluate(t => SSApp.holdTitle(SSApp.orderFrom(SSApp.jotShorthand ? SSApp.jotShorthand(t) : t).ask), t);
    ok(got.replace(/[\s,:;.-]+$/, '').replace(/^[\s,:;-]+/, '').includes(want) && !/Hobb$|Rabb$|Hab$/.test(got), JSON.stringify(t) + ' keeps the title: ' + JSON.stringify(got));
  }
  // council r58: no global patch; instead no app code hands a "cond ? x : null" straight to append/replaceChildren/...
  const bad = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'app')).filter(f => f.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), re = /\.(append|replaceChildren|prepend|after|before)\(/g; let m;
    while ((m = re.exec(s))) {
      let i = m.index + m[0].length, d = 0, start = i, q = null, esc = false;
      const chk = (a, b) => { const t = s.slice(a, b).trim(); if (!t.startsWith('...') && /(?<![=!?])\?[\s\S]*:\s*null$/.test(t)) bad.push(f + ':' + s.slice(0, m.index).split('\n').length); };
      for (; i < s.length; i++) { const c = s[i];
        if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; }
        else if (c === '/' && s[i + 1] === '/') { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; } // a // comment (its "store's" opened a quote)
        else if ('\'"`'.includes(c)) q = c; else if ('([{'.includes(c)) d++;
        else if (')]}'.includes(c)) { if (!d) { chk(start, i); break; } d--; }
        else if (c === ',' && !d) { chk(start, i); start = i + 1; } }
    }
  }
  ok(!bad.length, 'no "? x : null" passed straight to append and friends (it prints "null"): ' + bad.join(', '));
  // Dec 31 (r01, r04): Today's sales printed "null": paperLine() returned null into v.append(). A function in the same
  // file that can return null, handed straight to append and friends, is the same mistake (use A.add).
  const bad2 = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'app')).filter(f => f.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), nullFns = new Set(), fre = /function (\w+)\s*\([^)]*\)\s*\{/g; let fm;
    while ((fm = fre.exec(s))) { let i = fre.lastIndex, d = 0; for (; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}') { if (!d) break; d--; } }
      // its own body only (inner functions and arrow bodies cut out, roughly)
      const body = s.slice(fre.lastIndex, i).replace(/function\s*\w*\s*\([^)]*\)\s*\{[\s\S]*?\n\s*\}/g, '').replace(/=>\s*\{[\s\S]*?\}/g, '');
      if (/return null;/.test(body)) nullFns.add(fm[1]); }
    const re = /\.(append|replaceChildren|prepend|after|before)\(/g; let m;
    while ((m = re.exec(s))) {
      let i = m.index + m[0].length, d = 0, start = i, q = null, esc = false;
      const chk = (a, b) => { const c = /^(\w+)\([^()]*\)$/.exec(s.slice(a, b).trim()); if (c && nullFns.has(c[1])) bad2.push(f + ':' + s.slice(0, m.index).split('\n').length + ' ' + c[0]); };
      for (; i < s.length; i++) { const c = s[i];
        if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; }
        else if (c === '/' && s[i + 1] === '/') { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; }
        else if ('\'"`'.includes(c)) q = c; else if ('([{'.includes(c)) d++;
        else if (')]}'.includes(c)) { if (!d) { chk(start, i); break; } d--; }
        else if (c === ',' && !d) { chk(start, i); start = i + 1; } }
    }
  }
  ok(!bad2.length, 'no function that can return null passed straight to append and friends: ' + bad2.join(', '));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
