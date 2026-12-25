// Reads the file a bank lets you download ("Export" or "Download" on its site) for Where your money is (moneymap.js):
// CSV, OFX, QFX or QBO. Pure text in, plain rows out: no screen, no network, nothing kept here.
//   read(text)  -> {rows:[{d, amt, t}], balance, balanceAt, last4, from, to} or {error:'plain words'}
//                  amt is signed: money in is above zero, money out below. t is the bank's own wording.
//   sort(t, amt, vendors) -> which kind of money it is ('sales', 'stock', 'debt'...), or 'ask' when it can't tell
// RULES: account and card numbers never leave this file: runs of 4 or more digits in the wording are masked, and only
// an account's last 4 digits come back, to catch a file loaded into the wrong account.
(function () {
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const two = n => String(n).padStart(2, '0');
  function day(s) {
    s = String(s || '').trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s),
      y,
      mo,
      d;
    if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})\b/.exec(s)))
      [y, mo, d] = [+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[1], +m[2]];
    else if ((m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/.exec(s)))
      [y, mo, d] = [+m[3], MON[m[1].toLowerCase()] || 0, +m[2]];
    else return '';
    const x = new Date(y, mo - 1, d, 12);
    return x.getMonth() === mo - 1 && x.getDate() === d ? y + '-' + two(mo) + '-' + two(d) : '';
  }
  // "$1,234.56", "(12.00)", "-5", "5.00-" and "5.00 CR"; null when it isn't an amount
  function amount(s) {
    const raw = String(s == null ? '' : s).trim();
    if (!/\d/.test(raw)) return null;
    const neg = /^\(.*\)$/.test(raw) || /^\$?\s*[-\u2212]/.test(raw) || /-$/.test(raw) || /\bDR$/i.test(raw);
    const n = +raw.replace(/[^\d.]/g, '');
    return isFinite(n) ? (neg ? -n : n) : null;
  }
  const clean = t =>
    String(t || '')
      .replace(/&amp;/g, '&')
      .replace(/\d[\d-]{2,}\d/g, m => (m.replace(/\D/g, '').length >= 4 ? '…' : m))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);

  function csvRows(text) {
    const first = text.split(/\r?\n/).slice(0, 15).join('\n');
    const sep = ['\t', ';', ','].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [];
    let row = [],
      cell = '',
      q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) {
        row.push(cell);
        cell = '';
      } else if (c === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (c !== '\r') cell += c;
    }
    row.push(cell);
    rows.push(row);
    return rows.filter(r => r.some(x => x.trim()));
  }

  function readCsv(text) {
    const rows = csvRows(text);
    const col = (r, re) => r.findIndex(x => re.test(x.trim()));
    const HEAD = {
      d: /^(posting |posted |post |transaction |effective )?date( posted)?$/i,
      amt: /^(transaction )?amount( \(?usd\)?)?$/i,
      out: /^(amount )?(debits?|withdrawals?|money out|paid out)( amount)?( \(-\))?$/i,
      inn: /^(amount )?(credits?|deposits?|money in|paid in)( amount)?( \(\+\))?$/i,
      bal: /^(running |ledger |available |account )?balance$/i,
      kind: /^(transaction )?type$|^(debit\/credit|credit debit indicator|dr\/cr)$/i,
      t: /^(description|payee|name|details|transaction description|extended description|memo)$/i,
    };
    const at = rows
      .slice(0, 20)
      .findIndex(r => col(r, HEAD.d) >= 0 && (col(r, HEAD.amt) >= 0 || col(r, HEAD.out) >= 0 || col(r, HEAD.inn) >= 0));
    if (at < 0)
      return {
        error:
          "This file has no date and amount columns the app knows. On your bank's site, look for Download or Export and pick CSV, QFX or OFX.",
      };
    const c = {};
    for (const k in HEAD) c[k] = col(rows[at], HEAD[k]);
    const memo = col(rows[at], /^memo$/i);
    const out = [];
    let signed = false,
      skipped = 0;
    rows.slice(at + 1).forEach(r => {
      const d = day(r[c.d]);
      if (!d) return;
      let amt = c.amt >= 0 ? amount(r[c.amt]) : null;
      const kind = c.kind >= 0 ? r[c.kind] || '' : '';
      if (amt != null) {
        if (amt < 0) signed = true;
        else if (/^(debit|dr|withdrawal)\b/i.test(kind.trim())) {
          amt = -amt;
          signed = true;
        } else if (/^(credit|cr|deposit)\b/i.test(kind.trim())) signed = true;
      } else if (c.out >= 0 || c.inn >= 0) {
        const o = c.out >= 0 ? amount(r[c.out]) : null,
          i = c.inn >= 0 ? amount(r[c.inn]) : null;
        if (o == null && i == null) return void skipped++;
        amt = Math.abs(i || 0) - Math.abs(o || 0);
        signed = true;
      } else return void skipped++;
      const t = [r[c.t], memo >= 0 && memo !== c.t ? r[memo] : ''].filter(Boolean).join(' ');
      if (amt) out.push({ d, amt, t: clean(t), bal: c.bal >= 0 ? amount(r[c.bal]) : null });
    });
    if (!out.length) return { error: 'No money in or out was found in this file.' };
    if (!signed)
      return {
        error:
          "This file doesn't say which lines are money in and which are money out. Try the QFX or OFX choice on your bank's download page.",
      };
    const res = finish(out, skipped);
    // Banks list newest first or oldest first: the balance on the latest line is the one that counts.
    const newestFirst = out[0].d >= out[out.length - 1].d;
    const lastDay = out.filter(x => x.d === res.to && x.bal != null);
    if (lastDay.length) {
      res.balance = (newestFirst ? lastDay[0] : lastDay[lastDay.length - 1]).bal;
      res.balanceAt = res.to;
    }
    return res;
  }

  function readOfx(text) {
    if (/<CREDITCARDMSGSRSV1>/i.test(text) && !/<BANKMSGSRSV1>/i.test(text))
      return { error: 'This is a credit card file. Cards live on Bills and accounts; load your bank accounts here.' };
    const tag = (s, n) => ((new RegExp('<' + n + '>([^<\\r\\n]*)', 'i').exec(s) || [])[1] || '').trim();
    const oday = s => day(s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8));
    const ids = [...new Set([...text.matchAll(/<BANKACCTFROM>[^]*?<ACCTID>([^<\r\n]*)/gi)].map(m => m[1].trim()))];
    if (ids.length > 1)
      return { error: 'This file holds ' + ids.length + ' accounts at once. Download one account at a time.' };
    const out = text
      .split(/<STMTTRN>/i)
      .slice(1)
      .map(s => {
        const name = tag(s, 'NAME'),
          memo = tag(s, 'MEMO');
        return {
          d: oday(tag(s, 'DTPOSTED')),
          amt: amount(tag(s, 'TRNAMT')),
          t: clean(name + (memo && memo !== name ? ' ' + memo : '')),
        };
      })
      .filter(x => x.d && x.amt);
    if (!out.length) return { error: 'No money in or out was found in this file.' };
    const res = finish(out, 0),
      led = (/<LEDGERBAL>([^]*?)(<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>|$)/i.exec(text) || [])[1];
    if (led) {
      res.balance = amount(tag(led, 'BALAMT'));
      res.balanceAt = oday(tag(led, 'DTASOF')) || res.to;
    }
    if (ids[0]) res.last4 = ids[0].replace(/\D/g, '').slice(-4);
    return res;
  }
  function finish(out, skipped) {
    const ds = out.map(x => x.d).sort();
    return {
      rows: out.map(x => ({ d: x.d, amt: Math.round(x.amt * 100) / 100, t: x.t })),
      balance: null,
      balanceAt: '',
      last4: '',
      from: ds[0],
      to: ds[ds.length - 1],
      skipped,
    };
  }
  function read(text) {
    const s = String(text || '').replace(/^\uFEFF/, '');
    if (/^%PDF/.test(s))
      return { error: "That's a PDF statement. On your bank's site, look for Download or Export: CSV, QFX or OFX." };
    if (/^PK\u0003/.test(s))
      return { error: "That's an Excel file. Save it as CSV first, or pick CSV on your bank's download page." };
    return /<OFX>|OFXHEADER/i.test(s) ? readOfx(s) : readCsv(s);
  }

  // ---------- what kind of money is it? Plain rules, first match wins. No AI, and "ask" beats a guess. ----------
  const IN = [
    ['loan', /shopify capital|webbank|loan (proceeds|advance)|\bsba\b/i],
    ['rent', /airbnb|vrbo|homeaway|expedia|booking\.com/i],
    ['sales', /shopify|square|stripe|clover|toast|paypal|sumup|merchant|bankcard|card (deposit|settlement)/i],
    ['cash', /^(regular |branch |atm |mobile |cash |check |counter )*deposit$|(cash|branch|atm|mobile|check) deposit/i],
    ['refund', /refund|return|reversal/i],
  ];
  const OUT = [
    ['tax', /\birs\b|usataxpymt|eftps|dept?\.? (of )?rev|department of revenue|property tax|treasurer/i],
    ['payroll', /payroll|gusto|onpay|\badp\b|paychex/i],
    [
      'debt',
      /shopify capital|webbank|loan (payment|pymt)|card (payment|pymt|pmt)|crcardpmt|cardmember|(us ?bank|u\.s\. bank|capital one|chase|amex|american express|discover|citi|synchrony).*(pay|pmt|pymt|ach|card)/i,
    ],
    ['you', /owner'?s? draw|member draw/i],
    [
      'stock',
      /faire|penguin|random house|\bprh\b|hachette|simon (&|and) schuster|harpercollins|ingram|bookazine|macmillan|scholastic|book depot/i,
    ],
    [
      'bills',
      /utilit|electric|energy|water|\bgas co|internet|spectrum|verizon|at&t|t-mobile|insurance|mutual|\brent\b|mortgage|shopify|google|adobe|openai|anthropic|(service|monthly|maintenance|overdraft|nsf) (fee|charge)/i,
    ],
  ];
  const sort = (t, amt, vendors) => {
    const hit = (amt > 0 ? IN : OUT).find(([, re]) => re.test(t));
    if (hit) return hit[0];
    const low = String(t).toLowerCase();
    if (amt < 0 && (vendors || []).some(v => v.length > 3 && low.includes(v.toLowerCase()))) return 'stock';
    return 'ask';
  };
  const looksMoved = t => /transfer|xfer|trsf|\btfr\b/i.test(t);

  const api = { read, sort, looksMoved, clean };
  if (typeof window !== 'undefined') window.SSBankFile = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
