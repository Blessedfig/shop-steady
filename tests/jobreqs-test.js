// Run: node tests/jobreqs-test.js [screenshot folder]
// What each job needs, in the demo build served from disk:
//   A. the data holds together: every requirement exists, every rule has an official source, nothing is orphaned
//   B. staff can't open it; a manager finds it from Hiring, with their own kind of business first
//   C. an industry shows different needs for different workers, each with why; the address follows the choice
//   D. look-up by requirement; the compare table fits a phone
//   E. HR file: pick a job, tick, renewal date worked out, due list; medical items store no result
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [
    [{ width: 390, height: 844 }, 'phone'],
    [{ width: 1280, height: 900 }, 'desktop'],
  ]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url());
      let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text());
    });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const txt = () => page.locator('main').innerText();
    const view = async (tier, hash) => {
      await page.evaluate(
        o => {
          const A = window.SSApp;
          A.state().tier = o.tier;
          A.save(true);
          A.fillSwitchers && A.fillSwitchers();
          if (location.hash === o.hash) A.route();
          else location.hash = o.hash;
        },
        { tier, hash },
      );
      await page.waitForTimeout(250);
    };
    const shot = n => page.screenshot({ path: path.join(OUT, 'jobreqs-' + tag + '-' + n + '.png'), fullPage: true });
    await page.waitForFunction(() => window.SSApp.jobReqCard && window.SSApp.allLoaded());

    // A
    if (tag === 'phone') {
      const bad = await page.evaluate(() => {
        const D = window.SSJobReqs,
          out = [],
          used = new Set(),
          srcs = new Set(D.FAIR.flatMap(x => x[2]));
        D.INDUSTRIES.forEach(x => {
          if (/-/.test(x.id)) out.push('dash in ' + x.id);
          x.kinds.forEach(k => window.SSApp.D.BUSINESS_TYPES[k] || out.push(x.id + ': no kind ' + k));
          x.levels.forEach(l => {
            const ids = l.needs.map(n => n[0]);
            if (new Set(ids).size !== ids.length) out.push(x.id + '-' + l.id + ' repeats a need');
            l.needs.forEach(([id, s, why]) => {
              const q = D.REQ[id];
              used.add(id);
              if (!q) return out.push(x.id + ': no requirement ' + id);
              if (!D.STRENGTH[s]) out.push(x.id + ': strength ' + s);
              if (!why) out.push(x.id + '-' + l.id + ' ' + id + ' has no why');
              if (s !== 'smart' && !q.src.length) out.push(id + ' is called a rule with no source');
              if (q.k === 'shot' && s === 'law') out.push(id + ': a shot is never "required" here');
            });
          });
        });
        Object.entries(D.REQ).forEach(([id, q]) => {
          if (!used.has(id)) out.push(id + ' unused');
          if (!D.KINDS[q.k]) out.push(id + ' kind');
          if (q.k === 'shot' && !q.priv) out.push(id + ' must be private');
          q.src.forEach(s => (D.SRC[s] ? srcs.add(s) : out.push(id + ': no source ' + s)));
        });
        Object.keys(D.SRC).forEach(s => srcs.has(s) || out.push('source unused ' + s));
        return out;
      });
      ok(!bad.length, 'data holds together ' + bad.join('; '));
      const kinds = await page.evaluate(() =>
        Object.keys(window.SSApp.D.BUSINESS_TYPES).filter(
          k => !['services'].includes(k) && !window.SSJobReqs.INDUSTRIES.some(x => x.kinds.includes(k)),
        ),
      );
      ok(!kinds.length, 'every kind of business has an industry ' + kinds.join(', '));
    }

    // B
    await view('staff', '#/jobneeds');
    ok(!/Rarer ones/.test(await txt()), tag + ': staff do not see it');
    await view('manager', '#/people');
    ok(await page.locator('main a[href="#/jobneeds"]').count(), tag + ': on the People page');
    await view('manager', '#/jobneeds');
    const t = await txt();
    ok(
      t.indexOf('For your business') >= 0 && t.indexOf('Shops and stores') < t.indexOf('Other common'),
      tag + ': yours first',
    );
    ok(/Rarer ones/.test(t) && /Tattoo and piercing/.test(t) && /Funeral homes/.test(t), tag + ': rarer industries');
    ok(/crane license to shelve books/.test(t), tag + ': opens with its comic scene');
    await shot('1-pick');

    // D look-up
    await page.selectOption('#jr-look', 'hepb');
    ok(/Medical assistant/.test(await page.locator('.jr-where').innerText()), tag + ': look up who needs hepatitis B');

    // C
    await view('manager', '#/jobneeds/clinic');
    ok(!(await page.locator('#jr-body [data-req="hepb"]').count()), tag + ': front desk is not offered hepatitis B');
    await page.locator('.jr-worker[data-l="ma"]').click();
    ok(await page.locator('#jr-body [data-req="hepb"]').count(), tag + ': medical assistant is');
    ok(
      (await page.locator('.jr-worker[data-l="desk"] .jr-none').count()) > 0,
      tag + ': the graphic fades what a job does not need',
    );
    ok(/Why for this job/.test(await txt()) && /Must offer/.test(await txt()), tag + ': why and strength show');
    ok((await page.evaluate(() => location.hash)) === '#/jobneeds/clinic-ma', tag + ': address follows the choice');
    await shot('2-clinic');
    await page.locator('#jr-compare > summary').click();
    await page.waitForTimeout(150);
    ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      tag + ': page does not scroll sideways with the table open',
    );
    await shot('3-compare');
    const broken = await page.evaluate(async () => {
      const out = [];
      for (const x of window.SSJobReqs.INDUSTRIES)
        for (const l of x.levels) {
          location.hash = '#/jobneeds/' + x.id + '-' + l.id;
          await new Promise(r => setTimeout(r, 25));
          const m = document.querySelector('main').innerText;
          if (!m.includes(l.does) || /undefined|\bnull\b/.test(m)) out.push(x.id + '-' + l.id);
          if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push(x.id + '-' + l.id + ' wide');
        }
      return out;
    });
    ok(!broken.length, tag + ': every worker page draws ' + broken.join(', '));

    // E
    const pid = await page.evaluate(() => {
      const s = window.SSApp.state(); // the HR list leaves sample people out, so add a real one
      s.shifts.team[s.site].push({ id: 'jrtest', n: 'Robin', tier: 'staff' });
      return 'jrtest';
    });
    await view('owner', '#/hrfile/' + encodeURIComponent(pid));
    await page.selectOption('#jr-job', 'clinic-ma');
    ok(/required still open/.test(await page.locator('#jr-person').innerText()), tag + ': HR file lists what is open');
    await page.locator('#jr-person [data-req="bbp"] input[type=checkbox]').check();
    await page.locator('#jr-person [data-req="hepb"] input[type=checkbox]').check();
    const saved = await page.evaluate(id => window.SSApp.state().hr.people[id].job.done, pid);
    ok(Object.keys(saved.hepb).sort().join() === 'at,by', tag + ': a shot keeps only a date and who ticked it');
    const next = await page.locator('#jr-person [data-req="bbp"] input[type=date]').inputValue();
    ok(Number(next.slice(0, 4)) === new Date().getFullYear() + 1, tag + ': yearly training is due next year');
    await page.locator('#jr-person [data-req="bbp"] input[type=date]').fill('2020-01-31');
    ok(/Something ran out/.test(await page.locator('#jr-person').innerText()), tag + ': it warns');
    await page.locator('#jr-person').screenshot({ path: path.join(OUT, 'jobreqs-' + tag + '-4-hr.png') });
    await view('owner', '#/hr');
    ok(/Blood safety training ran out/.test(await txt()), tag + ': on the HR "Coming up" list');
    await view('owner', '#/whatittakes/daycare');
    ok(await page.locator('main a[href="#/jobneeds/childcare"]').count(), tag + ': linked from What it takes');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
