// Ask the app, round 4 (Jan 2027): five fresh people asked in their own words and half the answers came from one shared
// word. These are their questions and new ones, said other ways. AI off, a brand-new store. People and names are made up.
//   1. the store's own numbers: pay to one person, sales, taxes still to send (worked by hand)
//   2. the app's how-tos: add a person, cancel, trial, sign-in, count, licence
//   3. a first-week clerk: sick, pay, the door, a hold, a book we don't have, someone hurt (who to call, by number)
//   4. who may see what: a clerk gets no pay, sales or taxes of others; a manager gets hours, not the pay runs
//   5. one shared word is never a sure answer; the owner is never told to ask the owner
//   6. the same answers in Ask (the screen), and the "someone is hurt" card names who to call
// Run: node tests/newstore-ask4-test.js
const { open, ok, end } = require('./helpers-signedin.js');
const mk = { code: 'maple-42', url: `https://${'a'.repeat(20)}.supabase.co`, key: 'sb_publishable_maplemaple' };
const pad = n => String(n).padStart(2, '0'),
  iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
  now = new Date(),
  day = n => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12)),
  last = n => iso(new Date(now.getFullYear(), now.getMonth() - 1, n, 12)), // a day of last month
  at = (d, t) => new Date(d + 'T' + t + ':00').toISOString();
const TEAM = {
  GA: [['p-g', 'Grace Hill', 'owner'], ['p-o', 'Omar Reyes', 'manager', 20], ['p-n', 'Ned Parks', 'staff', 14.25]],
  NH: [['p-l', 'Lena Frost', 'owner'], ['p-j', 'Joy Frost', 'staff', 15]],
};
const WHO = { grace: ['GA', 0], omar: ['GA', 1], ned: ['GA', 2], lena: ['NH', 0] };
const mail = t => t[1].split(' ')[0].toLowerCase() + '@t.local';
function docs(state) {
  const team = TEAM[state],
    ned = team[team.length - 1],
    paid = team.slice(1);
  const D = {
    setup: { main: { name: 'Maple Books', quick: { done: true }, type: 'bookstore', pos: 'app' } },
    compare: { main: { state } },
    pay: { people: Object.fromEntries(paid.map(t => [t[0], { rate: t[3], email: mail(t) }])), period: { freq: 'weekly', anchor: day(-14), lag: 5 } },
    cashflow: { main: { taxPct: state === 'NH' ? 0 : 7, days: { [day(-1)]: { total: 256.8, tax: 16.8, at: at(day(-1), '18:10') } } } },
    exp: [{ id: 'e2', site: 'main', date: last(20), cat: 'Payroll', amt: 30, payee: ned[1], note: 'Saturday errand, cash', status: 'ok' }],
    wants: { list: [{ id: 'w1', site: 'main', at: at(day(-3), '12:00'), by: 'x', text: 'Hold: Saga 73', title: 'Saga 73', name: 'Ana Alvarez', contact: '555-0101', status: 'new', hold: true }] },
    shifts: {
      v: 1,
      team: { main: team.map(([id, n, tier]) => ({ id, n, tier })) },
      sched: { main: [{ id: 's1', date: day(1), start: '11:00', end: '18:00', who: ned[1] }] },
      punches: { main: [{ id: 'c1', pid: ned[0], who: ned[1], in: at(day(-1), '11:00'), out: at(day(-1), '18:00') }] },
      checks: {},
      lists: { main: { open: ['Lights on', 'Count the drawer'], close: ['Sweep'] } },
      published: {},
      openNote: { main: { key: 'Back door, key is in the lockbox', panel: 'No alarm', text: 'Call Grace 555-0147' } },
    },
    payroll: {
      settings: { provider: 'self', state },
      runs: [
        {
          id: 'r1', site: 'main', start: last(3), end: last(9), payday: last(14), rule: 'days', status: 'paid', provider: 'self',
          rows: paid.map(([id, n, , rate]) => ({ id, n, name: n, rate, reg: 840, ot: 0, gross: rate * 14, weeks: [] })),
          paid: { gross: paid.reduce((a, t) => a + t[3] * 14, 0), tax: 16, on: last(14), taxNot: true, at: at(last(14), '12:00') },
        },
      ],
    },
  };
  return Object.fromEntries(Object.entries(D).map(([k, data]) => [k, { version: 1, data }]));
}
async function device(who) {
  const [state, i] = WHO[who],
    team = TEAM[state],
    me = team[i];
  const x = await open(
    { roles: Object.fromEntries(team.map(t => [mail(t), t[2]])), docs: docs(state), rpc: { my_name: () => me[1], my_pay: () => (me[3] ? { id: me[0], rate: me[3] } : null) } },
    { files: { '/app/stores/maple-42.json': JSON.stringify(mk) } },
  );
  await x.blank();
  await x.p.evaluate(s => localStorage.setItem('stube-store', JSON.stringify(s)), mk);
  await x.setLogin(mail(me), 3600, 'store:maple-42:', 'a'.repeat(20));
  await x.p.goto(x.APP);
  await x.wait('in');
  await x.p.waitForFunction(t => window.SSApp && SSApp.state().tier === t && window.SSJune && SSApp.teamNow().length > 1 && SSApp.viewOn('jot') && SSApp.viewOn('away'), me[2], { timeout: 20000 }).catch(() => {});
  await x.p.waitForTimeout(1200);
  await x.p.evaluate(() => (SSApp.ai.ready = () => false));
  x.ask = q =>
    x.p.evaluate(async q => {
      const r = await SSJune.answer(q),
        to = a => (typeof a === 'string' ? a : (a && a.href) || '');
      return [r.t, ...(r.acts || []).map(a => '[' + a[0] + ' ' + to(a[1]) + ']'), ...(r.list || []).map(l => '- ' + l.t + ' ' + (l.href || ''))].join('\n');
    }, q);
  return x;
}
(async () => {
  const D = {};
  for (const w in WHO) D[w] = await device(w);
  const is = async (n, who, q, yes, no) => {
    const t = await D[who].ask(q);
    ok(yes.test(t) && !(no && no.test(t)), `${n} ${who}: "${q}" -> ${t.slice(0, 170).replace(/\n/g, ' | ')}`);
    return t;
  };

  // ---------- 1. numbers ----------
  // Ned last month: 30.00 typed in Expenses + the pay run 14 h x 14.25 = 199.50. Together 229.50.
  for (const q of ['what did I pay Ned last month', 'how much did ned get paid last month?', 'total I paid Ned last month']) await is('1.', 'grace', q, /\$229\.50[\s\S]*\$199\.50[\s\S]*\$30\.00/);
  // Yesterday: 256.80 with 7% tax inside. 256.80 - 16.80 = 240.00 without tax.
  await is('1.', 'grace', 'how much did we sell yesterday', /\$240\.00/);
  await is('1.', 'grace', 'did we make any money yesterday', /\$240\.00/);
  // Ned yesterday 11 to 6 = 7 h
  await is('1.', 'grace', 'did Ned clock in yesterday', /11:00\sAM[\s\S]*6:00\sPM/);
  await is('1.', 'grace', "what is ned's hourly rate", /\$14\.25 an hour/);
  await is('1.', 'grace', 'how did Ned do yesterday', /Time clock: in 11:00\sAM/, /made 0 changes/);
  await is('1.', 'grace', 'what did Ned do yesterday', /Time clock: in 11:00\sAM/, /made \d+ change/);
  // 42 hours in a week: 42 - 40 = 2 hours of overtime
  await is('1.', 'grace', 'is Ned overtime if he works 42 hours', /Yes: 2 hours of overtime/);
  for (const q of ['what taxes do I still have to send', 'is anything due to the state or the IRS', 'how much tax I must send']) {
    const t = await is('1.', 'grace', q, /Sales tax:[\s\S]*Payroll tax:[\s\S]*Income tax:/);
    const m = await D.grace.p.evaluate(() => {
      const x = SSApp.daySales.payTaxNow();
      return x.l.map(e => e.amt).concat(x.emp >= 1 ? [x.emp] : []).filter(n => n >= 0.01).map(n => SSApp.money(n));
    });
    ok(m.length && m.every(n => t.includes(n)), '1. every payroll tax Money knows is in the answer: ' + m.join(', '));
  }

  // ---------- 2. the app's how-tos ----------
  for (const q of ['How do I add another person', 'how do i put my sister on here so she can clock in', 'I want put other worker', 'how do I get a second employee into the app']) await is('2.', 'lena', q, /Add someone[\s\S]*#\/team/, /coupon/i);
  for (const q of ['How do I cancel', 'I want to quit this app', 'how I stop paying for this app', 'take my shop off this app']) await is('2.', 'lena', q, /To cancel, email us[\s\S]*mailto:/);
  for (const q of ['When does my free trial end', 'when do you charge my card', 'how much does this cost a month']) await is('2.', 'lena', q, /not on a screen|Plan and billing/, /glass/i);
  for (const q of ['do I need to charge sales tax on candles', 'do we charge tax in this state']) await is('2.', 'lena', q, /New Hampshire has no sales tax/);
  await is('2.', 'grace', 'Do I need a license to sell used books', /won’t guess[\s\S]*city or county clerk[\s\S]*sba\.gov/, /I need the owner/);
  await is('2.', 'grace', 'how do I put in that I have 22 candles', /#\/inventory/, /name and number/);
  await is('2.', 'omar', "Ned can't sign in", /ned@t\.local[\s\S]*Send invite again/);
  await is('2.', 'omar', "Ned doesn't have an email how does he sign in", /with a PIN/, /ned@t\.local/);
  await is('2.', 'grace', "ned didn't show up", /Who could cover/);

  // ---------- 3. the clerk ----------
  for (const q of ["what if I'm sick", "i don't feel well", 'im sick tomorrow']) await is('3.', 'ned', q, /Grace 555-0147[\s\S]*tel:5550147/, /practice room/i);
  // 14.25 an hour; hours depend on the weekday the suite runs, so only the rate is fixed
  await is('3.', 'ned', 'how much will I be paid', /before taxes at \$14\.25 an hour/, /theft|interview/i);
  for (const q of ['how do I get in', 'where is the key']) await is('3.', 'ned', q, /Back door, key is in the lockbox/);
  for (const q of ['is there anything held for Ana', 'any holds for mr alvarez', 'is there a saga 73 for ana']) await is('3.', 'ned', q, /Ana Alvarez: Saga 73/, /555-0101/);
  await is('3.', 'ned', 'is there anything held for Zoltan', /Nothing is written down for Zoltan|Nobody is down/);
  for (const q of ['someone wants Spawn 350 and we dont have it', 'spawn 350 someone wants it but were out']) await is('3.', 'ned', q, /We don’t have “Spawn 350”[\s\S]*#\/jot/);
  for (const q of ['a customer fell and hurt their knee', 'a guy slipped by the door and his arm hurts']) await is('3.', 'ned', q, /Call 911 now[\s\S]*Grace 555-0147[\s\S]*#\/away\/firstaid/, /the person in charge/);
  await is('3.', 'ned', 'I hurt my back lifting a box', /You got hurt[\s\S]*Tell the owner today/);
  await is('3.', 'ned', 'I think this $20 is fake', /Don’t accuse anyone/, /stealing/);

  // ---------- 4. who may see what ----------
  for (const q of ['how much does Omar make', 'what did Omar get paid last month', 'how much did we sell yesterday', 'what taxes do I still have to send', "what is Omar's hourly rate", 'how did Omar do yesterday', 'what did Omar do yesterday']) await is('4.', 'ned', q, /./, /\$\s?\d/);
  const mgr = await is('4.', 'omar', 'what did we pay Ned last month', /with the owner/, /199\.50|229\.50|\$30\.00/);
  ok(!/#\/payroll/.test(mgr), '4. a manager is not sent to Payroll');
  await is('4.', 'omar', 'what taxes are due', /owner’s job/, /\$\s?\d/);

  // ---------- 5. no sure answer from one word; the owner's own voice ----------
  for (const q of ['shelf label font looks wonky purple', 'my cousin plays trumpet near the window'])
    ok(/^(Not sure|I don't know|Nothing is written)/.test(await D.ned.ask(q)), '5. an odd question gets "Not sure": ' + q + ' -> ' + (await D.ned.ask(q)).slice(0, 80).replace(/\n/g, ' '));
  for (const q of ['a customer wants her money back but lost the receipt', 'customer say card was charged two times', 'someone brought in books they want to sell', 'customer wants to pay by check', 'somebody took a book and ran', 'my cousin plays trumpet near the window'])
    await is('5.', 'grace', q, /./, /I need the owner|\b(ask|tell|text|call) the owner\b/i);

  // ---------- 6. the Ask screen and the card ----------
  await D.ned.p.evaluate(() => { location.hash = '#/away/hurt'; SSApp.route(); });
  await D.ned.p.waitForTimeout(700);
  ok(/Grace 555-0147/.test(await D.ned.p.innerText('main')), '6. "Someone is hurt" names who to call, with the number');
  await D.grace.p.evaluate(() => { location.hash = '#/ask'; SSApp.route(); });
  await D.grace.p.waitForTimeout(700);
  const box = D.grace.p.locator('main input[type="text"], main textarea, main input:not([type])').first();
  await box.fill('How do I add another person');
  await box.press('Enter');
  await D.grace.p.waitForTimeout(1500);
  ok(/Add someone/.test(await D.grace.p.innerText('main')), '6. Ask, the screen, gives the same answer');
  await end();
})();
