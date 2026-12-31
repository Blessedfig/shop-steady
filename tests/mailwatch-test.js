// Run: node tests/mailwatch-test.js. Email watch in the real app: each reader takes emails from its own sender only, and
// a cancellation, a past-due notice or a far bigger bill waits for "Use this" (app/mailwatch.js, app/bills.js).
const { open, ok, end } = require('./helpers-signedin');
const at = n => new Date(Date.now() - n * 6e4).toISOString();
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const nice = s =>
  new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const pastDue = 'U.S. Bank card notice. Past due: $480.00 Days past due: 12';
const statement = (bal, min) =>
  `Prime Business Mastercard from U.S. Bank. New balance: $${bal} Minimum payment due: $${min} Payment due date: ${nice(day(20))}`;
const booking = 'Airbnb CONFIRMATION CODE HMTEST1234 canceled';
let n = 0;
const mail = (sender, subject, body) => ({
  id: 'm' + ++n,
  mailbox: 'zoho',
  sender,
  subject,
  body,
  received_at: at(1000 - n),
  read_at: null,
  result: null,
});
const card = {
  id: 'a1',
  preset: 'usbank-amazon',
  name: 'Test card',
  kind: 'card',
  every: 'month',
  min: 40,
  balance: 900,
  due: day(20),
  history: [],
};
const stay = { id: 's1', code: 'HMTEST1234', kind: 'stay', guest: 'Pat Example', checkIn: day(5), checkOut: day(7) };

(async () => {
  let box = [];
  const find = id => box.find(m => m.id === id && !m.read_at);
  const db = {
    roles: { 'olive@t.local': 'owner' },
    docs: {
      shifts: {
        version: 1,
        data: {
          v: 1,
          team: { main: [] },
          sched: { main: [] },
          punches: { main: [] },
          checks: {},
          lists: {},
          opts: { main: {} },
        },
      },
      cashflow: { version: 1, data: { main: { accounts: [card], bills: [], billNotes: [] } } },
      stays: { version: 1, data: { main: { inc: [stay], map: {} } } },
    },
    rpc: {
      order_mail_read: a => {
        const hit = a.p.filter(x => find(x.id));
        hit.forEach(x => Object.assign(find(x.id), { read_at: at(0), result: x.result }));
        return hit.length;
      },
    },
  };
  const x = await open(db),
    { p, ctx } = x;
  await ctx.route(/\/rest\/v1\/order_mail/, r => {
    const u = new URL(r.request().url()),
      cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors, body: '' });
    let list = [...box].sort((a, b) => (a.received_at < b.received_at ? -1 : 1));
    if (u.searchParams.get('read_at') === 'is.null') list = list.filter(m => !m.read_at);
    const o = +u.searchParams.get('offset') || 0;
    list = list.slice(o, o + (+u.searchParams.get('limit') || 1000));
    r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(list) });
  });
  await x.start('olive@t.local');
  const pull = list => {
    box = list;
    return p.evaluate(async () => {
      await SSMailWatch.pull();
      return SSMailWatch.asks.length;
    });
  };
  const now = () =>
    p.evaluate(() => {
      const s = SSApp.state(),
        c = s.cashflow.main;
      return {
        card: c.accounts.find(a => a.preset === 'usbank-amazon'),
        n: c.accounts.length,
        stay: s.stays.main.inc[0].cancelled || '',
      };
    });

  // ---------- its own sender only ----------
  const look = (body, from, subject) =>
    p.evaluate(
      ([b, f, s]) => {
        const r = SSMailWatch.readEmail(b, { at: new Date().toISOString(), from: f, subject: s });
        return [r.notices.length, r.bills.length, r.stays.length, r.code].join();
      },
      [body, from, subject],
    );
  const amazon = 'Amazon.com\nThanks for your order\nOrder # 111-2222222-3333333\n* Test Book\nQuantity: 1\n';
  ok(
    (await look(pastDue, 'U.S. Bank <alerts@notify.usbank.com>')) === '0,1,0,',
    'a bank notice from the bank, also from a longer address of theirs, is read',
  );
  const others = ['usbank.com <x@other.test>', 'a@usbank.com.other.test', 'a@faire.com', ''];
  const got = [];
  for (const f of others) got.push(await look(pastDue, f));
  ok(
    got.every(g => g === '0,0,0,'),
    'the same words from anyone else are not',
  );
  ok(
    (await look(amazon, 'auto-confirm@amazon.com')) === '1,0,0,' && (await look(amazon, 'x@ebay.com')) === '0,0,0,',
    'an order email: only from that shop',
  );
  ok(
    (await look(booking, 'automated@airbnb.com', 'Reservation canceled')) === '0,0,1,' &&
      (await look(booking, 'x@other.test', 'Reservation canceled')) === '0,0,0,',
    'a booking: only from the booking site',
  );
  const code = 'Gmail forwarding. Confirmation code: 381947620';
  ok(
    (await look(code, 'forwarding-noreply@google.com')) === '0,0,0,381947620' &&
      (await look(code, 'x@faire.com')) === '0,0,0,',
    'a code to type in: only from Google or Zoho',
  );
  ok(
    (await p.evaluate(b => SSMailWatch.readEmail(b, {}).bills.length, pastDue)) === 1,
    'pasted by hand: read as before, you see it first',
  );

  // ---------- small news goes in, big news asks ----------
  let w = await pull([
    mail('a@usbank.com', 'Statement', statement('950.00', '45.00')),
    mail('x@other.test', 'Statement', statement('9,950.00', '9,945.00')),
  ]);
  let s = await now();
  ok(
    w === 0 && s.card.min === 45 && s.card.balance === 950 && box.every(m => m.read_at),
    'an everyday statement goes in by itself',
  );
  const late = [
    mail('a@usbank.com', 'Past due', pastDue),
    mail('a@usbank.com', 'Statement', statement('9,950.00', '4,980.00')),
    mail('automated@airbnb.com', 'Reservation canceled: HMTEST1234', booking),
    mail('b@paymentservicenetwork.com', 'eBill', 'Your utility eBill. Amount Due: $80.00 Due Date: ' + nice(day(9))),
  ];
  w = await pull(late);
  s = await now();
  ok(
    w === 3 && s.card.min === 45 && !s.card.pastDue && !s.stay,
    'past due, a far bigger bill and a cancellation change nothing yet',
  );
  ok(s.n === 2 && late[3].read_at && !late[0].read_at, 'the everyday one beside them still goes in');
  ok(
    await p.evaluate(() => SSAreas.needsList().some(x => /^3 emails to check/.test(x.t) && x.href === '#/mailwatch')),
    'the list of what needs you says they are waiting',
  );
  ok(
    await p.evaluate(() => {
      const L = SSAreas.needsList();
      return L.slice(0, L.filter(x => x.first).length).some(x => /^3 emails to check/.test(x.t));
    }),
    'at the top, before the everyday things',
  );
  await p.evaluate(() => {
    location.hash = '#/mailwatch';
  });
  const items = p.locator('.mailasks .item');
  await items.first().waitFor();
  const words = await p.locator('.mailasks').innerText();
  ok(
    /Past due \$480/.test(words) && /From a@usbank\.com/.test(words) && /on file now: minimum \$45/.test(words),
    'each says what it found, who sent it and what is on file',
  );
  const press = async name => {
    await items.first().getByRole('button', { name }).click();
    await p.waitForTimeout(600);
  };
  await press('Use this');
  s = await now();
  ok(s.card.pastDue === 480 && s.card.status === 'past-due' && late[0].read_at, '"Use this" puts it in');
  await press('Not this');
  s = await now();
  ok(s.card.balance === 950 && /^Not used/.test(late[1].result), '"Not this" leaves everything as it was');
  late[2].read_at = at(0); // answered on another device
  await press('Use this');
  ok(!(await now()).stay && (await items.count()) === 0, 'answered on another device already: not used twice');
  const news = Array.from({ length: 120 }, () => mail('x@faire.com', 'News', 'Hello'));
  w = await pull([mail('automated@airbnb.com', 'Reservation canceled: HMTEST1234', booking), ...news]);
  ok(w === 1 && box.filter(m => !m.read_at).length === 1, 'one waiting does not hold up the 120 behind it');
  ok(!x.errs.length, 'no page errors ' + x.errs.join());
  await x.b.close();
  end();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
