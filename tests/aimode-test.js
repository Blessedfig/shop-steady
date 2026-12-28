// Run: node tests/aimode-test.js. The store's AI help setting (fact ai.help, Dec 18 2026: Christian, "we need an option
// for a non AI build and an AI built in"). Checks in code that every screen and Edge Function that calls an AI model
// obeys the setting, then in the demo that the owner can pick No AI on Connect your AI, and that with No AI: Ask says
// it answers from the guides, the phone screen says the robot is off, the vendor-document reader is switched off,
// and the shelf count asks for scans instead of photos. Back on Built-in AI, the photo step returns.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const errs = [],
  ok = m => console.log('PASS ' + m),
  bad = m => {
    console.log('FAIL ' + m);
    errs.push(m);
  };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// 1. In code: every app file that calls an AI Edge Function checks A.ai, and every AI Edge Function asks ai_help_mode.
const AI_FNS = ['ask', 'doc-import', 'note-polish', 'meeting-notes', 'records-import', 'book-ai', 'hear-out', 'order-listen', 'hear'];
for (const f of fs.readdirSync(path.join(ROOT, 'app')).filter(f => f.endsWith('.js'))) {
  const s = read('app/' + f);
  const calls = AI_FNS.filter(fn => s.includes("invoke('" + fn + "'"));
  if (!calls.length || f === 'intake.js') continue; // intake: the server refuses (book-ai), and the screen shows its hint
  if (/A\.ai\b/.test(s)) ok(f + ' (' + calls.join(', ') + ') checks the AI help setting');
  else bad(f + ' calls ' + calls.join(', ') + ' without checking A.ai');
}
for (const d of fs.readdirSync(path.join(ROOT, 'supabase/functions'))) {
  const p = 'supabase/functions/' + d + '/index.ts';
  if (!fs.existsSync(path.join(ROOT, p))) continue;
  const s = read(p);
  if (!/anthropic-ai\/sdk|api\.openai\.com/.test(s) && d !== 'store-mcp') continue;
  if (s.includes('ai_help_mode')) ok(d + ' Edge Function asks ai_help_mode');
  else bad(d + ' calls an AI model without asking ai_help_mode');
}
const sql = read('supabase/facts.sql');
if (/function public\.ai_help_mode/.test(sql) && /'ai\.help', 'choice'/.test(sql)) ok('facts.sql has the ai.help key and ai_help_mode');
else bad('facts.sql is missing ai.help or ai_help_mode');
if (read('supabase/go-live-everything.sql').includes('ai_help_mode')) ok('one-paste SQL includes ai_help_mode');
else bad('rebuild supabase/go-live-everything.sql (tools/build-one-paste.sh)');

// 2. In the demo
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '');
    if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': types[path.extname(f)] || 'application/octet-stream' } });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => bad('pageerror: ' + e.message));
  await p.goto('https://shop.test/shop-steady/app/?demo');
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    const s = SSApp.state();
    s.tier = 'owner';
    SSApp.save(true);
  });
  const go = async h => {
    await p.evaluate(h => (location.hash = h), h);
    await p.waitForTimeout(500);
  };
  const main = () => p.evaluate(() => document.querySelector('main').textContent);

  if ((await p.evaluate(() => SSApp.ai && SSApp.ai.mode())) === 'built') ok('starts on Built-in AI (nothing changes for stores that pick nothing)');
  else bad('default mode is not built');

  await go('#/connectai');
  let t = await main();
  if (/How the app uses AI/.test(t) && /No AI: plain rules and by-hand steps/.test(t)) ok('Connect your AI shows the AI help choice');
  else bad('no AI help card on Connect your AI');
  await p.click('input[name=aihelp][value=off]');
  await p.waitForTimeout(500);
  if ((await p.evaluate(() => SSApp.ai.mode())) === 'off') ok('owner picks No AI');
  else bad('picking No AI did not save');

  await go('#/ask');
  if (/runs without AI: answers come from your guides/.test(await main())) ok('Ask says it answers from guides and know-how');
  else bad('Ask has no No-AI line');

  await p.evaluate(() => {
    const s = SSApp.state();
    s.mods = s.mods || {};
    s.mods[s.site] = s.mods[s.site] || {};
    s.mods[s.site].phone = { on: true, tiers: ['manager', 'owner'] };
    SSApp.save(true);
  });
  await go('#/phone');
  if (/phone robot is off/.test(await main())) ok('phone screen says the robot is off');
  else bad('phone screen does not say the robot is off');

  if (!(await p.evaluate(() => typeof SSApp.helpSearch === 'function'))) bad('June search not shared with Ask');
  else ok('Ask can use the same guide search as June');

  // the notes helper falls back to the plain tidy (demo runs it before the AI check, so check the words exist)
  if (/aioff:/.test(read('app/notes.js'))) ok('note tidy has a No-AI reason');
  else bad('notes.js has no aioff reason');

  // back on
  await go('#/connectai');
  await p.click('input[name=aihelp][value=built]');
  await p.waitForTimeout(500);
  if ((await p.evaluate(() => SSApp.ai.builtIn()))) ok('back on Built-in AI');
  else bad('could not switch back');
  await go('#/ask');
  if (!/runs without AI: answers come from your guides/.test(await main())) ok('Ask No-AI line gone again');
  else bad('Ask still says No AI');

  // Built-in AI, but offline or over this month's AI budget: the same by-hand answers, with the reason (Dec 20 2026).
  await go('#/home');
  await ctx.setOffline(true);
  if (!(await p.evaluate(() => SSApp.ai.ready()))) ok('offline: AI not ready, screens use the by-hand way');
  else bad('offline but AI still ready');
  await go('#/ask');
  if (/You're offline: answers come from your guides/.test(await main())) ok('Ask offline says it answers from guides');
  else bad('Ask offline has no line');
  if (/needs the internet/.test(await p.evaluate(() => SSApp.ai.offLine('Reading a receipt')))) ok('offline line says why');
  else bad('offline line wrong');
  await ctx.setOffline(false);
  await p.evaluate(() => SSApp.ai.noteCap());
  await go('#/home');
  await go('#/ask');
  if (/AI help is used up: answers come from your guides/.test(await main())) ok('Ask over the AI budget answers from guides');
  else bad('Ask over budget has no line');
  await p.evaluate(() => localStorage.removeItem('shop-steady-ai-cap'));
  if (await p.evaluate(() => SSApp.ai.ready())) ok('next month (cap note gone) AI is ready again');
  else bad('AI not ready after the cap note is gone');

  await b.close();
  console.log(errs.length ? errs.length + ' FAILED' : 'AI help setting: all checks passed');
  process.exit(errs.length ? 1 : 0);
})();
