// Ask: a chat assistant for the whole team. Questions about the store ("who's working Saturday?", "what should I
// reorder from Penguin?", "how do I do a safe drop?") are answered from the store's own data by the Edge Function
// "ask" (supabase/functions/ask), which reads only what the asker's level may see. It never changes anything.
// Each person has a daily question limit the owner sets here (Setup card below). The conversation stays on this
// device until the page is closed; nothing is saved to the shared data.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const chat = []; // {role, content}
  let left = null;
  const EXAMPLES = [
    'Who is working this Saturday?',
    'How do I ring up a cash sale?',
    'How do I count the drawer out?',
    'What is on the closing checklist?',
    'What should we reorder this week?',
  ];

  // How-to questions the app already answers step by step (zero-experience test, Dec 10: "which button for cash?" got a
  // vague answer). These are answered right here, from the same steps the screen shows, without using a question.
  // The store's own rule for a Need a decision? situation, else the starter rule
  A.SAFE_SAY =
    '"Good question. Let me check with the owner and get back to you as soon as I can. Can I get your name and number?"';
  const ruleSay = id => {
    const sit = ((window.SSReferee || {}).SITUATIONS || []).find(x => x[0] === id),
      key = (sit && sit[4]) || id,
      mine = A.storeRules && A.storeRules().find(x => x.sid === key),
      start = ((window.SSReferee || {}).RULES || []).find(x => x[0] === key);
    return (
      (mine && mine.rule) || (start && start[2]) || "The store's rule for this is on Need a decision?. Open it below."
    );
  };
  const HOWTO = [
    // Round 7 (Dec 11): these went to the wrong answer or nowhere. Each opens the store's rule on Need a decision?.
    ...[
      [
        /\b(uncomfortable|creepy|creep|harass\w*|hitting on|following me|won'?t leave me alone)\b|\b(asks?|asking|wants?)\b.*\b(my|personal) (phone )?(number|address|instagram|snap)\b/i,
        'uncomfortable',
      ],
      [/\bdeclined?\b|\bcard (didn'?t|doesn'?t|won'?t) (go through|work)\b/i, 'declined'],
      [/\b(hold|holds|layaway|lay away|put (it|them|these|books?) (aside|back))\b(?!.*\b(phone|line)\b)/i, 'holds'],
      [/\btax[- ]?exempt\w*|\bexemption\b|\bs-?211\b|\bno (sales )?tax\b/i, 'taxexempt'],
      [/\bgift[- ]?(wrap\w*|receipt)|\bwrap (it|this|them|a gift)\b/i, 'giftwrap'],
      [/\b(film|filming|video|tiktok|youtube|vlog|photo ?shoot|take (photos|pictures))\b/i, 'filming'],
      [/\b(raffle|sponsor\w*|fundraiser|silent auction)\b|\bdonat\w*\b(?!.*\bbooks?\b)/i, 'donation'],
    ].map(([re, id]) => ({ re, href: '#/away/' + id, t: 'Need a decision?', say: () => ruleSay(id) })),
    ...[
      [
        /\b(lost|missing|can'?t find)\b.*\b(child|kid|son|daughter|boy|girl|toddler)\b|\b(child|kid)\b.*\b(lost|missing)\b/i,
        'lostchild',
      ],
      [/\b(steal|stealing|stole|shoplift\w*|theft|pocket(ed)?|took .* without paying|backpack)\b/i, 'theft'],
      [
        /\b(register|tablet|ipad|pos|screen|power)\b.*\b(dead|frozen|won'?t (turn on|work|start)|not working|down|out|flicker\w*)\b|\bpower (out|outage|flicker)/i,
        'registerdown',
      ],
      [
        /\b(personal )?(check|cheque)s?\b(?!\s+(out|in|on|it|if|the|that|what|whether|for|again))[^.?]*\b(pay|take|accept)|\b(pay|paying|take|accept)\b.*\b(by|with|a) (personal )?(check|cheque)\b|\b(take|accept|cash) (personal )?(checks|cheques)\b/i,
        'check',
      ],
      [
        /\b(pick(ing)? up|collect\w*)\b.*\b(friend|someone else|for (her|his|their|my|a) \w+)\b|\b(friend|someone else)'?s? order\b/i,
        'pickupother',
      ],
      [
        /\b(sell|selling|buy|donate|donating|trade)\b.*\b(used books?|box of books|old books|books to (sell|you))\b|\bhow much (will|do) (you|we) pay\b/i,
        'buyused',
      ],
      [
        /\b(website|online|web) (order|purchase)\b.*\b(return|refund)|\b(return|refund)\b.*\b(online|website|web)\b/i,
        'webreturn',
      ],
    ].map(([re, id]) => ({
      re,
      href: '#/away/' + id,
      t: 'Need a decision?',
      say: () => ruleSay(id),
    })),
    {
      re: /\b(ring(ing)? (it |them |this |a sale )?up|cash (sale|button)|pay(ing|s)? (with |in |by )?(cash|card)|which button|register|checkout|check out a customer|take (a )?payment|pos)\b/i,
      href: '#/ringup',
      t: 'Ring up a sale',
      say: () => {
        const R = A.ringSteps;
        return R
          ? 'On the register: ' +
              R.start[2] +
              ' Then for cash: ' +
              R.cash.slice(0, 3).join(' ') +
              ' For a card: tap Card and the customer taps or inserts it.'
          : 'The register steps are on Ring up a sale.';
      },
    },
    {
      re: /\b(box|delivery|shipment|package)\b.*\b(not expected|nobody expected|unexpected|surprise|no order|didn'?t expect|wasn'?t expecting)|\b(unexpected|surprise) (box|delivery|shipment|package)/i,
      href: '#/checkin',
      t: 'Check in a delivery',
      say: () =>
        'Open Check in a delivery and tap "A box nobody expected?". Write who it is from, then scan each item. A manager matches it to an order later.',
    },
    {
      re: /\bdeposit\b/i,
      href: '#/cwant',
      t: 'Customer wants…',
      say: () =>
        "Take the order on Customer wants… It shows whether this order needs a deposit and how much, using the owner's rule.",
    },
    // Round 3 (Dec 10): a dead card reader and a $100 bill mid-rush.
    {
      re: /\b(card reader|reader|card machine|tap to pay|chip)\b.*\b(down|broken|not working|won'?t|stopped|dead|offline)\b|\b(can'?t|cannot) take cards?\b/i,
      href: '#/ringup',
      t: 'Ring up a sale',
      say: () =>
        "1. Tell the customer it's the reader, not their card. 2. Offer cash. 3. No cash? Write the sale on paper (title, price, their name and number) and hold the item, then text the owner. Never type card numbers by hand. More under Stuck? on Ring up a sale.",
    },
    {
      re: /\$?\b(50|100|hundred|fifty)\b.*\b(bill|note)\b|\b(big|large|fake|counterfeit) (bill|bills|money|note)\b/i,
      href: '#/ringup',
      t: 'Ring up a sale',
      say: () =>
        "Early in the day the drawer is short on change, so first ask nicely: \"Do you have anything smaller, or a card?\" No? Try to make it work. Check a $50 or $100: feel it, tilt it, check the strip, or use the counterfeit pen if the store has one (Cash training shows how). Leave the bill on top of the drawer until you've counted their change back, then put it under the tray. Can't make change, or it doesn't feel right? Politely say so and offer card instead.",
    },
    {
      re: /\b(half|part|split|some)\b.*\b(cash|card)\b.*\b(card|cash)\b|\b(two|both) (ways|payments)\b/i,
      href: '#/ringup',
      t: 'Ring up a sale',
      say: () =>
        'Ring it up, tap Checkout, then Cash and type only the cash part. The register shows what is left: tap Card for that. Only the cash part goes in the drawer.',
    },
    // Bot playtest round 2 (Dec 10): returns and a short drawer were answered nowhere a new person looked.
    {
      re: /\b(return|refund|exchange|no receipt|store credit|money back)\b/i,
      href: '#/away',
      t: 'Need a decision?',
      say: () =>
        "Returns and refunds follow the owner's rule. Open Need a decision? and tap the refund or return one: it says what you can do on your own (and up to how much), and logs it for the owner.",
    },
    {
      re: /\b(drawer|till|cash)\b.*\b(short|over|off|missing|doesn'?t match|wrong)\b|\b(short|over) (in|on) the (drawer|till)\b/i,
      href: '#/away',
      t: 'Need a decision?',
      say: () =>
        "Count it again slowly, bill by bill. Still off? Don't add or take money to fix it: write what happened in the note on Cash drawer, and see Need a decision? (the drawer one) for the owner's rule. Small differences happen; the note is what matters.",
    },
    {
      re: /\b(alarm|door code|keys?|lock(ed)? out|can'?t get in)\b/i,
      href: '#/needowner',
      t: 'I need the owner',
      say: () =>
        "Open Today's checklist (Opening): the Opening alone box says where the key is, where the alarm panel is, how you get the code and who to text. The code itself is never in the app. Nothing written there yet? Don't open alone: text the owner and tap I need the owner.",
    },
  ];
  // Store words, in plain English (same test: float, paid-out, drop limit, margin, shrink were never explained).
  const WORDS = {
    float: 'The float is the cash that stays in the drawer to make change, the same amount every morning.',
    'paid-out':
      'A paid-out is cash taken from the drawer to pay for something for the store, like stamps. Keep the receipt and log it on Cash drawer.',
    'drop limit':
      'The drop limit is how much cash in bills the drawer may hold. Over it, put the extra big bills in a marked envelope in the safe and log the drop.',
    drop: 'A drop is taking extra big bills out of the drawer during the shift, into a marked envelope in the safe.',
    'count in': 'Counting in is counting the drawer when your shift starts, on the Cash drawer screen.',
    'count out':
      'Counting out is counting the drawer when your shift ends. The app says if it is over or short and how much goes in the deposit envelope.',
    margin:
      'Margin is the share of the price the store keeps after paying for the item. A $20 book that cost $10 has a 50% margin.',
    shrink: 'Shrink is stock that disappears without being sold: theft, damage, or counting mistakes.',
  };
  const word = q => {
    const m = /\b(what('?s| is| does| do)|define|meaning of|mean by)\b/i.test(q) || /\bmean\??$/i.test(q);
    if (!m) return null;
    const k = Object.keys(WORDS).find(w => new RegExp('\\b' + w.replace('-', '[- ]?') + 's?\\b', 'i').test(q));
    return k ? { say: () => WORDS[k] } : null;
  };
  const howto = q => word(q) || HOWTO.find(x => x.re.test(q));
  A.askLocal = howto; // away.js "Something else" answers from the same list

  // The app's own answers, sent along so the assistant says the same thing the screens do.
  const appHelp = () =>
    [
      ...HOWTO.map(x => x.t + ' (' + x.href + '): ' + x.say()),
      ...Object.entries(WORDS).map(([k, v]) => k + ': ' + v),
      ...((A.ringSteps && A.ringSteps.stuck) || []).map(x => (Array.isArray(x) ? x.join(': ') : String(x))),
    ]
      .join('\n')
      .slice(0, 8000);
  A.askHelp = appHelp;
  // What the assistant sees: real turns only (no failed tries, and no links).
  const sendable = () =>
    chat
      .filter((m, i) => !m.fail && !(chat[i + 1] && chat[i + 1].fail))
      .map(m => ({ role: m.role, content: m.content }));
  async function send(q, box, input, btn) {
    q = q.trim();
    if (!q) return;
    chat.push({ role: 'user', content: q });
    input.value = '';
    const local = howto(q);
    if (local) {
      chat.push({
        role: 'assistant',
        content: local.say(),
        link: local.href ? { href: local.href, t: local.t } : null,
      });
      draw(box);
      return;
    }
    draw(box);
    const wait = h(
      'div',
      { class: 'item askmsg bot' },
      h('span', { class: 'small muted ask-who' }, A.emote('june', 'thinking', 32), 'Ask'),
      h('p', { class: 'muted' }, 'Thinking…'),
    );
    box.append(wait);
    wait.scrollIntoView({ block: 'end' });
    btn.disabled = true;
    try {
      if (A.demo || !A.sb) {
        chat.push({
          role: 'assistant',
          content: "Ask answers from your store's real data once you sign in. In the demo it can't look anything up.",
          say: q,
        });
        return;
      }
      const now = new Date();
      const { data, error } = await A.sb.functions.invoke('ask', {
        body: {
          messages: sendable(),
          site: S().site,
          today: now.toDateString() + ' ' + now.toTimeString().slice(0, 5),
          appHelp: appHelp(),
        },
      });
      if (error) {
        let j = {};
        try {
          j = await error.context.json();
        } catch (e) {}
        if (j.error === 'limit')
          return chat.push({
            role: 'assistant',
            content:
              "You've used today's " + j.limit + ' questions. It resets tomorrow; the owner can raise the limit.',
            fail: true,
          });
        // Never a silent dead end (bot playtest round 2): keep the question on screen and say where to go now.
        const r = j.error === 'busy' ? {} : await A.fnErr('ask', error, j);
        if (r.fix && S().tier === 'owner') A.fixToast(r);
        // Round 7 (Dec 11): "Ask" was a dead end until the owner switches it on. The question still reaches the owner.
        const kept = j.error !== 'busy' && navigator.onLine !== false && A.knowAsk;
        if (kept) A.knowAsk(q);
        chat.push({
          role: 'assistant',
          content:
            (j.error === 'busy'
              ? 'The assistant is busy right now. Try again in a minute. '
              : navigator.onLine === false
                ? "You look offline, so I can't look that up. "
                : "I can't answer questions like that right now (the owner hasn't switched the assistant on yet). ") +
            (kept ? "I've put your question on the owner's list so it gets answered. " : '') +
            "Money or customer calls (refunds, returns, checks, a lost child, a short drawer) are in Need a decision?, with the owner's own answers. Can't wait? Use I need the owner.",
          link: { href: '#/away', t: 'Need a decision?' },
          fail: true,
          say: kept ? q : '',
        });
        return;
      }
      chat.push({ role: 'assistant', content: data.answer });
      // The assistant says GAP when the store has no written rule for this. The owner gets it on Teach your store.
      if (data.gap && A.knowAsk) {
        A.knowAsk(q);
        chat.push({
          role: 'assistant',
          content: "This one isn't written down for your store yet, so I added it to the owner's list.",
          link: { href: '#/away', t: 'Need a decision?' },
          fail: true,
          say: q,
        });
      }
      A.timing && A.timing.unit(1);
      left = data.limit - data.used;
    } finally {
      btn.disabled = false;
      draw(box);
    }
  }
  // No answer yet, but a customer may be standing there (round 8: "the customer is standing there; a 'what to tell
  // them meanwhile' line would help"). Council check Dec 12 (ai-council/run-2026-12-12-loop): build it, promise
  // "as soon as I can" not "today", label it for when a customer is waiting, and keep the name and number optional.
  function holdLine(m) {
    const who = h('input', {
      type: 'text',
      maxlength: '80',
      'aria-label': 'Their name and number',
      placeholder: 'Name and number (optional)',
    });
    const save = h(
      'button',
      {
        class: 'btn sm ghost',
        type: 'button',
        onclick: () => {
          const c = who.value.trim();
          if (!c) {
            A.toast('Type their name and number first, or skip it.');
            return;
          }
          if (A.knowAsk) A.knowAsk('Call back ' + c + ' about: ' + m.say);
          m.saved = c;
          save.disabled = true;
          save.textContent = 'Saved for the owner ✓';
          who.disabled = true;
        },
      },
      'Save for a call back',
    );
    if (m.saved) {
      who.value = m.saved;
      who.disabled = true;
      save.disabled = true;
      save.textContent = 'Saved for the owner ✓';
    }
    return h(
      'div',
      { class: 'msg' },
      h('b', null, 'If a customer is waiting, say: '),
      A.SAFE_SAY,
      h('div', { class: 'row' }, who, save),
    );
  }
  function draw(box) {
    box.replaceChildren(
      ...(chat.length
        ? chat.map(m =>
            h(
              'div',
              { class: 'item askmsg ' + (m.role === 'user' ? 'me' : 'bot') },
              m.role === 'user'
                ? h('span', { class: 'small muted' }, 'You')
                : h('span', { class: 'small muted ask-who' }, A.emote('june', 'happy', 32), 'Ask'),
              h('p', { style: 'white-space:pre-wrap' }, m.content),
              m.say ? holdLine(m) : null,
              m.link ? h('a', { class: 'btn sm', href: m.link.href }, 'Open ' + m.link.t + ' ›') : null,
            ),
          )
        : [
            h(
              'p',
              { class: 'muted' },
              'Ask anything about the store, the schedule, or how to do something in the app.',
            ),
          ]),
    );
    if (box.lastChild) box.lastChild.scrollIntoView({ block: 'end' });
  }
  function view(v) {
    v.append(
      head(
        'Assistant',
        'Ask a question',
        "Answers come from the store's own data, only what you're allowed to see. It can't change anything.",
      ),
    );
    const box = h('div', { class: 'list asklist' }),
      input = h('textarea', {
        rows: '2',
        maxlength: '1000',
        'aria-label': 'Your question',
        placeholder: 'Type your question',
      });
    const btn = h('button', { class: 'btn', type: 'submit' }, 'Ask');
    const f = h('form', { class: 'row', style: 'align-items:flex-end' }, input, btn);
    f.addEventListener('submit', e => {
      e.preventDefault();
      send(input.value, box, input, btn);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send(input.value, box, input, btn);
      }
    });
    draw(box);
    v.append(
      h(
        'div',
        { class: 'card' },
        box,
        f,
        chat.length
          ? null
          : h(
              'div',
              { class: 'row' },
              EXAMPLES.map(x =>
                h('button', { class: 'btn quiet sm', type: 'button', onclick: () => send(x, box, input, btn) }, x),
              ),
            ),
        h(
          'div',
          { class: 'row' },
          left != null ? h('span', { class: 'small muted' }, left + ' questions left today') : null,
          chat.length
            ? h(
                'button',
                {
                  class: 'linkbtn small',
                  type: 'button',
                  onclick: () => {
                    chat.length = 0;
                    A.route();
                  },
                },
                'New conversation',
              )
            : null,
        ),
      ),
    );
    if (S().tier === 'owner') v.append(limitCard());
  }
  function limitCard() {
    const cur = (S().setup && S().setup.ask && S().setup.ask.perDay) || 30;
    const inp = h('input', {
      type: 'number',
      min: '0',
      max: '500',
      step: '1',
      value: String(cur),
      style: 'max-width:6rem',
      'aria-label': 'Questions per person per day',
    });
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'Daily limit'),
      h(
        'p',
        { class: 'small muted' },
        'How many questions each person can ask per day. You always get at least 100. It runs on Claude Haiku, the low-cost model: a typical question costs well under a cent. You can also set a monthly spending cap in the Anthropic console.',
      ),
      h(
        'div',
        { class: 'row' },
        inp,
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              const n = Math.max(0, Math.min(500, parseInt(inp.value, 10) || 0));
              S().setup.ask = { perDay: n };
              A.save();
              toast('Limit saved: ' + n + ' a day');
            },
          },
          'Save',
        ),
      ),
    );
  }

  A.register({
    id: 'ask',
    name: 'Ask (AI assistant)',
    what: "A chat assistant that answers questions from the store's data and explains how to use the app. Read-only, with a daily question limit per person.",
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { ask: { t: 'Ask', ic: '🙋', render: view } },
  });
})();
