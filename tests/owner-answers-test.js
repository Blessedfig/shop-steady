// Run: node tests/owner-answers-test.js
// Two things that wait for the owner (all names made up).
//   A. a manager's own paid time off: not in pay until the owner says yes on Timesheets; a manager sees that it waits
//   B. Backups and downloads: a vendor change can be put back, and the card stays away when there is none
const { open, ok, end } = require('./helpers-signedin.js');
const day = new Date().toLocaleDateString('en-CA');
const docs = () => ({
  setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'retail' } } },
  shifts: {
    version: 1,
    data: {
      v: 1,
      team: { main: [{ id: 'm1', n: 'Mo Reed', tier: 'manager', email: 'mo@t.local' }] },
      sched: {},
      punches: {},
      away: { main: [{ id: 'a1', who: 'Mo Reed', pid: 'm1', date: day, why: 'sick', hoursAsk: 8 }] },
    },
  },
});
const row = () => (window.SSApp.state().shifts.away.main || [])[0];
(async () => {
  for (const role of ['manager', 'owner']) {
    const put = [];
    const changes = [{ at: day + 'T10:00:00.123456Z', who: 'mo@t.local', tbl: 'vendors', op: 'update', ref: 'v1', name: 'Acme Books', changed: [{ f: 'terms', was: 'Net 30', now: null }, { f: 'default_discount', was: '0.4600', now: '0.4000' }, { f: 'setup_steps' }] }];
    const x = await open(
      {
        roles: { 'a@t.local': role },
        docs: docs(),
        rpc: { vendor_changes: () => (put.length ? [] : changes), vendor_put_back: a => (put.push(a), 1) },
      },
      { dialog: d => d.accept() },
    );
    const { p } = x;
    const go = async h => {
      await p.evaluate(h => { location.hash = '#/x'; location.hash = h; }, h);
      await p.waitForTimeout(1200);
      return (await p.locator('main').innerText()).replace(/\s+/g, ' ');
    };
    await x.start('a@t.local');
    await x.wait('saved');
    const t = await go('#/timesheets');
    const pay = p.locator('.awaycard button', { hasText: 'Pay it' });
    if (role === 'manager') {
      ok(/asked for 8.*paid, waiting for the owner/.test(t) && (await pay.count()) === 0, 'A. a manager sees that it waits, with no button');
    } else {
      ok(/asks for 8/.test(t), 'A. the owner sees what is asked');
      ok(/Mo Reed asks for 8.*paid time off/.test(JSON.stringify(await p.evaluate(() => SSAreas.needs.flatMap(f => f() || []).map(n => n.t)))), 'A. and it is under Needs you');
      ok(await p.evaluate(() => /Asked of you \(1\)/.test(SSApp.askedCard().textContent) && /Paid time off: 8/.test(SSApp.askedCard().textContent)), 'A. and counted in Asked of you');
      await pay.click();
      const r = await p.evaluate(row);
      ok(r.hours === 8 && r.hoursAsk === undefined, 'A. yes makes it paid: ' + JSON.stringify(r));
      const v = await go('#/safety');
      ok(/Acme Books/.test(v), 'B. a vendor change is listed');
      ok(/Terms: was "Net 30", then empty/.test(v) && /Discount: was 46%, then 40%/.test(v) && /Setup steps changed/.test(v), 'B. and says what it changed');
      await p.locator('.vendorback button', { hasText: 'Put this back' }).click();
      await p.waitForTimeout(500);
      ok(put.length === 1 && put[0].p_ref === 'v1' && put[0].p_since === changes[0].at, 'B. put back, from that moment: ' + JSON.stringify(put));
      ok(await p.locator('.vendorback').isHidden(), 'B. nothing left to put back: the card goes away');
    }
    ok(!x.errs.length, 'no page errors' + (x.errs.length ? ': ' + x.errs.join(' | ') : ''));
    await x.b.close();
  }
  end();
})().catch(e => { console.error(e); process.exit(1); });
