// Run: node tests/golive-log-test.mjs
// The Go live log is public. When a database refuses a change, Postgres puts the value it choked on in the error (a
// customer's phone number, say), so only the HTTP code and the SQLSTATE may be printed. Runs the real workflow step with a
// fake curl, and tools/update-stores.mjs against a fake Supabase. Also: tokens only on the steps that need one.
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'golive-'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const run = (cmd, args, env) => new Promise(done => {
  const p = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env } });
  let o = '';
  p.stdout.on('data', d => (o += d)); p.stderr.on('data', d => (o += d));
  p.on('close', code => done({ code, o }));
});
const ERR = { message: 'Failed to run sql query: ERROR:  23505: could not create unique index "x"\nDETAIL:  Key (phone)=(715-555-0102) is duplicated.\n' };

// ---------- the workflow ----------
const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/go-live.yml'), 'utf8');
const step = name => yml.split(/\n(?= {6}- )/).find(s => s.includes('name: ' + name));
const script = step('Apply the database changes').split('run: |\n')[1].split('\n').filter(l => /^ {10}/.test(l)).map(l => l.slice(10)).join('\n').replaceAll('/tmp/', DIR + '/');
fs.writeFileSync(path.join(DIR, 'curl'), `#!/bin/bash
while [ $# -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done
if [ -n "$out" ]; then cp "$FAKE" "$out"; else cat "$FAKE"; fi
printf "$CODE"
`, { mode: 0o755 });
const go = async (code, body) => {
  fs.writeFileSync(path.join(DIR, 'answer'), typeof body === 'string' ? body : JSON.stringify(body));
  return run('bash', ['-e', '-c', script], { PATH: DIR + ':' + process.env.PATH, FAKE: path.join(DIR, 'answer'), CODE: code, REF: 'r', SUPABASE_ACCESS_TOKEN: 'tok-secret' });
};
let r = await go('400', ERR);
ok(r.code === 1 && /answered 400, SQLSTATE 23505/.test(r.o) && !/715|phone|Key/.test(r.o), 'a refused change prints the two codes and nothing else');
r = await go('502', '<html>715-555-0102</html>');
ok(r.code === 1 && /502, SQLSTATE not given/.test(r.o) && !/715/.test(r.o), 'an answer that is not JSON prints only the HTTP code');
r = await go('201', [{ db_version: 7, applied_at: '2026-12-24' }]);
ok(r.code === 0 && /up to date/.test(r.o) && /Version 7, applied 2026-12-24/.test(r.o), 'a good run still says the version');

const steps = yml.split(/\n(?= {6}- )/), tok = 'SUPABASE_ACCESS_TOKEN: ${{ secrets.';
ok(!steps.some(s => new RegExp('^ {4}env:', 'm').test(s)) && steps.filter(s => s.includes(tok)).length === 4 && !steps.find(s => s.includes('uses: supabase/setup-cli')).includes(tok), 'no job-wide token: only the four steps that talk to Supabase hold one');

// ---------- every other store ----------
const server = http.createServer((q, a) => { a.writeHead(400, { 'Content-Type': 'application/json' }); a.end(JSON.stringify(ERR)); });
await new Promise(d => server.listen(0, '127.0.0.1', d));
const stores = path.join(DIR, 'stores'); fs.mkdirSync(stores);
fs.writeFileSync(path.join(stores, 'maple-42.json'), JSON.stringify({ code: 'maple-42', url: 'https://' + 'a'.repeat(20) + '.supabase.co' }));
const env = { STORES_DIR: stores, SUPABASE_API: 'http://127.0.0.1:' + server.address().port, SUPABASE_ACCESS_TOKEN: 't', NO_PROXY: '127.0.0.1' };
r = await run(process.execPath, ['tools/update-stores.mjs', '--apply'], env);
ok(r.code === 1 && /Stopped at maple-42: HTTP 400, SQLSTATE 23505/.test(r.o) && !/715|phone/.test(r.o), 'update-stores prints the store code and the two codes');
r = await run(process.execPath, ['tools/update-stores.mjs', '--apply', '--details'], env);
ok(r.code === 1 && /715-555-0102/.test(r.o), '--details, by hand on your own computer, shows the words');
server.close();
fs.rmSync(DIR, { recursive: true, force: true });
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
