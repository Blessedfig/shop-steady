// HR files (store manager and owner): one file per person on the team.
//   - Basics: start date, status (active or left), phone and emergency contact.
//   - Paperwork checklist: which new-hire forms are done and when (the papers themselves stay in the locked file
//     cabinet: this app never stores ID copies, Social Security or bank numbers).
//   - Reviews: strengths, what to work on, goals, and a follow-up date.
//   - Coaching and write-ups: what happened, what is expected, next step, and whether the person was told and signed.
//     Employee file notes from Notes show here too.
//   - Medical papers are kept out of the app on purpose: the file says where they belong instead.
//   - Time records are never trimmed: Wisconsin and federal rules ask for 3 years (they live in Shifts).
// The file lives in the private shared area 'hr' (supabase/hr.sql); until that has run it stays on this device.
// fixp13 (p30, owner stepping back): the owner's own file is the owner's alone; "Owner only" notes (onotes) on any file;
// a person never sees reviews or coaching about themselves until the owner ticks "Share with them" (shared), nor notes
// or "performance or personal?" checks about themselves. The server does the same for a manager's login (secure.sql
// hr_mask/hr_keep), so this screen only mirrors it (and shows the owner what a manager sees under View as).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, uid, isoDay } = A;
  const S = () => A.state();
  const MGR = ['manager', 'owner'];
  const isMgr = () => MGR.includes(S().tier) && (A.demo || MGR.includes(A.myRole));
  const HR = () => {
    const s = S();
    s.hr = s.hr && typeof s.hr === 'object' ? s.hr : {};
    s.hr.people = s.hr.people || {};
    return s.hr;
  };
  const file = id => {
    const f = (HR().people[id] = HR().people[id] || {});
    f.paper = f.paper || {};
    f.reviews = f.reviews || [];
    f.actions = f.actions || [];
    return f;
  };
  const ownerView = () => S().tier === 'owner';
  // p30: after Save review / Save entry the form folds shut and the new entry says "Saved ✓"
  let justSaved = '';
  window.addEventListener('hashchange', () => (justSaved = ''));
  const savedMark = r => (r.id && r.id === justSaved ? h('span', { class: 'chip calm hrsaved' }, 'Saved ✓') : null);
  const bossFile = p => p.tier === 'owner';
  // what the person themselves may see of their file: on their own login, or the owner viewing as a store manager
  const asThem = p =>
    !ownerView() &&
    (((A.myPay && A.myPay.id) || '') === p.id ||
      (A.samePerson && A.samePerson(p.n, A.me())) ||
      (A.myRole === 'owner' && p.tier === 'manager'));
  const team = () =>
    ((S().shifts && S().shifts.team && S().shifts.team[S().site]) || []).filter(
      p => !/\(sample\)/.test(p.n) && (ownerView() || !bossFile(p)),
    );
  const PAPER = [
    ['w4', 'Federal W-4 (tax withholding)'],
    ['wt4', 'State withholding form (Wisconsin WT-4)'],
    ['i9', 'I-9 checked within 3 days of starting (kept in its own folder, apart from HR files)'],
    [
      'newhire',
      'Reported as a new hire to the state (Wisconsin: within 20 days; some states are shorter, such as Iowa: 15 days)',
    ],
    ['deposit', 'Direct deposit or paycheck set up'],
    ['handbook', 'Handbook or store rules read and signed'],
    ['emergency', 'Emergency contact on file'],
    [
      'permit',
      'Work permit, if a minor (Wisconsin: under 16; some states go higher, such as New York: under 18. Check yours)',
    ],
    ['cash', 'Cash training passed'],
    ['keys', 'Keys or alarm code given (note which)'],
  ];
  const ACTION = {
    coach: 'Coaching talk',
    verbal: 'Verbal warning',
    written: 'Written warning',
    final: 'Final warning',
    praise: 'Recognition',
    end: 'Separation',
  };
  const today = () => isoDay(new Date());
  const ago = d => (d ? Math.floor((Date.now() - new Date(d + 'T12:00:00')) / 864e5) : null);

  // fixw40 (r01): Wisconsin's form and days only for a Wisconsin store; other states read "your state"
  const PAPER_OTHER = {
    wt4: "Your state's withholding form, if it has one",
    newhire: "Your state's new-hire report (most states: within 20 days; check yours)",
    permit: "Work permit, if a minor (your state's rule; check yours)",
  };
  const papers = () =>
    PAPER.filter(([k]) => k !== 'cash' || A.drawerOn()) // no cash training where no drawer is counted
      .map(r => (A.taxState && !A.taxState().wi && PAPER_OTHER[r[0]] ? [r[0], PAPER_OTHER[r[0]]] : r));
  function paperDone(p) {
    const f = file(p.id);
    return papers().filter(([k]) =>
      k === 'cash' ? !!(S().till && S().till.trained && S().till.trained[p.n]) : !!(f.paper[k] && f.paper[k].done),
    ).length;
  }
  function shareNote() {
    if (A.demo || !A.sync || !A.sync.gateOk || A.sync.gateOk()) return null;
    return h(
      'div',
      { class: 'msg' },
      'HR files are saved on this device only until the owner runs supabase/hr.sql. After that they sync privately to managers and the owner.',
      A.sqlLinks('hr.sql'),
    );
  }

  function list(v) {
    v.append(
      head(
        'Store manager and owner',
        'HR files',
        'One file per person: paperwork, reviews, coaching and write-ups. Papers with ID or bank numbers stay in your locked file, not here.',
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'HR files'));
      return;
    }
    const n = shareNote();
    if (n) v.append(n);
    const ppl = team();
    if (!ppl.length) {
      v.append(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'No one on the team yet. Add people on the Team screen first.'),
          h('a', { href: '#/team' }, 'Open Team'),
        ),
      );
      return;
    }
    const due = [];
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'div',
          { class: 'list' },
          ppl.map(p => {
            const f = file(p.id),
              done = paperDone(p),
              last = f.reviews
                .filter(r => !asThem(p) || r.shared)
                .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
            const reviewDue = !last ? ago(f.start) > 90 : ago(last.at) > 365;
            const follow = f.actions.filter(a => a.follow && a.follow <= today() && !a.closed);
            if (reviewDue) due.push(p.n + ': review due');
            follow.forEach(a => due.push(p.n + ': follow up on ' + ACTION[a.kind].toLowerCase()));
            return h(
              'a',
              {
                class: 'item',
                href: '#/hrfile/' + encodeURIComponent(p.id),
                style: 'display:block;text-decoration:none;color:inherit',
              },
              h('b', null, p.n),
              ' ',
              f.status === 'left' ? h('span', { class: 'chip grey' }, 'Left') : null,
              h(
                'div',
                { class: 'small muted' },
                A.tierName(p.tier) +
                  (f.start ? ' · started ' + A.fmtDate(f.start) : '') +
                  ' · paperwork ' +
                  done +
                  '/' +
                  papers().length +
                  (last ? ' · last review ' + A.fmtDate(last.at) : ''),
              ),
              reviewDue ? h('span', { class: 'chip amber' }, 'Review due') : null,
              follow.length ? h('span', { class: 'chip amber' }, 'Follow-up due') : null,
            );
          }),
        ),
      ),
    );
    if (due.length)
      v.prepend(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Coming up'),
          h(
            'ul',
            null,
            due.map(x => h('li', null, x)),
          ),
        ),
      );
  }

  function person(v) {
    const id = A.param(),
      p =
        team().find(x => x.id === id) ||
        ((S().shifts && S().shifts.team && S().shifts.team[S().site]) || []).find(x => x.id === id);
    v.append(h('a', { class: 'small', href: '#/hr' }, '← All HR files'));
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'HR files'));
      return;
    }
    if (!p) {
      v.append(h('div', { class: 'card' }, "That person is not on this location's team."));
      return;
    }
    if (bossFile(p) && !ownerView()) {
      v.append(h('div', { class: 'card' }, "The owner's own file is for the owner only."));
      return;
    }
    const f = file(p.id),
      // fixp15 (p33 #3): the first day typed on Team (or at "Hired") is the start date until the file has its own
      st0 = f.start || p.start || '',
      them = asThem(p),
      seen = r => !them || r.shared; // reviews and coaching: the person sees them only once shared
    v.append(head('HR file', p.n, A.tierName(p.tier)));
    if (them && A.myRole === 'owner')
      v.append(
        h(
          'p',
          { class: 'msg small' },
          'Viewing as store manager: this is what ' + p.n + ' sees of their own file. Other managers see all of it.',
        ),
      );
    const n = shareNote();
    if (n) v.append(n);

    // basics
    const b = h(
      'form',
      { class: 'card grid' },
      h('h2', null, 'Basics'),
      h('label', { class: 'f' }, 'Start date', h('input', { type: 'date', name: 'start', value: st0 })),
      h(
        'label',
        { class: 'f' },
        'Status',
        h(
          'select',
          { name: 'status' },
          [
            ['active', 'Active'],
            ['left', 'Left the job'],
          ].map(([k, t]) => h('option', { value: k, selected: (f.status || 'active') === k }, t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Last day (if they left)',
        h('input', { type: 'date', name: 'end', value: f.end || '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Phone',
        h('input', { type: 'tel', name: 'phone', value: f.phone || '', maxlength: '30', autocomplete: 'off' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Emergency contact (name and phone)',
        h('input', { type: 'text', name: 'emerg', value: f.emerg || '', maxlength: '120', autocomplete: 'off' }),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
    );
    b.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(b);
      Object.assign(f, {
        start: String(d.get('start') || ''),
        status: String(d.get('status')),
        end: String(d.get('end') || ''),
        phone: String(d.get('phone') || '').trim(),
        emerg: String(d.get('emerg') || '').trim(),
      });
      A.save();
      toast('Saved');
    });
    v.append(b);

    // fixw39 (anchor 27, a08): attendance, read only, from Timesheets (reasons only, no health details)
    const offs = window.SSShifts && SSShifts.awayOf ? SSShifts.awayOf(p) : [];
    if (offs.length) {
      const yr = String(new Date().getFullYear()),
        n = k => offs.filter(r => r.why === k && r.date.slice(0, 4) === yr).length;
      v.append(
        h(
          'div',
          { class: 'card hraway' },
          h('h2', null, 'Out sick and time off'),
          h('p', { class: 'small' }, yr + ': ' + n('sick') + ' sick, ' + n('off') + ' time off.'),
          h(
            'ul',
            { class: 'small' },
            offs
              .slice(0, 12)
              .map(r =>
                h('li', null, r.say + ' · ' + A.fmtDate(r.date) + (r.hours ? ' · ' + r.hours + ' h paid' : '')),
              ),
          ),
          offs.length > 12 ? h('p', { class: 'small muted' }, '+ ' + (offs.length - 12) + ' earlier') : null,
          h(
            'p',
            { class: 'small muted' },
            'Read only. Add or remove these on ',
            h('a', { href: '#/timesheets' }, 'Timesheets'),
            '.',
          ),
        ),
      );
    }

    // paperwork
    const pc = h(
      'div',
      { class: 'card' },
      h('h2', null, 'New-hire paperwork'),
      h(
        'p',
        { class: 'small muted' },
        'Tick each one when it is done. Keep the papers themselves in the locked file. Rules vary by state; check with your accountant.',
      ),
    );
    papers().forEach(([k, t]) => {
      if (k === 'cash') {
        const at = S().till && S().till.trained && S().till.trained[p.n];
        return pc.append(
          h(
            'label',
            { class: 'checkrow' },
            h('input', { type: 'checkbox', checked: !!at, disabled: true }),
            t + (at ? ' · ' + A.fmtDate(String(at).slice(0, 10)) : ' (they take it in the app)'),
          ),
        );
      }
      const x = f.paper[k];
      pc.append(
        h(
          'label',
          { class: 'checkrow' },
          h('input', {
            type: 'checkbox',
            checked: !!(x && x.done),
            onchange: e => {
              if (e.target.checked) {
                const note = k === 'keys' ? prompt('Which keys or code? (no alarm codes themselves)') || '' : '';
                f.paper[k] = { done: true, at: today(), by: A.me(), note };
              } else delete f.paper[k];
              A.save();
              A.route();
            },
          }),
          t + (x && x.done ? ' · ' + A.fmtDate(x.at) + (x.note ? ' · ' + x.note : '') : ''),
          !(x && x.done) && dueBy(k, st0) ? h('b', { class: 'small hrdue' }, ' · ' + dueBy(k, st0)) : null,
        ),
      );
    });
    const i9 = i9Until(Object.assign({}, f, { start: st0 }));
    if (i9) pc.append(h('p', { class: 'small' }, h('b', null, 'I-9: '), i9));
    v.append(pc);

    // reviews
    const rv = h('div', { class: 'card' }, h('h2', null, 'Reviews'));
    if (ownerView() && p.tier === 'manager')
      rv.append(
        h(
          'p',
          { class: 'small muted' },
          p.n + ' can open HR files, but sees reviews and coaching about them only after you tick Share with them.',
        ),
      );
    f.reviews
      .filter(seen)
      .slice()
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .forEach(r =>
        rv.append(
          h(
            'div',
            { class: 'item' },
            h(
              'span',
              { class: 'small muted' },
              A.fmtDate(r.at) +
                ' · by ' +
                r.by +
                (r.rating
                  ? ' · ' +
                    [
                      '',
                      'Needs a lot of work',
                      'Needs some work',
                      'Meets expectations',
                      'Above expectations',
                      'Outstanding',
                    ][r.rating]
                  : ''),
            ),
            r.strengths ? h('p', null, h('b', null, 'Going well: '), r.strengths) : null,
            r.grow ? h('p', null, h('b', null, 'To work on: '), r.grow) : null,
            r.goals ? h('p', null, h('b', null, 'Goals: '), r.goals) : null,
            r.next ? h('p', { class: 'small muted' }, 'Next check-in ' + A.fmtDate(r.next)) : null,
            savedMark(r),
            shareTick(r, p),
          ),
        ),
      );
    const rf = h(
      'form',
      { class: 'grid' },
      h('h3', null, 'Add a review'),
      h('label', { class: 'f' }, 'Date', h('input', { type: 'date', name: 'at', value: today(), required: true })),
      h(
        'label',
        { class: 'f' },
        'Overall',
        h(
          'select',
          { name: 'rating' },
          [
            ['', '(no rating)'],
            ['5', 'Outstanding'],
            ['4', 'Above expectations'],
            ['3', 'Meets expectations'],
            ['2', 'Needs some work'],
            ['1', 'Needs a lot of work'],
          ].map(([k, t]) => h('option', { value: k }, t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'What is going well',
        h('textarea', { name: 'strengths', rows: '2', maxlength: '2000' }),
      ),
      h('label', { class: 'f' }, 'What to work on', h('textarea', { name: 'grow', rows: '2', maxlength: '2000' })),
      h(
        'label',
        { class: 'f' },
        'Goals until next time',
        h('textarea', { name: 'goals', rows: '2', maxlength: '2000' }),
      ),
      h('label', { class: 'f' }, 'Next check-in', h('input', { type: 'date', name: 'next' })),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save review'),
    );
    rf.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(rf);
      justSaved = uid();
      rf.closest('details').open = false;
      f.reviews.push({
        id: justSaved,
        at: String(d.get('at')),
        by: A.me(),
        rating: +d.get('rating') || null,
        strengths: String(d.get('strengths') || '').trim(),
        grow: String(d.get('grow') || '').trim(),
        goals: String(d.get('goals') || '').trim(),
        next: String(d.get('next') || ''),
      });
      A.save();
      toast('Review saved');
      A.route();
    });
    // security read v465: nobody writes in their own file (the server keeps it as it was too)
    if (!them) rv.append(h('details', null, h('summary', null, 'Add a review'), rf));
    v.append(rv);

    // coaching and write-ups
    const ac = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Coaching, warnings and recognition'),
      h(
        'p',
        { class: 'small muted' },
        'Write what happened in plain facts (date, time, what was seen or said), what is expected from now on, and the next step. Tell the person, and have them sign the printed copy.',
      ),
    );
    // Before a warning: performance or personal? (referee.js). The last check's answer shows here too.
    if (A.fairLink && !them) {
      const last = A.fairLast(p.id),
        V = {
          go: 'about the work',
          coach: 'start with a coaching talk',
          rule: 'write the rule first',
          personal: 'looked personal',
          facts: 'not enough facts yet',
          wait: 'pause and get advice',
        };
      ac.append(
        h(
          'div',
          { class: 'why small', role: 'note' },
          h('b', null, 'Before any warning: '),
          'two minutes with their numbers and five honest questions, so how you feel today stays out of the file. ',
          last
            ? h(
                'span',
                { class: 'muted' },
                'Last check ' + A.fmtDate(last.at.slice(0, 10)) + ': ' + (V[last.verdict] || last.verdict) + '. ',
              )
            : null,
          A.fairLink(p.id),
        ),
      );
    }
    f.actions
      .filter(seen)
      .slice()
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .forEach(a =>
        ac.append(
          h(
            'div',
            { class: 'item' },
            h(
              'span',
              { class: 'small muted' },
              h('b', null, ACTION[a.kind] || a.kind),
              ' · ' + A.fmtDate(a.at) + ' · by ' + a.by,
            ),
            h('p', null, a.what),
            a.expect ? h('p', null, h('b', null, 'Expected: '), a.expect) : null,
            h(
              'p',
              { class: 'small muted' },
              (a.told ? '✓ Talked with them' : 'Not discussed yet') +
                (a.signed ? ' · ✓ Signed' : '') +
                (a.follow ? ' · follow up ' + A.fmtDate(a.follow) : '') +
                (a.closed ? ' · closed' : ''),
            ),
            h(
              'div',
              { class: 'row' },
              !a.told && !them
                ? h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: () => {
                        a.told = today();
                        A.save();
                        A.route();
                      },
                    },
                    'Mark discussed',
                  )
                : null,
              !a.signed && !them
                ? h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: () => {
                        a.signed = today();
                        A.save();
                        A.route();
                      },
                    },
                    'Mark signed',
                  )
                : null,
              a.follow && !a.closed && !them
                ? h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: () => {
                        a.closed = today();
                        A.save();
                        A.route();
                      },
                    },
                    'Follow-up done',
                  )
                : null,
              h(
                'button',
                { class: 'linkbtn small', type: 'button', onclick: () => printAction(p, a) },
                'Print to sign',
              ),
            ),
            savedMark(a),
            shareTick(a, p),
          ),
        ),
      );
    const what = h('textarea', {
      name: 'what',
      rows: '3',
      maxlength: '4000',
      required: true,
      placeholder: 'e.g. 11/22 came in 40 min late, no call. Third time this month.',
    });
    const af = h(
      'form',
      { class: 'grid' },
      h('h3', null, 'Add an entry'),
      h(
        'label',
        { class: 'f' },
        'Type',
        h(
          'select',
          { name: 'kind' },
          Object.entries(ACTION).map(([k, t]) => h('option', { value: k }, t)),
        ),
      ),
      h('label', { class: 'f' }, 'Date', h('input', { type: 'date', name: 'at', value: today(), required: true })),
      h('label', { class: 'f' }, 'What happened', what),
      A.polishButton ? A.polishButton(what, { kind: 'staff', about: p.n }) : null,
      h(
        'label',
        { class: 'f' },
        'What is expected from now on',
        h('textarea', { name: 'expect', rows: '2', maxlength: '2000' }),
      ),
      h('label', { class: 'f' }, 'Follow up on', h('input', { type: 'date', name: 'follow' })),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save entry'),
    );
    af.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(af),
        t = String(d.get('what') || '').trim();
      if (!t) return;
      justSaved = uid();
      det.open = false;
      f.actions.push({
        id: justSaved,
        kind: String(d.get('kind')),
        at: String(d.get('at')),
        by: A.me(),
        what: t,
        original: what.dataset.original && what.dataset.original !== t ? what.dataset.original : '',
        expect: String(d.get('expect') || '').trim(),
        follow: String(d.get('follow') || ''),
      });
      A.save();
      toast('Saved');
      A.route();
    });
    const det = h('details', null, h('summary', null, 'Add an entry'), af);
    if (!them) ac.append(det);
    // Filled in from the "performance or personal?" check: the facts and the rule, ready to read over and save.
    let pre = null;
    try {
      pre = JSON.parse(sessionStorage.getItem('ss-hr-prefill') || 'null');
    } catch (e) {}
    if (pre && pre.pid === p.id) {
      sessionStorage.removeItem('ss-hr-prefill');
      det.open = true;
      af.elements.kind.value = pre.kind;
      what.value = pre.what || '';
      af.elements.expect.value = pre.expect || '';
      setTimeout(() => det.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
    v.append(ac);

    // employee file notes written in Notes
    const sn = (Array.isArray(S().staffnotes) ? S().staffnotes : []).filter(
      x =>
        x.site === S().site &&
        String(x.about || '')
          .trim()
          .toLowerCase() === p.n.toLowerCase(),
    );
    if (sn.length && !them)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Employee file notes'),
          h(
            'div',
            { class: 'list' },
            sn.map(x =>
              h(
                'div',
                { class: 'item' },
                h('span', { class: 'small muted' }, A.fmtDate(String(x.when || x.at).slice(0, 10)) + ' · by ' + x.by),
                h('p', null, x.text),
              ),
            ),
          ),
        ),
      );

    if (ownerView()) v.append(ownerNotes(p, f));

    // medical: kept out of the app on purpose
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Medical papers'),
        h(
          'p',
          { class: 'small muted' },
          'Doctor\'s notes, medical forms and anything about health go in a separate locked folder, not in this app and not in the regular HR file. If someone needs a schedule change (for example "no lifting over 20 lb until 1/15"), write just that as a note on the schedule, without the reason.',
        ),
      ),
    );
  }

  // fixp13: the owner marks a review or coaching entry as shared with the person (a store manager sees their own only then)
  function shareTick(r, p) {
    if (!ownerView()) return r.shared ? h('p', { class: 'small muted' }, '✓ Shared with them') : null;
    // p30: other store managers read every entry, shared or not (by design): say who
    const mgrs = team()
      .filter(x => x.tier === 'manager' && x.id !== p.id && !x.left)
      .map(x => x.n);
    const seeLine = () => (mgrs.length ? 'Visible to: you, ' + mgrs.concat(r.shared ? [p.n] : []).join(', ') : '');
    const see = h('p', { class: 'small muted hrsee' }, seeLine());
    const tick = h(
      'label',
      { class: 'checkrow small' },
      h('input', {
        type: 'checkbox',
        checked: !!r.shared,
        onchange: e => {
          if (e.target.checked) r.shared = true;
          else delete r.shared;
          see.textContent = seeLine();
          A.save();
          toast(e.target.checked ? p.n + ' can read this one now.' : 'Only managers and you see this one now.');
        },
      }),
      'Share with ' + p.n,
    );
    return mgrs.length ? [tick, see] : tick;
  }
  // fixp13: notes only the owner sees, on anyone's file (f.onotes)
  function ownerNotes(p, f) {
    const list = Array.isArray(f.onotes) ? f.onotes : [];
    const t = h('textarea', { rows: '2', maxlength: '2000', 'aria-label': 'Owner only note about ' + p.n });
    return h(
      'div',
      { class: 'card hronotes' },
      h('h2', null, '🔒 Owner only notes'),
      h(
        'p',
        { class: 'small muted' },
        bossFile(p)
          ? 'Only you see these. Managers never do.'
          : 'Only you see these. Managers, and ' + p.n + ', never do.',
      ),
      list.length
        ? h(
            'div',
            { class: 'list' },
            list.map(x =>
              h(
                'div',
                { class: 'item' },
                h('span', { class: 'small muted' }, A.fmtDate(String(x.at).slice(0, 10))),
                h('p', null, x.text),
                h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    onclick: () => {
                      if (!confirm('Remove this note?')) return;
                      f.onotes = list.filter(y => y !== x);
                      A.save();
                      A.route();
                    },
                  },
                  'Remove',
                ),
              ),
            ),
          )
        : null,
      h('label', { class: 'f' }, 'Add a note', t),
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const x = t.value.trim();
            if (!x) return toast('Type the note first.');
            f.onotes = list.concat({ id: uid(), at: today(), by: A.me(), text: x });
            A.save();
            toast('Saved. Only you see it.');
            A.route();
          },
        },
        'Save note',
      ),
    );
  }

  // fixp15 (p33 #3): due dates from the first day. I-9: by the 3rd business day after it. New-hire report: Wisconsin
  // 20 days; other states say "about" (most are 20, some shorter).
  function dueDay(k, start) {
    if (!start || !/^\d{4}-\d\d-\d\d$/.test(start)) return '';
    const d = new Date(start + 'T12:00:00');
    if (k === 'i9') {
      for (let n = 0; n < 3;) {
        d.setDate(d.getDate() + 1);
        if (d.getDay() % 6) n++;
      }
      return isoDay(d);
    }
    if (k === 'newhire') {
      d.setDate(d.getDate() + 20);
      return isoDay(d);
    }
    return '';
  }
  function dueBy(k, start) {
    const d = dueDay(k, start);
    if (!d) return '';
    return (k === 'newhire' && A.taxState && !A.taxState().wi ? 'due by about ' : 'due by ') + A.fmtDate(d);
  }
  // I-9s are kept for 3 years after hiring or 1 year after the job ends, whichever is later, then destroyed.
  function i9Until(f) {
    if (!f.start) return '';
    const plus = (d, y) => {
      const x = new Date(d + 'T12:00:00');
      x.setFullYear(x.getFullYear() + y);
      return isoDay(x);
    };
    if (f.status !== 'left' || !f.end)
      return 'keep while they work here, and at least until ' + A.fmtDate(plus(f.start, 3)) + '.';
    const until = [plus(f.start, 3), plus(f.end, 1)].sort().pop();
    return (
      (until <= today() ? 'can be shredded now (kept until ' : 'shred after ') +
      A.fmtDate(until) +
      (until <= today() ? ').' : '.')
    );
  }
  function printAction(p, a) {
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to print');
    const esc = s =>
      String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    w.document.write(
      '<!doctype html><meta charset="utf-8"><title>' +
        esc(ACTION[a.kind]) +
        '</title><style>body{font:14px/1.5 system-ui;max-width:680px;margin:2rem auto}h1{font-size:20px}.sig{margin-top:3rem;display:flex;gap:2rem}.sig div{flex:1;border-top:1px solid #000;padding-top:.3rem}</style>' +
        '<h1>' +
        esc(A.site().name) +
        ' · ' +
        esc(ACTION[a.kind]) +
        '</h1><p><b>Employee:</b> ' +
        esc(p.n) +
        '<br><b>Date:</b> ' +
        esc(a.at) +
        '<br><b>Written by:</b> ' +
        esc(a.by) +
        '</p>' +
        '<h2>What happened</h2><p>' +
        esc(a.what) +
        '</p>' +
        (a.expect ? '<h2>What is expected from now on</h2><p>' + esc(a.expect) + '</p>' : '') +
        (a.follow ? '<p><b>Follow-up:</b> ' + esc(a.follow) + '</p>' : '') +
        '<h2>Employee comments</h2><p style="height:6rem;border:1px solid #ccc"></p><p>Signing means you received this, not that you agree.</p>' +
        '<div class="sig"><div>Employee signature and date</div><div>Manager signature and date</div></div>',
    );
    w.document.close();
    w.focus();
    w.print();
  }

  // fixp16 (p33 #1): Payroll > Setup "Each new hire" and this file's paperwork were two lists of the same papers. The
  // file is the one source: payroll reads and ticks these keys here (its old keys nh and dd are newhire and deposit).
  const PAY_KEY = { nh: 'newhire', dd: 'deposit' };
  A.hrPaper = {
    on: (id, k) => {
      const x = file(id).paper[PAY_KEY[k] || k];
      return x && x.done ? x.at || true : null;
    },
    set: (id, k, on) => {
      const f = file(id);
      k = PAY_KEY[k] || k;
      if (on) f.paper[k] = Object.assign({}, f.paper[k], { done: true, at: today(), by: A.me() });
      else delete f.paper[k];
    },
  };
  // fixp16 (p33 #2): the owner's Today "Waiting on you": a new hire's first day, and the I-9 and new-hire report due
  // dates from their file, until each is ticked. Shown from 14 days before the first day.
  A.hireParts = () => {
    if (!ownerView()) return [];
    const out = [];
    team().forEach(p => {
      const f = file(p.id),
        st = f.start || p.start || '';
      if (!/^\d{4}-\d\d-\d\d$/.test(st) || f.status === 'left' || p.left) return;
      const n = String(p.n)
          .replace(/ \(sample\)$/, '')
          .split(' ')[0],
        soon = A.addDays(today(), 14),
        href = '#/hrfile/' + encodeURIComponent(p.id);
      if (st > soon || st < A.addDays(today(), -30)) return; // hires from more than 30 days ago: the file says it
      if (st >= today()) out.push(h('a', { href }, n + ' starts ' + (st === today() ? 'today' : A.fmtDate(st))));
      ['i9', 'newhire'].forEach(k => {
        if (f.paper[k] && f.paper[k].done) return;
        const d = dueBy(k, st).replace(/^due by (about )?/, ''),
          late = d && dueDay(k, st) < today();
        if (d)
          out.push(
            h(
              'a',
              { href, class: late ? 'hrlate' : null },
              (late ? '! ' : '') +
                (k === 'i9' ? n + "'s I-9" : 'New-hire report for ' + n) +
                (late ? ' was due ' : ' due ') +
                d,
            ),
          );
      });
    });
    return out;
  };
  A.register({
    id: 'hr',
    name: 'HR files',
    what: 'One file per person: new-hire paperwork with I-9 dates, reviews, coaching and write-ups with a printable sign-off. Medical papers stay out of the app.',
    tiers: ['manager', 'owner'],
    views: {
      hr: { t: 'HR files', ic: '🗂️', render: list, min: 'manager' },
      hrfile: { t: 'HR file', ic: '🗂️', render: person, min: 'manager', hidden: true },
    },
  });
  A.ownerHooks.push(v => {
    const ppl = team();
    if (!ppl.length) return;
    let due = 0;
    ppl.forEach(p => {
      const f = file(p.id),
        last = f.reviews.slice().sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
      if (f.status !== 'left' && (!last ? ago(f.start) > 90 : ago(last.at) > 365)) due++;
      due += f.actions.filter(a => a.follow && a.follow <= today() && !a.closed).length;
    });
    if (due)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'HR'),
          h(
            'p',
            null,
            due + ' review' + (due > 1 ? 's or follow-ups' : ' or follow-up') + ' due. ',
            h('a', { href: '#/hr' }, 'Open HR files'),
          ),
        ),
      );
  });
})();
