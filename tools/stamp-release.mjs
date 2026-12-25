#!/usr/bin/env node
// Marks a new release of the app. Run it last, after every change to a file in app/ (and again after a merge):
//
//   node tools/stamp-release.mjs           raise the number in app/sw.js (CACHE) and write the fingerprint (STAMP)
//   node tools/stamp-release.mjs --check   fail if a file changed since the last stamp (tests/sw-shell-test.js runs this)
//
// STAMP is the SHA-256 of the SHA-256 of every file in SHELL, in order, cut to 16 characters. app/sw.js works out the same
// thing from the copy on a device before it trusts it. Nothing changed: nothing is written.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
const SW = join(APP, 'sw.js');
const sha = data => createHash('sha256').update(data).digest('hex');

const source = readFileSync(SW, 'utf8');
const [, list] = source.match(/const SHELL = \[([\s\S]*?)\];/);
const files = [...list.matchAll(/'([^']+)'/g)].map(m => (m[1] === './' ? './index.html' : m[1]));
const stamp = sha(files.map(f => sha(readFileSync(join(APP, f)))).join('\n')).slice(0, 16);
const [, current] = source.match(/const STAMP = '([^']*)'/);
const [, release] = source.match(/const CACHE = 'shop-steady-v(\d+)'/);

if (stamp === current) console.log(`Release v${release} is stamped (${stamp}, ${files.length} files)`);
else if (process.argv.includes('--check')) {
  console.error('app/ changed since the last stamp. Run: node tools/stamp-release.mjs');
  process.exit(1);
} else {
  const next = Number(release) + 1;
  writeFileSync(SW, source.replace(`shop-steady-v${release}'`, `shop-steady-v${next}'`).replace(`STAMP = '${current}'`, `STAMP = '${stamp}'`));
  console.log(`Stamped release v${next} (${stamp}, ${files.length} files)`);
}
