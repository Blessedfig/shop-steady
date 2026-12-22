// Run: node tests/asks-test.js [screenshot folder]
// Paper asks (asks.js, asks-data.js): the cast asks the owner for each business form, and it's filled in right there.
//   words:  every ask has a real cast member, mood, room, a "when to skip it" line, no blame words, and never a box for a
//           bank account, card or Social Security number. Every paper in the kit has someone who asks for it.
//   app:    typed details and papers land in Business details and Business papers; what's there is not asked for again;
//           a wrong EIN is caught; "Ask me later", "Don't need it" and "Not today" work; staff can't open it.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || require('os').tmpdir();
const ASKS = require(path.join(ROOT, 'app/asks-data.js')), emo = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/art/emotes/emotes.json'), 'utf8'));
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

global.window = {}; require(path.join(ROOT, 'app/papers-data.js')); const P = global.window.SSPapers; delete global.window;
const biz = fs.readFileSync(path.join(ROOT, 'app/bizinfo.js'), 'utf8');
const BANNED = /\b(fail(ed|ing)?|behind|streak|should have|lazy|you forgot)\b/i, SECRET = /bank|account|card|ssn|social|password|routing/i;
ok(new Set(ASKS.map(a => a.id)).size === ASKS.length, 'ask ids are unique');
ok(P.papers.every(p => ASKS.some(a => a.id === p.id)), 'every paper in the kit has someone who asks for it');
ASKS.forEach(a => {
  const text = [a.hi, a.why, a.skip, a.thanks.text].join(' ');
  ok(emo.faces[a.who] && emo.moods.includes(a.mood) && emo.moods.includes(a.thanks.mood) && fs.existsSync(path.join(ROOT, 'app/art/sets/set-' + a.set + '.webp')), a.id + ': cast, moods and room exist');
  ok(!!P.byId[a.id] || (a.id.startsWith('d-') && a.t && a.fields.length), a.id + ': is a paper or some details');
  ok(a.hi && a.why && a.skip && a.hi.length <= 130, a.id + ': short ask, a why, and when to skip it');
  ok(!BANNED.test(text) && !/—/.test(text), a.id + ': no blame words or long dashes');
  ok((a.fields || []).every(([k, l]) => biz.includes("['" + k + "',") && !SECRET.test(k + ' ' + l)), a.id + ': boxes exist in Business details and none is secret');
});
['ask','thanks'].forEach(x => ok(fs.existsSync(path.join(ROOT, 'app/art/cast/margot-' + x + '.webp')), 'Margot picture: ' + x));
const sw = fs.readFileSync(path.join(ROOT, 'app/sw.js'), 'utf8'); ok(['asks.js','asks-data.js','art/cast/margot-ask.webp'].every(f => sw.includes("'./" + f + "'")), 'works offline (service worker)');

const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
(async () => {
  const b = await chromium.launch();
  for (const [label, vp] of [['phone', {width:390, height:844}], ['computer', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:2, serviceWorkers:'block'});
    await ctx.route('**/*', r => { const x = new URL(r.request().url()); if (x.hostname !== 'shop.test') return r.fulfill({status:204, body:''});
      let u = x.pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html'; const f = path.join(ROOT, u);
      if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForFunction(() => window.SSApp && SSApp.VIEWS && SSApp.VIEWS.asks);
    const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); };
    const say = () => p.textContent('.askline'), T = m => label + ': ' + m, shot = n => p.screenshot({path:path.join(OUT, 'asks-' + n + '-' + label + '.png')});
    await p.evaluate(() => { const s = SSApp.state(); s.tier = 'owner'; s.papersDemo = []; s.setup[s.site] = Object.assign(s.setup[s.site] || {}, {quick:{step:4, done:true}}); SSApp.save(true); });
    await go('#/papers'); await go('#/home'); await p.waitForTimeout(400);
    ok(/Margot has a question for you/.test(await p.textContent('main')), T('Today shows one ask'));
    await p.locator('.askcard').scrollIntoViewIfNeeded(); await shot('today');
    await p.click('.askcard .btn'); await p.waitForSelector('.askstage'); await p.waitForTimeout(500);
    ok(/official papers/.test(await say()), T('it starts with the business name')); await shot('name');
    await p.click('.askbox .btn'); ok(/official papers/.test(await say()), T('an empty form is not accepted'));
    await p.fill('input[name=legal_name]', 'Sample Books LLC'); await p.click('.askbox .btn');
    ok(await p.locator('input[name=legal_name]').count() === 0 && await p.locator('input[name=entity_type]').count() === 1, T('a part-filled ask keeps what you typed and asks only for the rest'));
    await p.fill('input[name=entity_type]', 'LLC'); await p.click('.askbox .btn');
    ok(/line one/.test(await say()), T('Margot thanks you')); await shot('thanks');
    await go('#/asks/ein'); await p.waitForTimeout(300); await shot('ein');
    const ein = {name:'cp575.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.4 test')};
    await p.fill('input[name=ein]', '123'); await p.setInputFiles('.askbox input[type=file]:not([capture])', ein); await p.waitForTimeout(150);
    ok(await p.evaluate(() => SSApp.state().papersDemo.length) === 0, T('a wrong EIN is caught before anything is saved'));
    await p.fill('input[name=ein]', '12-3456789'); await p.setInputFiles('.askbox input[type=file]:not([capture])', []); await p.setInputFiles('.askbox input[type=file]:not([capture])', ein); await p.waitForTimeout(300);
    ok(await p.evaluate(() => SSApp.papers.status('ein')) === 'file' && /match/.test(await say()), T('the letter lands in Business papers'));
    ok(await p.evaluate(async () => (await SSApp.bizDetails.get()).ein) === '12-3456789' && !(await p.evaluate(() => Object.values(localStorage).join(' '))).includes('12-3456789'), T('the EIN lands in Business details and not in device storage'));
    await go('#/home'); await go('#/asks/ein'); ok(/already have this one/.test(await say()), T('a form you handed over is not asked for again'));
    await go('#/asks/articles'); await p.waitForTimeout(300); await shot('roscoe');
    await p.click('text=Don\'t need it'); await p.waitForTimeout(150); ok(await p.evaluate(() => SSApp.papers.status('articles')) === 'skip' && /Fair enough/.test(await say()), T('"Don\'t need it" is fine'));
    await go('#/asks/s211'); await p.click('text=I keep it on paper'); await p.waitForTimeout(150); ok(await p.evaluate(() => SSApp.papers.status('s211')) === 'missing', T('the resale certificate needs a vendor'));
    await p.fill('.askbox input[type=text]', 'Faire'); await p.click('text=I keep it on paper'); await p.waitForTimeout(150); ok(await p.evaluate(() => SSApp.papers.status('s211', 'Faire')) === 'paper', T('and is kept for that vendor'));
    await go('#/asks/permit'); await p.click('text=Ask me later'); await p.waitForTimeout(150);
    ok(!/seller's permit/.test(await say()) && await p.evaluate(() => SSApp.state().asks.later.permit > SSApp.isoDay(new Date())), T('"Ask me later" moves on and waits a few days'));
    await go('#/asks/signature'); ok(await p.locator('.askbox canvas.sigpad').count() === 1, T('the signature can be drawn right there')); await shot('signature');
    const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(w[0] <= w[1] + 1, T('nothing runs off the side'));
    // hand over everything that's left, then the ending
    await p.evaluate(async () => { await SSApp.bizDetails.save({contact_name:'Sam Sample', phone:'1', email:'a@b.c', street:'1 Main', city:'A', state:'WI', zip:'1'}); SSApp.state().asks.later = {};
      for (const a of SSAsks) if (SSPapers.byId[a.id] && SSApp.papers.status(a.id) === 'missing') await SSApp.papers.add({paper:a.id, status:'paper'}); });
    await go('#/home'); await go('#/asks'); ok(/whole file/.test(await say()), T('there is an ending when the file is complete')); await shot('all');
    await p.evaluate(() => { SSApp.state().papersDemo = []; }); await go('#/papers'); await go('#/home'); await p.waitForTimeout(300);
    await p.click('text=Not today'); await go('#/week'); await go('#/home'); await p.waitForTimeout(300); ok(await p.locator('.askcard').count() === 0, T('"Not today" keeps Today quiet'));
    await p.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); }); await go('#/asks'); ok(await p.locator('.askstage').count() === 0, T('staff can\'t open it'));
    ok(!errs.length, T('no page errors ' + errs.join(' | '))); await ctx.close();
  }
  await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
