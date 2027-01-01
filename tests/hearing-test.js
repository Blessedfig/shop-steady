// Run: node tests/hearing-test.js. Better hearing (app/hearing.js, supabase/functions/hear): the sound is cut at pauses
// and sent as small files, words come back in order, the device's own listening takes over when it can't answer, and
// nothing keeps sound. No real speech service is called: this can't say how well one hears.
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { stripTypeScriptTypes } = require('module'),
  { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..'),
  H = require('../app/hearing.js');
let bad = 0;
const ok = (c, m) => (console.log((c ? 'PASS ' : 'FAIL ') + m), c || bad++);
const done = () => (console.log(bad ? bad + ' failed' : 'all passed'), process.exit(bad ? 1 : 0));

const RATE = 48000;
// seconds of a made-up voice (loud) or a quiet room with a fan
const sound = (secs, loud) => Float32Array.from({ length: secs * RATE }, (_, i) => Math.sin(i / 30) * loud + (Math.random() - 0.5) * 0.004);
const join = xs => xs.reduce((a, b) => Float32Array.from([...a, ...b]), new Float32Array(0));
const cutUp = x => {
  const out = [],
    c = H.cutter(RATE, p => out.push(p));
  for (let i = 0; i < x.length; i += 2048) c.push(x.slice(i, i + 2048));
  c.end();
  return out.map(p => p.length / RATE);
};

(async () => {
  // A. the sound itself
  const w = H.wav(sound(1, 0.5), RATE),
    v = new DataView(w.buffer);
  ok(w.length === 44 + 32000 && v.getUint32(24, true) === 16000 && v.getUint16(34, true) === 16 && String.fromCharCode(...w.slice(0, 4)) === 'RIFF', 'one second is 32,000 bytes of ordinary WAV');
  ok(H.wav(sound(1, 0.5), 44100).length > 44 + 34000, 'an odd microphone rate still comes out at the right speed');
  let p = cutUp(join([sound(2, 0.002), sound(2, 0.2), sound(1.2, 0.002), sound(3, 0.2), sound(2, 0.002)]));
  ok(p.length === 2 && p[0] > 2 && p[0] < 3.6 && p[1] > 3 && p[1] < 4.6, 'two people, two pieces, the silence between left out: ' + p.map(x => x.toFixed(1)));
  ok(!cutUp(sound(30, 0.002)).length, 'a quiet room is never sent');
  ok(!cutUp(join([sound(2, 0.002), sound(0.1, 0.3), sound(2, 0.002)])).length, 'nor is a door');
  p = cutUp(join([sound(1, 0.002), sound(45, 0.2)]));
  ok(p.length === 3 && p.every(x => x <= 20.1) && p.reduce((a, b) => a + b, 0) > 45, 'nonstop talk is cut every 20 seconds and none of it is lost');
  const inv = ['Emberfall, Vol. 1', 'Emberfall, Vol. 2', 'Emberfall, Vol. 3', 'Tin Harbor (Manga) Vol. 1', 'Tin Harbor (Manga) Vol. 2', 'One Off'].map(t => ({ t }));
  ok(H.terms(inv).join() === 'Emberfall,Tin Harbor', 'hints are our own series, most volumes first');

  // B. the edge function, with a pretend database and a pretend speech service
  const src = stripTypeScriptTypes(fs.readFileSync(path.join(ROOT, 'supabase/functions/hear/index.ts'), 'utf8'))
    .replace(/^import \{ createClient \}.*$/m, 'const createClient = globalThis.__client;')
    .replace('../_shared/aimeter.mjs', pathToFileURL(path.join(ROOT, 'supabase/functions/_shared/aimeter.mjs')).href);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hear-')), 'fn.mjs');
  fs.writeFileSync(f, src);
  let env, db, calls, sent, handler, answer;
  const reset = () => {
    env = { OPENAI_API_KEY: 'k', SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x' };
    db = { is_desk_member: true, ai_help_mode: 'built', ok_budget: { left: 5 }, ai_take: { ok: true } };
    calls = [];
    sent = [];
    answer = () => new Response(JSON.stringify({ text: 'after god volume two' }));
  };
  reset();
  globalThis.__client = () => ({
    auth: { getUser: async () => ({ data: { user: db.user === null ? null : { email: 'a@example.com' } } }) },
    rpc: async (n, a) => (calls.push([n, a]), { data: db[n], error: null }),
  });
  globalThis.Deno = { env: { get: k => env[k] }, serve: h => (handler = h) };
  const real = globalThis.fetch,
    logged = [];
  globalThis.fetch = async (u, o) => (sent.push([u, o]), answer());
  await import(pathToFileURL(f).href);
  ['log', 'error', 'warn'].forEach(k => {
    const was = console[k];
    console[k] = (...x) => (/after god volume two/.test(x.join()) && logged.push(x), was(...x));
  });
  const post = async x => {
    const b = new FormData();
    Object.entries(x).forEach(([k, y]) => b.append(k, y));
    const r = await handler(new Request('https://x.test', { method: 'POST', body: b }));
    return [r.status, await r.json()];
  };
  const talk = () => new File([w], 'talk.wav', { type: 'audio/wav' });
  let r = await post({ sound: talk(), terms: 'Emberfall\n<b>Tin</b>\n' });
  ok(r[0] === 200 && r[1].text === 'after god volume two', 'words come back');
  const form = sent[0][1].body;
  ok(form.get('model') === 'gpt-transcribe' && form.getAll('keywords[]').length === 2 && !/[<>]/.test(form.getAll('keywords[]').join()), 'the hints go along, cleaned');
  const spent = calls.find(c => c[0] === 'ok_spend_add')[1].p_usd;
  ok(Math.abs(spent - 0.0045 / 60) < 1e-6, 'one second costs one second on the monthly budget');
  ok(calls.every(c => !/after god/.test(JSON.stringify(c))) && !logged.length, 'the words are not saved or logged');
  const refused = async (change, x, code, m) => {
    reset();
    change();
    const y = await post(x);
    ok(y[1].error === code && !sent.length, m);
  };
  await refused(() => (db.user = null), { sound: talk() }, 'signin', 'not signed in: nothing is sent');
  await refused(() => (db.is_desk_member = false), { sound: talk() }, 'not-member', 'not on the team: nothing is sent');
  await refused(() => (db.ai_help_mode = 'off'), { sound: talk() }, 'ai-off', 'a No AI store: nothing is sent');
  await refused(() => delete env.OPENAI_API_KEY, { sound: talk() }, 'not-configured', 'no key: nothing is sent');
  await refused(() => (db.ok_budget = { left: 0 }), { sound: talk() }, 'ai-cap', 'the month’s budget is spent: nothing is sent');
  await refused(() => (db.ai_take = { ok: false, limit: 1500 }), { sound: talk() }, 'limit', 'the day’s limit is reached: nothing is sent');
  await refused(() => {}, { sound: new File([new Uint8Array(5000)], 'x') }, 'no-input', 'not a sound file: nothing is sent');
  reset();
  answer = () => new Response('{"error":{"message":"secret detail"}}', { status: 500 });
  r = await post({ sound: talk() });
  ok(r[0] === 502 && !/secret/.test(JSON.stringify(r)), 'its error is not passed on');
  globalThis.fetch = real;

  // C. the screen, with a pretend microphone that plays a made-up voice
  let pw;
  try {
    pw = require('playwright');
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const mic = path.join(path.dirname(f), 'mic.wav');
  fs.writeFileSync(mic, H.wav(join([sound(0.5, 0.002), sound(1.5, 0.3), sound(1.5, 0.002)]), RATE));
  const b = await pw.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + mic] });
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.webmanifest': 'application/json' };
  // a real little server: the sound part of the page loads outside what Playwright can stand in for
  const server = require('http').createServer((q, z) => {
    const file = path.join(ROOT, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'));
    if (!fs.existsSync(file)) return z.writeHead(404).end();
    z.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
  });
  await new Promise(z => server.listen(0, '127.0.0.1', z));
  const HOME = 'http://127.0.0.1:' + server.address().port;
  // Asked from here, again and again: page.waitForFunction asks again inside the page, and the app's own security rule
  // (no eval) can refuse that with the Playwright version the site check uses (1.49.1).
  const until = async (page, fn, ms = 30000) => {
    for (const end = Date.now() + ms; !(await page.evaluate(fn)); await new Promise(z => setTimeout(z, 100)))
      if (Date.now() > end) throw new Error('waited ' + ms + ' ms for ' + fn);
  };
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 1080, height: 810 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(() => {
      window.webkitSpeechRecognition = undefined;
      window.__began = 0;
      window.SpeechRecognition = class {
        start() {
          window.__began++;
          window.__rec = this;
        }
        stop() {
          if (this.onend) this.onend();
        }
      };
    });
    await page.goto(HOME + '/app/?demo#/home');
    await until(page, () => window.SSApp && window.SSHearing && document.querySelector('main .view'));
    return page;
  };
  // a signed-in store with better hearing on; say(n) answers the nth piece
  const live = (page, say) =>
    page.evaluate(src => {
      const say = eval(src);
      let n = 0;
      window.__sent = [];
      SSApp.demo = false;
      // every table is empty
      const none = new Proxy(function () {}, {
        get: (x, k) => (k === 'then' ? z => z({ data: [], error: null }) : none),
        apply: () => none,
      });
      SSApp.sb = {
        from: () => none,
        rpc: () => none,
        functions: {
          invoke: async (fn, o) => {
            if (fn !== 'hear') return { data: null, error: new Error('off') };
            if (o.body.get('ping')) return { data: { ok: true } };
            const i = n++;
            window.__sent.push(o.body.get('sound').size);
            return say(i);
          },
        },
      };
      location.hash = '#/fast';
    }, say);
  const box = page => page.getByLabel('What do they want').inputValue();
  let page = await open();
  // the first answer is slower than the second
  await live(page, "i => new Promise(z => setTimeout(() => z({ data: { text: ['Can you order Hatchet?', 'It is for Pat.'][i] || '' } }), i ? 50 : 4500))");
  await page.getByText('goes to OpenAI').waitFor();
  await page.getByRole('button', { name: 'Listen for an order' }).click();
  await until(page, () => window.__sent.length >= 2, 20000);
  await page.getByRole('button', { name: 'Stop listening' }).click();
  await page.getByRole('button', { name: 'Listen for an order' }).waitFor({ timeout: 20000 });
  ok((await box(page)).startsWith('Can you order Hatchet?\nIt is for Pat.'), 'screen: the lines are in the order they were said, and Stop waits for the last one');
  ok((await page.evaluate(() => window.__began)) === 0, 'screen: the device’s own listening stays out of it');
  ok(!page.errs.length, 'screen: no errors ' + page.errs.join(' | '));
  await page.context().close();

  page = await open();
  await live(page, "() => ({ data: null, error: new Error('down') })");
  await page.getByText('goes to OpenAI').waitFor();
  await page.getByRole('button', { name: 'Listen for an order' }).click();
  await until(page, () => window.__began === 1, 25000);
  ok(/missed a bit here/.test(await box(page)) && (await page.getByRole('button', { name: 'Stop listening' }).isVisible()), 'screen: when it can’t answer, the built-in listening takes over and the gap is marked');
  await page.context().close();

  page = await open();
  await page.evaluate(() => (location.hash = '#/fast'));
  ok(!(await page.getByText('goes to OpenAI').isVisible()), 'screen: switched off, it says nothing about OpenAI');
  await page.getByRole('button', { name: 'Listen for an order' }).click();
  await until(page, () => window.__began === 2, 20000);
  ok(true, 'screen: a tablet that hears nothing is started over once');
  await page.getByText('I can’t hear anything yet').waitFor({ timeout: 20000 });
  ok(true, 'screen: and then it says so');
  ok(!page.errs.length, 'screen: no errors ' + page.errs.join(' | '));
  await page.context().close();

  // Stop tapped while the microphone is still starting, and then the start fails: the microphone must not stay on
  page = await open();
  const left = await page.evaluate(async () => {
    let track;
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async o => {
      const s = await real(o);
      track = s.getTracks()[0];
      await new Promise(z => setTimeout(z, 300));
      return s;
    };
    AudioWorklet.prototype.addModule = () => Promise.reject(new Error('no'));
    const m = SSHearing.listen(
      () => {},
      () => {},
      async () => '',
    );
    m.stop('');
    await new Promise(z => setTimeout(z, 1500));
    return track.readyState;
  });
  ok(left === 'ended', 'screen: Stop during a slow start lets go of the microphone');
  await b.close();
  done();
})();
