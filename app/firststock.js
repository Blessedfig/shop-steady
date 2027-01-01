// "Choosing what to sell" (#/firststock): for a new owner picking a first product line, or an open store weighing a new one.
// Three steps: compare the lines you could sell, test one before the big order, then size the first order.
// Christian, Dec 26 2026: "we should really have a section about deciding initial inventory or product, or what are you
// into, how are you deciding it." The screen never picks for the owner, and nothing here orders anything.
// Data: cashflow[site].firstLines = {lines:[{id, name, a:{question:'y'|'n'|'u'}}], pick, test:{how, goal, until, got},
//   order:{sales, margin, turns, hold, cash, regular}}. It sits with the cash plan because only a manager or the owner
//   may read that area (supabase/private-areas.sql), and this holds sales and margin guesses.
(function () {
  const A = window.SSApp;
  const D = window.SSFirstStock;
  if (!A || !D) return;
  const { h, head, toast, uid, isoDay } = A;
  const S = () => A.state();
  const isManager = () => A.RANK[S().tier] >= A.RANK.manager;
  const MAX_LINES = 5;
  const STRENGTH = {
    strong: ['Strong research', 'calm'],
    some: ['Some research', 'amber'],
    thin: ['Thin evidence', 'grey'],
    trade: ['Trade advice', 'grey'],
  };
  const ORDER_START = { margin: 45, turns: 4, hold: 30 };
  // fixw42 (b03): a used bookstore starts from used-book numbers. Paying about 25% of the shelf price in cash, or 30-35%
  // in store credit (ABA, abaused2018), leaves about 65% of each sale. 2 turns a year is a rough guide, not research.
  const USED_START = { margin: 65, turns: 2, hold: 30 };
  // A used bookstore: said so in "Kind of store, in your words", or used books priced and no new stock yet.
  const usedBooks = () => {
    if ((A.site() || {}).type !== 'bookstore') return false;
    const words = String((A.facts && A.facts.get ? A.facts.get('business.store_type') : '') || ''),
      priced = (((S().usedin || {})[S().site] || {}).lines || []).length,
      stock = ((S().inv || {})[S().site] || []).filter(x => x && x.src !== 'used').length;
    return /\bused\b|second-?hand|pre-?owned/i.test(words) || (priced > 0 && !stock);
  };

  // Reading never writes: opening the screen must not add an empty plan to a store that never used it.
  const read = () => ((S().cashflow || {})[S().site] || {}).firstLines || {};
  function plan() {
    const s = S();
    s.cashflow = s.cashflow || {};
    const c = (s.cashflow[s.site] = s.cashflow[s.site] || {});
    const p = (c.firstLines = c.firstLines || {});
    p.lines = p.lines || [];
    p.test = p.test || {};
    p.order = p.order || {};
    return p;
  }
  const num = v => {
    const n = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, ''));
    return isNaN(n) || n < 0 ? null : n;
  };
  const dollars = n => '$' + Math.round(n).toLocaleString();

  // ---------- the rules, kept apart from the page so a test can run them ----------
  function verdict(answers) {
    const a = answers || {};
    const musts = D.QUESTIONS.filter(q => q.must);
    const others = D.QUESTIONS.filter(q => !q.must);
    const stop = musts.find(q => a[q.id] === 'n');
    if (stop) return { level: 'red', label: 'Leave it for now', say: stop.no };
    const open = musts.find(q => a[q.id] !== 'y') || others.find(q => !a[q.id]);
    if (open) return { level: 'amber', label: 'Find out next', say: open.t + ' ' + open.how };
    const weak = others.filter(q => a[q.id] !== 'y');
    if (weak.length > 2)
      return { level: 'amber', label: 'Possible, but uphill', say: a[weak[0].id] === 'n' ? weak[0].no : weak[0].how };
    return {
      level: 'calm',
      label: 'Worth a test',
      say: weak.length
        ? 'Plan around this: ' + weak.map(q => (a[q.id] === 'n' ? q.no : q.how)).join(' ')
        : 'Nothing here says stop. Test it before the big order.',
    };
  }

  function sizeOrder(o) {
    const sales = num(o.sales);
    const turns = num(o.turns);
    if (!sales || !turns) return null;
    const cost = sales * (1 - Math.min(num(o.margin) || 0, 95) / 100);
    const full = cost / turns;
    const back = full * (Math.min(num(o.hold) || 0, 90) / 100);
    const first = full - back;
    const cash = num(o.cash);
    const regular = num(o.regular);
    // fixw42 (b03): the money you have caps the order: the same split, scaled down to fit
    const fit = cash != null && cash < full ? cash / full : 1;
    return {
      cost,
      full,
      back,
      first,
      fitFirst: first * fit,
      fitBack: back * fit,
      left: cash != null && cash >= full ? cash - full : null,
      weeks: Math.round(52 / turns),
      short: cash != null && cash < full ? full - cash : 0,
      regulars: regular ? Math.ceil(sales / regular) : null,
    };
  }

  function testResult(t, today) {
    const goal = num(t.goal);
    const got = num(t.got);
    if (!goal) return null;
    if (got != null && got >= goal) return ['calm', 'You hit your number. Size the first order below.'];
    if (t.until && t.until < today)
      return [
        'amber',
        'The date has passed' +
          (got == null
            ? '. Type in how many bought.'
            : ' and you are ' + (goal - got) + ' short. Try a different test, or a different line.'),
      ];
    return ['grey', got == null ? 'Pick your number now, before you see the results.' : goal - got + ' to go.'];
  }

  // ---------- step 1: the lines ----------
  let openLine = null; // the line being answered stays open when the screen redraws

  function questionRow(line, q) {
    const answer = (line.a || {})[q.id];
    const set = v => {
      line.a = line.a || {};
      line.a[q.id] = v;
      openLine = line.id;
      A.save();
      A.route();
      const again = document.querySelector('[data-fs="' + line.id + '-' + q.id + '-' + v + '"]');
      if (again) again.focus();
    };
    return h(
      'div',
      { class: 'fs-q' },
      h('p', null, h('b', null, q.t), q.must ? h('span', { class: 'chip grey' }, 'Must be yes') : null),
      h('p', { class: 'small muted' }, 'A yes looks like: ' + q.good),
      h(
        'div',
        { class: 'seg', role: 'group', 'aria-label': q.t },
        [
          ['y', 'Yes'],
          ['u', 'Not sure'],
          ['n', 'No'],
        ].map(([v, label]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(answer === v),
              'data-fs': line.id + '-' + q.id + '-' + v,
              onclick: () => set(v),
            },
            label,
          ),
        ),
      ),
      answer === 'u' ? h('p', { class: 'small' }, h('b', null, 'How to find out: '), q.how) : null,
      answer === 'n' ? h('p', { class: 'small' }, q.no) : null,
    );
  }

  function lineCard(p, line) {
    const v = verdict(line.a);
    const answered = D.QUESTIONS.filter(q => (line.a || {})[q.id]).length;
    const picked = p.pick === line.id;
    return h(
      'details',
      {
        class: 'card cl-step',
        open: openLine === line.id || null,
        ontoggle: e => {
          if (e.target !== e.currentTarget) return;
          if (e.target.open) openLine = line.id;
          else if (openLine === line.id) openLine = null;
        },
      },
      h(
        'summary',
        null,
        h('b', null, line.name),
        h('span', { class: 'chip ' + (answered ? v.level : 'grey') }, answered ? v.label : 'Not started'),
      ),
      D.QUESTIONS.map(q => questionRow(line, q)),
      answered ? h('p', { class: 'fs-say', role: 'status' }, h('b', null, v.label + '. '), v.say) : null,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm' + (picked ? ' ghost' : ''),
            type: 'button',
            onclick: () => {
              plan().pick = picked ? null : line.id;
              A.save();
              toast(picked ? 'No main line picked' : line.name + ' is your main line');
              A.route();
            },
          },
          picked ? 'Undo main line' : 'Make this my main line',
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              if (answered && !window.confirm('Remove ' + line.name + ' and its answers?')) return;
              const now = plan();
              now.lines = now.lines.filter(x => x.id !== line.id);
              if (now.pick === line.id) now.pick = null;
              A.save();
              A.route();
            },
          },
          'Remove',
        ),
      ),
    );
  }

  function addLine(p) {
    if ((p.lines || []).length >= MAX_LINES)
      return h('p', { class: 'small muted' }, 'Five is plenty to compare. Remove one to add another.');
    const name = h('input', { type: 'text', maxlength: '60', placeholder: 'For example: board games' });
    const add = () => {
      const typed = name.value.trim();
      if (!typed) {
        toast('Type something you could sell');
        name.focus();
        return;
      }
      const line = { id: uid(), name: typed, a: {} };
      plan().lines.push(line);
      openLine = line.id;
      A.save();
      A.route();
    };
    name.addEventListener('keydown', e => {
      if (e.key === 'Enter') add();
    });
    return h(
      'div',
      { class: 'row fs-add' },
      h('label', { class: 'f' }, 'Something you could sell', name),
      h('button', { class: 'btn', type: 'button', onclick: add }, 'Add it'),
    );
  }

  // One look across every line: the questions down the side, the lines across the top.
  function compareTable(lines) {
    const MARK = { y: 'Yes', n: 'No', u: 'Not sure' };
    return h(
      'div',
      { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Your lines side by side' },
      h(
        'table',
        { class: 'tbl fs-compare' },
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', { scope: 'col' }, 'Question'),
            lines.map(l => h('th', { scope: 'col' }, l.name)),
          ),
        ),
        h(
          'tbody',
          null,
          D.QUESTIONS.map(q =>
            h(
              'tr',
              null,
              h('th', { scope: 'row' }, q.t),
              lines.map(l => h('td', null, MARK[(l.a || {})[q.id]] || '–')),
            ),
          ),
        ),
      ),
    );
  }

  // ---------- step 2: the test ----------
  function field(label, group, key, attrs) {
    const saved = (read()[group] || {})[key];
    return h(
      'label',
      { class: 'f' },
      label,
      h(
        'input',
        Object.assign(
          {
            type: 'number',
            min: '0',
            inputmode: 'numeric',
            value: saved == null ? '' : saved,
            onchange: e => {
              const v = e.target.value.trim();
              plan()[group][key] = e.target.type === 'number' ? num(v) : v;
              A.save();
              A.route();
            },
          },
          attrs || {},
        ),
      ),
    );
  }

  function testCard(p, main) {
    const t = p.test || {};
    const result = testResult(t, isoDay(new Date()));
    return h(
      'div',
      { class: 'card' },
      h('h2', null, '2. Test it before the big order'),
      h(
        'p',
        null,
        'Ask for a sale or a deposit' +
          (main ? ' on ' + main.name : '') +
          ', not an opinion. People are kind, and they’ll say they’d buy it.',
      ),
      h(
        'label',
        { class: 'f' },
        'How will you test it?',
        h(
          'select',
          {
            onchange: e => {
              plan().test.how = e.target.value;
              A.save();
            },
          },
          h('option', { value: '' }, 'Pick one'),
          D.TESTS.map(([id, label]) => h('option', { value: id, selected: t.how === id || null }, label)),
        ),
      ),
      h(
        'div',
        { class: 'grid' },
        field('How many buyers would convince you?', 'test', 'goal'),
        field('Decide by', 'test', 'until', { type: 'date' }),
        field('How many bought so far?', 'test', 'got'),
      ),
      result
        ? h(
            'p',
            { role: 'status' },
            h(
              'span',
              { class: 'chip ' + result[0] },
              result[0] === 'calm' ? 'Passed' : result[0] === 'amber' ? 'Time to decide' : 'Testing',
            ),
            ' ' + result[1],
          )
        : null,
    );
  }

  // ---------- step 3: the first order ----------
  function orderCard(p) {
    const used = usedBooks(),
      o = Object.assign({}, used ? USED_START : ORDER_START, p.order || {});
    const out = h('div', { role: 'status' });
    const draw = () => {
      const r = sizeOrder(o);
      out.replaceChildren(); // fixw42 (b03): A.add skips the empty lines (replaceChildren printed "null null")
      A.add(
        out,
        r
          ? [
              h(
                'table',
                { class: 'biztable' },
                h(
                  'tbody',
                  null,
                  [
                    r.short
                      ? [
                          'Your first order, to fit your money',
                          dollars(r.fitFirst) + ' (cut from ' + dollars(r.first) + ')',
                        ]
                      : ['Your first order', dollars(r.first)],
                    ['Kept back to reorder what sells', dollars(r.short ? r.fitBack : r.back)],
                    ['Full shelves, at your cost', dollars(r.full) + ' (about ' + r.weeks + ' weeks of sales)'],
                    r.left != null ? ['Left from your stock money', dollars(r.left)] : null,
                    r.regulars ? ['Regular buyers you’d need', r.regulars.toLocaleString()] : null,
                  ]
                    .filter(Boolean)
                    .map(([label, value]) => h('tr', null, h('th', { scope: 'row' }, label), h('td', null, value))),
                ),
              ),
              r.short
                ? h(
                    'p',
                    { class: 'fs-say' },
                    'That’s ' +
                      dollars(r.short) +
                      ' more than you have for stock. Open with fewer kinds of things and keep the money back for reorders. Borrowing to fill shelves turns a guess into a bill.',
                  )
                : null,
              r.regulars
                ? h(
                    'p',
                    { class: 'small muted' },
                    'Are there that many people within a normal drive who already buy this? If not, lower the sales guess.',
                  )
                : null,
            ]
          : [h('p', { class: 'small muted' }, 'Type a low guess for yearly sales to see your first order.')],
        r && num(o.cash) == null
          ? h('p', { class: 'small muted' }, 'Type the money you have for stock to see if this fits.')
          : null,
      );
    };
    const slider = (label, key, min, max, step, format) => {
      const shown = h('output', null, format(o[key]));
      const input = h('input', {
        type: 'range',
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(o[key]),
        'aria-label': label,
        'aria-valuetext': format(o[key]),
      });
      input.addEventListener('input', () => {
        o[key] = +input.value;
        shown.textContent = format(o[key]);
        input.setAttribute('aria-valuetext', format(o[key]));
        draw();
      });
      input.addEventListener('change', () => {
        plan().order[key] = o[key];
        A.save();
      });
      return h('label', { class: 'f' }, label + ': ', shown, input);
    };
    draw();
    return h(
      'div',
      { class: 'card' },
      h('h2', null, '3. Size the first order'),
      h('p', null, 'Start from sales you can believe in, not from the money you have.'),
      h(
        'div',
        { class: 'grid' },
        field('Sales in a year, your low guess ($)', 'order', 'sales'),
        field('Money you have for stock ($)', 'order', 'cash'),
        field('What one regular buyer spends in a year ($)', 'order', 'regular'),
      ),
      slider('What you keep from each sale', 'margin', 20, 80, 1, n => n + '%'),
      slider('Times your stock sells through in a year', 'turns', 1, 12, 1, n => String(n)),
      slider('Kept back for reorders', 'hold', 0, 60, 5, n => n + '%'),
      out,
      h(
        'p',
        { class: 'small muted' },
        'Order a few of many things first, and go deep only where people already asked. Then measure your shelves: if the money and the space disagree, go with the smaller one.',
      ),
      used
        ? h(
            'p',
            { class: 'small muted fs-used' },
            'Starting guesses for a used bookstore: about 65% kept from each sale, since stores pay about 25% of the shelf price in cash or 30 to 35% in store credit (',
            h('a', { href: 'https://bookweb.org/node/35733', target: '_blank', rel: 'noopener' }, 'ABA'),
            '). Used stock sells slowly: 1 to 2 times a year is a rough guide, not research. Change them to your own numbers.',
          )
        : h(
            'p',
            { class: 'small muted' },
            'The sliders start at example numbers. Ask your vendors and other owners what’s normal for your kind of store.',
          ),
    );
  }

  function view(v) {
    v.append(
      head(
        'Stock',
        'Choosing what to sell',
        'For your first stock, or a new line you’re thinking about. Look for something you know, that people here want, and that’s hard to buy nearby.',
      ),
    );
    if (!isManager()) {
      v.append(A.needLevel('manager', 'Choosing what to sell'));
      return;
    }
    const p = read();
    const lines = p.lines || [];
    const main = lines.find(l => l.id === p.pick);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, '1. Compare what you could sell'),
        h(
          'p',
          null,
          'What are you into? What do people ask you about? Add up to five, then answer seven quick questions on each. “Not sure” is a fine answer: it tells you how to find out.',
        ),
        addLine(p),
        main
          ? h(
              'p',
              null,
              h('span', { class: 'chip calm' }, 'Main line'),
              ' ' + main.name + '. One or two smaller lines beside it can carry you through a slow year.',
            )
          : null,
      ),
    );
    lines.forEach(line => v.append(lineCard(p, line)));
    if (lines.length > 1)
      v.append(
        h('details', { class: 'card' }, h('summary', null, h('b', null, 'See them side by side')), compareTable(lines)),
      );
    v.append(testCard(p, main), orderCard(p));
    v.append(
      h(
        'details',
        { class: 'card' },
        h('summary', null, h('b', null, 'What the research says')),
        h(
          'ul',
          null,
          D.EVIDENCE.map(([finding, who, url, strength]) =>
            h(
              'li',
              null,
              finding,
              ' ',
              h('a', { href: url, target: '_blank', rel: 'noopener' }, who),
              ' ',
              h('span', { class: 'chip ' + STRENGTH[strength][1] }, STRENGTH[strength][0]),
            ),
          ),
        ),
        h('h3', null, 'What we’re unsure of'),
        h(
          'ul',
          null,
          D.UNSURE.map(x => h('li', null, x)),
        ),
      ),
    );
    const next = [
      ['vendorbasics', 'How vendor accounts work'],
      ['cashflow', 'Cash forecast'],
      ['space', 'Your space'],
      ['changeline', 'Changing what you sell'],
    ].filter(([id]) => A.viewOn(id));
    if (next.length)
      v.append(
        h(
          'p',
          { class: 'small' },
          'Next: ',
          next.map(([id, label], i) => [i ? ' · ' : '', h('a', { href: '#/' + id }, label)]),
        ),
      );
  }

  A.register({
    id: 'firststock',
    name: 'Choosing what to sell',
    what: 'Picks a first product line, or a new one: compare a few, test one, then size the first order.',
    tiers: ['manager', 'owner'],
    views: { firststock: { t: 'Choosing what to sell', ic: '🌱', render: view, area: 'stock', group: 'Ordering' } },
  });
  // Only for places that buy goods and sell them. Kinds share one tools list, so the others hide it instead.
  const SELLS_GOODS = (id, t) => !t.fam || t.fam === 'shop' || t.fam === 'food' || id === 'carlot';
  Object.entries(A.D.BUSINESS_TYPES).forEach(([id, t]) => {
    if (t.modules && !t.modules.includes('firststock')) t.modules.push('firststock');
    if (!SELLS_GOODS(id, t)) t.hide = (t.hide || []).concat('firststock');
  });
  A.firststock = { verdict, sizeOrder, testResult, started: () => (read().lines || []).length > 0 };
})();
