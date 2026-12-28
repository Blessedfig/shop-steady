// Run: node tests/staysafe-test.js [screenshot folder]
// Staying safe (Christian, Dec 7 2026): the 9 lessons, Going downstairs check-in, store safety plan + weapons policy +
// sign, incident and trespass log (staff vs manager), the edgy-post warning, and the bigger staff Safety course.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };
  const txt = () => page.locator('main').innerText();
  const shot = n => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });

  // lessons
  const ids = await page.evaluate(() => window.SSStaySafeData.lessons);
  ok(ids.length === 9, '9 lessons (' + ids.join(', ') + ')');
  const back = await page.evaluate(ids => ids.map(id => { const l = SSBasicsData.lessons[id], x = SSEvidence.backing('lesson:' + id, {ev:l.ev, ch:l.ch}); return id + ':' + x.level + ':' + x.unchecked.length; }), ids);
  ok(back.every(s => /:0$/.test(s) && !/:none:/.test(s)), 'every lesson is backed and every source is graded ' + back.join(' '));
  for (const id of ids){ await view('owner', '#/lesson/' + id); const t = await txt();
    ok(new RegExp(await page.evaluate(id => SSBasicsData.lessons[id].t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 20), id)).test(t) && /What the research says/.test(t), 'lesson ' + id + ' opens with its research box'); }
  await view('owner', '#/lesson/protect'); let t = await txt();
  ok(/without a license/.test(t) && /5 x 7|5 by 7/.test(t) && /doesn't recommend|The choice is yours/.test(t), 'protect: owner carry, sign size, never a recommendation');
  await shot('staysafe-lesson-protect-phone');
  await view('staff', '#/lesson/adult18'); t = await txt();
  ok(/Class I felony/.test(t) && /ID/.test(t), 'adult18: the felony and the ID defense');
  await view('staff', '#/lesson/protect'); t = await txt();
  ok(!/without a license/.test(t), 'staff do not get the owner-only self-protection lesson');

  // staff safety course
  await view('staff', '#/course/safety'); t = await txt();
  ok(/Working alone/.test(t) && /Going downstairs/.test(t) && /Kids and closed rooms/.test(t), 'staff Safety course has the 3 new lessons');

  // Going downstairs
  await view('staff', '#/downstairs'); t = await txt();
  ok(/Start the timer/.test(t) && /check-in person/i.test(t), 'downstairs: timer and check-in person');
  await page.locator('main input[name=name]').fill('Dana'); await page.locator('main input[name=phone]').fill('715-555-0100');
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(300);
  ok(/Text: I've opened/.test(await txt()), 'downstairs: open/close texts once a person is saved');
  await page.locator('main button', { hasText: 'Going downstairs' }).click(); await page.waitForTimeout(400);
  ok(await page.locator('.downbar').count() === 1 && /Downstairs ·/.test(await page.locator('.downbar').innerText()), 'the timer bar shows on top');
  await view('staff', '#/home'); ok(await page.locator('.downbar').count() === 1, 'the bar stays on other screens');
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('ss-downstairs')); d.running.start = Date.now() - 20 * 60000; localStorage.setItem('ss-downstairs', JSON.stringify(d)); });
  await page.waitForTimeout(1300);
  const bt = await page.locator('.downbar').innerText();
  ok(/Are you OK\?/.test(bt) && /Text Dana/.test(bt), 'overdue: asks "Are you OK?" with a text button');
  ok(/^sms:7155550100\?&body=/.test(await page.locator('.downbar a').getAttribute('href')), 'the text opens Messages with the words filled in');
  await view('staff', '#/downstairs'); await shot('staysafe-downstairs-overdue-phone');
  await page.locator('.downbar button', { hasText: 'back up' }).click(); await page.waitForTimeout(300);
  ok(await page.locator('.downbar').count() === 0, 'I\'m back up clears the bar');

  // safety plan
  await view('owner', '#/safetyplan/edit');
  await page.locator('main input[name=exits]').fill('Front door; back door to the alley');
  await page.locator('main input[name=panic]').fill('Under the counter; top of the basement stairs');
  await page.locator('main select[name=basement]').selectOption('two');
  await page.locator('main input[name=weapons][value=none]').check();
  await page.locator('main input[name=adult]').check();
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(400);
  t = await txt();
  ok(/Front door; back door/.test(t) && /No weapons in the store/.test(t) && /18\+ section/.test(t) && /two people are working/.test(t), 'safety plan saved and shown');
  ok(await page.locator('main a[href="#/safetysign"]').count() === 1, 'no-weapons policy offers the sign');
  await shot('staysafe-plan-phone');
  await view('manager', '#/safetyplan/edit');
  ok(await page.locator('main input[name=weapons]:disabled').count() === 4, 'only the owner sets the weapons policy');
  await view('staff', '#/safetyplan'); t = await txt();
  ok(/No weapons in the store/.test(t) && !/Edit the plan/.test(t), 'staff read the plan, can\'t edit');
  await view('owner', '#/safetysign');
  const sz = await page.evaluate(() => { const e = document.querySelector('.nosign'); return [e.offsetWidth, e.offsetHeight]; });
  ok(sz[0] === 480 && sz[1] === 672, 'sign is 5 x 7 inches (' + sz.join('x') + ' CSS px)');
  await shot('staysafe-sign-phone');

  // incidents
  await view('staff', '#/incidents'); t = await txt();
  ok(/Please get a manager if you see/.test(t) && !/The log/.test(t), 'staff see the list, not the log');
  await page.locator('main select[name=kind]').selectOption('smoke');
  await page.locator('main textarea[name=what]').fill('Man lit a joint by the manga. Asked him to leave; he left.');
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const s = SSApp.state(); return !((s.handmoney || {})[s.site] || {}).incidents || !s.handmoney[s.site].incidents.length; }), 'a staff report never touches the private log');
  await view('manager', '#/incidents'); t = await txt();
  ok(/Reports from the team/.test(t) && /joint by the manga/.test(t), 'manager sees the staff report');
  await page.locator('main button', { hasText: 'Move to the log' }).click(); await page.waitForTimeout(300);
  await page.locator('main select[name=kind]').selectOption('unruly');
  await page.locator('main textarea[name=what]').fill('Yelled at a customer, refused to stop. Told him not to come back.');
  await page.locator('main input[name=desc]').fill('Tall man, gray beard, red Packers jacket');
  await page.locator('main input[name=toldLeave]').check();
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(300);
  t = await txt();
  ok(/The log \(2\)/.test(t) && /Told not to come back/.test(t), 'manager log has both entries');
  await shot('staysafe-incidents-manager-phone');
  await view('staff', '#/incidents'); t = await txt();
  ok(/red Packers jacket/.test(t) && !/Yelled at a customer/.test(t), 'staff see who to get a manager for, without the private notes');

  // edgy-post warning
  await view('staff', '#/post');
  await page.locator('main textarea[name=caption]').fill('New staff picks are in! Come say hi.');
  ok(await page.locator('main .edgy').isHidden(), 'a plain post gets no warning');
  await page.locator('main textarea[name=caption]').fill('The city council libtards can cope. Vote them out!');
  await page.waitForTimeout(100);
  ok(await page.locator('main .edgy').isVisible() && /political|edgy/.test(await page.locator('main .edgy').innerText()), 'an edgy or political post gets the warning');
  ok(await page.locator('main form button[type=submit]').isEnabled(), 'the warning never blocks posting');
  await page.locator('main .edgy').scrollIntoViewIfNeeded(); await shot('staysafe-edgy-phone');

  // why lines + Learn this
  await view('manager', '#/incidents'); ok(/Learn this|Asking someone to leave/.test(await txt()), 'incidents offers Learn this');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
