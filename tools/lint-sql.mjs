#!/usr/bin/env node
// Database file checks: the house rules every supabase/*.sql file follows (see STYLE.md, "SQL").
// Plain text rules, no database needed, so they run in a second on every pull request.
//
//   1. Safe to run twice: `create table if not exists`, `create or replace function`, and every
//      `create policy` has a `drop policy if exists` for the same name just before it.
//   2. Locked down: every table a file creates has row level security turned on in some file.
//   3. No search-path tricks: every `security definer` function pins its `search_path`.
//   4. Says what it is: the file opens with a `--` comment.
//
// Usage: node tools/lint-sql.mjs [file ...]   (no files = every part file in supabase/)
// Exit code 1 if any rule fails. Built bundles (go-live*.sql) are checked through their parts.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const SB = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase');
const BUNDLES = /^go-live/;
const allParts = readdirSync(SB)
  .filter(f => f.endsWith('.sql') && !BUNDLES.test(f))
  .map(f => join(SB, f));
const files = process.argv.length > 2 ? process.argv.slice(2) : allParts;

// Comments and quoted text are blanked out (kept the same length, so line numbers stay right)
// before any rule looks at the code. Dollar-quoted bodies stay: functions live there.
function codeOnly(sql) {
  return sql
    .replace(/--[^\n]*/g, m => ' '.repeat(m.length))
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/'(?:[^']|'')*'/g, m => "'" + m.slice(1, -1).replace(/[^\n]/g, ' ') + "'");
}
const lineOf = (text, at) => text.slice(0, at).split('\n').length;
const ident = '(?:"[^"]+"|[\\w.]+)';

// Rule 2 looks across every part file: a table may be created in one file and locked in another.
const rlsOn = new Set();
for (const f of allParts) {
  for (const m of codeOnly(readFileSync(f, 'utf8'))
    .toLowerCase()
    .matchAll(
      new RegExp(
        `alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?(${ident})\\s+enable\\s+row\\s+level\\s+security`,
        'g',
      ),
    ))
    rlsOn.add(m[1].replace(/^public\./, '').replace(/"/g, ''));
}

const problems = [];
for (const file of files) {
  const raw = readFileSync(file, 'utf8');
  const code = codeOnly(raw).toLowerCase();
  const say = (at, msg) => problems.push(`${basename(file)}:${lineOf(code, at)}  ${msg}`);

  if (!/^\s*--/.test(raw)) say(0, 'start the file with a -- comment that says what it is for');

  for (const m of code.matchAll(
    new RegExp(`create\\s+(?:unlogged\\s+)?table\\s+(if\\s+not\\s+exists\\s+)?(${ident})`, 'g'),
  )) {
    const name = m[2].replace(/^public\./, '').replace(/"/g, '');
    if (!m[1]) say(m.index, `create table ${name}: add "if not exists" so the file can run twice`);
    if (name.includes('.') && !name.startsWith('public.')) continue; // other schemas (e.g. storage) manage their own
    if (!rlsOn.has(name))
      say(m.index, `table ${name}: turn on row level security (alter table ${name} enable row level security)`);
  }
  for (const m of code.matchAll(/create\s+(or\s+replace\s+)?function\s+([\w."]+)/g)) {
    if (!m[1]) say(m.index, `function ${m[2]}: use "create or replace function" so the file can run twice`);
  }
  for (const m of code.matchAll(new RegExp(`create\\s+policy\\s+(${ident})\\s+on\\s+(${ident})`, 'g'))) {
    const before = code.slice(Math.max(0, m.index - 600), m.index);
    const name = m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!new RegExp(`drop\\s+policy\\s+if\\s+exists\\s+${name}\\s+on`).test(before))
      say(m.index, `policy ${m[1]}: put "drop policy if exists ${m[1]} on ${m[2]};" just before it`);
  }
  // Each function definition: from "create or replace function" to the end of its dollar-quoted body and options.
  for (const m of code.matchAll(
    /create\s+(?:or\s+replace\s+)?function\s+([\w."]+)[\s\S]*?(\$[a-z_]*\$)[\s\S]*?\2[^;]*;/g,
  )) {
    const def = m[0];
    if (/security\s+definer/.test(def) && !/set\s+search_path/.test(def))
      say(m.index, `function ${m[1]}: security definer needs "set search_path = public" (or pg_catalog, public)`);
  }
}

if (problems.length) {
  console.log(problems.join('\n'));
  console.log(`\n${problems.length} database rule${problems.length === 1 ? '' : 's'} to fix (see STYLE.md, "SQL").`);
  process.exit(1);
}
console.log(`SQL house rules: ${files.length} files OK`);
