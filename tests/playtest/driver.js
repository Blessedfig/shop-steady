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
const ROOT = path.resolve(__dirname, '../..');
const PERSONAS = require('./personas.js');
const id = process.argv[2]; let P = PERSONAS[id];
if (!P) { console.error('unknown persona ' + id + '; one of: ' + Object.keys(PERSONAS).join(', ')); process.exit(1); }
process.env.PGDATABASE = process.env.PGDATABASE || P.db || 'pt_' + id;
const B = require('../data-safety/bridge.js');
const OUT = path.join(__dirname, 'out', id); fs.mkdirSync(OUT, {recursive:true});
const PORT = Number(process.env.PT_PORT || P.port);
const DEVICES = {phone:{mobile:true, viewport:{width:390, height:844}}, tablet:{mobile:true, viewport:{width:820, height:1180}}, laptop:{mobile:false, viewport:{width:1366, height:800}}};
const devs = {}; let cur = 'main';
let br, ctx, page, n = 0, errs = [], shots = 0;
const log = o => fs.appendFileSync(path.join(OUT, 'steps.jsonl'), JSON.stringify(Object.assign({t:new Date().toISOString(), n}, o)) + '\n');

const T0 = Date.now(); // when this driver started: the persona's clock runs from P.clock since then
async function open(fresh){
  if (ctx) await ctx.close().catch(() => {});
  ctx = await B.newDevice(br, ROOT, P.device.mobile ? {viewport:P.device.viewport, hasTouch:true, isMobile:true, deviceScaleFactor:1} : {viewport:P.device.viewport});
  page = await ctx.newPage();
  // A persona with bigText:true reads at the phone's largest text size (about 150%).
  if (P.bigText) await page.addInitScript(() => { const st = () => { const e = document.createElement('style'); e.textContent = 'html{font-size:160% !important}'; document.head.appendChild(e); }; if (document.head) st(); else document.addEventListener('DOMContentLoaded', st); });
  // A persona can start at a time of day (P.clock = 'HH:MM', today): the app's clock starts there and runs on.
  // The clock keeps running across reopen/newdevice (it used to jump back to P.clock, so a punch made "before" now
  // looked like the future: "Clock times have to be for right now", and newer saves looked older).
  if (P.clock){ const d = new Date(); const [hh, mm] = P.clock.split(':').map(Number); d.setHours(hh, mm, 0, 0); await page.clock.install({time:new Date(+d + (Date.now() - T0))}); }
  page.on('dialog', async d => { errs.push('[browser pop-up ' + d.type() + '] ' + d.message()); log({dialog:d.message()}); d.type() === 'prompt' ? await d.accept(P.promptAnswer || '') : await d.accept(); });
  page.on('pageerror', e => { errs.push('[page error] ' + e.message); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('[console] ' + m.text().slice(0, 200)); });
  await B.signIn(page, P.email, '#/home');
  if (P.setupDevice) await page.evaluate(P.setupDevice).catch(e => errs.push('setup ' + e.message));
  await page.waitForTimeout(800);
}

const look = full => require('./look.js')(page, full);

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
        let out, a; try { a = JSON.parse(body); n++; out = await run(a.cmd, a.args || []); }
        catch(e){ out = 'Could not do that: ' + e.message.split('\n')[0]; }
        if (errs.length) out += '\n(Behind the scenes: ' + errs.slice(0, 5).join(' | ') + ')';
        log({cmd:a && a.cmd, args:a && a.args, hash:await page.evaluate(() => location.hash).catch(() => '?'), errs});
        res.end(out);
      }).catch(() => {});
    });
  }).listen(PORT, '127.0.0.1', () => { console.log('playtest driver for ' + id + ' on ' + PORT); fs.writeFileSync(path.join(OUT, 'ready'), String(PORT)); });
})().catch(e => { console.error(e); process.exit(1); });
