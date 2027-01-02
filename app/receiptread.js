// Read a receipt photo into the expense form (Christian, Dec 5 2026: "I saved the receipt on the app, but can it
// populate from the picture instead of manual input?").
//   1. Take or pick the photo on Expenses (or Tax records > Receipt). The app reads it at once (Edge Function doc-import,
//      mode "receipt"): payee, date, subtotal, tax, tip, total, how it was paid, the item lines and a category.
//   2. Code checks what came back (the parts must add up to the total, the date can't be in the future or years old,
//      the category must be one of the store's own) and fills only the fields the person hasn't typed in themselves.
//      Each filled field is marked, with the printed words it came from.
//   3. The person checks and presses Add expense. Nothing is saved by the reader (Christian's rule: AI only helps capture
//      input into fixed fields; the person confirms). What the person changed is kept as the "Reader check" score.
// Below the form: what this expense does to the books (how it counts, Schedule C line, rough tax saved, real cost) and
// the proof the IRS asks for, ticked off as it is captured. SSReceipt.clean/check/effect/proof are pure (tests/receipt-test.js).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, toast } = A;
  const S = () => A.state();
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const usd = n => (A.money ? A.money(n) : '$' + r2(n).toFixed(2));
  const PAY = { card: 'Card', cash: 'Cash', check: 'Check', gift_card: 'Gift card', other: 'Other' };
  const RATE = 0.29; // rough combined rate (self-employment + federal + Wisconsin) when the owner hasn't set one on Tax year

  // ---------- pure checks (no browser) ----------
  // What the reader sent, cleaned and checked. today: 'YYYY-MM-DD'. cats: the store's category list.
  function clean(o, cats, today) {
    o = o || {};
    const num = x => (typeof x === 'number' && isFinite(x) && Math.abs(x) < 1e6 ? r2(x) : null);
    const out = {
      payee: String(o.payee || '')
        .trim()
        .slice(0, 80),
      date: '',
      subtotal: num(o.subtotal),
      tax: num(o.tax),
      tip: num(o.tip),
      total: num(o.total),
      pay: PAY[o.paid_with] ? o.paid_with : '',
      items: (o.items || [])
        .slice(0, 40)
        .map(x => ({
          d: String(x.desc || '')
            .trim()
            .slice(0, 80),
          amt: num(x.amount),
        }))
        .filter(x => x.d),
      cat: (cats || []).includes(o.category) ? o.category : '',
      catWhy: String(o.category_why || '').slice(0, 160),
      meal: !!o.meal,
      sure: ['high', 'medium', 'low'].includes(o.sure) ? o.sure : 'low',
      quotes: Object.assign({ payee: '', date: '', total: '' }, o.quotes || {}),
      note: String(o.note || '').slice(0, 200),
      problems: [],
    };
    if (out.meal && (cats || []).includes('Meals (business)')) out.cat = 'Meals (business)';
    const d = String(o.date || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(d + 'T12:00:00'))) {
      const t = today || new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10),
        age = (new Date(t + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5;
      if (age < -1)
        out.problems.push({
          f: 'date',
          t: 'The date read (' + d + ') is in the future, so it was left out. Type the date from the receipt.',
        });
      else if (age > 3 * 366)
        out.problems.push({
          f: 'date',
          t:
            'The date read (' +
            d +
            ') is more than three years ago, so it was left out. Check the year on the receipt.',
        });
      else out.date = d;
    } else out.problems.push({ f: 'date', t: 'No date could be read. Type the date from the receipt.' });
    // the total: what was paid. If it's missing, use subtotal + tax + tip only when all were printed.
    if (out.total == null && out.subtotal != null) {
      out.total = r2(out.subtotal + (out.tax || 0) + (out.tip || 0));
      out.problems.push({
        f: 'amt',
        t: 'No total was printed or readable; the amount is the subtotal plus tax. Check it.',
      });
    }
    if (out.total == null) out.problems.push({ f: 'amt', t: 'No total could be read. Type the amount you paid.' });
    else if (out.total <= 0) {
      out.problems.push({
        f: 'amt',
        t: 'The total read was ' + usd(out.total) + ' (a refund or a zero receipt). It was left out.',
      });
      out.total = null;
    }
    const sum = check(out);
    if (sum && !sum.ok) out.problems.push({ f: 'amt', t: sum.t });
    if (!out.payee) out.problems.push({ f: 'payee', t: "The store name couldn't be read. Type who you paid." });
    if (!out.cat) out.problems.push({ f: 'cat', t: "The reader couldn't tell the category. Pick one above." });
    return out;
  }
  // Do the printed parts add up? (subtotal + tax + tip = total, and the item lines = subtotal). null when there's nothing to check.
  function check(r) {
    if (r.total == null || r.subtotal == null) return null;
    const parts = r2(r.subtotal + (r.tax || 0) + (r.tip || 0));
    if (Math.abs(parts - r.total) > 0.02)
      return {
        ok: false,
        t:
          "The parts don't add up: " +
          usd(r.subtotal) +
          ' + tax ' +
          usd(r.tax || 0) +
          (r.tip ? ' + tip ' + usd(r.tip) : '') +
          ' = ' +
          usd(parts) +
          ', but the total read was ' +
          usd(r.total) +
          '. Check the total on the paper (a discount or a misread number).',
      };
    const lines = r.items.filter(x => x.amt != null),
      ls = r2(lines.reduce((t, x) => t + x.amt, 0));
    return {
      ok: true,
      t:
        usd(r.subtotal) +
        (r.tax ? ' + tax ' + usd(r.tax) : '') +
        (r.tip ? ' + tip ' + usd(r.tip) : '') +
        ' = ' +
        usd(r.total) +
        ' ✓' +
        (lines.length && lines.length === r.items.length && Math.abs(ls - r.subtotal) <= 0.02
          ? ' · the ' + lines.length + ' item line' + (lines.length === 1 ? '' : 's') + ' add up too'
          : ''),
    };
  }
  // The same purchase already logged? Same amount, payee starting the same, within 3 days.
  function dupOf(x, list) {
    const p = s =>
      String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, '')
        .split(' ')
        .filter(Boolean)[0] || '';
    const day = s => new Date(String(s) + 'T12:00:00').getTime();
    return (
      (list || []).find(
        e =>
          e !== x &&
          e.id !== x.id &&
          Math.abs((+e.amt || 0) - (+x.amt || 0)) < 0.01 &&
          x.amt > 0 &&
          (!p(x.payee) || !p(e.payee) || p(e.payee) === p(x.payee)) &&
          Math.abs(day(e.date) - day(x.date)) <= 3 * 864e5,
      ) || null
    );
  }
  // What this expense does to the books, the way Tax year will count it (books.js RULES), in plain words.
  function effect(x, rules, rate, meals) {
    const amt = +x.amt || 0;
    if (!amt || !x.cat) return null;
    rate = rate == null ? (A.books && A.books.defaultRate ? A.books.defaultRate() : RATE) : rate;
    const r = (rules || {})[x.cat] || { how: 'check', line: '27a', why: '' };
    let how = r.how,
      share = how === 'full' || how === 'check' ? 1 : how === 'half' ? 0.5 : 0,
      line = r.line,
      note = r.why || '';
    if (x.cat === 'Meals (business)' && x.meal) {
      const m = (meals || []).find(o => o.k === x.meal);
      if (m) {
        share = m.share;
        line = m.line;
        how = share === 1 ? 'full' : share ? 'half' : 'none';
        note = m.t + '.';
      }
    }
    if (how === 'asset') {
      if (amt <= 2500) {
        how = 'full';
        share = 1;
        line = '22';
        note = '$2,500 or less per item: it can count now under the de minimis rule.';
      } else
        note =
          'Over $2,500: add it to the Equipment list on Tax year so it counts over the years (or all at once with Section 179).';
    }
    const ded = r2(amt * share),
      saves = r2(ded * rate);
    const head =
      how === 'cogs'
        ? 'For tax, counts when it sells (cost of goods sold). Money and the weekly summary count it the week you pay'
        : how === 'asset'
          ? 'Counts over years, on the Equipment list'
          : how === 'none'
            ? 'Not a business write-off'
            : share === 1
              ? 'Counts in full this year'
              : share
                ? 'Half of it counts this year'
                : 'None of it counts';
    const out = { how, line, ded, saves, net: r2(amt - saves), head, note, rate };
    if (x.tax && x.cat === 'Inventory purchases')
      out.taxNote =
        'Sales tax of ' +
        usd(x.tax) +
        ' was charged on stock you resell. With ' +
        (A.taxState && !A.taxState().wi
          ? "your state's resale certificate"
          : 'a Wisconsin resale certificate (S-211)') +
        " on file with this seller, you shouldn't pay it: ask them to take it off and give them the certificate for next time.";
    else if (x.tax)
      out.taxNote = 'The ' + usd(x.tax) + ' sales tax is part of what this cost, so it counts along with the rest.';
    return out;
  }
  // The proof the IRS asks for (payee, amount, proof of payment, date, what it was for) and what's still missing.
  function proof(x, hasPhoto) {
    const items = [
      ['Who you paid', !!x.payee],
      ['How much', +x.amt > 0],
      ['The date', !!x.date],
      ['Proof you paid (the receipt photo)', !!hasPhoto],
      ['What it was for (item lines or a note)', !!((x.items && x.items.length) || x.note)],
    ];
    if (x.cat === 'Meals (business)') {
      const m = (A.MEALS || []).find(o => o.k === x.meal);
      items.push(['Who the meal was for', !!x.meal]);
      if (m && m.share > 0) items.push(['Who was there and the business reason', !!(x.who && x.why)]);
    }
    return items;
  }
  window.SSReceipt = { clean, check, dupOf, effect, proof };

  // ---------- reading ----------
  const DEMO = {
    payee: 'Main Street Hardware',
    date: '',
    subtotal: 41.47,
    tax: 2.28,
    tip: null,
    total: 43.75,
    paid_with: 'card',
    items: [
      { desc: 'Packing tape 6-pk', amount: 18.99 },
      { desc: 'Box cutter', amount: 7.49 },
      { desc: 'Shelf brackets x4', amount: 14.99 },
    ],
    category: 'Supplies',
    category_why: 'Tape, a box cutter and shelf brackets are used up running the store.',
    meal: false,
    sure: 'high',
    quotes: { payee: 'MAIN STREET HARDWARE', date: '', total: 'TOTAL 43.75' },
    note: '',
  };
  // w37 (a03): reading isn't switched on for this store yet (no AI key on the server). Known from a failed read
  // (kept on this device for the month) or, for the owner, from Finish setup's key check. Expenses then says
  // "Photo kept as proof" instead of promising to read it.
  const OFFKEY = 'shop-steady-rr-off',
    ym = () => new Date().toISOString().slice(0, 7);
  const off = () => {
    try {
      return localStorage.getItem(OFFKEY) === ym();
    } catch (e) {
      return false;
    }
  };
  const setOff = on => {
    try {
      if (on) localStorage.setItem(OFFKEY, ym());
      else localStorage.removeItem(OFFKEY);
    } catch (e) {}
  };
  async function offCheck() {
    if (A.demo || !A.sb || S().tier !== 'owner' || !A.golive) return off();
    try {
      const st = await A.golive.load(),
        k = st && !st.sample && st.fn && st.fn.keys && st.fn.keys.ai;
      if (k && Object.keys(k).length) setOff(Object.values(k).some(v => !v));
    } catch (e) {}
    return off();
  }
  async function read(image) {
    const cats = A.expCats ? A.expCats() : A.D.EXP_CATS.slice();
    if (A.demo) {
      await new Promise(r => setTimeout(r, 400));
      const d = JSON.parse(JSON.stringify(DEMO));
      d.date = A.isoDay(new Date());
      d.quotes.date = d.date;
      return d;
    }
    if (!A.sb) throw new Error('Reading a receipt needs you signed in. Type it in for now.');
    const { data, error } = await A.sb.functions.invoke('doc-import', { body: { mode: 'receipt', image, cats } });
    if (error)
      await A.fnThrow('doc-import', error, null, {
        busy: 'The reader is busy. Try again in a minute, or type it in.',
        limit: "That's today's receipt-reading limit for this login. It resets tomorrow; type this one in.",
        'too-long': 'That photo is too big. Take it again a little farther away.',
        'not-configured':
          "Receipt reading isn't set up yet (the owner adds the AI key in Supabase). Type it in for now.",
      });
    if (data && data.error) throw new Error(data.hint || data.error);
    return data;
  }
  // Reader check: how often the person kept what the reader filled in (like Shelf count's reader-fix log).
  const log = () => {
    const s = S();
    s.receiptReads = s.receiptReads || [];
    return s.receiptReads;
  };
  function score() {
    const l = log().slice(0, 50);
    if (!l.length) return null;
    const f = l.reduce((t, x) => t + x.n, 0),
      ch = l.reduce((t, x) => t + x.changed.length, 0);
    return {
      n: l.length,
      fields: f,
      kept: f - ch,
      t:
        'Reader check: you kept ' +
        (f - ch) +
        ' of ' +
        f +
        ' fields it filled on the last ' +
        l.length +
        ' receipt' +
        (l.length === 1 ? '' : 's') +
        '.',
    };
  }

  // ---------- the panel under a form ----------
  // f: {form, date, payee, amt, cat, note (inputs/selects), meal (select, optional), list: () => expenses to check for doubles,
  //     rate: optional number}. Returns {box, read(image), extras(x), record(x)}.
  function attach(f) {
    const box = h('div', { class: 'grid rr', 'aria-live': 'polite' });
    const typed = new Set();
    let got = null,
      filled = {},
      photo = null;
    const fields = { date: f.date, payee: f.payee, amt: f.amt, cat: f.cat };
    Object.entries(fields).forEach(
      ([k, el]) =>
        el &&
        el.addEventListener('input', e => {
          if (e.isTrusted !== false && !el.dataset.rrSet) typed.add(k);
          delete el.dataset.rrSet;
          if (filled[k] != null) el.classList.toggle('rrfill', String(el.value) === String(filled[k]));
          draw();
        }),
    );
    if (f.note) f.note.addEventListener('input', () => draw());
    if (f.meal) f.meal.addEventListener('input', () => draw());
    const set = (k, v) => {
      const el = fields[k];
      if (!el || v == null || v === '' || typed.has(k)) return;
      el.dataset.rrSet = '1';
      el.value = v;
      filled[k] = el.value;
      el.classList.add('rrfill');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const cur = () => ({
      payee: (f.payee.value || '').trim(),
      date: f.date.value,
      amt: +f.amt.value || 0,
      cat: f.cat.value,
      note: f.note ? f.note.value : '',
      meal: f.meal ? f.meal.value : '',
      who: f.form.who ? f.form.who.value : '',
      why: f.form.why ? f.form.why.value : '',
      tax: got ? got.tax : null,
      items: got ? got.items : null,
    });
    function draw() {
      const x = cur(),
        kids = [];
      if (got) {
        const q = got.quotes || {},
          from = s => (s ? h('span', { class: 'small muted' }, ' · printed "' + s + '"') : null);
        kids.push(
          h('h3', null, '🧾 Read from the receipt: check it, then save'),
          h(
            'p',
            { class: 'small' },
            got.sure === 'high'
              ? 'Clearly printed. Still give it a look: the reader can be wrong.'
              : got.sure === 'medium'
                ? 'Part of it was hard to read. Check the marked fields against the paper.'
                : 'Most of it was hard to read. Check every field, or take the photo again.',
          ),
          h(
            'ul',
            { class: 'small rrlist' },
            h('li', null, h('b', null, 'Paid to: '), got.payee || '—', from(q.payee)),
            h('li', null, h('b', null, 'Date: '), got.date ? A.fmtDate(got.date) : '—', from(q.date)),
            h(
              'li',
              null,
              h('b', null, 'Total: '),
              got.total != null ? usd(got.total) : '—',
              from(q.total),
              got.pay ? ' · paid by ' + PAY[got.pay].toLowerCase() : '',
            ),
            got.cat
              ? h(
                  'li',
                  null,
                  h('b', null, 'Category: '),
                  got.cat,
                  got.catWhy ? h('span', { class: 'small muted' }, ' · ' + got.catWhy) : null,
                )
              : null,
          ),
        );
        const sum = check(got);
        if (sum && sum.ok)
          kids.push(h('p', { class: 'small' }, h('span', { class: 'chip calm' }, 'Adds up'), ' ' + sum.t));
        got.problems.forEach(p =>
          kids.push(h('p', { class: 'small' }, h('span', { class: 'chip amber' }, 'Check'), ' ' + p.t)),
        );
        if (got.note) kids.push(h('p', { class: 'small muted' }, '📷 ' + got.note));
        if (got.items.length)
          kids.push(
            h(
              'details',
              { class: 'small' },
              h(
                'summary',
                null,
                got.items.length + ' item line' + (got.items.length === 1 ? '' : 's') + ' (saved with the expense)',
              ),
              h(
                'ul',
                null,
                got.items.map(i => h('li', null, i.d + (i.amt != null ? ' · ' + usd(i.amt) : ''))),
              ),
            ),
          );
        if (got.cat === 'Meals (business)')
          kids.push(
            h(
              'p',
              { class: 'small' },
              h('span', { class: 'chip amber' }, 'Meal'),
              ' Pick who the food was for above: it decides how much counts.',
            ),
          );
      }
      const d = dupOf(x, f.list ? f.list() : []);
      if (d)
        kids.push(
          h(
            'p',
            { class: 'small' },
            h('span', { class: 'chip red' }, 'Already logged?'),
            ' ' +
              usd(d.amt) +
              ' to ' +
              (d.payee || d.cat) +
              ' on ' +
              A.fmtDate(d.date) +
              " is already in Expenses. Don't save it twice.",
          ),
        );
      const e = effect(x, A.books && A.books.RULES, f.rate, A.MEALS);
      if (e)
        kids.push(
          h(
            'div',
            { class: 'rreff' },
            h('h3', null, 'What this does to your books'),
            h('p', null, h('b', null, e.head), e.ded ? ': ' + usd(e.ded) + ' on Schedule C line ' + e.line + '.' : '.'),
            e.saves
              ? h(
                  'p',
                  null,
                  'Saves about ',
                  h('b', null, usd(e.saves)),
                  ' in tax, so it really costs about ',
                  h('b', null, usd(e.net)),
                  ' (rough, at ' +
                    Math.round(e.rate * 100) +
                    '%' +
                    (f.rate == null ? '; set your own rate on Tax year' : '') +
                    ').',
                )
              : null,
            e.note ? h('p', { class: 'small muted' }, e.note) : null,
            e.taxNote ? h('p', { class: 'small' }, e.taxNote) : null,
          ),
        );
      if (got || photo || x.amt) {
        const pr = proof(
          Object.assign({}, x, { items: got ? got.items : null }),
          !!photo || (f.hasPhoto && f.hasPhoto()),
        );
        kids.push(
          h(
            'div',
            null,
            h('h3', null, "Proof you're keeping"),
            h(
              'ul',
              { class: 'small rrproof' },
              pr.map(([t, okk]) => h('li', null, (okk ? '✓ ' : '○ ') + t)),
            ),
            h(
              'p',
              { class: 'small muted' },
              'What the IRS asks a receipt to show. ',
              h(
                'a',
                {
                  href: 'https://www.irs.gov/businesses/small-businesses-self-employed/what-kind-of-records-should-i-keep',
                  target: '_blank',
                  rel: 'noopener',
                },
                'IRS: what records to keep',
              ),
            ),
          ),
        );
      }
      const sc = score();
      if (got && sc) kids.push(h('p', { class: 'small muted' }, sc.t));
      box.replaceChildren(...kids);
    }
    async function readIt(image) {
      photo = image;
      if (!image) {
        draw();
        return;
      }
      // No AI (fact ai.help, Dec 18 2026): the photo is kept as proof; the person types the fields.
      if (!A.demo && A.ai && !A.ai.ready()) {
        box.replaceChildren(
          h('p', { class: 'small muted' }, 'Photo kept as proof. ' + A.ai.offLine('Reading the receipt')),
        );
        return;
      }
      if (!A.demo && off()) {
        box.replaceChildren(
          h('p', { class: 'small muted' }, "Photo kept as proof. Reading receipts isn't switched on yet: type it in."),
        );
        return;
      }
      box.replaceChildren(
        h(
          'p',
          { class: 'small' },
          h('span', { class: 'chip' }, 'Reading…'),
          ' Reading the receipt. You can keep typing; anything you type stays.',
        ),
      );
      try {
        got = clean(await read(image), A.D.EXP_CATS, A.isoDay(new Date()));
        filled = {};
        set('payee', got.payee);
        set('date', got.date);
        set('amt', got.total != null ? got.total.toFixed(2) : null);
        set('cat', got.cat);
        if (got.items.length && f.note && !f.note.value) {
          f.note.value = got.items
            .slice(0, 3)
            .map(i => i.d)
            .join(', ')
            .slice(0, 118);
        }
        toast('Filled from the receipt. Check it, then save.');
        setOff(false);
      } catch (e) {
        got = null;
        if (/not-configured|no-key/.test(e.code || '') || /isn't switched on/.test(e.message || '')) setOff(true);
        box.replaceChildren(
          h(
            'p',
            { class: 'small' },
            h('span', { class: 'chip amber' }, "Couldn't read it"),
            ' ' + (e.message || String(e)) + ' The photo is still kept with the expense.',
          ),
        );
        return;
      }
      draw();
    }
    // extra fields that go on the saved expense, and the reader-check log
    const extras = x => {
      if (!got) return x;
      if (got.tax != null) x.tax = got.tax;
      if (got.tip) x.tip = got.tip;
      if (got.subtotal != null) x.subtotal = got.subtotal;
      if (got.pay) x.paidBy = got.pay;
      if (got.items.length) x.items = got.items.slice(0, 40);
      x.read = { at: new Date().toISOString(), sure: got.sure };
      return x;
    };
    const record = x => {
      if (!got) return;
      const want = { payee: got.payee, date: got.date, amt: got.total != null ? r2(got.total) : null, cat: got.cat };
      const keys = Object.keys(want).filter(k => want[k] != null && want[k] !== ''),
        changed = keys.filter(k =>
          k === 'amt' ? Math.abs(r2(x.amt) - want.amt) > 0.005 : String(x[k] || '') !== String(want[k]),
        );
      x.read && (x.read.changed = changed);
      log().unshift({ at: new Date().toISOString(), n: keys.length, changed });
      S().receiptReads = log().slice(0, 100);
    };
    draw();
    return { box, read: readIt, extras, record, draw };
  }
  A.receiptReader = { attach, read, score, off, offCheck };
})();
