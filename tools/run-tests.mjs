#!/usr/bin/env node
// One command for every test: `npm test`. Finds the tests by name, so a new tests/<feature>-test.js runs without
// anyone adding it to a list. Runs them one after another and prints a summary at the end.
//
//   npm test                    every feature test, then every screen at every level (tests/e2e-smoke.js)
//   npm test -- listorder bills only tests whose name contains one of these words
//
// Not included, because they need more than Node: the database check (`sudo bash tests/sql-apply.sh`, needs
// Postgres and root) and the accessibility check (tests/a11y.js, needs the site served on localhost:8765).
// Browser tests need Playwright with Chromium (`npm install --no-save playwright && npx playwright install chromium`).
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TESTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests');
const only = process.argv.slice(2);
const files = readdirSync(TESTS)
  .filter(f => /-test\.(js|mjs)$/.test(f))
  .sort()
  .concat('e2e-smoke.js') // the longest, so it runs last
  .filter(f => !only.length || only.some(w => f.includes(w)));

const failed = [];
for (const f of files) {
  // Server-function tests load the TypeScript source directly.
  const flags = f.endsWith('-fn-test.mjs') ? ['--experimental-strip-types', '--no-warnings'] : [];
  // wait-again.js also keeps every test browser away from the real store.
  const started = Date.now();
  const run = spawnSync(process.execPath, ['--require', join(TESTS, 'wait-again.js'), ...flags, join(TESTS, f)], {
    encoding: 'utf8',
  });
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (run.status === 0) console.log(`  ok    ${f} (${secs}s)`);
  else {
    failed.push(f);
    console.log(`  FAIL  ${f} (${secs}s)`);
    const out = (run.stdout + run.stderr).split('\n').filter(l => !/^PASS\b/.test(l));
    console.log(
      out
        .slice(-15)
        .map(l => '        ' + l)
        .join('\n'),
    );
  }
}
console.log(`\n${files.length - failed.length} of ${files.length} test files passed.`);
if (failed.length) {
  console.log('Re-run just these: npm test -- ' + failed.map(f => f.replace(/\.(m?js)$/, '')).join(' '));
  process.exit(1);
}
