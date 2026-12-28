// Round 15 (Dec 19, council r12): a Deaf worker can pass every day: speech-only steps also allow signing, writing or showing.
// Run: node tests/deafwords19-test.js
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
  const days = await page.evaluate(() => JSON.stringify(SSApp.runWeek.DAYS));
  ok(/Shared today's numbers in one sentence \(said, signed or written\)/.test(days), 'Day 5 pass rule can be said, signed or written');
  ok(/Pass on today's numbers/.test(days), 'Day 5 task: passes the numbers on in writing (the note for the next shift)');
  ok(/type or write it/.test(days) && !/Ask out loud/.test(days), 'Day 1: ask by speaking, typing or writing');
  const rooms = await page.evaluate(() => JSON.stringify(SSApp.runWeek.ROOMS));
  ok(!/"Say the total out loud"/.test(rooms) && /Say or show the total/.test(rooms), 'practice room: say or show the total');
  // every "out loud" a staff member is asked to do in the week or rooms has another way next to it
  const bare = (days + rooms).match(/[^."]*out loud[^."]*/gi) || [];
  ok(bare.every(x => /show|sign|write|screen|see/i.test(x)), 'no speech-only step left in the week or the rooms' + (bare.length ? ': ' + bare.filter(x => !/show|sign|write|screen|see/i.test(x)).join(' | ') : ''));
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/lesson/drawer'; SSApp.route(); }); await page.waitForTimeout(500);
  const t = await page.locator('main').innerText();
  ok(/screen the customer can see, or (on paper|write them down)/.test(t) || /Say or show/.test(t), 'cash lesson: show it on the screen or paper');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
