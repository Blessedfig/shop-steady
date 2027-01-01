// Owed to us (#/owed), pass 15 (p34: a school's 60 copies, tax-exempt, purchase order, net 30). Money customers owe the
// store: schools, libraries, book fairs and others who pay later. Bills and accounts is what the store owes; this is the
// other way round.
//   #/owed            the list: late (amber), due, paid (folded), with Invoice, Mark paid (date and how) and Undo
//   #/owed/new[.who]  add one: who, what for, amount, PO number, date sent, net 15/30/60 or a date, note,
//                     "Rung on the register already?" and a tax-exempt form (kind, number, copy kept)
//   #/owed/inv.<id>   a printable, copyable invoice from the store facts (name, address, phone)
//   #/owed/certs      "Tax-exempt forms on file", one row per customer, with the keep-until date
// Data: the private 'cashflow' area (store manager and owner only; the server never sends it to other logins):
// cashflow[site].owed = [{id, no, who, what, amt, po, sent, terms, due, note, rung, ex:{type, num, kept}, at, by,
// paid:{on, how, by, at}}], cashflow[site].owedHow (how to pay, printed on every invoice).
// Money: a paid one that was NOT rung on the register counts in Sales in on the day it was paid (A.owedPaidIn);
// one rung on the register is already in the register's sales and never counts twice.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay, addDays, uid, money } = A;
  const S = () => A.state();
  const isMgr = () => ['manager', 'owner'].includes(S().tier);
  const today = () => isoDay(new Date());
  const C = () => {
    const s = S();
    s.cashflow = s.cashflow || {};
    const c = (s.cashflow[s.site] = s.cashflow[s.site] || {});
    c.owed = c.owed || [];
    return c;
  };
  const all = site => (((S().cashflow || {})[site || S().site] || {}).owed || []).filter(x => x && x.id);
  const days = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  const shopReg = () => !A.usesShopify || A.usesShopify();
  // kinds (k05): a cleaning or lawn business has customers, not schools, and no register
  const away = (shop, out) => (A.noCounter && A.noCounter() ? out : shop);
  // kinds2 (k05, k06): who pays later here
  const whoPays = () => (isBook() ? 'Schools, libraries and others' : away('Groups, schools and others', 'Customers'));
  const isBook = () => !A.words || A.words().isBook !== false;
  const fact = k => {
    try {
      return (A.facts && A.facts.get(k)) || '';
    } catch (e) {
      return '';
    }
  };
  const inWI = () => !fact('business.state') || /^wi/i.test(fact('business.state'));
  const TERMS = { 15: 'Net 15', 30: 'Net 30', 60: 'Net 60', date: 'On a date' };
  const HOW = { check: 'Check', card: 'Card', ach: 'Bank transfer (ACH)', cash: 'Cash', other: 'Other' };
  const EX = () => ({
    s211: inWI() ? 'Wisconsin S-211 exemption certificate' : "Your state's exemption form",
    school: 'Public school or government (purchase order or exempt number)',
    other: 'Other',
  });
  const KEEP = 'Keep a copy of the form at least 4 years after the last sale it covers.';
  const stateOf = x =>
    x.paid ? 'paid' : x.due && x.due < today() ? 'late' : x.due && days(today(), x.due) <= 7 ? 'soon' : 'open';
  const dueSay = x => {
    if (x.paid) return 'Paid ' + A.fmtDate(x.paid.on) + (x.paid.how ? ' · ' + (HOW[x.paid.how] || x.paid.how) : '');
    if (!x.due) return 'No due date';
    const n = days(today(), x.due);
    return n < 0
      ? 'Due ' + A.fmtDate(x.due) + ': ' + -n + (n === -1 ? ' day' : ' days') + ' late'
      : 'Due ' + A.fmtDate(x.due) + (n === 0 ? ' (today)' : ' (in ' + n + (n === 1 ? ' day)' : ' days)'));
  };
  const late = () => (isMgr() ? all().filter(x => stateOf(x) === 'late') : []);

  const remind = x => {
    const st = (A.site() || {}).name || '',
      first = String(x.who).trim(),
      n = x.due ? days(today(), x.due) : 0;
    return (
      'Hi ' + first + ', this is ' + ((A.me && A.me()) || 'us').replace(' (sample)', '') + (st ? ' from ' + st : '') + '. A quick reminder: ' + money(x.amt) +
      (x.what ? ' for ' + x.what : '') +
      (!x.due ? ' is still open.' : n < 0 ? ' was due ' + A.fmtDate(x.due) + '.' : ' is due ' + A.fmtDate(x.due) + '.') +
      ' If you already sent it, thank you, and please ignore this. Any questions, just ask.'
    );
  };

  // ---------- the list ----------
  function row(x, redraw) {
    const st = stateOf(x),
      pay = h('div', { class: 'owedpay', hidden: true });
    const payForm = () => {
      const on = h('input', { type: 'date', value: today(), 'aria-label': 'Day paid' }),
        how = h(
          'select',
          { 'aria-label': 'How they paid' },
          Object.entries(HOW).map(([k, t]) => h('option', { value: k }, t)),
        );
      pay.replaceChildren(
        h('label', { class: 'f' }, 'Day paid', on),
        h('label', { class: 'f' }, 'How they paid', how),
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              if (!on.value) return toast('Type the day it was paid.');
              x.paid = { on: on.value, how: how.value, by: A.me ? A.me() : '', at: new Date().toISOString() };
              A.save();
              redraw();
              A.undoToast(
                'Marked paid: ' + x.who + ', ' + money(x.amt) + '.',
                () => {
                  delete x.paid;
                  A.save();
                  redraw();
                },
                12000,
                'Undo',
                { strict: true, item: 'owed-' + x.id },
              );
            },
          },
          'Save: paid',
        ),
      );
      pay.hidden = false;
      on.focus();
    };
    return h(
      'li',
      { class: 'owedrow ' + st, 'data-id': x.id },
      h('p', null, h('b', null, x.who), x.what ? ' · ' + x.what : '', ' · ', h('b', null, money(x.amt))),
      h(
        'p',
        { class: 'small' + (st === 'late' ? ' owedlate' : '') },
        (st === 'late' ? '! ' : '') + dueSay(x),
        x.po ? ' · PO ' + x.po : '',
        x.ex ? ' · Tax-exempt' + (x.ex.kept ? '' : ' (no copy of the form yet)') : '',
        x.rung === false ? away(' · Not rung on the register', " · Not in Today's sales") : '',
      ),
      x.note ? h('p', { class: 'small muted' }, x.note) : null,
      h(
        'div',
        { class: 'row' },
        h('a', { class: 'btn ghost sm', href: '#/owed/inv.' + x.id }, 'Invoice'),
        x.paid ? null : h('button', { class: 'btn sm', type: 'button', onclick: payForm }, 'Mark paid'),
        // kinds2 (k06): who is late showed, with nothing to send them
        x.paid
          ? null
          : h('button', { class: 'btn ghost sm owedremind', type: 'button', onclick: e => A.copy(remind(x), e.target) }, 'Copy a friendly reminder'),
        h('a', { class: 'linkbtn small', href: '#/owed/edit.' + x.id }, 'Change'),
      ),
      pay,
    );
  }
  function listView(v) {
    const L = all(),
      redraw = () => A.route(),
      by = k =>
        L.filter(x => stateOf(x) === k).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
    const lt = by('late'),
      open = by('soon').concat(by('open')),
      paid = by('paid').sort((a, b) => b.paid.on.localeCompare(a.paid.on)),
      sum = l => l.reduce((a, x) => a + (+x.amt || 0), 0);
    v.append(
      h(
        'div',
        { class: 'card cfhead ' + (lt.length ? 'thin' : 'ok') },
        h(
          'p',
          { class: 'cfbig' },
          !L.length
            ? away('Nobody owes the store money here yet.', 'Nobody owes you money here yet.')
            : lt.length
              ? '! ' + lt.length + ' late: ' + money(sum(lt))
              : open.length
                ? 'Still owed: ' + money(sum(open))
                : '✓ Everything is paid.',
        ),
        lt.length && open.length ? h('p', null, 'Not due yet: ' + money(sum(open))) : null,
        h('a', { class: 'btn', href: '#/owed/new' }, '+ Add what someone owes'),
      ),
    );
    if (lt.length)
      v.append(
        h(
          'div',
          { class: 'card warn' },
          h('h2', null, 'Late'),
          h(
            'ul',
            { class: 'owedlist' },
            lt.map(x => row(x, redraw)),
          ),
        ),
      );
    if (open.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Not paid yet'),
          h(
            'ul',
            { class: 'owedlist' },
            open.map(x => row(x, redraw)),
          ),
        ),
      );
    if (paid.length)
      v.append(
        h(
          'details',
          { class: 'card', 'data-keepopen': 'owedpaid' },
          h('summary', null, 'Paid (' + paid.length + ')'),
          h(
            'ul',
            { class: 'owedlist' },
            paid.slice(0, 30).map(x => row(x, redraw)),
          ),
        ),
      );
    const certs = certList();
    v.append(
      h(
        'p',
        { class: 'small' },
        h('a', { href: '#/owed/certs' }, 'Tax-exempt forms on file (' + certs.length + ') ›'),
        ' · ',
        h('a', { href: '#/bills' }, 'What the store owes: Bills and accounts ›'),
      ),
      away(true, false)
        ? h(
        'details',
        { class: 'small' },
        h('summary', null, shopReg() ? 'On the register (Shopify)' : 'On the register'),
        h(
          'ol',
          null,
          shopReg()
            ? h(
            'li',
            null,
            'Tax-exempt customer: set it once in Shopify (steps on ',
            h('a', { href: '#/away/taxexempt' }, 'Tax-exempt customer'),
            ').',
          ) : null,
          h('li', null, 'Ring the sale with the customer added, so the ' + (isBook() ? 'books' : 'items') + ' leave stock and the sale is counted.'),
          h(
            'li',
            null,
            'They pay later? Add it here with "Rung on the register already?" Yes, so the app never counts it twice.',
          ),
        ),
      ) : '',
    );
  }

  // ---------- add or change ----------
  function form(v, x) {
    const c = C(),
      isNew = !x,
      o = x || {};
    const who = h('input', {
        type: 'text',
        value: o.who || (isNew ? A.param().split('.').slice(1).join('.') : ''),
        autocomplete: 'off',
      }),
      what = h('input', { type: 'text', value: o.what || '', placeholder: isBook() ? 'For example: 60 copies of a class novel' : away('For example: an order for their event', 'For example: 2 cleanings in June') }),
      amt = h('input', { type: 'text', inputmode: 'decimal', value: o.amt != null ? String(o.amt) : '' }),
      po = h('input', { type: 'text', value: o.po || '', autocomplete: 'off' }),
      sent = h('input', { type: 'date', value: o.sent || today() }),
      terms = h(
        'select',
        null,
        Object.entries(TERMS).map(([k, t]) => h('option', { value: k, selected: String(o.terms || '30') === k }, t)),
      ),
      due = h('input', { type: 'date', value: o.terms === 'date' ? o.due || '' : '' }),
      dueBox = h('label', { class: 'f', hidden: (o.terms || '30') !== 'date' }, 'Due on', due),
      dueSayP = h('p', { class: 'small muted owedduesay' }),
      note = h('textarea', { rows: 2 }, o.note || '');
    const rungDef = o.rung != null ? o.rung : shopReg(),
      rung = [true, false].map(b =>
        h('input', { type: 'radio', name: 'owedrung', value: b ? 'yes' : 'no', checked: rungDef === b }),
      );
    const ex = o.ex || {},
      exOn = h('input', { type: 'checkbox', checked: !!o.ex }),
      exType = h(
        'select',
        { 'aria-label': 'Kind of form' },
        Object.entries(EX()).map(([k, t]) => h('option', { value: k, selected: ex.type === k }, t)),
      ),
      exNum = h('input', { type: 'text', value: ex.num || '', autocomplete: 'off' }),
      exKept = h('input', { type: 'checkbox', checked: !!ex.kept }),
      exBox = h(
        'div',
        { class: 'owedex', hidden: !o.ex },
        h('label', { class: 'f' }, 'Kind of form', exType),
        h('label', { class: 'f' }, 'Number on the form (CES or exempt number)', exNum),
        h('label', null, exKept, ' A copy of the signed form is kept (paper or photo)'),
        h('p', { class: 'small muted' }, KEEP),
      );
    const dueOf = () => (terms.value === 'date' ? due.value : sent.value ? addDays(sent.value, +terms.value) : '');
    const sayDue = () => {
      dueBox.hidden = terms.value !== 'date';
      const d = dueOf();
      dueSayP.textContent = d ? 'Due ' + A.fmtDate(d) + '.' : '';
    };
    terms.addEventListener('change', sayDue);
    sent.addEventListener('change', sayDue);
    due.addEventListener('change', sayDue);
    exOn.addEventListener('change', () => (exBox.hidden = !exOn.checked));
    sayDue();
    const save = () => {
      const a = A.amt ? A.amt(amt.value) : +amt.value;
      if (!who.value.trim()) return toast('Type who owes it first.');
      if (!(a > 0)) return toast('Type the amount they owe.');
      const d = dueOf();
      if (!d) return toast('Pick the day it is due.');
      const y = x || {
        id: uid(),
        no: (c.owedNo = (+c.owedNo || 1000) + 1),
        at: new Date().toISOString(),
        by: A.me ? A.me() : '',
      };
      Object.assign(y, {
        who: who.value.trim(),
        what: what.value.trim(),
        amt: Math.round(a * 100) / 100,
        po: po.value.trim(),
        sent: sent.value || today(),
        terms: terms.value,
        due: d,
        note: note.value.trim(),
        rung: rung[0].checked ? true : rung[1].checked ? false : null,
        ex: exOn.checked ? { type: exType.value, num: exNum.value.trim(), kept: exKept.checked } : null,
      });
      if (isNew) c.owed.push(y);
      A.save();
      location.hash = '#/owed';
      toast((isNew ? 'Added: ' : 'Saved: ') + y.who + ', ' + money(y.amt) + ', due ' + A.fmtDate(d) + '.');
    };
    v.append(
      h(
        'div',
        { class: 'card owedform' },
        h('h2', null, isNew ? 'Add what someone owes' : 'Change: ' + o.who),
        h('label', { class: 'f' }, isBook() ? 'Who owes it (school, library, group)' : away('Who owes it (customer, school, group)', 'Customer who owes it'), who),
        h('label', { class: 'f' }, 'What for', what),
        h('label', { class: 'f' }, 'Amount ($)', amt),
        h('label', { class: 'f' }, away('Their purchase order (PO) number', 'Their PO number (only if they gave one)'), po),
        h('label', { class: 'f' }, 'Invoice date (the day you send it)', sent),
        h('label', { class: 'f' }, 'They pay in', terms),
        dueBox,
        dueSayP,
        h(
          'fieldset',
          { class: 'f' },
          h('legend', null, away('Rung on the register already?', "Typed on Today's sales already?")),
          h('label', null, rung[0], ' Yes'),
          ' ',
          h('label', null, rung[1], ' No'),
          h(
            'p',
            { class: 'small muted' },
            away('Yes: the register counts the sale.', 'Yes: it is counted there.') + ' No: Money counts it on the day it is paid.',
          ),
        ),
        h('label', null, exOn, ' Tax-exempt (they gave an exemption form)'),
        exBox,
        h('label', { class: 'f' }, 'Note (optional)', note),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: save }, isNew ? 'Add it' : 'Save'),
          h('a', { class: 'btn ghost', href: '#/owed' }, 'Back'),
        ),
        x
          ? h(
              'p',
              { class: 'small' },
              h(
                'button',
                {
                  class: 'linkbtn',
                  type: 'button',
                  onclick: () => {
                    const i = c.owed.indexOf(x);
                    if (i < 0) return;
                    c.owed.splice(i, 1);
                    A.save();
                    location.hash = '#/owed';
                    A.undoToast('Removed: ' + x.who + ', ' + money(x.amt) + '.', () => {
                      C().owed.splice(Math.min(i, C().owed.length), 0, x);
                      A.save();
                      A.route();
                    });
                  },
                },
                'Remove (typed by mistake)',
              ),
            )
          : null,
      ),
    );
    if (isNew) setTimeout(() => (who.value ? what : who).focus(), 0);
  }

  // ---------- the invoice ----------
  function storeLines() {
    const city = [fact('business.city'), [fact('business.state'), fact('business.zip')].filter(Boolean).join(' ')]
      .filter(Boolean)
      .join(', ');
    return [A.site().name, fact('business.street'), city, fact('business.phone'), fact('business.website')].filter(
      Boolean,
    );
  }
  function invText(x) {
    const c = C();
    return [
      ...storeLines(),
      '',
      'INVOICE ' + (x.no || ''),
      'Date: ' + A.fmtDate(x.sent),
      'Bill to: ' + x.who,
      x.po ? 'Purchase order: ' + x.po : '',
      '',
      (x.what || (isBook() ? 'Books' : away('Your order', 'Services'))) + ': ' + money(x.amt),
      x.ex
        ? 'Tax-exempt: ' +
          (x.ex.kept ? 'certificate on file' : 'exemption form') +
          (x.ex.num ? ' (' + x.ex.num + ')' : '')
        : '',
      'Total due: ' + money(x.amt),
      'Due: ' + A.fmtDate(x.due) + (TERMS[x.terms] && x.terms !== 'date' ? ' (' + TERMS[x.terms] + ')' : ''),
      c.owedHow ? 'How to pay: ' + c.owedHow : '',
    ]
      .filter((l, i, a) => l || (a[i - 1] && a[i + 1]))
      .join('\n');
  }
  function invView(v, x) {
    const c = C(),
      how = h('textarea', { rows: 2, 'aria-label': 'How to pay' }, c.owedHow || ''),
      pre = h('pre', { class: 'owedinv' }, invText(x));
    v.append(
      h('div', { class: 'card' }, pre),
      h(
        'div',
        { class: 'card noprint' },
        h('label', { class: 'f' }, 'How to pay (printed on every invoice)', how),
        h(
          'p',
          { class: 'small muted' },
          'For example: Check to the store name, mailed or dropped off. No bank numbers here.',
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                c.owedHow = how.value.trim();
                A.save();
                pre.textContent = invText(x);
                toast('Saved ✓ How to pay is on the invoice.');
              },
            },
            'Save how to pay',
          ),
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: () => window.print() }, '🖨️ Print'),
          h(
            'button',
            { class: 'btn ghost', type: 'button', onclick: e => A.copy(invText(x), e.target) },
            'Copy as text',
          ),
          h('a', { class: 'btn ghost', href: '#/owed' }, 'Back'),
        ),
        storeLines().length < 3
          ? h(
              'p',
              { class: 'small muted' },
              'No store address yet: add it on ',
              h('a', { href: '#/facts' }, 'Store facts'),
              '.',
            )
          : null,
      ),
    );
  }

  // ---------- tax-exempt forms on file ----------
  function certList() {
    const m = {};
    all()
      .filter(x => x.ex)
      .forEach(x => {
        const k = String(x.who).trim().toLowerCase(),
          w = m[k];
        if (!w || String(x.sent) > String(w.last)) m[k] = { who: x.who, ex: x.ex, last: x.sent, x };
      });
    return Object.values(m).sort((a, b) => a.who.localeCompare(b.who));
  }
  function certView(v) {
    const L = certList();
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Tax-exempt forms on file'),
        h('p', { class: 'small' }, KEEP, ' No copy yet? Ask the customer for the signed form before the next sale.'),
        !L.length
          ? h('p', { class: 'muted' }, 'None yet. Tick "Tax-exempt" when you add what someone owes.')
          : h(
              'table',
              { class: 'small owedcerts' },
              h(
                'tr',
                null,
                ['Customer', 'Form', 'Number', 'Copy kept', 'Keep until'].map(t => h('th', null, t)),
              ),
              L.map(r =>
                h(
                  'tr',
                  null,
                  h('td', null, r.who),
                  h('td', null, EX()[r.ex.type] || 'Other'),
                  h('td', null, r.ex.num || '—'),
                  h(
                    'td',
                    null,
                    r.ex.kept
                      ? '✓'
                      : h(
                          'button',
                          {
                            class: 'linkbtn',
                            type: 'button',
                            onclick: () => {
                              r.ex.kept = true;
                              A.save();
                              A.route();
                              toast('Marked: copy kept for ' + r.who + '.');
                            },
                          },
                          'Not yet: mark kept',
                        ),
                  ),
                  h('td', null, r.last ? A.fmtDate(addDays(r.last, 365 * 4 + 1)) : '—'),
                ),
              ),
            ),
        h('p', { class: 'small' }, h('a', { href: '#/owed' }, '← Owed to us')),
      ),
    );
  }

  function view(v) {
    v.append(head('Money', 'Owed to us', whoPays() + ' who pay later: who owes, how much, and when.'));
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'Owed to us'));
      return;
    }
    const p = A.param() || '',
      x = all().find(y => y.id === p.split('.').slice(1).join('.'));
    if (/^new/.test(p)) return form(v, null);
    if (/^edit\./.test(p) && x) return form(v, x);
    if (/^inv\./.test(p) && x) return invView(v, x);
    if (p === 'certs') return certView(v);
    listView(v);
  }

  // ---------- for other screens ----------
  A.owedLate = late;
  // Money (daysales.js): paid in [from, to) and not rung on the register, so Sales in counts it once
  A.owedPaidIn = (from, to, site) =>
    Math.round(
      all(site)
        .filter(x => x.paid && x.rung === false && x.paid.on >= from && x.paid.on < to)
        .reduce((a, x) => a + (+x.amt || 0), 0) * 100,
    ) / 100;
  // Customer memory card (custmem.js): what this customer still owes, or one link to add it
  A.owedCustLine = name => {
    if (!isMgr() || !A.viewOn('owed')) return null;
    const k = String(name || '')
        .trim()
        .toLowerCase(),
      mine = all().filter(x => !x.paid && String(x.who).trim().toLowerCase() === k);
    return h(
      'p',
      { class: 'small owedcust' },
      mine.length
        ? h(
            'a',
            { href: '#/owed' },
            away('Owes the store ', 'Owes you ') + money(mine.reduce((a, x) => a + (+x.amt || 0), 0)) + ' (' + dueSay(mine[0]) + ') ›',
          )
        : h(
            'a',
            { href: '#/owed/new.' + encodeURIComponent(String(name || '').trim()) },
            'Paying later (invoice, net 30)? Add it to Owed to us ›',
          ),
    );
  };
  // Need a decision? > Tax-exempt customer (away.js): the Shopify steps and the one button to tell the owner
  const SHOP_CHECKED = 'Jan 1, 2027';
  A.taxExemptBox = () => {
    const mgr = isMgr(),
      owner = S().tier === 'owner',
      label = mgr ? 'Note to the owner' : 'I need the owner';
    return h(
      'div',
      { class: 'taxexbox' },
      !owner && A.viewOn('needowner')
        ? h(
            'p',
            null,
            A.needOwnerDraft
              ? h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () =>
                      A.needOwnerDraft(
                        'Tax-exempt sale: I have their exemption form with the receipt. Please file it.',
                        true,
                      ),
                  },
                  label,
                )
              : h('a', { class: 'btn ghost sm', href: '#/needowner' }, label),
          )
        : null,
      shopReg()
        ? h(
            'details',
            { class: 'small' },
            h('summary', null, 'How to take the tax off in Shopify'),
            h(
              'ol',
              null,
              h('li', null, 'In Shopify admin, open Customers and tap the customer (add them if they are new).'),
              h('li', null, 'Tap the ⋯ menu next to their name, then Manage tax settings.'),
              h('li', null, 'Pick "Don\'t collect tax", then Save.'),
              h(
                'li',
                null,
                'On the register, add that customer to the sale before you take payment. The tax comes off.',
              ),
            ),
            h(
              'p',
              { class: 'muted' },
              'Steps 1 to 3 need a Shopify admin login (the owner, or a manager they allow). Checked ' +
                SHOP_CHECKED +
                ' on Shopify\'s help page "Tax overrides and exemptions".',
            ),
          )
        : null,
      mgr && A.viewOn('owed')
        ? h(
            'p',
            { class: 'small' },
            'They pay later, on a purchase order? ',
            h('a', { href: '#/owed/new' }, 'Add it to Owed to us ›'),
          )
        : null,
    );
  };

  A.register({
    id: 'owed',
    name: 'Owed to us',
    what: 'Schools, libraries and others who pay later: invoices, purchase orders, due dates, Mark paid, and tax-exempt forms on file.',
    tiers: ['manager', 'owner'],
    views: {
      owed: { t: 'Owed to us', ic: '📨', render: view, area: 'money', group: "How it's going", min: 'manager' },
    },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('owed')) t.modules.push('owed');
  });
  if (window.SSAreas)
    SSAreas.needs.push(() => {
      const l = late();
      if (!l.length) return [];
      return [
        {
          t:
            l.length === 1
              ? l[0].who + ' owes ' + money(l[0].amt) + ': ' + dueSay(l[0]).replace(/^.*: /, '')
              : l.length + ' customers are late paying: ' + money(l.reduce((a, x) => a + (+x.amt || 0), 0)),
          href: '#/owed',
          area: 'money',
        },
      ];
    });
  const B = window.SSBasicsData;
  if (B) B.learnAt = Object.assign(B.learnAt || {}, { owed: ['bills'] });
  if (A.addScreenTips)
    A.addScreenTips({
      owed: 'Add who owes, the amount and the due date. Print the invoice, then tap Mark paid when the money comes.',
    });
})();
