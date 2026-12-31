// Talking with customers, staff, vendors and applicants (cues-data.js, team lessons, meetings-data.js). Every name, number and date is made up.
import { BRANDY, CLOTH, EDGE, FLOOR, INK, MUSTARD, PINE, SHEET, arrow, card, cross, day, dot, face, form, mid, path, pen, rect, say, sheet, svg, talk, tick, top, val, words } from './parts.mjs';

const WINE = '#7C3B32', RED = '#B3261E', S25 = { size: 25, weight: 600 };
// Two lists side by side. marks: true puts a tick and a cross on them.
const cols = (a, b, marks = true, h = 92 + (Math.max(a.length, b.length) - 1) * 46) => svg(h + 14, [[a, b].map((c, i) => card(14 + i * 292, 14, 280, h - 14, words(66, 44, c[0], { size: 25, fill: marks && i ? RED : PINE }) + c.slice(1).map((s, k) => words(24, 98 + k * 46, s, S25)).join(''))), marks ? tick(262, 48) + cross(554, 48) : '', dot(48, 48, 1), dot(340, 48, 2)]);
const says = (o, rows, n = 1, more = '', h = 230) => svg(h, [face(104, 92, o), say(196, 40, 384, rows, n, { tail: 24 }), more]);
const letter = (rows, dots, h = 40 + rows.length * 40) => svg(h + 40, [rect(32, 20, 536, h, SHEET, { stroke: EDGE }), rows.map((r, i) => pen(62, 66 + i * 40, r, 27)), dots.map(([i, n]) => dot(32, 57 + i * 40, n))]);
const step = (y, a, b, n) => card(14, y, 572, 84, words(66, 52, a, { fill: PINE }) + val(548, 52, b, S25)) + dot(46, y + 42, n);

export const PICS = {
  // ---------- warm and capable ----------
  'wc-hello': says({ mood: 1, brows: 1 }, ['“Hi! Come on in.”'], 1, words(222, 164, 'Eyes on them, a real smile', S25) + dot(196, 155, 2)),
  'wc-stakes': cols(['Quick', 'A $4 card', 'A pen', 'One paperback'], ['Big', 'A gift for her dad', 'A $90 set', 'An order by Friday'], false),
  'wc-low': says({ mood: 1, brows: 1 }, ['“Oh, that one made', 'me laugh. Enjoy it!”']),
  'wc-high': says({ mood: 1 }, ['“This is the hardcover.', 'It gets here Thursday.”'], 1, words(222, 196, 'Slow down. Give one fact.', S25) + dot(196, 187, 2), 240),
  'wc-find': talk([['“Let me check with the', 'publisher. Two minutes.”'], 1]),
  'wc-close': talk([['“Thank you, Pat! I\'ll text', 'you the day it lands.”'], 1]),
  // ---------- how you sound ----------
  'vo-smile': svg(290, [card(14, 14, 280, 262, face(140, 104, { r: 50, mood: 0 }) + mid(140, 240, 'sounds tired', S25)), card(306, 14, 280, 262, face(140, 104, { r: 50, mood: 1, brows: 1 }) + mid(140, 240, 'sounds glad', S25)), cross(262, 48), tick(554, 48), dot(48, 48, 1), dot(340, 48, 2)]),
  'vo-hello': talk([['“Thanks for calling Juniper', 'Books, this is Sam.”'], 1]),
  'vo-low': svg(250, [card(14, 14, 280, 222, mid(140, 176, '“It\'s in stock.”', S25) + mid(140, 208, 'sure', { size: 25, fill: PINE })), card(306, 14, 280, 222, mid(140, 176, '“It\'s in stock?”', S25) + mid(140, 208, 'not sure', { size: 25, fill: RED })), path('M54,84 H160', 'none', { stroke: PINE, sw: 7 }), arrow(160, 84, 236, 140, PINE), path('M346,140 H452', 'none', { stroke: RED, sw: 7 }), arrow(452, 140, 528, 84, RED), tick(262, 48), cross(554, 48), dot(48, 48, 1), dot(340, 48, 2)]),
  'vo-warm': cols(['Say', '“Sure, let\'s look.”', '“Good question.”', '“Here it is again.”'], ['Don\'t say', '“Like I said...”', '“You have to...”', '(a big sigh)']),
  'vo-call': cols(['Call', 'The order is late', 'We made a mix-up', 'It\'s a big order'], ['Text', 'It\'s here', 'Our hours today', 'The details, after'], false),
  'vo-end': talk([['“I\'ll call you Thursday', 'when it lands, Pat.”'], 1]),
  // ---------- staff meetings ----------
  'sm-pick': cols(['Meet', 'Orders sit too long', 'Sunday closers'], ['Shift note', 'New bags are here', 'Alex is off Friday'], false),
  'sm-ask': svg(262, [form(32, 20, 536, 'Thursday, 9:40, 15 minutes', [['1', 'How do we stop special orders'], ['', 'sitting on the shelf?'], ['2', 'Who can close on Sundays?']], { at: 64 }), dot(27, 98, 1)]),
  'sm-short': svg(176, [rect(40, 70, 520, 20, '#D8CFB6', { r: 8 }), rect(150, 62, 200, 36, CLOTH, { r: 6 }), mid(250, 88, '15 minutes', { size: 25, fill: '#fff' }), mid(150, 46, '9:40', { size: 25 }), mid(350, 46, '9:55', { size: 25 }), mid(500, 46, '10:00', { size: 25 }), words(160, 138, 'standing up', S25), val(560, 138, 'open', S25), dot(130, 82, 1), dot(500, 80, 2)]),
  'sm-first': svg(270, [rect(30, 18, 540, 234, FLOOR, { stroke: PINE, sw: 8 }), top(150, 90, 130, WINE), top(150, 190, 60, MUSTARD), top(356, 70, 190, CLOTH), top(440, 140, 270), words(180, 84, 'newest', S25), words(178, 222, 'quietest', S25), words(396, 68, 'regular', S25), words(470, 180, 'boss', S25), dot(100, 90, 1), dot(100, 190, 2), dot(312, 70, 3), dot(490, 136, 4)]),
  'sm-steer': talk([['“Nobody ever puts', 'the tape back!”'], 1], [['“OK, what\'s one thing', 'we could try?”'], 2]),
  'sm-read': svg(252, [rect(32, 20, 536, 212, SHEET, { stroke: EDGE }), words(58, 62, 'What we decided', { size: 29, fill: PINE }), pen(58, 112, 'Hook for the tape gun', 27), val(400, 112, 'Sam', S25), val(540, 112, 'Mar 6', S25), pen(58, 156, 'Text every pickup', 27), val(400, 156, 'Alex', S25), val(540, 156, 'daily', S25), pen(58, 200, 'Try Sunday closers', 27), val(400, 200, 'Dana', S25), val(540, 200, 'Mar 15', S25), dot(30, 103, 1), dot(382, 62, 2), dot(512, 62, 3)]),
  // ---------- meeting a vendor ----------
  'vm-three': sheet('My three numbers', [['What I want', '50% off', 1], ['What I\'d take', '46% off', 2], ['I walk away under', '42% off', 3, 'no']]),
  'vm-warm': talk([['“Thanks for driving up.', 'How has your fall been?”'], 1]),
  'vm-first': talk([['“We need 50%', 'to carry this line.”'], 1]),
  'vm-listen': svg(262, [form(32, 20, 536, 'What they care about', [['Minimum', 'leaned in: wants $300'], ['Timing', 'wants it before May'], ['Display', 'didn\'t seem to mind']], { at: 160 }), dot(27, 98, 1), dot(27, 144, 2), dot(27, 190, 3)]),
  'vm-trade': svg(238, [card(14, 14, 250, 118, mid(125, 48, 'You give', { size: 25, fill: BRANDY }) + mid(125, 90, 'a $400 first order', S25)), card(336, 14, 250, 118, mid(125, 48, 'You get', { size: 25, fill: PINE }) + mid(125, 90, '50% off', S25)), arrow(274, 56, 326, 56), arrow(326, 94, 274, 94), dot(24, 28, 1), dot(346, 28, 2), mid(300, 190, '“We can do more if you can.”', { size: 27 })]),
  'vm-email': letter(['Hi Robin, thank you for today.', 'We agreed on 50% off, a $400', 'first order, and shipping by', 'April 20. Did I get that right?'], [[1, 1], [3, 2]]),
  // ---------- interviews ----------
  'iv-five': sheet('Ask about the real job', [['The book they ordered is wrong', '', 1], ['Three people wait, phone rings', '', 2], ['The drawer is $10 short', '', 3]]),
  'iv-answers': svg(286, [step(14, 'Great', 'Says sorry, fixes it, calls back', 1), step(106, 'OK', 'Says sorry, asks a lead', 2), step(198, 'Poor', '“They should have checked”', 3)]),
  'iv-same': svg(256, [rect(32, 20, 536, 214, SHEET, { stroke: EDGE }), ['Ann', 'Ben', 'Cal'].map((n, i) => mid(300 + i * 100, 62, n, S25)), ['Question 1', 'Question 2', 'Question 3'].map((q, r) => words(62, 112 + r * 48, q, S25) + [0, 1, 2].map(c => tick(300 + c * 100, 103 + r * 48)).join('')), dot(34, 103, 1), dot(244, 54, 2)]),
  'iv-score': svg(264, [rect(32, 20, 536, 224, SHEET, { stroke: EDGE }), words(62, 62, 'Ann, right after', { size: 29, fill: PINE }), [['Wrong book', 5], ['Phone rings', 3], ['Drawer short', 4]].map(([q, s], r) => words(62, 116 + r * 48, q, S25) + [1, 2, 3, 4, 5].map(k => mid(300 + k * 48, 116 + r * 48, k, { size: 27, weight: k === s ? 700 : 500, fill: k === s ? '#fff' : INK })).join('')).join('').replace(/^/, [5, 3, 4].map((s, r) => rect(279 + s * 48, 89 + r * 48, 42, 38, BRANDY, { r: 8 })).join('')), dot(576 - 20, 60, 1)]),
  'iv-check': svg(256, [say(26, 20, 548, ['“Would you hire', 'Ann again?”'], 1), rect(32, 148, 536, 88, SHEET, { stroke: EDGE }) + words(66, 186, 'Trial shift', { fill: PINE }) + pen(66, 222, 'Saturday, 10 to 2, paid', 27), dot(32, 178, 2)]),
  // ---------- one voice ----------
  'ob-rules': svg(262, [form(32, 20, 536, 'House rules', [['Breaks', '30 minutes, tell someone'], ['Phones', 'in the back, not the counter'], ['Discounts', 'over $5, ask a lead']], { at: 164 }), dot(27, 98, 1), dot(27, 144, 2), dot(27, 190, 3)]),
  'ob-areas': cols(['Dana decides', 'Buying and prices', 'Hours and pay'], ['Lee decides', 'Events', 'The building'], false),
  'ob-wait': talk([['“Let me check and get', 'back to you today.”'], 1]),
  'ob-list': svg(262, [rect(32, 20, 536, 222, SHEET, { stroke: EDGE }), words(62, 62, 'Sam, March', { size: 29, fill: PINE }), [['On time', '19 of 20'], ['Tasks done', '46 of 48'], ['Mistakes fixed', '3 of 3']].map(([a, b], i) => words(62, 114 + i * 50, a) + val(540, 114 + i * 50, b)), dot(32, 105, 1)]),
  'ob-cross': svg(296, [rect(32, 20, 536, 256, SHEET, { stroke: EDGE }), ['Sam', 'Alex', 'Pat'].map((n, i) => mid(320 + i * 90, 60, n, S25)), [['Close up', [1, 1, 0]], ['Order books', [1, 0, 1]], ['Online orders', [0, 0, 1]], ['Receiving', [1, 1, 1]]].map(([j, w], r) => words(62, 112 + r * 48, j, S25) + w.map((on, c) => (on ? tick(320 + c * 90, 103 + r * 48) : rect(312 + c * 90, 101 + r * 48, 16, 5, EDGE))).join('')), dot(32, 199, 1)]),
  'ob-humor': cols(['Fine', '“That box won.”', '“My typing again.”'], ['Not fine', '“Hey, slowpoke.”', 'Jokes in a hard talk']),
  'ob-help': svg(216, [step(14, 'Hours', 'later start for a month', 1), step(108, 'If not', 'a reference, a warm goodbye', 2)]),
  // ---------- when someone tells you ----------
  'di-thanks': says({ mood: 1, look: 1 }, ['“Thank you for', 'telling me.”']),
  'di-ask': cols(['Ask', '“What would', 'help you do', 'the job well?”'], ['Don\'t ask', '“What is it?”', '“Is it bad?”', '“Do you take pills?”']),
  'di-talk': talk([['Them: “Could I have', 'the list on paper?”'], 1], [['You: “Yes. Let\'s try it', 'this week.”'], 2]),
  'di-note': svg(256, [letterBox(['Pat needs written', 'steps for new tasks.'], 14, 'Enough'), letterBox(['The name of it, the', 'pills, the history'], 306, 'Too much'), tick(262, 48), cross(554, 48), dot(48, 48, 1), dot(340, 48, 2)]),
  'di-file': svg(236, [folder(40, 'Work papers', 'schedule, pay', CLOTH), folder(316, 'Private', 'the doctor\'s note', BRANDY), dot(44, 40, 1), dot(320, 40, 2)]),
  'di-tell': cols(['Say', '“Pat starts with', 'the written list.”'], ['Never say', 'Why', 'What Pat told you']),
  'di-back': svg(222, [day(92, 20, 'MAR', '4', 'start'), day(508, 20, 'MAR', '18', 'ask'), arrow(170, 82, 424, 82), mid(300, 60, 'two weeks', S25), mid(300, 128, '“Is it working?”', { size: 25, fill: PINE }), dot(38, 28, 1), dot(446, 28, 2)]),
  'di-free': svg(196, [card(14, 14, 280, 168, mid(140, 62, 'askjan.org', { fill: PINE }) + mid(140, 106, 'free advice', S25) + mid(140, 138, 'for any store', S25)), card(306, 14, 280, 168, mid(140, 62, 'A lawyer', { fill: PINE }) + mid(140, 106, 'the owner calls', S25) + mid(140, 138, 'if still not sure', S25)), dot(30, 30, 1), dot(322, 30, 2)]),
  // ---------- turning applicants down ----------
  'td-when': talk([['“I\'ll call everyone by', 'Friday, yes or no.”'], 1]),
  'td-days': svg(296, [day(92, 20, 'MAR', '4', 'you decide'), day(508, 20, 'MAR', '6', 'they know'), arrow(170, 82, 424, 82), mid(300, 60, '2 days', S25), dot(38, 28, 1), dot(446, 28, 2), rect(32, 206, 260, 70, '#fff', { r: 12 }) + mid(162, 250, 'Interviewed: call', S25), rect(308, 206, 260, 70, '#fff', { r: 12 }) + mid(438, 250, 'The rest: a note', S25)]),
  'td-reason': talk([['“Thank you, Ann. We needed', 'someone for weekday mornings.”'], 1]),
  'td-never': cols(['Fine', '“We picked', 'someone else.”'], ['Never', '“Ben was better.”', 'A post about it']),
  'td-close': talk([['“You were close. May I call', 'you if a spot opens?”'], 1]),
  'td-back': talk([['“We\'d love to keep', 'seeing you in the store.”'], 1]),
  // ---------- team voice ----------
  'tv-answer': sheet('Printer jams', [['Answer', 'Yes', 1], ['Why', 'three people said so', 2], ['When', 'new roller by Friday']]),
  // ---------- one new skill at a time ----------
  'sk-four': svg(150, [['Show me', 'Help me', 'I can', 'I can'].map((a, i) => rect(14 + i * 146, 20, 134, 110, i < 1 ? CLOTH : '#fff', { r: 12, stroke: CLOTH, sw: 3 }) + mid(81 + i * 146, 72, a, { size: 25, fill: i < 1 ? '#fff' : INK }) + (i > 1 ? mid(81 + i * 146, 104, ['', '', 'do it', 'teach it'][i], { size: 25 }) : '')), dot(24, 28, 1), dot(170, 28, 2)]),
  'sk-watch': svg(270, [rect(30, 18, 540, 234, FLOOR, { stroke: PINE, sw: 8 }), rect(200, 110, 210, 40, '#7A5530', { r: 4 }), rect(270, 114, 60, 30, INK, { r: 4 }), top(300, 184, 0), top(400, 200, 320, WINE), words(200, 228, 'you', S25), words(440, 208, 'lead', S25), top(300, 70, 180, CLOTH), words(346, 78, 'customer', S25), dot(256, 184, 1), dot(420, 238, 2)]),
  'sk-sign': talk([['“That\'s three times on my own.', 'Will you sign me off?”'], 1]),
  // ---------- taking notes ----------
  'nt-kind': cols(['Notes are fine', 'A staff meeting', 'A vendor visit'], ['Write by hand', 'A lawyer call', 'A staff problem'], false),
  'nt-say': talk([['“My phone will write notes', 'of this talk. Is that OK?”'], 1]),
  'nt-yes': svg(216, [[['Alex', 1], ['Sam', 1], ['Robin, on the phone', 0]].map(([n, y], i) => words(80, 58 + i * 50, n) + (y ? tick(540, 49 + i * 50) : cross(540, 49 + i * 50)) + val(500, 58 + i * 50, y ? 'yes' : 'no', S25)), dot(40, 149, 1), mid(300, 200, 'One no: write by hand', { size: 25, fill: BRANDY })]),
  'nt-pause': svg(200, [rect(40, 30, 130, 130, BRANDY, { r: 65 }) + rect(82, 66, 16, 58, '#fff', { r: 3 }) + rect(112, 66, 16, 58, '#fff', { r: 3 }), say(210, 40, 366, ['“Let\'s pause the', 'notes for this part.”'], 2, { tail: 24 }), dot(52, 44, 1)]),
  'nt-fix': svg(212, [rect(32, 20, 536, 172, SHEET, { stroke: EDGE }), words(62, 62, 'Notes, March 4', { fill: PINE }), words(62, 112, 'Sam will order 50 bags', S25), path('M238,103 h33', 'none', { stroke: RED, sw: 5 }), pen(270, 84, '500', 30), words(62, 160, 'Alex closes Sunday', S25), tick(536, 151), dot(340, 74, 1)]),
  'nt-short': svg(252, [rect(32, 20, 536, 212, SHEET, { stroke: EDGE }), words(58, 62, 'Keep this much', { size: 29, fill: PINE }), pen(58, 112, 'Order 500 bags', 27), val(400, 112, 'Sam', S25), val(540, 112, 'Mar 6', S25), pen(58, 156, 'Close on Sunday', 27), val(400, 156, 'Alex', S25), val(540, 156, 'Mar 8', S25), pen(58, 200, 'Call Robin back', 27), val(400, 200, 'Dana', S25), val(540, 200, 'Mar 9', S25), dot(30, 103, 1), dot(382, 62, 2), dot(512, 62, 3)]),
};
function letterBox(rows, x, title) { return card(x, 14, 280, 228, words(66, 44, title, { size: 25, fill: x > 100 ? RED : PINE }) + rect(20, 70, 240, 138, SHEET, { stroke: EDGE }) + rows.map((r, i) => pen(32, 118 + i * 38, r, 24)).join('')); }
function folder(x, a, b, c) { return path(`M${x},40 q0,-10 10,-10 h70 l18,20 h136 q10,0 10,10 v136 q0,10 -10,10 h-224 q-10,0 -10,-10 Z`, c) + mid(x + 122, 116, a, { size: 27, fill: '#fff' }) + mid(x + 122, 156, b, { ...S25, fill: '#fff' }); }
