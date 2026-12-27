// Run: node tests/asktablet-test.js. The store tablet: "Ask a question" starts empty for the next person tapped in. What
// the last person typed, asked and got as an answer never shows, also when the answer comes in after the switch.
const {open, ok, end} = require('./helpers-signedin');
const T = {main:[{id:'pO', n:'Olive', tier:'owner'}, {id:'pK', n:'Kayla', tier:'staff'}, {id:'pL', n:'Lee', tier:'staff'}]};
const DB = {roles:{'olive@t.local':'owner'}, docs:{
  shifts:{version:1, data:{v:1, team:T, sched:{main:[]}, punches:{main:[]}, checks:{}, lists:{}, opts:{main:{}}}},
  pay:{version:1, data:{people:{}}}}, pins:{'9999':'pO', '1111':'pK', '2222':'pL'}, levels:{pO:'owner', pK:'staff', pL:'staff'}};
(async () => {
  const t = await open(DB, {}); await t.start('olive@t.local', {'shop-steady-kiosk':'main'});
  const go = async id => { await t.p.evaluate(id => { location.hash = '#/' + id; SSApp.route(); }, id); await t.p.waitForTimeout(400); };
  const tap = async pin => { await t.p.evaluate(() => SSApp.lockNow()); await go('kiosk');
    for (const d of pin) await t.p.locator('main button').getByText(d, {exact:true}).first().click();
    await t.p.waitForTimeout(300);
    if (!await t.p.evaluate(() => !!SSApp.whoNow())) await t.p.locator('main button', {hasText:/^(Enter|OK|Go|✓)$/}).first().click({timeout:1500}).catch(() => {});
    await t.p.waitForTimeout(700); return t.p.evaluate(() => (SSApp.whoNow() || {}).n || ''); };
  const seen = () => t.p.evaluate(() => document.querySelector('main').innerText + ' ' + [...document.querySelectorAll('main textarea')].map(x => x.value).join(' '));
  const ask = async q => { await t.p.fill('main textarea', q); await t.p.locator('main form button[type=submit]').first().click(); await t.p.waitForTimeout(400); };
  // the assistant answers when the test says so
  await t.p.evaluate(() => { SSApp.ai.ready = () => true; window.answers = [];
    Object.defineProperty(SSApp.sb, 'functions', {value:{invoke:n => n === 'ask'
      ? new Promise(r => { window.answers.push(a => r({data:{answer:a, left:9}, error:null})); }) : Promise.resolve({data:null, error:{message:'off'}})}}); });

  ok(await tap('9999') === 'Olive', 'the owner taps in'); await go('ask');
  await ask('zebra profit last month');
  await t.p.evaluate(() => { window.answers.shift()('It was QUAGGA dollars'); }); await t.p.waitForTimeout(400);
  ok(/zebra/.test(await seen()) && /QUAGGA/.test(await seen()), 'the owner sees the question and its answer');
  await go('home'); await go('ask');
  ok(/QUAGGA/.test(await seen()), 'the same person keeps the conversation on the way back');
  await t.p.fill('main textarea', 'half typed okapi');

  ok(await tap('2222') === 'Lee', 'Lee taps in'); await go('ask');
  ok(await t.p.locator('main textarea').count() === 1 && !/zebra|QUAGGA|okapi/.test(await seen()), 'Lee starts empty: no question, answer or typed words');

  await ask('lemur question'); ok(await t.p.evaluate(() => window.answers.length) === 1, 'Lee\'s question is on its way');
  ok(await tap('1111') === 'Kayla', 'Kayla taps in before the answer'); await go('ask');
  await t.p.evaluate(() => { window.answers.shift()('LATEANSWER for Lee'); }); await t.p.waitForTimeout(400);
  ok(!/lemur|LATEANSWER/.test(await seen()), 'an answer that comes in late does not show to Kayla');
  await ask('gecko question'); await t.p.evaluate(() => { window.answers.shift()('GECKO answer'); }); await t.p.waitForTimeout(400);
  ok(/GECKO answer/.test(await seen()), 'Kayla can ask and get an answer');
  // the same for the "?" in the corner (Ask the app)
  const sheet = () => t.p.evaluate(() => { const s = document.querySelector('.junesheet'); return s && !s.hidden ? s.innerText : ''; });
  await tap('9999'); await go('checklists');
  await t.p.evaluate(() => SSJune.openSheet('zebra profit last month')); await t.p.waitForTimeout(400);
  await t.p.evaluate(() => { const f = window.answers.shift(); if (f) f('It was QUAGGA dollars'); }); await t.p.waitForTimeout(400);
  ok(/zebra/.test(await sheet()), 'Ask the app: the owner sees the question');
  await tap('2222'); await go('checklists'); await t.p.evaluate(() => SSJune.openSheet()); await t.p.waitForTimeout(300);
  ok(/What do you need/.test(await sheet()) && !/zebra|QUAGGA/.test(await sheet()), 'Ask the app: Lee starts empty');
  await t.p.evaluate(() => { location.hash = '#/kiosk'; }); await t.p.waitForTimeout(300);
  await t.p.evaluate(() => SSJune.openSheet('lemur question')); await t.p.waitForTimeout(300);
  await t.p.evaluate(() => SSApp.lockNow()); await t.p.waitForTimeout(1500);
  ok(await sheet() === '' && await t.p.evaluate(() => !/lemur/.test(document.body.innerText)), 'Ask the app: a lock closes it on Who\'s working too');
  ok(t.errs.length === 0, 'no page errors ' + t.errs.slice(0, 2).join(' '));
  await t.b.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
