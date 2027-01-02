// Store Sim (Christian, Dec 12 2026: "We are making it a game", then picked "A store-sim game inside the app").
// You run a pretend day at your own store: customers, the phone, a delivery, a surprise. Every choice is checked
// against the store's own rules (the ones written under Store rules, else the starter rule), so the game teaches
// this store, not a generic one. Made-up money and made-up customers: nothing real changes and nothing syncs.
//   #/sim          the level map: five days, each unlocks when the one before gets 2 stars
//   #/sim/<level>  play that day (a fresh mix every time)
// Scoring (same evidence as Run the store in a week): no ranking against other people, no timer on real work.
// Points per event (best answer 10, OK 5, risky 0), plus the day's money and smiles. Your best stays on this device.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money } = A;
  const KEY = 'ss-sim';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const keep = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cents = n => Math.round(n * 100) / 100;
  const storeName = () => { try { return (A.site && A.site().name) || 'your store'; } catch (e) { return 'your store'; } };
  // The store's own rule first, then the starter (same lookup as Ask in ask.js).
  const ruleSay = id => {
    const mine = A.storeRules && A.storeRules().find(x => x.sid === id),
      start = ((window.SSReferee || {}).RULES || []).find(x => x[0] === id);
    return { text: (mine && mine.rule) || (start && start[2]) || '', own: !!(mine && mine.rule) };
  };
  const NAMES = ['Doris', 'Mr. Patel', 'a dad with two kids', 'a teen in a hoodie', 'Lorraine', 'a trucker passing through', 'Pastor Jim', 'a college student', 'Mrs. Nguyen', 'a regular', 'Hank', 'a grandma'];
  const ITEMS = [['a manga volume', 11.99], ['a bookmark', 2.5], ['a used paperback', 4], ['a hardcover', 28.99], ['a puzzle', 19.99], ['a mug', 14.99], ['a card', 5.5], ['a box set', 64.99], ['a kids\' picture book', 9.99], ['a candle', 16]];
  // Jan 1 2027 (k09, k12): the basket is this shop's own kind of thing, and the tax is the store's own rate when it's set
  const SHOPITEMS = [['a mug', 14.99], ['a card', 5.5], ['a candle', 16], ['a puzzle', 19.99], ['a gift bag', 3.5], ['a pair of socks', 12], ['a tote bag', 18.5], ['a small toy', 7.99]];
  const GAMEITEMS = [['a pack of cards', 4.99], ['a set of dice', 9.99], ['a board game', 39.99], ['card sleeves', 6.5], ['a party game', 24.99], ['a pot of paint', 4.55], ['a playmat', 22], ['a puzzle', 19.99]];
  const items = () => A.words().isBook ? ITEMS : A.suits({ only: ['games'] }) ? GAMEITEMS : SHOPITEMS;
  const rate = () => { try { const r = A.words().isBook ? 0 : +((A.storeTax && A.storeTax()) || 0); return r > 0 && r < 20 ? r / 100 : 0.055; } catch (e) { return 0.055; } };
  const say = t => A.words().isBook || typeof t !== 'string' ? t : A.ownWords(t.replace('a $30 art book', 'something for $30').replace('a $24 novel', 'a $24 item').replace('The spine is creased and it looks read.', 'The box is open and it looks used.').replace(/it looks read/g, 'it looks used').replace('read gets store credit', 'used gets store credit').replace('a read book', 'a used item').replace('A new publisher', 'A new vendor').replace('Skip the publisher', 'Skip the vendor').replace('you may want their books', 'you may want what they sell').replace('a complete S-211 form', 'a complete exemption form').replace(' (Wisconsin gives 90 days)', ''));

  // ---------- events ----------
  // A choice event: [text, points, effect on smiles, effect on money, why]. The first good answer follows the store rule.
  const C = (id, ic, scene, opts, rule) => ({ kind: 'choice', id, ic, scene: say(scene), opts: opts.map(o => o.map(say)), rule: rule || id });
  const EVENTS = {
    sale: () => {
      const n = 1 + Math.floor(Math.random() * 2), its = shuffle(items()).slice(0, n);
      const sub = its.reduce((s, x) => s + x[1], 0), total = cents(sub + cents(sub * rate()));
      const bills = [5, 10, 20, 50, 100].filter(b => b > total);
      const given = bills.length ? pick(bills.slice(0, 2)) : Math.ceil(total);
      return { kind: 'sale', ic: '🧾', who: pick(NAMES), its, total, given };
    },
    odd: () => {
      const total = pick([7.25, 13.4, 16.1, 8.75, 12.3]);
      const given = total < 10 ? 10 + cents(total % 1) : 20 + cents(total % 1);
      return { kind: 'sale', ic: '🪙', who: pick(NAMES), its: [['a few things', total]], total, given, noTax: true, odd: true };
    },
    giftwrap: () => C('giftwrap', '🎁', pick(NAMES) + ' buys a ceramic statue for a birthday and asks, "Can you wrap it?"', [
      ['"We don\'t wrap here, but let me find a box and pack it safely for you, and here\'s a gift receipt."', 10, 6, 0, 'The store doesn\'t wrap, and something breakable gets a box and packing.'],
      ['"Sure!" and wrap it in a paper bag with tape.', 5, 2, 0, 'Kind, but the store doesn\'t gift wrap, and a statue in a paper bag can break.'],
      ['"We don\'t do that." and hand it over as is.', 0, -8, 0, 'True, but cold, and a breakable gift needs a box.']]),
    declined: () => C('declined', '💳', 'The card reader says DECLINED for ' + pick(NAMES) + '. They tried twice. A line is forming.', [
      ['Quietly offer to type the card in by hand on the register, or cash, or hold the items until they can pay.', 10, 5, 0, 'Keep it quiet and kind; typing it in, cash or a hold are all allowed.'],
      ['Say loudly, "Your card was declined, do you have another one?"', 0, -10, 0, 'Never say "declined" loudly. It embarrasses people.'],
      ['Write the card number down to run later when it works.', 0, -2, -20, 'Never write card numbers down. That is how stores get in trouble.']]),
    hold: () => C('holds', '🗂️', pick(NAMES) + ' asks you to hold three books "until I get paid in a couple weeks."', [
      ['Hold them up to 3 days behind the counter with a name, phone and date slip, saved on Customer wants. Longer than that: a deposit, or ask the owner.', 10, 4, 0, 'Holds stay short because people forget them.'],
      ['Sure, put them in the back with no name on them.', 0, 2, -10, 'With no slip, nobody knows whose they are, and they never get back to the shelf.'],
      ['"We don\'t do holds."', 5, -6, 0, 'Holds are OK sometimes, just short ones.']]),
    check: () => C('check', '✍️', pick(NAMES) + ' wants to pay $38 by personal check. The owner is out.', [
      ['"Checks go through the owner. Can I take a card or cash instead?" If not, offer to text the owner or hold the items.', 10, 3, 0, 'Only the owner takes checks.'],
      ['Take the check; it\'s probably fine.', 0, 3, -38, 'Staff don\'t take checks. A bounced check is money gone.'],
      ['"No checks." and nothing else.', 5, -5, 0, 'Right rule, but offer the other ways to pay.']]),
    taxexempt: () => C('taxexempt', '🏫', 'A teacher buys $120 of books for her classroom and says, "We\'re tax-exempt." She has no form with her.', [
      ['Ring it up with tax as usual and explain the owner can refund the tax when a complete S-211 form comes in.', 10, 3, 0, 'No complete form, no exemption. The owner can refund the tax later (Wisconsin gives 90 days).'],
      ['Take the tax off; teachers are trustworthy.', 0, 4, -7, 'Without the form, the store owes that tax itself.'],
      ['Refuse the sale until she brings the form.', 0, -10, -120, 'You lose the sale. Ring it with tax and refund later.']]),
    returns: () => {
      const read = Math.random() < 0.5;
      return C('returns', '↩️', pick(NAMES) + ' brings back a $24 novel bought 2 weeks ago. ' + (read ? 'The spine is creased and it looks read.' : 'It still has the shrink wrap on.'), read ? [
        ['Offer store credit (it looks read).', 10, 2, 0, 'Like new gets a refund; read gets store credit.'],
        ['Full cash refund.', 5, 5, -24, 'Kind, but a read book can\'t be sold as new again.'],
        ['"No returns."', 0, -10, 0, 'The store does take returns; store credit fits here.']] : [
        ['Full refund the way they paid.', 10, 6, 0, 'Like new within 30 days: a full refund.'],
        ['Store credit only.', 5, -4, 0, 'Unopened within 30 days gets a full refund.'],
        ['Ask them why they didn\'t like it before you decide.', 5, -2, 0, 'Not needed: unopened within 30 days is a refund.']]);
    },
    bigbill: () => C('bigbill', '💵', 'First customer of the morning buys a $6 card with a $100 bill. The drawer has $40 in small bills.', [
      ['Check the bill (feel, tilt, strip), ask kindly if they have something smaller or a card, and if not, make it work and keep the $100 on top until the change is counted back.', 10, 3, 0, 'Mornings run short on change; check big bills and count back before it goes in the drawer.'],
      ['Refuse it: "We can\'t take hundreds."', 0, -8, -6, 'Try to make it work first.'],
      ['Give all $94 in small bills without checking the bill.', 0, 2, -30, 'Unchecked big bills are how fakes get in, and now the drawer has no small bills left.']], 'bigbills'),
    upset: () => C('upset', '😠', pick(NAMES) + ' is angry: their special order was supposed to be here Friday and it isn\'t.', [
      ['Let them finish, say sorry, look it up on Customer pickup, and promise a call by a set time.', 10, 6, 0, 'Let them finish, look it up, offer what you can, promise a time.'],
      ['"That\'s not my fault, I just work here."', 0, -12, 0, 'True, maybe, but it makes it worse.'],
      ['Give them a $20 gift card to calm them down.', 5, 6, -20, 'Only up to your make-it-right limit, and looking it up first may fix it for free.']]),
    lostchild: () => C('lostchild', '🧒', 'A mother runs up: "I can\'t find my son! He\'s 5, red jacket!"', [
      ['Act now: watch the door so no child leaves alone, call his name, check the kids\' section, restrooms and back room. Not found in 5 minutes: call 911.', 10, 10, 0, 'Fast and calm, door first.'],
      ['Tell her to look around; kids always turn up.', 0, -15, 0, 'Every minute counts. Act right away.'],
      ['Text the owner and wait for an answer.', 0, -10, 0, 'Act first, text the owner after.']]),
    phone: () => C('special', '📞', 'The phone rings: someone wants a book you don\'t have and needs it by Saturday.', [
      ['Take their name, phone, the title and needed-by date as a request, check if a deposit is needed, and say when they\'ll hear back.', 10, 5, 0, 'Write it down where the whole store can see it (Customer wants).'],
      ['Write it on a sticky note by the register.', 0, 2, 0, 'Sticky notes get lost. Save it as a request.'],
      ['"We don\'t have it, sorry."', 0, -6, -20, 'The store orders books. That\'s a sale walking away.']]),
    delivery: () => C('delivery', '📦', 'Three boxes arrive that nobody told you about. One box is crushed on a corner.', [
      ['Photo the crushed box before opening, check the packing slip against what\'s inside, and note anything damaged (Report damage) so the store can claim it.', 10, 0, 0, 'Claims need photos and a slip check, and they have deadlines.'],
      ['Shelve everything quickly; the line is waiting.', 0, 0, -30, 'No count, no damage claim, and the stock numbers go wrong.'],
      ['Leave the boxes for the owner.', 5, 0, 0, 'OK if you\'re busy, but snap the crushed box now while it shows.']], 'damage'),
    // k09, k12: a game shop's own moments (kept for that kind only, see LEVELS gev)
    gamenight: () => C('gamenight', '🎲', 'Friday night: 24 seats, and player number 27 walks in with a friend for the tournament.', [
      ['Say it kindly: the seats are full. Take their names for the waiting list, and show them an open table or a demo game.', 10, 5, 0, 'They stay, they play, and the seat count stays true.'],
      ['Squeeze them in; more players is better.', 5, 2, 0, 'Kind, but rounds run late and the prizes were planned for 24.'],
      ['"We\'re full." and back to the register.', 0, -8, 0, 'True, but they drove here. Offer the list or an open table.']], 'gamenight'),
    openpack: () => C('openedpacks', '🃏', 'A parent brings back a box of card packs. Two packs are open. "My son already has this set."', [
      ['Say once packs are open we can\'t take them back. Still-sealed packs: check the return rule.', 10, 2, 0, 'Nobody can tell what was in an opened pack.'],
      ['Take it all back for a full refund.', 0, 5, -40, 'Opened packs can\'t be sold again.'],
      ['Take it all back for store credit.', 5, 3, -20, 'Kinder than no, but the open packs are still a loss.']]),
    sellcards: () => C('buycards', '💼', 'Someone puts a binder of cards on the counter: "What will you give me for these?"', [
      ['Don\'t name a price. Take their name, number and photos of the best ones for the person who prices cards.', 10, 3, 0, 'The owner decides what we buy and what we pay.'],
      ['Look one up on your phone and offer half.', 0, 2, -30, 'One wrong price on a good card costs more than a day of sales.'],
      ['"We don\'t buy cards."', 0, -6, 0, 'The store might want them. Let the owner look.']]),
    registerdown: () => C('registerdown', '🖥️', 'The tablet freezes in the middle of a sale. A customer is waiting with cash.', [
      ['Check the plug, hold power to restart. Still down: take cash and write the sale on paper (title, price, time) to ring in later. Text the owner.', 10, 3, 0, 'Keep selling on paper; never write card numbers down.'],
      ['Close the store until it works.', 0, -10, -60, 'You lose every sale while it\'s down.'],
      ['Write the card number down to run later.', 0, 0, -20, 'Never write card numbers down.']]),
    buyused: () => C('buyused', '📚', 'A man drops a box of 40 used books on the counter: "What\'ll you give me?"', [
      ['Thank him, take his name, number and a photo of the box, and tell the owner. The owner decides what to buy.', 10, 3, 0, 'The owner decides what the store buys used.'],
      ['Give him $20 from the drawer.', 0, 4, -20, 'Don\'t pay from the drawer unless the owner\'s rule says you can.'],
      ['"We don\'t buy books."', 0, -6, 0, 'The store might want some. Let the owner look.']]),
    // Owner days: sample buying rules.
    margin: () => C('margin', '📈', 'A customer asks you to order a $30 art book. Your cost is $21.', [
      ['That\'s only 30% margin. Ask for a deposit, look for a better source, or decline kindly.', 10, 0, 0, 'Customer orders need at least 50% margin, new copies only.'],
      ['Order it; any sale is a sale.', 0, 2, -6, 'At 30% the shipping and time eat the profit.'],
      ['Order a cheaper used copy instead.', 0, -4, 0, 'Customer orders must be new copies.']], 'margin'),
    vendor: () => C('vendor', '🏢', 'A new publisher offers 60-day credit terms if you open an account today.', [
      ['Prepay new vendors; only Faire stays on terms.', 10, 0, 0, 'Prepaying keeps bills from piling up.'],
      ['Take the terms; free money for 60 days.', 0, 0, -40, 'Terms with every vendor turn into a pile of bills due at once.'],
      ['Skip the publisher.', 5, 0, 0, 'Safe, but you may want their books. Prepay instead.']], 'vendor'),
  };
  // Owner rules that aren't on Store rules (kept here, plain).
  const OWN = {
    gamenight: 'Seats are limited, so the count stays true. Full? Take names for a waiting list and offer an open table.',
    bigbills: 'Mornings the drawer is short on change. Ask if they have smaller or a card, but try to make it work. Check $50s and $100s (feel, tilt, strip), and keep the bill on top until the change is counted back.',
    damage: 'Photo damage before you open the box, check the packing slip, and log it under Report damage. Claims have deadlines.',
    margin: 'Customer orders need at least 50% margin, and must be new copies (no used, overstock or remainders).',
    vendor: 'New vendors are prepaid. Only Faire is on terms.',
    oddchange: 'Customers sometimes hand an odd amount (like $20.25 on a $15.25 total) so they get an even $5 or $10 back. Take it, and the register shows the even change. Odd change is OK sometimes, but keep the small bills the day needs.',
  };
  const ruleFor = id => { const r = ruleSay(id); return r.text ? r : { text: OWN[id] || '', own: false }; };
  const AWAY = ['openedpacks', 'buycards', 'giftwrap', 'declined', 'holds', 'check', 'taxexempt', 'returns', 'upset', 'lostchild', 'special', 'registerdown', 'buyused'];

  const LEVELS = [
    { id: 1, t: 'A quiet Tuesday', ic: '☕', story: 'A slow morning to learn the counter. A few sales, a gift, a hold.', ev: ['sale', 'sale', 'giftwrap', 'hold', 'phone'] },
    { id: 2, t: 'Saturday rush', ic: '🛍️', story: 'Families, a line, and money trouble at the register.', ev: ['bigbill', 'sale', 'declined', 'odd', 'returns', 'sale', 'upset'] },
    { id: 3, t: 'Holiday week', ic: '🎄', story: 'Teachers, gifts, a surprise delivery, and a check.', ev: ['sale', 'taxexempt', 'delivery', 'check', 'giftwrap', 'odd', 'phone', 'returns'], games: { t: 'Game night', ic: '🎲', story: 'A full tournament, a binder of cards, and a box of opened packs.', ev: ['sale', 'gamenight', 'sellcards', 'openpack', 'odd', 'bigbill', 'phone', 'sale'] } },
    { id: 4, t: 'The owner is away', ic: '🧭', story: 'You run it alone. Each call to the owner costs points, so lean on the store\'s rules.', ev: ['sale', 'registerdown', 'lostchild', 'buyused', 'declined', 'hold', 'odd', 'upset'], alone: true },
    { id: 5, t: 'Owner for a day', ic: '🗝️', story: 'Your turn to make the owner\'s calls: margins, vendors, and the counter still needs you.', ev: ['margin', 'vendor', 'sale', 'returns', 'check', 'delivery'] },
  ];
  // a kind's own version of a day (k12: no game night in a game shop's pretend week)
  LEVELS.forEach(L => { if (!L.games) return; const own = Object.assign({}, L); ['t', 'ic', 'story', 'ev'].forEach(k => Object.defineProperty(L, k, { enumerable: true, get: () => (A.suits({ only: ['games'] }) ? L.games[k] : own[k]) })); });
  const evOf = L => (A.words().isBook ? L.ev : L.ev.filter(k => k !== 'buyused')); // buying used books is a bookstore's moment
  const stars = pct => pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 50 ? 1 : 0;
  const unlocked = (save, id) => id === 1 || ((save.best || {})[id - 1] || {}).stars >= 2;

  // ---------- the level map ----------
  let G = null; // the day being played (memory only, like the practice rooms)
  function map(v) {
    const save = load();
    v.append(head('Training', 'Store Sim', 'Play a pretend day at ' + storeName() + '. Every answer is checked against this store\'s own rules. Made-up money: nothing real changes.'));
    v.append(h('p', { class: 'small muted' }, 'Days played: ' + (save.played || 0) + (save.played ? ' · Stars: ' + Object.values(save.best || {}).reduce((s, b) => s + (b.stars || 0), 0) + ' of ' + LEVELS.length * 3 : '')));
    v.append(h('div', { class: 'list sim-map' }, LEVELS.map(L => {
      const b = (save.best || {})[L.id], open = unlocked(save, L.id);
      return h('div', { class: 'card' + (open ? '' : ' muted') },
        h('p', { class: 'eyebrow' }, 'Day ' + L.id + (b ? ' · best ' + b.score + '% ' + '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars) : '')),
        h('h3', null, L.ic + ' ' + L.t), h('p', { class: 'small' }, L.story),
        open ? h('a', { class: 'btn' + (b ? ' ghost' : ''), href: '#/sim/' + L.id }, b ? 'Play again' : 'Play')
          : h('p', { class: 'small' }, '🔒 Get 2 stars on Day ' + (L.id - 1) + ' to open this one.'));
    })));
    v.append(h('p', { class: 'small muted' }, 'The answers come from ', h('a', { href: '#/rules' }, 'Store rules'), '. Owners: change a rule there and the game shows your wording.'));
  }

  function start(L) {
    G = { L: L.id, i: 0, ev: evOf(L).map(k => EVENTS[k]()), pts: 0, max: evOf(L).length * 10, smiles: 60, money: 0, calls: 0, log: [], done: false, answered: false };
  }

  function play(v, L) {
    if (!G || G.L !== L.id || G.done && G.restart) start(L);
    if (G.done) return results(v, L);
    const e = G.ev[G.i];
    v.append(head('Store Sim', L.ic + ' Day ' + L.id + ': ' + L.t, 'Event ' + (G.i + 1) + ' of ' + G.ev.length + ' · made-up money, nothing real changes.'));
    v.append(h('div', { class: 'row small sim-meters', role: 'status' },
      h('span', null, '😊 Smiles ' + G.smiles), h('span', null, '💵 Money ' + (G.money >= 0 ? 'all there' : money(-G.money) + ' lost or off')),
      h('span', null, '⭐ ' + G.pts + ' points'), L.alone ? h('span', null, '📞 Owner calls ' + G.calls) : null));
    const card = h('div', { class: 'card' }), add = (...xs) => card.append(...xs.filter(x => x != null && x !== false));
    v.append(card);
    const after = (pts, why, rule, smile, cash) => {
      G.pts += pts; G.smiles = Math.max(0, Math.min(100, G.smiles + (smile || 0))); G.money -= Math.abs(cash || 0);
      G.log.push({ ic: e.ic, pts, rule }); G.answered = { pts, why, rule };
      A.route();
    };
    if (G.answered) {
      const a = G.answered, r = a.rule ? ruleFor(a.rule) : null;
      add(h('p', null, h('b', null, a.pts >= 10 ? '✅ Nicely done. +10' : a.pts > 0 ? '🟡 OK. +' + a.pts : '❌ Not this time. +0')),
        h('p', null, a.why),
        r && r.text ? h('details', { open: a.pts < 10 }, h('summary', null, r.own ? 'This store\'s rule' : 'The starter rule'), h('p', { class: 'small' }, r.text)) : null,
        h('button', { class: 'btn', type: 'button', onclick: () => { G.answered = false; G.i++; if (G.i >= G.ev.length) finish(L); A.route(); } }, G.i + 1 >= G.ev.length ? 'End the day' : 'Next'));
      return;
    }
    if (e.kind === 'sale') {
      const sub = e.its.reduce((s, x) => s + x[1], 0), total = e.total;
      const right = A.changeFor ? A.changeFor(total, e.given) : { change: cents(e.given - total), parts: [], steps: [] };
      add(h('p', null, e.ic + ' ' + cap(e.who) + ' buys ' + e.its.map(x => x[0] + ' (' + money(x[1]) + ')').join(' and ') + '.'),
        e.noTax ? null : h('p', { class: 'small muted' }, 'The register adds ' + cents(rate() * 100) + '% tax: ' + money(sub) + ' + ' + money(cents(sub * rate())) + '.'),
        h('p', null, 'Total ', h('b', null, money(total)), '. They hand you ', h('b', null, money(e.given)), '.' + (e.odd ? ' (Odd amount!)' : '')));
      const inp = h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', 'aria-label': 'Change to give back', placeholder: '0.00' });
      add(h('label', null, 'How much change do you give back? ', inp),
        h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => {
          if (inp.value === '') { toast('Type the change first, or tap "Work it out with me".'); return; }
          const got = cents(+inp.value), ok = Math.abs(got - right.change) < 0.005;
          const why = (ok ? 'Right: ' : 'The change is ' + money(right.change) + '. ') + (right.parts && right.parts.length ? 'Give ' + right.parts.join(', ') + '. ' : '') +
            (right.steps && right.steps.length ? 'Count up from ' + money(total) + ': ' + right.steps.join(', ') + '.' : '') +
            (right.extra ? ' They added ' + money(right.extra) + ' so they get an even amount back instead of a pocket of coins.' : '');
          after(ok ? 10 : 0, why, e.odd ? 'oddchange' : '', ok ? 3 : -3, ok ? 0 : cents(right.change - got));
        } }, 'Give the change'),
        h('button', { class: 'btn quiet sm', type: 'button', onclick: () => {
          after(5, 'Worked it out together: ' + money(right.change) + ' back. ' + (right.steps && right.steps.length ? 'Count up from ' + money(total) + ': ' + right.steps.join(', ') + '.' : '') + ' On the real register it shows the change too; the 🧮 helper on Ring up a sale does this.', '', 1, 0);
        } }, '🧮 Work it out with me (+5)')));
      return;
    }
    add(h('p', null, e.ic + ' ' + e.scene));
    const opts = shuffle(e.opts.map((o, k) => [o, k]));
    add(h('div', { class: 'list' }, opts.map(([o]) => h('button', { class: 'btn ghost', type: 'button', style: 'text-align:left;white-space:normal', onclick: () => after(o[1], o[4], e.rule, o[2], o[3]) }, o[0]))));
    if (L.alone) add(h('button', { class: 'btn quiet sm', type: 'button', onclick: () => {
      G.calls++; const best = e.opts.slice().sort((a, b) => b[1] - a[1])[0];
      after(4, 'The owner says: ' + best[0] + ' Next time, Need a decision? has this, so you don\'t need a call.', e.rule, 0, 0);
    } }, '📞 Call the owner (costs points)'));
    else if (AWAY.includes(e.rule)) add(h('p', { class: 'small muted' }, 'Stuck? In real life, ', h('a', { href: '#/away/' + e.rule, target: '_blank' }, 'Need a decision?'), ' has the answer. Peeking is allowed.'));
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function finish(L) {
    G.done = true;
    const base = Math.round(100 * G.pts / G.max), bonus = G.smiles >= 75 ? 5 : 0, drawer = G.money < 0 ? -5 : 0;
    G.score = Math.max(0, Math.min(100, base + bonus + drawer)); G.stars = stars(G.score);
    const save = load(); save.played = (save.played || 0) + 1; save.best = save.best || {};
    const b = save.best[L.id];
    G.newBest = !b || G.score > b.score;
    if (G.newBest) save.best[L.id] = { score: G.score, stars: G.stars, at: new Date().toISOString() };
    keep(save);
  }

  function results(v, L) {
    const save = load(), next = LEVELS.find(x => x.id === L.id + 1), opens = next && unlocked(save, next.id);
    const missed = [...new Set(G.log.filter(x => x.pts < 10 && x.rule).map(x => x.rule))];
    v.append(head('Store Sim', 'End of Day ' + L.id + ': ' + L.t, storeName()));
    v.append(h('div', { class: 'card sim-result' },
      h('p', { class: 'eyebrow' }, G.newBest ? 'New best!' : 'Day done'),
      h('h2', null, G.score + '%  ' + '★'.repeat(G.stars) + '☆'.repeat(3 - G.stars)),
      h('p', null, '😊 Smiles ' + G.smiles + (G.smiles >= 75 ? ' (+5 happy customers)' : '') + ' · 💵 Money ' + (G.money >= 0 ? 'all there' : money(-G.money) + ' lost or off (−5)') + (L.alone ? ' · 📞 Owner calls ' + G.calls : '')),
      missed.length ? h('div', null, h('p', null, h('b', null, 'Worth a look before tomorrow:')),
        h('ul', null, missed.map(id => { const r = ruleFor(id); return h('li', { class: 'small' }, AWAY.includes(id) ? h('a', { href: '#/away/' + id }, r.text.split(':')[0].slice(0, 80) || id) : (r.text || id)); })))
        : h('p', null, 'Every call matched the store\'s rules. That is how the store runs without the owner.'),
      next ? h('p', { class: 'small' }, opens ? '🔓 Day ' + next.id + ', ' + next.t + ', is open.' : '🔒 2 stars opens Day ' + next.id + '.') : h('p', { class: 'small' }, '🏁 That was the last day. Play any day again for a fresh mix.')),
      h('div', { class: 'row' },
        h('button', { class: 'btn' + (opens ? ' ghost' : ''), type: 'button', onclick: () => { G = null; A.route(); } }, 'Play this day again'),
        opens ? h('a', { class: 'btn', href: '#/sim/' + next.id }, 'Day ' + next.id + ' →') : null,
        h('a', { class: 'btn quiet', href: '#/sim' }, 'All days')));
  }

  function view(v, arg) {
    const id = +(arg || (location.hash.split('/')[2] || ''));
    const L = LEVELS.find(x => x.id === id);
    if (!L) { G = null; return map(v); }
    if (!unlocked(load(), L.id)) { toast('Get 2 stars on Day ' + (L.id - 1) + ' first'); return map(v); }
    play(v, L);
  }

  A.register({ id: 'handover', views: { sim: { t: 'Store Sim', ic: '🎮', render: view, area: 'people', group: 'Training and files' } } });
  if (A.addScreenTips) A.addScreenTips({ sim: 'A pretend day at your store. Pick what you\'d do; each answer shows the store\'s rule. Made-up money: nothing real changes.' });
  if (window.SSWhy) Object.assign(SSWhy.screens, { sim: ['Practising the awkward moments on a pretend day means the real ones feel familiar, and the store\'s rules stick because you used them.', 'training'] });
  if (window.SSBasicsData) SSBasicsData.learnAt = Object.assign(SSBasicsData.learnAt || {}, { sim: ['skills'] });
  // A pretend day behind a shop's counter: a food counter, a service or a crew on the road has another day, so it waits
  // there unless the owner turns it on.
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.fam !== 'shop') t.hideViews = (t.hideViews || []).concat('sim'); });
  A.storeSim = { LEVELS, EVENTS, ruleFor, stars, cur: () => G };
})();
