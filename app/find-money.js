// Finding and winning money for the store, start to finish. Christian, Dec 22 2026: "a grant searching engine for your
// small business that gets you in touch with exactly who" hands it out, that can "walk you through this", tied to the
// business plan and the other money screens.
//
//   #/findmoney   Money near you (manager, owner): type a town, get the ladder of people to call, closest first, with
//                 what to say, what they said, a call-back reminder, and the programs that fit there
//   #/moneypath   The walk-through (manager, owner): seven steps, one open at a time
//   #/moneyapp    The application (owner): fixed questions, a budget that works out who pays what, a plain checker, and
//                 a printed copy (#/moneyprint). Business plan answers fill themselves in: one home per answer.
//
// Rules: the app isn't paid by any lender and recommends none; it never says you'll get the money. Nothing is sent from
// here: calls and emails open the owner's own phone and mail. People and their dates live in find-money-data.js; no
// person is ever guessed, a missing one becomes an official finder or a web search the owner taps.
// Storage: calls and steps in state.opps (managers and owner); applications in state.loanready (owner only).
(function () {
  const W = typeof window !== 'undefined' ? window : globalThis;

  // ---------- pure parts (tests/find-money-test.js) ----------
  const norm = s =>
    String(s || '')
      .toLowerCase()
      .replace(/\bsaint\b/g, 'st')
      .replace(/[^a-z0-9 ]/g, '')
      .trim();

  // Towns whose name starts with what was typed, then ones that contain it. "antigo", "Antigo, WI" and "antigo wi" all work.
  // A town that sits in two counties is listed once for each, because the county decides who to call.
  function findTowns(towns, text, home, max) {
    const m = String(text || '').match(/^(.*?)[,\s]+([A-Za-z]{2})\s*$/),
      asState = m && towns[m[2].toUpperCase()] ? m[2].toUpperCase() : '',
      tries = asState
        ? [
            [norm(m[1]), asState],
            [norm(text), ''],
          ]
        : [[norm(text), '']];
    for (const [want, only] of tries) {
      if (want.length < 2) continue;
      const hits = [];
      for (const st in towns) {
        if (only && st !== only) continue;
        for (const county in towns[st])
          towns[st][county].split('|').forEach(city => {
            const at = city ? norm(city).indexOf(want) : -1;
            if (at < 0) return;
            const rank = (norm(city) === want ? 0 : at === 0 ? 2 : 4) + (st === home ? 0 : 1);
            hits.push({ city, county, state: st, rank });
          });
      }
      if (hits.length)
        return hits
          .sort((a, b) => a.rank - b.rank || a.city.localeCompare(b.city) || a.state.localeCompare(b.state))
          .slice(0, max || 8);
    }
    return [];
  }

  // Everyone verified for a place, by level.
  function peopleFor(people, place) {
    const out = { county: [], region: [], state: [], lender: [] };
    people.forEach(p => {
      if (p.st !== place.state) return;
      if (p.counties && !p.counties.split('|').some(c => norm(c) === norm(place.county))) return;
      out[p.level].push(p);
    });
    return out;
  }

  const num = x => (isFinite(+x) ? Math.max(0, +x) : 0);
  // Who pays what. A grant pays its share up to its cap; with no share known, up to its cap or what was asked for.
  function split(rows, program, ask) {
    const total = (rows || []).reduce((sum, r) => sum + num(r.cost), 0),
      cap = program && program.max ? program.max : Infinity;
    let from = ask != null && ask !== '' ? num(ask) : total;
    if (program && program.kind === 'grant' && program.share) from = Math.min(from, total * program.share);
    from = Math.min(from, cap, total);
    const you = total - from;
    return { total, from, you, upFront: program && program.reimburse ? total : you };
  }

  // What a tired reader would trip on. Plain rules, no scoring: it never says how likely a yes is.
  function review(app, program, plan, renter) {
    const out = [],
      say = (level, t) => out.push({ level, t }),
      has = k => String(app[k] || '').trim(),
      rows = (app.rows || []).filter(r => String(r.what || '').trim() || num(r.cost)),
      s = split(rows, program, app.ask),
      loan = program && program.kind === 'loan';
    if (app.started === 'yes')
      say(
        'stop',
        'You said the work has started. Many programs won’t pay for work begun before they say yes. Call and ask first.',
      );
    if (!has('title')) say('fix', 'Name the project.');
    if (!has('problem')) say('fix', 'Say why it matters.');
    else if (!/\d/.test(app.problem))
      say('fix', 'Put one number in "Why does this matter?" It’s the easiest way to be believed.');
    if (!has('plan')) say('fix', 'Say what you’ll do, step by step.');
    if (!rows.length) say('fix', 'List what you’ll buy and what it costs.');
    if (rows.some(r => String(r.what || '').trim() && !num(r.cost))) say('fix', 'One of your lines has no cost.');
    const noBid = rows.filter(r => num(r.cost) >= 1000 && !r.bid);
    if (noBid.length)
      say('fix', 'Get a written price for: ' + noBid.map(r => r.what || 'the unnamed line').join(', ') + '.');
    if (s.total && s.you > 0 && !has('match')) say('fix', 'Say where your own share comes from.');
    if (!loan && !has('community')) say('fix', 'Say what your town gets out of it.');
    if (!has('proof')) say('fix', 'Pick one thing you’ll count to show it worked.');
    if (!String((plan || {}).biz || '').trim()) say('fix', 'Add two lines about the business.');
    if (app.start && app.finish && app.finish < app.start) say('fix', 'The finish date is before the start date.');
    if (renter && !app.landlord)
      say('fix', 'You rent, so get your landlord’s OK in writing if this touches the building.');
    return out;
  }
  const PURE = { findTowns, peopleFor, split, review };
  if (!W.SSApp || !W.document) {
    W.SSFindMoneyLogic = PURE;
    return;
  }

  // ---------- the screens ----------
  const A = W.SSApp,
    D = W.SSFindMoney,
    O = A.opps;
  if (!D || !O) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const today = () => A.isoDay(new Date());
  const usd = n => '$' + Math.round(n || 0).toLocaleString('en-US');
  const NO_SIDES = 'No lender pays this app, and it doesn’t pick one for you. It can’t promise you’ll get the money.';

  let towns = null,
    place = null,
    purpose = 'any',
    typed = '';
  async function loadTowns() {
    if (!towns) {
      const r = await fetch('midwest-towns.json');
      if (!r.ok) throw new Error('The town list didn’t load.');
      towns = await r.json();
    }
    return towns;
  }
  const here = key => {
    const o = O.data();
    o[key] = o[key] || {};
    return (o[key][S().site] = o[key][S().site] || {});
  };
  const search = words => 'https://www.google.com/search?q=' + encodeURIComponent(words);
  const outside = (text, url) => h('a', { href: url, target: '_blank', rel: 'noopener' }, text);

  // ---------- Money near you ----------
  function emailLink(p) {
    const need = D.NEED[purpose],
      body =
        'Hello,\n\nI own a small store in ' +
        place.city +
        '. I’m looking for help paying for ' +
        need +
        '.\n\nWhat grants or loans are open to a store like mine right now? If you’re not the right person, who is?\n\nThank you,\n';
    return (
      'mailto:' +
      p.email +
      '?subject=' +
      encodeURIComponent('Help for a small store in ' + place.city) +
      '&body=' +
      encodeURIComponent(body)
    );
  }

  // One person: how to reach them, and what they said.
  function person(p, first) {
    const id = norm(p.org + ' ' + p.who).replace(/ /g, '-'),
      calls = here('calls'),
      c = calls[id];
    const put = (k, v) => {
      const row = (calls[id] = calls[id] || { id, org: p.org, who: p.who });
      row[k] = v;
      A.save();
    };
    return h(
      'div',
      { class: 'card' },
      first ? h('span', { class: 'chip calm', style: 'justify-self:start' }, 'Call this one first') : null,
      h('h3', null, p.who || p.org),
      p.who ? h('p', null, p.org) : null,
      h('p', { class: 'small' }, p.what),
      h(
        'div',
        { class: 'row' },
        p.phone
          ? h(
              'a',
              { class: 'btn', href: 'tel:' + p.phone.replace(/ ext\. /, ',').replace(/[^\d,]/g, '') },
              'Call ' + p.phone,
            )
          : null,
        p.email ? h('a', { class: 'btn quiet', href: emailLink(p) }, 'Email') : null,
        p.url ? h('a', { class: 'btn quiet', href: p.url, target: '_blank', rel: 'noopener' }, 'Website') : null,
      ),
      h(
        'details',
        { open: !!c },
        h('summary', null, c && c.said ? 'What they said' : 'I called: write down what they said'),
        h(
          'label',
          { class: 'f' },
          'What they said',
          h(
            'textarea',
            {
              rows: '3',
              maxlength: '1500',
              'aria-label': 'What ' + (p.who || p.org) + ' said',
              onchange: e => {
                put('said', e.target.value.trim());
                put('on', today());
              },
            },
            (c && c.said) || '',
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'Remind me to call back',
          h('input', {
            type: 'date',
            value: (c && c.next) || '',
            'aria-label': 'Call back ' + (p.who || p.org),
            onchange: e => {
              put('next', e.target.value || null);
              if (e.target.value) toast('It will show on Today that day');
            },
          }),
        ),
        c && c.on ? h('p', { class: 'small muted' }, 'Last note: ' + A.fmtDate(c.on)) : null,
      ),
      h('p', { class: 'small muted' }, 'Checked ' + A.fmtDate(D.CHECKED) + '. ', outside('Where we found this', p.src)),
    );
  }

  const finder = (title, text, url, label) =>
    h('div', { class: 'item' }, h('b', null, title), h('div', { class: 'small' }, text), outside(label || 'Open', url));

  function rung(title, why, ...kids) {
    return h(
      'section',
      { class: 'grid', 'data-rung': title },
      h('div', null, h('h2', null, title), h('p', { class: 'small muted' }, why)),
      ...kids,
    );
  }

  function results(box) {
    box.replaceChildren();
    if (!place) return;
    const st = D.STATES[place.state],
      near = peopleFor(D.PEOPLE, place),
      first = near.county[0] || near.region.find(p => p.phone) || near.state.find(p => p.phone) || near.lender[0],
      card = p => person(p, p === first),
      county = /city$/i.test(place.county) ? place.county : place.county + ' County',
      mine = O.profile(),
      same = norm(mine.city) === norm(place.city) && norm(mine.state) === norm(place.state);

    box.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, place.city + ', ' + st),
        h(
          'p',
          null,
          'You’re in ' + county + '. Start at the top and work down. The closest office is usually the quickest.',
        ),
        same
          ? null
          : h(
              'button',
              { class: 'btn quiet sm', type: 'button', onclick: () => O.setPlace(place).then(() => A.route()) },
              'This is my store’s town',
            ),
        h(
          'details',
          null,
          h('summary', null, 'What do I say when I call?'),
          h('p', null, '“' + D.SCRIPT.open.replace('{town}', place.city).replace('{need}', D.NEED[purpose]) + '”'),
          h('p', null, h('b', null, 'Then ask:')),
          h(
            'ol',
            null,
            D.SCRIPT.asks.map(q => h('li', null, q)),
          ),
        ),
      ),
    );

    box.append(
      rung(
        'Your county',
        'County offices often run small loan and storefront funds that never get advertised.',
        ...near.county.map(card),
        near.county.length
          ? null
          : finder(
              county + ' economic development office',
              'We don’t have a checked name for this one yet. Search, then trust pages that end in .gov or .org.',
              search(county + ' ' + st + ' economic development small business loan fund'),
              'Search for it',
            ),
      ),
      rung(
        'Your city',
        'Ask city hall for whoever handles business or community development. In a small town, ask the clerk.',
        finder(
          place.city + ' city hall',
          'Ask: “Do we have a storefront grant, a loan fund or a downtown district?”',
          search('City of ' + place.city + ' ' + st + ' small business grant loan community development'),
          'Search for it',
        ),
        finder(
          place.city + ' chamber or downtown group',
          'They hear about local prizes and grants first, and some grants have to go through them.',
          search(place.city + ' ' + st + ' chamber of commerce downtown association'),
          'Search for it',
        ),
      ),
    );
    if (near.region.length)
      box.append(rung('Your region', 'Groups that cover several counties.', ...near.region.map(card)));
    const finders = D.FINDERS[place.state] || [];
    if (near.state.length || finders.length)
      box.append(
        rung(
          'The state of ' + st,
          'State money mostly reaches stores through a town, a county or a bank. This is who knows the way in.',
          ...near.state.map(card),
          ...finders.map(([t, x, u]) => finder(t, x, u)),
        ),
      );
    box.append(
      rung(
        'Someone to help you for free',
        'A Small Business Development Center adviser will read your application before you send it. It costs nothing.',
        finder(
          'Your Small Business Development Center',
          'Free, private advice from people who do this every day.',
          D.SBDC[place.state] || 'https://americassbdc.org/find-your-sbdc/',
          'Find yours',
        ),
      ),
    );
    if (near.lender.length) {
      const lenders = [...near.lender];
      box.append(
        rung(
          'Lenders that take small stores',
          'These are loans, so they get paid back. Some serve only part of the state, so ask first.',
          h(
            'details',
            { class: 'card', open: lenders.includes(first) },
            h('summary', null, lenders.length + (lenders.length === 1 ? ' lender' : ' lenders') + ' in ' + st),
            h('div', { class: 'grid' }, ...lenders.map(card)),
          ),
          h('p', { class: 'small' }, h('a', { href: '#/loanready' }, 'See what a loan would really cost you')),
        ),
      );
    }

    // the programs themselves
    const fits = O.catalog(place)
      .filter(o => purpose === 'any' || (D.FOR[o.id] || []).includes(purpose) || o.custom)
      .map(o => ({ o, f: O.fit(o) }))
      .filter(x => x.f.level !== 'no')
      .sort((a, b) => (a.o.where ? 0 : 1) - (b.o.where ? 0 : 1));
    box.append(
      rung(
        'Programs to ask about',
        'Money we’ve read up on for this place' + (purpose === 'any' ? '.' : ' and this need.'),
        fits.length
          ? h(
              'div',
              { class: 'card list' },
              fits.map(({ o, f }) =>
                h(
                  'a',
                  { class: 'item', href: '#/opp/' + o.id, style: 'display:block;text-decoration:none;color:inherit' },
                  h('b', null, o.name),
                  ' ',
                  h('span', { class: 'chip ' + O.FIT[f.level][1] }, O.FIT[f.level][0]),
                  h('div', { class: 'small' }, O.KIND[o.kind][0] + ' · ' + o.amount),
                ),
              ),
            )
          : h(
              'p',
              { class: 'card' },
              'Nothing on our list for that need here. That doesn’t mean there’s none: ask the first person above.',
            ),
      ),
      rung(
        'The whole country',
        'Good places to look once you’ve called the people above.',
        ...D.NATION.map(([t, x, u]) => finder(t, x, u)),
      ),
      O.checkedLine(),
    );
  }

  function near(v) {
    v.append(
      head(
        'Store manager and owner',
        'Money near you',
        'Type your town. You’ll get the people who hand out grants and loans there, closest first.',
      ),
    );
    if (!O.isMgr()) {
      v.append(A.needLevel('manager', 'Money near you'));
      return;
    }
    const p = O.profile(),
      home = String(p.state || '').toUpperCase();
    const out = h('div', { class: 'grid' }),
      picks = h('div', { class: 'list', role: 'listbox', 'aria-label': 'Towns that match' });
    const input = h('input', {
      type: 'text',
      maxlength: '60',
      autocomplete: 'off',
      placeholder: 'Your town, like Antigo, WI',
      'aria-label': 'Your town',
      oninput: e => {
        typed = e.target.value;
        suggest();
      },
      onkeydown: e => {
        if (e.key !== 'Enter' || !towns) return;
        const hit = findTowns(towns, typed, home, 1)[0];
        if (hit) choose(hit);
      },
    });
    function choose(t) {
      place = { state: t.state, county: t.county, city: t.city };
      typed = input.value = t.city + ', ' + t.state;
      picks.replaceChildren();
      results(out);
    }
    function suggest() {
      if (!towns) return;
      const hits = findTowns(towns, typed, home, 8);
      picks.replaceChildren(
        ...hits.map(t =>
          h(
            'button',
            { class: 'btn quiet', type: 'button', role: 'option', onclick: () => choose(t) },
            t.city + ', ' + t.state + ' (' + t.county + (/city$/i.test(t.county) ? ')' : ' County)'),
          ),
        ),
      );
      if (!hits.length && norm(typed).length > 2)
        picks.append(
          h(
            'p',
            { class: 'small' },
            'No match. We know the towns in 12 Midwest states. If you’re outside a town, type the nearest one. Anywhere else, start with your ',
            outside('free local adviser', 'https://americassbdc.org/find-your-sbdc/'),
            '.',
          ),
        );
    }
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'What the money is for' });
    const drawChips = () =>
      chips.replaceChildren(
        ...D.PURPOSES.map(([k, t]) =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              'aria-pressed': String(purpose === k),
              onclick: () => {
                purpose = k;
                drawChips();
                results(out);
              },
            },
            t,
          ),
        ),
      );
    drawChips();
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('label', { class: 'f' }, 'Where’s your store?', input),
        picks,
        h('div', null, h('p', { class: 'small' }, 'What’s the money for?'), chips),
        h('p', { class: 'small muted' }, NO_SIDES),
      ),
      out,
      h('p', { class: 'small' }, h('a', { href: '#/moneypath' }, 'New to this? Walk me through it, step by step')),
    );
    loadTowns().then(
      () => {
        if (!place && p.city && home)
          place =
            findTowns(towns, p.city + ', ' + home, home, 8).find(t => !p.county || norm(t.county) === norm(p.county)) ||
            null;
        if (place) choose(Object.assign({}, place));
        else if (typed) {
          input.value = typed;
          suggest();
        }
      },
      () =>
        out.replaceChildren(
          h('p', { class: 'msg' }, 'The town list didn’t load. Check your internet, then open this screen again.'),
        ),
    );
  }

  // ---------- the walk-through ----------
  const lessonTitle = id => {
    const l = ((W.SSBasicsData || {}).lessons || {})[id];
    return l ? l.t : 'Learn this';
  };
  function path(v) {
    v.append(
      head(
        'Store manager and owner',
        'Get the money, step by step',
        'Seven steps from “I could use some help” to money in the bank. Do one, tick it, come back for the next.',
      ),
    );
    if (!O.isMgr()) {
      v.append(A.needLevel('manager', 'Get the money, step by step'));
      return;
    }
    const done = here('path'),
      next = D.PATH.find(s => !done[s.id]);
    v.append(
      h(
        'p',
        { class: 'card' },
        next
          ? D.PATH.filter(s => done[s.id]).length + ' of ' + D.PATH.length + ' done. Next: ' + next.t + '.'
          : 'All seven done. Nice work. Untick them to start your next project.',
      ),
    );
    D.PATH.forEach((s, i) =>
      v.append(
        h(
          'details',
          { class: 'card', open: s === next, 'data-step': s.id },
          h('summary', null, (done[s.id] ? '✓ ' : i + 1 + '. ') + s.t),
          h('p', null, h('b', null, 'Why: '), s.why),
          h(
            'ol',
            null,
            s.how.map(x => h('li', null, x)),
          ),
          h(
            'div',
            { class: 'row' },
            h('a', { class: 'btn', href: s.link[1] }, s.link[0]),
            s.lesson ? h('a', { class: 'btn quiet', href: '#/lesson/' + s.lesson }, lessonTitle(s.lesson)) : null,
          ),
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: !!done[s.id],
              onchange: e => {
                done[s.id] = e.target.checked;
                A.save();
                setTimeout(() => A.route(), 0);
              },
            }),
            'Done',
          ),
        ),
      ),
    );
    v.append(
      h(
        'p',
        { class: 'msg' },
        'Watch out for scams. The government doesn’t call, text or message you to offer a grant, and a real grant never costs a fee. ',
        h('a', { href: '#/lesson/grantscam' }, 'How to spot one'),
      ),
      h('p', { class: 'small muted' }, NO_SIDES),
    );
  }

  // ---------- the application ----------
  const LR = () => {
    if (A.capital && A.capital.LR) return A.capital.LR();
    const s = S();
    s.loanready = s.loanready || {};
    const m = (s.loanready[s.site] = s.loanready[s.site] || {});
    m.plan = m.plan || {};
    return m;
  };
  const apps = () => (LR().apps = LR().apps || {});
  const programOf = id => O.catalog().find(o => o.id === id) || null;
  const answer = (app, f) => (f.lr ? LR().plan[f.lr] : app[f.id]) || '';
  const renter = () => O.profile().owns === 'no';

  function application(v) {
    v.append(
      head(
        'Owner',
        'Write your application',
        'Answer the questions almost every grant or loan asks. Then print it, or copy it into their form.',
      ),
    );
    if (!O.isOwner()) {
      v.append(A.needLevel('owner', 'Write your application'));
      return;
    }
    const id = A.param() || 'general',
      program = programOf(id),
      all = apps(),
      app = (all[id] = all[id] || { rows: [{ what: '', cost: '' }] });
    app.rows = app.rows || [{ what: '', cost: '' }];
    const loan = program && program.kind === 'loan';
    const save = () => {
      app.at = today();
      A.save();
      tally();
    };

    // which program
    const choices = O.catalog().filter(o => ['grant', 'loan'].includes(o.kind) && O.fit(o).level !== 'no');
    if (program && !choices.includes(program)) choices.unshift(program);
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'label',
          { class: 'f' },
          'What are you applying for?',
          h(
            'select',
            {
              onchange: e =>
                (location.hash = '#/moneyapp' + (e.target.value === 'general' ? '' : '/' + e.target.value)),
            },
            h('option', { value: 'general', selected: !program }, 'Not sure yet, or not on the list'),
            choices.map(o => h('option', { value: o.id, selected: o.id === id }, o.name)),
          ),
        ),
        program
          ? h(
              'p',
              { class: 'small' },
              program.amount + ' · ' + O.dueText(program) + ' · ',
              h('a', { href: '#/opp/' + program.id }, 'See the rules'),
            )
          : h(
              'p',
              { class: 'small' },
              'That’s fine. Most programs ask for the same things. ',
              h('a', { href: '#/findmoney' }, 'Find who to call'),
            ),
      ),
    );

    // the questions
    const qs = h('div', { class: 'card grid' }, h('h2', null, 'Your project'));
    D.FIELDS.forEach(f => {
      const props = {
        maxlength: f.short ? '120' : '1500',
        'aria-label': f.t,
        onchange: e => {
          const x = e.target.value.trim();
          if (f.lr) LR().plan[f.lr] = x;
          else app[f.id] = x;
          save();
        },
      };
      qs.append(
        h(
          'div',
          { class: 'f' },
          h('b', null, f.t),
          h('p', { class: 'small' }, f.q),
          f.short
            ? h('input', Object.assign({ type: 'text', value: answer(app, f) }, props))
            : h('textarea', Object.assign({ rows: '3' }, props), answer(app, f)),
          f.eg ? h('details', { class: 'small' }, h('summary', null, 'See an example'), h('p', null, f.eg)) : null,
          f.lr
            ? h(
                'p',
                { class: 'small muted' },
                '🔗 Shared with your ',
                h('a', { href: '#/bizplan' }, 'business plan'),
                '.',
              )
            : null,
        ),
      );
    });
    const day = (k, t) =>
      h(
        'label',
        { class: 'f' },
        t,
        h('input', {
          type: 'date',
          value: app[k] || '',
          onchange: e => {
            app[k] = e.target.value;
            save();
          },
        }),
      );
    qs.append(h('div', { class: 'grid g2' }, day('start', 'Start date'), day('finish', 'Finish date')));

    // the budget
    const lines = h('div', { class: 'grid' }),
      sums = h('div'),
      checks = h('div', { class: 'card', 'aria-live': 'polite' });
    function drawLines() {
      lines.replaceChildren(
        ...app.rows.map((r, i) =>
          h(
            'div',
            { class: 'row', style: 'flex-wrap:wrap;align-items:end' },
            h(
              'label',
              { class: 'f', style: 'flex:2 1 180px' },
              'What you’ll buy',
              h('input', {
                type: 'text',
                maxlength: '80',
                value: r.what || '',
                'aria-label': 'Line ' + (i + 1) + ': what you’ll buy',
                onchange: e => {
                  r.what = e.target.value.trim();
                  save();
                },
              }),
            ),
            h(
              'label',
              { class: 'f', style: 'flex:1 1 90px' },
              'Cost ($)',
              h('input', {
                type: 'number',
                min: '0',
                step: '1',
                inputmode: 'decimal',
                value: r.cost || '',
                'aria-label': 'Line ' + (i + 1) + ': cost',
                oninput: e => {
                  r.cost = e.target.value;
                  save();
                },
              }),
            ),
            h(
              'label',
              { class: 'checkrow' },
              h('input', {
                type: 'checkbox',
                checked: !!r.bid,
                onchange: e => {
                  r.bid = e.target.checked;
                  save();
                },
              }),
              'I have a written price',
            ),
            app.rows.length > 1
              ? h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    'aria-label': 'Remove line ' + (i + 1),
                    onclick: () => {
                      app.rows.splice(i, 1);
                      save();
                      drawLines();
                    },
                  },
                  'Remove',
                )
              : null,
          ),
        ),
      );
    }
    function tally() {
      const s = split(app.rows, program, app.ask);
      sums.replaceChildren(
        ...[
          h(
            'table',
            { class: 'tbl' },
            h(
              'tbody',
              null,
              [
                ['Whole project', s.total],
                [loan ? 'You’re asking to borrow' : 'You’re asking them for', s.from],
                ['You pay', s.you],
                program && program.reimburse ? ['Cash you need first (they pay you back later)', s.upFront] : null,
              ]
                .filter(Boolean)
                .map(([t, n]) => h('tr', null, h('td', null, t), h('td', null, h('b', null, usd(n))))),
            ),
          ),
          program && program.kind === 'grant' && program.share
            ? h(
                'p',
                { class: 'small muted' },
                'This grant pays up to ' +
                  Math.round(program.share * 100) +
                  '% of the project, and no more than ' +
                  usd(program.max) +
                  '. It usually counts as income at tax time.',
              )
            : null,
          loan && s.from
            ? h(
                'p',
                { class: 'small' },
                h('a', { href: '#/loanready' }, 'See the monthly payment and whether the store can carry it'),
              )
            : null,
        ].filter(Boolean),
      );
      const list = review(app, program, LR().plan, renter());
      checks.replaceChildren(
        h('h2', null, list.length ? 'Before you send it' : 'Ready to send'),
        h(
          'p',
          { class: 'small' },
          list.length
            ? list.length + (list.length === 1 ? ' thing' : ' things') + ' a reader would stop on:'
            : 'Every question has an answer. Have your free adviser read it before it goes out.',
        ),
        h(
          'ul',
          null,
          list.map(x => h('li', null, x.level === 'stop' ? h('b', null, x.t) : x.t)),
        ),
      );
    }
    drawLines();
    const pick = (k, label, opts) =>
      h(
        'label',
        { class: 'f' },
        label,
        h(
          'select',
          {
            onchange: e => {
              app[k] = e.target.value;
              save();
            },
          },
          opts.map(([val, t]) => h('option', { value: val, selected: (app[k] || '') === val }, t)),
        ),
      );
    v.append(
      qs,
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'What it costs'),
        h('p', { class: 'small' }, 'One line for each thing you’ll pay for.'),
        lines,
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              app.rows.push({ what: '', cost: '' });
              save();
              drawLines();
            },
          },
          'Add a line',
        ),
        h(
          'label',
          { class: 'f' },
          'How much are you asking for? (leave it blank for the most they’d pay)',
          h('input', {
            type: 'number',
            min: '0',
            step: '1',
            value: app.ask || '',
            oninput: e => {
              app.ask = e.target.value;
              save();
            },
          }),
        ),
        sums,
        h(
          'label',
          { class: 'f' },
          'Where does your share come from?',
          h('input', {
            type: 'text',
            maxlength: '200',
            value: app.match || '',
            placeholder: 'Store savings',
            onchange: e => {
              app.match = e.target.value.trim();
              save();
            },
          }),
        ),
        pick('started', 'Has the work started?', [
          ['', 'Not yet'],
          ['yes', 'Yes, or I’ve already bought some of it'],
        ]),
        renter()
          ? h(
              'label',
              { class: 'checkrow' },
              h('input', {
                type: 'checkbox',
                checked: !!app.landlord,
                onchange: e => {
                  app.landlord = e.target.checked;
                  save();
                },
              }),
              'My landlord said yes in writing, or this doesn’t touch the building',
            )
          : null,
      ),
      checks,
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Send it'),
        h('p', { class: 'small' }, 'The app doesn’t send anything. Print it, or copy it and paste it into their form.'),
        h(
          'div',
          { class: 'row' },
          h('a', { class: 'btn', href: '#/moneyprint/' + id }, 'See the printed copy'),
          h(
            'button',
            {
              class: 'btn quiet',
              type: 'button',
              onclick: () =>
                navigator.clipboard.writeText(asText(app, program)).then(
                  () => toast('Copied'),
                  () => toast('Couldn’t copy. Open the printed copy and select it there.'),
                ),
            },
            'Copy it all',
          ),
          program
            ? h(
                'button',
                {
                  class: 'btn quiet',
                  type: 'button',
                  onclick: () => {
                    const t = O.trackOf(program.id);
                    t.status = 'Sent';
                    t.remind = A.addDays(today(), 14);
                    A.save();
                    toast('Marked as sent. We’ll remind you to follow up in two weeks.');
                  },
                },
                'I sent it',
              )
            : null,
        ),
        h('p', { class: 'small muted' }, NO_SIDES),
      ),
    );
    tally();
  }

  // The finished page, as [heading, text] pairs, so the printed copy and the copied text always match.
  function parts(app, program) {
    const s = split(app.rows, program, app.ask),
      loan = program && program.kind === 'loan';
    const out = D.FIELDS.filter(f => f.id !== 'title').map(f => [f.t, answer(app, f) || '(to follow)']);
    if (app.start || app.finish)
      out.push([
        'When',
        [app.start && 'Start: ' + A.fmtDate(app.start), app.finish && 'Finish: ' + A.fmtDate(app.finish)]
          .filter(Boolean)
          .join('. '),
      ]);
    const rows = app.rows.filter(r => r.what || num(r.cost));
    return {
      out,
      rows,
      sums: [
        ['Whole project', s.total],
        [loan ? 'Loan requested' : 'Amount requested', s.from],
        ['Our share', s.you],
      ],
    };
  }
  function asText(app, program) {
    const p = parts(app, program);
    return [
      app.title || 'Project',
      A.site().name + (program ? ', for ' + program.name : ''),
      ...p.out.map(([t, x]) => t + '\n' + x),
      'Budget\n' +
        p.rows
          .map(r => r.what + ': ' + usd(num(r.cost)))
          .concat(p.sums.map(([t, n]) => t + ': ' + usd(n)))
          .join('\n'),
      app.match ? 'Our share comes from: ' + app.match : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  function printed(v) {
    if (!O.isOwner()) {
      v.append(A.needLevel('owner', 'Your application'));
      return;
    }
    const id = A.param() || 'general',
      program = programOf(id),
      app = apps()[id];
    v.append(
      h(
        'div',
        { class: 'row noprint' },
        h('a', { href: '#/moneyapp' + (id === 'general' ? '' : '/' + id) }, '← Keep writing'),
        app ? h('button', { class: 'btn', type: 'button', onclick: () => W.print() }, 'Print or save as PDF') : null,
      ),
    );
    if (!app) {
      v.append(h('div', { class: 'card' }, 'Nothing written yet.'));
      return;
    }
    const p = parts(app, program);
    v.append(
      h(
        'article',
        { class: 'card' },
        h('h1', null, app.title || 'Project'),
        h('p', null, A.site().name + (program ? '. For: ' + program.name : '')),
        p.out.map(([t, x]) => [h('h2', null, t), h('p', { style: 'white-space:pre-line' }, x)]).flat(),
        h('h2', null, 'Budget'),
        h(
          'table',
          { class: 'tbl' },
          h(
            'tbody',
            null,
            p.rows.map(r => h('tr', null, h('td', null, r.what), h('td', null, usd(num(r.cost))))),
            p.sums.map(([t, n]) => h('tr', null, h('td', null, h('b', null, t)), h('td', null, h('b', null, usd(n))))),
          ),
        ),
        app.match ? h('p', null, 'Our share comes from: ' + app.match) : null,
      ),
    );
  }

  A.register({
    id: 'findmoney',
    name: 'Money near you',
    what: 'Type a town to get the people who hand out grants and loans there, a step-by-step walk-through, and help writing the application.',
    tiers: ['manager', 'owner'],
    views: {
      findmoney: { t: 'Money near you', ic: '🧭', render: near, min: 'manager' },
      moneypath: { t: 'Get the money, step by step', ic: '🪜', render: path, min: 'manager' },
      moneyapp: { t: 'Write your application', ic: '✍️', render: application, min: 'owner' },
      moneyprint: { t: 'Your application', ic: '🖨️', render: printed, min: 'owner', hidden: true },
    },
  });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => {
    if (t.modules && !t.modules.includes('findmoney')) t.modules.push('findmoney');
  });
  A.findMoney = PURE;
})();
