// When something comes up (#/sudden) and the Book jar (#/jar).
// Christian, Dec 10 2026: his Facebook post about kids and shoplifting drew three people offering money for a
// "donation jar" so kids who can't afford a book can get one. "Can we set that up for them on the site? And keep record
// of it through this app? Like, sudden things like this, how do those work for everything? We need a section on that."
//
// Two screens:
//   #/sudden  Playbooks for things that pop up without warning (people offer money, someone drops off boxes of books,
//             a school wants 60 copies by Friday, a post takes off, the paper calls, a group wants to fundraise in the
//             store, something goes wrong in public). Each one answers the same seven questions, so an owner or a
//             new manager knows what to do the day it happens:
//               1 Say yes or no (and how fast)  2 Online  3 At the counter  4 Money and books  5 Records
//               6 Rules and tax  7 Tell people
//             The book jar is the first worked example, with its own tracker.
//   #/jar     The book jar ledger: money in (online, counter jar, handed over), books out (title and what the jar
//             paid, never a child's name), the balance, a thank-you tally to post, and a .csv for the books.
// RULES: no child's name, photo or story is stored. Donors are named only if they said it's OK. The store is not a
// charity: the wording says plainly that gifts are not tax-deductible. Nothing here posts or changes Shopify by itself.
// Data: shared area 'jar' -> jar[site] = {gifts:[{id,date,amt,how,from,public,note,by}], books:[{id,date,title,isbn,
// paid,age,note,by}], set:{rule:'cost'|'price'}}.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay, uid} = A;
  const S = () => A.state();
  const RANKS = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANKS[S().tier] || 1) >= 3;
  const today = () => isoDay(new Date());
  const cash = n => (n < 0 ? '-$' : '$') + Math.abs(+n || 0).toFixed(2);
  const CHECKED = '2026-12-10';

  function J(site){ const s = S(); s.jar = s.jar || {}; const k = site || s.site; const j = s.jar[k] = s.jar[k] || {};
    j.gifts = j.gifts || []; j.books = j.books || []; j.set = j.set || {rule:'price'}; return j; }
  // The jar's numbers. Pure, so tests can check them.
  function tally(j){
    // A book someone bought to give (how 'book') is a normal sale: it sits on the gift shelf, it isn't jar money.
    const money = j.gifts.filter(g => g.how !== 'book'), bought = j.gifts.filter(g => g.how === 'book');
    // payer 'store' = the store gave the book from its own stock: not jar money, not a sale. It costs the store what it paid
    // for the book, and Wisconsin use tax is owed on that cost (DOR pub 201). Kept apart so the jar's balance stays honest.
    const jarBooks = j.books.filter(b => b.payer !== 'store'), storeBooks = j.books.filter(b => b.payer === 'store');
    const inn = money.reduce((t, g) => t + (+g.amt || 0), 0), out = jarBooks.reduce((t, b) => t + (b.shelf ? 0 : (+b.paid || 0)), 0);
    const storeCost = storeBooks.reduce((t, b) => t + (+b.cost || 0), 0), useTax = storeBooks.reduce((t, b) => t + (+b.useTax || 0), 0);
    const shelf = bought.reduce((t, g) => t + (+g.qty || 1), 0) - j.books.filter(b => b.shelf).length;
    const people = new Set(j.gifts.map(g => (g.from || '').trim().toLowerCase()).filter(Boolean)).size + j.gifts.filter(g => !(g.from || '').trim()).length;
    return {inn:Math.round(inn*100)/100, out:Math.round(out*100)/100, left:Math.round((inn - out)*100)/100, books:jarBooks.length, storeBooks:storeBooks.length, storeCost:Math.round(storeCost*100)/100, useTax:Math.round(useTax*100)/100, gifts:j.gifts.length, people, shelf:Math.max(0, shelf), bought:bought.length};
  }
  // What a book costs the jar. rule 'cost' = the store's cost (nobody profits), 'price' = the shelf price. Plus sales tax
  // on what's rung up, because the book is rung at the register like any sale (that keeps Shopify's count right).
  function jarPrice(rule, cost, price, taxRate){
    const base = rule === 'price' ? (+price || 0) : (+cost || +price * 0.5 || 0);
    return Math.round(base * (1 + (+taxRate || 0)) * 100) / 100;
  }
  // Wisconsin use tax on a book the store gives away: owed on what the store paid for it, not the shelf price.
  const useTaxOn = (cost, rate) => Math.round((+cost || 0) * (rate == null ? 0.055 : +rate) * 100) / 100;
  // How to offer it without singling anyone out. Never ask if they can afford it; make it sound like what happens here.
  const QUIET = [
    ['To the kid', '"Pick one you like. Today\'s is already paid for."'],
    ['To the parent, quietly', '"A neighbor left money for a book today. Would your kid like to pick one?"'],
    ['If they hesitate', '"You\'d be doing me a favor. They wanted it to go to a reader."'],
    ['Where', 'At the shelf, not at the register with a line behind them. Offer it to all sorts of kids, so it never marks anyone.'],
    ['After', 'Ring it and log it here once they\'ve stepped away. Skip the receipt unless they ask for one.']];
  // The thank-you post: numbers only, no children, donors only if they said yes.
  function tallyPost(j, storeName, link){
    const t = tally(j), names = j.gifts.filter(g => g.public && (g.from || '').trim()).map(g => g.from.trim());
    const seen = new Set(), uniq = names.filter(n => !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
    const lines = [
      'Book jar update: ' + t.books + (t.books === 1 ? ' book has' : ' books have') + ' gone home with kids who couldn\'t afford one.',
      t.inn ? 'Money in: ' + cash(t.inn) + '. Spent on books: ' + cash(t.out) + '. Left in the jar: ' + cash(Math.max(0, t.left)) + '. Books given: ' + t.books + '.' : '',
      uniq.length ? 'Thank you, ' + (uniq.length > 1 ? uniq.slice(0, -1).join(', ') + ' and ' + uniq[uniq.length - 1] : uniq[0]) + (t.people > uniq.length ? ', and everyone who gave quietly.' : '.') : 'Thank you to everyone who chipped in.',
      (j.set && j.set.rule === 'cost' ? 'Every dollar buys books at our cost, so the store doesn\'t make anything on it. ' : 'The jar pays our regular shelf price plus sales tax, just like any customer. ') + (storeName || 'We') + (storeName ? ' is' : '\'re') + ' a small business, not a charity, so gifts aren\'t tax-deductible.',
      link ? 'Add to the jar: ' + link : 'There\'s a jar at the counter if you want to add to it.'
    ];
    return lines.filter(Boolean).join('\n');
  }

  // ---------- the playbooks ----------
  // Each: id, ic, t (what happened, in the owner's words), when (how fast to act), steps {yes, online, counter, money,
  // records, rules, tell} (each a list), watch (common mistakes), tools ([label, href]).
  const Q = [['yes','Say yes or no'], ['online','On the website'], ['counter','At the counter'], ['money','Money and the books'], ['records','What to keep'], ['rules','Rules and tax'], ['tell','Tell people']];
  const PLAYS = [
    {id:'jar', ic:'🫙', t:'People offer money so kids can get books', when:'Within a day or two, while people still want to give.',
      story:'Dec 10 2026: a post about kids and shoplifting drew three people offering to fund a jar so a kid who can\'t afford a book can just have one.',
      steps:{
        yes:['Decide who it\'s for, in one sentence you can say at the counter: "Any kid who wants a book and can\'t pay for it." No forms, no proof, no questions: asking a kid to prove they\'re poor costs more than the book. Regulars count too: plenty of kids have money some days and not others.',
          'Decide what a jar book costs the jar: shelf price plus tax (the store keeps its normal margin, and the wording says "pays our regular shelf price plus sales tax, just like any customer") or our cost (the store makes nothing, and the wording says so). Either is honest; what matters is that the page says which. Set it below (Jar rules).',
          'Pick a cap per visit (one book per kid per visit is normal) so the jar lasts.',
          'Two ways to give: money in the jar, or buy a book to give. A bought book goes on a small "gift shelf" (a basket by the register works) and a kid can pick from it first.'],
        online:['In Shopify admin: Products, then Add product. Title "Book jar: give a kid a book". Type "Donation".',
          'Price $5, and add an Amount option with $5, $10 and $25. People can raise the quantity for more.',
          'Untick "Charge tax on this product" (a gift with nothing in return isn\'t a sale). Untick "This is a physical product" so checkout doesn\'t ask for shipping. Untick "Track quantity".',
          'Sales channels: Online Store and Point of Sale only. Leave it off Google, Facebook and Instagram shopping, and leave it out of discounts and rewards.',
          'Put the plain wording (below) in the description. Then copy the product\'s link for the post.',
          'Buy a book to give, online: they add any book to the cart, choose in-store pickup, and write "for the book jar" in the order note. When it comes in, put it on the gift shelf instead of the pickup shelf, and log it here.',
          'If your online store is still behind a password, the public can\'t open the page. Either open the store, or share the link only after it is.'],
        counter:['A clear jar by the register with a small card (printed from this screen\'s wording). Clear, so people see it working.',
          'Once a week, count it with a second person if you can, write the total here ("Money in", from: counter jar), and ring it in Shopify POS as the Book jar product paid with cash, so it lands in the same report as the online gifts.',
          'Someone buys a book to give: ring it as a normal sale (they pay the tax), put it on the gift shelf, and log it here under "Money in" as "Bought a book to give". A kid who takes it from the gift shelf is logged with "From the gift shelf" ticked: the jar pays nothing.',
          'When a kid picks a book: ring it like any sale (at shelf price, or take it down to cost if that is your jar rule), and pay with the custom payment "Book jar" (Shopify admin: Point of Sale, Settings, POS app, Checkout, Add custom payment type, name it Book jar; not under Payments, which would show it to online shoppers). Shopify\'s stock count stays right. Then log it here under "Books out". Hand it over quietly, like any other sale.'],
        money:['Gifts are income to the store (your LLC), not sales. They go on the tax return like other income; this screen\'s .csv is the record.',
          'The books are your inventory sold the normal way, so their cost is already in your cost of goods sold. At our cost, money in and cost out cancel: the store neither makes nor loses on the jar.',
          'A book someone bought to give is just a sale to them; nothing changes in your books when it goes home with a kid.',
          'Don\'t take a charitable write-off for jar books: the jar paid for them, and a business that isn\'t a charity can\'t claim one for this anyway.'],
        records:['Each gift: date, amount, how it came in (online, counter jar, handed over), the name only if they want thanks in public.',
          'Each book: date, title, what the jar paid. Never the child\'s name, photo or story.',
          'The weekly jar count, with who counted.'],
        rules:['The store is a business, not a charity: gifts are NOT tax-deductible. Say so on the product page and the counter card. Saying it plainly is also what keeps you on the right side of Wisconsin\'s rules on asking for donations.',
          'Spend it only on what you said (books for kids). Don\'t promise ahead of time where leftover money would go; if the jar ever closes, decide then and tell people what you did.',
          'Sales tax: the gift itself isn\'t taxed. The book is taxed when it\'s rung up, and the jar pays that tax. (A book you just hand out for free, bought tax-free for resale, would owe Wisconsin use tax on its cost instead, so ringing it up is the simpler path.)',
          'Card fees come out of online gifts like any sale (about 3%). The jar can absorb them, or say "minus card fees" on the page.'],
        tell:['Reply to the people who offered first, with the link. They asked; a fast answer is the thank-you.',
          'Post the tally every month or so (copy it from this screen): money in, spent, left and books given. Numbers, never kids.',
          'Thank donors by name only if they said yes.']},
      watch:['Taking money before you\'ve said where it goes.', 'Photos or names of the kids who got books.', 'Calling it a charity or saying it\'s tax-deductible.', 'Letting the cash jar sit uncounted for months.'],
      tools:[['Open the book jar', '#/jar']]},
    {id:'bookdrop', ic:'📦', t:'Someone wants to give you boxes of books', when:'Same day: say when you can look, not yes on the spot.',
      steps:{
        yes:['Thank them and set a time to look through the boxes. You don\'t have to take everything: "We\'ll keep what we can sell and pass the rest on" is a fine answer.',
          'Say before they leave whether it\'s a gift or a trade-in for store credit. Mixing them up is where hard feelings come from.'],
        online:['Nothing to set up. Used books that pass the online rules can go online later like any other.'],
        counter:['Sort into sell, pass on (library sale, school, little free library), and recycle. Water damage, mildew and torn covers go straight out.',
          'Price and sticker the keepers the normal way.'],
        money:['Donated books cost you nothing, so their cost in your books is $0 and every sale is profit (and taxable income). Store credit you give counts as what you paid for them.'],
        records:['Date, who, roughly how many, gift or credit, and how much credit if any.'],
        rules:['You can\'t give the donor a receipt for a tax write-off: the store isn\'t a charity. If they want one, point them to the library\'s Friends sale.'],
        tell:['A quick thank-you post (with their OK) about the find: people love seeing where their books went.']},
      watch:['Saying yes to everything and filling the basement.', 'Not deciding gift vs credit up front.'],
      tools:[['Price used books', '#/inventory']]},
    {id:'bigorder', ic:'🏫', t:'A school, church or club wants a big order fast', when:'Within a day: give a date you can keep.',
      steps:{
        yes:['Ask for the list, the count, the date they need it by, and who pays (school check, purchase order, card).',
          'Check shelf first, then vendors. Quote a price and a date in writing. Your 50% margin rule bends for big orders, but know by how much before you say yes.'],
        online:['Nothing public. If they\'ll pay by card, a draft order in Shopify sends them a payment link.'],
        counter:['Ask for a deposit (half is normal) before you order. Set the books aside with their name when they come in.'],
        money:['A school is often tax-exempt: get their Wisconsin exemption certificate (S-211) before you ring it, and keep it.',
          'A deposit isn\'t income until the books are handed over; log it as a deposit.'],
        records:['The list, the quote, the deposit, the exemption form, and the pickup.'],
        rules:['Without the S-211 on file, charge sales tax. With it, don\'t.'],
        tell:['With their OK, a post after the pickup ("Our books are going to the 4th grade at ...") is some of the best word of mouth there is.']},
      watch:['Ordering before the deposit.', 'Forgetting the exemption form and owing the tax yourself.'],
      tools:[['Order a customer\'s list', '#/listorder']]},
    {id:'viral', ic:'📣', t:'A post takes off', when:'Today: the attention fades in two or three days.',
      steps:{
        yes:['Answer comments and messages the same day. Look for asks hidden in them (a jar, an event, a book) and say yes to the ones you can keep.'],
        online:['Make sure the link people will click actually works: store open, product in stock, hours right on Google and Facebook.'],
        counter:['Tell whoever is working that more people may come in and what they\'ll ask about.'],
        money:['Nothing changes in the books; watch the week\'s sales to see if it brought anyone in.'],
        records:['Save the post\'s numbers (reach, comments) and what came from it, so you know what kind of post works.'],
        rules:['Don\'t promise anything in a comment you wouldn\'t put in writing.'],
        tell:['A follow-up post a week later ("here\'s what happened after") usually does nearly as well as the first.']},
      watch:['Going quiet after a post works.', 'A link to a store page that\'s behind a password.'],
      tools:[['Social posts', '#/social']]},
    {id:'press', ic:'📰', t:'The paper or radio wants to talk', when:'Call back the same day; ask their deadline.',
      steps:{
        yes:['Ask what the story is about and who else they\'re talking to. It\'s fine to ask for an hour to think.'],
        online:['Check your website and hours are right: people will look you up the day it runs.'],
        counter:['Tell staff it\'s coming and that only the owner speaks for the store.'],
        money:['Nothing in the books.'],
        records:['Keep the link or a clipping; it goes in the community impact report.'],
        rules:['Don\'t talk about a customer, a kid or an employee by name. "As far as I know" is a good phrase.'],
        tell:['Share it when it runs and thank the reporter.']},
      watch:['Saying something off the cuff about a person.'],
      tools:[['Community impact', '#/impact']]},
    {id:'fundraiser', ic:'🎟️', t:'A group wants to fundraise or collect in the store', when:'Within a week: get it in writing first.',
      steps:{
        yes:['Write down exactly what they want: a drop box, a flyer, a "10% of sales tonight" night, a table. Say yes only to what you can run on a busy day.'],
        online:['If you promise a share of sales, put the exact deal on the event page: what percent, of what, which days.'],
        counter:['A clear sign and a box that\'s emptied by them, not by your staff.'],
        money:['A share of sales you pass on is a business expense (a donation by the business), paid by check to the group with a note. If it\'s a 501(c)(3), keep their receipt.'],
        records:['The deal in writing, the sales it was based on, and the check you sent.'],
        rules:['Promising part of sales to a charity means you must do exactly what you said, and be able to show it. Wisconsin has rules for businesses that advertise a cause; keep it simple and written.'],
        tell:['Post the result together ("we raised $___ for ___"): it\'s good for both of you.']},
      watch:['A vague promise ("a portion of sales").', 'Cash collected by your staff for someone else.'],
      tools:[['Events', '#/events']]},
    {id:'goeswrong', ic:'⛈️', t:'Something goes wrong in public', when:'Within hours: answer once, calmly.',
      steps:{
        yes:['Read it twice. Find what\'s true in it. Decide on one fix you can offer.'],
        online:['Reply once, short and kind, with the fix and a way to reach you directly. Don\'t argue in the comments.'],
        counter:['Tell staff what was said and what you offered, so everyone answers the same way.'],
        money:['A refund or a gift card is a normal return or a discount in the books.'],
        records:['A note of what happened, when, and what you did, written that day.'],
        rules:['Never post a customer\'s name, photo or purchase. Delete only spam and threats; save a screenshot first.'],
        tell:['If you made a change because of it, say so later. People remember the fix more than the complaint.']},
      watch:['Answering angry, or answering three times.'],
      tools:[['Notes and logs', '#/notes']]}
  ];
  const GENERIC = ['Who is it for, in one sentence?', 'Does it need a page online, or is a reply enough?', 'What does the person at the counter do, and do they know?',
    'Where does the money go in the books: a sale, income, a deposit, a cost?', 'What do you need to keep, and where?', 'Is there a tax or legal rule (sales tax, use tax, charity wording, privacy)?', 'Who do you tell, and when?'];

  // Plain wording for the product page and the counter card.
  function wording(storeName, rule){
    const n = storeName || 'our store';
    if (rule !== 'cost') return {
      page:'Give a kid a book.\nAny kid who can\'t afford a book today can pick one from our shelves. No proof, no forms, no questions, and regulars too. One book per kid per visit, and they pick it. The book jar pays our regular shelf price plus sales tax, just like any customer. We post how many books have gone home.\n\nYou can also buy a specific book to give: add it to your cart, choose in-store pickup, and write "for the book jar" in the order note. It goes on our gift shelf for the next kid.\n\nPlease note: ' + n + ' is a small business, not a charity, so this gift isn\'t tax-deductible.',
      card:'BOOK JAR\nIf a kid wants a book and can\'t pay, the jar pays.\nThe jar pays our regular shelf price plus tax, like any customer.\n(We\'re a small business, not a charity: not tax-deductible.)'
    };
    return {
      page:'Give a kid a book.\nAny kid who can\'t afford a book today can pick one from our shelves. No proof, no forms, no questions, and regulars too. One book per kid per visit, and they pick it. Your gift goes in the book jar and pays for those books at our cost, so ' + n + ' doesn\'t make anything on it. We post how many books have gone home.\n\nPlease note: ' + n + ' is a small business, not a charity, so this gift isn\'t tax-deductible. Card fees come out like any purchase.',
      card:'BOOK JAR\nIf a kid wants a book and can\'t pay, the jar pays.\nEvery dollar buys books at our cost.\n(We\'re a small business, not a charity: not tax-deductible.)'
    };
  }

  // ---------- views ----------
  function playCard(p, open){
    return h('details',{class:'card gbox', id:'play-'+p.id, open:open ? '' : null},
      h('summary',null, h('b',null, p.ic+' '+p.t), h('span',{class:'small muted'}, ' · '+p.when)),
      p.story ? h('p',{class:'small muted'}, p.story) : null,
      ...Q.map(([k, label], i) => (p.steps[k] || []).length ? h('div',null, h('h3',null, (i+1)+'. '+label), h('ul',null, p.steps[k].map(s => h('li',null,s)))) : null),
      p.watch && p.watch.length ? h('div',{class:'card warn'}, h('b',null,'Watch out for'), h('ul',null, p.watch.map(s => h('li',null,s)))) : null,
      p.tools && p.tools.length ? h('div',{class:'row'}, p.tools.map(([t, href]) => h('a',{class:'btn sm',href}, t))) : null);
  }
  function suddenView(v){
    v.append(head('Grow · '+A.site().name, 'When something comes up', 'Things that pop up without warning, and how each one works from start to finish: saying yes, the website, the counter, the money, what to keep, the rules, and telling people.'));
    const want = A.param ? A.param() : '';
    v.append(h('div',{class:'list'}, PLAYS.map(p => playCard(p, want ? want === p.id : p.id === 'jar'))));
    v.append(h('div',{class:'card soft'}, h('h2',null,'Something else came up?'), h('p',{class:'small muted'},'Answer these seven, in order, before you say yes in public. Write the answers in a note so the next person can follow them.'),
      h('ol',null, GENERIC.map(q => h('li',null,q))), h('div',{class:'row'}, h('a',{class:'btn quiet sm',href:'#/notes'},'Write it in a note'))));
    v.append(h('p',{class:'small muted'}, 'Steps checked '+A.fmtDate(CHECKED)+'. Shopify moves its menus now and then; if a step doesn\'t match, the how-to guides are re-checked monthly.'));
  }

  function jarView(v){
    const j = J(), t = tally(j), store = A.site().name;
    v.append(head('Grow · '+store, 'Book jar', 'Money neighbors left so a kid can pick a book, and every book it paid for. No child\'s name is ever written down.'));
    v.append(h('div',{class:'card calm'}, h('div',{class:'row'},
      h('div',{class:'stat good'}, h('b',null,cash(t.left)), h('span',null,'in the jar now')),
      h('div',{class:'stat'}, h('b',null,String(t.books)), h('span',null,'books given')),
      t.bought ? h('div',{class:'stat'}, h('b',null,String(t.shelf)), h('span',null,'on the gift shelf')) : null,
      h('div',{class:'stat'}, h('b',null,cash(t.inn)), h('span',null,'given by '+t.people+' '+(t.people === 1 ? 'person' : 'people')))),
      t.storeBooks && isMgr() ? h('p',{class:'small'}, 'The store gave '+t.storeBooks+' more '+(t.storeBooks === 1 ? 'book' : 'books')+' from its own stock: '+cash(t.storeCost)+' at cost, '+cash(t.useTax)+' Wisconsin use tax owed on that (file it with sales tax). Not jar money.') : null,
      t.left < 0 ? h('p',{class:'small'},'The jar is '+cash(-t.left)+' short: the store covered the rest. Log the next gifts and it evens out.') : null,
      h('p',{class:'small muted'},'How it works, start to finish: ', h('a',{href:'#/sudden/jar'},'When something comes up: the book jar'), '.')));

    // give a book (anyone at the counter)
    const rule = j.set.rule === 'cost' ? 'cost' : 'price';
    const bt = h('input',{type:'text',name:'title',maxlength:'140',required:true,placeholder:'Title, or scan the barcode'});
    const bc = h('input',{type:'number',name:'cost',min:'0',step:'0.01',inputmode:'decimal',placeholder:rule === 'cost' ? 'Our cost' : 'Shelf price'});
    const bp = h('input',{type:'number',name:'paid',min:'0',step:'0.01',inputmode:'decimal',required:true,placeholder:'What the jar paid, with tax'});
    const taxRate = 0.055;
    bc.addEventListener('input', () => { if (bc.value) bp.value = jarPrice(rule, bc.value, bc.value, taxRate).toFixed(2); });
    // Plain words on purpose: a customer glancing at the screen sees "Paid ahead", nothing about need.
    const bo = h('input',{type:'number',name:'ourcost',min:'0',step:'0.01',inputmode:'decimal',placeholder:'What we paid for it'});
    const jarWrap = h('label',{class:'f'},'Paid from the jar', bp), costWrap = h('label',{class:'f'},'Our cost (use tax is figured on this)', bo);
    const payer = h('select',{name:'payer','aria-label':'Who paid'}, [['jar','The jar'],['store','The store gave it']].map(([k, t]) => h('option',{value:k},t)));
    costWrap.style.display = 'none';
    payer.addEventListener('change', () => { const st = payer.value === 'store'; costWrap.style.display = st ? '' : 'none'; jarWrap.style.display = st ? 'none' : ''; bp.required = !st; bo.required = st; });
    const bf = h('form',{class:'card grid'}, h('h2',null,'📕 Paid ahead'),
      h('p',{class:'small muted'}, 'Log it after they\'ve stepped away. Never a name. ', h('a',{href:'#quiet'},'How to offer it quietly')),
      h('label',{class:'f'},'Book', bt),
      h('label',{class:'f'},'Who paid', payer),
      h('label',{class:'f'}, rule === 'cost' ? 'Our cost (fills the next line)' : 'Shelf price (fills the next line)', bc),
      jarWrap, costWrap,
      t.shelf ? h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'shelf',onchange:e => { bp.required = !e.target.checked; if (e.target.checked) bp.value = '0'; }}), ' From the gift shelf (someone already bought it: '+t.shelf+' there now)') : null,
      h('label',{class:'f'},'About how old (optional)', h('select',{name:'age'}, ['', 'Little kid', 'Grade school', 'Middle school', 'Teen'].map(x => h('option',{value:x}, x || 'Skip')))),
      h('button',{class:'btn',type:'submit'},'Save'));
    bf.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(bf), paid = +d.get('paid'), title = String(d.get('title')).trim();
      if (!title) return;
      if (d.get('payer') === 'store'){ const cost = +d.get('ourcost'); if (!(cost >= 0)) return;
        j.books.unshift({id:uid(), date:today(), title, payer:'store', paid:0, cost:Math.round(cost*100)/100, useTax:useTaxOn(cost, taxRate), age:String(d.get('age') || ''), by:A.me()});
        A.save(); toast('Saved. The store gave this one.'); A.route(); return; }
      if (!(paid >= 0)) return;
      const sh = !!d.get('shelf'); j.books.unshift({id:uid(), date:today(), title, payer:'jar', paid:sh ? 0 : Math.round(paid*100)/100, shelf:sh, age:String(d.get('age') || ''), by:A.me()});
      A.save(); toast('Saved. One more book out in the world.'); A.route(); });
    v.append(bf);
    v.append(h('details',{class:'card gbox',id:'quiet'}, h('summary',null, h('b',null,'How to offer it quietly')),
      h('dl',null, ...QUIET.flatMap(([k, t]) => [h('dt',null,k), h('dd',null,t)])),
      h('p',{class:'small muted'}, 'At the register: ring it at '+(rule === 'cost' ? 'our cost' : 'the shelf price')+' plus tax and pay with the jar\'s custom payment. If the store is giving it instead, ring it as a 100% discount so the stock count stays right. The payment\'s name can show on the receipt and in the order, so give it a plain name like "Paid ahead".')));

    // money in
    const gf = h('form',{class:'card grid'}, h('h2',null,'💵 Money in'),
      h('label',{class:'f'},'Amount', h('input',{type:'number',name:'amt',min:'0.01',step:'0.01',inputmode:'decimal',required:true})),
      h('label',{class:'f'},'How it came in', h('select',{name:'how'}, [['online','Online (Shopify)'],['jar','Counter jar count'],['hand','Handed to us'],['check','Check'],['book','Bought a book to give (goes on the gift shelf)']].map(([k, t]) => h('option',{value:k},t)))),
      h('label',{class:'f'},'From (optional)', h('input',{type:'text',name:'from',maxlength:'80',placeholder:'Name, or leave blank'})),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'public'}), ' They\'re OK being thanked by name in public'),
      h('label',{class:'f'},'Note (optional)', h('input',{type:'text',name:'note',maxlength:'140',placeholder:'e.g. counted with Sam, or the book\'s title'})),
      h('button',{class:'btn',type:'submit'},'Add to the jar'));
    gf.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(gf), amt = +d.get('amt'); if (!(amt > 0)) return;
      j.gifts.unshift({id:uid(), date:today(), amt:Math.round(amt*100)/100, how:String(d.get('how')), from:String(d.get('from') || '').trim(), public:!!d.get('public'), note:String(d.get('note') || '').trim(), by:A.me()});
      A.save(); toast('Added to the jar'); A.route(); });
    v.append(gf);

    // lists
    const HOW = {online:'Online', jar:'Counter jar', hand:'Handed over', check:'Check', book:'Bought a book to give'};
    const del = (arr, x) => () => { if (!confirm('Remove this line?')) return; const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); A.save(); A.route(); };
    v.append(h('div',{class:'card'}, h('h2',null,'Books given ('+j.books.length+')'),
      h('div',{class:'list'}, j.books.length ? j.books.slice(0, 200).map(b => h('div',{class:'item'},
        h('span',{class:'meta'}, A.fmtDate(b.date)+' · '+(b.payer === 'store' ? 'store gave it · cost '+cash(b.cost) : b.shelf ? 'from the gift shelf' : cash(b.paid))+(b.age ? ' · '+b.age : '')+' · by '+b.by), h('b',null,b.title),
        isMgr() ? h('button',{class:'linkbtn small',type:'button',onclick:del(j.books, b)},'Remove') : null)) : [h('p',{class:'muted'},'No books given yet.')])));
    if (isMgr()) v.append(h('div',{class:'card'}, h('h2',null,'Money in ('+j.gifts.length+')'),
      h('div',{class:'list'}, j.gifts.length ? j.gifts.slice(0, 200).map(g => h('div',{class:'item'},
        h('span',{class:'meta'}, A.fmtDate(g.date)+' · '+(HOW[g.how] || g.how)+(g.public ? ' · OK to thank in public' : '')+' · logged by '+g.by), h('b',null, cash(g.amt)+(g.from ? ' from '+g.from : '')),
        g.note ? h('span',{class:'small muted'},g.note) : null,
        h('button',{class:'linkbtn small',type:'button',onclick:del(j.gifts, g)},'Remove'))) : [h('p',{class:'muted'},'Nothing logged yet.')])));

    // the thank-you post, the wording, the rules
    if (isMgr()){
      const link = h('input',{type:'url',placeholder:'Book jar page link (optional)',value:j.set.link || ''});
      const out = h('textarea',{rows:'7','aria-label':'Thank-you post'}, tallyPost(j, store, j.set.link));
      link.addEventListener('change', () => { j.set.link = /^https:\/\//.test(link.value) ? link.value.trim() : ''; A.save(); out.value = tallyPost(j, store, j.set.link); });
      v.append(h('div',{class:'card'}, h('h2',null,'📣 Thank-you tally to post'), h('p',{class:'small muted'},'Numbers, never kids. Donors are named only if they said yes. Edit before you post.'),
        h('label',{class:'f'},'Link', link), out, h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:()=>A.copy(out.value)},'Copy'))));
      const w = wording(store, rule);
      v.append(h('details',{class:'card gbox'}, h('summary',null, h('b',null,'Wording for the product page and the counter card')),
        h('label',{class:'f'},'Shopify product description', h('textarea',{rows:'7',readonly:true}, w.page)), h('button',{class:'btn quiet sm',type:'button',onclick:()=>A.copy(w.page)},'Copy'),
        h('label',{class:'f'},'Counter card', h('textarea',{rows:'4',readonly:true}, w.card)), h('button',{class:'btn quiet sm',type:'button',onclick:()=>A.copy(w.card)},'Copy')));
      const sel = h('select',{'aria-label':'What a jar book costs the jar'}, [['price','Shelf price (the store keeps its usual margin)'],['cost','Our cost (the store makes nothing)']].map(([k, t]) => h('option',{value:k, selected:rule === k ? '' : null},t)));
      sel.addEventListener('change', () => { j.set.rule = sel.value; A.save(); A.route(); });
      v.append(h('div',{class:'card'}, h('h2',null,'Jar rules'), h('label',{class:'f'},'A jar book costs the jar', sel),
        h('p',{class:'small muted'},'Gifts are income to the store, not sales; books are rung up as normal sales paid by the jar, so sales tax and Shopify\'s stock count stay right. Not a charity: gifts aren\'t tax-deductible.'),
        h('div',{class:'row'}, h('button',{class:'btn quiet sm',type:'button',onclick:()=>A.download('book-jar-'+today()+'.csv','text/csv', A.toCsv([['Date','Kind','Amount','How','From','Title','Logged by','Our cost','WI use tax'],
          ...j.gifts.map(g => [g.date,'Money in',g.amt,HOW[g.how] || g.how,g.from,'',g.by,'','']),
          ...j.books.map(b => b.payer === 'store' ? [b.date,'Store gave a book',0,'Store stock (giveaway)','',b.title,b.by,b.cost,b.useTax] : [b.date,'Book out',-b.paid,'Book jar','',b.title,b.by,'',''])]))},'Download for the books (.csv)'))));
    }
  }

  A.register({id:'jar', name:'When something comes up', what:'Playbooks for sudden things (people offer money, boxes of donated books, a big rush order, a post takes off, the paper calls, a fundraiser, a public complaint): yes or no, online, counter, money, records, rules, telling people. Plus the book jar ledger.', tiers:['staff','lead','manager','owner'],
    views:{sudden:{t:'When something comes up', ic:'⚡', render:suddenView, area:'grow', group:'Customers and community'}, jar:{t:'Book jar', ic:'🫙', render:jarView, area:'grow', group:'Customers and community'}}});
  if (A.addScreenTips) A.addScreenTips({sudden:'Something popped up? Open the one that fits and go through the seven steps in order.', jar:'Offer it quietly ("today\'s is already paid for"), ring it, then log it here under Paid ahead once they\'ve stepped away. No names of kids.'});
  if (window.SSAreas && window.SSAreas.needs) window.SSAreas.needs.push(() => { if (!isMgr() || !S().jar || !S().jar[S().site]) return [];
    const j = J(), last = j.gifts.filter(g => g.how === 'jar').map(g => g.date).sort().pop() || '', n = last ? Math.round((new Date(today()) - new Date(last)) / 864e5) : null;
    return j.gifts.length && n != null && n > 10 ? [{t:'Count the book jar at the counter (last counted '+n+' days ago)', href:'#/jar', area:'grow'}] : []; });
  window.SSJar = {tally, jarPrice, useTaxOn, quiet:QUIET, tallyPost, wording, plays:PLAYS, generic:GENERIC, J};
})();
