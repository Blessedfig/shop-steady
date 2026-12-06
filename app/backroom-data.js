// "Behind the counter": short, optional lessons for the back-room jobs (Christian, Dec 5 2026: "How are the pages with
// tutorials coming? More needed for the different parts of our app?"). Each one is tied to the screen where the job
// happens, and counter.js shows it as the folded "Learn this" strip under that screen's title (Expert mode: one line).
// Screens: Order a customer's list, Running order list, Business papers, Bills and accounts, Email watch, Order log,
// Keep in stock, Who's this? / Customer memory, What will sell, Shelf count, Report damage, Orders all in?
// Same lesson fields as counter-data.js (tip, 30-second version + tick steps, folded go-deeper, ev = the research, each
// checked on the linked page with a strength). Every lesson is optional; nobody is ever made to read it.
// Store rules that apply (Christian): special orders are NEW copies only, at least 50% margin, vendors checked in the
// store's order before a later one is used, never Ingram or remainder sellers, no stored passwords, never pay without
// the owner's OK, and no sensitive customer notes in the app.
(function(){
  const A = window.SSApp, B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-05';
  B.chapters.push(['backroom', 'Behind the counter', 'Ordering, stock, bills and papers: the back-room jobs, done so nothing slips through the cracks.']);

  const L = {
  listorder: {ch:'backroom', ic:'🎄', t:'Ordering a whole list: shelf first, then the right vendor', min:4, who:'lead',
    now:'A list of fourteen books is fourteen chances to pay twice, pay too much, or promise a date you can\'t keep. Three habits stop all three.',
    tip:'Check the shelf before you order anything, then check vendors in the store\'s order. The screen won\'t skip a vendor you haven\'t checked.',
    short:['The most expensive book on a list is the one you order while a copy sits on your own shelf. The next most expensive is the one you buy from the wrong place, where the discount is too thin to leave any margin.',
      'So the screen goes in the same order every time: what\'s on the shelf, then each vendor in the store\'s order, then the margin on each line, then when it will arrive against when the customer needs it. You only place the orders at the end, one sheet per vendor.'],
    steps:['Type, paste or scan the list. One line per book; "Name: title" keeps who it\'s for.',
      'Look at the shelf column first. A book we have is "From shelf": pull it and set it aside with the customer\'s name.',
      'For each book left, check the vendors in order (the trail shows which ones you\'ve checked). Only move on when the earlier one says no.',
      'Look for the margin flag. Under the store\'s target, the screen shows the price that reaches it: change the price or the vendor.',
      'Check arrival against needed-by. Late? Tell the customer now, not on the day.',
      'Place each vendor\'s order on their own site with its sheet, then type the order number back here. That makes the special orders and the order log for you.'],
    numbers:[['Typical independent bookstore gross margin','46.6% (ABA ABACUS, 2018 data)'],
      ['A book from the shelf','No new cost, no wait, no shipping'],
      ['Store target on special orders','50%, so the work of finding the book pays for itself']],
    roles:{lead:'Build the list and the checks. A manager or the owner places the orders.',
      manager:'Read the margin flags before you press anything. A thin line is a price conversation, not a mistake to hide.',
      owner:'Set the margin target and which vendors are open on the screen, so everyone checks the same way you would.'},
    deep:[
      {t:'Why the vendor order matters', p:['Each vendor has a different discount, a different wait, and different rules for what you can return. Checking in a fixed order (the cheapest reliable source first) means two people working the same list get the same answer, and nobody "just grabs it on Amazon" when the publisher had it at a better discount.',
        'The trail on each book shows what every vendor said and when, so if a customer asks why it costs what it does, the answer is on the screen.']},
      {t:'New copies only', p:['Special orders are new copies unless the customer asks for used. Remainder-marked or overstock copies look like a bargain and feel like a cheat to the person opening the gift. eBay and AbeBooks lines need a tick for "new, no remainder mark" before they can be ordered.']},
      {t:'What the app can\'t do for you', list:['Amazon Business and eBay prices: type them in (there\'s no public price feed for a store\'s business price).',
        'Faire: place the order on Faire\'s site (Faire has no ordering connection for stores).',
        'Live publisher stock: only once the publisher\'s data feed is set up.']}],
    ev:[['In the American Booksellers Association\'s ABACUS-18 benchmarking report, the typical independent bookstore\'s gross margin was 46.6% (the most profitable stores: 46.9%).', 'ABA, Highlights from the ABACUS-18 report', 'https://bookweb.org/node/574653', 'some']],
    links:[['Order a customer\'s list','#/listorder'],['Running order list','#/tobuy']],
    sources:['https://bookweb.org/node/574653'],
    unsure:['ABACUS numbers are from 2018 and from stores that chose to take part; your own margin is on the Money screens. The 50% target is this store\'s own rule, not an industry number.']},

  orderonce: {ch:'backroom', ic:'📒', t:'One order log: never order the same book twice', min:3, who:'lead',
    now:'The easiest money to lose in a bookstore is a second copy of something already on its way. The order log is there so your memory doesn\'t have to be.',
    tip:'Before you add anything to an order, look at the "already ordered" line. It counts what\'s coming and what\'s in a box not counted yet.',
    short:['Double orders happen in a simple way: a book is missing from the shelf because it\'s still in a box, or still on a truck, so it gets ordered again. Then both arrive.',
      'The order log keeps every order from every vendor in one place, read from the vendors\' own emails. Every reorder screen subtracts what\'s already coming and says so in big letters, so the second order never gets placed.'],
    steps:['Place orders the usual way. The vendors\' emails come in by themselves (Email watch), or paste one if it went to a mailbox the app doesn\'t read.',
      'Faire order emails only show the first few books. Paste the full list from Faire\'s Orders page into the order log once.',
      'Reordering? Read the "Already ordered" line before you add anything. Trust it over the empty shelf.',
      'On the Running order list, everything waiting to be ordered is grouped by vendor, so you place fewer, bigger orders.',
      'When a box comes in, check it in. Then the log moves it from "coming" to "here".'],
    numbers:[['Holding stock','Often 20% to 30% of its value a year (NetSuite\'s estimate), so extra copies cost you even before they sit unsold'],
      ['A double order of 10 manga at $6 cost','$60 tied up, plus shipping both ways if you can return it at all']],
    roles:{lead:'Read the already-ordered line every time, even when you\'re sure.',
      manager:'Paste Faire\'s full order lists when they\'re placed. That\'s the gap the emails leave.',
      owner:'One person places orders per vendor, from the Running order list. Two people ordering from memory is how doubles happen.'},
    deep:[
      {t:'Why an empty shelf lies', p:['An empty spot means "not on the shelf", not "not in the building". The book might be in a box in the back, on the hold shelf for a customer, or on a truck. The order log and the check-in screen are the only places that know all three.']},
      {t:'Why one running list', p:['Each order has its own shipping and its own minimums. A list that collects everything for a vendor until it\'s worth ordering saves shipping, and it\'s the one place to look before you add a book.']}],
    ev:[['Typical inventory holding costs often make up 20% to 30% of total inventory value (storage, money tied up, damage, books that go out of date).', 'NetSuite, Inventory carrying costs', 'https://www.netsuite.com/portal/resource/articles/inventory-management/inventory-carrying-costs.shtml', 'thin']],
    links:[['Order log','#/orderlog'],['Running order list','#/tobuy'],['Email watch','#/mailwatch']],
    sources:['https://www.netsuite.com/portal/resource/articles/inventory-management/inventory-carrying-costs.shtml'],
    unsure:['The 20% to 30% figure is a software company\'s estimate for all kinds of businesses, not a study of bookstores. The double-order problem itself comes from this store\'s own orders.']},

  keepmin: {ch:'backroom', ic:'📚', t:'Keep-in-stock numbers: what should always be on the shelf', min:3, who:'lead',
    now:'"Keep 2 of volume 1" is a promise to every new reader who walks in. These numbers decide what gets reordered without anyone having to think about it.',
    tip:'Volume 1 matters most: it\'s where every new reader starts. Keep it deeper than the later volumes.',
    short:['A series sells from the front. If volume 1 is missing, nobody starts the series, so volumes 2 to 9 stop selling too. That\'s why volume 1 gets its own keep number.',
      'Set a number for each series you carry (Core series: more; everything else: one). The reorder screens compare the shelf, what\'s coming, and this number, and suggest only the difference.'],
    steps:['Open Keep in stock. Each line is a series: volume 1 keep, other volumes keep.',
      'Core series (sold 3 or more last month, or asked for at the counter): keep 2 or 3 of volume 1 and 1 or 2 of the rest.',
      'Everything else: keep 1. A guess from What will sell keeps 1 too.',
      'Change a number right on the line. Reorders use it from then on.',
      'Look at the list once a month: drop what stopped selling, raise what keeps running out.'],
    numbers:[['Volume 1 missing','Nobody can start the series, so every later volume stalls too'],
      ['Keep numbers','Only raise reorders when the shelf plus what\'s coming falls below them']],
    roles:{lead:'Change a number when you see a series keep running out. Say why in the note.',
      manager:'Review the list monthly with sales next to it.',
      owner:'Decide what counts as Core. That\'s the store\'s taste, and it shows on the shelf.'},
    deep:[
      {t:'Why numbers beat gut feel', p:['A keep number turns "I think we need more" into a rule everyone can follow, even a new hire. It also stops overbuying: if three copies are already coming, a keep of 2 means order none.']},
      {t:'When the count is wrong', p:['Keep numbers only work if the shelf count is right. If books come in but never get counted into Shopify, the app thinks the shelf is empty and keeps suggesting more. That\'s why checking in deliveries matters (see Orders all in?).']}],
    ev:[['In a simulation of store replenishment, unrecorded stock loss as small as 1% of average demand made the inventory record wrong enough to disrupt reordering; about 17% of shopper demand was lost to empty shelves.', 'Kang & Gershwin, MIT, "Information inaccuracy in inventory systems" (2004)', 'https://dspace.mit.edu/bitstream/handle/1721.1/74618/2-854-fall-2004/contents/lecture-notes/kang_gershwin_04.pdf', 'some']],
    links:[['Keep in stock','#/keepstock'],['What will sell','#/trends']],
    sources:['https://dspace.mit.edu/bitstream/handle/1721.1/74618/2-854-fall-2004/contents/lecture-notes/kang_gershwin_04.pdf'],
    unsure:['That volume 1 sells the rest of a series is booksellers\' experience, not a study we found. The Core rule (3+ sold, or asked for) is this store\'s own.']},

  trends: {ch:'backroom', ic:'📈', t:'What will sell: your own customers first, the charts second', min:3, who:'lead',
    now:'A hit on the national chart is only a hit here if people here buy it. This list starts from your own store and uses the charts as a tiebreaker.',
    tip:'Read the "why" and "how sure" on each line. "A guess" means keep one copy and watch, never a big order.',
    short:['National charts tell you what\'s popular somewhere. Your own sales, the asks written down at the counter, and what your regulars like tell you what sells here. The list weighs your store most, and lets outside signals fade after three months.',
      'Nothing gets ordered from this screen. "Keep in stock" only sets a target, and the reorder screens (with the already-ordered guard) work out what to buy.'],
    steps:['Start at the top: each line says why it ranks there and how sure the call is.',
      '"Sure" or "Fairly sure"? Tap Keep in stock to set a target.',
      '"A guess"? Keep one copy and see if it sells.',
      'Check the route: if the vendor is paused or closed, it says so. Don\'t chase a trend you can\'t get.',
      'Once a month, paste the newest chart (ICv2 posts the BookScan Top 20 mid-month) so outside signals stay fresh.'],
    numbers:[['2025 Top 20 manga (Circana BookScan, via ICv2)','Jujutsu Kaisen held the top 3 spots; VIZ had 15 of the 20'],
      ['A guess kept at 1 copy','At most one book\'s cost at risk']],
    roles:{lead:'Write down every counter ask (Customer wants a book). Those asks are the strongest local signal there is.',
      manager:'Turn "Sure" lines into keep numbers. Leave the guesses at one.',
      owner:'Decide how much shelf to give trends versus your staples.'},
    deep:[
      {t:'Why your asks count most', p:['A customer who asks at the counter is telling you exactly what they would buy, here, from you. No chart can say that. That\'s why counter notes score higher than any national list.']},
      {t:'Why trends fade', p:['A series that was hot last season may be on every used shelf now. Outside signals lose weight after three months, so last year\'s anime doesn\'t keep crowding the list.']}],
    ev:[['In the full-year 2025 Circana BookScan Top 20 manga, VIZ Media had 15 of the 20 titles (18 of 20 in 2024), and Jujutsu Kaisen held ranks 1 to 3; all twenty were shonen or seinen.', 'ICv2, Full Year 2025 Circana BookScan Top 20 manga', 'https://icv2.com/articles/markets/view/61706/manga-week-full-year-2025-circana-bookscan-top-20-manga-graphic-novels', 'strong']],
    links:[['What will sell','#/trends'],['Keep in stock','#/keepstock']],
    sources:['https://icv2.com/articles/markets/view/61706/manga-week-full-year-2025-circana-bookscan-top-20-manga-graphic-novels'],
    unsure:['BookScan counts most U.S. print sales, but not every store, and a national chart says little about one small town. That\'s why local signals score higher.']},

  shelfphoto: {ch:'backroom', ic:'📸', t:'Counting from shelf photos: the app reads, a person decides', min:3, who:'lead',
    now:'Counting a section by hand takes hours. Photos take minutes. But a photo reader makes mistakes, so the rule is simple: it suggests, you confirm.',
    tip:'One photo per shelf, straight on, left to right. Spines the app can\'t read never count until you scan them or say yes.',
    short:['Most stores\' counts are wrong more often than anyone thinks: books sell without a scan, get shelved in the wrong spot, or never get counted in. A shelf count fixes that for one section at a time.',
      'The app reads the spines it can and lists the ones it can\'t. It shows what differs from Shopify, what seems missing, and what\'s out of place. Nothing changes in Shopify until a manager reviews it and presses the button.'],
    steps:['Pick one section (start with Manga). Stand square to the shelf.',
      'Take one photo per shelf, left to right, with every spine in frame and no glare.',
      'Check the "can\'t read" list: scan each of those books by hand, or tap yes on the match.',
      'Look at gaps (Shopify says it\'s here, no photo shows it). Search the hold shelf and the back before you tick one.',
      'A manager reviews and sets the ticked counts in Shopify. A title that sold since the photo is skipped for a recount.'],
    numbers:[['Store inventory records found wrong','65% of nearly 370,000 records, in 37 stores of one retailer (DeHoratius & Raman, 2008)'],
      ['Photos per section','One per shelf; minutes instead of hours']],
    roles:{lead:'Take the photos and clear the "can\'t read" list.',
      manager:'Review gaps before you zero anything. Missing usually means "somewhere else", not "gone".',
      owner:'Start with one section and look at the Reader check line before you trust it for the whole store.'},
    deep:[
      {t:'Why counts drift', p:['Every unscanned sale, every book shelved in the wrong section, every box never counted in moves the record away from the shelf. Small drifts add up until the reorder screens suggest the wrong books.']},
      {t:'Why a person confirms', p:['A photo reader can mix up volume 7 and volume 1, or read a sticker as a title. The app never counts an unclear spine on its own, and the reader-fix log keeps score of how often it\'s right.']}],
    ev:[['Examining nearly 370,000 inventory records from 37 stores of one retailer, the researchers found 65% to be inaccurate.', 'DeHoratius & Raman, Management Science, 2008', 'https://ideas.repec.org/a/inm/ormnsc/v54y2008i4p627-641.html', 'strong']],
    links:[['Shelf count','#/shelf'],['Stock count','#/count']],
    sources:['https://ideas.repec.org/a/inm/ormnsc/v54y2008i4p627-641.html'],
    unsure:['The study looked at a large retailer, not a bookstore, and records were counted wrong if off by even one. How well the photo reader does on your shelves shows on the Reader check line.']},

  damage: {ch:'backroom', ic:'🩹', t:'A damaged box: photos first, claim inside the window', min:3, who:'lead',
    now:'A dirty or crushed book you report in time is a free replacement. One you shelve, or report late, comes out of the store\'s margin.',
    tip:'Photograph the damage and the box before anything else, and keep both. Each vendor has a deadline: Faire 14 days, PRH 10, most others 5.',
    short:['Vendors replace damaged books, but only with proof and only for a short time after delivery. The proof is a photo; the time starts the day the box arrives, not the day you open it.',
      'So open boxes the day they come, take the photos then, and start the claim from this screen. It knows each vendor\'s window and walks you through their own claim form.'],
    steps:['Open the box the day it arrives. Don\'t shelve a damaged copy, even "just a smudge".',
      'Photograph each damaged copy, then the box and its label.',
      'Scan or type the title here: the screen finds which order it came from.',
      'Follow the steps for that vendor (Faire: Report issue; PRH: Place Claim on the invoice). Pick replacement or refund.',
      'Mark the claim sent. Keep the copies and the box until the vendor says you can toss them.'],
    numbers:[['Faire','14 days after delivery, at least one photo and a short description'],
      ['Penguin Random House','10 days'],['Most other vendors','5 days (the freight rule of thumb)']],
    roles:{lead:'Photos and the claim, the same day the box comes in.',
      manager:'Check the claim dates on Orders all in? each week so none run out.',
      owner:'Damage you can\'t get credit for can still be logged as a write-off in Tax records.'},
    deep:[
      {t:'Why the same day', p:['Windows are short and they start at delivery. A box opened a week later has already used half of Faire\'s window and all of most others\'.']},
      {t:'Bought a publisher\'s book on Faire?', p:['Report it on Faire, not to the publisher. The claim follows where you bought it.']}],
    ev:[['Faire: "You can report an issue with your order for up to 14 days after it\'s delivered." For damaged items, upload a photo and a description of at least 15 characters.', 'Faire Help Center', 'https://www.faire.com/support/articles/57206540169371', 'strong']],
    links:[['Report damage','#/damage'],['Receiving','#/receiving']],
    sources:['https://www.faire.com/support/articles/57206540169371'],
    unsure:['Each vendor\'s window can change. The screen shows the date each rule was last checked; when in doubt, report sooner.']},

  allin: {ch:'backroom', ic:'📦', t:'Are my orders all in? Close the loop on every box', min:3, who:'lead',
    now:'An order isn\'t done when you place it. It\'s done when the box is checked in, the count is in Shopify, and the customer waiting for it has been told.',
    tip:'Start with the top line. Then work only the items under it: delivered but not checked in, short, backordered, cancelled.',
    short:['Books that came in but never got counted make Shopify think the shelf is empty (or below zero), so the app suggests reordering them. Books that never came get forgotten until a customer asks.',
      'This screen matches what vendors said they sent with what came through the door. It shows only what needs you, each with the claim date for that vendor.'],
    steps:['Read the top line: is everything in?',
      'Delivered but not checked in: open the box and check it in now.',
      'Special orders in the box: tap "Tell <customer>".',
      'Everything else: "Add to Shopify counts" once you\'ve counted it.',
      'Backordered or cancelled by the vendor: reorder it, or tell the customer. Don\'t let it sit.'],
    numbers:[['Unrecorded loss of 1% of demand','About 17% of shopper demand lost to empty shelves in a replenishment simulation (Kang & Gershwin)'],
      ['Claim windows','Show on each delivered box, per vendor']],
    roles:{lead:'Check in boxes the day they come and tell waiting customers.',
      manager:'Work the backordered and cancelled lines weekly.',
      owner:'If the receiving step keeps getting skipped, make it someone\'s named job.'},
    deep:[
      {t:'Why records drift without check-in', p:['When stock comes in but isn\'t counted, the system thinks you have less than you do and keeps suggesting more. When stock goes missing without a record, it thinks you have more, and never reorders. Either way the shelf and the screen stop agreeing.']}],
    ev:[['Even when unrecorded stock loss is as small as 1% of average demand, the record error grows large enough to disrupt replenishment; at that rate about 17% of demand was lost to out-of-stocks in the simulation, and larger losses can freeze reordering entirely.', 'Kang & Gershwin, MIT (2004)', 'https://dspace.mit.edu/bitstream/handle/1721.1/74618/2-854-fall-2004/contents/lecture-notes/kang_gershwin_04.pdf', 'some']],
    links:[['Orders all in?','#/allin'],['Receiving','#/receiving'],['Report damage','#/damage']],
    sources:['https://dspace.mit.edu/bitstream/handle/1721.1/74618/2-854-fall-2004/contents/lecture-notes/kang_gershwin_04.pdf'],
    unsure:['The simulation is about stock going missing; boxes that arrive but never get counted cause the mirror-image error. Both break the same thing: the record no longer matches the shelf.']},

  regulars: {ch:'backroom', ic:'🧠', t:'Remembering regulars (without a memory test)', min:3, who:'manager',
    now:'Being remembered is why people come back to a small shop instead of clicking "buy" somewhere else. This screen remembers for you.',
    tip:'Search with any scrap you recall: a book, a series, "talks a lot". Add a note while it\'s fresh.',
    short:['People notice their own name more than almost any other word, and a shop that remembers what they wanted feels like their shop. A regular is worth far more over a year than one sale.',
      'Who\'s this? finds a customer from whatever you remember, and the card shows what they ordered, what they\'re waiting for, and your notes. Only managers and the owner see it.'],
    steps:['At the counter, type what you remember: part of a name, a book, a trait.',
      'Open the card. Use their name, and mention what they\'re waiting for.',
      'Add a note while it\'s fresh: what they like, who they shop for.',
      'Notify-me: "Tell me when the next Black Butler comes in." The app watches the shelf and incoming boxes.',
      'Never write health, family troubles, money, religion or other private details. The app refuses them.'],
    numbers:[['Customers who came by a friend\'s referral (German bank)','16% to 25% more valuable over time (Schmitt, Skiera & Van den Bulte, 2011)'],
      ['One regular, one $18 book a month','$216 a year']],
    roles:{manager:'Add a note after each special order and each real conversation.',
      owner:'Bring in the old customer sheet once, then keep everything here.'},
    deep:[
      {t:'Why names work', p:['In brain scans, hearing your own first name lit up areas that other names did not. Using someone\'s name says "I know you"; forgetting it after years says the opposite.']},
      {t:'What never goes in', p:['Health, family loss, money troubles, religion and similar private details stay out of the app entirely. Notes like that are refused. Keep cards to what helps you serve them: what they read, who they buy for, what they\'re waiting on.']}],
    ev:[['Hearing one\'s own first name produced greater activation in several left-hemisphere regions (frontal, temporal, occipital) than hearing other people\'s names.', 'Carmody & Lewis, Brain Research, 2006', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1647299/', 'thin'],
      ['At a German bank, customers who came in through a referral were worth 16% to 25% more over time and were about 18% more likely to stay than customers won by ads.', 'Schmitt, Skiera & Van den Bulte, Journal of Marketing, 2011 (Wharton summary)', 'https://knowledge.wharton.upenn.edu/article/turning-social-capital-into-economic-capital-straight-talk-about-word-of-mouth-marketing/', 'some']],
    links:[['Who\'s this?','#/whois']],
    sources:['https://pmc.ncbi.nlm.nih.gov/articles/PMC1647299/','https://knowledge.wharton.upenn.edu/article/turning-social-capital-into-economic-capital-straight-talk-about-word-of-mouth-marketing/'],
    unsure:['The referral study is a bank, not a bookstore. The often-quoted "5% more customers kept, 25% to 95% more profit" (Bain) has no published data, so it isn\'t used. The name study measured brain activity, not sales.']},

  bills: {ch:'backroom', ic:'🧾', t:'Bills: know who you owe, pay on their site, never late', min:3, who:'manager',
    now:'A late payment costs a fee now and a credit hit later, and it usually happens because nobody was sure who held the card. This screen answers that first.',
    tip:'Every account shows who really holds it and their own pay page. Turn on AutoPay for at least the minimum.',
    short:['Store bills get confusing fast: a store card run by a bank, a vendor on terms, a credit line with a different due date. Late fees average about $31 on credit cards, and payment history is the biggest part of a credit score.',
      'This screen lists every account with who holds it, when it\'s due and the lender\'s own sign-in page. You pay on their site; the app never stores a password or pays for you. "I paid" keeps the cash forecast true.'],
    steps:['Add each account: who it\'s with, and the issuer if it\'s a store-branded card.',
      'Paste a statement or due-date email; the balance, minimum and due date fill in.',
      'Turn on AutoPay for at least the minimum on the lender\'s site, then tick AutoPay here.',
      'A few days before a due date, the reminder shows on Today. Tap "Pay on <site>".',
      'After paying, tap "I paid" so the cash forecast knows.'],
    numbers:[['Average credit card late fee','$31 (CFPB, 2019)'],
      ['Payment history','35% of a FICO Score, the biggest single part']],
    roles:{manager:'Paste bill emails when they come, and keep the due dates right.',
      owner:'Pay, or OK each payment. Turn on AutoPay for minimums so a busy week never costs a fee.'},
    deep:[
      {t:'Minimum or more?', p:['Paying only the minimum keeps you current but lets interest build. The Ripple panel shows the interest saved and what a bigger payment does to the cash you have left this month.']},
      {t:'Why the app never signs in for you', p:['A saved bank password is the most valuable thing a thief could find. Links go to the lender\'s own page; you sign in there yourself.']}],
    ev:[['The average late fee in the credit card market was $31 in 2019; late fees peaked at over $14 billion that year.', 'Consumer Financial Protection Bureau, Credit card late fees (2022)', 'https://files.consumerfinance.gov/f/documents/cfpb_credit-card-late-fees_report_2022-03.pdf', 'strong'],
      ['"Payment history makes up 35% of your FICO Score."', 'myFICO', 'https://www.myfico.com/credit-education/credit-payment-history/', 'strong']],
    links:[['Bills and accounts','#/bills'],['Can I pay my bills?','#/cashflow']],
    sources:['https://files.consumerfinance.gov/f/documents/cfpb_credit-card-late-fees_report_2022-03.pdf','https://www.myfico.com/credit-education/credit-payment-history/'],
    unsure:['The fee numbers are for consumer cards; business card fees are set by each card\'s own terms. Business credit scores work differently, but owners of small businesses are often judged on their personal score too.']},

  papers: {ch:'backroom', ic:'🗂️', t:'Business papers: why vendors ask, and why it helps you', min:3, who:'owner',
    now:'Every vendor form asks for the same few papers. Find them once, keep them here, and the next application takes minutes instead of a weekend.',
    tip:'Start with the EIN letter and a signed resale certificate (in Wisconsin, form S-211). Most vendor forms need both.',
    short:['Vendors ask for papers to know you\'re a real business that resells: your tax ID (EIN), a resale certificate so they don\'t charge sales tax, and sometimes a photo of your storefront. They aren\'t being nosy; the certificate is what lets them sell to you tax-free.',
      'The kit lists each paper, why vendors ask, why it helps you, and where to get it. Upload it once; each vendor\'s guide then ticks what\'s already on file.'],
    steps:['Open Business papers. Start at the top of the list.',
      'EIN letter (IRS CP 575, or a 147C if you lost it): upload it.',
      'Resale certificate: fill one per vendor, sign it, upload it.',
      'Draw your signature once for forms that take a typed or drawn one. Some vendors want ink: the guide says so.',
      'Storefront photos: take two in daylight, sign visible.',
      'Never upload bank or card numbers, Social Security numbers or photo IDs. The kit won\'t keep them.'],
    numbers:[['Wisconsin state sales tax','5%: on a $1,000 order, $50 you shouldn\'t owe if the certificate is on file'],
      ['Certificate deadline','A complete certificate received within 90 days of the sale relieves the seller of the tax']],
    roles:{owner:'Only the owner sees and uploads these papers. Keep them current: a new address or name means new certificates.'},
    deep:[
      {t:'Why the resale certificate matters to both sides', p:['In Wisconsin, every sale is taxable until proven otherwise. A complete, signed S-211 is the vendor\'s proof that you\'ll resell the books, which is why they won\'t sell to you tax-free without it.',
        'It\'s a promise on your side too: if you use something bought tax-free (say, a book you keep), you owe use tax on it.']},
      {t:'Lost your EIN letter?', p:['The IRS won\'t send a new CP 575, but it will send a 147C letter that says the same thing. Call the IRS Business and Specialty Tax Line to ask for one.']}],
    ev:[['Wisconsin S-211 instructions: a seller who gets a fully completed certificate no later than 90 days after the sale is relieved of responsibility for the tax on sales it covers; sales are taxable until the contrary is established; a buyer who uses an item bought for resale owes use tax.', 'Wisconsin Department of Revenue, S-211 instructions', 'https://www.revenue.wi.gov/DORForms/s-211-inst.pdf', 'strong']],
    links:[['Business papers','#/papers'],['Business details','#/bizinfo']],
    sources:['https://www.revenue.wi.gov/DORForms/s-211-inst.pdf'],
    unsure:['Other states use their own certificate forms and rules. Not tax advice; ask your accountant for anything unusual.']}
  };

  // the lead mentor's line (same shape as VOICE in basics-data.js)
  const VOICE = {
    listorder:['margot','Shelf, then vendors in order, then margin. In that order, every time. Nobody remembers fourteen books; everybody can follow three steps.'],
    orderonce:['augustus','I once owned nine copies of the same cookbook. Bought them one at a time, each one a good idea. Write it down, Walt.'],
    keepmin:['margot','A keep number is a decision you make once, on a calm day, so you don\'t have to make it on a busy one.'],
    trends:['augustus','Every fad I ever chased arrived the week after it ended. The ones I didn\'t chase were the ones my customers asked for.'],
    shelfphoto:['margot','Trust, then verify. The camera does the counting; you do the deciding.'],
    damage:['roscoe','Here\'s the thing about a claim, kid: the clock starts when the truck leaves, not when you feel like opening the box. Photos. Today.'],
    allin:['margot','An order is a promise in three parts: it was placed, it came, it was counted. Most stores only keep the first one.'],
    regulars:['augustus','I never had a memory for names. I had a notebook. People thought I was a genius. I was a man with a notebook.'],
    bills:['augustus','The bank doesn\'t care that it was a busy week. I tried explaining. They charged me for the explanation.'],
    papers:['roscoe','Vendors don\'t want your life story. They want four papers, signed, legible. Give \'em that and you\'re a real business on paper too.']
  };

  const S = {strong:'Strong evidence', some:'Some evidence', thin:'Thin evidence'};
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = l.checked || CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    if (l.ev && l.ev.length) l.deep.push({t:'The research behind it', list:l.ev.map(([f, who, , st]) => f+' ('+who+'; '+S[st].toLowerCase()+')')});
    B.lessons[k] = l;
  });

  // Simple steps + executive summary (learnkit.js; merged into SSLearnData by learn-data.js)
  window.SSBackroomLearn = {
    'lesson:listorder': {exec:['Shelf first: never order a book we already have.','Check vendors in the store\'s order; the screen won\'t skip one.','Fix any line under the margin target.','Check arrival against needed-by and tell the customer early.','Order on each vendor\'s site, then type the order number back.'],
      simple:[{t:'Paste or type the list. One book per line.'},{t:'Look at the shelf column.'},{t:'If we have the book, take it off the shelf. Put the customer\'s name on it.'},{t:'For each other book, check the first vendor.'},{t:'If that vendor does not have it, check the next vendor.'},{t:'If a line is red for margin, ask the owner.'},{t:'If a book will come late, tell the customer.'},{t:'The owner or a manager places the orders.'}]},
    'lesson:orderonce': {exec:['An empty shelf doesn\'t mean we\'re out: it may be in a box or on a truck.','Read "Already ordered" before you add anything.','Paste Faire\'s full order list once.','Check in boxes so the log moves them to "here".'],
      simple:[{t:'Before you order a book, look for "Already ordered".'},{t:'If it says already ordered, do not order it again.'},{t:'If you are not sure, ask a manager.'},{t:'When a box comes, check it in.'}]},
    'lesson:keepmin': {exec:['Volume 1 matters most: keep it deeper.','Core series: 2-3 of vol 1, 1-2 of the rest. Others: 1.','Change numbers on the line; reorders use them.','Review monthly.'],
      simple:[{t:'Find the series.'},{t:'Look at "Vol 1 keep".'},{t:'Look at "Other vols keep".'},{t:'If a series keeps running out, tell a manager.'},{t:'The manager changes the number.'}]},
    'lesson:trends': {exec:['Your own sales and asks count most.','Read "why" and "how sure" on each line.','Sure: set a keep number. A guess: keep one.','Nothing is ordered from here.','Paste the newest chart monthly.'],
      simple:[{t:'Read the first line.'},{t:'Read why it is on the list.'},{t:'Read how sure it is.'},{t:'If it says Sure, tap Keep in stock.'},{t:'If it says A guess, keep one copy.'},{t:'Do not order from this screen.'}]},
    'lesson:shelfphoto': {exec:['One photo per shelf, straight on, left to right.','Clear the "can\'t read" list by scanning.','Search before you zero a gap.','Nothing changes in Shopify until a manager says yes.'],
      simple:[{t:'Pick one section.'},{t:'Stand in front of the first shelf.'},{t:'Take one photo. All spines must show.'},{t:'Go to the next shelf. Take one photo.'},{t:'Look at the "can\'t read" list.'},{t:'Scan each of those books.'},{t:'Tell a manager when you are done.'}]},
    'lesson:damage': {exec:['Open boxes the day they come.','Photograph each damaged copy, then the box and label.','Claim from here inside the vendor\'s window (Faire 14, PRH 10, others 5 days).','Keep the copies and the box.'],
      simple:[{t:'Open the box today.'},{t:'If a book is damaged, do not put it on the shelf.'},{t:'Take a photo of the book.'},{t:'Take a photo of the box and the label.'},{t:'Scan the book on this screen.'},{t:'Follow the steps on the screen.'},{t:'Keep the book and the box.'}]},
    'lesson:allin': {exec:['Read the top line.','Delivered but not checked in: check it in now.','Special orders: tell the customer.','Count into Shopify.','Backordered or cancelled: reorder or tell the customer.'],
      simple:[{t:'Read the top line.'},{t:'Look for boxes that came but are not checked in.'},{t:'Check in each box.'},{t:'If a book is for a customer, tap Tell.'},{t:'Tap Add to Shopify counts.'},{t:'If a book was cancelled, tell a manager.'}]},
    'lesson:regulars': {exec:['Search any scrap you remember.','Use their name; mention what they\'re waiting for.','Add a note while it\'s fresh.','Never write private details (health, family, money, religion).'],
      simple:[{t:'Type what you remember about the customer.'},{t:'Tap their card.'},{t:'Say their name.'},{t:'Look at what they are waiting for.'},{t:'Write a short note about what they like.'},{t:'Do not write private things.'}]},
    'lesson:bills': {exec:['Know who really holds each account.','Pay on the lender\'s own site; the app never signs in.','AutoPay at least the minimum.','Tap "I paid" so the forecast is true.'],
      simple:[{t:'Find the bill on the list.'},{t:'Look at the due date.'},{t:'Tap Pay on the lender\'s site.'},{t:'Sign in on their site. Pay.'},{t:'Come back. Tap I paid.'}]},
    'lesson:papers': {exec:['EIN letter and a signed resale certificate first.','One certificate per vendor.','Upload once; vendor guides tick what\'s on file.','Never upload bank numbers, SSNs or IDs.'],
      simple:[{t:'Open Business papers.'},{t:'Find the EIN letter. Upload it.'},{t:'Fill in a resale certificate. Sign it. Upload it.'},{t:'Draw your signature once.'},{t:'Take two photos of the storefront.'},{t:'Do not upload bank numbers or IDs.'}]}
  };

  // Sitcom stills (sitcom.js): one cold open per lesson. Script card until the picture is in ART.
  const SC = window.SSSitcomData;
  if (SC) Object.assign(SC.SCENES, {
    'lesson:listorder': {ep:'Fourteen Grandkids', trope:'The impossible errand', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-listorder-1',
        feel:{augustus:'customer, proud grandfather: holding up a long handwritten list that unrolls down to the floor', walt:'eager, overconfident: reaching for the list, already pulling out his phone', june:'calm, amused: pointing back over Walt\'s shoulder at the shelf behind him'},
        say:[['augustus','One book for each grandchild. All fourteen.', 22], ['walt','Easy. I\'ll order the whole list tonight!', 50], ['june','Six of them are on our shelf, Walt. Behind you.', 78]],
        numbers:{head:'The same $18 book: from your shelf, from the publisher, or the wrong vendor.',
          rows:[['good','Pulled from the shelf: profit on an $18 book',9],['good','Ordered from the publisher at 50% off: profit',9],['bad','Grabbed at a thin 20% discount: profit',3.6],['bad','Ordered again while a copy sat on the shelf: cash tied up',9]],
          note:'Example numbers: an $18 list price. A copy already on the shelf costs nothing new; ordering it again ties up $9 in a second copy.'},
        learn:'Shelf first, then the vendors in the store\'s order, then the margin. Order a customer\'s list does it in that order and won\'t skip a vendor you haven\'t checked.', step:2}
    ]},
    'lesson:orderonce': {ep:'Déjà Vu', trope:'The double booking', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-orderonce-1',
        feel:{sam:'delighted: lifting a stack of identical manga out of an open box', walt:'sinking realization: holding a second identical stack, mug lowered', june:'deadpan: in the doorway, tablet open to the order log, eyebrow raised'},
        say:[['sam','Good news! Volume one finally came!', 25], ['walt','So did the copies I ordered Tuesday.', 52], ['june','And Thursday. It\'s all in the order log, Walt.', 80]],
        numbers:{head:'Ten extra manga at $6 each: money that sits on a shelf all year.',
          rows:[['good','One order, read from the log',0],['bad','A double order: cost tied up',60],['bad','Holding it a year (20% to 30% a year)',18]],
          note:'Example numbers. Holding cost range is NetSuite\'s estimate for inventory in general.',
          src:[['NetSuite: inventory carrying costs','https://www.netsuite.com/portal/resource/articles/inventory-management/inventory-carrying-costs.shtml']]},
        learn:'Read "Already ordered" before you add anything, because an empty shelf can mean "in a box" or "on a truck". The order log knows what\'s coming.', step:3}
    ]},
    'lesson:keepmin': {ep:'Where Does One Start?', trope:'The missing piece', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-keepmin-1',
        feel:{margot:'customer, polite but pointed: one finger on the empty gap at the start of a manga series', sam:'proud, oblivious: arms spread at a full row of later volumes', june:'decisive: writing on her tablet, small smile'},
        say:[['sam','We have volumes two through nine!', 50], ['margot','Lovely. And where does one start?', 22], ['june','Volume one. Keep two. It\'s on the list now.', 80]],
        numbers:{head:'Volume 1 is the door into the whole series.',
          rows:[['good','Vol 1 on the shelf: a new reader buys 1, then 2, then 3 (at $12 each)',36],['bad','Vol 1 missing: nobody starts',0]],
          note:'Example numbers: three volumes at a typical $12 manga price.'},
        learn:'Keep volume 1 deeper than the rest. Keep in stock turns that into a number the reorder screens use.', step:2}
    ]},
    'lesson:trends': {ep:'Gone Viral', trope:'Chasing the fad', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-trends-1',
        feel:{sam:'thrilled: holding his phone toward Walt with the screen facing Walt (back of the phone toward the viewer), other arm full of copies of one book', walt:'skeptical: reading glasses down, arms loose, leaning back slightly', augustus:'customer browsing nearby, deadpan, glancing over the top of a book'},
        say:[['sam','It\'s trending! Everyone on my phone is reading it!', 30], ['walt','Has anyone in this town asked for it?', 55], ['sam','...My cousin. In Seattle.', 30]],
        numbers:{head:'A guess kept at one copy risks one book. Ten copies risk ten.',
          rows:[['good','A guess: keep 1 copy at $6',6],['bad','Chase the trend: 10 copies at $6',60]],
          note:'Example numbers. Your counter asks and your own sales count most; outside charts are the tiebreaker.'},
        learn:'Your own customers first, the charts second. What will sell says why and how sure; a guess keeps one copy.', step:3}
    ]},
    'lesson:shelfphoto': {ep:'Say Cheese', trope:'The newfangled gadget', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-shelfphoto-1',
        feel:{walt:'frazzled: clipboard in one hand, pen in the other, counting spines with the pen, lips moving', june:'breezy: holding a tablet up toward the shelf with both hands, the tablet\'s back facing the viewer and its camera facing the shelf'},
        say:[['walt','Two hundred twelve... thirteen... where was I?', 30], ['june','Shelf done. It read 58 spines and flagged 4 for you.', 72], ['walt','I get the hard ones. Typical.', 30]],
        numbers:{head:'65% of store stock records were wrong in one big study.', unit:'%',
          rows:[['bad','Inventory records that were inaccurate (37 stores)',65],['good','Records that were right',35]],
          note:'Nearly 370,000 records at one retailer (DeHoratius & Raman, 2008). Counting fixes it one section at a time.',
          src:[['DeHoratius & Raman, Management Science 2008','https://ideas.repec.org/a/inm/ormnsc/v54y2008i4p627-641.html']]},
        learn:'The rule: a photo reader makes mistakes, so the app reads the spines and a person checks the ones it can\'t read and a manager says yes before anything changes in Shopify.', step:3}
    ]},
    'lesson:damage': {ep:'Just a Smudge', trope:'Covering up the accident', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-damage-1',
        feel:{sam:'sheepish: rubbing a dirty book cover with his sleeve, open shipping box at his feet', june:'firm and friendly: one hand out, palm up, asking for the book; phone in the other hand at her side'},
        say:[['sam','It\'s just a little smudge. I\'ll shelve it face-in.', 30], ['june','Photo first, Sam. Then it\'s Faire\'s smudge, not ours.', 72]],
        numbers:{head:'Two damaged $18 books: a free replacement, or $18 off your margin.',
          rows:[['good','Reported with photos within 14 days: replaced',0],['bad','Shelved or reported late: two copies at $9 cost',18]],
          note:'Example numbers. Faire gives 14 days after delivery and needs a photo.',
          src:[['Faire Help Center: report an issue','https://www.faire.com/support/articles/57206540169371']]},
        learn:'Photos first, the same day the box comes, because the claim window starts at delivery. Report damage knows each vendor\'s window and walks you through their claim.', step:2}
    ]},
    'lesson:allin': {ep:'The Box', trope:'It was there all along', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-allin-1',
        feel:{walt:'indignant: on the store phone, one hand gesturing in the air, pacing', sam:'innocent: sitting on an unopened shipping box with a publisher label, eating a sandwich'},
        say:[['walt','Three weeks! Where are my Penguin books?', 35], ['sam','Is it the box I\'m sitting on?', 68]],
        numbers:{head:'A box that never gets checked in makes the app think the shelf is empty.',
          rows:[['good','Checked in the day it came: count right, customer told',0],['bad','Sat in the back: reordered again at $9 each, 5 books',45]],
          note:'Example numbers. In an MIT simulation, records off by just 1% of demand lost about 17% of sales to empty shelves.',
          src:[['Kang & Gershwin, MIT (2004)','https://dspace.mit.edu/bitstream/handle/1721.1/74618/2-854-fall-2004/contents/lecture-notes/kang_gershwin_04.pdf']]},
        learn:'An order is done when the box is checked in, counted into Shopify, and the waiting customer is told, because an uncounted box makes the app reorder it. Orders all in? shows only what\'s left.', step:2}
    ]},
    'lesson:regulars': {ep:'The Name Game', trope:'Forgetting someone\'s name', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-regulars-1',
        feel:{walt:'stalling, big smile, eyes searching: both hands spread in a warm welcome', augustus:'regular customer, deadpan: hat in hand, one eyebrow up', june:'behind Walt, leaning in to whisper, tablet tilted toward Walt'},
        say:[['walt','Hey there... buddy! Chief! ...Pal!', 45], ['june','Augustus. Large print. Westerns.', 70], ['augustus','Thank you, June. Walt, we\'ve met eleven times.', 22]],
        numbers:{head:'One regular, one book a month: $216 a year.',
          rows:[['good','A regular, one $18 book a month for a year',216],['bad','One visit, never back',18]],
          note:'Example numbers. Referred customers at a German bank were worth 16% to 25% more over time (Schmitt et al., 2011).',
          src:[['Wharton: Schmitt, Skiera & Van den Bulte (2011)','https://knowledge.wharton.upenn.edu/article/turning-social-capital-into-economic-capital-straight-talk-about-word-of-mouth-marketing/']]},
        learn:'Search any scrap you remember, use their name, and mention what they\'re waiting for. Who\'s this? remembers so you don\'t have to.', step:2}
    ]},
    'lesson:bills': {ep:'Who Holds the Card?', trope:'The mystery creditor', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-bills-1',
        feel:{walt:'flustered: holding up an envelope in each hand, comparing them', augustus:'in his wingback, deadpan, drink in hand, not looking up from his book'},
        say:[['walt','Is the Amazon card Amazon, or the bank? Who do I even pay?', 35], ['augustus','Whoever charged you thirty-one dollars last month, Walt.', 72]],
        numbers:{head:'One late payment: the fee now, the credit hit later.',
          rows:[['good','Paid on time (AutoPay on the minimum)',0],['bad','Average card late fee (CFPB, 2019)',31]],
          note:'Payment history is 35% of a FICO Score, the biggest single part (myFICO).',
          src:[['CFPB: credit card late fees (2022)','https://files.consumerfinance.gov/f/documents/cfpb_credit-card-late-fees_report_2022-03.pdf'],['myFICO: payment history','https://www.myfico.com/credit-education/credit-payment-history/']]},
        learn:'Know who really holds each account and pay on their own site. Bills and accounts lists it all, with AutoPay and reminders.', step:3}
    ]},
    'lesson:papers': {ep:'The Shoebox', trope:'The missing document', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-papers-1',
        feel:{walt:'desperate: digging with both hands in an overflowing shoebox of papers on Roscoe\'s desk', roscoe:'amused, leaning back in his chair, holding up one paper between two fingers'},
        say:[['walt','The vendor wants our EIN letter. It\'s in here. Somewhere.', 35], ['roscoe','Found it. Upload it once, Walt, and let the shoebox retire.', 70]],
        numbers:{head:'A $1,000 book order without a resale certificate on file.',
          rows:[['good','Certificate on file: sales tax',0],['bad','No certificate: Wisconsin\'s 5% state sales tax',50]],
          note:'Example: Wisconsin\'s 5% state rate on a $1,000 order (county tax can add more). A complete S-211 within 90 days relieves the seller of the tax.',
          src:[['Wisconsin DOR: S-211 instructions','https://www.revenue.wi.gov/DORForms/s-211-inst.pdf']]},
        learn:'Find each paper once and keep it in Business papers. Each vendor guide ticks what\'s already on file.', step:2}
    ]}
  });

  // Which screens offer which lessons: counter.js draws the optional "Learn this" strip from this (first = main lesson).
  B.learnAt = Object.assign(B.learnAt || {}, {listorder:['listorder','takeorder'], tobuy:['orderonce','listorder'], papers:['papers'], bills:['bills'],
    mailwatch:['orderonce','allin'], orderlog:['orderonce','allin'], keepstock:['keepmin','orderonce'], whois:['regulars'], regular:['regulars'],
    trends:['trends','keepmin'], shelf:['shelfphoto'], damage:['damage'], allin:['allin','damage']});

  // The missing "?" one-liners (ramp.js loads later, so add them once it has).
  // allin.js, keepstock.js and shelf.js add theirs before ramp.js has loaded, so those lines were lost; they're repeated here.
  const HELP = {
    allin:'Paste vendor emails (ship notices, confirmations, cancellations). The top line tells you if everything is in; below it, only what needs you, with claim dates.',
    keepstock:'Set how many of each series to keep. Reorders use these numbers.',
    orderlog:'Every order from every vendor. Open Faire orders whose full list isn\'t known are at the top.',
    shelf:'Photograph each shelf; the app reads the spines and shows what doesn\'t match Shopify. Nothing changes in Shopify until a manager says yes.',
    damage:'Scan or type the damaged book; the screen finds its order and walks you through that vendor\'s claim, with the deadline.',
    trends:'Series worth stocking, ranked, with why and how sure. Tap Keep in stock to set a target; nothing is ordered here.',
    scanner:'Pair a barcode scanner or use the camera. Then scan into any box that takes an ISBN.',
    start:'The few things to set up first, in order. Do the top one; the rest can wait.',
    voicesum:'What customers asked for, grouped, so you can see what to stock next.',
    customers:'Everyone with a special order or a note. Tap a name to see their orders.',
    pricing:'How special orders are priced: the margin target and the deposit rule.',
    buyhistory:'Everything bought, from whom and at what cost. Search a title before you reorder.',
    mileage:'One line per business trip: date, where, why, miles.',
    taxsum:'Everything logged for the books, totaled for tax time.',
    safe:'Log each safe drop with the amount and your name.',
    productfix:'Product data problems found in Shopify, with a fix for each. Nothing changes until you say OK.',
    checkout:'Every Shopify sale as it rings up. Payments stay in Shopify.',
    hire:'Hire step by step: pick how formal, then follow the steps from posting to first day.',
    jot:'Type what the customer wants, their name and number. Read it back to them.',
    wants:'Everything customers asked for. Order it, or tell them we can\'t.',
    phone:'Orders the phone robot took, with deposits. Check each before it\'s ordered.',
    equipment:'Things the store bought that last for years, and how they\'re written off.',
    loans:'Each loan or line of credit: balance, rate, payment, and what it does to your cash.',
    impact:'Your events and partners, turned into a community impact report.',
    ownerpay:'Pay yourself on a schedule and set aside the tax first.',
    payrollsetup:'Set up payroll once: the provider, pay schedule and each person\'s pay.',
    yearend:'What to do before Dec 31 to lower this year\'s taxes, in order.',
    safety:'Turn on two-step sign-in, and require it for everyone.',
    handoff:'Write what the next shift needs to know. They see it when they start.',
    skills:'What you can do alone. Ask a lead to sign off the next one.',
    cashflow:'Money in and bills due, week by week. A red week means plan now.',
    independence:'How well the store runs without you, and the next thing to hand off.',
    trial:'Try a change for a set time, then see if it worked.'
  };
  // After every script has run (a setTimeout here can fire before ramp.js has loaded).
  const addHelp = () => { if (A && A.addScreenTips) A.addScreenTips(HELP); };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addHelp); else addHelp();
})();
