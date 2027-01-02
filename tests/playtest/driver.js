// Bot playtest driver (Dec 9 2026). Holds one signed-in browser for one persona and takes plain commands over
// a local port, so an AI agent (or a person) can use the real app the way a user would: look at the screen,
// tap what they see, type into what they see. It never reads the app's code or jumps to hidden addresses.
//
//   node tests/playtest/driver.js <persona-id>        (start; keep running in the background)
//   node tests/playtest/pt.js <persona-id> look       (then send commands, see pt.js)
//
// Data: local Postgres from tests/data-safety/db.sh (database per persona, see run.sh). Never live data.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.YEAR_APP || path.resolve(__dirname, '../..'); // YEAR_APP: play another copy of the app
const PERSONAS = require('./personas.js');
const id = process.argv[2]; let P = PERSONAS[id];
if (!P) { console.error('unknown persona ' + id + '; one of: ' + Object.keys(PERSONAS).join(', ')); process.exit(1); }
process.env.PGDATABASE = process.env.PGDATABASE || P.db || 'pt_' + id;
// A persona in the year-long store (tests/year): the day comes from that store's made-up clock, shared by every device and
// the database, and moves when the year moves.
const YEAR = P.year ? (P.yearDir || process.env.YEAR_DIR || '/var/tmp/stube-year') : '';
if (YEAR) process.env.STUBE_PORT = process.env.STUBE_PORT || fs.readFileSync(YEAR + '/port', 'utf8').trim();
const B = require('../data-safety/bridge.js');
let yearOff = null; // milliseconds between the made-up day and the real one
const yearNow = () => Date.now() + yearOff;
async function yearSync(){ const o = Math.round(parseFloat(fs.readFileSync(YEAR + '/clock', 'utf8')) * 1000); if (o === yearOff) return; const first = yearOff === null; yearOff = o; B.world.now = yearNow;
  if (!first) for (const x of [page, ...Object.values(devs).map(d => d.page)]) if (x) await x.clock.setSystemTime(yearNow()).catch(() => {}); }
const OUT = path.join(__dirname, 'out', id); fs.mkdirSync(OUT, {recursive:true});
const PORT = Number(process.env.PT_PORT || P.port);
const DEVICES = {phone:{mobile:true, viewport:{width:390, height:844}}, tablet:{mobile:true, viewport:{width:820, height:1180}}, laptop:{mobile:false, viewport:{width:1366, height:800}}};
const devs = {}; let cur = 'main';
let br, ctx, page, n = 0, errs = [], shots = 0;
const log = o => fs.appendFileSync(path.join(OUT, 'steps.jsonl'), JSON.stringify(Object.assign({t:new Date().toISOString(), n}, o)) + '\n');

const T0 = Date.now(); // when this driver started: the persona's clock runs from P.clock since then
async function open(fresh){
  if (ctx) await ctx.close().catch(() => {});
  if (YEAR) await yearSync();
  ctx = await B.newDevice(br, ROOT, Object.assign(YEAR ? {timezoneId:'America/Chicago'} : {}, P.device.mobile ? {viewport:P.device.viewport, hasTouch:true, isMobile:true, deviceScaleFactor:1} : {viewport:P.device.viewport}));
  page = await ctx.newPage();
  // A persona with bigText:true reads at the phone's largest text size (about 150%).
  if (P.bigText) await page.addInitScript(() => { const st = () => { const e = document.createElement('style'); e.textContent = 'html{font-size:160% !important}'; document.head.appendChild(e); }; if (document.head) st(); else document.addEventListener('DOMContentLoaded', st); });
  // A persona can start at a time of day (P.clock = 'HH:MM', today): the app's clock starts there and runs on.
  // The clock keeps running across reopen/newdevice (it used to jump back to P.clock, so a punch made "before" now
  // looked like the future: "Clock times have to be for right now", and newer saves looked older).
  if (YEAR) await page.clock.install({time:yearNow()});
  else if (P.clock){ const d = new Date(); const [hh, mm] = P.clock.split(':').map(Number); d.setHours(hh, mm, 0, 0); await page.clock.install({time:new Date(+d + (Date.now() - T0))}); }
  page.on('dialog', async d => { errs.push('[browser pop-up ' + d.type() + '] ' + d.message()); log({dialog:d.message()}); d.type() === 'prompt' ? await d.accept(P.promptAnswer || '') : await d.accept(); });
  page.on('pageerror', e => { errs.push('[page error] ' + e.message); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('[console] ' + m.text().slice(0, 200)); });
  await B.signIn(page, P.email, '#/home');
  if (P.setupDevice) await page.evaluate(P.setupDevice).catch(e => errs.push('setup ' + e.message));
  await page.waitForTimeout(800);
}

// What a person can see: headings, short text, toasts, and every visible control numbered.
async function look(full){
  return page.evaluate(full => {
    const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[hidden]'); };
    const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
    document.querySelectorAll('[data-pt]').forEach(e => e.removeAttribute('data-pt'));
    const lines = []; let k = 0;
    const label = el => {
      if (el.labels && el.labels[0]) return el.labels[0].innerText.trim();
      const l = el.closest('label'); if (l) return l.innerText.trim();
      return el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title') || el.name || '';
    };
    const ctrls = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), textarea, select, [role=button], summary, [onclick], [tabindex="0"]')].filter(vis);
    // Fixw30 (anchor 18): the app can redraw the screen between a look and the next command (a sync landing). A person
    // just taps the same box in its new copy; the driver used to say "No item N" and bots reported typing "lost".
    // Each number keeps what it was (kind, label, which one of that label), so the same control is found again.
    const words = x => (/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) ? label(x) : (x.innerText || x.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()).slice(0, 80);
    const sigOf = (el, list) => { const w = words(el); return el.tagName + '|' + (el.type || '') + '|' + w + '#' + list.filter(x => x.tagName === el.tagName && x.type === el.type && words(x) === w).indexOf(el); };
    const CTRL = 'a[href], button, input:not([type=hidden]), textarea, select, [role=button], summary, [onclick], [tabindex="0"]';
    window.__ptSig = {}; window.__ptFind = sig => { const all = [...document.querySelectorAll(CTRL)].filter(vis); return all.find(x => sigOf(x, all) === sig) || null; };
    const seen = new Set();
    for (const el of ctrls){
      if (seen.has(el)) continue; seen.add(el);
      if (!full && !onScreen(el)) continue;
      // inside a closed <details> it isn't shown (round 8 bots read those as wordless buttons)
      { const dt = el.closest('details:not([open])'); if (dt && !el.closest('summary')) continue; }
      if (!el.getClientRects().length) continue;
      const tag = el.tagName.toLowerCase(); k++; el.setAttribute('data-pt', k); window.__ptSig[k] = sigOf(el, ctrls);
      let d;
      if (tag === 'input' || tag === 'textarea'){
        const t = el.type || 'text';
        if (t === 'checkbox' || t === 'radio') d = `[${t}${el.checked ? ' ✓' : ''}] ${label(el).slice(0, 90)}`;
        else if (t === 'file') d = `[file picker] ${label(el).slice(0, 80)}`;
        else d = `[${tag === 'textarea' ? 'text box' : t + ' field'}] ${label(el).slice(0, 80)}${el.value ? ' = "' + el.value.slice(0, 120) + '"' : ''}`;
      } else if (tag === 'select'){
        d = `[dropdown] ${label(el).slice(0, 60)} = "${(el.selectedOptions[0] || {}).text || ''}" options: ${[...el.options].slice(0, 12).map(o => o.text.trim()).join(' | ')}`;
      } else {
        const tx = (el.innerText || el.getAttribute('aria-label') || el.title || '').replace(/\s+/g, ' ').trim();
        d = `[${tag === 'a' ? 'link' : 'button'}${el.disabled ? ', greyed out' : ''}] ${tx.slice(0, 90) || '(no words: ' + (el.className || tag) + ')'}`;
      }
      lines.push(`  ${k}. ${d}`);
    }
    // fixw40 (r09, r11): the top bar's Store / View as / Help dropdowns sit under ☰ Menu on a phone, so bots never saw
    // them. Listed last (numbers above stay the same), with where they are; "choose" opens the menu first.
    for (const el of document.querySelectorAll('header select')){
      if (el.hasAttribute('data-pt')) continue;
      const lb = el.closest('label'); if (lb && (lb.hidden || getComputedStyle(lb).display === 'none')) continue;
      if (!el.options.length) continue;
      k++; el.setAttribute('data-pt', k);
      lines.push(`  ${k}. [dropdown${vis(el) ? '' : ', under ☰ Menu'}] ${(el.getAttribute('aria-label') || label(el)).slice(0, 60)} = "${(el.selectedOptions[0] || {}).text || ''}" options: ${[...el.options].slice(0, 12).map(o => o.text.trim()).join(' | ')}`);
    }
    const text = [];
    const main = document.querySelector('#app:not([hidden])') || document.body;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT);
    let node; const took = new Set();
    while ((node = walker.nextNode())){
      // fixw40: LEGEND too (quiz questions are legends); words inside a closed <details> are not shown, only its summary
      if (!/^(H1|H2|H3|H4|P|LI|SPAN|DIV|SMALL|STRONG|B|EM|TD|TH|SUMMARY|LABEL|LEGEND|FIGCAPTION|BLOCKQUOTE)$/.test(node.tagName)) continue;
      if (!vis(node) || (!full && !onScreen(node))) continue;
      { const dt = node.closest('details:not([open])'); if (dt && !node.closest('summary')) continue; }
      const own = [...node.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent).join(' ').replace(/\s+/g, ' ').trim();
      if (!own || own.length < 2 || took.has(own)) continue; took.add(own);
      const pre = /^H[1-4]$/.test(node.tagName) ? '# ' : '';
      text.push(pre + own.slice(0, 220));
    }
    const toasts = [...document.querySelectorAll('.toast, [role=status], [role=alert]')].filter(vis).map(t => t.innerText.trim()).filter(Boolean);
    const sc = document.scrollingElement;
    return [`Screen: ${document.title}  (scrolled ${Math.round(sc.scrollTop)} of ${Math.max(0, sc.scrollHeight - innerHeight)}px${full ? ', whole page' : ', visible part only'})`,
      toasts.length ? 'Messages popping up: ' + toasts.join(' / ') : '',
      'Words on screen:', ...text.slice(0, full ? 400 : 120).map(t => '  ' + t),
      'Things you can tap or type in:', ...lines].filter(Boolean).join('\n');
  }, !!full);
}

const el = async ref => {
  if (/^\d+$/.test(ref)) { const h = await page.$(`[data-pt="${ref}"]`); if (h) return h;
    // the screen redrew since the last look: the same control in its new copy, if it is still there
    const again = await page.evaluateHandle(n => { const sig = window.__ptSig && window.__ptSig[n]; const x = sig && window.__ptFind ? window.__ptFind(sig) : null; if (x) x.setAttribute('data-pt', n); return x; }, ref).catch(() => null);
    const el2 = again && again.asElement(); if (el2) return el2;
    throw new Error('No item ' + ref + ' on screen now. Use look again.'); }
  const l = page.getByText(ref, {exact:false}).filter({visible:true}).first();
  if (!(await l.count())) throw new Error('Nothing on screen says "' + ref + '"');
  return l.elementHandle();
};
async function shot(name){
  const f = path.join(OUT, String(++shots).padStart(3, '0') + '-' + (name || 'step').replace(/[^\w-]+/g, '-').slice(0, 40) + '.png');
  await page.screenshot({path:f}); return f;
}

async function run(cmd, args){
  errs = [];
  const settle = () => page.waitForTimeout(700);
  switch (cmd){
    case 'look': return look(false);
    case 'lookall': return look(true);
    case 'click': case 'tap': { const h = await el(args[0]); await h.scrollIntoViewIfNeeded().catch(() => {}); await h.click({timeout:4000}).catch(async e => { await h.evaluate(x => x.click()); errs.push('(that was hard to tap: something covered it)'); }); await settle(); return look(false); }
    case 'fill': case 'type': { const h = await el(args[0]); await h.fill(args.slice(1).join(' ')); await settle(); return 'Typed. ' + (await look(false)); }
    case 'choose': { const h = await el(args[0]);
      // a top-bar dropdown under ☰ Menu: open the menu first, as a person would
      if (!(await h.isVisible()) && await h.evaluate(x => !!x.closest('header'))){ const m = await page.$('#menuBtn'); if (m && await m.isVisible()) await m.click().catch(() => {}); }
      await h.selectOption({label:args.slice(1).join(' ')}).catch(() => h.selectOption(args.slice(1).join(' '))); await settle(); return look(false); }
    case 'check': { const h = await el(args[0]); await h.click(); await settle(); return look(false); }
    case 'upload': { const h = await el(args[0]); await h.setInputFiles(path.join(__dirname, 'fixtures', args[1] || 'receipt.png')); await page.waitForTimeout(1500); return look(false); }
    case 'key': await page.keyboard.press(args[0] || 'Enter'); await settle(); return look(false);
    case 'scroll': await page.mouse.wheel(0, (args[0] === 'up' ? -1 : 1) * (P.device.viewport.height * 0.8)); await page.waitForTimeout(300); return look(false);
    case 'top': await page.evaluate(() => scrollTo(0, 0)); return look(false);
    case 'back': await page.goBack(); await settle(); return look(false);
    case 'wait': await page.waitForTimeout(Math.min(15000, Number(args[0] || 2) * 1000)); return look(false);
    case 'reload': await page.reload(); await page.waitForFunction(() => window.SSApp && !document.getElementById('app').hidden, null, {timeout:20000}).catch(() => {}); await page.waitForTimeout(1500); return 'Closed and reopened the app. ' + (await look(false));
    case 'newdevice': await page.waitForTimeout(3000); await open(); return 'Picked up a different device and signed in. ' + (await look(false));
    case 'shot': return 'Saved picture: ' + (await shot(args.join(' ')));
    case 'note': { const [sev, ...rest] = args; const o = {sev, text:rest.join(' '), hash:await page.evaluate(() => location.hash), shot:await shot('note-' + sev)};
      fs.appendFileSync(path.join(OUT, 'notes.jsonl'), JSON.stringify(Object.assign({t:new Date().toISOString(), persona:id}, o)) + '\n'); return 'Noted, with a picture: ' + o.shot; }
    case 'net': B.state.offline = args[0] === 'off'; await settle(); return 'Internet is ' + (B.state.offline ? 'OFF' : 'ON') + '. ' + (await look(false));
    case 'slow': B.state.slow = Number(args[0] || 0); return 'Server delay ' + B.state.slow + ' ms';
    case 'size': await page.setViewportSize({width:+args[0], height:+args[1]}); await settle(); return look(false);
    case 'as': { // keep several people signed in at once: as owner | mgr | staff [phone|tablet|laptop]
      devs[cur] = {ctx, page, P}; cur = args.join('-');
      if (devs[cur]) ({ctx, page, P} = devs[cur]);
      else { ctx = null; P = Object.assign({}, P, {email:args[0] + '@test.local', setupDevice:null, device:DEVICES[args[1] || 'phone']}); await open(true); }
      return 'Now using the app as ' + cur + '. ' + (await look(false)); }
    case 'js': { const r = await page.evaluate(c => (0, eval)('(async () => {' + c + '})()'), args.join(' ')); await settle(); return 'js: ' + JSON.stringify(r === undefined ? null : r).slice(0, 6000); }
    case 'quit': setTimeout(async () => { await br.close(); await B.pool.end(); process.exit(0); }, 100); return 'bye';
    default: throw new Error('Unknown command. Use: look, lookall, tap N|"words", type N text, choose N option, check N, upload N, key Enter, scroll [up], top, back, wait S, reload, newdevice, shot name, note <stuck|confused|deadend|nosave|feelsbad|bug|good> text');
  }
}

(async () => {
  br = await chromium.launch();
  await open(true);
  let queue = Promise.resolve();
  http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c); req.on('end', async () => {
      // Round 42 (zv202): a bot sent 4 "type" commands at once; each one's look() renumbered the screen under the
      // others, so counts went into the wrong boxes or vanished, which read as an app redraw. One command at a time.
      queue = queue.then(async () => {
        let out, a; try { a = JSON.parse(body); n++; if (YEAR) await yearSync(); out = await run(a.cmd, a.args || []); }
        catch(e){ out = 'Could not do that: ' + e.message.split('\n')[0]; }
        if (errs.length) out += '\n(Behind the scenes: ' + errs.slice(0, 5).join(' | ') + ')';
        log({cmd:a && a.cmd, args:a && a.args, hash:await page.evaluate(() => location.hash).catch(() => '?'), errs});
        res.end(out);
      }).catch(() => {});
    });
  }).listen(PORT, '127.0.0.1', () => { console.log('playtest driver for ' + id + ' on ' + PORT); fs.writeFileSync(path.join(OUT, 'ready'), String(PORT)); });
})().catch(e => { console.error(e); process.exit(1); });
