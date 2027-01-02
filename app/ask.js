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
  let chat = []; // {role, content}
  // On the store tablet the conversation belongs to the person tapped in: the next person starts empty (an owner's
  // question about money, and its answer, stayed on the screen for whoever tapped in after them).
  let chatFor = null;
  const freshFor = () => {
    const kw = A.sharedTablet && A.sharedTablet() && A.whoNow(),
      k = kw ? kw.id : '';
    if (k === chatFor) return;
    if (chatFor !== null) {
      chat = [];
      draft = '';
      left = null;
    }
    chatFor = k;
  };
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
    const own = A.situationRule && A.situationRule(id);
    if (own) return own.t;
    const sit = ((window.SSReferee || {}).SITUATIONS || []).find(x => x[0] === id),
      key = (sit && sit[4]) || id,
      mine = A.storeRules && A.storeRules().find(x => x.sid === key),
      start = ((window.SSReferee || {}).RULES || []).find(x => x[0] === key);
    return (
      (mine && mine.rule) || (start && start[2]) || "The store's rule for this is on Need a decision?. Open it below."
    );
  };
  // fixp1 (p01): "declined but the customer says the money was taken" got the plain decline steps, so staff could
  // charge twice. A question about money taken, charged or gone through answers "check Orders first" first.
  const CHARGED =
    /\b(money|payment|it|they|she|he|i|we|card)\b[^?.!]{0,25}\b(was |were |got |been |is )?(taken|charged|went through|gone through|came out)\b|\bdouble[- ]?charg\w*|\bcharged (twice|two times|double)\b/i;
  const PAYWORD = /\b(card|pay\w*|paid|charg\w*|money|declin\w*|tap|chip|bank|receipt|register|reader|twice)\b/i;
  A.askCharged = q => CHARGED.test(String(q || '')) && PAYWORD.test(String(q || ''));
  const HOWTO = [
    {
      re: { test: q => A.askCharged(q) },
      href: '#/ringup/stuck',
      t: 'Ring up a sale',
      say: () =>
        "Check Orders on the register first so you don't charge twice. 1. On the register, tap Orders and find this sale (look at the time). 2. It says Paid? The money went through: don't charge again. Offer the receipt. 3. Not there? It did not go through. Their bank may show a hold for a few days; it drops off by itself. Then try once more, or they pay another way. 4. Two payments for one sale? Write the time and both amounts, and tell the owner.",
    },
    // fixp8 (p20): "author event check in" got personal checks; events answer from events.js (A.eventAsk)
    {
      re: { test: q => !!(A.eventAsk && A.eventAsk.re.test(q)) },
      get href() {
        return A.eventAsk ? A.eventAsk.href() : '#/signups';
      },
      get t() {
        return A.eventAsk ? A.eventAsk.t() : 'Event sign-ups';
      },
      say: () => (A.eventAsk ? A.eventAsk.say() : 'Event sign-ups are in the Menu.'),
    },
    // Round 7 (Dec 11): these went to the wrong answer or nowhere. Each opens the store's rule on Need a decision?.
    ...[
      [
        /\b(owner'?s|boss'?s|manager'?s)\b.*\b(cell|personal|mobile|home|private|own)?\s?(phone|number|cell|line|address)\b|\b(his|her) (cell|personal|private|home) (phone|number|address)\b/i,
        'ownerphone',
      ],
      [
        /\b(uncomfortable|creepy|creep|harass\w*|hitting on|following me|won'?t leave me alone)\b|\b(asks?|asking|wants?)\b.*\b(my|personal) (phone )?(number|address|instagram|snap)\b/i,
        'uncomfortable',
      ],
      [/\b(dogs?|pupp(y|ies)|pets?|cats?|service (dog|animal)|emotional support)\b/i, 'pets'],
      [
        /\b(spill\w*|spilt|leak\w*|puddle)\b|\b(coffee|cocoa|tea|drink|soda|water)\b.*\b(on|over)\b.*\b(books?|floor|shelf|table)\b/i,
        'spill',
      ],
      [/\bdeclined?\b|\bcard (didn'?t|doesn'?t|won'?t) (go through|work)\b/i, 'declined'],
      [
        /\b(low|short|running out|run out|ran out|out)\b[^?.!]{0,12}\b(of |on )?(change|coins?|quarters|dimes|nickels|pennies|ones|small bills|rolls)\b|\bneed (more )?change\b/i,
        'lowchange',
      ],
      [
        /\b(package|parcel|box|delivery|sign|signature)\b.*\b(guest|neighbou?r|tenant|upstairs|rental|not (for )?(us|the store))\b|\b(guest|neighbou?r|tenant|upstairs|rental)\b.*\b(package|parcel|box|delivery|sign|signature)\b/i,
        'notours',
      ],
      [/\b(hold|holds|layaway|lay away|put (it|them|these|books?) (aside|back))\b(?!.*\b(phone|line)\b)/i, 'holds'],
      [/\btax[- ]?exempt\w*|\bexemption\b|\bs-?211\b|\bno (sales )?tax\b/i, 'taxexempt'],
      [/\bgift[- ]?(wrap\w*|receipt)|\bwrap (it|this|them|a gift)\b/i, 'giftwrap'],
      [/\b(film|filming|video|tiktok|youtube|vlog|photo ?shoot|take (photos|pictures))\b/i, 'filming'],
      [/\b(raffle|sponsor\w*|fundraiser|silent auction)\b|\bdonat\w*\b(?!.*\bbooks?\b)/i, 'donation'],
    ].map(([re, id]) => ({ re, sit: id, href: '#/away/' + id, t: 'Need a decision?', say: () => ruleSay(id) })),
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
      sit: id,
      href: '#/away/' + id,
      t: 'Need a decision?',
      say: () => ruleSay(id),
    })),
    // fixp1 (p04): "the manager quit, what did she do every week?" got lessons. The Hand-over writes it down.
    {
      re: /\b(manager|boss)\b[^?.!]{0,30}\b(quit|quits|walked out)\b|\b(manager|boss) (just |has |had )?left( us| the (job|store|company)| without notice)?\s*([,.!?]|$)|\btak(e|ing) over (the|this|a|my) (store|shop|business)\b|\bwhat did (the|our|my|her|his) (old |last |former )?manager do\b|\bhand-?over\b/i,
      href: '#/handover',
      t: 'Hand-over',
      say: () =>
        '1. Open Hand-over and pick "Taking over a store that already runs". 2. Go step by step: hours and weekly jobs, opening and closing, who you buy from, the money. 3. "What only the old manager knew" has the questions to send them.',
    },
    // Dec 27 (a09): "Sam forgot to clock out yesterday" got "Not sure" and Clock in. Managers fix it on Timesheets.
    {
      re: /\b(forg[oe]t\w*|didn'?t|did not|never|missed?)\b[^?.!]{0,30}\bclock(ed|ing)?[- ]?out\b|\bmissed (a |the )?(clock[- ]?outs?|punch(es)?)\b|\bno clock[- ]?out\b/i,
      get href() {
        return A.RANK[S().tier] >= A.RANK.manager ? '#/timesheets' : '#/clock';
      },
      get t() {
        return A.RANK[S().tier] >= A.RANK.manager ? 'Timesheets' : 'Clock in or out';
      },
      say: () =>
        A.RANK[S().tier] >= A.RANK.manager
          ? '1. Open Timesheets. 2. Under "Check these", tap Fix times on that clock-in. 3. Type when they really stopped, and why. 4. Tap Save the fix. The first time stays in the record.'
          : 'Tell the owner or a manager the time you stopped. They fix it on Timesheets, and the first time stays in the record.',
    },
    // Round 13 (Dec 19): "how do I ring up the deposit" got general cash steps.
    {
      re: /\b(ring|take|taking|charge|collect|register|pay|rest|balance)\b.*\bdeposit\b|\bdeposit\b.*\b(register|ring|pick ?up|balance|rest|left)\b/i,
      href: '#/ringup/deposit',
      t: 'Take a deposit',
      say: () =>
        (A.ringSteps
          ? A.ringSteps.deposit.map((x, i) => i + 1 + '. ' + x).join(' ')
          : 'Use Split payment, then Mark as partially paid.') +
        ' At pickup: Orders, the order marked Partially paid, Collect payment.',
    },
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
      re: /\b(card reader|reader|card machine|tap to pay|chip)\b.*\b(down|broken|not working|won'?t|stopped|dead|offline|restart\w*|reboot\w*|froze|frozen|turned off|shut off|went off)\b|\b(power|lights?)\b.*\b(flicker\w*|out|went off|cut)\b.*\b(sale|card|reader|register)\b|\b(can'?t|cannot) take cards?\b/i,
      href: '#/ringup',
      t: 'Ring up a sale',
      // fixp1 (p02): typing a card in follows the owner's Store fact (money.card_by_hand), like the Stuck? steps
      say: () =>
        A.READER.full.replace(/ Keying a card in on the register: only if your store rules say so\./, '') +
        (A.cardByHand && A.cardByHand() === 'no'
          ? " Card only: the owner says don't type cards in."
          : ' Card only: you may type it in on the register (tap Card, then the option to type the card in), with the customer there.') +
        ' More under Stuck? on Ring up a sale.',
    },
    {
      re: /\$?\b(50|100|hundred|fifty)\b.*\b(bill|note)\b|\b(big|large|fake|counterfeit) (bill|bills|money|note)\b/i,
      href: '#/ringup',
      t: 'Ring up a sale',
      say: () =>
        "The drawer may be short on change, so first ask nicely: \"Do you have anything smaller, or a card?\" No? Try to make it work. Check a $50 or $100: feel it, tilt it, check the strip, or use the counterfeit pen if the store has one (Cash training shows how). Leave the bill on top of the drawer until you've counted their change back, then put it under the tray. Can't make change, or it doesn't feel right? Politely say so and offer card instead.",
    },
    // Round 32 (zv162, council r69): "what is my PIN" found Pinterest pins.
    {
      re: /\b(pin|pin number|pin code|passcode)\b(?!.*\b(board|post|pinterest)\b)/i,
      href: '#/clock',
      t: 'Clock in or out',
      say: () =>
        'Your PIN is for clocking in on a shared tablet. The owner or a manager sets it on the Team screen, under your name: ask them now. Forgot it? They can set a new one. Until then, ask them to clock you in, or tell them the time you started. Your own phone, linked to your name, needs no PIN.',
    },
    // Wave 7 (zv310 #2): "where do I put tips" got a buying-budget tip. Tips are staff money, not sales.
    {
      re: /\bgratuit\w*|\b(where|how)\b[^?]*\b(put|log|type|record|enter|count|do)\b[^?]*\btips?\b(?!\s+(for|on|about|to)\b)|\b(card |cash )?tips\b(?!\s+(for|on|about|to)\b)[^?]*\b(tax\w*|books|income|sales|staff|split|pass\w*|paycheck|payroll|go)\b/i,
      href: '#/sales',
      t: "Today's sales",
      say: () =>
        'Tips are not sales. 1. On Today\'s sales, type the total without the tips. 2. Type the tips in "Tips (passed to staff)". 3. Give them to staff the way the owner says. Tips stay out of "for the books" and out of the sales tax.',
    },
    // Wave 6 (zv295): "what is my pay this week" got the owner's "Can I pay my bills?" guide.
    {
      re: /\bmy (pay|paycheck|pay ?check|wages?|hours)\b|\bhow (much|many hours) (have|did|do) i (work|worked|earn|earned|make|made)\b/i,
      href: '#/myhours',
      t: 'My hours and pay',
      say: () =>
        'Open My hours and pay: it shows only your own shifts, hours and pay. On the store tablet, tap your name and PIN first (or tap My hours and pay on your Hi card). Hours look wrong? Use "Forgot to clock in?" on the clock card to ask for a fix.',
    },
    // Round 32 (zv162): selling a gift card (not using one or checking a balance: that is the Gift card balance rule).
    {
      re: /^(?!.*\b(balance|left on|redeem|use|using|pay with|paying with|spend)\b).*(\b(sell|selling|sold|buy|buying|ring|purchase|get|wants?|make)\b.*\bgift ?(card|certificate)s?\b|\bgift ?(card|certificate)s?\b.*\b(for \$|\$\d|sell|buy|ring)\b)/i,
      href: '#/ringup/giftcard',
      t: 'Ring up a sale',
      guide: 'giftcard',
      say: () =>
        'Register has an Add gift card button? Use it. If not: ring it as a Custom sale named "Gift card" with the amount, and turn Charge taxes off for it. Take the payment as usual, fill in one of the store\'s gift cards (amount, date, your initials), and write it down where the owner keeps the gift card list. Not sure where? Tell the owner. Steps under Sell a gift card on Ring up a sale.',
    },
    // Round 14 (Dec 19): two people each paying with their own card.
    {
      re: /\b(two|2|separate|both|different) (cards|credit cards|debit cards)\b|\beach (pay|pays|paying|wants? to pay) (half|their part|a part)\b|\bsplit\b.*\b(between|across) (two|2|them)\b|\bhalf on (one|each|my|her|his|their) card\b/i,
      href: '#/ringup/twocards',
      t: 'Ring up a sale',
      say: () =>
        "Tap Checkout, then Split payment. Tap Card, type the first person's part, tap Accept, and they pay. The register shows what is left: tap Card again and leave that amount as is for the second person. A decline? Try once more or take that part another way. No Split payment button? Ring two separate sales and tell the owner.",
    },
    {
      re: /\b(half|part|split|some)\b.*\b(cash|card)\b.*\b(card|cash)\b|\b(two|both) (ways|payments)\b/i,
      href: '#/ringup',
      t: 'Ring up a sale',
      say: () =>
        'Ring it up, tap Checkout, then Cash and type only the cash part. The register shows what is left: tap Card for that. Only the cash part goes in the drawer.',
    },
    // fixp6 (p13): "owner is away, who decides refunds over my limit?" got the refund answer with no word about the away.
    // It says what the owner set (dates, who's in charge, their note). Over a limit it is still the owner's call.
    {
      re: /\b(owner|boss)\b.*\b(away|gone|out of town|on vacation|not here|unreachable)\b|\bwho('s| is)? (decides|in charge|approves)\b/i,
      href: '#/away',
      t: 'Need a decision?',
      say: () =>
        (A.awayLine ? A.awayLine() : '') +
        "Inside your limits, you decide: Need a decision? shows them. Over a limit it's still the owner's call: send it to them there and tell the customer when to expect an answer.",
    },
    // Bot playtest round 2 (Dec 10): returns and a short drawer were answered nowhere a new person looked.
    {
      // "do we buy used comics for store credit?" is about buying from people, not about returns
      re: /^(?!.*\b(we|you|the store|store) (buy|trade)\b).*\b(return|refund|exchange|no receipt|store credit|money back)\b/i,
      href: '#/away/refund',
      t: 'Need a decision?',
      guide: q => (/\b(exchange|swap)\b/i.test(q) ? 'exchange' : 'return'),
      rule: "Full refund or store credit? That's the owner's rule: the second button opens it, with what you can do on your own.",
      say: () =>
        "Returns and refunds follow the owner's rule. The button below opens the refund answer on Need a decision?: it says what you can do on your own (and up to how much), and logs it for the owner.",
    },
    // Wave 4 (zv282): "how do I give a discount" is a register job first, the limit second.
    {
      re: /\bhow (do|can|should) (i|we|you)\b.*\bdiscount\b/i,
      href: '#/away/discount',
      t: 'Need a decision?',
      guide: 'discount',
      rule: "How much you can give on your own is the owner's limit: the second button shows it.",
      say: () => "Discounts follow the owner's limit. The button below shows how much you can give on your own.",
    },
    {
      re: /\b(drawer|till|cash)\b.*\b(short|over|off|missing|doesn'?t match|wrong)\b|\b(short|over) (in|on) the (drawer|till)\b/i,
      href: '#/away',
      t: 'Need a decision?',
      say: () =>
        "Count it again slowly, bill by bill. Still off? Don't add or take money to fix it: write what happened in " +
        (A.drawerOn() ? 'the note on Cash drawer' : 'the Note for next shift') +
        ", and see Need a decision? (the drawer one) for the owner's rule. Small differences happen; the note is what matters.",
    },
    {
      re: /\b(alarm|door code|(front|back|safe|gate|building) code|forgot (the|a|my) code|keys?|lock(ed)? out|can'?t get in)\b/i,
      href: '#/doors',
      t: 'Door codes',
      say: () =>
        "Open Door codes and tap Show code: it works on your own phone, or with your PIN on the store tablet. Can't get in, or a lost key or an alarm? The steps and who to call are on the same screen, under If you're stuck. Where the key and the alarm panel are is in Opening alone, on Today's checklist (Opening).",
    },
    // Anchor 9 (a09): "leave a note for the owner" got "Not sure" and a note-taking lesson.
    {
      re: /\b(leave|send|write|give|get|pass)\b[^?.!]{0,20}\b(note|message|msg|word|fyi)\b[^?.!]{0,20}\b(owner|boss)\b|\b(tell|message|text|reach|contact|let)\b (the )?(owner|boss)\b/i,
      href: '#/needowner',
      t: 'I need the owner',
      toOwner: true,
      say: () =>
        '1. Open I need the owner. 2. Type your message. 3. Tap Send to the owner. It waits under Asked of you for them. Managers: tick Just so you know when no answer is needed.',
    },
    // w25 (a06): "leave a note for Max for tomorrow morning" went to Notes, which the next shift never sees.
    {
      re: /\b(note|message|tell)\b[^?.!]{0,30}\b(next|morning|evening|closing|opening) (shift|person|crew)\b|\bshift (log|note)s?\b|\bhand ?off note\b|\b(leave|write|pass)\b[^?.!]{0,20}\b(note|message)\b[^?.!]{0,30}\b(tomorrow|tonight|opener|closer|after me)\b/i,
      href: '#/handoff',
      t: 'Note for next shift',
      say: () =>
        '1. Open Note for next shift. 2. Write what they need to know. 3. Tap Pass it on. It shows at the top of Today for the next person until they tap Got it.',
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
  // Round 30 (zv154 flyers -> "Tap Checkout", round 29 zv147 used comics -> refunds; council r61): a "can they / do we"
  // question about something the store has no rule for was answered from one word in it ("register", "store credit").
  // Those come back marked maybe: the screens say "no rule for this yet, sent to the owner" first, and the how-to only
  // as "maybe related". Payment questions ("can they pay with two cards") are not in this list and answer as before.
  const POLICY =
    /\b(?:can|may|could|is it ok(?:ay)?|are (?:we|they) allowed to|should (?:we|i))\b[^?.!]{0,50}?\b(?:leave|put up|post|hang|bring|eat|drink|smoke|vape|film|record|park|borrow|lend|advertise|sell (?:their|his|her|my)|trade|donate|plug|sleep|nurse|sit)(?:s|ing)?\b|\bdo (?:we|you|they) (?:buy|trade|sell|carry|allow|let|do consign|consign|take donations)\b|\b(?:are|is) (?:customers?|people|kids|they|someone|anyone) allowed to\b|\b(?:what'?s|what is) (?:our|the|the store'?s) (?:policy|rule)\b|\bpolicy (?:on|about|for)\b/i;
  const howto = q => {
    const l = word(q) || HOWTO.find(x => x.re.test(q));
    // a store-rule answer (pets, filming, holds…) is the answer to a policy question; only how-tos become maybe.
    // Wave 5: the refund answer is not a rule about the asked thing ("do we buy used comics… store credit?").
    return l && POLICY.test(q) && !l.sit && !l.toOwner ? Object.assign({}, l, { maybe: true }) : l;
  };
  // Wave 4 (zv282, council r122): "how do I do a return" got the rule (can I?) before the steps (how do I?). A "how"
  // question about a register job links Guide me in Shopify POS first and the owner's rule second.
  const HOWQ = /^\s*how\b|\bhow (do|can|should|to)\b|\bsteps?\b|\bwalk me\b/i;
  const guideFor = (q, l) => {
    if (!l.guide || !HOWQ.test(q) || !A.VIEWS.posguide || !A.viewOn('posguide') || !window.SSPosGuide) return null;
    const id = typeof l.guide === 'function' ? l.guide(q) : l.guide,
      g = SSPosGuide.guideById && SSPosGuide.guideById(id);
    return g ? { id, t: g.t } : null;
  };
  A.askPolicy = q => POLICY.test(String(q || ''));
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
  // Round 11 (zv61): a tap on Ask sometimes showed nothing at all (assistant off, offline, or a sync re-render that
  // swapped the screen while the answer was on its way). Now the chat state lives here, not in one screen's elements:
  // "Looking…" shows at once, one question at a time, and after ASK_WAIT with no answer the hold line shows instead.
  const ASK_WAIT = 8000;
  let busy = false,
    live = null, // the chat box on screen now (a re-render makes a new one)
    draft = ''; // wave 3 (zv275): what is typed but not sent survives any re-draw of the screen
  const NO_ANSWER = "I couldn't answer this. It's on the owner's list.";
  async function send(q) {
    q = String(q || '').trim();
    if (!q) return;
    freshFor();
    // Wave 3 (zv275): a typed question must never vanish. While one is on its way, the new one stays in the box.
    if (busy) return toast('One question at a time. Yours stays in the box: tap Ask again when this answer is in.');
    const mine = chat; // an answer that comes in after someone else tapped in stays with the person who asked
    mine.push({ role: 'user', content: q });
    draft = '';
    if (live && live.input) live.input.value = '';
    // Someone hurt, a fire, a threat, or a known scam: that answer comes first, AI or not (stress test, Dec 24).
    const urgent = A.emergency && A.emergency(q);
    if (urgent) {
      const [a, b] = urgent.acts;
      mine.push({
        role: 'assistant',
        content: urgent.t,
        link: a ? { t: a[0], href: a[1] } : null,
        link2: b ? { t: b[0], href: b[1] } : null,
      });
      draw();
      return;
    }
    // k1 (away.js): unsafe at a job, this kind's own topics, the owner's own rules, profit, cover: before any word matching
    const first = A.firstAnswer && A.firstAnswer(q);
    if (first) {
      const [a, b] = first.acts;
      mine.push({
        role: 'assistant',
        content: first.t,
        link: a ? { t: a[0], href: a[1] } : null,
        link2: b ? { t: b[0], href: b[1] } : null,
      });
      draw();
      // k3: the owner's own figures take a moment, then take the place of that line
      if (first.later) {
        const m = mine[mine.length - 1];
        first
          .later()
          .then(r => {
            const [c, d] = r.acts || [],
              to = x => (x ? { t: x[0], href: typeof x[1] === 'string' ? x[1] : x[1].href } : null);
            Object.assign(m, { content: r.t, link: to(c), link2: to(d) });
            draw();
          })
          .catch(() => {});
      }
      return;
    }
    const local = howto(q);
    if (local && !local.maybe) {
      const g = guideFor(q, local);
      mine.push(
        g
          ? {
              role: 'assistant',
              content:
                'Guide me in Shopify POS walks you through it on the register, one step at a time: ' +
                g.t +
                '. ' +
                (local.rule || ''),
              link: { href: '#/posguide/' + g.id, t: 'Guide me: ' + g.t },
              link2: local.href ? { href: local.href, t: local.t } : null,
            }
          : {
              role: 'assistant',
              content: local.say(),
              link: local.href ? { href: local.href, t: local.t } : null,
            },
      );
      // fixp7 (p16): "someone wants to sell us books" opens the buy form first, the owner's rule second
      const buy = !g && local.sit === 'buyused' && A.VIEWS.usedin && A.viewOn('usedin');
      if (buy)
        Object.assign(mine[mine.length - 1], {
          link: { href: '#/usedin/buy', t: "Someone's selling us books" },
          link2: { href: local.href, t: local.t },
        });
      draw();
      return;
    }
    busy = true;
    draw();
    const fail = why => {
      // Every way it can go wrong ends here: the question goes on the owner's list, with a line for a waiting customer.
      // council r83: already waiting from you? Say so instead of a second copy
      const added = A.knowAsk ? A.knowAsk(q) !== false : true;
      mine.push({
        role: 'assistant',
        content:
          (added
            ? ''
            : "You already asked the owner this; it's still waiting under I need the owner > My questions. ") +
          why +
          ' ' +
          NO_ANSWER +
          "\nMoney or customer calls (refunds, returns, checks, a lost child, a short drawer) are in Need a decision?, with the owner's own answers. Can't wait? Use I need the owner.",
        link: { href: '#/away', t: 'Need a decision?' },
        fail: true,
        say: q,
      });
    };
    let timer;
    try {
      if (A.demo || !A.sb) {
        mine.push({
          role: 'assistant',
          content: "Ask answers from your store's real data once you sign in. In the demo it can't look anything up.",
          say: q,
        });
        return;
      }
      // No AI, offline, or this month's AI budget used up: answer from the store's own guides, lessons, courses and
      // know-how (the same search June uses), never an AI. The question still reaches the owner when nothing fits.
      // Wave 3 (zv275): Need a decision? answers count too, and when nothing fits the person is offered
      // "Send it to the owner" instead of a dead end (the customer line folds away: they may be asking for themselves).
      const fromGuides = why => {
        const sits = A.findSituations
          ? A.findSituations(q, 2)
              .filter(x => x.strong >= 1)
              .slice(0, 1)
              .map(x => ({ t: x.t, body: ruleSay(x.id), href: '#/away/' + x.id, label: 'Need a decision?' }))
          : [];
        // the Cash handling course answers every drawer how-to (its cards live on the Cash drawer screens)
        const cash =
          /\b(drawer|cash|float|count(ing)? (in|out))\b/i.test(q) && A.VIEWS.cashtrain && A.viewOn('cashtrain')
            ? [
                {
                  t: 'The Cash handling course',
                  body: 'How to count the drawer in and out, step by step. About 5 minutes.',
                  href: '#/cashtrain',
                  label: 'Cash handling',
                },
              ]
            : [];
        const guides = A.helpSearch ? A.helpSearch(q) : [],
          hits = (/^\s*how\b/i.test(q) ? cash.concat(guides, sits) : sits.concat(cash, guides)).slice(0, 3);
        if (!hits.length)
          return mine.push({
            role: 'assistant',
            content:
              why +
              '. I looked in Training, How we do it here and Need a decision?, and nothing fits this yet. The owner can answer it.',
            link: A.dangerAct ? { t: A.dangerAct()[0][0], href: A.dangerAct()[0][1] } : null,
            send: q,
            fail: true,
          });
        const top = hits[0],
          body = String(top.body || '')
            .split('\n')[0]
            .slice(0, 400);
        mine.push({
          role: 'assistant',
          content:
            'From your guides and rules: ' +
            top.t +
            (body ? '. ' + body : '') +
            (hits.length > 1
              ? '\nAlso close: ' +
                hits
                  .slice(1)
                  .map(x => x.t)
                  .join('; ') +
                '.'
              : ''),
          link: top.href ? { href: top.href, t: top.label || 'Open it' } : null,
        });
      };
      if (A.ai && !A.ai.ready()) return fromGuides(A.ai.why());
      const now = new Date();
      const late = new Promise(res => (timer = setTimeout(() => res({ late: true }), ASK_WAIT)));
      const r = await Promise.race([
        A.sb.functions.invoke('ask', {
          body: {
            messages: sendable(),
            site: S().site,
            today: now.toDateString() + ' ' + now.toTimeString().slice(0, 5),
            appHelp: appHelp(),
          },
        }),
        late,
      ]);
      if (r.late && navigator.onLine === false && A.helpSearch) return fromGuides("You're offline");
      if (r.late)
        return fail(
          navigator.onLine === false ? "You look offline, so I can't look that up." : 'No answer came back in time.',
        );
      const { data, error } = r;
      if (error || !data || data.answer == null) {
        let j = {};
        try {
          j = await error.context.json();
        } catch (e) {}
        if (j.error === 'ai-cap' && A.ai) {
          A.ai.noteCap();
          return fromGuides(A.ai.why());
        }
        if (j.error === 'ai-off') return fromGuides('This store runs without AI');
        if (navigator.onLine === false && A.helpSearch) return fromGuides("You're offline");
        if (j.error === 'limit')
          return mine.push({
            role: 'assistant',
            content:
              "You've used today's " + j.limit + ' questions. It resets tomorrow; the owner can raise the limit.',
            fail: true,
            say: q,
          });
        try {
          const e2 = j.error === 'busy' || !error ? {} : await A.fnErr('ask', error, j);
          if (e2.fix && S().tier === 'owner') A.fixToast(e2);
        } catch (e) {}
        // Round 7 (Dec 11): "Ask" was a dead end until the owner switches it on. The question still reaches the owner.
        // Wave 3 (zv275): not on (or not working)? Answer from Training, How we do it here and Need a decision?.
        if (j.error !== 'busy' && navigator.onLine !== false) return fromGuides("The assistant isn't on");
        return fail(
          j.error === 'busy'
            ? 'The assistant is busy right now. Try again in a minute.'
            : "You look offline, so I can't look that up.",
        );
      }
      mine.push({ role: 'assistant', content: data.answer });
      // The assistant says GAP when the store has no written rule for this. The owner gets it on Teach your store.
      if (data.gap && A.knowAsk) {
        A.knowAsk(q);
        mine.push({
          role: 'assistant',
          content: "This one isn't written down for your store yet, so I added it to the owner's list.",
          link: { href: '#/away', t: 'Need a decision?' },
          fail: true,
          say: q,
        });
      }
      A.timing && A.timing.unit(1);
      if (data.limit != null) left = data.limit - data.used;
    } catch (e) {
      fail(navigator.onLine === false ? "You look offline, so I can't look that up." : 'Something went wrong.');
    } finally {
      clearTimeout(timer);
      busy = false;
      draw();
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
  // Wave 3 (zv275): nothing in the app answers it, so the person decides to send it on (one tap, never lost).
  function sendLine(m) {
    if (m.sent)
      return h(
        'p',
        { class: 'small' },
        'Sent to the owner ✓. The answer shows up under ',
        h('a', { href: '#/needowner' }, 'I need the owner › My questions'),
        '.',
      );
    return h(
      'div',
      { class: 'row asksend' },
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const ok = A.ownerAsk ? A.ownerAsk(m.send, false, true) : A.knowAsk ? A.knowAsk(m.send) !== false : false;
            if (!ok) return toast("Couldn't send it. Try I need the owner.");
            m.sent = true;
            draw();
          },
        },
        'Send it to the owner',
      ),
      h(
        'details',
        { class: 'small' },
        h('summary', null, 'A customer is waiting?'),
        holdLine((m.hold = m.hold || { say: m.send })),
      ),
    );
  }
  function draw() {
    if (!live) return;
    const { box, btn, status } = live;
    box.replaceChildren(
      ...(chat.length
        ? chat.map(m =>
            h(
              'div',
              { class: 'item askmsg ' + (m.role === 'user' ? 'me' : 'bot') },
              m.role === 'user'
                ? h('span', { class: 'small muted' }, 'You')
                : h('span', { class: 'small muted ask-who' }, A.emote('june', 'happy', 32), 'Ask'),
              // wave 4 (zv282): two joined sentences never show "owner.."
              h('p', { style: 'white-space:pre-wrap' }, String(m.content || '').replace(/([^.])\.\.(?!\.)/g, '$1.')),
              m.say ? holdLine(m) : null,
              m.send ? sendLine(m) : null,
              m.link ? h('a', { class: 'btn sm', href: m.link.href }, 'Open ' + m.link.t + ' ›') : null,
              m.link2 ? h('a', { class: 'btn ghost sm', href: m.link2.href }, 'Then: ' + m.link2.t + ' ›') : null,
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
    // Shown under the chat and read out by screen readers: this element stays put, only its words change.
    status.replaceChildren(...(busy ? [A.emote('june', 'thinking', 32), 'Looking…'] : []));
    btn.disabled = busy;
    btn.setAttribute('aria-busy', String(busy));
    if (box.lastChild) box.lastChild.scrollIntoView({ block: 'end' });
  }
  function view(v) {
    freshFor();
    v.append(
      head(
        'Assistant',
        'Ask a question',
        "Answers come from the store's own data, only what you're allowed to see. It can't change anything.",
      ),
    );
    if (A.ai && !A.ai.ready())
      v.append(
        h(
          'p',
          { class: 'small muted' },
          A.ai.why() + ": answers come from your guides, lessons and the store's own know-how. ",
          h('a', { href: A.ai.settingHref }, 'AI help setting'),
        ),
      );
    const box = h('div', { class: 'list asklist' }),
      input = h('textarea', {
        rows: '2',
        maxlength: '1000',
        'aria-label': 'Your question',
        placeholder: 'Type your question',
      });
    // handed over by another screen (Guide me in Shopify POS: "Ask about this step")
    if (A.askDraft) {
      draft = A.askDraft;
      A.askDraft = '';
      setTimeout(() => input.focus(), 50);
    }
    input.value = draft;
    input.addEventListener('input', () => (draft = input.value));
    // Round 11: the first tap on Ask didn't send. Tapping moved focus off the box, a waiting sync re-drew the screen,
    // and the click landed on a button that was gone. Keeping focus in the box on press stops that re-draw.
    const btn = h(
      'button',
      { class: 'btn', type: 'submit', onmousedown: e => document.activeElement === input && e.preventDefault() },
      'Ask',
    );
    const status = h('p', {
      class: 'muted',
      role: 'status',
      'aria-live': 'polite',
      style: 'display:flex;align-items:center;gap:.45rem',
    });
    const f = h('form', { class: 'row', style: 'align-items:flex-end' }, input, btn);
    f.addEventListener('submit', e => {
      e.preventDefault();
      send(input.value);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send(input.value);
      }
    });
    live = { box, input, btn, status };
    draw();
    v.append(
      h(
        'div',
        { class: 'card' },
        box,
        status,
        f,
        chat.length
          ? null
          : h(
              'div',
              { class: 'row' },
              EXAMPLES.filter(x => A.drawerOn() || !/drawer/.test(x)).map(x =>
                h('button', { class: 'btn quiet sm', type: 'button', onclick: () => send(x) }, x),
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
    // Wave 6 (zv295, council r124 A3): only the owner changes the AI limit; everyone else sees one read-only line.
    if (S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner')) v.append(limitCard());
    else
      v.append(
        h('p', { class: 'small muted asklimit' }, 'Questions per person: ' + perDay() + ' a day. The owner sets this.'),
      );
  }
  const perDay = () => (S().setup && S().setup.ask && S().setup.ask.perDay) || 30;
  function limitCard() {
    const cur = perDay();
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
        'How many questions each person on the team can ask per day. You, the owner, always get at least 100, whatever this says. A typical question costs well under a cent. You can also set a monthly spending cap in the Anthropic console (where the AI key was made).',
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
              if (S().tier !== 'owner') return toast('Only the owner changes this.');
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
