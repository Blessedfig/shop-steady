// ESLint: catches real mistakes (a name used before it exists, a branch that can never run, a key written twice).
// Layout is Prettier's job, so nothing here is about spaces or commas. See STYLE.md for the house rules.
import { readFileSync, readdirSync } from 'node:fs';
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// The app is plain <script> files with no build step. Each screen hands its public parts to the others on
// `window` (window.SSApp, window.SSOrders, ...). Rather than keep that list by hand, read it from the code:
// every `window.SSName =` (or `W.SSName =`, or `globalThis.Name =` in the browser helper) becomes a known name, so a new module
// never needs a config change. Tests see the same names: they run code inside the page with Playwright.
const sources = ['app', 'app/lib', 'extension'].flatMap(d =>
  readdirSync(d)
    .filter(f => f.endsWith('.js'))
    .map(f => `${d}/${f}`),
);
const shared = {};
for (const f of sources) {
  for (const m of readFileSync(f, 'utf8').matchAll(
    /(?:(?:window|globalThis)\.([A-Z][A-Za-z_]+)|\.(SS[A-Z][A-Za-z]+))\s*=[^=]/g,
  )) {
    shared[m[1] || m[2]] = 'readonly';
  }
}

const rules = {
  // `catch (e) {}` is used on purpose where a missing feature (no storage, no camera) should change nothing.
  'no-empty': ['error', { allowEmptyCatch: true }],
  // Control characters in a regex are on purpose here: they strip hidden characters out of pasted text and links.
  'no-control-regex': 'off',
  // Unused names are shown but do not fail the check yet: the clean-up plan removes them file by file.
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
};

export default [
  {
    ignores: [
      'app/vendor/**',
      'app/art/**',
      'mobile/**',
      'shopify-app/**',
      'supabase/functions/_shared/**',
      'node_modules/**',
      'docs/**',
      '**/*.min.js',
    ],
  },
  js.configs.recommended,
  {
    // The app: browser scripts, one IIFE per file. A few also load in Node for tests (`typeof module` guard).
    files: ['app/**/*.js', 'extension/**/*.js', '*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.webextensions, ...shared, module: 'readonly', require: 'readonly' },
    },
    rules,
  },
  {
    files: ['app/sw.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    // Tests and tools run in Node (CommonJS unless the file is .mjs). Tests also run code inside the page.
    files: ['tests/**/*.{js,mjs}', 'tools/**/*.{js,mjs}', 'app/icons/source/*.js', 'eslint.config.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.browser, ...shared, axe: 'readonly' },
    },
    rules,
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { sourceType: 'module' },
  },
  // Server functions: TypeScript on Supabase Edge Functions (Deno).
  ...tseslint.configs.recommended.map(c => ({ ...c, files: ['supabase/functions/**/*.ts'] })),
  {
    files: ['supabase/functions/**/*.{ts,js}'],
    languageOptions: { sourceType: 'module', globals: { ...globals.browser, Deno: 'readonly' } },
    rules,
  },
  {
    files: ['supabase/functions/**/*.ts'],
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': rules['no-unused-vars'],
      // Webhook and API bodies arrive untyped; `any` at those edges is allowed until each gets a type.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];
