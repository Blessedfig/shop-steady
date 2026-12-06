// Writes the list of stored facts from app/facts-data.js into supabase/facts.sql (between the FACT KEYS markers),
// so the database checks exactly the facts and types the app knows. Run after editing app/facts-data.js:
//   node tools/build-facts-sql.js          (writes the file)
//   node tools/build-facts-sql.js --check  (exits 1 if supabase/facts.sql is out of date; tests/facts-test.js runs this)
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const root = path.join(__dirname, '..'),
  sqlPath = path.join(root, 'supabase/facts.sql');
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(root, 'app/facts-data.js'), 'utf8'), { window: win });
const D = win.SSFactsData;
const q = s => (s == null ? 'null' : "'" + String(s).replace(/'/g, "''") + "'");
const rows = D.STORED.map(k => {
  const f = D.FACTS[k];
  const opts = f.kind === 'choice' ? 'array[' + f.opts.map(o => q(o[0])).join(',') + ']' : 'null';
  return (
    '  (' +
    [q(k), q(f.kind), q(f.see), q(f.t), opts, f.min == null ? 'null' : f.min, f.max == null ? 'null' : f.max].join(
      ', ',
    ) +
    ')'
  );
});
const block =
  '-- BEGIN FACT KEYS (written by tools/build-facts-sql.js from app/facts-data.js; edit there, then rebuild)\n' +
  'insert into public.store_fact_keys (key, kind, see, label, opts, min_v, max_v) values\n' +
  rows.join(',\n') +
  '\non conflict (key) do update set kind = excluded.kind, see = excluded.see, label = excluded.label, opts = excluded.opts, min_v = excluded.min_v, max_v = excluded.max_v;\n-- END FACT KEYS';
const cur = fs.readFileSync(sqlPath, 'utf8');
const next = cur.replace(/-- BEGIN FACT KEYS[\s\S]*?-- END FACT KEYS/, block);
if (process.argv.includes('--check')) {
  if (next !== cur) {
    console.error('supabase/facts.sql is out of date: run node tools/build-facts-sql.js');
    process.exit(1);
  }
  console.log('facts.sql keys are current (' + rows.length + ')');
} else {
  fs.writeFileSync(sqlPath, next);
  console.log('wrote ' + rows.length + ' fact keys into supabase/facts.sql');
}
