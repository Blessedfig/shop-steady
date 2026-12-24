// Email replies and ads for "Waiting for your OK" (okay.js): the rules that work with no AI and no internet.
// Christian, Dec 24 2026: one-tap approval, and "I would prefer the app to do that" over Claude where plain rules can.
//   asks(mail)          what an email wants (resale certificate, a damage photo, ...), or a scam-looking request
//   reply(mail, store)  a ready answer to those, with what to attach or check first
//   words(item, n)      three plain ways to say what's on the shelf, from facts only (no made-up praise)
//   payback(item, usd)  how many extra copies an ad has to sell before it earns its cost back
// The nightly function uses the same rules (tools/build-shared.js copies this file). Nothing here sends or spends.
(function () {
  'use strict';
  const flat = s =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  const line = (s, n) => flat(s).slice(0, n);

  // Someone asking for money details or a sign-in by email: never drafted, always a phone call first.
  const SCAM =
    /(bank|payment|remittance|ach|routing|account) (details?|information|info|instructions?|number)\b.{0,40}\b(changed|updated|new|different)|\b(new|updated|changed) (bank|payment|ach|remittance|routing) (?!terms|options|methods|plan)|gift cards?\b.{0,60}\b(code|buy|purchase|send)|\bwire (transfer|the)|verify your (account|identity|password)|\b(your|the) password\b|account (will be|has been) (suspended|closed|locked)/i;

  // The everyday wordings the line above missed ("Our bank has changed, please use the account below"): any words about
  // where money goes next to any word for a change, in one sentence and either order; or being told to pay a new place.
  // Too careful is fine: the answer is only ever "call them first". Payment terms and bank holidays are not a change of bank.
  const MOVED = (() => {
    const place =
        '(?:banks?\\b(?!\\s+holiday)|banking|remit(?:tance)?(?:[- ]to)?|routing|iban|swift code|beneficiary|direct deposit|(?:wire|ach|payment|billing) (?:details?|info(?:rmation)?|instructions?|address)|where (?:you |to )(?:pay|send))',
      change =
        '(?:chang(?:e|ed|es|ing)|updat(?:e|ed|es|ing)|new|different|switch(?:ed|ing)?|mov(?:ed|ing)|replac(?:e|ed|es|ing)|no longer|closed|frozen)',
      gap = '[^.?!]{0,60}?';
    return new RegExp(
      [
        '\\b' + place + gap + '\\b' + change + '\\b',
        '\\b' + change + '\\b' + gap + '\\b' + place,
        // "pay into this account instead", "send payment to the following account", "use the account below"
        '\\b(?:pay|payments?|remit|send|transfer|deposit|use|wire)\\b' +
          gap +
          '\\b(?:the|this|our|a|that) (?:(?:new|following|other|different|attached|updated) (?:bank )?account|(?:bank )?account (?:below|attached|listed|above|instead|here))',
      ].join('|'),
      'i',
    );
  })();

  // [key, what it matches, what to call it, the answer, what to do before sending]
  const ASKS = [
    [
      'resale',
      /resale (cert|permit|number|license)|seller'?s permit|(tax|sales tax)[- ]?exempt|exemption (cert|form)|\bs-?211\b/i,
      'your resale certificate',
      () => 'Our resale certificate is attached.',
      'Attach your resale certificate (it lives under Business papers).',
    ],
    [
      'taxid',
      /\bein\b|tax id|taxpayer id|federal id|\bw-?9\b|social security/i,
      'your tax ID or W-9',
      () => "I'd rather not put our tax ID in an email. What number can I call to give it to you?",
      'Keep tax IDs out of email. Call a number you already have for them.',
    ],
    [
      'storephoto',
      /(photos?|pictures?|images?) of (your |the )?(store|shop|storefront|location|business)|storefront (photo|picture|image)/i,
      'photos of your store',
      () => 'Photos of our storefront and sales floor are attached.',
      'Attach one photo of the front and one of the inside.',
    ],
    [
      'address',
      /(shipping|ship[- ]to|delivery|store|business|mailing|correct|confirm (your|the)) address|where (should|do) we ship/i,
      'your address',
      st => (st.address ? 'Our shipping address is ' + st.address + '.' : 'Our shipping address is:'),
      'Check the address before you send it.',
    ],
    [
      'terms',
      /payment terms|net[- ]?(30|60|90)|pre-?pay|credit (application|references?)|how (would|will) you (like to )?pay/i,
      'how you want to pay',
      () => "We're happy to prepay our first orders. Please tell me the ways you take payment.",
      "This says you'll prepay. Change it if you want to ask for time to pay.",
    ],
    [
      'damage',
      /(photos?|pictures?|images?) of the (damage|box|item|package|book)|damaged (item|book|cop|box)|damage claim/i,
      'proof of the damage',
      () => 'Photos of the damage and the box are attached. Please send a replacement or a credit.',
      'Attach the photos. "Report damage" keeps them with the order.',
    ],
    [
      'backorder',
      /back-?order|out of stock|temporarily unavailable|delayed|substitut/i,
      "what to do about something that isn't ready",
      () =>
        "Please send what you have now. For the rest, what day do you expect it? I'll tell you then whether to keep it or cancel it.",
      'If a customer is waiting on it, tell them too.',
    ],
    [
      'meet',
      /schedule a (call|time|meeting|visit)|(time|day) (to|for) (us to )?(talk|call|meet|chat|visit)|when (are|would) you (be )?(free|available)/i,
      'a time to talk',
      () => 'A phone call works well. Mornings before we open are easiest. What day suits you?',
      'Put in a day and time if you have one.',
    ],
    [
      'about',
      /(your|store|shop) (website|web address|social media)|more about your (store|shop|business)|type of (store|shop|business)/i,
      'more about your store',
      st =>
        (st.name || 'We') +
        (st.name ? ' is' : ' are') +
        " an independent store with its own shop floor. Here's a little more about us:",
      'Add a line or two and your website.',
    ],
  ];
  // Is there anything to answer? A question to the store, not just a question mark in a slogan or a link.
  const WANTS =
    /\b(can|could|would|will|do|did|are|have) you\b[^.?!]{0,200}\?|\b(what|which|when|where|how)\b[^.?!]{3,200}\?|please (send|reply|confirm|provide|let (us|me) know|advise|call|fill|complete|choose|tell)|\bwe (still )?need (your|a|the|you)\b|let (me|us) know/i;
  const ROBOT = /no-?reply|do-?not-?reply|mailer-daemon|notifications?@|newsletter|marketing@/i;

  function asks(m) {
    const text = flat((m.subject || '') + '. ' + (m.body || ''));
    if (SCAM.test(text) || MOVED.test(text)) return { scam: true, kinds: [], wants: true };
    if (ROBOT.test(m.sender || '')) return { scam: false, kinds: [], wants: false };
    const wants = WANTS.test(text);
    const kinds = ASKS.filter(a => a[1].test(text)).map(a => a[0]);
    // "Your order is delayed" with no question still needs a decision; the others only when something is asked
    return {
      scam: false,
      kinds: wants ? kinds : kinds.filter(k => k === 'backorder'),
      wants: wants || kinds.includes('backorder'),
    };
  }
  const labels = kinds => ASKS.filter(a => kinds.includes(a[0])).map(a => a[2]);

  // The address inside "Dana Reed <dana@example.com>", and the name in front of it when there is one.
  function person(sender) {
    const at = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/.exec(String(sender || ''));
    const name = line(
      String(sender || '')
        .replace(/<.*$/, '')
        .replace(/["']/g, ''),
      60,
    );
    return { email: at ? at[1] : '', name: name && !/@/.test(name) ? name : '' };
  }
  // A person's first name, never a company's: "Hello," is right when we aren't sure.
  function hello(name) {
    const w = String(name || '').split(' ');
    const company =
      /\b(inc|llc|ltd|co|books?|press|publish\w*|sales|support|team|service|customer|orders?|accounts?|wholesale|group|media|house)\b/i;
    return w.length >= 2 && w.length <= 3 && !company.test(name) && /^[A-Z][a-z'-]+$/.test(w[0])
      ? 'Hi ' + w[0] + ','
      : 'Hello,';
  }

  // {to, subject, text, todo:[], kinds:[], scam, wants, known}. known: a rule had an answer, so no AI is needed.
  function reply(m, store) {
    const st = store || {},
      a = asks(m),
      who = person(m.sender);
    const hit = ASKS.filter(x => a.kinds.includes(x[0]));
    const subject = 'Re: ' + line(m.subject, 150).replace(/^((re|fwd?):\s*)+/i, '');
    const body = m.text ? String(m.text).trim() : hit.map(x => x[3](st)).join('\n\n');
    const sign = 'Thank you,\n' + [st.me, st.name].filter(Boolean).join('\n');
    return {
      to: who.email,
      subject,
      text: a.scam ? '' : [hello(who.name), body || 'Thank you for your email.', sign].join('\n\n'),
      todo: a.scam ? [] : hit.map(x => x[4]),
      kinds: a.kinds,
      scam: a.scam,
      wants: a.wants,
      known: hit.length > 0,
    };
  }

  // A pasted email: its From and Subject lines if they came along, otherwise the first address in it.
  function parsePaste(t) {
    const s = String(t || '').slice(0, 20000);
    const from = /^\s*from:\s*(.+)$/im.exec(s),
      sub = /^\s*subject:\s*(.+)$/im.exec(s);
    const body = s.replace(/^\s*(from|to|cc|subject|date|sent|reply-to):.*$/gim, '').trim();
    return { sender: from ? from[1].trim() : person(s).email, subject: sub ? sub[1].trim() : '', body };
  }

  // Claude's words, checked before anyone sees them. '' = not usable, the rules' version is used instead.
  function cleanReply(s) {
    const t = String(s || '')
      // eslint-disable-next-line no-control-regex -- strip control characters on purpose
      .replace(/[\u0000-\u0009\u000b-\u001f<>]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (t.length < 10 || t.length > 1200) return '';
    if (/https?:|www\./i.test(t)) return ''; // no links it might have picked up from the email
    if (/\d[\d -]{6,}\d/.test(t)) return ''; // no account, card, tax or phone numbers
    if (
      /\bwe(?:'ll| will| can| agree to)? (?:pay|wire|send (?:a )?(?:payment|check|deposit))|\bsocial security\b|\brouting\b|\bpassword\b/i.test(
        t,
      )
    )
      return '';
    return t;
  }

  // ---------- ads ----------
  const usd = n => '$' + (Math.round(n * 100) % 100 ? (+n).toFixed(2) : String(Math.round(n)));
  function words(it, n) {
    const t = line(it.title, 140),
      p = +it.price > 0 ? usd(+it.price) : '',
      shop = it.store || 'the store';
    return [
      t +
        ' is on our shelf right now' +
        (p ? ', ' + p : '') +
        '. Stop in and take a look, or message us to hold a copy.',
      'Looking for ' +
        t +
        '? We have it at ' +
        shop +
        (p ? ' for ' + p : '') +
        '. Message us to hold one, and pick it up today.',
      'People here keep picking up ' +
        t +
        '. We have more in' +
        (p ? ' at ' + p : '') +
        '. Come see it at ' +
        shop +
        '.',
    ][(((n || 0) % 3) + 3) % 3];
  }
  // each: what one sale leaves after the store's cost. need: extra sales before the ad has paid for itself.
  function payback(it, spend) {
    const each = Math.round((+it.price - +it.cost) * 100) / 100;
    if (!(each > 0) || !(+spend > 0)) return { each: Math.max(0, each || 0), need: null, fits: false };
    const need = Math.ceil(+spend / each - 1e-9);
    return { each, need, fits: need <= +it.available };
  }

  const API = { asks, labels, reply, parsePaste, cleanReply, person, words, payback };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined' && window) window.SSDrafts = API;
})();
