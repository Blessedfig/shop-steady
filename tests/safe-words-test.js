// Run: node tests/safe-words-test.js
// What the app says and does where a store's private things are concerned (all names made up).
//   A. Team logins, Remove: says the tablet PIN ends and door codes don't change by themselves
//   B. Store mode under the owner's or a manager's login: a plain warning first, and it can still be done
//   C. Download all your data: for reading and keeping, not to load back in; door codes aren't in it
//   D. the copied mailing list: a name that starts like a formula stays text, a phone number stays as typed
const {open, ok, end} = require('./helpers-signedin.js');
const docs = () => ({setup:{version:1, data:{main:{name:'Fig', quick:{done:true}, type:'retail'}}}, shifts:{version:1, data:{v:1, team:{main:[]}, sched:{}, punches:{}}},
  people:{version:1, data:{v:1, customers:{main:[{id:'c1', n:'=1+2, Ada', email:'ada@t.local', phone:'+1 (555) 010-0199', orders:[]}, {id:'c2', n:'Bo "B" Lee', email:'@bo', phone:'555-0100', orders:[]}]}}}, custmem:{version:1, data:{cards:{}}}});
(async () => {
  for (const role of ['owner', 'manager']){
    const said = [], x = await open({roles:{'olive@t.local':role, 'gone@t.local':'staff'}, docs:docs()}, {dialog:d => { said.push(d.message()); d.accept(); }}), {p} = x;
    const go = async h => { await p.evaluate(h => { location.hash = '#/x'; location.hash = h; }, h); await p.waitForTimeout(1200); return (await p.locator('main').innerText()).replace(/\s+/g, ' '); };
    await x.start('olive@t.local'); await x.wait('saved');
    let t = await go('#/kiosk');
    ok(/Please don't leave the store tablet signed in as (the owner|a manager)/.test(t) && await p.locator('.card.warn.ownlogin').count() === 1 && await p.locator('.useownlogin').count() === 1, 'B. store mode as ' + role + ': warned plainly, and still possible');
    if (role === 'owner'){
      await go('#/logins'); await p.locator('button[aria-label*="gone@t.local"]').click(); await p.waitForTimeout(700);
      const toast = await p.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' '));
      ok(said.some(s => /tablet PIN/.test(s) && /Door and alarm codes don't change by themselves/.test(s)), 'A. the question before says what ends and what does not');
      ok(/tablet PIN ends too/.test(toast) && /change any door or alarm code/.test(toast), 'A. and so does the line after');
      t = await go('#/setup'); const c = (await p.locator('.downloadcard').innerText()).replace(/\s+/g, ' ');
      ok(/copy to read and keep/.test(c) && /can't load it back in/.test(c) && /door and alarm codes, and the keys/.test(c), 'C. the download says what it is, what it is not and what is left out');
      const list = await p.evaluate(async () => { const S = SSApp.state(); ['c1', 'c2'].forEach(id => { SSCustMem.card(id).mail = {ok:'2026-12-24', how:'text'}; }); let got = ''; SSApp.copy = s => { got = s; }; location.hash = '#/x'; location.hash = '#/whois'; await new Promise(r => setTimeout(r, 900)); const b = [...document.querySelectorAll('main button')].find(b => /copy the mailing list/.test(b.textContent)); if (b) b.click(); return got; });
      ok(list === 'name,email,phone,how,yes on\n"\'=1+2, Ada",ada@t.local,+1 (555) 010-0199,text,2026-12-24\n"Bo ""B"" Lee",\'@bo,555-0100,text,2026-12-24', 'D. the copied mailing list: ' + JSON.stringify(list));
    }
    ok(!x.errs.length, 'no page errors' + (x.errs.length ? ': ' + x.errs.join(' | ') : '')); await x.b.close();
  }
  end();
})().catch(e => { console.error(e); process.exit(1); });
