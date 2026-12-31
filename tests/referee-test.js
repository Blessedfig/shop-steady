// Run: node tests/referee-test.js [screenshot folder]
// The app as the neutral referee, in the demo build served from disk:
//   A. Store rules: staff read them; the owner keeps a suggested rule, writes one, and "Show this" opens the big card
//   B. Explain a decision: an hours cut with options, reason, what would change it; the share page text
//   C. Performance or personal?: the person's numbers, the five questions, "personal" with an amends script,
//      then "go ahead" fills the HR file entry with the facts and the rule
//   D. Need a decision?: the owner's limits and "I'm away"; staff see who's in charge, a refund inside the limit is a
//      yes, one over it says who to ask; the owner sees every decision under "While you were away"
//   E. June sends "the owner's away" questions to Need a decision?
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const rx = s => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: tag === 'phone' ? 2 : 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.waitForFunction(() => SSApp.teamNow && SSApp.teamNow().length > 0, null, { timeout: 5000 }).catch(() => {});
    const txt = () => page.locator('main').innerText();
    const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };
    const shot = n => tag === 'phone' || /desktop/.test(n) ? page.screenshot({ path: path.join(OUT, 'referee-' + tag + '-' + n + '.png'), fullPage: true }) : null;

    // A. rules
    await view('staff', '#/rules');
    ok(/hasn't written the store rules down yet/.test(await txt()), tag + ': staff see an honest "no rules yet"');
    ok(!/Suggested rules|Ideas \(\d+\)/.test(await txt()), tag + ': staff do not get the suggestions');
    await view('owner', '#/rules');
    ok(/Ideas \(\d+\)/.test(await txt()), tag + ': owner sees suggested rules (folded as "Ideas (N)", fixw38)');
    // fixw33 (a01): suggestions fold by topic; open them to keep six
    for (let i = 0; i < 6; i++){ await page.evaluate(() => document.querySelectorAll('main details.rulesug, main details.rulesugtopic').forEach(d => (d.open = true))); await page.locator('button:has-text("Keep")').first().click(); }
    await page.waitForTimeout(200);
    let t = await txt();
    ok(/Clock in at your shift start/.test(t) && /Why it helps you:/.test(t), tag + ': kept rules show with their why');
    await page.locator('button:has-text("Show this")').first().click(); await page.waitForTimeout(200);
    ok(await page.locator('dialog.rule-show[open]').isVisible(), tag + ': "Show this" opens the big rule card');
    await shot('1-rule-show');
    await page.locator('dialog.rule-show button:has-text("Close")').click();
    await shot('2-rules-owner');
    await view('staff', '#/rules');
    ok(/Clock in at your shift start/.test(await txt()), tag + ': staff now read the kept rules');

    // B. explain a decision
    await view('owner', '#/calls');
    ok(/Cut or change someone's hours/.test(await txt()), tag + ': decision kinds listed');
    await view('owner', '#/calls/hours');
    const who = await page.evaluate(() => SSApp.teamNow().find(p => p.tier !== 'owner'));
    await page.selectOption('select[name="pid"]', who.id);
    await page.fill('input[name="oa"]', 'Cut Tuesday evenings for everyone in January');
    await page.fill('input[name="on"]', 'Payroll is $400 over what January sales carry');
    await page.fill('textarea[name="what"]', 'Tuesday evening shifts are off the schedule for January.');
    await page.fill('textarea[name="reason"]', 'January sales are about a third lower every year, and payroll has to follow sales.');
    await page.fill('textarea[name="change"]', 'If February sales are back over $8,000, the hours come back.');
    await page.selectOption('select[name="same"]', 'Yes');
    await shot('3-explain-form');
    await page.locator('button:has-text("Save and make the page")').click(); await page.waitForTimeout(400);
    t = await txt();
    ok(/Decisions you've explained/.test(t) && rx(who.n).test(t), tag + ': the decision is saved with the person');
    const share = await page.evaluate(() => { const c = SSApp.state().hr.calls.slice(-1)[0]; return c; });
    ok(share && share.reason && share.change && share.revisit, tag + ': reason, what would change it and a look-again date are kept');
    ok(await page.evaluate(() => !(SSApp.state().handbook[SSApp.state().site].calls)), tag + ': decisions stay in the private HR area, not the staff-readable handbook');

    // B2. raises follow the work: the steps everyone reads, and the earned check on a raise decision
    await view('staff', '#/rules');
    ok(/How raises are earned/.test(await txt()) && !/Change the steps/.test(await txt()), tag + ': staff read the pay steps, cannot change them');
    await view('owner', '#/calls/raiseno');
    await page.selectOption('select[name="pid"]', who.id); await page.waitForTimeout(150);
    t = await txt();
    ok(/Has the work earned it\?/.test(t) && /still need/.test(t), tag + ': a raise decision shows the step reached and what is missing');
    await shot('3b-raise-earned');
    await page.fill('textarea[name="what"]', 'Not this month.'); await page.selectOption('select[name="same"]', 'Yes');
    await page.locator('button:has-text("Save and make the page")').click(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => { const c = SSApp.state().hr.calls.slice(-1)[0]; return !!(c.step && c.step.at && c.step.missing.length); }), tag + ': the share page carries the pay step and what is still to do');

    // C. performance or personal?
    await view('owner', '#/hrfile/' + encodeURIComponent(who.id));
    ok(/Performance or personal\?/.test(await txt()), tag + ': HR file asks for the check before any warning');
    await view('owner', '#/fair/' + encodeURIComponent(who.id));
    t = await txt();
    ok(rx(who.n + "'s numbers, last 90 days").test(t) && /Checklist steps they ticked/.test(t), tag + ': the person\'s numbers come first');
    await page.fill('textarea[name="facts"]', '12/3, 4:15 PM: told a customer "that\'s not my job" and walked away.');
    await page.locator('select[name="rule"]').selectOption({ index: 0 });
    await page.check('input[name="same"][value="No, probably not"]');
    await page.check('input[name="timing"][value="No"]');
    await page.check('input[name="feel"][value="Annoyed or frustrated"]');
    await page.locator('button:has-text("See what the answers say")').click(); await page.waitForTimeout(300);
    t = await txt();
    ok(/looks more personal than performance/.test(t) && /Making amends/.test(t), tag + ': "wouldn\'t do it to anyone else" reads as personal, with an amends script');
    await shot('4-fair-personal');
    await page.locator('select[name="rule"]').selectOption({ index: 5 });
    await page.check('input[name="same"][value="Yes, anyone"]');
    await page.check('input[name="feel"][value="Fine, nothing personal"]');
    await page.locator('button:has-text("See what the answers say")').click(); await page.waitForTimeout(300);
    ok(/about the work. Go ahead/.test(await txt()), tag + ': facts + a written rule + same for anyone = go ahead');
    await page.check('input[name="timing"][value="Yes"]');
    await page.locator('button:has-text("See what the answers say")').click(); await page.waitForTimeout(300);
    ok(/Pause. Get advice/.test(await txt()), tag + ': a recent complaint or leave means pause, whatever else');
    await page.check('input[name="timing"][value="No"]');
    await page.locator('button:has-text("See what the answers say")').click(); await page.waitForTimeout(300);
    await page.locator('button:has-text("Write it in the HR file")').click(); await page.waitForTimeout(500);
    const pre = await page.evaluate(() => ({ kind: document.querySelector('select[name="kind"]').value, what: document.querySelector('textarea[name="what"]').value, expect: document.querySelector('textarea[name="expect"]').value }));
    ok(pre.kind === 'written' && /not my job/.test(pre.what) && pre.expect.length > 10, tag + ': the HR entry is filled with the facts and the rule');
    t = await txt();
    ok(/Last check .*: about the work/.test(t), tag + ': the HR file shows the last check\'s answer');
    await shot('5-hr-prefilled');

    // D. need a decision / owner away
    await view('owner', '#/away');
    t = await txt();
    ok(/Your limits/.test(t) && /Before you go/.test(t), tag + ': owner sets limits and sees what the stand-in knows');
    await page.fill('input[name="refund"]', '30');
    await page.locator('button:has-text("Save limits")').click(); await page.waitForTimeout(250);
    await view('owner', '#/away/going'); // fixw40: Going away has its own page
    await page.check('input[name="on"]');
    await page.fill('input[name="until"]', await page.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), 10)));
    await page.fill('input[name="who"]', 'Christian');
    await page.selectOption('select[name="charge"]', who.n);
    await page.locator('form:has(input[name="on"]) button:has-text("Save")').click(); await page.waitForTimeout(300);
    await shot('6-away-owner');
    await view('staff', '#/home');
    t = await txt();
    ok(/Christian is away until/.test(t) && rx(who.n + ' is in charge').test(t), tag + ': staff home says who\'s in charge');
    await shot('7-staff-home-away');
    await view('staff', '#/away');
    ok(!/Your limits/.test(await txt()), tag + ': staff do not see the owner\'s settings');
    await page.locator('.sit-grid button:has-text("refund")').click(); await page.waitForTimeout(200);
    await page.fill('.card.away input[type="number"]', '18');
    // w31: a refund's Check waits for the return questions
    await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); }));
    await page.locator('.card.away button:has-text("Check")').click(); await page.waitForTimeout(200);
    ok(/Yes, (up to the limit|refund it)/.test(await txt()), tag + ': a $18 refund inside the $30 limit is a yes');
    await page.fill('.card.away input[type="number"]', '60');
    await page.locator('.card.away button:has-text("Check")').click(); await page.waitForTimeout(200);
    t = await txt();
    ok(/over (the|your) \$30\.00 limit/i.test(t) && rx('Ask ' + who.n).test(t), tag + ': $60 is over the limit and says who to ask');
    await shot('8-staff-refund');
    await page.locator('.sit-grid button:has-text("hurt")').click(); await page.waitForTimeout(200);
    ok(/call 911 first/.test(await txt()), tag + ': an emergency starts with 911');
    await view('owner', '#/away');
    ok(/While you were away · 2 to look over/.test(await txt()), tag + ': owner sees both decisions to look over');

    // E. June
    const ans = await page.evaluate(async () => { const r = await (window.SSJune && SSJune.answer ? SSJune.answer('the owner is away, can I give a refund?') : null); return r && r.t; });
    if (ans !== null) ok(/inside the owner's limits/.test(ans || ''), tag + ': June points to Need a decision?');

    ok(!errs.length, tag + ': no page errors' + (errs.length ? ' (' + errs.slice(0, 3).join(' | ') + ')' : ''));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
