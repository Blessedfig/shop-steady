// Ask the app, with AI off, in a brand-new store (Jan 2027): the right answer, or an honest "Not sure", never a confident
// wrong one. People and names are made up. Run: node tests/newstore-ask3-test.js [all]   (all: prints every miss)
//   1. 120+ real questions from owners, a manager and a first-week clerk (tests/fixtures/ask-questions.js)
//   2. change sums in many shapes, worked by hand
//   3. water: the card, the search box, and where the shutoff is
//   4. pay and days off, from what each person may see
//   5. "Email us": one address, from config.js; not in the home store
//   6. the how-to quick check never calls the wrong place right; Roscoe says he is made up
const { open, ok, end } = require('./helpers-signedin.js');
const QUESTIONS = require('./fixtures/ask-questions.js');
const LOUD = process.argv[2] === 'all';
const mk = { code: 'maple-42', url: `https://${'a'.repeat(20)}.supabase.co`, key: 'sb_publishable_maplemaple' };
const WHO = { o: ['olive@t.local', 'p-o', 'Olive Reed', 'owner', 0], m: ['mara@t.local', 'p-m', 'Mara Diaz', 'manager', 18], s: ['nia@t.local', 'p-n', 'Nia Cole', 'staff', 13] };
const byMail = Object.fromEntries(Object.values(WHO).map(x => [x[0], x]));
const docs = () => ({
  setup: { version: 1, data: { main: { name: 'Maple Books', quick: { done: true }, type: 'bookstore' } } },
  compare: { version: 1, data: { main: { state: 'OH' } } },
  pay: { version: 1, data: { people: { 'p-n': { rate: 13, email: 'nia@t.local' }, 'p-m': { rate: 18, email: 'mara@t.local' } }, period: { freq: 'weekly', anchor: '2026-12-27', lag: 5 } } },
  shifts: {
    version: 1,
    data: {
      v: 1,
      team: { main: Object.values(WHO).map(([, id, n, tier]) => ({ id, n, tier })) },
      sched: { main: [] },
      punches: { main: [] },
      checks: {},
      lists: { main: { open: ['Lights on'], close: ['Sweep'] } },
      published: {},
      openNote: { main: { water: 'Basement, by the meter, red handle' } },
    },
  },
});
async function device(who, home) {
  const email = WHO[who][0];
  const x = await open(
    {
      roles: Object.fromEntries(Object.values(WHO).map(([e, , , tier]) => [e, tier])),
      docs: docs(),
      rpc: { my_name: (a, me) => byMail[me.email][2], my_pay: (a, me) => (byMail[me.email][4] ? { id: byMail[me.email][1], rate: byMail[me.email][4] } : null) },
    },
    { files: { '/app/stores/maple-42.json': JSON.stringify(mk) } },
  );
  if (home) await x.start(email);
  else {
    await x.blank();
    await x.p.evaluate(s => localStorage.setItem('stube-store', JSON.stringify(s)), mk);
    await x.setLogin(email, 3600, 'store:maple-42:', 'a'.repeat(20));
    await x.p.goto(x.APP);
    await x.wait('in');
    await x.p.waitForTimeout(900);
  }
  await x.p.evaluate(() => {
    const s = SSApp.state(),
      at = new Date().toISOString();
    SSApp.ai.ready = () => false;
    s.wants = s.wants || {};
    s.wants.list = (s.wants.list || []).concat(
      { id: 'w1', site: s.site, at, by: 'Olive Reed', text: 'Hold: Absolute Batman 14', name: 'Dana Whitlock', contact: '555-0101', status: 'new', hold: true },
      { id: 'w2', site: s.site, at, by: 'Olive Reed', text: 'Saga vol 12', name: 'Ray Okafor', contact: '555-0102', status: 'new', hold: true },
    );
  });
  x.ask = q =>
    x.p.evaluate(async q => {
      const r = await SSJune.answer(q),
        to = a => (typeof a === 'string' ? a : (a && a.href) || '');
      return { t: String(r.t || ''), all: [r.t, ...(r.acts || []).map(a => a[0] + ' ' + to(a[1])), ...(r.list || []).map(l => l.t + ' ' + (l.href || ''))].join('\n') };
    }, q);
  x.go = async h => {
    await x.p.evaluate(h => {
      location.hash = h;
      SSApp.route();
    }, h);
    await x.p.waitForTimeout(500);
    return x.p.innerText('main');
  };
  return x;
}
const UNSURE = /^(Not sure|I don't know|Nothing is written)/;

(async () => {
  const dev = {};
  for (const w of ['o', 'm', 's']) dev[w] = await device(w);

  // ---------- 1. the questions ----------
  const n = { right: 0, unsure: 0, wrong: 0 },
    miss = [];
  for (const q of QUESTIONS) {
    const r = await dev[q.who].ask(q.ask),
      good = q.right.test(r.all) && !(q.wrong && q.wrong.test(r.t)),
      k = good ? 'right' : UNSURE.test(r.t) ? 'unsure' : 'wrong';
    n[k]++;
    if (!good) miss.push(k + ' | ' + q.who + ' | ' + q.ask + ' -> ' + r.all.replace(/\s+/g, ' ').slice(0, 160));
  }
  console.log('Questions: ' + QUESTIONS.length + ' · right ' + n.right + ' · honest "Not sure" ' + n.unsure + ' · wrong ' + n.wrong);
  if (LOUD || n.wrong) miss.forEach(x => console.log('   ' + x));
  ok(QUESTIONS.length >= 120 && n.right / QUESTIONS.length >= 0.95, '1. at least 95 in 100 questions get a right answer (before: 49 of 125)');
  ok(n.wrong <= 1, '1. a wrong answer said with confidence: 1 at most (before: 48)');

  // ---------- 2. change, each worked by hand ----------
  const s = dev.s,
    sums = [
      ['customer owes 41.13 and gave me a 50 and a penny', 8.88], // 50.01 - 41.13
      ['they owe $41.13, handed me a fifty and a penny', 8.88],
      ['41.13, gave me 50.01', 8.88],
      ['total is 18.25 they gave me two twenties', 21.75], // 40 - 18.25
      ['she gave me two twenties for 18.25', 21.75],
      ['2 20s for 18.25 whats the change', 21.75],
      ['its $7.42 and she handed me a ten and 2 quarters', 3.08], // 10.50 - 7.42
      ['how much change from a 20 for 12.60', 7.4], // 20 - 12.60
      ['change for 12.60 from a twenty', 7.4],
      ['he paid with a 20 and the total was 12.60', 7.4],
      ['customer pays $50 cash for an $18.25 book', 31.75], // 50 - 18.25
      ['50 for 18.25 give change', 31.75],
      ['the book is 9.99 and he gave me a ten', 0.01],
      ['owes 15.03 gave me a 20 and 3 pennies', 5], // 20.03 - 15.03
      ['owes 15.25 gave me a twenty and a quarter', 5], // 20.25 - 15.25
      ['total 22.10, gave me a twenty, a five and a dime', 3], // 25.10 - 22.10
      ['bill is 6.35 gave me a 10 and a dollar and 35 cents', 5], // 11.35 - 6.35
      ['she owes 23.50 and gave me a twenty and a five', 1.5], // 25 - 23.50
      ['three ones and a five for a 7.15 comic what change', 0.85], // 8 - 7.15
      ['2 books come to 31.90 he handed me two twenties', 8.1], // 40 - 31.90
      ['owes 99.01 gave me a hundred and a penny', 1], // 100.01 - 99.01
      ['customer gave me $100 for a 64.20 order', 35.8], // 100 - 64.20
      ['twelve sixty total and they paid with a twenty', 7.4],
      ['exact change 5.25, gave me a five and a quarter', 0],
    ],
    off = [];
  for (const [q, want] of sums) {
    const r = await s.ask(q),
      got = (r.t.match(/^Change: \$([\d.]+)/) || [])[1];
    if (+got !== want) off.push(q + ' -> ' + r.t.slice(0, 60).replace(/\n/g, ' ') + ' (right: ' + want + ')');
  }
  ok(!off.length, '2. ' + sums.length + ' ways to ask for change' + (off.length ? ': ' + off.join(' | ') : ''));
  const r0 = await s.ask('total is 20.50 and she gave me a twenty'); // 20.50 - 20
  ok(/^Not enough yet: they are \$0\.50 short/.test(r0.t), '2. too little handed over is said, not turned round: ' + r0.t.slice(0, 60));
  for (const q of ['customer paid $40, wants a $10 refund', 'can I give $5 off a $30 book in cash', 'my drawer is short 5 dollars', 'i worked 20 hours at 13 what do i get paid'])
    ok(!/^(Change:|Not enough)/.test((await s.ask(q)).t), '2. not a change sum: ' + q);

  // ---------- 3. water ----------
  let r = await s.ask('the bathroom is flooding');
  ok(/Basement, by the meter, red handle/.test(r.t) && /Keep people away/.test(r.t) && /main shutoff/.test(r.t) && /[Tt]ext the owner/.test(r.t) && /photos/.test(r.t), '3. flooding: where the shutoff is, keep people out, the valve, the owner, photos');
  r = await s.ask('can i use the restroom');
  ok(/restroom is staff only/.test(r.t), '3. asking to use the restroom still gets the restroom rule');
  await s.go('#/away');
  await s.p.fill('main input[type=search], main .card input, main label.f input', 'flood').catch(() => {});
  await s.p.evaluate(() => {
    const i = [...document.querySelectorAll('main input')].find(x => /going on/.test((x.closest('label') || {}).textContent || ''));
    i.value = 'flood';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  ok(await s.p.locator('button[data-sit="water"]').isVisible(), '3. searching "flood" on Need a decision? shows the water card');
  let t = await s.go('#/away/water');
  ok(/Where the water shuts off:\s+Basement, by the meter/.test(t) && /Call or text the owner now/.test(t), '3. the card says where the water shuts off');
  for (const [q, no] of [
    ['a customer spilled water on a book', /🚰/],
    ['do you have a book about the great flood', /🚰/],
    ['how do i break in new shoes', /911/],
    ['is break-in covered by insurance', /^🚨/],
    ['when is the fire drill', /^🚨/],
    ['customer fell in love with the store', /911/],
    ['sales fell last month', /911/],
  ])
    ok(!no.test((await s.ask(q)).t), '3. no false alarm: ' + q);

  // ---------- 4. pay ----------
  r = await s.ask('when do I get paid');
  ok(/You make \$13\.00 an hour/.test(r.t) && !/pay day is /.test(r.t) && /ask the owner or a manager/.test(r.t), '4. a clerk: their own rate; the pay day is asked for, because their phone never gets the pay schedule');
  r = await dev.m.ask('when do I get paid');
  const next = await dev.m.p.evaluate(() => {
    const PP = SSApp.payPeriods,
      now = SSApp.isoDay(new Date());
    for (let d = SSApp.addDays(now, -14); ; d = SSApp.addDays(PP.periodOf(d).end, 1)) if (PP.payday(PP.periodOf(d)) >= now) return SSApp.fmtDate(PP.payday(PP.periodOf(d)));
  });
  ok(r.t.includes('The next pay day is ' + next) && /\$18\.00 an hour/.test(r.t) && !/13\.00/.test(r.t), '4. a manager: the next pay day and their own rate only: ' + r.t.split('\n')[1]);

  // ---------- 5. a person to reach ----------
  const o = dev.o,
    mail = await o.p.evaluate(() => window.APP_HELP.email);
  const site = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  ok(mail && site.includes('mailto:' + mail), '5. the address in config.js is the one on the website');
  for (const h of ['#/settings', '#/ask']) {
    await o.go(h);
    const a = o.p.locator('main .helpmail a[href^="mailto:"]');
    ok((await a.count()) === 1 && (await a.getAttribute('href')).startsWith('mailto:' + mail + '?') && /maple-42/.test(await a.getAttribute('href')) && (await o.p.innerText('main .helpmail')).includes(mail), '5. Email us, and the address as text, on ' + h);
  }
  await o.go('#/inventory');
  await o.p.click('.confusedbtn');
  t = await o.p.innerText('.confusedcard');
  ok(/stays in your store/.test(t) && t.includes(mail), '5. "Tell us" says the note stays here, and who answers: ' + t.slice(0, 80).replace(/\n/g, ' '));
  r = await o.ask('customer wants to talk to a real person');
  ok(!r.all.includes(mail), '5. a customer who wants a person is not sent to the app makers');
  const H = await device('o', true);
  r = await H.ask('customer support phone number');
  ok(!r.all.includes(mail) && !/\bdog\b/.test(r.t), '5. the home store: no address, and no dogs');
  await H.go('#/settings');
  ok(!(await H.p.locator('.helpmail').count()), '5. the home store: Settings as before');

  // ---------- 6. the quick check, and Roscoe ----------
  const qz = await o.p.evaluate(() => {
    const steps = ['Unlock the front door and go to the panel behind the coat rack', 'Type the code and press off', 'Call the alarm company if it beeps'],
      it = (w, st) => SSKnow.quiz({ id: 'k1', steps: st || steps, where: w }).filter(q => /^Where/.test(q[0])).map(q => q[1][q[2]]);
    const z = SSKnow.places()[0];
    return { zone: z.name, guess: it({ zone: z.id, text: '' }), said: it({ zone: z.id, text: 'Behind the coat rack' }), plain: it({ zone: z.id, text: '' }, ['Turn the sign', 'Turn on the lights', 'Open the blinds']) };
  });
  ok(!qz.guess.length, '6. steps say "behind the coat rack": the check does not call ' + qz.zone + ' right');
  ok(qz.said.join() === 'Behind the coat rack', '6. with the place written, that is the right answer: ' + qz.said);
  ok(qz.plain.join() === qz.zone, '6. no other spot named: the place, as before');
  r = await o.ask('Ask Roscoe');
  ok(/made-up character/.test(r.t) && /not legal advice/.test(r.t), '6. Roscoe says he is made up and this is not legal advice');
  await o.go('#/lesson/structure');
  t = await o.p.evaluate(() => document.querySelector('main .bas-mentors').textContent); // it sits under the "more" fold
  ok(/Roscoe Pell[^\n]*made-up character, not legal advice/.test(t), '6. and in the lesson where he speaks');

  const errs = [...Object.values(dev), H].flatMap(x => x.errs);
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  for (const x of [...Object.values(dev), H]) await x.b.close();
  end();
})();
