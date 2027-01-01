// Getting in, from people who tried it as staff and owners of another store. Names and addresses are made up.
// Run: node tests/newstore-getin-test.js
//   A. the plain address on a new device says where a store code goes, before and after a wrong try
//   B. a store opened by its code names that code, and never asks for it again
//   C. a used or run-out emailed link says so and how to get in, and its reason leaves the address
//   D. Copy in a browser that refuses: the words show, picked and ready
//   E. the invite message to text has the store code; someone with a login is told how to use an emailed code
const { open, ok, end } = require('./helpers-signedin.js');
const mk = { code: 'maple-42', url: `https://${'a'.repeat(20)}.supabase.co`, key: 'sb_publishable_maplemaple' };
const docs = { setup: { version: 1, data: { main: { name: 'Maple Books', quick: { done: true }, type: 'bookstore' } } } };

(async () => {
  const x = await open({ roles: { 'olive@t.local': 'owner' }, docs, fn: { 'invite-member': () => ({ ok: true, existed: true }) } }, { files: { '/app/stores/maple-42.json': JSON.stringify(mk) } }),
    { p } = x;
  const clear = async () => {
    await x.blank();
    await p.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  };
  const gate = () => p.innerText('#gate');
  await x.ctx.route(/\/auth\/v1\/(token\?grant_type=password|otp)/, r => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors, body: '' });
    const otp = /otp/.test(r.request().url());
    r.fulfill({
      status: otp ? 422 : 400,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify(
        otp
          ? { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }
          : { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
      ),
    });
  });
  const said = async re => {
    await p.waitForFunction(s => new RegExp(s, 'i').test(document.getElementById('gateMsg').textContent), re, { timeout: 8000 }).catch(() => {});
    return p.innerText('#gateMsg');
  };
  const tryPw = async () => {
    await p.fill('#email', 'pat@maple.test');
    await p.fill('#password', 'right-password-1');
    await p.click('#pwForm button[type=submit]');
    return said('do not match');
  };

  await clear();
  await p.goto(x.APP);
  await x.wait('gate');
  ok(/Were you given a store code\?/.test(await gate()) && (await p.isVisible('#gateCode')), 'A. a new device says where a store code goes');
  ok(/type it in the box below first/.test(await tryPw()), 'A. a wrong email or password points to the store code too');
  await p.click('#sendBtn');
  ok(/type it in the box below first/.test(await said('not set up yet')), 'A. so does an email this store does not know');

  await p.fill('#gateCode', 'Maple-42 ');
  await p.click('.storeway button');
  await p.waitForURL(/store=maple-42/);
  await p.waitForSelector('#now:not([hidden]), #gate:not([hidden])', { timeout: 5000 }).catch(() => {});
  ok(/index\.html\?store=maple-42/.test(p.url()), 'A. the code typed there opens that store');

  await clear();
  await p.goto(x.APP + '?store=maple-42');
  await p.waitForURL(/index\.html\?store=maple-42/);
  await x.wait('gate');
  ok(!(await p.$('.storeway')) && /Store code: maple-42/.test(await gate()), 'B. a store opened by its code says which, and does not ask for it');
  ok(/store with code maple-42/.test(await tryPw()), 'B. a wrong try names the store it looked in');

  await clear();
  await p.goto(x.APP + '?store=maple-42#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await p.waitForURL(/index\.html\?store=maple-42/);
  await x.wait('gate');
  ok(/used already or ran out/.test(await said('used already')) && /Email me a sign-in code/.test(await p.innerText('#gateMsg')), 'C. a dead link says so and what to do');
  ok(!/error/.test(p.url()), 'C. the reason is out of the address');

  await clear();
  await x.start('olive@t.local');
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } });
    document.execCommand = () => false;
    SSApp.copy('Hi Pat, here is the link');
  });
  await p.waitForSelector('.copybox textarea');
  ok(
    (await p.inputValue('.copybox textarea')) === 'Hi Pat, here is the link' &&
      (await p.evaluate(() => {
        const t = document.activeElement;
        return t.tagName === 'TEXTAREA' && t.selectionEnd - t.selectionStart === t.value.length;
      })),
    'D. the words show, already picked',
  );
  await p.click('.copybox .btn');
  ok(!(await p.$('.copybox')), 'D. Done closes it');

  const text = await p.evaluate(() => {
    window.STUBE.other = true;
    window.STUBE.code = 'maple-42';
    return SSApp.inviteText('pat@maple.test', 'Pat Vale');
  });
  ok(/Hi Pat/.test(text) && /store code, it is maple-42/.test(text), 'E. the message to text has the store code');
  await p.evaluate(() => {
    const c = SSApp.inviteTrouble('pat@maple.test', 'Pat');
    document.querySelector('main').append(c);
    c.querySelectorAll('button')[1].click();
  });
  await p.waitForFunction(() => /already have a login/.test(document.body.textContent)).catch(() => {});
  ok(/already have a login, so no email went out.*sign-in code/.test(await p.evaluate(() => document.body.textContent)), 'E. someone with a login: how they get in');
  ok(!x.errs.length, 'no errors on the page ' + x.errs.join(' | '));
  await end(x);
})();
