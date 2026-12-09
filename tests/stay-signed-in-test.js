// "Stay signed in on this device" (app/lib/idle.js): a personal device keeps its sign-in past the 12-hour
// idle limit; a shared device (store mode, or marked shared) and a device with the setting off still sign out.
const path = require('path');
const { chromium } = require('playwright');

const SRC = path.join(__dirname, '..', 'app', 'lib', 'idle.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.route('http://stay.test/**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  const blank = async () => { const p = await ctx.newPage(); await p.goto('http://stay.test/'); return p; };
  // Runs idle.js with a fake client whose session is 13 hours idle; returns whether it signed out.
  async function run(setup) {
    const p = await blank();
    await p.evaluate(s => {
      localStorage.clear();
      localStorage.setItem('ss-last-active', String(Date.now() - 13 * 3600 * 1000));
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, setup);
    await p.addScriptTag({ path: SRC });
    const r = await p.evaluate(async () => {
      let out = false;
      const sb = { auth: { getSession: async () => ({ data: { session: out ? null : { u: 1 } } }), signOut: async () => { out = true; } } };
      await SSIdle.guard(sb);
      return { out, stay: SSIdle.stayOn(), keeps: SSIdle.keeps() };
    });
    await p.close();
    return r;
  }
  let r = await run({});
  ok(!r.out && r.stay, 'own device, default: stays signed in after 13 idle hours');
  r = await run({ 'ss-stay-signed-in': '0' });
  ok(r.out && !r.stay, 'setting off: signs out after 12 idle hours');
  r = await run({ 'shop-steady-kiosk': 'site-1' });
  ok(r.out && !r.keeps, 'store mode tablet: still signs out');
  r = await run({ 'shop-steady-shared': '1' });
  ok(r.out, 'device marked shared: still signs out');
  // The switch writes and clears the flag.
  const p = await blank(); await p.addScriptTag({ path: SRC });
  const t = await p.evaluate(() => { SSIdle.setStay(false); const a = localStorage.getItem('ss-stay-signed-in'); SSIdle.setStay(true); return [a, localStorage.getItem('ss-stay-signed-in')]; });
  ok(t[0] === '0' && t[1] === null, 'switch turns the setting off and back on');
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
