// Run: node tests/step-pics-test.js [screenshot folder]
// Example pictures under lesson steps (basics.js stepPics, step-pics-data.js, tools/draw-step-pics.mjs): every picture
// still matches a step, is in the build, its numbered dots match its key, a picture of a screen still says what the screen
// says, the ringed digit is the lowest on its number line, and on a phone the pictures load, fit, and leave the tick
// boxes working. Every step of a lesson that has pictures shows one.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    let f = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));

  const pics = await page.evaluate(() => Object.values(window.SSBasicsData.lessons).flatMap(l => (l.steps || []).flatMap((s, i) => window.SSStepPics.of(l.id, s).map(p => ({ at: l.id + ' step ' + (i + 1), ...p })))));
  ok(pics.length >= 8, pics.length + ' step pictures in the lessons');
  const lost = await page.evaluate(() => Object.entries(window.SSStepPics.PICS).flatMap(([id, ps]) => { const l = window.SSBasicsData.lessons[id];
    return ps.filter(p => !l || l.steps.filter(s => (s.t || s).startsWith(p[0])).length !== 1).map(p => id + ': "' + p[0] + '"'); }));
  ok(!lost.length, 'every picture belongs to exactly one step' + (lost.length ? '. Reworded or gone: ' + lost.join('; ') : ''));
  const bad = [];
  for (const p of pics) {
    const shot = p.src.endsWith('.webp'), f = path.join(ROOT, 'app/art/steps', shot ? p.src : p.src + '.svg'), s = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    // a number may show more than once (the same spot on two bills), but every line of the key needs its dot
    const dots = [...new Set([...s.matchAll(/font-weight="800" fill="#fff" text-anchor="middle">(\d+)<\/text>/g)].map(m => +m[1]))].sort((x, y) => x - y).join();
    if (!s || !p.alt || !p.cap || !p.key.length || (!shot && dots !== p.key.map((_, i) => i + 1).join())) bad.push(p.at + ': ' + p.src);
    if (shot) { const code = fs.readFileSync(path.join(ROOT, 'app', p.from), 'utf8'); p.says.filter(w => !code.includes(w)).forEach(w => bad.push(p.src + ' shows "' + w + '", which is no longer in ' + p.from + '. Run tools/shoot-step-pics.mjs')); }
  }
  ok(!bad.length, 'every picture is in the build, described, and its dots match its key' + (bad.length ? '. Wrong: ' + bad.join('; ') : ''));
  // the one mistake that would teach the wrong lesson: a ring around a digit that isn't the lowest
  const s = fs.readFileSync(path.join(ROOT, 'app/art/steps/rare-numberline.svg'), 'utf8'), rows = {};
  for (const m of s.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-size="27"[^>]*>(\d+)<\/text>/g)) (rows[m[2]] = rows[m[2]] || []).push([+m[1], +m[3]]);
  const rings = [...s.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)"/g)].map(m => [+m[1], +m[2]]);
  const ringed = Object.entries(rows).map(([y, ds]) => { const r = rings.find(q => Math.abs(q[1] - (+y - 9)) < 1), d = r && ds.find(x => x[0] === r[0]); return d && d[1] === Math.min(...ds.map(x => x[1])) ? d[1] : 'wrong'; });
  ok(ringed.join() === '1,1,7,2', 'the ring sits on the lowest number of each line: ' + ringed.join());

  await page.evaluate(() => { const A = window.SSApp; A.state().tier = 'owner'; A.save(true); });
  if (OUT) await page.addStyleTag({ content: 'nav,.bottom,.tabbar{display:none!important}' });
  // rarebooks last: its ticks are checked below
  for (const id of await page.evaluate(() => [...Object.keys(window.SSStepPics.PICS), 'rarebooks'])) {
    await page.evaluate(id => { location.hash = '#/lesson/' + id; }, id);
    await page.waitForFunction(id => { const l = window.SSBasicsData.lessons[id]; return document.querySelector('main .gsteps') && document.querySelector('main').innerText.includes(l.t); }, id);
    const seen = await page.evaluate(async () => { const I = [...document.querySelectorAll('.step-pic img')]; I.forEach(i => { i.loading = 'eager'; });
      const loaded = await Promise.all(I.map(i => i.decode().then(() => true, () => false)));
      return { n: I.length, jumps: I.filter(i => Math.abs(i.naturalHeight / i.naturalWidth - i.getAttribute('height') / i.getAttribute('width')) > 0.01).length, broken: loaded.filter(x => !x).length, steps: document.querySelectorAll('.gsteps>li').length, bare: [...document.querySelectorAll('.gsteps>li')].filter(l => !l.querySelector('.step-pic img')).length, wide: document.documentElement.scrollWidth - innerWidth }; });
    ok(seen.steps && seen.n >= seen.steps && !seen.bare && !seen.broken && !seen.jumps && seen.wide <= 0, id + ': all ' + seen.steps + ' steps show a picture (' + seen.n + '), and it fits a phone' + (seen.bare ? '. Bare: ' + seen.bare : '') + (seen.jumps ? '. Size not saved, so the page would jump (node tools/step-pic-sizes.mjs): ' + seen.jumps : ''));
    if (OUT) await page.locator('.gsteps').first().screenshot({ path: path.join(OUT, id + '.png') });
  }
  await page.locator('.gtick').first().check();
  ok(/1 of 7 done/.test(await page.locator('.gprog').innerText()), 'ticking a step still counts');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
