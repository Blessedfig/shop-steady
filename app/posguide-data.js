// "Guide me in Shopify POS": step-by-step walk-throughs for the register tasks people get wrong, plus the rules that
// check the result afterwards ("Done right?") and count where people get stuck. No screen code here, so the rules run
// in Node tests and in the app the same way.
// Christian, Dec 19 2026: "If there's like a seamless way to like run people through the task and have it be done in the
// Shopify system correctly, if they get stuck at any point, like it can not take over, but start guiding them through it
// ... based on wherever they're at."
// Steps follow Shopify's own help pages (checked Dec 19 2026; each guide links its page). Shopify changes POS often, so each
// guide carries a checked date and the owner re-checks it monthly like the vendor guides (how-to-everywhere rule).
// Each step: see = what is on the POS screen when you are at this step (the "Where are you?" list), do = what to tap,
// why = why it matters to the person doing it, stuck = what to try when it doesn't look like that.
(function(){
  'use strict';
  const CHECKED = '2026-12-19';

  const GUIDES = [
    {id:'return', t:'Return or refund a sale', ic:'↩️', checked:CHECKED, check:'return',
      src:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/order-management/complete-refund-orders',
      when:'A customer brings something back and wants their money back (or store credit).',
      rule:'return',
      steps:[
        {id:'order', see:'The POS home screen, or the Orders list', spot:['home','nav-orders'], do:'Tap Orders (the receipt icon at the bottom). Find the sale: search the customer\'s name or the order number on their receipt, or scroll to the day they bought it.',
          why:'A return on the real order puts the money back the way it was paid and keeps the books right. A "custom sale" refund doesn\'t.',
          stuck:['No receipt? Search their name or email, or the book title, then look at the date they say they bought it.', 'Still can\'t find it: stop and ask a manager. Don\'t refund money for a sale you can\'t find.']},
        {id:'start', see:'One order open, with its items and a "Return or exchange" button', spot:['order','btn-return'], do:'Tap Return or exchange.',
          why:'This is the only button that both refunds the money and can put the item back in stock.',
          stuck:['No "Return or exchange" button? Your login may not be allowed to do returns. Ask a manager to do it, or to give your role the "Return, exchange, and cancel orders" permission.', 'If the order says it was already refunded, it was. Don\'t refund it again.']},
        {id:'qty', see:'The order\'s items with − and + next to each', spot:['return','plus'], do:'Tap + once for each item they brought back. There is no "select all": tap + on every item. Scanning doesn\'t work on this screen.',
          why:'Only what you pick here gets refunded. Picking it here, not typing an amount, keeps the stock count right.',
          stuck:['Whole order back? Tap + on every line, up to the number they bought.', 'Picked too many? Tap − to take it back off.']},
        {id:'reason', see:'"Return reason" and "Note" under the items', spot:['return','reason'], do:'Tap Return reason and pick one (Changed mind, Damaged, Wrong item…). Add a short note if it helps, like "cover torn".',
          why:'Reasons show the owner what keeps coming back and why, so they can fix it at the source.',
          stuck:['Don\'t see a reason list? It may be further down. Scroll.']},
        {id:'restock', see:'"Restock at this location" switch', spot:['return','restock'], do:'Leave Restock ON if it goes back on the shelf to sell again. Turn it OFF for anything damaged, worn or missing parts (tap that item, then the restock switch).',
          why:'Restock puts it back in the count. A damaged book counted as sellable makes the shelf count wrong and someone will promise it to a customer.',
          stuck:['Not sure if it\'s sellable? Turn restock off and put it in the back for the owner to look at.']},
        {id:'refund', see:'A "Refund" button with an amount', spot:['return','refund'], do:'Check the amount, then tap Refund. Pick how the money goes back: to the same card or cash they paid with. Store credit if the store\'s rule says so (see "Our rule" above).',
          why:'Money back the way it came in is the safe default: card to card, cash to cash. Cash back on a card sale is how refund scams work.',
          stuck:['Amount looks wrong? Tap Edit amount only if a manager said so (a partial refund).', 'Card not there anymore? Ask a manager: store credit or cash, their call.', 'Paid two ways? Choose Split refund and put each part back where it came from.']},
        {id:'done', see:'"Next", then the receipt screen', spot:['receipt','done'], do:'Tap Next, give them a receipt if they want one, then tap Done. Then tap "Check it" below.',
          why:'The receipt is their proof. "Check it" reads the order back from Shopify and tells you if anything is off while the customer is still here.',
          stuck:['Closed it by mistake before the receipt? Open the order again from Orders: the refund is there and you can send the receipt from it.']}]},
    {id:'exchange', t:'Swap an item (exchange)', ic:'🔁', checked:CHECKED, check:'return',
      src:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/order-management/exchange',
      when:'A customer wants a different item instead of what they bought.',
      rule:'return',
      steps:[
        {id:'order', see:'The POS home screen, or the Orders list', spot:['home','nav-orders'], do:'Tap Orders and open their sale (search name or receipt number).',
          why:'Starting from the real sale keeps what they paid tied to what they take home.', stuck:['Can\'t find it: ask a manager before swapping anything.']},
        {id:'pick', see:'One order open, with "Return or exchange"', spot:['return','plus'], do:'Tap Return or exchange, then tap + on the item they are bringing back. Pick a Return reason.',
          why:'This takes the old item off their bill.', stuck:['No button? Your login can\'t do returns. Ask a manager.']},
        {id:'pro', see:'The returned item in the cart, and a "Done" button', spot:['cart','checkout'], proOnly:true,
          do:'With POS Pro: tap Done, then scan or search the new item and add it. The button at the bottom shows what they owe or what you give back.',
          why:'One sale covers both, so the money difference is right without math.',
          stuck:['Still only see "Refund"? Tap Done first, then add the new item from the home screen.', 'Automatic discounts don\'t apply on exchanges. Use a custom discount if a manager says so.']},
        {id:'lite', see:'A "Refund" button with an amount', spot:['return','refund'], liteOnly:true,
          do:'Without POS Pro: finish this as a return first (Refund, back the way they paid, or store credit), then ring the new item as a normal sale.',
          why:'POS without Pro can\'t do both in one go. Two clean steps keep both the money and the stock right.',
          stuck:['They want to "just swap": still do the two steps. The difference is what they pay or get back.']},
        {id:'done', see:'The checkout or receipt screen', spot:['receipt','done'], do:'Take payment (or give the difference back), give the receipt, tap Done. Then tap "Check it".',
          why:'The check catches a swap where the old item wasn\'t restocked or the money went the wrong way.', stuck:[]}]},
    {id:'giftcard', t:'Sell a gift card', ic:'🎁', checked:CHECKED, check:'',
      src:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/payment-management/gift-cards/sell-gift-cards-pos',
      when:'Someone buys a gift card (paper card or emailed).',
      rule:'giftcard',
      steps:[
        {id:'tile', see:'The POS home screen', spot:['home','tile-gift'], do:'Tap the Add gift card tile. (Don\'t ring it as a custom sale: a custom sale has no balance, so nobody can see what\'s left on it.)',
          why:'A real Shopify gift card keeps its balance, works online too, and the tax is handled when it\'s spent, not when it\'s sold.',
          stuck:['No "Add gift card" tile? The owner adds it once: Shopify admin › Point of Sale › POS editor › smart grid › add tile › Gift card. Until then, ask the owner.', 'No gift card product yet? The owner makes one in Shopify admin › Products › Gift cards.']},
        {id:'kind', see:'"Digital gift card" and "Physical gift card"', spot:['giftkind','physical'], do:'Tap Physical for a card you hand them, Digital for one emailed to them.',
          why:'Physical ties the balance to the code on the card in their hand.', stuck:[]},
        {id:'amount', see:'The gift card product and amounts', spot:['giftkind','amount'], do:'Tap the gift card product, then an amount, or Custom gift card and type the amount, then Next.',
          why:'', stuck:[]},
        {id:'code', see:'A camera, or "Enter code"', spot:['giftkind','code'], do:'Physical card: tap Enter code, type the code printed on the card, tap Add.',
          why:'The code is the card. Typed wrong, the money goes onto a card nobody has.', stuck:['Card has no code? Use a different card, or sell a digital one instead.']},
        {id:'pay', see:'"Checkout" with the amount', spot:['cart','checkout'], do:'Tap Checkout, take payment, give the receipt, Done.',
          why:'After you leave this screen you can\'t see a digital card\'s code again, so print or email the receipt.', stuck:[]}]},
    {id:'discount', t:'Give a discount', ic:'🏷️', checked:CHECKED, check:'',
      src:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/discount-management/applying-discounts',
      when:'A coupon, a code, or a discount a manager said yes to.',
      rule:'discount',
      steps:[
        {id:'which', see:'The cart with items in it', spot:['cart','discount'], do:'Whole sale: tap Apply discount (tile) or More actions › Apply discount. One item: tap that item in the cart instead. A code: tap Apply discount and type the code.',
          why:'A discount on the right item keeps the margin math right for that item.', stuck:['Several items? Tap one, then tap the others (or Select all), then Apply custom discount.']},
        {id:'kind', see:'"Percentage" and "Amount"', spot:['discount','pct'], do:'Tap Percentage (10% off) or Amount ($5 off). Type it and tap Apply.',
          why:'', stuck:['"Price after discount" lets you type the final price instead.']},
        {id:'check', see:'The cart total', spot:['cart','total'], do:'Look at the total before payment. Say the new price out loud to the customer.',
          why:'Saying it catches a typo (50% instead of 5%) before the money moves.', stuck:['Wrong? Tap the discount line in the cart and remove it, then do it again.']}]},
    {id:'remove', t:'Take something off the sale', ic:'🗑️', checked:CHECKED, check:'',
      src:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/order-management/edit-remove-item',
      when:'Wrong item scanned, they changed their mind before paying, or start the sale over.',
      rule:'',
      steps:[
        {id:'tap', see:'The cart with items in it', spot:['cart','line'], do:'Tap the item. To change how many, tap − or +. To take it off, tap Remove.',
          why:'Taking it off before payment is clean. After payment it becomes a return.', stuck:['Already paid? Use the "Return or refund a sale" guide instead.']},
        {id:'all', see:'An item selected, with "Select all"', spot:['cart','line'], do:'To clear the whole sale: tap an item, tap Select all, then Remove.',
          why:'', stuck:[]}]},
    {id:'checkout', t:'Ring up a sale', ic:'🧾', checked:CHECKED, check:'',
      src:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/payment-management/accepting-payments',
      when:'A customer is buying something: card or cash.',
      rule:'',
      steps:[
        {id:'add', see:'The POS home screen', spot:['home','search'], do:'Scan each item\'s barcode, or tap Search, type the title and tap it. Each one shows in the cart on the right.',
          why:'Scanning the real item keeps the stock count right and the price the one on file.', stuck:['Won\'t scan? Type the ISBN or title in Search.', 'Not in Shopify at all? Ask a manager before ringing a custom sale.']},
        {id:'go', see:'The cart with items and a Checkout button', spot:['cart','checkout'], do:'Count the items in the cart against the pile on the counter, then tap Checkout.',
          why:'A miscount is the most common checkout mistake, and it\'s caught here for free.', stuck:['Wrong item in the cart? Use the "Take something off the sale" guide.']},
        {id:'pay', see:'Payment choices: card, cash, other', spot:['pay','card'], do:'Card: tap Card (or Tap to Pay) and have them tap, insert or swipe on the reader. Cash: tap Cash and use the next step.',
          why:'Picking the real payment type keeps the cash drawer count right at closing.', stuck:['Reader not responding? Settings › Hardware › Card readers, reconnect. Run "Ready to open?" tomorrow before opening.', 'Card declined twice? Store rule: you may key it in, take cash, or hold the item.']},
        {id:'cash', see:'Cash amounts', spot:['pay','cash'], do:'Tap the amount they handed you (or type it). Count the change back from the screen, bill on top of the drawer until change is counted.',
          why:'Keeping their bill out until the change is counted settles any "I gave you a fifty" right away.', stuck:['Not enough change? Ask if they have smaller or a card, then try to make it work.']},
        {id:'receipt', see:'Receipt choices and Done', spot:['receipt','done'], do:'Offer a receipt (print, email or text), then tap Done for the next customer.',
          why:'The receipt is their proof for a return later.', stuck:[]}]},
    {id:'lookup', t:'Look up a price or stock', ic:'🔎', checked:CHECKED, check:'',
      src:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/inventory-management/view-inventory',
      when:'Someone asks "how much is this?" or "do you have it?" and you don\'t want it in a sale.',
      rule:'', tile:'Stock check',
      steps:[
        {id:'ours', see:'The POS home screen', spot:['home','tile-stock'], do:'Tap the Stock check tile, then scan or type. It shows the price and how many are here, and nothing goes in the cart.',
          why:'Scanning on the main screen always adds to the sale. This way there\'s nothing to take back off.', stuck:['No Stock check tile? Use the next step instead.']},
        {id:'products', see:'The bottom bar', spot:['home','nav-products'], do:'Or tap Products at the bottom, search the title, and tap it.',
          why:'Shopify\'s product page shows stock without adding to the cart.', stuck:[]},
        {id:'detail', see:'One product\'s page', spot:['product','stock'], do:'Read the price and the count for this store. Zero here? Offer to order it (Customer order tile).',
          why:'A "no" is a lost sale; "I can get it by Friday" often isn\'t.', stuck:[]}]},
    {id:'order', t:'Order a book for a customer', ic:'📦', checked:CHECKED, check:'',
      src:'https://github.com/Blessedfig/shop-steady/blob/main/shopify-app/README.md',
      when:'They want a book we don\'t have on the shelf.',
      rule:'', tile:'Customer order',
      steps:[
        {id:'tile', see:'The POS home screen', spot:['home','tile-order'], do:'Tap the Customer order tile.',
          why:'It finds every way to get the book with the real cost and shipping, so the price you say keeps the store\'s margin.', stuck:['No tile? Use "Order a book for a customer" in the Downtown Stube app.']},
        {id:'say', see:'"What do they want?" with a text box', spot:['ours','field'], do:'Tap the box and press the microphone on the keyboard. Say the title, which one, when they need it, if used is OK, and their name. Tap Look it up.',
          why:'Saying it all once gets the right edition and date without twenty questions.', stuck:['Got the title wrong? Fix the words, tap Look it up again.']},
        {id:'pick', see:'The recommended way, with price and date', spot:['ours','primary'], do:'Tell them the price and date shown under "Say". Tap Read it back.',
          why:'The price already includes shipping and keeps the margin, so you can promise it.', stuck:['"Too late" on everything? Offer the soonest date or something on the shelf.']},
        {id:'read', see:'The read-back and "They said yes"', spot:['ours','primary'], do:'Read it out loud, including the store\'s special-order words. Type their name and phone, flip "They said yes", tap Save the order.',
          why:'Reading it back is the agreement. The written copy is the record.', stuck:[]},
        {id:'deposit', see:'"Saved" and the deposit button', spot:['ours','primary'], do:'Tap Add the deposit to the cart, then check out as usual.',
          why:'Once the deposit is in, the Special orders tile watches that it really gets ordered.', stuck:[]}]},
  ];

  // The owner's store rules shown at the top of a guide ("Our rule"). Starters only; the owner edits them in Settings.
  const RULE_STARTERS = {
    return:'Like new or unopened: full refund, back the way they paid. Bought a long time ago or looks read: store credit. Not sure: ask the owner.',
    giftcard:'Sell gift cards with the Add gift card tile, not as a custom sale.',
    discount:'Only discounts on a coupon, a code, or one a manager said yes to.',
  };

  // ---------- where are you? ----------
  // The steps that apply at this store (POS Pro or not), in order.
  function stepsFor(g, pro){ return (g ? g.steps : []).filter(s => !(s.proOnly && !pro) && !(s.liteOnly && pro)); }
  const guideById = id => GUIDES.find(g => g.id === id) || null;

  // ---------- done right? ----------
  // order: what shopify-sync "order-check" returns (or the demo order). opts: {days, cardBackToCard}
  // Returns [{ok, k, t, fix}] in the order a person should read them. ok:true = fine, false = fix it, null = just so you know.
  const CARDISH = /shopify_payments|card|stripe|square|paypal/i, CASHISH = /cash/i, GIFT = /gift/i, CREDIT = /store.?credit/i;
  const kindOf = gw => GIFT.test(gw) ? 'gift card' : CREDIT.test(gw) ? 'store credit' : CASHISH.test(gw) ? 'cash' : CARDISH.test(gw) ? 'card' : (gw || 'other');
  function checkReturn(order, opts){
    opts = Object.assign({days:30}, opts || {});
    const out = [];
    if (!order || !order.name) return [{ok:false, k:'found', t:'That order wasn\'t found in Shopify.', fix:'Check the order number on the receipt (it starts with #) and try again.'}];
    const refunds = order.refunds || [];
    if (!refunds.length) return [{ok:false, k:'refund', t:'There is no refund on ' + order.name + ' yet.', fix:'The return didn\'t finish. Open the order in POS: if it still shows "Return or exchange", start again; on the last screen tap Refund, then Next and Done.'}];
    const last = refunds[refunds.length - 1];
    const paid = (order.transactions || []).filter(x => /sale|capture/i.test(x.kind) && /success/i.test(x.status || 'success'));
    const paidKinds = Array.from(new Set(paid.map(x => kindOf(x.gateway))));
    const back = (last.transactions || []).filter(x => /refund/i.test(x.kind) && /success/i.test(x.status || 'success'));
    const backAmt = back.reduce((a, x) => a + (+x.amount || 0), 0);
    const lines = last.lines || [];
    const paidAmt = paid.reduce((a, x) => a + (+x.amount || 0), 0);
    out.push({ok:true, k:'refund', t:'Refund recorded on ' + order.name + ': $' + backAmt.toFixed(2) + (lines.length ? ' for ' + lines.map(l => l.qty + ' × ' + l.title).join(', ') : '') + '.'});
    if (lines.length && backAmt === 0 && !back.length)
      out.push({ok:false, k:'money', t:'Items were returned but no money went back.', fix:'If they should get money or store credit, open the order and refund the amount (manager), or give store credit. If it was a swap, ring the new item now.'});
    const allRefunded = refunds.reduce((a, r) => a + (r.transactions || []).filter(x => /refund/i.test(x.kind) && /success/i.test(x.status || 'success')).reduce((b, x) => b + (+x.amount || 0), 0), 0);
    if (paidAmt > 0 && allRefunded > paidAmt + 0.009)
      out.push({ok:false, k:'over', t:'More was refunded ($' + allRefunded.toFixed(2) + ') than was paid ($' + paidAmt.toFixed(2) + ').', fix:'Tell the owner today. Don\'t try to fix money by hand.'});
    const backKinds = Array.from(new Set(back.map(x => kindOf(x.gateway))));
    if (back.length && paidKinds.length){
      const odd = backKinds.filter(k => !paidKinds.includes(k) && k !== 'store credit' && k !== 'gift card');
      if (odd.includes('cash') && paidKinds.includes('card')) out.push({ok:false, k:'way', t:'Paid by card, refunded in cash.', fix:'That\'s allowed, but it\'s how refund scams work. Tell the owner, and note why on the order.'});
      else if (odd.length) out.push({ok:null, k:'way', t:'Money went back by ' + odd.join(' and ') + ', but it was paid by ' + paidKinds.join(' and ') + '.', fix:'Fine if a manager said so. Otherwise tell the owner.'});
      else out.push({ok:true, k:'way', t:'Money went back the way it was paid (' + backKinds.join(' and ') + ').'});
    }
    const noRestock = lines.filter(l => /no_restock/i.test(l.restock || ''));
    if (lines.length){
      if (noRestock.length) out.push({ok:null, k:'restock', t:'Not put back in stock: ' + noRestock.map(l => l.title).join(', ') + '.', fix:'Right if it\'s damaged. If it\'s going back on the shelf, ask a manager to add it back in Stock (or open the item in Shopify and add 1).'});
      else out.push({ok:true, k:'restock', t:'Back in stock: ' + lines.map(l => l.title).join(', ') + '. Put ' + (lines.length === 1 && lines[0].qty === 1 ? 'it' : 'them') + ' back on the shelf.'});
    }
    if (order.returns === null) out.push({ok:null, k:'reason', t:'Couldn\'t read the return reason (Shopify needs to be connected again once to allow it).'});
    else if (order.returns && order.returns.length){
      const noReason = order.returns.some(r => (r.lines || []).some(l => !l.reason || /^unknown$/i.test(l.reason)));
      out.push(noReason ? {ok:null, k:'reason', t:'No return reason picked.', fix:'Next time pick a reason. The owner can make it required: Shopify admin › Point of Sale › Settings › Require return reasons.'} :
        {ok:true, k:'reason', t:'Return reason recorded.'});
    }
    if (order.createdAt && opts.days > 0){
      const age = Math.floor((Date.parse(last.createdAt || new Date().toISOString()) - Date.parse(order.createdAt)) / 86400000);
      if (age > opts.days) out.push({ok:null, k:'age', t:'Bought ' + age + ' days before the return (store rule: ' + opts.days + ' days).', fix:'Past the window the store\'s rule is usually store credit. Fine if a manager said yes.'});
    }
    return out;
  }
  const verdict = list => list.some(x => x.ok === false) ? 'fix' : list.some(x => x.ok === null) ? 'look' : 'good';

  // ---------- where people get stuck ----------
  // ev: [{g, s, k, at, r}] k: start | step | stuck | ask | done | check (s = verdict) ; r = role, never a name.
  // A run is everything one device did on one guide between start and done (or the next start).
  function stats(ev, sinceMs){
    const out = {};
    const rows = (ev || []).filter(e => !sinceMs || Date.parse(e.at) >= sinceMs);
    const open = {};
    const G = id => out[id] = out[id] || {starts:0, done:0, quitAt:{}, stuck:{}, asks:0, checks:{good:0, look:0, fix:0}};
    const quit = (id, run) => { if (run && !run.done){ const q = G(id).quitAt; q[run.last || 'start'] = (q[run.last || 'start'] || 0) + 1; } };
    rows.forEach(e => {
      const g = G(e.g), key = e.g + '|' + (e.d || '');
      if (e.k === 'start'){ quit(e.g, open[key]); open[key] = {last:'', done:false}; g.starts++; }
      else if (e.k === 'step'){ if (open[key]) open[key].last = e.s; }
      else if (e.k === 'stuck'){ g.stuck[e.s] = (g.stuck[e.s] || 0) + 1; }
      else if (e.k === 'ask'){ g.asks++; }
      else if (e.k === 'done'){ g.done++; if (open[key]) open[key].done = true; }
      else if (e.k === 'check' && g.checks[e.s] != null) g.checks[e.s]++;
    });
    Object.entries(open).forEach(([key, run]) => quit(key.split('|')[0], run));
    Object.values(out).forEach(x => { x.rate = x.starts ? Math.round(x.done / x.starts * 100) : null;
      const worst = Object.entries(x.stuck).concat(Object.entries(x.quitAt).map(([s, n]) => [s, n])).reduce((m, [s, n]) => { m[s] = (m[s] || 0) + n; return m; }, {});
      x.hardest = Object.entries(worst).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, n]) => ({s, n})); });
    return out;
  }


  // ---------- say what you need ----------
  // Christian, Dec 20 2026: a voice "what next" for staff: "order book for guest, gift card, checkout, look up". The words
  // come from the iPad keyboard's microphone in POS, or the phone's microphone in the app. First match wins, so the
  // specific ones ("gift card", "special orders") come before the general ones ("card", "order").
  const COMMANDS = [
    ['order', /\bspecial order (a|an|this|that|it|one)\b/i, 'Customer order'],
    ['open', /\b(ready to open|opening|open(ing)? up|card reader|printer|scanner|not connect|won'?t connect|reader)\b/i, 'Ready to open?'],
    ['specials', /\b(special orders?|did (it|my|the|their) .*come in|pick ?up|came in|where('s| is) (my|the|their) order)\b/i, 'Special orders'],
    ['giftcard', /\bgift ?cards?\b/i],
    ['exchange', /\b(exchange|swap|trade (it|in)|different (size|one|copy))\b/i],
    ['return', /\b(return|refund|money back|bring(ing)? (it|this) back)\b/i],
    ['order', /\b(order|get (it|one|this|a book|them) (in|for)|we don'?t have|doesn'?t have|out of stock|for (a |the )?(guest|customer))\b/i, 'Customer order'],
    ['lookup', /\b(look ?up|price|how much|how many|in stock|do (we|you) have|find)\b/i, 'Stock check'],
    ['remove', /\b(remove|take (it|that|something) off|wrong item|delete|clear|start over|void)\b/i],
    ['discount', /\b(discount|coupon|code|percent|% off)\b/i],
    ['checkout', /\b(check ?out|ring (it |them |this )?up|ring|pay(ing|ment)?|card|cash|sale|sell)\b/i],
  ];
  // Moving inside a guide by voice ("next", "back", "I'm stuck", "say it again").
  const MOVES = [['next', /\b(next|done|ok(ay)?|got it|what now|what next|then what)\b/i], ['back', /\b(back|previous|go back)\b/i],
    ['stuck', /\b(stuck|help|doesn'?t (look|work)|not there|can'?t find|wrong)\b/i], ['again', /\b(again|repeat|what\??$|say that)\b/i], ['stop', /\b(stop|quiet|cancel|never ?mind)\b/i]];
  // Christian, Dec 20 2026 playtest: "I need help checking this guy out" matched nothing. People talk in split verbs
  // ("checking him out", "ring her up", "look it up") and dictation adds filler, so: tidy the words, join split verbs,
  // try the patterns, then score loose keywords (word stems) so near-misses still land. Unsure -> the 3 closest guesses.
  function tidy(text){
    let t = ' ' + String(text || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9%' ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    t = t.replace(/\b(i need|i want|i'?d like|can you|could you|please|help( me)?( with)?|how do (i|you|we)|show me( how)?( to)?|um+|uh+|so|like|okay|ok)\b/g, ' ');
    t = t.replace(/\btak(?:e|ing)\b(?=.*(?:%|\bpercent|\bdollars?|\bbucks))(.*) off\b/, ' discount $1 ');
    const W = "(?: [a-z0-9']+){0,3}";  // up to 3 words in the middle: "checking this guy out"
    t = t.replace(new RegExp('\\bcheck(?:ing|ed|s)?' + W + ' out\\b', 'g'), ' checkout ')
         .replace(new RegExp('\\bring(?:ing|s)?' + W + ' up\\b', 'g'), ' ring up ')
         .replace(new RegExp('\\blook(?:ing|ed|s)?' + W + ' up\\b', 'g'), ' lookup ')
         .replace(new RegExp('\\b(?:give|giving|gave|pay(?:ing)?)' + W + ' (?:money )?back\\b', 'g'), ' refund ')
         .replace(new RegExp('\\btak(?:e|ing)' + W + ' off\\b', 'g'), ' remove ');
    return t.replace(/\s+/g, ' ').trim();
  }
  const stem = w => { w = w.replace(/'s$/, ''); const c = w.replace(/(ing|ed|es|s)$/, ''); return c.length >= 3 ? c : w; };
  const KEYS = {open:'open reader printer scanner connect wifi drawer', specials:'special pickup came arrive waiting',
    giftcard:'gift voucher present', exchange:'exchange swap trade instead different size', return:'return refund back unhappy broke damag',
    order:'order guest get request stock ship', lookup:'lookup price cost much many stock have find search where shelf',
    remove:'remove delete void mistake wrong clear cancel off', discount:'discount coupon code percent off sale deal', checkout:'checkout ring pay buy purchas card cash sell total'};
  const near = (w, k) => { if (w.length < 5 || k.length < 5 || Math.abs(w.length - k.length) > 1) return false; let i = 0; while (i < w.length && w[i] === k[i]) i++;
    return w.slice(i) === k.slice(i + 1) || w.slice(i + 1) === k.slice(i) || w.slice(i + 1) === k.slice(i + 1) || (w[i] === k[i + 1] && w[i + 1] === k[i] && w.slice(i + 2) === k.slice(i + 2)); };
  function scores(t){
    const words = t.split(' ').filter(Boolean).map(stem);
    return Object.entries(KEYS).map(([id, k]) => [id, k.split(' ').reduce((n, key) => n + (words.some(w => w === key || (key.length > 3 && w.startsWith(key)) || near(w, key)) ? 1 : 0), 0)])
      .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  }
  function hit(id){ const c = COMMANDS.find(x => x[0] === id) || []; return {id, guide:guideById(id), tile:c[2] || (guideById(id) || {}).tile || ''}; }
  function matchCommand(text){
    if (!String(text || '').trim()) return null;
    const t = tidy(text);
    for (const [id, re] of COMMANDS) if (re.test(t) || re.test(String(text))) return hit(id);
    const s = scores(t);
    if (s.length && (s.length === 1 || s[0][1] > s[1][1])) return hit(s[0][0]);
    return null;
  }
  // When nothing is sure: the closest guides to offer as buttons ("Did you mean…").
  function guessCommands(text, n){ return scores(tidy(text)).slice(0, n || 3).map(([id]) => id).filter(id => guideById(id)); }
  function matchMove(text){ const t = String(text || ''); for (const [k, re] of MOVES) if (re.test(t)) return k; return null; }
  // The words to say out loud for one step: where you are, what to tap, then the first "stuck" tip only when asked.
  function sayStep(g, s, i, n, stuck){
    if (!g || !s) return '';
    if (stuck) return (s.stuck && s.stuck.length ? s.stuck.join(' ') : 'Ask a manager to look with you.') ;
    return 'Step ' + (i + 1) + ' of ' + n + '. ' + s.do.replace(/›/g, ', then').replace(/\s*\([^)]*\)/g, '');
  }
  // The picture for a step: app/posguide-art/<guide>-<step>.png (a simplified POS screen with the button circled).
  const artFor = (g, s) => s && s.spot ? 'posguide-art/' + g.id + '-' + s.id + '.png' : '';

  const api = {COMMANDS, MOVES, matchCommand, guessCommands, tidy, matchMove, sayStep, artFor, GUIDES, RULE_STARTERS, CHECKED, stepsFor, guideById, kindOf, checkReturn, verdict, stats};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.SSPosGuide = api;
})();
