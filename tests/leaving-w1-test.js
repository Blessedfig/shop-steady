// Run: node tests/leaving-w1-test.js [screenshot folder]
// Wave 1 (zv255, zv258; council r119 items 8 and 9), in the demo store:
//   A. Team logins' invite trouble card: plain words, Try again, "Copy a message to send them" (the app link and
//      the email), and Supabase only behind "For whoever set up the app"
//   B. People > Team "Add to team" with an email says the login is part of it (one place to add a person)
//   C. "This person left": confirm first; greyed "Left <date>" card out of the active list; PIN and phone link off;
//      coming shifts uncovered and flagged, past shifts and punches kept; out of the schedule's Who list
//   D. the last owner can't be marked as left (no button on their row)
//   E. Keys and access: their leaving checklist is made, "Turn off their login" ticks itself, and with no keys or
//      codes on the list it asks about door, alarm or lockbox codes; no page errors
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && window.SSAccess && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => { await page.evaluate(([h, t]) => { SSApp.state().tier = t || 'owner'; location.hash = h; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(400); };
  const text = () => page.locator('main').innerText();
  const shot = async n => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }); } };

  // A. the invite trouble card
  await go('#/logins');
  const card = await page.evaluate(() => { const c = SSApp.showInviteTrouble('pat@example.com', 'Pat Lee');
    const all = c.innerText, plain = all;
    return { all, plain, msg: SSApp.inviteText('pat@example.com', 'Pat Lee'), url: location.origin + location.pathname, btns: [...c.querySelectorAll('button')].map(x => x.textContent) }; });
  ok(/didn't go out/.test(card.plain) && !/supabase/i.test(card.plain), 'invite trouble says it plainly, with no Supabase in the owner\'s words');
  ok(card.btns.includes('Try the email again') && card.btns.includes('Copy the invite link'), 'it offers Copy the invite link and Try the email again (wave 9)');
  ok(!/For whoever set up your app/.test(card.all) && (await page.evaluate(() => (SSApp.techNotes || []).some(x => /invite/.test(x.t)))), 'the setup pointer is under Finish setup > "For whoever set up your app" (w23)');
  ok(card.msg.includes(card.url) && card.msg.includes('pat@example.com') && /sign-in code/.test(card.msg), 'the message has the app link, their email and how to sign in');
  const src = fs.readFileSync(path.join(ROOT, 'app', 'sync.js'), 'utf8');
  ok(!/could not be sent from here; send it from Supabase/.test(src), 'the old "send it from Supabase" toast is gone');

  // B. adding a person with an email on Team
  await go('#/team');
  await page.fill('main form input[name="n"]', 'Casey Test');
  await page.fill('main form input[name="em"]', 'casey@example.com');
  await page.fill('main form input[name="pin"]', '2468');
  await page.click('main form button:has-text("Add to team")');
  await page.waitForTimeout(400);
  const toastB = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  ok(/makes their login/.test(toastB), 'Add to team with an email says it makes their login too (' + toastB.slice(0, 90) + ')');

  // C. This person left
  const before = await page.evaluate(() => { const s = SSApp.state().shifts, site = SSApp.state().site, t = new Date().toISOString().slice(0, 10);
    const a = s.team[site].find(p => p.n === 'Alex (sample)');
    return { id: a.id, past: s.sched[site].filter(x => x.who === a.n && x.date < t).length, fut: s.sched[site].filter(x => x.who === a.n && x.date >= t).length,
      punches: (s.punches[site] || []).filter(x => x.who === a.n).length, hadPin: !!a.pinHash }; });
  await go('#/team');
  const item = page.locator('main .item', { hasText: 'Alex (sample)' }).first();
  await item.locator('button:has-text("This person left")').click();
  await page.waitForTimeout(200);
  await item.locator('.leaveform button:has-text("Today, right now")').click(); // wave 2: the last-day form comes first
  await page.waitForTimeout(500);
  ok(dialogs.some(d => /Alex left the store\?/.test(d)), 'it asks to confirm first');
  const after = await page.evaluate(id => { const s = SSApp.state().shifts, site = SSApp.state().site, t = new Date().toISOString().slice(0, 10);
    const a = s.team[site].find(p => p.id === id);
    return { left: a.left, loginOff: a.loginOff, pin: !!a.pinHash, past: s.sched[site].filter(x => x.who === a.n && x.date < t).length,
      fut: s.sched[site].filter(x => x.who === a.n && x.date >= t).length, gone: s.sched[site].filter(x => !x.who && x.gone === a.n && x.date >= t).length,
      punches: (s.punches[site] || []).filter(x => x.who === a.n).length, now: SSApp.teamNow().some(p => p.id === id) }; }, before.id);
  ok(!!after.left && !after.now, 'Alex is marked as left and is off the active team');
  ok(before.hadPin && !after.pin && !!after.loginOff, 'their PIN and login are off');
  ok(after.fut === 0 && after.gone === before.fut && before.fut > 0, 'their ' + before.fut + ' coming shifts are uncovered and flagged');
  ok(after.past === before.past && after.punches === before.punches, 'past shifts and punches are kept');
  let t = await text();
  ok(/People who left \(1\)/.test(t), 'People who left lists them');
  await page.click('main summary:has-text("People who left")');
  const goneCard = await page.locator('main .item.gone').first().innerText();
  ok(/Alex \(sample\)/.test(goneCard) && /Left /.test(goneCard), 'their card stays, greyed, with "Left <date>"');
  const activeHasAlex = await page.evaluate(() => [...document.querySelectorAll('main .card .list > .item:not(.gone)')].some(x => /Alex \(sample\)/.test(x.textContent)));
  ok(!activeHasAlex, 'they are not in the active list');
  await shot('team-left');
  await go('#/schedule');
  const whoOpts = await page.evaluate(() => [...document.querySelectorAll('select[name="who"] option')].map(o => o.textContent));
  ok(!whoOpts.some(o => /Alex/.test(o)) && whoOpts.some(o => /Sam/.test(o)), 'the schedule\'s Who list leaves them out');

  // D. the last owner stays
  await go('#/team');
  // wave 2 (zv264): the last owner's row (and your own) doesn't offer "This person left" at all
  const ownerBtn = await page.locator('main .item:not(.gone)', { hasText: 'Owner' }).last().locator('button:has-text("This person left")').count();
  const ownerLeft = await page.evaluate(() => SSApp.teamNow().some(p => p.tier === 'owner'));
  ok(ownerLeft && ownerBtn === 0, 'the last owner can\'t be marked as left');

  // E. Keys and access
  await go('#/access');
  t = await text();
  ok(/Alex · Left · list started/.test(t), 'Keys and access made their leaving checklist');
  const appRow = await page.evaluate(() => { const r = [...document.querySelectorAll('main .checkrow')].find(x => /Turn off their login/.test(x.textContent)); return r ? { on: r.querySelector('input').checked, txt: r.textContent } : null; });
  ok(appRow && appRow.on && /login is off/.test(appRow.txt), '"Turn off their login" ticked itself');
  ok(/Did they know a door, alarm or lockbox code\? Change it/.test(t), 'with no keys or codes listed, it asks about door, alarm or lockbox codes');
  await shot('access-left');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
