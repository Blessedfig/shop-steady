// The kinds of business (app/biztypes-data.js): every kind is complete enough to show in the picker, every "full" kind
// has its whole "What it takes" page with a source on each number, and old store type ids still work.
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..', 'app');
const ctx = {window:{}}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(APP, 'data.js'), 'utf8').replace('window.APP_DATA =', 'window.APP_DATA ='), ctx);
vm.runInContext(fs.readFileSync(path.join(APP, 'biztypes-data.js'), 'utf8'), ctx);
const D = ctx.window.APP_DATA, T = D.BUSINESS_TYPES; let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const fams = D.BIZ.FAMILIES.map(f => f[0]);
const ids = Object.keys(T);
if (ids.length < 20) fail('only ' + ids.length + ' kinds');
['bookstore', 'retail', 'cafe', 'services'].forEach(id => { if (!T[id]) fail('old id gone: ' + id); });
D.SITES.forEach(s => { if (!T[s.type]) fail('sample site type missing: ' + s.type); });
ids.forEach(id => { const t = T[id];
  if (t.id !== id) fail(id + ': id');
  ['name', 'ic', 'fam', 'base', 'depth'].forEach(k => { if (!t[k]) fail(id + ': no ' + k); });
  if (!fams.includes(t.fam)) fail(id + ': unknown family ' + t.fam);
  if (!Array.isArray(t.modules) || !t.modules.length) fail(id + ': no tools');
  if (!t.tiers || !t.tiers.staff || !t.tiers.owner) fail(id + ': role names');
  ['thing', 'things', 'place', 'ready'].forEach(k => { if (!(t.words || {})[k]) fail(id + ': word ' + k); });
  if (id !== 'bookstore' && !t.hide.includes('wantbook')) fail(id + ': book tools not hidden');
  if (!t.plan || !t.plan.line) fail(id + ': no plan line');
  if (t.depth === 'full'){ const p = t.plan;
    ['day', 'open', 'money', 'vendors', 'hard'].forEach(k => { if (!(p[k] || []).length) fail(id + ': full kind without ' + k); });
    if (!p.hire || !p.checked) fail(id + ': hire/checked');
    (p.money || []).forEach(m => { if (m.length !== 5 || !m[2] || !['strong','solid','rough','owner'].includes(m[4])) fail(id + ': money row ' + m[0]);
      if (m[4] !== 'owner' && m[4] !== 'rough' && !/^https:\/\//.test(m[3])) fail(id + ': no link for ' + m[0]); });
    if (id !== 'bookstore' && !(t.checklists && t.checklists.open.length && t.checklists.close.length)) fail(id + ': checklists');
  } });
// Modules that add themselves to every kind must reach the new kinds too (shared tools list).
T.retail.modules.push('zz-test'); if (!T.games.modules.includes('zz-test')) fail('tools list not shared with base kind');
const jobIds = new Set(); D.TYPE_JOBS.forEach(j => { if (j.length !== 8 || !T[j[7][0]]) fail('job ' + j[0]); if (jobIds.has(j[0])) fail('job twice ' + j[0]); jobIds.add(j[0]); });
console.log(ids.length + ' kinds (' + ids.filter(i => T[i].depth === 'full').length + ' full), ' + D.TYPE_JOBS.length + ' starter jobs, ' + bad + ' problems');
process.exit(bad ? 1 : 0);
