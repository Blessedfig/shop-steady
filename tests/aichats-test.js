// Run: node tests/aichats-test.js [screenshot folder]. "Bring in your AI chats" (aichats-data.js + aichats.js):
//   A. the readers: ChatGPT, Claude and Gemini exports (made-up samples, built into real zips here) become one chat shape
//   B. the keyword sort hides personal and picture chats; lines get a sensible home; the summary reader; the secret guard
//   C. in the demo app: the owner drops a zip, personal chats are hidden, ticks chats, keeps lines into Store facts,
//      Teach your store, Notes, Social posts, Town notes and Ideas; staff can't open it; town notes show on What will sell
const zlib = require('zlib'), fs = require('fs'), path = require('path'), os = require('os');
const AD = require('../app/aichats-data.js');
const OUT = process.argv[2] || os.tmpdir();
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// a real zip (deflate) built by hand: local headers, central directory, end record
function zip(files){
  const locals = [], central = []; let off = 0;
  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  for (const [name, text] of files){
    const raw = Buffer.from(text), comp = zlib.deflateRawSync(raw), nb = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc(raw), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc(raw), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, comp); central.push(ch, nb); off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const gptConv = (id, title, sec, turns) => { const mapping = {root:{id:'root', message:null, parent:null, children:['m0']}}; let prev = 'root';
  turns.forEach(([role, text], i) => { const k = 'm' + i; mapping[k] = {id:k, parent:prev, children:i + 1 < turns.length ? ['m' + (i + 1)] : [], message:{author:{role}, content:{content_type:'text', parts:[text]}}}; prev = k; });
  return {id, title, create_time:sec, mapping, current_node:prev}; };
const T = Date.UTC(2026, 9, 8) / 1000;
const GPT = [
  gptConv('c1', 'Antigo Downtown Slowdown Reasons', T, [['user', 'Why has there been a slow down the last month in Antigo downtown? Fewer cars and pedestrians.'], ['assistant', 'The farmers market ended October 3, and summer visitors are gone. Compare September this year against last September.']]),
  gptConv('c2', 'Ingram free freight threshold', T - 86400 * 30, [['user', 'What is Ingram free shipping amount?'], ['assistant', 'Ingram gives free freight on qualifying orders of 20 units or more.']]),
  gptConv('c3', 'Store Reading Policy', T - 86400 * 40, [['user', 'We always greet every visitor and recommend three titles. We are open Tuesday through Sunday 10 to 5, closed Monday.'], ['assistant', 'That is a clear routine.']]),
  gptConv('c4', 'Newborn Budget Estimate', T - 86400 * 50, [['user', 'How much does a baby cost the first year?'], ['assistant', 'About $15,000.']]),
  gptConv('c5', 'Create Landscape Illustration', T - 86400 * 60, [['user', 'Paint the bookstore in gouache'], ['assistant', 'Edit']]),
  gptConv('c6', 'Bookshelf Competition Ideas', T - 86400 * 70, [['user', 'Show me your shelves! I have gift cards to award on Facebook 📚'], ['assistant', 'Drop your bookshelf photo in the comments.']])
];
const CLAUDE = [{uuid:'u1', name:'Faire terms', created_at:'2026-11-17T10:00:00Z', chat_messages:[{sender:'human', text:'Faire gave me Net 60 terms. How do I keep from overbuying?'}, {sender:'assistant', text:'Set a monthly cap at 30% of last month\'s sales.'}]}];
const GEMINI = [{header:'Gemini Apps', title:'Prompted What is the busiest season for Antigo tourism?', time:'2026-06-07T12:00:00Z', safeHtmlItem:[{html:'<p>Summer is busiest; <b>January to March</b> is the slow stretch.</p>'}]},
  {header:'Search', title:'Searched for weather', time:'2026-06-07T12:00:00Z'}];

(async () => {
  // ---------- A. readers ----------
  const gz = zip([['conversations.json', JSON.stringify(GPT)], ['chat.html', '<html></html>'], ['user.json', '{"email":"x"}']]);
  const g = await AD.readExport('export.zip', new Uint8Array(gz));
  ok(g.chats.length === 6 && g.src === 'ChatGPT', 'ChatGPT zip: 6 chats read (' + g.chats.length + ', ' + g.src + ')');
  const slow = g.chats.find(c => c.title === 'Antigo Downtown Slowdown Reasons');
  ok(slow && slow.msgs.length === 2 && slow.msgs[0].who === 'me' && slow.at === '2026-10-08', 'ChatGPT messages in order, with date');
  const cz = await AD.readExport('data-2026.zip', new Uint8Array(zip([['conversations.json', JSON.stringify(CLAUDE)], ['users.json', '[]']])));
  ok(cz.chats.length === 1 && cz.chats[0].src === 'Claude' && cz.chats[0].msgs[1].who === 'ai', 'Claude zip read');
  const mz = await AD.readExport('takeout.zip', new Uint8Array(zip([['Takeout/My Activity/Gemini Apps/MyActivity.json', JSON.stringify(GEMINI)]])));
  ok(mz.chats.length === 1 && /January to March/.test(mz.chats[0].msgs[1].t) && !/<b>/.test(mz.chats[0].msgs[1].t), 'Gemini Takeout read, HTML stripped, non-Gemini activity skipped');
  const js = await AD.readExport('conversations.json', new TextEncoder().encode(JSON.stringify(GPT)));
  ok(js.chats.length === 6, 'a bare conversations.json works too');
  let bad = ''; try { await AD.readExport('x.zip', new Uint8Array([1, 2, 3])); } catch(e){ bad = e.message; }
  ok(/not a zip/.test(bad), 'a broken file gives a plain message');

  // ---------- B. sort, lines, summary, secrets ----------
  const sorted = Object.fromEntries(g.chats.map(c => [c.title, AD.sortChat(c)]));
  ok(sorted['Newborn Budget Estimate'].hidden && sorted['Newborn Budget Estimate'].group === 'personal', 'personal chat hidden');
  ok(sorted['Create Landscape Illustration'].hidden && sorted['Create Landscape Illustration'].group === 'art', 'picture prompt hidden');
  ok(!sorted['Antigo Downtown Slowdown Reasons'].hidden && sorted['Antigo Downtown Slowdown Reasons'].group === 'town', 'town chat sorted to Town (' + sorted['Antigo Downtown Slowdown Reasons'].group + ')');
  ok(sorted['Ingram free freight threshold'].group === 'vendors', 'vendor chat sorted to Vendors (' + sorted['Ingram free freight threshold'].group + ')');
  ok(sorted['Store Reading Policy'].group === 'store', 'store chat sorted to Store (' + sorted['Store Reading Policy'].group + ')');
  const ln = AD.linesOf(g.chats.find(c => c.title === 'Ingram free freight threshold'));
  ok(ln.some(l => /20 units/.test(l.t) && l.home === 'vendor'), 'the Ingram line goes to Vendor know-how');
  const rl = AD.linesOf(g.chats.find(c => c.title === 'Store Reading Policy'));
  ok(rl.some(l => /greet every visitor/.test(l.t) && l.home === 'routine'), 'the greeting line goes to How we do it here (' + rl.map(l => l.home).join(',') + ')');
  const sc = (title) => AD.sortChat({title, msgs:[{who:'me', t:''}]});
  ok(!sc('Cookbook display ideas').hidden && !sc('Shipping weight for Faire').hidden && !sc('Vendor relationship tips').hidden, 'store words like cookbook, weight, relationship are not hidden as personal');
  ok(sc('Dinner recipes').hidden && sc('Pixel art sprite').hidden, 'personal and art chats are hidden');
  ok(rl.some(l => /Tuesday through Sunday 10 to 5/.test(l.t) && l.home === 'fact'), 'the hours line goes to Store fact');
  ok(!AD.linesOf(slow).some(l => /^Edit$/.test(l.t)), 'filler is dropped');
  const sum = AD.readSummary('Here you go:\nFACT: We open at 10, six days a week\n- VENDOR: Ingram ships free at 20 units\n**TOWN:** Jan-Mar is slow\nIDEA: Priced books in the rentals\nNOTE: ignored');
  ok(sum.length === 4 && sum.map(x => x.home).join() === 'fact,vendor,town,idea', 'summary lines read by label (' + sum.map(x => x.home).join() + ')');
  ok(AD.looksSecret('password: Fig2024!') && AD.looksSecret('card 4111 1111 1111 1111') && AD.looksSecret('EIN 12-3456789') && !AD.looksSecret('Ingram ships free at 20 units'), 'secret guard');
  const sug = AD.readSummary('IDEA: Bundle three used mysteries (your suggestion)\nFACT: Ingram minimum is 20 units (check)');
  ok(sug[0].who === 'ai' && sug[0].t === 'Bundle three used mysteries' && sug[1].check && sug[1].t === 'Ingram minimum is 20 units' && sug[1].who === 'me', 'AI suggestions and unsure lines are marked');
  ok(/only what I told you or decided/.test(AD.SUM_PROMPT) && /not memory/.test(AD.SUM_PROMPT), 'summary prompt asks for only what the owner said, from this chat');
  const ask = AD.askPrompt({name:'The Shop', kind:'bookstore', town:'Antigo, WI', margin:'50%'});
  ok(/The Shop, bookstore/.test(ask) && /50% margin/.test(ask) && /\(guess\)/.test(ask) && /money per hour/.test(ask), 'question shape fills in store facts');
  ok(AD.GUIDES.copilot && AD.GUIDES.copilot.paste && Object.values(AD.GUIDES).every(g => g.setup && g.checked), 'every AI has a setup line; Copilot uses the paste route');
  ok(/FACT:/.test(AD.storeCard({name:'The Shop', town:'Antigo, WI'})) && /The Shop/.test(AD.storeCard({name:'The Shop'})), 'store card');

  // ---------- C. the screen ----------
  const { chromium } = require('playwright');
  const ROOT = path.join(__dirname, '..');
  const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
  const zipPath = path.join(os.tmpdir(), 'aichats-sample.zip'); fs.writeFileSync(zipPath, gz);
  const b = await chromium.launch();
  for (const [label, vp] of [['phone', {width:390, height:900}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, decodeURIComponent(u)); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForFunction(() => window.SSApp && window.SSAIChats);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const go = async hh => { await p.evaluate(hh => { if (location.hash === hh) SSApp.route(); else location.hash = hh; }, hh); await p.waitForTimeout(300); };
    const main = () => p.evaluate(() => document.querySelector('main').innerText);

    await setTier('staff'); await go('#/aichats');
    ok(!/Drop the file here/.test(await main()), label + ': staff can\'t bring chats in');
    await setTier('owner'); await go('#/home'); await go('#/aichats');
    let t = await main();
    ok(/Get your chat history/.test(t) && /Data controls/.test(t) && /Drop the file here/.test(t), label + ': guide and drop box shown');
    await p.click('button[role=tab]:has-text("Gemini")'); await p.waitForTimeout(150);
    ok(/takeout\.google\.com/.test(await main()), label + ': Gemini steps switch in');
    await p.click('button[role=tab]:has-text("Copilot")'); await p.waitForTimeout(150);
    ok(/No file for Copilot/.test(await main()), label + ': Copilot points to the paste box');
    await p.click('button[role=tab]:has-text("ChatGPT")'); await p.waitForTimeout(150);
    if (label === 'phone') await p.screenshot({path:OUT + '/aichats-1-start-phone.png', fullPage:true});
    await p.setInputFiles('input[type=file]', zipPath); await p.waitForFunction(() => /Pick the chats/.test(document.querySelector('main').innerText));
    t = await main();
    ok(/6 chats/.test(t) && /2 look personal or are picture prompts/.test(t), label + ': 6 read, 2 hidden');
    ok(!/Newborn Budget/.test(t) && !/Create Landscape/.test(t), label + ': hidden chats not listed');
    await p.click('button:has-text("Show them anyway")'); await p.waitForTimeout(150);
    ok(/Newborn Budget/.test(await main()), label + ': hidden chats can be shown on purpose');
    await p.click('button:has-text("Hide them again")'); await p.waitForTimeout(150);
    for (const name of ['Ingram free freight threshold', 'Store Reading Policy', 'Antigo Downtown Slowdown Reasons', 'Bookshelf Competition Ideas'])
      await p.locator('label.checkrow', {hasText:name}).locator('input').check();
    if (label === 'desktop') await p.screenshot({path:OUT + '/aichats-2-list-desktop.png', fullPage:true});
    if (label === 'phone') await p.screenshot({path:OUT + '/aichats-2-list-phone.png', fullPage:true});
    await p.click('button:has-text("Look at the 4 ticked chats")'); await p.waitForTimeout(200);
    // go through each chat, keeping the line we expect
    const keepLine = async (re, home) => { const row = p.locator('.aichat-line', {has:p.locator('textarea', {hasText:re})}).first();
      if (!(await row.count())) return false; if (home) await row.locator('select').selectOption(home); await row.locator('button:has-text("Keep")').click(); await p.waitForTimeout(250); return true; };
    const seenTitles = [];
    for (let i = 0; i < 4; i++){
      const title = await p.evaluate(() => document.querySelector('main h2').textContent); seenTitles.push(title);
      if (/Ingram/.test(title)) ok(await keepLine(/20 units/), label + ': Ingram line kept (vendor)');
      if (/Reading Policy/.test(title)){ ok(await keepLine(/greet every visitor/), label + ': greeting line kept (routine)'); ok(await keepLine(/Tuesday through Sunday/, 'fact'), label + ': hours line kept (fact)');
        if (label === 'phone') await p.screenshot({path:OUT + '/aichats-3-lines-phone.png', fullPage:true}); }
      if (/Slowdown/.test(title)){ ok(await keepLine(/farmers market ended/, 'town'), label + ': town line kept'); ok(await keepLine(/Fewer cars/, 'idea'), label + ': idea kept'); }
      if (/Bookshelf/.test(title)) ok(await keepLine(/Show me your shelves/, 'post'), label + ': post kept');
      await p.click('main button:has-text("Next chat"), main button:has-text("Finish")'); await p.waitForTimeout(250);
    }
    ok(/All done/.test(await main()), label + ': finished (' + seenTitles.join(' / ') + ')');
    const st = await p.evaluate(() => { const s = SSApp.state(); return {know:(s.knowhow.items || []).filter(x => /ai|ChatGPT/.test(x.from || '')).map(x => x.area + ':' + x.t), town:s.aimport.town.map(x => x.t), ideas:s.aimport.ideas.map(x => x.t),
      posts:s.social.posts.filter(x => x.from).map(x => x.status), notes:(s.notes || []).filter(x => x.from).length, seen:Object.keys(s.aimport.seen).length, hours:SSApp.facts.get('hours.week'), from:(s.aimport.town[0] || {}).from}; });
    ok(st.know.length === 2 && st.know.some(k => /20 units/.test(k)), label + ': 2 draft lessons in Teach your store ' + JSON.stringify(st.know));
    ok(st.town.length === 1 && /ChatGPT chat "Antigo Downtown Slowdown Reasons", Oct 8, 2026/.test(st.from), label + ': town note with where it came from (' + st.from + ')');
    ok(st.ideas.length === 1 && st.posts.join() === 'waiting', label + ': idea kept, post waits for OK');
    ok(st.seen === 4, label + ': 4 chats marked as looked at');
    ok(st.hours && st.hours.mon === null && st.hours.tue && st.hours.tue[0] === '10:00' && st.hours.sun, label + ': hours saved to Store facts ' + JSON.stringify(st.hours).slice(0, 80));
    // the chat text itself is not in saved state
    const saved = await p.evaluate(() => localStorage.getItem('shop-steady-v1') || '');
    ok(!/How much does a baby cost/.test(saved) && !/Compare September this year/.test(saved), label + ': chats themselves are not saved');
    // paste a summary
    await p.click('button:has-text("Back to the list")'); await p.waitForTimeout(200);
    await p.click('summary:has-text("paste a summary")');
    await p.fill('textarea[aria-label="The AI\'s summary"]', 'IDEA: A summer reading passport\nTOWN: The flea market is the first Friday of September\nFACT: password: hunter2');
    await p.waitForTimeout(600);
    ok((await p.locator('.aichat-line').count()) === 3, label + ': summary lines listed');
    await p.locator('.aichat-line', {has:p.locator('textarea', {hasText:'password'})}).locator('button:has-text("Keep")').click(); await p.waitForTimeout(200);
    ok(!(await p.evaluate(() => JSON.stringify(SSApp.state()).includes('hunter2'))), label + ': a password line is refused');
    await p.locator('.aichat-line', {has:p.locator('textarea', {hasText:'flea market'})}).locator('button:has-text("Keep")').click(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => SSApp.state().aimport.town.length === 2), label + ': summary town line kept');
    await p.click('summary:has-text("Set your AI up")'); t = await main();
    ok(/store card/i.test(t) && /Never ask me for passwords/.test(t) && /Ask business questions in this shape/.test(t) && /Skills/.test(t), label + ': setup guide with store card, question shape, each AI');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), label + ': nothing runs off the side of the screen');
    if (label === 'phone') await p.screenshot({path:OUT + '/aichats-4-setup-phone.png', fullPage:true});
    // Ideas and town notes, and What will sell shows the seasonal town notes
    await go('#/ideas'); t = await main();
    ok(/Town notes/.test(t) && /farmers market ended/.test(t) && /Fewer cars/.test(t), label + ': Ideas and town notes list');
    await go('#/trends'); t = await main();
    ok(/From your town notes/.test(t), label + ': What will sell shows seasonal town notes');
    await go('#/aichats'); t = await main();
    ok(/Learn this|Bring in your AI chats: what you already worked out/.test(t), label + ': Learn this lesson on the screen');
    await go('#/settings'); ok(/Bring in your AI chats/.test(await main()), label + ': listed in Settings');
    ok(!errs.length, label + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  if (fails){ console.log('\n' + fails + ' problem(s)'); process.exit(1); }
  console.log('\nAll AI chats checks passed');
})();
