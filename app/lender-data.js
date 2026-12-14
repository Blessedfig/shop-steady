// Data for the lender-style money tools (lender.js). Dan's feedback, Dec 14 2026 (he builds AI at a credit union):
// "Time in business is important for risk calculations. Where are your risk calculations?" "We do what is called
// spreading." "Rules for acceptance with documented policy exceptions." "Auto approve but start with auto decision and
// manual signoff." Christian: "All of that would be great to add in", plus growth checkmarks toward a bigger loan by a
// set date, proven with POS data, cash flow and staff notes.
//
//   SPREAD   the standard sheet every column of the owner's books is mapped onto (lenders call this "spreading")
//   RATIOS   what a credit analyst works out from the spread, with the levels used to color each one
//   RISK     the Risk check's factors (time in business first) and its bands
//   TIERS    loan sizes and what each size asks of the business (structure and size set the thresholds)
//   KINDS    the decisions the AI sign-off ladder covers, and NEVER, the ones that never go automatic
//   SOURCES  where each threshold comes from; anything without one is labeled a rule of thumb on screen
//
// FAIR LENDING (keep it this way): the Equal Credit Opportunity Act and Regulation B bar lenders from weighing race,
// color, religion, national origin, sex, marital status, age, or receiving public assistance, for business credit too.
// Nothing here asks for or scores any of those, or personality. The scores describe the business and its records only.
(function(){
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const CHECKED = '2026-12-14';

  const SOURCES = {
    ecoa:['CFPB: Regulation B (Equal Credit Opportunity Act), 12 CFR 1002.4 and 1002.6', 'https://www.consumerfinance.gov/rules-policy/regulations/1002/4/'],
    bls:['BLS: Business Employment Dynamics, establishment age and survival', 'https://www.bls.gov/bdm/bdmage.htm'],
    blsted:['BLS: 34.7% of establishments born in 2013 were still operating in 2023', 'https://www.bls.gov/opub/ted/2024/34-7-percent-of-business-establishments-born-in-2013-were-still-operating-in-2023.htm'],
    sbaloans:['SBA: 7(a) loans (small loans, collateral, equity, credit elsewhere)', 'https://www.sba.gov/funding-programs/loans/7a-loans'],
    sbamicro:['SBA: Microloans (up to $50,000)', 'https://www.sba.gov/funding-programs/loans/microloans'],
    ncua:['NCUA Examiner\'s Guide: commercial loan policy (written policy, exceptions tracked)', 'https://publishedguides.ncua.gov/examiner/Content/ExaminersGuide/Loans/Commercial&MBL/CommLoanPolicy/CommLoanPolicy.htm'],
    fdic:['FDIC Risk Management Manual, Section 3.2 Loans (loan policy, exceptions reported to the board)', 'https://fdic.gov/system/files/2024-06/section3-2.pdf'],
    jpmc:['JPMorgan Chase Institute: cash buffer days (median 27, retail about 19)', 'https://www.jpmorganchase.com/institute/all-topics/business-growth-and-entrepreneurship/report-cash-flows-balances-and-buffer-days'],
    irs1040c:['IRS: Schedule C (Form 1040) line by line', 'https://www.irs.gov/forms-pubs/about-schedule-c-form-1040']
  };

  // ---------- 1. The spread: one standard sheet ----------
  // Schedule C expense lines (books.js LINES) mapped to the groups a credit analyst uses, so every year lines up the same way.
  const GROUP_OF = {
    '26':'payroll', '14':'payroll', '19':'payroll', '11':'payroll',
    '20b':'occupancy', '25':'occupancy', '30':'occupancy', '20a':'occupancy',
    '8':'selling', '10':'selling',
    '15':'admin', '17':'admin', '18':'admin', '23':'admin',
    '9':'operating', '12':'operating', '21':'operating', '22':'operating', '24a':'operating', '24b':'operating', '27a':'operating',
    '13':'dep', '16a':'interest', '16b':'interest'
  };
  // [key, label, kind] kind: in = typed or read, sum = worked out here, sub = a subtotal row
  const INCOME = [
    ['sales', 'Sales (net of returns)', 'in'], ['cogs', 'Cost of goods sold', 'in'], ['gp', 'Gross profit', 'sub'],
    ['payroll', 'Payroll and contract labor', 'in'], ['occupancy', 'Rent, utilities and space', 'in'], ['selling', 'Advertising and selling fees', 'in'],
    ['admin', 'Insurance, office, professional, taxes and licenses', 'in'], ['operating', 'Supplies, repairs, travel and other', 'in'],
    ['opex', 'Operating expenses', 'sub'], ['ebitda', 'Earnings before interest, depreciation (EBITDA)', 'sub'],
    ['dep', 'Depreciation', 'in'], ['interest', 'Interest', 'in'], ['net', 'Net profit', 'sub'],
    ['oneTime', 'Add back: one-time costs that won\'t repeat', 'in'], ['personal', 'Add back: personal costs run through the business', 'in'],
    ['adjEbitda', 'Adjusted EBITDA', 'sub'], ['cf', 'Cash flow available for loan payments', 'sub'], ['draws', 'Owner draws taken', 'in']
  ];
  const BALANCE = [
    ['cash', 'Cash in the bank', 'in'], ['recv', 'Money owed to the store (receivables)', 'in'], ['inv', 'Inventory at cost', 'in'], ['otherCA', 'Other current assets', 'in'],
    ['ca', 'Current assets', 'sub'], ['equip', 'Equipment and fixtures (after depreciation)', 'in'], ['otherA', 'Other assets (building, deposits)', 'in'], ['assets', 'Total assets', 'sub'],
    ['cards', 'Credit cards and vendor terms (Faire etc.)', 'in'], ['payables', 'Bills owed', 'in'], ['curDebt', 'Loan payments due in the next 12 months', 'in'], ['cl', 'Current liabilities', 'sub'],
    ['ltDebt', 'Loans, the rest', 'in'], ['liab', 'Total liabilities', 'sub'], ['equity', 'Owner\'s equity (what\'s left)', 'sub']
  ];
  // Fields the document reader may fill (doc-import mode "spread"). Keep in step with the Edge Function's SPREAD_KEYS.
  const READ_KEYS = ['sales','cogs','payroll','occupancy','selling','admin','operating','dep','interest','net','draws','cash','recv','inv','otherCA','equip','otherA','cards','payables','curDebt','ltDebt','equityTyped'];
  const DOC_KINDS = {schedule_c:'Schedule C (Form 1040)', form_1120s:'S corporation return (1120-S)', form_1065:'Partnership return (1065)', form_1120:'C corporation return (1120)', p_and_l:'Profit and loss statement', balance_sheet:'Balance sheet', bank_statement:'Bank statement', other:'Other document'};

  // ---------- 2. Ratios (an analyst's standard set) ----------
  // dir: 'up' higher is better. good/ok: the levels; src or thumb:true (rule of thumb, said on screen).
  const RATIOS = [
    {id:'dscr', t:'Debt service coverage (DSCR)', fmt:'x', dir:'up', good:1.25, ok:1.10, src:'sbaloans', what:'Cash flow ÷ a year of loan payments. Lenders want 1.25; SBA\'s small-loan floor is 1.10.'},
    {id:'lev', t:'Debt to EBITDA (leverage)', fmt:'x', dir:'down', good:3, ok:4, thumb:true, what:'How many years of earnings your debt equals. Under 3 reads safe for a small store.'},
    {id:'dtw', t:'Debt to worth', fmt:'x', dir:'down', good:2, ok:4, thumb:true, what:'What you owe ÷ what you own outright. Many bank loans cap it near 3 or 4.'},
    {id:'cur', t:'Current ratio', fmt:'x', dir:'up', good:1.5, ok:1.0, thumb:true, what:'What turns to cash within a year ÷ what\'s due within a year. Under 1 means the next 12 months are tight.'},
    {id:'quick', t:'Quick ratio', fmt:'x', dir:'up', good:1.0, ok:0.5, thumb:true, what:'The same without inventory. Bookstores run low here because their money sits on the shelves; lenders know.'},
    {id:'wc', t:'Working capital', fmt:'$', dir:'up', good:0.0001, ok:0, thumb:true, what:'Current assets minus current liabilities: the money that keeps the store running week to week.'},
    {id:'gm', t:'Gross margin', fmt:'%', dir:'up', good:0.40, ok:0.30, thumb:true, what:'What\'s left of each sale after the cost of the goods. New books at 40% to 50% off list leave 40% to 50%.'},
    {id:'nm', t:'Net margin', fmt:'%', dir:'up', good:0.08, ok:0.02, thumb:true, what:'What\'s left of each sale after everything. Small retail is often 2% to 8%.'},
    {id:'invDays', t:'Days of inventory', fmt:'d', dir:'down', good:180, ok:300, thumb:true, what:'How long the stock on hand would last at this year\'s cost of sales. Books turn slowly; under 180 days is healthy.'},
    {id:'growth', t:'Sales growth from the year before', fmt:'%', dir:'up', good:0.03, ok:-0.05, thumb:true, what:'Lenders read the trend across years, not one good month.'}
  ];

  // ---------- 3. Risk check ----------
  // Points of risk (0 is none); the band is from the total. Every factor describes the business, never the person.
  const RISK = {
    bands:[[60,'high','High risk'],[30,'medium','Medium risk'],[0,'low','Low risk']],
    // months open -> [points, words]. BLS: about 1 in 5 new establishments close in the first year; about half are gone by year five.
    age:[[36,0,'Open 3 years or more: past the riskiest years'],[24,5,'Open 2 to 3 years'],[12,10,'Open 1 to 2 years: most closings happen early'],[0,20,'Open under a year: about 1 in 5 new places close in year one (BLS)']],
    // cushion after the decision, in days of costs (median small business 27, retail about 19)
    cushion:[[60,0,'60 days of costs or more left in the bank'],[27,8,'27 to 60 days left (27 is the typical small business)'],[14,18,'Two to four weeks left'],[0,30,'Under two weeks of costs left']],
    // the new monthly cost (after what it brings in) as a share of monthly cash flow
    burden:[[0.5,25,'Takes over half of a month\'s cash flow'],[0.25,15,'Takes a quarter to half of a month\'s cash flow'],[0.1,6,'Takes a tenth to a quarter of a month\'s cash flow'],[-Infinity,0,'Small next to a month\'s cash flow']],
    // the cash it takes today as a share of cash in the bank
    bite:[[0.5,15,'Uses over half the cash in the bank'],[0.25,8,'Uses a quarter to half the cash in the bank'],[-Infinity,0,'Leaves most of the cash in the bank']],
    // how much monthly sales swing (coefficient of variation)
    swing:[[0.35,10,'Sales swing a lot month to month'],[0.2,5,'Sales swing some month to month'],[-Infinity,0,'Sales are steady month to month']],
    // existing coverage (DSCR) before this decision
    cover:[[1.25,0,'Existing loans are well covered'],[1.0,10,'Existing loans are covered, with little to spare'],[-Infinity,20,'Cash flow doesn\'t cover existing loan payments']]
  };

  // ---------- 4. Loan sizes: what each asks of the business ----------
  // Structure and size set the thresholds (Dan). Plain checks the app can tick from what it already knows.
  const TIERS = [
    {max:50000, t:'Up to $50,000', fits:'Credit union term loan, SBA microloan, WWBIC, Kiva', src:'sbamicro',
      asks:['Two years of tax returns (or a plan and your own money if newer)', 'Cash flow covers the payment (1.10 to 1.25)', 'Personal credit in good shape', 'A business bank account and EIN']},
    {max:350000, t:'$50,000 to $350,000', fits:'SBA 7(a) small loan, credit union or bank term loan', src:'sbaloans',
      asks:['All of the above', 'Collateral: SBA lenders take what\'s available over $50,000', 'A written business plan with use of funds', 'Books current every month, not just at tax time', 'Owners of 20% or more guarantee the loan']},
    {max:5000000, t:'Over $350,000', fits:'SBA 7(a) standard, SBA 504 (building), bank loan', src:'sbaloans',
      asks:['All of the above', 'Statements prepared or reviewed by a CPA (rule of thumb: many lenders ask at this size)', 'A formal entity in good standing (LLC or corporation, annual report filed)', 'Three years of returns and interim statements', 'A clear second way to repay (collateral, guarantor)']}
  ];

  // ---------- 5. The AI sign-off ladder ----------
  // Steps: suggest (AI suggests, a person decides), signoff (AI makes the call, a person taps OK or changes it), auto (inside
  // the written policy only). The policy check itself is plain rules in code, never AI: Christian, Dec 14 ("not AI on the
  // last part"), so every automatic yes can be traced to a rule a person wrote.
  const MODES = {suggest:'AI suggests, you decide', signoff:'AI decides, you sign off', auto:'Auto-approve inside your policy'};
  // unit: what the limit counts ('$', 'copies' or null for no amount). lockAuto: never automatic. src: where the items come from.
  const KINDS = [
    {id:'aidraft_note', t:'Customer notes your AI writes', unit:null, def:{mode:'signoff', need:20, rate:95}, src:'#/connectai', srcT:'Connect your AI'},
    {id:'aidraft_order', t:'Order-list lines your AI suggests', unit:'copies', def:{mode:'signoff', limit:2, need:20, rate:95}, src:'#/connectai', srcT:'Connect your AI'},
    {id:'aidraft_expense', t:'Expenses your AI logs', unit:'$', def:{mode:'signoff', limit:50, cap:500, need:25, rate:95}, src:'#/connectai', srcT:'Connect your AI'},
    {id:'productfix', t:'Shopify product fixes (prices, barcodes, costs)', unit:null, def:{mode:'signoff', need:30, rate:97}, src:'#/productfix', srcT:'Product fixer', autoVia:'The fixer\'s own automatic rules make these changes on the server. Turn them on per rule in Product fixer once this shows ready.'},
    {id:'spread_line', t:'Numbers AI reads from your tax returns and statements', unit:'$', def:{mode:'signoff', need:0, rate:100}, src:'#/spread', srcT:'Your books, like a lender', lockAuto:'A person always checks what goes in front of a lender.'}
  ];
  const NEVER = ['Pay, payroll and raises', 'Hiring, firing and HR files', 'Tax filings and anything legal', 'Deleting records', 'Money above your limit', 'Anything judged on a person\'s traits (race, sex, age, personality)'];

  W.SSLenderData = {checked:CHECKED, sources:SOURCES, groupOf:GROUP_OF, income:INCOME, balance:BALANCE, readKeys:READ_KEYS, docKinds:DOC_KINDS, ratios:RATIOS, risk:RISK, tiers:TIERS, modes:MODES, kinds:KINDS, never:NEVER};
})();

// ---------- Lessons, Learn this, why lines and "?" help ----------
(function(){
  const A = window.SSApp, B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-14';
  if (!B.chapters.some(c => c[0] === 'capital')) B.chapters.push(['capital', 'Getting loan-ready', 'Whether to borrow at all, how lenders judge a small store, what money really costs, and the package a lender asks for.']);
  const L = {
  spreading: {ch:'capital', ic:'🧮', t:'How a lender spreads your books', min:4, who:'owner',
    now:'Before a loan officer forms an opinion, someone copies your tax returns and statements onto one standard sheet. That sheet, the spread, is what gets judged.',
    tip:'Spread your own books first: if the numbers tie out and the ratios read well, the officer\'s write-up is easy.',
    short:['Every business keeps its books a little differently: one calls it "Sales", another "Revenue"; one lumps rent into "Occupancy". A lender can\'t compare stores, or years, until everything sits on the same lines. So an analyst "spreads" your statements: each number goes onto a standard template, two or three years side by side.',
      'From the spread come the ratios the decision rests on: debt service coverage (DSCR), leverage, liquidity (current and quick ratios), margins and working capital. The analyst also checks that it ties out: the balance sheet balances and the profit matches your tax return. This screen does the same with your own books, so you see the sheet before they do.'],
    steps:[{t:'Open Your books, like a lender.', href:'#/spread'},
      'Look across the columns: is each year on the same lines?',
      'Read the ratios. Red ones are what the officer will ask about.',
      'Add your tax return: AI reads it, you check each line.',
      'Fix anything under "Doesn\'t tie out" before you print.'],
    numbers:[['Years lenders want side by side','Two or three'],['DSCR most lenders want','1.25 (SBA small-loan floor 1.10)'],['What a spread must do','Balance, and match the tax return']],
    roles:{owner:'Spread your books once a quarter, not once a loan. The trend across columns is the story a lender reads.'},
    deep:[{t:'What the analyst adds back, and why', p:['Depreciation and interest are added back because they aren\'t cash leaving for operations (interest is what the new payments replace). One-time costs (a flood repair, a lawyer for the lease) and personal costs run through the business are added back too, if you can show them. Each add-back needs proof: lenders discount ones they can\'t see.']},
      {t:'The law on what lenders may weigh', p:['The Equal Credit Opportunity Act and Regulation B bar lenders from using race, color, religion, national origin, sex, marital status, age, or receiving public assistance in a credit decision, business credit included. Good lending reads the business: cash flow, records, collateral, the plan. This app scores only those.']}],
    links:[['Your books, like a lender','#/spread'],['Get loan-ready','#/loanready'],['Debt service coverage','#/lesson/dscr']],
    sources:['https://www.irs.gov/forms-pubs/about-schedule-c-form-1040','https://www.consumerfinance.gov/rules-policy/regulations/1002/4/'],
    unsure:['Each lender uses its own template and weighs ratios its own way. The levels shown are common ones, labeled rule of thumb where no rule sets them.']},
  growtoloan: {ch:'capital', ic:'🪜', t:'Growing toward a bigger loan', min:4, who:'owner',
    now:'The loan you can get in two years is decided by what the store does between now and then. Lenders want to see the record, not the promise.',
    tip:'Pick the amount and the date, then work the checkmarks: time open, two returns, coverage at the bigger payment, a cushion, clean records.',
    short:['Loan size sets the bar. Up to about $50,000, a credit union or microlender reads two years of returns, cash flow and your credit. Past $50,000, SBA lenders take collateral and want a plan. Past a few hundred thousand, many want CPA-reviewed statements and a formal entity in good standing.',
      'So growth toward a loan is a set of checkmarks with dates: when you\'ll have two returns filed, the cash flow the bigger payment needs, the cushion after it, and the proof that the store runs well: steady sales from the register, cash flow month by month, and how-we-do-it notes from your staff.'],
    steps:[{t:'Open Grow toward a bigger loan and set the amount and date.', href:'#/growloan'},
      'Read which checkmarks are already done.',
      'Look at the first one not done and its "by" date.',
      'Check it again each month; the app updates from your books.'],
    numbers:[['Most new places closed after year one','About 1 in 5 (BLS)'],['Still open after five years','About half (BLS)'],['Typical cash cushion','27 days of costs (retail about 19)']],
    roles:{owner:'A bigger loan is earned in boring months: books closed on time, bills paid early, cushion kept.'},
    deep:[{t:'Why time in business matters so much', p:['Young businesses close more often, so lenders lean on what they can see: the plan, your own money in it, your experience. Each year open adds a return to read and moves the store past the riskiest years. The Risk check counts time open first for the same reason.']}],
    links:[['Grow toward a bigger loan','#/growloan'],['Your books, like a lender','#/spread'],['Get loan-ready','#/loanready']],
    sources:['https://www.bls.gov/bdm/bdmage.htm','https://www.sba.gov/funding-programs/loans/7a-loans','https://www.sba.gov/funding-programs/loans/microloans'],
    unsure:['No checklist guarantees a yes; each lender has its own policy. These are the common bars, labeled where they are rules of thumb.']},
  ailadder: {ch:'capital', ic:'✅', t:'Let AI decide, safely: sign-off first, auto later', min:3, who:'owner',
    now:'Banks don\'t let a new loan officer approve loans alone on day one. They write a policy, check every decision, and widen the limits as the officer proves out. Treat AI the same way.',
    tip:'Start every kind of AI call at "AI decides, you sign off". Move a kind to auto only after enough sign-offs where you agreed, under a dollar limit, inside a written policy.',
    short:['Lenders run on a written loan policy: what they approve, up to what amount, and who signs. Anything outside it is a documented exception with a reason and a name on it, and examiners audit against that policy.',
      'The app works the same way. Your policy is plain rules you set: a mode for each kind of decision, a limit, a hard cap. The check is code, not AI, so every automatic yes traces back to a rule you wrote. AI only makes the calls; it never decides what\'s allowed. A call you change after it went automatic drops that kind back to sign-off.'],
    steps:[{t:'Open What AI decides.', href:'#/aidecide'},
      'Read your policy in plain words at the top.',
      'Set a limit for each kind.',
      'Sign off calls as they come in.',
      'Move a kind to auto when it says ready.'],
    numbers:[['Default sign-offs before auto','20 to 30, at 95% agreement or more'],['What happens on a miss after auto','That kind drops back to sign-off'],['Exceptions','Logged with a reason and who approved']],
    roles:{owner:'You own the policy. AI works inside it, and the log shows every call it made.'},
    deep:[{t:'What never goes automatic', p:['Pay and payroll, hiring and HR, tax filings and anything legal, deleting records, money above your limit, and anything judged on a person\'s traits. These stay with a person, always.']}],
    links:[['What AI decides','#/aidecide'],['Connect your AI','#/connectai']],
    sources:['https://publishedguides.ncua.gov/examiner/Content/ExaminersGuide/Loans/Commercial&MBL/CommLoanPolicy/CommLoanPolicy.htm','https://fdic.gov/system/files/2024-06/section3-2.pdf'],
    unsure:['How many sign-offs are enough is a judgment call; 20 to 30 is a starting point, not a rule.']}
  };
  Object.entries(L).forEach(([k, l]) => { l.id = k; l.checked = CHECKED; if (!l.gem && l.tip){ const g = l.tip.match(/^.*?[.!?](\s|$)/); l.gem = (g ? g[0] : l.tip).trim(); } B.lessons[k] = l; });
  window.SSBackroomLearn = Object.assign(window.SSBackroomLearn || {}, {
    'lesson:spreading':{exec:['Lenders copy your statements onto one standard sheet.','Ratios come from it: DSCR, leverage, liquidity, margins.','It must balance and match your tax return.','Spread your own books first.'],
      simple:[{t:'Open Your books, like a lender.'},{t:'Read the ratios.'},{t:'Add your tax return.'},{t:'Check each line AI read.'},{t:'Fix what doesn\'t tie out.'}]},
    'lesson:growtoloan':{exec:['Loan size sets the bar.','Pick an amount and a date.','Work the checkmarks in order.','Proof comes from your books, register and staff notes.'],
      simple:[{t:'Open Grow toward a bigger loan.'},{t:'Set the amount and date.'},{t:'Read the first open checkmark.'},{t:'Check again each month.'}]},
    'lesson:ailadder':{exec:['Start AI calls at sign-off.','Your policy is plain rules, checked by code.','Auto only after proven agreement, under a limit.','A miss drops it back; exceptions are logged.'],
      simple:[{t:'Open What AI decides.'},{t:'Set a limit per kind.'},{t:'Sign off calls.'},{t:'Move to auto when ready.'}]}
  });
  // Cold opens (PURPOSE RULE: each picture shows the lesson's one step). Scripted and prompted (prompts.json); drawn in
  // ChatGPT and QA-checked before the id moves from PENDING to ART in sitcom-data.js.
  const SC = window.SSSitcomData;
  if (SC) Object.assign(SC.SCENES, {
    'lesson:spreading':{ep:'Same Lines', trope:'The side-by-side comparison', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-spreading-1',
        feel:{margot:'teacherly: behind her desk, laying two thin returns side by side above one wide ledger sheet', june:'eager: at the desk corner, holding her tablet up toward Margot'},
        say:[['june','Two years, same lines, and it matches the return.', 30], ['margot','To the dollar. Now I can read your store in one minute.', 72]],
        numbers:{head:'One spread, two years: coverage a lender reads.', unit:'x',
          rows:[['good','Last year: cash flow covers payments',1.6],['good','This year so far',1.9]],
          note:'Example numbers. Lenders want 1.25 or more, every year side by side.'},
        learn:'Put every year on the same lines, then read the ratios before a lender does.', step:3}]},
    'lesson:growtoloan':{ep:'Two Fingers', trope:'The old-timer\'s checklist', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-growtoloan-1',
        feel:{augustus:'dry and fond: in wingback R, holding up two fingers toward Sam', sam:'eager: on the footstool, notebook on his knee, pencil on the page'},
        say:[['sam','So we ask for the big loan next spring?', 30], ['augustus','Two returns, two months in the bank, a crew that runs it. Then ask.', 72]],
        numbers:{head:'Checkmarks for a $100,000 loan (example store).',
          rows:[['good','Done',5],['bad','Still to do',3]],
          note:'Example. Each checkmark has a date; work the first one not done.'},
        learn:'Pick the amount and the date, then work the first checkmark that isn\'t done.', step:3}]},
    'lesson:ailadder':{ep:'The Binder', trope:'The rulebook', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-ailadder-1',
        feel:{roscoe:'pleased with himself: behind his desk, holding up a thick blank binder in both hands', june:'skeptical but amused: in the client chair, tablet on her lap, one eyebrow up'},
        say:[['june','So the AI approves expenses now? Just like that?', 30], ['roscoe','Under fifty bucks, inside the rules, with a log. Rules first, kid.', 72]],
        numbers:{head:'Before a kind of AI call goes automatic (example).',
          rows:[['good','Sign-offs where you agreed',24],['bad','Times you changed its call',1]],
          note:'Example: 24 of 25 agreed is 96%, over the 95% the policy asks.'},
        learn:'Start at sign-off. Auto only after it has earned it, under a limit, inside a written policy.', step:4}]}
  });
  // Evidence behind each lesson (backing.js): existing capital records; round 26 (capital) covers what's still thin.
  if (window.SSEvidence) Object.assign(window.SSEvidence.links, {
    'lesson:spreading':{kind:'howto', ids:['sbasmall2026','sop81sum'], gap:'capital', note:'How lenders spread statements is standard practice in lenders\' own guides; ratio levels other than DSCR are rules of thumb.'},
    'lesson:growtoloan':{kind:'research', ids:['bls2024','sbcs2026','jpmc2016','sbasmall2026'], gap:'capital', note:'Survival and cash-buffer numbers are measured; the checkmarks themselves are common lender asks, not a scored model.'},
    'lesson:ailadder':{kind:'rule', ids:[], gap:'capital', note:'Written loan policy with tracked exceptions is what NCUA and FDIC examiners expect of lenders; using the same shape for AI calls is our design choice.'}
  });
  B.learnAt = Object.assign(B.learnAt || {}, {debtplan:['paycash','fundingpaths','shopcapital','buscredit'], spread:['spreading','dscr'], growloan:['growtoloan','fivecs','dscr'], aidecide:['ailadder']});
  const HELP = {
    debtplan:'Every debt the store owes, its real yearly cost and the order to pay it; whether one new loan (consolidating) would save money or only lower the payment; and easy fixes that cost money for no reason.',
    spread:'Your books on the standard sheet a lender uses: each year side by side, the ratios an analyst works out, and checks that it balances and matches your return. Add a tax return and AI reads it; you check every line.',
    growloan:'Pick a loan amount and a date. The checkmarks are what a lender wants at that size; each one ticks from your own books, register and staff notes, with the date you\'re on track to reach it.',
    aidecide:'Your written policy for AI calls: each kind starts at "AI decides, you sign off" and moves to auto only after enough agreement, under your limit. The check is plain rules. Every call and exception is logged.'
  };
  const add = () => { if (A && A.addScreenTips) A.addScreenTips(HELP); };
  if (A && A.afterAll) A.afterAll(add); else add();
})();
