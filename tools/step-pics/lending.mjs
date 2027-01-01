// Loans, cash, advances, health insurance for the owner, the first hire and changing course (capital-data.js, future lessons).
// Every name, date and amount is made up, except rates and limits that the lesson itself cites. Loan payments are worked out at 9% a year.
import { BRANDY, CLOTH, EDGE, INK, MUSTARD, PINE, RED, S25, SHEET, arrow, bars, card, checks, cols, cross, day, dot, form, mid, paper, path, pen, rect, sheet, svg, talk, three, tick, val, words } from './parts.mjs';

const GOLD = '#FFF1C9';
// a - b = c in three or four boxes
const sum = (boxes, signs, dots) => { const w = boxes.length === 3 ? 164 : 124, g = (572 - w * boxes.length) / (boxes.length - 1); return svg(172, [boxes.map(([n, t, c], i) => card(14 + i * (w + g), 24, w, 124, mid(w / 2, 58, n, { size: 32, weight: 800, fill: c || INK }) + mid(w / 2, 98, t, S25))), signs.map((s, i) => mid(14 + w + g / 2 + i * (w + g), 98, s, { size: 34 })), dots.map((d, i) => (d ? dot(28 + i * (w + g), 30, d) : ''))]); };
const contract = (title, rows) => svg(92 + rows.length * 44, [rect(32, 18, 536, 56 + rows.length * 44, SHEET, { stroke: EDGE }), words(62, 56, title, { size: 27, fill: PINE }), rows.map(([a, b, c, n], i) => (b ? rect(54 + (a ? 10 + a.length * 13.4 : 0), 78 + i * 44, 16 + b.length * 13.4, 36, GOLD, { r: 5, stroke: BRANDY, sw: 3 }) : '') + words(62, 104 + i * 44, a, S25) + (b ? words(62 + (a ? 10 + a.length * 13.4 : 0), 104 + i * 44, b, { size: 25, weight: 800 }) : '') + (c ? words(62 + (a ? 10 + a.length * 13.4 : 0) + 22 + b.length * 13.4, 104 + i * 44, c, S25) : '') + (n ? dot(32, 95 + i * 44, n) : ''))]);
const months = (y, on, c2) => Array.from({ length: 12 }, (_, i) => rect(30 + i * 45, y, 40, 50, on(i) ? CLOTH : '#fff', { r: 4, stroke: on(i) ? CLOTH : c2, sw: 3 }) + mid(50 + i * 45, y + 34, 'JFMAMJJASOND'[i], { size: 25, fill: on(i) ? '#fff' : c2 })).join('');
export const PICS = {
  // ---------- health insurance for the owner ----------
  'oh-house': svg(308, [form(32, 20, 536, 'My tax household', [['Me', 'Dana, 38'], ['Married to', 'Lee, 36'], ['Kids I claim', 'one, age 6'], ['Profit', '$41,000 this year']], { at: 190 }), dot(27, 98, 1), dot(27, 190, 2), dot(27, 236, 3)]),
  'oh-tier': sheet('3 people, $41,000 a year', [['Dana and Lee', 'marketplace help', 1], ['The child', 'BadgerCare', 2], ['Help stops for 3 at', '$109,280', 3, 'box']]),
  'oh-zip': svg(262, [form(32, 20, 536, 'Preview plans', [['ZIP code', 'yours'], ['Ages', '38, 36 and 6'], ['Income', '$41,000']], { at: 170 }), dot(27, 98, 1), dot(27, 144, 2), dot(27, 190, 3)]),
  'oh-level': svg(330, [paper(34, 18, 254, 'Low price', [['A month', '$300'], ['Pay first', '$9,000'], ['Big bill', '$6,000'], ['Year', '$9,600', 1, 'box']], { size: 27 }), paper(328, 18, 254, 'Mid price', [['A month', '$420'], ['Pay first', '$3,000'], ['Big bill', '$3,000'], ['Year', '$8,040', 2, 'box']], { size: 27 })].concat(rect(0, 0, 0, 0, 'none'))),
  'oh-report': svg(196, [card(14, 14, 250, 168, mid(125, 60, 'In January', S25) + mid(125, 106, '$41,000', { size: 34 }) + mid(125, 146, 'what you told them', { size: 23, weight: 600 })), arrow(276, 98, 324, 98), card(336, 14, 250, 168, mid(125, 60, 'By June', S25) + mid(125, 106, '$55,000', { size: 34, fill: BRANDY }) + mid(125, 146, 'tell them now', S25)), dot(28, 30, 1), dot(350, 30, 2)]),
  'oh-hours': sheet('July: my hours', [['At the store', '64'], ['Helping at the school', '16'], ['Total', '80', 1, 'total']]),
  // ---------- insurance write-offs ----------
  'hw-two': svg(236, [card(14, 14, 280, 208, words(66, 44, 'Store expense', { size: 25, fill: PINE }) + words(24, 100, 'Fire and theft', S25) + words(24, 146, 'If someone is hurt', S25)), card(306, 14, 280, 208, words(66, 44, 'Your own taxes', { size: 25, fill: BRANDY }) + words(24, 100, 'Health', S25) + words(24, 146, 'Dental', S25) + words(24, 192, 'on Form 7206', S25)), dot(48, 48, 1), dot(340, 48, 2)]),
  'hw-months': svg(190, [words(30, 46, 'Lee\'s job offered a plan until April', { size: 25, fill: PINE }), months(66, i => i > 3, RED), path('M34,112 L70,70 M79,112 L115,70 M124,112 L160,70 M169,112 L205,70', 'none', { stroke: RED, sw: 4 }), words(70, 160, '4 don\'t count', S25), words(330, 160, '8 months count', S25), dot(42, 151, 1), dot(302, 151, 2)]),
  'hw-save': bars('$8,000 of health premiums', [['You write off', 1, '$8,000', 1, '#C9BE9F'], ['You really save', 0.149, 'about $1,192', 2]]),
  'hw-papers': svg(222, [rect(24, 20, 160, 180, SHEET, { stroke: EDGE }) + mid(104, 84, '1095-A', { size: 27, fill: PINE }) + mid(104, 124, 'from the', S25) + mid(104, 156, 'marketplace', S25), rect(204, 20, 160, 180, SHEET, { stroke: EDGE }) + mid(284, 84, 'Premiums', { size: 27, fill: PINE }) + mid(284, 124, '12 bills', S25) + mid(284, 156, 'or a total', { size: 23, weight: 600 }), arrow(376, 110, 424, 110), mid(508, 102, 'Your tax', S25), mid(508, 134, 'preparer', S25), dot(28, 28, 1), dot(208, 28, 2)]),
  // ---------- can I afford to hire ----------
  'hm-free': sheet('If Sam works 20 hours', [['Open Thursdays to 7', '+$700 a month', 1], ['Post online orders', '+$400 a month'], ['I stop working Sundays', 'a day off', 2]]),
  'hm-boxes': svg(262, [form(32, 20, 536, 'Hire to grow', [['Pay', '$14 an hour'], ['Hours', '20 a week'], ['Least I can live on', '$30,000 a year']], { at: 290 }), dot(27, 98, 1), dot(27, 144, 2), dot(27, 190, 3)]),
  'hm-dip': bars('Year one, for you', [['What you need', 1, '$30,000', 1, '#C9BE9F'], ['What is left after pay', 0.9, '$27,000', 2, BRANDY]], rect(40, 238, 520, 56, GOLD, { r: 8 }) + mid(300, 274, 'Save $3,000 first, or start with fewer hours', { size: 24 }), 72),
  'hm-back': svg(212, [day(110, 24, 'MAR', '3', 'first shift'), arrow(196, 86, 404, 86), mid(300, 64, '7 months', S25), day(490, 24, 'OCT', '1', 'paying off?', { color: PINE }), dot(52, 32, 1), dot(432, 32, 2)]),
  // ---------- keep going, fix it, or change course ----------
  'pv-three': sheet('How you compare', [['Sales', 'about even'], ['Margin', '5 points under', 1, 'box'], ['Pay for you', 'too low', 2]]),
  'pv-part': svg(262, [words(30, 46, 'Sales by day', { fill: PINE }), [['Tue', 80], ['Wed', 24], ['Thu', 92], ['Fri', 118], ['Sat', 150]].map(([d, v], i) => rect(56 + i * 106, 220 - v, 64, v, i === 1 ? BRANDY : CLOTH, { r: 4 }) + mid(88 + i * 106, 250, d, S25)), dot(194, 170, 1)]),
  'pv-test': svg(262, [form(32, 20, 536, 'My test', [['Change', 'shut Wed, stay late Friday'], ['For', '8 weeks'], ['It worked if', 'Friday passes $300']], { at: 180 }), dot(27, 98, 1), dot(27, 144, 2), dot(27, 190, 3)]),
  'pv-date': svg(212, [day(110, 24, 'MAR', '6', 'start'), arrow(196, 86, 404, 86), mid(300, 64, '8 weeks', S25), day(490, 24, 'MAY', '1', 'decide', { color: PINE }), dot(52, 32, 1), dot(432, 32, 2)]),
  'pv-pick': svg(254, [[['Keep', 1], ['Fix'], ['Drop']].map(([t, on], i) => rect(24 + i * 188, 20, 176, 60, on ? PINE : '#fff', { r: 30, stroke: PINE, sw: 3 }) + mid(112 + i * 188, 59, t, { fill: on ? '#fff' : PINE })), rect(24, 104, 552, 130, SHEET, { stroke: EDGE }) + words(56, 146, 'Why', { fill: PINE }) + pen(56, 184, 'Friday made $340 a week. Nobody', 27) + pen(56, 218, 'asked about Wednesday.', 27), dot(34, 26, 1), dot(26, 136, 2)]),
  // ---------- what theft costs ----------
  'tc-count': sum([['40', 'system says'], ['37', 'on the shelf'], ['3', 'missing', RED]], ['−', '='], [1, 2, 3]),
  'tc-fix': three([['Camera', 'over that', 'shelf'], ['Move it', 'where you', 'can see it'], ['Lock it', 'for small', 'pricey things']]),
  'tc-again': svg(212, [day(110, 24, 'MAR', '1', '3 missing'), arrow(196, 86, 404, 86), mid(300, 64, 'one fix', S25), day(490, 24, 'APR', '1', '1 missing', { color: PINE }), dot(52, 32, 1), dot(432, 32, 2)]),
  // ---------- paying cash ----------
  'pc-left': sum([['$12,000', 'in the bank'], ['$4,000', 'to buy'], ['$8,000', 'left over', PINE]], ['−', '='], [0, 1, 2]),
  'pc-floor': svg(216, [words(40, 48, 'Rent, pay, bills: $6,000 a month', { size: 25, fill: PINE }), rect(40, 72, 520, 50, '#fff', { r: 6, stroke: EDGE }), rect(40, 72, 223, 50, BRANDY, { r: 6 }) + mid(150, 105, 'don\'t touch', { size: 25, fill: '#fff' }), mid(410, 105, 'yours to use', S25), path('M263,62 V134', 'none', { stroke: INK, sw: 5 }), mid(263, 170, '$6,000', { size: 27 }), dot(190, 162, 1)]),
  'pc-yes': svg(190, [[['Still over the floor? $8,000 left', 1], ['Can it wait a few weeks? Yes', 2]].map(([t, n], i) => card(14, 14 + i * 56, 572, 48, words(56, 33, t, S25)) + dot(40, 38 + i * 56, n) + tick(552, 38 + i * 56)), mid(300, 164, 'Pay cash', { size: 32, fill: PINE })]),
  'pc-below': cols(['Borrow $4,000', 'Get it today', 'Costs $198'], ['Save 3 months', 'Get it in June', 'Costs $0'], false),
  'pc-aside': svg(196, [card(14, 14, 200, 168, mid(100, 66, 'Each sale', S25) + mid(100, 116, '$100', { size: 38 })), arrow(226, 98, 282, 98), card(294, 14, 292, 168, mid(146, 66, 'Next big buy', S25) + mid(146, 116, '$3', { size: 38, fill: PINE }) + mid(146, 154, '$600 after 200 sales', { size: 23, weight: 600 })), dot(28, 30, 1), dot(308, 30, 2)]),
  // ---------- DSCR ----------
  'ds-top': svg(190, [card(14, 24, 190, 128, mid(95, 60, '$9,000', { size: 32 }) + mid(95, 98, 'cash a year', S25)), card(236, 24, 190, 128, mid(95, 60, '$4,982', { size: 32 }) + mid(95, 98, 'loan a year', S25)), card(458, 24, 128, 128, mid(64, 66, '1.8', { size: 42, weight: 800, fill: PINE }) + mid(64, 104, 'DSCR', S25)), mid(220, 98, '÷', { size: 32 }), mid(442, 98, '=', { size: 32 }), dot(28, 30, 1), dot(250, 30, 2), dot(472, 30, 3)]),
  'ds-amount': svg(210, [[['Borrow $20,000', '$415 a month', '1.8', 1, PINE], ['Borrow $30,000', '$623 a month', '1.2', 2, RED]].map(([a, b, c, n, f], i) => card(14, 14 + i * 94, 572, 84, words(58, 36, a, { size: 25 }) + words(58, 68, b, S25) + val(544, 56, c, { size: 40, weight: 800, fill: f })) + dot(42, 56 + i * 94, n))]),
  'ds-term': svg(282, [paper(34, 18, 254, 'Over 5 years', [['A month', '$623'], ['DSCR', '1.2', 1, 'box'], ['Interest', '$7,365']], { size: 27 }), paper(328, 18, 254, 'Over 7 years', [['A month', '$483'], ['DSCR', '1.6', 2, 'box'], ['Interest', '$10,544', 3]], { size: 27 })].concat(rect(0, 0, 0, 0, 'none'))),
  'ds-global': sheet('Store and home together', [['Store cash', '$9,000'], ['Lee\'s pay', '+ $30,000', 1], ['House, food, car', '− $31,000', 2], ['Left for the loan', '$8,000', 0, 'total'], ['Global DSCR', '1.6', 3, 'box']]),
  'ds-aim': svg(190, [rect(40, 70, 173, 44, RED, { r: 6 }) + rect(213, 70, 87, 44, MUSTARD) + rect(300, 70, 260, 44, CLOTH, { r: 6 }), mid(126, 101, 'not enough', { size: 24, fill: '#fff' }), mid(257, 101, 'tight', { size: 24 }), mid(430, 101, 'room to spare', { size: 25, fill: '#fff' }), mid(213, 150, '1.0', { size: 27 }), mid(312, 150, '1.25', { size: 27 }), dot(213, 48, 1), dot(300, 48, 2)]),
  // ---------- the five Cs ----------
  'fc-raise': sheet('What would raise it', [['Pay two bills on time', 'character', 1, 'box'], ['Put in $2,000 of your own', 'capital', 2], ['List your shelves and stock', 'collateral']]),
  'fc-score': svg(216, [form(32, 20, 536, 'About you', [['Credit score', '712'], ['Years open', '3']], { at: 200 }), dot(27, 98, 1), dot(27, 144, 2)]),
  'fc-back': sheet('What could back the loan', [['Books, at what you paid', '$12,000', 1], ['Shelves and cases', '$4,000'], ['Register and computer', '$1,500', 2]]),
  'fc-for': talk([['“$3,000 for calendars. They sell', 'by January and pay it back.”'], 1]),
  // ---------- comparing ways to fund ----------
  'fp-offer': svg(262, [form(32, 20, 536, 'From your real offer', [['You get', '$10,000'], ['Fee', '$1,300'], ['Share of sales', '10% each day']], { at: 230 }), dot(27, 144, 1), dot(27, 190, 2)]),
  'fp-cross': svg(262, [rect(32, 20, 536, 222, SHEET, { stroke: EDGE }), words(62, 62, 'DSCR with each one', { size: 27, fill: PINE }), [['Credit union', '1.6', 1], ['Microloan', '1.5', 1], ['Cash advance', '0.8', 0]].map(([a, b, ok], i) => words(62, 114 + i * 50, a) + val(470, 114 + i * 50, b, ok ? {} : { fill: RED }) + (ok ? tick(530, 105 + i * 50) : cross(530, 105 + i * 50))), path('M58,205 H480', 'none', { stroke: RED, sw: 5 }), dot(32, 205, 1)]),
  'fp-call': talk([['“I run a small bookstore. I\'d like', 'to borrow $10,000 for stock.', 'What would you need from me?”'], 1]),
  'fp-fund': talk([['“Do you have a revolving loan', 'fund for small stores?”'], 1]),
  // ---------- Shopify Capital ----------
  'sh-rate': bars('A $1,300 fee on $10,000', [['Paid back in 7 months', 1, '38% a year', 1, BRANDY], ['Paid back in 18 months', 0.42, '16% a year', 2]]),
  'sh-earn': cols(['Maybe', 'Holiday books', 'you sell out of', 'every year'], ['No', 'Rent in a slow', 'month', 'Paying off a loss']),
  'sh-price': bars('$10,000, paid back in 7 months', [['Shopify Capital', 1, '$1,300', 1, BRANDY], ['Credit union at 9.25%', 0.24, '$310', 2]]),
  'sh-once': svg(230, [card(14, 14, 280, 202, words(66, 44, 'Once', { size: 25, fill: PINE }) + mid(140, 100, 'Loan', S25) + arrow(140, 112, 140, 146) + mid(140, 180, 'Paid. Done.', S25)), card(306, 14, 280, 202, words(66, 44, 'Treadmill', { size: 25, fill: RED }) + mid(80, 110, 'Loan', S25) + mid(200, 110, 'Pay', S25) + arrow(116, 100, 164, 100, RED) + path('M200,124 q0,54 -60,54 q-60,0 -60,-34', 'none', { stroke: RED, sw: 7 }) + arrow(80, 150, 80, 126, RED)), tick(262, 48), cross(554, 48), dot(48, 48, 1), dot(340, 48, 2)]),
  'sh-tell': talk([['“I still owe $4,000 to Shopify', 'Capital. They have a lien.', 'Should I pay it off first?”'], 1]),
  // ---------- cash advances ----------
  'mc-offer': sheet('The offer, in writing', [['You receive', '$20,000', 1], ['You repay', '$27,000', 2], ['They take', 'about $160 a workday', 3]]),
  'mc-rate': bars('$20,000 for 8 months', [['This cash advance', 1, 'about 90%', 1, RED], ['A credit union loan', 0.1, 'about 9%', 2]]),
  'mc-words': contract('Search for these words', [['You sign a', 'confession of judgment', '', 1], ['and a', 'personal guarantee.', '', 2], ['There is no', 'reconciliation.', '', 3]]),
  'mc-second': svg(222, [card(14, 14, 280, 194, mid(140, 74, 'A second advance', S25) + mid(140, 106, 'to pay the first', S25) + mid(140, 156, 'Never', { size: 32, fill: RED })), card(306, 14, 280, 194, mid(140, 74, 'Call the SBDC', S25) + mid(140, 106, 'It is free', S25) + mid(140, 156, 'Do this', { size: 32, fill: PINE })), cross(268, 40), tick(560, 40), dot(40, 40, 1), dot(332, 40, 2)]),
  'mc-diff': cols(['Shopify Capital', 'A loan', 'One set fee'], ['Cash advance', 'Buys your future', 'sales, costs more'], false),
  // ---------- personal guarantees ----------
  'pg-ask': talk([['“Please send the guarantee with', 'the loan papers. I want to', 'read it before the closing.”'], 1]),
  'pg-words': svg(292, [rect(32, 18, 536, 108, SHEET, { stroke: EDGE }) + words(62, 62, 'I guarantee', S25) + rect(208, 34, 192, 40, GOLD, { r: 5, stroke: BRANDY, sw: 3 }) + words(218, 62, 'all obligations', { size: 25, weight: 800 }) + words(62, 104, 'of the store, now and later.', S25), arrow(300, 134, 300, 168), rect(32, 176, 536, 98, SHEET, { stroke: EDGE }) + words(62, 216, 'I guarantee this loan only,', S25) + words(62, 254, 'up to $25,000.', { size: 25, weight: 800 }), dot(32, 56, 1), dot(32, 210, 2)]),
  'pg-spouse': talk([['“Does Lee have to sign? Why?', 'I think I qualify on my own.”'], 1]),
  'pg-lose': sheet('What could I lose?', [['Part of the house', '$40,000', 1], ['Savings', '$6,000', 2], ['Retirement account', 'ask a lawyer', 3]]),
  'pg-step': svg(252, [[['Year 1', 150, '100%'], ['Year 2', 112, '75%'], ['Year 3', 75, '50%'], ['Year 4', 38, '25%']].map(([t, v, p], i) => rect(50 + i * 134, 200 - v, 100, v, CLOTH, { r: 4 }) + mid(100 + i * 134, 190 - v, p, { size: 27 }) + mid(100 + i * 134, 236, t, S25)), dot(50, 60, 1), dot(452, 172, 2)]),
  'pg-help': cols(['A lawyer', 'Loan over $25,000', 'Your house is in it'], ['The SBDC, free', 'Can I afford it?', 'Is it a fair rate?'], false),
  // ---------- the loan meeting ----------
  'lm-check': checks('What you have so far', [['Last 2 bank statements', 1, 1], ['3 years of tax returns', 1], ['A list of what you owe', 0, 2], ['Your lease', 0]]),
  'lm-ask': svg(262, [form(32, 20, 536, 'The ask', [['How much', '$15,000'], ['For', 'shelves and books'], ['Payback', 'kids section, $450 a month']], { at: 190 }), dot(27, 98, 1), dot(27, 144, 2), dot(27, 190, 3)]),
  'lm-worth': sum([['$90,000', 'you own'], ['$65,000', 'you owe'], ['$25,000', 'net worth', PINE]], ['−', '='], [1, 2, 3]),
  'lm-pack': svg(212, [rect(40, 34, 190, 156, '#EFE7D0', { stroke: EDGE }) + rect(28, 22, 190, 156, SHEET, { stroke: EDGE }) + mid(123, 90, 'Lender', { fill: PINE }) + mid(123, 124, 'package', { fill: PINE }), mid(268, 114, '+', { size: 40 }), rect(316, 34, 190, 156, '#EFE7D0', { stroke: EDGE }) + rect(304, 22, 190, 156, SHEET, { stroke: EDGE }) + mid(399, 90, 'Tax', { fill: PINE }) + mid(399, 124, 'returns', { fill: PINE }), dot(32, 30, 1), dot(308, 30, 2)]),
  'lm-say': talk([['“I\'d like $15,000 for a kids', 'section. It should bring in', '$450 a month. The payment', 'is $311.”'], 1], [['Then stop, and let them ask.'], 2]),
  'lm-six': svg(308, [rect(32, 20, 536, 268, SHEET, { stroke: EDGE }), ['What DSCR do you look for?', 'What do you need as backing?', 'Do I sign a guarantee?', 'What are all the fees?', 'How long until a yes?'].map((s, i) => words(66, 68 + i * 48, s, S25) + dot(32, 59 + i * 48, i + 1))]),
  // ---------- business credit ----------
  'bc-same': sheet('Your name on each one', [['Bank', 'Juniper Books LLC'], ['State', 'Juniper Books LLC'], ['Shopify', 'Juniper Books LLC', 1], ['One vendor', 'Junipers Bookshop', 2, 'no']]),
  'bc-due': sheet('Bills and accounts', [['Harbor &amp; Pine Books', 'March 12', 1], ['Light bill', 'March 18'], ['Card', 'March 25']]),
  'bc-early': svg(272, [day(110, 24, 'MAR', '26', 'you pay', { color: PINE }), arrow(404, 86, 196, 86), mid(300, 64, '4 days early', S25), day(490, 24, 'MAR', '30', 'it is due'), dot(52, 32, 1), dot(432, 32, 2), mid(300, 246, 'Ask: “Do you report to D&amp;B?”', { size: 25, fill: PINE })]),
  'bc-check': sheet('Your store\'s file', [['Name', 'Juniper Books LLC'], ['Address', '214 Main Street'], ['Paid late', '1 (was on time)', 1, 'no']]),
};
