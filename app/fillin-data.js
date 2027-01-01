// What fills each number screen, and why the screen is there at all (Christian, Dec 9 2026, on the weekly summary
// full of $0.00: "How do I populate this page?" and "perhaps a guide to why it's even a section").
// fillin.js reads this. Two parts:
//   SOURCES  : where numbers come from (Shopify, the time clock, Expenses, ...): what it is, the one button that
//              connects or fills it, and the plain steps. Each source's live status is checked in fillin.js.
//   SECTIONS : per screen id, which sources fill it (with what each one fills there) and the layered "why":
//              tip (one line) -> 30 seconds (short) -> what good looks like -> go deeper (deep + an evidence theme
//              from why-data.js). Plain words, from the owner's side, no hype.
// Numbers: only ones with a checked source. ABA ABACUS-18 (2018 data, 300+ independent bookstores): typical gross
// margin 46.6%, payroll 24.0% of sales (https://bookweb.org/node/574653, already used in compare-data.js and
// backroom-data.js). Everything else is said as a habit or a rule of thumb, never as a statistic.
(function(){
  const ABA = ['ABA, Highlights from the ABACUS-18 report', 'https://bookweb.org/node/574653'];

  const SOURCES = {
    shopify: {ic:'🟢', name:'Shopify sales', what:'Every sale, what each item cost you, and how many orders.',
      act:{t:'Connect Shopify', href:'#/shopify'}, owner:true,
      how:['On a computer, open the app as the owner (View as: Owner).', 'Stock > Shopify, type your shop\'s name in Shopify (the word after /store/ in the admin link), tap Connect Shopify.',
        'Shopify asks you to approve: tap Install. You come back here and the first sync starts.', 'After that, sales come in by themselves about every 15 minutes.'],
      fix:'Item costs come from Shopify too (each product\'s "Cost per item"). Lines with no cost are left out of the margin and flagged.'},
    sales: {ic:'💵', name:'Sales', what:'What came in each day: from Shopify when it is connected, or typed or brought in from another register.',
      act:{t:'Connect Shopify', href:'#/shopify'}, alt:{t:'Type your sales instead', href:'#/sales'}, owner:true,
      how:['No Shopify? Money > Today\'s sales: type the day\'s total from your register, a minute at closing.', 'Or bring in many days at once: export sales by day from Square, Clover, Lightspeed or a spreadsheet and paste it there.',
        'With Shopify: Stock > Shopify > Connect Shopify (owner, once). Days Shopify has are never counted twice.']},
    history: {ic:'🗂️', name:'Older months from Shopify', what:'Months from before the connection, from Shopify\'s own "Sales over time" report.',
      act:{t:'Import Sales over time', href:'#/books'}, owner:true, optional:true,
      how:['In Shopify admin: Analytics > Reports > "Sales over time".', 'Set the dates to the whole year and group by month, then Export (.csv).',
        'In the app: Money > Tax year > "Import Shopify Sales over time" and pick that file.']},
    clock: {ic:'⏱️', name:'Time clock', what:'Hours each person worked, times their pay rate, plus about 11% for payroll taxes.',
      act:{t:'Open the time clock', href:'#/clock'},
      how:['Add each person on Team, with a PIN and a pay rate.', 'They tap Clock in on their own phone, or with their PIN on the store tablet.',
        'Hours land here by themselves. Nothing to type at the end of the week.']},
    expenses: {ic:'🧾', name:'Expenses', what:'Rent, utilities, supplies and every other bill, on the day you log it.',
      act:{t:'Add an expense', href:'#/expenses'},
      how:['Money > Expenses > Add.', 'Snap the receipt: the photo fills in the amount, the date and the payee for you to check.',
        'Monthly bills count in the week you log them, so log rent on the day you pay it.']},
    bank: {ic:'🏦', name:'Bank balance', what:'What is in the business account today, typed in once a week or so.',
      act:{t:'Type today\'s balance', href:'#/cashflow'}, optional:true,
      how:['Open your bank app and look at the business checking balance.', 'Money > Can I pay my bills? > type it in the first box.']},
    stays: {ic:'🛏️', name:'Airbnb and Vrbo downloads', what:'Each stay, its nights and what you earned, from the sites\' own reports.',
      act:{t:'Bring in a download', href:'#/stays'},
      how:['Airbnb: Menu > Earnings > Download CSV. Vrbo: Reservations > Export.', 'Money > Rental money > pick the file. Stays already in are skipped.']},
    team: {ic:'👥', name:'Your team and pay rates', what:'Who works here and what they earn an hour.',
      act:{t:'Add your team', href:'#/team'},
      how:['People > Team > Add a person, with a PIN for the store tablet.', 'Type their pay rate (owner only). Payroll and labor use it from then on.']}
  };

  const SECTIONS = {
    week: {t:'the weekly summary', sources:[['sales','Sales, orders, cost of items sold, gross profit and margin'], ['clock','Labor and labor as a % of sales'], ['expenses','Other costs']],
      tip:'One look a week at what came in, what it cost and what was left, so a bad month never sneaks up on you.',
      short:['Money in a store moves faster than a monthly statement. If margin slips because of a pile of discounts, or labor creeps up because of a slow month, the weekly numbers show it while you can still change the schedule or the order.',
        'Two numbers matter most here. Gross margin is what you keep from each sale after paying for the item. Labor as a % of sales is how much of every dollar goes to pay. Watch both next to the week before, not against perfection.'],
      good:[['Gross margin (books)', 'About 46.6% for a typical independent bookstore (ABACUS-18, 2018 data). This store aims for 50% on special orders.'],
        ['Payroll as a share of sales', 'About 24% for a typical independent bookstore (same study).', 'Running it yourself, it stays near 0%, and that is normal, not missing.'],
        ['Left over', 'Positive most weeks. One short week is noise; three in a row is a pattern worth a look.']],
      // Store-type words (Dec 24, zv256): the bookstore figures above are shown only to a bookstore; other kinds see these.
      // Wave 8 (zv315 #10, zv318 #1, zv319 #8): no bookstore figure named at all. A third item shows only with no paid staff.
      goodOther:[['Gross margin', 'Steady or rising next to your own weeks before. There is no checked figure for your kind of store here yet.'],
        ['Payroll as a share of sales', 'Steady next to your own weeks before.', 'Running it yourself, it stays near 0%, and that is normal, not missing.'],
        ['Left over', 'Positive most weeks. One short week is noise; three in a row is a pattern worth a look.']],
      deep:['Why weekly and not monthly: a month is four chances to fix something you only see once. Weekly also matches how pay and schedules already run, Sunday to Saturday.',
        'Why gross margin before profit: profit has rent and insurance in it, which barely move. Margin moves with every discount, every vendor choice and every price, so it is the number your own decisions change.',
        'Why labor as a %: hours alone don\'t tell you much. Twenty hours in December and twenty hours in February cost the same, but February\'s sales are smaller, so the share is bigger. The % shows when the schedule has outgrown the sales.'],
      ev:[['In ABACUS-18 (2018 data, 300+ stores) the typical independent bookstore\'s gross margin was 46.6% and payroll 24.0% of sales.', ...ABA]],
      theme:'cash',
      example:{rows:[['Sales', 3120], ['Orders', 142], ['Cost of items sold', 1620], ['Labor (40 h)', 640], ['Other costs (Expenses)', 410]],
        note:'Made-up week for a small bookstore, to show how the rows fit together. Not your store.'}},

    shopify: {t:'the Shopify link', sources:[['shopify','Everything on this screen']],
      tip:'Your register already knows every sale. This link lets the rest of the app use it, so nobody types sales twice.',
      short:['Shopify is where the sale happens. Without the link, the money screens can only show what you type in. With it, sales, top sellers and what to reorder update by themselves.',
        'Nothing goes back to Shopify on its own. Price, cost or vendor changes wait for the owner to tap Send.'],
      good:[['Last sync', 'Within the last hour on an open day'], ['Items with a cost', 'Every item you sell, so margins are real']],
      deep:['Typing sales into a second system is the first habit that dies on a busy week. A live link means the weekly summary, reorders and the tax year never fall behind.'],
      theme:'counts'},

    books: {t:'the tax year', sources:[['sales','Sales by month (and cost of goods sold with Shopify)'], ['history','Months from before the connection'], ['expenses','Each purchase on its tax line']],
      tip:'The books built as you go, so tax time is a download instead of a shoebox.',
      short:['Every purchase you log lands on its tax line the day you log it, with the receipt beside it. Sales come in from Shopify. By January the accountant\'s file is mostly done.',
        'It also tells you during the year what a purchase really costs after the write-off, so you decide with the true number.'],
      shortOther:['Every purchase you log lands on its tax line the day you log it, with the receipt beside it. Sales are the days you type or ring up. By January the accountant\'s file is mostly done.',
        'It also tells you during the year what a purchase really costs after the write-off, so you decide with the true number.'],
      good:[['Receipts attached', 'Every purchase over a few dollars'], ['Months filled in', 'All twelve, from Shopify or the import']],
      goodNoShop:[['Receipts attached', 'Every purchase over a few dollars'], ['Months filled in', 'All twelve, from the days you type']],
      deep:['A write-off you can\'t prove is a write-off you may lose. A record made the same day, with the receipt, is the strongest proof you can have.'],
      theme:'records'},

    cashflow: {t:'Can I pay my bills?', sources:[['bank','Where the line starts'], ['sales','Money expected in'], ['expenses','Bills and money going out']],
      tip:'Profit on paper doesn\'t pay rent. This shows the lowest your bank will get in the next weeks, before it happens.',
      short:['Sales and bills don\'t land on the same days. A good month can still have a week where rent, a big order and sales tax all leave at once.',
        'Type the bank balance, list the regular bills, and the line shows the lowest point ahead. If it dips, you move a bill or an order now, not after.'],
      good:[['Lowest point ahead', 'Above your cushion (a month of bills is a common aim)'], ['Balance typed in', 'This week']],
      deep:['Most small businesses that close were not losing money every month; they ran out of cash in one bad stretch. A simple forecast is the cheapest insurance there is.'],
      theme:'cash'},

    taxsum: {t:'the tax summary', sources:[['expenses','Write-offs'], ['sales','Sales and sales tax collected']],
      tip:'What you owe and when, so quarterly payments and sales tax are never a surprise.',
      short:['Sales tax you collect is the state\'s money, held by you. Income tax is due quarterly when you run the store yourself. This keeps both in view all year.'],
      good:[['Sales tax', 'Set aside each week, paid on time'], ['Quarterly estimates', 'Paid by each due date']],
      deep:['Late sales tax and missed estimates bring penalties that are pure loss. Seeing the amount build up week by week is what makes setting it aside feel normal.'],
      theme:'records'},

    expenses: {t:'Expenses', sources:[['expenses','Everything on this screen']],
      tip:'Log it the day you spend it, with the photo, and it is done forever.',
      short:['Each expense feeds three places at once: the weekly summary, the tax year, and Can I pay my bills? One photo, three screens filled.'],
      good:[['Logged', 'The same day'], ['Receipt', 'Attached to each one']],
      deep:['Receipts fade and get lost. A same-day photo is proof later, for taxes and for you.'],
      theme:'records'},

    timesheets: {t:'Timesheets', sources:[['team','Who is on the list'], ['clock','The hours']],
      tip:'Everyone\'s hours, checked once a week, so pay is right the first time.',
      short:['Hours that are right on the day are easy. Hours fixed two weeks later turn into arguments. A weekly look catches a forgotten clock-out while everyone still remembers.'],
      good:[['Missed punches', 'Fixed within the week'], ['Overtime', 'Only when you planned it']],
      deep:['Accurate time records protect the worker\'s pay and the owner from wage claims. Both sides win when the record is right.'],
      theme:'timeclock'},

    payroll: {t:'Payroll', sources:[['team','People and pay rates'], ['clock','Hours worked']],
      tip:'Pay runs from the time clock, so the hours, the pay and the taxes all match.',
      short:['Pay from the clock hours is pay people can check. Save each run by payday, and the books and the tax lines fill themselves.'],
      shortSolo:['When you run the store alone, this stays empty, and that is right: owners of a one-person LLC take draws, not payroll. The day you hire, it is ready.'],
      good:[['Pay runs', 'On the same day each period'], ['Payroll taxes', 'Set aside the day you pay']],
      deep:['Withheld payroll taxes are held in trust for the government, and the owner can be personally on the hook. Running pay from real hours keeps it clean.'],
      theme:'payrolltax'},

    compare: {t:'How you compare', sources:[['shopify','Your sales and margin'], ['history','Earlier months'], ['expenses','Your costs'], ['clock','Your payroll']],
      tip:'Your numbers next to stores like yours, so you know what is normal and what is worth fixing.',
      short:['A number alone says little. 46% margin is fine for books and thin for gifts. Seeing yours beside similar stores tells you where to look first, and where you are already doing well.'],
      good:[['Gross margin', 'Near or above the typical store'], ['Months in', 'Six or more for a fair picture']],
      deep:['Benchmarks are a starting point, not a grade. A store run by its owner alone has almost no payroll, so it looks "better" there without doing anything different.'],
      ev:[['In ABACUS-18 (2018 data, 300+ stores) the typical independent bookstore\'s gross margin was 46.6% and payroll 24.0% of sales.', ...ABA]],
      theme:'cash'},

    stays: {t:'Rental money', sources:[['stays','Stays, nights and earnings'], ['expenses','Cleaning, supplies and the building\'s share']],
      tip:'Each unit\'s real profit after cleaning and supplies, so you know which one carries the others.',
      short:['The payout from Airbnb looks like profit until cleaning, towels and the building\'s bills come out of it. Here each unit gets its own share, so the numbers are honest.'],
      good:[['Each unit', 'Positive after its share of costs'], ['Stay taxes', 'Set aside from every booking']],
      deep:['Short-term rentals often look strong on gross and thin on net. Seeing net per unit tells you where a price change or a cleaning change pays off.'],
      theme:'records'},

    lines: {t:'Every business side by side', sources:[['shopify','The store\'s sales'], ['stays','Rental income'], ['expenses','Each side\'s costs']],
      tip:'The store and the rentals on one page, so you can see which side is carrying the other.',
      short:['When one building holds two businesses, their money blurs together. Side by side, each one stands on its own numbers.'],
      good:[['Each line', 'Paying its own way']],
      deep:['Owners with more than one income often keep a weak line alive with a strong one without noticing. Splitting them is how you notice.'],
      theme:'cash'},

    inventory: {t:'Inventory', sources:[['shopify','Products and stock counts']],
      tip:'What is on the shelf, what it cost, and what to reorder before it runs out.',
      short:['Stock is cash sitting on a shelf. Too little and you lose sales you never see; too much and the money can\'t pay a bill. This keeps both in view.'],
      good:[['Below the reorder point', 'A short list, worked weekly']],
      deep:['Store records drift from what is really on the shelf. Counting a section at a time fixes them without closing the store.'],
      theme:'outofstock'},

    trends: {t:'What will sell', sources:[['shopify','What you sold, to check each call against']],
      tip:'Which series to keep stocked, ranked, with the reason for each.',
      short:['Your own sales and customer asks are the best forecast you have. Outside lists add what your shelves can\'t tell you yet.'],
      good:[['Calls checked', 'Against real sales after 90 days']],
      deep:['A forecast that never gets checked never gets better. Each call here is checked against what sold.'],
      theme:'forecast'},

    reinvest: {t:'Reorder and reinvest', sources:[['shopify','What sold and what is left']],
      tip:'Where the next dollar for stock should go: refills first, then what is growing.',
      short:['Money from sales should go back into what sells. This lines up refills, next volumes and growing categories against a budget you set.'],
      good:[['Budget', 'Set before you order']],
      deep:['Buying by feel spreads money thin. Buying to a list, from your own sales, keeps the shelves full of what moves.'],
      theme:'outofstock'},

    // fixp16 (p36): Buying budget said $0 for a store that types its sales, with no box saying why
    buybudget: {t:'Buying budget', sources:[['sales','What sold: Shopify\'s items, or the daily totals you type'], ['bank','The cash check on the growth money']], skip:['sections', 'sat'],
      tip:'This month\'s money for stock, from what sold: put back what sold first, then see what is left for new books.',
      short:['Buying from what sold keeps money moving: the cost of what sold goes back on the shelf, and only part of what you kept goes to new stock. Without Shopify it works from the totals you type, at your usual cost share.'],
      good:[['Budget', 'Set before you order, checked against your cash']],
      deep:['Stock bought on a hunch ties up cash for months. A budget from your own sales, checked against the cash forecast, keeps a big buy from landing on the week rent is due.'],
      theme:'cash'},

    bookmix: {t:'Your book mix', sources:[['shopify','What you have and what you sold']],
      tip:'Your aims by category next to what you actually order and shelve.',
      short:['A store\'s character is its mix. This shows if the orders are drifting away from the store you meant to build.'],
      good:[['Each category', 'Near its aim']],
      deep:['Small shifts in ordering add up to a different store within a year. A visible aim keeps the drift a choice.'],
      theme:'layout'}
  };

  window.SSFillIn = {sources:SOURCES, sections:SECTIONS};
})();
