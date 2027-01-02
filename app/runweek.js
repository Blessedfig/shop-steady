// Run the store in a week (Christian, Dec 10 2026): "If it can be ran by anyone coming in, we succeed."
// Someone with no retail experience learns the store one area a day, passes a check each day, practises the
// awkward moments in practice rooms, and on day 7 runs the day alone with the owner on call. A scorecard grades it.
//   #/runweek[/plan id]  the challenge: today's check, "I had to ask the owner", pass checks, solo day, scorecard
//   #/room/closing       "Closing Time": an escape-room style practice room on made-up numbers (nothing real changes)
//   #/room/whatifs       five things go wrong: what do you do?
//   #/weekcard/<id>      the results card to share (name only with their OK), and a picture of it
//   #/weekcert/<id>      the certificate, once the solo day passes
// The days and their jobs are a First days track (SSRamp.TRACKS.week), so "Do this next" and the plan page work as
// for any new hire. Everything this adds lives on that plan in the shared 'ramp' area (p.wk), so no new tables.
// Evidence (council check Dec 10, ai-council/run-2026-12-10-store-week): guided practice with a sign-off beats
// discovery for beginners; points and leaderboards do little, so the score is checks passed and owner calls
// avoided, never a ranking against other people. No timers on real work: the clock only runs in practice rooms.
(function () {
  const A = window.SSApp, R = window.SSRamp;
  if (!A || !R) return;
  const { h, head, toast, isoDay, money } = A;
  const S = () => A.state();
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager && (A.demo || !A.myRole || A.RANK[A.myRole] >= A.RANK.manager);
  const first = s => String(s || '').toLowerCase().split(/[ @]/)[0];
  const r2 = n => Math.round(n * 100) / 100;

  // ---------- what the app can see ----------
  // Training and the till save the full name ("Kayla Berg"); a plan may say "Kayla". Match on the first name too.
  const byName = (o, who) => !!o && (!!o[who] || Object.keys(o).some(k => o[k] && A.samePerson(k, who)));
  const trained = id => c => byName((((S().training || {}).done || {})[id]), c.who);
  const cashOk = c => byName(((S().till || {}).trained), c.who);
  // A whole list ticked on one day (same rule as ramp.js).
  const checklist = part => () => {
    const ch = (S().shifts || {}).checks || {}, site = S().site;
    const n = window.SSShifts && SSShifts.lists ? (SSShifts.lists()[part] || []).filter(t => !SSShifts.stepOff(t)).length : 0;
    return Object.keys(ch).some(k => k.startsWith(site + ':') && Object.keys(ch[k] || {}).filter(x => x.startsWith(part)).length >= Math.max(1, n));
  };
  // A drawer counted in and out by this person (it used to tick when the screen was only opened).
  const drawerDone = c => {
    const t = (S().till && S().till.sites && S().till.sites[S().site]) || {};
    return (t.sessions || []).some(x => x.closeAt && A.samePerson(x.who, c.plan.who));
  };
  // Round 25 (zv133, council r44): "Take an order" ticked when the screen was opened, with the order still unfinished.
  // Now it ticks once this person saved a customer order (from the order form or the Today box, with a date or deposit).
  const okc = c => /@/.test(c || '') || String(c || '').replace(/\D/g, '').length >= 7;
  const orderSaved = c => ((S().wants || {}).list || []).some(x => x.site === S().site && A.samePerson(x.by, c.who) && x.status !== 'declined' && x.status !== 'removed' && !x.hold && (x.via === 'order request' || +x.paid > 0 || !!x.needBy || (x.text && x.name && okc(x.contact))));
  // Round 41 (6 bots, council r86): a counter request with the title, name and a real phone or email is taking an order too.
  // Round 47 (zv222, zv219; council r99): the tick said nothing about what ticked it, so a quick request read as a full
  // order, and a tick that went away gave no reason. The job now says which request ticked it, how many full orders
  // (needed-by date and deposit) count toward the Day 4 check, and why it is not ticked.
  const mineW = c => ((S().wants || {}).list || []).filter(x => x.site === S().site && A.samePerson(x.by, c.who) && x.status !== 'declined' && x.status !== 'removed' && !x.hold);
  const isOrd = x => x.via === 'order request' || +x.paid > 0 || !!x.needBy || (x.text && x.name && okc(x.contact));
  // Round 51 (zv235, zv238; council r107): the line named the first request that ticked (not the full one) and always said
  // the date and deposit were missing. It now names a full order first, says what the named request has, and only what's missing.
  const orderSay = c => { const L = mineW(c), hit = L.find(x => x.needBy && +x.paid > 0) || L.find(isOrd), full = L.filter(x => x.needBy && +x.paid > 0).length, nm = x => String(x.text || '').slice(0, 40) + (x.name ? ' · ' + x.name : '');
    const fullLine = ' Full orders for the Day 4 check (needed-by date and deposit): ' + Math.min(full, 3) + ' of 3.';
    if (hit) { const has = [hit.needBy && 'needed by ' + (A.fmtDate ? A.fmtDate(hit.needBy) : hit.needBy), +hit.paid > 0 && 'the $' + (+hit.paid).toFixed(2) + ' deposit'].filter(Boolean), miss = [!hit.needBy && 'a needed-by date (No rush does not count)', !(+hit.paid > 0) && 'a deposit'].filter(Boolean);
      return 'Ticked by your saved request: ' + nm(hit) + '.' + (has.length ? ' It has ' + has.join(' and ') + '.' : '') + (miss.length ? ' For the Day 4 check, add ' + miss.join(' and ') + ': "Fix name, phone or title" on Customer pickup, or Fix on Saved by you today.' : '') + fullLine; }
    const near = L.find(x => x.text);
    return near ? 'Not ticked yet: your request ' + nm(near) + ' has no ' + (!near.name && !okc(near.contact) ? 'customer name or phone' : !near.name ? 'customer name' : 'phone') + ' now. Add it on Customer pickup.' : ''; };
  const roomDone = id => c => { const r = ((c.plan.wk || {}).rooms || {})[id]; return !!(r && r.at); };
  const T = (id, t, why, href, min, o) => Object.assign({ id, t, why, href, min }, o || {});

  // ---------- the 7 days ----------
  // pass: the check a manager (or the app) signs off. count: the numbers asked for when it is marked.
  // skills: the "What I can do" tasks to sign off at "I can do it" once the day passes.
  // say: one mentor line that sets up the day's job (purpose rule: it points at the task, nothing else).
  const DR = () => A.drawerOn(); // a store that doesn't count a drawer isn't graded on one
  const numbersTask = () => { const t = T('wnum', 'Read today\'s numbers', '', '#/till', 5, SHOP), why = 'Today\'s cash sales are on Cash drawer: count out first (it fills them in from the register). Last week\'s same day: ask a manager (they see it on Today). No manager around? Leave that box empty. Then tap "Pass on today\'s numbers" under the count-out: the owner and the next shift see them on Today, and this job ticks itself.';
    return Object.defineProperties(t, {
      why: { get: () => DR() ? why : 'Ask a manager for today\'s sales (they see them on Today), and last week\'s same day. Then say it in one sentence, or put it in the note for the next shift.', enumerable: true, configurable: true },
      href: { get: () => DR() ? '#/till' : '#/handoff', enumerable: true, configurable: true } }); };
  // Jan 1 2027 (k08: a cleaner's first day read "Counter and cash"): work done at the customer's place has its own seven
  // days. Each one below carries an away:{...} with its words, and its jobs say not / only (ramp.js drops what doesn't fit).
  const AWAY = { only: ['nocounter'] }, SHOP = { not: ['nocounter'] };
  // k08: opening the screen said "Day 3 done" before anything was typed; now it ticks once this person saved one
  const outSaved = c => (Array.isArray(S().requests) ? S().requests : []).some(x => x.site === S().site && x.by && A.samePerson(x.by, c.who) && String(x.at || '').slice(0, 10) >= c.plan.start);
  const DAYS = [
    { t: 'Counter and cash', away: { t: 'Your first job', say: ['june', 'Watch one job from start to finish. Then do the next one with someone beside you. Ask why, every time.'], pass: 'Did one full job with no help, and the walk-through at the end found nothing missed.', count: 'Jobs done alone', skills: ['job'] }, say: ['june', 'Every sale is a few taps. Do five with me beside you, then five on your own. Count the drawer the same way every time and it can never be blamed on you.'],
      get pass() { return !DR() ? 'Rang 5 sales with no help, with the right change every time.' : 'Rang 5 sales with no help, and counted a drawer out within the store\'s limit, or (up to 4 times the limit) wrote down honestly why it was off (shown on Cash drawer).'; }, count: 'Sales rung alone', get skills() { return DR() ? ['drawer'] : null; },
      tasks: [
        T('wjob0', 'Do one job with someone beside you', 'Then one on your own, with the walk-through together at the end.', '#/turnover', 60, { ...AWAY, only: ['cleaning'] }),
        T('wjob1', 'Do one job with someone beside you', 'Then one on your own, with the walk-through together at the end.', '', 60, { ...AWAY, not: ['cleaning'] }),
        T('wfd', 'Front desk basics', 'The everyday counter jobs, in 5 minutes.', '#/course/frontdesk', 5, { auto: trained('frontdesk') }),
        T('wpos', 'The register', 'Ringing up cash and card sales on the register.', '#/course/pos', 3, { auto: trained('pos') }),
        T('wcash', 'Cash training', 'Pass it and the cash drawer opens for you.', '#/cashtrain', 5, { auto: cashOk }),
        T('wroom0', 'Practice room: First sale', 'Ring up, make change and count it back, on made-up numbers.', '#/room/sale', 10, { ...SHOP, auto: roomDone('sale') }),
        T('wtill', 'Count a drawer in and out', 'With someone watching the first time.', '#/till', 10, { ...SHOP, auto: drawerDone }),
        T('wsell', 'Ring 5 sales with someone beside you', 'Then 5 alone. Not sure? Ask the person beside you: say it, or type or write it. That\'s how it sticks.', '', 30, SHOP),
      ] },
    { t: 'Opening and closing', away: { t: 'Start and finish the day', say: ['roscoe', 'The day is won in the driveway. Load the car from the list, not from memory.'], pass: 'Started and finished the day with the checklist: car loaded, every address checked in and out, keys back where they belong.', skills: ['job'] }, say: ['roscoe', 'Close in this order: money, doors, alarm. Do it backwards once and you\'ll find out why the hard way. Don\'t.'],
      pass: 'Opened and closed with the checklist, in order: money, then doors, then alarm.', skills: ['opening', 'closing'],
      tasks: [
        T('woc', 'Opening and closing', 'The order matters at close.', '#/course/openclose', 3, { auto: trained('openclose') }),
        T('wopen0', 'Start the day with someone', 'Tap each step on the checklist as you go.', '#/checklists', 15, { ...AWAY, auto: checklist('open') }),
        T('wclose0', 'Finish the day with the checklist', 'Someone watches; you do every step.', '#/checklists', 15, { ...AWAY, auto: checklist('close') }),
        T('wopen', 'Open the store with someone', 'Tap each step on the checklist as you go.', '#/checklists', 15, { ...SHOP, auto: checklist('open') }),
        T('wclose', 'Close the store with the checklist', 'Someone watches; you do every step.', '#/checklists', 15, { ...SHOP, auto: checklist('close') }),
        T('wroom1', 'Practice room: Closing Time', 'Five locks between you and lights out. Made-up numbers, so mistakes cost nothing.', '#/room/closing', 15, { ...SHOP, auto: roomDone('closing') }),
      ] },
    { t: 'Stock and receiving', away: { t: 'Supplies and gear', say: ['augustus', 'The last bottle is not the time to say we\'re out of it. Say it when you open it.'], pass: 'Checked the supplies at the end of a day and wrote down what was running low before it ran out.', skills: null }, say: ['augustus', 'A box you didn\'t check is a box you might pay for twice. Count it against the slip before anybody signs anything.'],
      pass: 'Checked in a delivery against the slip with nothing missed, and shelved it in the right sections.', skills: ['receiving'],
      tasks: [
        T('wsup', 'Write down one thing that is running low', 'The person who orders sees the list.', '#/out', 5, { ...AWAY, auto: outSaved }),
        T('wcheckin', 'Check in a delivery', 'Count the boxes against the slip and tap what came.', '#/checkin', 10, { ...SHOP, visit: true }),
        T('wshelve', 'Shelve it where it goes', 'Ask where a section is once; after that it\'s yours.', '', 20, SHOP),
        T('wcount', 'Count one section', 'Scan everything on one shelf. You\'ll learn the stock faster than any tour.', '#/count', 20, { ...SHOP, visit: true }),
      ] },
    { t: 'Customers and special orders', away: { t: 'Your clients', say: ['augustus', 'Ask what matters most to them before you start. Then do that first.'], pass: 'Finished 3 jobs where the client had nothing to ask you to redo.', count: 'Jobs with nothing to redo', skills: ['clientcare'] }, say: ['augustus', 'People forget what you sold them. They remember that you found it. Ask when they need it before you say a word about price.'],
      pass: 'Took 3 customer orders with everything right: the exact item, the needed-by date and the deposit.', count: 'Customer orders right', skills: ['specialorders', 'returns'],
      tasks: [
        T('wsvc', 'Customer service', 'How we greet, help and say no kindly.', '#/course/service', 4, { auto: trained('service') }),
        T('wso', 'Special orders and pickups', 'Ordering something in for someone, and handing it over.', '#/course/specialorders', 4, { auto: trained('specialorders') }),
        // the order screen this kind has: a bookstore's own, else Take a customer order (a food counter or a salon has both off)
        Object.defineProperty(T('wwant', 'Take an order for a customer', 'Needed-by date first, then the fast way and the good-deal way. This ticks when you save the order.', '', 10, { ...SHOP, auto: orderSaved, autoSay: orderSay }),
          'href', { get: () => A.viewOn('wantbook') ? '#/wantbook' : '#/neworder', enumerable: true, configurable: true }),
        T('whelp', 'Help 10 customers find something', 'Tap "Helped a customer" each time on the challenge page.', '', 0, { not: ['nocounter', 'cafe'], auto: c => helpedTotal(c.plan) >= 10 }),
      ] },
    { t: 'Money and reorders', away: { t: 'Hours and receipts', say: ['margot', 'Your hours and your receipts, written down the day they happen. That\'s the whole daily money job.'], pass: 'Clocked every job in and out for a day, and logged a receipt with a photo.', skills: null }, say: ['margot', 'One sentence: what came in, what went out, and whether today beat last week. That\'s the whole daily money job. The rest is detail.'],
      pass: 'Shared today\'s numbers in one sentence (said, signed or written): cash sales, plus last week\'s same day if a manager can tell you. And built a reorder that keeps the store\'s margin.', skills: ['ordering'],
      tasks: [
        T('wpol', 'Store policies', 'Returns, holds and discounts, the way this store does them.', '#/course/policies', 3, { auto: trained('policies') }),
        T('wexp', 'Log a receipt', 'Snap it as proof, check the form, then save.', '#/expenses', 5, { visit: true }),
        T('wre', 'Build a reorder', 'What sold, what\'s low, and what it costs against what it sells for.', '#/inventory', 15, { ...SHOP, visit: true }),
        // Round 16 (zv96, zv97 BLOCKER, council r14): staff don't see sales on Today; cash sales are on the drawer count-out.
        numbersTask(),
      ] },
    { t: 'When things go wrong', away: { t: 'When things go wrong', pass: 'Can say what to do in an unsafe home and when something breaks, and knows where "Need a decision?" is.', auto: null }, say: ['roscoe', 'Things go wrong. Most of the answers were decided before you walked in. Your job is knowing where they are, not making them up.'],
      pass: 'Got 4 of 5 right in the What-ifs room, and knows where "Need a decision?" is.', auto: p => ((p.wk.rooms || {}).whatifs || {}).best >= 4,
      tasks: [
        T('wsafe', 'Safety', 'What to do if something goes wrong.', '#/course/safety', 3, { auto: trained('safety') }),
        T('waway', 'Open "Need a decision?"', 'Tap each situation once so you know what the owner already decided.', '#/away', 5, { visit: true }),
        T('wroom2', 'Practice room: What-ifs', 'Five things go wrong. Pick what you\'d do; each answer says why.', '#/room/whatifs', 10, { ...SHOP, auto: roomDone('whatifs') }),
      ] },
    { t: 'Run the day alone', away: { t: 'Run the day alone', pass: 'Ran a whole day alone: every address on time, checked in and out, owner calls within the limit, nobody put at risk.', skills: ['job', 'clientcare'] }, say: ['walt', 'I\'m on the phone if you need me. I\'d rather you didn\'t. You\'ve got this.'],
      get pass() { return 'Ran the whole day alone: opened, closed, ' + (DR() ? 'drawer within the limit, ' : '') + 'owner calls within the limit, nobody put at risk.'; }, solo: true, get skills() { return DR() ? ['opening', 'closing', 'drawer'] : ['opening', 'closing']; },
      tasks: [
        T('wday7', 'Do the whole day alone', 'Checklist in hand. The owner is reachable, not here.', '#/checklists', 15, AWAY),
        T('wopen7', 'Open alone', 'Checklist in hand. The owner is reachable, not here.', '#/checklists', 15, SHOP),
        T('wtill7', 'Count the drawer in and out', 'The count-out is the grade that matters most today.', '#/till', 10, SHOP),
        T('wclose7', 'Close alone', 'Money, then doors, then alarm.', '#/checklists', 15, SHOP),
        T('wsolo', 'The owner looks over the day', 'On the challenge page. That\'s the finish line.', '', 5, { auto: c => !!(c.plan.wk && c.plan.wk.solo && c.plan.wk.solo.ok) }),
      ] },
  ];
  // The day's words for this kind of business: the away ones when there is no counter, else the ones written above.
  DAYS.forEach(d => ['t', 'say', 'pass', 'count', 'skills', 'auto'].forEach(k => { const own = Object.getOwnPropertyDescriptor(d, k), val = () => own ? (own.get ? own.get.call(d) : own.value) : undefined;
    Object.defineProperty(d, k, { get: () => A.noCounter() && d.away && (k in d.away || k === 'count') ? d.away[k] : val(), enumerable: true, configurable: true }); }));
  R.TRACKS.week = { t: 'Run the store in a week', unit: 'Day', days: DAYS.map(d => ({ get t() { return d.t; }, get intro() { return d.pass ? 'To pass: ' + d.pass : ''; }, tasks: d.tasks })) };
  const WHO = { june: 'June', roscoe: 'Roscoe', augustus: 'Augustus', margot: 'Veronica', walt: 'Walt', sam: 'Sam' };

  // ---------- plan data ----------
  const wk = p => {
    p.wk = p.wk || {};
    const w = p.wk;
    w.asks = w.asks || [];
    w.pass = w.pass || {};
    w.rooms = w.rooms || {};
    w.helped = w.helped || {};
    w.lim = Object.assign({ calls: 2, drawer: 5 }, w.lim || {});
    w.share = w.share || {};
    return w;
  };
  const weekPlans = () => R.plans().filter(p => p.track === 'week' && !p.closed);
  const myWeek = () => { const p = R.myPlan(); return p && p.track === 'week' ? p : null; };
  const helpedTotal = p => Object.values(wk(p).helped).reduce((n, x) => n + (+x || 0), 0);
  const dayOf = p => { const st = R.status(p); return st.finished ? DAYS.length - 1 : Math.max(0, st.cur); };
  const passed = (p, i) => { const d = DAYS[i], w = wk(p); if (d.solo) return !!(w.solo && w.solo.ok); if (d.auto && d.auto(p)) return true; return !!(w.pass[i] && w.pass[i].ok); };
  const shownName = p => (wk(p).share.name ? p.who : wk(p).guest ? 'Our guest challenger' : 'A new hire');

  // Round 11 (4 of 6 bots): only the challenge button counted. Now every route to the owner lands here (the button,
  // Ask, Need a decision? > Something else, I need the owner), once per question a day: same words, same day, one ask.
  const askKey = t => String(t || '').replace(/^(TODAY: |Call back .*? about: )/, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // Round 32 (zv159, council r67): money and safety questions are always right to ask, so days 6 and 7 never count them.
  const MONEYSAFE = /\b(refund\w*|money|cash|drawer|\$\d|price|discount|charge\w*|card|deposit|gift card|check|hurt|injur\w*|sick|bleed\w*|911|fire|smoke|unsafe|threat\w*|stol\w*|steal\w*|theft|police|lost child|alarm|lock\w*)\b/i;
  function ask(p, why, gap) {
    const w = wk(p), day = dayOf(p), k = askKey(why), same = k && w.asks.find(a => a.day === day && askKey(a.why) === k);
    if (same) { if (gap && !same.gap) { same.gap = true; A.save(); } return; }
    // Round 29 (zv148, council r60): a pay fix ("TIME FIX: I forgot to clock in…") is logged on its own line, not as needing the owner.
    const wy = String(why || '').replace(/^TODAY: /, '');
    w.asks.push(Object.assign({ at: new Date().toISOString(), day, why: wy.slice(0, 1000) }, gap ? { gap: true } : {}, /^(?:TODAY: )?TIME FIX:/.test(wy) ? { timefix: true } : {}, MONEYSAFE.test(wy) ? { must: true } : {}));
    A.save();
  }
  function helped(p) { const w = wk(p), d = isoDay(new Date()); w.helped[d] = (+w.helped[d] || 0) + 1; A.save(); }

  // ---------- scorecard ----------
  // Drawer counts: the till is a manager-only area, so staff phones show "your manager sees this".
  function drawerStats(p) {
    const t = S().till; if (!t || !t.sites) return null;
    const st = t.sites[S().site] || {}, allow = st.allow == null ? 5 : st.allow;
    const mine = (st.sessions || []).filter(x => x.closeAt && x.diff != null /* a count this login may not see is no pass and no fail */ && A.samePerson(x.who, p.who) && x.closeAt.slice(0, 10) >= p.start);
    // Round 35 (zv174, council r75): an honest over or short count with a note written is a pass (the training says to
    // record it honestly; scoring it a fail teaches people to fudge).
    // Council r75: a real reason (15+ characters), and only up to 4x the limit; shown apart from "within", never merged.
    const told = x => Math.abs(x.diff || 0) > allow && Math.abs(x.diff || 0) <= allow * 4 && String(x.note || x.outNote || x.staffNote || '').trim().length >= 15; // round 49 (zv230, council r104): the drawer saves outNote / staffNote
    return { n: mine.length, told: mine.filter(told).length, ok: mine.filter(x => Math.abs(x.diff || 0) <= allow).length, worst: mine.reduce((m, x) => Math.max(m, Math.abs(x.diff || 0)), 0), allow };
  }
  const COURSES = () => ['frontdesk', 'pos', 'service', 'specialorders', 'openclose', 'safety', 'policies'].filter(c => !A.courseName || A.courseName(c)); // only the ones this kind has
  function score(p) {
    const w = wk(p), st = R.status(p), ctx = { who: p.who, plan: p };
    const rows = [];
    rows.push({ k: 'tasks', t: 'Jobs done', v: st.done + ' of ' + st.all, pct: st.all ? st.done / st.all : 0 });
    const np = DAYS.filter((d, i) => passed(p, i)).length;
    rows.push({ k: 'checks', t: 'Daily checks passed', v: np + ' of ' + DAYS.length, pct: np / DAYS.length });
    const dr = drawerStats(p);
    if (DR()) rows.push(dr == null ? { k: 'drawer', t: 'Drawer counts', v: 'Your manager sees this', pct: null }
      : !dr.n ? { k: 'drawer', t: 'Drawer counts', v: 'None counted out yet', pct: null }
        : { k: 'drawer', t: 'Drawer counts', v: dr.ok + ' of ' + dr.n + ' within ' + money(dr.allow) + (dr.told ? ' · ' + dr.told + ' off but explained honestly (counts as done)' : '') + (dr.worst ? ' (most off: ' + money(dr.worst) + ')' : ''), pct: (dr.ok + dr.told) / dr.n });
    const o = w.pass[3] || {};
    rows.push(o.tried ? { k: 'orders', t: 'Customer orders right', v: (o.right || 0) + ' of ' + o.tried, pct: Math.min(1, (o.right || 0) / o.tried) } : { k: 'orders', t: 'Customer orders right', v: 'Not checked yet', pct: null });
    // Round 8: a question the app had no answer for is the app's gap, not the person's, so it isn't scored.
    const fixes = w.asks.filter(a => a.timefix).length, asks = w.asks.filter(a => !a.timefix), calls = asks.length, gaps = asks.filter(a => a.gap).length, late = asks.filter(a => a.day >= DAYS.length - 2 && !a.gap && !a.must).length, must = asks.filter(a => a.day >= DAYS.length - 2 && a.must).length;
    rows.push({ k: 'calls', t: 'Questions you asked', v: calls + ' in all (asking on days 1 to 5 is how you learn) · ' + late + ' judgment calls on days 6 and 7' + (must ? ' · ' + must + ' about money or safety (always right to ask, not counted)' : '') + (gaps ? ' · ' + gaps + ' the app had no answer for (not counted)' : '') + (fixes ? ' · ' + fixes + ' time fix' + (fixes === 1 ? '' : 'es') + ' sent (not counted)' : ''), pct: late || st.cur >= DAYS.length - 2 || st.finished ? Math.max(0, 1 - Math.max(0, late - w.lim.calls) * 0.2) : null,
      note: 'Ask as much as you like on days 1 to 5: that is how anyone learns, and every question shows the owner what to write down. Only days 6 and 7 are scored, to show how much less the owner is needed by the end.' });
    const lessons = COURSES().filter(c => trained(c)(ctx)).length + (DR() && cashOk(ctx) ? 1 : 0), all = COURSES().length + (DR() ? 1 : 0);
    rows.push({ k: 'lessons', t: 'Lesson checks passed', v: lessons + ' of ' + all, pct: lessons / all });
    const rc = w.rooms.closing || {}, rw = w.rooms.whatifs || {};
    const rp = [rc.best != null ? rc.best / 5 : null, rw.best != null ? rw.best / 5 : null].filter(x => x != null);
    rows.push({ k: 'rooms', t: 'Practice rooms', v: (rc.best != null ? 'Closing Time ' + rc.best + '★' : 'Closing Time not tried') + ' · ' + (rw.best != null ? 'What-ifs best ' + rw.best + ' of 5' : 'What-ifs not tried'), pct: rp.length ? rp.reduce((a, b) => a + b, 0) / rp.length : null });
    rows.push({ k: 'helped', t: 'Customers helped', v: String(helpedTotal(p)), pct: null });
    const graded = rows.filter(r => r.pct != null), avg = graded.length ? graded.reduce((n, r) => n + r.pct, 0) / graded.length : 0;
    const grade = avg >= 0.9 ? 'A' : avg >= 0.8 ? 'B' : avg >= 0.7 ? 'C' : 'Still learning';
    return { rows, avg, grade, solo: !!(w.solo && w.solo.ok), np };
  }

  // ---------- the challenge page ----------
  function mentor(who, t) {
    return h('div', { class: 'sc-band' }, h('div', { class: 'sc-bals' }, h('div', { class: 'sc-msg sc-l' },
      h('img', { class: 'sc-face', src: 'art/faces/' + who + '.webp', alt: '', width: '40', height: '40', loading: 'lazy' }),
      h('div', { class: 'sc-bal sc-' + who }, h('b', { class: 'sc-who' }, WHO[who] || who), h('span', null, t)))));
  }
  function view(v) {
    const list = weekPlans(), pick = A.param() && list.find(p => p.id === A.param());
    const p = pick || myWeek();
    v.append(head('Training', A.VIEWS.runweek.t, 'One part of the store a day, a check to pass each day, and on day 7 you run it alone. Pass it and anyone you hand the store to can do the same.'));
    if (p) v.append(leftCard(p));
    v.append(h('div', { class: 'card rw-test' }, h('b', null, 'The test: '), 'if someone coming in with no experience can run the store with this app, the store no longer depends on one person.'));
    if (p) planCard(v, p);
    else if (!isMgr()) v.append(h('div', { class: 'card' }, h('p', null, 'Nobody has started a week here yet. Ask a manager to start one for you, or try a practice room now: nothing real changes.'), rooms(null)));
    if (isMgr()) {
      const others = list.filter(x => x !== p);
      if (others.length) v.append(h('div', { class: 'card' }, h('h2', null, p ? 'Other weeks under way' : 'Weeks under way'), h('div', { class: 'list' }, others.map(x => { const sc = score(x);
        return h('a', { class: 'item row', href: '#/runweek/' + x.id }, h('b', null, x.who + (wk(x).guest ? ' (guest)' : '')), h('span', { class: 'small muted' }, 'Day ' + (dayOf(x) + 1) + ' · ' + sc.np + ' of 7 checks · ' + sc.grade)); }))));
      startForm(v, !!p || list.length > 0);
    }
  }
  function startForm(v, fold) {
    const n = h('input', { type: 'text', maxlength: '60', placeholder: 'First name', required: true });
    const d = h('input', { type: 'date', value: isoDay(new Date()) });
    const guest = h('input', { type: 'checkbox' }), calls = h('input', { type: 'number', min: '0', max: '20', value: '2' }), dr = h('input', { type: 'number', min: '0', step: '0.5', value: '5' });
    const f = h('form', { class: fold ? 'grid' : 'card grid', onsubmit: e => {
      e.preventDefault(); const who = n.value.trim(); if (!who) return;
      const p = R.add({ who, tier: 'staff', track: 'week', start: d.value, mode: 'new' });
      Object.assign(wk(p), { guest: guest.checked, lim: { calls: Math.max(0, +calls.value || 0), drawer: Math.max(0, +dr.value || 0) } }); A.save();
      toast(who + '\'s week starts ' + (d.value === isoDay(new Date()) ? 'today' : A.fmtDate(d.value))); A.go('runweek/' + p.id); } },
      h('h2', null, 'Start a week for someone'),
      h('p', { class: 'small muted' }, 'A new hire, someone taking over, or a guest trying the challenge. Days can be spread out: a real store can\'t stop for a script.'),
      h('div', { class: 'grid g2' }, h('label', { class: 'f' }, 'Name', n), h('label', { class: 'f' }, 'First day', d)),
      h('div', { class: 'grid g2' }, h('label', { class: 'f' }, 'Solo day: owner calls allowed', calls), DR() ? h('label', { class: 'f' }, 'Solo day: drawer can be off by ($)', dr) : null),
      h('label', { class: 'checkrow' }, guest, 'Guest challenger (not on payroll): keep them to practice rooms and supervised jobs, and check the guest notes below first'),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit' }, 'Start the week')));
    if (fold) v.append(h('details', { class: 'card' }, h('summary', null, 'Start a week for someone else'), f)); else v.append(f);
    v.append(guestNotes());
  }
  function guestNotes() {
    return h('details', { class: 'card small' }, h('summary', null, 'Guest challengers and public runs: read this first'),
      h('ul', null,
        h('li', null, 'Practice first: a guest can do every practice room and the plan in the demo store, where nothing is real.'),
        h('li', null, 'In the US, someone doing real work for a for-profit store is usually an employee owed at least minimum wage, even if they asked to do it or paid to be there. A guest who runs the store alone needs to be hired for those hours. Ask a lawyer before selling or filming a week.'),
        h('li', null, 'Guests never handle the safe, the bank run, payroll, vendor accounts, owner money screens or customer notes. Give them their own sign-in at the staff level.'),
        h('li', null, 'Recording: get their written OK, put a sign on the door, keep customers\' faces and voices out without their OK, and stop recording whenever a card, cash count or customer details are on screen.'),
        h('li', null, 'The results card shows their name only if they say yes. They can change their mind at any time.'),
        h('li', null, 'Tell your insurance agent before the first guest.')));
  }
  function planCard(v, p) {
    const w = wk(p), st = R.status(p), i = dayOf(p), d = DAYS[i], mine = p === myWeek();
    v.append(h('div', { class: 'card rw-today' },
      h('span', { class: 'eyebrow' }, (st.finished ? 'All 7 days' : 'Day ' + (i + 1) + ' of 7') + ' · ' + p.who + (w.guest ? ' (guest)' : '')),
      h('h2', null, d.t), mentor(d.say[0], d.say[1]),
      h('p', null, h('b', null, 'To pass today: '), d.pass),
      h('div', { class: 'row' },
        h('a', { class: 'btn', href: '#/ramp/' + p.id }, 'Today\'s jobs'),
        h('button', { class: 'btn ghost', type: 'button', onclick: e => askBox(v, p, e.currentTarget) }, '🙋 I had to ask the owner'),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => { helped(p); toast('Helped ' + helpedTotal(p) + ' so far'); A.route(); } }, '🤝 Helped a customer (' + helpedTotal(p) + ')'))));
    if (!A.noCounter()) v.append(rooms(p)); // the practice rooms are a shop's: a sale, a drawer, closing up
    v.append(daysCard(p));
    if (isMgr()) v.append(soloCard(p));
    v.append(scoreCard(p));
    v.append(h('div', { class: 'card' }, h('h2', null, 'Share it'),
      h('label', { class: 'checkrow' }, h('input', { type: 'checkbox', checked: !!w.share.name, onchange: e => { w.share.name = e.target.checked; w.share.at = new Date().toISOString(); A.save(); A.route(); } }),
        (mine ? 'Show my name' : 'Show ' + p.who + '\'s name') + ' on the results card (only with their OK)'),
      h('div', { class: 'row' }, h('a', { class: 'btn ghost sm', href: '#/weekcard/' + p.id }, 'Results card'),
        w.solo && w.solo.ok ? h('a', { class: 'btn ghost sm', href: '#/weekcert/' + p.id }, 'Certificate') : null)));
  }
  function askBox(v, p, near) {
    const old = v.querySelector('.rw-askbox'); if (old) old.remove();
    const why = h('input', { maxlength: '1000', 'data-count': '', placeholder: 'What did you need to ask? (it becomes a gap to fix)', 'aria-label': 'What did you need to ask?' });
    const box = h('div', { class: 'card rw-askbox', role: 'group', 'aria-label': 'I had to ask the owner' }, h('h2', null, 'What did you ask?'),
      h('p', { class: 'small muted' }, 'Every question here shows what the app or the handbook is missing. Asking is fine; it\'s how the store gets written down.'),
      h('div', { class: 'row' }, why, h('button', { class: 'btn sm', type: 'button', onclick: () => {
        ask(p, why.value.trim()); if (why.value.trim() && A.knowAsk) A.knowAsk(why.value.trim()); toast('Written down. Ask away.'); A.route(); } }, 'Save')));
    // Right under the button that opened it (bot playtest round 2: it opened at the top of the page, out of sight).
    const row = near && near.closest('.row, div');
    if (row && row.parentNode) row.after(box); else v.prepend(box);
    box.scrollIntoView({ block: 'center' }); why.focus();
  }
  // Round 15 (council r13): what's left before the solo day, first on the page, one line per day (zv92-94 found it only
  // in the scorecard at the bottom of a long page).
  function leftCard(p) {
    const jobs = i => ((R.status(p).days[i] || { left: [] }).left || []).map(t => t.t);
    const left = DAYS.map((d, i) => ({ d, i, jobs: jobs(i), ok: passed(p, i) })).filter(x => !x.ok || x.jobs.length);
    const need = left.filter(x => !x.ok);
    const go = i => e => { e.preventDefault(); const el = document.getElementById('rw-day-' + (i + 1)); if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); } };
    return h('section', { class: 'card rw-left', 'aria-labelledby': 'rw-left-h' }, h('h2', { id: 'rw-left-h' }, 'Before you run the store alone'),
      h('p', { class: 'small' }, 'Each day has a day check (what passes it) and jobs (the way there). The solo day needs every day check passed; do the jobs too.'),
      left.length ? h('ol', null, left.map(x => h('li', null, h('a', { href: '#rw-day-' + (x.i + 1), onclick: go(x.i) }, 'Day ' + (x.i + 1) + ': ' + x.d.t),
        h('span', { class: 'small' }, x.ok ? ' · Day check passed ✓ · Jobs left: ' + x.jobs.join(', ') : ' · Day check not passed yet' + (x.d.auto ? ': get 4 of 5 in What-ifs' : '') + (x.jobs.length ? ' · Jobs left: ' + x.jobs.length : '')))))
        : null,
      !need.length ? h('p', null, h('b', null, '✓ All day checks passed. '), left.length ? 'Finish the jobs left above, then you can run the store alone.' : 'You can run the store alone.') : null);
  }
  function daysCard(p) {
    const w = wk(p);
    return h('div', { class: 'card', id: 'rw-checks' }, h('h2', null, 'Daily checks'),
      h('p', { class: 'small' }, 'How a day passes: a manager watches you do it once. Working alone? Tap "I did Day N alone" under that day. The owner checks the record and signs it off.'),
      h('ol', { class: 'rw-days' }, DAYS.map((d, i) => {
      const ok = passed(p, i), rec = w.pass[i] || {};
      const left = (R.status(p).days[i] || { left: [] }).left || [];
      const li = h('li', { class: ok ? 'done' : null, id: 'rw-day-' + (i + 1), tabindex: '-1' }, h('b', null, (ok ? '✓ ' : '') + 'Day ' + (i + 1) + ': ' + d.t), h('p', { class: 'small muted' }, d.pass),
        ok ? (left.length ? h('p', { class: 'small' }, h('b', null, 'Day check passed ✓ · Jobs left: '), left.map(t => t.t).join(' · ')) : null) : h('p', { class: 'small' }, h('b', null, 'Still to do: '), left.length ? left.map(t => t.t).join(' · ') + '. ' : '',
          d.solo ? 'The owner grades the solo day at close.' : d.auto ? 'Get 4 of 5 right in What-ifs.' : (left.length ? 'Then ' : '') + 'a manager watches, or tap "I did Day ' + (i + 1) + ' alone".'),
        rec.note ? h('p', { class: 'small' }, '“' + rec.note + '” · ' + (rec.by || '')) : null,
        ok && d.skills && isMgr() ? h('p', { class: 'small' }, 'Sign off ', h('a', { href: '#/skills' }, d.skills.map(k => (A.skills && (A.skills.TASKS.find(t => t[0] === k) || [])[1]) || k).join(', ')), ' at "I can do it".') : null);
      if (isMgr() && !d.solo && !d.auto) li.append(passForm(p, i));
      else if (!ok && !d.solo && !d.auto) li.append(rec.self ? h('p', { class: 'small' }, h('span', { class: 'chip amber' }, 'Done alone'), ' Waiting for the owner to sign it off from the record.') : selfForm(p, i));
      return li; })));
  }
  // Round 4 bots (5 of 8) worked alone: every daily check needed a manager watching, so nobody could finish a day.
  // Now the person says what they did; the owner checks it against the record (drawer, checklist ticks) and signs off.
  function selfForm(p, i) {
    const w = wk(p), note = h('input', { maxlength: '200', placeholder: 'What you did, in a few words', 'aria-label': 'What you did alone on Day ' + (i + 1) });
    return h('div', { class: 'rw-pass' }, h('div', { class: 'row' }, note, h('button', { class: 'btn quiet sm', type: 'button', onclick: () => {
      if (!note.value.trim()) return toast('Write a few words about what you did.');
      w.pass[i] = { ok: false, self: true, note: note.value.trim(), by: String(p.who || '').split(' ')[0], at: new Date().toISOString() };
      A.save(); toast('Sent for sign-off. The owner checks it against the record.'); A.route(); } }, 'I did Day ' + (i + 1) + ' alone')));
  }
  function passForm(p, i) {
    const w = wk(p), rec = w.pass[i] || {}, d = DAYS[i];
    const note = h('input', { maxlength: '200', placeholder: 'What you saw (optional)', value: rec.note || '' });
    const right = d.count ? h('input', { type: 'number', min: '0', value: rec.right != null ? String(rec.right) : '', 'aria-label': d.count + ': right' }) : null;
    const tried = d.count ? h('input', { type: 'number', min: '0', value: rec.tried != null ? String(rec.tried) : '', 'aria-label': d.count + ': tried' }) : null;
    const save = ok => { w.pass[i] = { ok, note: note.value.trim(), by: String(A.me() || '').split(/[ @]/)[0], at: new Date().toISOString(),
      right: right && right.value !== '' ? +right.value : undefined, tried: tried && tried.value !== '' ? +tried.value : undefined };
      A.save(); toast(ok ? 'Day ' + (i + 1) + ' passed' : 'Saved. Try again tomorrow.'); A.route(); };
    return h('div', { class: 'rw-pass' }, d.count ? h('div', { class: 'row small' }, d.count + ':', right, 'right of', tried) : null, note,
      h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => save(true) }, 'Passed'), h('button', { class: 'btn quiet sm', type: 'button', onclick: () => save(false) }, 'Not yet')));
  }
  function soloCard(p) {
    const w = wk(p), s = w.solo || {}, dr = drawerStats(p), lastDiff = dr && dr.n ? (() => { const t = S().till.sites[S().site].sessions.filter(x => x.closeAt && x.diff != null && A.samePerson(x.who, p.who)); return t[t.length - 1].diff; })() : null;
    const callsToday = w.asks.filter(a => a.day === DAYS.length - 1).length;
    const calls = h('input', { type: 'number', min: '0', value: String(s.calls != null ? s.calls : callsToday) });
    const diff = h('input', { type: 'number', step: '0.01', value: s.diff != null ? String(s.diff) : lastDiff != null ? String(lastDiff) : '' });
    const open = h('input', { type: 'checkbox', checked: !!s.open }), close = h('input', { type: 'checkbox', checked: !!s.close }), safe = h('input', { type: 'checkbox', checked: s.safe !== false });
    const out = h('div');
    if (s.at) out.append(h('div', { class: 'msg' + (s.ok ? '' : ' err') }, s.ok ? '🎉 ' + p.who + ' ran the store alone.' : 'Not yet. ' + (s.why || '')));
    return h('div', { class: 'card' }, h('h2', null, 'Day 7: the solo day'),
      h('p', { class: 'small muted' }, 'You were away, on call. Fill this in at close. Limits: ' + w.lim.calls + ' owner call' + (w.lim.calls === 1 ? '' : 's') + (DR() ? ', drawer within ' + money(w.lim.drawer) : '') + '.'),
      h('div', { class: 'grid g2' }, h('label', { class: 'f' }, 'Times they needed you today', calls), DR() ? h('label', { class: 'f' }, 'Drawer over (+) or short (−) at count-out', diff) : null),
      h('label', { class: 'checkrow' }, open, 'Opened on time with the checklist'), h('label', { class: 'checkrow' }, close, 'Closed with the checklist: money, doors, alarm'),
      h('label', { class: 'checkrow' }, safe, 'Nobody was put at risk, and no unsafe calls'),
      h('button', { class: 'btn', type: 'button', onclick: () => {
        const c = Math.max(0, +calls.value || 0), df = diff.value === '' ? null : r2(+diff.value);
        const why = [c > w.lim.calls ? 'More owner calls than the limit.' : '', !DR() ? '' : df == null ? 'Drawer not counted out.' : Math.abs(df) > w.lim.drawer ? 'Drawer off by ' + money(Math.abs(df)) + '.' : '',
          !open.checked ? 'Opening not done.' : '', !close.checked ? 'Closing not done.' : '', !safe.checked ? 'Something unsafe happened.' : ''].filter(Boolean).join(' ');
        w.solo = { calls: c, diff: df, open: open.checked, close: close.checked, safe: safe.checked, ok: !why, why, at: new Date().toISOString(), by: String(A.me() || '').split(/[ @]/)[0] };
        A.save(); toast(!why ? 'Passed. Print the certificate!' : 'Saved. Another solo day when ready.'); A.route(); } }, 'Grade the solo day'), out);
  }
  function scoreCard(p) {
    const sc = score(p);
    return h('div', { class: 'card' }, h('h2', null, 'Scorecard · ' + sc.grade),
      h('p', { class: 'rw-head' }, sc.solo ? '✅ Ran the store alone' : '⏳ Solo day not passed yet'),
      h('table', { class: 'rw-score' }, h('tbody', null, sc.rows.map(r => h('tr', null, h('th', { scope: 'row' }, r.t), h('td', null, r.v),
        h('td', null, r.pct == null ? '' : h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.round(100 * r.pct) + '%' }))))))),
      h('p', { class: 'small muted' }, 'The grade averages the scored rows. There is no ranking against other people. Questions never lower the grade on days 1 to 5, and questions about money or safety never do. ',
        sc.rows.find(r => r.k === 'calls').note));
  }
  function rooms(p) {
    const w = p ? wk(p) : null, rc = w && w.rooms.closing, rw = w && w.rooms.whatifs;
    return h('div', { class: 'card' }, h('h2', null, 'Practice rooms'), h('p', { class: 'small muted' }, 'Made-up numbers and made-up customers, so mistakes cost nothing. Do them as often as you like.'),
      h('div', { class: 'row' }, h('a', { class: 'btn ghost', href: '#/room/sale' }, '🧾 First sale' + (w && w.rooms.sale && w.rooms.sale.best != null ? ' · best ' + w.rooms.sale.best + '★' : '')),
        h('a', { class: 'btn ghost', href: '#/room/closing' }, '🌙 Closing Time' + (rc && rc.best != null ? ' · best ' + rc.best + '★' : '')),
        h('a', { class: 'btn ghost', href: '#/room/whatifs' }, '⚡ What-ifs' + (rw && rw.best != null ? ' · best ' + rw.best + ' of 5' : '')),
        A.viewOn('sim') ? h('a', { class: 'btn ghost', href: '#/sim' }, '🎮 Store Sim: play a pretend day') : null));
  }

  // ---------- practice rooms ----------
  // Each lock: q (the puzzle), a (choices) with the right one first in data (shown shuffled), or n (a number answer),
  // or order (tap in order). hint: a mentor nudge (costs a star). learn: what it teaches, shown after it opens.
  const ROOMS = {
    sale: { t: 'First sale', ic: '🧾', story: 'Your first customer walks up with two things and pays cash. Nobody is beside you. Take it one step at a time.',
      locks: [
        { t: 'Ring it up', q: 'A mug for $14.99 and a card for $8.50. Say sales tax here is 5.5%. The register adds it for you, but you should know roughly what to expect. What is the total, to the cent?',
          n: 24.78, hint: ['june', 'Add the two prices ($23.49), then add 5.5% of that. Round to the nearest cent.'],
          learn: '$23.49 plus $1.29 tax is $24.78. When the register shows something far off, stop and check before you take the money.' },
        { t: 'Make change', q: 'They hand you a $20 and a $20. The total is $24.78. How much change do they get?',
          n: 15.22, hint: ['june', 'What they gave you, minus the total. The register shows it too: say it, or point to it on the screen.'],
          learn: '$15.22. Leave their two twenties on top of the drawer until the change is in their hand, so there is never an argument about what they gave you.' },
        { t: 'Count it back', q: 'Tap the steps of a cash sale in order.', order: ['Say or show the total', 'Say or show what they gave you, and keep it on top of the drawer', 'Count the change into their hand', 'Put their bills in the drawer and close it'],
          hint: ['june', 'Their money stays out where you both can see it until the change is counted back.'],
          learn: 'Saying or showing the amounts and keeping their bills on top is how a careful cashier never comes up short.' },
        { t: 'The change trick', q: 'Someone buys a $2 bookmark with a $100 bill, then asks for some of it in different bills, then changes their mind again while your drawer is open.',
          a: ['Finish one thing at a time: give the change, close the drawer, then start any swap fresh', 'Keep swapping bills to be helpful', 'Hand them the drawer tray to pick what they need', 'Give back their $100 and let them keep the bookmark'],
          hint: ['roscoe', 'Confusion is the trick. One transaction, drawer closed, then the next.'],
          learn: 'That is a quick-change scam. Closing the drawer between every step ends it politely.' },
        { t: 'The return', q: 'Someone wants to return a puzzle. No receipt, but they say they paid by card last week.',
          a: ['Look the sale up by their name or card; if you can\'t find it, offer store credit at today\'s price', 'Give them cash back from the drawer', 'Say no: no receipt, no return', 'Call the owner right away'],
          hint: ['augustus', 'The register remembers sales even when people lose receipts.'],
          learn: 'A card sale goes back to the card, never as cash. No record at all: store credit keeps them happy and keeps the drawer right.' },
      ] },
    closing: { t: 'Closing Time', ic: '🌙', story: 'Walt left town for the week. The store opens at 10 tomorrow, and five things stand between you and lights out.',
      locks: [
        { t: 'The drawer', q: 'You counted in $150.00. Cash sales from the register: $212.40. One cash refund: $18.00. A paid-out for coffee filters: $6.50. One safe drop: $100.00. How much should be in the drawer?',
          n: 237.9, hint: ['june', 'Start with what you counted in, add the cash sales, then take away everything that left the drawer.'],
          learn: 'Should be $237.90. If you count $236.90, you\'re $1 short: count again, then write it down. Never cover it from your own pocket.' },
        { t: 'The missing order', q: 'A customer calls: "Is my order in?" The order log says four orders: Dana (blue teapot, arrived Tuesday), Marcus (1000-piece puzzle, arrived Wednesday), Lori (hardcover cookbook, arrived Wednesday), Ben (dice set, due Friday). The hold shelf has Dana\'s and Marcus\'s. Whose order came in but isn\'t on the shelf?',
          a: ['Lori', 'Ben', 'Dana', 'Marcus'], hint: ['augustus', 'Read the log first, then the shelf. Something that hasn\'t arrived isn\'t lost.'],
          learn: 'Lori\'s came in and never got shelved: look on the receiving table, then call her. Ben\'s isn\'t lost; it isn\'t here yet.' },
        { t: 'The reorder', q: 'This store keeps at least half of every price as margin. Which item on the reorder breaks the rule? Mug: cost $6, price $14. Puzzle: cost $11, price $18. Candle: cost $8, price $18. Notebook: cost $4, price $9.',
          a: ['The puzzle', 'The mug', 'The candle', 'The notebook'], hint: ['margot', 'Margin is price minus cost, divided by price. Half means the cost is no more than half the price.'],
          learn: 'The puzzle keeps only 39%. To keep half, it needs to sell for $22, or come from a cheaper supplier.' },
        { t: 'The smell', q: 'While you count, you smell smoke from the back room. One customer is still browsing. What first?',
          a: ['Get everyone out, then call 911', 'Finish counting the drawer', 'Call the owner', 'Go find where it\'s coming from'], hint: ['roscoe', 'Money can be recounted. People can\'t be replaced.'],
          learn: 'People out first, then 911, then the owner. The drawer can wait; the store is insured, you are not replaceable.' },
        { t: 'Lock up', q: 'Tap the closing steps in the right order.', order: ['Money into the safe', 'Check nobody is inside', 'Lock the doors', 'Set the alarm'],
          hint: ['roscoe', 'Money, then doors, then alarm. Lock the money up before anyone could walk in on it.'],
          learn: 'Money first so it\'s never out with the door unlocked; the alarm last so you don\'t set it off yourself.' },
      ] },
    // Round 11: the right answer was always the longest, and "Not quite" showed the right answer's reason, not why
    // the pick fell short. Now each choice has its own reason (why, same order as a), choices are about the same
    // length, and the right one (first in data) is shuffled on screen.
    whatifs: { t: 'What-ifs', ic: '⚡', story: 'Five things go wrong on a normal Tuesday. The store already decided most of the answers. Pick what you\'d do.',
      locks: [
        { t: 'The short drawer', q: 'You count out and you\'re $7 short.',
          a: ['Count again slowly, then log the $7 short with a note', 'Put in $7 of your own money so the drawer matches tonight', 'Take $7 from tomorrow\'s float so tonight\'s count balances', 'Leave it, since $7 is small and drawers even out by Friday'],
          why: ['A recount catches most mistakes, and an honest note lets the owner spot a pattern. Being short is fixable; hiding it is the problem.',
            'This hides the mistake, so nobody learns where the $7 went. You never pay for the store\'s drawer.',
            'This moves the hole to tomorrow and makes two counts wrong instead of one.',
            'Drawers don\'t fix themselves. Even a small short gets logged, so a pattern can be found.'],
          learn: 'Mistakes happen and get fixed; hiding them is the problem. A note today saves an argument next month.' },
        { t: 'The order that isn\'t there', q: 'A customer says their order should be in. You can\'t find it.',
          a: ['Look them up on Customer pickup, then promise a call by a set time', 'Say it\'s probably coming tomorrow, since most orders take a week', 'Reorder it right away so it\'s coming, and tell them it\'s sorted', 'Tell them it was likely lost in the mail and to come back next week'],
          why: ['The record shows if it came in. Most "lost" orders are on the receiving table, and a set time to call keeps their trust while you look. Tell the owner if it is really missing.',
            'That\'s a guess. If it\'s wrong, they come back for nothing and trust the store less.',
            'It may be sitting on the receiving table already. Look first, or the store pays for two.',
            'That blames the mail without checking. Look it up first; it\'s often already here.'],
          learn: 'Most "lost" orders are on the receiving table. A set time to call back keeps their trust while you look.' },
        { t: 'The pocket', q: 'You think someone just put something in their pocket.',
          a: ['Stay friendly, offer help near them, note what you saw, tell the owner', 'Ask them politely to empty their pockets before they leave the store', 'Stand in front of the door so they can\'t leave without paying', 'Follow them out to their car and write down the license plate'],
          why: ['Friendly attention stops most theft, and a note gives the owner what they need to decide what\'s next.',
            'You might be wrong, and staff can\'t search anyone. Accusing a customer can turn ugly fast.',
            'Blocking the door can start a fight and is a legal risk. Let them go and write it down.',
            'Chasing puts you at risk and leaves the store alone. Nothing on the shelf is worth you getting hurt.'],
          learn: 'Friendly attention stops most theft. Never block, accuse or chase: nothing on the shelf is worth you getting hurt.' },
        { t: 'Lights out', q: 'The power goes out in the middle of the afternoon.',
          a: ['Keep everyone calm and safe, take cash sales on paper, message the owner', 'Ask everyone to leave, lock up and go home, since nobody can buy anything', 'Write down card numbers on paper and run them when the power is back', 'Keep taking cards on the reader: it has a battery and will catch up later'],
          why: ['Safety first, then a paper record so no sale is lost, then the owner. If it gets dark or unsafe, close and say so.',
            'Not first: if it\'s light and safe, the store can stay open for cash. Close only if it isn\'t safe, and tell the owner.',
            'Never write card numbers down. It breaks the card rules and puts the customer\'s money at risk.',
            'Without internet the card can\'t be checked. If it\'s declined later, the store loses the sale. Cash on paper is safe.'],
          learn: 'Safety, then a paper record so no sale is lost, then the owner. The emergency page says who else to call.' },
        { t: 'Over your limit', q: 'An upset customer wants a refund that\'s over the amount you\'re allowed to give.',
          a: ['Listen first, then send it to the owner on "Need a decision?" with their number', 'Give the full refund anyway: one upset customer costs more than the money', 'Say kindly the policy won\'t allow it, and offer store credit for all of it', 'Tell them nothing can be done today and they should come back another time'],
          why: ['The customer feels heard, the owner makes the call that is theirs, and with a number to call they hear back.',
            'Your limit is the owner\'s answer, already given. Going past it makes a call that is theirs to make.',
            'Store credit for the full amount is still over your limit, and saying no decides for the owner.',
            'That sends them away upset with no plan. Take their number and get the owner\'s answer.'],
          learn: 'Listening first takes the heat out. Your limit is the owner\'s answer, already given; the rest goes to them, with the customer\'s number.' },
      ] },
  };
  // Shuffle that is the same for a given room + lock (so the right answer isn't always first, and tests stay stable).
  const mix = (arr, seed) => arr.map((x, i) => [x, Math.sin(seed * 97 + i * 31) * 1e4 % 1]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  // Rooms in progress survive a reload or a closed tab for a few hours (round 18, zv106: a reload sent What-ifs back to
  // 1 of 5). Council r22: kept per person (a shared tablet doesn't resume someone else's run), 4-hour limit, dropped if
  // the questions change, and a resumed room says so with a "Start fresh" button. Answers already seen stay locked.
  const RUNKEY = 'ss-rooms-run', RUNMS = 4 * 36e5, who = () => { try { return String(A.me() || ''); } catch (e) { return ''; } };
  const ver = id => ROOMS[id] ? ROOMS[id].locks.length + ':' + ROOMS[id].locks.map(l => l.t).join('|') : '';
  const run = {};
  let runWho = null;
  const readAll = () => { try { const o = JSON.parse(localStorage.getItem(RUNKEY) || '{}'); return o && typeof o === 'object' && !o.who ? o : {}; } catch (e) { return {}; } };
  const loadRun = () => { const me = who(); if (runWho === me) return; runWho = me; for (const k in run) delete run[k];
    const mine = readAll()[me] || {}, now = Date.now();
    for (const k in mine) { const g = mine[k];
      if (g && typeof g.i === 'number' && g.answered && g.start && now - g.start < RUNMS && g.ver === ver(k)) { g.resumed = g.i > 0 || Object.keys(g.answered).length > 0; run[k] = g; } } };
  const saveRun = () => { const all = readAll(), now = Date.now(); all[runWho] = run;
    for (const n in all) if (!Object.values(all[n] || {}).some(g => g && now - g.start < RUNMS)) delete all[n];
    try { localStorage.setItem(RUNKEY, JSON.stringify(all)); } catch (e) { /* private mode: keep it in memory */ } };
  function roomView(v) {
    const id = A.param() || 'closing', room = ROOMS[id]; if (!room) return A.go('runweek');
    // A finished game stays on its results for a few minutes: any redraw used to start it over at 1 of 5 ("0 of 0").
    loadRun();
    const g = run[id] = run[id] && (!run[id].won || Date.now() - run[id].wonAt < 5 * 60000) ? run[id] : { i: 0, stars: 5, right: 0, start: Date.now(), hints: {}, picked: [], answered: {}, ver: ver(id) };
    saveRun();
    const p = myWeek();
    v.append(head('Practice room', room.ic + ' ' + room.t, room.story));
    v.append(h('p', { class: 'small muted' }, 'Made-up numbers, nothing real changes. ' + (id !== 'whatifs' ? 'Stars: ' + '★'.repeat(g.stars) + '☆'.repeat(5 - g.stars) + ' · a hint costs one.' : 'Right so far: ' + g.right + ' of ' + Object.keys(g.answered).length + '.')), ...(g.won && p ? [h('p', null, h('span', { class: 'chip calm rw-saved' }, '✓ Score saved to your week'))] : []));
    if (g.resumed && !g.won) v.append(h('p', { class: 'small rw-resumed' }, 'Picked up where you left off. ',
      h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { delete run[id]; A.route(); } }, 'Start fresh')));
    if (g.i >= room.locks.length) return finish(v, id, room, g, p);
    const L = room.locks[g.i], card = h('div', { class: 'card rw-lock', role: 'group', 'aria-live': 'polite' }, h('span', { class: 'eyebrow' }, (id === 'closing' ? 'Lock ' : id === 'sale' ? 'Step ' : 'What-if ') + (g.i + 1) + ' of ' + room.locks.length), h('h2', { tabindex: '-1', class: 'rw-q' }, L.t), h('p', null, L.q));
    const done = g.answered[g.i];
    // Round 16 (zv92, zv95 on 320px, council r15): the next question opened off-screen; bring it to the top, once.
    const next = () => { g.i++; A.route(); setTimeout(() => { const q = document.querySelector('main .rw-lock .rw-q, main .rw-win h2'); if (!q) return;
      q.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); q.focus({ preventScroll: true }); }, 30); };
    const reveal = good => { g.answered[g.i] = good ? 'right' : 'wrong'; if (good) g.right++; if (g.i + 1 >= room.locks.length && (good || id === 'whatifs')) keep(id, g, p); A.route(); };
    const picks = g.pick = g.pick || {};
    if (done && L.why) {
      // Round 11 (zv62): the choices stay on screen after a pick, marked, each with its own reason.
      const mine = picks[g.i], best = L.a[0];
      card.append(h('ul', { class: 'rw-choices rw-marked' }, mix(L.a, g.i + 7).map(x => h('li', { class: x === best ? 'rw-best' : x === mine ? 'rw-mine' : null },
        x === mine || x === best ? h('div', { class: 'rw-tags' }, x === mine ? h('span', { class: 'chip' + (x === best ? ' calm' : ' amber') }, 'Your pick') : null,
          x === best ? h('span', { class: 'chip calm' }, 'Best answer') : null) : null, h('span', null, x)))),
        h('div', { class: 'msg' + (done === 'right' ? '' : ' err') }, done === 'right' ? h('p', null, '✓ Right. ' + L.why[0])
          : [h('p', null, h('b', null, 'Not quite. '), mine && L.a.includes(mine) ? L.why[L.a.indexOf(mine)] : ''), h('p', null, h('b', null, 'Best answer: '), L.why[0])]),
        h('p', { class: 'small muted' }, L.learn),
        h('button', { class: 'btn', type: 'button', onclick: next }, g.i + 1 < room.locks.length ? 'Next' : 'Finish'));
    } else if (done) {
      card.append(h('div', { class: 'msg' + (done === 'right' ? '' : ' err') }, done === 'right' ? '✓ ' + (id === 'closing' ? 'Unlocked. ' : 'Right. ') : 'Not quite. ', L.learn),
        h('button', { class: 'btn', type: 'button', onclick: next }, g.i + 1 < room.locks.length ? 'Next' : 'Finish'));
    } else if (L.n != null) {
      const inp = h('input', { type: 'number', step: '0.01', inputmode: 'decimal', 'aria-label': 'Your answer in dollars' });
      card.append(h('div', { class: 'row' }, h('span', null, '$'), inp, h('button', { class: 'btn', type: 'button', onclick: () => {
        if (inp.value === '') return toast('Type a number first');
        if (Math.abs(+inp.value - L.n) < 0.005) reveal(true); else if (id !== 'whatifs') toast('Not quite. Try again, or take a hint.'); else reveal(false); } }, 'Check')));
    } else if (L.order) {
      const opts = mix(L.order, g.i + 3), picked = g.picked;
      card.append(h('ol', { class: 'rw-order' }, picked.map(x => h('li', null, x))),
        h('div', { class: 'row' }, opts.filter(x => !picked.includes(x)).map(x => h('button', { class: 'btn ghost sm', type: 'button', onclick: () => {
          if (L.order[picked.length] === x) { picked.push(x); if (picked.length === L.order.length) { g.picked = []; reveal(true); } else A.route(); }
          else { picked.length = 0; toast('Not that one yet. Start over from the first step.'); A.route(); } } }, x))));
    } else {
      card.append(h('div', { class: 'rw-choices' }, mix(L.a, g.i + (id === 'closing' ? 1 : 7)).map(x => h('button', { class: 'btn ghost', type: 'button', onclick: () => {
        picks[g.i] = x; if (x === L.a[0]) reveal(true); else if (id !== 'whatifs') toast('Not quite. Try again, or take a hint.'); else reveal(false); } }, x))));
    }
    if (!done && L.hint) card.append(g.hints[g.i] ? mentor(L.hint[0], L.hint[1])
      : h('button', { class: 'btn quiet sm', type: 'button', onclick: () => { g.hints[g.i] = true; g.stars = Math.max(1, g.stars - 1); A.route(); } }, '💡 Hint from ' + WHO[L.hint[0]] + ' (costs a star)'));
    v.append(card);
  }
  // Record a finished room in the week. Called when the last answer is in, not only on Finish (round 14, zv90: "5 of 5"
  // on screen, but the scorecard said "What-ifs not tried" because Finish was never tapped).
  function keep(id, g, p) {
    const secs = Math.round((Date.now() - g.start) / 1000), best = id !== 'whatifs' ? g.stars : g.right;
    const fresh = !g.won;
    if (fresh) { g.won = true; g.wonAt = Date.now(); g.secs = secs; }
    // Record it on every draw of the results until it is really in the week (round 5: a 5 of 5 vanished after a reload,
    // when the first save was overwritten or the week wasn't found at that moment).
    if (p) { const r = wk(p).rooms[id] = wk(p).rooms[id] || {};
      if (fresh || !(r.best >= best) || !r.at || Date.parse(r.at) < g.wonAt - 1000) {
        if (fresh || !r.at || Date.parse(r.at) < g.wonAt - 1000) { r.at = new Date(g.wonAt).toISOString(); r.tries = (r.tries || 0) + 1; }
        r.best = Math.max(r.best || 0, best); r.secs = r.secs ? Math.min(r.secs, g.secs) : g.secs; A.save(); } }
  }
  function finish(v, id, room, g, p) {
    keep(id, g, p);
    const mins = Math.floor(g.secs / 60) + ':' + String(g.secs % 60).padStart(2, '0');
    v.append(h('div', { class: 'card rw-win' + (id === 'closing' ? ' rw-dark' : '') }, h('h2', null, id === 'closing' ? '🌙 Lights out.' : id === 'sale' ? '🧾 First sale, done right.' : (g.right >= 4 ? '⚡ Handled.' : '⚡ Good practice.')),
      h('p', null, id === 'sale' ? 'Right total, right change, counted back so nobody can argue, a scam stopped and a return handled kindly. The real register\'s buttons are on the store\'s register guide; the thinking is the same.' : id === 'closing' ? 'The drawer\'s right, Lori gets her call, the reorder makes money, everyone\'s safe and the alarm is set. The store is ready for tomorrow.'
        : g.right + ' of 5 right. ' + (g.right >= 4 ? 'That passes day 6\'s check.' : 'Four right passes day 6\'s check. Go again any time.')),
      h('p', { class: 'rw-head' }, id !== 'whatifs' ? '★'.repeat(g.stars) + '☆'.repeat(5 - g.stars) + ' · ' + mins : g.right + ' of 5 · ' + mins),
      p ? null : h('p', { class: 'small' }, 'Practice only: start a week on the challenge page to keep your scores.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => { delete run[id]; A.route(); } }, 'Play again'), h('a', { class: 'btn ghost', href: '#/runweek' + (p ? '/' + p.id : '') }, 'Back to the week'))));
  }

  // ---------- results card and certificate ----------
  function findPlan() { const id = A.param(); return weekPlans().concat(R.plans().filter(p => p.track === 'week')).find(p => p.id === id) || myWeek(); }
  function cardView(v) {
    const p = findPlan(); if (!p) { v.append(head('Training', 'Results card', 'Start a week first.'), h('a', { class: 'btn', href: '#/runweek' }, A.VIEWS.runweek.t)); return; }
    const sc = score(p), store = A.site().name;
    v.append(head('Training', 'Results card', 'For sharing. ' + (wk(p).share.name ? 'Shows ' + p.who + '\'s name (they said yes).' : 'No name on it unless they say yes on the challenge page.')));
    const card = h('div', { class: 'card rw-card' }, h('span', { class: 'eyebrow' }, 'Run the store in a week · ' + store), h('h2', null, shownName(p)),
      h('p', { class: 'rw-head' }, (sc.solo ? '✅ Ran the store alone' : 'Day ' + (dayOf(p) + 1) + ' of 7') + ' · ' + sc.grade),
      h('ul', null, sc.rows.filter(r => r.k !== 'drawer' || r.pct != null).map(r => h('li', null, h('b', null, r.t + ': '), r.v))));
    const text = shownName(p) + ' · Run the store in a week at ' + store + ': ' + (sc.solo ? 'ran the store alone. ' : 'day ' + (dayOf(p) + 1) + ' of 7. ') + sc.rows.filter(r => ['checks', 'calls', 'rooms'].includes(r.k)).map(r => r.t + ' ' + r.v).join('; ') + '.';
    v.append(card, h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: () => picture(p, sc, store) }, 'Save as a picture'),
      h('button', { class: 'btn ghost', type: 'button', onclick: async () => { try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied'); } } catch (e) { /* closed the share sheet */ } } }, 'Share the words')));
  }
  function picture(p, sc, store) {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1080; const x = c.getContext('2d');
    x.fillStyle = '#1F3A2E'; x.fillRect(0, 0, 1080, 1080); x.fillStyle = '#FBF3E4'; x.fillRect(60, 60, 960, 960);
    x.fillStyle = '#C8842A'; x.fillRect(60, 60, 960, 18);
    x.fillStyle = '#1F3A2E'; x.font = 'bold 34px Georgia, serif'; x.fillText('RUN THE STORE IN A WEEK', 110, 160);
    x.font = '30px Georgia, serif'; x.fillText(store.slice(0, 40), 110, 210);
    x.font = 'bold 72px Georgia, serif'; x.fillText(shownName(p).slice(0, 22), 110, 320);
    x.fillStyle = sc.solo ? '#2E6B3F' : '#8A5A1C'; x.font = 'bold 44px Georgia, serif'; x.fillText((sc.solo ? 'Ran the store alone' : 'Day ' + (dayOf(p) + 1) + ' of 7') + '  ·  ' + sc.grade, 110, 400);
    x.fillStyle = '#1F3A2E'; x.font = '32px Georgia, serif';
    sc.rows.filter(r => r.k !== 'drawer' || r.pct != null).slice(0, 8).forEach((r, i) => { x.fillText(r.t + ': ' + r.v, 110, 490 + i * 58); });
    x.font = 'italic 26px Georgia, serif'; x.fillText('Anyone coming in can run it.', 110, 980);
    c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'run-the-store-week.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
  }
  function certView(v) {
    const p = findPlan(); const w = p && wk(p);
    if (!p || !(w.solo && w.solo.ok)) { v.append(head('Training', 'Certificate', 'The certificate comes after the solo day passes.'), h('a', { class: 'btn', href: '#/runweek' + (p ? '/' + p.id : '') }, 'Back to the week')); return; }
    const sc = score(p), signed = (A.skills ? A.skills.TASKS.filter(t => Math.max(...[p.who].concat(A.skills.people().filter(n => A.samePerson(n, p.who))).map(n => A.skills.levelOf(n, t[0]))) >= 3).map(t => t[1]) : []);
    v.append(h('div', { class: 'card rw-cert' }, h('p', { class: 'eyebrow' }, A.site().name),
      h('h1', null, 'Ran the store alone'), h('p', { class: 'rw-head' }, p.who),
      h('p', null, 'Learned the store in a week with no experience required, passed ' + sc.np + ' of 7 daily checks, and ran a full day alone on ' + A.fmtDate(w.solo.at.slice(0, 10)) + '.'),
      signed.length ? h('p', null, h('b', null, 'Can do alone: '), signed.join(', ')) : null,
      h('p', { class: 'small' }, 'Signed off by ' + (w.solo.by || 'the owner') + '.')),
      h('div', { class: 'row noprint' }, h('button', { class: 'btn', type: 'button', onclick: () => window.print() }, 'Print')));
  }

  // Today needs nothing extra: "Do this next" already shows the week's next job (Day N of 7) from the First days track.

  A.register({ id: 'handover', views: {
    runweek: { get t() { return A.noCounter && A.noCounter() ? 'Run a day alone in a week' : 'Run the store in a week'; }, ic: '🏁', render: view, area: 'people', group: 'Training and files' },
    room: { t: 'Practice room', ic: '🌙', render: roomView, hidden: true },
    weekcard: { t: 'Results card', ic: '🏁', render: cardView, hidden: true },
    weekcert: { t: 'Certificate', ic: '🏁', render: certView, hidden: true },
  } });
  if (A.addScreenTips) A.addScreenTips({
    runweek: 'One part of the store a day. Tap "I had to ask the owner" every time you do: each one shows what to write down next.',
    room: 'Made-up numbers: nothing real changes. A hint costs a star in Closing Time; What-ifs just counts right answers.',
  });
  if (window.SSWhy) Object.assign(SSWhy.screens, { runweek: ['If anyone coming in can run the store with this app, it no longer depends on one person, and you can finally step away.', 'training'] });
  if (window.SSBasicsData) SSBasicsData.learnAt = Object.assign(SSBasicsData.learnAt || {}, { runweek: ['skills'] });
  // Home's "Do this next" card offers it too (round 3: four of four bots only found it on the challenge page).
  const askHere = near => { const p = myWeek(); if (p) askBox(near.closest('main') || document.body, p, near); };
  const logAsk = (why, gap) => { const p = myWeek(); if (p) ask(p, why, gap); }; // I need the owner (frontdesk.js) counts here too
  // Everything that puts a question on the owner's list (Ask, Something else, I need the owner) counts once too.
  if (A.knowAsk && !A.knowAsk.week) { const kAsk = A.knowAsk; A.knowAsk = (q, ...r) => { const out = kAsk(q, ...r); logAsk(q); return out; }; A.knowAsk.week = true; }
  // Day 5 "Read today's numbers" ticks itself when the numbers are passed on from the count-out (round 20, zv113, zv108).
  const tickJob = id => { const p = myWeek(); if (p) { p.done = p.done || {}; if (!p.done[id]) { p.done[id] = new Date().toISOString(); A.save(); } } };
  A.runWeek = { DAYS, ROOMS, score, passed, wk, myWeek, askHere, logAsk, tickJob, drawerStats };
})();
