// Puts the bots' scores into one table (docs/improve/ANCHORS.md says how to read it).
//   node tests/playtest/score.js <reports folder> [last wave's folder]
// A folder holds <id>.md files (the lead's summaries) or <id>/report.md (the bots' own reports).
const fs = require('fs'), path = require('path');
const P = require('./personas.js');
const KEYS = [['I', /intuitive/], ['T', /teaches/], ['F', /feels good/], ['D', /dead end/], ['Tr', /trust/]];
const WEIGHT = {new:0.3, lived:0.3, mgr:0.15, staff:0.25}; // fixed: never change them between waves
const r1 = n => Math.round(n * 10) / 10;

function read(dir){
  const out = {};
  if (!dir || !fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)){
    const file = f.endsWith('.md') ? path.join(dir, f) : path.join(dir, f, 'report.md');
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) continue;
    const s = fs.readFileSync(file, 'utf8'), id = f.replace(/\.md$/, ''), r = parse(s);
    if (r) out[id] = r;
  }
  return out;
}
// "Scores 6/6/6/6/5" (summaries) or "- Intuitive: 6." lines (full reports). Expert measures: "...: 6/10".
function parse(s){
  let five = null;
  const m = /Scores?\s*:?\s*(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)/i.exec(s);
  if (m) five = m.slice(1, 6).map(Number);
  else {
    const got = KEYS.map(([, re]) => { const line = s.split('\n').find(l => /^\s*[-*]/.test(l) && re.test(l.toLowerCase()) && /:\s*\**\s*\d/.test(l));
      const n = line && /:\s*\**\s*(\d+(?:\.\d+)?)/.exec(line); return n ? +n[1] : null; });
    if (got.every(x => x != null)) five = got;
  }
  const experts = [];
  s.split('\n').forEach(l => { const e = /\*\*([^*:]+):\s*(\d+(?:\.\d+)?)\/10/.exec(l) || /Expert[^:]*:\s*([^0-9]*?)\s*(\d+(?:\.\d+)?)\b/.exec(l);
    if (e && /expert|\/10/i.test(l)) experts.push((e[1] || 'expert').trim() + ' ' + e[2]); });
  return five ? {five, avg:r1(five.reduce((a, b) => a + b, 0) / 5), experts} : null;
}
// the same bot last time: the same id, else the persona it was copied from ("from", or "same as wave 10 zv335")
const prior = (id, before) => { const p = P[id] || {}, same = /same as wave \d+ (\w+)/.exec(p.who || '');
  return [id, p.from, same && same[1]].find(x => x && before[x]); };
const groupOf = id => { const p = P[id] || {}; if (p.anchor) return p.anchor; return (p.week || []).some(w => /Expert measure/.test(w)) ? 'expert' : '-'; };

function table(now, before){
  const rows = ['| Bot | Group | I | T | F | D | Tr | Avg | Last | Change |', '|---|---|---|---|---|---|---|---|---|---|'];
  const ids = Object.keys(now).sort();
  ids.forEach(id => { const r = now[id], was = prior(id, before), b = was && before[was];
    rows.push('| ' + [id, groupOf(id)].concat(r.five, r.avg, b ? b.avg + (was !== id ? ' (' + was + ')' : '') : '', b ? (r.avg - b.avg >= 0 ? '+' : '') + r1(r.avg - b.avg) : '').join(' | ') + ' |'); });
  // panel: anchors only, each group's average times its weight (groups with no report are left out and the rest scaled)
  const groups = {};
  ids.filter(id => WEIGHT[groupOf(id)]).forEach(id => (groups[groupOf(id)] = groups[groupOf(id)] || []).push(now[id].avg));
  const w = Object.keys(groups).reduce((a, g) => a + WEIGHT[g], 0);
  if (w) rows.push('', 'Panel average (fixed weights): ' + r1(Object.entries(groups).reduce((a, [g, l]) => a + WEIGHT[g] * l.reduce((x, y) => x + y, 0) / l.length, 0) / w)
    + (w < 0.999 ? ' (only ' + Object.keys(groups).join(', ') + ' reported)' : ''));
  const ex = ids.filter(id => now[id].experts.length);
  if (ex.length) rows.push('', 'Expert measures (kept apart):', ...ex.map(id => '- ' + id + ': ' + now[id].experts.join('; ')));
  return rows.join('\n');
}
module.exports = {parse, read, table, WEIGHT};
if (require.main === module){
  const [dir, last] = process.argv.slice(2);
  if (!dir) { console.error('usage: node tests/playtest/score.js <reports folder> [last wave\'s folder]'); process.exit(1); }
  console.log(table(read(dir), read(last)));
}
