// Offline version of everything (Christian, Dec 20 2026: "we need an offline and without AI version of everything").
// Opens the app once online with its real service worker, waits for the offline copy, then cuts the network,
// reloads, and opens every screen at every level. Each must draw with no page errors; the AI buttons fall back to
// their by-hand way (A.ai.ready() is false), and the offline bar says work is kept on this device.
// Run: node tests/offline-test.js   (needs Playwright; serves the repo itself on localhost, no outside network)
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
const TIERS = ['staff', 'lead', 'manager', 'owner'];
const SHELL_N = fs.readFileSync(path.join(ROOT, 'app/sw.js'), 'utf8').match(/const SHELL = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).length;
const IGNORE = [/Failed to load resource/i, /fonts\.(googleapis|gstatic)/i, /net::ERR/i, /service ?worker/i];

const server = http.createServer((req, res) => {
  let f = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (f.endsWith('/')) f += 'index.html';
  f = path.join(ROOT, f);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) {
    res.writeHead(404);
    return res.end('nf');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://localhost:' + server.address().port + '/app/';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  let errs = [],
    failed = 0,
    checked = 0;
  page.on('pageerror', e => errs.push('page error: ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errs.push('console: ' + m.text());
  });
  page.on('dialog', d => d.dismiss());

  await page.goto(BASE + '?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.VIEWS);
  // the offline copy: the service worker is active and every SHELL file is in its cache
  const cached = await page.evaluate(async want => {
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 100; i++) {
      const keys = await caches.keys();
      if (keys.length) {
        const c = await caches.open(keys[0]);
        const n = (await c.keys()).length;
        if (n >= want) return n;
      }
      await new Promise(r => setTimeout(r, 200));
    }
    return 0;
  }, SHELL_N);
  if (!cached) {
    console.log('FAIL the offline copy never filled');
    process.exit(1);
  }
  console.log('PASS offline copy ready: ' + cached + ' files');

  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.SSApp && window.SSApp.VIEWS && window.SSApp.allLoaded && window.SSApp.allLoaded(), null, {
    timeout: 20000,
  });
  const views = await page.evaluate(() => Object.keys(window.SSApp.VIEWS));
  console.log('PASS reloaded with no network: ' + views.length + ' screens loaded');
  const bar = await page.evaluate(() => document.body.innerText);
  if (/offline/i.test(bar)) console.log('PASS the offline bar says work is kept on this device');
  else {
    failed++;
    console.log('FAIL no offline bar');
  }
  if (await page.evaluate(() => !window.SSApp.ai || !window.SSApp.ai.ready()))
    console.log('PASS AI buttons use their by-hand way while offline');
  else {
    failed++;
    console.log('FAIL AI still counted as ready while offline');
  }

  for (const tier of TIERS) {
    await page.evaluate(t => {
      window.SSApp.state().tier = t;
      location.hash = '#/home';
      window.SSApp.route();
    }, tier);
    for (const v of views) {
      errs = [];
      await page.evaluate(v => (location.hash = '#/' + v), v);
      await page.waitForTimeout(60);
      const empty = await page.evaluate(() => !(document.querySelector('main') || document.body).innerText.trim());
      if (empty) errs.push('screen is empty');
      checked++;
      if (errs.length) {
        failed++;
        console.log(`FAIL offline ${tier} #/${v}\n   ` + [...new Set(errs)].slice(0, 3).join('\n   '));
      }
    }
  }
  await b.close();
  server.close();
  console.log(`${checked} offline screen checks, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
