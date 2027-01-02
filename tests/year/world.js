// The made-up clock and the people of the practice store's year. Every device, the sign-in stand-in and the database
// read the same made-up time (an offset from the real one), so day 200 looks like day 200 to all of them.
//   const W = require('./world.js'); await W.at('2027-04-15', '09:00'); const p = await W.device('mgr@test.local', 'tablet');
const fs = require('fs'), path = require('path');
const DIR = process.env.YEAR_DIR || '/var/tmp/stube-year', TZ = 'America/Chicago';
process.env.STUBE_PORT = process.env.STUBE_PORT || fs.readFileSync(DIR + '/port', 'utf8').trim();
process.env.PG_MODULE = process.env.PG_MODULE || '/tmp/pgmod/node_modules/pg';
const B = require('../data-safety/bridge.js'), { chromium } = require('playwright');
const ROOT = process.env.YEAR_APP || path.resolve(__dirname, '../..'); // YEAR_APP: play another copy of the app
const SIZES = {phone:{viewport:{width:390, height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:1}, tablet:{viewport:{width:820, height:1180}, hasTouch:true, isMobile:true, deviceScaleFactor:1}, laptop:{viewport:{width:1366, height:800}}};
let off = 0, br = null; const devs = new Map(), errs = [];
const readOff = () => { const m = /^([+-]\d+(\.\d+)?)/.exec(fs.readFileSync(DIR + '/clock', 'utf8')); off = m ? Math.round(+m[1] * 1000) : 0; return off; };
const now = () => Date.now() + off; B.world.now = now;
// a store day and time in Wisconsin -> the moment (daylight saving time included)
function moment(day, hm){ const [y, mo, d] = day.split('-').map(Number), [h, m] = hm.split(':').map(Number), want = Date.UTC(y, mo - 1, d, h, m);
  let t = want; for (let i = 0; i < 3; i++){ const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:TZ, hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric'}).formatToParts(new Date(t)).map(x => [x.type, +x.value]));
    t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); } return t; }
async function at(day, hm){ const t = moment(day, hm); off = t - Date.now(); fs.writeFileSync(DIR + '/clock', (off >= 0 ? '+' : '') + (off / 1000).toFixed(3) + '\n'); await sync(); return t; }
// every open page gets the current made-up time (after `at`, or when another program moved the day)
async function sync(){ for (const {page} of devs.values()) await page.clock.setSystemTime(now()).catch(() => {}); }
async function device(email, size, o = {}){
  const key = o.key || email + '|' + size; if (devs.has(key)) return devs.get(key).page;
  br = br || await chromium.launch(); readOff();
  const ctx = await B.newDevice(br, ROOT, Object.assign({timezoneId:TZ}, SIZES[size]));
  const page = await ctx.newPage(); await page.clock.install({time:now()});
  page.on('pageerror', e => { errs.push({day:new Date(now()).toISOString(), email, err:e.message, at:page.url().split('#')[1]}); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push({day:new Date(now()).toISOString(), email, err:'console: ' + m.text().slice(0, 300), at:page.url().split('#')[1]}); });
  page.on('dialog', d => d.accept(o.answer || ''));
  devs.set(key, {page, ctx}); await B.signIn(page, email, o.hash || '#/home'); return page; }
async function drop(key){ const d = devs.get(key); if (d){ devs.delete(key); await d.ctx.close(); } }
async function quit(){ for (const k of [...devs.keys()]) await drop(k); if (br) await br.close(); await B.pool.end(); }
const go = async (p, hash) => { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(350); };
// wait until this device has nothing left to send
const settle = async p => { await p.evaluate(async () => { const s = SSApp.sync; for (let i = 0; i < 3 && s.waiting(); i++) await s.push(); }); return p.evaluate(() => SSApp.sync.waiting()); };
const fresh = p => p.evaluate(() => SSApp.sync.pull()); // what other people saved
module.exports = {B, DIR, ROOT, SIZES, TZ, at, sync, moment, now, readOff, device, drop, quit, go, settle, fresh, devs, errs, q:B.q};
