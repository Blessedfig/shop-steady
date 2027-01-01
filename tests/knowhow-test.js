// Run: node tests/knowhow-test.js [screenshot folder]
// Teach your store (#/teach, #/capture, #/dump) and How we do it here (#/knowhow, #/know), in the demo build:
//   A. the owner answers a suggested question, one screen at a time, and it becomes a lesson
//   B. today's work as a list becomes drafts, matched to the suggestions; the next question asks "why"
//   C. staff ask a question: found with its place; not found goes to the owner's list (and back as the next question)
//   D. the ladder: read, quick check made from the store's own answers, did it with help, a manager signs off
//   E. reuse without AI: June answers from it, Today's checklist links to it, How this store runs and Training list it
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP: no playwright');
    return done();
  }
  const b = await chromium.launch();
  const c = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: OUT ? 2 : 1,
    serviceWorkers: 'block',
  });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  const page = await c.newPage();
  page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hh, t]) => {
        if (t) {
          SSApp.state().tier = t;
          SSApp.save(true);
        }
        location.hash = hh;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(250);
  };
  const txt = () => page.textContent('main');
  const shot = async n => {
    if (OUT) await page.screenshot({ path: path.join(OUT, n), fullPage: true });
  };

  // unit: words into fields
  const u = await page.evaluate(() => ({
    a: SSKnow.toSteps('First unlock the back door. Then turn on the lights. Turn the sign to Open last.'),
    b: SSKnow.toSteps('1. Count the drawer\n2. Leave $150\n- Bag the rest'),
    m: (SSKnow.matchStarter('Counted out the cash drawer at close') || [])[0],
  }));
  ok(
    u.a.length === 3 && u.a[0] === 'Unlock the back door.' && u.a[1] === 'Turn on the lights.',
    'Talking in sentences becomes steps, without "first/then" (' + JSON.stringify(u.a) + ')',
  );
  ok(u.b.join('|') === 'Count the drawer|Leave $150|Bag the rest', 'A numbered or bulleted list becomes steps');
  ok(
    ['drawerout', 'drawerin'].includes(u.m),
    "A line from today's list is matched to the right suggestion (" + u.m + ')',
  );

  // A. owner answers a suggested question
  await go('#/teach', 'owner');
  ok(
    /Teach your store/.test(await txt()) && /day one/.test(await txt()),
    'Owner sees Teach your store with a day-one count',
  );
  const q1 = await page.textContent('.knowask h2');
  await shot('knowhow-1-teach-phone.png');
  await page.fill(
    '.knowask textarea',
    'Count the drawer bag from the safe. Get it to $150 on the Cash drawer screen. Put it in the register.',
  );
  await page.click('.knowask button:has-text("Next")');
  await page.waitForTimeout(250);
  ok(/Why do you do it that way/.test(await txt()), 'After the steps, the next screen asks only why (' + q1 + ')');
  await page.fill('main textarea', 'Starting at exactly $150 means a short drawer at close is never blamed on you.');
  await page.click('main button:has-text("Next")');
  await page.waitForTimeout(250);
  ok(/Where in the store/.test(await txt()), 'Then where');
  await page.click('main .chips .chip >> text=Safe');
  await page.fill('main input[aria-label="Exactly where"]', 'bottom shelf of the office safe');
  await shot('knowhow-2-where-phone.png');
  await page.click('main button:has-text("Next")');
  await page.waitForTimeout(250);
  ok(/know they did it right/.test(await txt()), "Then how they know it's right");
  await page.fill('main textarea', 'The Cash drawer screen says $150 counted.');
  await page.click('main button:has-text("Next")');
  await page.waitForTimeout(250);
  await page.click('main button:has-text("Skip")');
  await page.waitForTimeout(250);
  ok(
    /This is what your team will see/.test(await txt()) &&
      /office safe/.test(await txt()) &&
      /Why we do it this way/.test(await txt()),
    'The last screen shows the lesson as staff will see it',
  );
  await shot('knowhow-3-preview-phone.png');
  await page.click('main button:has-text("Ready for the team")');
  await page.waitForTimeout(300);
  const made = await page.evaluate(() => SSApp.state().knowhow.items.find(x => x.t === 'Set up the cash drawer'));
  ok(
    made &&
      made.status === 'ready' &&
      made.where.text === 'bottom shelf of the office safe' &&
      made.where.zone === 'safe' &&
      made.steps.length === 3 &&
      made.when,
    'Saved in the fixed fields: steps, why, where (place id + words), check, when, ready',
  );

  // one shape for the store: with the store facts layer, the lesson is also a store routine (same title, steps, where, why)
  const fx = await page.evaluate(() => {
    if (!(SSApp.facts && SSApp.facts.ready && SSApp.facts.ready())) return null;
    const it = SSApp.state().knowhow.items.find(x => x.t === 'Set up the cash drawer'),
      r = SSApp.facts.routines({}).find(y => y.id === it.rid);
    return r
      ? { when: r.when, zone: r.where.zone, text: r.where.text, steps: r.steps.length, why: !!r.why, check: !!r.check }
      : { missing: true };
  });
  if (fx)
    ok(
      // fixp13: a starter place ("safe") is not a room id (the server wants a uuid there): it goes as words
      fx.when === 'open' && !fx.zone && /safe/i.test(fx.text) && fx.steps === 3 && fx.why && fx.check,
      'Saved as a store routine too (facts.js), linked by id: ' + JSON.stringify(fx),
    );
  else console.log('INFO store facts layer not on this branch: know-how keeps its own copy');

  // B. today's work as a list
  await go('#/dump');
  await page.fill(
    'main textarea',
    'Unlocked, lights, sign\nWatered the window plant\nCalled Mrs. Olson about her order',
  );
  await page.click('main button:has-text("Turn it into lessons")');
  await page.waitForTimeout(300);
  ok(/new drafts/.test(await txt()), "Today's list turns into drafts");
  const dr = await page.evaluate(() =>
    SSApp.state()
      .knowhow.items.filter(x => x.status === 'draft')
      .map(x => x.t),
  );
  ok(
    dr.some(t => /Watered the window plant/.test(t)),
    "An unmatched line keeps the owner's words as its title",
  );
  await go('#/teach');
  ok(
    /Why do you do it that way\?/.test(await page.textContent('.knowask')),
    'Next question on Teach your store is the why for a draft',
  );

  // C. staff ask
  await go('#/knowhow', 'staff');
  ok(
    /How we do it here/.test(await txt()) && /Learn next/.test(await txt()),
    'Front desk sees How we do it here with "Learn next"',
  );
  await page.fill('main input[type=search]', 'where are the cleaning supplies');
  await page.click('main button:has-text("Ask")');
  await page.waitForTimeout(200);
  ok(
    /Cleaning/.test(await page.textContent('main [aria-live]')) &&
      /under the sink/.test(await page.textContent('main [aria-live]')),
    'A staff question finds the lesson and where it is',
  );
  await shot('knowhow-4-ask-phone.png');
  await page.fill('main input[type=search]', 'what is our dog policy');
  await page.click('main button:has-text("Ask")');
  await page.waitForTimeout(200);
  await page.click('main button:has-text("Ask the owner to add it")');
  await page.waitForTimeout(200);
  ok(
    await page.evaluate(() => SSApp.state().knowhow.asks.some(a => /dog policy/.test(a.q))),
    'Not written down yet: the question goes to the owner',
  );
  await go('#/home');
  ok((await page.locator('a.tile[href="#/knowhow"]').count()) === 1, 'Front desk home has a How we do it here button');

  // D. the ladder
  const id = made.id;
  await go('#/know/' + id);
  ok(/Your progress/.test(await txt()) && /Quick check/.test(await txt()), 'Lesson page has the quick check');
  const qs = await page.evaluate(i => SSKnow.quiz(SSApp.state().knowhow.items.find(x => x.id === i)), id);
  ok(
    qs.length >= 2 && qs.every(q => q[1].length >= 2 && q[2] >= 0),
    "The quick check is made from the store's own answers (" + qs.map(q => q[0]).join(' / ') + ')',
  );
  for (let i = 0; i < qs.length; i++) await page.check('main input[name="q' + i + '"][value="' + qs[i][2] + '"]');
  await shot('knowhow-5-lesson-phone.png');
  await page.click('main button:has-text("Check my answers")');
  await page.waitForTimeout(250);
  await page.click('main button:has-text("I did it with help")');
  await page.waitForTimeout(250);
  const meN = await page.evaluate(() => SSApp.me());
  ok(
    (await page.evaluate(([n, i]) => SSApp.state().knowhow.learn[n][i].lvl, [meN, id])) === 3,
    'Passing the check, then "did it with help", moves them up the ladder',
  );
  // a manager signs a team member off
  const tm = await page.evaluate(i => {
    const t = (SSApp.state().shifts.team[SSApp.state().site] || []).find(p => p.tier !== 'owner');
    const K = SSApp.state().knowhow;
    K.learn[t.n] = { [i]: { lvl: 3 } };
    SSApp.save();
    return t.n;
  }, id);
  await go('#/teach', 'owner');
  ok(/Waiting for your sign-off/.test(await txt()), 'Owner sees who is waiting for a sign-off');
  await page.click('main button:has-text("Saw them do it alone")');
  await page.waitForTimeout(250);
  ok(
    (await page.evaluate(([n, i]) => SSApp.state().knowhow.learn[n][i].lvl, [tm, id])) === 4,
    'Sign-off saved for ' + tm,
  );
  ok(/dog policy/.test(await page.textContent('.knowask')), "The staff question is the owner's next question");

  // E. reuse
  const j = await page.evaluate(async () => (await SSJune.answer('where are the cleaning supplies')).list || []);
  ok(
    j.length && /Cleaning/.test(j[0].t) && /#\/know\//.test(j[0].href),
    "June answers from the store's own know-how first",
  );
  await go('#/know/' + id);
  // with the store facts layer an opening job already is a checklist step; without it, one tap adds it
  if (await page.locator('main button:has-text("Add to the opening checklist")').count()) {
    await page.click('main button:has-text("Add to the opening checklist")');
    await page.waitForTimeout(250);
  }
  ok(/On the opening checklist/.test(await txt()), "The lesson says it's on the opening checklist");
  await go('#/checklists');
  await page.click('main .seg button:has-text("Opening")');
  await page.waitForTimeout(250);
  ok(
    (await page.locator('main a.knowhow-link[href="#/know/' + id + '"]').count()) >= 1,
    "Today's checklist links the step to its how-to",
  );
  await go('#/handbook');
  ok(
    /How we do it here/.test(await txt()) && /At opening/.test(await txt()),
    'How this store runs lists it by part of the day',
  );
  await go('#/training', 'staff');
  ok((await page.locator('main a[href="#/knowhow"]').count()) >= 1, 'Training lists How we do it here as a course');
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  await b.close();
  done();
})().catch(e => {
  console.error(e);
  fails++;
  done();
});
function done() {
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}
