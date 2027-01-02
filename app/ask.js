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
      re: /^(?!.*\b(we|you|the store|store) (buy|trade)\b)(?!.*\b(tax returns?|file)\b).*\b(return|refund|exchange|no receipt|store credit|money back)\b/i,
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
  // The first-day questions, matched as a whole so one word can't send them elsewhere ("clock out" found "we ran out of
  // supplies", "did I make money today" found "make something right"). v: the screen it opens; no: what someone hears
  // who can't open that screen. The Ask box on Today (june.js) checks these before the store-rule guesses.
  const rank = () => A.RANK[S().tier] || 0;
  const DAY = [
    {
      re: /\b(?:customers?|someone|somebody|kid|child|person|man|woman|lady|guy|coworker|employee|he|she|they)\b[^?]{0,15}\b(?:hurt|injured|fell(?! (?:in love|for|asleep|behind))|fainted)\b(?!.*\bfeelings?\b)/,
      v: 'away',
      go: 'hurt',
      urgent: true,
      say: () =>
        'If it could be serious, or you are not sure, call 911 first. Then open this: what to do, step by step.',
    },
    {
      re: /^(?:(?:how|where) (?:do|can|should) (?:i|we|you) |i (?:need|want|have) to |can i )?(?:clock|punch)[- ]?(?:me )?(?:in|out)(?: (?:and|or) (?:clock )?(?:in|out))?(?: (?:now|here|for (?:today|lunch|the day)))?$|^time ?clock$|\b(?:take|start|end) (?:a |my )?(?:meal |lunch )?break$/,
      v: 'clock',
      say: () =>
        'On the store tablet, open Clock in or out, type your PIN, then tap Clock in or Clock out. For a meal break, tap Start meal break, and End break when you are back. No PIN yet? The owner or a manager sets it on Team.',
    },
    {
      re: /\b(?:do|happen\w*|on|planned|plan|ready|scheduled) (?:for )?tomorrow$|^(?:what'?s|what is|whats) tomorrow$/,
      v: 'schedule',
      say: () =>
        "Schedule shows who works tomorrow. Dates and events are on Calendar. Each morning, Today's checklist has the opening steps.",
    },
    {
      re: /\bwhen (?:am|do|will) i (?:be )?(?:work|working|scheduled|on)\b/,
      v: 'schedule',
      say: () => 'Your shifts are on Schedule.',
    },
    {
      re: /^(?:how (?:do|can|should) (?:i|we|you) |help me )?(?:open|close)(?: up)?(?: (?:the|my) (?:store|shop))?(?: (?:today|tonight|up|for the (?:day|night)|in the morning|at night))*$|\b(?:opening|closing) (?:check)?(?:list|steps|jobs)\b/,
      v: 'checklists',
      say: () =>
        'Checklists has the opening and the closing steps, in order. Tick each one as you go. The owner or a manager can change the steps there.',
    },
    {
      re: /^(?:did|do|does|are|am|is|have|has|will) (?:i|we|the store|the shop|my store|my shop)\b[^?]{0,20}\b(?:mak(?:e|ing)|made|los(?:e|ing)|lost|turn(?:ing)?|earn(?:ing|ed)?)\b[^?]{0,12}\b(?:money|profit)\b|\bhow much (?:money|profit) (?:did|do|have|are|am) (?:i|we)\b|\b(?:what'?s|what is|show me) (?:my|our|the) profit\b/,
      v: 'money',
      min: 'owner',
      say: () =>
        "Money shows what came in, what went out and what is left so far this month. For one day, Today's sales shows what you took in. One day's sales are not profit yet: the books, rent and pay come out of them.",
      no: 'The owner keeps track of what the store makes. Ask them.',
    },
    {
      re: {
        test: q =>
          /\b(?:how much|what|how many|how well)\b[^?]{0,12}\bdid (?:we|the store|the shop) (?:sell|make|take in|bring in|do)\b|\b(?:yesterday|last week)'?s sales\b|\bsales (?:for |from )?(?:yesterday|last week)\b/.test(
            q,
          ) ||
          (rank() >= A.RANK.owner && /\bhow much did i (?:sell|make|take in|bring in) (?:today|yesterday)\b/.test(q)),
      },
      v: 'sales',
      min: 'manager',
      say: () =>
        "Open Today's sales. It has each day's total, today's and earlier ones. A day with no number yet? Type the total from your register there.",
      no: "The owner and managers see the store's sales. Ask one of them.",
    },
    {
      re: /\bcustomer (?:wants|needs|asked for|is looking for|is asking for) (?:a |an |this |the )?(?:book|title|item|game|thing|something)\b(?: (?:that )?(?:we|i) (?:don'?t|do not) (?:have|carry|stock)| we'?re out of| (?:not|isn'?t) (?:here|in stock|on the shelf))|\b(?:order|get) (?:in )?(?:a |an |one )?(?:book|title|item|game) (?:in )?for (?:a|the|my|this) customer\b|^(?:how (?:do|can) (?:i|we) )?(?:do |take |place |make |start )?(?:a |an )?(?:special|customer) order$/,
      v: 'wantbook',
      or: 'neworder',
      say: () =>
        "Type what they want and when they need it. Take their name and phone number too, so you can tell them when it's in.",
    },
    {
      re: /\b(?:add|invite|set ?up|enter|put in)\b[^?]{0,16}\b(?:employees?|staff(?: member| person)?|workers?|clerks?|cashiers?|managers?|team(?: ?member| ?mate)?s?|new hires?|helpers?)$/,
      v: 'team',
      min: 'manager',
      say: () =>
        'Add them on Team: their name, their level and a PIN. With the PIN they can clock in on the store tablet. Their shifts go on Schedule.',
      no: 'The owner or a manager adds people, on Team. Ask one of them.',
    },
    {
      re: /\bpay (?:my |the |our |an? )?(?:employees?|staff|team|workers?|clerks?|people)$|^(?:how (?:do|can) (?:i|we) )?(?:run|do) payroll$/,
      v: 'payroll',
      min: 'owner',
      say: () =>
        'Payroll works out the pay from the hours they clocked. Check the hours first on Timesheets, then open Payroll.',
      no: 'The owner runs payroll. Ask them.',
    },
    {
      re: /^(?:how (?:do|can|should) (?:i|we|you) )?count (?:in |out |down )?(?:the |my |our )?(?:cash )?(?:drawer|till|register|cash)(?: (?:in|out|down))?$|^(?:where (?:do|can) (?:i|we) )?count (?:the )?money$/,
      v: 'till',
      say: () =>
        'Open Cash drawer. Count in when the day starts and count out when it ends: type how many of each bill and coin, and the app adds them up. New to it? Cash training shows how, in about 5 minutes.',
    },
    {
      re: /^(?:how (?:do|can|should) (?:i|we|you) )?(?:take|accept|run|charge) (?:a |an |the |their )?(?:credit |debit |bank )?cards?(?: payments?)?$/,
      v: 'ringup',
      say: () => {
        const R = A.ringSteps;
        return (
          (R ? 'On the register: ' + R.start[2] + ' Then tap Card, and the customer taps or inserts it.' : '') +
          ' All the steps are on Ring up a sale.'
        ).trim();
      },
    },
    {
      re: /^(?:how (?:do|can|should) (?:i|we|you) |where (?:do|can) (?:i|we) )?(?:add|enter|put in) (?:a |an |my |some |new |the )*(?:books?|products?|items?|stock|inventory|titles?)(?: (?:to|in|into) (?:the |my |our )?(?:store|shop|app|system|stock|inventory))?$/,
      v: 'inventory',
      min: 'manager',
      say: () => 'Inventory is the list of what you sell, with how many you have. Add each book or item there.',
      no: 'A manager or the owner keeps the stock list. To find something for a customer, look it up on the register or check the shelf.',
    },
    {
      re: /\b(?:forgot|forget|lost|reset|change|don'?t (?:know|remember))\b (?:my |the )?(?:app )?password$/,
      say: () =>
        'For this app: on the sign-in screen, type your email and tap Email me a sign-in code. No password needed. Once you are in, the Password button at the top sets a new one. On the store tablet you use your PIN, not a password.',
    },
  ];
  // ---------- plain answers for plain questions (six people with a brand-new store, Jan 2027) ----------
  // One word used to pick the answer: "the bathroom is flooding" got "the restroom is staff only", "can I have Saturday
  // off" got "add a one-off item". These read the whole question and come right after emergencies, on Ask the app
  // (june.js), on this screen and on Need a decision?. Each gives {t, acts:[[label, link]]} or null to let the rest try.
  const low = q =>
    String(q || '')
      .toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\bcan ?not\b/g, "can't")
      .replace(/\s+/g, ' ')
      .trim();
  const on = k => !!(A.VIEWS[k] && A.viewOn(k));
  const link = (t, href) => (on(href.slice(2).split('/')[0]) ? [[t, href]] : []);
  const site = (t, href) => [[t, Object.assign(() => window.open(href, '_blank', 'noopener'), { href })]];
  const lesson = id => {
    const L = ((window.SSBasicsData || {}).lessons || {})[id];
    return L && on('lesson') ? [['Lesson: ' + L.t, '#/lesson/' + id]] : [];
  };
  const isMgr = () => rank() >= A.RANK.manager,
    isOwner = () => S().tier === 'owner',
    boss = () => (isMgr() ? 'the owner' : 'the owner or a manager');
  const toOwner = (label, text) =>
    isOwner() || !A.needOwnerDraft || !on('needowner')
      ? []
      : [[label, Object.assign(() => A.needOwnerDraft(text), { href: '#/needowner' })]];

  // Water coming in, a toilet or sink running over, or where the water shuts off. A spilled drink is its own card.
  const WET =
    /\bwater\b|\bwet\b|\bflood\w*|\btoilet|\bsink\b|\bfaucet|\bpipes?\b|\bceiling|\bplumb\w*|\bleak\w*|\bdripp?\w*/;
  const WATER =
    /\bflood(ed|ing|s)?\b|\boverflow\w*|\b(burst|broken?|leaky|leaking|frozen) pipes?\b|\bpipes? (is |are |has |have |just )?(burst|broke|leak|froze|drip)\w*|\b(toilet|sink|faucet|tap|water)\b[^.?!]{0,25}\b(won'?t (stop|shut|turn)|running over|everywhere|all over|coming (in|out|up|down|through)|pouring|spraying|gushing|leak\w*|clogged|backed up|plugged|stopped up)\b|\bwater (main|valve|shut ?-?off)\b|\b(turn|shut)\w*( off)? (the )?(water|toilet|sink)\b|\b(leak\w*|dripp?(ing|s)?|water)\b[^.?!]{0,30}\b(ceiling|roof|wall|pipe|upstairs|toilet|sink)\b|\b(ceiling|roof|wall)\b[^.?!]{0,20}\b(leak\w*|dripp?\w*|sagg?ing|wet)\b|\bclogged (toilet|sink|drain)\b|\bwater\b[^.?!]{0,20}\b(floor|basement|books|boxes|shelves)\b/;
  const NOTWATER =
    /\b(spill\w*|spilt|coffee|cocoa|tea|soda|bottle|cup|insurance|cover(s|ed)?|book(s)? (on|about)|flood of|orders?|emails?|watercolou?r|plants?|bill)\b/;
  A.waterAsk = q => {
    const s = low(q);
    return (WATER.test(s) || (/\bleak\w*/.test(s) && WET.test(s) && !/\bgas\b/.test(s))) && !NOTWATER.test(s);
  };
  A.waterWhere = () => {
    const n = window.SSShifts && SSShifts.openNote ? SSShifts.openNote() : {};
    return n.water || '';
  };
  const POWER =
    /\b(power|electricity|lights?)\b[^.?!]{0,12}\b(went|gone|is|are|just)\b[^.?!]{0,8}\b(out|off|down|dead)\b|\b(power|electricity) (out|outage|cut|failure)\b|\bno (power|electricity|lights)\b|\bblack ?out\b|\blost power\b/;

  // A child on their own: the steps come before "that sounds hard" (the word "crying").
  const KIDALONE =
    /\b(kid|child|boy|girl|toddler|baby)\b[^.?!]{0,25}\b(alone|by (him|her|them)sel\w+|on (his|her|their) own|no (parents?|grown-?ups?|adults?)|without (a |an |his |her |their )?(parents?|mom|dad|adult)|crying)\b|\b(lost|found a?) ?(little |small )?(kid|child|boy|girl|toddler)\b|\b(son|daughter|kid|child|boy|girl|toddler)\b[^.?!]{0,15}\b(is |has |went |has gone |gone )?(missing|wandered|disappeared)\b|\b(can'?t|cannot|cant) find\b[^.?!]{0,20}\b(son|daughter|kid|child|boy|girl|toddler)\b/;

  // ---- cash handed over: [what it costs, what they gave], from words and numbers ("a 50 and a penny", "two twenties") ----
  const ONES =
      'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
        ' ',
      ),
    TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 },
    COIN = { quarter: 25, dime: 10, nickel: 5, penny: 1, pennie: 1, cent: 1, dollar: 100, buck: 100, single: 100 },
    BILLW = { hundred: 100, fifty: 50, fiftie: 50, twenty: 20, twentie: 20, ten: 10, five: 5, one: 1 },
    num = w => (w in TENS ? TENS[w] : ONES.includes(w) ? ONES.indexOf(w) : /^\d/.test(w) ? +w : w === 'couple' ? 2 : 1);
  const W1 = ONES.slice(1).join('|'),
    WT = Object.keys(TENS).join('|'),
    CASHWORD =
      /\b(change|cash|paid|pays?|paying|gave|gives?|giving|hand(s|ed|ing)?|owes?|bills?|twent(y|ies)|tens|fives|penn(y|ies)|quarters?|dimes?|nickels?)\b/,
    NOTCHANGE =
      /\b(refund\w*|discount\w*|deposit\w*|return\w*|off|percent|limit|split|half|each|invoic\w*|tax|hours?|hourly|rate|wage|salary|minutes|year|old|budget|margin|sold|sales|yesterday|week|month|counterfeit|fake|short|over|drawer|till)\b|\bnet[- ]?\d+\b|%/;
  function cashTokens(s) {
    const out = [],
      re = new RegExp(
        // "two twenties", "2 20s", "a fifty", "3 quarters", "a couple of ones"
        '\\b(a couple of|an?|\\d{1,2}|' +
          W1 +
          ')? ?\\$?\\b(hundred|fifty|fiftie|twenty|twentie|ten|five|one|quarter|dime|nickel|penny|pennie|single)s\\b|' +
          '\\b(\\d{1,2}|' +
          W1 +
          '|a couple of) (100|50|20|10|5|1)s?\\b(?= ?(?:bills?)?)(?<=s|bills?)|' +
          // "twelve sixty", "twenty five", "a fifty", "ten"
          '\\b(?:an? )?(' +
          WT +
          '|' +
          W1 +
          '|hundred)(?:[- ](' +
          WT +
          '|' +
          W1 +
          ')(?:[- ](' +
          W1 +
          '))?)?\\b( (?:dollars?|bucks?|cents?|quarters?|dimes?|nickels?|penny|pennies)\\b)?|' +
          // "a penny", "a dollar"
          '\\ban? (quarter|dime|nickel|penny|dollar|buck|single)\\b|' +
          // "$41.13", "50", ".75", "50 cents"
          '\\$? ?(\\d{1,4}(?:,\\d{3})*(?:\\.\\d{1,2})?|\\.\\d{2})(?![\\d:])( ?(?:dollars?|bucks?|cents?|quarters?|dimes?|nickels?|penny|pennies)\\b)?',
        'g',
      );
    let m;
    while ((m = re.exec(s))) {
      const end = m.index + m[0].length,
        next = (s.slice(end).match(/^ ?([a-z]+)/) || [])[1] || '';
      let c = null;
      const unit = w =>
        COIN[
          String(w || '')
            .trim()
            .replace(/ies$/, 'y')
            .replace(/s$/, '')
        ] || 100;
      if (m[2]) c = (m[1] ? num(m[1].replace(/^a couple of$/, 'couple')) : 1) * (COIN[m[2]] || BILLW[m[2]] * 100);
      else if (m[4]) c = num(m[3].replace(/^a couple of$/, 'couple')) * +m[4] * 100;
      else if (m[5]) {
        const a = m[5] === 'hundred' ? 100 : num(m[5]),
          b = m[6] ? num(m[6]) + (m[7] ? num(m[7]) : 0) : 0;
        // "twenty five" is 25; "twelve sixty" and "eighteen twenty five" are 12.60 and 18.25
        c = !m[6]
          ? a * unit(m[8])
          : a >= 20 && a % 10 === 0 && b < 10 && !m[7]
            ? (a + b) * unit(m[8])
            : b >= 10
              ? a * 100 + b
              : null;
        if (
          !m[6] &&
          !m[8] &&
          m[5] !== 'hundred' &&
          !/^an? /.test(m[0]) &&
          a < 20 &&
          /^[a-z]/.test(next) &&
          !/^(and|for|cash|bill|on|from|give|gave|what|plus)$/.test(next)
        )
          c = null; // "two books"
      } else if (m[9]) c = COIN[m[9]];
      else if (m[10]) {
        c = Math.round(+m[10].replace(/,/g, '') * unit(m[11]));
        if (
          !/[$.]/.test(m[0]) &&
          !m[11] &&
          /^(books?|comics?|items?|copies|copy|volumes?|vols?|people|customers?|things?|issues?|mugs?|st|nd|rd|th|am|pm|x)$/.test(
            next,
          )
        )
          c = null; // "3 books"
      }
      if (c > 0) out.push({ c, i: m.index, end, whole: c % 100 === 0 || !!m[2] || !!m[9] || !!m[11] });
      if (!m[0]) re.lastIndex++;
    }
    return out;
  }
  const TOTAL =
      /\b(owes?|total(s|ed)?|comes? (out )?to|came (out )?to|costs?|price|priced|rang up|rings up|due|it'?s|its|is|was|for|at|buying|bought)\b(?!.*\b(gave|gives?|hand(s|ed)|with|from|out of|paid|using)\b)/,
    GIVEN =
      /\b(gave|gives?|giving|hand(s|ed|ing)?|with|from|out of|using|got)\b(?!.*\b(owes?|total(s|ed)?|comes? to|came to|costs?|for|is|was|it'?s)\b)/;
  // [] no sum asked; [x] only one amount; [total, given]
  A.cashAmounts = q => {
    const s = low(q).replace(/(\d+) ?dollars? and (\d{1,2}) ?cents?/g, (x, d, c) => d + '.' + c.padStart(2, '0'));
    if (!CASHWORD.test(s) || NOTCHANGE.test(s)) return [];
    const groups = [];
    let at = 0;
    cashTokens(s).forEach(t => {
      const gap = s.slice(at, t.i),
        last = groups[groups.length - 1],
        joined =
          last && /^ ?(bills?|coins?|dollars?|bucks?|cash)? ?(,? ?and|,? ?plus|\+|&)( also)?( an?)? ?$/.test(gap);
      at = t.end;
      if (joined && t.whole && last.cue !== 'total' && (last.cue === 'given' || last.whole)) {
        last.c += t.c;
        return;
      }
      const after = s.slice(t.end, t.end + 7);
      groups.push({
        c: t.c,
        whole: t.whole,
        cue: /\bchange (for|from|on) ?(an? )?$/.test(gap)
          ? ''
          : GIVEN.test(gap) || /^ ?(in )?cash/.test(after)
            ? 'given'
            : TOTAL.test(gap)
              ? 'total'
              : '',
      });
    });
    if (groups.length > 2) {
      const T = groups.filter(g => g.cue === 'total'),
        rest = groups.filter(g => g.cue !== 'total');
      if (T.length !== 1 || !rest.every(g => g.whole)) return [];
      return [T[0].c / 100, rest.reduce((a, g) => a + g.c, 0) / 100];
    }
    if (groups.length < 2) return groups.map(g => g.c / 100);
    const [a, b] = groups,
      swap = (a.cue === 'given' && b.cue === 'total') || (!(a.cue === 'total' && b.cue === 'given') && a.c > b.c);
    return (swap ? [b, a] : [a, b]).map(g => g.c / 100);
  };
  A.changeSay = q => {
    const am = A.cashAmounts(q);
    if (!A.changeFor || am.length !== 2) return null;
    const [t, g] = am,
      r = A.changeFor(t, g);
    if (!r) return null;
    A.changePre = { t, g };
    const go = '#/ringup/change',
      acts = link('🧮 Open the change helper', go),
      // the bigger number can be the total: one tap turns it round
      turn = () => {
        A.changePre = { t: g, g: t };
        location.hash = go;
        A.route();
      };
    if (acts.length && t !== g)
      acts.push(['Other way round? (total ' + A.money(g) + ')', Object.assign(turn, { href: go })]);
    const bigBill =
      g >= 50
        ? '\nA $50 or $100 bill? Check it before you give change: feel it, tilt it, look for the strip. Low on small bills? Ask: "Do you have anything smaller, or a card?"'
        : '';
    if (r.short)
      return {
        t:
          'Not enough yet: they are ' +
          A.money(r.short) +
          ' short.\n(Total ' +
          A.money(t) +
          ', they handed you ' +
          A.money(g) +
          '.) Ask for the rest before you close the sale.',
        acts,
      };
    return {
      t:
        'Change: ' +
        A.money(r.change) +
        '\n(Total ' +
        A.money(t) +
        ', they handed you ' +
        A.money(g) +
        '.)' +
        (r.change ? '\nGive: ' + r.parts.join(', ') + '.' : "\nIt's exact: no change.") +
        (r.steps.length
          ? '\nCount it back (say it, or show each piece): "' + A.money(t) + '... ' + r.steps.join('... ') + '."'
          : '') +
        bigBill,
      acts,
    };
  };

  // Who a book is for: the saved holds and wants (everyone at the counter sees those on Customer wants), and for
  // managers and the owner the regulars' series holds too (customer memory, which staff phones never get).
  const WHOFOR =
    /\bwho(?:'s| is| all| else)?(?: that)? (?:wants?|waiting (?:for|on)|asked (?:for|about)|ordered|reserved|collects?|gets|getting|needs?) (?:a |an |the |our |copy of )*(?!to\b)(.+)|\bwho (?:has|have|had) (?:the |a )?(.+?) (?:on hold|held|reserved|on order|put aside)\b|\b(?:is |are )?(?:any ?one|any ?body|some ?one) (?:waiting (?:for|on)|wants?|wanting) (?:a |an |the )*(?!to\b)(.+)|\bwho(?:'s| is)? (?:the |this )?(.+?) (?:on hold|held) for\b/;
  // Round 4 (sky 076): "is there anything held for Ana": what Customer pickup shows under that name, to the same people.
  const HELD =
    /\b(?:anything|something|any (?:books?|comics?|orders?|items?)|an? (?:books?|comics?|orders?|items?|hold)|what(?:'s| is| do we have))\b[^?]{0,20}?\b(?:held|on hold|here|waiting|set aside|put aside|put away|in|ready)?\s*for ([a-z][a-z'. -]{1,40}?)(?: here| today| to pick up| at the counter)?$/;
  function heldFor(q) {
    const t = low(q).replace(/[?.!\s]+$/, ''),
      m = /\b(held|hold|here|waiting|aside|put away|ready|pick ?up|in)\b/.test(t) && HELD.exec(t);
    if (!m || (A.sharedTablet && A.sharedTablet() && !A.whoNow())) return null;
    const ws = m[1].split(/[^a-z']+/).filter(Boolean),
      fits = n => {
        const nw = low(n).split(/[^a-z']+/);
        return ws.every(w => nw.includes(w));
      },
      mine = (((S().people || {}).customers || {})[S().site] || []).filter(c => fits(c.n)),
      reqs = ((S().wants || {}).list || []).filter(
        x => x.site === S().site && x.status === 'new' && x.name && fits(x.name),
      );
    if (!mine.length && !reqs.length) return null;
    const HERE = ['Arrived', 'Customer told', 'Arrived, customer told'],
      hits = [];
    mine.forEach(c =>
      (c.orders || []).forEach(o => {
        if (HERE.includes(o.status) || ['To order', 'Ordered'].includes(o.status))
          hits.push(
            c.n +
              ': ' +
              o.item +
              (+o.price > 0 ? ', ' + A.money(+o.price) : '') +
              (HERE.includes(o.status) ? ' (here)' : o.make ? ' (making it here)' : ' (not here yet)'),
          );
      }),
    );
    reqs.forEach(x => hits.push(x.name + ': ' + (x.title || x.text) + (x.hold ? ' (on hold)' : ' (not ordered yet)')));
    return {
      t: hits.length
        ? hits.map(x => '• ' + x).join('\n')
        : 'Nothing is waiting for ' + mine[0].n + ' right now. ' + (A.heldWaitSay ? A.heldWaitSay() : ''),
      acts: link('📦 Customer pickup', '#/pickup'),
    };
  }
  function whoFor(q) {
    const m = WHOFOR.exec(low(q).replace(/[?.!]+$/, ''));
    if (!m) return null;
    const what = (m[1] || m[2] || m[3] || m[4]).replace(/\b(please|right now|on hold|held|next)\b/g, '').trim(),
      ws = what.split(/[^a-z0-9]+/).filter(w => w && !/^(the|a|an|of|and|new|issues?|vol|volume|book|comic)$/.test(w));
    if (!ws.length || /^(help|off|paid|money|a raise|raise|in charge|working)$/.test(what)) return null;
    if (A.sharedTablet && A.sharedTablet() && !A.whoNow()) return null;
    const fits = t => {
        const tw = low(t).split(/[^a-z0-9]+/);
        return ws.every(w => tw.some(x => x === w || (w.length > 4 && (x === w + 's' || x + 's' === w))));
      },
      hits = [];
    ((S().wants || {}).list || [])
      .filter(
        x =>
          x.site === S().site &&
          x.status === 'new' &&
          (x.name || x.contact) &&
          fits((x.title || '') + ' ' + (x.text || '')),
      )
      .forEach(x =>
        hits.push(
          (x.name || x.contact) +
            ': ' +
            String(x.title || x.text).replace(/^hold:?\s+/i, '') +
            (x.hold ? ' (on hold' + (x.holdUntil ? ' until ' + A.fmtDate(x.holdUntil) : '') + ')' : ' (wants it)'),
        ),
      );
    if (isMgr() && A.custHolds)
      A.custHolds
        .holds()
        .filter(x => !x.off && fits(x.series))
        .forEach(x => {
          const c = A.custHolds.byId(x.cust);
          if (c) hits.push(c.n + ': every new ' + x.series + (x.has ? ' (has up to ' + x.has + ')' : ''));
        });
    const acts = link('🙋 Customer wants', '#/wants').concat(link('📦 Customer pickup', '#/pickup'));
    if (hits.length)
      return {
        t:
          (hits.length === 1 ? '1 person' : hits.length + ' people') +
          ':\n' +
          hits
            .slice(0, 8)
            .map(x => '• ' + x)
            .join('\n') +
          (hits.length > 8 ? '\n…and ' + (hits.length - 8) + ' more.' : ''),
        acts,
      };
    return {
      t:
        'Nobody is down for "' +
        what +
        '" in the app: no hold and no saved request' +
        (isMgr() ? '.' : ' that I can see.') +
        '\nCheck the hold shelf too, in case one was never written down.',
      acts,
    };
  }

  // Reaching the people who make the app. The address is in config.js; the home store has its own people.
  const SUPPORT =
    /\b(customer|tech(nical)?|app|live|phone) support\b|\b(call|talk to|ask|email)\b[^.?!]{0,12}\b(about|for help with) (this|the) (app|program|software|site)\b|\bsupport (number|phone|email|line|team)\b|\bhelp ?(line|desk)\b|\b(talk|speak|chat)\w* (to|with) (a |an |some )?(real |actual |live )?(person|human|somebody|someone|agent|rep)( real)?\b|\breal (person|human)\b|\b(contact|reach|call|email|phone|write to|get (a )?hold of) (you guys|you|downtown stube|stube|support|the (app|developers?|makers?|company)|whoever made|the people who (made?|built|run))|\b(people|person|company|someone|who) (who |that )?(made|makes?|built|runs?) (this|the) (app|program|software|thing|site)\b|\bwho (made|makes|built) this\b|\b(cancel|stop|end|pause|change) (my |the |our |this )?(subscription|free trial|trial|account|plan)\b|\b(report|found) a (bug|problem with the app)\b|\b(this|the) app\b[^.?!]{0,25}\b(broken?|broke|crash\w*|froze|frozen|not work\w*|doesn'?t work|stopped|glitch\w*|wrong|bug\w*)\b/;
  function support(s) {
    const to = A.helpEmail && A.helpEmail();
    if (
      !to ||
      !SUPPORT.test(s) ||
      /\b(customers?|they|she|he|guy|lady|man|woman) (wants?|needs?|asks?|is asking|asked)\b|\b(shopify|square|bank|ingram|vendor|publisher)\b/.test(
        s,
      )
    )
      return null;
    // the billing screen is not in every version of the app: link() gives it only when it is there (the link check reads whole '#/…' words)
    const plan = /\b(subscription|trial|account|plan)\b/.test(s) ? link('Plan and billing', '#/' + 'billing') : [];
    return {
      t:
        (isOwner() ? '' : 'About the store or your shift? Ask ' + boss() + '.\nAbout the app itself: ') +
        (isOwner() ? 'The' : 'the') +
        ' people who make this app answer by email: ' +
        to +
        '\n' +
        A.helpWhat() +
        '\nThere is no phone line.',
      acts: plan.concat(
        [['✉️ Email us', A.helpMailto(S().tier)]],
        isOwner() ? [] : link('I need the owner', '#/needowner'),
      ),
    };
  }

  const MY = /\b(i|me|my|mine|i'?m|i'?ve)\b/,
    DAYW = 'mon|tues?|wed(nes)?|thurs?|fri|satur|sun|sat|thur',
    DAYOFF = new RegExp(
      '\\b(have|take|get|need|want|request|ask(ing)? for|like)\\b[^.?!]{0,40}\\b(off|time off|day off|days off|vacation)\\b(?! (the|a|my|this|sale|price|to)\\b)|\\btime off\\b|\\b(' +
        DAYW +
        ')(day)?s? off\\b|\\bdays? off\\b|\\brequest (a )?vacation\\b',
    ),
    PAYQ =
      /\bwhen\b[^.?!]{0,15}\b(get|be|am|are|do)\b[^.?!]{0,10}\bpaid\b|\b(pay ?day|next (pay ?check|check|pay))\b|\bwhen (is|are|do)\b[^.?!]{0,20}\b(pay ?checks?|pay)\b/,
    RATEQ =
      /\b(my|what'?s my|whats my) (hourly |pay |wage )*(rate|wage|hourly)\b|\bhow much (do|am|will) i (make|get|earn|paid|get paid|getting paid|making)( paid)?\b[^.?!]{0,8}\b(an|per|each|every) hour\b|\bwhat do i (make|earn|get)\b[^.?!]{0,8}\bhour\b/,
    COUNTWRONG =
      /\b(wrong|mis-?|mistake|typo|incorrect|messed up|screwed up|bad number)\w*\b[^.?!]{0,40}\b(count(ed|ing)?|drawer|till|cash|float|start(ing)?)\b|\b(count(ed|ing)?|drawer|till|float)\b[^.?!]{0,40}\b(wrong|mistake|typo|incorrect|messed up|miscount\w*|too (much|many|high|low))\b|\bmis-?count\w*|\btyped\b[^.?!]{0,25}\b(wrong|mistake)\b[^.?!]{0,30}\b(count|drawer|till|cash)\w*/;
  function payAsk(s) {
    const rate = RATEQ.test(s),
      when = PAYQ.test(s) && MY.test(s + (/\b(pay ?day|paycheck)\b/.test(s) ? ' i' : ''));
    if (
      (!rate && !when) ||
      isOwner() ||
      /\b(pay (the|a|my) (staff|bills?|rent|employees?|vendor)|sales tax|invoice)\b/.test(s)
    )
      return null;
    const go = link('My hours and pay', '#/myhours');
    if (A.sharedTablet && A.sharedTablet())
      return {
        t: 'Your pay opens with your PIN on this tablet, so nobody else reads it. Tap My hours and pay, then your PIN.',
        acts: go,
      };
    const r = A.myPay && A.myPay.id && A.rateOn ? +A.rateOn(A.myPay.id, A.isoDay(new Date())) || +A.myPay.rate || 0 : 0,
      out = [],
      PP = A.payPeriods;
    if (rate || r)
      out.push(
        r
          ? 'You make ' + A.money(r) + ' an hour, before taxes.'
          : "Your rate isn't linked to your sign-in yet. " +
              (isMgr() ? 'The owner links it on Team.' : 'The owner or a manager links it on Team.'),
      );
    let day = '';
    if (when && isMgr() && PP && PP.isSet && PP.isSet()) {
      try {
        const now = A.isoDay(new Date());
        for (let i = 0, d = A.addDays(now, -35); i < 12 && !day; i++) {
          const p = PP.periodOf(d);
          if (PP.payday(p) >= now) day = PP.payday(p);
          d = A.addDays(p.end, 1);
        }
      } catch (e) {}
    }
    if (when)
      out.push(
        day
          ? 'The next pay day is ' + A.fmtDate(day) + '.'
          : "The pay day isn't in the app for you to see: ask " + boss() + ' which day it is.',
      );
    return {
      t: out.join('\n') + '\nMy hours and pay shows your hours so far and about what they come to.',
      acts: go.concat(day ? [] : toOwner('Ask which day is pay day', 'Which day do we get paid?')),
    };
  }

  const TEENS =
      /\b(1[3-7])[- ]?(years?[- ]old|year|yrs?|yo)\b|\b(is|are|turned|just|who'?s|aged?) (only )?(1[3-7])\b|\b(teen(ager)?s?|minors?|under ?-?(age|16|18)|high ?school\w*)\b/,
    TEENWORK =
      /\b(work\w*|hours?|late|clos(e|es|ing)|shifts?|schedul\w*|hire|hiring|employ\w*|nights?|past \d|allowed|permit)\b/;
  // Federal hours for teens: dol.gov/agencies/whd/fact-sheets/43-child-labor-non-agriculture (read Jan 1 2027)
  function teens(s) {
    const age = +((s.match(/\b(1[3-7])\b/) || [])[1] || 0);
    if (!isMgr() || !TEENS.test(s) || !TEENWORK.test(s) || /\b(books?|comics?|buy|section|customer)\b/.test(s))
      return null;
    const st = A.teenRule ? A.teenRule() : null,
      young =
        '14 or 15: not past 7 PM (9 PM from June 1 to Labor Day), up to 3 hours on a school day and 18 in a school week.',
      old = '16 or 17: federal law sets no limit on hours, but many states do, above all on school nights.';
    return {
      t:
        (age === 13
          ? 'Under 14: with few exceptions, too young for a store job.'
          : age && age < 16
            ? young
            : age
              ? old
              : old + '\n' + young) +
        '\nIf your state is stricter, the state rule counts. Check it before you put them on a late shift.\nOn Team, mark their age, so the schedule can warn you' +
        (age && age < 16 ? '.' : ' (it checks under 16 only).'),
      acts: (st && st.u ? site(st.nm + "'s rules for minors", st.u) : []).concat(
        link('👥 Team', '#/team'),
        link('📅 Schedule', '#/schedule'),
      ),
    };
  }

  const HELPER =
      '(helper|neighbou?r|friend|nephew|niece|cousin|sister|brother|son|daughter|kid|husband|wife|mom|dad|mother|father|someone|somebody|guy|girl|student|volunteer|worker|employee|family)',
    ISEMP = new RegExp(
      '\\bunder the table\\b|\\boff the books\\b|\\bis (he|she|it|that|this person) (an? )?(employee|contractor|volunteer)\\b|\\b(employee or|contractor or)\\b|\\b1099\\b[^.?!]{0,20}\\b(work|help|staff|employee|person|contractor)|\\b' +
        HELPER +
        's?\\b[^.?!]{0,30}\\b(helps?|works?|working|helping|covers?|minds?)\\b[^.?!]{0,40}\\b(cash|free|allowed|ok(ay)?|legal|employee|paid|pay|books)\\b|\\bpay (my|a|an|the|some) ' +
        HELPER +
        '\\b[^.?!]{0,20}\\b(cash|free|books)\\b',
    );
  const RAMPM =
    /\b(new|first time|brand new|started as|starting as|promoted to|made me|became|now|just) (the |a |an |store |assistant |as )*(manager|boss)\b|\b(started|promoted|hired)\b[^.?!]{0,15}\bmanager\b/;
  const FIRSTDAY =
    /\b(my |it'?s my )?(very )?first (day|shift|week)\b|\bi'?m new( here)?\b|\bjust (started|got hired|got the job)\b|\bi'?m the new (person|hire|girl|guy|clerk|cashier)\b/;
  const TOPICS = [
    s =>
      A.waterAsk(s) && A.situationRule && A.situationRule('water')
        ? (() => {
            const r = A.situationRule('water'),
              st = A.splitSteps ? A.splitSteps(r.t) : { intro: '', steps: [] },
              w = A.waterWhere();
            return {
              t:
                '🚰 Water where it should not be' +
                (w ? '\nWhere the water shuts off here: ' + w : '') +
                '\n' +
                (st.steps.length ? st.steps.map((x, i) => i + 1 + '. ' + x).join('\n') : r.t) +
                (A.textOwnerSay && A.textOwnerSay() ? '\n' + A.textOwnerSay() : ''),
              acts: link('Open the full answer', '#/away/water').concat(
                toOwner('Tell the owner now', 'Water problem at the store: '),
                lesson('leaks'),
              ),
            };
          })()
        : null,
    s =>
      POWER.test(s) && !/\b(register|tablet|ipad|reader|sale|reboot|insurance|bill|flicker\w*)\b/.test(s)
        ? {
            t:
              '💡 The power is out:\n1. Is everyone OK? Use a flashlight or your phone light, no candles. Help people out of dark rooms and off stairs.\n2. Look outside. Dark next door too? It is the whole street: the power company is the one to call.\n3. Only us? Smell burning or see smoke: everyone out, call 911.\n4. Close the drawer and stay by it. Write each cash sale on paper (title, price, time) to ring in later. Never write down a card number.\n5. Tell ' +
              (isOwner() ? 'the team if you open late or close early.' : 'the owner. They decide about closing.') +
              (A.textOwnerSay && A.textOwnerSay() && !isOwner() ? '\n' + A.textOwnerSay() : ''),
            acts: link('Register or tablet won’t work', '#/away/registerdown').concat(
              link('Alarm, lock or power problem', '#/away/building'),
            ),
          }
        : null,
    s => {
      if (!KIDALONE.test(s) || /\b(books?|section|comics?|title|18\+?)\b/.test(s) || !A.situationRule || !on('away'))
        return null;
      const r = A.situationRule('lostchild'),
        alone = /\b(alone|crying|by (him|her|them)|own|no |without)\b/.test(s);
      return {
        t:
          (alone
            ? '🧒 A child on their own:\nStay with them in the open store, where others can see you. Ask their name and who they came with. Keep them inside. No grown-up found in 5 minutes: call 911.\nThe full steps:\n'
            : '🧒 A lost child:\n') + r.t,
        acts: [
          ['Call 911', 'tel:911'],
          ['Open the steps', '#/away/lostchild'],
        ].concat(toOwner('Tell the owner', 'A lost child in the store: ')),
      };
    },
    support,
    heldFor,
    whoFor,
    teens,
    s => (A.cashAmounts(s).length === 2 ? A.changeSay(s) : null),
    payAsk,
    s =>
      !isOwner() &&
      DAYOFF.test(s) &&
      !/\b(customers?|discount|percent|%|\$|sale|price|lights?|alarm|water|sick|drawer|tax|paid|rule|policy|approve|asked|wants)\b/.test(
        s,
      )
        ? {
            t:
              '1. Open Schedule.\n2. Tap "Need time off? Ask here", at the bottom.\n3. Pick the day, or the first and last day, and send it.\nIt goes to ' +
              boss() +
              '. You still work that day until the answer says yes.',
            acts: link('📅 Schedule', '#/schedule'),
          }
        : null,
    s =>
      !isOwner() &&
      /\b(cover|swap|trade|switch|take)\b[^.?!]{0,25}\b(my |a |our )(shift|hours|saturday|sunday|monday|tuesday|wednesday|thursday|friday)\b|\b(swap|trade|switch) shifts?\b/.test(
        s,
      )
        ? {
            t:
              '1. Open Schedule to see who is not working then, and ask them.\n2. They said yes? Both of you tell ' +
              boss() +
              ', so the schedule gets changed.\nUntil it is changed, the shift is still yours. Nobody can? Tell ' +
              boss() +
              ' as early as you can.',
            acts: link('📅 Schedule', '#/schedule').concat(
              toOwner('Tell the owner', 'I need someone to cover my shift on '),
            ),
          }
        : null,
    s =>
      !isOwner() &&
      /\b(i'?m|i am|i'?ll|i will|im|gonna|going to)\b[^.?!]{0,25}\b(be |running )?late\b(?! fees?)/.test(s)
        ? {
            t:
              'Call or text the person in charge now, before your shift starts. Say when you will be there.' +
              (A.textOwnerSay && A.textOwnerSay() ? '\n' + A.textOwnerSay() : '') +
              '\nClock in when you get here, at the real time.',
            acts: toOwner('Tell the owner', 'I am running late. I will be there at ').concat(
              link('📅 Schedule', '#/schedule'),
            ),
          }
        : null,
    s =>
      COUNTWRONG.test(s) && !/\b(customer|change|stock|inventory|books|shelf|box|price)\b/.test(s) && on('till')
        ? {
            t: isMgr()
              ? '1. Count the drawer again now and write down the real total.\n2. Open Drawer counts, find that count, and add a correction with the right number and why. The first number stays on record.\nDon’t move money to make the numbers match.'
              : '1. Count the drawer again now and write down the real total.\n2. Tell ' +
                boss() +
                ' both numbers, the one you typed and the real one. They add the correction.\n3. Don’t add or take money to make it match.\nA wrong number typed in the morning makes the drawer look short or over at closing. Saying so now clears it up. It happens to everyone.',
            acts: (isMgr()
              ? link('🧾 Drawer counts', '#/drawerlog')
              : toOwner(
                  'Tell the owner the right number',
                  'I typed the wrong drawer count. I typed $   . The real total is $   . It was the count at ',
                )
            ).concat(link('💵 Cash drawer', '#/till')),
          }
        : null,
    s =>
      (isMgr() ? RAMPM.test(s) || FIRSTDAY.test(s) : FIRSTDAY.test(s) || RAMPM.test(s)) &&
      !/\b(customer|hire|hiring|sale|order|sales|review)\b/.test(s) &&
      !/\bnew manager\b[^.?!]{0,20}\b(add|login|pin)\b|\b(add|invite|give|train)\b[^.?!]{0,20}\bmanager\b/.test(s) &&
      on('ramp')
        ? {
            t:
              'Start with First days. It is a short plan for someone new: a few small jobs a day, and why each one matters. Tick them off as you go.' +
              (isMgr()
                ? '\nToday shows what needs you right now. Checklists has opening and closing, and Schedule has who works when.'
                : '\nNot sure about something? Ask. Nobody knows this on day one.'),
            acts: link('🧭 First days', '#/ramp').concat(
              link('✅ Checklists', '#/checklists'),
              isMgr() ? link('📅 Schedule', '#/schedule') : link('I need the owner', '#/needowner'),
            ),
          }
        : null,
    // owner and manager questions that were answered from one word
    // No law here: the states differ. What the clock does with a break is the app's own rule (shifts.js brkMin).
    s =>
      !isMgr() &&
      /\b((do|can|when|should) (i|we) (get|take|have|go on)|how long is)\b[^.?!]{0,15}\b(breaks?|lunch)\b/.test(s)
        ? {
            t:
              'Ask ' +
              boss() +
              ' when yours is. Breaks depend on the store, your state and how long you work.\nGoing now? Tap Start meal break on the time clock, and End break when you are back. Under 30 minutes stays paid.',
            acts: link('⏱️ Time clock', '#/clock'),
          }
        : null,
    s =>
      /\b(order|buy|get|need)\b[^.?!]{0,12}\b(bags|tape|receipt paper|register paper|supplies|toilet paper|paper towels)\b/.test(
        s,
      ) &&
      !/\b(customer|book|comic)s?\b/.test(s) &&
      on('away')
        ? {
            t: '🛒 Running low on supplies? This shows how much you may spend without asking, and where to write it down. Keep the receipt.',
            acts: link('🛒 We ran out of supplies', '#/away/supplies'),
          }
        : null,
    s =>
      /\bvoid\b[^.?!]{0,15}\b(sale|order|transaction|item|it)\b|\brang (it|that|something|this)? ?(up )?wrong\b/.test(
        s,
      ) && on('away')
        ? {
            t: 'Not paid yet? Take the item off on the register, or clear the sale and start again.\nPaid already? Then it is a refund: find the sale in the register’s order history and refund it from there, back the way they paid. Write down why.',
            acts: link('↩️ Refund: my limit and the steps', '#/away/refund'),
          }
        : null,
    s =>
      isMgr() && /\b(sales )?tax\b[^.?!]{0,30}\bonline\b|\bonline\b[^.?!]{0,30}\b(sales )?tax\b/.test(s)
        ? {
            t: 'It depends on your state and where the order goes, so check before you guess. The lesson shows how sales tax works. Your state’s tax office can say what it wants for online orders.',
            acts: lesson('salestax'),
          }
        : null,
    // Last pay and when it is due differ by state, so the answer says to check, not a day.
    s =>
      isMgr() &&
      /\b(employee|staff|clerk|cashier|worker|manager|someone|somebody|helper)\b[^.?!]{0,15}\b(quit|quits|is quitting|gave notice|walked out|is leaving)\b/.test(
        s,
      )
        ? {
            t: 'When someone leaves:\n1. Write down their last day.\n2. Give their shifts to someone else.\n3. Take back the key. Change the door code and any password they knew, and turn off their sign-in on Team.\n4. Pay what they earned. Your state sets how soon, and in some it is very soon: check today.',
            acts: link('👥 Team', '#/team').concat(link('📅 Schedule', '#/schedule'), lesson('access')),
          }
        : null,
    s =>
      isMgr() && ISEMP.test(s)
        ? {
            t: 'Most likely an employee. If you decide what they do, when and how, they work for you, even for a few hours, and even when you pay in cash or in books.\nThat means payroll taxes and, in many states, workers’ comp from the first person. Without it, one fall off a ladder can be yours to pay.\nSort it out before their next shift. An accountant can tell you in one call. This is not legal advice.',
            acts: lesson('hiring').concat(
              link('Set up payroll', '#/payrollsetup'),
              site('IRS: employee or contractor?', 'https://www.irs.gov/taxtopics/tc762'),
            ),
          }
        : null,
    s =>
      isMgr() &&
      (/\bworkers?'?s?'? comp\w*/.test(s) ||
        /\b(my )?first (employee|hire)\b|\bhow (do|can) (i|we) hire\b|\bhire (someone|somebody|my first|an? )/.test(
          s,
        ) ||
        /\bhow (do|should|can) (i|we) pay (a|my|an|the) (helper|new hire|part[- ]?timer)\b/.test(s)) &&
      !/\bwants? to (apply|work here)\b/.test(s)
        ? {
            t: 'Before someone’s first shift:\n1. Workers’ comp insurance. Many states want it from the first employee.\n2. A federal number (EIN) and your state’s payroll accounts.\n3. Their I-9 and W-4 forms.\nThen pay them through payroll, never loose cash. The lesson has each step and where to go.',
            acts: lesson('hiring').concat(link('🤝 Hire someone you can trust', '#/hire'), lesson('hiremath')),
          }
        : null,
    // irs.gov/businesses/partnerships (read Jan 1 2027)
    s =>
      isMgr() &&
      /\b(partnership|partners?|co-?owners?|husband|wife|spouse)\b/.test(s) &&
      /\b(tax(es)?|file|filing|return)\b/.test(s) &&
      !/\b(sales tax|book|refund)\b/.test(s)
        ? {
            t:
              'Two kinds of return:\n1. The partnership files one of its own, Form 1065. It says what the store made. The partnership pays no income tax itself.\n2. It gives each partner a Schedule K-1 with their share. Each of you puts that on your own tax return and pays the tax there.\n' +
              (/\b(husband|wife|spouse)\b/.test(s)
                ? 'A married couple can have other choices: ask your accountant.\n'
                : '') +
              'An LLC with two owners is treated as a partnership unless it chose something else. An accountant is worth it for the first one.',
            acts: lesson('structure').concat(
              lesson('incometax'),
              site('IRS: partnerships', 'https://www.irs.gov/businesses/partnerships'),
            ),
          }
        : null,
    s =>
      isMgr() && /\b(llc|s-?corp\w*|sole prop\w*|incorporate|business structure)\b/.test(s) && !/\bbook\b/.test(s)
        ? {
            t: 'A store can run with no LLC: then you and the store are one in the law, and a debt or a lawsuit can reach your own things. An LLC keeps them apart, if you keep the money apart too.\nThe lesson compares the choices in plain words.',
            acts: lesson('structure').concat(link('Start or register a business', '#/govpath')),
          }
        : null,
    s =>
      isMgr() &&
      /\b(need|takes?|steps?|how)\b[^.?!]{0,15}\b(to )?(open|start|opening|starting) (a|my|our|the|up a) (new )?(book ?store|shop|store|business)\b/.test(
        s,
      ) &&
      !/\b(today|morning|tonight)\b/.test(s)
        ? {
            t: 'Two places to start: the papers (a business name, tax numbers, permits, in the right order), and the store itself (money, space, first stock).',
            acts: link('Start or register a business', '#/govpath').concat(
              link('Opening a bookstore', '#/openshop'),
              lesson('licenses'),
            ),
          }
        : null,
    s =>
      isMgr() &&
      /\b(fire|let go|lay off|terminate|write up|write (someone|somebody|him|her|them|an? \w+|[a-z]+) up|written warning|discipline)\b/.test(
        s,
      ) &&
      /\b(someone|somebody|employee|him|her|them|staff|worker|clerk|cashier|write|warning|discipline)\b/.test(s) &&
      !/\b(fire (drill|extinguisher|exit|alarm|code)|caught|catch)\b/.test(s)
        ? {
            t: 'Slowly, and with facts. First a private talk, then a written warning, then a last one, each with what has to change and by when. Use the same steps for everyone.\nExplain a decision helps you find the words. HR files keeps the written record.\nFiring someone over a complaint, an illness or a protected reason is against the law. Not sure? Ask your state labor office first.',
            acts: link('🗣️ Explain a decision', '#/calls').concat(
              link('🗂️ HR files', '#/hr'),
              link('Performance or personal?', '#/fair'),
            ),
          }
        : null,
    s =>
      isMgr() &&
      /\b(employee|staff|clerk|cashier|worker|someone|somebody|he|she|they|guy|girl)\b[^.?!]{0,30}\b(always|keeps?|kept|never|again|every)\b[^.?!]{0,25}\b(late|on time|no[- ]?show)\b/.test(
        s,
      ) &&
      !/\b(customer|payment|pay|deliver\w*|vendor|order|bill)\b/.test(s)
        ? {
            t: 'Talk to them in private first, with the dates and times, and ask what is going on. Say what has to change and by when. Still late? The next step is a written warning, the same one anyone would get.\nTimesheets has the real clock-in times.',
            acts: link('🗣️ Explain a decision', '#/calls').concat(
              link('⏱️ Timesheets', '#/timesheets'),
              link('🗂️ HR files', '#/hr'),
            ),
          }
        : null,
    s =>
      isMgr() &&
      /\b(fix|change|correct|edit|adjust|wrong)\b[^.?!]{0,25}\b(hours|punch\w*|clock[- ]?(in|out)s?|time ?sheet|time ?card)\b/.test(
        s,
      ) &&
      !/\b(store|opening|closing|my|open|google|holiday)\b/.test(s)
        ? {
            t: '1. Open Timesheets.\n2. Find the person and the day, and tap Fix times.\n3. Type the real times and why, and save. The first times stay on record.',
            acts: link('⏱️ Timesheets', '#/timesheets'),
          }
        : null,
    s =>
      isMgr() &&
      /\b(make|create|build|do|write|set up|plan|start|post|publish)\b[^.?!]{0,12}\bschedule\b/.test(s) &&
      !/\b(pay|loan|event|post schedule|social)\b/.test(s)
        ? {
            t: '1. Open Schedule and go to the week you want.\n2. Add a shift: the day, the times and who.\n3. Same as last week? Copy it, then change what is different.\n4. Tell everyone, so each person sees their shifts.',
            acts: link('📅 Schedule', '#/schedule').concat(lesson('schedule')),
          }
        : null,
    s =>
      isMgr() &&
      /\b(box|shipment|delivery|order|package)\b[^.?!]{0,30}\b(missing|short|damaged|crushed|wet|torn)\b|\b(missing|short|damaged)\b[^.?!]{0,25}\b(from|in) (the |our |a )?(box|shipment|delivery|ingram|order)\b|\b(came|arrived) (in )?(damaged|broken|bent|torn|crushed)\b/.test(
        s,
      ) &&
      !/\b(customer|where'?s|water|sale)\b/.test(s)
        ? {
            t: '1. Take photos of the box, the label and what is wrong, before you throw anything out.\n2. Keep the packing slip and mark what is missing or damaged.\n3. Open Report damage: it writes the claim. Most suppliers only take a claim for a short time, so do it today.',
            acts: link('📦 Report damage', '#/damage').concat(lesson('damage'), link('Orders all in?', '#/allin')),
          }
        : null,
    s =>
      isMgr() &&
      /\b(loan|borrow|line of credit|cash advance)\b/.test(s) &&
      /\b(should|can|get|take|need|apply|how)\b/.test(s) &&
      !/\b(book about|customer|library)\b/.test(s)
        ? {
            t: 'Work out first what the payment does to your worst month. Buying stock with what you already sell is often cheaper than borrowing.\nThe first lesson shows what a loan really costs. The second shows when cash is the better way.',
            acts: lesson('loans').concat(lesson('paycash'), link('Loans and capital', '#/loans')),
          }
        : null,
    // A standing order, whatever kind of store is picked (june.js had it for bookstores only)
    s => {
      if (
        !/\bpull ?-?(lists?|box(es)?|files?)\b|\bstanding orders?\b|\bsubscription box\b|\b(save|hold|keep|wants?|set aside|pull)\b[^.?!]{0,20}\b(every|each|all)( the)?( new)? (issues?|volumes?|vols?|comics?|books?)\b/.test(
          s,
        ) ||
        !A.custHolds ||
        !on('whois')
      )
        return null;
      return isMgr()
        ? {
            t: '📌 Series hold (a pull list, or standing order): every new issue or volume of a series, kept for one regular.\n1. Open their card on Who\'s this?. New to you? Add them first.\n2. Under Collects, add the series, then tap "Hold every new volume of …".\n3. When the next one comes in, checking in the box says who it is for. Put it on the hold shelf and text them.',
            acts: link('🙋 Who’s this?', '#/whois').concat(link('📚 Series on the shelf', '#/series')),
          }
        : {
            t: '📌 A pull list (a series hold) is set by a manager or the owner. Write down the customer’s name, phone and the series, and pass it on.',
            acts: toOwner('Send it to the owner', 'A customer wants a pull list. Name:   Phone:   Series: '),
          };
    },
  ];
  A.plainAsk = q => {
    const s = low(q);
    if (!s) return null;
    for (const f of TOPICS) {
      const r = f(s);
      if (r) return r;
    }
    return null;
  };

  // ---------- what people ask about the store and the app itself (round 4, Jan 2027) ----------
  // Five new people asked in their own words and half the answers came from one shared word ("another person" got
  // "a coupon from another store"). Here a question is read as ideas that must all be there (who it is about, what they
  // want done), with the team's own names read as people. Numbers come from the store's own records and only from what
  // this person's level already sees elsewhere. Async: A.storeAsk(q) gives {t, acts, soft} or null. soft: the store's own
  // written answer (Teach your store) goes first when there is one.
  const DAYS7 = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
    MON12 = 'january february march april may june july august september october november december'.split(' '),
    KIN =
      '(?:sister|brother|wife|husband|son|daughter|mom|mother|dad|father|niece|nephew|cousin|friend|partner|aunt|uncle|girlfriend|boyfriend|neighbou?r)',
    JOB =
      '(?:new hires?|employees?|workers?|helpers?|clerks?|cashiers?|staff(?: members?| person)?|team ?members?|coworkers?|managers?|hire)',
    // names that are also plain words: read as a name only with a capital inside the sentence, or right after a word that needs a person
    WORDNAME =
      /^(will|may|mark|bill|art|rose|faith|hope|joy|sky|dot|pat|rob|sue|chip|grace|dawn|june|april|summer|ray|jack|frank|drew|max|penny|ruby|iris|lily|ivy|daisy|autumn|star|rich|guy|gene|page|paige|chase|hunter|mason|cash|price|store|book)$/,
    PERSONCUE =
      /\b(did|does|do|is|was|has|had|can|could|should|for|pay|paid|paying|ask|tell|told|give|gave|and|with|from|add|fire|call|text|let|how|stop|what'?s|approve|owe|change|raise|set|fix|schedule|fire|how'?s)$/,
    day0 = () => A.isoDay(new Date()),
    firstName = n =>
      String(n || '')
        .replace(' (sample)', '')
        .split(' ')[0],
    hrsSay = m => A.fmtHrs(m),
    dShort = d => A.fmtDate(d).replace(/, \d{4}$/, ''),
    clockSay = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
    hmSay = t => {
      const [a, b] = String(t || '').split(':');
      return ((+a % 12 || 12) + (+b ? ':' + b : '') + (+a < 12 ? ' AM' : ' PM')).trim();
    },
    list = xs => xs.map(x => '• ' + x).join('\n'),
    steps = xs => xs.map((x, i) => i + 1 + '. ' + x).join('\n'),
    // a tablet nobody has tapped in on shows no one's own hours, pay or phone numbers
    openTablet = () => !!(A.sharedTablet && A.sharedTablet() && !A.whoNow()),
    shared = () => !!(A.sharedTablet && A.sharedTablet()),
    rows = k => (S().shifts && S().shifts.v === 1 && S().shifts[k] && S().shifts[k][S().site]) || [],
    punchDay = p => (window.SSShifts && SSShifts.dayOf ? SSShifts.dayOf(p.in) : String(p.in).slice(0, 10)),
    isWho = (p, per) => (p.pid ? p.pid === per.id : A.samePerson(p.who, per.n)),
    helpTo = () => (A.helpEmail && A.helpEmail()) || '',
    emailAct = () => (helpTo() ? [['✉️ Email us', A.helpMailto(S().tier)]] : []),
    ownerOnly = (t, draft) => ({ t, acts: toOwner('Ask the owner', draft) });

  // The days a question means: {from, to, label, mk} (mk: a whole month), or null when it names none.
  function spanOf(s) {
    const t = day0(),
      wk0 = A.addDays(t, -new Date(t + 'T12:00:00').getDay()),
      m1 = t.slice(0, 8) + '01',
      mon = (mk, label) => ({
        from: mk + '-01',
        to: mk === t.slice(0, 7) ? t : A.addDays(A.addDays(mk + '-01', 32).slice(0, 8) + '01', -1),
        label,
        mk,
      });
    if (/\byesterday\b|\blast night\b/.test(s))
      return { from: A.addDays(t, -1), to: A.addDays(t, -1), label: 'yesterday' };
    if (/\b(today|tonight|this morning|this afternoon|right now)\b/.test(s)) return { from: t, to: t, label: 'today' };
    if (/\blast week\b/.test(s))
      return {
        from: A.addDays(wk0, -7),
        to: A.addDays(wk0, -1),
        label: 'last week (' + dShort(A.addDays(wk0, -7)) + ' to ' + dShort(A.addDays(wk0, -1)) + ')',
      };
    if (/\bthis week\b|\bso far\b.*\bweek\b/.test(s))
      return { from: wk0, to: t, label: 'this week (since ' + dShort(wk0) + ')' };
    if (/\blast month\b/.test(s)) {
      const mk = A.addDays(m1, -1).slice(0, 7);
      return mon(
        mk,
        MON12[+mk.slice(5) - 1].replace(/^./, c => c.toUpperCase()),
      );
    }
    if (/\bthis month\b/.test(s)) return mon(t.slice(0, 7), 'this month');
    if (/\bthis year\b/.test(s)) return { from: t.slice(0, 5) + '01-01', to: t, label: 'this year', yr: 1 };
    const m = s.match(
      /\b(january|february|march|april|june|july|august|september|october|november|december|(?:in|for|during) may|may 20\d\d)\b(?:,? (20\d\d))?/,
    );
    if (m) {
      const k = MON12.indexOf((m[1].match(/[a-z]{3,}/g) || []).find(w => MON12.includes(w))) + 1,
        y = (s.match(/\b(20\d\d)\b/) || [])[1] || (k <= +t.slice(5, 7) ? t.slice(0, 4) : t.slice(0, 4) - 1),
        mk = y + '-' + String(k).padStart(2, '0');
      return mon(mk, MON12[k - 1].replace(/^./, c => c.toUpperCase()) + (String(y) === t.slice(0, 4) ? '' : ' ' + y));
    }
    const d = s.match(new RegExp('\\b(' + DAYS7.join('|') + ')\\b'));
    if (d) {
      // the last one gone by; storeAsk's schedule answers look ahead themselves
      const back = (new Date(t + 'T12:00:00').getDay() - DAYS7.indexOf(d[1]) + 7) % 7 || 7,
        at = A.addDays(t, -back);
      return {
        from: at,
        to: at,
        label: d[1].replace(/^./, c => c.toUpperCase()) + ' ' + dShort(at),
        day: DAYS7.indexOf(d[1]),
      };
    }
    return null;
  }

  // The question with the team's names read as "somebody": {s, who (team person), me}
  function readWho(q) {
    const raw = String(q || '').replace(/[\u2018\u2019]/g, "'"),
      team = A.teamNow ? A.teamNow() : [],
      mine = low(A.me ? firstName(A.me()) : '');
    let s = low(raw)
        .replace(/[?!.,;:]+(?=\s|$)/g, ' ')
        .replace(/\b(what|how|who|where|when|that|there|it|he|she)s\b/g, "$1's")
        .replace(/\b(can|won|don|didn|doesn|isn|wasn|hasn|haven|couldn|wouldn|shouldn|aren)t\b/g, "$1't")
        .replace(/\bim\b/g, "i'm")
        .replace(/\bwere out\b/g, "we're out")
        .replace(/^ill\b(?= (be|not|need|have))/, "i'll")
        .replace(/\s+/g, ' ')
        .trim(),
      who = null;
    for (const p of team) {
      const n = low(firstName(p.n)).replace(/[^a-z'-]/g, '');
      if (n.length < 2 || n === mine || /^(owner|manager|staff|boss|clerk|team)$/.test(n)) continue;
      const re = new RegExp('\\b' + n.replace(/[-]/g, '\\-') + "(?:'?s)?(?![a-z'-])"),
        m = re.exec(s);
      if (!m) continue;
      if (WORDNAME.test(n)) {
        const cap = new RegExp('\\b' + n.charAt(0).toUpperCase() + n.slice(1) + "(?:'s|s)?\\b").exec(raw),
          inside = cap && cap.index > 0;
        if (
          !inside &&
          !PERSONCUE.test(s.slice(0, m.index).trim()) &&
          !(
            m.index === 0 &&
            /^ ?(is|was|did|didn't|has|hasn't|forgot|can't|can|needs|wants|never|quit|no[- ]?show\w*)\b/.test(
              s.slice(m[0].length),
            )
          )
        )
          continue;
      }
      who = p;
      s = s.replace(re, x => (/s$/.test(x) && !/s$/.test(n) ? "somebody's" : 'somebody'));
      break;
    }
    // "my new hire", "my worker": the one person it can be
    if (!who && isMgr()) {
      const staff = team.filter(p => p.tier !== 'owner' && !A.samePerson(p.n, A.me())),
        m = new RegExp('\\b(?:my|our|the) (?:new |only )?(?:' + JOB + '|' + KIN + "|girl|guy|kid)(?:'s)?\\b").exec(s);
      if (m && !/s$/.test(m[0].replace(/'s$/, '')) && staff.length === 1) who = staff[0];
    }
    return { s, who };
  }

  // Who to ring, by name and number: the store's "Who to text" line, who is in charge today, and the saved contacts
  A.whoCall = roles => {
    const out = [],
      n = window.SSShifts && SSShifts.openNote ? SSShifts.openNote() : {},
      hb = ((S().handbook || {})[S().site] || {}).contacts || [],
      c = A.chargeWho ? A.chargeWho() : '';
    if (c) out.push(c);
    if (n.text && !n.pinHid)
      out.push(String(n.text).replace(/^\s*(please )?(call|text|ring|phone)( or (call|text))?:? /i, ''));
    if (!openTablet())
      hb.filter(x => x.name && roles && roles.test(x.role)).forEach(x =>
        out.push(x.role + ': ' + x.name + (x.phone ? ' ' + x.phone : '')),
      );
    return out;
  };
  const callSay = roles => {
    const l = A.whoCall(roles);
    return l.length
      ? 'Call or text: ' + l.join(' · ') + '.'
      : openTablet()
        ? 'Who to call shows once you tap your name and PIN.'
        : isOwner()
          ? 'No number is saved for your team to call: add it under Opening alone, on Checklists.'
          : 'No number to call is saved in the app. Ask for one before you need it.';
  };
  // the same line after "call 911": a name and a number, never only "the person in charge"
  A.callLine = () => (!isOwner() && A.whoCall().length ? ' ' + callSay() : '');
  const telActs = () =>
    A.whoCall()
      .flatMap(x => x.match(/\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|\b\d{3}-\d{4}\b/g) || [])
      .slice(0, 2)
      .map(x => ['Call ' + x.trim(), 'tel:' + x.replace(/[^\d+]/g, '')]);

  // What one person is recorded as paid in a stretch of days. The owner's pay runs, plus pay typed in Expenses with
  // their name on it; and what the time clock says they earned, said apart.
  function paidTo(per, sp) {
    const runs = ((S().payroll || {}).runs || []).filter(r => {
        const on = (r.paid && r.paid.on) || r.payday;
        return r.site === S().site && r.status === 'paid' && on >= sp.from && on <= sp.to;
      }),
      got = [],
      named = new RegExp('\\b' + firstName(per.n).replace(/[^\w'-]/g, '') + '\\b', 'i');
    runs.forEach(r => {
      const x = (r.rows || []).find(y => y.id === per.id);
      if (!x) return;
      const one = r.rows.length === 1 && r.paid && +r.paid.gross > 0;
      got.push({
        on: (r.paid && r.paid.on) || r.payday,
        amt: one ? +r.paid.gross : +x.gross || 0,
        t: 'pay run ' + dShort(r.start) + ' to ' + dShort(r.end),
      });
    });
    (S().exp || []).forEach(x => {
      if (
        x.site === S().site &&
        x.cat === 'Payroll' &&
        !/^payroll:/.test(String(x.src || '')) &&
        x.date >= sp.from &&
        x.date <= sp.to &&
        named.test((x.payee || '') + ' ' + (x.note || ''))
      )
        got.push({ on: x.date, amt: +x.amt || 0, t: x.note || 'from Expenses' });
    });
    return got.sort((a, b) => a.on.localeCompare(b.on));
  }
  function earned(per, sp) {
    const sh = window.SSShifts;
    if (!sh || !sh.rangeMins || !rows('punches').length) return null;
    const d = sh.rangeMins(S().site, sp.from, sp.to)[sh.keyOf(per)];
    return d
      ? {
          m: Object.values(d).reduce((a, x) => a + x.m, 0),
          ot: Object.values(d).reduce((a, x) => a + x.ot, 0),
          pay: sh.rangePay(per, d).pay,
        }
      : { m: 0, ot: 0, pay: 0 };
  }

  // One person's day, from the clock, the checklist, the drawer and the schedule (managers and the owner)
  function dayOfPerson(per, d) {
    const nm = firstName(per.n),
      sh = rows('sched').filter(x => x.date === d && A.samePerson(x.who || '', per.n)),
      pu = rows('punches').filter(p => p.in && punchDay(p) === d && isWho(p, per)),
      ck = Object.values(((S().shifts || {}).checks || {})[S().site + ':' + d] || {}).filter(
        x => x && x.by && A.samePerson(x.by, per.n),
      ),
      till = ((((S().till || {}).sites || {})[S().site] || {}).sessions || []).filter(
        x => (x.inAt && A.isoDay(new Date(x.inAt)) === d) || (x.closeAt && A.isoDay(new Date(x.closeAt)) === d),
      ),
      ask = (A.askedOpen ? A.askedOpen() : []).filter(
        x => x.by && A.samePerson(x.by, per.n) && A.isoDay(new Date(x.at)) === d,
      ),
      out = [];
    if (sh.length) out.push('On the schedule: ' + sh.map(x => hmSay(x.start) + ' to ' + hmSay(x.end)).join(', '));
    out.push(
      pu.length
        ? 'Time clock: ' +
            pu.map(p => 'in ' + clockSay(p.in) + (p.out ? ', out ' + clockSay(p.out) : ', not out yet')).join('; ')
        : 'Time clock: no clock-in' + (sh.length ? '' : ' and no shift'),
    );
    if (ck.length) out.push('Checklist: ticked ' + ck.length + (ck.length === 1 ? ' step' : ' steps'));
    till.forEach(x => {
      if (A.samePerson(x.who || '', per.n) && x.inTotal != null) out.push('Drawer counted in: ' + A.money(x.inTotal));
      if (x.closeAt && x.diff != null && A.samePerson(x.closedBy || x.who || '', per.n))
        out.push(
          'Drawer counted out: ' +
            (Math.abs(x.diff) < 0.005 ? 'it matched' : A.money(Math.abs(x.diff)) + (x.diff > 0 ? ' over' : ' short')),
        );
    });
    if (ask.length) out.push('Waiting for your answer: ' + ask.length);
    return { t: out, any: pu.length || ck.length, nm };
  }

  // Everything still to send, in the same figures and dates as Money
  async function taxesLeft() {
    const D = A.daySales,
      o = D && D.taxOwed ? await D.taxOwed().catch(() => null) : null,
      parts = o && D.sendParts ? D.sendParts(o) : [],
      pt = D && D.payTaxNow ? D.payTaxNow() : { l: [], emp: 0 },
      due = A.payroll && A.payroll.taxDue ? A.payroll.taxDue() : pt.l || [],
      NM = {
        fed: 'federal payroll deposit',
        wt6: 'Wisconsin withholding',
        uct: 'Wisconsin unemployment',
        sit: 'state income tax held back from pay',
        940: 'Form 940 (federal unemployment)',
        q: 'Form 941 (the payroll report)',
      },
      out = [];
    if (A.noSalesTax && A.noSalesTax()) out.push('Sales tax: none. ' + A.noSalesTaxSay());
    else {
      const st = parts.filter(x => x.k === 'st').map(x => x.t);
      out.push(
        'Sales tax: ' +
          (st.length
            ? st.join(' · ')
            : !o || (o.st && o.st.unknown) || !(A.taxState && A.taxState().picked)
              ? 'not known yet. Pick your state in Setup and set your tax rate first'
              : 'nothing to send right now') +
          '.',
      );
    }
    const pay = due.map(e => {
      const fed = e.k === 'fed' && !e.typed;
      return (
        (NM[e.k] || 'payroll tax') +
        (e.amt >= 0.01 ? ' ' + (e.k === 'q' ? 'about ' : '') + A.money(e.amt) : '') +
        (fed ? " (the store's share; add what you held back from pay)" : '') +
        ' by ' +
        (e.due ? dShort(e.due) : "your state's due date")
      );
    });
    if (pt.emp >= 1)
      pay.push("the store's share on pay since the last pay run: " + A.money(pt.emp) + ', sent with that pay');
    if (pay.length) out.push('Payroll tax: ' + pay.join(' · ') + '.');
    else if ((A.teamNow ? A.teamNow() : []).some(p => p.tier !== 'owner'))
      out.push('Payroll tax: none shows from saved pay runs. Paid someone outside Payroll? It is not counted here.');
    const inc = parts.filter(x => x.k === 'inc').map(x => x.t);
    out.push(
      'Income tax: ' +
        (inc.length
          ? inc.join(' · ').replace(/ \(guess\)/g, ' (our guess)')
          : o && o.known
            ? 'nothing to send right now'
            : 'not known yet. Money works it out once your sales and costs are in') +
        '.',
    );
    return {
      t: '🧾 Still to send:\n' + list(out) + '\nFrom what is typed in the app so far.',
      acts: link('💵 Money', '#/money').concat(link('🧾 Payroll', '#/payroll')),
    };
  }

  const custNames = () => ((S().people || {}).customers || {})[S().site] || [];
  // What is kept or ordered for a customer: saved holds and wants, and special orders where this level sees them
  function heldByName(name) {
    const ws = low(name)
        .replace(/\b(mr|mrs|ms|miss|dr)\b\.?/g, '')
        .split(/[^a-z'-]+/)
        .filter(w => w.length > 1),
      fits = n =>
        ws.length &&
        ws.every(w =>
          low(n)
            .split(/[^a-z'-]+/)
            .includes(w),
        ),
      hit = ((S().wants || {}).list || [])
        .filter(x => x.site === S().site && x.status === 'new' && fits(x.name))
        .map(
          x =>
            x.name +
            ': ' +
            String(x.title || x.text).replace(/^hold:?\s+/i, '') +
            (x.hold ? ' (on hold' + (x.holdUntil ? ' until ' + A.fmtDate(x.holdUntil) : '') + ')' : ' (wants it)'),
        );
    custNames()
      .filter(c => fits(c.n))
      .forEach(c =>
        (c.orders || [])
          .filter(o => !/picked up|cancel|done|refund/i.test(o.status || ''))
          .forEach(o =>
            hit.push(
              c.n +
                ': ' +
                o.item +
                (+o.price > 0 ? ', ' + A.money(+o.price) : '') +
                (/^arrived|^customer told/i.test(o.status || '')
                  ? ' (here)'
                  : o.make
                    ? ' (making it here)'
                    : ' (' + String(o.status || 'not ordered yet').toLowerCase() + ')'),
            ),
          ),
      );
    return hit;
  }

  const stateOffice = () => {
    const ts = A.taxState ? A.taxState() : {},
      x = A.stateTaxHelp && ts.picked ? A.stateTaxHelp(ts.code) : {};
    return {
      ts,
      x,
      name: ts.picked ? ts.label : 'your state',
      act: x.site ? site(x.label + "'s tax office", x.site) : [],
    };
  };
  const myHoursNow = () => {
    const me = A.myPay && A.myPay.id && (A.teamNow ? A.teamNow() : []).find(p => p.id === A.myPay.id);
    return me ? { me, e: earned(me, spanOf('this week')) } : null;
  };

  // Each: [who it is for (1 everyone, 3 managers, 4 the owner), what must be there, what must not, the answer].
  // `all` are the ideas that must all be in the question.
  const has = (s, ...re) => re.every(r => r.test(s));
  const APP =
      /\b(app|this (thing|program|software|site)|downtown stube|subscription|free trial|trial|membership|(my|the|our) (plan|account))\b/,
    CUST = /\b(customers?|lady|man|woman|guy|shopper|visitor|somebody else|someone else|kid|child)\b/,
    NOTAPP =
      /\b(order|event|appointment|shifts?|deliver\w*|sale|hold|class|signing|meeting|card|check|subscription box|series|pull|refund|lease|contract|insurance|book|comic|magazine|ingram|shopify|phone|bag|schedule)\b/,
    HOWDO = /\b(how|where|can i|i want|i need|i'd like|need to|want to|help me|which|way to)\b/,
    SOMEONE = new RegExp(
      '\\b(?:somebody|another (?:person|one|worker|employee|user)|new (?:person|people|worker|employee|user|staff)|other (?:worker|person|employee)|one more (?:person|worker)|(?:my|a|an|the) (?:new |other |second )?(?:' +
        KIN +
        '|' +
        JOB +
        ')|people|staff|employees?|workers?|(?:him|her|them)|users?)\\b',
    );

  const STORE = [
    // ----- hurt: what to do, then who to ring, with names -----
    ({ s }) => {
      if (
        !/\b(fell|falls|fallen|tripped|slipped|hurt|injured|cut|burn(ed|t)|sprained|twisted|bumped|fall down|falling)\b/.test(
          s,
        ) ||
        /\b(feelings?|in love|asleep|behind|sales|prices?|cut (the )?(price|cost|hours|key|boxes?)|off a list|business)\b/.test(
          s,
        )
      )
        return null;
      const mine =
          /\b(i|i've|i'm) (just |have |think i )?(fell|tripped|slipped|hurt|cut|burned|burnt|sprained|twisted|injured|bumped)\b|\bhurt (my|myself)\b|\b(cut|burned|burnt|twisted|sprained) my\b/.test(
            s,
          ),
        other =
          /\b(customers?|someone|somebody|kid|child|person|man|woman|lady|guy|coworker|employee|worker|he|she|they|boy|girl|visitor|neighbou?r|wife|husband|son|daughter|mom|dad|sister|brother|friend)\b[^.?!]{0,30}\b(fell|fall|fallen|tripped|slipped|hurt|injured|cut|burned|burnt|sprained|twisted|bumped)\b/.test(
            s,
          );
      if (!mine && !other) return null;
      const book = A.VIEWS.incidents && on('incidents') ? [['Write down what happened', '#/incidents']] : [];
      if (mine)
        return {
          t:
            '🩹 You got hurt:\n' +
            steps(
              [
                'Bleeding a lot, hit your head, or can’t move it? Call 911.',
                'Stop working and sit down. Don’t finish the job first.',
                isOwner()
                  ? 'See a doctor if it does not ease, and say it happened at work.'
                  : 'Tell the owner today, even if it feels small: when, where and how. ' + callSay(),
                'See a doctor if it does not ease. Say it happened at work. ' +
                  (isOwner()
                    ? 'Ask your insurance agent if your own cover counts for you.'
                    : 'Ask the owner about the store’s insurance for that.'),
              ].filter((x, i) => !(isOwner() && i === 2)),
            ),
          acts: [['Call 911', 'tel:911']].concat(
            telActs(),
            toOwner('Tell the owner', 'I got hurt at work. When: today at   . What happened: '),
            book,
          ),
        };
      return {
        t:
          '🚑 Someone is hurt:\n' +
          steps([
            'Hit their head, bleeding a lot, can’t stand or move it, confused, or you are not sure? Call 911 now. Don’t move them.',
            'Seems fine? Let them sit. Bring the first-aid kit and hand them what they need. Give no medicine.',
            'Keep others away from the spot, and fix what caused it if it is safe.',
            isOwner() ? 'Write down their name, number, the time and what happened.' : callSay(),
            isOwner()
              ? 'Say you are sorry it happened. Don’t say whose fault it was. Your insurance agent is the next call.'
              : 'Write down their name, number, the time and what happened. Don’t say whose fault it was.',
          ]),
        acts: [['Call 911', 'tel:911']].concat(
          telActs(),
          link('A small injury: the steps', '#/away/firstaid'),
          link('What to do next', '#/away/hurt'),
        ),
      };
    },
    // ----- the app itself: cancel, trial, price, a person to reach -----
    ({ s }) => {
      const gone =
        /\b(cancel|unsubscribe|quit (using|this|the)|stop using|stop paying|get rid of|delete my|close my|end my|leave the app|take (my|the|our) (shop|store|business) off|don't want (this|it|the app)( app)?( anymore| any more| no more)?|stop (my|the))\b/.test(
          s,
        );
      if (!gone || !helpTo() || (NOTAPP.test(s) && !APP.test(s)) || CUST.test(s)) return null;
      if (
        !APP.test(s) &&
        !/^(so )?(how|where|can|i want|i need|i'd like)?\b[^.?!]{0,22}\b(cancel|unsubscribe)( (it|this|everything|now|please))*$|\btake (my|the|our) (shop|store|business) off\b|\bdon't want (this|it) (anymore|any more|no more)$/.test(
          s,
        )
      )
        return null;
      if (!isOwner())
        return ownerOnly(
          'The owner decides about this app and its plan. Something about your own shift or a customer order? Ask again with a few more words.',
          'About the app: ',
        );
      const bill = link('Plan and billing', '#/' + 'billing');
      return {
        t:
          (bill.length
            ? 'You can see and cancel your plan on Plan and billing.'
            : 'To cancel, email us and we do it with you: ' + helpTo() + '.') +
          '\nFirst take a copy of everything that is yours: Backups and download.\nMeant an event or an order? Say which, and I will show you that.',
        acts: bill.concat(emailAct(), link('💾 Backups and download', '#/backups')),
      };
    },
    ({ s }) => {
      const bill = link('Plan and billing', '#/' + 'billing'),
        trial = /\b(free )?trial\b/.test(s) && !/\b(court|book|lawsuit|size)\b/.test(s),
        price =
          /\b(how much|what|price|cost)\b/.test(s) &&
          (/\b(this|the) (app|thing|program|software|site|subscription)\b/.test(s) ||
            /\b(this|it|you) (cost|charge)\b.*\b(a|per|each|every) (month|year)\b/.test(s)) &&
          /\b(cost|costs|price|pay|charge|how much is)\b/.test(s),
        when =
          /\b(you|app) (guys )?(charge|bill|take)\b[^.?!]{0,20}\b(me|my|card|money|us)\b|\b(my|our) (next )?(bill|payment) for (this|the) app\b|\bwhen (will|do|am) (i|you|we) (be |get )?(charged|billed|charge)\b|\bupdate my (card|payment)\b/.test(
            s,
          );
      if ((!trial && !price && !when) || CUST.test(s) || !helpTo()) return null;
      if (!isOwner())
        return ownerOnly('Only the owner sees what the app costs and when it is billed.', 'About the app’s plan: ');
      return {
        t: bill.length
          ? 'The end of your trial, the price and your card are on Plan and billing.'
          : 'The end of your trial, the price and the card are not on a screen in the app yet, so I won’t guess. Email us and we tell you: ' +
            helpTo() +
            '.',
        acts: bill.concat(emailAct()),
      };
    },
    ({ s }) =>
      /\b(need|send|get me) (some )?help( (now|right now|please|asap|fast))+\b|^(help|sos|urgent)( me)?( (now|please))*$/.test(
        s,
      )
        ? {
            t:
              'Someone hurt or in danger? Call 911 now.\nA customer waiting? Need a decision? has the everyday answers.\n' +
              (isOwner()
                ? helpTo()
                  ? 'The app itself? A person answers by email: ' + helpTo()
                  : 'Type what is happening and I will look.'
                : callSay()),
            acts: [['Call 911', 'tel:911']].concat(
              link('Need a decision?', '#/away'),
              isOwner() ? emailAct() : telActs().concat(link('I need the owner', '#/needowner')),
            ),
          }
        : null,
    ({ s }) =>
      /\b(my|our|the store's|customers?'?|is it|is this|data|information|info|records)\b/.test(s) &&
      /\b(safe|private|secure|sell my|who can see)\b/.test(s) &&
      /\b(information|info|data|records|private|app)\b/.test(s) &&
      !/\b(address|customer wants)\b/.test(s)
        ? {
            t:
              'Each person signs in as themselves and sees only what their level allows: Front desk never sees sales, costs or other people’s pay.' +
              (isOwner()
                ? '\nMake it safer: turn on two-step sign-in, and download a copy of your records now and then.' +
                  (helpTo() ? '\nA question about how it is kept? ' + helpTo() : '')
                : ''),
            acts: link('🛡️ Sign-in safety', '#/safety').concat(
              isOwner() ? link('💾 Backups and download', '#/backups') : [],
              isOwner() ? emailAct() : [],
            ),
          }
        : null,
    ({ s }) =>
      /\b(without|no|lose|lost|when) (the )?(internet|wi-?fi|signal|connection)( (is|goes) (out|down|off))?\b|\boffline\b/.test(
        s,
      ) && !/\b(customer|sale|password|reader|card|register|ring)\b/.test(s)
        ? {
            t: 'Partly. With no internet the app shows what this device last saw. What you type stays on this device and goes out once the signal is back. Keep the app open until the bar at the top says it is sent.\nAnything that needs the web (emails, invites, looking up a barcode) waits.',
            acts: [],
          }
        : null,
    ({ s }) =>
      /\b(letters?|text|words|font|print|writing|screen)\b/.test(s) &&
      /\b(bigger|larger|too small|so small|tiny|can't (read|see)|size|zoom|increase)\b/.test(s) &&
      !/\b(customer|label|tag|sign|poster|receipt|paper)\b/.test(s)
        ? {
            t: 'The app follows your device:\n• Computer: hold Ctrl (Cmd on a Mac) and press + . Press - to go back.\n• Phone or tablet: open your browser’s menu and look for the text size or zoom.',
            acts: [],
          }
        : null,
    ({ s }) =>
      /\b(spanish|espa(n|ñ)ol|french|chinese|vietnamese|arabic|hmong|other language|my language|translate|language)\b/.test(
        s,
      ) &&
      /\b(app|speak|change|use|see|read|put|translate|switch)\b/.test(s) &&
      !/\b(book|books|customer|comic|section)\b/.test(s)
        ? {
            t: 'The app is written in English only. Your browser can often translate it: open the browser’s menu and look for Translate. You can also type your question here in short, simple words.',
            acts: emailAct(),
          }
        : null,
    ({ s }) =>
      /\b(turn off|stop|quiet|mute|silence|disable|too many|no more)\b/.test(s) &&
      /\b(beep\w*|buzz\w*|ding\w*|notifications?|notices|alerts?|sounds?|noise)\b/.test(s)
        ? {
            t: '1. In your phone’s Settings, open Notifications.\n2. Find this app (or your browser) and switch its notices or sound off.\nYou may then miss a message about your shift, so look at Today when you start.',
            acts: link('🔔 Alerts', '#/alerts'),
          }
        : null,

    // ----- at the register, in the other words people use -----
    ({ s }) => {
      const l =
        /\b(card|credit card) (machine|thing|terminal|pad)\b/.test(s) &&
        /\b(not|isn't|won't|doesn't|stopped|broke\w*|down|dead|frozen|froze)\b/.test(s)
          ? HOWTO.find(x => x.re instanceof RegExp && x.re.test('card reader down'))
          : null;
      return l ? { t: l.say(), acts: [['Open ' + l.t, l.href]] } : null;
    },
    ({ s }) =>
      /\b(fake|counterfeit|phony|not real)\b/.test(s) &&
      /\b(bills?|money|cash|\$?(5|10|20|50|100)s?|twenty|ten|fifty|hundred)\b/.test(s) &&
      !/\b(book|comic|review|signature)\b/.test(s)
        ? {
            soft: 1,
            t: steps([
              'Stay friendly. They may not know. Don’t accuse anyone.',
              'Check it: feel it, tilt it, look for the strip, or use the counterfeit pen if the store has one.',
              'Still not sure? Say: “I can’t take this one. Do you have another bill, or a card?”',
              'You feel unsafe? Let it go. A threat: call 911.',
              isOwner()
                ? 'Already in the drawer? Keep it apart and ask your bank.'
                : 'Already in the drawer? Keep it apart and tell ' + boss() + ' today.',
            ]),
            acts: toOwner('Tell the owner', 'I think we got a fake bill. Time:   Amount: '),
          }
        : null,
    ({ s }) => {
      if (!on('gift')) return null;
      const card =
          /\b(gift ?cards?|gift certificates?)\b/.test(s) &&
          /\b(sell|sale|enter|ring|make|add|new|buy|buys)\b/.test(s) &&
          !/\b(use|balance|left|return|refund|lost|old|owe|tax|expire\w*|online|event)\b/.test(s),
        cred = /\b(give|issue|make|add|put)\b[^.?!]{0,20}\bstore credit\b/.test(s);
      if (!card && !cred) return null;
      return {
        t:
          steps([
            'Open Gift card or store credit and start a new one.',
            card
              ? 'Type the amount. Take the money at the register.'
              : 'Type the amount and whose it is' +
                (isOwner() ? '.' : '. For a return, stay inside the owner’s refund limit.'),
            'Save it and give them the number.',
          ]) +
          (card && isMgr()
            ? '\nSelling a card is not income yet: it is money the store owes until the card is used.'
            : ''),
        acts: link('🎁 Gift card or store credit', '#/gift/new').concat(
          card ? [] : link('↩️ Refund: my limit', '#/away/refund'),
        ),
      };
    },
    ({ s }) => {
      const r =
        /\b(do|if|would|are) (we|you|the store|i) (buy|buying|take|accept)\b[^.?!]{0,16}\b(books?|comics?|games?|trade-?ins?|used)\b/.test(
          s,
        ) &&
        A.situationRule &&
        A.situationRule('buyused');
      return r
        ? {
            t: '📦 ' + r.t,
            acts: link('Open the full answer', '#/away/buyused').concat(link('📚 Price used books', '#/usedin')),
          }
        : null;
    },
    // ----- getting in: sign-in, PIN, the door -----
    ({ s }) => {
      const door =
          /\bhow (do|can|will) i (get|go) in(side)?( (the )?(store|shop|building|tomorrow|in the morning|there|when \w+( \w+)*))*$|\b(get|getting|let) (myself |me )?in(to)? the (store|shop|building|door)\b|\bwhere('s| is| are|'re)? (the |my )?(store |shop |front door |back door )?keys?\b|\bopen the (front |back )?door\b|\bwho has the keys?\b/.test(
            s,
          ),
        alarm =
          /\balarm\b/.test(s) &&
          /\b(code|where|turn (it )?off|how|disarm|number|set|panel)\b/.test(s) &&
          !/\b(going off|won't|ringing|fire|broken|company)\b/.test(s);
      if ((!door && !alarm) || CUST.test(s)) return null;
      const n = window.SSShifts && SSShifts.openNote ? SSShifts.openNote() : {},
        out = [];
      if (openTablet())
        return {
          t: 'How to get in is under Opening alone, on Checklists. Tap your name and PIN to see who to text.',
          acts: link('✅ Checklists', '#/checklists'),
        };
      if (n.key) out.push('Getting in: ' + n.key);
      if (n.panel) out.push('Alarm: ' + n.panel);
      if (!out.length)
        return {
          t:
            'How to get in is not written down yet. ' +
            (isMgr()
              ? 'Write it once under Opening alone, on Checklists, so whoever opens can read it.'
              : 'Ask before your shift, not at the door. ' + callSay()),
          acts: link('✅ Checklists', '#/checklists').concat(
            link('🔐 Door codes', '#/doors'),
            toOwner('Ask the owner', 'How do I get in when I open?'),
          ),
        };
      return {
        t:
          '🔑 From Opening alone:\n' +
          list(out) +
          '\nAny code itself is on Door codes, never in a chat.' +
          (isOwner() ? '' : '\nStuck outside? ' + callSay()),
        acts: link('🔐 Door codes', '#/doors').concat(
          link('✅ Checklists', '#/checklists'),
          isOwner() ? [] : telActs(),
        ),
      };
    },
    ({ s, who }) => {
      const log =
          /\b(sign|log|get|signed|logged|logging|signing|getting)[- ]?(in|on|into)\b(?! (the )?(store|shop|building|door|trouble|stock))|\blog ?in\b|\bsign ?in\b|\bclock in\b(?=.*\b(no|without|doesn't have)\b)|\b(enter|use|open) (the |this )?app\b/.test(
            s,
          ),
        bad =
          /\b(can't|cannot|no can|can not|won't|unable|trouble|not able|doesn't|isn't|problem|locked|stuck|without|no email|how|not open|help|forgot)\b/.test(
            s,
          ),
        dev =
          /\b(app|it)\b[^.?!]{0,20}\b(not open\w*|won't open|doesn't open|not work\w*|isn't opening)\b[^.?!]{0,20}\bphone\b|\b(another|new|different|other|second) (phone|device|tablet|computer|laptop)\b|\bphone (died|broke|is broken|got lost|was stolen)\b|\blost my phone\b|\b(on|use) (her|his|their|my|somebody's) (own )?(new )?phone\b/.test(
            s,
          );
      if (CUST.test(s) && !who) return null;
      if (who && isMgr() && bad && (log || /\b(pin|password|passcode|code)\b/.test(s))) {
        const nm = firstName(who.n),
          p = /\b(no|without|doesn't have|don't have|hasn't got) (an? )?e-?mail\b/.test(s)
            ? {}
            : ((S().pay || {}).people || {})[who.id] || {};
        return {
          t:
            '🔑 ' +
            nm +
            ' can’t get in:\n' +
            steps(
              [
                p.email
                  ? 'Their sign-in email is ' + p.email + '. Wrong? Change it under their name on Team.'
                  : 'No sign-in email is saved for ' +
                    nm +
                    '. They can still clock in on the store tablet with a PIN: Team, Set a PIN. To use their own phone, add their email there.',
              ].concat(
                p.email
                  ? [
                      'They open the app, type that email and tap Email me a sign-in code. No password needed. Ask them to check spam.',
                      'Still no? On Team, under ' + nm + ', tap Send invite again.',
                      'On the store tablet they use their PIN. Too many wrong tries make it wait 15 minutes: Team, Unlock PIN entry.',
                    ]
                  : ['Too many wrong PINs on the tablet? It waits 15 minutes: Team, Unlock PIN entry.'],
              ),
            ),
          acts: link('👥 Team', '#/team').concat(emailAct()),
        };
      }
      if (dev && !/\b(reader|ring|number|answer|customer)\b/.test(s))
        return {
          t:
            'Any phone, tablet or computer works:\n' +
            steps([
              'Open the same web address in its browser' +
                (window.STUBE && STUBE.other && STUBE.code ? ', and type the store code: ' + STUBE.code : '') +
                '.',
              'Type your own email and tap Email me a sign-in code.',
              'Each person needs their own sign-in. ' +
                (isMgr()
                  ? 'Not on the team yet? Add them on Team first.'
                  : 'Ask ' + boss() + ' if yours does not work.'),
            ]) +
            (/\b(lost|stolen)\b/.test(s)
              ? '\nPhone lost or stolen? ' +
                (isOwner() ? 'Change your password once you are in.' : 'Tell the owner today.')
              : ''),
          acts: isMgr()
            ? link('👥 Team', '#/team').concat(emailAct())
            : toOwner('Tell the owner', 'I can’t open the app on my phone: '),
        };
      if (
        (log && bad && !/\b(clock|punch)/.test(s)) ||
        (/\b(forgot|lost|don't (know|remember)|what's|reset|change)\b/.test(s) &&
          /\b(my|the) (pin|code|password|passcode)\b/.test(s) &&
          !/\b(alarm|door|wi-?fi|safe|gift)\b/.test(s))
      )
        return {
          t:
            'Which one?\n• The app: type your email on the sign-in screen and tap Email me a sign-in code. No password needed.\n• Your PIN on the store tablet: ' +
            (isMgr() ? 'set a new one under your name on Team.' : 'the owner or a manager sets a new one on Team.') +
            '\n• The door or the alarm: Door codes' +
            (isOwner() ? ', and Keys and access says where each code is kept.' : ', or the person in charge.') +
            (isMgr() ? '' : '\n' + callSay()),
          acts: link('🔐 Door codes', '#/doors').concat(
            isMgr() ? link('👥 Team', '#/team') : toOwner('Ask the owner', 'I can’t sign in: '),
            isOwner() ? emailAct() : [],
          ),
        };
      return null;
    },
    ({ s }) =>
      /\b(wi-?fi|internet) ?(password|code|name|key)?\b/.test(s) &&
      /\b(what's|what is|password|code|which|name)\b/.test(s) &&
      !/\b(down|out|broken|slow|not working|won't|stopped|without)\b/.test(s)
        ? {
            soft: 1,
            t:
              'The wifi password is not kept in this chat. ' +
              (isOwner()
                ? 'Keys and access can say where you keep it. Want your team to find it? Write it once in How we do it here.'
                : 'Ask ' + boss() + '. ' + callSay()),
            acts: isOwner()
              ? link('🗝️ Keys and access', '#/access')
              : toOwner('Ask the owner', 'What is the wifi password?'),
          }
        : null,

    // ----- the team: add, schedule, hours, pay -----
    ({ s }) =>
      /\b(add|put|set ?up|invite|get|enter|make|sign ?up|create)\b/.test(s) &&
      SOMEONE.test(s) &&
      (/\b(another|new|other|one more|second) (person|people|one|worker|employee|user|staff|helper|clerk|manager|account|login)\b/.test(
        s,
      ) ||
        /\b(on|in|into|to|here|app|team|clock in|log ?in|sign ?in|account|access)\b/.test(s) ||
        /\badd (somebody|people|staff|employees?|workers?|my|a|an|the)\b/.test(s)) &&
      !/\b(shifts?|schedul\w*|hold|waitlist|order|vendor|sign-?ups?|event|customer|wants (?!to (?:help|work))|can't|cannot|no can|paid?|mad|angry|money|paperwork|papers?|tax\w*|refund|number|hours|time|off|review|file|home|back|out|late|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|break|fired?)\b/.test(
        s,
      )
        ? isMgr()
          ? {
              t:
                'Add them on Team:\n' +
                steps([
                  'Open Team and go to Add someone.',
                  'Type their name, their role, their pay and a PIN (4 to 6 digits).',
                  'Add their email if they have one: they get an invite and can clock in on their own phone. No email? They clock in on the store tablet with the PIN.',
                  'Tap Add to team. Then give them shifts on Schedule.',
                ]) +
                '\nFirst person you pay? Read the lesson on a first hire before their first shift.',
              acts: link('👥 Team', '#/team').concat(link('📅 Schedule', '#/schedule'), lesson('hiring')),
            }
          : {
              t: 'The owner or a manager adds people, on Team. Ask one of them.',
              acts: toOwner('Ask the owner', 'Can you add someone to the app? Name: '),
            }
        : null,
    ({ s, who }) =>
      isMgr() &&
      /\b(add|put|give|make|set|schedule)\b/.test(s) &&
      /\bshifts?\b|\bon the schedule\b|\bschedule somebody\b|\bput somebody (on|down)\b/.test(s) &&
      !/\b(change|swap|trade|cover|make a schedule)\b/.test(s)
        ? {
            t: steps([
              'Open Schedule and go to the right week.',
              'Tap the day, then add a shift' + (who ? ' for ' + firstName(who.n) : '') + ': start, end and who.',
              'Save. They see it on their own Today and Schedule.',
            ]),
            acts: link('📅 Schedule', '#/schedule'),
          }
        : null,
    ({ s, who }) => {
      if (
        !/\b(who|somebody|anyone)('s| is| are)? (is )?(work\w*|opening|closing|scheduled)\b|\b(who|somebody|anyone)('s| is| are) (on|in)\b|\bdoes somebody work\b|\bwhen (does|is) somebody (work|working|on|in)\b/.test(
          s,
        ) ||
        openTablet() ||
        /\b(can|could|alone|allowed|hours|charge|hold|order|phone|pay|paid|how (much|many)|did|working (right )?now|clocked|here|today)\b/.test(
          s,
        )
      )
        return null;
      const t = day0(),
        dd = s.match(new RegExp('\\b(' + DAYS7.join('|') + ')\\b')),
        d = /\btomorrow\b/.test(s)
          ? A.addDays(t, 1)
          : dd
            ? A.addDays(t, (DAYS7.indexOf(dd[1]) - new Date(t + 'T12:00:00').getDay() + 7) % 7)
            : '';
      if (!d && !who) return null;
      const L = rows('sched')
        .filter(x => x.who && (d ? x.date === d : x.date >= t) && (!who || A.samePerson(x.who, who.n)))
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
        .slice(0, 8);
      return {
        t: L.length
          ? '📅 ' +
            (d ? A.fmtDate(d) + ':\n' : 'Next shifts:\n') +
            list(
              L.map(
                x =>
                  firstName(x.who) + (d ? '' : ', ' + dShort(x.date)) + ', ' + hmSay(x.start) + ' to ' + hmSay(x.end),
              ),
            )
          : (who ? firstName(who.n) + ' is' : 'Nobody is') +
            (who ? ' not' : '') +
            ' on the schedule ' +
            (d ? 'for ' + A.fmtDate(d) : 'yet') +
            '.',
        acts: link('📅 Schedule', '#/schedule'),
      };
    },
    // my own next start
    ({ s }) => {
      if (
        !/\bwhat time\b|\bwhen\b/.test(s) ||
        !/\b(do|am|should) i (start|come in|work|due|on|in|have to (be|come)|need to (be|come)|supposed)\b/.test(s) ||
        !A.myShiftsText ||
        openTablet()
      )
        return null;
      const t = A.myShiftsText();
      return t ? { t, acts: link('My hours and pay', '#/myhours').concat(link('📅 Schedule', '#/schedule')) } : null;
    },
    ({ s }) =>
      !isMgr() && /\b(can|could|may) i\b/.test(s) && /\b(go home|leave) (early|now|at|before)\b|\bleave early\b/.test(s)
        ? {
            soft: 1,
            t:
              'Ask the person in charge first, before you go. ' +
              callSay() +
              '\nThey say yes? Tell who you work with, and clock out when you leave. Alone in the store? Don’t leave until someone is here or the store is closed.',
            acts: telActs().concat(toOwner('Ask the owner', 'May I leave early today? Time: ')),
          }
        : null,
    ({ s }) =>
      !isOwner() && /\bhow (do|will|am) i (get|be|getting) paid\b|\bhow (do|does) (my )?pay work\b/.test(s)
        ? {
            t:
              'Your hours come from the time clock, so clock in and out each time. My hours and pay shows what they come to. How the money reaches you (check or bank) and which day: ask ' +
              boss() +
              '.',
            acts: link('My hours and pay', '#/myhours').concat(toOwner('Ask the owner', 'How and when do I get paid?')),
          }
        : null,
    ({ s, who }) =>
      isMgr() &&
      who &&
      /\b(change|fix|correct|edit|forgot|wrong)\b/.test(s) &&
      /\b(hours|times?|clock\w*|punch\w*|timesheet)\b/.test(s)
        ? {
            t: steps([
              'Open Timesheets and find ' + firstName(who.n) + '’s day.',
              'Wrong time? Tap Fix times. Never clocked in? Tap Add a missed clock-in.',
              'Type the real times and why. The first time stays on record.',
            ]),
            acts: link('⏱️ Timesheets', '#/timesheets'),
          }
        : null,
    // hours and clock-ins of one person, for a manager
    ({ s, who }) => {
      if (
        !who ||
        !isMgr() ||
        !/\b(hours|clock\w*|open(ed)? on time|on time|late|show(ed)? up|come in|came in|start(ed)?|in yet|leave|left|overtime)\b/.test(
          s,
        ) ||
        /\b(fix|change|correct|edit|forgot|how do i|always|keeps|every|overtime if|quit|left the (store|job)|didn't (show|come)|no[- ]?show|off)\b/.test(
          s,
        )
      )
        return null;
      const sp = spanOf(s) || spanOf(/\b(hours|overtime)\b/.test(s) ? 'this week' : 'today'),
        nm = firstName(who.n);
      if (sp.from === sp.to) {
        const x = dayOfPerson(who, sp.from);
        return {
          t: '🕒 ' + nm + ', ' + sp.label + ':\n' + list(x.t.slice(0, 2)),
          acts: link('⏱️ Timesheets', '#/timesheets'),
        };
      }
      const e = earned(who, sp);
      return e
        ? {
            t:
              nm +
              ' worked ' +
              hrsSay(e.m) +
              ' ' +
              sp.label +
              '.' +
              (e.ot > 0
                ? ' ' + hrsSay(e.ot) + ' of it is overtime (over 40 hours in a week).'
                : ' No overtime: that starts after 40 hours in a week.'),
            acts: link('⏱️ Timesheets', '#/timesheets'),
          }
        : null;
    },
    // dol.gov/agencies/whd/fact-sheets/23-flsa-overtime-pay (read Jan 2 2027): over 40 in a workweek, time and a half
    ({ s }) =>
      isMgr() && /\bovertime\b/.test(s) && /\b(if|when|how|do i|what|is|does|pay)\b/.test(s)
        ? {
            t: (() => {
              const n = +((s.match(/\b(\d{2})(?:\.\d+)? ?(hours|hrs)\b/) || [])[1] || 0);
              return (
                (n
                  ? n > 40
                    ? 'Yes: ' + (n - 40) + (n === 41 ? ' hour' : ' hours') + ' of overtime. '
                    : 'No, not under federal law. '
                  : '') +
                'Federal law: for an hourly worker, each hour over 40 in one week is paid at one and a half times their usual rate. Weeks can’t be averaged.\nSome states add rules of their own (by the day, for one): check yours. Payroll here counts the weekly rule by itself.'
              );
            })(),
            acts: link('🧾 Payroll', '#/payroll').concat(
              site('US Labor Department: overtime', 'https://www.dol.gov/agencies/whd/overtime'),
            ),
          }
        : null,
    // pay to one person
    ({ s, who }) => {
      if (
        !who ||
        !/\b(pay|paid|earn\w*|made|make|making|cost|rate|wage|owe|raise)\b/.test(s) ||
        /\b(can|does) somebody (see|know)\b/.test(s)
      )
        return null;
      const nm = firstName(who.n);
      if (/\b(change|raise|set|give|increase|update|lower)\b/.test(s) && /\b(pay|rate|wage|raise)\b/.test(s))
        return isMgr()
          ? {
              t:
                steps([
                  'Open Team and find ' + nm + '.',
                  'Tap Change pay. Type the new hourly pay and the day it starts.',
                  'Save. Hours before that day keep the old rate.',
                ]) + (A.minWageSay ? '\n' + A.minWageSay() : ''),
              acts: link('👥 Team', '#/team'),
            }
          : null;
      if (
        /\b(how (do |can |should )?i (pay|owe|do)|to (pay|owe)|can i pay|ok to|okay to|cash|under the table|legal)\b/.test(
          s,
        )
      )
        return null;
      if (!isMgr())
        return {
          t: 'Each person sees only their own pay. Yours is on My hours and pay.',
          acts: link('My hours and pay', '#/myhours'),
        };
      const r = A.rateOn ? +A.rateOn(who, day0()) || 0 : 0;
      if (/\b(an hour|hourly|per hour|rate|wage)\b/.test(s))
        return {
          t: r
            ? nm + ' makes ' + A.money(r) + ' an hour, before taxes.'
            : 'No pay is set for ' + nm + ' yet. Set it on Team.',
          acts: link('👥 Team', '#/team'),
        };
      const sp = spanOf(s) || (/\b(last time|last pay\w*)\b/.test(s) ? null : spanOf('this month'));
      // pay that went out is the owner's; a manager gets the clock and the rate, as on Team and Timesheets
      const every = isOwner() ? paidTo(who, { from: '2000-01-01', to: day0() }) : [],
        all = sp ? every.filter(x => x.on >= sp.from && x.on <= sp.to) : every,
        got = sp ? all : all.slice(-1),
        lab = sp ? (sp.mk || sp.yr ? (/^this/.test(sp.label) ? sp.label : 'in ' + sp.label) : sp.label) : 'last time',
        e = sp ? earned(who, sp) : null,
        sum = Math.round(got.reduce((a, x) => a + x.amt, 0) * 100) / 100,
        clock =
          e && e.m > 0
            ? '\nTime clock ' +
              lab +
              ': ' +
              hrsSay(e.m) +
              ', which comes to ' +
              A.money(e.pay) +
              ' before taxes. Pay for some of it may come later.'
            : '';
      return {
        t: got.length
          ? '💵 You paid ' +
            nm +
            ' ' +
            A.money(sum) +
            ' ' +
            lab +
            ', before taxes:\n' +
            list(got.map(x => A.money(x.amt) + ' on ' + dShort(x.on) + ' (' + x.t + ')')) +
            clock
          : (isOwner() ? 'No pay to ' + nm + ' is recorded ' + lab + '.' : 'Pay that went out is with the owner.') +
            clock +
            (clock ? '' : ' No hours on the time clock either.') +
            (every.length
              ? '\nLast pay: ' +
                A.money(every[every.length - 1].amt) +
                ' on ' +
                dShort(every[every.length - 1].on) +
                '.'
              : '') +
            (r ? '\n' + nm + ' makes ' + A.money(r) + ' an hour, before taxes.' : ''),
        acts: (isOwner() ? link('🧾 Payroll', '#/payroll') : link('⏱️ Timesheets', '#/timesheets')).concat(
          isOwner() ? link('💳 Expenses', '#/expenses') : [],
        ),
      };
    },
    // how one person did, on one day
    ({ s, who }) => {
      if (
        !isMgr() ||
        !/\b(how (did|is|was|are)|what (did|has|was)|did)\b/.test(s) ||
        !/\b(do|doing|done|did|shift|day|today|yesterday|work|get on|go)\b/.test(s) ||
        /\b(how (do|can|should) (i|we)|change|sell|sold|pay|paid|customer|drawer|store do|we do|i do|sales|forgot)\b/.test(
          s,
        )
      )
        return null;
      const p = who;
      if (!p) return null;
      const t = day0(),
        last =
          rows('punches')
            .filter(x => x.in && isWho(x, p))
            .map(punchDay)
            .sort()
            .pop() || '',
        asked = spanOf(s),
        d = asked && asked.from === asked.to ? asked.from : last || t,
        x = dayOfPerson(p, d),
        sold = A.daySales && A.daySales.typed ? A.daySales.typed(d, A.addDays(d, 1), S().site) : [];
      return {
        t:
          '🕒 ' +
          x.nm +
          ', ' +
          (d === t ? 'today' : A.fmtDate(d)) +
          ':\n' +
          list(
            x.t.concat(
              sold.length
                ? ['The store sold ' + A.money(sold.reduce((a, y) => a + y.net, 0)) + ' that day, without sales tax']
                : [],
            ),
          ) +
          (x.any ? '' : last && last !== d ? '\nLast clock-in: ' + A.fmtDate(last) + '.' : '') +
          '\nThis is what the app can see. How it felt is worth asking ' +
          x.nm +
          '.',
        acts: link('⏱️ Timesheets', '#/timesheets').concat(
          link('🕘 Changes by ' + x.nm, '#/changes/' + encodeURIComponent(x.nm)),
          link('🧾 Drawer counts', '#/drawerlog'),
        ),
      };
    },
    // my own pay and hours
    ({ s }) => {
      if (isOwner() || /\b(customers?|raise|tax return|bills?|rent|cash|card|check|deposit|sales)\b/.test(s))
        return null;
      const will =
          /\b(how much|what)\b[^.?!]{0,20}\b(i|my)\b[^.?!]{0,16}\b(be |get |getting |being )?(paid|make|earn|pay ?check|pay)\b/.test(
            s,
          ) || /\b(my|next) (pay ?check|pay)\b.*\b(be|how much|come to)\b/.test(s),
        past =
          /\b(was i paid|did i (get|make|earn)|last (pay|time|pay ?check)|old|past|previous)\b/.test(s) &&
          /\b(pay|paid|pay ?stubs?|pay ?slips?|pay ?checks?|earn|make)\b/.test(s) &&
          /\b(i|my)\b/.test(s),
        stubs = /\bpay ?(stubs?|slips?)\b/.test(s),
        ot = /\b(am i|do i|will i|did i|my)\b/.test(s) && /\bovertime\b/.test(s);
      if ((!will && !past && !stubs && !ot) || /\b(an|per|each|every) hour\b|\brate\b|\bwhen\b/.test(s)) return null;
      const go = link('My hours and pay', '#/myhours').concat(
        isMgr() ? link('⏱️ Timesheets', '#/timesheets') : link('📅 Schedule', '#/schedule'),
      );
      if (shared())
        return {
          t: 'Your pay opens with your PIN on this tablet, so nobody else reads it. Tap My hours and pay, then your PIN.',
          acts: go,
        };
      if (past || stubs)
        return {
          t: 'My hours and pay shows your hours and about what they come to, for this week and last week. The pay slip itself comes from the owner: ask for a copy.',
          acts: go.concat(toOwner('Ask for my pay slip', 'Can I have a copy of my last pay slip?')),
        };
      const x = myHoursNow(),
        r = x && A.rateOn ? +A.rateOn(x.me, day0()) || +(A.myPay || {}).rate || 0 : 0;
      if (!x || !x.e)
        return {
          t:
            'Your sign-in is not linked to your hours yet. ' +
            (isMgr() ? 'The owner' : 'The owner or a manager') +
            ' links it on Team.',
          acts: go.concat(toOwner('Ask the owner', 'Can you link my sign-in to my name on Team?')),
        };
      const est = x.e.pay || Math.round(((x.e.m + x.e.ot / 2) * r * 100) / 60) / 100;
      return {
        t:
          'This week so far: ' +
          hrsSay(x.e.m) +
          (r ? ', about ' + A.money(est) + ' before taxes at ' + A.money(r) + ' an hour.' : '.') +
          (x.e.ot > 0
            ? '\n' + hrsSay(x.e.ot) + ' of it is overtime (over 40 hours in a week).'
            : ot
              ? '\nNo overtime so far: it starts after 40 hours in a week.'
              : '') +
          '\nTaxes come off before you get it, so the amount in your hand is less. Which day you are paid: ask ' +
          boss() +
          '.',
        acts: go.concat(toOwner('Ask which day is pay day', 'Which day do we get paid?')),
      };
    },
    ({ s }) =>
      !isOwner() &&
      /\b(vacation|pto|paid time off|sick (days|time|leave)|holiday pay|days off)\b/.test(s) &&
      /\b(how (much|many)|do i (get|have)|left|balance|get paid)\b/.test(s)
        ? {
            soft: 1,
            t:
              'The app does not show how many paid days you have. That is the store’s rule: ask ' +
              boss() +
              '.\nDays you asked for are on Schedule, with the answer.',
            acts: toOwner('Ask the owner', 'How many paid days off do I have left?').concat(
              link('📅 Schedule', '#/schedule'),
            ),
          }
        : null,
    ({ s }) =>
      !isOwner() &&
      /\b(raise|more money|pay me more|better pay)\b/.test(s) &&
      /\b(i|my|me|can|get|ask)\b/.test(s) &&
      !/\b(funds?|fundraiser|customer|prices?)\b/.test(s)
        ? {
            soft: 1,
            t:
              'Ask the owner for ten minutes, at a quiet time. Bring facts: what you do on your own now, how long you have been here, and that you are on time. Then ask what the next step in pay needs.' +
              (on('skills') ? '\nWhat I can do lists the jobs you are signed off on.' : ''),
            acts: link('⭐ What I can do', '#/skills').concat(
              toOwner('Ask for a time to talk', 'Could we talk about my pay? When is a good time?'),
            ),
          }
        : null,
    // sick, for the person and for whoever runs the day. An illness of a customer is its own card.
    ({ s, who }) => {
      const me =
        /\b(i'm|i am|i feel|i get|i'll be|i've got|i have|i might be|if i'm|i was)\b[^.?!]{0,14}\b(sick|ill|a fever|the flu|a cold|covid|throwing up|unwell)\b|\bi (don't|do not) feel (good|well|right|so good)\b|\bcall(ing)? (in|out)( sick)?\b|\bsick (day|today|tomorrow)\b|\bi can't (come|make it) (in|to work)?\b/.test(
          s,
        );
      const them = who && /\b(sick|ill|call(s|ed|ing)? (in|out)|can't (come|make it))\b/.test(s);
      const gone =
        (who || new RegExp('\\b' + JOB + '\\b').test(s)) &&
        /\b(didn't|hasn't|did not|never|not) (show\w*|come|came|turn\w*|here|in yet|arrive\w*)\b|\bno[- ]?show(ed)?\b/.test(
          s,
        );
      if (
        (!me && !them && !gone) ||
        (CUST.test(s) && !who) ||
        /\b(pay|paid|hours|worker'?s comp|of this|of it|policy|sick days)\b/.test(s)
      )
        return null;
      if (isMgr() && (them || gone)) {
        const nm = who ? firstName(who.n) : 'them',
          ph = who && (((S().hr || {}).people || {})[who.id] || {}).phone;
        return {
          t: gone
            ? steps([
                'Call or text ' + nm + ' now' + (ph ? ': ' + ph : '') + '. Ask if they are OK first.',
                'No answer in 15 minutes? Mark the shift out on Schedule, and see who could cover.',
                'Nobody can? Decide about opening late or closing early, and put a note on the door.',
                'Later, in private: ask what happened. Write down the date and what was said.',
              ])
            : steps([
                'Mark ' + nm + ' out on Schedule. No medical reason is needed.',
                'See who could cover, and text them.',
                'Nobody can? Decide about opening late or closing early, and put a note on the door.',
              ]),
          acts: (ph ? [['Call ' + nm, 'tel:' + String(ph).replace(/[^\d+]/g, '')]] : []).concat(
            link('📅 Who could cover', '#/schedule/cover'),
            link('🤒 Someone called in', '#/away/sick'),
          ),
        };
      }
      if (!me || who) return null;
      if (isOwner())
        return {
          t:
            'Rest. Then: ' +
            '\n' +
            steps([
              'See who can open or cover, on Schedule.',
              'Nobody? Close for the day: put a note on the door and mark the day closed on Today’s sales.',
              'Away more than a day? Switch on “I’m away” so your team knows who decides.',
            ]),
          acts: link('📅 Who could cover', '#/schedule/cover').concat(link('🧳 Going away', '#/away')),
        };
      const r = A.situationRule && A.situationRule('sick'),
        now = /\bif\b|\bwhat (do|happens)\b/.test(s)
          ? ''
          : rows('punches').some(p => !p.out && A.samePerson(p.who || '', A.me()))
            ? 'At work now? Tell the person in charge before you leave, and clock out.\n'
            : '';
      return {
        t:
          '🤒 You are sick:\n' +
          now +
          ((r && r.t) || 'Call or text the person in charge as early as you can.') +
          (isMgr() ? '' : '\n' + callSay()),
        acts: telActs().concat(
          toOwner('Tell the owner', 'I am sick and can’t work my shift on '),
          link('📅 Schedule', '#/schedule'),
        ),
      };
    },
    ({ s, who }) =>
      isMgr() &&
      /\b(approve|give|grant|say yes|ok|okay|allow|answer|decline|deny)\b/.test(s) &&
      /\b(day|time|days) off\b|\bvacation\b|\brequests?\b/.test(s)
        ? {
            t: steps([
              'Open Asked of you. ' +
                (who ? firstName(who.n) + '’s ask' : 'Each ask') +
                ' is there if it was sent in the app.',
              'Look at who else is on that day, then tap Approve or Decline. They see your answer.',
              'Asked you in person? Mark the day off on Schedule.',
            ]),
            acts: link('✋ Asked of you', '#/asked').concat(link('📅 Schedule', '#/schedule')),
          }
        : null,
    ({ s }) =>
      !isMgr() &&
      /\b(forgot|didn't|did not|missed|never)\b[^.?!]{0,16}\b(clock|punch)|\b(hours?|time|timesheet|clock[- ]?in)\b[^.?!]{0,16}\b(wrong|off|not right|incorrect|missing|look)\b|\bwrong (hours|time)\b/.test(
        s,
      ) &&
      !/\b(store|open|closing|customer|time off|day off|owner)\b/.test(s)
        ? {
            t: '1. Open I need the owner.\n2. Tap “Ask the owner to fix my start time”, or “My time is wrong today”.\n3. Say the day and the real times.\nOnly the owner or a manager changes a time, and the first one stays on record. See your hours first on My hours and pay.',
            acts: link('I need the owner', '#/needowner').concat(link('My hours and pay', '#/myhours')),
          }
        : null,
    // dol.gov fact sheet 43 (read Jan 2 2027): jobs closed to anyone under 18, and 18 and over free of the federal rules
    ({ s, who }) => {
      const age = +((s.match(/\b(1[3-9])\b(?! ?(hours|hrs|%|dollars|an hour|am|pm|books|copies|:))/) || [])[1] || 0);
      if (
        !isMgr() ||
        !age ||
        !/\b(can't|can|allowed|may|alone|legal|okay|ok|rules?)\b/.test(s) ||
        /\b(pay|customer|buy|dollars?|hour)\b/.test(s)
      )
        return null;
      const nm = who ? firstName(who.n) : 'They';
      if (age >= 18)
        return {
          t:
            'Yes, age does not stop it: the federal limits for young workers end at 18.\nThe better question is if ' +
            (who ? nm : 'the person') +
            ' is ready. Before a first day alone: they can count the drawer, know who to call, and know how to open and close. Opening alone, on Checklists, should have the key, the alarm and a number to text.',
          acts: link('✅ Checklists', '#/checklists').concat(link('💵 Cash training', '#/cashtrain')),
        };
      if (/\b(late|hours|night|school)\b/.test(s)) return null;
      return {
        t:
          'Federal law, for anyone under 18: no driving on public roads as part of the job, no forklifts or lifts, no trash compactors or balers, no meat slicers or power saws. (A few narrow exceptions exist at 16 and 17.)\n' +
          (age >= 16
            ? 'At 16 or 17 it sets no limit on hours.'
            : 'At 14 or 15 it also limits the hours and how late they work.') +
          ' Your state may be stricter, and may want a work permit: check it.\nOn Team, mark their age.',
        acts: site(
          (stateOffice().ts.picked ? stateOffice().name + ' and other states' : 'Each state') + ': rules for minors',
          'https://www.dol.gov/agencies/whd/state/child-labor',
        ).concat(link('👥 Team', '#/team')),
      };
    },
    // irs.gov/taxtopics/tc752 (read Jan 2 2027)
    ({ s }) =>
      isMgr() && /\bw-? ?2s?\b/.test(s)
        ? {
            t: 'Yes, if they are your employee and you paid them wages in the year. They get a W-2 early the next year: the IRS page has this year’s last day. A copy goes to the Social Security Administration too.\nA payroll service makes them for you. Doing payroll yourself? See the IRS page.',
            acts: link('🧾 Payroll', '#/payroll').concat(
              site('IRS: filing W-2s', 'https://www.irs.gov/taxtopics/tc752'),
            ),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(papers?|forms?|paperwork|documents?)\b/.test(s) &&
      new RegExp('\\b' + JOB + '\\b|\\bhire\\b').test(s)
        ? {
            t:
              'For each new person, before or on their first day:\n' +
              steps([
                'Form I-9: shows they may work in the US. You look at their papers.',
                'Form W-4: how much income tax to hold back. Your state may have its own.',
                'Report the new hire to your state.',
                'Workers’ comp insurance: many states want it from the first employee.',
              ]) +
              '\nThe lesson has each form and where to get it.',
            acts: lesson('hiring').concat(link('👥 Team', '#/team'), link('🗂️ HR files', '#/hr')),
          }
        : null,
    ({ s, who }) => {
      if (
        !/\b(see|seeing|sees|look at|access|hide|know|find out)\b/.test(s) ||
        !/\b(sales|pay|paid|money|profit|costs?|numbers|wages?|salar\w*|what (i|we|the store) makes?)\b/.test(s) ||
        !/\b(everyone|everybody|staff|team|somebody|other people|others|employees?|workers?|how much (each|they)|from)\b/.test(
          s,
        ) ||
        CUST.test(s)
      )
        return null;
      const t = who ? firstName(who.n) : 'Front desk';
      if (!isMgr())
        return {
          t: 'No. Each person sees only their own hours and pay. Managers and the owner see the rest.',
          acts: link('My hours and pay', '#/myhours'),
        };
      if (/\b(stop|hide|don't want|keep)\b/.test(s) || isOwner())
        return {
          t:
            (who && A.RANK[who.tier] >= A.RANK.manager
              ? t +
                ' is a manager, so they see sales and the team’s pay. To change that, give them a lower role on Team.'
              : t +
                ' already can’t see it. Front desk and shift leads never see sales totals, costs, profit or other people’s pay. They see only the drawer they count and their own pay.') +
            '\nOn a shared device, use Store mode, so your own screens close.',
          acts: link('👥 Team', '#/team').concat(link('🔢 Store mode', '#/kiosk')),
        };
      return {
        t: 'Yes. A manager sees the team’s hourly pay on Team, and hours on Timesheets. What the store makes and the pay runs are the owner’s. Keep what you see to yourself.',
        acts: link('👥 Team', '#/team').concat(link('⏱️ Timesheets', '#/timesheets')),
      };
    },
    ({ s }) =>
      !isMgr() &&
      /\b(what|which|am i|things)\b/.test(s) &&
      /\b(i|i'm) (am )?(allowed|supposed|able)\b|\bam i (allowed|able)\b|\bwhat can i (do|decide)\b/.test(s) &&
      /\b(to do|decide|allowed)$|\bmy own\b/.test(s)
        ? {
            t: 'Need a decision? shows what you can do on your own: refunds, discounts and making things right, each up to the owner’s limit. Over it, or not listed? Ask.\nEveryday jobs you are signed off on are under What I can do.',
            acts: link('Need a decision?', '#/away').concat(
              link('⭐ What I can do', '#/skills'),
              link('⚖️ Store rules', '#/rules'),
            ),
          }
        : null,
    ({ s }) =>
      /\b(what|dress code|uniform)\b/.test(s) &&
      /\b(wear|dress code|uniform|clothes)\b/.test(s) &&
      !/\b(sell|customer)\b/.test(s)
        ? {
            soft: 1,
            t:
              'The store has not written a dress code in the app. ' +
              (isOwner()
                ? 'Write it once in How we do it here, and your team finds it.'
                : 'Ask ' +
                  boss() +
                  ' before your shift. Closed shoes are the safe pick: you will stand and carry boxes.'),
            acts: isOwner()
              ? link('✍️ How we do it here', '#/knowhow')
              : toOwner('Ask the owner', 'What should I wear to work?'),
          }
        : null,
    ({ s }) =>
      /\b(change|update|new|wrong|fix)\b/.test(s) &&
      /\bmy (own )?(cell |phone )?(phone number|number|email|address|name)\b/.test(s)
        ? {
            t: isMgr()
              ? 'Your sign-in email and name are under your name on Team.'
              : 'The owner or a manager keeps those. Send them the new one.',
            acts: isMgr() ? link('👥 Team', '#/team') : toOwner('Send my new number', 'My new phone number is '),
          }
        : null,
    ({ s }) =>
      !isOwner() &&
      /\b(owner|somebody|boss)\b/.test(s) &&
      /\b(say yes|approve|permission|ok|okay|sign off|decide|needs to)\b/.test(s) &&
      /\b(how|ask|need|needs|get)\b/.test(s) &&
      !CUST.test(s) &&
      !/\b(away|vacation|refund|discount)\b/.test(s)
        ? {
            t:
              '1. Open I need the owner.\n2. Write what you want to do, what it costs, and by when you need the yes.\n3. Tick Needed today if it can’t wait. Send.\nIt lands on the owner’s Today. The answer comes back under My questions.' +
              (telActs().length ? '\n' + callSay() : ''),
            acts: link('I need the owner', '#/needowner').concat(telActs()),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(how|tell|show|report|write|page|send)\b/.test(s) &&
      /\b(week|month|day) (went|did|was)\b|\bweekly (report|summary)\b/.test(s)
        ? {
            t: isOwner()
              ? 'Weekly summary has last week’s sales, costs and hours on one page.'
              : 'Two ways:\n• Note to the owner: what happened, in your words. “Add today’s changes” fills it in for you.\n• Weekly summary: last week’s sales, costs and hours on one page. The owner sees the same page.',
            acts: link('📊 Weekly summary', '#/week').concat(
              isOwner() ? [] : link('✉️ Note to the owner', '#/needowner'),
            ),
          }
        : null,

    // ----- money -----
    async ({ s }) => {
      const tax = /\b(tax|taxes|irs|the state|government)\b|\bfile\b.*\bpayroll\b/.test(s),
        owe = /\b(owe|due|send|still|pay|file|left|behind|must)\b/.test(s),
        ask = /\b(what|which|how much|is|are|do i|when|anything|any|day)\b/.test(s);
      if (
        !tax ||
        !owe ||
        !ask ||
        /\b(set aside|put aside|save for|customer|exempt|charge|collect|refund|on (a|my|used|books|candles)|invoice|how do i (file|pay|type|record)|partner\w*|returns? or|husband|property|llc|lesson|teach|license)\b/.test(
          s,
        )
      )
        return null;
      if (!isOwner())
        return isMgr() || /\b(i|we)\b/.test(s)
          ? ownerOnly('Taxes are the owner’s job. I won’t guess a number.', 'A question about taxes: ')
          : null;
      if (/\bsales tax\b/.test(s) && !/\b(other|payroll|income|all|still|everything)\b/.test(s)) {
        const o = await A.daySales.taxOwed().catch(() => null),
          S0 = stateOffice();
        if (A.noSalesTax && A.noSalesTax()) return { t: A.noSalesTaxSay(), acts: S0.act };
        const st = o
            ? A.daySales
                .sendParts(o)
                .filter(x => x.k === 'st')
                .map(x => x.t.replace(/ \(guess\)/g, ' (our guess)'))
            : [],
          d = S0.x.due;
        return {
          t:
            (st.length ? 'Money says: ' + st.join(' · ') + '.' : 'Money shows no sales tax to send right now.') +
            (d
              ? '\n' +
                S0.name +
                ': the return is due by ' +
                (d === 'last'
                  ? 'the last day'
                  : 'the ' +
                    d +
                    (/1$/.test(d) && d !== '11'
                      ? 'st'
                      : /2$/.test(d) && d !== '12'
                        ? 'nd'
                        : /3$/.test(d) && d !== '13'
                          ? 'rd'
                          : 'th')) +
                ' of the month after each period.' +
                (A.salesMost && A.salesMost() === 'month' ? ' Most stores there file every month.' : '')
              : '\nI have not checked ' +
                (S0.ts.picked ? S0.name + '’s' : 'your state’s') +
                ' due day. It is in your sales tax account and on the state’s site.') +
            '\nYour permit letter says how often you file.' +
            (/our guess/.test(st.join()) ? ' Pick that on Money, and the guess goes away.' : ''),
          acts: (st.length ? [['How we got this ›', '#/money/setaside']] : link('💵 Money', '#/money')).concat(
            S0.x.dueUrl ? site(S0.name + ': due dates', S0.x.dueUrl) : S0.act,
            link('🧮 Tax year', '#/books'),
          ),
        };
      }
      if (/\bincome tax|estimated|quarterly\b/.test(s) && !/\b(and|other|all|still)\b/.test(s)) return null; // june.js has Money's own line
      return taxesLeft();
    },
    ({ s }) => {
      if (
        !/\b(sales )?tax\b/.test(s) ||
        !/\b(charge|collect|add|need|have to|do i|should|taxed|taxable|how much)\b/.test(s) ||
        /\b(owe|due|file|send|paid|exempt\w*|online|income|payroll|property|return|rate|set aside|put aside|write|deduct|school|church|person|lady|guy|accountant|preparer|permit|license|resale|snacks?|food|candy|soda|drinks?|gift ?cards?|shipping)\b/.test(
          s,
        )
      )
        return null;
      const S0 = stateOffice(),
        r = A.salesTax ? A.salesTax() : null;
      if (A.noSalesTax && A.noSalesTax())
        return {
          t: 'No. ' + A.noSalesTaxSay() + (isMgr() ? '\nShip to another state? That state may have its own rule.' : ''),
          acts: isMgr() ? S0.act : [],
        };
      if (!isMgr())
        return {
          t:
            'The register adds the sales tax by itself. Something looks wrong? Finish the sale, write it down and tell ' +
            boss() +
            '.',
          acts: link('Ring up a sale', '#/ringup'),
        };
      return {
        t:
          (r > 0
            ? 'Yes, unless ' + S0.name + ' says that kind of item is exempt. Your saved rate is ' + r + '%.'
            : 'In most states, yes. No rate is saved for your store yet.') +
          '\nEach state has its own list of what is not taxed' +
          (/\bused\b/.test(s) ? ', and its own rule for used things' : '') +
          ', so check yours once. Then set it on the item, and the register does the rest.',
        acts: S0.act.concat(r > 0 ? [] : link('⚙️ Setup', '#/settings'), lesson('salestax')),
      };
    },
    // Licences: no law from here. The state's own steps where the app has them, and who to ask. Who decides:
    // sba.gov/business-guide/launch-your-business/apply-licenses-permits (read Jan 2 2027)
    ({ s }) => {
      if (
        !/\b(licen[sc]es?|permits?|registration|certificate to sell)\b|\bthe (state|city|county) (want|require|need)/.test(
          s,
        ) ||
        !isMgr() ||
        /\b(driver|plate|work permit|parking|software|staff|resale certificate|number|where is|upload|liquor|app|i check)\b/.test(
          s,
        )
      )
        return null;
      const S0 = stateOffice(),
        used = /\b(used|second ?hand|old|from people|from the public|buy)\b/.test(s);
      return {
        t:
          'It depends on your state, county and city, so I won’t guess. Ask two offices:\n' +
          steps([
            'Your city or county clerk: “I run a shop' +
              (used ? ' that buys and sells used ' + (/\bbooks?\b/.test(s) ? 'books' : 'goods') : '') +
              '. Which licenses do I need?”' +
              (used ? ' Ask about secondhand dealers by name.' : ''),
            (S0.ts.picked ? S0.name : 'Your state') +
              ': the permit to collect sales tax comes from its tax office' +
              (A.noSalesTax && A.noSalesTax() ? '. ' + A.noSalesTaxSay() : '.') +
              (S0.x.license ? ' ' + S0.x.license : ''),
            'Any other state license: the Secretary of State’s website lists them.',
          ]) +
          '\nWrite down who told you and the date.',
        acts: S0.act.concat(
          site(
            'How licenses work (SBA)',
            'https://www.sba.gov/business-guide/launch-your-business/apply-licenses-permits',
          ),
          S0.ts.wi ? link('🏛️ Start or register a business', '#/govpath') : lesson('licenses'),
        ),
      };
    },
    // sales typed or rung up here. Shopify stores keep june.js's own answers.
    async ({ s }) => {
      const D = A.daySales;
      if (!D || !D.typed) return null;
      const best = /\b(best|biggest|highest|worst|slowest) (sales )?(day|week)\b/.test(s),
        sold =
          /\b(how much|what|how many|total|see|show|how|what's|what were|did (we|i))\b/.test(s) &&
          /\b(sell|sold|sales|make|made|take in|took in|bring in|brought in|did we do|do today|earn\w*)\b/.test(s) &&
          !/\b(tax|how (do|can|should|to)|hours?|pay|paid|rate|spen[dt]|profit|used|gift ?cards?|credit|event|online|which|section|goal|department|what should|make (a|the|my|sure|it)|wrong|fix)\b/.test(
            s,
          );
      if (!best && !sold) return null;
      if (!isMgr())
        return /\bi\b/.test(s)
          ? null
          : { t: 'The owner and managers see the store’s sales. Ask one of them.', acts: [] };
      if (D.shopOn && (await D.shopOn().catch(() => false))) return null;
      const t = day0();
      if (best) {
        const bad = /\b(worst|slowest)\b/.test(s),
          L = D.typed(A.addDays(t, -366), A.addDays(t, 1), S().site)
            .filter(x => x.net > 0)
            .sort((a, b) => (bad ? a.net - b.net : b.net - a.net));
        return L.length
          ? {
              t:
                'Your ' +
                (bad ? 'slowest' : 'best') +
                ' day with sales in the app: ' +
                A.fmtDate(L[0].d) +
                ', ' +
                A.money(L[0].net) +
                ' (without sales tax).' +
                (L[1] ? '\nNext: ' + A.fmtDate(L[1].d) + ', ' + A.money(L[1].net) + '.' : ''),
              acts: link('💵 Today’s sales', '#/sales'),
            }
          : { t: 'No day’s sales are in the app yet.', acts: link('💵 Today’s sales', '#/sales') };
      }
      const sp =
        spanOf(s) ||
        (/\b(we|i|store|shop|total)\b/.test(s) ? { from: t.slice(0, 8) + '01', to: t, label: 'this month' } : null);
      if (!sp) return null;
      // today's sales, said that way: june.js knows if the register sends them
      if (
        sp.label === 'today' &&
        /\b(sales|sold|made|taken|took in|brought in) (so far )?(for )?today\b|\btoday's sales\b/.test(s)
      )
        return null;
      // a whole month asked as sales: june.js has Money's own line for it, with spent and left
      if (sp.mk && /\b(sell|sold|sales|make|take in|took in|brought in)\b/.test(s)) return null;
      const L = D.typed(sp.from, A.addDays(sp.to, 1), S().site),
        net = Math.round(L.reduce((a, x) => a + x.net, 0) * 100) / 100,
        one = sp.from === sp.to;
      return {
        t: L.length
          ? '💵 Sales ' +
            (sp.mk && !/^this/.test(sp.label) ? 'in ' : '') +
            sp.label +
            ': ' +
            A.money(net) +
            ' (without sales tax)' +
            (one ? '.' : ', from ' + L.length + (L.length === 1 ? ' day.' : ' days.')) +
            (/\b(i|we) (make|made|earn)\b|\bdid i make\b/.test(s)
              ? '\nThat is what came in, not what you keep: stock, rent and pay come out of it.'
              : '')
          : 'No sales are in the app for ' +
            sp.label +
            ' yet.' +
            (one ? ' Type the total on Today’s sales when you close.' : ''),
        acts: link('💵 Today’s sales', one && sp.from !== t ? '#/sales/' + sp.from : '#/sales').concat(
          link('💵 Money', '#/money'),
        ),
      };
    },
    ({ s }) => {
      if (
        !isMgr() ||
        !/\b(fix|change|correct|edit|typed|wrong|mistake|delete|remove|undo)\b/.test(s) ||
        !/\b(sales?|total)\b/.test(s) ||
        !/\b(day|day's|yesterday|yesterday's|sales total|typed|today's sales|daily)\b/.test(s) ||
        /\b(tax|customer|price|rang|register|tag)\b/.test(s)
      )
        return null;
      const sp = spanOf(s);
      return {
        t: steps([
          'Open Today’s sales and pick the day.',
          'Type the right total over the old one.',
          'Save. Money and the Weekly summary follow by themselves.',
        ]),
        acts: link(
          '💵 Today’s sales',
          '#/sales' + (sp && sp.from === sp.to && sp.from !== day0() ? '/' + sp.from : ''),
        ),
      };
    },
    ({ s }) => {
      if (
        !isMgr() ||
        !/\bdrawer|\btill\b|\bregister (was )?(short|over)\b/.test(s) ||
        !/\b(short|over|off|match\w*|right|how was)\b/.test(s) ||
        !/\b(was|did|last night|yesterday|come out)\b/.test(s) ||
        /\b(my|what do i|help|wrong number)\b/.test(s)
      )
        return null;
      const L = ((((S().till || {}).sites || {})[S().site] || {}).sessions || [])
          .filter(x => x.closeAt && x.diff != null)
          .sort((a, b) => a.closeAt.localeCompare(b.closeAt)),
        x = L[L.length - 1],
        d = x && A.isoDay(new Date(x.closeAt)),
        sp = spanOf(s);
      const say =
        x &&
        A.fmtDate(d) +
          ': ' +
          (Math.abs(x.diff) < 0.005 ? 'it matched' : A.money(Math.abs(x.diff)) + (x.diff > 0 ? ' over' : ' short')) +
          (x.closedBy || x.who ? ', counted by ' + firstName(x.closedBy || x.who) : '') +
          '.';
      return {
        t: !x
          ? 'No count at closing is in the app yet, so nobody can say. Count the drawer at closing and it shows here.'
          : sp && sp.from === sp.to && sp.from !== d
            ? 'Nobody counted the drawer ' + sp.label + '. The last count: ' + say
            : 'The last count, ' + say,
        acts: link('🧾 Drawer counts', '#/drawerlog'),
      };
    },
    ({ s }) =>
      isMgr() &&
      /\b(record|log|enter|type|put|say|mark|write|add)\b/.test(s) &&
      /\b(rent|bill|bills|expense|expenses|electric\w*|receipt|utilit\w*|insurance|invoice|check i wrote|paid|i spent|i bought)\b/.test(
        s,
      ) &&
      !/\b(customer|hours|clock|sale|sales|somebody|stock|inventory|new (stuff|things|items|books)|owed|owes|vacation|payroll|wage\w*|tip|tips|deposit|order|net 30|school|down)\b/.test(
        s,
      )
        ? {
            t:
              steps([
                'Open Expenses.',
                'Pick the kind (rent has its own, and asks which month).',
                'Type the amount, the day, and who you paid. Leave it on Paid already.',
                'Tap Add expense.',
              ]) + '\nNot paid yet? Pick Due on and the date, and it waits with your bills.',
            acts: link('💳 Expenses', '#/expenses').concat(link('🧾 Bills and accounts', '#/bills')),
          }
        : null,
    ({ s }) =>
      isOwner() &&
      /\b(how much|where|what)\b/.test(s) &&
      /\bmoney\b/.test(s) &&
      /\b(i|we) have\b|\bin the bank\b|\bdo i have\b|\bi got\b/.test(s)
        ? {
            t: 'The app can’t see inside your bank, so the balance is on your bank’s own site. Here:\n• Money: what came in, went out and is left this month.\n• Where your money is: each account, once you load your bank’s file.',
            acts: link('💵 Money', '#/money').concat(link('🗺️ Where your money is', '#/moneymap')),
          }
        : null,
    ({ s }) =>
      isMgr() && /\b(owes?|owed) (me|us)\b|\bwho (hasn't|has not|didn't) pa(id|y)\b/.test(s)
        ? {
            t: 'Customers, schools and others who pay later are on Owed to us: who, how much, and when it is due. Anyone missing? Add them there.',
            acts: link('📄 Owed to us', '#/owed'),
          }
        : null,
    ({ s }) =>
      isOwner() &&
      /\b(accountant|cpa|bookkeeper|tax (person|lady|guy|preparer))\b/.test(s) &&
      /\b(print|send|give|need|what|show|get|export)\b/.test(s) &&
      !/\b(find|hire|should i)\b/.test(s)
        ? {
            t: 'Year-end for your accountant puts the year in one download, and lists what is still missing. For one month, Money has Print and Download at the bottom.',
            acts: link('📦 Year-end for your accountant', '#/yearpack').concat(link('💵 Money', '#/money')),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(download|export|backup|back up|copy of|get)\b/.test(s) &&
      /\b(all|my|everything|our)\b/.test(s) &&
      /\b(records?|data|everything|information|backup|files)\b/.test(s)
        ? isOwner()
          ? {
              t: 'Backups and download has a full copy of everything in the store, to keep on your own computer. Do it once a month.',
              acts: link('💾 Backups and download', '#/backups'),
            }
          : ownerOnly('Only the owner can download the whole store.', 'Can you download a copy of our records?')
        : null,

    // ----- stock -----
    ({ s }) => {
      const n = +((s.match(/\b(\d{1,5})\b/) || [])[1] || 0),
        fix =
          /\b(count\w*|says|put in|enter|type|change|fix|have|there are|there's)\b/.test(s) &&
          n > 0 &&
          /\b(i counted|says|put in|enter|type in|change|fix|only have|i have|we have|really have|count)\b/.test(s),
        noNum = /\b(change|fix|correct|update)\b.*\b(how many|count|number of)\b/.test(s),
        ask = /\bhow many\b/.test(s) && /\b(do (i|we) have|have (i|we)|left|in stock|are (there|left)|got)\b/.test(s);
      if (
        (!fix && !ask && !noNum) ||
        /\d\.\d|\b(much|what|what's|the|for) change\b|\b(give|gave|hours?|people|customers?|employees?|days?|drawer|till|cash|dollars?|\$|twent\w*|tens|bills?|refund|shifts?|vacation|sales|orders|minutes|broken|damaged|wants?|how do i price|buy|bought|ordered)\b/.test(
          s,
        )
      )
        return null;
      const name = s
          .replace(
            /\b(how|many|much|do|does|did|i|we|you|have|has|had|left|in|stock|are|there|is|it|says?|put|enter|type|counted|count|that|but|the|a|an|my|our|of|to|got|change|fix|only|really|still|now|app|where|can|want|need|any|\d+)\b/g,
            ' ',
          )
          .replace(/[^a-z' -]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
        hit = name && A.haveIt ? [name, name.replace(/s\b/g, '')].map(x => A.haveIt(x)).find(x => x.length) || [] : [];
      if (!name) return null;
      if (ask && !noNum && hit.length)
        return {
          t:
            'The stock list says:\n' +
            list(hit.slice(0, 4).map(A.haveLine)) +
            '\nIt can be off by a few, so look at the shelf.',
          acts: isMgr() ? link('📦 Inventory', '#/inventory') : link('🔎 Customer wants…', '#/cwant'),
        };
      if (ask && !noNum && !hit.length) return null;
      if (!isMgr())
        return {
          t: 'A manager or the owner changes the count. Send them the item, what the app says and what you counted.',
          acts: toOwner('Send the count', (hit[0] ? hit[0].t : name) + ': I counted ' + (n || '  ') + '.'),
        };
      const shop = !A.usesShopify || A.usesShopify();
      return {
        t:
          (hit[0]
            ? 'The app has ' +
              hit[0].t +
              ' at ' +
              (+hit[0].have || 0) +
              (+hit[0].have === n ? ', so it already matches.\n' : '.\n')
            : '') +
          (shop
            ? 'Shopify keeps the count: change it there on the product, and it comes in here.\nCounting a whole shelf? Use Stock count.'
            : hit[0]
              ? 'Open Inventory and find it in the list. ' +
                (A.stockLog
                  ? 'Tap Change beside the number, type ' + (n || 'the right number') + ' and say why.'
                  : 'The number beside it is the app’s count.') +
                '\nA new delivery? Use Receiving, so the cost goes in too.'
              : steps([
                  'Not in the list yet? Open Inventory and tap Add a product: the name, what it costs you, the price.',
                  'Just came in a box? Use Receiving: it adds how many and the cost.',
                ])),
        acts: link('📦 Inventory', '#/inventory').concat(
          shop ? link('🔢 Stock count', '#/count') : link('📥 Receiving', '#/receiving'),
        ),
      };
    },
    ({ s }) =>
      /\b(change|update|set|raise|lower|edit|fix|put)\b/.test(s) &&
      /\b(a |the |my |our )?(selling )?prices?\b/.test(s) &&
      !/\b(match|customer|tag wrong|used books?|app|order pricing)\b/.test(s)
        ? isMgr()
          ? {
              t:
                !A.usesShopify || A.usesShopify()
                  ? 'Prices live in Shopify: open the product there, change the price and save. Then change the tag on the shelf.'
                  : (A.stockLog
                      ? 'Open Inventory, tap the item, type the new selling price and save.'
                      : 'Prices you typed are on Inventory. Selling it once at another price? Type that price when you ring it up.') +
                    ' Then change the tag on the shelf.',
              acts: link('📦 Inventory', '#/inventory').concat(link('🏷️ Price and tax check', '#/pricecheck')),
            }
          : {
              t: 'A manager or the owner changes prices. Tag and register don’t match for a customer? There is a rule for that.',
              acts: link('🏷️ Tag and register don’t match', '#/away/pricetag').concat(
                toOwner('Tell the owner', 'This price looks wrong: '),
              ),
            }
        : null,
    ({ s }) => {
      const came =
          /\b(box|boxes|delivery|shipment|order|package)\b[^.?!]{0,20}\b(came|arrived|here|showed up|got in|delivered)\b|\b(just )?(came|arrived|got)\b[^.?!]{0,14}\b(box|boxes|delivery|shipment)\b/.test(
            s,
          ),
        bought =
          isMgr() &&
          /\bi (buy|bought|got|ordered|have bought)\b/.test(s) &&
          /\b(where|how|put|enter|add|type)\b/.test(s);
      if (
        (!came && !bought) ||
        /\b(customer'?s?|her|his|damaged|broken|missing|wrong|short|unexpected|nobody|late|never|app)\b/.test(s)
      )
        return null;
      return isMgr()
        ? {
            t: steps([
              'Open Receiving and start a shipment: who it is from.',
              'Put in each thing, how many came, and what each cost.',
              'Anything broken or missing? Mark it there.',
              'Save. The count and what your stock is worth go up by themselves.',
            ]),
            acts: link('📥 Receiving', '#/receiving').concat(link('📦 Check in a delivery', '#/checkin')),
          }
        : {
            t: steps([
              'Put it where nobody trips: behind the counter or in back.',
              'Open Check in a delivery. Count the boxes against the slip and tap what came.',
              'Anything for a customer? Put it on the hold shelf with their name.',
              'A manager finishes the rest. Shelve only once it is checked in.',
            ]),
            acts: link('📦 Check in a delivery', '#/checkin'),
          };
    },
    ({ s }) =>
      isMgr() &&
      /\b(return|send back|sending back)\b/.test(s) &&
      /\b(supplier|vendor|publisher|distributor|maker|ingram|wholesaler|factory)\b|\b(return|send back|sending back)\b (stuff|things|books|comics|these|this|stock|some|a few|boxes|unsold)\b.*\bto (?!the (store|shelf)|us\b|me\b)\w+/.test(
        s,
      )
        ? {
            t: steps([
              'Ask them first: each supplier sets its own rule and time limit. How to reach them is on their card in Vendors.',
              'Get a yes and, if they use one, a return number. Write it on the box.',
              'Broken or short when it came? Use Report damage instead: it writes the claim.',
              'Keep the tracking number until the credit or refund is in.',
            ]),
            acts: link('🏪 Vendors', '#/vendors').concat(link('📦 Report damage', '#/damage')),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(order|buy|get|need|out of|low on)\b/.test(s) &&
      /\b(bags|boards|tape|receipt paper|register paper|supplies|toilet paper|paper towels|tissue)\b/.test(s) &&
      !/\b(customer|sell)\b/.test(s) &&
      isOwner()
        ? {
            t: 'Order them from your usual supplier, then log what you paid in Expenses under Supplies. Bags you sell as stock? Order those on Orders.',
            acts: link('💳 Expenses', '#/expenses').concat(
              link('🏪 Vendors', '#/vendors'),
              link('🛒 Orders', '#/orders'),
            ),
          }
        : null,
    ({ s }) =>
      /\bwhen (does|is|do|will)\b/.test(s) &&
      /\b(come out|comes out|coming out|released?|release date|out)\b/.test(s) &&
      !/\b(drawer|trash|mail|ship|shipment|order|payday|paid|clock|box|license|permit)\b/.test(s)
        ? {
            soft: 1,
            t: 'The app does not know release dates. Your supplier’s or the publisher’s site does.\nA customer wants it? Write it down with their name and number, so they hear the day it comes in.',
            acts: link('✍️ Customer wants something', '#/jot').concat(
              on('titles') ? link('🔎 Title search', '#/titles') : [],
            ),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(price|pay|worth|offer|give|charge)\b/.test(s) &&
      /\b(used|old|second ?hand)\b[^.?!]{0,10}\bbooks?\b|\bbox of (old |used )?books\b/.test(s) &&
      /\b(how|what)\b/.test(s) &&
      !/\b(tax|sold|spend|spent|paid|this month)\b/.test(s) &&
      (on('usedin') || lesson('usedbooks').length)
        ? {
            t: 'Price used books does it with you: scan or type each book, pick its condition, and it shows a price to ask and what to offer, in cash or store credit. You can change any number.',
            acts: link('📚 Price used books', '#/usedin').concat(link('📦 The buying rule', '#/away/buyused')),
          }
        : null,
    ({ s }) =>
      /\b(print|make)\b/.test(s) && /\b(labels?|price tags?|tags?|stickers?|barcodes?)\b/.test(s)
        ? {
            t:
              isMgr() || on('oneoff')
                ? 'For one item: open Add a one-off item, type a few words and the price, then tap Add and print tag.' +
                  (!A.usesShopify || A.usesShopify() ? '\nMany at once? Shopify’s own label app prints barcodes.' : '')
                : 'Ask a manager to print it.',
            acts: link('🏺 Add a one-off item', '#/oneoff'),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(close|closed|closing|shut)\b/.test(s) &&
      /\b(vacation|holidays?|trip|week off|snow|early|weather|a day|few days|for the day|next week)\b/.test(s) &&
      !/\b(month|books|when is|when are|checklist)\b/.test(s)
        ? {
            t: /\b(closed|shut) early|early because|\bclosed\b.*\b(snow|weather)\b/.test(s)
              ? 'Closed early is fine: type the day’s sales as usual on Today’s sales, and put a word about why in the note.\nClosed the whole day? Tap “Closed that day” there, so it does not count as missing.\nCut someone’s shift? They clock out at the real time.'
              : steps([
                  'Put the dates on the door, your website and Google.',
                  'Take the shifts off Schedule, and tell your team.',
                  'For each closed day, tap “Closed that day” on Today’s sales, so it does not count as missing.',
                  'Hold or move deliveries: text your suppliers.',
                ]),
            acts: link('💵 Today’s sales', '#/sales').concat(
              link('📅 Schedule', '#/schedule'),
              link('🗓️ Regular closed days', '#/facts/closed'),
            ),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(change|edit|rename|new|wrong)\b/.test(s) &&
      /\b(name of (my|the|our) (store|shop|business)|(store|shop|business)('s)? name)\b/.test(s)
        ? {
            t: 'Open Setup, type the new name and save. It changes everywhere in the app. Your legal name on tax papers is on Business details.',
            acts: link('⚙️ Setup', '#/setup').concat(link('🏷️ Business details', '#/bizinfo')),
          }
        : null,
    ({ s }) =>
      isMgr() &&
      /\b(what|anything|something|do i)\b/.test(s) &&
      /\b(needs? (doing|to (be done|get done|happen))|to do|have to do|need to do|should i do|left to do)\b/.test(s) &&
      /\b(today|now|first|this morning|left)\b/.test(s) &&
      !/\b(tax\w*|customer|if|when)\b/.test(s)
        ? {
            t: 'Today has it: the one thing to do next is at the top, and what waits for you is under it. Checklists has opening and closing.',
            acts: link('🏠 Today', '#/home').concat(
              link('✅ Checklists', '#/checklists'),
              link('✋ Asked of you', '#/asked'),
            ),
          }
        : null,

    // ----- at the counter -----
    ({ s }) => {
      const m = s.match(
        /\b(?:wants?|needs?|asked for|asking for|looking for|after)\b (?:to (?:buy|get|order) )?(?:a |an |the |some )?(.+?)(?:\s+(?:and|but|that|which)?\s*(?:we|i) (?:don't|do not|didn't) (?:have|carry|stock|got)(?: (?:it|one|any|that))?|\s+(?:and|but)? ?(?:we're|we are|it's|it is) (?:out|sold out|not here|not in stock)(?: of (?:it|them))?)$/,
      );
      if (!m) return null;
      const what = (
          /^(it|one|that)$/.test(m[1])
            ? s.slice(0, m.index).replace(/\b(someone|somebody|a|the|customer|lady|guy|man|woman|he|she|they)\b/g, '')
            : m[1]
        )
          .replace(/\b(book|title|item|comic|thing|something|one|that)\b/g, '')
          .trim(),
        nice = what.length > 1 ? '“' + what.replace(/(^|\s)[a-z]/g, c => c.toUpperCase()) + '”' : 'it';
      return {
        t:
          '🙋 We don’t have ' +
          nice +
          ':\n' +
          steps([
            'Look on the shelf once more, and in back.',
            'Say: “I can write it down and we will see if we can get it.” Don’t promise a day or a price yet.',
            'Write the title, their name, their number and when they need it. Read it back.',
            'It goes on the list for whoever orders. ' +
              (isMgr() ? 'You order it from there.' : 'They hear from us when it comes in.'),
          ]),
        acts: link('✍️ Write it down', '#/jot').concat(
          link('⚡ Order it now', '#/wantbook'),
          link('🛒 Take a customer order', '#/neworder'),
        ),
      };
    },
    ({ q, s }) => {
      const m =
        s.match(
          /\b(?:held|holds?|holding|waiting|put aside|set aside|on hold|kept|ordered|order|package|pull|anything|something)\b[^.?!]{0,18}\bfor (?!me\b|us\b|somebody\b|someone\b|a\b|an\b|the\b|my\b|our\b|her\b|him\b|them\b|that\b|this\b|customers?\b|how\b|sale\b|pickup\b|\d)((?:mr |mrs |ms |miss )?[a-z'-]+(?: [a-z'-]+)?)$/,
        ) || s.match(/\b(?:is|are|do we have|did)\b.*\bfor ((?:mr |mrs |ms |miss )[a-z'-]+(?: [a-z'-]+)?)$/);
      // a name at the very end ("a Saga 73 for Ana") counts when something is really kept for it
      const end =
        !m &&
        /\b(is|are|do|any|got|have)\b/.test(s) &&
        s.match(/\bfor ((?:mr |mrs |ms |miss )?[a-z'-]{3,}(?: [a-z'-]+)?)$/);
      if ((!m && !(end && heldByName(end[1]).length)) || openTablet()) return null;
      const name = (m || end)[1].trim(),
        known = heldByName(name),
        cap = new RegExp(
          name
            .split(' ')
            .pop()
            .replace(/[^\w'-]/g, ''),
          'i',
        ).exec(q),
        isName = known.length || (cap && /^[A-Z]/.test(cap[0])) || /^(mr|mrs|ms|miss) /.test(name);
      if (!isName) return null;
      const nm = name.replace(/(^|\s)[a-z]/g, c => c.toUpperCase());
      return {
        t: known.length
          ? '📦 For ' +
            nm +
            ':\n' +
            list(known.slice(0, 8)) +
            '\nAsk for the phone number on it before you hand it over.'
          : 'Nothing is written down for ' +
            nm +
            ' that I can see: no hold and no open request.\nLook on the hold shelf too, and try their last name or phone number on Customer pickup.',
        acts: link('🛍️ Customer pickup', '#/pickup').concat(link('🙋 Customer wants', '#/wants')),
      };
    },
    ({ s }) =>
      !isOwner() &&
      /\b(customer|someone|somebody|they|he|she|lady|man)\b/.test(s) &&
      /\b(questions?|asks?|asked|asking)\b/.test(s) &&
      /\b(can't answer|don't know|do not know|not sure|no idea|no clue|couldn't answer)\b/.test(s)
        ? {
            t:
              'That is fine. Say: ' +
              A.SAFE_SAY.replace(/^"|"$/g, '“').replace(/“$/, '”') +
              '\nThen write down the question, their name and number, and send it. Never guess about a price, a date or a refund.',
            acts: link('Need a decision?', '#/away').concat(
              toOwner('Send it to the owner', 'A customer asked:   Name:   Phone: '),
            ),
          }
        : null,
    ({ s }) =>
      /\b(left|forgot|lost|found|left behind)\b/.test(s) &&
      /\b(glasses|phone|wallet|purse|bag|coat|jacket|keys|umbrella|hat|scarf|gloves|something|toy|cane|backpack)\b/.test(
        s,
      ) &&
      /\b(here|someone|somebody|customer|found|store|they)\b/.test(s) &&
      !/\b(my|i) (lost|forgot|left)\b|\blost my\b/.test(s)
        ? {
            soft: 1,
            t:
              'Keep it safe for them:\n' +
              steps(
                [
                  'Put it behind the counter, out of sight.',
                  'Stick a note on it: what, where you found it, the day and the time.',
                  'Tell the next shift with a note.',
                  'Someone asks for it? Have them describe it before you show it.',
                  'A wallet, a phone or keys: tell ' + (isMgr() ? 'the owner' : boss()) + ' today.',
                ].filter(x => !(isOwner() && /^A wallet/.test(x))),
              ),
            acts: link('🔁 Note for next shift', '#/handoff'),
          }
        : null,
    ({ s }) =>
      /\b(answer|pick up|picking up)\b/.test(s) &&
      /\b(the )?phone\b/.test(s) &&
      !/\b(customer wants|number|order)\b/.test(s)
        ? {
            soft: 1,
            t:
              steps([
                'Smile, it can be heard. Say the store’s name, then yours: “' +
                  (A.site().name || 'The store') +
                  ', this is ___. How can I help?”',
                'Let them finish. Write down their name and number early.',
                'Don’t know? Say you will find out and call back, and say when.',
                'Someone in front of you? Ask the caller if you may call back in a few minutes.',
              ]) + '\nNever read out card numbers, codes, or a coworker’s number or hours.',
            acts: lesson('voice').concat(link('✍️ Write a request down', '#/jot')),
          }
        : null,
    ({ s }) =>
      /\b(ring|check) (someone|somebody|people|a customer|them|customers?|her|him) (up|out)\b|\bhow (do|can) i (make|do|start) a sale\b|\bsell something\b/.test(
        s,
      )
        ? (() => {
            const l = HOWTO.find(x => x.re instanceof RegExp && x.re.test('ring it up'));
            return l ? { t: l.say(), acts: link('🧾 Ring up a sale', '#/ringup') } : null;
          })()
        : null,
    ({ s }) =>
      /\b(mistake|messed up|screwed up|wrong)\b/.test(s) &&
      /\b(sale|rang|ringing|rung)\b/.test(s) &&
      !/\b(drawer|count|day's|total|yesterday's)\b/.test(s)
        ? {
            t: 'Not paid yet? Take the item off, or clear the sale and start again.\nPaid already? Then it is a refund of that sale, back the way they paid, and a new sale done right. Write down why.\nIt happens to everyone. Say it out loud to the customer: “Let me fix that for you.”',
            acts: link('↩️ Refund: my limit and the steps', '#/away/refund').concat(
              link('🧾 Ring up a sale', '#/ringup'),
            ),
          }
        : null,
    ({ s }) =>
      /\b(gave|given|give)\b/.test(s) &&
      /\b(too much|too little|wrong|extra|not enough)\b[^.?!]{0,10}\b(change|money|cash)\b|\b\d+ too (much|little)\b|\btoo much back\b/.test(
        s,
      ) &&
      /\b(i|we)\b/.test(s) &&
      !/\b(customer says|she says|he says|they say)\b/.test(s)
        ? {
            t: steps(
              [
                'Customer still here? Say so kindly and count it again together.',
                'Gone? Let it go. Don’t put in your own money, and don’t take any out.',
                'Write down the time, the sale and how much' +
                  (A.drawerOn && A.drawerOn()
                    ? ', in the note when you count the drawer.'
                    : ', in the Note for next shift.'),
              ].concat(isOwner() ? [] : ['Tell ' + boss() + ' today. Said early, it is a small thing.']),
            ),
            acts: link('💵 Cash drawer', '#/till').concat(
              toOwner('Tell the owner', 'I gave the wrong change today. Time:   About how much: '),
            ),
          }
        : null,
    ({ s }) =>
      /\b(look ?up|find|search|check if|where is|where's)\b/.test(s) &&
      /\b(a|the|any|this) (book|comic|title|item|product|toy|game)\b/.test(s) &&
      !/\b(customer wants|price used|order)\b/.test(s)
        ? {
            t: steps([
              A.REG_LOOKUP || 'Type the title on the register: it shows the price and the count.',
              'In this app: Do we have it? on Customer wants… finds it in the stock list.',
              'Then look on the shelf. The count can be off by a few.',
              'Not here? Write it down for them.',
            ]),
            acts: link('🔎 Do we have it?', '#/cwant').concat(
              link('🔍 Where is it?', '#/trace'),
              link('✍️ Write it down', '#/jot'),
            ),
          }
        : null,
    ({ s }) =>
      /\b(bathroom|restroom|toilet|washroom)\b/.test(s) &&
      /\b(do (you|we) have|where|can (i|they|she|he)|use|is there|asked|asking)\b/.test(s) &&
      !/\b(clean\w*|paper|clog\w*|broken|flood\w*|overflow\w*|leak\w*|stock|book)\b/.test(s) &&
      A.situationRule
        ? (() => {
            const r = A.situationRule('bathroom');
            return r ? { t: '🚻 ' + r.t, acts: link('Open the full answer', '#/away/bathroom') } : null;
          })()
        : null,
    ({ s }) => {
      if (
        isMgr() ||
        !/\b(first|start|when i (get|come|arrive)|get there|arrive|begin|open(ing)?)\b/.test(s) ||
        !/\bwhat (do|should) i do\b|\bwhere do i start\b|\bhow do i open\b/.test(s) ||
        /\b(customer|if|someone|hurt|fire|first (day|week))\b/.test(s)
      )
        return null;
      const L = ((((S().shifts || {}).lists || {})[S().site] || {}).open || []).slice(0, 6);
      return {
        t:
          'When you get there:\n' +
          steps(['Clock in.'].concat(L.length ? L : ['Open Checklists and do the opening steps in order.'])) +
          '\nTick each one on Checklists. How to get in and who to text are there too, under Opening alone.',
        acts: link('✅ Checklists', '#/checklists').concat(link('⏱️ Clock in or out', '#/clock')),
      };
    },
    ({ s }) =>
      /\bwhere (do|can|should) i (write|put|log|note|type|record)\b/.test(s) &&
      /\b(what i did|my day|notes?|what happened|this down|my work)\b/.test(s)
        ? {
            t:
              'Something the next person should know: Note for next shift. It shows at the top of their Today.\nDone with a job? Tick it on Checklists. An accident or trouble: tell ' +
              (isOwner() ? 'it to Incidents' : boss()) +
              '.',
            acts: link('🔁 Note for next shift', '#/handoff').concat(link('✅ Checklists', '#/checklists')),
          }
        : null,
    ({ s }) => {
      if (
        !/\b(closed|open|hours|close)\b/.test(s) ||
        !/\b(holidays?|christmas|thanksgiving|new year'?s?|easter|july 4|fourth of july|labor day|memorial day)\b/.test(
          s,
        ) ||
        !/\b(when|are we|is the (store|shop)|what|do we)\b/.test(s)
      )
        return null;
      const now = day0(),
        cl = Object.keys(((S().shifts || {}).closed || {})[S().site] || {})
          .filter(d => d >= now)
          .sort()
          .slice(0, 6);
      return {
        soft: 1,
        t: cl.length
          ? 'Days marked closed: ' +
            cl.map(d => A.fmtDate(d)).join(', ') +
            '.\nAnother holiday? Ask before you tell a customer.'
          : 'No holiday is marked closed in the app yet. ' +
            (isMgr() ? 'Mark it on Schedule, so everyone sees it.' : 'Ask ' + boss() + ' before you tell a customer.'),
        acts: link('📅 Schedule', '#/schedule').concat(toOwner('Ask the owner', 'Which holidays are we closed?')),
      };
    },
    ({ s }) =>
      !isMgr() &&
      /\b(who|number)\b/.test(s) &&
      /\b(call|text|reach|phone)\b/.test(s) &&
      /\b(emergency|problem|stuck|wrong|trouble|help)\b/.test(s)
        ? {
            t: 'Someone hurt, a fire, a threat: 911 first.\nAnything else: ' + callSay(/landlord|alarm|plumb/i),
            acts: [['Call 911', 'tel:911']].concat(telActs(), link('I need the owner', '#/needowner')),
          }
        : null,
    ({ s }) =>
      isOwner() && /\b(who|number)\b/.test(s) && /\b(call|text)\b/.test(s) && /\b(emergency)\b/.test(s)
        ? {
            t:
              'Someone hurt, a fire, a threat: 911 first.\nFor your team, the number to text is under Opening alone, on Checklists. Plumber, landlord and alarm company go on How this store runs.' +
              (A.whoCall(/landlord|alarm|plumb/i).length
                ? '\nSaved now: ' + A.whoCall(/landlord|alarm|plumb/i).join(' · ')
                : '\nNone are saved yet.'),
            acts: [['Call 911', 'tel:911']].concat(
              link('✅ Checklists', '#/checklists'),
              link('📖 How this store runs', '#/handbook'),
            ),
          }
        : null,
  ];
  A.storeAsk = async q => {
    if (!low(q)) return null;
    const c = Object.assign({ q: String(q) }, readWho(q));
    for (const f of STORE) {
      let r = null;
      try {
        r = await f(c);
      } catch (e) {
        console.error(e); // one answer that can't be worked out never stops the rest
      }
      if (r && r.t) return Object.assign({ acts: [] }, r, { acts: (r.acts || []).slice(0, 4) });
    }
    return null;
  };
  // What the owner reads when an answer was written for the team: "ask the owner" makes no sense to the owner
  A.ownerVoice = t => {
    if (!isOwner() || !/\bowner\b/i.test(t)) return t;
    const x = String(t).replace(
        /\b(the )?owner hasn'?t written their own rule for it yet/gi,
        'You have not written your own rule for it yet',
      ),
      y = x
        .replace(/\btap (on )?["“]?I need the owner["”]?/gi, m => (m[0] === 'T' ? 'Ask you' : 'ask you'))
        .replace(
          /\b(ask|tell|text|call|message|call or text|check with|hand the customer to|send it to) the owner\b( or a manager)?/gi,
          '$1 you',
        );
    return y === x ? x : 'What your team reads. Where it says to ask or tell you, it is your call.\n' + y;
  };
  // What a question is about, past the words that are in every question: fewer than two of them shared is a guess
  const THIN = new Set(
    'a an the to of and or for in on at is are do does did i me my we our you your it this that how what when where who why can could should would will with be been am was were get got have has had there here about from up out please just any some need want know tell show help make made take give put go going day days today tomorrow yesterday week month time new old good right wrong way thing things person people someone somebody customer customers store shop work working use using app another other more much many long still if so but not no yes as by him her his she he they them their us its thanks ok okay money pay paid free start end first last left own keep back down off over one two'.split(
      ' ',
    ),
  );
  A.askCore = q =>
    low(q)
      .replace(/[^a-z0-9' ]/g, ' ')
      .split(/\s+/)
      .map(w => w.replace(/'s$/, ''))
      .filter(w => w.length > 2 && !THIN.has(w) && !/^\d+$/.test(w));

  // ---------- weighing words ----------
  // A word that is in nearly every answer ("store", "book", "first") says little; a rare one ("partnership") says what
  // the question is about. fit(question words, answer words, how many answers hold each word) is 0 to 1: the share of the
  // question's weight the answer covers. A question word no answer has counts in full, so it can't be skipped quietly.
  A.wordFit = (qw, has, df, n) => {
    let got = 0,
      all = 0;
    qw.forEach(w => {
      const v = Math.log(1 + n / (1 + (df[w] || 0)));
      all += v;
      if (has(w)) got += v;
    });
    return all ? got / all : 0;
  };
  // One slip of the finger in a word the app doesn't know: "recipt" -> receipt, "discont" -> discount. Only when one
  // known word fits, and never for a short word.
  A.fixTypos = (q, known) => {
    const near = (a, b) => {
      if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      const x = a.slice(i),
        y = b.slice(i);
      return (
        x.slice(1) === y ||
        x === y.slice(1) ||
        x.slice(1) === y.slice(1) ||
        (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
      );
    };
    return String(q || '').replace(/[A-Za-z]{5,}/g, w => {
      const l = w.toLowerCase();
      if (known.has(l) || known.has(l.replace(/(s|es|ed|ing)$/, ''))) return w;
      const c = [...known].filter(k => k.length > 4 && near(l, k));
      return c.length === 1 || (c.length === 2 && (c[0].startsWith(c[1]) || c[1].startsWith(c[0]))) ? c[0] : w;
    });
  };

  const canSee = k => !!(k && A.VIEWS[k] && A.viewOn(k));
  const everyday = q => {
    const s = String(q || '')
        .toLowerCase()
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\s?.!]+$/, '')
        .trim(),
      x = DAY.find(y => y.re.test(s));
    if (!x) return null;
    const view = [x.v, x.or].find(canSee);
    if (x.min && rank() < A.RANK[x.min]) return { t: '', say: () => x.no };
    if (x.v && !view) return null; // that screen is off for this store: let the other answers try
    return {
      t: view ? A.VIEWS[view].t : '',
      href: view ? '#/' + view + (x.go ? '/' + x.go : '') : '',
      say: x.say,
      urgent: !!x.urgent,
    };
  };
  A.askEveryday = everyday;
  // Round 30 (zv154 flyers -> "Tap Checkout", round 29 zv147 used comics -> refunds; council r61): a "can they / do we"
  // question about something the store has no rule for was answered from one word in it ("register", "store credit").
  // Those come back marked maybe: the screens say "no rule for this yet, sent to the owner" first, and the how-to only
  // as "maybe related". Payment questions ("can they pay with two cards") are not in this list and answer as before.
  const POLICY =
    /\b(?:can|may|could|is it ok(?:ay)?|are (?:we|they) allowed to|should (?:we|i))\b[^?.!]{0,50}?\b(?:leave|put up|post|hang|bring|eat|drink|smoke|vape|film|record|park|borrow|lend|advertise|sell (?:their|his|her|my)|trade|donate|plug|sleep|nurse|sit)(?:s|ing)?\b|\bdo (?:we|you|they) (?:buy|trade|sell|carry|allow|let|do consign|consign|take donations)\b|\b(?:are|is) (?:customers?|people|kids|they|someone|anyone) allowed to\b|\b(?:what'?s|what is) (?:our|the|the store'?s) (?:policy|rule)\b|\bpolicy (?:on|about|for)\b/i;
  const howto = q => {
    const day = everyday(q);
    if (day) return day;
    if (A.waterAsk(q) && A.situationRule && A.situationRule('water'))
      return { sit: 'water', href: '#/away/water', t: 'Need a decision?', say: () => ruleSay('water') };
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
    // The store's own numbers and the app's how-tos come next. A soft answer steps back for one the store wrote itself.
    busy = true;
    const mineOwn = await A.storeAsk(q);
    busy = false;
    const keep = mineOwn && !(mineOwn.soft && A.helpSearch && A.helpSearch(q).some(x => x.own && x.cov >= 0.5));
    const plain = (keep && mineOwn) || A.plainAsk(q);
    if (plain) {
      const to = x =>
        x
          ? {
              t: x[0],
              href: typeof x[1] === 'string' ? x[1] : x[1].href,
              act: typeof x[1] === 'function' ? x[1] : null,
            }
          : null;
      mine.push({ role: 'assistant', content: plain.t, link: to(plain.acts[0]), link2: to(plain.acts[1]) });
      draw();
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
  // act: a link that sets something up first (a note to the owner with words in it, an outside page in a new tab)
  const linkBtn = (l, cls, lead) =>
    h(
      'a',
      {
        class: cls,
        href: l.href,
        onclick: l.act
          ? e => {
              e.preventDefault();
              l.act();
            }
          : null,
      },
      (l.act || /^(mailto|tel):/.test(l.href) ? '' : lead) + l.t + ' ›',
    );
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
              m.link ? linkBtn(m.link, 'btn sm', 'Open ') : null,
              m.link2 ? linkBtn(m.link2, 'btn ghost sm', 'Then: ') : null,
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
