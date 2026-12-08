// Every screen, every form: fill it in, press its button, then check each entry reached the shared database.
// An entry that changed only this device's copy (an area that is never sent) is reported as "device only".
const { chromium } = require('playwright');
const B = require('./bridge.js');
const ROOT = process.env.ROOT || require('path').resolve(__dirname, '../..');
const WHO = process.env.WHO || 'owner@test.local';
const SKIPV = new Set(['logins','safety','golive','modules']);
(async () => {
  const br = await chromium.launch();
  const ctx = await B.newDevice(br, ROOT); const p = await ctx.newPage();
  p.on('dialog', d => d.accept().catch(() => {}));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await B.signIn(p, WHO);
  await p.evaluate(() => { window.open = () => null; });
  const fs = require('fs'); const SH = fs.readFileSync(ROOT + '/app/sync.js', 'utf8').match(/const SHARED = \[([^\]]+)\]/)[1].match(/'(\w+)'/g).map(x => x.slice(1, -1));
  const views = (await p.evaluate(() => Object.keys(SSApp.VIEWS).filter(v => SSApp.viewOn(v)))).filter(v => !SKIPV.has(v) && !(process.env.ONLY && !process.env.ONLY.split(',').includes(v)));
  const markers = [];
  for (const v of views){
    await p.evaluate(v => { location.hash = '#/' + v; }, v); await p.waitForTimeout(250);
    const nForms = await p.evaluate(() => document.querySelectorAll('main form').length);
    for (let i = 0; i < Math.min(nForms, 4); i++){
      const mk = 'MK' + v + i + 'x' + Math.random().toString(36).slice(2, 6);
      const before = await p.evaluate(() => { const S = SSApp.state(), o = {}; for (const k in S) o[k] = JSON.stringify(S[k]); return o; });
      const did = await p.evaluate(([i, mk]) => {
        const f = document.querySelectorAll('main form')[i]; if (!f) return 'gone';
        if (f.querySelector('input[type=password]') || /sign ?out|delete|remove|start over|wipe/i.test(f.textContent.slice(0, 400)) && !f.querySelector('input[type=text],textarea')) return 'skip';
        let typed = 0;
        f.querySelectorAll('input,textarea,select').forEach(el => {
          if (el.disabled || el.type === 'hidden' || el.type === 'file' || el.type === 'button' || el.type === 'submit') return;
          if (el.tagName === 'SELECT'){ if (!el.value && el.options.length > 1) el.selectedIndex = 1; return; }
          if (el.type === 'checkbox' || el.type === 'radio'){ if (el.required) el.checked = true; return; }
          if (el.type === 'number'){ el.value = el.min && +el.min > 3 ? el.min : '3'; return; }
          if (el.type === 'date'){ el.value = '2026-12-08'; return; }
          if (el.type === 'time'){ el.value = '10:00'; return; }
          if (el.type === 'datetime-local'){ el.value = '2026-12-08T10:00'; return; }
          if (el.type === 'email'){ el.value = 'cust@example.com'; return; }
          if (el.type === 'tel'){ el.value = '7155550100'; return; }
          if (el.type === 'url'){ el.value = 'https://example.com/' + mk; return; }
          if (el.type === 'month'){ el.value = '2026-12'; return; }
          if (el.inputMode === 'numeric' || /isbn|code|barcode|qty|amount|price|\$/i.test((el.name||'') + (el.placeholder||'') + (el.getAttribute('aria-label')||''))){ if (/isbn/i.test((el.name||'') + (el.placeholder||''))){ el.value = '9780000000101'; return; } }
          el.value = (typed++ === 0 ? mk + ' ' : '') + 'test entry'; el.dispatchEvent(new Event('input', {bubbles:true}));
        });
        try { f.requestSubmit(); } catch(e){ return 'err ' + e.message; }
        return typed ? 'typed' : 'notext';
      }, [i, mk]);
      if (did === 'gone' || did === 'skip') continue;
      await p.waitForTimeout(700);
      const after = await p.evaluate(() => { const S = SSApp.state(), o = {}; for (const k in S) o[k] = JSON.stringify(S[k]); return o; });
      const changed = Object.keys(after).filter(k => after[k] !== before[k]);
      const inState = changed.filter(k => after[k].includes(mk));
      markers.push({v, i, mk, did, changed, inState});
    }
  }
  // let everything sync
  await p.waitForTimeout(3000); await p.evaluate(() => SSApp.sync.push()).catch(() => {}); await p.waitForTimeout(3000);
  // where did each marker end up on the server?
  const tables = (await B.q(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`)).rows.map(r => r.table_name);
  const dump = {}; for (const t of tables){ try { dump[t] = JSON.stringify((await B.q(`select * from public."${t}"`)).rows); } catch(e){} }
  const rows = [];
  for (const m of markers){
    const where = Object.keys(dump).filter(t => dump[t].includes(m.mk));
    const devOnly = m.changed.filter(k => !SH.includes(k) && !['tier','site','kioskWho','booksEdit','booksDel','booksDelLoan'].includes(k));
    let verdict;
    if (where.length) verdict = 'SAVED ' + where.map(t => t === 'app_docs' ? 'app_docs' : t).join(',');
    else if (m.inState.some(k => SH.includes(k))) verdict = 'NOT SENT (in shared area ' + m.inState.join(',') + ' but not on server)';
    else if (m.inState.length) verdict = 'DEVICE ONLY (' + m.inState.join(',') + ')';
    else if (devOnly.length) verdict = 'DEVICE ONLY change (' + devOnly.join(',') + ')';
    else if (m.changed.filter(k => SH.includes(k)).length) verdict = 'changed shared ' + m.changed.filter(k => SH.includes(k)).join(',') + ' (no text marker)';
    else verdict = 'no change (form needs more input, or only acts elsewhere)';
    rows.push('#/' + m.v + ' form ' + m.i + ' [' + m.did + ']: ' + verdict);
  }
  console.log(rows.join('\n'));
  console.log('\nsync status:', await p.evaluate(() => (document.querySelector('.syncst')||{}).textContent), '| waiting:', await p.evaluate(() => SSApp.sync.waiting()));
  console.log('page errors:', [...new Set(errs)].slice(0, 15).join(' || '));
  console.log('bridge errors:', [...new Set(B.log.filter(x => x.error).map(x => x.path + ': ' + x.error))].slice(0, 20).join('\n  '));
  await br.close(); await B.pool.end();
})().catch(e => { console.error(e); process.exit(1); });
