// A year and a bit of made-up money for the lived playtest store (wave 11, roadmap step 0: fair measuring).
// Last year in full and this year up to yesterday: one line of sales per open day, the month's bills, stock bought
// (about half of sales), payroll for past months, and time-clock punches for this month (its pay comes from the clock,
// so no Payroll line this month and nothing counts twice). Same numbers on the same day: the dice are seeded.
//   const B = require('./books-seed.js'); B.make('2026-12-26')
const RATES = {'p-max':17, 'p-sam':12.5, 'p-kay':11}; // the same rates seed.js gives S.pay
const TAX = 5.5; // Wisconsin, the lived store's state
// Each person's usual week: [weekday (0 = Sunday), from hour, to hour, break minutes]
const WEEK = {'p-max':[[1, 9, 17, 30], [2, 9, 17, 30], [3, 9, 17, 30], [4, 9, 17, 30]],
  'p-sam':[[3, 15, 20, 0], [5, 15, 20, 0], [6, 15, 20, 0]], 'p-kay':[[4, 15, 21, 0], [6, 10, 16, 0]]};
const WHO = {'p-max':'Max', 'p-sam':'Sam', 'p-kay':'Kayla'};
const SEASON = [0.75, 0.7, 0.8, 0.85, 0.95, 1, 1.1, 1.1, 0.95, 0.95, 1.15, 1.7]; // holiday rush in December
const DOW = [0, 0.9, 0.9, 0.9, 0.95, 1.15, 1.4]; // closed Sundays
const UTIL = [310, 290, 240, 180, 150, 170, 210, 215, 160, 190, 260, 320];
const r2 = n => Math.round(n * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
const add = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = day => new Date(day + 'T12:00:00Z').getUTCDay();
const lastDay = ym => add(add(ym + '-01', 32).slice(0, 8) + '01', -1);
// closed: New Year's Day, July 4, Thanksgiving (4th Thursday of November), Christmas
const closed = day => { const md = day.slice(5); if (['01-01', '07-04', '12-25'].includes(md) || !DOW[dow(day)]) return true;
  return md.startsWith('11-') && dow(day) === 4 && +md.slice(3) >= 22 && +md.slice(3) <= 28; };
function dice(seed){ let a = 0; for (const c of seed) a = (a * 31 + c.charCodeAt(0)) | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// today = 'YYYY-MM-DD'. Returns {days, exp, punches, sched, year, month} for site 'main'.
function make(today){
  const rnd = dice(today), y0 = +today.slice(0, 4) - 1, first = y0 + '-01-01', month = today.slice(0, 7);
  const days = {}, byMo = {}, exp = [];
  const mo = k => (byMo[k] = byMo[k] || {net:0, card:0});
  // sales: start a month early so January's card fees (for December) have a month behind them
  for (let d = add(first, -31); d < today; d = add(d, 1)){
    if (closed(d)) continue;
    const grow = d.slice(0, 4) > y0 ? 1.04 : 1, goods = r2(660 * SEASON[+d.slice(5, 7) - 1] * DOW[dow(d)] * grow * (0.8 + rnd() * 0.4));
    const refunds = rnd() < 0.1 ? r2(10 + rnd() * 30) : 0, tax = r2(goods * TAX / 100), total = r2(goods + tax + refunds);
    const cash = r2(total * (0.18 + rnd() * 0.14)), card = r2(total - cash);
    const m = mo(d.slice(0, 7)); m.net = r2(m.net + goods); m.card = r2(m.card + card);
    if (d >= first) days[d] = {total, cash, card, refunds, tax, at:d + 'T21:00:00.000Z'};
  }
  const pay = {}; // gross pay per month from the usual week
  const e = (date, cat, amt, note) => { if (date < today && date >= first) exp.push({site:'main', date, cat, amt:r2(amt), note}); };
  for (let k = y0 + '-01'; k <= month; k = add(k + '-01', 32).slice(0, 7)){
    const m = +k.slice(5) - 1, end = lastDay(k);
    e(k + '-01', 'Rent or mortgage', 1800, 'Monthly rent');
    e(k + '-12', 'Utilities', UTIL[m], 'Electric and heat');
    e(k + '-15', 'Phone and internet', 89.99, 'Monthly bill');
    e(k + '-20', 'Insurance', 96, 'Business owner\'s policy');
    const prev = add(k + '-01', -1).slice(0, 7); // the card processor bills last month's sales on the 3rd
    e(k + '-03', 'Card processing fees', (byMo[prev] || {card:0}).card * 0.026, 'Card fees for ' + prev);
    const stock = (byMo[k] || {net:0}).net * 0.52; // stock bought, about half of what sells
    e(k + '-05', 'Inventory purchases', stock * 0.6, 'Wholesale book order');
    e(k + '-19', 'Inventory purchases', stock * 0.4, 'Publisher order');
    if (k === month) continue; // this month's pay comes from the time clock
    let gross = 0;
    for (let d = k + '-01'; d <= end; d = add(d, 1)) if (!closed(d))
      Object.entries(WEEK).forEach(([id, w]) => w.filter(x => x[0] === dow(d)).forEach(x => { gross += RATES[id] * ((x[2] - x[1]) * 60 - x[3]) / 60; }));
    pay[k] = r2(gross);
    [k + '-15', end].forEach(d => { e(d, 'Payroll', gross / 2, 'Payroll (paid twice a month)'); e(d, 'Payroll taxes', gross / 2 * 0.0865, 'Employer share'); });
  }
  // the time clock: this month (and at least the last two weeks), the schedule for the coming week
  const punches = [], sched = [], at = (d, hh, mm) => d + 'T' + pad(hh) + ':' + pad(mm || 0) + ':00'; // local time: seed.js turns it into the device's time
  const from = [month + '-01', add(today, -14)].sort()[0];
  for (let d = from; d < today; d = add(d, 1)) if (!closed(d))
    Object.entries(WEEK).forEach(([pid, w]) => w.filter(x => x[0] === dow(d)).forEach(x => {
      const late = Math.round(rnd() * 8); // real punches are a few minutes off
      punches.push({id:'pu-' + d + '-' + pid, pid, who:WHO[pid], in:at(d, x[1], late), out:at(d, x[2], late), brk:x[3], via:pid === 'p-kay' ? 'phone' : 'tablet'}); }));
  for (let d = add(today, 1); d <= add(today, 7); d = add(d, 1)) if (!closed(d))
    Object.entries(WEEK).forEach(([pid, w]) => w.filter(x => x[0] === dow(d)).forEach(x => sched.push({id:'sc-' + d + '-' + pid, pid, day:d, from:pad(x[1]) + ':00', to:pad(x[2]) + ':00'})));
  return {days, exp, punches, sched, pay, byMo, year:y0};
}
module.exports = {make, RATES, TAX, closed};
