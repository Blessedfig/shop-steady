// Run: node tests/meetings-test.js [screenshot folder]
// Meeting notes (#/meetings, Christian, Dec 24 2026: "it needs to be optional ... in my manager's seat"):
//   A. the plain sorter finds decisions, to-dos (who, by when) and open questions; the AI function's answer is
//      checked again, and it never takes an HR talk
//   B. in the demo app, with a made-up microphone: off for a new store; typed notes work with listening off; listening
//      needs the owner's switch and a yes from everyone; Pause and leaving the screen stop it; HR talks listen only
//      when the device keeps the sound; owner-only notes stay out of the managers' list; Front desk can't open it
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
TYPES['.webmanifest'] = 'application/json';
TYPES['.webp'] = 'image/webp';
TYPES['.png'] = 'image/png';
TYPES['.svg'] = 'image/svg+xml';

// A stand-in for the browser's speech recognition. window.say('...') is someone talking; window.device sets whether
// the speech can be turned into words on the device.
function fakeMic() {
  window.mics = [];
  window.device = 'unavailable';
  window.SpeechRecognition = class {
    static available() {
      return Promise.resolve(window.device);
    }
    static install() {
      window.device = 'available';
      return Promise.resolve(true);
    }
    constructor() {
      this.on = false;
      window.mics.push(this);
    }
    start() {
      this.on = true;
    }
    abort() {
      this.on = false;
      if (this.onend) this.onend();
    }
  };
  window.say = text => {
    const m = window.mics[window.mics.length - 1];
    m.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
  };
  window.micOn = () => window.mics.some(m => m.on);
}

async function rules() {
  const { sort, dueDate } = require('../app/lib/minutes.js');
  const wed = '2026-12-30';
  const r = sort(
    'we decided to open at 10 on Sundays\nSam will order the bags by Friday\nJo, can you call the bank tomorrow?\n' +
      'who has the ladder?\nthe rep said books go up 5% in March\nto do: fix the back light',
    ['Sam Lee', 'Jo'],
    wed,
  );
  ok(r.decided.length === 1 && /open at 10/.test(r.decided[0]), 'a decision is found');
  ok(
    r.todos[0].who === 'Sam Lee' && r.todos[0].due === '2027-01-01',
    '"Sam will ... by Friday" is Sam\'s, due that Friday',
  );
  ok(
    r.todos[1].who === 'Jo' && r.todos[1].due === '2026-12-31',
    '"Jo, can you ... tomorrow?" is a job for Jo, not a question',
  );
  ok(r.todos[2].t === 'Fix the back light' && r.todos[2].who === '', 'a job with no name waits for one');
  ok(r.open.length === 1 && r.points.length === 1, 'a question stays open; a plain fact is a note');
  ok(
    dueDate('by jan 6', wed) === '2027-01-06' && dueDate('soon', wed) === '',
    'dates roll into next year; no date is no date',
  );
  ok(sort('', [], wed).todos.length === 0, 'nothing said, nothing made up');

  const shape = await import('../supabase/functions/meeting-notes/shape.mjs');
  const c = shape.checkNotes(
    { decided: ['a', '', 7], todos: [{ t: 'x', who: 'Stranger', due: '2026-02-31' }, { t: '' }], open: 'no' },
    ['Sam'],
  );
  ok(c.todos.length === 1 && !c.todos[0].who && !c.todos[0].due, "the AI can't make up a person or a day");
  ok(
    c.decided.length === 2 && c.open.length === 0 && c.points.length === 0,
    'a badly shaped AI answer becomes clean lists',
  );
  ok(
    !shape.ALLOWED_KINDS.includes('hr') && !shape.ALLOWED_KINDS.includes('one'),
    'HR and one-on-one talks never go to the AI',
  );
}

async function screens() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: OUT ? 2 : 1,
    serviceWorkers: 'block',
  });
  await ctx.route('https://shop.test/**', route => {
    let file = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (file.endsWith('/')) file += 'index.html';
    file = path.join(ROOT, file);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'nf' });
    return route.fulfill({
      body: fs.readFileSync(file),
      contentType: TYPES[path.extname(file)] || 'application/octet-stream',
    });
  });
  await ctx.addInitScript(fakeMic);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  const text = () => page.locator('main').innerText();
  const tap = name => page.locator('main').getByRole('button', { name }).first().click();
  const shot = async name => {
    if (!OUT) return;
    await page.waitForTimeout(2600); // let a toast go away
    await page.screenshot({ path: path.join(OUT, 'meetings-' + name + '.png'), fullPage: true });
  };
  const go = async (tier, hash) => {
    await page.evaluate(
      ([t, to]) => {
        const s = SSApp.state();
        s.tier = t;
        SSApp.save(true);
        if (location.hash === to) SSApp.route();
        else location.hash = to;
      },
      [tier, hash],
    );
    await page.waitForTimeout(200);
  };
  const who = async (...names) => {
    for (const n of names) {
      await page.fill('main input[aria-label="Name"]', n);
      await page.locator('main').getByRole('button', { name: 'Add', exact: true }).click();
    }
  };
  const saved = () => page.evaluate(() => (SSApp.state().hr || {}).meetings || []);

  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSMeetings && document.querySelector('main .view'));
  await page.evaluate(() => window.SSRamp && SSRamp.setMode('expert'));

  await go('owner', '#/meetings');
  ok(!(await page.evaluate(() => SSApp.viewOn('meetings'))), 'off for a new store');
  await page.evaluate(() => {
    const s = SSApp.state();
    s.mods[s.site] = Object.assign({}, s.mods[s.site], { meetings: { on: true, tiers: ['manager', 'owner'] } });
    SSApp.save(true);
  });
  await go('staff', '#/meetings');
  ok(!/What kind of talk/.test(await text()), "Front desk can't open it, even when it is on");

  // typed, with listening off
  await go('manager', '#/meetings');
  ok(!/Owner choices/.test(await text()), "a manager can't change the owner's choices");
  await shot('1-front');
  await tap(/Team meeting/);
  ok(
    /listening turned off/.test(await text()) && !/Have it listen/.test(await text()),
    'listening is off until the owner turns it on',
  );
  await who('Sam', 'Jo');
  await tap(/I'll type/);
  await page.fill(
    'main textarea',
    'We decided to open at 10 on Sundays\nSam will order the bags today\nWho has the ladder?',
  );
  await page.reload();
  await page.waitForFunction(() => window.SSMeetings && document.querySelector('main textarea'));
  ok(/order the bags/.test(await page.inputValue('main textarea')), 'a reload in the middle loses nothing');
  await tap(/Done, make the notes/);
  await shot('4-check');
  await tap(/Save the notes/);
  let list = await saved();
  ok(
    list.length === 1 && list[0].todos[0].who === 'Sam' && list[0].how === 'type',
    'the notes are saved with who does what',
  );
  ok(!list[0].words, 'the word-for-word text is not kept unless asked');
  ok(
    !(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('shop-steady-meeting-draft')))),
    'the draft is gone from the device',
  );
  await shot('5-saved');
  await go('manager', '#/home');
  ok(/1 to-do from meetings due/.test(await page.locator('main').textContent()), 'a to-do due today shows on Today');

  // listening
  await go('owner', '#/meetings');
  await page.locator('summary', { hasText: 'Owner choices' }).click();
  await page.getByLabel(/Let it listen/).check();
  await page.waitForTimeout(200);
  await tap(/Supplier, rep/);
  await who('Rep', 'Me');
  await tap(/Have it listen/);
  ok(
    await page.getByRole('button', { name: /Start listening/ }).isDisabled(),
    "it can't start before everyone says yes",
  );
  ok(/may send the sound/.test(await text()), 'it says when the browser may send the sound out');
  await page.getByLabel('Rep', { exact: true }).check();
  ok(await page.getByRole('button', { name: /Start listening/ }).isDisabled(), 'one yes out of two is not enough');
  await shot('2-ask');
  await page.getByLabel('Me', { exact: true }).check();
  await tap(/Start listening/);
  await page.evaluate(() => window.say('Rep will send the price list by Friday'));
  ok(await page.evaluate(() => window.micOn()), 'then it listens');
  ok(
    /Rep will send/.test(await page.inputValue('main textarea')) && /Listening/.test(await text()),
    'words show up, and the screen says it is listening',
  );
  await shot('3-listening');
  await tap(/^Pause$/);
  await page.evaluate(() => window.say('off the record'));
  ok(
    !(await page.evaluate(() => window.micOn())) && !/off the record/.test(await page.inputValue('main textarea')),
    'Pause stops it, and late words are dropped',
  );
  await tap(/Listen again/);
  await page.evaluate(() => (location.hash = '#/home'));
  await page.waitForTimeout(200);
  ok(!(await page.evaluate(() => window.micOn())), 'leaving the screen turns the microphone off');
  await go('owner', '#/meetings');
  await tap(/Someone joined/);
  await who('Pat');
  await tap(/Have it listen/);
  ok(await page.getByRole('button', { name: /Start listening/ }).isDisabled(), 'a late arrival has to say yes too');
  await tap(/Someone would rather not/);
  await tap(/Done, make the notes/);
  await tap(/Save the notes/);
  list = await saved();
  ok(!/not|refus|declin|"yes"/.test(Object.keys(list[0]).join() + list[0].people.join()), 'nothing says who said no');
  ok(list[0].how === 'listen' && list[0].yesAt, 'the note still says it listened for part of the talk');

  // HR talks
  await go('owner', '#/meetings');
  await tap(/HR: complaint/);
  ok(/off for HR/.test(await text()), 'HR talks have their own switch');
  await tap(/^Cancel$/);
  await page.locator('summary', { hasText: 'Owner choices' }).click();
  await page.getByLabel(/Also in HR/).check();
  await page.waitForTimeout(200);
  await tap(/HR: complaint/);
  ok(
    !/Have it listen/.test(await text()) && /sound has to stay on this device/.test(await text()),
    "HR talks don't listen where the sound could leave the device",
  );
  await who('Me');
  await page.getByLabel(/Only I can read this/).check();
  await tap(/I'll type/);
  await page.fill('main textarea', 'Talked about the late opens on Dec 20');
  await tap(/Done, make the notes/);
  ok(!/app's AI/.test(await text()), 'no AI button on an HR talk');
  await tap(/Save the notes/);
  ok((await saved()).length === 2, "an owner-only note is not in the managers' list");
  await go('manager', '#/meetings');
  ok(!/HR: complaint/.test(await page.locator('main .list').innerText()), "and a manager doesn't see it");

  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close();
}

rules()
  .then(() => {
    try {
      require.resolve('playwright');
    } catch (e) {
      console.log('SKIP the screens: no playwright');
      return null;
    }
    return screens();
  })
  .catch(e => {
    console.error(e);
    fails++;
  })
  .then(done);
