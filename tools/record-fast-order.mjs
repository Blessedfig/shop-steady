// Records the customer-order walkthrough for the home page: demo store, made-up name and book, real speed, phone size.
// Run: node tools/record-fast-order.mjs   (needs Playwright and ffmpeg). Writes assets/fast-order/ (mp4, gif, poster).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets', 'fast-order');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'fast-order-'));
const SIZE = { width: 390, height: 844 };
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: SIZE, serviceWorkers: 'block', hasTouch: true, deviceScaleFactor: 2 });
await ctx.route('**/*', r => {
  const u = new URL(r.request().url());
  let f = path.join(ROOT, decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')));
  if (u.hostname !== 'shop.test') return r.abort();
  if (u.pathname.endsWith('/')) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
  return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
});
const page = await ctx.newPage();
await page.clock.install({ time: new Date('2026-12-11T11:00:00') });
await page.goto('https://shop.test/shop-steady/app/?demo#/home');
await page.waitForFunction(() => window.SSApp && window.SSBookLookup && document.querySelector('main .view'));
await page.evaluate(() => {
  window.SSApp.state().tier = 'owner';
  window.SSApp.save(true);
  location.hash = '#/wantbook';
});
const box = page.locator('main textarea').first();
await box.waitFor();
await page.waitForTimeout(3000); // let pop-up notices finish
// the stopwatch: runs from Find it to the price, drawn over the page for the recording only
await page.evaluate(() => {
  const w = document.createElement('div');
  w.style.cssText =
    'position:fixed;top:10px;right:10px;z-index:99999;background:#1b4332;color:#fff;font:700 14px/1.2 Inter,system-ui,sans-serif;padding:8px 10px;border-radius:9px;box-shadow:0 1px 5px #0005';
  document.body.append(w);
  let t0 = 0,
    end = 0;
  const say = (s, done) => (w.textContent = 'Find it → price: ' + s.toFixed(1) + ' s' + (done ? ' ✓' : ''));
  say(0);
  document.addEventListener(
    'click',
    e => {
      if (!t0 && /^Find it$/.test((e.target.closest('button') || {}).textContent || '')) t0 = performance.now();
    },
    true,
  );
  setInterval(() => {
    if (!t0 || end) return;
    const s = (performance.now() - t0) / 1000;
    if (/4\. Tell them/.test(document.querySelector('main').innerText)) end = s;
    say(s, !!end);
  }, 100);
});
await page.evaluate(() => window.scrollTo(0, 0));

// frames come from the browser as it paints; ffmpeg lays them out at their real times
const frames = [];
const cdp = await ctx.newCDPSession(page);
cdp.on('Page.screencastFrame', f => {
  const name = path.join(TMP, String(frames.length).padStart(5, '0') + '.jpg');
  fs.writeFileSync(name, Buffer.from(f.data, 'base64'));
  frames.push({ name, t: f.metadata.timestamp });
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 780, maxHeight: 1688 });
const glide = (loc, top) =>
  loc.evaluate(
    (el, t) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - t, behavior: 'smooth' }),
    top,
  );
const pause = ms => page.waitForTimeout(ms);
await pause(900);
await glide(page.getByRole('heading', { name: /What did they ask for/ }), 200);
await pause(700);
await box.click();
await box.pressSequentially('Nora Vale. Lantern road book 18', { delay: 65 });
await page.getByLabel('Customer name').fill('Sam');
await pause(400);
await page.getByRole('button', { name: 'Find it', exact: true }).click();
await page.getByText('Is this the one?').waitFor();
await glide(page.getByText('Is this the one?'), 20);
await pause(2200);
await page.getByRole('button', { name: 'This one' }).click();
await page.getByText('4. Tell them').waitFor();
await pause(300);
const poster = path.join(TMP, 'poster.png');
const ways = page.getByText(/^3\. Ways to get it/).first();
await glide(ways, 20);
await pause(900);
await page.screenshot({ path: poster, scale: 'css' });
await glide(page.getByText('4. Tell them'), 20);
await pause(1500);
await page.getByRole('button', { name: /Make a pay link/ }).click();
await page.getByRole('button', { name: 'Copy message' }).waitFor();
await pause(3500);
await cdp.send('Page.stopScreencast');
await b.close();

const list = path.join(TMP, 'list.txt');
fs.writeFileSync(
  list,
  frames.map((f, i) => `file '${f.name}'\nduration ${((frames[i + 1]?.t ?? f.t + 1) - f.t).toFixed(4)}`).join('\n') +
    `\nfile '${frames.at(-1).name}'\n`,
);
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' });
const src = ['-f', 'concat', '-safe', '0', '-i', list];
ff(
  ...src,
  '-vf',
  'fps=25,scale=390:844:flags=lanczos,format=yuv420p',
  '-c:v',
  'libx264',
  '-preset',
  'slow',
  '-crf',
  '22',
  '-movflags',
  '+faststart',
  path.join(OUT, 'fast-order.mp4'),
);
ff(
  ...src,
  '-vf',
  'fps=10,scale=360:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none',
  path.join(OUT, 'fast-order.gif'),
);
ff('-i', poster, '-q:v', '3', path.join(OUT, 'fast-order-poster.jpg'));
fs.rmSync(TMP, { recursive: true });
console.log(frames.length + ' frames recorded');
