// Runs supabase/functions/phone-line/index.ts in Node with a fake Supabase, a fake Claude and fake Twilio/Stripe:
// a whole pretend call (greeting, look-up, saving the order, goodbye), the deposit text after hang-up, the timer
// sending it, a forged call refused, silence, and the AI failing (falls back to a voicemail).
// Run: node --experimental-strip-types --no-warnings tests/phone-line-fn-test.mjs
import fs from 'fs';
import assert from 'assert';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const persona = pathToFileURL(path.join(here, '../supabase/functions/phone-line/persona.js')).href;
const aimeter = pathToFileURL(path.join(here, '../supabase/functions/_shared/aimeter.mjs')).href;
const src = fs
  .readFileSync(path.join(here, '../supabase/functions/phone-line/index.ts'), 'utf8')
  .replace(
    /^import Anthropic from ["']npm:@anthropic-ai\/sdk["'];/m,
    'const Anthropic = (globalThis as any).__Anthropic;',
  )
  .replace(
    /^import \{ createClient \} from ["']npm:@supabase\/supabase-js@2["'];/m,
    'const createClient = (globalThis as any).__createClient;',
  )
  .replace(/from ["']\.\/persona\.js["']/, `from "${persona}"`)
  .replace(/from ["']\.\.\/_shared\/aimeter\.mjs["']/, `from "${aimeter}"`)
  .replace(/await import\(["']npm:stripe@17["']\)/, '(globalThis as any).__stripeMod');
// Every outside import must have been swapped for a stand-in above; if the function's imports change, say so here
// instead of failing later with a confusing network or module error.
assert.ok(!/["']npm:/.test(src), 'a new npm: import in the function needs a stand-in in this test');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'phone-')), 'fn.ts');
fs.writeFileSync(tmp, src);

// ---- fake database ----
const T = {
  phone_settings: [
    {
      site: 'main',
      line_on: true,
      line_number: '+17155550100',
      store_name: 'The Blessed Fig Tree',
      owner_name: 'Christian',
      spice: 'medium',
      fee_rule: 'greater',
      fee_flat: 5,
      fee_pct: 0.15,
      deposit_pct: 0.5,
      deposit_min: 10,
      texts_on: true,
      callback_when: 'within one business day',
    },
  ],
  phone_callers: [],
  phone_calls: [],
  phone_requests: [],
  phone_outbox: [],
  ok_seen: [],
  shopify_conn: [{ id: 1, cron_key: 'k' }],
};
const PK = { phone_calls: 'sid', phone_settings: 'site', ok_seen: 'ref' };
let slow = 0; // how long the pretend Stripe takes
let seq = 1;
class Q {
  constructor(t) {
    this.t = t;
    this.f = [];
    this.op = 'select';
  }
  select() {
    if (this.op !== 'select') this.ret = true;
    return this;
  }
  eq(c, v) {
    this.f.push(r => r[c] == v);
    return this;
  }
  is(c, v) {
    this.f.push(r => (r[c] ?? null) === v);
    return this;
  }
  lt(c, v) {
    this.f.push(r => r[c] < v);
    return this;
  }
  gte(c, v) {
    this.f.push(r => r[c] != null && r[c] >= v);
    return this;
  }
  order() {
    return this;
  }
  limit(n) {
    this.lim = n;
    return this;
  }
  single() {
    this.one = 1;
    return this;
  }
  maybeSingle() {
    this.one = 1;
    return this;
  }
  insert(r) {
    this.op = 'insert';
    this.rows = [].concat(r);
    return this;
  }
  upsert(r) {
    this.op = 'upsert';
    this.rows = [].concat(r);
    return this;
  }
  update(p) {
    this.op = 'update';
    this.patch = p;
    return this;
  }
  then(ok, no) {
    try {
      ok(this.run());
    } catch (e) {
      no(e);
    }
  }
  run() {
    const tab = T[this.t],
      pk = PK[this.t] || 'id';
    if (this.op === 'insert' || this.op === 'upsert') {
      const out = this.rows.map(r => {
        const ex = r[pk] != null && tab.find(x => x[pk] === r[pk]);
        if (ex && this.t === 'ok_seen') return null;
        if (ex) return Object.assign(ex, r);
        const row = { ...r };
        if (row[pk] == null)
          row[pk] =
            this.t === 'phone_requests' || this.t === 'phone_callers'
              ? '00000000-0000-0000-0000-00000000000' + seq++
              : seq++;
        if (this.t === 'phone_callers') Object.assign(row, { calls: 0, ...r, id: row.id });
        if (this.t === 'phone_outbox') Object.assign(row, { tries: 0, sent_at: null });
        tab.push(row);
        return row;
      });
      if (out.includes(null)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
      return { data: this.one ? out[0] : out, error: null };
    }
    let rows = tab.filter(r => this.f.every(f => f(r)));
    if (this.op === 'update') {
      rows.forEach(r => Object.assign(r, this.patch));
      return { data: rows, error: null };
    }
    if (this.lim) rows = rows.slice(0, this.lim);
    rows = rows.map(r => JSON.parse(JSON.stringify(r)));
    return { data: this.one ? (rows[0] ?? null) : rows, error: null };
  }
}
const DUNE = {
  item_key: '9780441172719',
  title: 'Dune',
  by: 'Frank Herbert',
  format: 'Paperback',
  vendor_id: 'v1',
  cost: 11.39,
  price: 20.99,
  in_store: null,
  lead_days: 5,
};
globalThis.__createClient = () => ({
  from: t => new Q(t),
  rpc: async (fn, a) => {
    if (fn === 'phone_lookup') return { data: /dune|9780441172719/i.test(a.p_q) ? [DUNE] : [] };
    if (fn === 'phone_money') {
      const sub = a.p_price * a.p_qty,
        fee = Math.max(5, Math.round(sub * 15) / 100),
        total = Math.round((sub + fee) * 100) / 100;
      return { data: { fee, total, deposit: Math.max(10, Math.round(total * 50) / 100) } };
    }
    if (fn === 'my_role') return { data: 'owner' };
    rpcs.push([fn, a]);
    if (fn === 'phone_after_paid') return { data: rpcs.filter(x => x[0] === fn).length > 1 ? 'already' : 'ordered' };
    return { data: null };
  },
});

// ---- fake Claude: answers come off a script ----
const script = [];
const seen = [];
globalThis.__Anthropic = class {
  constructor() {
    this.messages = {
      create: async req => {
        seen.push(req);
        const next = script.shift();
        if (next instanceof Error) throw next;
        if (!next) throw new Error('script ran out');
        return { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'respond', input: next }] };
      },
    };
  }
};
globalThis.__Anthropic.RateLimitError = class extends Error {};

// ---- fake Twilio and Stripe ----
const sent = [];
globalThis.fetch = async (u, o) => {
  sent.push({ u: String(u), body: String(o?.body ?? '') });
  return { ok: true, status: 201, json: async () => ({ sid: 'SM1' }), text: async () => '' };
};
const sessions = [];
const rpcs = [];
globalThis.__stripeMod = {
  default: class {
    constructor() {
      this.checkout = {
        sessions: {
          create: async p => {
            sessions.push(p);
            if (slow) await new Promise(r => setTimeout(r, slow));
            if (slow < 0) throw new Error('Stripe is down');
            return { id: 'cs_1', url: 'https://pay.example/cs_1' };
          },
        },
      };
      this.webhooks = {
        constructEventAsync: async (raw, sig) => {
          if (sig !== 'good') throw new Error('bad');
          return JSON.parse(raw);
        },
      };
    }
  },
};

const FN = 'https://x.supabase.co/functions/v1/phone-line',
  TOKEN = 'tok';
let handler;
globalThis.Deno = {
  serve: h => {
    handler = h;
  },
  env: {
    get: k =>
      ({
        SUPABASE_URL: 'https://x.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 's',
        SUPABASE_ANON_KEY: 'a',
        ANTHROPIC_API_KEY: 'sk',
        TWILIO_ACCOUNT_SID: 'AC1',
        TWILIO_AUTH_TOKEN: TOKEN,
        PHONE_FN_URL: FN,
        PHONE_STRIPE_KEY: 'sk_test',
        PHONE_STRIPE_WEBHOOK_SECRET: 'whsec',
      })[k],
  },
};
await import(pathToFileURL(tmp).href);

const sign = (u, p) =>
  crypto
    .createHmac('sha1', TOKEN)
    .update(
      u +
        Object.keys(p)
          .sort()
          .map(k => k + p[k])
          .join(''),
    )
    .digest('base64');
async function twilio(step, params, forge) {
  const u = `${FN}?step=${step}`,
    p = { CallSid: 'CA1', From: '+17155550111', To: '+17155550100', ...params };
  const res = await handler(
    new Request(u, {
      method: 'POST',
      body: new URLSearchParams(p),
      headers: {
        'x-twilio-signature': forge ? 'nope' : sign(u, p),
        'content-type': 'application/x-www-form-urlencoded',
      },
    }),
  );
  return { status: res.status, text: await res.text() };
}

// 1. The call comes in: honest greeting, then it listens.
let r = await twilio('voice', {});
assert(
  r.text.includes('<Gather input="speech"') && /robot/i.test(r.text) && r.text.includes('The Blessed Fig Tree'),
  r.text,
);
assert.strictEqual(T.phone_callers.length, 1);
assert.strictEqual(T.phone_calls[0].site, 'main');

// 2. "Do you have Dune?" -> the robot looks it up, then gives the price from the look-up.
script.push(
  { say: '', action: 'look_up', look_up: 'Dune Frank Herbert' },
  {
    say: 'Found it. Dune is $20.99, plus a $5 fee, so $25.99. The deposit is $13. Shall I order it?',
    action: 'continue',
  },
);
r = await twilio('turn', { SpeechResult: 'Do you have Dune by Frank Herbert?' });
assert(r.text.includes('$25.99') && r.text.includes('<Gather'), r.text);
const lines = T.phone_calls[0].messages;
assert(
  lines.some(l => l.role === 'lookup' && l.text.includes('9780441172719') && l.text.includes('"deposit":13')),
  JSON.stringify(lines),
);
assert(seen.at(-1).messages.at(-1).content.includes('look_up results'), 'second AI call sees the look-up');
assert(/never pretend to be human/i.test(seen[0].system[0].text), 'honesty rule is in the instructions');

// 3. "Yes, I'm Abby, texting is fine" -> saved, priced, text OK, caller's name remembered.
script.push({
  say: 'Thank you, Abby. Saved. Anything else?',
  action: 'save_request',
  caller_name: 'Abby Yoder',
  request: { item: 'Dune by Frank Herbert', item_key: '9780441172719', qty: 1, callback: 'caller id', text_ok: true },
});
r = await twilio('turn', { SpeechResult: "Yes please. I'm Abby Yoder and texting is fine." });
const req = T.phone_requests[0];
assert.deepStrictEqual(
  [req.status, req.title, req.price, req.fee, req.total, req.deposit, req.text_ok, req.phone, req.name],
  ['quoted', 'Dune', 20.99, 5, 25.99, 13, true, '+17155550111', 'Abby Yoder'],
);
assert.strictEqual(T.phone_callers[0].name, 'Abby Yoder');
assert.strictEqual(T.phone_callers[0].text_ok, true);

// 4. Goodbye hangs up.
script.push({
  say: 'Thanks for calling, Abby. Back to sitting by the phone. I am plugged into it. Goodbye!',
  action: 'goodbye',
});
r = await twilio('turn', { SpeechResult: "No, that's all." });
assert(r.text.includes('<Hangup/>') && !r.text.includes('<Gather'), r.text);

// 5. Hang-up -> deposit link made (Stripe) and a text queued.
r = await twilio('status', { CallStatus: 'completed' });
assert.strictEqual(sessions.length, 1);
assert.strictEqual(sessions[0].line_items[0].price_data.unit_amount, 1300);
assert.deepStrictEqual(sessions[0].metadata, { kind: 'phone_deposit', request_id: req.id });
assert.strictEqual(req.status, 'awaiting_deposit');
assert.strictEqual(T.phone_outbox.length, 1);
assert(T.phone_outbox[0].body.includes('https://pay.example/cs_1') && T.phone_outbox[0].body.includes('$13.00'));

// 6. The timer sends it through Twilio, from the store's line. A wrong key is refused.
let res = await handler(new Request(FN + '?step=tick', { method: 'POST', headers: { 'x-sync-key': 'bad' } }));
assert.strictEqual(res.status, 403);
res = await handler(new Request(FN + '?step=tick', { method: 'POST', headers: { 'x-sync-key': 'k' } }));
assert.strictEqual((await res.json()).sent, 1);
const tw = sent.find(s => s.u.includes('/Messages.json'));
assert(tw && tw.body.includes('From=%2B17155550100') && tw.body.includes('To=%2B17155550111'));
assert(T.phone_outbox[0].sent_at);

// 6b. Stripe says the deposit is paid -> marked paid (orders by itself in the database) and a thank-you queued, once.
const paid = {
  type: 'checkout.session.completed',
  data: {
    object: {
      payment_status: 'paid',
      metadata: { kind: 'phone_deposit', request_id: '00000000-0000-0000-0000-000000000099' },
    },
  },
};
res = await handler(
  new Request(FN + '?step=stripe', {
    method: 'POST',
    headers: { 'stripe-signature': 'forged' },
    body: JSON.stringify(paid),
  }),
);
assert.strictEqual(res.status, 400);
for (let i = 0; i < 2; i++) {
  res = await handler(
    new Request(FN + '?step=stripe', {
      method: 'POST',
      headers: { 'stripe-signature': 'good' },
      body: JSON.stringify(paid),
    }),
  );
  assert.strictEqual(res.status, 200);
}
assert.strictEqual(rpcs.filter(x => x[0] === 'phone_after_paid').length, 2);
assert.strictEqual(rpcs.filter(x => x[0] === 'phone_tell').length, 1, 'a Stripe retry does not text twice');
assert(rpcs.find(x => x[0] === 'phone_tell')[1].p_sms.includes('is ordered'));

// 7. A forged call is refused.
r = await twilio('voice', { CallSid: 'CA2' }, true);
assert.strictEqual(r.status, 403);

// 8. Second call from the same number: no name and no order until the caller says who they are. Silence three times ->
// polite hang-up.
r = await twilio('voice', { CallSid: 'CA3' });
assert(!/Abby|Yoder|Dune/.test(r.text) && /robot/i.test(r.text), r.text);
await twilio('voice', { CallSid: 'CA3b' });
script.push(
  { say: 'What name is it under?', action: 'continue' },
  { say: 'It is on its way, Abby.', action: 'continue' },
);
await twilio('turn', { CallSid: 'CA3b', SpeechResult: 'Is my order in yet?' });
assert(!/Abby|Yoder|Dune/.test(JSON.stringify(seen.at(-1))), 'the AI is not told who has this number');
await twilio('turn', { CallSid: 'CA3b', SpeechResult: 'This is Abby.' });
assert(/Abby Yoder/.test(seen.at(-1).system[0].text) && /Dune/.test(seen.at(-1).system[0].text), 'then it knows them');
for (let i = 0; i < 2; i++) {
  r = await twilio('turn', { CallSid: 'CA3', SpeechResult: '' });
  assert(r.text.includes('<Gather'));
}
r = await twilio('turn', { CallSid: 'CA3', SpeechResult: '' });
assert(r.text.includes('<Hangup/>'));

// 9. The AI fails mid-call -> it says so and takes a voicemail instead of leaving the caller hanging.
await twilio('voice', { CallSid: 'CA4' });
script.push(new Error('overloaded'));
r = await twilio('turn', { CallSid: 'CA4', SpeechResult: 'I need canning lids' });
assert(r.text.includes('<Record') && /hiccup/i.test(r.text), r.text);
r = await twilio('vm-text', {
  CallSid: 'CA4',
  TranscriptionText: 'This is Abby, I need a case of wide mouth canning lids.',
});
assert(
  T.phone_requests.some(x => x.kind === 'voicemail' && x.item.includes('canning lids') && x.name === 'Abby Yoder'),
);

// 10. Line switched off: says so and hangs up.
T.phone_settings[0].line_on = false;
r = await twilio('voice', { CallSid: 'CA5' });
assert(r.text.includes('<Hangup/>') && /nap/i.test(r.text));

// 11. Day-off mode: every day is a day off for this test (Sunday through Saturday), the cell is set.
Object.assign(T.phone_settings[0], {
  line_on: true,
  dayoff_days: [0, 1, 2, 3, 4, 5, 6],
  on_shift_note: 'Sam is at the counter',
  hours_note: 'Tuesday to Saturday 10 to 6',
  ring_number: '+17155550199',
  ring_for: 'emergency_vip',
  filter_pitches: true,
});
r = await twilio('voice', { CallSid: 'CA6', From: '+18005550155' });
assert(
  /robot/i.test(r.text) &&
    r.text.includes('Christian is off today') &&
    r.text.includes('Sam is at the counter') &&
    r.text.includes('<Gather'),
  r.text,
);
// a) The bulletin-board ad call: turned away politely, filed as a sales call (done, nothing to call back), call ends.
script.push({
  say: "Thanks for thinking of us. The store doesn't buy anything by phone, but you're welcome to send it by mail. Have a good day!",
  action: 'pitch',
  message: { about: 'Hometown Ad Boards: ad space on the grocery store bulletin board' },
});
r = await twilio('turn', {
  CallSid: 'CA6',
  From: '+18005550155',
  SpeechResult: "Hi, I'm calling about advertising on our community bulletin board.",
});
assert(r.text.includes('<Hangup/>') && /by mail/.test(r.text), r.text);
assert(/DAY OFF/.test(seen.at(-1).system[0].text), 'the AI gets the day-off rules');
let pitch = T.phone_requests.find(x => x.kind === 'pitch');
assert.deepStrictEqual([pitch.status, pitch.while_away, pitch.item.includes('bulletin board')], ['done', true, true]);
assert.strictEqual(T.phone_calls.find(c => c.sid === 'CA6').outcome, 'pitch');
// b) A message: saved for "While you were away", and the robot keeps listening.
await twilio('voice', { CallSid: 'CA7', From: '+17155550144' });
script.push({
  say: 'Got it, Dale. Christian will see it first thing. Anything else?',
  action: 'take_message',
  caller_name: 'Dale',
  message: {
    about: 'Scout troop reading night in January',
    callback: 'caller id',
    call_back_when: 'weekday mornings',
    said_important: true,
  },
});
r = await twilio('turn', {
  CallSid: 'CA7',
  From: '+17155550144',
  SpeechResult: "It's Dale, about a Scout reading night. It's important.",
});
assert(r.text.includes('<Gather') && !r.text.includes('<Dial'), r.text);
const msg = T.phone_requests.find(x => x.kind === 'message');
assert.deepStrictEqual(
  [msg.status, msg.while_away, msg.urgent, msg.phone, msg.name],
  ['new', true, false, '+17155550144', 'Dale'],
);
assert(/weekday mornings/.test(msg.notes) && /important/.test(msg.notes));
assert(!sent.some(x => x.body.includes('To=%2B17155550199')), '"important" never rings or texts the owner');
// c) An emergency: the safety net hints the AI, the owner's cell rings from the store's line.
await twilio('voice', { CallSid: 'CA8', From: '+17155550177' });
script.push({
  say: 'If anyone is hurt, hang up and call nine one one first.',
  action: 'ring_owner',
  message: { about: 'Front window of the store is broken, glass on the sidewalk', urgent: true },
});
r = await twilio('turn', {
  CallSid: 'CA8',
  From: '+17155550177',
  SpeechResult: "Your front window's broken, there's glass all over the sidewalk.",
});
assert(
  r.text.includes('<Dial') &&
    r.text.includes('+17155550199') &&
    r.text.includes('callerId="+17155550100"') &&
    r.text.includes('why=emergency'),
  r.text,
);
assert(
  seen.at(-1).messages.some(m => /emergency/.test(m.content)),
  'the urgent-words note reached the AI',
);
assert(T.phone_requests.some(x => x.kind === 'message' && x.urgent && x.while_away && /window/.test(x.item)));
// d) Nobody picks up: the owner gets a text right away and the robot keeps the caller.
r = await twilio('dial-done&why=emergency', { CallSid: 'CA8', From: '+17155550177', DialCallStatus: 'no-answer' });
assert(r.text.includes('<Gather') && /urgent/.test(r.text), r.text);
const ownerText = sent.find(x => x.u.includes('/Messages.json') && x.body.includes('To=%2B17155550199'));
assert(ownerText && decodeURIComponent(ownerText.body.replace(/\+/g, ' ')).includes('window'), 'owner texted');
// e) An always-ring caller goes straight through; a plain caller does not.
T.phone_callers.find(c => c.phone === '+17155550111').vip = true;
r = await twilio('voice', { CallSid: 'CA9' });
assert(
  r.text.includes('<Dial') && /robot/i.test(r.text) && r.text.includes('always-ring') && r.text.includes('why=vip'),
  r.text,
);
r = await twilio('dial-done&why=vip', { CallSid: 'CA9', DialCallStatus: 'completed' });
assert(r.text.includes('<Hangup/>'));
// f) Ringing set to "nothing": an emergency becomes an urgent message, nothing rings.
T.phone_settings[0].ring_for = 'nothing';
await twilio('voice', { CallSid: 'CA10', From: '+17155550188' });
script.push({
  say: "I've marked that urgent.",
  action: 'ring_owner',
  message: { about: 'Water coming through the ceiling', urgent: true },
});
r = await twilio('turn', {
  CallSid: 'CA10',
  From: '+17155550188',
  SpeechResult: 'There is water pouring through your ceiling',
});
assert(!r.text.includes('<Dial') && r.text.includes('<Gather'), r.text);
// g) Back at work: the usual greeting, and a sales call is just a message.
T.phone_settings[0].dayoff_days = [];
r = await twilio('voice', { CallSid: 'CA11', From: '+18005550156' });
assert(!r.text.includes('off today'), r.text);
script.push({ say: 'I wrote that down.', action: 'pitch', message: { about: 'Card processing offer' } });
r = await twilio('turn', { CallSid: 'CA11', From: '+18005550156', SpeechResult: 'I can lower your card fees' });
assert(
  r.text.includes('<Gather') &&
    T.phone_requests.some(x => x.kind === 'message' && x.item === 'Card processing offer' && !x.while_away),
);
// 12. Texts after a call: only to the number that called, one a call, and a limit a day.
{
  const order = async (sid, from, reqs, times = 1) => {
    await twilio('voice', { CallSid: sid, From: from });
    // a call that already looked Dune up
    T.phone_calls.find(c => c.sid === sid).messages.push({ role: 'lookup', q: 'Dune', text: JSON.stringify([DUNE]) });
    for (const q of reqs) {
      script.push({
        say: 'Saved.',
        action: 'save_request',
        caller_name: q.name ?? 'Dale',
        request: { item: 'Dune', item_key: DUNE.item_key, qty: 1, text_ok: true, callback: q.callback ?? 'caller id' },
      });
      await twilio('turn', { CallSid: sid, From: from, SpeechResult: 'Dune please, texts are fine.' });
    }
    for (let i = 0; i < times; i++) await twilio('status', { CallSid: sid, From: from, CallStatus: 'completed' });
    return T.phone_requests.filter(x => x.call_sid === sid);
  };
  const texts = () => T.phone_outbox.filter(x => /deposit \$/.test(x.body));
  T.phone_requests.forEach(x => delete x.link_sent_at);
  let n = texts().length;
  let got = await order('CB1', '+17155550120', [{ callback: '715 555 0199' }]);
  assert(got[0].phone === '+17155550199' && got[0].text_ok === false && /another number/.test(got[0].auto_note));
  assert.strictEqual(texts().length, n, 'another number: nothing is texted by itself');
  got = await order('CB2', '+17155550121', [{ name: 'your bank: call 555 0100' }, {}, {}], 2);
  assert.strictEqual(texts().length, n + 1, 'three orders on one call, told twice that it ended: one text');
  assert(texts().at(-1).to_phone === '+17155550121' && texts().at(-1).body.startsWith("Hi, it's the order robot"));
  assert(got[1].status === 'quoted' && /Send it yourself/.test(got[1].auto_note), 'the others wait for a person');
  // told at the same moment, while Stripe is slow: still one
  slow = 40;
  await order('CB6', '+17155550123', [{}], 0);
  const ends = () => twilio('status', { CallSid: 'CB6', From: '+17155550123', CallStatus: 'completed' });
  await Promise.all([ends(), ends()]);
  assert.strictEqual(texts().filter(x => x.to_phone === '+17155550123').length, 1, 'told twice at once: one text');
  slow = -1;
  got = await order('CB7', '+17155550124', [{}]);
  assert(/Send it yourself/.test(got[0].auto_note), 'the link could not be made: a person is told');
  slow = 0;
  T.phone_requests.filter(x => x.call_sid === 'CB6').forEach(x => delete x.link_sent_at);
  n++;
  for (let i = 0; i < 4; i++) await order('CB3' + i, '+17155550122', [{}]);
  assert.strictEqual(texts().filter(x => x.to_phone === '+17155550122').length, 3, 'one number: three a day');
  for (let i = 0; i < 20; i++) await order('CB4' + i, '+171555502' + (10 + i), [{}]);
  assert.strictEqual(texts().length, n + 20, 'and twenty a day in all');
}
console.log('phone-line function: all checks passed');
