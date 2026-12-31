// Run: node tests/signin-link-test.js
// A link that holds a sign-in (app/lib/linkask.js), the store a tab stays in (app/stores.js) and the invite text.
//   A. someone is signed in: a link for another person asks first; No keeps them, Yes changes it
//   B. nobody signed in: one question, unless the email was asked for on this device
//   C. a link for the person already signed in, and one that can't be read
//   D. two stores in two tabs: a switch in one never changes the other, not even after a reload
//   E. a device with only Quick notes on it asks before it changes store
//   F. the invite text for a store with a code carries the code
//   G. the home store's emailed link opens the home store on a device last used for another one
const {open, ok, end, session, HOME} = require('./helpers-signedin.js');
const A20 = 'a'.repeat(20), mk = {code:'maple-42', url:`https://${A20}.supabase.co`, key:'sb_publishable_maplemaple'};
const frag = e => { const s = session(e); return '#access_token=' + s.access_token + '&refresh_token=' + s.refresh_token + '&expires_in=3600&expires_at=' + s.expires_at + '&token_type=bearer&type=magiclink'; };
const docs = () => ({setup:{version:1, data:{main:{name:'Fig', quick:{done:true}, type:'retail'}}}});
(async () => {
  const db = {roles:{'olive@t.local':'owner', 'sam@t.local':'staff'}, docs:docs()}, x = await open(db, {files:{'/app/stores/maple-42.json':JSON.stringify(mk)}}), {p} = x;
  const asks = async () => { for (let i = 0; i < 50; i++){ if (await p.isVisible('#linkAsk').catch(() => false)) return true; if (await p.evaluate(() => !!(window.SSApp && SSApp.sb)).catch(() => false)) return false; await p.waitForTimeout(100); } return false; };
  const me = () => p.evaluate(() => window.SSApp && SSApp.myEmail);
  const signed = () => p.evaluate(() => { const k = Object.keys(localStorage).find(k => /auth-token$/.test(k)), s = k && JSON.parse(localStorage.getItem(k)); return s ? s.user.email : ''; });
  const go = async u => { await x.blank(); await p.goto(u); };
  const clear = async () => { await x.blank(); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); };

  // A
  await x.start('olive@t.local'); await go(x.APP + frag('sam@t.local'));
  ok(await asks() && /Sign in as sam@t\.local\?/.test(await p.innerText('#linkAsk')) && /signed in as olive@t\.local/.test(await p.innerText('#linkAsk')) && await signed() === 'olive@t.local', 'A. a link for someone else asks first, and nothing has changed yet');
  await p.click('#linkAsk .ghost'); await x.wait('in');
  ok(await me() === 'olive@t.local' && !/access_token/.test(p.url()), 'A. No: still the same person, and the link is out of the address');
  await go(x.APP + '?access_token=' + frag('sam@t.local').slice(14)); ok(await asks(), 'A. the same with the sign-in in the ? part');
  await go(x.APP + frag('sam@t.local')); await asks(); await p.click('#linkAsk .btn:not(.ghost)'); await x.wait('in'); await p.waitForTimeout(500);
  ok(await me() === 'sam@t.local' && !/access_token/.test(p.url()), 'A. Yes: signed in as the other person');

  // B
  await clear(); await p.goto(x.APP + frag('sam@t.local')); ok(await asks() && await signed() === '', 'B. nobody signed in (an invite, or a link nobody here asked for): one question');
  await p.click('#linkAsk .btn:not(.ghost)'); ok(await x.wait('in') && await me() === 'sam@t.local', 'B. Yes signs them in');
  await clear(); await p.goto(x.APP); await x.wait('gate'); await p.fill('#email', 'Sam@t.local'); await p.click('#sendBtn'); await p.waitForSelector('#codeForm:not([hidden])');
  await go(x.APP + frag('sam@t.local')); ok(!(await asks()) && await x.wait('in') && await me() === 'sam@t.local', 'B. their own request on this device: the link signs them in with no question');
  await clear(); await p.goto(x.APP); await x.wait('gate'); await p.fill('#email', 'sam@t.local'); await p.click('#sendBtn'); await p.waitForSelector('#codeForm:not([hidden])');
  await go(x.APP + frag('olive@t.local')); ok(await asks(), 'B. a link for another email than the one asked for still asks');
  await go(x.APP.replace(/$/, 'rewards.html') + frag('olive@t.local')); ok(await asks(), 'B. the Rewards page asks too');

  // C
  await x.start('olive@t.local'); await go(x.APP + frag('olive@t.local')); ok(!(await asks()) && await x.wait('in') && await me() === 'olive@t.local', 'C. a link for the person already signed in: no question');
  await go(x.APP + '#access_token=made-up'); ok(!(await asks()) && await x.wait('in') && await me() === 'olive@t.local' && !/access_token/.test(p.url()), 'C. a link that can\'t be read is dropped, and they stay signed in');

  // D
  const q = await x.ctx.newPage(); q.on('dialog', d => d.accept()); const codeOf = pg => pg.evaluate(() => STUBE.code);
  await q.goto(x.APP + 'store.html'); await q.fill('#code', 'maple-42'); await q.click('#f button'); await q.waitForURL(/index\.html\?store=maple-42/); await q.waitForTimeout(500);
  ok(await codeOf(q) === 'maple-42' && await p.evaluate(() => { SSApp.save(true); return STUBE.raw.getItem('stube-store').includes('maple-42'); }), 'D. (another tab switched this device to a second store)');
  await p.reload(); await x.wait('in'); ok(await codeOf(p) === 'home' && await me() === 'olive@t.local', 'D. the first tab stays in its own store after a reload');
  await q.goto(x.APP); ok(await codeOf(q) === 'maple-42', 'D. and the second in its own');
  const r = await x.ctx.newPage(); await r.goto(x.APP); ok(await codeOf(r) === 'maple-42', 'D. a new tab opens the store this device was switched to'); await r.close();
  // F
  ok(await q.evaluate(() => { const t = SSApp.inviteText('kit@t.local', 'Kit'); return t.includes('/app/?store=maple-42') && t.includes('kit@t.local'); }), 'F. the invite text carries the store code');
  ok(await p.evaluate(() => /\/app\/\n/.test(SSApp.inviteText('kit@t.local', 'Kit'))), 'F. the home store\'s stays plain'); await q.close();

  // G
  const homeFrag = e => { const s = session(e), t = s.access_token.split('.'); t[1] = Buffer.from(JSON.stringify(Object.assign(JSON.parse(Buffer.from(t[1], 'base64url')), {iss:`https://${HOME}.supabase.co/auth/v1`}))).toString('base64url'); return frag(e).replace(s.access_token, t.join('.')); };
  await clear(); await p.evaluate(m => { localStorage.setItem('stube-store', JSON.stringify(m)); localStorage.setItem('store:maple-42:shop-steady-v1', '{}'); }, mk); await p.goto(x.APP + homeFrag('sam@t.local')); await p.waitForURL(/store\.html/).catch(() => {}); await p.waitForTimeout(500);
  ok(/store\.html/.test(p.url()) && /set up for another store/.test(await p.innerText('main')), 'G. the home store\'s emailed link on a device last used for another store asks before it changes store');
  await p.click('#f button').catch(() => {}); ok(await asks() && await p.evaluate(() => STUBE.code) === 'home', 'G. then the link opens the home store, not the last one');

  // E
  await clear(); await p.goto(x.APP + 'jot.html#k=' + '0a'.repeat(18)); await p.waitForTimeout(300); await p.goto(x.APP + 'jot.html?store=maple-42#k=' + '0b'.repeat(18)); await p.waitForURL(/store\.html/); await p.waitForTimeout(600);
  ok(/store\.html/.test(p.url()) && /set up for another store/.test(await p.innerText('main')), 'E. a device used only for Quick notes asks before it changes store');

  ok(!x.errs.length, 'no page errors' + (x.errs.length ? ': ' + x.errs.join(' | ') : ''));
  await x.b.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
