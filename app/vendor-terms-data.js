// Vendor ordering facts: minimum order, free-shipping line, discount, payment terms, account status, lead time and how
// to check stock, for every vendor the store buys from (Christian, Dec 17 2026: "how big an order do I need ... can we
// have these for my retailers on the app, so we can see it as a read on our budget?").
//
// RULES:
//   - Each fact comes from the vendor's own published terms, the store's own account mail, or a real order (cart
//     minimums seen on Faire). Say which in `src`, and put the date it was checked in `checked`.
//   - Dollar minimums are stored AT THE STORE'S COST (what the box adds up to on the Buying budget). When a vendor
//     counts at list price (PRH), `minText` says so and `min` is the cost it works out to at the store's discount.
//   - A number nobody has confirmed stays null, and `ask` says what to ask. Never guess a minimum.
//   - Terms change: re-check every vendor about once a month (how-to-everywhere rule) and update `checked`.
// Ids match the Buying budget's vendor boxes: a running-order-list channel (prh, hbg, ...) or 'faire:<shop>'.
(function () {
  const CHECKED = '2026-12-17';
  const PRH_TOS = ['PRH 2025 Retail Terms of Sale', 'https://www.penguinrandomhouseretail.com/wp-content/uploads/2017/09/2025-Retail-TOS-1.pdf'];
  const PRH_SHIP = ['PRH shipment minimums', 'https://www.penguinrandomhouse.biz/booksellers/shipment'];
  const HBG_TOS = ['Hachette 2024 Retailer Terms of Sale', 'https://www.hachettebookgroup.com/wp-content/uploads/2024/03/2024-R-TOS-US-Retailers.pdf'];
  const HBG_DIST = ['Hachette distribution terms', 'https://www.hachettebookgroup.com/landing-page/hbg-distribution-terms-and-conditions-sales-to-account'];
  const FAIRE_SHOP = 'Each publisher on Faire is its own shop with its own minimum; the cart says how far you are from it.';
  const FAIRE_STOCK = 'On faire.com the product page shows the price and "Delivers by" dates; a sold-out item says so.';
  const FAIRE_TERMS = 'Net 60 on Faire (the store\'s only vendor on terms). Ordering pauses whenever a Faire charge fails and is overdue.';

  // status: open | pending (paperwork in, waiting on them) | todo (waiting on the store) | none (no account, not planned)
  const LIST = [
    { id: 'prh', name: 'Penguin Random House (direct)', status: 'open', statusText: 'Open (account 743630000). Prepay by card.',
      min: 100, minText: '$200 at list price per reorder, about $100 at your 50% cost. First orders: $100 at list.',
      under: 'An order under the minimum doesn\'t leave the warehouse: PRH holds it up to 90 days to combine with your next order (every PRH imprint counts toward it).',
      ship: 0, freeAlways: true, shipText: 'Ships free to trade accounts, every format. Rush shipping costs extra.',
      off: 0.5, offText: '50% on your Dec 3 2026 invoice. PRH\'s published base is 46% (mass market 44%), so ask before assuming 50% on a new format.',
      terms: 'Prepay (card at order time). PRH\'s credit accounts are 60 days end of month.',
      lead: 5, leadText: 'About 5 days to the door.',
      stock: 'PRH Self-Service title search, or Customer Service 800-733-3000 (CustomerService@randomhouse.com).',
      src: [PRH_TOS, PRH_SHIP, ['Your PRH invoice, Dec 3 2026 (50%)', '']], checked: CHECKED,
      ask: 'Which warehouse ships to you: Crawfordsville\'s reorder minimum is $100 at list, Westminster\'s is $200. Until they say, plan for $200.' },
    { id: 'hbg', name: 'Hachette (direct, Yen Press too)', status: 'open', statusText: 'Open since Dec 7 2026 (account 14806827 "THE FIG"). Prepay: card by phone at order time. Not used yet.',
      min: 150, minText: '$150 invoice value for free freight (2024 terms). Hachette\'s newer distribution page says $75, so $150 is the safe number until your first call confirms it.',
      under: 'Under the minimum, Hachette holds the order and combines it with your next one. You can tell them a date to cancel it or ship it with freight instead.',
      ship: 0, freeAlways: true, shipText: 'Free freight once the order reaches the minimum.',
      off: 0.46, offText: '46% hardcover and trade paper, 44% mass market (2024 terms). Yen Press is sold under Hachette\'s terms; the Welcome Guide says some publishers differ.',
      terms: 'Prepay by card. Hachette\'s credit accounts are net 30 (net 90 for distributed accounts).',
      lead: 7, leadText: 'About a week (not tested yet: this is the first order).',
      stock: 'Ask when you order: 800-759-0190 or Orders@hbgusa.com. The Retailer Portal (stock lookup) needs an invoice number to register, so it opens after the first order.',
      src: [HBG_TOS, HBG_DIST, ['Hachette Welcome Guide (Gmail, Dec 7 2026)', '']], checked: CHECKED,
      ask: 'On the first call: the real free-freight line ($150 or $75), and the Yen Press discount.',
      routing: 'The running order list still sends Yen and Hachette to Faire first. To send them here, tick "account open" for Hachette (direct) in Your ordering rules.' },
    { id: 'faire', name: 'Faire (every shop)', status: 'open', statusText: 'Open. Net 60, limit $56,200. Check the top of faire.com for an "Ordering paused" banner before you plan an order.',
      min: null, minText: FAIRE_SHOP, ship: null, shipText: 'Some shops always ship free, others from a set amount; the shop page shows it.',
      off: 0.5, offText: 'About 50% off list on the book shops you use (Macmillan, S&S/VIZ, Scholastic seen at 50%).',
      terms: FAIRE_TERMS, lead: 12, leadText: 'About 1 to 2 weeks; Harper and S&S about 14 days, Scholastic 10, Hachette 7.',
      stock: FAIRE_STOCK, src: [['Your Faire account and carts (Dec 6 and 13 2026)', '']], checked: CHECKED },
    { id: 'faire:ss', name: 'Faire: Simon & Schuster shop (VIZ)', status: 'open', statusText: 'Open through Faire.',
      min: 150, minText: '$150 per order (seen in your cart, Dec 13 2026).', ship: null, shipText: 'Shown in the cart.',
      off: 0.5, offText: 'About 50% (Ichi the Witch $6 of $11.99).', terms: FAIRE_TERMS, lead: 14, leadText: 'About 8 to 14 days.',
      stock: FAIRE_STOCK + ' Not everything VIZ is here (no Death Note All-in-One).', src: [['Your Faire S&S cart, Dec 13 2026', '']], checked: CHECKED },
    { id: 'faire:hachette', name: 'Faire: Hachette shop (Yen)', status: 'open', statusText: 'Open through Faire.',
      min: null, minText: 'Not written down yet: your Dec 13 cart was already past it. Type it here once.', ship: null, shipText: 'Shown in the cart.',
      off: 0.5, offText: 'About 50%.', terms: FAIRE_TERMS, lead: 7, leadText: 'About a week.',
      stock: FAIRE_STOCK + ' Many Yen light novels (and Re:Zero) aren\'t in this shop: order those from Hachette direct.', src: [['Your Faire Hachette cart, Dec 13 2026', '']], checked: CHECKED },
    { id: 'faire:harper', name: 'Faire: HarperCollins shop', status: 'open', statusText: 'Open through Faire.',
      min: 200, minText: '$200 per order (seen in your cart, Dec 12 2026).', ship: null, shipText: 'Shown in the cart.',
      off: 0.5, offText: 'About 50%.', terms: FAIRE_TERMS, lead: 14, leadText: 'About 2 weeks.',
      stock: FAIRE_STOCK, src: [['Your Faire HarperCollins cart, Dec 12 2026', '']], checked: CHECKED },
    { id: 'faire:scholastic', name: 'Faire: Scholastic shop', status: 'open', statusText: 'Open through Faire.',
      min: 150, minText: '$150 per order.', ship: null, shipText: 'Shown in the cart.',
      off: 0.5, offText: '50% (Hunger Games deluxe pb $8.50 of $16.99).', terms: FAIRE_TERMS, lead: 10, leadText: 'About 10 days to 2 weeks.',
      stock: FAIRE_STOCK, src: [['Faire Scholastic shop, Dec 10 and 11 2026', '']], checked: CHECKED },
    { id: 'faire:macmillan', name: 'Faire: Macmillan shop', status: 'open', statusText: 'Open through Faire (use it until the Macmillan direct account is done).',
      min: 100, minText: '$100 per order.', ship: null, shipText: 'Shown in the cart.',
      off: 0.5, offText: '50% (Gilded pb $7.50 of $14.99).', terms: FAIRE_TERMS, lead: 12, leadText: 'About 1 to 2 weeks.',
      stock: FAIRE_STOCK + ' Only about 255 Macmillan titles are here.', src: [['Faire Macmillan shop, Dec 6 2026', '']], checked: CHECKED },
    { id: 'faire:sourcebooks', name: 'Faire: Sourcebooks shop', status: 'open', statusText: 'Open through Faire if Sourcebooks has a shop for the title.',
      min: null, minText: 'Not checked yet. Type it here once.', ship: null, shipText: 'Shown in the cart.',
      off: null, offText: 'Shown in the shop.', terms: FAIRE_TERMS, lead: 12, leadText: 'About 1 to 2 weeks.', stock: FAIRE_STOCK, src: [], checked: CHECKED },
    { id: 'ssd', name: 'Simon & Schuster (direct)', status: 'pending', statusText: 'Asked for an account Dec 8 2026 (indiebiz@simonandschuster.com). No answer yet.',
      min: null, minText: 'Not published. S&S gives new indie accounts special opening discounts and dating; ask the rep.', ship: null, shipText: 'Not published.',
      off: null, offText: 'Ask when the account opens.', terms: 'You\'ll prepay.', lead: 7, leadText: 'About a week (estimate).',
      stock: 'Until it opens, use the Faire S&S shop.', src: [['S&S new store opening policy', 'https://about.simonandschuster.biz/?p=1777']], checked: CHECKED,
      ask: 'Minimum, free-freight line and opening discount when they reply.' },
    { id: 'harperd', name: 'HarperCollins (direct)', status: 'todo', statusText: 'Not applied yet. HarperCollins has an online application: thehub.harpercollins.com (Customer Service 800-242-7737).',
      min: null, minText: 'Not published; ask when the account opens.', ship: null, shipText: 'Not published.',
      off: null, offText: 'Ask when the account opens.', terms: 'You\'ll prepay.', lead: null, leadText: '',
      stock: 'Until it opens, use the Faire HarperCollins shop ($200 minimum).', src: [], checked: CHECKED },
    { id: 'macmillan', name: 'Macmillan (direct)', status: 'todo', statusText: 'Waiting on your pen signature (pages 3 and 6 of the Macmillan form; they don\'t take digital signatures).',
      min: null, minText: 'Not on the application; ask Jake (fieldsales@macmillan.com).', ship: null, shipText: 'Not stated.',
      off: 0.46, offText: '46% trade discount, plus 5% for the first 6 months after your first order (Macmillan\'s application email, Nov 30 2026). Returnable.',
      terms: 'You\'ll prepay.', lead: null, leadText: '',
      stock: 'Until it opens, use the Faire Macmillan shop ($100 minimum).', src: [['Macmillan application email, Nov 30 2026', '']], checked: CHECKED },
    { id: 'scholastic', name: 'Scholastic (direct)', status: 'none', statusText: 'Not applied. The opening trade order must be $1,500 net, so the Faire Scholastic shop ($150) fits better for now.',
      min: 1500, minText: '$1,500 net on the opening trade order. Reorder minimum isn\'t published.', ship: null, shipText: 'Not published.',
      off: null, offText: 'Set by Scholastic after approval (non-returnable earns more).', terms: 'Prepay by card or check until credit is approved.', lead: 10, leadText: 'About 10 days (estimate).',
      stock: 'Use the Faire Scholastic shop.', src: [['Scholastic new account form', 'https://info.pubnet.org/assets/downloads/Scholastic-Retail-New-Acct-Request-Form.pdf']], checked: CHECKED },
    { id: 'sourcebooks', name: 'Sourcebooks (direct)', status: 'todo', statusText: 'Application filled in (Jotform), not sent: it needs your EIN, your signature and Submit.',
      min: null, minUnits: 15, minText: '15 copies for 50% off and free freight (Sourcebooks\' Lauren Sweeton, Dec 3 2026).', ship: null, freeAtUnits: 15, shipText: 'Free freight at 15 copies.',
      off: 0.5, offText: '50% at 15 copies. Returnable.', terms: 'Prepay (you picked Pre-pay on the form).', lead: null, leadText: '',
      stock: 'Until it opens, Amazon Business.', src: [['Sourcebooks application email, Dec 3 2026', '']], checked: CHECKED },
    { id: 'bookazine', name: 'Bookazine', status: 'pending', statusText: 'Paperwork in (Dec 9 2026). Victor will write when the account is set up.',
      min: null, minUnits: 20, minText: '20 copies from the main warehouse (25 from the second warehouse; the two don\'t add together).', ship: null, freeAtUnits: 20,
      under: 'Smaller orders are held to combine with your next order.', shipText: 'Free freight at 20 copies; $3 fuel charge per shipment.',
      off: null, offText: 'Not published: ask Victor (vta@bookazine.com). The app guesses 40% until then.', terms: 'Prepay until your references clear.', lead: 5, leadText: 'About 5 days (estimate).',
      stock: 'orders.bookazine.com search, once the account is open.', src: [['Bookazine ordering FAQ', 'https://orders.bookazine.com/faq']], checked: CHECKED },
    { id: 'lunar', name: 'Lunar (comics, VIZ, Yen)', status: 'todo', statusText: 'Waiting on you to make a login at lunardistribution.com, then a storefront photo and the resale certificate.',
      min: null, minText: 'You must average $500 at retail a month (measured over 3 months) to keep the account.', ship: null,
      shipText: 'No free freight: you pay shipping each week, usually from $7.50.', off: null, offText: 'Ask when the account opens.',
      terms: 'Prepay: a card on file, charged with each weekly invoice.', lead: 5, leadText: 'Ships every Friday, arrives the next Tuesday.',
      stock: 'Lunar\'s retailer site, once you\'re in.', src: [['Lunar FAQ', 'https://www.lunardistribution.com/home/faq'], ['Lunar reply, Nov 30 2026', '']], checked: CHECKED },
    { id: 'ipg', name: 'IPG (small presses)', status: 'pending', statusText: 'Asked for an account (ticket 1109734). No answer yet.',
      min: 100, minText: '$100 net per order.', under: 'Under it, IPG holds the order up to 180 days.', ship: null, shipText: 'Free freight only for qualifying accounts and order sizes.',
      off: 0.5, offText: '50% base if you take non-returnable; returnable discounts vary by title.', terms: 'Prepay (IPG\'s credit accounts are 30 days).', lead: null, leadText: '',
      stock: 'Ask IPG once the account opens.', src: [['IPG terms of sale', 'https://www.ipgbook.com/ipg-terms-of-sale-pages-1413.php']], checked: CHECKED },
    { id: 'amazon', name: 'Amazon Business', status: 'open', statusText: 'Open.', min: 0, minText: 'No minimum.', ship: null, shipText: 'Shown at checkout.',
      off: null, offText: 'Type the business price you see; it changes daily and is usually far under 50% margin.', terms: 'Paid by card at checkout.', lead: 3, leadText: 'About 3 days.',
      stock: 'The Amazon product page.', src: [], checked: CHECKED },
  ];
  const BY = {};
  LIST.forEach(v => { BY[v.id] = v; });
  const api = { CHECKED, LIST, get: id => BY[id] || null };
  if (typeof window !== 'undefined') window.SSVendorTerms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
