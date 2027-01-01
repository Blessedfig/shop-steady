// Bring in your AI chats (#/aichats, owner) and Ideas and town notes (#/ideas, shift lead and up).
// Christian, Dec 6 2026: "data search my chat gpt for anything of relevance to the town or app, or business ... As part
// of the app." Most owners keep a lot of their business in a personal ChatGPT, Claude or Gemini chat, mixed with their
// private life. This screen moves the useful parts into the app's own homes in the first hour:
//   1. Get your file: tick-off steps for each AI's export (with a last-checked date; their menus move).
//   2. Drop the zip. It is read on this device only (aichats-data.js unzips it with the browser's own inflater).
//   3. Every chat is sorted with keyword rules; personal and art chats are hidden and never leave the device.
//   4. The owner ticks chats, then taps each useful line into a home: Store facts, Teach your store (a draft lesson),
//      vendor know-how, a Notes customer note, a Social post draft, a Town note or an Idea. Nothing is saved until Save.
//   Or: paste the answer to the "Sum this up for my store app" prompt (FACT:, ROUTINE:, VENDOR: ... lines).
// RULE (Dec 5 data rule): no AI here and no AI-kept data dump. The chat text itself is never stored; only the lines the
// owner keeps, each with "from <tool> chat '<title>', <date>". Which chats were already looked at is kept by id only.
// Data: state.aimport = {seen:{chatId:date}, town:[], ideas:[]} (shared). Town notes show on What will sell.
(function(){
  const A = window.SSApp, AD = window.SSAIChatsData; if (!A || !AD) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const at = t => (RANK[S().tier] || 1) >= RANK[t];
  const uid = () => (A.uid ? A.uid() : Math.random().toString(36).slice(2, 9));
  const now = () => new Date().toISOString();
  const site = () => S().site;
  function X(){ const s = S(); const x = s.aimport = s.aimport && typeof s.aimport === 'object' ? s.aimport : {};
    x.seen = x.seen || {}; x.town = x.town || []; x.ideas = x.ideas || []; return x; }
  const fromLine = c => c ? c.src + ' chat "' + c.title + '"' + (c.at ? ', ' + A.fmtDate(c.at) : '') : 'pasted summary';
  const short = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

  // ---------- this visit only (never saved: the chats stay on this device, in memory) ----------
  let chats = [], picked = new Set(), filter = 'all', showHidden = false, step = null, guide = 'chatgpt', loadedFrom = '', limit = 120, pasted = null;

  // ---------- saving one line to its home ----------
  async function keep(line, home, chat){
    const t = String(line || '').trim(); if (!t) return false;
    if (AD.looksSecret(t)) { toast('That looks like a password, card or ID number, so it was not kept.'); return false; }
    const src = fromLine(chat), s = S();
    if (home === 'fact'){
      const found = A.facts && A.facts.parse ? A.facts.parse(t).filter(x => x.key) : [];
      if (!found.length){ A.copy && A.copy(t); toast('The app couldn\'t pick a fact out of that line. It\'s copied: paste it into "Tell the app in your own words" on Store facts.'); return false; }
      let n = 0; for (const x of found){ try { await A.facts.set(x.key, x.val, {source:'ai chat'}); n++; } catch(e){ toast(e.message); } }
      if (n) toast('Saved to Store facts: ' + found.map(x => A.facts.show ? (window.SSFactsData.FACTS[x.key] || {}).t : x.key).join(', '));
      return n > 0;
    }
    if (home === 'routine' || home === 'vendor'){
      if (!window.SSKnow || !window.SSKnow.newItem){ toast('Teach your store is turned off for this store.'); return false; }
      window.SSKnow.newItem({t:short(t, 70), steps:[t], area:home === 'vendor' ? 'back' : (guessArea(t) || 'back'), why:'', status:'draft', from:src});
      A.save(); toast(home === 'vendor' ? 'Added to Teach your store as a buying lesson (draft)' : 'Added to Teach your store (draft). Finish its steps and why there.'); return true;
    }
    if (home === 'customer'){
      s.notes = s.notes || []; s.notes.unshift({id:uid(), site:site(), at:now(), when:now().slice(0, 16), kind:'customer', about:'', by:A.me(), text:t, from:src});
      A.save(); toast('Saved as a customer note in Notes'); return true;
    }
    if (home === 'post'){
      s.social = s.social || {}; s.social.posts = s.social.posts || [];
      s.social.posts.push({id:uid(), site:site(), by:A.me(), at:now(), status:'waiting', kind:'other', item:'', caption:t, photo:null, nets:['facebook'], from:src});
      A.save(); toast('Saved as a post draft. It waits in Social posts for your OK.'); return true;
    }
    const list = home === 'town' ? X().town : X().ideas;
    list.unshift({id:uid(), site:site(), t, from:src, at:now(), by:A.me()});
    A.save(); toast(home === 'town' ? 'Saved to Town notes' : 'Saved to Ideas'); return true;
  }
  function guessArea(t){
    const K = window.SSKnowData; if (!K) return null;
    if (/\b(open|unlock|morning)\b/i.test(t)) return 'open';
    if (/\b(close|lock up|night|end of (the )?day)\b/i.test(t)) return 'close';
    if (/\b(greet|recommend|help|customer|hand.?sell)\b/i.test(t)) return 'customers';
    if (/\b(register|checkout|cash|till|drawer|receipt)\b/i.test(t)) return 'counter';
    if (/\b(shelf|shelves|display|clean|dust|vacuum)\b/i.test(t)) return 'floor';
    if (/\b(deliver|box|receiv|stock|count)\b/i.test(t)) return 'receive';
    if (/\b(order|pickup|pick up|special order|hold)\b/i.test(t)) return 'orders';
    if (/\b(theft|steal|stole|shoplift|broke|problem|angry|refund)\b/i.test(t)) return 'problems';
    return null;
  }

  // ---------- 1. get your file ----------
  function guideCard(){
    const g = AD.GUIDES[guide];
    return h('div',{class:'card grid'},
      h('h2',null,'1. Get your chat history'),
      h('div',{class:'row', role:'tablist'}, Object.entries(AD.GUIDES).map(([k, x]) => h('button',{class:'btn sm' + (k === guide ? '' : ' ghost'), type:'button', role:'tab', 'aria-selected':String(k === guide), onclick:() => { guide = k; A.route(); }}, x.t))),
      h('ol',{class:'grid'}, g.steps.map(st => h('li',null, h('label',{class:'checkrow'}, h('input',{type:'checkbox'}), h('span',null, st))))),
      g.paste ? h('p',{class:'small'}, h('b',null,'No file for ' + g.t + ': '), 'use "Paste a summary from any AI chat" below.') : null,
      h('p',{class:'small muted'}, h('a',{href:g.url, target:'_blank', rel:'noopener noreferrer'}, g.t + '\'s own help page'), ' · steps last checked ' + A.fmtDate(g.checked) + '. If a menu moved, the help page has the new path.'));
  }

  // ---------- 2. drop the file ----------
  function dropCard(){
    const status = h('p',{class:'small', role:'status'}, loadedFrom ? 'Read ' + chats.length.toLocaleString() + ' chats from ' + loadedFrom + '.' : '');
    const input = h('input',{type:'file', accept:'.zip,.json,application/zip,application/json', 'aria-label':'Your chat export file'});
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0]; if (!f) return;
      status.textContent = 'Reading ' + f.name + ' on this device…';
      try {
        const r = await AD.readExport(f.name, new Uint8Array(await f.arrayBuffer()));
        if (!r.chats.length){ status.textContent = 'No chats found in that file. Use the zip the email link gives you, as it came.'; return; }
        chats = r.chats.map(c => Object.assign(c, AD.sortChat(c))); picked = new Set(); step = null; filter = 'all'; loadedFrom = f.name + ' (' + r.src + ')'; limit = 120;
        A.route();
      } catch(e){ status.textContent = (e && e.message) || 'That file couldn\'t be read.'; }
    });
    return h('div',{class:'card grid'},
      h('h2',null,'2. Drop the file here'),
      h('p',{class:'small'}, 'The zip is opened on this device only. Nothing is uploaded, and the chats themselves are never saved: only the lines you keep.'),
      input, status);
  }

  // ---------- 3. the sorted list ----------
  const GROUP = Object.fromEntries(AD.GROUPS.map(g => [g[0], g]));
  const gName = k => GROUP[k] ? GROUP[k][1] + ' ' + GROUP[k][2] : k === 'personal' ? '🔒 Personal' : k === 'art' ? '🎨 Pictures and art' : '📁 Other';
  function listCard(){
    const vis = chats.filter(c => showHidden || !c.hidden), hiddenN = chats.length - chats.filter(c => !c.hidden).length;
    const counts = {}; vis.forEach(c => counts[c.group] = (counts[c.group] || 0) + 1);
    const seen = X().seen;
    const rows = vis.filter(c => filter === 'all' || c.group === filter);
    const order = ['store','vendors','money','building','town','marketing','ideas','other','personal','art'];
    const box = h('div',{class:'card grid'},
      h('h2',null,'3. Pick the chats worth keeping'),
      h('p',{class:'small'}, chats.length.toLocaleString() + ' chats. ', h('b',null, hiddenN + ' look personal or are picture prompts'), ', so they are hidden and stay on this device. ',
        h('button',{class:'linkbtn', type:'button', onclick:() => { showHidden = !showHidden; if (!showHidden && ['personal','art'].includes(filter)) filter = 'all'; A.route(); }}, showHidden ? 'Hide them again' : 'Show them anyway')),
      h('div',{class:'row wrap'}, h('button',{class:'btn sm' + (filter === 'all' ? '' : ' ghost'), type:'button', onclick:() => { filter = 'all'; A.route(); }}, 'All ' + vis.length),
        order.filter(k => counts[k]).map(k => h('button',{class:'btn sm' + (filter === k ? '' : ' ghost'), type:'button', onclick:() => { filter = k; A.route(); }}, gName(k) + ' ' + counts[k]))),
      h('div',{class:'row'}, h('button',{class:'linkbtn', type:'button', onclick:() => { rows.filter(c => !seen[c.id] && !c.hidden).forEach(c => picked.add(c.id)); A.route(); }}, 'Tick all shown that you haven\'t looked at'),
        h('button',{class:'linkbtn', type:'button', onclick:() => { picked = new Set(); A.route(); }}, 'Untick all')),
      h('ul',{class:'plain grid aichat-list'}, rows.slice(0, limit).map(c => h('li',null, h('label',{class:'checkrow'},
        h('input',{type:'checkbox', checked:picked.has(c.id), onchange:e => { e.target.checked ? picked.add(c.id) : picked.delete(c.id); tick.textContent = goLabel(); }}),
        h('span',null, h('b',null, c.title), h('span',{class:'small muted'}, ' · ' + (c.at ? A.fmtDate(c.at) + ' · ' : '') + gName(c.group) + (seen[c.id] ? ' · looked at ' + A.fmtDate(seen[c.id]) : ''))))))),
      rows.length > limit ? h('button',{class:'btn ghost sm', type:'button', onclick:() => { limit += 200; A.route(); }}, 'Show ' + Math.min(200, rows.length - limit) + ' more') : null);
    const goLabel = () => 'Look at the ' + picked.size + ' ticked chat' + (picked.size === 1 ? '' : 's');
    const tick = h('button',{class:'btn', type:'button', onclick:() => { if (!picked.size) return toast('Tick at least one chat first'); step = 0; A.route(); window.scrollTo(0, 0); }}, goLabel());
    box.append(h('div',{class:'row'}, tick));
    return box;
  }

  // ---------- 4. one chat at a time: tap each line into its home ----------
  function lineRow(ln, chat, done){
    const sel = h('select',{'aria-label':'Where it goes'}, AD.HOMES.map(([k, ic, t]) => h('option',{value:k, selected:k === ln.home}, ic + ' ' + t)));
    const ta = h('textarea',{rows:'2', maxlength:'600', 'aria-label':'The line to keep'}, ln.t);
    const btn = h('button',{class:'btn sm', type:'button', onclick:async () => { btn.disabled = true;
      const okd = await keep(ta.value, sel.value, chat); if (okd){ row.classList.add('kept'); btn.textContent = 'Kept ✓'; done && done(); } else btn.disabled = false; }}, 'Keep');
    const hint = h('p',{class:'small muted'}, AD.HOME[ln.home][3]);
    sel.addEventListener('change', () => { hint.textContent = AD.HOME[sel.value][3]; });
    const row = h('div',{class:'card inset grid aichat-line'}, h('div',{class:'small muted'}, (ln.who === 'me' ? 'You wrote' : 'The AI said') + (ln.check ? ' · the AI wasn\'t sure, so check it' : '')), ta, h('div',{class:'row'}, sel, btn), hint);
    return row;
  }
  function stepView(v){
    const list = chats.filter(c => picked.has(c.id)), c = list[step];
    if (!c){ step = null; v.append(h('div',{class:'card grid'}, h('h2',null,'All done 🎉'), h('p',null,'Those chats are marked as looked at, so next time they show it. Whatever you kept is in its home now.'),
      h('div',{class:'row wrap'}, h('a',{class:'btn ghost sm', href:'#/teach'}, 'Teach your store'), h('a',{class:'btn ghost sm', href:'#/facts'}, 'Store facts'), h('a',{class:'btn ghost sm', href:'#/ideas'}, 'Ideas and town notes'), h('a',{class:'btn ghost sm', href:'#/social'}, 'Social posts')),
      h('button',{class:'btn', type:'button', onclick:() => { picked = new Set(); A.route(); }}, 'Back to the list'))); return; }
    const lines = AD.linesOf(c, 40); let kept = 0;
    const next = () => { X().seen[c.id] = isoDay(new Date()); A.save(); step++; A.route(); window.scrollTo(0, 0); };
    v.append(h('div',{class:'card grid'},
      h('p',{class:'small muted'}, 'Chat ' + (step + 1) + ' of ' + list.length + ' · ' + c.src + (c.at ? ' · ' + A.fmtDate(c.at) : '') + ' · ' + gName(c.group)),
      h('h2',null, c.title),
      h('p',{class:'small'}, lines.length ? 'Keep the lines that are true for your store. Fix the words first if you like, and change where each one goes. Lines you skip are not saved anywhere.' : 'Nothing in this chat looks like store know-how.'),
      h('details',null, h('summary',null,'Read the whole chat'), h('div',{class:'grid small aichat-read'}, c.msgs.slice(0, 60).map(m => h('p',null, h('b',null, m.who === 'me' ? 'You: ' : 'AI: '), short(m.t, 1500)))))));
    lines.forEach(ln => v.append(lineRow(ln, c, () => { kept++; })));
    v.append(h('div',{class:'row'}, step > 0 ? h('button',{class:'btn ghost', type:'button', onclick:() => { step--; A.route(); }}, 'Back') : null,
      h('button',{class:'btn', type:'button', onclick:next}, step + 1 < list.length ? 'Next chat' : 'Finish'),
      h('button',{class:'linkbtn', type:'button', onclick:() => { step = null; A.route(); }}, 'Stop and go back to the list')));
  }

  // ---------- paste a summary (the prompt's answer) ----------
  function pasteCard(){
    const ta = h('textarea',{rows:'4', maxlength:'20000', 'aria-label':'The AI\'s summary', placeholder:'FACT: We open at 10, six days a week, closed Monday\nVENDOR: Ingram ships free on 20 or more units\nTOWN: January to March is the slowest stretch downtown'});
    const out = h('div',{class:'grid'});
    const read = () => { pasted = AD.readSummary(ta.value); out.replaceChildren();
      if (!ta.value.trim()) return;
      if (!pasted.length){ out.append(h('p',{class:'small'}, 'No labeled lines found. Each line should start with FACT:, ROUTINE:, VENDOR:, TOWN:, CUSTOMER:, POST: or IDEA:.')); return; }
      pasted.forEach(ln => out.append(lineRow(ln, null))); };
    ta.addEventListener('input', () => { clearTimeout(ta._t); ta._t = setTimeout(read, 400); });
    return h('details',{class:'card'}, h('summary',null, h('b',null,'Or: paste a summary from any AI chat')),
      h('div',{class:'grid'},
        h('p',{class:'small'}, 'At the end of a useful chat, send this. The answer comes back in labeled lines the app sorts by itself, no AI on our side. It asks for only what you said or decided; the AI\'s own ideas come back marked as its suggestions.'),
        h('pre',{class:'small aichat-prompt'}, AD.SUM_PROMPT),
        h('button',{class:'btn ghost sm', type:'button', onclick:e => A.copy ? A.copy(AD.SUM_PROMPT, e.target) : null}, 'Copy the prompt'),
        ta, out));
  }

  // ---------- set your AI up so it feeds the store ----------
  function setupCard(){
    const f = k => { try { return A.facts && A.facts.get ? A.facts.get(k) : ''; } catch(e){ return ''; } };
    const mt = f('money.margin_target'), o = {name:A.site().name, kind:f('business.store_type') || '', town:[f('business.city'), f('business.state')].filter(Boolean).join(', '),
      hours:A.facts && A.facts.hoursText ? (() => { try { return A.facts.hoursText(f('hours.week')); } catch(e){ return ''; } })() : '', role:'owner', margin:mt ? Math.round(mt * 100) + '%' : ''};
    const card = AD.storeCard(o), ask = AD.askPrompt(o);
    const where = Object.values(AD.GUIDES).map(g => h('li',null, h('b',null, g.t + ': '), g.setup));
    return h('details',{class:'card'}, h('summary',null, h('b',null,'Set your AI up so it feeds the store')),
      h('ol',{class:'grid small'},
        h('li',null, h('b',null,'One home for store chats. '), 'Ask store questions in one place, so personal chats stay out and your next export sorts itself:', h('ul',{class:'grid'}, where)),
        h('li',null, h('b',null,'Give it your store card. '), 'Paste this into that place\'s instructions, so answers fit your store and end with lines you can paste here:',
          h('pre',{class:'aichat-prompt'}, card), h('button',{class:'btn ghost sm', type:'button', onclick:e => A.copy ? A.copy(card, e.target) : null}, 'Copy the store card')),
        h('li',null, h('b',null,'Ask business questions in this shape. '), 'Fill in the goal. Tested side by side, the bare question got generic ideas and a coupon that broke the margin rule; this shape got stated assumptions, marked guesses and the math on every discount.',
          h('ul',{class:'grid'}, AD.ASK_PARTS.map(([k, x]) => h('li',null, h('b',null, k + ': '), A.words && !A.words().isBook ? x.replace('[books, gifts]', '[what you sell most, everything else]') : x))),
          h('pre',{class:'aichat-prompt'}, ask), h('button',{class:'btn ghost sm', type:'button', onclick:e => A.copy ? A.copy(ask, e.target) : null}, 'Copy the question shape')),
        h('li',null, h('b',null,'End useful chats with the summary prompt '), '(above), and paste the answer here.'),
        h('li',null, h('b',null,'Export every 3 months '), 'and drop the new file here. Chats you already looked at are marked.'),
        h('li',null, h('b',null,'Keep private things out. '), 'Chatbot memory mixes your life with the business. Look over what it remembers now and then (ChatGPT: Settings, Personalization, Memory), and never paste passwords, card numbers or tax ID numbers into a chat.')));
  }

  function view(v){
    if (!at('owner')){ v.append(head('This store', 'Bring in your AI chats'), h('div',{class:'card'}, h('p',null,'The owner brings in their AI chats here. Ask them if something you need is missing.'))); return; }
    v.append(head('This store · ' + A.site().name, 'Bring in your AI chats', 'What you already worked out with ChatGPT, Claude or Gemini, moved into the app so your team and whoever comes after you can use it.'));
    if (step != null && chats.length){ stepView(v); return; }
    if (!chats.length){ v.append(guideCard()); v.append(dropCard()); }
    else { v.append(listCard()); v.append(h('div',{class:'row'}, h('button',{class:'linkbtn', type:'button', onclick:() => { chats = []; picked = new Set(); loadedFrom = ''; A.route(); }}, 'Use a different file'))); }
    v.append(pasteCard()); v.append(setupCard());
  }

  // ---------- Ideas and town notes (#/ideas) ----------
  function noteList(kind){
    const L = kind === 'town' ? X().town : X().ideas, mine = L.filter(x => x.site === site());
    const inp = h('input',{type:'text', maxlength:'400', 'aria-label':kind === 'town' ? 'New town note' : 'New idea', placeholder:kind === 'town' ? 'e.g. The farmers market ends the first weekend of October' : A.forKind({bookstore:'e.g. Priced books on the shelves in the upstairs rentals', games:'e.g. A beginner night once a month', cafe:'e.g. A punch card for the morning regulars', nocounter:'e.g. A move-out clean as its own price'}, 'e.g. A late opening once a month')});
    const add = () => { const t = inp.value.trim(); if (!t) return; if (AD.looksSecret(t)) return toast('That looks like a password or number that shouldn\'t be kept here.');
      L.unshift({id:uid(), site:site(), t, from:'typed', at:now(), by:A.me()}); A.save(); A.route(); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); add(); } });
    return h('div',{class:'card grid'},
      h('h2',null, kind === 'town' ? '🗺️ Town notes' : '💡 Ideas'),
      h('p',{class:'small muted'}, kind === 'town' ? 'Slow seasons, events, local rules and people worth knowing. What will sell shows them.' : 'Things to try someday, with where they came from.'),
      mine.length ? h('ul',{class:'plain grid'}, mine.map(x => h('li',{class:'row between'}, h('span',null, x.t, h('span',{class:'small muted'}, ' · ' + (x.from && x.from !== 'typed' ? 'from ' + x.from : 'added ' + A.fmtDate(x.at.slice(0, 10))))),
        at('manager') ? h('button',{class:'linkbtn small', type:'button', 'aria-label':'Remove', onclick:() => { const i = L.indexOf(x); if (i >= 0) L.splice(i, 1); A.save(); A.route(); }}, 'Remove') : null))) : h('p',{class:'small'}, 'Nothing yet.'),
      at('manager') ? h('div',{class:'row'}, inp, h('button',{class:'btn sm', type:'button', onclick:add}, 'Add')) : null);
  }
  function ideasView(v){
    v.append(head('Grow · ' + A.site().name, 'Ideas and town notes', 'Kept from your AI chats or typed here.'));
    v.append(noteList('town')); v.append(noteList('ideas'));
    if (at('owner')) v.append(h('p',null, h('a',{href:'#/aichats'}, 'Bring in more from your AI chats')));
  }
  // A small card other screens can show (What will sell): town notes about seasons and slow stretches.
  function townCard(){
    const L = X().town.filter(x => x.site === site()); if (!L.length) return null;
    const seasonal = L.filter(x => /\b(slow|busy|season|summer|winter|fall|spring|january|february|march|april|may|june|july|august|september|october|november|december|holiday|tourist|school)\b/i.test(x.t));
    if (!seasonal.length) return null;
    return h('div',{class:'card'}, h('h2',null,'🗺️ From your town notes'), h('ul',{class:'small'}, seasonal.slice(0, 6).map(x => h('li',null, x.t))), h('a',{class:'small', href:'#/ideas'}, 'All town notes'));
  }

  A.register({id:'aichats', name:'Bring in your AI chats', what:'Read a ChatGPT, Claude or Gemini export on this device, hide personal chats, and keep the useful lines in the app\'s own homes (store facts, lessons, notes, posts, town notes, ideas).', tiers:['lead','manager','owner'],
    views:{aichats:{t:'Bring in your AI chats', ic:'🤖', render:view, min:'owner', area:'settings', group:'This store'},
      ideas:{t:'Ideas and town notes', ic:'💡', render:ideasView, min:'lead', area:'grow', group:'Customers and community'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('aichats')) t.modules.push('aichats'); });
  if (A.addScreenTips) A.addScreenTips({aichats:'Drop the chat history file your AI gives you. Personal chats stay hidden and on this device; you keep only the lines you choose.',
    ideas:'Town notes and ideas, kept from your AI chats or typed here.'});
  A.townNotesCard = townCard;
  window.SSAIChats = {keep, townCard, X, load:list => { chats = list.map(c => Object.assign(c, AD.sortChat(c))); picked = new Set(); step = null; loadedFrom = 'test'; }};
})();
