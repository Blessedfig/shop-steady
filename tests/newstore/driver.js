// One made-up person opening a brand-new store, from the website to the first day. Runs until told to quit.
//   node tests/newstore/driver.js <id>     then send commands with ns.js. Setup and rules: README.md here.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const World = require('./world.js'), see = require('../playtest/look.js'), PEOPLE = require('./people.js');
const id = process.argv[2], P = PEOPLE[id]; if (!P){ console.error('unknown: ' + id + '; one of ' + Object.keys(PEOPLE).join(', ')); process.exit(1); }
const OUT = path.join(__dirname, 'out', id); fs.mkdirSync(OUT, {recursive:true});
const SIZES = {phone:{viewport:{width:390, height:844}, hasTouch:true, isMobile:true, userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'}, tablet:{viewport:{width:820, height:1180}, hasTouch:true, isMobile:true}, laptop:{viewport:{width:1366, height:800}}};
let W, br, cur = '', shots = 0, n = 0, errs = []; const devs = {}, page = () => devs[cur].page;
const look = full => see(page(), full), settle = () => page().waitForTimeout(700), DAY = 86400000;
const plain = h => h.replace(/<a [^>]*>([^<]*)<\/a>/g, '[$1]').replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '').trim();

async function device(name){ // "laptop", or "phone Kayla": each name is its own device with its own storage
  const [size] = name.split(' '); if (!SIZES[size]) throw new Error('A device is phone, tablet or laptop, then whose it is: device phone Kayla');
  if (!devs[name]){ const ctx = await br.newContext(Object.assign({serviceWorkers:'block', timezoneId:P.tz || 'America/Chicago', acceptDownloads:true}, SIZES[size])); await W.attach(ctx); await ctx.clock.install({time:Date.now()});
    const d = devs[name] = {ctx, size}; const hook = p => { d.page = p;
      p.on('dialog', async x => { errs.push('[browser pop-up ' + x.type() + ', answered OK] ' + x.message()); await x.accept(d.answer || '').catch(() => {}); });
      p.on('pageerror', e => errs.push('[page error] ' + e.message)); p.on('download', async f => { const to = path.join(OUT, 'download-' + f.suggestedFilename()); await f.saveAs(to); errs.push('[a file was saved: ' + f.suggestedFilename() + ', ' + fs.statSync(to).size + ' bytes]'); });
      p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('[console] ' + m.text().slice(0, 200)); });
      p.on('close', () => { const l = ctx.pages(); if (d.page === p && l.length) d.page = l[l.length - 1]; }); };
    ctx.on('page', hook); await ctx.newPage(); await d.page.setContent('<h1>A blank browser page</h1><p>Use: visit website, or open a link from an email.</p>'); }
  cur = name;
}
async function el(ref){ const pg = page(); if (/^\d+$/.test(ref)){ const h = await pg.$(`[data-pt="${ref}"]`); if (h) return h;
    const again = (await pg.evaluateHandle(k => { const s = window.__ptSig && window.__ptSig[k], x = s && window.__ptFind ? window.__ptFind(s) : null; if (x) x.setAttribute('data-pt', k); return x; }, ref)).asElement(); if (again) return again; throw new Error('No item ' + ref + ' on screen now. Use look again.'); }
  const l = pg.getByText(ref, {exact:false}).filter({visible:true}).first(); if (!await l.count()) throw new Error('Nothing on screen says "' + ref + '"'); return l.elementHandle(); }
async function shot(name){ const f = path.join(OUT, String(++shots).padStart(3, '0') + '-' + (name || 'step').replace(/[^\w-]+/g, '-').slice(0, 40) + '.png'); await page().screenshot({path:f}); return f; }
async function goto(u){ await page().goto(u).catch(e => { if (!/ERR_ABORTED|interrupted/.test(e.message)) throw e; }); await page().waitForTimeout(2500); return look(false); }

// Playwright puts a page's clock back to the last time it was set whenever the page loads again: "visit" and "reload" sent
// the store back to the morning, and a sale rung after a drawer count was stamped before it. Set it again before each step.
async function run(cmd, a){ errs = []; if (cmd !== 'days') for (const d of Object.values(devs)) await d.ctx.clock.setSystemTime(Date.now()).catch(() => {});
  switch (cmd){
    case 'look': return look(false); case 'lookall': return look(true);
    case 'tap': { const h = await el(a[0]), mail = await h.evaluate(x => (x.closest('a[href^="mailto:"]') || {}).href || ''); if (mail) return 'Your email program opens a new message: ' + decodeURIComponent(mail);
      await h.scrollIntoViewIfNeeded().catch(() => {}); await h.click({timeout:4000}).catch(async () => { await h.evaluate(x => x.click()); errs.push('(that was hard to tap: something covered it)'); }); await settle(); return look(false); }
    case 'type': { const h = await el(a[0]); await h.fill(a.slice(1).join(' ')); await settle(); return 'Typed. ' + await look(false); }
    case 'choose': { const h = await el(a[0]); if (!await h.isVisible()){ const m = await page().$('#menuBtn'); if (m) await m.click().catch(() => {}); } await h.selectOption({label:a.slice(1).join(' ')}).catch(() => h.selectOption(a.slice(1).join(' '))); await settle(); return look(false); }
    case 'upload': { const h = await el(a[0]), f = path.join(__dirname, 'files', path.basename(a[1] || '')); if (!fs.existsSync(f) || !a[1]) throw new Error('Files you have: ' + fs.readdirSync(path.join(__dirname, 'files')).join(', ')); await h.setInputFiles(f); await page().waitForTimeout(1500); return look(false); }
    case 'key': await page().keyboard.press(a[0] || 'Enter'); await settle(); return look(false);
    case 'scroll': await page().mouse.move(200, 300); await page().mouse.wheel(0, (a[0] === 'up' ? -1 : 1) * SIZES[devs[cur].size].viewport.height * 0.8); await page().waitForTimeout(300); return look(false);
    case 'top': await page().evaluate(() => scrollTo(0, 0)); return look(false);
    case 'back': await page().goBack(); await settle(); return look(false);
    case 'wait': await page().waitForTimeout(Math.min(15, +a[0] || 2) * 1000); return look(false);
    case 'reload': await page().reload(); await page().waitForTimeout(3000); return 'Closed and reopened. ' + await look(false);
    case 'closetab': { const p = page(), c = devs[cur].ctx; if (c.pages().length < 2) await c.newPage(); await p.close(); return 'Closed. ' + await look(false); }
    case 'answer': devs[cur].answer = a.join(' '); return 'The next browser pop-up question will be answered "' + a.join(' ') + '"';
    case 'visit': { const to = {website:W.site, app:W.app}[a[0]]; if (!to) throw new Error('visit website, or visit app (the app\'s plain address, as if typed or from the website)'); return goto(to); }
    case 'device': await device(a.join(' ')); return 'Now holding: ' + cur + '. ' + await look(false);
    case 'mail': { const who = (a[0] || P.email).toLowerCase(), l = W.mail.map((m, i) => [i + 1, m]).filter(([, m]) => m.to.toLowerCase() === who); return l.length ? l.slice(-4).map(([i, m]) => `Email ${i} to ${m.to}: ${m.subject}\n${plain(m.html)}`).join('\n\n') : 'No emails for ' + who; }
    case 'openmail': { const m = W.mail[+a[0] - 1]; if (!m || !m.links.length) throw new Error('No link in that email'); return goto(m.links[0].url); }
    case 'days': { W.ahead += +a[0] * DAY; if (a[1]){ const d = new Date(new Date().toLocaleString('en-US', {timeZone:P.tz || 'America/Chicago'})), [hh, mm] = a[1].split(':').map(Number); W.ahead += ((hh - d.getHours()) * 60 + mm - d.getMinutes()) * 60000; }
      for (const d of Object.values(devs)){ await d.ctx.clock.setSystemTime(Date.now()); await d.page.reload().catch(() => {}); } await page().waitForTimeout(3000); return 'It is now ' + new Date().toLocaleString('en-US', {timeZone:P.tz || 'America/Chicago', weekday:'long', month:'long', day:'numeric', hour:'numeric', minute:'2-digit'}) + '. ' + await look(false); }
    case 'card': W.stripe.cardBad = a[0] === 'bad'; return 'From now on the card on file ' + (W.stripe.cardBad ? 'is refused' : 'works') + '.';
    case 'net': await devs[cur].ctx.setOffline(a[0] === 'off'); if (a[0] === 'off') W.bridge.state.offline = true; else W.bridge.state.offline = false; return 'Internet is ' + (a[0] === 'off' ? 'OFF' : 'ON');
    case 'shot': return 'Saved picture: ' + await shot(a.join(' '));
    case 'note': { const [kind, ...t] = a, o = {t:new Date().toISOString(), id, kind, text:t.join(' '), device:cur, url:page().url().replace(/access_token.*/, ''), shot:await shot('note-' + kind)}; fs.appendFileSync(path.join(OUT, 'notes.jsonl'), JSON.stringify(o) + '\n'); return 'Noted, with a picture: ' + o.shot; }
    case 'log': return W.log.slice(-30).join('\n'); // for the person running the test, not the tester
    case 'js': return JSON.stringify(await page().evaluate(c => (0, eval)('(async () => {' + c + '})()'), a.join(' '))) || 'undefined';
    case 'sql': return W.psql(a.join(' ')); case 'homesql': return W.homeSql(a.join(' '));
    case 'quit': setTimeout(async () => { await br.close(); await W.close(); process.exit(0); }, 100); return 'bye';
    default: throw new Error('Commands: look, lookall, tap N|"words", type N text, choose N option, upload N file, key Enter, scroll [up], top, back, wait S, reload, closetab, visit website|app, device phone|tablet|laptop [whose], mail [address], openmail N, days N [HH:MM], answer text, net on|off, shot name, note <stuck|confused|deadend|nosave|feelsbad|bug|good> text'); } }

(async () => {
  W = await World.make({id, code:P.code, name:P.store, owner:P.email, out:OUT, ai:!!P.ai}); br = await chromium.launch(); await device(P.device || 'laptop');
  let q = Promise.resolve();
  http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { q = q.then(async () => { let o, c = {}; try { c = JSON.parse(b); n++; o = await run(c.cmd, c.args || []); } catch(e){ o = 'Could not do that: ' + e.message.split('\n')[0]; }
    if (errs.length) o += '\n(Behind the scenes: ' + [...new Set(errs)].slice(0, 6).join(' | ') + ')'; fs.appendFileSync(path.join(OUT, 'steps.jsonl'), JSON.stringify({n, t:new Date().toISOString(), device:cur, cmd:c.cmd, args:c.args, errs}) + '\n'); res.end(o); }).catch(e => res.end('driver: ' + e.message)); }); }).listen(P.port, '127.0.0.1', () => { fs.writeFileSync(path.join(OUT, 'ready'), 'ready'); console.log('ready on ' + P.port); });
})().catch(e => { console.error(e); process.exit(1); });
