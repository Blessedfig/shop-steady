// Run: node tests/knowtalk-test.js [screenshot folder]
// Talk a job through on Teach your store (Christian, Dec 9 2026: "Nothing written down yet ... June can help", and
// "Probably a way to talk to text?"):
//   A. talkSplit: one stretch of talking -> steps, why, where (a named place), what if, how you know it's right
//   B. How we do it here, empty: no June, one big "Talk one job through" button for the owner; plain words for staff
//   C. the talk screen sorts it into a draft and shows the check screen; nothing is Ready until tapped
//   D. a drafts file comes in as drafts only, skipping titles already there
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const f = path.join(ROOT, q); if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
  const page = await c.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.evaluate(() => new Promise(res => { const t0 = Date.now(), tick = () => (window.SSKnow && document.querySelector('main .view')) || Date.now() - t0 > 15000 ? res() : setTimeout(tick, 100); tick(); }));
  const shot = async n => { if (!OUT) return; await page.addStyleTag({ content: '.fab,.roundfab,.toast{display:none!important}' }); await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }); };
  const go = async h => { await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(250); await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(700); return page.locator('main').innerText(); };

  // A
  const r = await page.evaluate(() => SSKnow.talkSplit('Okay so first I come in the back door and turn on the lights in the back room. Then flip the sign to open. We do it in that order because nobody should walk into a dark store. The bags are under the front counter. If the register won\'t turn on, unplug it for ten seconds. You know it\'s done when every light is on and the sign says open.',
    [{ id: 'counter', name: 'Front counter' }, { id: 'back', name: 'Back room' }]));
  ok(r.steps.length === 2 && r.steps[0] === 'Come in the back door and turn on the lights in the back room' && r.steps[1] === 'Flip the sign to open', 'steps, as instructions (' + JSON.stringify(r.steps) + ')');
  ok(r.why === 'Nobody should walk into a dark store', 'why from "because" (' + r.why + ')');
  ok(r.where.zone === 'counter' && /under the front counter/.test(r.where.text), 'where: the named place in the "where" sentence');
  ok(/^If the register/.test(r.whatif) && r.check === 'Every light is on and the sign says open', 'what if, and how you know it is right');

  // B
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.knowhow = { items: [], places: {}, skip: {}, asks: [], learn: {}, seeded: true }; SSApp.save(true); });
  let t = await go('#/knowhow');
  ok(/Nothing written down yet/.test(t) && /Talk one job through/.test(t) && !/June/.test(t), 'owner, empty: big talk button, no June');
  await shot('knowhow-empty-owner');
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); });
  t = await go('#/knowhow');
  ok(/still writing these down/.test(t) && !/June/.test(t) && !/Talk one job through/.test(t), 'staff, empty: plain words, no June');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });

  // C
  t = await go('#/capture/talk/0');
  ok(/Talk one job through/.test(t) && (/Tap and talk/.test(t) || /microphone on your keyboard/.test(t)), 'talk screen with the big mic (or the keyboard-mic hint)');
  await shot('knowhow-talk');
  await page.fill('input[aria-label="What the job is called"]', 'Opening the store');
  await page.fill('textarea[aria-label="Talk it through"]', 'Come in the back door and turn on the lights. Then flip the sign to open. We do it in that order because nobody should walk into a dark store. If the register won\'t turn on, unplug it for ten seconds.');
  await page.click('text=Sort it into a lesson'); await page.waitForTimeout(700);
  t = await page.locator('main').innerText();
  ok(/Opening the store/.test(t) && /Flip the sign to open/.test(t) && /Why we do it this way/.test(t) && /If something goes wrong/.test(t), 'sorted into the lesson the team will see');
  ok(/Ready for the team/.test(t) && /What you said/.test(t), 'still a draft, with what was said to check against');
  await shot('knowhow-sorted');
  const st = await page.evaluate(() => SSApp.state().knowhow.items.map(x => x.status));
  ok(st.length === 1 && st[0] === 'draft', 'saved as a draft only');

  // D
  const n = await page.evaluate(d => SSKnow.importDrafts(d), JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'knowtalk-drafts.json'), 'utf8')));
  const all = await page.evaluate(() => SSApp.state().knowhow.items.map(x => [x.t, x.status]));
  ok(n === 1 && all.length === 2 && all.every(x => x[1] === 'draft'), 'drafts file: new ones come in as drafts, a title already there is skipped (' + n + ')');
  t = await go('#/knowhow');
  ok(/Nothing written down yet/.test(t) && /2 drafts waiting for your OK/.test(t), 'How we do it here still empty for the team until Ready, and shows the drafts waiting');
  ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
