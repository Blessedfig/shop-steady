// Changes that go straight to a table (books, papers, vendors) and store facts, with no connection (app/outbox.js):
// they wait on the device, show as waiting, survive a reload and a sign-out, go up once, never twice, and a "no" from the
// server is kept and shown. The last answer read is shown with its time. Run: node tests/outbox-test.js
const { open, ok, end } = require('./helpers-signedin.js');
const docs = () => ({ setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'retail' } } } });
(async () => {
  const facts = [],
    rows = [],
    patches = [];
  let refuse = false,
    loseAnswer = false;
  const db = { roles: { 'o@test.local': 'owner', 'm@test.local': 'manager' }, docs: docs(), rpc: { facts_read: () => ({ rank: 4, facts: facts.slice(), spaces: [], routines: [] }), fact_set: a => (facts.push({ site: a.p_site, key: a.p_key, val: a.p_val, source: a.p_source }), null) } };
  const t = await open(db),
    p = t.p;
  await t.ctx.route(/\/rest\/v1\/books_assets/, async r => {
    const q = r.request(),
      cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (db.mode === 'net') return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const id = (q.url().match(/id=eq\.([^&]+)/) || [])[1];
    if (q.method() === 'GET' && id) return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(rows.filter(y => y.id === id)) });
    if (q.method() === 'GET') return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(rows) });
    if (refuse) return r.fulfill({ status: 400, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: '23514', message: 'violates check constraint' }) });
    if (q.method() === 'PATCH' || q.method() === 'DELETE') {
      const hit = rows.filter(y => y.id === id);
      if (q.method() === 'PATCH') {
        patches.push(JSON.parse(q.postData()));
        hit.forEach(y => Object.assign(y, JSON.parse(q.postData())));
      } else hit.forEach(y => rows.splice(rows.indexOf(y), 1));
      return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(hit.map(y => ({ id: y.id }))) });
    }
    const x = JSON.parse(q.postData());
    if (rows.some(y => y.id === x.id)) return r.fulfill({ status: 409, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: '23505', message: 'duplicate key value' }) });
    rows.push(x);
    if (loseAnswer) return r.abort();
    r.fulfill({ status: 201, headers: cors, body: '' });
  });
  const off = async y => {
    db.mode = y ? 'net' : 'ok';
    await t.ctx.setOffline(y);
  };
  const write = n => p.evaluate(n => SSApp.outbox.write({ table: 'books_assets', row: { name: n }, label: 'Equipment: ' + n }).then(r => r, e => ({ err: e.message })), n);
  const until = async (fn, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) if (await fn()) return true;
    return false;
  };
  const count = () => p.evaluate(() => SSApp.outbox.count());

  ok(await t.start('o@test.local'), 'signed in');
  let r = await write('Shelf A');
  ok(!r.waits && rows.length === 1, 'online: goes straight up');
  await p.evaluate(() => SSApp.outbox.seen('assets', async () => (await SSApp.sb.from('books_assets').select('*')).data));

  // the first sign-in saves a few things itself: a save within 4 seconds of another shares its line in the banner
  await until(() => p.evaluate(() => !SSApp.sync.changes()));
  await p.waitForTimeout(4200);
  await off(true);
  r = await write('Shelf B');
  ok(r.waits && rows.length === 1, 'no connection: it waits');
  // the banner is drawn a moment after the save, so look for its button each time
  ok(await until(() => p.evaluate(() => {
    const b = document.querySelector('.offsee');
    if (b && b.textContent !== 'Hide') b.click();
    return /Equipment: Shelf B/.test(document.getElementById('netbar').textContent);
  }), 5000), 'the offline banner lists it');
  ok(await p.evaluate(() => SSApp.outbox.over('books_assets', [{ id: 'x', name: 'Shelf A' }]).some(x => x.name === 'Shelf B' && x._waits)), 'the screen can show it, marked as waiting');
  const s = await p.evaluate(async () => {
    const r = await SSApp.outbox.seen('assets', async () => { throw new TypeError('Failed to fetch'); });
    return { old: r.old, n: r.data.length, say: SSApp.outbox.asOf(r).textContent };
  });
  ok(s.old && s.n === 1 && /last saw/.test(s.say), 'the last answer shows, with its time');
  await p.evaluate(() => SSApp.facts.set('business.phone', '715-555-0100').catch(e => e.message));
  ok(await p.evaluate(() => SSApp.facts.waiting() === 1 && SSApp.sync.changes() >= 2), 'a store fact waits too, and both count as waiting');
  await p.reload();
  await t.wait('in');
  ok((await count()) === 1 && (await p.evaluate(() => SSApp.facts.waiting())) === 1, 'both are still there after a reload with no connection');
  await off(false);
  await p.evaluate(() => SSApp.sync.push());
  ok(await until(async () => rows.length === 2 && facts.filter(f => f.key === 'business.phone').length === 1 && !(await count())), 'back online: both go up by themselves');

  loseAnswer = true;
  await write('Shelf C');
  ok((await count()) === 1 && rows.length === 3, 'the answer got lost on the way: it waits');
  loseAnswer = false;
  await p.evaluate(() => SSApp.sync.push());
  ok(await until(async () => !(await count())) && rows.length === 3, 'sent again, entered once');

  await off(true);
  await write('Shelf D');
  refuse = true;
  await off(false);
  await p.evaluate(() => SSApp.sync.push());
  ok(await until(() => p.evaluate(() => SSApp.outbox.refused() === 1 && /Shelf D: not saved/.test(document.getElementById('netbar').textContent))), 'the server said no: it stays, and the banner says so');
  refuse = false;
  await p.evaluate(() => [...document.querySelectorAll('#netbar button')].find(b => b.textContent === 'Try again').click());
  ok(await until(async () => rows.length === 4), 'Try again sends it');

  await off(true);
  await write('Shelf E');
  await p.evaluate(() => SSApp.facts.set('business.phone', '715-555-0199').catch(e => e.message));
  await p.evaluate(() => SSApp.sync.wipe());
  await off(false);
  await t.start('m@test.local');
  ok((await p.evaluate(() => SSApp.outbox.count() + SSApp.facts.waiting())) === 0 && rows.length === 4, 'the next person here never sends them');
  await p.evaluate(() => SSApp.sync.wipe());
  await t.start('o@test.local');
  ok(await until(async () => rows.length === 5 && facts.some(f => f.val === '715-555-0199')), 'the same person signs in again: they go up');

  // a change that reaches no row is not "sent"
  const change = (op, id, row) => p.evaluate(([op, id, row]) => SSApp.outbox.write({ table: 'books_assets', op, id, row, label: op + ' ' + id }).then(r => r, e => ({ err: e.message })), [op, id, row]);
  const state = () => p.evaluate(() => ({ waits: SSApp.outbox.count(), no: SSApp.outbox.refused() }));
  const send = async () => (await p.evaluate(() => SSApp.sync.push()), p.waitForTimeout(600));
  rows.push({ id: 'k1', name: 'Till', cost: 5, note: 'a' });
  ok(!!(await change('update', 'gone', { name: 'X' })).err, 'online: a change to a row that is gone says so');
  await off(true);
  await change('update', 'gone', { name: 'X' });
  await change('delete', 'gone2');
  await off(false);
  await send();
  ok(await until(async () => { const s = await state(); return s.no === 1 && !s.waits; }), 'waiting: the change stays listed; removing what is gone already is fine');
  await p.evaluate(() => { window.confirm = () => true; [...document.querySelectorAll('#netbar button')].find(b => b.textContent === 'Remove').click(); });

  // only what was changed goes up
  await p.evaluate(rows => SSApp.outbox.over('books_assets', rows), rows);
  await off(true);
  await change('update', 'k1', { id: 'k1', name: 'Till 2', cost: 5, note: 'a' });
  rows.find(y => y.id === 'k1').note = 'from another device';
  await off(false);
  await send();
  const k1 = rows.find(y => y.id === 'k1');
  ok(await until(() => k1.name === 'Till 2') && k1.note === 'from another device' && JSON.stringify(patches.pop()) === '{"name":"Till 2"}', 'a late change leaves what another device changed alone');

  // a turned-down new row holds the later changes to it; Try again sends them in order
  await off(true);
  const nw = await write('Shelf F');
  await change('update', nw.id, { name: 'Shelf F2' });
  refuse = true;
  await off(false);
  await send();
  ok(await until(async () => (await state()).no === 2), 'the new row is turned down: the change to it waits with it');
  refuse = false;
  await p.evaluate(() => [...document.querySelectorAll('#netbar button')].find(b => b.textContent === 'Try again').click());
  ok(await until(() => rows.some(y => y.name === 'Shelf F2')) && (await state()).no === 0, 'Try again sends both');

  // an answer still on its way at sign-out is not kept
  await p.evaluate(async () => {
    let go;
    const late = SSApp.outbox.seen('late', () => new Promise(ok => (go = ok)));
    await new Promise(z => setTimeout(z, 200));
    await SSApp.sync.wipe();
    go([{ secret: 'private row' }]);
    await late;
    await new Promise(z => setTimeout(z, 300));
  });
  ok(!(await t.finds('private row')).length, 'an answer that lands after sign-out is not kept on the device');
  ok(!t.errs.length, 'no page errors ' + t.errs.join(' | '));
  await t.b.close();
  end();
})();
