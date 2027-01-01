// Reads a file another system gave the owner (Homebase, Square, Shopify, Owner, a spreadsheet) and says what is in it.
// Plain rules, no AI, nothing leaves the device. No screen of its own: app/bringin.js shows the result.
//
// Homebase, Square and Owner don't publish the exact column names of their files (checked Dec 27 2026), and a store can
// pick its own columns, so nothing here depends on one fixed layout: the heading row is searched for, each column's
// meaning is guessed from its words, and the screen lets the owner correct a wrong guess before anything is saved.
(function () {
  'use strict';

  // ---------- rows ----------
  function rowsOf(text) {
    text = String(text || '').replace(/^\ufeff/, '');
    const first = text.slice(0, 4000);
    const count = c => first.split(c).length;
    const sep = count('\t') > count(',') ? '\t' : count(';') > count(',') ? ';' : ',';
    const rows = [];
    let row = [],
      cell = '',
      quoted = false;
    const endRow = () => {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else if (c === '"' && !cell.trim()) {
        quoted = true;
        cell = '';
      } else if (c === sep) {
        row.push(cell.trim());
        cell = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        endRow();
      } else cell += c;
    }
    endRow();
    return rows;
  }

  // ---------- values ----------
  const pad = n => String(n).padStart(2, '0');
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const realDay = (y, m, d) => {
    const x = new Date(Date.UTC(y, m - 1, d));
    return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? y + '-' + pad(m) + '-' + pad(d) : null;
  };
  // A day needs its year: "Dec 1" alone is turned down rather than guessed.
  function dateOf(s) {
    s = String(s || '').trim();
    let m = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return realDay(+m[1], +m[2], +m[3]);
    m = s.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/);
    if (m) return realDay(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);
    m = s.match(/\b([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);
    if (m && MONTHS.includes(m[1].toLowerCase())) return realDay(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
    return null;
  }
  function timeOf(s) {
    s = String(s || '');
    let m = s.match(/\b(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])\.?m?\.?(?![a-z])/i);
    if (m && +m[1] >= 1 && +m[1] <= 12 && +(m[2] || 0) < 60)
      return pad((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0)) + ':' + (m[2] || '00');
    m = s.match(/\b(\d{1,2}):(\d{2})\b/);
    return m && +m[1] < 24 && +m[2] < 60 ? pad(m[1]) + ':' + m[2] : null;
  }
  function numOf(s) {
    s = String(s == null ? '' : s).trim();
    if (!/\d/.test(s)) return null;
    const n = parseFloat(s.replace(/[^\d.]/g, ''));
    return isNaN(n) ? null : /^\(.*\)$/.test(s) || /^[^\d]*-/.test(s) ? -n : n;
  }
  // "7.5", "7:30", "7h 30m" and "7 hrs" are all hours.
  function hoursOf(s) {
    s = String(s || '').trim();
    let m = s.match(/^(\d{1,3}):(\d{2})/);
    if (m) return +m[1] + +m[2] / 60;
    m = s.match(/^(\d{1,3})\s*h\w*\s*(\d{1,2})\s*m/i);
    if (m) return +m[1] + +m[2] / 60;
    return numOf(s);
  }
  function nameOf(s) {
    s = String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
    const m = s.match(/^([^,]+), ([^,]+)$/);
    return (m && !/^(jr|sr|ii|iii|iv)\.?$/i.test(m[2]) ? m[2] + ' ' + m[1] : s).slice(0, 40);
  }

  // ---------- what a column means ----------
  const words = s =>
    String(s || '')
      .toLowerCase()
      .replace(/[_/().:#*-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  // First match wins, so the exact ones come before the loose ones. 'never' columns are dropped, not saved and not shown.
  const COLUMNS = [
    [
      'never',
      // Dec 27 (security, v397): "Direct deposit", "Medical notes" and "W-4 allowances" too.
      // Dec 27 (security, v396): "SS#", "Soc. Sec. No.", "Acct #", "TIN", "Password" and "Driver License" got through.
      /\bssn?\b|soc(ial)? sec|tax ?id|taxpayer|\btin\b|\bein\b|birth|\bdob\b|bank|routing|\bacct\b|^account$|account (no|num|number)|card number|\bcvv\b|\bpin\b|pass ?(code|word)|passwd|passport|licen[cs]e|\bdl\b|gender|\brace\b|pan suffix|direct deposit|medical|health|w-?4|allowances|withholding allow/,
    ],
    ['skip', /subscription|subscribed|following|accepts|marketing|^street|^address( |$)|time zone|timezone|payroll id/],
    ['first', /^(first|first name|given name|employee first name|team member first name|customer first name)$/],
    ['last', /^(last|last name|surname|family name|employee last name|team member last name|customer last name)$/],
    ['email', /e ?mail/],
    ['phone', /phone|mobile|\bcell\b/],
    [
      'clockIn',
      /^(clock|clocked|punch|time|shift)? ?(in|start)( time| at)?$|^(clock|shift) ?in\b(?!.*date)|^start(ed)?( time| at)?$/,
    ],
    [
      'clockOut',
      /^(clock|clocked|punch|time|shift)? ?(out|end)( time| at)?$|^(clock|shift) ?out\b(?!.*date)|^(end|stop|finish)(ed)?( time| at)?$/,
    ],
    ['timeCard', /^time ?card$|^shift$|^scheduled? (shift|time)$/],
    ['outDate', /(out|end) date/],
    ['actual', /^actual hours$|^(hours worked|worked hours|total worked|net hours|hours)$/],
    ['regular', /^(regular|reg) (hours|hrs)$/],
    ['overtime', /^(ot|overtime|over time|est overtime|daily overtime|weekly overtime) ?(hours|hrs)?$/],
    ['doubleTime', /^(double ot|double ?overtime|doubletime|double time) ?(hours|hrs)?$/],
    ['paidHours', /^total (paid )?(hours|hrs)$|^paid hours$/],
    ['unpaidBreak', /^unpaid breaks?( hours)?$/],
    ['rate', /wage rate|hourly (rate|wage)|pay rate|^(wage|rate|hourly)$/],
    ['wages', /^(est |estimated |total )?(wages|gross pay)$/],
    ['role', /^(role|roles|job|job title|title of job|position|department)$/],
    ['token', /^(token|reference handle|permalink|handle|item id|variant id)$/],
    ['variation', /^(variation name|variation|option value 1|option1 value)$/],
    ['optionValue', /^(option value [23]|option[23] value)$/],
    ['sku', /^(sku|variant sku)$/],
    ['alertOn', /stock alert enabled|^alert enabled/],
    ['alertAt', /stock alert|low stock|reorder (point|level|at)|^min(imum)?( stock| quantity| qty)?$|^par( level)?$/],
    ['barcode', /barcode|gtin|\bupc\b|\bisbn\b|\bean\b/],
    ['cost', /unit cost|cost per item|^cost$/],
    ['price', /^(price|variant price|retail price|sale price)$/],
    ['quantity', /current quantity|inventory qty|on hand|in stock|^(quantity|qty|stock)$/],
    ['vendor', /vendor|supplier/],
    ['category', /^(category|categories|reporting category|type|product type|product category)$/],
    ['taxed', /^(taxable|variant taxable)$/],
    ['author', /^(authors?|book author|written by)$/],
    ['description', /^(item )?description$/],
    ['orderId', /^(transaction id|order id)$/],
    ['status', /^(financial status)$/],
    ['netSales', /^net sales$/],
    ['grossSales', /^gross sales$/],
    ['total', /^(total collected|total sales|net total|total|amount)$/],
    ['tax', /^(sales tax|tax|taxes|tax collected)$/],
    ['tip', /^(tip|tips|gratuity)$/],
    ['cash', /^cash$/],
    ['card', /^card$/],
    ['refunded', /^(refunded amount|refunds|returns)$/],
    ['groups', /^(groups?|tags?|segments?)$/],
    ['points', /points (remaining|balance)/],
    ['hire', /hire date|start date|date hired/],
    ['date', /^(date|day|clock in date|start date|shift date|business date|sales date|created at|in date|work date)$/],
    ['item', /^(item|item name|product|product name|product title)$/],
    ['title', /^title$/],
    [
      'name',
      /^(name|full name|employee|employee name|team member|team member name|staff|staff name|customer|customer name|guest|guest name|who)$/,
    ],
    // Last, so a heading with a closer meaning keeps it. "what they like", "Favorite authors", "Customer notes".
    ['notes', /\b(memo|notes?|comments?|remarks?|likes?|interests?|preferences?|favou?rites?|genres?|reads)\b/],
  ];
  const PLAIN = {
    skip: 'Leave out',
    name: 'Name',
    first: 'First name',
    last: 'Last name',
    email: 'Email',
    phone: 'Phone',
    role: 'Job',
    rate: 'Pay per hour',
    date: 'Day',
    clockIn: 'Start time',
    clockOut: 'End time',
    outDate: 'End day',
    timeCard: 'Start and end together',
    actual: 'Hours worked',
    regular: 'Regular hours',
    overtime: 'Overtime hours',
    doubleTime: 'Double-time hours',
    paidHours: 'Paid hours',
    wages: 'Pay for those hours',
    unpaidBreak: 'Unpaid break',
    item: 'Item name',
    variation: 'Size or kind',
    optionValue: 'Second size or kind',
    sku: 'SKU',
    barcode: 'Barcode',
    price: 'Price',
    cost: 'What it costs you',
    quantity: 'How many you have',
    alertAt: 'Reorder when this few are left',
    vendor: 'Vendor',
    category: 'Category',
    taxed: 'Taxed or not',
    author: 'Author',
    description: 'Description',
    netSales: 'Net sales',
    grossSales: 'Gross sales',
    total: 'Total',
    tax: 'Sales tax',
    tip: 'Tips',
    cash: 'Cash',
    card: 'Card',
    refunded: 'Refunded',
    groups: 'Group',
    notes: 'Note',
    points: 'Points',
  };
  function meaning(heading) {
    const w = words(heading);
    if (!w) return 'skip';
    if (/^\s*tax\s*[-\u2013]\s*\S/i.test(heading)) return 'taxed'; // Square: "Tax - Sales Tax (5.5%)", Y or N for each item
    const m = COLUMNS.find(([, re]) => re.test(w));
    return m ? m[0] : 'skip';
  }

  // Some reports open with the store name and the dates. The heading row is the one with the most known words.
  function headingRow(rows) {
    let best = -1,
      score = 1;
    rows.slice(0, 20).forEach((r, i) => {
      const n = r.filter(x => !/\d{2}/.test(x) && !['skip', 'never'].includes(meaning(x))).length;
      if (n > score) {
        score = n;
        best = i;
      }
    });
    // No heading it knows: take the first row of two or more cells, and let the owner say what is what.
    return best >= 0 ? best : rows.findIndex(r => r.filter(Boolean).length > 1);
  }

  const KINDS = {
    team: 'Your team',
    hours: 'Hours already worked',
    shifts: 'Coming shifts',
    items: 'What you sell',
    customers: 'Customers',
    sales: 'Past sales',
  };
  function kindOf(cols, body, file, today) {
    const has = (...k) => k.some(x => cols.includes(x)),
      f = words(file);
    if (has('orderId', 'status', 'netSales', 'grossSales') && !has('role', 'rate')) return 'sales';
    if (has('quantity', 'price', 'sku', 'barcode') && has('item', 'title', 'token', 'name') && !has('email'))
      return 'items';
    if (
      has('name', 'first') &&
      (has('timeCard') || (has('date', 'clockIn') && has('clockOut', 'actual', 'regular', 'paidHours')))
    ) {
      const di = cols.indexOf('date') >= 0 ? cols.indexOf('date') : cols.indexOf('clockIn'),
        days = body.map(r => dateOf(r[di])).filter(Boolean);
      // Someone's schedule starts today or later; a file with any older day is hours worked.
      return days.length && days.every(d => d >= today) && !has('actual', 'regular', 'paidHours') ? 'shifts' : 'hours';
    }
    if (has('name', 'first')) {
      if (has('role', 'rate', 'hire') || /team|employee|roster|staff/.test(f)) return 'team';
      if (has('email', 'phone', 'points', 'groups') || /customer|guest|client/.test(f)) return 'customers';
    }
    if (has('date') && has('total')) return 'sales';
    return '';
  }

  // {kind, heads, cols, body, dropped: private columns left out} or {err}
  function read(text, file, today) {
    if (/^PK\u0003\u0004|^\u00d0\u00cf/.test(String(text || '').slice(0, 4)))
      return {
        err: 'That is an Excel file. Open it, then choose File, Save as (or Download), CSV, and pick that file here.',
      };
    if (/^%PDF/.test(text || ''))
      return { err: 'That is a PDF. Export the same report as CSV, then pick that file here.' };
    const rows = rowsOf(text),
      at = headingRow(rows);
    if (at < 0 || rows.length < at + 2)
      return {
        err: 'No heading row found. The file needs a row of headings, like Name or Date, with the rows under it.',
      };
    const cols = rows[at].map(meaning),
      priv = cols.map((c, i) => (c === 'never' ? i : -1)).filter(i => i >= 0),
      keep = r => rows[at].map((_, i) => (priv.includes(i) ? '' : r[i] || '')),
      body = rows.slice(at + 1).map(keep);
    // "Title" is a book's name in a product file and a job in a staff file.
    // "Start date" is the day of a shift when there are clock times, and a hire date when there are not.
    if (cols.includes('clockIn') && !cols.includes('date') && cols.includes('hire'))
      cols[cols.indexOf('hire')] = 'date';
    const ti = cols.indexOf('title');
    if (ti >= 0) cols[ti] = cols.includes('first') || cols.includes('name') ? 'role' : 'item';
    return { kind: kindOf(cols, body, file, today), heads: rows[at], cols, body, dropped: priv.map(i => rows[at][i]) };
  }

  // What each kind reads. A column of any other meaning, or a second column of the same one, is left out, and the screen
  // says so. Times, hours and money totals have several columns for one thing; those count as read.
  const CLOCKED =
    'name first last role rate date clockIn clockOut outDate timeCard actual regular overtime doubleTime paidHours unpaidBreak wages';
  const USES = {
    team: 'name first last email role rate',
    hours: CLOCKED,
    shifts: CLOCKED,
    items:
      'item name token variation optionValue sku barcode price cost quantity alertOn alertAt vendor category taxed status author',
    customers: 'name first last email phone groups notes points token',
    sales: 'date orderId status netSales grossSales total tax tip cash card refunded',
  };
  const MANY = { hours: 1, shifts: 1, sales: 1 };
  // The columns (by number) that hold something and will not come in.
  function leftOut(src) {
    const uses = (USES[src.kind] || '').split(' ');
    return src.cols
      .map((c, i) => i)
      .filter(i => {
        const c = src.cols[i];
        if (c === 'never' || !src.body.some(r => r[i])) return false;
        if (src.kind === 'items' && c === 'taxed') return false; // each tax has its own column
        if (src.kind === 'items' && c === 'description' && !src.cols.includes('author') && bookNames(src)) return false;
        if (!uses.includes(c)) return true;
        return !MANY[src.kind] && !(src.kind === 'customers' && c === 'notes') && src.cols.indexOf(c) !== i;
      });
  }

  // ---------- each kind, as plain records ----------
  const picker = cols => {
    const at = {};
    cols.forEach((c, i) => c in at || (at[c] = i));
    return (r, k) => (k in at ? r[at[k]] || '' : '');
  };
  const personOf = (r, get) => nameOf(get(r, 'name') || (get(r, 'first') + ' ' + get(r, 'last')).trim());
  const TOTAL = /^(grand )?totals?\b/i;
  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const keyOf = s =>
    String(s || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

  // A yearly salary ("$45,000/yr") is not an hourly rate: it is left empty for the owner to type.
  const rateOf = s => {
    const n = numOf(s);
    return n != null && n > 0 && n < 200 && !/year|yr|annual|salary/i.test(s) ? n : null;
  };
  function team(src) {
    const get = picker(src.cols),
      out = new Map();
    let noRate = 0;
    src.body.forEach(r => {
      const n = personOf(r, get);
      if (!n || TOTAL.test(n)) return;
      const p = out.get(keyOf(n)) || { n, email: '', role: '', rate: null };
      const em = get(r, 'email').trim().toLowerCase();
      if (!p.email && EMAIL.test(em)) p.email = em;
      if (!p.role) p.role = get(r, 'role').slice(0, 60);
      if (p.rate == null) p.rate = rateOf(get(r, 'rate'));
      if (p.rate == null && numOf(get(r, 'rate'))) noRate++;
      out.set(keyOf(n), p);
    });
    return { people: [...out.values()], noRate };
  }

  const minutes = t => +t.slice(0, 2) * 60 + +t.slice(3);
  // One row per time card. Grouped reports put the name on its own row, or only on a person's first row.
  function cards(src) {
    const get = picker(src.cols),
      out = [];
    let who = '',
      bad = 0;
    src.body.forEach(r => {
      const n = personOf(r, get);
      if (TOTAL.test(n) || r.some(x => TOTAL.test(x))) return;
      if (n) who = n;
      const span = get(r, 'timeCard').split(/\s*(?:-|–|—|\bto\b)\s*(?=\d)/),
        startText = get(r, 'clockIn') || span[0] || '',
        endText = get(r, 'clockOut') || span[1] || '',
        date = dateOf(get(r, 'date')) || dateOf(startText),
        worked = ['actual', 'paidHours'].map(k => hoursOf(get(r, k))),
        parts = ['regular', 'overtime', 'doubleTime'].map(k => hoursOf(get(r, k))),
        start = timeOf(startText),
        end = timeOf(endText);
      if (!date) {
        if (startText || r.filter(Boolean).length > 2) bad++;
        return;
      }
      if (!who) return void bad++;
      let h = worked[0];
      if (h == null && parts.some(x => x != null)) h = parts.reduce((a, x) => a + (x || 0), 0);
      if (h == null) h = worked[1];
      if (h == null && start && end) {
        let m = minutes(end) - minutes(start);
        if (m <= 0) m += 1440;
        h = m / 60 - (hoursOf(get(r, 'unpaidBreak')) || 0);
      }
      if ((h == null || h < 0 || h > 24) && !(start && end)) return void bad++;
      out.push({
        n: who,
        date,
        start,
        end,
        h: h == null ? null : Math.round(h * 100) / 100,
        role: get(r, 'role'),
        rate: rateOf(get(r, 'rate')),
        pay: numOf(get(r, 'wages')) || null,
      });
    });
    return { cards: out, bad };
  }

  // Square has no author column, so bookstores type the author as the description. Taken only when it reads as a name on a
  // book's own line; any other description is left out, and the screen says so.
  const NOT_NAME =
    /\b(print|paperback|hardcover|hardback|edition|book|books|new|used|signed|copy|series|volume|vol|set|large|small|size|color|gift|stock|sale|special|order)\b/i;
  const nameLike = s =>
    s.length <= 60 &&
    !/\d/.test(s) &&
    !NOT_NAME.test(s) &&
    s
      .split(/\s*(?:,|&|\band\b)\s*/)
      .every(n =>
        /^[\p{Lu}][\p{L}.'\u2019-]*( (de|da|du|van|von|der|le|la|el|[\p{Lu}][\p{L}.'\u2019-]*)){1,4}$/u.test(n),
      );
  const isBookCode = c =>
    /^97[89]\d{10}$|^\d{9}[\dX]$/i.test(
      String(c || '')
        .replace(/^'/, '')
        .replace(/[-\s]/g, ''),
    );
  // true when most of the descriptions on books are names
  function bookNames(src) {
    const get = picker(src.cols),
      d = src.body.filter(r => get(r, 'description') && isBookCode(get(r, 'barcode')));
    return d.length > 0 && d.filter(r => nameLike(get(r, 'description'))).length * 2 > d.length;
  }
  const USED = /\b(used|second ?hand|pre ?(owned|loved))\b/i;
  // "Used books", "Used - Good" and "Second-hand" are used. "New and used books" says nothing about this copy.
  const isUsed = (cat, kinds) => [cat, ...kinds].some(x => USED.test(words(x)) && !/\bnew\b/i.test(x));
  function items(src) {
    const get = picker(src.cols),
      taxCols = src.cols.map((c, i) => (c === 'taxed' ? i : -1)).filter(i => i >= 0),
      names = bookNames(src),
      out = [],
      seen = new Set();
    let bad = 0,
      twice = 0,
      last = '';
    src.body.forEach(r => {
      // Shopify's product file names the product on its first row only; the other sizes and extra photos follow it.
      const own = get(r, 'item') || get(r, 'name'),
        handle = get(r, 'token');
      if (own) last = own;
      const extra = [get(r, 'variation'), get(r, 'optionValue')].filter(
          x => x && !/^(regular|default title|default)$/i.test(x),
        ),
        price = numOf(get(r, 'price')),
        name = own || (handle && price != null ? last : '');
      if (!name) return void (get(r, 'price') ? bad++ : 0);
      if (!own && price == null) return;
      const code = get(r, 'barcode').replace(/^'/, '').replace(/[-\s]/g, ''),
        have = numOf(get(r, 'quantity')),
        t = (name + (extra.length ? ' (' + extra.join(', ') + ')' : '')).slice(0, 120),
        sku = get(r, 'sku').replace(/^'/, '').slice(0, 60),
        id = keyOf(code || sku || t);
      if (seen.has(id)) return void twice++;
      seen.add(id);
      const it = {
        t,
        sku,
        code: /^\d{8,14}$|^\d{9}X$/i.test(code) ? code : '',
        have: have == null ? 0 : Math.max(0, Math.round(have)),
        blank: have == null, // no count in the file, which is not a count of 0
        below: have != null && have < 0,
        min: /^(n|no|false)$/i.test(get(r, 'alertOn'))
          ? 0
          : Math.min(999, Math.max(0, Math.round(numOf(get(r, 'alertAt')) || 0))),
        price: price != null && price >= 0 ? price : null,
        cost: numOf(get(r, 'cost')),
        vendor: get(r, 'vendor').slice(0, 80),
        cat: get(r, 'category').slice(0, 80),
        used: isUsed(get(r, 'category'), extra),
      };
      const taxes = taxCols.map(i => r[i]).filter(Boolean),
        by =
          get(r, 'author') ||
          (names && isBookCode(code) && nameLike(get(r, 'description')) ? get(r, 'description') : '');
      if (taxes.length && taxes.every(x => /^(n|no|false)$/i.test(x))) it.tax = false;
      if (by) it.a = by.slice(0, 80);
      out.push(it);
    });
    return { items: out, bad, twice };
  }
  // The sales tax rate a file works on: the percent in an item file's tax heading, or sales tax over sales when nearly
  // every day comes to the same rate (a store with untaxed items has no one rate to read). Null when it can't be told.
  function taxRate(src) {
    if (src.kind === 'items') {
      const r = src.heads.filter((_, i) => src.cols[i] === 'taxed').map(x => /(\d+(?:\.\d+)?)\s*%/.exec(x));
      return r.length === 1 && r[0] ? +r[0][1] : null;
    }
    const days = (src.kind === 'sales' ? sales(src).each : [])
      .filter(x => x.net > 2000 && x.tax > 0)
      .map(x => (x.tax / x.net) * 100);
    if (days.length < 3) return null;
    const mid = days.slice().sort((a, b) => a - b)[Math.floor(days.length / 2)];
    return days.filter(x => Math.abs(x - mid) < 0.05).length >= days.length * 0.8 ? Math.round(mid * 100) / 100 : null;
  }

  // Customers and sales go to the screens that already bring those in, in the plain columns those screens read.
  const cell = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
  const sheet = rows => rows.map(r => r.map(cell).join(',')).join('\n');
  function customers(src) {
    const get = picker(src.cols),
      noteCols = src.cols.map((c, i) => (c === 'notes' ? i : -1)).filter(i => i >= 0),
      // "history" under "what they like" keeps its heading; under "Notes" it needs none
      noteOf = (r, i) =>
        !r[i] || /^(memo|notes?|comments?)$/.test(words(src.heads[i])) ? r[i] || '' : src.heads[i] + ': ' + r[i],
      rows = [];
    let nameless = 0;
    src.body.forEach(r => {
      const n = personOf(r, get);
      if (!n) return void nameless++;
      const pts = numOf(get(r, 'points'));
      rows.push([
        n,
        get(r, 'email'),
        get(r, 'phone'),
        get(r, 'groups'),
        ...noteCols.map(i => noteOf(r, i)),
        pts ? 'Points at the old system: ' + pts : '',
      ]);
    });
    const heads = ['Name', 'Email', 'Phone', 'Groups', ...noteCols.map(() => 'Notes'), 'Notes'];
    return { count: rows.length, nameless, csv: sheet([heads, ...rows]) };
  }

  // A line per sale (Square transactions, Shopify orders) or per day, added up into days.
  const PAID = /^(paid|partially_paid|partially_refunded|refunded)$/i;
  function sales(src) {
    const get = picker(src.cols),
      days = {},
      has = k => src.cols.includes(k),
      orders = has('status');
    let bad = 0,
      skipped = 0;
    const cents = s => Math.round((numOf(s) || 0) * 100);
    src.body.forEach(r => {
      if (r.some(x => TOTAL.test(x))) return;
      const total = get(r, 'total');
      if (orders && !total) return; // Shopify repeats an order for each item on it; only its first row has the total
      if (orders && !PAID.test(get(r, 'status'))) return void skipped++;
      const d = dateOf(get(r, 'date')),
        any = [total, get(r, 'netSales'), get(r, 'grossSales')].some(x => numOf(x) != null);
      if (!d || !any) return void bad++;
      const x = (days[d] = days[d] || { net: 0, tax: 0, tip: 0, cash: 0, card: 0, n: 0 }),
        tax = cents(get(r, 'tax')),
        tip = cents(get(r, 'tip'));
      const net = has('netSales')
        ? cents(get(r, 'netSales'))
        : has('total')
          ? cents(total) - tax - tip - (orders ? Math.abs(cents(get(r, 'refunded'))) : 0)
          : cents(get(r, 'grossSales')) - Math.abs(cents(get(r, 'refunded')));
      x.net += net;
      x.tax += tax;
      x.tip += tip;
      x.cash += cents(get(r, 'cash'));
      x.card += cents(get(r, 'card'));
      x.n++;
    });
    const list = Object.keys(days).sort(),
      dollars = c => (c / 100).toFixed(2),
      money = has('cash') || has('card');
    return {
      days: list,
      each: list.map(d => days[d]),
      minus: list.filter(d => days[d].net + days[d].tax < 0),
      bad,
      skipped,
      taxKnown: has('tax') || has('netSales'),
      net: list.reduce((a, d) => a + days[d].net, 0) / 100,
      csv: sheet([
        [
          'Date',
          has('tax') || has('netSales') ? 'Net Sales' : 'Total',
          ...(has('tax') ? ['Tax'] : []),
          ...(has('tip') ? ['Tips'] : []),
          ...(money ? ['Cash', 'Card'] : []),
        ],
        ...list.map(d => {
          const x = days[d];
          return [
            d,
            dollars(x.net),
            ...(has('tax') ? [dollars(x.tax)] : []),
            ...(has('tip') ? [dollars(x.tip)] : []),
            ...(money ? [dollars(x.cash), dollars(x.card)] : []),
          ];
        }),
      ]),
    };
  }

  window.SSBringRead = {
    read,
    leftOut,
    taxRate,
    team,
    cards,
    items,
    customers,
    sales,
    rowsOf,
    dateOf,
    timeOf,
    numOf,
    hoursOf,
    nameOf,
    meaning,
    keyOf,
    KINDS,
    PLAIN,
  };
})();
