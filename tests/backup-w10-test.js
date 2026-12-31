// Wave 10 (zv335; council r127 B): backups and undo, signed in against a stand-in for Supabase (no network).
//   - Undo a wipe: each copy says what it holds; an empty copy is never "before a big removal"; See it shows the copy and
//     what is there now; the confirm says Now and After and warns when the copy has far fewer records.
//   - Recent changes say what changed in counts ("34 expenses removed, $...") in store time, not UTC.
//   - Download everything: a part that fails is named, "Try that part again" fetches only it, and only then it counts.
//   - Settings has a "Backups and download" tile.
// Run: node tests/backup-w10-test.js [screenshot folder]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const REF = 'rtgpxuiwcdfdpnepfnoy', SUPA = 'https://' + REF + '.supabase.co';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const EMAIL = 'owner@test.local', SUB = '00000000-0000-0000-0000-00000000000a';
const jwt = () => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: SUB, email: EMAIL, role: 'authenticated', aal: 'aal1', exp: Math.floor(Date.now() / 1000) + 3600, aud: 'authenticated' }) + '.sig';
const session = () => ({ access_token: jwt(), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + SUB,
  user: { id: SUB, email: EMAIL, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: { password_set: true }, factors: [] } });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// 61 expenses before the seed-time removal, 27 now; the first copy ever saved was empty
const exp = n => Array.from({ length: n }, (_, i) => ({ id: 'e' + i, site: 'main', date: '2026-12-' + String(1 + (i % 20)).padStart(2, '0'), cat: 'Rent', note: 'Bill ' + i, amt: 10 }));
const AT = '2026-12-25T02:22:26.257228+00:00';
const COPIES = [
  { id: 6, version: 2, saved_at: '2026-12-25T02:22:19.1+00:00', saved_by: EMAIL, replaced_at: AT, replaced_by: EMAIL, size: 1100, pinned: true, why: 'big removal', records: 61, amt: 610 },
  { id: 2, version: 1, saved_at: '2026-12-25T02:22:17.7+00:00', saved_by: EMAIL, replaced_at: '2026-12-25T02:22:19.1+00:00', replaced_by: EMAIL, size: 2, pinned: false, why: null, records: 0, amt: 0 },
];
const DATA = { 6: exp(61), 2: [], now: exp(27) };
let restored = null, rows = 0, failVendors = true;
const RPC = {
  is_desk_member: () => true, my_role: () => 'owner', my_name: () => 'Test', mfa_status: () => ({ required: false, done: true, listed_role: 'owner' }), my_pay: () => null,
  private_doc: () => true, owner_doc: () => true, read_docs: () => [], save_doc: () => 5,
  security_status: () => ({ history: true, guard: true, no_rls: [], members: { owner: 1 } }),
  safekeep_status: () => ({ audit: true, no_delete: true, no_truncate: true, last_backup: null, last_failed: null }),
  doc_history_keys: () => [{ key: 'exp', copies: 2, newest: AT }],
  doc_copies: () => COPIES,
  doc_peek: a => (a.p_id == null ? DATA.now : DATA[a.p_id]),
  restore_doc: a => ((restored = a.p_id), 9),
  audit_recent: () => [{ at: AT, actor: EMAIL, role: 'owner', tbl: 'app_docs', op: 'update', ref: 'exp', fields: null, size_before: 7404, size_after: 3363, note: 'big removal', n_before: 61, n_after: 27, amt_before: 19950.5, amt_after: 3480 }],
  takeout_parts: () => [{ t: 'vendors', n: 1 }, { t: 'team_voice', n: 1 }],
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', acceptDownloads: true });
  await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': types[path.extname(f)] || 'application/octet-stream' } }); });
  await ctx.route(SUPA + '/**', async r => {
    const u = new URL(r.request().url()), m = u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    let a = {}; try { a = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (m && m[1] === 'takeout_rows') { rows++; if (a.p_table === 'vendors' && failVendors) return j({ message: 'timeout' }, 500); return j([{ id: a.p_table + '-1' }]); }
    if (m) { const f = RPC[m[1]]; return j(f ? f(a) : null); }
    if (u.pathname.startsWith('/rest/v1/') || u.pathname.startsWith('/storage/v1/')) return j([]);
    if (u.pathname === '/auth/v1/user') return j(session().user);
    if (u.pathname.startsWith('/auth/v1/factors')) return j([]);
    return j({});
  });
  await ctx.route(/^https:\/\/(?!shop\.test|rtgpxuiwcdfdpnepfnoy)/, r => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  let dialogs = [], answer = false;
  p.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  await p.goto('https://shop.test/shop-steady/app/');
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), ['sb-' + REF + '-auth-token', session()]);
  await p.reload();
  await p.evaluate(() => new Promise(res => { const t0 = Date.now(), tick = () => (window.SSApp && SSApp.myRole === 'owner' && !document.getElementById('app').hidden) || Date.now() - t0 > 15000 ? res() : setTimeout(tick, 100); tick(); }));
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelectorAll('.sspw-back').forEach(x => x.remove()));
  const go = async hash => { await p.evaluate(h => { SSApp.state().tier = 'owner'; location.hash = h; SSApp.route(); }, hash); await p.waitForTimeout(700); };
  const main = () => p.locator('main').innerText();

  // 1. Settings tile
  await go('#/settings');
  ok(/Backups and download/.test(await main()), 'Settings shows a "Backups and download" tile');
  await go('#/backups');
  let t = await main();
  ok(/Download all your data/.test(t) && /Undo a wipe/.test(t) && /Recent changes/.test(t), 'Backups and download holds the download, Undo a wipe and Recent changes');

  // 2. Recent changes: counts and store time (02:22 UTC is 8:22 PM the evening before in Central time)
  ok(/a lot was taken out of Expenses: 34 expenses removed, \$16,470\.50/.test(t), 'the change log says what was taken out, in counts and dollars');
  // Dec 27 (a05): one clock: the device's, like every other time on screen (a store device is in the store's zone)
  ok(/Dec 24, 8:22\sPM/.test(t) && !/2:22 AM/.test(t), 'times are the store device\'s time, not UTC');

  // 3. Undo a wipe from the change: opens the area, the copy that change replaced, and a preview of it and of now
  await p.click('text=See it and put it back ›'); await p.waitForTimeout(800);
  t = await main();
  ok(/61 expenses \(\$610\.00\) · before a big removal/.test(t), 'the kept copy says what it holds');
  ok(/\bempty · saved by/.test(t) && !/empty · before a big removal/.test(t), 'the empty copy says empty and is never "before a big removal"');
  ok(/This copy: 61 expenses \(\$610\.00\)/.test(t) && /Now: 27 expenses \(\$270\.00\)/.test(t), 'See it shows the copy and what is there now');
  ok(/Bill /.test(t), 'the preview lists the newest entries');

  // 4. Putting back the empty copy: a plain warning with Now and After; saying no changes nothing
  const rowsOf = p.locator('main .undowipe .item');
  await rowsOf.nth(1).locator('button', { hasText: 'Put this back' }).click(); await p.waitForTimeout(600);
  const q = dialogs.pop() || '';
  ok(/far fewer records than now: 0 expenses instead of 27 expenses/.test(q), 'putting back the empty copy warns plainly: ' + q.split('\n')[0]);
  ok(/Now: 27 expenses \(\$270\.00\)\. After: 0 expenses \(\$0\.00\)|Now: 27 expenses \(\$270\.00\)\. After: 0 expenses\./.test(q), 'the confirm says Now and After');
  ok(/saved as its own copy first/.test(q), 'the confirm says what is there now is kept');
  ok(restored === null, 'saying no puts nothing back');
  answer = true;
  await rowsOf.nth(0).locator('button', { hasText: 'Put this back' }).click(); await p.waitForTimeout(600);
  const q2 = dialogs.pop() || '';
  ok(!/far fewer/.test(q2) && /After: 61 expenses/.test(q2), 'the full copy has no warning');
  ok(restored === 6, 'Put this back restores the chosen copy (got ' + restored + ')');
  if (OUT) await p.screenshot({ path: path.join(OUT, 'backup-w10-undo.png'), fullPage: true });

  // 5. Download everything with a part failing: named, not counted; Try that part again fetches only it
  await go('#/backups');
  let [dl] = await Promise.all([p.waitForEvent('download'), p.click('main button:has-text("Download everything (.zip)")')]);
  await p.waitForTimeout(900);
  t = await main();
  ok(/No complete download on this device yet/.test(t), 'a partial download does not count as a complete one');
  ok(/was not complete, so it does not count\. Missing: vendors\./.test(t), 'the part that failed is named');
  ok(await p.locator('main button', { hasText: 'Try that part again' }).count() === 1, 'a "Try that part again" button shows');
  failVendors = false; rows = 0;
  [dl] = await Promise.all([p.waitForEvent('download'), p.click('main button:has-text("Try that part again")')]);
  await p.waitForTimeout(900);
  ok(/missing-part\.zip$/.test(dl.suggestedFilename()), 'the retry downloads just the missing part: ' + dl.suggestedFilename());
  ok(rows === 1, 'only the failed part was asked for again (' + rows + ' request)');
  t = await main();
  ok(/Last complete download on this device/.test(t) && !/Try that part again/.test(t), 'with the missing part in, the status shows the last complete download');
  if (OUT) await p.screenshot({ path: path.join(OUT, 'backup-w10-download.png'), fullPage: true });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
