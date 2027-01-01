// Wave 11 (zv341, zv344; roadmap step 1 "saved means saved", recovery half), signed in against a stand-in for Supabase.
//   - Download everything on a database without the download part (takeout.sql): the real reason, no "Try that part
//     again" that can't help, a line for the tech helper, and the zip still holds each area of this device's copy as a CSV.
//   - A part that fails on Today: "Try that part again" sits next to the button, as the message says.
//   - Undo a wipe on a database without doc_peek: no See it / Put this back, a tech-helper line, "(not yet)" in the list.
//   - Undo list: no system areas, plain names, "1 copy". Put this back that fails, or is cancelled, says so.
//   - Expenses: Edit on each row, kept in the row's change log with old and new values. Removed elsewhere: nothing saved.
//   - Offline: "Saved on this phone. Sends when the signal is back." (offline.js, pass 2) and the waiting count is the records changed.
// Run: node tests/recover-w11-test.js [screenshot folder]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'recover-'));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const REF = 'rtgpxuiwcdfdpnepfnoy', SUPA = 'https://' + REF + '.supabase.co';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const EMAIL = 'owner@test.local', SUB = '00000000-0000-0000-0000-00000000000a';
const jwt = () => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: SUB, email: EMAIL, role: 'authenticated', aal: 'aal1', exp: Math.floor(Date.now() / 1000) + 3600, aud: 'authenticated' }) + '.sig';
const session = () => ({ access_token: jwt(), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + SUB,
  user: { id: SUB, email: EMAIL, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: { password_set: true }, factors: [] } });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const names = file => execFileSync('python3', ['-I', '-c', 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint("\\n".join(z.namelist()))', file]).toString().split('\n');
const readZip = (file, n) => execFileSync('python3', ['-I', '-c', 'import sys,zipfile\nprint(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]).decode())', file, n]).toString();

const AT = '2026-12-25T02:22:26.257228+00:00';
const exp = n => Array.from({ length: n }, (_, i) => ({ id: 'e' + i, site: 'main', date: '2026-12-' + String(1 + (i % 20)).padStart(2, '0'), cat: 'Rent', note: 'Bill ' + i, amt: 10 }));
const COPY = { id: 6, version: 2, saved_at: AT, saved_by: EMAIL, replaced_at: AT, replaced_by: EMAIL, size: 1100, pinned: false, why: null, records: 3, amt: 30 };
const gone = name => ({ __status: 404, message: 'Could not find the function public.' + name + ' in the schema cache', code: 'PGRST202' });
const S = { noTakeout: true, noPeek: true, restoreFails: false, failVendors: true };
const RPC = {
  is_desk_member: () => true, my_role: () => 'owner', my_name: () => 'Test', mfa_status: () => ({ required: false, done: true, listed_role: 'owner' }), my_pay: () => null,
  private_doc: () => true, owner_doc: () => true, read_docs: () => [], save_doc: () => 5,
  security_status: () => ({ history: true, guard: true, no_rls: [], members: { owner: 1 } }),
  safekeep_status: () => ({ audit: true, no_delete: true, no_truncate: true, last_backup: null, last_failed: null }),
  doc_history_keys: () => [{ key: 'trial', copies: 15, newest: AT }, { key: 'timing', copies: 3, newest: AT }, { key: 'exp', copies: 1, newest: AT }, { key: 'listorders', copies: 2, newest: AT }],
  doc_copies: () => [COPY],
  doc_peek: a => (S.noPeek ? gone('doc_peek') : exp(a.p_id == null ? 5 : 3)),
  restore_doc: () => (S.restoreFails ? { __status: 400, message: 'owner-only' } : 9),
  audit_recent: () => [],
  takeout_parts: () => (S.noTakeout ? gone('takeout_parts') : [{ t: 'vendors', n: 1 }]),
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', timezoneId: 'UTC', acceptDownloads: true });
  await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': types[path.extname(f)] || 'application/octet-stream' } }); });
  await ctx.route(SUPA + '/**', async r => {
    const u = new URL(r.request().url()), m = u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    let a = {}; try { a = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (m && m[1] === 'takeout_rows') { if (a.p_table === 'vendors' && S.failVendors) return j({ message: 'timeout' }, 500); return j([{ id: a.p_table + '-1' }]); }
    if (m) { const f = RPC[m[1]], x = f ? f(a) : null; return x && x.__status ? j({ message: x.message, code: x.code }, x.__status) : j(x); }
    if (u.pathname.startsWith('/rest/v1/') || u.pathname.startsWith('/storage/v1/')) return j([]);
    if (u.pathname === '/auth/v1/user') return j(session().user);
    if (u.pathname.startsWith('/auth/v1/factors')) return j([]);
    return j({});
  });
  await ctx.route(/^https:\/\/(?!shop\.test|rtgpxuiwcdfdpnepfnoy)/, r => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const dialogs = []; let answer = false;
  p.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  const boot = async () => {
    await p.reload();
    await p.evaluate(() => new Promise(res => { const t0 = Date.now(), tick = () => (window.SSApp && SSApp.myRole === 'owner' && !document.getElementById('app').hidden && SSApp.downloadCard) || Date.now() - t0 > 15000 ? res() : setTimeout(tick, 100); tick(); }));
    await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelectorAll('.sspw-back').forEach(x => x.remove()));
  };
  await p.clock.install({ time: new Date('2026-12-28T11:00:00Z') }); // the try reads "Dec 28, 11:00 AM" on any day the test runs
  await p.goto('https://shop.test/shop-steady/app/');
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), ['sb-' + REF + '-auth-token', session()]);
  await boot();
  const go = async hash => { await p.evaluate(h => { SSApp.state().tier = 'owner'; location.hash = h; SSApp.route(); }, hash); await p.waitForTimeout(800); };
  const main = () => p.locator('main').innerText();
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(t => t.innerText).join(' | '));

  // 1. Download everything without the server part (zv341, zv344)
  await p.evaluate(() => { const s = SSApp.state(); s.exp = (s.exp || []).concat([{ id: 'x1', site: 'main', date: '2026-12-20', cat: 'Rent', amt: 12.5, note: '=SUM(A1)' }]); SSApp.save(true); });
  await go('#/backups');
  let [dl] = await Promise.all([p.waitForEvent('download'), p.click('main button:has-text("Download everything (.zip)")')]);
  const zfile = path.join(TMP, 'a.zip'); await dl.saveAs(zfile);
  await p.waitForTimeout(900);
  let t = await main(), tt = await toasts();
  ok(/not set up yet/.test(tt) && /Send this to whoever set up your app/.test(tt) && !/Try that part again/.test(tt), 'the message gives the real reason and who can fix it: ' + tt.slice(0, 160));
  ok(/\d+ areas, [\d,]+ records/.test(tt), 'the message says how much of this device\'s copy is in the file');
  ok(/Missing: the store's records on the server: that part is not set up on the server yet\./.test(t), 'the card names the part and why, not just "records"');
  ok(!/\bMissing: records\b/.test(t), 'no bare "Missing: records"');
  ok(await p.locator('main button', { hasText: 'Try that part again' }).count() === 0, 'no "Try that part again" while the server part is missing');
  ok(/For whoever set up your app/.test(t) && !/takeout\.sql/.test(t), 'a folded tech-helper line; the file name stays folded');
  ok(/Dec 2\d, \d+:\d\d\s[AP]M/.test(t), 'the try is shown with its time (one clock, Dec 27 a05)');
  const zn = names(zfile);
  ok(zn.includes('this-device.json') && zn.includes('this-device/exp.csv'), 'the zip keeps this device\'s copy, one CSV per area');
  const csv = readZip(zfile, 'this-device/exp.csv');
  ok(/^part,/.test(csv) && /12\.5/.test(csv) && /'=SUM\(A1\)/.test(csv), 'the CSV opens as rows and never runs a formula');
  ok(/Records on the server: this part is not set up/.test(readZip(zfile, 'READ-ME.txt')), 'the READ-ME says the server part is not set up');

  // 2. A part that fails on Today: Try that part again is next to the button
  S.noTakeout = false;
  await go('#/');
  const today = p.locator('main .backuprow');
  ok(await today.count() === 1, 'Today shows the backup line with Download a copy now');
  if (await today.count()) {
    await Promise.all([p.waitForEvent('download'), today.locator('button', { hasText: 'Download a copy now' }).click()]);
    await p.waitForTimeout(900);
    tt = await toasts();
    ok(/Try that part again/.test(tt) && await today.locator('button', { hasText: 'Try that part again' }).count() === 1, 'the message says "Try that part again" and the button is right there on Today');
    S.failVendors = false;
    [dl] = await Promise.all([p.waitForEvent('download'), today.locator('button', { hasText: 'Try that part again' }).click()]);
    await p.waitForTimeout(700);
    ok(/missing-part\.zip$/.test(dl.suggestedFilename()) && await today.locator('button', { hasText: 'Try that part again' }).count() === 0, 'it fetches just that part, then the button goes');
  }

  // 3. Undo a wipe without doc_peek, and the safety list
  await go('#/backups');
  t = await main();
  const opts = await p.locator('main .undowipe select option').allInnerTexts();
  ok(!opts.some(o => /^(trial|timing)\b/.test(o)), 'system areas are not offered: ' + opts.join(', '));
  ok(opts.includes('Expenses (1 copy)') && opts.includes('Customer lists and reorders (2 copies)'), 'plain names and "1 copy"');
  await p.selectOption('main .undowipe select', 'exp'); await p.waitForTimeout(700);
  t = await p.locator('main .undowipe').innerText();
  ok(!/See it|Put this back/.test(t) && /Send this to whoever set up your app/.test(t), 'without doc_peek: no See it / Put this back, a tech-helper line');
  ok(!/safekeep\.sql/.test(t.replace(/For whoever set up your app[\s\S]*/, '')), 'no file names outside the tech-helper fold');
  await go('#/safety');
  const hist = p.locator('main li', { hasText: 'Earlier copies of every shared area' });
  ok(/\(not yet\)/.test(await hist.innerText()) && /one more setup step/.test(await hist.innerText()), 'the safety list says "not yet" for undo');

  // 4. With doc_peek: a put-back that fails or is cancelled says so
  S.noPeek = false; await boot();
  await go('#/backups');
  await p.selectOption('main .undowipe select', 'exp'); await p.waitForTimeout(700);
  ok(await p.locator('main .undowipe button', { hasText: 'Put this back' }).count() === 1, 'with doc_peek the buttons are back');
  answer = false;
  await p.locator('main .undowipe button', { hasText: 'Put this back' }).click(); await p.waitForTimeout(700);
  ok(/Nothing was put back/.test(await toasts()), 'cancelling says nothing was put back');
  answer = true; S.restoreFails = true;
  await p.locator('main .undowipe button', { hasText: 'Put this back' }).click(); await p.waitForTimeout(900);
  ok(/Not put back\. Expenses is as it was/.test(await p.locator('main .undowipe').innerText()), 'a failed put-back says so on the card');
  if (OUT) await p.screenshot({ path: path.join(OUT, 'recover-w11-undo.png'), fullPage: true });

  // 5. Expenses: Edit on each row, with old and new values kept, receipt kept
  await p.evaluate(() => { const x = SSApp.state().exp.find(e => e.id === 'x1'); x.receipt = true; x.date = SSApp.isoDay(new Date()); SSApp.save(true); });
  await go('#/expenses');
  const row = () => p.locator('main .item', { hasText: '=SUM(A1)' });
  await row().locator('button', { hasText: 'Edit' }).click();
  await row().locator('form.expedit input[name=amt]').fill('15');
  await row().locator('form.expedit input[name=payee]').fill('Corner hardware');
  await row().locator('form.expedit button[type=submit]').click(); await p.waitForTimeout(600);
  const x1 = await p.evaluate(() => SSApp.state().exp.find(e => e.id === 'x1'));
  ok(x1.amt === 15 && x1.payee === 'Corner hardware' && x1.receipt === true && x1.id === 'x1', 'Edit changes the amount and payee, and the receipt stays with it');
  ok(x1.log && x1.log[0].was.amt === 12.5 && x1.log[0].now.amt === 15 && x1.log[0].was.payee === '', 'the change keeps the old and new values');
  await row().locator('summary', { hasText: 'Changed 1 time' }).click();
  const rt = await row().innerText();
  ok(/amount \$12\.50 → \$15\.00, paid to \(blank\) → Corner hardware/.test(rt) && /See receipt/.test(rt), 'the row shows what changed, from and to, and still has See receipt');
  if (OUT) await p.screenshot({ path: path.join(OUT, 'recover-w11-expense.png'), fullPage: false });
  // Removed on another device while its Edit form is open: Save says so and saves nothing
  await row().locator('button', { hasText: 'Edit' }).click();
  await row().locator('form.expedit input[name=amt]').fill('99');
  const held = await p.evaluate(() => { const ex = SSApp.state().exp, i = ex.findIndex(e => e.id === 'x1'); window.__x1 = [i, ex.splice(i, 1)[0]]; return ex.length; });
  await p.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  await row().locator('form.expedit button[type=submit]').click(); await p.waitForTimeout(600);
  tt = await toasts();
  const after5 = await p.evaluate(() => SSApp.state().exp);
  ok(/removed on another device/.test(tt) && !/Saved/.test(tt), 'Save on an expense removed elsewhere says so, not "Saved": ' + tt.slice(0, 90));
  ok(after5.length === held && !after5.some(e => e.id === 'x1' || +e.amt === 99), 'and nothing is saved or put back');
  await p.evaluate(() => { SSApp.state().exp.splice(window.__x1[0], 0, window.__x1[1]); SSApp.save(true); }); // put back as it was, for part 6
  await go('#/expenses');
  await p.waitForFunction(() => SSApp.sync.changes() === 0, null, { timeout: 15000 }).catch(() => {});

  // 6. Offline save: where it is saved, and a true count
  const before = await p.evaluate(() => SSApp.sync.changes());
  await ctx.setOffline(true);
  await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await p.fill('main form input[name=amt]', '7.25');
  await p.selectOption('main form select[name=cat]', 'Supplies'); // fixw36: no category is picked for you
  await p.click('main form button[type=submit]'); await p.waitForTimeout(900);
  tt = await toasts();
  ok(/^Saved on this phone\. Sends when the signal is back\./.test(tt), 'offline, the save says where it is: ' + tt.slice(0, 90)); // pass 2 (p05): offline.js words
  await p.evaluate(() => { SSApp.state().trial = { uses: { d: { today: Date.now() } } }; SSApp.save(true); document.dispatchEvent(new Event('ss-sync')); });
  const bar = await p.locator('#netbar').innerText(), after = await p.evaluate(() => SSApp.sync.changes());
  ok(after === before + 1 && new RegExp(' ' + after + ' changes? (is|are) waiting').test(bar), 'the waiting count goes up by one for one change, not by every area it touched (' + before + ' then ' + after + '): ' + bar);
  await ctx.setOffline(false);

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
