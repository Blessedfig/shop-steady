// Every screen a person can open has its one-line why and its "?" help; the working screens (not the lessons
// themselves) also offer a lesson in "Learn this". Catches a new screen that ships without its help.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
// Screens that are themselves lessons or menus, and setup pages with no lesson to point to.
const NO_LEARN = ['home', 'basics', 'checkup', 'learnnotes', 'stories', 'why', 'backing', 'designwhy', 'guides', 'vendorbasics', 'ramp', 'alerts',
  'modules', 'whatittakes', 'productfix', 'ownerexit', 'teach', 'ideas', 'stuckmap'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSWhy && window.SSRamp && window.SSBasicsData && document.querySelector('main .view'));
  await page.waitForTimeout(2500);
  const r = await page.evaluate(NO_LEARN => {
    const V = SSApp.VIEWS, H = SSRamp.helpLines(), L = SSBasicsData.learnAt || {}, lessons = SSBasicsData.lessons;
    const vis = Object.keys(V).filter(k => !V[k].hidden);
    return {
      n: vis.length,
      noWhy: vis.filter(k => k !== 'home' && !SSWhy.screens[k]),
      noHelp: vis.filter(k => k !== 'home' && !H[k]),
      noLearn: vis.filter(k => !NO_LEARN.includes(k) && !(L[k] && L[k].length)),
      badLesson: Object.entries(L).filter(([, ids]) => ids.some(id => !lessons[id])).map(([k]) => k),
    };
  }, NO_LEARN);
  ok(r.n > 120, 'checked every screen (' + r.n + ')');
  ok(!r.noWhy.length, 'every screen has its one-line why ' + r.noWhy.join(', '));
  ok(!r.noHelp.length, 'every screen has its "?" help ' + r.noHelp.join(', '));
  ok(!r.noLearn.length, 'every working screen offers a lesson ' + r.noLearn.join(', '));
  ok(!r.badLesson.length, 'every Learn this link opens a real lesson ' + r.badLesson.join(', '));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
