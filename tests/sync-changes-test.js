// The check for other people's changes downloads only what changed (read_new_docs in supabase/secure.sql), brings in a
// change made elsewhere, never undoes a save made while it was on its way, and still works on a database without it.
const {open, ok, end} = require('./helpers-signedin.js');
const day = '2026-12-24T15:00:00Z';
const docs = () => ({notes:{data:{list:[{id:'n1', t:'First note', at:day}]}, version:3}, shifts:{data:{team:{main:[]}}, version:5}, social:{data:{list:[]}, version:2}});

(async () => {
  for (const old of [[], ['read_new_docs']]){
    const say = old.length ? 'older database: ' : '', db = {roles:{'o@x.test':'owner'}, docs:docs(), old:old.slice()};
    const t = await open(db);
    ok(await t.start('o@x.test') && await t.wait('saved'), say + 'the app opens signed in');
    const notes = () => t.p.evaluate(() => (SSApp.state().notes.list || []).map(x => x.t).join('|'));
    ok(/First note/.test(await notes()), say + 'the shared records are there');

    if (!old.length){
      const sizes = []; t.p.on('response', async r => { if (/read_new_docs/.test(r.url()) && r.request().method() === 'POST') sizes.push(await r.json()); });
      await t.p.evaluate(() => SSApp.sync.pull()); await t.p.waitForTimeout(200);
      ok(sizes.length === 1 && sizes[0].length > 0 && sizes[0].every(x => x.data === null), 'nothing changed: only version numbers come back'); }

    db.docs.notes = {data:{list:[...db.docs.notes.data.list, {id:'n2', t:'From the other phone', at:day}]}, version:db.docs.notes.version + 1};
    await t.p.evaluate(() => SSApp.sync.pull());
    ok(/From the other phone/.test(await notes()), say + 'a note from another phone comes in');

    // a check answered late: it was read before the save below, and must not bring the older list back
    const late = await t.p.evaluate(async fn => { const sb = SSApp.sb, real = sb.rpc.bind(sb); let go; const gate = new Promise(r => go = r);
      sb.rpc = (f, a) => f === fn ? real(f, a).then(async r => { await gate; return r; }) : real(f, a);
      const check = SSApp.sync.pull(); await new Promise(r => setTimeout(r, 300));
      SSApp.state().notes.list.push({id:'n3', t:'Typed here meanwhile', at:'2026-12-24T16:00:00Z'}); SSApp.save(); await SSApp.sync.push();
      go(); await check; sb.rpc = real; return SSApp.state().notes.list.map(x => x.t).join('|'); }, old.length ? 'read_docs' : 'read_new_docs');
    ok(/Typed here meanwhile/.test(late) && /From the other phone/.test(late), say + 'a save made while the check was on its way stays');
    await t.p.evaluate(() => SSApp.sync.push());
    ok(db.docs.notes.data.list.length === 3, say + 'and the shared copy has all three');
    ok(!t.errs.length, say + 'no page errors ' + t.errs.slice(0, 2).join('; '));
    await t.b.close();
  }
  end();
})().catch(e => { console.error(e); process.exit(1); });
