// Round 46 (Dec 19, zv208, zv213, zv215, zv217; council r97): a name typed all lowercase ("for tess") is picked up; a maybe-name is asked.

// Run: node tests/lowname46-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const home = () => page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await home(); await page.waitForTimeout(300);
  const B = 'input[aria-label="A customer wants"]';
  const save = async v => { await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await page.fill(B, v); await page.locator(B).first().press('Enter'); await page.waitForTimeout(700); };
  const last = () => page.evaluate(() => SSApp.state().wants.list[0]);
  const lastToast = () => page.evaluate(() => { const t = [...document.querySelectorAll('.toast[data-saveid]')].pop(); return t ? t.innerText : ''; });
  // split() itself, many cases
  const sp = await page.evaluate(() => {
    const cases = ['six of crows for tess 7155550293', 'six of crows for tess lee 7155550293', 'dog man gift for mom 7155550293', 'heartstopper for book club 715-555-0110', 'babel for hope 715-555-0111', 'percy jackson 6 nora 7155550123', 'the hobbit 7155550124', 'Fourth Wing for Barb 715-555-0142', 'six of crows for tess 715-555-0125 paperback please', 'a gift for christmas 715-555-0126'];
    return cases.map(c => { SSApp.state().wants.list = []; return c; });
  });
  const res = [];
  for (const c of sp) { await save(c); res.push(await last()); }
  ok(res[0].name === 'Tess' && res[0].text === 'six of crows' && res[0].nameGuess === 'tess', '"for tess" before the phone becomes the name Tess');
  ok(res[1].name === 'Tess Lee' && res[1].text === 'six of crows', 'two lowercase words become "Tess Lee"');
  ok(!res[2].name && /for mom/.test(res[2].text), '"for mom" is not a name');
  ok(!res[3].name && /for book club/.test(res[3].text), '"for book club" is not a name');
  ok(!res[4].name && res[4].nameAsk === 'hope', '"for hope" is asked, not guessed');
  ok(!res[5].name && res[5].nameAsk === 'nora', 'a lone word after a number is asked');
  ok(!res[6].nameAsk && !res[6].name, '"the hobbit 715…" asks nothing');
  ok(res[7].name === 'Barb' && !res[7].nameGuess, 'capitalized names work as before');
  ok(!res[8].name, 'a word after the phone means no guess (not right before the phone)');
  ok(!res[9].name && !res[9].nameAsk, '"for christmas" is not a name');
  // the one-tap fixes
  await save('wings of fire 2 for jo 715-555-0130');
  ok(/Wrong name\? Change it/.test(await lastToast()) && /for Jo/.test(await lastToast()), 'a guessed name says "for Jo" with a take-back');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click(); await page.waitForTimeout(300);
  let x = await last();
  ok(x.name === 'Jo' && await page.locator('.toast input.namefixin').count() === 1 && (await page.inputValue('.toast input.namefixin')) === 'Jo', 'Change it asks for the name right there, starting from the guess, nothing changed yet');
  await page.locator('.toast input.namefixin').press('Enter'); await page.waitForTimeout(300);
  x = await last();
  ok(x.name === 'Jo' && x.text === 'wings of fire 2', 'an empty name box keeps it as it was');
  await save('wings of fire 4 for jo 7155550311');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click(); await page.waitForTimeout(300);
  await page.locator('.toast input.namefixin').pressSequentially('lupe', { delay: 120 }); await page.locator('.toast input.namefixin').press('Enter'); await page.waitForTimeout(300);
  x = await last();
  ok(x.name === 'Lupe' && x.text === 'wings of fire 4' && x.nameFix === 'changed', 'typing over the guess (lowercase) saves "Lupe" and the old name does not go into the title (zv223)');
  ok(/Saved for Lupe: wings of fire 4\./.test(await page.locator('#toasttray').innerText()), 'it says "Saved for Lupe: …" (not "Fixed")');
  await page.locator('.toast', { hasText: 'Saved for Lupe' }).locator('button', { hasText: 'Undo' }).click(); await page.waitForTimeout(300);
  x = await last();
  ok(x.name === 'Jo' && x.text === 'wings of fire 4', 'Undo puts the old name back');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click().catch(() => {});
  await save('the girl for tess 7155550314');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click(); await page.waitForTimeout(300);
  await page.click('.toast .titlepart'); await page.waitForTimeout(300);
  x = await last();
  ok(!x.name && x.text === 'the girl for tess' && x.nameFix === 'title word', '"is part of the title" puts the word back in the title');
  ok(/Title fixed: the girl for tess\. Who is it for\?/.test(await page.locator('#toasttray').innerText()) && (await page.inputValue('.toast input.namefixin')) === '', 'then it asks who it is for, with an empty box (zv229)');
  await page.locator('.toast input.namefixin').pressSequentially('rosa diaz', { delay: 100 }); await page.locator('.toast input.namefixin').press('Enter'); await page.waitForTimeout(300);
  x = await last();
  ok(x.name === 'Rosa Diaz' && x.text === 'the girl for tess', 'the real name is saved and the title stays whole: ' + JSON.stringify([x.name, x.text]));
  await save('the women for rob 7155550511');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click(); await page.waitForTimeout(300);
  x = await last();
  ok(x.name === 'Rob' && x.text === 'the women', 'Yes on "for rob" takes the "for" out of the title too (zv228): ' + x.text);
  await save('dog man for gran 7155550312');
  x = await last();
  ok(!x.name && /for gran/.test(x.text), '"for gran" is never guessed');
  await save('the hobbit for mia 7155550313');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click(); await page.waitForTimeout(300);
  await page.locator('.toast input.namefixin').fill('McKay'); await page.locator('.toast input.namefixin').press('Enter'); await page.waitForTimeout(300);
  ok((await last()).name === 'McKay', 'a name typed with capitals keeps them');
  await save('percy jackson 6 nora 7155550199');
  ok(/Is "nora" the name\? Yes/.test(await lastToast()), 'a lone word gets a one-tap ask');
  ok(/Training: add the customer's name|Saved/.test(await lastToast()), 'save message shown');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click(); await page.waitForTimeout(300);
  x = await last();
  ok(x.name === 'Nora' && x.text === 'percy jackson 6' && x.nameFix === 'yes', 'Yes moves "nora" from the title to the name');
  await page.fill(B, 'hold the women for hope 7155550321'); await page.locator(B).first().press('Enter'); await page.waitForTimeout(600);
  const hn = await page.evaluate(() => { const i = [...document.querySelectorAll('main input')].find(e => /name/i.test(e.getAttribute('aria-label') || e.placeholder || '') && e.offsetParent); return i ? i.value : null; });
  ok(hn === 'Hope', 'the hold form fills the name box from "for hope" (got ' + hn + ')');
  await page.click('button:has-text("Save as a hold")'); await page.waitForTimeout(500);
  x = await last();
  ok(x.hold && x.name === 'Hope' && x.text === 'the women', 'saving the hold takes "for hope" out of the title (got ' + x.text + ')');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
