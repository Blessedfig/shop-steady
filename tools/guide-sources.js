// Lists every how-to guide with the pages its steps were checked against, so the monthly re-check
// (docs/GUIDES-RECHECK.md) and the link check (.github/workflows/guides-check.yml) know what to look at.
//   node tools/guide-sources.js            JSON: [{id, name, checked, ageDays, urls, steps}]
//   node tools/guide-sources.js --links    check every URL; exit 1 if any page is gone (404/410 or no such site)
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'app', 'guides-data.js'), 'utf8');
const win = { DESK_CONFIG: { supabaseUrl: 'https://YOUR-PROJECT.supabase.co' } };
vm.runInNewContext(src, {
  window: win,
  document: { createElement: () => ({ append() {}, setAttribute() {}, style: {}, classList: { add() {} } }) },
});
const D = win.SSGuideData;
const stepText = st =>
  typeof st === 'string' ? st : st.t + (st.path ? ' [' + st.path.join(' > ') + ']' : '') + (st.url ? ' ' + st.url : '');
const today = Date.now();
const list = Object.entries(D.guides).map(([id, g]) => {
  const urls = new Set(
    [
      ...(g.sources || []),
      g.apply && g.apply.url,
      g.site && g.site.url,
      ...(g.steps || []).concat(...(g.more || []).map(m => m.steps || [])).map(st => st && st.url),
    ].filter(u => u && /^https?:/.test(u)),
  );
  return {
    id,
    name: g.name,
    checked: g.checked || null,
    ageDays: g.checked ? Math.floor((today - Date.parse(g.checked + 'T12:00:00')) / 864e5) : null,
    urls: [...urls],
    steps: (g.steps || [])
      .map(stepText)
      .concat(...(g.more || []).map(m => (m.steps || []).map(st => m.t + ': ' + stepText(st)))),
    unsure: g.unsure || [],
  };
});
if (!process.argv.includes('--links')) {
  console.log(JSON.stringify(list, null, 2));
  return;
}
(async () => {
  const gone = [],
    odd = [];
  const all = [...new Set(list.flatMap(g => g.urls.map(u => u)))];
  for (const u of all) {
    try {
      const r = await fetch(u, {
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
        headers: { 'user-agent': 'Mozilla/5.0 (link check)' },
      });
      if (r.status === 404 || r.status === 410) gone.push(r.status + ' ' + u);
      else if (r.status >= 400) odd.push(r.status + ' ' + u);
    } catch (e) {
      const c = (e.cause && e.cause.code) || e.name;
      if (c === 'ENOTFOUND') gone.push('no such site ' + u);
      else odd.push(c + ' ' + u);
    }
  }
  const who = u =>
    list
      .filter(g => g.urls.includes(u.split(' ').pop()))
      .map(g => g.id)
      .join(', ');
  console.log(all.length + ' links checked.');
  if (odd.length)
    console.log(
      'Could not read (sites often block robots; check by hand if a guide looks wrong):\n' +
        odd.map(x => '  ' + x + '  (' + who(x) + ')').join('\n'),
    );
  if (gone.length) {
    console.log('GONE, fix these guides:\n' + gone.map(x => '  ' + x + '  (' + who(x) + ')').join('\n'));
    process.exit(1);
  }
})();
