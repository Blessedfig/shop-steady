// What each job needs (manager and owner, People › Hiring): background checks, health screenings, shots, licenses and
// training, by industry and by kind of worker, each with why. Content and sources: jobreqs-data.js.
//   #/jobneeds            pick an industry (yours first, then common, then rarer), or look it up by requirement
//   #/jobneeds/food       that industry; #/jobneeds/food-cook opens one kind of worker
//   HR file card          pick the person's job, tick what is done, see what runs out
// Privacy: anything medical is only ever "handled" (done, declined or excused, without saying which). No results, no
// shot records, no papers: those belong in a separate locked folder. Saved in the private 'hr' area.
// A.jobReqCard(f, name) -> card for an HR file. A.jobReqDue(f) -> [{t, at, late}] due within 60 days.
(function () {
  const A = window.SSApp,
    D = window.SSJobReqs;
  if (!A || !D) return;
  const { h, head, toast, isoDay } = A;
  const S = () => A.state();
  const today = () => isoDay(new Date());
  const IND = id => D.INDUSTRIES.find(x => x.id === id);
  const KIND_ORDER = ['check', 'health', 'shot', 'cert', 'train', 'age'];
  const TONE = { law: 'red', offer: 'amber', some: 'sky', smart: 'calm' };
  const isMgr = () => ['manager', 'owner'].includes(S().tier);
  const TITLE = 'What each job needs';

  const strength = s => h('span', { class: 'chip ' + TONE[s], title: D.STRENGTH[s][1] }, D.STRENGTH[s][0]);
  const every = m =>
    !m ? '' : m === 12 ? 'every year' : m % 12 === 0 ? 'every ' + m / 12 + ' years' : 'every ' + m + ' months';
  const link = id => h('a', { href: D.SRC[id].u, target: '_blank', rel: 'noopener' }, D.SRC[id].t);

  // The mix for a business you already run: the kind picked in setup, and the one being planned.
  function mine() {
    const s = S(),
      kinds = [A.btype && A.btype().id, A.site() && A.site().type, ((s.setup || {})[s.site] || {}).planning].filter(
        Boolean,
      );
    return D.INDUSTRIES.filter(x => x.kinds.some(k => kinds.includes(k)));
  }

  function strengthKey() {
    return h(
      'div',
      { class: 'small jr-key' },
      Object.keys(D.STRENGTH).map(k => h('div', null, strength(k), ' ', D.STRENGTH[k][1])),
    );
  }

  function placeNote() {
    let st = '';
    try {
      st = String((A.facts && A.facts.get && A.facts.get('business.state')) || '').trim();
    } catch (e) {
      st = '';
    }
    const other = st && !/^(wi|wisconsin)$/i.test(st);
    return h(
      'p',
      { class: other ? 'msg' : 'small muted' },
      (other
        ? 'Your store is set to ' +
          st +
          ', and these are Wisconsin and federal rules. Check the state ones with your own state.'
        : 'Wisconsin and federal rules. Other states differ, and your city or insurance may ask for more.') +
        ' Checked ' +
        A.fmtDate(D.CHECKED) +
        '. This is a guide, not legal or medical advice.',
    );
  }

  const fairCard = () =>
    h(
      'details',
      { class: 'card needs', id: 'jr-fair' },
      h(
        'summary',
        null,
        h('span', { 'aria-hidden': 'true' }, '💉'),
        h('b', null, 'Asking about shots and health the right way'),
      ),
      h(
        'p',
        { class: 'small' },
        'Asking too early, or keeping the papers in the wrong place, can break the law even when the shot is a good idea.',
      ),
      scene('shots'),
      h(
        'ol',
        null,
        D.FAIR.map(([t, d, src]) =>
          h(
            'li',
            { style: 'margin:.5rem 0' },
            h('b', null, t + '. '),
            d,
            src.length ? h('span', { class: 'small' }, ' ', src.map(link)) : '',
          ),
        ),
      ),
    );

  // ---------- pick an industry ----------
  const tile = x =>
    h(
      'a',
      { class: 'qstype', href: '#/jobneeds/' + x.id },
      h('span', { class: 'ic', 'aria-hidden': 'true' }, x.ic),
      x.t,
      h(
        'span',
        { class: 'small muted' },
        x.levels.length + (x.levels.length === 1 ? ' kind of worker' : ' kinds of worker'),
      ),
    );
  const group = (t, list) =>
    list.length ? h('div', { class: 'card' }, h('h2', null, t), h('div', { class: 'qstypes' }, list.map(tile))) : '';

  // "Who needs a hepatitis B shot?": the same data turned around.
  function lookup() {
    const where = {};
    D.INDUSTRIES.forEach(x =>
      x.levels.forEach(l => l.needs.forEach(n => (where[n[0]] = where[n[0]] || []).push([x, l, n[1]]))),
    );
    const out = h('div', { 'aria-live': 'polite' });
    const show = id => {
      const q = D.REQ[id];
      out.replaceChildren(
        ...(q
          ? [
              h('p', null, q.what),
              h(
                'ul',
                { class: 'jr-where' },
                where[id].map(([x, l, s]) =>
                  h(
                    'li',
                    null,
                    h('a', { href: '#/jobneeds/' + x.id + '-' + l.id }, x.t + ': ' + l.t),
                    ' ',
                    strength(s),
                  ),
                ),
              ),
            ]
          : []),
      );
    };
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'Look it up by requirement'),
      h(
        'label',
        { class: 'f' },
        'Which jobs need this?',
        h(
          'select',
          { id: 'jr-look', onchange: e => show(e.target.value) },
          h('option', { value: '' }, 'Pick a check, shot or license'),
          KIND_ORDER.map(k =>
            h(
              'optgroup',
              { label: D.KINDS[k][1] },
              Object.keys(D.REQ)
                .filter(id => D.REQ[id].k === k && where[id])
                .map(id => h('option', { value: id }, D.REQ[id].t)),
            ),
          ),
        ),
      ),
      out,
    );
  }

  function pick(v) {
    v.append(
      head(
        'Hiring',
        TITLE,
        'Background checks, health screenings, shots, licenses and training, job by job, and why each one matters.',
      ),
    );
    const m = mine();
    v.append(
      scene('pick'),
      group('For your business', m),
      group(
        m.length ? 'Other common ones' : 'Common ones',
        D.INDUSTRIES.filter(x => !x.rare && !m.includes(x)),
      ),
      group(
        'Rarer ones',
        D.INDUSTRIES.filter(x => x.rare && !m.includes(x)),
      ),
      lookup(),
      fairCard(),
      placeNote(),
    );
  }

  // ---------- one industry ----------
  function needCard([id, s, why, when]) {
    const q = D.REQ[id];
    const facts = [when || q.when, q.every ? 'Again ' + every(q.every) : '', q.cost ? 'Cost: ' + q.cost : ''].filter(
      Boolean,
    );
    return h(
      'div',
      { class: 'jr-need', 'data-req': id },
      h('div', { class: 'jr-top' }, h('b', null, q.t), strength(s)),
      h('p', null, h('b', null, 'Why for this job: '), why),
      h('p', { class: 'small' }, facts.join(' · ')),
      h(
        'details',
        null,
        h('summary', { class: 'small' }, 'What it is and where it comes from'),
        h('p', { class: 'small' }, q.what),
        q.note ? h('p', { class: 'small' }, q.note) : '',
        q.link ? h('p', { class: 'small' }, h('a', { href: q.link[1] }, q.link[0])) : '',
        q.src.length
          ? h(
              'ul',
              { class: 'small' },
              q.src.map(x => h('li', null, link(x))),
            )
          : h('p', { class: 'small muted' }, 'This one is our advice, not a rule we found.'),
      ),
    );
  }

  function compare(x) {
    const ids = [];
    x.levels.forEach(l => l.needs.forEach(n => ids.includes(n[0]) || ids.push(n[0])));
    ids.sort((a, b) => KIND_ORDER.indexOf(D.REQ[a].k) - KIND_ORDER.indexOf(D.REQ[b].k));
    return h(
      'details',
      { class: 'card needs', id: 'jr-compare' },
      h('summary', null, h('span', { 'aria-hidden': 'true' }, '📊'), h('b', null, 'Compare every kind of worker')),
      h(
        'div',
        { class: 'tblwrap', tabindex: '0', role: 'region', 'aria-label': 'Requirements by kind of worker' },
        h(
          'table',
          { class: 'jr-table' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { scope: 'col' }, 'What'),
              x.levels.map(l => h('th', { scope: 'col' }, l.t)),
            ),
          ),
          h(
            'tbody',
            null,
            ids.map(id =>
              h(
                'tr',
                null,
                h('th', { scope: 'row' }, D.REQ[id].t),
                x.levels.map(l => {
                  const n = l.needs.find(q => q[0] === id);
                  return h('td', null, n ? strength(n[1]) : h('span', { class: 'muted' }, 'No'));
                }),
              ),
            ),
          ),
        ),
      ),
    );
  }

  const esc = s =>
    String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function printList(x, l) {
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to print');
    w.document.write(
      '<!doctype html><meta charset="utf-8"><title>' +
        esc(l.t) +
        '</title><style>body{font:14px/1.5 system-ui;max-width:700px;margin:2rem auto;padding:0 1rem}h1{font-size:20px}li{margin:.7rem 0;list-style:none}ul{padding:0}small{color:#444}</style><h1>Before you start: ' +
        esc(l.t) +
        '</h1><p>' +
        esc(x.t) +
        '. Name: ______________________</p><ul>' +
        l.needs
          .map(
            ([id, s, why, when]) =>
              '<li>☐ <b>' +
              esc(D.REQ[id].t) +
              '</b> (' +
              esc(D.STRENGTH[s][0].toLowerCase()) +
              ')<br>' +
              esc(why) +
              '<br><small>' +
              esc(when || D.REQ[id].when) +
              '</small></li>',
          )
          .join('') +
        '</ul><p><small>Give health and shot papers to the owner in a sealed envelope. They are kept apart from your work file. You may ask about a medical or religious reason for not getting a shot. Wisconsin and federal rules, checked ' +
        esc(A.fmtDate(D.CHECKED)) +
        '.</small></p>',
    );
    w.document.close();
    w.focus();
    w.print();
  }

  // The graphic: one row per kind of worker, one picture per kind of requirement, lit when the job needs it. The ring
  // (solid, dashed, thin, faded) says how strongly, so color is never the only clue. Tapping a row opens that worker.
  const SHORT = { check: 'Check', health: 'Health', shot: 'Shots', cert: 'License', train: 'Training', age: 'Age' };
  const RANK = ['law', 'offer', 'some', 'smart'];
  function worker(l, kinds, onclick) {
    const best = k => RANK.find(r => l.needs.some(n => n[1] === r && D.REQ[n[0]].k === k));
    const says = k => D.KINDS[k][1] + ': ' + (best(k) ? D.STRENGTH[best(k)][0].toLowerCase() : 'not needed');
    return h(
      'button',
      {
        type: 'button',
        class: 'jr-worker',
        'data-l': l.id,
        'aria-label': l.t + '. ' + l.does + ' ' + kinds.map(says).join('. '),
        onclick,
      },
      h('span', { class: 'jr-who' }, h('b', null, l.t), h('span', { class: 'small muted' }, l.does)),
      h(
        'span',
        { class: 'jr-pics' },
        kinds.map(k => {
          const s = best(k);
          return h(
            'span',
            { class: 'jr-pic', title: says(k) },
            h('i', { class: 'jr-dot jr-' + (s === 'offer' ? 'law' : s || 'none') }, D.KINDS[k][0]),
            h('span', null, SHORT[k]),
          );
        }),
      ),
    );
  }

  // A comic scene where one teaches the point (jobreqs-scenes.js, drawn by sitcom.js).
  const scene = id => (A.sitcomAt && A.sitcomAt('jobreqs:' + id, 'now')) || '';

  function industry(v, x, lvl) {
    v.append(h('p', { class: 'small' }, h('a', { href: '#/jobneeds' }, '‹ All industries')), head(TITLE, x.t, x.line));
    const body = h('div', { class: 'grid', id: 'jr-body' });
    const lineup = h('div', { class: 'jr-lineup' });
    const draw = l => {
      [...lineup.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === l.id)));
      const law = l.needs.filter(n => n[1] === 'law').length;
      body.replaceChildren(
        h(
          'div',
          { class: 'card' },
          h('h2', null, l.t),
          h('p', null, l.does),
          h(
            'p',
            null,
            l.plain ||
              (law
                ? law +
                  ' required' +
                  (l.needs.length > law ? ', ' + (l.needs.length - law) + ' more to look at' : '') +
                  '.'
                : 'Nothing is always required by law. These depend on your setup or are worth doing.'),
          ),
          h(
            'button',
            { class: 'btn sm ghost', type: 'button', onclick: () => printList(x, l) },
            '🖨️ Print the list for a new hire',
          ),
        ),
        ...KIND_ORDER.map(k => [k, l.needs.filter(n => D.REQ[n[0]].k === k)])
          .filter(g => g[1].length)
          .map(([k, ns]) =>
            h(
              'div',
              { class: 'card' },
              h('h2', null, h('span', { 'aria-hidden': 'true' }, D.KINDS[k][0] + ' '), D.KINDS[k][1]),
              ns.map(needCard),
            ),
          ),
      );
    };
    const kinds = KIND_ORDER.filter(k => x.levels.some(l => l.needs.some(n => D.REQ[n[0]].k === k)));
    x.levels.forEach(l =>
      lineup.append(
        worker(l, kinds, () => {
          // keep the address in step, so Back and a shared link open the same kind of worker
          history.replaceState(null, '', '#/jobneeds/' + x.id + '-' + l.id);
          draw(l);
          body.scrollIntoView({ block: 'start' });
        }),
      ),
    );
    v.append(
      scene(x.id),
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Who needs what'),
        h('p', { class: 'small' }, 'Tap the job they will do.'),
        lineup,
        h(
          'div',
          { class: 'jr-legend small', 'aria-hidden': 'true' },
          [
            ['law', 'Required, or you must offer it'],
            ['some', 'Depends on the setup'],
            ['smart', 'Worth doing'],
            ['none', 'Not needed'],
          ].map(([k, t]) => h('span', null, h('i', { class: 'jr-dot jr-' + k }), t)),
        ),
      ),
      body,
    );
    draw(x.levels.find(l => l.id === lvl) || x.levels[0]);
    v.append(
      compare(x),
      h('details', { class: 'card needs' }, h('summary', null, h('b', null, 'What the labels mean')), strengthKey()),
      fairCard(),
      h(
        'p',
        { class: 'small' },
        'Hired someone? Pick their job in their ',
        h('a', { href: '#/hr' }, 'HR file'),
        ' to tick these off and see what runs out.',
      ),
      placeNote(),
    );
  }

  function view(v) {
    if (!isMgr()) {
      v.append(head('Hiring', TITLE), A.needLevel('manager', TITLE));
      return;
    }
    const [ind, lvl] = String(A.param() || '').split('-'),
      x = IND(ind);
    if (x) industry(v, x, lvl);
    else pick(v);
  }

  // ---------- one person's list, in their HR file ----------
  const addMonths = (d, m) => {
    const [y, mo, day] = d.split('-').map(Number),
      last = new Date(y, mo - 1 + m + 1, 0).getDate();
    return isoDay(new Date(y, mo - 1 + m, Math.min(day, last)));
  };
  const levelOf = f => {
    const j = f && f.job,
      x = j && IND(j.ind);
    return x ? x.levels.find(l => l.id === j.lvl) : null;
  };
  const until = (id, d) => (d && (d.until || (D.REQ[id].every && d.at ? addMonths(d.at, D.REQ[id].every) : ''))) || '';
  A.jobReqDue = f => {
    const l = levelOf(f);
    if (!l || f.status === 'left') return [];
    const soon = isoDay(new Date(Date.now() + 60 * 864e5));
    return l.needs
      .map(n => ({ t: D.REQ[n[0]].t, at: until(n[0], (f.job.done || {})[n[0]]) }))
      .filter(x => x.at && x.at <= soon)
      .map(x => ({ ...x, late: x.at < today() }));
  };

  A.jobReqCard = (f, name) => {
    const box = h('div', { class: 'card', id: 'jr-person' });
    const save = () => {
      A.save();
      draw();
    };
    function row([id, s, why]) {
      const q = D.REQ[id],
        d = f.job.done[id],
        u = until(id, d);
      return h(
        'div',
        { class: 'jr-need', 'data-req': id },
        h(
          'label',
          { class: 'checkrow' },
          h('input', {
            type: 'checkbox',
            checked: !!d,
            onchange: e => {
              if (e.target.checked) f.job.done[id] = { at: today(), by: A.me() };
              else delete f.job.done[id];
              save();
            },
          }),
          h('span', null, q.t + (q.priv ? ': handled' : '')),
          strength(s),
        ),
        h('p', { class: 'small muted' }, d ? 'Ticked ' + A.fmtDate(d.at) + (d.by ? ' by ' + d.by : '') : why),
        d && (q.every || q.k === 'cert')
          ? h(
              'label',
              { class: 'f small' },
              u && u < today() ? 'Ran out. New date' : 'Good until',
              h('input', {
                type: 'date',
                value: u,
                onchange: e => {
                  if (e.target.value) d.until = e.target.value;
                  else delete d.until;
                  save();
                },
              }),
            )
          : '',
      );
    }
    function draw() {
      const j = f.job || {},
        l = levelOf(f),
        m = mine(),
        val = l ? j.ind + '-' + j.lvl : '';
      const opts = x =>
        h(
          'optgroup',
          { label: x.t },
          x.levels.map(q => h('option', { value: x.id + '-' + q.id, selected: val === x.id + '-' + q.id }, q.t)),
        );
      const kids = [
        h('h2', null, 'What this job needs'),
        h(
          'label',
          { class: 'f' },
          'What does ' + (name || 'this person') + ' do?',
          h(
            'select',
            {
              id: 'jr-job',
              onchange: e => {
                const [ind, lvl] = e.target.value.split('-');
                // keep what was already ticked: a check done for one job often counts for the next
                f.job = { ind: ind || '', lvl: lvl || '', done: (f.job && f.job.done) || {} };
                save();
              },
            },
            h('option', { value: '' }, 'Pick the closest job'),
            m.map(opts),
            D.INDUSTRIES.filter(x => !m.includes(x)).map(opts),
          ),
        ),
      ];
      if (l) {
        f.job.done = f.job.done || {};
        const left = l.needs.filter(n => n[1] === 'law' && !f.job.done[n[0]]).length;
        const due = A.jobReqDue(f);
        kids.push(
          h(
            'p',
            null,
            left
              ? h('span', { class: 'chip amber' }, left + ' required still open')
              : h('span', { class: 'chip calm' }, '✓ Everything required is ticked'),
            due.length
              ? h(
                  'span',
                  { class: 'chip red', style: 'margin-left:.4rem' },
                  due.some(x => x.late)
                    ? 'Something ran out'
                    : due.length + (due.length === 1 ? ' runs out soon' : ' run out soon'),
                )
              : '',
          ),
          h(
            'p',
            { class: 'small' },
            '"Handled" means done, declined or excused. Don\'t write which one. Shot records and test results stay out of the app, in a separate locked folder.',
          ),
          ...l.needs.map(row),
          h('p', { class: 'small' }, h('a', { href: '#/jobneeds/' + val }, 'See why each one matters')),
        );
      }
      box.replaceChildren(...kids);
    }
    draw();
    return box;
  };

  // Every kind of business can hire, so the screen is on for all of them, like the hiring path.
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('jobreqs')) t.modules.push('jobreqs');
  });
  A.register({
    id: 'jobreqs',
    name: TITLE,
    what: 'Background checks, health screenings, shots, licenses and training for each kind of worker, common and rare industries, with why and the official source. Tick them off in each HR file.',
    tiers: ['manager', 'owner'],
    views: { jobneeds: { t: TITLE, ic: '📋', render: view, min: 'manager' } },
  });
})();
