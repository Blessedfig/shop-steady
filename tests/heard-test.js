// Run: node tests/heard-test.js [screenshot folder]
// Team voice, hearing people out (heard-data.js, heard.js). First the plain rules in Node: what a post is about, what
// must go straight to a person, what keeps coming up, and what the suggestion says. Then the demo store as staff,
// store manager and owner: read-back before sending, "don't send", owner only, an answer that needs a reason, the
// answer reaching the person who wrote it, "not yet" going up to the owner, and no post showing to a coworker.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const H = require('../app/heard-data.js');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// ---------- 1. the plain rules ----------
const straight = {
  'He keeps touching me when he walks by': 'harass',
  'A customer followed me to my car': 'threat',
  'My check was short last week': 'wages',
  'I had to work through my lunch again': 'wages',
  'The back outlet is sparking': 'danger',
  'They only cut my hours because I’m pregnant': 'unfair',
  'I think someone is stealing from the drawer': 'theft',
  'I want to kill myself': 'self',
};
for (const t in straight) ok(H.seriousOf(t) === straight[t], 'goes to a person (' + straight[t] + '): ' + t);
for (const t of ['The printer jams every damn day', 'that customer is killing me', 'I hate people who haggle over a $3 book', 'the creepy basement needs a light', 'we should hit the sale harder'])
  ok(H.seriousOf(t) === null, 'ordinary venting is sorted, not alarmed: ' + t);
ok(H.topicOf('people who haggle and then return it') === 'customers', 'a type of customer is its own topic');
ok(H.topicOf('closing alone on Saturdays') === 'schedule', 'closing alone is about the schedule');

const post = (id, by, said, more) => Object.assign({ id, by, said, topic: H.topicOf(said), kind: 'gripe' }, more);
let pats = H.patterns([post(1, 'A', 'printer jams'), post(2, 'B', 'the printer is stuck'), post(3, '', 'Printer broken again'), post(4, 'C', 'need a stool')]);
ok(pats.length === 1 && pats[0].n === 3 && pats[0].people === 3, 'three people on the printer make one pattern');
pats = H.patterns([1, 2, 3].map(i => post(i, 'A', 'printer jams')));
ok(pats[0].people === 1, 'one person three times counts as one person');
pats = H.patterns([1, 2, 3].map(i => post(i, '', 'printer jams')));
ok(pats[0].people === 1, 'three posts with no name are not claimed to be three people');
const many = { n: 3, people: 3 }, one = { n: 3, people: 1 };
ok(H.weigh({ post: post(1, 'A', 'x', { fix: 'ban phones' }), fit: 'against' }).out === 'no', 'against the store\'s aims: probably no');
ok(H.weigh({ post: post(1, 'A', 'x', { fix: 'y' }), cost: 'free', undo: true, helps: 'yes' }).k === 'try', 'cheap and easy to undo: try it');
ok(H.weigh({ post: post(1, 'A', 'x', { fix: 'y' }), cost: 'big', undo: true }).k === 'owner', 'real money: the owner\'s call');
ok(H.weigh({ post: post(1, 'A', 'x') }).k === 'talk', 'a problem with no fix: ask more, never a flat no');
ok(H.weigh({ post: post(1, 'A', 'x', { fix: 'y' }), rule: { id: 'r' } }).k === 'rule' && /again/.test(H.weigh({ post: post(1, 'A', 'x'), rule: { id: 'r' }, pattern: many }).t), 'one person: explain the rule; several people: look at the rule again');
ok(/maybe by one person/.test(H.weigh({ post: post(1, 'A', 'x'), pattern: one }).why.join(' ')), 'one loud voice is named as that');
ok(H.weigh({ post: post(1, 'A', 'x', { serious: 'harass' }), fit: 'against', cost: 'big' }).k === 'person', 'a serious post is never weighed');

// ---------- 2. the demo store ----------
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    let f = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.heard && window.SSAreas && document.querySelector('main .view'), null, { timeout: 60000 });
  const as = async (tier, name, hash = '#/teamvoice') => {
    await page.evaluate(([t, n, x]) => { SSApp.state().tier = t; SSApp.myName = n; SSApp.save(true); SSApp.fillSwitchers(); if (location.hash === x) SSApp.route(); else location.hash = x; }, [tier, name, hash]);
    await page.waitForTimeout(450);
  };
  const txt = () => page.locator('main').innerText();
  const shot = async (n, sel) => { if (!OUT) return; await page.addStyleTag({ content: '.toast,#toast,#nav,.tabs,.june-fab,.helpfab{visibility:hidden!important}' }); await (sel ? page.locator(sel).first() : page).screenshot({ path: path.join(OUT, n + '.png'), fullPage: !sel }); };
  const write = async (what, more = {}) => {
    await page.fill('main textarea[name=what]', what);
    if (more.fix) await page.fill('main input[name=fix]', more.fix);
    if (more.to) await page.selectOption('main select[name=to]', more.to);
    if (more.anon) await page.locator('main form').filter({ hasText: 'on your mind' }).locator('input[name=anon]').check();
    await page.click('text=Next: check what I heard');
    await page.waitForTimeout(400);
  };
  const posts = () => page.evaluate(() => SSApp.state().voice.heard.map(x => ({ said: x.said, by: x.by, to: x.to, serious: x.serious, status: x.status, passed: !!x.passed, key: !!x.key })));

  await as('staff', 'Kayla');
  let t = await txt();
  ok(/who reads this/i.test(t) && t.indexOf('who reads this') < t.indexOf('on your mind'), 'who reads it comes before the box');
  ok(!/label printer jams|Closing alone/.test(t), 'staff don\'t see coworkers\' posts, named or not');
  await shot('1-staff-write');
  const before = (await posts()).length;
  await write('Those people who sit on the floor and read whole books and never buy anything are driving me nuts');
  t = await txt();
  ok(/Here's what I heard/.test(t) && (await posts()).length === before, 'it reads it back first, and nothing is sent yet');
  await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); });
  ok(/Here's what I heard/.test(await txt()), 'a background redraw keeps the read-back');
  await page.click('text=I just needed to say it');
  await page.waitForTimeout(300);
  ok((await posts()).length === before && !/sit on the floor/.test(await txt()), '"Don\'t send" keeps nothing');

  await write('Those people who read whole books on the floor block the aisle', { fix: 'Two chairs by the window' });
  await shot('2-staff-readback');
  await page.click('main button:text-is("Send it")');
  await page.waitForTimeout(500);
  t = await txt();
  ok(/What you've said/.test(t) && /not read yet/i.test(t) && /Take it back/.test(t), 'sent: it shows as not read yet, and can be taken back');

  await write('The manager keeps touching me', { to: 'owner', anon: true });
  t = await txt();
  // Dec 27 (a12): the offices fold under "Outside offices that can help ›"
  const offices = await page.locator('main .card.warn details.outsideoffices').textContent().catch(() => '');
  ok(/straight to a person/.test(t) && /Outside offices that can help/.test(t) && /Equal Rights Division/.test(offices) && !/weighed against/.test(t), 'harassment goes to a person, with offices outside the store (folded), and is not weighed');
  await shot('3-staff-serious');
  await page.click('main button:text-is("Send it")');
  await page.waitForTimeout(500);
  let p = (await posts()).pop();
  ok(p.serious === 'harass' && p.by === '' && p.to === 'owner', 'it is saved as serious, with no name, for the owner only');
  await write('Honestly I want to kill myself some days');
  ok(/988/.test(await txt()) && /You choose whether to send/.test(await txt()), 'someone in trouble sees 988 first, and chooses whether to send');
  await page.click('text=I just needed to say it');
  await as('staff', 'Mo');
  ok(!/What you've said|block the aisle|touching/.test(await txt()), 'another person on the same device sees none of it');

  // the store manager
  await as('manager', 'Dana');
  t = await txt();
  ok(!/null|undefined/.test(t), 'no stray words on the cards');
  ok(!/touching me/.test(t), 'the manager is not shown the owner-only post');
  ok(/What keeps coming up/.test(t) && /3 posts, at least 3 people/.test(t), 'the printer shows as a pattern');
  await shot('4-manager');
  ok(!(await page.evaluate(() => SSApp.heard.waitingNow().some(n => /serious/.test(n.t)))), 'and Today doesn\'t hint that an owner-only post exists');
  const card = page.locator('[data-heard]', { hasText: 'block the aisle' });
  await card.locator('summary', { hasText: 'Weigh it' }).click();
  await card.locator('details', { hasText: 'Weigh it' }).locator('select').nth(0).selectOption('free');
  await card.locator('details', { hasText: 'Weigh it' }).locator('select').nth(1).selectOption('true');
  ok(/Suggestion: Try it for two weeks/.test(await card.innerText()), 'the quick questions change the suggestion');
  await shot('5-manager-card', '[data-heard]:has-text("block the aisle")');
  await card.locator('summary', { hasText: /^Answer$/ }).click();
  await card.locator('button', { hasText: 'Send the answer' }).click();
  ok((await posts()).find(x => /block the aisle/.test(x.said)).status === 'open', 'an answer with no real reason doesn\'t go out');
  await card.locator('textarea').fill("Let's try it. Two chairs go by the window Monday, and we'll know it worked if the aisle stays clear.");
  await card.locator('input[type=text]').first().fill('Two chairs by the window, so the aisle stays clear');
  await card.locator('button', { hasText: 'Send the answer' }).click();
  await page.waitForTimeout(500);

  await as('staff', 'Kayla', '#/home');
  ok(/1 answered/.test(await page.locator('a.tile[href="#/teamvoice"]').first().getAttribute('aria-label') || ''), 'the Front desk button says an answer is waiting');
  await as('staff', 'Kayla');
  t = await txt();
  ok(/Trying it first/.test(t) && /Two chairs go by the window Monday/.test(t), 'the answer and its reason reach the person who wrote it');
  ok(/You said, we did/.test(t), 'the team sees what changed, without names');
  await shot('6-staff-answer');
  await page.click('main button:text-is("Not yet")');
  await page.fill('main input[aria-label="What is still wrong"]', 'The chairs never showed up');
  await page.click('main button:text-is("Send to the owner")');
  await page.waitForTimeout(500);
  p = (await posts()).find(x => /block the aisle/.test(x.said));
  ok(p.status === 'open' && p.passed, '"Not yet" opens it again and sends it to the owner');

  await as('owner', 'Pat');
  t = await txt();
  ok(/Needs a person today/.test(t) && /touching me/.test(t) && /don't discipline/.test(t), 'the owner sees the serious one first, with the caution');
  ok(/The chairs never showed up/.test(await page.locator('[data-heard]', { hasText: 'block the aisle' }).evaluate(e => e.textContent)), 'and what the person said back');
  await shot('7-owner');
  const need = await page.evaluate(() => SSApp.heard.waitingNow());
  ok(need[0].first && /1 serious post/.test(need[0].t) && need.some(n => /need.? the owner/.test(n.t)), 'Today puts it at the top for the owner: ' + need.map(n => n.t).join(' | '));
  await page.fill('main input[name=aim0]', 'Nobody closes alone');
  await page.locator('main form', { has: page.locator('input[name=aim0]') }).locator('button').click();
  await as('staff', 'Mo');
  await write('Closing alone on Saturday is a lot');
  ok(/Nobody closes alone/.test(await txt()), 'staff see what the store is aiming for before they send');
  await as('owner', 'Pat', '#/voicesum');
  ok(/team posts waiting for an answer/.test(await txt()), 'the summary still opens');
  const wide = await (async () => { await as('owner', 'Pat'); return page.evaluate(() => document.documentElement.scrollWidth - innerWidth); })();
  ok(wide <= 1, 'nothing runs off the side on a phone');

  // ---------- 3. signed in: the calls match the database, and what may reach the AI ----------
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/team-voice.sql'), 'utf8');
  await page.evaluate(() => {
    window.sent = [];
    window.ai = [];
    const row = { id: 'x1', day: '2026-12-20', kind: 'gripe', topic: 'equipment', said: 'Printer jams', fix: null, serious: null, to: 'both', by: 'Kayla', status: 'answered', seen: '2026-12-21', answer: { outcome: 'no', why: 'Not this month', by: 'Dana', day: '2026-12-21' }, thread: [] };
    SSApp.demo = false;
    SSApp.sb = {
      rpc: async (fn, args) => { window.sent.push([fn, args || {}]); return { data: fn === 'voice_mine' ? [row] : /list|board/.test(fn) ? [] : null, error: null }; },
      functions: { invoke: async (fn, o) => { if (fn === 'hear-out') window.ai.push(o.body); return { data: { heard: 'The printer keeps letting you down.', topic: 'equipment', serious: 'none', rule: '', guess: { cost: 'some' } }, error: null }; } },
    };
    SSApp.route();
  });
  await as('staff', 'Kayla');
  await write('The printer jams again');
  ok(/The printer keeps letting you down/.test(await txt()) && /Claude helped sort it/.test(await txt()), 'with AI on, Claude reads it back, and it says so');
  await page.click('main button:text-is("Send it")');
  await page.waitForTimeout(500);
  await page.click('main button:text-is("That settles it")');
  await page.waitForTimeout(400);
  await write('The printer jams and I am tired of it', { anon: true });
  await page.click('main button:text-is("Send it")');
  await page.waitForTimeout(500);
  await write('A customer followed me to my car');
  await page.click('main button:text-is("Send it to a person")');
  await page.waitForTimeout(500);
  const [calls, asked] = await page.evaluate(() => [window.sent, window.ai]);
  ok(asked.length === 1, 'the AI saw only the ordinary post with a name: not the serious one, not the one with no name (' + asked.length + ' call)');
  const wrong = calls.filter(([fn]) => /^voice_/.test(fn)).filter(([fn, a]) => {
    const m = sql.match(new RegExp('function public\\.' + fn + '\\(([^)]*)\\)'));
    return !m || Object.keys(a).sort().join() !== m[1].split(',').map(x => x.trim().split(' ')[0]).sort().join();
  });
  ok(calls.some(c => c[0] === 'voice_send') && calls.some(c => c[0] === 'voice_reply') && !wrong.length, 'every call uses the names the database expects ' + JSON.stringify(wrong));

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
