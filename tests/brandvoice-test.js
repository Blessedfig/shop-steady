// Run: node tests/brandvoice-test.js [screenshot folder]
// The store's voice (app/brandvoice.js):
//   A. rules without a browser: counting how someone writes, the voice guide, the voice check, the arrival text
//   B. in the demo app: nothing changes until a voice is picked; pick, teach, tune, and the texts and posts follow;
//      managers can look but not change
//   C. drafting with a stand-in for the AI: what is sent, learning only from the person's own edits, no-AI fallback
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const V = require(path.join(ROOT, 'app', 'brandvoice.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// Made-up writing, not a real owner's.
const MINE = [
  "I opened the shop at six this morning because I couldn't sleep. Worst idea I've had all week. The kettle broke, the cat got out, and I still sold two puzzles before breakfast.",
  "You bet we have puzzles. I counted them. Then I lost count, so I counted them again. It's a lot of puzzles, and I'm not sorry about any of them. Come see me Saturday and I'll show you the big one.",
  "I don't know who left the soup on the porch, but thank you. It was good soup. I'd do your dishes if I knew whose bowl it was. Come get your bowl. I washed it, and I put a puzzle in it, because that's the kind of shop this is.",
  "My dad ran this place for thirty years and he never once put up a sign. I put up four signs. He says it's too many signs. He's right, but I'm keeping them.",
];

// A. rules
const m = V.measure(MINE);
ok(
  m.words >= 150 && m.I > m.we && m.favorites.includes('puzzles') && m.emoji === 0,
  'counts words, "I" vs "we" and favorite words (' + m.words + ' words)',
);
ok(
  V.measure('') === null && Object.keys(V.dialsFrom(V.measure('Hi there. Short.'))).length === 0,
  'nothing is guessed from too little writing',
);
const own = { base: 'own', samples: MINE.map((t, i) => ({ id: 's' + i, t })) };
ok(V.dialsOf(own).who === 'I' && V.dialsOf(own).formal === 'casual', 'dials come from the samples');
ok(V.dialsOf(Object.assign({}, own, { dials: { who: 'we' } })).who === 'we', 'what the owner sets by hand wins');
ok(
  V.dialsOf(Object.assign({}, own, { base: 'bythebook' })).formal === 'polished',
  'a ready-made style keeps its own feel',
);
const g = V.guide(
  Object.assign({ never: 'amazing, valued customer', notes: ['Say we are downtown'] }, own),
  'post',
  'Puzzle Shop',
);
ok(
  /soup on the porch/.test(g) && /Never use: amazing; valued customer/.test(g) && /Say we are downtown/.test(g),
  'guide holds the samples, the never list and the rules',
);
const letter = V.guide(own, 'formal', 'Puzzle Shop');
ok(/businesslike/.test(letter) && !/soup/.test(letter), 'a letter to the bank gets the plain guide');
ok(
  /soup/.test(V.guide(Object.assign({ plain: false }, own), 'formal', 'Puzzle Shop')),
  'unless the owner turns that off',
);
const keys = (t, b, k) =>
  V.check(t, b, k)
    .map(x => x[0])
    .join(',');
ok(
  keys("We're thrilled to announce our curated selection.", { base: 'neighbor' }, 'post') === 'ai',
  'flags AI-sounding phrases',
);
ok(
  keys("It's not just a shop, it's a feeling.", { base: 'neighbor' }, 'post') === 'ai',
  'flags "it\'s not just X, it\'s Y"',
);
ok(
  keys('An amazing day \u2014 truly.', { base: 'neighbor', never: 'amazing' }, 'post') === 'never,dash',
  'flags never-words and long dashes',
);
ok(
  keys("We're open until 8 Thursday. Come on in.", { base: 'neighbor' }, 'post') === '',
  'plain good writing gets no flags',
);
ok(
  V.STYLES.every(s => s.id === 'own' || !keys(s.ex, { base: s.id }, 'post')),
  'every ready-made example passes its own check',
);
const say = b =>
  V.arrivedText(b, { greet: 'Hi Margaret', store: 'Shop', what: 'Dune ($& deluxe)', middle: 'The balance is $12.00.' });
ok(
  V.STYLES.every(
    s =>
      V.goodTemplate(s.arrived) &&
      say({ base: s.id }).includes('Dune ($& deluxe)') &&
      say({ base: s.id }).includes('The balance is $12.00.'),
  ),
  'every style keeps the title and the money sentence',
);
ok(say({ base: 'neighbor', arrived: 'broken' }).includes('Dune'), 'an opening line without {what} is never used');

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
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
    hasTouch: true,
  });
  await ctx.route('https://shop.test/**', r => {
    let p = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && window.SSApp.allLoaded && window.SSApp.allLoaded() && document.querySelector('main .view'),
  );
  const view = async (tier, hash) => {
    await page.evaluate(
      o => {
        const A = window.SSApp;
        A.state().tier = o.tier;
        A.save(true);
        if (location.hash === o.hash) A.route();
        else location.hash = o.hash;
      },
      { tier, hash },
    );
    await page.waitForTimeout(350);
  };
  const text = () => page.locator('main').innerText();
  const shot = async (name, where) =>
    OUT && (await (where ? page.locator(where) : page).screenshot({ path: path.join(OUT, name + '.png') }));
  const arrived = () =>
    page.evaluate(() =>
      window.SSApp.brandVoice.arrived({ greet: 'Hi Margaret', what: 'Dune', middle: 'Paid.' }, 'BEFORE'),
    );

  // B. the demo app
  ok((await arrived()) === 'BEFORE', 'until a voice is picked, messages read as before');
  await view('owner', '#/brandvoice');
  ok(
    (await page.locator('.bv-styles .qstype').count()) === 7 && !(await page.locator('#bv-tune').count()),
    'seven choices, and nothing else until one is picked',
  );
  await shot('1-pick');
  await page.click('[data-style=drywit]');
  ok(/sitting at the counter/.test(await arrived()), 'dry wit: the arrival text follows');
  await page.click('[data-style=own]');
  for (const t of MINE) {
    await page.fill('#bv-samples textarea', t);
    await page.click('#bv-samples button:has-text("Add it")');
  }
  ok(
    /You say "I" more than "we"/.test(await page.locator('#bv-readout').innerText()),
    'it tells the owner how they write',
  );
  ok((await page.getAttribute('[data-dial="who:I"]', 'aria-pressed')) === 'true', 'the dials moved to match');
  await shot('2-teach', '#bv-samples');
  await page.fill('[data-bv=never]', 'amazing');
  await page.click('[data-dial="humor:plenty"]');
  await page.fill('[data-bv=arrived]', 'no title here');
  await page.locator('[data-bv=bye]').fill('Bring your bowl.');
  await page.locator('#bv-where h2').click();
  await page.waitForTimeout(100);
  ok(
    /Bring your bowl\.$/.test(await page.locator('#bv-preview').innerText()) &&
      /Your order is in/.test(await page.locator('#bv-preview').innerText()),
    'preview shows the new ending; an opening without {what} is refused',
  );
  const brand = await page.evaluate(() => window.SSApp.state().setup[window.SSApp.state().site].brand);
  ok(
    brand.never === 'amazing' && brand.dials.humor === 'plenty' && !brand.arrived && brand.samples.length === 4,
    'every change saved by itself',
  );
  await shot('3-tune', '#bv-tune');
  await shot('4-where', '#bv-where');
  await view('manager', '#/brandvoice');
  ok(
    !(await page.locator('.bv-styles').count()) && /The voice guide/.test(await text()),
    'a manager can read the voice, not change it',
  );

  await view('staff', '#/post');
  await page.fill('main textarea[name=caption]', 'An amazing day on the front table now.');
  await page.waitForTimeout(100);
  ok(/You said never to use: amazing/.test(await text()), 'Make a post checks the voice while typing');
  await page.click('main button:has-text("Put it in our voice")');
  await page.waitForTimeout(150);
  ok(/Drafting works once you sign in/.test(await text()), 'the demo says why there is no AI draft');
  await page.click('main button:has-text("Keep mine")');
  ok(
    (await page.inputValue('main textarea[name=caption]')) === 'An amazing day on the front table now.',
    '"Keep mine" changes nothing',
  );

  // C. a stand-in for the AI
  await page.evaluate(() => {
    const A = window.SSApp;
    window.sent = [];
    A.demo = false;
    A.sb = {
      functions: {
        invoke: async (fn, { body }) => {
          window.sent.push(Object.assign({ fn }, body));
          return {
            data: {
              text: body.tweak ? 'Open til 8.' : 'I am open until 8 Thursday & 100% ready. There is cocoa.',
              missing: ['Which door?'],
            },
            error: null,
          };
        },
      },
    };
  });
  await view('owner', '#/write');
  await page.fill('main textarea[name=notes]', 'open late thurs til 8, cocoa');
  await page.click('main button:has-text("Write it")');
  await page.waitForSelector('#bv-draft');
  let sent = await page.evaluate(() => window.sent);
  ok(
    sent[0].fn === 'voice-write' &&
      /soup on the porch/.test(sent[0].voice) &&
      sent[0].notes === 'open late thurs til 8, cocoa',
    'the notes and the voice guide go to the writer',
  );
  ok(/Which door\?/.test(await text()), 'missing facts come back as questions');
  ok(
    !(await page.locator('button:has-text("Learn from my changes")').count()),
    "an untouched AI draft can't teach the voice",
  );
  await page.click('main button:has-text("Shorter")');
  await page.waitForTimeout(150);
  sent = await page.evaluate(() => window.sent);
  ok(
    sent[1].tweak === 'Shorter' &&
      /cocoa/.test(sent[1].last) &&
      (await page.inputValue('main textarea[name=draft]')) === 'Open til 8.',
    '"Shorter" rewrites the last draft',
  );
  await page.click('main button:has-text("Always do this")');
  const mine = 'Open til 8 & 100% ready. I made too much cocoa. Come help me drink it.';
  await page.fill('main textarea[name=draft]', mine);
  await shot('5-write');
  await page.click('main button:has-text("Learn from my changes")');
  const learned = await page.evaluate(() => window.SSApp.state().setup[window.SSApp.state().site].brand);
  ok(
    learned.samples.length === 5 && learned.samples[4].t === mine && learned.notes.includes('Shorter'),
    'the person\'s own edit and "always do this" are remembered',
  );
  await page.click('main a:has-text("Add a photo and post it")');
  await page.waitForTimeout(350);
  ok((await page.inputValue('main textarea[name=caption]')) === mine, 'the draft carries over to Make a post');
  await view('owner', '#/write');
  await page.selectOption('main select[name=kind]', 'heart');
  ok(
    /Write this one yourself/.test(await text()) &&
      (await page.locator('button:has-text("Fix my spelling")').count()) === 1,
    'heartfelt notes: write it yourself, spelling only',
  );
  await page.selectOption('main select[name=kind]', 'formal');
  ok(/plain and businesslike/.test(await text()), 'bank letters say they come out plain');
  await page.evaluate(() => (window.SSApp.ai.ready = () => false));
  await page.click('main button:has-text("Write it")');
  await page.waitForTimeout(150);
  ok(
    (await page.evaluate(() => window.sent.length)) === 2 &&
      (await page.locator('button:has-text("Copy for my own AI")').count()) === 1,
    'no AI: nothing is sent, and the guide can be copied',
  );
  await page.evaluate(() => {
    window.SSApp.ai.ready = () => true;
    window.SSApp.sb.functions.invoke = async () => {
      throw new Error('down');
    };
  });
  await page.click('main button:has-text("Write it")');
  await page.waitForTimeout(150);
  ok(
    (await page.locator('main button:has-text("Write it")').isEnabled()) &&
      (await page.inputValue('main textarea[name=notes]')) !== '',
    'a dropped connection keeps the notes and the button',
  );
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!wide, 'fits a phone');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await browser.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
