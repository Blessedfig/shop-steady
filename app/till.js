// Cash drawer (till) and safe.
//   - Per shift: whoever runs the register counts the drawer in (the set starting float), logs paid-outs and safe
//     drops during the shift, and counts it out at the end. The app works out what should be there:
//       counted in + cash sales from the register - cash refunds - paid-outs - drops
//     and shows over or short for that person's shift. Beyond the allowed amount, managers and the owner are told.
//   - Counting in and out is required for employees: store mode won't clock someone out while they still hold the
//     drawer. For the owner it is optional.
//   - Only someone who passed Cash training can count a drawer in.
//   - Safe log (store manager and owner): drops waiting to be checked, deposits to the bank, other money out and
//     safe counts. It is a private area in the database (supabase/private-areas.sql), so staff phones never get it.
//   - Quick close (some stores don't count every shift): the owner or manager can switch it on. Nobody counts in. At closing the float stays in the
//     drawer, the rest goes in a dated envelope, and one typed amount is checked against the register's cash. The
//     float itself is counted once a week, and a full count is one tap away. It saves a normal finished shift
//     (quick: true), so Drawer counts, the Safe log and over/short all keep working.
// Shopify POS does its own cash tracking too; this keeps the per-person record and the paper trail around it.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, uid } = A;
  const S = () => A.state();
  const MGR = ['manager', 'owner'];
  // Round 23 (zv124): a wrong-change claim written down this shift, next to an over drawer, so the two agree.
  // Council r39: the advice only when the overage matches the claim; otherwise say they don't match.
  // The database keeps other people's counts from a login below manager: those come without the money details, so there is no
  // result to show. It must never read as "balanced" (Dec 24).
  const known = x => !!x && x.diff != null && Number.isFinite(+x.diff);
  const WITH_MGR = 'the result is with the manager';
  const claimNote = o => {
    if (!known(o)) return null;
    const hb = (S().handbook || {})[S().site] || {},
      cs = (hb.awayLog || []).filter(
        x => x.sit === 'wrongchange' && x.by === o.who && !x.undone && x.at >= o.inAt && x.at <= o.closeAt,
      );
    if (!cs.length || Math.abs(o.diff) < 0.005) return null;
    const st = ((S().till || {}).sites || {})[S().site] || {},
      allow = Math.max(+st.allow || 0, 0.5),
      amt = cs.reduce((n, x) => n + (+x.amt || 0), 0),
      head = h(
        'b',
        null,
        'You wrote down ' +
          (cs.length > 1 ? cs.length + ' wrong-change claims' : 'a wrong-change claim') +
          ' this shift' +
          (amt ? ' (' + money(amt) + ')' : '') +
          '. ',
      ),
      link = h('a', { href: '#/away/wrongchange' }, 'The wrong-change answer');
    if (o.diff < 0)
      return h(
        'p',
        { class: 'msg' },
        head,
        'The drawer is short, so the count does not back the claim. Do not pay anything back; tell the owner. ',
        link,
      );
    if (amt && Math.abs(o.diff - amt) > allow)
      return h(
        'p',
        { class: 'msg' },
        head,
        'The drawer is ' + money(o.diff) + ' over, which does not match. Do not pay it back yet; tell the owner. ',
        link,
      );
    return h(
      'p',
      { class: 'msg' },
      head,
      'The drawer is ' +
        money(o.diff) +
        ' over' +
        (amt ? ', about the same' : '') +
        '. The store rule: if the drawer is over by about that amount, the store pays them back. Put ' +
        money(amt || o.diff) +
        ' aside with their name and number, and tell the owner. ',
      link,
    );
  };
  // the owner's make-it-right limit (Need a decision? limits), for wrong-change claims (council r49)
  const compLim = () => {
    const l = ((((S().handbook || {})[S().site] || {}).away || {}).lim || {}).comp;
    return l != null ? +l || 0 : (window.SSReferee && SSReferee.LIMIT_DEFAULTS.comp) || 0;
  };
  const dayStart = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  };
  // Round 37 (zv182, zv176, zv139; council r78): a cash sale after the drawer was counted out had no home, so the
  // next count-in came out over with nothing to explain it. It is saved on tonight's count, in its own envelope.
  // council r79: short numbered steps; the envelope goes with the deposit only when that night had one.
  const lateList = o => [
    'Ring it on the register as usual and give change from the drawer.',
    'Take the sale amount back out of the drawer, so the drawer stays as you counted it.',
    'Put it in its own envelope (date, amount, your initials), ' +
      (o && o.toSafe > 0 ? 'with the deposit envelope.' : 'where the owner keeps the deposit.'),
  ];
  const lateText = o =>
    lateList(o)
      .map((t, i) => i + 1 + '. ' + t)
      .join(' ');
  const lateSum = o => (o.late || []).reduce((n, x) => n + (+x.amt || 0), 0);
  const lateCard = o => {
    const amt = h('input', {
        type: 'text',
        inputmode: 'decimal',
        'aria-label': 'Late cash sale amount',
        placeholder: '$',
      }),
      nt = h('input', {
        type: 'text',
        'aria-label': 'What was sold (optional)',
        placeholder: 'What was sold (optional)',
      }),
      done = (o.late || []).length
        ? h(
            'p',
            { class: 'msg latedone', role: 'status' },
            h('b', null, 'Late cash sales after count-out: ' + money(lateSum(o)) + '. '),
            // round 38 (zv186): the note typed with it was never shown
            o.late.map(x => money(x.amt) + ' at ' + A.fmtTime(x.at) + (x.note ? ' (' + x.note + ')' : '')).join(', ') +
              '. ',
            'In its own envelope next to the deposit envelope, not in the drawer. The next count-in sees it.',
          )
        : null;
    return h(
      'details',
      { class: 'card tilllate', open: location.hash === '#/till/late' || !!done },
      h('summary', null, 'Sold something for cash after counting out?'),
      done,
      h(
        'ol',
        { class: 'small' },
        lateList(o).map(t => h('li', null, t)),
      ),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'f' }, 'Amount', amt),
        h('label', { class: 'f' }, 'Note', nt),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              const v = Math.round(parseFloat(String(amt.value).replace(/[$,\s]/g, '')) * 100) / 100;
              if (!(v > 0)) return toast('Type the amount of the late cash sale');
              (o.late = o.late || []).push({ amt: v, at: new Date().toISOString(), by: A.me(), note: nt.value.trim() });
              A.save();
              toast('Added: ' + money(v) + ' late cash sale. Keep it in its own envelope.');
              A.route();
            },
          },
          'Add a late cash sale',
        ),
      ),
    );
  };
  // council r91: the count-in warning lives outside the drawing, so a redraw can't wipe it (keyed to the counted total)
  let inOffState = null;
  // council r91: "Picked up where you left off" only for a draft from before this page load or from before leaving the
  // drawer screen, never after a redraw of the same screen
  const oldDrafts = new Set();
  const markDrafts = () => {
    try {
      A.storeKeys()
        .filter(k => k.startsWith('ss-till-'))
        .forEach(k => oldDrafts.add(k));
    } catch (e) {}
  };
  markDrafts();
  window.addEventListener('hashchange', e => {
    if (/#\/till/.test(e.oldURL || '') && !/#\/till/.test(location.hash)) markDrafts();
    if (location.hash !== '#/till/out') outJumped = false;
    if (!/#\/till/.test(location.hash)) inJust = null;
  });
  let outJumped = false; // #/till/out jumps to the count-out once per visit
  // Anchor 20 (a12): right after "Drawer started. It matches." the screen jumped to the empty count-out form. The
  // drawer just counted in keeps the count-out folded (30 minutes, or until this page is left) unless it is closing time.
  let inJust = null;
  let justFinished = null; // the shift just counted out: its result gets the focus once (round 23, zv124)
  const ringsHere = () => !!A.registerKind && A.registerKind() === 'none';
  const DENOMS = [
    ['b100', 100, '$100 bills'],
    ['b50', 50, '$50 bills'],
    ['b20', 20, '$20 bills'],
    ['b10', 10, '$10 bills'],
    ['b5', 5, '$5 bills'],
    ['b1', 1, '$1 bills'],
    // Wave 4 (zv282): "2" typed in Quarters meant $2. Coin boxes say they take a count, and each row shows its dollars.
    ['c25', 0.25, 'Quarters (how many)'],
    ['c10', 0.1, 'Dimes (how many)'],
    ['c5', 0.05, 'Nickels (how many)'],
    ['c1', 0.01, 'Pennies (how many)'],
    ['roll', 1, 'Rolled coins ($ total)'],
  ];
  const r2 = n => Math.round(n * 100) / 100;

  // What was in the drawer at a count-in, as counted (cash paid out before the count is on its own list, not in the float)
  const counted = x => r2(+x.inTotal - (+x.inHeld || 0));
  const asking = st => !!st.floatAsk || st.float == null;
  // the count the float comes from, while nobody has typed one in Drawer settings
  const floatCount = st =>
    (st.sessions || []).find(x =>
      st.floatFrom
        ? x.id === st.floatFrom && x.inTotal != null
        : asking(st) && x.inCount && !x.noCountIn && counted(x) > 0,
    );
  const floatOf = st => {
    const x = floatCount(st);
    return x ? counted(x) : st.float == null ? 150 : +st.float;
  };
  function T() {
    const s = S();
    s.till = s.till || {};
    const t = s.till;
    t.sites = t.sites || {};
    const st = (t.sites[s.site] = t.sites[s.site] || {});
    // floatAsk: nobody has said what the drawer starts with (150 is only a stand-in). The first count becomes it, and
    // floatFrom keeps which count, so putting that count right puts the float right too. Only a manager's or the owner's
    // login may save settings: any other works the float out from the count each time (floatOf) and writes nothing.
    // (It used to write it, the server put it back, and "Not changed: the drawer settings" came up on every screen.)
    const keep = !A.lowLogin() && A.RANK[s.tier] >= A.RANK.manager;
    if (keep && st.float == null) {
      st.float = 150;
      st.floatAsk = true;
    }
    st.cap = st.cap == null ? 300 : st.cap;
    st.allow = st.allow == null ? 5 : st.allow;
    st.sessions = st.sessions || [];
    if (keep) {
      const c1 = floatCount(st);
      if (c1) {
        st.float = floatOf(st);
        st.floatFrom = c1.id;
        delete st.floatAsk;
      }
    }
    t.trained = t.trained || {};
    return st;
  }
  // typed by a manager or the owner: from now on it is theirs, not the first count's
  const setFloat = (st, v) => {
    if (asking(st) || Math.abs(floatOf(st) - v) > 0.004) delete st.floatFrom;
    delete st.floatAsk;
    st.float = v;
  };
  const SAFE = () => {
    const s = S();
    s.safe = s.safe || {};
    const sf = (s.safe[s.site] = s.safe[s.site] || {});
    sf.log = sf.log || [];
    sf.checked = sf.checked || {};
    return sf;
  };

  // who is acting: the person tapped in on the store tablet, or the signed-in person's level
  const tapped = () => {
    return A.whoNow();
  };
  const teamHere = () => (S().shifts && S().shifts.team && S().shifts.team[S().site]) || [];
  const actor = () => {
    const k = tapped();
    if (k) {
      return { n: k.n, tier: A.levelOf(k) };
    }
    return { n: A.me(), tier: S().tier };
  };
  const touch = () => {
    const k = S().kioskWho;
    if (k) {
      k.at = Date.now();
      A.save(true);
    }
  }; // counting takes a while: keep them tapped in
  const isMgr = () => MGR.includes(actor().tier);
  // The list steps that counting here ticks. Some kinds of store just say "Count the drawer" (sky: it stayed open all night).
  const COUNT_STEP = {
    open: /drawer in|count .*\bin\b|^count (the |your )?(cash )?(drawer|till|register)\b(?! out)/i,
    close: /drawer out|count .*\bout\b|^count (the |your )?(cash )?(drawer|till|register)\b(?! in)/i,
  };
  const canSet = () => isMgr() && !A.lowLogin(); // reviews and drawer settings: the tablet's own login can't save them
  // Anchor 11 (a08): a manager's drawer note goes to the owner, not "the manager" (themselves)
  const noteFor = () =>
    actor().tier === 'owner'
      ? 'Note (kept with the count)'
      : actor().tier === 'manager'
        ? 'Note for the owner'
        : 'Note for the manager';
  // Training is saved under the login's name ("Kayla Berg"), the time clock uses the team name ("Kayla"): match either.
  const first = x =>
    String(x || '')
      .split(' ')[0]
      .toLowerCase();
  const firstName = x =>
    String(x || '')
      .replace(' (sample)', '')
      .split(' ')[0]; // for showing
  const trained = n =>
    !!T() &&
    (!!S().till.trained[n] || Object.keys(S().till.trained).some(k => S().till.trained[k] && A.samePerson(k, n)));
  const openSession = () => T().sessions.find(x => !x.closeAt);
  // Dec 27 anchor 12 (a12): "Cash sales on the register" with no word on where that number is. A short fold under the box.
  // Anchor 18 (a12): count-out had two folds of help. One "Where do I find this? ›" holds it all (more: extra lines).
  const whereCash = (regKind, more) =>
    h(
      'details',
      { class: 'small wherecash' + (more ? ' readreg' : '') },
      h('summary', null, 'Where do I find this? ›'),
      regKind === 'own'
        ? null
        : h(
            'ol',
            null,
            (regKind === 'shopify' && (!A.registerPicked || A.registerPicked()) // fixw36: Shopify steps only once it is picked
              ? [
                  'On the register (Shopify POS), open Cash tracking from the menu (some stores have it on the home screen).',
                  "Open today's open session. It shows Cash sales and Cash refunds.",
                  'Type those numbers here.',
                ]
              : [
                  "On the register, open its end-of-day or cash report for today's shift.",
                  'Find the cash sales and the cash refunds.',
                  'Type those numbers here.',
                ]
            )
              // Anchor 20 (a08): a manager was told to ask a manager. The owner sees no "ask" line.
              .concat(
                actor().tier === 'owner'
                  ? []
                  : isMgr()
                    ? ["Can't find it? Ask the owner."]
                    : ["Can't find it? Ask a manager or the owner."],
              )
              .map(t => h('li', null, t)),
          ),
      ...(more || []),
    );
  // Wave 3 (#22): the owner marks the team name as trained; on your own login, your team name counts too.
  const trainedNow = n =>
    trained(n) || (n === A.me() && !tapped() && !!window.SSShifts && !!SSShifts.meName && trained(SSShifts.meName()));
  // Wave 3 (zv277, zv274): a drawer is saved under the login's name ("Shift lead", "Kayla Berg"), but the clock card
  // uses the team name ("Kayla"), so Home missed a count-out and Clock out missed an open drawer. On the signed-in
  // person's own clock (self), the login's name counts as theirs too.
  const isWho = (w, n, self) => !!w && (w === n || (!!self && w === A.me()));
  // Wave 6 (zv302, council A7): one name per person on Drawer counts. A login name ("Max Ruiz") becomes the team name
  // ("Max"): the signed-in person's own team name, or the one team member with that first name.
  const oneName = n => {
    const t = teamHere();
    if (!n || t.some(p => p.n === n)) return n;
    const m = n === A.me() && window.SSShifts && SSShifts.meName ? SSShifts.meName() : '';
    if (m && t.some(p => p.n === m)) return m;
    const f = t.filter(p => first(p.n) === first(n));
    return f.length === 1 ? f[0].n : n;
  };
  // who clocked in on a day (team names): a late count or a reason belongs to them, not to whoever typed it
  const workedOn = d => [
    ...new Set(
      (((S().shifts || {}).punches || {})[S().site] || [])
        .filter(p => p.in && A.isoDay(new Date(p.in)) === d)
        .map(p => oneName(p.who)),
    ),
  ];
  const dayOwners = (d, by) => (workedOn(d).length ? workedOn(d) : [oneName(by)]);
  // Over or short at count-out: what to do, right where it shows (bot playtest round 2: "the screen that told me didn't
  // tell me what to do"), and a note the manager sees.
  // Round 20 (zv113, zv108, council r31): Day 5's "share today's numbers" had nowhere to go. Right after count-out the
  // numbers are written out, ready to pass on to the owner and the next shift (Note for next shift), in one tap.
  function shareNums(x) {
    if (!A.handoffAdd || !known(x)) return null;
    if (x.shared) {
      const n = (A.state().handoff || []).find(y => y.id === x.sharedId),
        seen = n ? Object.keys(n.seen || {}).filter(k => k !== n.by) : [];
      return h(
        'p',
        { class: 'small', role: 'status' },
        (A.offline && A.offline.notSent('handoff', x.sharedId) // pass 3 (p05): not sent yet is said so
          ? "Today's numbers are saved on " +
            A.offline.where() +
            '. The owner and the next shift see them once they send.'
          : "✓ Today's numbers passed on. The owner and the next shift see them on Today.") +
          (seen.length ? ' Seen by ' + seen.join(', ') + '.' : ' Not seen yet.'),
      );
    }
    const line =
      'Cash sales ' +
      money(x.sales || 0) +
      (x.refunds ? ', cash refunds ' + money(x.refunds) : '') +
      '. Drawer ' +
      (Math.abs(x.diff) < 0.005 ? 'balanced' : money(Math.abs(x.diff)) + (x.diff > 0 ? ' over' : ' short')) +
      '.' +
      (A.rushNums ? A.rushNums() : ''); // fixp4 (p10): store credit, refunds waiting, calls to make
    const extra = h('input', {
      maxlength: '200',
      placeholder: "Last week's same day, if a manager told you",
      'aria-label': "Last week's same day (optional)",
    });
    return h(
      'div',
      { class: 'sharenums' },
      h('p', null, h('b', null, "Today's numbers: "), line),
      // Wave 4 (zv282): "Pass on" and "Last week" meant nothing to a new clerk. One line explains both.
      h(
        'p',
        { class: 'small muted' },
        'Optional. "Pass on" puts these numbers in the Note for the next shift, so the owner and the next person see them. Fill in last week only if a manager told you the number.',
      ),
      h('label', { class: 'f' }, "Last week's same day (optional)", extra),
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            // Anchor 4 (a12): the first tap looked like nothing happened. The saved count is read fresh, the button turns
            // into the ✓ line at once, and a second tap (or a note already passed on) adds nothing.
            const live = (T().sessions || []).find(y => y.id === x.id) || x;
            if (!live.shared) {
              // Anchor 19 (a10): a blank last week wrote words under the clerk's name they never said. Blank: left out.
              const nums = line + (extra.value.trim() ? ' Last week: ' + extra.value.trim() : '');
              let n = (A.state().handoff || []).find(
                y =>
                  y.site === S().site &&
                  y.by === A.me() &&
                  y.numbers === nums &&
                  Date.now() - Date.parse(y.at) < 12 * 36e5,
              );
              try {
                n = n || A.handoffAdd({ numbers: nums });
              } catch (e) {
                console.error(e);
              }
              if (!n) return toast("Couldn't pass them on. Try again, or write them in Note for next shift.");
              live.shared = new Date().toISOString();
              live.sharedId = n.id;
              if (A.offline) A.offline.label("Today's numbers");
              if (A.runWeek && A.runWeek.tickJob) A.runWeek.tickJob('wnum');
              A.save();
            }
            if (live !== x) Object.assign(x, { shared: live.shared, sharedId: live.sharedId });
            const box = document.querySelector('main .sharenums'),
              done = shareNums(live);
            if (box && done) box.replaceWith(done);
            else A.route();
          },
        },
        "Pass on today's numbers",
      ),
    );
  }
  // Wave 4 (zv282, council r122 #21): Count out now on Clock out comes here (#/till/out). Once the count is saved, one
  // big button clocks out (own phone) or goes back to the clock (PIN tablet).
  const tillBack = () => {
    try {
      const b = JSON.parse(sessionStorage.getItem('ss-till-back') || 'null');
      return b && Date.now() - b.at < 2 * 36e5 ? b.h : null;
    } catch (e) {
      return null;
    }
  };
  // Dec 27 anchor 14 (a11): on the store tablet it went Home still clocked in. It now clocks out through the same
  // function as Home's Clock out (shifts.js A.clockOutNow): the tablet locks and says "Clocked out at … Locked."
  function clockOutNow() {
    const back = tillBack();
    if (!back || !(A.clockOutWho && A.clockOutWho())) return null;
    return h(
      'p',
      null,
      h(
        'button',
        {
          class: 'btn big clockoutnow',
          type: 'button',
          onclick: e => {
            const r = A.clockOutNow(e.currentTarget.parentNode, { home: true });
            if (r === null) location.hash = back; // nobody tapped in any more: the clock page asks for the PIN
            if (r === '')
              try {
                sessionStorage.removeItem('ss-till-back');
              } catch (err) {}
          },
        },
        'Clock out now',
      ),
    );
  }
  function offNote(x) {
    const n = h('input', {
      type: 'text',
      maxlength: '200',
      placeholder: 'e.g. gave change for a $20 as a $10?',
      'aria-label': 'What might have happened',
    });
    return h(
      'div',
      null,
      offNoNote(x)
        ? h(
            'p',
            { class: 'msg warn offask' },
            'Please explain: off by more than ' +
              money(T().allow) +
              '. Write what might have happened below. The owner sees this shift with or without a note.',
          )
        : '',
      // Wave 10 (zv336 #6): within the limit the count is done and fine, so no "count it again" steps.
      Math.abs(x.diff || 0) > (T().allow || 0) + 0.004
        ? h(
            'ol',
            { class: 'small' },
            h('li', null, 'Count it again, bill by bill. A miscount is the most common cause.'),
            h('li', null, "Still off? Don't add your own money or take any out to make it match."),
            h('li', null, 'Write what might have happened. Small differences happen; the note is what matters.'),
          )
        : h('p', { class: 'small muted' }, 'Know why? A short note helps the owner. Not needed.'),
      x.staffNote || x.outNote
        ? h('p', { class: 'small' }, '✓ Your note: ' + (x.staffNote || x.outNote))
        : h(
            'div',
            { class: 'row' },
            n,
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  if (!n.value.trim()) return n.focus();
                  x.staffNote = n.value.trim().slice(0, 200);
                  A.save();
                  toast('Note saved. A manager sees it with this shift.');
                  A.route();
                },
              },
              'Save note',
            ),
          ),
      // round 49 (zv230, council r104): the link opened the general decision list; the rule itself is shown here now
      (() => {
        const R = window.SSReferee,
          mine = A.storeRules && A.storeRules().find(r => r.sid === 'drawer'),
          start = R && R.RULES && R.RULES.find(r => r[0] === 'drawer'),
          t = mine ? mine.rule : start ? start[2] : '';
        return h(
          'p',
          { class: 'small drawrule' },
          t ? h('b', null, mine ? "The owner's rule: " : 'Starter rule: ') : '',
          t ? t + ' ' : '',
          h('a', { href: '#/rules' }, t ? 'All store rules ›' : "The owner's rules ›"),
        );
      })(),
    );
  }
  // Round 52 (zv241, council r108): a count-out typed wrong had no way back (count-in has one). For 15 minutes, before
  // any late cash or next count-in, the person who counted can recount once; the first figure and both times are kept.
  function recountOut(o) {
    const st = T();
    const end = new Date(new Date(o.closeAt).getTime() + 15 * 60000);
    if (o.recountOut)
      return h(
        'p',
        { class: 'small recounted' },
        'Recounted: first count ' +
          money(o.recountOut.was) +
          ' at ' +
          A.fmtTime(o.recountOut.wasAt) +
          ', recount ' +
          money(o.outTotal) +
          ' at ' +
          A.fmtTime(o.recountOut.at) +
          '. The owner sees both.',
      );
    // Dec 27 (a10): the recount closes when the counter clocks out (the owner or a manager can still review the count)
    const gone = () => (window.SSShifts && SSShifts.outSince ? SSShifts.outSince(o.closedBy, o.closeAt) : '');
    if (
      !known(o) ||
      o.closedBy !== actor().n ||
      gone() ||
      Date.now() > end ||
      (o.late || []).length ||
      st.sessions.some(x => x !== o && x.inAt > o.closeAt)
    )
      return null;
    const box = h('input', {
      type: 'number',
      min: '0',
      step: '0.01',
      inputmode: 'decimal',
      'aria-label': 'Recounted total, in dollars',
    });
    return h(
      'details',
      { class: 'small recountout' },
      h('summary', null, 'Typed it wrong? Recount (until you clock out or ' + A.fmtTime(end.toISOString()) + ')'), // anchor 18 (a10): clocking out closes it too
      h(
        'label',
        { class: 'f' },
        o.quick ? 'The envelope plus what stays in the drawer, together ($)' : 'What the drawer really holds ($)',
        box,
      ),
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: e => {
            const v = r2(+box.value);
            if (box.value.trim() === '' || !(v >= 0)) return box.focus();
            // Dec 27 anchor 14 (a10): a big change asks first, and on the store tablet the recount needs the PIN of
            // the person who counted (or a manager's or the owner's) again, since anyone can walk up to it.
            const nd = r2(v - o.expected),
              say = d => (Math.abs(d) < 0.005 ? 'balanced' : money(Math.abs(d)) + (d > 0 ? ' over' : ' short'));
            if (
              Math.abs(nd - (o.diff || 0)) > (st.allow || 0) + 0.004 &&
              !confirm('Change ' + say(o.diff || 0) + ' to ' + say(nd) + '?')
            )
              return;
            const save = by => {
              o.recountOut = { was: o.outTotal, wasAt: o.closeAt, at: new Date().toISOString(), by: actor().n };
              o.recountOut.want = o.expected; // v396 security: the first over/short stays known (firstOff)
              if (by && by !== actor().n) o.recountOut.pin = by;
              if (gone()) o.recountOut.afterOut = gone(); // a screen left open: the owner is told (toReview)
              o.outTotal = v;
              o.diff = nd;
              o.left = Math.min(v, floatOf(st));
              o.toSafe = r2(v - o.left);
              A.save();
              toast('Recount saved: ' + money(v) + '. The owner sees the first count too.');
              A.route();
            };
            if (!(A.clockShared && A.clockShared())) return save();
            if (!A.pinAsk) return toast('Ask a manager to fix this count.');
            A.pinAsk(
              e.currentTarget,
              o.closedBy,
              [
                'To change a finished count on the store tablet, ' +
                  first(o.closedBy) +
                  ' or a manager types their PIN.',
              ],
              'PIN to recount',
              save,
            );
          },
        },
        'Save the recount',
      ),
    );
  }
  // A finished or running count changed on the store tablet needs the PIN of the person who counted (or a manager's)
  const withPin = (el, who, lines, save) => {
    if (!(A.clockShared && A.clockShared())) return save();
    if (!A.pinAsk) return toast('Ask a manager to fix this count.');
    A.pinAsk(el, who, lines, 'PIN to recount', save);
  };
  const dollars = label =>
    h('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', 'aria-label': label });
  const inWindow = o => new Date(new Date(o.inAt).getTime() + 15 * 60000);
  // Once, within 15 minutes and before any paid-out or drop, like the count-out. The owner may fix their own first count
  // for as long as the drawer is open.
  const canRecountIn = o =>
    !o.noCountIn &&
    !o.recount &&
    o.events.every(e => e.held) &&
    (Date.now() < +inWindow(o) || (!!o.firstIn && canSet()));
  // Fix a count-in typed wrong. The first figure, both times and who did it are kept, and a manager sees them.
  function recountIn(o) {
    const box = dollars('Recounted total, in dollars');
    return h(
      'details',
      { class: 'small recountin' },
      h(
        'summary',
        null,
        'Typed it wrong? Recount' +
          (Date.now() < +inWindow(o) ? ' (until ' + A.fmtTime(inWindow(o).toISOString()) + ')' : ''),
      ),
      h(
        'label',
        { class: 'f' },
        o.firstIn ? 'Starting cash, without any sales ($)' : 'What the drawer really held at the count ($)',
        box,
      ),
      h('p', { class: 'small muted' }, 'The first number stays on the record, and a manager sees both.'),
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: e => {
            const typed = r2(+box.value),
              v = r2(typed - (o.firstIn ? 0 : +o.inRung || 0)), // the cash rung up before the count is on its own
              was = counted(o);
            if (!box.value || !(typed >= 0)) return box.focus();
            if (Math.abs(v - was) < 0.005) return toast('That is the same number.');
            withPin(
              e.currentTarget,
              o.who,
              ['To change a count on the store tablet, ' + first(o.who) + ' or a manager types their PIN.'],
              by => {
                o.recount = { was: o.inTotal, wasAt: o.inAt, at: new Date().toISOString(), by: actor().n };
                if (by && by !== actor().n) o.recount.pin = by;
                o.inTotal = r2(v + (+o.inHeld || 0));
                if (o.firstIn) o.inWant = o.inTotal; // nothing to match: the first count is the starting cash
                A.save();
                toast(
                  o.firstIn
                    ? 'Recount saved. Your starting cash is now ' + money(v) + '.'
                    : Math.abs(o.inTotal - o.inWant) > 0.004
                      ? 'Recount saved.'
                      : 'Recount saved. It matches now.',
                );
                A.route();
              },
            );
          },
        },
        'Save the recount',
      ),
    );
  }
  const recountInLine = o =>
    !o.recount
      ? ''
      : 'Starting count changed' +
        (o.recount.by ? ' by ' + firstName(o.recount.by) : '') +
        ' at ' +
        A.fmtTime(o.recount.at) +
        ': first typed ' +
        money(r2(o.recount.was - (+o.inHeld || 0))) +
        ', then ' +
        money(inFirst(o)) +
        '.';
  // what the count-in said before any correction by a manager
  const inFirst = o => {
    const f = fixesOf(o).find(x => x.field === 'in');
    return r2((f ? f.was : o.inTotal) - (+o.inHeld || 0));
  };
  // Later than that the number can't be changed by the person who counted (a short drawer could be talked away). They can
  // say what it should have been: the count stays as typed, and a manager sees both and decides.
  const saysText = (o, who) =>
    (who ? who + ' says the starting count' : 'I think the starting count') +
    ' was typed wrong: it was ' +
    money(o.inSays.amt) +
    ', not ' +
    money(inFirst(o)) +
    '.';
  function startWrong(o) {
    if (o.noCountIn) return null;
    const now = canSet(); // the owner or a manager decides here; there is nobody else to wait for
    if (o.inSays && !now)
      return h(
        'p',
        { class: 'small startsaid' },
        'You wrote: starting count was ' +
          money(o.inSays.amt) +
          ', not ' +
          money(inFirst(o)) +
          '. A manager sees both numbers. Count out as usual.',
      );
    const box = dollars('What the starting count should have been, in dollars');
    return h(
      'details',
      { class: 'small startwrong' },
      h(
        'summary',
        null,
        now ? 'Was the starting count typed wrong? Fix it here' : 'Was the starting count typed wrong? Say so here',
      ),
      h('label', { class: 'f' }, 'Starting cash, without any sales ($)', box),
      h(
        'p',
        { class: 'small muted' },
        now
          ? 'It changes now. The first number stays on the record.'
          : 'The number you typed stays. A manager sees both and can put it right.',
      ),
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const v = r2(+box.value);
            if (!box.value || !(v >= 0)) return box.focus();
            if (now) return startIs(o, v);
            o.inSays = { amt: v, at: new Date().toISOString(), by: actor().n };
            A.save();
            toast('Saved with this drawer. A manager sees both numbers.');
            A.route();
          },
        },
        now ? 'Save' : 'Save it for the manager',
      ),
    );
  }
  // The owner or a manager says what the drawer started with: it counts from now on, and both numbers are kept.
  function startIs(o, v) {
    if (Math.abs(v - counted(o)) < 0.005) return toast('That is the same number.');
    addFix(o, 'in', r2(v + (+o.inHeld || 0)), 'the starting count was wrong');
    o.firstOk = new Date().toISOString();
    A.save();
    toast('Saved: this drawer started with ' + money(v) + '.');
    A.route();
  }
  const rungSay = o => money(o.inRung) + ' of it is cash rung up here before the count, so it counts as sales.';
  // Cash rung up in this app before a count-in, since the last count-out today (or this morning). It is in the drawer
  // when it is counted, so it is taken off the starting cash, and the count-out asks for the cash from that same moment:
  // each sale counts once, however close to the count-in it was rung up.
  function rungBefore(prev) {
    if (!ringsHere() || !A.registerCash || (prev && lateSum(prev) > 0)) return { amt: 0 }; // a late sale has its envelope
    const from = prev && prev.closeAt > dayStart() ? prev.closeAt : dayStart(),
      c = A.registerCash(from);
    return { amt: c ? r2(c.sales - c.refunds) : 0, from };
  }
  // The first count ever becomes the store's starting cash, so it is asked back once: $350 typed for $150 stayed for good.
  function firstAsk(o) {
    if (!o.firstIn || o.firstOk) return null;
    const fl = floatOf(T()),
      ok = () => {
        o.firstOk = new Date().toISOString();
        A.save();
        A.route();
      };
    // The starting cash was typed in Drawer settings since: that answers the question, except for today's drawer.
    if (canSet() && Math.abs(fl - counted(o)) > 0.004)
      return h(
        'div',
        { class: 'msg firstfloat', role: 'status' },
        h('p', null, h('b', null, 'Your starting cash is now ' + money(fl) + '. ')),
        h(
          'p',
          { class: 'small' },
          'Today was counted in at ' + money(counted(o)) + '. Which one did today start with?',
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn sm', type: 'button', onclick: () => startIs(o, fl) }, money(fl)),
          h('button', { class: 'btn ghost sm', type: 'button', onclick: ok }, money(counted(o))),
        ),
      );
    return h(
      'div',
      { class: 'msg firstfloat', role: 'status' },
      h('p', null, h('b', null, 'Saved as your starting cash: ' + money(counted(o)) + '. Right?')),
      h(
        'p',
        { class: 'small' },
        o.inRung > 0 && !o.recount ? 'You counted ' + money(r2(counted(o) + o.inRung)) + '. ' + rungSay(o) + ' ' : '',
        'The drawer starts each day with this much.',
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: ok,
          },
          "Yes, that's right",
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              const d = document.querySelector('main .recountin, main .startwrong');
              if (!d) return;
              d.open = true;
              d.querySelector('input').focus();
            },
          },
          'No, fix it',
        ),
      ),
    );
  }
  const sum = (x, k) => x.events.filter(e => e.k === k).reduce((a, e) => a + e.amt, 0);
  // Round 47 (zv222, council r100): "Balanced" with $148 left read as hiding the $2 the drawer was short from the start.
  // When less than the float stays in the drawer, say so in plain short sentences, and whose record has it.
  // Round 49 (zv230, council r104): off by more than the limit with no note written: ask for one (not a block; the
  // count is already recorded) and say the owner sees the shift either way.
  const offNoNote = x => Math.abs(x.diff || 0) > (T().allow || 0) + 0.004 && !(x.staffNote || x.outNote || x.note);
  const underF = x => {
    const fl = floatOf(T()),
      gap = r2(fl - (x.left == null ? 0 : x.left));
    if (!fl || x.left == null || gap < 0.005) return '';
    const atStart = x.inTotal != null && fl - x.inTotal >= 0.005;
    const paidOff = r2(sum(x, 'payout')),
      parts = [
        atStart ? 'started ' + money(r2(fl - x.inTotal)) + ' short' : '',
        paidOff > 0.004 ? money(paidOff) + ' was paid out' : '',
      ].filter(Boolean);
    return (
      'The drawer is still ' +
      money(gap) +
      ' under the ' +
      money(fl) +
      ' float. ' +
      // fixp6 (p16): "the same as when your shift started" was wrong when a paid-out added to it. Name each part.
      (atStart && parts.length === 1
        ? 'This is the same as when your shift started. '
        : parts.length
          ? (atStart ? 'It ' : '') + parts.join(', and ') + '. '
          : '') +
      (atStart && x.inNote ? 'Your note is with the owner. ' : 'It is on the drawer record the owner sees. ') +
      'The next person counts in ' +
      money(x.left) +
      (offNoNote(x) ? '.' : '. Nothing more to do.')
    );
  };
  // Security read (Jan 1): cash paid out for used books that matches no visit paying that much (usedin.js; chk from the database)
  const notVisit = x =>
    r2(
      (x.events || [])
        .filter(
          e =>
            e.k === 'payout' && (e.chk === 'visit' || (e.visit && A.usedVisitPaid && !A.usedVisitPaid(e.visit, e.amt))),
        )
        .reduce((a, e) => a + (+e.amt || 0), 0),
    );
  const expected = x => r2(x.inTotal + (x.sales || 0) - (x.refunds || 0) - sum(x, 'payout') - sum(x, 'drop'));
  // Store mode asks this before clocking someone out.
  A.tillHolds = (n, self) => {
    if (!A.drawerOn()) return false; // no drawer to count: nothing stands between anyone and clocking out
    const o = openSession();
    return !!(o && isWho(o.who, n, self));
  };
  // Dec 27 (a11): anyone's drawer still counted in (the last one out at closing is told, shifts.js leftNote)
  A.tillOpenAny = () => A.drawerOn() && !!openSession();
  // fixf1 (used books): cash paid to someone selling us books comes out of the drawer. It goes on the counted-in
  // drawer's Paid out list ('logged'). With Quick close (nobody counts in) it waits for the closing count, which
  // lists it and takes it off ('later'). 'none': the drawer isn't counted in; 'off': this store counts no drawer.
  A.tillPayOut = (amt, note, by, visit) => {
    if (!A.drawerOn() || !(amt > 0)) return 'off';
    const st = T(),
      o = openSession(),
      x = {
        id: uid(),
        k: 'payout',
        amt: r2(amt),
        note: String(note || '').slice(0, 100),
        at: new Date().toISOString(),
        by,
      };
    if (visit) x.visit = visit; // the used-book visit it paid (the database keeps it and checks it at the close)
    if (o) o.events.push(x);
    else if (isQuick()) (st.outLater = st.outLater || []).push(x);
    else (st.held = st.held || []).push(Object.assign(x, { held: true })); // fixp6 (p16): added at the next count-in
    A.save();
    return o ? 'logged' : isQuick() ? 'later' : 'held';
  };
  // fixp6 (p16): where a cash payout would go now, and whether the person tapped in may take cash from the drawer
  A.tillPayWhere = () => (!A.drawerOn() ? 'off' : openSession() ? 'logged' : isQuick() ? 'later' : 'held');
  A.tillCashOk = () => !A.drawerOn() || isMgr() || trainedNow(actor().n);
  const heldSay = e =>
    'Added: ' +
    money(e.amt) +
    (e.visit ? ' paid for used books' : ' paid out') +
    ' at ' +
    A.fmtTime(e.at) +
    ' (held until the drawer was counted in).';
  // Wave 3 (zv274, council r121 #2): Clock out warns, it doesn't block. "Clock out anyway" marks the open drawer, so
  // Today says "Drawer still open" until someone counts it out.
  A.tillLeftOpen = (n, self) => {
    const o = openSession();
    if (!o || !isWho(o.who, n, self)) return;
    o.leftOpen = { by: n, at: new Date().toISOString() };
    A.save();
  };

  // draft: a localStorage key. What's typed survives a reload or a locked phone mid-count (round 3: a power blink
  // wiped a half-done count-out); extra inputs (cash sales, refunds) are kept with it.
  // Dec 27 anchor 16 (a10): a draft belongs to the person who typed it (the store tablet locks mid-count; the next
  // person tapped in starts empty, the same person picks up where they left off)
  const draftWho = () => {
    const kw = A.whoNow && A.whoNow();
    return kw ? 'id:' + kw.id : A.me();
  };
  const loadDraft = k => {
    try {
      const d = JSON.parse(localStorage.getItem(k) || 'null');
      return d && d._by && d._by !== draftWho() ? null : d;
    } catch (e) {
      return null;
    }
  };
  const dropDraft = k => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  };
  function countForm(label, onDone, hint, draft, extra) {
    const total = h('b', null, '$0.00'),
      f = h('form', { class: 'grid', 'data-boxes': label + ': ' }); // a redraw never carries count-in numbers into the count-out
    // fixp2 (p06): a screen reader hears the total once typing stops (the counted cash only, never over or short)
    const totalSay = h('span', { class: 'sr', 'aria-live': 'polite' });
    let sayT = null;
    const keep = () => {
      if (!draft) return;
      const d = {};
      f.querySelectorAll('input[name]').forEach(i => i.value !== '' && (d[i.name] = i.value));
      (extra || []).forEach(i => i.value !== '' && i.value !== i.defaultValue && (d['x:' + i.name] = i.value));
      try {
        if (Object.keys(d).length) localStorage.setItem(draft, JSON.stringify(Object.assign(d, { _by: draftWho() })));
        else localStorage.removeItem(draft); // council r91: an empty draft is nothing to pick up
      } catch (e) {}
    };
    (extra || []).forEach(i => i.addEventListener('input', keep));
    // Dec 27 (a10): "212.40" dimes counted as 21.24 dollars. Bills and coins take a whole count; a part is left out and flagged.
    const part = (k, n) => k !== 'roll' && n && !Number.isInteger(n);
    const calc = () => {
      const d = new FormData(f);
      let t = 0;
      DENOMS.forEach(([k, v]) => {
        const n = +d.get(k) || 0,
          o = f.querySelector('.rowsum[data-k="' + k + '"]'),
          bad = part(k, n);
        if (!bad) t += n * v;
        if (o) {
          o.textContent = bad
            ? k[0] === 'c'
              ? 'Whole coins only'
              : 'Whole bills only'
            : n
              ? '= ' + money(r2(n * v))
              : '';
          o.classList.toggle('warn', !!bad);
          o.setAttribute('aria-hidden', bad ? 'false' : 'true'); // fixp2: a "Whole bills only" warning is read with the box
        }
        // the phone's own "not a valid value" pop-up says it in the same words
        if (f.elements[k] && f.elements[k].setCustomValidity)
          f.elements[k].setCustomValidity(
            bad ? (k[0] === 'c' ? 'Whole coins only' : 'Whole bills only') + ': type how many, like 212' : '',
          );
      });
      total.textContent = money(r2(t));
      clearTimeout(sayT);
      sayT = setTimeout(() => (totalSay.textContent = 'Total ' + total.textContent), 900);
      return r2(t);
    };
    f.append(
      hint ? h('p', { class: 'small muted' }, hint) : '',
      h(
        'div',
        { class: 'grid g3' },
        DENOMS.map(([k, , l]) =>
          h(
            'label',
            { class: 'f' },
            // fixp2 (p06): read as "How many $20 bills", without the row's "= $100.00" (no aria-label: shell.js keeps
            // typed boxes by it)
            h(
              'span',
              null,
              k[0] === 'b' ? h('span', { class: 'sr' }, 'How many ') : '',
              l,
              ' ',
              k === 'roll' ? '' : h('span', { class: 'small muted rowsum', 'data-k': k, 'aria-hidden': 'true' }),
            ),
            h('input', {
              type: 'number',
              name: k,
              min: '0',
              step: k === 'roll' ? '0.01' : '1',
              inputmode: k === 'roll' ? 'decimal' : 'numeric',
              oninput: () => {
                calc();
                touch();
                keep();
              },
            }),
          ),
        ),
      ),
      h('p', { class: 'big' }, 'Total: ', total),
      totalSay,
      h('button', { class: 'btn', type: 'submit' }, label),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        c = {},
        odd = DENOMS.find(([k]) => part(k, +d.get(k) || 0));
      if (odd) {
        f.elements[odd[0]].focus();
        return toast(odd[2].replace(/ \(how many\)/, '') + ': type how many, a whole number (like 212). Not dollars.');
      }
      DENOMS.forEach(([k]) => {
        const n = +d.get(k) || 0;
        if (n) c[k] = n;
      });
      // round 52 (council r108): whether any box was typed in, so an all-empty count is never kept as $0.00
      onDone(
        calc(),
        c,
        DENOMS.some(([k]) => f.elements[k] && String(f.elements[k].value).trim() !== ''),
      );
    });
    const was = draft && loadDraft(draft);
    if (was && Object.keys(was).some(k => k !== '_by')) {
      f.querySelectorAll('input[name]').forEach(i => was[i.name] != null && (i.value = was[i.name]));
      (extra || []).forEach(i => was['x:' + i.name] != null && (i.value = was['x:' + i.name]));
      calc();
      if (oldDrafts.has(draft))
        f.prepend(h('p', { class: 'msg' }, 'Picked up where you left off. Check the numbers, then carry on.'));
    }
    return f;
  }

  // ---------- the drawer ----------
  // Plain words for the cash words (zero-experience test, Dec 10: float, paid-out, drop limit, count in/out were unexplained).
  const WORDS = [
    ['Float', 'The cash that stays in the drawer to make change, the same amount every morning.'],
    ['Count in', 'Counting the drawer when your shift starts, so you know what you started with.'],
    ['Count out', 'Counting it again when your shift ends. The app says if it is over or short.'],
    ['Drop', 'Taking extra big bills out of the drawer during the shift, into a marked envelope in the safe.'],
    ['Drop limit', 'When the drawer has more than this in bills, do a drop. Less cash in the drawer is safer.'],
    ['Paid-out', 'Cash taken from the drawer to pay for something for the store, like stamps. Keep the receipt.'],
    ['Over / short', 'More or less cash than there should be. Small amounts happen; write a note if it is big.'],
  ];
  function words() {
    return h(
      'details',
      { class: 'card soft words' },
      h('summary', null, h('b', null, 'What do these words mean?')),
      h(
        'dl',
        null,
        WORDS.map(([t, d]) => [h('dt', null, t), h('dd', null, d)]),
      ),
    );
  }
  function drawer(v) {
    if (MGR.includes(S().tier)) seedDemo(); // wave 1: the sample store had worked shifts but no drawer counts
    const st = T(),
      me = actor(),
      o = openSession();
    v.append(
      head(
        'Cash · ' + A.site().name,
        'Cash drawer',
        isQuick()
          ? 'At closing: leave ' + money(floatOf(st)) + ', put the rest in an envelope, type one number.'
          : 'Count in at the start of your shift, count out at the end. One person per drawer per shift.',
      ),
    );
    // Wave 7 (zv306 #7): the owner comes here to check, not to count. The review (every count, by day) leads;
    // counting the drawer yourself stays below. #/till/out and #/till/late still go straight to the count.
    if (S().tier === 'owner' && !/^#\/till\/./.test(location.hash))
      v.append(
        h(
          'div',
          { class: 'card ownerreview' },
          h('h2', null, 'Check the drawer counts'),
          h('p', { class: 'small' }, 'Every count by day: who counted, and over or short.'),
          h('a', { class: 'btn', href: '#/drawerlog' }, 'See all drawer counts ›'),
          h('p', { class: 'small muted' }, 'Counting the drawer yourself? That is further down.'),
        ),
        weekCard(true),
      );
    const tips = [
      h(
        'p',
        { class: 'small' },
        'Ringing up a sale? ',
        ringsHere()
          ? h('a', { href: '#/sell' }, 'Ring it up in this app ›')
          : h('a', { href: '#/ringup' }, 'Step by step on the register ›'),
        // Wave 7 (zv312 #1): a refund starts on the register, not as a Paid out
        ' Customer wants a refund? ',
        h(
          'a',
          { href: '#/away/refund', class: 'tillrefund' },
          ringsHere() ? 'How to do it ›' : 'Do it on the register first ›',
        ),
      ),
      words(),
    ];
    // w29 (a12): counting out, the page above the count read as a wall. Those lines fold; the count leads.
    if (o && /^#\/till\/out/.test(location.hash))
      v.append(
        h('details', { class: 'small outhelp' }, h('summary', null, 'Ringing up, refunds and drawer words ›'), ...tips),
      );
    else v.append(...tips);
    // Round 56 (zv259, council r119 #12): managers and owners are not asked to take the cash training.
    if (!trainedNow(me.n) && !(o && o.who === me.n) && !isMgr()) {
      const late = new Date().getHours() >= 14;
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Cash training first'),
          // Dec 27 anchor 11 (a10): one big button and one line why. The other ways (paper count, the safe) wait folded.
          // Anchor 20 (a10, a12): still a wall in a hurry. One big button and one line; every other way and rule sits
          // under "Can't now? ›" (the rule itself is the owner's and stays).
          h('a', { class: 'btn big cashtrainnow', href: '#/cashtrain' }, 'Take the 5-min quiz now, then count'),
          h('p', null, 'It shows you how to count the drawer, so the money count is right and safe for you.'),
          // fixw38 (anchor 26, a10, a12): the ways out were folded shut, so a closer in a hurry didn't see them. The
          // choices are buttons in view; their steps and the rules stay folded under More.
          h(
            'div',
            { class: 'row tillcantrow', role: 'group', 'aria-label': "Can't now?" },
            h('b', null, "Can't now?"),
            h(
              'button',
              {
                class: 'btn ghost sm paperway',
                type: 'button',
                onclick: e => {
                  const c = e.currentTarget.closest('.card'),
                    d = c.querySelector(late ? 'details.tillclose' : 'details.tillopen');
                  c.querySelector('details.tillcant').open = true;
                  if (d) {
                    d.open = true;
                    d.scrollIntoView({ block: 'start' });
                  }
                },
              },
              late ? 'Count on paper' : 'Open without it',
            ),
            // w28 (a10): at closing the other way is a big button; its steps stay folded below until tapped
            late
              ? h(
                  'button',
                  {
                    class: 'btn ghost sm nosafe',
                    type: 'button',
                    onclick: e => {
                      const c = e.currentTarget.closest('.card');
                      c.querySelectorAll('details.tillcant, details.tillclose, details.tillmore').forEach(
                        d => (d.open = true),
                      );
                      const b = c.querySelector('.safeuncounted');
                      if (b) {
                        b.scrollIntoView({ block: 'center' });
                        b.focus();
                      }
                    },
                  },
                  'No time: lock the drawer in the safe',
                )
              : null,
            // Dec 27 anchor 14 (a10, a12): one tap sends the ask
            A.ownerAsk && A.viewOn && A.viewOn('needowner') ? cantAsk() : null,
          ),
          h(
            'details',
            { class: 'tillcant' },
            h('summary', null, 'More: the steps and rules ›'),
            h(
              'p',
              { class: 'small muted' },
              'Already know how to count a drawer? The owner can mark you as trained on Cash training.',
            ),
            // Round 56 (zv262, council r119 #12): opening alone with no time for the training had no way forward. This
            // only leads to the rest of the opening list and to the owner, never to handling cash untrained.
            h(
              'details',
              { class: 'tillopen', open: new Date().getHours() < 14 || null },
              h('summary', null, 'Opening up right now, with no time for the training?'),
              h(
                'ol',
                { class: 'small' },
                h(
                  'li',
                  null,
                  "Leave the cash drawer closed. Don't count it and don't take cash until you've done the training.",
                ),
                h(
                  'li',
                  null,
                  'Do the rest of the opening steps: ',
                  h('a', { href: '#/checklists' }, 'Opening checklist ›'),
                ),
                h(
                  'li',
                  null,
                  // fixp13 (p29): the owner may be away: the manager working now, or who is in charge today, too
                  'Text the owner' +
                    (A.dutyWho && A.dutyWho() ? ' or ' + A.dutyWho() : '') +
                    " that you're open and haven't done the cash training yet. They tell you what to do about cash today: ",
                  A.viewOn && A.viewOn('needowner')
                    ? h(
                        'a',
                        {
                          href: '#/needowner',
                          class: 'tillopen-ask',
                          onclick: () => {
                            try {
                              localStorage.setItem(
                                A.needOwnerKey(),
                                JSON.stringify({
                                  q: "I'm opening and haven't done the cash training yet, so I'm leaving the cash drawer closed. What should I do about cash today?",
                                  urg: true,
                                  at: Date.now(),
                                  app: true,
                                }),
                              );
                            } catch (e) {}
                          },
                        },
                        'I need the owner ›',
                      )
                    : 'call or text them',
                ),
                h(
                  'li',
                  null,
                  'Have 5 minutes later? ',
                  h('a', { href: '#/cashtrain' }, 'Take the cash training ›'),
                  ', then count the drawer in.',
                ),
              ),
            ),
            // Round 25 (zv132, zv134, council r45): the lock landed at closing time with nothing else to do, and an
            // upset customer about change had no way in from here.
            h(
              'details',
              // Wave 7 (zv312 #2): a closer at 5:45 PM only saw the opening steps open. After 2 PM this one is open.
              { class: 'tillclose', open: new Date().getHours() >= 14 || null },
              h('summary', null, 'Closing up right now, with no time for the training?'),
              // fixw36 (anchor 24, a10): a wall for a 19-year-old at closing. Three lines; the rest waits under More.
              h(
                'ol',
                { class: 'small' },
                h(
                  'li',
                  null,
                  'Count the cash once. Write each number on paper with the date and your name. Put the paper in the drawer.',
                ),
                h('li', null, 'Lock the drawer away the way the closing checklist says. Never take cash home.'),
                h(
                  'li',
                  null,
                  'Tell the owner and type the same numbers: ',
                  A.viewOn && A.viewOn('needowner')
                    ? h('a', { href: '#/needowner' }, 'I need the owner ›')
                    : 'call or text them',
                ),
              ),
              h(
                'button',
                {
                  class: 'btn ghost sm paperdone',
                  type: 'button',
                  onclick: e => {
                    T();
                    const t = S().till;
                    t.paperCloses = t.paperCloses || [];
                    t.paperCloses.push({ at: new Date().toISOString(), who: me.n, site: S().site });
                    if (A.autoTick) A.autoTick('close', COUNT_STEP.close, me.n);
                    A.save();
                    e.target.disabled = true;
                    e.target.textContent =
                      'Done: the closing checklist step is ticked, and the owner sees a paper count';
                  },
                },
                'I did the paper count and told the owner',
              ),
              h(
                'details',
                { class: 'tillmore' },
                h('summary', null, 'More'),
                h(
                  'p',
                  { class: 'small' },
                  'Do not guess. Count twenties, tens, fives, ones and coins. Only you and the owner touch the drawer tonight. Typing the numbers to the owner means the paper is not the only record; they count it out in the app tomorrow.',
                ),
                // Round 26 (zv135, council r48): the faster way (train now, then count here)
                h(
                  'p',
                  { class: 'small' },
                  'Have 5 minutes? ',
                  h('a', { href: '#/cashtrain' }, 'Take the cash training now ›'),
                  ', then count it here instead of on paper.',
                ),
                // Wave 7 (zv312 #2): no time even to count (a line, a ride waiting): the drawer goes in the safe uncounted
                h(
                  'p',
                  { class: 'small tillsafe' },
                  h('b', null, 'No time to count at all? '),
                  "Don't count it. Put the whole drawer in the safe and lock it. Then tap this, so the owner counts it tomorrow:",
                ),
                h(
                  'button',
                  {
                    class: 'btn ghost sm safeuncounted',
                    type: 'button',
                    onclick: e => {
                      T();
                      const t = S().till;
                      t.paperCloses = t.paperCloses || [];
                      t.paperCloses.push({ at: new Date().toISOString(), who: me.n, site: S().site, uncounted: true });
                      if (A.autoTick) A.autoTick('close', COUNT_STEP.close, me.n);
                      A.save();
                      e.target.disabled = true;
                      e.target.textContent = 'Done: the owner sees the drawer is in the safe, not counted';
                    },
                  },
                  'The drawer is in the safe, not counted',
                ),
              ),
            ),
            // the change was wrong: not about the training (anchor 20: folded with the rest)
            h(
              'p',
              { class: 'small' },
              h('b', null, 'A customer says the change was wrong? '),
              "Stay calm and don't argue. Never pay from your own pocket. " +
                (compLim() > 0
                  ? 'Up to ' +
                    money(compLim()) +
                    ' (the make-it-right limit) you may give it back now. More than that: '
                  : '') +
                'Write down their name, phone, the time and the amount, and tell the owner. ',
              h('a', { href: '#/away/wrongchange' }, 'The full answer ›'),
            ),
          ),
        ),
      );
      if (!isMgr()) return;
    }
    if (!o) {
      const prev = st.sessions.filter(x => x.closeAt).slice(-1)[0];
      // Just counted out: what to do with the cash stays on the screen (a toast was gone before anyone read it).
      // Round 23 (zv124, council r39): after Finish the result was off screen and a fresh count-in form sat where
      // they were, so it looked like starting over. Go to the result and put focus on it; the count-in waits folded.
      const fresh =
        prev && prev.closedBy === me.n && Date.now() - new Date(prev.closeAt) < 30 * 60000 && prev.toSafe != null;
      const paidSince = prev
        ? r2((st.held || []).filter(e => e.at > prev.closeAt).reduce((a, e) => a + (+e.amt || 0), 0))
        : 0;
      if (fresh)
        v.append(
          h(
            'div',
            {
              // fixp6 (p14): short or over past the limit is amber, not the calm green
              class:
                'card ' + (known(prev) && Math.abs(prev.diff) > st.allow + 0.004 ? 'warn' : 'calm') + ' tillresult',
              role: 'status',
              tabindex: '-1',
            },
            h(
              'h2',
              null,
              !known(prev)
                ? 'Drawer counted out. The result is with the manager.'
                : Math.abs(prev.diff) < 0.005
                  ? '✅ Balanced' + (underF(prev) ? ' for your shift' : '')
                  : money(Math.abs(prev.diff)) +
                    (prev.diff > 0 ? ' over' : ' short') +
                    // round 26 (zv136, council r49): inside the store's limit reads as fine, not as a problem
                    (Math.abs(prev.diff) <= st.allow + 0.004
                      ? " · within the store's " + money(st.allow) + ' limit ✓'
                      : ''),
            ),
            prev.toSafe > 0
              ? h(
                  'p',
                  { class: 'big' },
                  'Put ' +
                    money(prev.toSafe) +
                    ' in the deposit envelope and the envelope in the safe. Leave ' +
                    money(prev.left) +
                    ' in the drawer.',
                )
              : !known(prev)
                ? prev.left != null
                  ? h('p', { class: 'big' }, money(prev.left) + ' stays in the drawer for the next shift.')
                  : null
                : paidSince > 0 // fixp7 (p16): cash paid out for used books after the count-out is not in the drawer
                  ? h(
                      'p',
                      { class: 'big heldsince' },
                      money(r2(prev.left - paidSince)) +
                        ' stays in the drawer for the next shift: ' +
                        money(prev.left) +
                        ' counted, less ' +
                        money(paidSince) +
                        ' paid out for used books since.',
                    )
                  : h('p', { class: 'big' }, 'Leave all ' + money(prev.left) + ' in the drawer for the next shift.'),
            prev.toSafe > 0
              ? h('p', { class: 'small muted' }, 'Write the date, the amount and your initials on the envelope.')
              : null,
            // fixw38 (anchor 26, a08): more than the safe-drop amount stays in the drawer: say so here
            st.cap > 0 && (prev.left || 0) > st.cap + 0.004
              ? h(
                  'p',
                  { class: 'msg small safebig' },
                  'Drop large bills to the safe: more than ' + money(st.cap) + ' stays in the drawer.',
                )
              : null,
            underF(prev) ? h('p', { class: 'underfloat' }, underF(prev)) : '',
            known(prev) && Math.abs(prev.diff) >= 0.005 ? offNote(prev) : null,
            clockOutNow(),
            recountOut(prev),
            claimNote(prev),
            shareNums(prev),
          ),
        );
      if (prev && prev.closeAt >= dayStart() && !st.sessions.some(x => !x.closeAt)) v.append(lateCard(prev));
      if (fresh && justFinished === prev.id) {
        justFinished = null;
        setTimeout(() => {
          const el = document.querySelector('.tillresult');
          if (!el) return;
          el.scrollIntoView({ block: 'start' });
          el.focus({ preventScroll: true });
        }, 80);
      }
      // Opening order (zero-experience test, Dec 10): clock in first, then the drawer.
      // Round 53 (zv245 and zv228, zv230, zv234, zv236; council r109): people counted the drawer and ran a shift
      // clocked out (unpaid time). One button clocks in right here and stays on the drawer; a shared PIN tablet
      // goes to the clock page instead.
      if (isQuick()) {
        const done = prev && prev.closeAt >= dayStart();
        if (!done) v.append(quickCard(st, me, prev));
        else
          v.append(
            h(
              'details',
              { class: 'card' },
              h('summary', null, 'Closing again today? Another shift, another envelope'),
              quickCard(st, me, prev),
            ),
          );
      }
      const SH = window.SSShifts;
      const outNow = () => !!(SH && SH.clockedIn && !SH.clockedIn(me.n) && A.VIEWS.clock);
      const clockHere = e => {
        // fixw39 (anchor 27, a08): more than 15 minutes before their shift, ask first (Clock in / Not yet)
        if (e && e.currentTarget && A.earlyAsk && A.earlyAsk(e.currentTarget, () => clockHere())) return;
        // Dec 27 (a12): the clock says "Saved" only once the time is saved (or that it was NOT)
        const r = A.clockInNow ? A.clockInNow(' Your hours count from now.') : 'Clock in on the clock page.';
        if (!r) return A.route();
        if (/already/i.test(r)) {
          toast(r);
          return A.route();
        }
        toast(r);
        location.hash = '#/clock';
      };
      // Dec 27 (a08, a12): after this device's clock-in was turned down, "Clock in now" only failed again. The clock card
      // has the one way out (send the start time).
      const refused = () => !!(SH && SH.clockRefused && SH.clockRefused(me.n));
      // Anchor 20 (a12): "Clock in first" under a balanced count, with the start time already sent. One calm line instead.
      const sentSay = () => (SH && SH.startSentSay ? SH.startSentSay(me.n) : '');
      if (outNow() && sentSay())
        v.append(h('div', { class: 'card soft small clockfirst clocksent', role: 'note' }, sentSay()));
      else if (outNow() && refused())
        v.append(
          h(
            'div',
            { class: 'card soft small clockfirst', role: 'note' },
            h('b', null, 'Your clock-in was not saved. '),
            "This device's time looks off. Send your start time from the clock card. You can count the drawer now. ",
            h(
              'a',
              { class: 'btn sm ghost', href: A.clockShared && A.clockShared() ? '#/kiosk' : '#/clock' },
              'Clock card ›',
            ),
          ),
        );
      else if (outNow())
        v.append(
          h(
            'div',
            { class: 'card soft small clockfirst', role: 'note' },
            h('b', null, 'Not clocked in yet. '),
            'Clock in first, so your hours count from now. ',
            h('button', { class: 'btn sm clockhere', type: 'button', onclick: clockHere }, 'Clock in now'),
          ),
        );
      let clockAsked = false;
      // Wave 3 (zv277): "Tick the box below" pointed into a closed section. After 2 PM with nothing counted in today,
      // the steps are open and the box sits in the count form, just above Start my drawer.
      // Dec 27 anchor 13 (a10): also when the Closing checklist is the one open (shifts.js)
      const closingNow =
        (new Date().getHours() >= 14 || !!(A.closingPicked && A.closingPicked())) &&
        !st.sessions.some(x => x.inAt >= dayStart());
      // fixw33 (anchor 21, a10): closing for sure: the Closing checklist is the one open, or this person is tonight's last
      // shift. Then the full count is the form on the page and Count in is folded under it.
      // fixw35 (anchor 23, a10): after 2 PM with nothing counted in, the full count leads too; a late start opens the fold.
      const closeLead = closingNow;
      // Dec 27 anchor 11 (a10): closing, and nobody counted in? Straight to one full count. The drawer is taken to have
      // started with the float (as when the float was counted in by hand), the record says closing count, and the count-out
      // asks for the whole day's cash sales.
      const closeAll = hd =>
        h(
          'div',
          { class: 'closeall' + (closingNow ? ' card soft' : '') },
          hd ? h('h2', { class: 'closeallhead' }, 'Count the drawer out') : null,
          h(
            'button',
            {
              class: 'btn closeallbtn' + (closingNow ? '' : ' ghost sm'),
              type: 'button',
              onclick: () => {
                if (!st.sessions.some(x => !x.closeAt)) {
                  st.sessions.push({
                    id: uid(),
                    site: S().site,
                    who: me.n,
                    inAt: new Date().toISOString(),
                    inTotal: floatOf(st),
                    inWant: floatOf(st),
                    events: (st.held || []).map(e => Object.assign({}, e)), // fixp6: paid out before anyone counted in
                    sales: null,
                    refunds: null,
                    closingIn: true,
                    noCountIn: true,
                    ...(outNow() && !refused() ? { clockedOut: true } : {}),
                  });
                  delete st.held;
                }
                A.save();
                location.hash = '#/till/out';
                A.route();
              },
            },
            closingNow ? 'Count it all now (closing)' : 'Closing, and nobody counted in? Count it all now',
          ),
          // Dec 27 anchor 12 (a12): this line read as part of a morning count-in. It shows only at closing time.
          closingNow
            ? h(
                'p',
                { class: 'small muted' },
                // round 4: $150 is only a stand-in until someone counts or types the float
                (asking(st) && !floatCount(st)
                  ? 'One count of every bill and coin. '
                  : 'One count of every bill and coin. The app takes off the ' +
                    money(floatOf(st)) +
                    ' float itself. ') + 'The owner sees it marked as a closing count.',
              )
            : null,
        );
      const held = st.held || [],
        heldSum = r2(held.reduce((a, e) => a + (+e.amt || 0), 0)),
        firstCount = asking(st) && !(prev && prev.left != null),
        rung0 = rungBefore(prev);
      const card = h(
        'div',
        { class: 'card grid' },
        closingNow && (!closeLead || fresh) ? closeAll() : null,
        h('h2', null, 'Count the drawer in'),
        h(
          'p',
          null,
          firstCount
            ? 'Count every bill and coin in the drawer now. Your first count becomes the cash it starts each day with.' +
                (canSet() ? ' You can change that in Drawer settings below.' : '')
            : 'The drawer should start with ' +
                money(prev && prev.left != null ? prev.left : floatOf(st)) +
                (prev && prev.left != null
                  ? ' (the last shift left ' +
                    money(prev.left) +
                    (Math.abs(prev.left - floatOf(st)) > 0.004
                      ? '; your starting float is ' + money(floatOf(st))
                      : '') +
                    ')'
                  : '') +
                '. Count every bill and coin.',
        ),
        heldSum // fixp6 (p16): cash paid out before anyone counted in is taken off what should be there
          ? h(
              'p',
              { class: 'msg heldout' },
              held.map(heldSay).join(' ') +
                ' Count what is there now' +
                (firstCount
                  ? '.'
                  : ': it should be ' +
                    money(r2((prev && prev.left != null ? prev.left : floatOf(st)) - heldSum)) +
                    '.'),
            )
          : null,
        rung0.amt > 0
          ? h(
              'p',
              { class: 'msg rungin' },
              money(rung0.amt) +
                ' in cash was already rung up here. Leave it in the drawer and count it too' +
                (firstCount
                  ? ': the app takes it off your starting cash.'
                  : '. With it, the drawer should hold ' +
                    money(r2((prev && prev.left != null ? prev.left : floatOf(st)) - heldSum + rung0.amt)) +
                    '.'),
            )
          : null,
        prev && lateSum(prev) > 0
          ? h(
              'p',
              { class: 'msg latein' },
              h('b', null, 'The last count-out had a late cash sale of ' + money(lateSum(prev)) + '. '),
              'It should be in its own envelope, not in the drawer. If it went into the drawer, the drawer is ' +
                money(lateSum(prev)) +
                ' over: take it out for the deposit and count the ' +
                money(floatOf(st)) +
                '.',
            )
          : null,
        h('p', { class: 'small drawlimit' }, 'At count-out, over or short by ' + money(st.allow) + ' or less is OK.'),
        // Round 25 (zv132, council r45): closing with no drawer counted in today was a dead end (this screen only
        // offered a count-in). Dec 27 anchor 11 (a10): three steps to hold in your head while holding cash became one
        // button: one full count, from the float, marked as a closing count (the same record as before).
        closingNow ? null : closeAll(),
      );
      let inWarned = -1;
      // Round 37-38 (zv180, zv184; council r79): a reload mid count-in wiped every box; the count-out already kept a draft.
      const inDraft = 'ss-till-in-' + S().site + '-' + me.n;
      // Round 43 (zv204, low vision; council r90): the mismatch was only a pop-up that vanished, and there was nowhere
      // to say what happened. It now stays in the form, above Start my drawer, with an optional note for the owner.
      const inNote = h('input', {
          type: 'text',
          name: 'innote',
          maxlength: '200',
          class: 'innote',
          'aria-label': 'What happened? (the owner sees this)',
          placeholder: 'For example: counted twice, $5 bill missing',
        }),
        inOffMsg = h('p', { role: 'alert' }),
        inOff = h(
          'div',
          { class: 'msg warn inoff', hidden: true, 'data-keepopen': 'inoff' },
          inOffMsg,
          h('label', { class: 'f' }, 'What happened? (optional, the owner sees this)', inNote),
        );
      // Round 46 (zv217, zv212; council r95): "Tap Start my drawer again" shared its words with the button, and a quiet
      // first-weeker didn't trust the same button twice. After the warning the button itself says what it will do.
      // council r95: one wording for the button and the message, with how far off it is, and a different look
      const keepText = (tot, want, late) =>
        'Keep ' +
        money(tot) +
        ' and start' +
        (late
          ? ' (with the late sale)'
          : Math.abs(tot - want) > 0.004
            ? ' (' + (tot < want ? 'short ' : 'over ') + money(Math.abs(tot - want)) + ')'
            : '');
      const keepLabel = (tot, want, late) => {
        const b = card.querySelector('form button[type=submit]');
        if (!b) return;
        b.textContent = tot == null ? 'Start my drawer' : keepText(tot, want, late);
        b.classList.toggle('keepstart', tot != null);
      };
      const showOff = (t, tot, want, late) => {
        inOffState = { tot, t, want, late };
        keepLabel(tot, want, late);
        inOff.hidden = false;
        inOffMsg.textContent = '';
        setTimeout(() => {
          inOffMsg.textContent = t;
          inOff.scrollIntoView({ block: 'center' });
        }, 30);
      };
      if (trainedNow(me.n) || isMgr())
        card.append(
          countForm(
            'Start my drawer',
            (tot, c) => {
              // council r109: once per count-in, a clocked-out start pauses with Clock in now (main) or count anyway
              // (managers and owners set their own hours: only staff and leads get the pause)
              if (outNow() && !isMgr() && !clockAsked && !refused() && !sentSay()) {
                clockAsked = true;
                const f = card.querySelector('form');
                const pause = h(
                  'p',
                  { class: 'clockpause', role: 'alert' },
                  "You're not clocked in, so this time isn't counted yet. ",
                  h('button', { class: 'btn', type: 'button', onclick: clockHere }, 'Clock in now'),
                  ' ',
                  h(
                    'button',
                    {
                      class: 'linkbtn small',
                      type: 'button',
                      onclick: () => {
                        pause.remove();
                        if (f && f.requestSubmit) f.requestSubmit();
                      },
                    },
                    'Count without clocking in',
                  ),
                );
                const b0 = f && f.querySelector('button[type=submit]');
                if (b0) b0.before(pause);
                else card.append(pause);
                return;
              }
              const rung = rungBefore(prev);
              if (firstCount && rung.amt > tot) Object.assign(rung, { amt: 0, from: '' }); // that cash is not in this count
              const want = firstCount
                ? tot
                : r2((prev && prev.left != null ? prev.left : floatOf(st)) - heldSum + rung.amt); // fixp6: less what was held
              // A slip of the finger shouldn't go down as "short" on day one (bot playtest round 2): check once first.
              // Round 38 (zv183, council r79): off by exactly last night's late cash sale: say so, in one line.
              const late = prev ? lateSum(prev) : 0;
              if (late > 0 && Math.abs(tot - want - late) < 0.005 && inWarned !== tot) {
                inWarned = tot;
                return showOff(
                  "That's last night's " +
                    money(late) +
                    ' late cash sale. Take ' +
                    money(late) +
                    ' out, put it in its envelope for the owner, then count ' +
                    money(want) +
                    '. Or keep it in: tap "' +
                    keepText(tot, want, true) +
                    '" below.',
                  tot,
                  want,
                  true,
                );
              }
              if (Math.abs(tot - want) > 0.004 && inWarned !== tot) {
                inWarned = tot;
                return showOff(
                  'You counted ' +
                    money(tot) +
                    '; it should be ' +
                    money(want) +
                    '. Check each box and count again. Sure it is right? Tap "' +
                    keepText(tot, want) +
                    '" below.',
                  tot,
                  want,
                );
              }
              st.sessions.push({
                id: uid(),
                site: S().site,
                who: me.n,
                inAt: new Date().toISOString(),
                inTotal: r2(tot + heldSum - rung.amt), // fixp6 (p16): the held paid-outs go on its list, so it started before them
                inCount: c,
                inWant: r2(want + heldSum - rung.amt),
                ...(rung.from ? { cashFrom: rung.from } : {}),
                ...(rung.amt ? { inRung: rung.amt } : {}),
                events: held.map(e => Object.assign({}, e)),
                ...(heldSum ? { inHeld: heldSum } : {}),
                ...(firstCount ? { firstIn: true } : {}),
                sales: null,
                refunds: null,
                // council r109: the owner can see a drawer counted while clocked out
                // Dec 27 (a08): not when this device's clock-in was just turned down (the person did clock in)
                ...(outNow() && !(SH.clockRefused && SH.clockRefused(me.n)) ? { clockedOut: true } : {}),
                ...(inNote.value.trim() ? { inNote: inNote.value.trim().slice(0, 200) } : {}),
              });
              if (heldSum) delete st.held;
              inOffState = null;
              inJust = { id: st.sessions[st.sessions.length - 1].id, at: Date.now() };
              outJumped = true;
              // Wave 2 (zv267): a closing count (nobody counted in that day) is not an opening step done.
              if (A.autoTick) A.autoTick('open', COUNT_STEP.open, me.n);
              dropDraft(inDraft);
              A.save();
              toast(
                late > 0 && Math.abs(tot - want - late) < 0.005
                  ? 'Started with ' +
                      money(tot) +
                      ", including last night's " +
                      money(late) +
                      ' late cash sale. Put that in its envelope for the owner when you can.'
                  : Math.abs(tot - want) > 0.004
                    ? 'Started. It is ' +
                      money(Math.abs(tot - want)) +
                      (tot > want ? ' more than' : ' less than') +
                      " what should be there. It's on the drawer record the owner sees" +
                      (inNote.value.trim() ? ', with your note.' : '.')
                    : (firstCount
                        ? 'Drawer started. ' +
                          money(r2(tot - rung.amt)) +
                          ' is now your starting cash. Is that right? Check it below.'
                        : 'Drawer started. It matches.') + (heldSum ? ' ' + held.map(heldSay).join(' ') : ''),
              );
              A.route();
              if (A.seeIt) A.seeIt(document.querySelector('main .tillopen')); // fixp5 (p14): the open drawer, not an empty page
            },
            '',
            inDraft,
            [inNote],
          ),
        );
      {
        const f = card.querySelector('form'),
          b = f && f.querySelector('button[type=submit]');
        if (b) f.insertBefore(inOff, b);
        if (inNote.value) inOff.hidden = false;
        // council r91: put the warning back after any redraw while the count is the same; any change to a count clears it
        const nowTot = () => {
          let t = 0;
          DENOMS.forEach(([k, v]) => (t += (+((f.elements[k] || {}).value || 0) || 0) * v));
          return r2(t);
        };
        // a new starting float is a new answer: the old "it should be" goes
        const wantNow = r2((prev && prev.left != null ? prev.left : floatOf(st)) - heldSum + rung0.amt);
        if (
          f &&
          inOffState &&
          Math.abs(inOffState.tot - nowTot()) < 0.005 &&
          Math.abs(inOffState.want - wantNow) < 0.005
        ) {
          inWarned = inOffState.tot;
          inOff.hidden = false;
          inOffMsg.textContent = inOffState.t;
          keepLabel(inOffState.tot, inOffState.want, inOffState.late);
        } else inOffState = null;
        if (f)
          f.addEventListener('input', e => {
            if (e.target === inNote || !inOffState || Math.abs(inOffState.tot - nowTot()) < 0.005) return;
            inOffState = null;
            inOffMsg.textContent = '';
            if (!inNote.value.trim()) inOff.hidden = true;
            else inOffMsg.textContent = 'Count changed: tap Start my drawer to check it again.';
            keepLabel(null);
          });
      }
      // with quick close nobody counts in
      // Dec 27 anchor 13 (a10): after a closing count (anyone's, all evening) the next count-in stays folded too
      const lateClose =
        prev && prev.closeAt >= dayStart() && (prev.closingIn || new Date(prev.closeAt).getHours() >= 14);
      // w29 (a10): after a count-out the next count-in form ($0.00) could still sit open on the page. Folded after any
      // count-out in the last 30 minutes, or one by this person today.
      const justOut =
        !!prev &&
        (Date.now() - new Date(prev.closeAt) < 30 * 60000 ||
          (prev.closeAt >= dayStart() && A.samePerson(prev.closedBy || '', me.n)));
      // fixw33 (anchor 21, a10): at closing the full count is the form on the page; Count in waits in a fold below it
      // fixw36 (anchor 24, a10): the heading names the form that leads (the closing count), not the folded count-in
      if (closeLead && !fresh && !isQuick())
        v.append(
          closeAll(true),
          h(
            'details',
            { class: 'tillnext tillinfold', open: !!loadDraft(inDraft) || null },
            h('summary', null, 'Starting a shift instead? Count the drawer in ›'),
            card,
          ),
        );
      else if ((fresh || lateClose || justOut) && !isQuick())
        v.append(
          h(
            'details',
            { class: 'tillnext', open: !!loadDraft(inDraft) || null },
            h('summary', null, 'Someone starting a new shift? Count the drawer in ›'),
            card,
          ),
        );
      else if (!isQuick()) v.append(card);
    } else {
      const mine = o.who === me.n;
      v.append(
        h(
          'div',
          { class: 'card tillopen' },
          h('h2', null, (mine ? 'Your drawer' : o.who + ' has the drawer') + ' since ' + A.fmtTime(o.inAt)),
          h(
            'p',
            null,
            // Dec 27 anchor 11 (a10): a closing count has no count-in; it starts from the float
            (o.noCountIn ? 'Closing count: nobody counted in, so it starts from the float, ' : 'Counted in: ') +
              (o.inHeld
                ? money(r2(o.inTotal - o.inHeld)) + ' + ' + money(o.inHeld) + ' paid out before the count = '
                : '') +
              money(o.inTotal) +
              (o.inRung > 0 && !o.recount && !o.fixes && (!o.firstIn || o.firstOk)
                ? ', plus ' + money(o.inRung) + ' rung up here before the count'
                : '') +
              (Math.abs(o.inTotal - o.inWant) > 0.004
                ? ' (' +
                  money(Math.abs(o.inTotal - o.inWant)) +
                  (o.inTotal > o.inWant ? ' over' : ' short') +
                  ' at the start)'
                : '') +
              (o.inNote ? ' · Note: ' + o.inNote : '') +
              // fixp7 (p18): not while this person's start time waits for the owner's OK
              (!o.clockedOut
                ? ''
                : window.SSShifts && SSShifts.startSentSay && SSShifts.startSentSay(o.who)
                  ? ' · start time sent, waiting for an OK'
                  : mine && window.SSShifts && SSShifts.clockedIn && SSShifts.clockedIn(o.who)
                    ? ''
                    : ' · counted in with no clock-in on record'),
          ),
          recountInLine(o) ? h('p', { class: 'small recounted' }, recountInLine(o)) : null,
          mine ? firstAsk(o) : null,
          mine ? (canRecountIn(o) ? recountIn(o) : startWrong(o)) : null,
          o.events.length
            ? h(
                'ul',
                null,
                o.events.map(e =>
                  h(
                    'li',
                    null,
                    A.fmtTime(e.at) +
                      ' · ' +
                      (e.k === 'payout' ? 'Paid out ' : 'Safe drop ') +
                      money(e.amt) +
                      (e.note ? ' · ' + e.note : '') +
                      (e.held ? ' (held until the drawer was counted in)' : ''),
                  ),
                ),
              )
            : h('p', { class: 'small muted' }, 'No paid-outs or drops yet.'),
          A.drawerPaidBox(A.isoDay(new Date(o.inAt)), A.isoDay(new Date()), () => A.route()),
        ),
      );
      if (!mine && !isMgr()) {
        v.append(
          h(
            'p',
            { class: 'muted' },
            'Only the person who counted it in uses this drawer. If you are taking over, ' +
              o.who +
              ' counts it out first.',
          ),
        );
        return;
      }
      // paid-out and drop
      const ev = k => {
        const f = h(
          'form',
          { class: 'grid' },
          h(
            'label',
            { class: 'f' },
            k === 'payout' ? 'Amount paid out ($)' : 'Amount in the envelope ($)',
            h('input', { type: 'number', name: 'amt', min: '0.01', step: '0.01', required: true, oninput: touch }),
          ),
          h(
            'label',
            { class: 'f' },
            k === 'payout'
              ? 'What for (put the receipt or slip in the drawer)'
              : 'Envelope note (write date, time, amount and your initials on it)',
            h('input', { type: 'text', name: 'note', maxlength: '100', required: k === 'payout', oninput: touch }),
          ),
          h('button', { class: 'btn sm', type: 'submit' }, k === 'payout' ? 'Log paid-out' : 'Log safe drop'),
        );
        f.addEventListener('submit', e => {
          e.preventDefault();
          const d = new FormData(f);
          // Wave 7 (zv312 #1): a paid-out for a refund leaves the sale on the books and the item out of stock
          if (
            k === 'payout' &&
            /\b(refund\w*|return\w*|money back)\b/i.test(String(d.get('note') || '')) &&
            !confirm(
              'Is this a refund? Do it on the register instead (Return), so the sale comes off and the item goes back in stock. A cash refund done there is counted at count-out. Log it as a paid-out anyway?',
            )
          ) {
            location.hash = '#/away/refund';
            return;
          }
          o.events.push({
            id: uid(),
            k,
            amt: r2(+d.get('amt')),
            note: String(d.get('note') || '').trim(),
            at: new Date().toISOString(),
            by: me.n,
          });
          A.save();
          toast(k === 'payout' ? 'Paid-out logged' : 'Drop logged. Put the envelope in the drop safe now.');
          A.route();
        });
        return f;
      };
      v.append(
        h(
          'div',
          { class: 'grid g2' },
          h('details', { class: 'card' }, h('summary', null, h('b', null, 'Paid out of the drawer')), ev('payout')),
          h(
            'details',
            { class: 'card' },
            h('summary', null, h('b', null, 'Drop to the safe')),
            h(
              'p',
              { class: 'small muted' },
              'When the drawer holds more than ' + money(st.cap) + ' in bills, drop the extra large bills.',
            ),
            ev('drop'),
          ),
        ),
      );
      // count out
      // council r43: text boxes that take "$86.50" or "1,086.50" (a number box read those as empty)
      const sales = h('input', {
          type: 'text',
          inputmode: 'decimal',
          name: 'sales',
          autocomplete: 'off',
          oninput: touch,
        }),
        refunds = h('input', {
          type: 'text',
          inputmode: 'decimal',
          name: 'refunds',
          autocomplete: 'off',
          value: '0',
          oninput: touch,
        }),
        // Round 8 (Dec 11): the lessons say "count again, then write it down", but there was nowhere to write it.
        outNote = h('input', {
          type: 'text',
          name: 'outnote',
          maxlength: '300',
          placeholder: 'Only if something was off: what happened?',
          oninput: touch,
        });
      const amt = i => {
        const t = String(i.value || '')
          .replace(/[$,\s]/g, '')
          .trim();
        return t === '' ? 0 : /^\d*\.?\d+$|^\d+\.$/.test(t) ? r2(+t) : NaN;
      };
      // Which system rings up sales here (register.js): Shopify POS unless the owner picked another.
      const regKind = A.registerKind ? A.registerKind() : 'shopify',
        own = regKind === 'none' && !!A.registerCash,
        regName =
          A.registerPicked && !A.registerPicked()
            ? ''
            : { square: 'Square', other: 'your register' }[regKind] || 'Shopify POS';
      const typed = new Set();
      [sales, refunds].forEach(i => ['input', 'keydown'].forEach(ev => i.addEventListener(ev, () => typed.add(i))));
      let posCash = null,
        crFilled = false, // refunds box filled from Need a decision? (wave 5)
        warned = false,
        dupWarned = -1,
        zeroWarned = false,
        offWarned = -1; // the register's own cash figure, when Shopify is connected
      // a closing count (nobody counted in) takes the whole day's register cash, from midnight
      // council r48: from midnight, or from the last shift counted out today, so nothing is counted twice
      const cashFrom = o.closingIn
        ? st.sessions
            .filter(x => x.closeAt && x.closeAt >= dayStart())
            .map(x => x.closeAt)
            .concat(dayStart())
            .sort()
            .pop()
        : o.cashFrom || o.inAt;
      // Dec 27 anchor 14 (a10): one wording for the cash sales, from the same start time the expected cash uses
      const fromT = cashFrom >= dayStart() ? A.clockAt(cashFrom) : A.fmtTime(cashFrom),
        salesWord = !o.closingIn
          ? cashFrom === dayStart()
            ? 'Cash sales so far today ($), sales tax included'
            : 'Cash sales for your shift, since ' + fromT + ' ($), sales tax included'
          : cashFrom === dayStart()
            ? 'Cash sales for the whole day ($), sales tax included'
            : 'Cash sales since ' + fromT + ' ($), sales tax included';
      // Dec 27 anchor 14 (a10): the boxes first. How to read the register folds under one line.
      const outCard = h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Count the drawer out'),
        h('label', { class: 'f' }, salesWord, sales),
        whereCash(own ? 'own' : regKind, [
          h(
            'p',
            null,
            own
              ? 'Cash sales and refunds rung up in this app are filled in. Count everything in the drawer.'
              : 'Type the cash taken in and cash refunds given, exactly as the register' +
                  (regName ? ' (' + regName + ')' : '') +
                  ' shows them. Then count everything in the drawer.',
          ),
          h(
            'p',
            null,
            "The count only matches the register's cash sales. Took any cash without ringing it on the register (a special-order deposit, a sale written on paper)? Ring it on the register now, before you count out.",
          ),
          h('p', null, 'Paid-outs and drops you logged above are taken off the cash the drawer should hold.'),
        ]),
        h(
          'p',
          { class: 'small muted depositcash' },
          own
            ? 'A cash deposit from a customer is in here once it is rung up in this app. Only written on their order? Ring it up first.'
            : 'A cash deposit from a customer is in here once it is rung up. Only written on their order? Ring it up first.',
        ),
        h('label', { class: 'f' }, 'Cash refunds given ($)', refunds),
      );
      // Shopify connected: fill the cash sales from the POS orders since this drawer was counted in (one total,
      // through till_cash() in supabase/till-cash.sql, so staff never read the orders themselves). The person checks
      // it against Shopify POS before finishing. Christian, Dec 9 2026: "Is it synced with Shopify?"
      if (A.param && A.param() === 'out' && !outJumped) {
        outJumped = true;
        setTimeout(() => {
          outCard.setAttribute('tabindex', '-1');
          outCard.scrollIntoView({ block: 'start' });
          outCard.focus({ preventScroll: true });
        }, 80);
      }
      const fromPos = h('p', { class: 'small muted', 'aria-live': 'polite' }, '');
      (outCard.querySelector('.wherecash') || sales.closest('label')).after(fromPos);
      if (own) {
        // Sales rung up in this app (register.js, "No register") fill both boxes in by themselves.
        const c = A.registerCash(cashFrom);
        // As the box's own starting value: only a number the person typed is kept in the draft or across a redraw.
        // ("$0.00" from the morning stayed in the box at closing, and every cash sale of the day read as over.)
        if (sales.value.trim() === '') sales.defaultValue = c.sales.toFixed(2);
        if (refunds.value.trim() === '' || amt(refunds) === 0) refunds.defaultValue = c.refunds.toFixed(2);
        posCash = c.sales;
        fromPos.textContent = 'Filled from the sales rung up in this app. Check them, then count.';
      } else if (!A.demo && A.sb && regKind === 'shopify')
        A.sb
          .rpc('till_cash', {
            p_from: cashFrom,
            p_to: new Date().toISOString(),
          })
          .then(r => {
            // Wave 10 (zv332 #1, council r127 D): with no Shopify orders ever synced (not connected) the answer is a
            // made-up $0. No reading then: the box stays empty to type, with no "register says" line or warning.
            const x = r && !r.error && r.data && r.data.synced_to ? r.data : null;
            if (!x) {
              fromPos.textContent = regName
                ? 'Type it from Shopify POS. Once Shopify is connected, this box fills itself with the cash the register took since you counted in.'
                : "Type it from the register's cash report.";
              return;
            }
            posCash = r2(+x.cash || 0);
            // Round 25 (zv134, council r43): the register answer can come late. Never write over what the person typed
            // (a "$86.50" a number box can't read counts as typed too); the register figure is shown beside it instead.
            // Wave 4 (zv284): a late "$0.00" still landed in an emptied box. A cash sales figure kept in this count's
            // draft, or a box the person is in, counts as typed: put the typed number back, never the register's.
            const kept = (loadDraft('ss-till-out-' + o.id) || {})['x:sales'];
            if (!typed.has(sales) && sales.value.trim() === '' && kept) {
              sales.value = kept;
              typed.add(sales);
            }
            if (!typed.has(sales) && sales.value.trim() === '' && document.activeElement !== sales)
              sales.value = String(posCash);
            // Wave 6 (zv300, council A6): Shopify's figure only nets refunds on the orders in this window. A return is
            // almost always for an older sale, so a cash refund logged in Need a decision? stays in its own box.
            if (!typed.has(refunds) && !crFilled && refunds.value.trim() === '') refunds.value = '0';
            // Wave 9 (zv327 #3, council r126): worked out again as the box changes, so it never says "agrees" when
            // the typed cash differs; a difference shows in warning colour.
            const say = () => {
              const mine = !isNaN(amt(sales)) && Math.abs(amt(sales) - posCash) > 0.009;
              fromPos.className = mine ? 'small msg warn' : 'small muted';
              fromPos.textContent =
                (sales.value.trim() === ''
                  ? 'The register (Shopify POS) says '
                  : mine
                    ? 'You typed ' + money(amt(sales)) + '; the register (Shopify POS) says '
                    : typed.has(sales) && !isNaN(amt(sales))
                      ? 'The register (Shopify POS) agrees: '
                      : typed.has(sales)
                        ? 'The register (Shopify POS) says '
                        : 'Filled from Shopify POS: ') +
                money(+x.cash || 0) +
                ' cash on ' +
                (x.orders || 0) +
                ' order' +
                (x.orders === 1 ? '' : 's') +
                (o.closingIn && cashFrom === dayStart() ? ' today' : ' since ' + fromT) +
                ', after change. Refunds for older sales are not in it. Check it matches the register, then count.' +
                (x.synced_to && Date.now() - new Date(x.synced_to) > 15 * 60000
                  ? ' (Last synced ' + A.fmtTime(x.synced_to) + ', so the newest sales may be missing.)'
                  : '');
            };
            say();
            sales.addEventListener('input', say);
          })
          .catch(() => {});
      // fixw37 (anchor 25, a10): "count again, then tap Finish my drawer again" came as a message over that button.
      // It shows in the page, right above Finish, until something is typed. No over/short while counting (security).
      const outSay = (t, calm) => {
        const fin = [...outCard.querySelectorAll('form button[type=submit]')].find(x =>
          /Finish my drawer/.test(x.textContent),
        );
        if (!fin) return toast(t);
        outCard.querySelectorAll('.outsay').forEach(x => x.remove());
        const m = h('p', { class: 'msg small outsay' + (calm ? '' : ' warn'), role: 'status' }, t);
        // off by more than the limit: the starting count may be the wrong one, and until now nothing said so
        if (/\(more than the |off by more than/.test(t) && !o.noCountIn && !o.inSays)
          m.append(
            h('br'),
            'You started with ' + money(counted(o)) + '. Was that typed wrong? ',
            h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  const d = document.querySelector('main .recountin, main .startwrong');
                  if (!d) return;
                  d.open = true;
                  d.scrollIntoView({ block: 'center' });
                  d.querySelector('input').focus({ preventScroll: true });
                },
              },
              'Say so here',
            ),
          );
        fin.before(m);
        if (fin.form) fin.form.addEventListener('input', () => m.remove(), { once: true });
        setTimeout(() => m.isConnected && m.scrollIntoView && m.scrollIntoView({ block: 'nearest' }), 50);
      };
      outCard.append(
        countForm(
          'Finish my drawer',
          (tot, c, typedAny) => {
            if (sales.value.trim() !== '' && isNaN(amt(sales))) {
              sales.focus();
              return toast('Can\'t read "' + sales.value + '" as money. Type just the number, like 86.50');
            }
            if (refunds.value.trim() !== '' && isNaN(amt(refunds))) {
              refunds.focus();
              return toast('Can\'t read "' + refunds.value + '" as money. Type just the number, like 2.50');
            }
            if (sales.value.trim() === '') {
              sales.focus();
              return toast('Add the cash sales from the register first');
            }
            // Wave 7 (zv312 #1): the same refund in Paid out and in Cash refunds given counts twice
            const rf = amt(refunds) || 0,
              dup = rf > 0 && o.events.find(e => e.k === 'payout' && Math.abs(e.amt - rf) < 0.005);
            if (dup && dupWarned !== rf) {
              dupWarned = rf;
              refunds.focus();
              return outSay(
                money(rf) +
                  ' is in Paid out' +
                  (dup.note ? ' ("' + dup.note + '")' : '') +
                  ' and in Cash refunds given. The same refund? Then it counts twice: clear Cash refunds given. Two different ones? Tap Finish my drawer again.',
              );
            }
            // A typed figure that isn't the register's would make a short drawer look balanced.
            if (posCash != null && Math.abs(amt(sales) - posCash) > 0.009 && !warned) {
              warned = true;
              sales.focus();
              // round 26 (zv136, council r49): say the over/short with this number now, so the next tap is the last
              const w0 = expected(Object.assign({}, o, { sales: amt(sales), refunds: amt(refunds) || 0 })),
                d0 = r2(tot - w0);
              offWarned = tot;
              return outSay(
                'The register says ' +
                  money(posCash) +
                  ' in cash sales, not ' +
                  money(amt(sales)) +
                  '. Check the register. ' +
                  (Math.abs(d0) >= 0.005
                    ? 'With your number the drawer is ' + money(Math.abs(d0)) + (d0 > 0 ? ' over' : ' short') + '. '
                    : 'With your number the drawer balances. ') +
                  'Tap Finish again to keep your number; a manager will see it.',
              );
            }
            // An empty or far-off count is checked once before it goes down as over or short (round 3: an empty
            // form became "$150 short" for good).
            const want = expected(Object.assign({}, o, { sales: amt(sales), refunds: amt(refunds) || 0 }));
            // Off by even a little (within the store's limit): one calm "count again?" before it is kept (round 8:
            // $1 short saved at once, then the toast said to recount).
            if (
              Math.abs(tot - want) >= 0.005 &&
              Math.abs(tot - want) <= Math.max(st.allow, 0.004) &&
              offWarned !== tot &&
              !outNote.value.trim() // a note already says why: no second ask (zv136)
            ) {
              offWarned = tot;
              outNote.focus();
              return outSay(
                'You are ' +
                  money(Math.abs(tot - want)) +
                  (tot > want ? ' over' : ' short') +
                  ': within the limit; one quick recount to be sure. Same number? Tap Finish my drawer again (a note helps if you know why).',
                true, // anchor 19 (a12): by the button, calm, no "Not saved"
              );
            }
            // Round 52 (zv241, council r108): a thumb double-tap kept an all-empty count as "$150.00 short" for good.
            // An empty count is never kept; a truly empty drawer needs a 0 typed in a box.
            if (!typedAny) {
              const b0 = document.querySelector('.tillout input[name]') || document.querySelector('form input[name]');
              if (b0) b0.focus();
              // said in the page by Finish, like the other count messages, so it can't pass by unread
              return outSay(
                'Nothing typed in the count yet: every bill and coin box is empty. Type how many of each (0 if none), then tap Finish my drawer.',
              );
            }
            // Anchor 2 (a11): a $0.00 count with a float in the drawer is almost always boxes that got emptied
            if (tot < 0.005 && floatOf(st) > 0 && !zeroWarned) {
              zeroWarned = true;
              offWarned = tot;
              const b0 = outCard.querySelector('form input[name]');
              if (b0) b0.focus();
              return outSay(
                'Total is $0.00, but the drawer starts with ' +
                  money(floatOf(st)) +
                  '. Check each box has your count. Really empty? Tap Finish my drawer again.',
              );
            }
            const over = Math.abs(tot - want) > Math.max(st.allow, 0.004);
            if (over && offWarned !== tot) {
              offWarned = tot;
              outNote.focus();
              return outSay(
                'Counted ' +
                  money(tot) +
                  ', expected ' +
                  money(want) +
                  ': ' +
                  money(Math.abs(tot - want)) +
                  (tot > want ? ' over' : ' short') +
                  ' (more than the ' +
                  money(st.allow) +
                  ' limit). Count again. Same number? Add a note, then tap Finish my drawer again.',
              );
            }
            // council r108: past the limit the store rule asks for a note, so it is needed before Finish ("Don't know" is fine)
            if (over && !outNote.value.trim()) {
              outNote.focus();
              return outSay(
                'Write a few words in the note first: the store rule asks for one when the drawer is off by more than ' +
                  money(st.allow) +
                  '. "Don\'t know why" is fine.',
              );
            }
            o.sales = amt(sales);
            if (posCash != null && Math.abs(o.sales - posCash) > 0.009)
              o.salesFlag = 'Cash sales typed as ' + money(o.sales) + '; the register said ' + money(posCash) + '.';
            o.refunds = amt(refunds) || 0;
            o.outTotal = tot;
            if (outNote.value.trim()) o.outNote = outNote.value.trim();
            o.outCount = c;
            o.expected = expected(o);
            o.diff = r2(tot - o.expected);
            o.closeAt = new Date().toISOString();
            o.closedBy = me.n;
            st.floatAt = o.closeAt; // everything was counted, the money left behind too
            dropDraft('ss-till-out-' + o.id);
            justFinished = o.id;
            if (A.autoTick) A.autoTick('close', COUNT_STEP.close, me.n);
            // leave the float for the next shift; the rest goes to the safe in a deposit envelope
            o.left = Math.min(tot, floatOf(st));
            o.toSafe = r2(tot - o.left);
            A.save();
            const msg =
              Math.abs(o.diff) < 0.005
                ? underF(o)
                  ? 'Balanced for your shift. '
                  : 'Balanced. '
                : o.diff > 0
                  ? money(o.diff) + ' over. '
                  : money(-o.diff) + ' short. ';
            toast(
              msg +
                (o.toSafe > 0
                  ? 'Leave ' +
                    money(o.left) +
                    ' in the drawer and put ' +
                    money(o.toSafe) +
                    ' in a deposit envelope in the safe.'
                  : 'Leave it all in the drawer.') +
                (underF(o) ? ' ' + underF(o) : ''),
            );
            A.route();
          },
          '',
          'ss-till-out-' + o.id,
          [sales, refunds, outNote],
        ),
      );
      if (o.inSays && !outNote.value.trim()) outNote.value = saysText(o);
      // The limit and the note sit right above Finish (Round 17, council r20: the Day 1 rule points here for the limit)
      {
        const fin = outCard.querySelector('form button[type=submit]');
        if (fin)
          fin.before(
            h(
              'p',
              { class: 'small drawlimit' },
              h('b', null, 'Over or short by ' + money(st.allow) + ' or less is OK. '),
              // w27 (a08): a manager counting out was told to write a note "for the manager" (themselves)
              'More than that: count again, then write a note' +
                (actor().tier === 'owner' ? '.' : actor().tier === 'manager' ? ' for the owner.' : ' for the manager.'),
            ),
            h('label', { class: 'f' }, noteFor() + ' (needed if off by more than ' + money(st.allow) + ')', outNote),
          );
      }
      // Dec 27 anchor 10 (a10): over or short showed only after Finish. A live line under the total, once cash sales are typed.
      {
        const fo = [...outCard.querySelectorAll('form')].find(f =>
            /Finish my drawer/.test((f.querySelector('button[type=submit]') || {}).textContent || ''),
          ),
          big = fo && fo.querySelector('p.big'),
          live = h('p', { class: 'small outlive', 'aria-live': 'polite' });
        const draw = () => {
          let t = 0,
            any = false;
          DENOMS.forEach(([k, v]) => {
            const el = fo.elements[k],
              n = +((el || {}).value || 0) || 0;
            if (el && String(el.value).trim() !== '') any = true;
            if (k === 'roll' || Number.isInteger(n)) t += n * v;
          });
          const sv = amt(sales);
          if (!any || sales.value.trim() === '' || isNaN(sv)) return (live.textContent = '');
          const want = expected(Object.assign({}, o, { sales: sv, refunds: amt(refunds) || 0 })),
            d = r2(r2(t) - want);
          // Security read (Dec 27): no live over/short while counting, so a short drawer can't be counted "until it matches".
          // The difference shows only after Finish, as before.
          void want;
          void d;
          live.textContent = '';
        };
        if (big) {
          // w28 (a10, a12): say why no "should be" shows (a blind count). No expected amount here.
          big.after(
            h(
              'p',
              { class: 'small blindline' },
              'This is a blind count: you count without seeing the expected amount. The app checks it when you tap Finish my drawer.',
            ),
            live,
          );
          [fo, sales, refunds].forEach(x => x.addEventListener('input', draw));
          setTimeout(draw, 0); // after the cash refunds box fills itself (below)
        }
      }
      // Wave 5 (zv289): a cash refund logged on Need a decision? had to be remembered at count-out. Cash refunds
      // logged since this drawer was counted in fill the box (still editable). Not with the app's own register (it
      // fills both boxes). Wave 6 (zv300): a Shopify reading no longer puts it back to 0 (see till_cash above).
      const crAll = own
        ? []
        : (((S().handbook || {})[S().site] || {}).awayLog || []).filter(
            x =>
              x.sit === 'refund' &&
              x.paid === 'cash' &&
              x.how === 'full' &&
              x.ok &&
              !x.undone &&
              // fixp7 (p18): a refund saved today before this count-in (the cash waited for the training or the count-in)
              // counts too, unless an earlier count-out today already had it
              (x.at >= cashFrom ||
                (x.at >= dayStart() && !st.sessions.some(y => y.closeAt && y.closeAt > x.at && y.closeAt <= cashFrom))),
          );
      // fixp8 (p18): a refund written down while the cash waited (wait set) counts once it was handed over (gave)
      const cr = crAll.filter(x => !x.wait || x.gave),
        notGiven = crAll.filter(x => x.wait && !x.gave),
        ngLine = notGiven.length
          ? ' Not handed over yet, left out: ' +
            money(r2(notGiven.reduce((a, x) => a + (+x.amt || 0), 0))) +
            ' (' +
            notGiven.map(x => 'written down ' + A.clockAt(x.at)).join(', ') +
            ').'
          : '';
      if (!cr.length && ngLine && !typed.has(refunds))
        refunds.closest('label').after(h('p', { class: 'small muted crfill crleft' }, ngLine.trim()));
      if (cr.length && !typed.has(refunds) && amt(refunds) === 0) {
        const n = r2(cr.reduce((a, x) => a + (+x.amt || 0), 0));
        refunds.value = n.toFixed(2);
        crFilled = true;
        refunds
          .closest('label')
          .after(
            h(
              'p',
              { class: 'small muted crfill' },
              'Filled from the returns saved today: ' +
                cr.length +
                ' cash refund' +
                (cr.length > 1 ? 's' : '') +
                ' (' +
                cr.map(x => money(x.amt) + ' at ' + A.fmtTime(x.at)).join(', ') +
                "). The register's cash sales leave out refunds for older sales, so they go here. Refunded a sale from this same shift? Take that one off." +
                ngLine,
            ),
          );
      }
      // Dec 27 (a12): right after counting in, the count-out form sat under it. It folds until the closing part of the
      // day (2 PM), an hour before this person's shift ends, a count-out already started, or a drawer from an earlier day.
      const SHo = window.SSShifts,
        end = SHo && SHo.endToday ? SHo.endToday(o.who) : '',
        mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5),
        nowM = new Date().getHours() * 60 + new Date().getMinutes();
      const fresh = inJust && inJust.id === o.id && Date.now() - inJust.at < 30 * 6e4;
      const outOpen = fresh
        ? o.closingIn || nowM >= 16 * 60 || (end && mins(end) - nowM <= 60) || !!(A.closingPicked && A.closingPicked())
        : o.closingIn ||
          nowM >= 14 * 60 ||
          (end && mins(end) - nowM <= 60) ||
          (A.param && A.param() === 'out') ||
          !!loadDraft('ss-till-out-' + o.id) ||
          o.inAt < dayStart() ||
          !!o.leftOpen;
      // Dec 27 anchor 13 (a12): it opened below the fold; a tap that opens it brings the count-out into view (a redraw
      // that opens it again doesn't scroll)
      const outFold = outOpen
        ? null
        : h(
            'details',
            { class: 'card tillout-fold', 'aria-label': 'End of shift: count out' }, // fixp3 (p06): the fold has a name
            h(
              'summary',
              {
                onclick: () => {
                  if (!outFold.open) setTimeout(() => outFold.scrollIntoView({ block: 'start' }), 60);
                },
              },
              h('b', null, 'End of shift: count out', h('span', { 'aria-hidden': 'true' }, ' ›')),
            ),
            outCard,
          );
      v.append(outFold || outCard);
    }
    // Round 26 (council r48): paper counts made at closing by someone without cash training, for the owner to count out
    const papers = ((S().till || {}).paperCloses || []).filter(x => x.site === S().site && !x.checkedAt);
    if (isMgr() && papers.length)
      v.append(
        h(
          'div',
          { class: 'card warn papercloses' },
          h('h2', null, 'Paper counts to check (' + papers.length + ')'),
          h(
            'p',
            { class: 'small' },
            'Closed on paper by someone without cash training. Find the paper in the drawer and count it out here.',
          ),
          h(
            'ul',
            { class: 'small' },
            papers.map(x =>
              h(
                'li',
                null,
                x.who +
                  ' · ' +
                  A.fmtDate(A.dayOf(x.at)) +
                  ' ' +
                  A.fmtTime(x.at) +
                  (x.uncounted ? ' · in the safe, not counted: count it out here ' : ' '),
                // council r48: the owner clears each one once the paper is counted
                h(
                  'button',
                  {
                    class: 'btn quiet sm',
                    type: 'button',
                    onclick: () => {
                      x.checkedAt = new Date().toISOString();
                      x.checkedBy = me.n;
                      A.save();
                      A.route();
                    },
                  },
                  'Counted it ✓',
                ),
              ),
            ),
          ),
        ),
      );
    // history: your own shifts, or everyone's for managers
    const hist = st.sessions
      .filter(x => x.closeAt && (isMgr() || x.who === me.n))
      .slice(-30)
      .reverse();
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, isMgr() ? 'Recent shifts' : 'Your recent shifts'),
        hist.length
          ? h(
              'div',
              { class: 'list' },
              hist.map(x =>
                h(
                  'div',
                  { class: 'item' },
                  h(
                    'b',
                    null,
                    x.who + ' · ' + A.fmtTime(x.inAt) + ' to ' + A.fmtTime(x.closeAt),
                    x.closingIn ? h('span', { class: 'chip amber' }, ' Closing count: no count-in that day') : null,
                    lateSum(x) > 0
                      ? h(
                          'span',
                          { class: 'chip amber' },
                          ' Late cash sale after count-out: ' +
                            money(lateSum(x)) +
                            (x.late.some(l => l.note)
                              ? ' (' +
                                x.late
                                  .map(l => l.note)
                                  .filter(Boolean)
                                  .join(', ') +
                                ')'
                              : ''),
                        )
                      : null,
                  ),
                  h(
                    'span',
                    { class: 'small' },
                    !known(x)
                      ? 'Counted out' + (x.left != null ? ' · ' + money(x.left) + ' stayed in the drawer' : '')
                      : 'In ' +
                          money(x.inTotal) +
                          (x.inNote ? ' (note: ' + x.inNote + ')' : '') +
                          ' · sales ' +
                          money(x.sales) +
                          (x.refunds ? ' · refunds ' + money(x.refunds) : '') +
                          (sum(x, 'payout') ? ' · paid out ' + money(sum(x, 'payout')) : '') +
                          (sum(x, 'drop') ? ' · drops ' + money(sum(x, 'drop')) : '') +
                          ' · expected ' +
                          money(x.expected) +
                          ' · counted ' +
                          money(x.outTotal),
                  ),
                  x.outNote ? h('p', { class: 'small' }, 'Note: ' + x.outNote) : null,
                  isMgr() && notVisit(x)
                    ? h(
                        'p',
                        { class: 'small msg warn' },
                        'Paid out ' + money(notVisit(x)) + ' for used books: not from a visit.',
                      )
                    : null,
                  h(
                    'span',
                    null,
                    offChip(x, st.allow),
                    x.note ? h('span', { class: 'small muted' }, ' ' + x.note) : null,
                    x.staffNote ? h('span', { class: 'small muted' }, ' · ' + x.who + ': ' + x.staffNote) : null,
                    x.recount
                      ? h(
                          'span',
                          { class: 'small muted' },
                          ' · recounted in (first typed ' + money(x.recount.was) + ')',
                        )
                      : null,
                    isMgr()
                      ? fixesOf(x).map(f =>
                          h(
                            'span',
                            { class: 'small muted' },
                            ' · count-' +
                              f.field +
                              ' corrected by ' +
                              firstName(f.by) +
                              ': ' +
                              money(f.was) +
                              ' → ' +
                              money(f.now),
                          ),
                        )
                      : null,
                    recountLine(x) ? h('span', { class: 'small recountoff' }, ' · ' + recountLine(x)) : null,
                    x.recountOut && x.recountOut.afterOut
                      ? h(
                          'span',
                          { class: 'chip amber afterout' },
                          'Recounted after ' + firstName(x.closedBy) + ' clocked out',
                        )
                      : null,
                    x.salesFlag ? h('span', { class: 'chip amber' }, '⚠ ' + x.salesFlag) : null,
                  ),
                  isMgr() ? saysRow(x) : null,
                  // Dec 27 anchor 12 (a06): a count-out that already has the counter's note is one tap: Reviewed
                  canSet() && toReview(x, st.allow) && ownCount(countNames(x)) ? ownWait() : null,
                  // fixw40 (r02): one review action. It saves the typed words (if any), marks it reviewed and says so.
                  canSet() && toReview(x, st.allow) && !ownCount(countNames(x))
                    ? reviewForm(
                        t => {
                          const at = new Date().toISOString();
                          x.reviewed = Object.assign({ by: actor().n, at }, t ? { why: t } : {});
                          x.note = 'Reviewed by ' + actor().n + (t ? ': ' + t : ', ' + A.fmtTime(at)); // w25 (a05, a06): the date once
                        },
                        !!(x.outNote || x.staffNote),
                        'outreviewed',
                      )
                    : null,
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'No finished shifts yet.'),
        isMgr()
          ? h('p', { class: 'small' }, h('a', { href: '#/drawerlog' }, 'All drawer counts, by day and person ›'))
          : null,
      ),
    );
    if (isMgr() && !canSet()) v.append(A.ownPhone('Review counts and change the drawer settings'));
    if (canSet()) {
      v.append(
        quickOffer(st),
        h(
          'details',
          { class: 'card' },
          h('summary', null, h('b', null, 'Drawer settings')),
          h(
            'form',
            {
              class: 'grid',
              onsubmit: e => {
                e.preventDefault();
                const d = new FormData(e.target);
                setFloat(st, +d.get('float') || 0);
                st.cap = +d.get('cap') || 0;
                st.allow = +d.get('allow') || 0;
                A.save();
                toast('Saved');
                A.route();
              },
            },
            h(
              'label',
              { class: 'f' },
              'Starting float ($)',
              h('input', { type: 'number', name: 'float', min: '0', step: '1', value: String(floatOf(st)) }),
            ),
            h(
              'label',
              { class: 'f' },
              'Drop to the safe above ($ in bills)',
              h('input', { type: 'number', name: 'cap', min: '0', step: '10', value: String(st.cap) }),
            ),
            h(
              'label',
              { class: 'f' },
              'Tell me when over or short by more than ($)',
              h('input', { type: 'number', name: 'allow', min: '0', step: '1', value: String(st.allow) }),
            ),
            h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
          ),
        ),
      );
    }
  }

  // ---------- quick close ----------
  const isQuick = () => T().mode === 'quick';
  A.tillQuick = isQuick;
  A.setTillQuick = (on, float) => {
    const st = T();
    st.mode = on ? 'quick' : 'full';
    if (float > 0) {
      setFloat(st, r2(float));
    }
    A.save();
  };
  const asMoney = i => {
    const t = String(i.value || '').replace(/[$,\s]/g, '');
    return t === '' ? 0 : /^\d*\.?\d+$|^\d+\.$/.test(t) ? r2(+t) : NaN;
  };
  const DAY = 864e5;
  // The register's cash counts from the last close. After a gap (closed days, a missed close) it counts from this
  // morning, because the register total only reaches back two days, and the screen says so.
  function quickFrom(prev) {
    const last = prev && prev.closeAt,
      start = dayStart();
    if (last && Date.now() - new Date(last) < 47 * 36e5) return { at: last, gap: false };
    return { at: start, gap: !!last };
  }
  const lastFloatCount = st => st.floatAt || '';
  function quickCard(st, me, prev) {
    const from = quickFrom(prev),
      had = prev && prev.left != null ? prev.left : floatOf(st),
      due = !lastFloatCount(st) || Date.now() - new Date(lastFloatCount(st)) >= 7 * DAY,
      regKind = A.registerKind ? A.registerKind() : 'shopify',
      own = regKind === 'none' && !!A.registerCash;
    const box = (name, label, more) =>
      h(
        'input',
        Object.assign(
          { type: 'text', inputmode: 'decimal', name, autocomplete: 'off', oninput: touch, 'aria-label': label },
          more,
        ),
      );
    const env = box('env', 'Cash in the envelope ($)', { class: 'qenv', placeholder: '$' }),
      sales = box('qsales', 'Cash sales on the register ($)'),
      refunds = box('qrefunds', 'Cash refunds given ($)'),
      paid = box('qpaid', 'Paid out of the drawer ($)'),
      float = box('qfloat', 'What the ' + money(floatOf(st)) + ' really counted to ($)'),
      note = h('input', {
        type: 'text',
        name: 'qnote',
        maxlength: '300',
        oninput: touch,
        'aria-label': noteFor(),
      }),
      say = h('p', { class: 'small muted', 'aria-live': 'polite' }, ''),
      result = h('p', { class: 'quicksay', role: 'status' }, '');
    let posCash = null,
      asked = -1;
    // fixf1: cash already paid out for used books since the last close (A.tillPayOut), counted with Paid out
    const later = (st.outLater || []).filter(x => x.at >= from.at),
      laterSum = r2(later.reduce((a, x) => a + (+x.amt || 0), 0));
    const want = () => r2(had + asMoney(sales) - asMoney(refunds) - asMoney(paid) - laterSum - floatOf(st));
    const left = () => (due && float.value.trim() !== '' ? asMoney(float) : floatOf(st));
    const off = () => r2(asMoney(env) + left() - floatOf(st) - want());
    const bad = () => [env, sales, refunds, paid, float].find(i => isNaN(asMoney(i)));
    // Security read (Dec 27): no live over/short (or expected envelope) while counting, here too; the result
    // shows only after "Drawer closed and locked", same as the full count-out.
    const draw = () => {
      result.textContent = '';
    };
    [env, sales, refunds, paid, float].forEach(i => i.addEventListener('input', draw));
    const since = 'since ' + (from.at === dayStart() ? 'this morning' : A.fmtTime(from.at));
    if (own) {
      const c = A.registerCash(from.at);
      posCash = c.sales;
      sales.defaultValue = c.sales.toFixed(2);
      if (c.refunds) refunds.defaultValue = c.refunds.toFixed(2);
      say.textContent = 'Filled from the sales rung up in this app ' + since + '.';
    } else if (!A.demo && A.sb && regKind === 'shopify') {
      say.textContent = 'Asking the register for its cash…';
      A.sb.rpc('till_cash', { p_from: from.at, p_to: new Date().toISOString() }).then(
        r => {
          const x = r && !r.error && r.data;
          if (!x) return (say.textContent = 'Type it from the register’s own end-of-day screen.');
          posCash = r2(+x.cash || 0);
          if (sales.value.trim() === '') sales.value = posCash.toFixed(2);
          say.textContent = 'The register says ' + money(posCash) + ' in cash ' + since + ', after change.';
          draw();
        },
        () => (say.textContent = 'No connection. Type it from the register’s own end-of-day screen.'),
      );
    } else say.textContent = 'From the register’s end-of-day screen, ' + since + '.';
    const f = h(
      'form',
      { class: 'grid quickform' },
      h('label', { class: 'f' }, 'Cash in the envelope ($)', env),
      h('label', { class: 'f' }, 'Cash sales on the register ($), sales tax included', sales),
      own ? null : whereCash(regKind),
      say,
      h(
        'details',
        null,
        h('summary', { class: 'small' }, 'Gave a cash refund, or paid something out of the drawer?'),
        h('label', { class: 'f' }, 'Cash refunds given ($)', refunds),
        h('label', { class: 'f' }, 'Paid out of the drawer ($), receipt in the envelope', paid),
      ),
      laterSum
        ? h(
            'p',
            { class: 'small usedout' },
            'Cash paid for used books: ' +
              money(laterSum) +
              '. Already counted as paid out; don’t type it again above.',
          )
        : null,
      due
        ? h(
            'div',
            { class: 'msg' },
            h('b', null, 'Once a week: count the ' + money(floatOf(st)) + ' too. '),
            'It is the only money nobody has checked since the last count.',
            h('label', { class: 'f' }, 'It counted to ($)', float),
          )
        : null,
      result,
      h('label', { class: 'f' }, 'Note (needed if off by more than ' + money(st.allow) + ')', note),
      h('button', { class: 'btn', type: 'submit' }, 'Drawer closed and locked'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const b = bad();
      if (b) {
        b.focus();
        return toast('Can’t read "' + b.value + '" as money. Type just the number, like 86.50');
      }
      if (env.value.trim() === '') {
        env.focus();
        return toast('Type what is in the envelope (0 if nothing).');
      }
      if (sales.value.trim() === '') {
        sales.focus();
        return toast('Add the cash sales from the register first.');
      }
      const d = off(),
        big = Math.abs(d) > st.allow + 0.004;
      if (big && asked !== d) {
        asked = d;
        env.focus();
        return toast(
          money(Math.abs(d)) +
            (d > 0 ? ' over' : ' short') +
            '. Count the envelope once more. Same number? Write a note and tap again, or do a full count.',
        );
      }
      if (big && !note.value.trim()) {
        note.focus();
        return toast('Write a few words in the note. "Don’t know why" is fine.');
      }
      const now = new Date().toISOString(),
        s = asMoney(sales),
        kept = left(),
        paidOut = asMoney(paid),
        o = {
          id: uid(),
          site: S().site,
          who: me.n,
          quick: true,
          inAt: from.at > dayStart() ? from.at : dayStart(),
          cashFrom: from.at,
          inTotal: had,
          inWant: had,
          events: (paidOut
            ? [{ id: uid(), k: 'payout', amt: paidOut, note: 'Typed at quick close', at: now, by: me.n }]
            : []
          ).concat(later),
          sales: s,
          refunds: asMoney(refunds),
          outTotal: r2(kept + asMoney(env)),
          left: kept,
          toSafe: asMoney(env),
          closeAt: now,
          closedBy: me.n,
        };
      o.expected = expected(o);
      o.diff = r2(o.outTotal - o.expected);
      if (note.value.trim()) o.outNote = note.value.trim();
      if (posCash != null && Math.abs(s - posCash) > 0.009)
        o.salesFlag = 'Cash sales typed as ' + money(s) + '; the register said ' + money(posCash) + '.';
      if (due && float.value.trim() !== '') {
        o.floatCounted = true;
        st.floatAt = now;
      }
      st.sessions.push(o);
      if (later.length) st.outLater = (st.outLater || []).filter(x => !later.includes(x));
      justFinished = o.id;
      if (A.autoTick) A.autoTick('close', COUNT_STEP.close, me.n);
      A.save();
      A.route();
    });
    return h(
      'div',
      { class: 'card grid quickclose' },
      h('h2', null, 'Quick close'),
      h(
        'ol',
        null,
        h('li', null, 'Leave ' + money(floatOf(st)) + ' in the drawer and lock it. Small bills and coins first.'),
        h('li', null, 'Put the rest in an envelope. Write the date, the amount and your initials.'),
        h('li', null, 'Type the envelope’s amount here, and put it in the safe.'),
      ),
      from.gap
        ? h(
            'p',
            { class: 'msg warn' },
            'The last close was ' +
              A.fmtDate(A.dayOf(prev.closeAt)) +
              ', so this counts today’s sales only. Cash left from a day nobody closed will show as over: say so in the note.',
          )
        : null,
      f,
      h(
        'details',
        { class: 'small' },
        h('summary', null, 'When a full count is worth it'),
        h(
          'ul',
          null,
          h(
            'li',
            null,
            'Two people used the same drawer. A full count at the change-over shows whose shift a shortage belongs to.',
          ),
          h('li', null, 'The envelope doesn’t match the register.'),
          h('li', null, 'Someone new is on the register. It protects them as much as the store.'),
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              st.sessions.push({
                id: uid(),
                site: S().site,
                who: me.n,
                inAt: from.at > dayStart() ? from.at : dayStart(),
                cashFrom: from.at,
                inTotal: had,
                inWant: had,
                fromQuick: true,
                events: [],
              });
              A.save();
              location.hash = '#/till/out';
              A.route();
            },
          },
          'Do a full count instead',
        ),
      ),
    );
  }
  // Offered to the owner and manager, never switched on for them.
  function quickOffer(st) {
    const amt = h('input', {
      type: 'number',
      min: '1',
      step: '1',
      value: String(isQuick() ? floatOf(st) : 100),
      'aria-label': 'Always leave in the drawer, dollars',
    });
    return h(
      'details',
      { class: 'card quickoffer' },
      h(
        'summary',
        null,
        h('b', null, isQuick() ? 'Quick close is on' : 'Full counts taking too long? Try quick close'),
      ),
      h(
        'p',
        null,
        'Nobody counts in. At closing you leave a set amount, put the rest in a dated envelope and type one number. The app checks it against the register’s cash.',
      ),
      h(
        'p',
        { class: 'small' },
        h('b', null, 'What you give up: '),
        'a shortage inside the amount left behind stays hidden until it is counted, so the app asks for that once a week. And with two people on one drawer, you can’t tell whose shift it was.',
      ),
      h('label', { class: 'f' }, 'Always leave in the drawer ($)', amt),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              if (!(+amt.value > 0)) return toast('Type how much stays in the drawer.');
              A.setTillQuick(true, +amt.value);
              toast('Quick close is on, leaving ' + money(+amt.value) + '.');
              A.route();
            },
          },
          isQuick() ? 'Save the amount' : 'Use quick close',
        ),
        isQuick()
          ? h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  A.setTillQuick(false);
                  toast('Back to counting in and out.');
                  A.route();
                },
              },
              'Go back to full counts',
            )
          : null,
      ),
    );
  }

  // ---------- safe (manager and owner) ----------
  // Every envelope on its way to the bank: mid-shift drops, and the deposit envelope at the end of a shift.
  function envelopes(st) {
    const drops = [];
    st.sessions.forEach(x => {
      x.events
        .filter(e => e.k === 'drop')
        .forEach(e =>
          drops.push({ id: e.id, at: e.at, amt: e.amt, who: e.by, what: 'Drop' + (e.note ? ' · ' + e.note : '') }),
        );
      if (x.closeAt && x.toSafe > 0)
        drops.push({
          id: x.id + '-close',
          at: x.closeAt,
          amt: x.toSafe,
          who: x.closedBy || x.who,
          what: 'End of shift deposit envelope',
        });
    });
    return drops;
  }
  // What should be in the safe: the last full count, plus envelopes since, minus deposits and money taken out since.
  function safeBalance(st, sf, drops) {
    const lastCount = sf.log
      .filter(e => e.k === 'count')
      .sort((a, b) => a.at.localeCompare(b.at))
      .slice(-1)[0];
    const since = lastCount ? lastCount.at : '';
    const inSince = drops
        .filter(d => d.at > since)
        .reduce((a, d) => a + (sf.checked[d.id] ? sf.checked[d.id].amt : d.amt), 0), // what was really in the envelope
      outSince = sf.log
        .filter(e => e.at > since && (e.k === 'deposit' || e.k === 'out'))
        .reduce((a, e) => a + e.amt, 0);
    return { lastCount, bal: r2((lastCount ? lastCount.amt : 0) + inSince - outSince) };
  }
  // For the money map (moneymap.js): cash waiting for the bank, envelopes nobody has opened yet, and the last deposit.
  A.tillTrail = () => {
    if (!MGR.includes(S().tier)) return null;
    const st = T(),
      sf = SAFE(),
      drops = envelopes(st),
      deposits = sf.log.filter(e => e.k === 'deposit').map(e => e.at);
    return {
      waiting: Math.max(0, safeBalance(st, sf, drops).bal),
      unchecked: drops.filter(d => !sf.checked[d.id]).length,
      last: deposits.sort().slice(-1)[0] || '',
      float: floatOf(st),
    };
  };
  A.tillDeposit = (amt, note) => {
    SAFE().log.push({
      id: uid(),
      k: 'deposit',
      amt: r2(amt),
      note: note || '',
      at: new Date().toISOString(),
      by: actor().n,
    });
  };
  function safe(v) {
    v.append(
      head(
        'Cash · ' + A.site().name,
        'Safe log',
        'Every dollar into and out of the safe, with who and when. Only the store manager and owner see this.',
      ),
    );
    if (!MGR.includes(S().tier)) {
      v.append(h('div', { class: 'card' }, 'Only the store manager and owner see the safe.'));
      return;
    }
    const st = T(),
      sf = SAFE(),
      me = actor().n;
    const drops = envelopes(st),
      { lastCount, bal } = safeBalance(st, sf, drops);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Should be in the safe: ' + money(bal)),
        h(
          'p',
          { class: 'small muted' },
          lastCount
            ? 'From the count on ' +
                A.fmtDate(A.dayOf(lastCount.at)) +
                ' (' +
                money(lastCount.amt) +
                ' by ' +
                lastCount.by +
                '), plus drops, minus deposits and money taken out since.'
            : 'Count the safe once to set the starting balance.',
        ),
        !lastCount && A.takeoverNote ? A.takeoverNote('safe') : null, // fixp1 (p04): after a takeover
      ),
    );
    const pending = drops.filter(d => !sf.checked[d.id]).sort((a, b) => b.at.localeCompare(a.at));
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Envelopes to check'),
        h('p', { class: 'small muted' }, 'Open each envelope with a second person if you can, count it, and confirm.'),
        pending.length
          ? h(
              'div',
              { class: 'list' },
              pending.map(d =>
                h(
                  'div',
                  { class: 'item' },
                  h('b', null, money(d.amt) + ' · ' + d.what),
                  h('span', { class: 'small muted' }, A.fmtTime(d.at) + ' · ' + d.who),
                  h(
                    'form',
                    {
                      class: 'row',
                      onsubmit: e => {
                        e.preventDefault();
                        const c = r2(+new FormData(e.target).get('c'));
                        sf.checked[d.id] = { amt: c, by: me, at: new Date().toISOString() };
                        if (Math.abs(c - d.amt) > 0.004)
                          sf.log.push({
                            id: uid(),
                            k: 'adjust',
                            amt: r2(c - d.amt),
                            note: 'Envelope ' + money(d.amt) + ' counted ' + money(c) + ' (' + d.who + ')',
                            at: new Date().toISOString(),
                            by: me,
                          });
                        A.save();
                        A.route();
                      },
                    },
                    h('input', {
                      type: 'number',
                      name: 'c',
                      min: '0',
                      step: '0.01',
                      value: String(d.amt),
                      'aria-label': 'Counted amount',
                      style: 'width:8em',
                    }),
                    h('button', { class: 'btn sm', type: 'submit' }, 'Counted'),
                  ),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'Nothing waiting.'),
      ),
    );
    const f = h(
      'form',
      { class: 'card grid' },
      h('h2', null, 'Log safe money'),
      h(
        'label',
        { class: 'f' },
        'What',
        h(
          'select',
          { name: 'k' },
          h('option', { value: 'deposit' }, 'Bank deposit taken out'),
          h('option', { value: 'out' }, 'Other money taken out (change order, petty cash...)'),
          h('option', { value: 'count' }, 'Full safe count'),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Amount ($)',
        h('input', { type: 'number', name: 'amt', min: '0', step: '0.01', required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'Note (deposit slip number, reason)',
        h('input', { type: 'text', name: 'note', maxlength: '120' }),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Log it'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f);
      const k = String(d.get('k')),
        amt = r2(+d.get('amt'));
      if (k === 'count' && Math.abs(amt - bal) > 0.004)
        sf.log.push({
          id: uid(),
          k: 'adjust',
          amt: r2(amt - bal),
          note: 'Safe count was ' + money(amt) + ', expected ' + money(bal),
          at: new Date(Date.now() - 1).toISOString(),
          by: me,
        });
      sf.log.push({
        id: uid(),
        k,
        amt,
        note: String(d.get('note') || '').trim(),
        at: new Date().toISOString(),
        by: me,
      });
      A.save();
      toast('Logged');
      A.route();
    });
    v.append(f);
    const NAMES = { deposit: 'Bank deposit', out: 'Taken out', count: 'Safe count', adjust: 'Difference' };
    const all = [
      ...drops.map(d => ({ at: d.at, t: 'In · ' + d.what, amt: d.amt, by: d.who })),
      ...sf.log.map(e => ({
        at: e.at,
        t: NAMES[e.k] + (e.note ? ' · ' + e.note : ''),
        amt: e.k === 'count' || e.k === 'adjust' ? e.amt : -e.amt,
        by: e.by,
      })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 60);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'History'),
        all.length
          ? h(
              'div',
              { class: 'list' },
              all.map(x =>
                h(
                  'div',
                  { class: 'item' },
                  h('b', null, x.t),
                  h('span', { class: 'small muted' }, A.fmtTime(x.at) + ' · ' + money(x.amt) + ' · ' + x.by),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'Nothing yet.'),
      ),
    );
  }

  // Dec 27 anchor 14 (a10, a12): "Can't now: ask Jordan (manager)" sends one needed-today note; the drawer stays closed.
  const cantAsk = () => {
    const who = A.askWho ? A.askWho() : 'the owner';
    const b = h(
      'button',
      {
        class: 'btn quiet sm tillcantask',
        type: 'button',
        onclick: () => {
          const q =
            "I haven't done the cash training yet and can't do it right now, so I'm leaving the cash drawer closed. What should I do about cash today?";
          if (!A.ownerAsk(q, true)) return;
          b.replaceWith(
            h(
              'p',
              { class: 'msg small tillcantsent', role: 'status' },
              'Sent to ' +
                who +
                '. Leave the drawer closed until they answer. Their answer shows under I need the owner.',
            ),
          );
        },
      },
      'Ask ' + who,
    );
    return b;
  };
  // ---------- cash training ----------
  const LESSONS = [
    [
      'One drawer, one person',
      'You count the drawer in at the start of your shift and count it out at the end. Nobody else uses your drawer. If someone takes over, you count out and they count in.',
    ],
    [
      'The starting float',
      'Every shift starts with the same set amount. Count every bill and coin before your first sale. If it does not match, say so in the app before you start, not later.',
    ],
    [
      'Keep bills in order',
      "Bills face up, all facing the same way, each kind in its own slot. Large bills ($50 and $100) go under the tray, not in a slot. Put a customer's bill on top of the drawer until you have given change, then put it away.",
    ],
    [
      'Count change back',
      "Count the change into the customer's hand, up from the price: out loud, or bill by bill where they can see it. Close the drawer after every sale. Never leave it open or the register unattended.",
    ],
    [
      'Paid-outs need paper',
      'Cash only leaves the drawer for a reason, with a receipt or a signed slip that goes in the drawer. Log it in the app right away. Never use your own money to make change, and never take money from the drawer for yourself, even to swap.',
    ],
    [
      'Drop the extra',
      'When the drawer has more bills than the drop limit, put the extra large bills in an envelope. Write the date, time, amount and your initials on it, log the drop, and put it in the drop safe straight away.',
    ],
    // Dec 27 anchor 14 (a11): the Return screen asks for this training before cash goes back, and no card said how
    [
      'Refund in cash',
      'Do the Return on the register first, then count the cash back from the drawer, the same way as change. The register keeps the record.',
    ],
    [
      'Count out',
      'At the end of your shift, take the cash sales and refunds from the register, then count the drawer. The app shows if you are over or short. Leave the float in the drawer and put the rest in a deposit envelope in the safe.',
    ],
    [
      'Over or short',
      'Small differences happen. Never fix them with your own money or by changing the count. Write down what you know. A manager will talk it through with you; honest mistakes are how we learn.',
    ],
    [
      'Safety first',
      'If anyone demands money, give it to them. Your safety matters more than cash. Do not count cash where customers can see it, and never say how much is in the drawer or safe.',
    ],
  ];
  const quiz = { picks: {}, wrong: {} }; // kept across redraws until passed
  const QUIZ = [
    [
      'The drawer does not match the float when you count in. What do you do?',
      [
        'Start anyway and fix it at the end',
        'Note it in the app before your first sale',
        'Add money from the tips jar',
      ],
      1,
    ],
    [
      'A coworker needs to make change from your drawer during your shift. What happens?',
      [
        'They use it quickly',
        'You make the change for them: nobody else uses your drawer',
        'They write it on a sticky note',
      ],
      1,
    ],
    [
      'You pay $12 for supplies from the drawer. What do you need?',
      [
        'Nothing, just remember it',
        'A receipt or signed slip in the drawer, and log the paid-out',
        'Take it from your own pocket',
      ],
      1,
    ],
    [
      'The drawer is over the drop limit. What do you do?',
      [
        'Drop the extra large bills in a marked envelope, log it, put it in the safe',
        'Leave it until closing',
        'Put the extra in your apron',
      ],
      0,
    ],
    [
      'You are $3 short at count-out. What do you do?',
      ['Put in $3 of your own', 'Count again, record it honestly and tell a manager', 'Change the count to match'],
      1,
    ],
    [
      'A customer gets a cash refund. What comes first?',
      [
        'Hand them the cash, then ring it up later',
        'Do the Return on the register, then count the cash back from the drawer',
        'Pay them from your own pocket',
      ],
      1,
    ],
    [
      'Someone demands the money in the drawer.',
      ['Refuse', 'Give it to them and stay safe, then call 911 and the manager', 'Chase them'],
      1,
    ],
  ];
  A.cashTrainSize = () => ({ cards: LESSONS.length, qs: QUIZ.length }); // fixp1 (p01): the tip counts the real cards
  function train(v) {
    const me = actor();
    v.append(
      /^refund\.\w+$/.test((A.param && A.param()) || '')
        ? h(
            'a',
            { class: 'small', href: '#/away/' + A.param() },
            '← Back to the refund (you come back to it after you pass)',
          )
        : h('a', { class: 'small', href: '#/training' }, '← All training'),
    );
    v.append(
      head(
        'Training',
        'Cash handling',
        'How we handle the drawer and the safe. Read it through, then answer ' +
          QUIZ.length +
          ' questions. You need all of them right to run the register.',
      ),
    );
    if (trained(me.n))
      v.append(
        h(
          'div',
          { class: 'msg' },
          '✓ ' +
            me.n +
            ' passed on ' +
            A.fmtDate(A.dayOf(S().till.trained[me.n])) +
            '. You can read it again any time.',
        ),
      );
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'ol',
          { class: 'grid' },
          LESSONS.map(([t, b]) => h('li', null, h('h2', { class: 'hb' }, t), h('p', { class: 'small' }, b))), // fixp2 (p06): each topic is a heading (fixp3: a real one)
        ),
      ),
    );
    const f = h(
      'form',
      { class: 'card grid' },
      h('h2', null, 'Quick check'),
      QUIZ.map(([q, opts], i) =>
        h(
          'fieldset',
          // fixw37 (anchor 25, a10): the question is the group's name for screen readers, said with each answer
          {
            class: 'grid' + (quiz.wrong[i] ? ' quizwrong' : ''),
            id: 'quiz-q' + (i + 1),
            role: 'radiogroup',
            'aria-labelledby': 'quiz-l' + (i + 1),
          },
          h('legend', { id: 'quiz-l' + (i + 1) }, i + 1 + '. ' + q),
          quiz.wrong[i]
            ? h(
                'p',
                { class: 'msg err' }, // fixp2 (p06): read out once, in the line by Check my answers
                quiz.wrong[i] === 'none'
                  ? 'Not answered yet: pick one.'
                  : 'Look again: not this one yet. Re-read the cards above, then pick again.',
              )
            : null,
          opts.map((o, j) =>
            h(
              'label',
              { class: 'checkrow' },
              h('input', {
                type: 'radio',
                name: 'q' + i,
                value: String(j),
                checked: quiz.picks[i] === j || null,
                onchange: () => {
                  quiz.picks[i] = j;
                  delete quiz.wrong[i];
                  touch();
                },
              }),
              o,
            ),
          ),
        ),
      ),
      Object.keys(quiz.wrong).length
        ? h(
            'p',
            { class: 'msg', role: 'status' },
            Object.keys(quiz.wrong).length + ' to look at again (marked above). Your other answers are kept.',
          )
        : null,
      h('button', { class: 'btn', type: 'submit' }, 'Check my answers'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      // Round 21 (zv117, council r32): a wrong or missing answer used to blank every answer with only a passing toast.
      // Answers stay, each one to look at again is marked, and the page goes to the first.
      const d = new FormData(f),
        wrong = QUIZ.map(([, , a], i) => (+d.get('q' + i) === a && d.get('q' + i) != null ? null : i + 1)).filter(
          Boolean,
        );
      if (wrong.length) {
        quiz.wrong = {};
        wrong.forEach(n => (quiz.wrong[n - 1] = d.get('q' + (n - 1)) == null ? 'none' : 'wrong'));
        toast(
          'Not yet: look again at question' +
            (wrong.length > 1 ? 's ' : ' ') +
            wrong.join(', ') +
            '. Your other answers are kept.',
        );
        A.route();
        return setTimeout(() => {
          const el = document.getElementById('quiz-q' + wrong[0]);
          if (el) {
            el.scrollIntoView({ block: 'start' });
            const r = el.querySelector('input');
            if (r) r.focus({ preventScroll: true });
          }
        }, 30);
      }
      quiz.picks = {};
      quiz.wrong = {};
      T();
      S().till.trained[me.n] = new Date().toISOString();
      A.save();
      // fixp8 (p18): opened from a refund whose cash waited for the training: back to that refund
      const back = /^refund\.\w+$/.test((A.param && A.param()) || '') ? A.param() : '';
      toast(back ? 'Passed. Back to the refund.' : 'Passed. You can run the register now.');
      if (back) location.hash = '#/away/' + back;
      else A.go('till');
    });
    v.append(f);
    if (MGR.includes(S().tier)) {
      const tr = (S().till && S().till.trained) || {},
        vo = (S().till && S().till.vouched) || {};
      const names = teamHere()
        .filter(p => p.tier !== 'owner' && !p.left)
        .map(p => p.n);
      // Wave 3 (zv277, council r121 #22): a shift lead who already knows the drawer was stopped by the training at
      // closing. The owner can mark someone as already trained (who and when are kept). There is no "train tomorrow".
      const isOwner = S().tier === 'owner';
      const vouch = n => {
        T();
        S().till.trained[n] = new Date().toISOString();
        S().till.vouched = Object.assign({}, S().till.vouched, { [n]: { by: A.me(), at: new Date().toISOString() } });
        A.save();
        toast(n.replace(/ \(sample\)$/, '') + ' is marked as trained. They can count the drawer now.');
        A.route();
      };
      v.append(
        h(
          'div',
          { class: 'card whopassed' },
          h('h2', null, 'Who has passed'),
          h(
            'ul',
            null,
            names.map(n =>
              h(
                'li',
                null,
                n +
                  ': ' +
                  (vo[n]
                    ? 'marked trained by ' +
                      String(vo[n].by).replace(/ \(sample\)$/, '') +
                      ' ' +
                      A.fmtDate(A.dayOf(vo[n].at))
                    : tr[n]
                      ? 'passed ' + A.fmtDate(A.dayOf(tr[n]))
                      : trained(n)
                        ? 'passed'
                        : 'not yet'),
                isOwner && !trained(n)
                  ? [
                      ' ',
                      h(
                        'button',
                        {
                          class: 'btn quiet sm vouch',
                          type: 'button',
                          'aria-label': 'Mark ' + n + ' as already trained',
                          onclick: () => vouch(n),
                        },
                        'Already trained',
                      ),
                    ]
                  : null,
              ),
            ),
          ),
          isOwner
            ? h(
                'p',
                { class: 'small muted' },
                'Someone already knows how to count a drawer? Tap Already trained, and the training no longer stops them. Your name and the date are kept.',
              )
            : // fixp13 (p29): a manager can't mark it: the database keeps "already trained" the owner's (secure.sql)
              h(
                'p',
                { class: 'small muted' },
                'Only the owner can mark someone as already trained. Someone you know can count a drawer? Tell the owner: ',
                A.viewOn && A.viewOn('needowner')
                  ? h('a', { href: '#/needowner' }, 'I need the owner ›')
                  : 'call or text them',
              ),
        ),
      );
    }
  }

  // store mode: drawer status under the clock card
  // Round 27 (zv139, council r52): cash taken after the drawer was counted out would make the next count over.
  // Returns the extra words for a deposit message, or '' while a drawer is open (or none was counted today).
  A.afterCountOut = () => {
    if (!A.drawerOn()) return '';
    const t = (S().till && S().till.sites && S().till.sites[S().site]) || {},
      ss = t.sessions || [];
    if (ss.some(x => !x.closeAt)) return '';
    const today = dayStart();
    if (!ss.some(x => x.closeAt && x.closeAt >= today)) return '';
    return ' The drawer is already counted out today: ring it on the register, but put the cash in an envelope (name, amount, date) next to the deposit envelope, not in the drawer. Then add it on Cash drawer under "Sold something for cash after counting out?"';
  };
  // Wave 10 (zv338 #1, council r127 F): a cash refund by someone who can't take cash from the drawer yet.
  // 'train': not cash-trained (managers and owners skip it); 'count': nobody counted the drawer in today.
  A.cashRefundBlock = () => {
    if (!A.drawerOn()) return null;
    if (!isMgr() && !trainedNow(actor().n)) return 'train';
    return openSession() || A.afterCountOut() ? null : 'count';
  };
  A.tillLateSteps = () => {
    const ss = (T().sessions || []).filter(x => x.closeAt);
    return lateText(ss[ss.length - 1]);
  };
  // Round 56 (zv261, council r119 #12): the money steps came at closing. Right after clock-in the clock card says the next
  // one: count the drawer in, with the cash training first when it isn't done (managers and owners skip the training).
  A.tillNext = (who, tier) => {
    if (!A.drawerOn()) return null;
    const o = openSession(),
      st = T();
    if (o) return null;
    // Wave 2 (zv267): after this person counted out today, the card says the drawer is done, with no second count-in.
    const done = st.sessions
      .filter(x => x.closeAt && x.closeAt >= dayStart() && (isWho(x.who, who, true) || isWho(x.closedBy, who, true)))
      .slice(-1)[0];
    if (done)
      return h(
        'p',
        { class: 'tillnext' },
        h(
          'a',
          { href: '#/till' },
          h('b', null, 'Drawer done: '),
          done.toSafe > 0
            ? money(done.toSafe) + ' deposit, ' + money(done.left || 0) + ' stays in the drawer'
            : money(done.left || 0) + ' left in the drawer',
          ' ›',
        ),
      );
    const href = trained(who) || trained(A.me()) || MGR.includes(tier) ? '#/till' : '#/cashtrain'; // team name or login name
    if (isQuick() && href === '#/till')
      return h(
        'p',
        { class: 'tillnext' },
        h('b', null, 'At closing: '),
        h('a', { href }, 'leave ' + money(floatOf(st)) + ', the rest in an envelope ›'),
      );
    return h(
      'p',
      { class: 'tillnext' },
      h('b', null, 'Next: '),
      h(
        'a',
        { href },
        href === '#/till'
          ? 'count your drawer in' + (asking(st) ? '' : ' (' + money(floatOf(st)) + ')') + ' ›'
          : 'take the cash training (about 5 minutes), then count your drawer in' +
              (asking(st) ? '' : ' (' + money(floatOf(st)) + ')') +
              ' ›',
      ),
    );
  };
  // Wave 9 (zv327 #2, council r126): an untrained closer met "Cash training first" at the drawer, mid-close. At clock-in
  // for a closing shift (or after 3 PM) the clock card says it now, in one line with one link. Only while someone else
  // has the drawer: with no drawer open, the "Running the register?" card (tillCard) and tillNext already say it.
  // Dec 27 anchor 12 (a10, a12): found out only at the drawer at close. Not a closer (closing false): a small badge.
  // fixw36 (anchor 24, a10): closing alone, the quiz still came as a surprise at the drawer. A closer (and the closing
  // checklist's drawer step) says it in one line: what it is, how long, and why it is needed before close.
  const BEFORE_CLOSE = 'Before close: 5-min cash quiz (needed to count the drawer) ›';
  A.tillTrainBadge = (who, tier, close) =>
    !A.drawerOn() || MGR.includes(tier) || trained(who)
      ? null
      : h(
          'a',
          { class: 'chip amber trainbadge', href: '#/cashtrain' },
          close ? BEFORE_CLOSE : 'Cash training not done yet: 5 min ›',
        );
  A.tillTrainFirst = (who, tier, closing) => {
    if (!A.drawerOn() || MGR.includes(tier) || trained(who)) return null;
    const o = openSession();
    if (o && isWho(o.who, who, true)) return null;
    // no drawer open: the "Running the register?" card says it for a shift that doesn't close
    if (closing === false) return o ? h('p', { class: 'tillnext' }, A.tillTrainBadge(who, tier)) : null;
    return h('p', { class: 'tillnext traincloser', role: 'status' }, h('a', { href: '#/cashtrain' }, BEFORE_CLOSE));
  };
  // Wave 3 (zv274): clocked out with the drawer still counted in: the clock card says so until it is counted out.
  A.tillStillOpen = who => {
    if (!A.drawerOn()) return null;
    const o = openSession();
    if (!o || !isWho(o.who, who, true)) return null;
    return h(
      'p',
      { class: 'tillnext tillstillopen', role: 'status' },
      h('b', null, 'Drawer still open. '),
      h('a', { href: '#/till' }, 'Count it out now ›'),
    );
  };
  A.tillCard = (who, self) => {
    if (!A.drawerOn()) return null;
    const o = openSession(),
      st = T();
    if (o && isWho(o.who, who, self))
      return h(
        'div',
        { class: 'card' },
        h('b', null, 'You have the cash drawer'),
        h(
          'p',
          { class: 'small muted' },
          'Counted in at ' + A.fmtTime(o.inAt) + ' with ' + money(o.inTotal) + '. Count it out before you clock out.',
        ),
        h('a', { class: 'btn ghost sm', href: '#/till' }, 'Drawer: paid-out, drop or count out'),
      );
    if (o) return h('p', { class: 'small muted' }, o.who + ' has the cash drawer.');
    // Wave 6 (zv304, council A10): after this person counted out today, no more "Count the drawer in first"
    const mine = x => isWho(x, who, self) || (!!x && oneName(x) === oneName(who));
    const done = st.sessions
      .filter(x => x.closeAt && x.closeAt >= dayStart() && (mine(x.who) || mine(x.closedBy)))
      .slice(-1)[0];
    if (done)
      return h(
        'div',
        { class: 'card tilldone' },
        h('b', null, 'Drawer counted out ✓'),
        h(
          'p',
          { class: 'small muted' },
          'At ' +
            A.clockAt(done.closeAt) +
            ': ' +
            (!known(done)
              ? WITH_MGR
              : Math.abs(done.diff) < 0.005
                ? 'balanced'
                : money(Math.abs(done.diff)) + (done.diff > 0 ? ' over' : ' short')) +
            (done.outNote ? ', note sent' : '') +
            '. ' +
            (done.toSafe > 0
              ? money(done.toSafe) + ' to the safe, ' + money(done.left || 0) + ' stays in the drawer.'
              : money(done.left || 0) + ' stays in the drawer.'),
        ),
        h('a', { class: 'btn ghost sm', href: '#/till' }, 'See the drawer'),
      );
    return h(
      'div',
      { class: 'card' },
      h('b', null, 'Running the register?'),
      h(
        'p',
        { class: 'small muted' },
        trained(who)
          ? isQuick()
            ? 'No count-in here. At closing, leave ' + money(floatOf(st)) + ' and put the rest in an envelope.'
            : 'Count the drawer in first' + (asking(st) ? '.' : ': it should hold ' + money(floatOf(st)) + '.')
          : 'Take the cash training first (about 5 minutes).',
      ),
      h(
        'a',
        { class: 'btn ghost sm', href: trained(who) ? '#/till' : '#/cashtrain' },
        trained(who) ? (isQuick() ? 'Quick close' : 'Count the drawer in') : 'Cash training',
      ),
    );
  };

  // ---------- Drawer counts, by day and person (wave 1: zv259; council r119 item 10) ----------
  // A manager couldn't review overs and shorts: Cash drawer's Recent shifts said "No finished shifts yet" in the sample
  // store (it had worked shifts but no drawer counts: a seed gap, not an app bug; seedDemo fills it). This list shows each
  // shift's count-in and count-out, over or short, who counted, the notes, and corrections. Corrections are added, never
  // edited or removed: each one keeps the number it replaced, who changed it, when and why (x.fixes).
  function seedDemo() {
    const st = T();
    if (!A.demo || st.seeded || st.sessions.length) return;
    const pun = (((S().shifts || {}).punches || {})[S().site] || []).filter(p => p.out).slice(-8);
    if (!pun.length) return;
    st.seeded = true;
    const offs = [0, -3.5, 0, 1, 0, -12, 0, 0];
    pun.forEach((p, i) => {
      const sales = r2(120 + ((i * 37) % 90) + 0.4 * i),
        exp = r2(floatOf(st) + sales),
        d = offs[i % offs.length],
        out = r2(exp + d);
      st.sessions.push({
        id: uid(),
        site: S().site,
        who: p.who,
        inAt: p.in,
        inTotal: floatOf(st),
        inWant: floatOf(st),
        events: [],
        sales,
        refunds: 0,
        outTotal: out,
        expected: exp,
        diff: d,
        closeAt: p.out,
        closedBy: p.who,
        left: Math.min(out, floatOf(st)),
        toSafe: r2(out - Math.min(out, floatOf(st))),
        via: 'sample',
        ...(d < -5 ? { outNote: 'Counted twice, same number. Not sure why.' } : {}),
      });
    });
    A.save();
  }
  const fixesOf = x => (Array.isArray(x.fixes) ? x.fixes : []);
  // Wave 6 (zv296 #7, zv302 #4, council r124 A2): a manager who corrects their own drawer count, or gives the reason or
  // late count for a day they worked, is not blocked. The entry is marked own and stays flagged for the owner until the
  // owner taps Seen (on Asked of you or Drawer counts).
  const sameP = (a, b) => !!a && !!b && String(a).replace(/ \(sample\)$/, '') === String(b).replace(/ \(sample\)$/, '');
  const ownOf = names => actor().tier !== 'owner' && names.some(n => sameP(n, actor().n));
  // Dec 27 (security): a manager may not mark their own short count reviewed (it would leave the owner's Today).
  const ownCount = names =>
    actor().tier !== 'owner' && names.some(n => n && (A.samePerson ? A.samePerson(n, actor().n) : sameP(n, actor().n)));
  // Dec 27 (security, v396): a recount replaces x.diff, so a $40 short count recounted to balanced left Today. A first
  // count past the limit stays to review until someone other than the counter or recounter marks it reviewed.
  // A correction of the count-in by someone else moves what the first count should have been too: after $350 was put right
  // to $150, a first count that said "$200 short" was never short.
  const inMoved = (x, all) =>
    fixesOf(x)
      .filter(f => f.field === 'in' && f.at >= x.recountOut.at && (all || !f.own || f.seen))
      .reduce((a, f) => a + f.now - f.was, 0);
  const recounted = x =>
    !!x.recountOut && x.recountOut.was != null && (x.recountOut.want != null || x.expected != null);
  const firstWant = x => (x.recountOut.want != null ? x.recountOut.want : x.expected - inMoved(x, true));
  const firstOff = x => (recounted(x) ? r2(x.recountOut.was - firstWant(x) - inMoved(x)) : null);
  A.drawerFirstOff = firstOff; // notify.js
  const offSay = d => (Math.abs(d) < 0.005 ? 'balanced' : money(Math.abs(d)) + (d > 0 ? ' over' : ' short'));
  const pastLimit = (x, allow) => Math.abs(x.diff) > allow || Math.abs(firstOff(x) || 0) > allow;
  // the starting count was changed, or its counter says it was typed wrong, and no manager has put it right or looked yet
  const startToCheck = (x, allow) =>
    !fixesOf(x).some(f => f.field === 'in') &&
    (!!x.inSays || (!!x.recount && !!x.recount.by && Math.abs(x.recount.was - x.inTotal) > allow));
  const toReview = (x, allow) =>
    !!x.closeAt &&
    (pastLimit(x, allow) || !!(x.recountOut && x.recountOut.afterOut) || startToCheck(x, allow)) &&
    !x.note;
  const reviewDiff = (x, allow) => (Math.abs(x.diff) > allow || firstOff(x) == null ? x.diff : firstOff(x));
  const countNames = x => [x.who, x.closedBy, x.recountOut && x.recountOut.by, x.recountOut && x.recountOut.pin];
  // What the two counts said then, with the numbers of that time; a later correction is added, never mixed in.
  const recountLine = x => {
    if (!recounted(x)) return '';
    const later = fixesOf(x).filter(f => f.at >= x.recountOut.at),
      out = later.find(f => f.field !== 'in');
    return (
      'recounted from ' +
      offSay(r2(x.recountOut.was - firstWant(x))) +
      ' to ' +
      offSay(r2((out ? out.was : x.outTotal) - (x.expected - inMoved(x, true)))) +
      (later.length ? '; now ' + offSay(x.diff || 0) + ', corrected by ' + firstName(later[later.length - 1].by) : '')
    );
  };
  const ownWait = () => h('p', { class: 'small muted ownwait' }, 'Waits for the owner (your own count)');
  // "Pass on today's numbers" wrote "Drawer $201.00 short" in the note for the next shift. Put right, it says so there too.
  function fixPassedOn(x, said) {
    const now = offSay(x.diff || 0),
      re = /Drawer (balanced|\$[\d,]+\.\d\d (?:over|short))(?: \(corrected by [^)]*?; first (?:balanced|[^)]*)\))?\./,
      n = (S().handoff || []).find(
        y =>
          y.numbers &&
          (y.id === x.sharedId ||
            (y.site === S().site &&
              y.at >= x.closeAt &&
              Date.parse(y.at) - Date.parse(x.closeAt) < 12 * 36e5 &&
              (re.exec(y.numbers) || [])[1] === said)),
      );
    if (!n || now === said) return;
    const was = (/; first ([^)]*)\)/.exec(n.numbers) || [])[1] || said;
    n.numbers = n.numbers.replace(re, () => 'Drawer ' + now + ' (corrected by ' + actor().n + '; first ' + was + ').');
  }
  // The counter says the starting count was typed wrong: a manager puts it right in one tap, with both numbers kept.
  const saysRow = x =>
    !x.inSays
      ? null
      : h(
          'p',
          { class: 'small startsays' },
          saysText(x, firstName(x.inSays.by)) + ' ',
          canSet() && !fixesOf(x).some(f => f.field === 'in') && !ownCount(countNames(x))
            ? h(
                'button',
                {
                  class: 'btn ghost sm',
                  type: 'button',
                  onclick: () => {
                    addFix(
                      x,
                      'in',
                      r2(x.inSays.amt + (+x.inHeld || 0)),
                      firstName(x.inSays.by) + ' said it was typed wrong',
                    );
                    toast('Starting count put right. The first number stays on record.');
                    A.route();
                  },
                },
                'Use ' + money(x.inSays.amt),
              )
            : '',
        );
  function addFix(x, field, now, why) {
    const was = field === 'in' ? x.inTotal : x.outTotal,
      own = ownOf([x.who, x.closedBy]);
    x.fixes = fixesOf(x).concat([
      Object.assign({ at: new Date().toISOString(), by: actor().n, field, was, now, why }, own ? { own: true } : {}),
    ]);
    const said = offSay(x.diff || 0);
    if (field === 'in') {
      x.inTotal = now;
      if (x.firstIn || T().floatFrom === x.id) x.inWant = now;
      T(); // the store's starting cash follows the count it came from
    } else x.outTotal = now;
    if (!x.closeAt) return A.save(); // still open: the count-out works out over or short
    x.expected = expected(x);
    x.diff = r2(x.outTotal - x.expected);
    // a count-in put right later doesn't move the cash: what was left in the drawer and what went to the safe stay
    if (field !== 'in' || x.left == null) {
      x.left = Math.min(x.outTotal, floatOf(T()));
      x.toSafe = r2(x.outTotal - x.left);
    }
    fixPassedOn(x, said);
    A.save();
  }
  const offChip = (x, allow) =>
    !known(x)
      ? h('span', { class: 'chip grey' }, 'Result is with the manager')
      : h(
          'span',
          { class: 'chip ' + (Math.abs(x.diff) < 0.005 ? 'calm' : Math.abs(x.diff) > allow ? 'red' : 'amber') },
          Math.abs(x.diff) < 0.005 ? 'Balanced' : money(Math.abs(x.diff)) + (x.diff > 0 ? ' over' : ' short'),
        );
  // Wave 5 (zv292, council r123): a typed $21,250.00 for $212.50 went in with no question. A typed count more than 10
  // times what was expected asks once, in the form: "Did you mean $212.50?" Returns true when it asked.
  function askOdd(form, amt, v, want, go) {
    const base = Math.max(+want || 0, floatOf(T()), 1),
      old = form.querySelector('.oddask');
    if (old) old.remove();
    if (!(v > base * 10) || form.dataset.oddOk === String(v)) return false;
    const guess = r2(v / 100),
      box = h(
        'div',
        { class: 'msg warn oddask', role: 'alert' },
        h('p', null, h('b', null, money(v) + ' is far more than the ' + money(base) + ' expected. ')),
        guess >= 0.01 && guess <= base * 10 ? h('p', null, 'Did you mean ' + money(guess) + '?') : null,
        h(
          'div',
          { class: 'row' },
          guess >= 0.01 && guess <= base * 10
            ? h(
                'button',
                {
                  class: 'btn sm',
                  type: 'button',
                  onclick: () => {
                    amt.value = guess.toFixed(2);
                    box.remove();
                    go(guess);
                  },
                },
                'Yes, ' + money(guess),
              )
            : null,
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                form.dataset.oddOk = String(v);
                box.remove();
                go(v);
              },
            },
            'No, ' + money(v) + ' is right',
          ),
          // Wave 6 (zv301, council B16): the slip may be another one ($175.50 for $1,755): retype, never more guesses
          h(
            'button',
            {
              class: 'btn ghost sm oddretype',
              type: 'button',
              onclick: () => {
                box.remove();
                amt.value = '';
                amt.focus();
              },
            },
            'Let me retype',
          ),
        ),
      );
    form.append(box);
    return true;
  }
  function fixForm(x) {
    const field = h(
        'select',
        { 'aria-label': 'Which count' },
        h('option', { value: 'out' }, 'Count-out'),
        h('option', { value: 'in' }, 'Count-in'),
      ),
      amt = h('input', {
        type: 'number',
        step: '0.01',
        min: '0',
        inputmode: 'decimal',
        'aria-label': 'The right amount ($)',
      }),
      why = h('input', {
        type: 'text',
        maxlength: '140',
        'aria-label': 'Why it changed',
        placeholder: 'Why (e.g. found a $10 bill under the tray)',
      });
    return h(
      'details',
      { class: 'drawerfix' },
      h('summary', { class: 'small' }, 'Correct this count'),
      h(
        'form',
        {
          class: 'grid',
          onsubmit: e => {
            e.preventDefault();
            const v = r2(+amt.value);
            if (amt.value.trim() === '' || !(v >= 0)) return amt.focus();
            if (!why.value.trim()) {
              why.focus();
              return toast('Say why in a few words. The first number stays on record.');
            }
            const go = n => {
              addFix(x, field.value, n, why.value.trim().slice(0, 140));
              toast('Correction added. The first number stays on record, with your name.');
              A.route();
            };
            if (!askOdd(e.target, amt, v, field.value === 'in' ? floatOf(T()) : x.expected, go)) go(v);
          },
        },
        h('label', { class: 'f' }, 'Which count', field),
        h('label', { class: 'f' }, 'The right amount ($)', amt),
        h('label', { class: 'f' }, 'Why', why),
        h('button', { class: 'btn sm', type: 'submit' }, 'Add the correction'),
      ),
    );
  }
  // The cash a late-counted day should have held: the float plus that day's cash sales, if someone typed them on
  // Today's sales. Not known without them: say so instead of guessing.
  // Wave 9 (zv325 #5): the late count form asks for them too (f.cash, f.start), and those win when typed.
  const dayCash = d => {
    const x = A.daySales && A.daySales.typed(d, A.addDays(d, 1), S().site).find(e => e.cash != null);
    return x ? +x.cash : null;
  };
  function lateWant(d, amt, f) {
    const cash = f && f.cash != null ? +f.cash : dayCash(d);
    if (cash == null) return {};
    const start = f && f.start != null ? +f.start : floatOf(T()),
      want = r2(start + cash);
    return { want, cash, start, diff: r2(amt - want) };
  }
  function lateItem(f, allow) {
    return h(
      'div',
      { class: 'item lateitem' },
      h(
        'b',
        null,
        String(f.by).replace(/ \(sample\)$/, '') + ' · ',
        h('span', { class: 'chip' }, 'late'),
        ' ',
        f.diff != null ? offChip(f, allow) : null,
      ),
      h(
        'span',
        { class: 'small' },
        'Late count ' +
          money(f.amt) +
          ' (' +
          f.why +
          ')' +
          (workedOn(f.d).length ? ' · worked by ' + workedOn(f.d).join(', ') : '') +
          ' · added ' +
          A.fmtTime(f.at) +
          (f.want != null
            ? ' · should be ' + money(f.want) + ' (start ' + money(f.start) + ' + cash sales ' + money(f.cash) + ')'
            : ''),
      ),
      f.note ? h('p', { class: 'small' }, 'Note: ' + f.note) : null,
      f.want != null
        ? null
        : h(
            'p',
            { class: 'small muted' },
            'Over or short: not known. No cash sales were typed for that day. ',
            A.viewOn('sales') ? h('a', { href: '#/sales' }, "Type them on Today's sales") : null,
          ),
      fixesOf(f.src).length
        ? h(
            'ul',
            { class: 'small muted drawerfixes' },
            fixesOf(f.src).map(x =>
              h(
                'li',
                null,
                ownChip(x),
                S().tier === 'owner' && x.own && !x.seen ? seenBtn(x) : null,
                'Corrected ' +
                  A.fmtTime(x.at) +
                  ' by ' +
                  x.by +
                  ': ' +
                  money(x.was) +
                  ' → ' +
                  money(x.now) +
                  ' (' +
                  x.why +
                  ')',
              ),
            ),
          )
        : null,
      f.src.reviewed
        ? h(
            'p',
            { class: 'small muted latereviewed' },
            'Reviewed by ' +
              f.src.reviewed.by +
              (f.src.reviewed.at ? ', ' + A.fmtTime(f.src.reviewed.at) : '') +
              (f.src.reviewed.why ? ': ' + f.src.reviewed.why : ''),
          )
        : null,
      // Dec 27 anchor 12 (a06): the count already had a note and Today still said "1 count short past the limit".
      // One tap marks it reviewed (who and when stay on the record); the box is there for a few more words.
      f.diff != null && Math.abs(f.diff) > allow && !f.src.reviewed && ownCount([f.by]) ? ownWait() : null,
      f.diff != null && Math.abs(f.diff) > allow && !f.src.reviewed && !ownCount([f.by])
        ? h(
            'div',
            { class: 'latereview' },
            reviewForm(t => {
              f.src.reviewed = Object.assign({ by: actor().n, at: new Date().toISOString() }, t ? { why: t } : {});
            }, !!f.note),
          )
        : null,
      lateFixForm(f),
    );
  }
  // Wave 5 (zv292, council r123): a late count could not be corrected. Like a shift's count, a correction is added and
  // the first number, who and why stay (f.fixes); only the amount in use changes.
  function lateFixForm(f) {
    const amt = h('input', {
        type: 'number',
        step: '0.01',
        min: '0',
        inputmode: 'decimal',
        'aria-label': 'The right amount ($)',
      }),
      why = h('input', {
        type: 'text',
        maxlength: '140',
        'aria-label': 'Why it changed',
        placeholder: 'Why (e.g. typo, missed the dot)',
      });
    return h(
      'details',
      { class: 'drawerfix' },
      h('summary', { class: 'small' }, 'Correct this count'),
      h(
        'form',
        {
          class: 'grid',
          onsubmit: e => {
            e.preventDefault();
            const v = r2(+amt.value);
            if (amt.value.trim() === '' || !(v >= 0)) return amt.focus();
            if (!why.value.trim()) {
              why.focus();
              return toast('Say why in a few words. The first number stays on record.');
            }
            const go = n => {
              const x = f.src;
              x.fixes = fixesOf(x).concat([
                {
                  at: new Date().toISOString(),
                  by: actor().n,
                  was: x.amt,
                  now: n,
                  why: why.value.trim().slice(0, 140),
                  ...(ownOf(workedOn(f.d)) ? { own: true } : {}),
                },
              ]);
              x.amt = n;
              A.save();
              toast('Correction added. The first number stays on record, with your name.');
              A.route();
            };
            if (!askOdd(e.target, amt, v, f.want, go)) go(v);
          },
        },
        h('label', { class: 'f' }, 'The right amount ($)', amt),
        h('label', { class: 'f' }, 'Why', why),
        h('button', { class: 'btn sm', type: 'submit' }, 'Add the correction'),
      ),
    );
  }
  // A count past the limit, looked at: a few words, kept with the name (clears it from Today's Needs you).
  // w25 (a05): with a note already written, "Mark reviewed" said "Fill in What happened first".
  // anchor 19 (a05): the box started with the counter's note, so the review repeated it. It starts empty and is optional.
  // fixw40 (r02): typing words then "Mark reviewed" gave no message, and the one-tap "Reviewed" sat beside it. Now one
  // button: "Reviewed" when the count already has a note and the box is empty, "Mark reviewed" once words are typed.
  // Either way it saves the words, marks it reviewed and confirms. ownCount still hides it on a manager's own count.
  const reviewForm = (save, hasNote, cls) => {
    const inp = h('input', {
        type: 'text',
        name: 'n',
        maxlength: '140',
        'aria-label': 'What happened',
        placeholder: 'What happened, if anything to add (optional)',
      }),
      lab = () => (hasNote && !inp.value.trim() ? 'Reviewed' : 'Mark reviewed'),
      btn = h('button', { class: 'btn sm' + (cls ? ' ' + cls : ''), type: 'submit' }, lab());
    inp.addEventListener('input', () => (btn.textContent = lab()));
    return h(
      'form',
      {
        class: 'row reviewform',
        onsubmit: e => {
          e.preventDefault();
          const t = inp.value.trim().slice(0, 140);
          save(t);
          A.save();
          inp.value = '';
          toast('Reviewed' + (t ? ', with your note' : '') + '. It is off Today, and kept here with your name.');
          A.route();
        },
      },
      inp,
      btn,
    );
  };
  function drawerLog(v) {
    v.append(
      head(
        'Cash · ' + A.site().name,
        'Drawer counts',
        'Every shift: counted in, counted out, over or short, and who counted.',
      ),
    );
    v.lastChild.querySelector('p').classList.add('teach'); // fixp3 (p07): Expert opens it with the title's ?
    if (!MGR.includes(S().tier)) {
      v.append(A.needLevel('manager', 'Drawer counts'));
      return;
    }
    v.append(
      h('p', { class: 'small tocount' }, 'To count a drawer now: ', h('a', { href: '#/till' }, 'Cash drawer ›')),
    );
    seedDemo();
    const st = T(),
      all = st.sessions.filter(x => x.closeAt).reverse(),
      // Wave 4 (zv281, zv283): late counts for a day with no count show here too, with the expected cash if known.
      lates = Object.keys(st.missFix || {})
        .sort()
        .reverse()
        .flatMap(d =>
          fixesFor(d)
            .filter(f => f.kind === 'late')
            .map(f => Object.assign({ d, src: f }, f, lateWant(d, f.amt, f))),
        ),
      // The picker lists everyone who counted and the team here, so "Pick a person" has people to pick.
      people = [
        ...new Set(
          all
            .flatMap(x => [oneName(x.who), x.closedBy && oneName(x.closedBy)])
            .concat(lates.flatMap(f => dayOwners(f.d, f.by).concat([oneName(f.by)])))
            .concat(
              teamHere()
                .filter(p => !p.left)
                .map(p => p.n),
            ),
        ),
      ]
        .filter(Boolean)
        .sort(),
      who = A.param() && people.includes(A.param()) ? A.param() : '',
      // Dec 27 (a06): a person's counts are the shifts they worked and the counts they made (counted out, late count)
      list = all
        .filter(x => !who || oneName(x.who) === who || (x.closedBy && oneName(x.closedBy) === who))
        .slice(0, 60),
      lateList = lates.filter(f => !who || dayOwners(f.d, f.by).includes(who) || oneName(f.by) === who);
    const pick = h(
      'select',
      {
        'aria-label': 'Whose counts',
        onchange: e =>
          (location.hash = '#/drawerlog' + (e.target.value ? '/' + encodeURIComponent(e.target.value) : '')),
      },
      h('option', { value: '' }, 'Everyone'),
      people.map(n => h('option', { value: n, selected: n === who || null }, n)),
    );
    const shown = list.filter(known),
      knownLate = lateList.filter(f => f.diff != null),
      tot = shown.reduce((a, x) => a + x.diff, 0) + knownLate.reduce((a, f) => a + f.diff, 0),
      offN = shown.concat(knownLate).filter(x => pastLimit(x, st.allow)).length,
      n = list.length + lateList.length;
    // fixw38 (anchor 26, a05): the week first, in one line: days counted, days not counted, net over or short
    const wk7 = A.addDays(A.isoDay(new Date()), -7),
      wkShown = shown.filter(x => A.dayOf(x.closeAt) >= wk7),
      wkLate = knownLate.filter(f => f.d >= wk7),
      wkNet = wkShown.reduce((a, x) => a + x.diff, 0) + wkLate.reduce((a, f) => a + f.diff, 0),
      wkDays = new Set(
        list
          .filter(x => A.dayOf(x.closeAt) >= wk7)
          .map(x => A.dayOf(x.closeAt))
          .concat(lateList.filter(f => f.d >= wk7).map(f => f.d)),
      ).size,
      wkMiss = who ? 0 : missedCounts().length,
      // (only when it says more than the line under it: days not counted, or older counts in that line)
      wkLine =
        (wkDays || wkMiss) &&
        (wkMiss ||
          wkShown.length + wkLate.length < shown.length + knownLate.length ||
          lateList.length > knownLate.length)
          ? h(
              'p',
              { class: 'drawerwk7' },
              h('b', null, 'Last 7 days: '),
              wkDays + ' day' + (wkDays === 1 ? '' : 's') + ' counted',
              wkMiss ? ' · ' + wkMiss + ' not counted' : '',
              ' · net ',
              h(
                'b',
                null,
                !wkShown.length && !wkLate.length
                  ? 'unknown'
                  : Math.abs(wkNet) < 0.005
                    ? 'even'
                    : money(Math.abs(wkNet)) + (wkNet > 0 ? ' over' : ' short'),
              ),
            )
          : null;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('label', { class: 'f' }, 'Show', pick),
        wkLine,
        n
          ? h(
              'p',
              { class: 'small drawersum' },
              list.length || !lateList.length ? list.length + ' shift' + (list.length === 1 ? '' : 's') + ' · ' : '',
              lateList.length ? lateList.length + ' late count' + (lateList.length > 1 ? 's' : '') + ' · ' : '',
              'net ',
              // Wave 5 (zv292): with nothing to compare (a late count, no sales typed) it is not known, not "even"
              h(
                'b',
                null,
                !shown.length && !knownLate.length
                  ? 'unknown'
                  : Math.abs(tot) < 0.005
                    ? 'even'
                    : money(Math.abs(tot)) + (tot > 0 ? ' over' : ' short'),
              ),
              !list.length && !knownLate.length
                ? ' (no cash sales typed to compare)'
                : knownLate.length < lateList.length
                  ? ' (' +
                    (lateList.length - knownLate.length) +
                    ' late count' +
                    (lateList.length - knownLate.length > 1 ? 's' : '') +
                    ' not known)'
                  : '',
              offN ? ' · ' + offN + ' past the ' + money(st.allow) + ' limit' : '',
            )
          : h(
              'p',
              { class: 'muted' },
              who
                ? 'No drawer counts by or for ' + who + ' yet.'
                : // Wave 5 (zv291): "No drawer counted out yet" read as nothing ever counted; say what there is
                  (openSession()
                    ? 'No count-outs to list. ' + openSession().who + ' has the drawer counted in now. '
                    : 'No count-outs to list. ') +
                    'Each count-out on Cash drawer shows here. The last 7 days are below.',
            ),
      ),
    );
    // Dec 27 (a06): counts saved in the last 7 days come first (a late count sat under five open forms), then the
    // days still missing, the week, and older counts last.
    const wk = A.addDays(A.isoDay(new Date()), -7);
    const boxOf = (items, lates, title) => {
      let day = '';
      const box = h(
        'div',
        { class: 'card drawerlog' + (title ? ' drawerold' : '') },
        title ? h('h2', null, title) : null,
      );
      const dayHead = d => {
        if (d !== day) {
          day = d;
          box.append(h('h3', null, A.fmtDate(d)));
        }
      };
      const lateQ = lates.slice();
      const lateUpTo = d => {
        while (lateQ.length && lateQ[0].d >= d) {
          const f = lateQ.shift();
          dayHead(f.d);
          box.append(lateItem(f, st.allow));
        }
      };
      items.forEach(x => {
        const d = A.dayOf(x.closeAt);
        lateUpTo(d);
        dayHead(d);
        box.append(shiftItem(x));
      });
      lateUpTo('');
      return items.length || lates.length ? box : null;
    };
    const shiftItem = x => {
      const fx = fixesOf(x);
      return h(
        'div',
        { class: 'item' },
        h('b', null, x.who + ' · ' + A.fmtTime(x.inAt) + ' to ' + A.fmtTime(x.closeAt), ' ', offChip(x, st.allow)),
        h(
          'span',
          { class: 'small' },
          !known(x)
            ? 'The numbers are with the manager.'
            : 'Counted in ' +
                money(x.inTotal) +
                ' (by ' +
                x.who +
                ') · counted out ' +
                money(x.outTotal) +
                ' (by ' +
                (x.closedBy || x.who) +
                ') · should be ' +
                money(x.expected),
        ),
        [
          x.inNote && 'Count-in note: ' + x.inNote,
          x.outNote && 'Count-out note: ' + x.outNote,
          x.staffNote && x.who + ': ' + x.staffNote,
          x.note,
        ]
          .filter(Boolean)
          .map(t => h('p', { class: 'small' }, t)),
        recountInLine(x) ? h('p', { class: 'small muted' }, recountInLine(x)) : null,
        saysRow(x),
        x.recountOut
          ? h(
              'p',
              { class: 'small muted' },
              'Recounted by ' +
                x.recountOut.by +
                (x.recountOut.pin ? ' with ' + x.recountOut.pin + "'s PIN" : '') +
                ': first count-out was ' +
                money(x.recountOut.was) +
                (recountLine(x) ? ' (' + recountLine(x) + ')' : '') +
                '.' +
                (x.recountOut.afterOut
                  ? ' The recount came after ' +
                    firstName(x.closedBy) +
                    ' clocked out at ' +
                    A.fmtTime(x.recountOut.afterOut) +
                    '.'
                  : ''),
            )
          : null,
        fx.length
          ? h(
              'ul',
              { class: 'small muted drawerfixes' },
              fx.map(f =>
                h(
                  'li',
                  null,
                  ownChip(f),
                  S().tier === 'owner' && f.own && !f.seen ? seenBtn(f) : null,
                  'Corrected ' +
                    A.fmtTime(f.at) +
                    ' by ' +
                    f.by +
                    ': count-' +
                    f.field +
                    ' ' +
                    money(f.was) +
                    ' → ' +
                    money(f.now) +
                    ' (' +
                    f.why +
                    ')',
                ),
              ),
            )
          : null,
        fixForm(x),
      );
    };
    const recent = x => A.dayOf(x.closeAt) >= wk,
      first = boxOf(
        list.filter(recent),
        lateList.filter(f => f.d >= wk),
      );
    if (first) v.append(first);
    const miss = missedCard(who);
    if (miss) v.append(miss);
    if (!who) v.append(weekCard());
    const older = boxOf(
      list.filter(x => !recent(x)),
      lateList.filter(f => f.d < wk),
      first ? 'Earlier counts' : '',
    );
    if (older) v.append(older);
    v.append(
      h(
        'p',
        { class: 'small muted teach' },
        'Corrections never erase: the first number, who changed it and why stay on every shift.',
      ),
    );
  }
  A.tillSeedDemo = seedDemo;
  // The way out for a store that doesn't count a drawer, where its owner meets the screen.
  function drawerPage(v) {
    drawer(v);
    if (S().tier === 'owner')
      v.append(
        h(
          'p',
          { class: 'small muted nodrawer' },
          "Don't count a drawer at this store? ",
          h('a', { href: '#/setup' }, 'Switch it off on Set up this location ›'),
        ),
      );
  }
  A.register({
    id: 'till',
    name: 'Cash drawer and safe',
    what: 'Count the drawer in and out each shift, paid-outs and safe drops, over or short per person, a safe log for managers, and cash training.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      till: { t: 'Cash drawer', ic: '💵', render: drawerPage },
      safe: { t: 'Safe log', ic: '🔐', render: safe, min: 'manager' },
      cashtrain: { t: 'Cash training', ic: '🎓', render: train, hidden: true },
      drawerlog: { t: 'Drawer counts', ic: '🧾', render: drawerLog, hidden: true, min: 'manager' },
    },
  });
  // Wave 2 (zv265, zv269; council r120 item 18): a day someone worked the store but nobody counted the drawer.
  // Only the last 7 days before today, only staff clock-ins (the owner's own count is optional), and never sample
  // punches. Quiet when every worked day has a count.
  // Wave 3 (zv273, zv271): the Today alert opened Drawer counts with no way to fix a missing day. Each day can get a
  // late count or a reason; both are added, never edited or removed (st.missFix[day] = [{kind, amt, why, by, at}]).
  const fixesFor = d => ((T().missFix || {})[d] || []).filter(Boolean);
  function addMissFix(d, e) {
    const st = T();
    st.missFix = st.missFix || {};
    st.missFix[d] = fixesFor(d).concat([
      Object.assign({ by: actor().n, at: new Date().toISOString() }, e, ownOf(workedOn(d)) ? { own: true } : {}),
    ]);
    A.save();
  }
  // Own entries the owner has not seen yet: [{e (the entry), t (what happened)}].
  function ownFlags() {
    if (!T()) return [];
    const out = [];
    T().sessions.forEach(x =>
      fixesOf(x)
        .filter(f => f.own && !f.seen)
        .forEach(f =>
          out.push({
            e: f,
            t:
              'corrected their own ' +
              (f.field === 'in' ? 'count-in' : 'count-out') +
              ' (' +
              A.fmtTime(x.inAt) +
              '): ' +
              money(f.was) +
              ' → ' +
              money(f.now) +
              ' (' +
              f.why +
              ')',
          }),
        ),
    );
    Object.keys(T().missFix || {}).forEach(d =>
      fixesFor(d).forEach(f => {
        if (f.own && !f.seen)
          out.push({
            e: f,
            t:
              (f.kind === 'late'
                ? 'added a late count for a day they worked, ' + money(f.amt)
                : 'gave the reason for a day they worked') +
              ' (' +
              dayName(d) +
              '): ' +
              f.why,
          });
        fixesOf(f)
          .filter(g => g.own && !g.seen)
          .forEach(g =>
            out.push({
              e: g,
              t:
                'corrected their own late count (' +
                dayName(d) +
                '): ' +
                money(g.was) +
                ' → ' +
                money(g.now) +
                ' (' +
                g.why +
                ')',
            }),
          );
      }),
    );
    return out;
  }
  const seenBtn = e =>
    h(
      'button',
      {
        class: 'btn ghost sm',
        type: 'button',
        onclick: () => {
          e.seen = { by: actor().n, at: new Date().toISOString() };
          A.save();
          toast('Marked seen. It stays on record.');
          A.route();
        },
      },
      'Seen',
    );
  const ownChip = e =>
    e && e.own && !e.seen
      ? h(
          'span',
          { class: 'chip amber ownflag' },
          S().tier === 'owner' ? 'Their own drawer: for you to see' : 'Flagged for the owner',
        )
      : null;
  // For Asked of you (knowhow.js): the owner's rows, each with Seen.
  A.drawerOKRows = () =>
    S().tier === 'owner' && S().till && A.drawerOn()
      ? ownFlags().map(o =>
          h(
            'li',
            { class: 'okrow drawerflag' },
            h('span', { class: 'small muted' }, String(o.e.by).replace(/ \(sample\)$/, '') + ' · ' + A.fmtTime(o.e.at)),
            h('p', null, String(o.e.by).replace(/ \(sample\)$/, '') + ' ' + o.t + '.'),
            h(
              'div',
              { class: 'row' },
              seenBtn(o.e),
              h('a', { class: 'small', href: '#/drawerlog' }, 'Drawer counts ›'),
            ),
          ),
        )
      : [];
  const dayName = d =>
    new Date(d + 'T12:00:00')
      .toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
      .replace(',', '');
  function missForm(d, kind) {
    const amt = h('input', {
        type: 'number',
        step: '0.01',
        min: '0',
        inputmode: 'decimal',
        'aria-label': 'Cash counted ($)',
        'aria-describedby': 'ccfloat-' + d,
      }),
      // Wave 9 (zv325 #5): that day's cash sales and starting cash, so over or short can be shown
      num = (label, ph) =>
        h('input', {
          type: 'number',
          step: '0.01',
          min: '0',
          inputmode: 'decimal',
          'aria-label': label,
          placeholder: ph == null ? '' : String(ph),
        }),
      known = dayCash(d),
      cash = num("That day's cash sales ($)", known),
      start = num('Cash in the drawer at the start ($)', floatOf(T())),
      // Dec 27 (a06): a late count off by more than the limit asks for a note, like a count-out (same rule)
      note = h('input', {
        type: 'text',
        maxlength: '140',
        'aria-label': 'Note (needed if off by more than ' + money(T().allow) + ')',
      }),
      why = h('input', {
        type: 'text',
        maxlength: '140',
        'aria-label': kind === 'late' ? 'Where it was counted' : 'Reason',
        placeholder:
          kind === 'late'
            ? 'e.g. counted the deposit envelope in the safe'
            : 'e.g. store closed, cash stayed in the safe',
      });
    return h(
      'details',
      // fixw30 (a06): named by its day, so a redraw after one day is saved never opens the next day's form (shell.js partKey)
      { class: 'missfix', 'data-part': kind + d },
      // fixw38 (anchor 26, a06): each one names its day for a screen reader (dozens read alike)
      h(
        'summary',
        {
          class: 'small',
          'aria-label': (kind === 'late' ? 'Add a late count for ' : 'Give a reason for ') + dayName(d),
        },
        kind === 'late' ? 'Add a late count' : 'Give a reason',
      ),
      h(
        'form',
        {
          class: 'grid',
          onsubmit: e => {
            e.preventDefault();
            const v = r2(+amt.value);
            if (kind === 'late' && (amt.value.trim() === '' || !(v >= 0))) return amt.focus();
            if (!why.value.trim()) {
              why.focus();
              return toast(kind === 'late' ? 'Say in a few words what you counted.' : 'Say why in a few words.');
            }
            const cs = cash.value.trim() === '' ? null : r2(+cash.value),
              sv = start.value.trim() === '' ? null : r2(+start.value);
            if (kind === 'late' && ((cs != null && !(cs >= 0)) || (sv != null && !(sv >= 0))))
              return toast('Type just the number, like 86.50');
            const more = Object.assign({}, cs != null ? { cash: cs } : {}, sv != null ? { start: sv } : {});
            const nt = note.value.trim(),
              form = e.target;
            const go = n => {
              const off = kind === 'late' ? lateWant(d, n, more).diff : null;
              if (off != null && Math.abs(off) > T().allow + 0.004 && !nt) {
                if (form.dataset.asked !== String(n)) {
                  form.dataset.asked = String(n);
                  amt.focus();
                  // fixw30 (a06): say which cash sales figure it used; the typed boxes stay as they are
                  return toast(
                    money(Math.abs(off)) +
                      (off > 0 ? ' over' : ' short') +
                      '. Count it once more. Same number? Write a note and tap again.' +
                      (cs != null
                        ? ' Cash sales: ' + money(cs) + ' as typed.'
                        : known != null
                          ? ' Using ' + money(known) + " cash sales from that day's sales."
                          : ''),
                  );
                }
                note.focus();
                return toast('Write a few words in the note. "Don’t know why" is fine.');
              }
              addMissFix(
                d,
                kind === 'late'
                  ? Object.assign({ kind, amt: n, why: why.value.trim() }, more, nt ? { note: nt } : {})
                  : { kind, why: why.value.trim() },
              );
              toast(
                'Added for ' +
                  dayName(d) +
                  ', with your name and the time. ' +
                  (off != null && Math.abs(off) > T().allow + 0.004
                    ? 'It is past the limit, so it waits in Drawer counts until ' +
                      (S().tier === 'manager' ? 'the owner' : 'a manager or the owner') +
                      ' marks it reviewed.'
                    : 'It is off the Today list now.'),
              );
              A.route();
            };
            if (kind !== 'late' || !askOdd(e.target, amt, v, (lateWant(d, v, more) || {}).want, go)) go(v);
          },
        },
        kind === 'late'
          ? [
              h('ol', { class: 'small' }, [
                h('li', null, 'Count the cash from that day (the drawer or its envelope).'),
                h('li', null, 'Type the total and where you counted it.'),
                // fixw37 (a05): only the true one: the cash sales the app has for that day, or that it has none
                h(
                  'li',
                  null,
                  known != null
                    ? 'Check ' + dayName(d) + "'s cash sales: the app has " + money(known) + '.'
                    : 'Type ' + dayName(d) + "'s cash sales from the register, so the app can show over or short.",
                ),
              ]),
              // fixp2 (b04): said up front, so nobody types only the day's sales cash
              h(
                'label',
                { class: 'f' },
                'Cash counted ($)',
                amt,
                h(
                  'span',
                  { class: 'small muted', id: 'ccfloat-' + d },
                  'All the cash, including the ' + money(floatOf(T())) + ' float.',
                ),
              ),
              h(
                'label',
                { class: 'f' },
                "That day's cash sales ($)",
                cash,
                h(
                  'span',
                  { class: 'small muted' },
                  known != null
                    ? 'Leave empty to use ' + money(known) + ', the cash sales saved for ' + dayName(d) + '.'
                    : 'No cash sales saved for ' + dayName(d) + ". Type them, or over or short can't be shown.",
                ),
              ),
              h(
                'label',
                { class: 'f' },
                'Cash in the drawer at the start ($)',
                start,
                h('span', { class: 'small muted' }, 'Empty: uses the float, ' + money(floatOf(T())) + '.'),
              ),
            ]
          : null,
        h('label', { class: 'f' }, kind === 'late' ? 'What you counted' : 'Why there was no count', why),
        kind === 'late'
          ? h('label', { class: 'f' }, 'Note (needed if off by more than ' + money(T().allow) + ')', note)
          : null,
        h(
          'button',
          {
            class: 'btn sm',
            type: 'submit',
            'aria-label': (kind === 'late' ? 'Add the late count for ' : 'Add the reason for ') + dayName(d),
          },
          kind === 'late' ? 'Add the late count' : 'Add the reason',
        ),
      ),
    );
  }
  // anchor 17 (a06): 5 missing days took 5 forms. One reason for all of them; each day still gets its own record.
  function sameReason(days) {
    const why = h('input', {
      type: 'text',
      maxlength: '140',
      'aria-label': 'Reason for all ' + days.length + ' days',
      placeholder: 'e.g. counted on paper, sheets in the office',
    });
    return h(
      'details',
      { class: 'missfix missall' },
      h('summary', { class: 'small' }, 'Give the same reason for all ' + days.length + ' days'),
      h(
        'form',
        {
          class: 'grid',
          onsubmit: e => {
            e.preventDefault();
            const w = why.value.trim();
            if (!w) {
              why.focus();
              return toast('Say why in a few words.');
            }
            days.forEach(d => addMissFix(d, { kind: 'reason', why: w }));
            toast(
              'Added the reason to ' +
                days.length +
                ' days, each with your name and the time. A late count can still be added.',
            );
            A.route();
          },
        },
        h('p', { class: 'small muted' }, 'Each day gets its own record: ' + days.map(dayName).join(', ') + '.'),
        h('label', { class: 'f' }, 'Why there was no count', why),
        h('button', { class: 'btn sm', type: 'submit' }, 'Add the reason to all ' + days.length),
      ),
    );
  }
  function missedCard(who) {
    const list = missedCounts().filter(x => !who || x.who.map(oneName).includes(who)),
      st = T(),
      // late counts sit in the list below with the shifts (wave 4); here only the reasons
      done = Object.keys(st.missFix || {})
        .filter(d => fixesFor(d).some(f => f.kind !== 'late' && (!who || dayOwners(d, f.by).includes(who))))
        .sort()
        .reverse()
        .slice(0, 14);
    // anchor 17 (a05): worked days older than the last 7 dropped off. They fold under one line, by month.
    const earlier = missedCounts(90, A.addDays(A.isoDay(new Date()), -7)).filter(
      x => !who || x.who.map(oneName).includes(who),
    );
    if (!list.length && !done.length && !earlier.length) return null;
    // w31 (a08, a06): days from before the store's first count in the app ("70 earlier worked days"). The owner closes
    // them in one tap with one reason; days after the first count stay. Undo takes them back.
    const first = st.sessions
        .map(x => x.inAt || x.closeAt)
        .filter(Boolean)
        .map(t => A.isoDay(new Date(t)))
        .sort()[0],
      pre = first && S().tier === 'owner' && !who ? list.concat(earlier).filter(x => x.d < first) : [];
    const preBtn = pre.length
      ? h(
          'p',
          { class: 'small precount' },
          h(
            'button',
            {
              class: 'btn ghost sm precountbtn',
              type: 'button',
              onclick: () => {
                const at = new Date().toISOString(),
                  why = 'We did not count the drawer per shift before ' + dayName(first) + ' (before the app)';
                pre.forEach(x => addMissFix(x.d, { kind: 'reason', why, at, pre: first }));
                A.route();
                A.undoToast(
                  'Closed ' + pre.length + ' day' + (pre.length > 1 ? 's' : '') + ' before ' + dayName(first) + '.',
                  () => {
                    pre.forEach(x => {
                      const mf = T().missFix || {};
                      mf[x.d] = fixesFor(x.d).filter(f => !(f.pre === first && f.at === at));
                      if (!mf[x.d].length) delete mf[x.d];
                    });
                    A.save();
                    A.route();
                    toast('Put back.');
                  },
                  120000,
                );
              },
            },
            "We didn't count per shift before " + dayName(first) + ': close these (' + pre.length + ')',
          ),
        )
      : null;
    const missRow = x =>
      h(
        'div',
        { class: 'item missday', 'data-day': x.d },
        h(
          'p',
          { class: 'missdayline' },
          h('b', null, dayName(x.d)),
          h(
            'span',
            { class: 'small' },
            ' · ' +
              (x.salesOnly
                ? 'Sales typed, nobody clocked in'
                : 'Worked: ' + x.who.map(n => n.replace(/ \(sample\)$/, '')).join(', ')),
          ),
        ),
        h('div', { class: 'row missacts' }, missForm(x.d, 'late'), missForm(x.d, 'reason')),
      );
    const months = {};
    earlier.forEach(x => (months[x.d.slice(0, 7)] = months[x.d.slice(0, 7)] || []).push(x));
    return h(
      'div',
      { class: 'card missedcounts' },
      h('h2', null, list.length ? 'Days with no drawer count' : 'Reasons for days with no count'),
      list.length
        ? h(
            'p',
            { class: 'small teach' },
            'Someone worked, but nobody counted the drawer. Fix each day one of two ways:',
          )
        : null,
      // Dec 27 (a06): each day is one row; its two forms open from it
      // w28 (a06, a08): folded, the row showed two small buttons with no words. Now the two are in view, by name.
      list.map(missRow),
      list.length > 1 ? sameReason(list.map(x => x.d)) : null,
      preBtn,
      earlier.length
        ? h(
            'details',
            { class: 'missearlier' },
            h(
              'summary',
              { class: 'small' },
              (list.length ? 'and ' : '') +
                earlier.length +
                ' earlier worked day' +
                (earlier.length > 1 ? 's' : '') +
                ' never counted ›',
            ),
            Object.keys(months)
              .sort()
              .reverse()
              .map(k =>
                h(
                  'div',
                  { class: 'missmonth' },
                  h(
                    'h3',
                    null,
                    new Date(k + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) +
                      ' · ' +
                      months[k].length,
                  ),
                  months[k].map(missRow),
                ),
              ),
            earlier.length > 1 ? sameReason(earlier.map(x => x.d)) : null,
          )
        : null,
      done.length
        ? h(
            'ul',
            { class: 'small muted missdone' },
            done.map(d => {
              // Wave 7 (zv306 #5): the reason stays "count pending" until someone adds a late count.
              // It sits on the reason's own row, so a fixed day is still one line in the list.
              const pending = !fixesFor(d).some(f => f.kind === 'late'),
                rs = fixesFor(d).filter(f => f.kind !== 'late');
              return rs.map((f, i) =>
                h(
                  'li',
                  pending && i === rs.length - 1 ? { class: 'pending', 'data-day': d } : null,
                  ownChip(f),
                  S().tier === 'owner' && f.own && !f.seen ? seenBtn(f) : null,
                  dayName(d) +
                    ': ' +
                    (f.kind === 'late' ? 'late count ' + money(f.amt) + ' (' + f.why + ')' : 'reason: ' + f.why) +
                    ' · by ' +
                    String(f.by).replace(/ \(sample\)$/, '') +
                    ', ' +
                    A.fmtTime(f.at),
                  pending && i === rs.length - 1
                    ? [' ', h('span', { class: 'chip amber' }, 'Count pending'), ' ', remindBtn(d), missForm(d, 'late')]
                    : '',
                ),
              );
            }),
          )
        : null,
    );
  }
  // w22 (a06): a day the store was closed (regular closed day or "Closed that day") never needs a drawer count
  // back/upto (anchor 17, a05): the days before the last 7 too ("15 earlier worked days never counted"), same rules
  // w31 (a03): hours typed as a week's total on Weekly summary are not clock-ins: they never make a drawer to-do
  // (a sales day still shows "sales typed, nobody clocked in")
  const typedWk = p => p.typedWk || /^Hours typed on the Weekly summary/.test((p.added && p.added.why) || '');
  function missedCounts(back, upto) {
    if (!MGR.includes(S().tier) || !A.viewOn('till')) return [];
    const st = T(),
      today = upto || A.isoDay(new Date()),
      from = A.addDays(A.isoDay(new Date()), -(back || 7)),
      day = t => A.isoDay(new Date(t)),
      counted = new Set(),
      worked = {};
    st.sessions.forEach(x => [x.inAt, x.closeAt].forEach(t => t && counted.add(day(t))));
    const team = teamHere();
    // Days before the store used the app never had a drawer count to miss: sales brought in from an old register count
    // only from its first real day here (a count, a clock-in, or a day's sales typed or rung up).
    const real = [
      ...counted,
      ...(((S().shifts || {}).punches || {})[S().site] || [])
        .filter(p => p.in && p.via !== 'sample' && !typedWk(p))
        .map(p => day(p.in)),
      ...(A.daySales
        ? A.daySales
            .typed('2000-01-01', A.addDays(A.isoDay(new Date()), 1), S().site)
            .filter(x => x.via !== 'import')
            .map(x => x.d)
        : []),
    ].sort()[0];
    const sold = A.daySales
      ? A.daySales.typed(from, today, S().site).filter(x => +x.total > 0 && real && x.d >= real)
      : [];
    const soldOn = new Set(sold.map(x => x.d));
    // Security read (Dec 27): a day people clocked in is skipped only when it is a regular closed day with no sales
    // typed, never because someone tapped "Closed that day" (that would let a skipped count hide from the owner).
    const regClosed = d => !!(A.facts && A.facts.closedDay && A.facts.closedDay(d)) && !soldOn.has(d);
    // fixw38: a clock-in marked "Not a real shift" (shifts.js notOff) is no worked day
    const notReal = p => !!(p.notReal && !(p.notReal.byId && p.notReal.byId === p.pid));
    (((S().shifts || {}).punches || {})[S().site] || []).forEach(p => {
      if (typedWk(p) || notReal(p)) return;
      const d = p.in && day(p.in),
        per = team.find(x => x.id === p.pid) || team.find(x => x.n === p.who);
      if (!d || d < from || d >= today || p.via === 'sample' || counted.has(d) || fixesFor(d).length || regClosed(d))
        return;
      if (per && per.tier === 'owner') return;
      (worked[d] = worked[d] || new Set()).add(p.who);
    });
    // Dec 27 (a05): a day with sales typed and nobody clocked in is listed too ("sales typed, nobody clocked in"),
    // in both lists on Drawer counts. It stays off Today's Needs you (an owner who works alone doesn't clock in).
    const anyIn = new Set(
      (((S().shifts || {}).punches || {})[S().site] || [])
        .filter(p => p.in && p.via !== 'sample' && !typedWk(p) && !notReal(p))
        .map(p => day(p.in)),
    );
    // Sales typed mean the store was open: no closed-day skip here.
    sold.forEach(x => {
      if (upto && x.d >= upto) return;
      if (!anyIn.has(x.d) && !counted.has(x.d) && !fixesFor(x.d).length) worked[x.d] = worked[x.d] || new Set();
    });
    return Object.keys(worked)
      .sort()
      .reverse()
      .map(d => ({ d, who: [...worked[d]], salesOnly: !worked[d].size }));
  }
  A.tillMissedCounts = missedCounts;
  // The cash sales on a day's finished drawer counts (Today's sales compares a typed Cash with it): {sales, refunds},
  // or null when nothing was counted, a drawer is still open, or this login does not get the money details.
  A.tillDayCash = d => {
    if (!A.drawerOn() || !isMgr()) return null;
    const L = (T().sessions || []).filter(x => x.inAt && A.isoDay(new Date(x.inAt)) === d);
    if (!L.length || L.some(x => !x.closeAt || x.sales == null)) return null;
    return {
      sales: r2(L.reduce((a, x) => a + (+x.sales || 0), 0)),
      refunds: r2(L.reduce((a, x) => a + (+x.refunds || 0), 0)),
    };
  };
  // Wave 5 (zv291): yesterday was listed nowhere when nobody worked. One line for each of the last 7 days: counted,
  // missing, a reason or late count, or nobody clocked in.
  function weekCard(away) {
    const st = T(),
      today = A.isoDay(new Date()),
      day = t => A.isoDay(new Date(t)),
      miss = new Set(missedCounts().map(x => x.d)),
      pun = (((S().shifts || {}).punches || {})[S().site] || []).filter(p => !typedWk(p)),
      rows = [];
    // Wave 7 (zv314 #4): today first, then the 7 days before it.
    const o = openSession(),
      nowWho = [
        ...new Set(pun.filter(p => p.in && day(p.in) === today).map(p => String(p.who).replace(/ \(sample\)$/, ''))),
      ],
      outsNow = st.sessions.filter(x => x.closeAt && day(x.closeAt) === today),
      [tk, tc, tt] = outsNow.length
        ? ['Counted', 'calm', outsNow.length + ' shift' + (outsNow.length > 1 ? 's' : '') + ' so far']
        : o
          ? ['Counted in', 'calm', String(o.who).replace(/ \(sample\)$/, '') + ' has the drawer now.']
          : nowWho.length
            ? ['Not counted yet', '', nowWho.join(', ') + ' clocked in. Count it in or out on Cash drawer.']
            : ['Nobody clocked in yet', '', 'No drawer needed until someone works.'];
    rows.push(
      h(
        'li',
        { class: 'todayrow', 'data-day': today },
        h('b', null, 'Today '),
        h('span', { class: 'chip ' + tc }, tk),
        h('span', { class: 'small' }, ' ' + tt),
      ),
    );
    for (let i = 1; i <= 7; i++) {
      const d = A.addDays(today, -i),
        outs = st.sessions.filter(x => x.closeAt && day(x.closeAt) === d),
        fx = fixesFor(d),
        late = fx.filter(f => f.kind === 'late'),
        why = fx.filter(f => f.kind !== 'late'),
        who = [
          ...new Set(pun.filter(p => p.in && day(p.in) === d).map(p => String(p.who).replace(/ \(sample\)$/, ''))),
        ];
      let k, c, t;
      if (outs.length || late.length) {
        [k, c] = ['Counted', 'calm'];
        t = [
          outs.length && outs.length + ' shift' + (outs.length > 1 ? 's' : ''),
          late.length && 'late count ' + late.map(f => money(f.amt)).join(', '),
        ]
          .filter(Boolean)
          .join(', ');
      } else if (why.length) {
        // Wave 7 (zv306 #5, zv314 #6): a reason is not a count. It stays "count pending", off the Today list.
        [k, c, t] = ['Reason given, count pending', 'amber', why[why.length - 1].why];
      } else if (miss.has(d)) {
        [k, c, t] = [
          'Missing',
          'amber',
          (who.length ? who.join(', ') + ' worked' : 'Sales typed, nobody clocked in') +
            ', nobody counted. ' +
            (away ? 'Fix it on Drawer counts.' : 'Fix it above.'),
        ];
      } else if (who.length) {
        [k, c, t] = ['No count', '', who.join(', ') + ' worked.'];
      } else {
        [k, c, t] = ['Nobody worked', '', 'Nobody clocked in, so no drawer was needed.'];
      }
      rows.push(
        h(
          'li',
          { class: 'weekday', 'data-day': d },
          h('b', null, dayName(d) + ' '),
          h('span', { class: 'chip ' + c }, k),
          h('span', { class: 'small' }, ' ' + t),
          why.length && !outs.length && !late.length ? remindBtn(d) : null,
        ),
      );
    }
    return h(
      'div',
      { class: 'card drawerweek' },
      h('h2', null, 'Today and the last 7 days'),
      h('ul', { class: 'list small' }, rows),
    );
  }
  // Wave 7 (zv314 #6): "Remind me to count it" on a reason-only day. The reminder sits on this person's Cash drawer
  // card under More on Today (never on the Needs you list) until a late count is added.
  const reminders = () => {
    const st = T(),
      me = actor().n;
    return Object.keys(st.countLater || {})
      .filter(d => (st.countLater[d] || []).includes(me) && !fixesFor(d).some(f => f.kind === 'late'))
      .sort();
  };
  function remindBtn(d) {
    const st = T(),
      me = actor().n,
      on = ((st.countLater || {})[d] || []).includes(me);
    return on
      ? h('span', { class: 'chip grey remindon' }, 'Reminder set')
      : h(
          'button',
          {
            class: 'linkbtn small remindbtn',
            type: 'button',
            onclick: () => {
              st.countLater = st.countLater || {};
              st.countLater[d] = (st.countLater[d] || []).concat([me]);
              A.save();
              toast('Reminder set. It shows on the Cash drawer card under More on Today until a late count is added.');
              A.route();
            },
          },
          'Remind me to count it',
        );
  }
  // Wave 3 (zv274): someone clocked out with the drawer still counted in (or it was counted in on an earlier day).
  // First on Today, for everyone, until someone counts it out.
  if (window.SSAreas)
    SSAreas.needs.unshift(() => {
      const o = A.viewOn('till') && openSession();
      if (!o || !(o.leftOpen || o.inAt < dayStart())) return [];
      const n = String(o.who).replace(/ \(sample\)$/, '');
      return [
        {
          t:
            'Drawer still open: ' +
            (o.leftOpen
              ? n + ' clocked out at ' + A.fmtTime(o.leftOpen.at)
              : 'counted in by ' + n + ' on ' + A.fmtDate(A.dayOf(o.inAt))) +
            ' without counting it out',
          href: '#/till',
          area: 'home',
        },
      ];
    });
  // Anchor 9 (a05): missing counts and counts past the limit were two lines at the foot of Needs you (folded under
  // "more"), so an owner never saw them. Now one line near the top: "Drawer: 4 days with no count, 1 count short past
  // the limit". Missing: days someone worked with no count (wave 5). Past the limit: late counts not yet reviewed
  // (wave 5, zv292) and count-outs with no note (areas.js had that line). Managers and the owner.
  // (placed after "Drawer still open" just above and "Payday today" from payperiod.js, so those still lead)
  // w28 (a05): a week with no counts was one low line. With 2+ worked days not counted, the owner's Today shows it in
  // the top block (top: true) and Money > Cash shows it too (A.drawerTop).
  const drawerNeed = () => {
    if (!MGR.includes(S().tier) || !A.viewOn('till')) return null;
    const st = T(),
      ml = missedCounts().filter(x => !x.salesOnly),
      miss = ml.length,
      late = Object.keys(st.missFix || {}).filter(d =>
        fixesFor(d).some(f => {
          const w = f.kind === 'late' && !f.reviewed && lateWant(d, f.amt, f);
          return w && w.diff != null && Math.abs(w.diff) > st.allow;
        }),
      ),
      outs = A.drawerOn() ? st.sessions.filter(x => toReview(x, st.allow)) : [],
      look = outs.filter(x => !pastLimit(x, st.allow)).length, // within the limit, but a changed number to look at
      off = late.length + outs.length - look,
      short =
        off &&
        late.every(d => fixesFor(d).every(f => !(f.kind === 'late' && lateWant(d, f.amt, f).diff > 0))) &&
        outs.every(x => !pastLimit(x, st.allow) || reviewDiff(x, st.allow) < 0);
    if (!miss && !off && !look) return null;
    return {
      t:
        'Drawer: ' +
        [
          // one day: who worked, as before (they can say what happened); more: how many
          miss === 1
            ? new Date(ml[0].d + 'T12:00:00')
                .toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
                .replace(',', '') +
              ': ' +
              (ml[0].who.length > 2 ? ml[0].who.slice(0, 2).join(', ') + ' and others' : ml[0].who.join(' and ')) +
              ' worked, no count'
            : miss
              ? miss + ' worked days not counted'
              : '',
          off ? off + ' count' + (off > 1 ? 's' : '') + (short ? ' short' : ' over or short') + ' past the limit' : '',
          look ? look + ' changed count' + (look > 1 ? 's' : '') + ' to look at' : '',
        ]
          .filter(Boolean)
          .join(', '),
      href: '#/drawerlog',
      hiddenOk: true,
      area: 'home',
      top: miss >= 2,
    };
  };
  if (window.SSAreas)
    SSAreas.needs.splice(Math.min(2, SSAreas.needs.length), 0, () => {
      const it = drawerNeed();
      return it ? [it] : [];
    });
  // Cash paid out of the drawer is spending too, but a paid-out is not an expense until a manager says so: one tap adds
  // it, and the expense keeps the paid-out's id (src), so it counts once. One that looks logged by hand asks first.
  const isBack = t => /\b(refund\w*|return\w*|money back)\b/i.test(String(t || ''));
  function drawerPaid(from, to) {
    if (!isMgr()) return [];
    const have = new Set((S().exp || []).flatMap(x => [x.src, x.src0]).filter(Boolean)); // src0: now a pay run's (payroll.js samePayCard)
    return (T().sessions || [])
      .flatMap(x => x.events || [])
      .filter(e => {
        const d = A.isoDay(new Date(e.at));
        return (
          e.k === 'payout' &&
          e.amt > 0 &&
          !e.visit && // a used-book visit is already in Expenses
          !e.notCost &&
          !isBack(e.note) &&
          d >= from &&
          d <= to &&
          !have.has('payout:' + e.id)
        );
      });
  }
  A.drawerPaidBox = (from, to, redo) => {
    const l = A.drawerOn() ? drawerPaid(from, to) : [];
    if (!l.length) return '';
    const line = e => {
      const day = A.isoDay(new Date(e.at)),
        src = 'payout:' + e.id,
        twin = (S().exp || []).find(
          x =>
            x.site === S().site &&
            !x.src &&
            r2(x.amt) === r2(e.amt) &&
            x.date >= A.addDays(day, -3) &&
            x.date <= A.addDays(day, 3),
        ),
        done = t => {
          A.save();
          toast(t);
          redo();
        },
        // "Ana, Saturday" is pay, not supplies: a pay word or a name on the team starts from Payroll
        words = String(e.note || '')
          .toLowerCase()
          .split(/[^a-z'-]+/),
        isPay =
          words.some(w => ['wage', 'wages', 'payroll', 'paycheck', 'salary', 'helper'].includes(w)) ||
          (((S().shifts || {}).team || {})[S().site] || []).some(
            p =>
              p.tier !== 'owner' &&
              words.includes(
                String(p.n || '')
                  .split(' ')[0]
                  .toLowerCase(),
              ),
          ),
        cat = h(
          'select',
          { 'aria-label': 'Kind of expense' },
          A.D.EXP_CATS.map(c =>
            h('option', { value: c, selected: c === (isPay ? 'Payroll' : 'Supplies') ? '' : null }, c),
          ),
        ),
        add = () => [
          cat,
          ' ',
          h(
            'button',
            {
              class: 'btn sm paidadd',
              type: 'button',
              onclick: () => {
                S().exp.push({
                  id: uid(),
                  site: S().site,
                  date: day,
                  cat: cat.value,
                  amt: r2(e.amt),
                  payee: '',
                  note: String(e.note || '') + ' (cash from the drawer)',
                  src,
                  at: new Date().toISOString(), // who and when, as on Expenses (inventory.js): the owner's own has no name
                  ...(S().tier === 'owner' ? {} : { by: (A.me && A.me()) || S().tier }),
                });
                if (A.closedChange) A.closedChange(day, r2(e.amt), 'expense');
                done('Added to Expenses: ' + money(e.amt) + '.');
              },
            },
            'Add to expenses',
          ),
          ' ',
          h(
            'button',
            {
              class: 'linkbtn small paidnot',
              type: 'button',
              onclick: () => {
                e.notCost = true;
                done('Left out of Expenses.');
              },
            },
            'Not a store cost',
          ),
        ],
        act = h('span', { class: 'row small' });
      act.append(
        ...(twin
          ? [
              'Expenses already has ' +
                money(twin.amt) +
                ' (' +
                (twin.payee || twin.note || twin.cat) +
                ', ' +
                A.fmtDate(twin.date) +
                '). The same one? ',
              h(
                'button',
                {
                  class: 'btn sm paidsame',
                  type: 'button',
                  onclick: () => {
                    twin.src = src;
                    done('Counted once.');
                  },
                },
                'Yes, the same',
              ),
              ' ',
              h(
                'button',
                { class: 'btn sm ghost', type: 'button', onclick: () => act.replaceChildren(...add()) },
                'No',
              ),
            ]
          : add()),
      );
      return h('li', null, (e.note || 'Paid out') + ': ' + money(e.amt) + ', ' + A.fmtDate(day) + '. ', act);
    };
    return h(
      'div',
      { class: 'small drawerpaid' },
      h('b', null, 'Paid from the drawer, not in Spent yet:'),
      h('ul', null, l.map(line)),
    );
  };
  // any: Money > Cash shows it for one day too; Today only with 2+ days not counted
  A.drawerTop = any => {
    const it = A.drawerOn() ? drawerNeed() : null;
    if (!it || !(any || it.top)) return null;
    return h(
      'p',
      { class: 'msg small drawertop' },
      h('b', null, it.t + '. '),
      any ? 'Fix each day on Drawer counts, above.' : h('a', { href: '#/drawerlog' }, 'Drawer counts ›'),
      " To count today's drawer, count on ",
      h('a', { href: '#/till' }, 'Cash drawer'),
      '.',
    );
  };
  A.ownerHooks.push(v => {
    if (!A.drawerOn()) return;
    const st = T(),
      o = openSession(),
      bad = st.sessions.filter(x => toReview(x, st.allow));
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Cash drawer'),
        h('p', null, o ? o.who + ' has the drawer since ' + A.fmtTime(o.inAt) + '.' : 'No drawer open.'),
        reminders().map(d =>
          h(
            'p',
            { class: 'small remindline' },
            '⏰ Count ' + dayName(d) + ' (a reason was given, the count is pending). ',
            h('a', { href: '#/drawerlog' }, 'Add a late count ›'),
          ),
        ),
        bad.length
          ? h(
              'p',
              null,
              h(
                'span',
                { class: 'chip red' },
                bad.length + ' shift' + (bad.length > 1 ? 's' : '') + ' over or short by more than ' + money(st.allow),
              ),
              ' ',
              h('a', { href: '#/till' }, 'Review'),
            )
          : null,
      ),
    );
  });
})();
