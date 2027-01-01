// The money screens with no connection (Tax year, Equipment, Loans, Business records, Business papers, Business details,
// Expenses photos): what is typed is kept, shows at once, survives a reload and arrives once; lists show what this device
// last read, or say plainly that they could not look. Also: a tax year changed on two devices keeps both changes.
// Run: node tests/offline-money-test.js
const { open, ok, end } = require('./helpers-signedin.js');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const Y = new Date().getFullYear();
(async () => {
  const T = { books_years: [{ year: Y, data: { rate: 20 } }], books_assets: [], books_loans: [], books_loan_payments: [], books_inventory: [], owner_records: [{ id: 'r1', kind: 'lease', title: 'Shop lease', created_at: '2026-01-01' }], business_papers: [], app_photos: [], receipts: [] };
  const db = {
    roles: { 'o@test.local': 'owner' },
    docs: { setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'retail' } } }, exp: { version: 1, data: [{ id: 'e1', site: 'main', date: Y + '-01-01', cat: 'Supplies', amt: 12 }] } },
    rpc: {
      facts_read: () => ({ rank: 4, facts: [], spaces: [], routines: [] }),
      books_sales_year: () => [],
      business_profile_get: () => ({ legal_name: 'Fig LLC', ein: '12-3456789' }),
      business_profile_log: () => [],
      business_profile_save: () => null,
    },
  };
  const t = await open(db),
    p = t.p;
  await t.ctx.route(new RegExp('/rest/v1/(' + Object.keys(T).join('|') + ')\\b'), async r => {
    const q = r.request(),
      u = new URL(q.url()),
      name = u.pathname.split('/').pop(),
      rows = T[name],
      json = (b, s) => r.fulfill({ status: s || 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (db.mode === 'net') return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const eq = [...u.searchParams].filter(([, v]) => v.startsWith('eq.')).map(([k, v]) => [k, v.slice(3)]),
      hit = x => eq.every(([k, v]) => String(x[k]) === v),
      one = /pgrst\.object/.test(q.headers().accept || '');
    if (q.method() === 'GET') return one ? (rows.some(hit) ? json(rows.find(hit)) : json({ code: 'PGRST116', message: 'no rows', details: '0 rows' }, 406)) : json(rows.filter(hit));
    if (q.method() === 'DELETE') T[name] = rows.filter(x => !hit(x));
    else {
      const b = [].concat(JSON.parse(q.postData()));
      if (q.method() === 'PATCH') rows.filter(hit).forEach(x => Object.assign(x, b[0]));
      else
        for (const x of b) {
          const key = name === 'books_years' ? 'year' : name === 'receipts' ? 'exp_id' : 'id',
            had = rows.find(y => x[key] != null && y[key] === x[key]);
          if (had && !/resolution/.test(q.headers().prefer || '')) return json({ code: '23505', message: 'duplicate key value' }, 409);
          if (had) Object.assign(had, x);
          else rows.push(x);
        }
    }
    r.fulfill({ status: 201, headers: CORS, body: '' });
  });
  const until = async (fn, ms = 12000) => {
    for (const stop = Date.now() + ms; Date.now() < stop; await p.waitForTimeout(150)) if (await fn()) return true;
    return false;
  };
  const go = async h => {
    await p.evaluate(h => (location.hash === h ? SSApp.route() : (location.hash = h)), h);
    await p.waitForTimeout(500);
  };
  const text = () => p.evaluate(() => document.querySelector('main').innerText);
  const sees = (re, ms) => until(async () => re.test(await text()), ms);
  const off = async how => {
    db.mode = how ? 'net' : 'ok';
    await t.ctx.setOffline(how === 'off');
  };

  ok(await t.start('o@test.local'), 'signed in');
  // ---- first visit ever, with no connection: no raw errors, no endless "Loading"
  for (const how of ['off', 'bad wifi']) {
    await off(how);
    for (const v of ['records', 'papers', 'bizinfo', 'importrec', 'ripple', 'moneymap']) {
      await go('#/' + v);
      ok(await until(async () => !/Loading|Checking…|Failed to fetch|offline-nothing/.test(await text()), 16000), how + ': ' + v + ' opens with plain words');
    }
    await go('#/records');
    ok(await sees(/list of records needs the internet/i, 4000), how + ': records says it could not look, not "none yet"');
  }
  ok(/Store facts/.test((await go('#/bizinfo'), await text())), 'Business details gives the by-hand way');
  await off('');

  // ---- seen once online, then the connection goes (a read that got no answer is not asked again for 8 seconds)
  await p.waitForTimeout(8200);
  for (const v of ['books', 'equipment', 'loans', 'records', 'papers']) {
    await go('#/' + v);
    await p.waitForTimeout(700);
  }
  ok(/Shop lease/.test((await go('#/records'), await sees(/Shop lease/), await text())), 'online: the records list shows');
  await go('#/bizinfo');
  await sees(/EIN/);
  const box = 'input[name=legal_name]';
  await p.fill(box, 'Fig and Sons LLC');
  await off('off');
  await p.evaluate(b => document.querySelector(b).form.requestSubmit(), box);
  ok((await sees(/Everything you typed is still on this screen/)) && (await p.inputValue(box)) === 'Fig and Sons LLC', 'Business details: a save with no connection says so and keeps the typing');
  ok(!(await p.evaluate(async () => JSON.stringify(Object.assign({}, localStorage)))).includes('12-3456789'), 'the tax number is not kept on the device');

  await go('#/records');
  ok(await sees(/last saw[\s\S]*Shop lease/), 'offline: the last list shows, with its time');
  await p.click('#rec-addbtn');
  await p.fill('#rec-add input[name=title]', 'Boiler contract');
  await p.evaluate(() => document.querySelector('#rec-add').requestSubmit());
  ok(await sees(/Boiler contract/), 'offline: a record added by hand shows at once');

  await p.evaluate(async y => {
    const D = SSApp.books.DB;
    await D.saveAsset({ name: 'Display case', class: 'furniture', cost: 900, business_pct: 100, in_service: y + '-01-01', method: 's179' });
    await D.saveLoan({ kind: 'loan', lender: 'Town Bank', started: y + '-01-01', amount: 5000, fee: 0, rate: 6 });
    const l = (await D.loans()).loans[0];
    await D.addPays([{ loan_id: l.id, paid_on: y + '-01-01', amount: 100, interest: null }]);
    await D.addCount(y + '-01-01', 4321, 'Physical count');
    const Y = await D.year(y);
    Y.note = 'typed offline';
    await D.saveYear(y, Y);
  }, Y);
  await go('#/equipment');
  ok(await sees(/Display case/), 'offline: new equipment shows');
  await go('#/papers');
  await p.evaluate(() => SSApp.outbox.write({ table: 'business_papers', row: { paper: 'ein', status: 'paper' }, label: 'Business paper' }));
  await go('#/expenses');
  const pic = await p.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    return c.toDataURL('image/png').split(',')[1];
  });
  await p.setInputFiles('input[aria-label^="Add receipt photo for Supplies"]', { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(pic, 'base64') });
  const rc = () => p.evaluate(() => SSApp.state().exp.find(e => e.id === 'e1').receipt);
  await until(rc, 5000);
  const exp = String(await rc());
  ok(/^rc-e1/.test(exp), 'offline: a receipt photo on an expense is kept ' + exp);

  await p.reload();
  await t.wait('in');
  ok((await p.evaluate(() => SSApp.outbox.count())) === 7, 'all of it is still waiting after a reload');
  T.books_years[0].data.filed = 'other device'; // meanwhile, the computer at home changed the same tax year
  await off('');
  await p.evaluate(() => SSApp.sync.push());
  ok(await until(async () => !(await p.evaluate(() => SSApp.outbox.count() + SSApp.outbox.refused()))), 'back online: all of it went');
  ok([T.books_assets, T.books_loans, T.books_loan_payments, T.books_inventory, T.business_papers].every(l => l.length === 1) && T.owner_records.length === 2, 'each arrived once');
  const d = T.books_years[0].data;
  ok(d.note === 'typed offline' && d.filed === 'other device' && d.rate === 20, 'the tax year keeps both devices\' changes ' + JSON.stringify(d));
  ok(await until(async () => T.app_photos.some(x => x.id === exp)), 'the receipt photo arrived');

  // ---- no AI
  await p.evaluate(() => SSApp.facts.set('ai.help', 'off'));
  await go('#/importrec');
  ok((await sees(/free and by plain rules/)) && !/Sort .*with AI/.test(await text()), 'no AI: Import a folder offers the free sorting, no AI button');
  ok(!t.errs.length, 'no page errors ' + t.errs.join(' | '));
  await t.b.close();
  end();
})();
