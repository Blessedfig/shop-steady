// Your book mix (#/bookmix): what share of your ordering should go to each kind of book, and what you're actually getting.
//   Three ways to look at a book, each with the store's own aim in percent:
//     Category : the store's own sections (Manga, Kids, Fiction...). Filled from Shopify's product type, the store's
//                inventory category or the publisher's BISAC subject when there is one; a tag always wins.
//     Book age : how old the edition is: New (this year or last), Recent (2-5 years), Backlist (6-25), Classic (26+).
//     Viewpoint: labels the store picks itself (a faith tradition, a school of thought, the lenses from the
//                Fig Tree manga guide...). The app never judges a label; it only counts what carries it.
//   "Getting" is every order in the order log over a period (default 90 days). "On the shelf" is Shopify's on-hand
//   count (manager or owner, supabase/bookmix.sql), or the app's inventory list until that has run.
//   Tags fill in as you go: blanks are allowed and counted apart, so a half-tagged store still gets honest numbers.
// Every order screen can show a small chip: does this pick move the mix toward the aim or away from it? It never
// changes a quantity, a margin (customer orders keep their 50% rule) or the already-ordered guard.
// Data rule (Christian, Dec 5 2026): fixed fields, worked out by code, no AI. Christian, Dec 6 2026: "Percentage
// ordering? Or can show us what we are getting by category and by book age or yeah ideology like from our guides",
// "Perhaps populating along the way".
(function(){
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;

  // ---------- pure part (tests/bookmix-test.js runs it under node) ----------
  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const STOP = /^(the|a|an|of|and|vol|volume|vols|hc|pb|tp|ln|light|novel|manga|edition|deluxe|omnibus|paperback|hardcover|trade|book|no|box|set|complete|in)$/;
  const words = t => norm(String(t).replace(/\(.*?\)/g, ' ')).split(' ').filter(w => w && !STOP.test(w) && !/^\d+$/.test(w));
  // "Chainsaw Man, Vol. 22" -> "Chainsaw Man" (same cut as What will sell)
  const seriesOf = t => String(t || '').replace(/\s*[:,-]?\s*\b(vol(ume)?\.?|#)\s*\d+.*$/i, '').replace(/\s+\b(HC|GN|TP)\b.*$/, '').trim();
  const isVolume = t => /\b(vol(ume)?\.?|#)\s*\d+/i.test(String(t || ''));
  const AXES = [
    {id:'cat', t:'Category', what:'Your own sections: what kind of book it is.'},
    {id:'age', t:'Book age', what:'How old the edition is, from new releases to classics.'},
    {id:'view', t:'Viewpoint', what:'Labels you choose for the outlook a book comes from. The app counts them; it never judges them.'}
  ];
  const AGE = [
    {id:'new', t:'New (this year or last)', max:1},
    {id:'recent', t:'Recent (2 to 5 years)', max:5},
    {id:'backlist', t:'Backlist (6 to 25 years)', max:25},
    {id:'classic', t:'Classic (26 years or more)', max:Infinity}
  ];
  const ageOf = (year, nowYear) => { const y = +year; if (!y || y < 1400 || y > nowYear + 2) return null; const old = Math.max(0, nowYear - y); return AGE.find(a => old <= a.max).t; };
  const DEF_CATS = ['Manga','Graphic novels and comics','Kids','Teen','Fiction','Nonfiction','Faith and religion','Local and Wisconsin','Tabletop games and RPGs','Miniatures and hobby paints','Gifts and other'];
  // Starter viewpoint labels: the lenses and traditions the Fig Tree manga guide grades series by (Nov 2026).
  // The store picks the ones it wants, renames them, or types its own.
  const GUIDE_VIEWS = ['Christian','Techno-Puritan','Traditionalism','Classical virtue ethics','Stoicism','Confucian ethics','Pragmatism','Communitarianism',
    'Progressivism','Transhumanism','Expressive individualism','Critical theory','Postmodernism','Hedonism','Consumerism','Nihilism','Absurdism'];
  // Where a category comes from when nobody has tagged the book: source words -> the store category whose name fits.
  const HINTS = [
    [/\bmanga\b|^cgn004[0-9]/, /manga/],
    [/comic|graphic|^cgn/, /comic|graphic|manga/],
    [/^juv|juvenile|child|picture book|\bkids?\b|board book/, /kid|child|juvenile/],
    [/^ya[a-z]\d|^ya\b|young adult|\bteen/, /teen|young adult|\bya\b/],
    [/^rel|^bib|relig|bible|christian|faith|devotion|theolog/, /faith|relig|christian|bible/],
    [/wisconsin|antigo|langlade|local/, /local|wisconsin/],
    // tabletop (Dec 6 2026): D&D and other RPGs, dice, board and card games; Warhammer minis and paints. BISAC GAM001/002 board and card, GAM010 role playing.
    [/^gam010|^gam00[12]|role ?play|\brpg|dungeons and dragons|\bd and d\b|\bdnd\b|tabletop|board games?|card games?|\bdice\b|pathfinder/, /tabletop|rpg|\bgames?\b/],
    [/warhammer|citadel|games workshop|miniatures?|\bminis\b|hobby paints?|army painter|kill team|age of sigmar/, /miniatur|hobby|paint/],
    [/gift|mug|sticker|puzzle|toy|candle|snack|food|card|journal|tote|shirt/, /gift|other/],
    [/^fic|^fiction|\bnovel/, /^fiction|^novels?$/],
    [/^[a-z]{3}\d{6}|nonfiction|history|biograph|science|self help|cook/, /nonfiction|non fiction/]
  ];
  function autoCat(it, cats){
    const src = [it.cat, it.cls, it.ptype, it.subjects].map(norm).filter(Boolean), byNorm = new Map(cats.map(c => [norm(c), c]));
    for (const s of src) if (byNorm.has(s)) return {v:byNorm.get(s), src:'shop'};
    for (const [from, to] of HINTS){ if (!src.some(s => from.test(s))) continue; const c = cats.find(c => to.test(norm(c))); if (c) return {v:c, src:'shop'}; }
    if (isVolume(it.title)){ const c = cats.find(c => /manga/.test(norm(c))); if (c) return {v:c, src:'guess'}; }
    return null;
  }
  // a tag for a whole series fits every volume: every word of its name is in the title
  function seriesScore(name, title){
    const sw = words(name), tw = ' ' + words(title).join(' ') + ' ';
    if (!sw.length || !sw.every(w => tw.includes(' ' + w + ' '))) return 0;
    return sw.length + (tw.trim().startsWith(sw.join(' ')) ? 5 : 0);
  }
  function findTag(tags, it){
    const isbn = String(it.isbn || '').replace(/[^0-9X]/gi, '');
    if (isbn){ const t = tags.find(x => x.isbn && x.isbn === isbn); if (t) return t; }
    const exact = tags.find(x => !x.series && norm(x.name) === norm(it.title)); if (exact) return exact;
    let best = null, score = 0; tags.forEach(x => { if (!x.series) return; const s = seriesScore(x.name, it.title); if (s > score){ score = s; best = x; } });
    return best;
  }
  // one book, every axis: what it is, and where that came from (tag, Shopify, a guess, or not known)
  function profile(it, tags, cats, nowYear){
    const tag = findTag(tags, it), out = {tag};
    const c = tag && tag.cat ? {v:tag.cat, src:'tag'} : autoCat(it, cats);
    out.cat = c ? c.v : null; out.catSrc = c ? c.src : null;
    const y = tag && +tag.year ? +tag.year : +String(it.year || it.pub || '').slice(0, 4) || null;
    out.year = y; out.age = ageOf(y, nowYear); out.ageSrc = tag && +tag.year ? 'tag' : y ? 'shop' : null;
    out.views = tag && tag.views && tag.views.length ? tag.views.slice() : [];
    return out;
  }
  const blankTargets = () => ({cat:[], age:[], view:[]});
  function cleanTargets(t){
    const out = blankTargets(); if (!t) return out;
    AXES.forEach(a => { const seen = new Set(); (Array.isArray(t[a.id]) ? t[a.id] : []).forEach(r => { const l = String(r && r.l || '').trim().slice(0, 60), k = norm(l);
      if (!l || seen.has(k) || out[a.id].length >= 24) return; seen.add(k); out[a.id].push({l, p:Math.max(0, Math.min(100, Math.round(+r.p || 0)))}); }); });
    return out;
  }
  const sumOf = rows => rows.reduce((a, r) => a + (+r.p || 0), 0);
  // items: [{title, isbn, qty, cat?, cls?, ptype?, subjects?, pub?, year?}]
  function mix(items, tags, targets, nowYear, cats){
    const T = cleanTargets(targets), axes = {}, unknown = {cat:0, age:0, view:0}, known = {cat:0, age:0, view:0};
    cats = cats && cats.length ? cats : T.cat.map(r => r.l).concat(DEF_CATS);
    const bucket = (ax, label) => { const a = axes[ax] = axes[ax] || new Map(), k = norm(label); if (!a.has(k)) a.set(k, {l:label, qty:0}); return a.get(k); };
    AXES.forEach(a => T[a.id].forEach(r => bucket(a.id, r.l)));
    if (!T.age.length) AGE.forEach(a => bucket('age', a.t));
    let total = 0; const rows = [];
    (items || []).forEach(it => { const q = Math.max(0, +it.qty || 0); if (!q) return; total += q;
      const p = profile(it, tags || [], cats, nowYear); rows.push({it, p, q});
      if (p.cat){ bucket('cat', p.cat).qty += q; known.cat += q; } else unknown.cat += q;
      if (p.age){ bucket('age', p.age).qty += q; known.age += q; } else unknown.age += q;
      if (p.views.length){ p.views.forEach(v => bucket('view', v).qty += q / p.views.length); known.view += q; } else unknown.view += q; });
    const out = {};
    AXES.forEach(a => { const tgt = new Map(T[a.id].map(r => [norm(r.l), r.p])), has = T[a.id].length > 0;
      out[a.id] = [...(axes[a.id] || new Map()).values()].map(b => { const share = known[a.id] ? b.qty / known[a.id] * 100 : 0, target = tgt.has(norm(b.l)) ? tgt.get(norm(b.l)) : null;
        return {l:b.l, qty:Math.round(b.qty * 10) / 10, share:Math.round(share * 10) / 10, target, gap:target == null ? null : Math.round((share - target) * 10) / 10, aimed:tgt.has(norm(b.l))}; })
        .sort((x, y) => (y.aimed - x.aimed) || ((y.target || 0) - (x.target || 0)) || (y.qty - x.qty) || x.l.localeCompare(y.l)); });
    out.full = {}; AXES.forEach(a => out.full[a.id] = sumOf(T[a.id]) >= 100);
    if (!T.age.length) out.age.sort((x, y) => AGE.findIndex(a => a.t === x.l) - AGE.findIndex(a => a.t === y.l));
    return {axes:out, total, known, unknown, rows};
  }
  // what adding qty copies of one book does to each axis that has an aim
  function effect(m, p, qty, targets){
    const T = cleanTargets(targets), q = Math.max(1, +qty || 1), out = [];
    const one = (ax, label, n) => { if (!label || !T[ax].length) return;
      const tot = m.known[ax], row = m.axes[ax].find(r => norm(r.l) === norm(label)), have = row ? row.qty : 0;
      const aim = (T[ax].find(r => norm(r.l) === norm(label)) || {p:0}).p, before = tot ? have / tot * 100 : 0, after = (have + n) / (tot + q) * 100;
      const inAim = T[ax].some(r => norm(r.l) === norm(label));
      // a label outside the aim only counts as "away" once the aim already gives out all 100%; otherwise it uses the room left over
      const dir = !inAim && sumOf(T[ax]) < 100 ? 'same' : Math.abs(after - aim) < Math.abs(before - aim) - 0.05 ? 'toward' : Math.abs(after - aim) > Math.abs(before - aim) + 0.05 ? 'away' : 'same';
      out.push({ax, l:label, aim, before:Math.round(before), after:Math.round(after), dir, inAim}); };
    one('cat', p.cat, q); one('age', p.age, q);
    if (p.views.length) p.views.forEach(v => one('view', v, q / p.views.length));
    const away = out.filter(x => x.dir === 'away'), toward = out.filter(x => x.dir === 'toward');
    return {parts:out, dir:!out.length ? 'none' : away.length ? (toward.length ? 'mixed' : 'away') : toward.length ? 'toward' : 'same', away, toward};
  }
  const partText = x => x.l + ': ' + (x.inAim ? 'aim ' + x.aim + '%, ' : 'outside your aim, ') + 'now ' + x.before + '%' + (x.after !== x.before ? ', ' + x.after + '% with this' : '');
  // a tag sheet: Title or Series, ISBN, Category, Year, Viewpoints (split by ; or |), Whole series (yes/no)
  function readTagSheet(rows){
    if (!rows || rows.length < 2) return [];
    const hd = rows[0].map(x => norm(x)), col = re => hd.findIndex(x => re.test(x));
    const iN = col(/^(series|title|name|book)/), iI = col(/isbn|ean/), iC = col(/categor|section|shelf/), iY = col(/year|pub/), iV = col(/viewpoint|view|lens|tradition|ideolog|outlook/), iS = col(/whole series|series only|scope/);
    if (iN < 0) return [];
    const seriesCol = /^series/.test(hd[iN]);
    return rows.slice(1).map(r => { const name = String(r[iN] || '').trim().slice(0, 160); if (!name) return null;
      const isbn = iI >= 0 ? String(r[iI] || '').replace(/[^0-9X]/gi, '').slice(0, 13) : '';
      const y = iY >= 0 ? parseInt(String(r[iY] || '').slice(0, 4), 10) : NaN;
      return {name, isbn, cat:iC >= 0 ? String(r[iC] || '').trim().slice(0, 60) : '', year:isFinite(y) && y > 1400 ? y : null,
        views:iV >= 0 ? String(r[iV] || '').split(/[;|]/).map(s => s.trim().slice(0, 60)).filter(Boolean).slice(0, 3) : [],
        series:iS >= 0 ? /^(y|yes|true|1|series)/i.test(String(r[iS] || '').trim()) : seriesCol || (!isbn && !isVolume(name))}; }).filter(Boolean);
  }
  const PURE = {norm, words, seriesOf, isVolume, AXES, AGE, ageOf, DEF_CATS, GUIDE_VIEWS, autoCat, findTag, profile, cleanTargets, sumOf, mix, effect, partText, readTagSheet};

  const A = W.SSApp;
  if (!A || !A.h){ W.SSMix = PURE; return; }

  // ---------- in the app ----------
  const {h, head, toast} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const can = () => (RANK[S().tier] || 0) >= 2;
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const site = () => S().site;
  const today = () => A.isoDay(new Date());
  const nowYear = () => new Date().getFullYear();
  function M(){ const s = S(); s.bookmix = s.bookmix || {}; const b = s.bookmix; b.sites = b.sites || {}; b.tags = b.tags || []; return b; }
  function mySet(){ const b = M(), x = b.sites[site()] = b.sites[site()] || {}; x.targets = cleanTargets(x.targets); x.views = Array.isArray(x.views) ? x.views : []; x.days = +x.days || 90; return x; }
  const tags = () => M().tags.filter(t => t.site === site());
  const hasAim = () => { const t = mySet().targets; return AXES.some(a => t[a.id].length); };
  // the store's categories: its aim first, then the inventory's own, then the starters
  function cats(){ const seen = new Set(), out = [], add = c => { const k = norm(c); if (c && !seen.has(k)){ seen.add(k); out.push(c); } };
    mySet().targets.cat.forEach(r => add(r.l)); ((S().inv || {})[site()] || []).forEach(it => add(it.cat)); tags().forEach(t => add(t.cat)); DEF_CATS.forEach(add); return out; }
  function viewLabels(){ const seen = new Set(), out = []; [...mySet().targets.view.map(r => r.l), ...mySet().views, ...tags().flatMap(t => t.views || [])].forEach(v => { const k = norm(v); if (v && !seen.has(k)){ seen.add(k); out.push(v); } }); return out; }

  // what you're getting: every order line in the order log over the period (cancelled orders left out)
  function ordered(days){
    const K = W.SSKeep; if (!K || !K.logRows) return [];
    const since = A.addDays(today(), -(days || 90)), out = [];
    // the app's own inventory list knows a category (and sometimes a year) for books it carries
    const inv = (S().inv || {})[site()] || [], byIsbn = new Map(), byTitle = new Map();
    inv.forEach(it => { if (it.isbn) byIsbn.set(String(it.isbn), it); if (it.t) byTitle.set(norm(it.t), it); });
    K.logRows().forEach(x => { if (x.s === 'cancelled' || String(x.g.date || '') < since) return;
      x.g.orders.flatMap(o => o.lines || []).forEach(l => { if (!l || /^Faire order [A-Z0-9]{10}$/.test(l.t || '')) return;
        const code = String(l.code || '').replace(/^sku:/, ''), isbn = /^97[89]\d{10}$/.test(code) ? code : '', title = l.t || l.code;
        const it = (isbn && byIsbn.get(isbn)) || byTitle.get(norm(title)) || {};
        out.push({title, isbn, qty:+l.qty || 0, cat:it.cat || '', year:it.year || null}); }); });
    return out;
  }
  // on the shelf: Shopify's on-hand count (bookmix.sql) for a manager or owner, else the app's inventory list
  let shelfCache = null;
  async function loadShelf(){
    if (shelfCache && shelfCache.site === site() && Date.now() - shelfCache.at < 10 * 60e3) return shelfCache;
    let rows = null, from = 'inventory', old = null, cut = false;
    if (isMgr() && A.sb && !A.demo){ try { const r = await A.outbox.seen('mixshelf', async () => { const x = await A.sb.rpc('book_mix_stock'); if (x.error) throw x.error; return x.data; }); old = A.outbox.asOf(r); if (Array.isArray(r.data)){ rows = r.data.map(x => ({title:x.title, isbn:/^97[89]/.test(x.k || '') ? x.k : '', qty:+x.qty || 0, ptype:x.ptype, cls:x.cls, subjects:x.subjects, pub:x.pub})); from = 'shopify'; } } catch(e){ cut = !!e.offline; } }
    if (!rows) rows = ((S().inv || {})[site()] || []).map(it => ({title:it.t, isbn:it.isbn || '', qty:Math.max(0, +it.have || 0), cat:it.cat, year:it.year}));
    const got = {site:site(), at:Date.now(), rows, from, old, cut}; if (!old && !cut) shelfCache = got; return got; // with no connection, look again next time
  }
  let memo = null, aimsOpen = false;
  function current(){ const set = mySet(), key = site() + '|' + set.days + '|' + JSON.stringify(set.targets) + '|' + tags().length;
    if (memo && memo.key === key && Date.now() - memo.at < 3000) return memo.m;
    memo = {key, at:Date.now(), m:mix(ordered(set.days), tags(), set.targets, nowYear(), cats())}; return memo.m; }

  // ---------- the chip on order screens ----------
  function chip(title, isbn, qty){
    if (!title || !can() || !hasAim()) return null;
    const set = mySet(), p = profile({title, isbn}, tags(), cats(), nowYear());
    const tagLink = '#/bookmix/tag/' + encodeURIComponent(title);
    if (!p.cat && !p.age && !p.views.length) return h('a',{class:'chip grey', href:tagLink, title:'Not tagged yet: tap to give it a category, year and viewpoint'}, '🎯 Tag for your mix');
    const e = effect(current(), p, qty, set.targets);
    if (e.dir === 'none') return null;
    const tip = e.parts.map(partText).join(' · ') + (p.catSrc === 'guess' ? ' (category guessed: tap to check)' : '');
    const t = e.dir === 'toward' ? ['🎯 Moves toward your mix', 'calm'] : e.dir === 'away' ? ['🎯 Away from your mix: ' + e.away.map(x => x.l).slice(0, 2).join(', '), 'amber'] : e.dir === 'mixed' ? ['🎯 Mixed: helps ' + e.toward[0].l + ', adds to ' + e.away[0].l, 'amber'] : ['🎯 Keeps your mix', ''];
    return h('a',{class:'chip ' + t[1], href:tagLink, title:tip, 'aria-label':t[0].replace('🎯 ', 'Book mix: ') + '. ' + tip}, t[0]);
  }
  const lineFor = (title, isbn, qty) => { if (!hasAim()) return ''; const p = profile({title, isbn}, tags(), cats(), nowYear()); const e = effect(current(), p, qty, mySet().targets); return e.parts.map(partText).join(' · '); };

  // ---------- tags ----------
  function saveTag(x){
    const list = M().tags; let t = list.find(y => y.site === site() && (x.isbn ? y.isbn === x.isbn : !y.isbn && norm(y.name) === norm(x.name) && !!y.series === !!x.series));
    if (!t){ t = {id:A.uid(), site:site()}; list.push(t); }
    Object.assign(t, {name:String(x.name).slice(0, 160), isbn:x.isbn || '', series:!!x.series, cat:x.cat || '', year:+x.year || null, views:(x.views || []).slice(0, 3), at:today(), by:A.me ? A.me() : ''});
    memo = null; A.save(); return t;
  }
  // one compact form: category, year, up to 3 viewpoints, and "the whole series"
  function tagForm(title, isbn, guess, onSaved){
    const p = guess || profile({title, isbn}, tags(), cats(), nowYear()), t = p.tag;
    const series = isVolume(title) || (t && t.series), name = series ? seriesOf(title) || title : title;
    const cat = h('select',{'aria-label':'Category for ' + name}, h('option',{value:''}, 'Category…'), cats().map(c => h('option',{value:c, selected:p.cat === c}, c)));
    const year = h('input',{type:'number', min:'1400', max:String(nowYear() + 2), value:p.year ? String(p.year) : '', placeholder:'Year', style:'width:6em', 'aria-label':'Year published for ' + name});
    const whole = h('input',{type:'checkbox', checked:!!series});
    const picked = new Set(p.views || []);
    const chips = h('div',{class:'row'}, viewLabels().map(v => { const b = h('button',{type:'button', class:'chip' + (picked.has(v) ? ' calm' : ''), 'aria-pressed':String(picked.has(v))}, v);
      b.addEventListener('click', () => { if (picked.has(v)) picked.delete(v); else { if (picked.size >= 3) return toast('Up to 3 viewpoints a book'); picked.add(v); } b.classList.toggle('calm', picked.has(v)); b.setAttribute('aria-pressed', String(picked.has(v))); }); return b; }));
    const box = h('div',{class:'item mixtag'}, h('b',null, name), p.catSrc === 'guess' ? h('span',{class:'small muted'}, 'Category guessed from the title. Check it.') : null,
      h('div',{class:'row'}, cat, year, h('label',{class:'small'}, whole, ' The whole series')),
      viewLabels().length ? chips : h('p',{class:'small muted'}, 'No viewpoint labels yet. ', isMgr() ? 'Add some under "Set your aim".' : 'A manager or the owner sets them.'),
      h('div',{class:'row'}, h('button',{class:'btn sm', type:'button', onclick:() => {
        saveTag({name:whole.checked ? seriesOf(title) || title : title, isbn:whole.checked ? '' : isbn, series:whole.checked, cat:cat.value, year:year.value, views:[...picked]});
        toast('Tagged ' + (whole.checked ? seriesOf(title) || title : title)); if (onSaved) onSaved(); }}, 'Save'), h('span',{class:'small muted'}, 'Leave anything blank you don\'t know yet.')));
    return box;
  }

  // ---------- the screen ----------
  const pct = n => Math.round(n) + '%';
  function axisTable(ax, m, shelf){
    const set = mySet(), rows = m.axes[ax.id], sh = shelf ? shelf.axes[ax.id] : [];
    const labels = rows.map(r => r.l); sh.forEach(r => { if (!labels.some(l => norm(l) === norm(r.l))) labels.push(r.l); });
    const aimed = set.targets[ax.id].length;
    const body = labels.filter(l => { const r = rows.find(x => norm(x.l) === norm(l)), s = sh.find(x => norm(x.l) === norm(l)); return (r && (r.qty || r.aimed)) || (s && s.qty); }).map(l => {
      const r = rows.find(x => norm(x.l) === norm(l)) || {share:0, target:null, gap:null, qty:0}, s = sh.find(x => norm(x.l) === norm(l));
      const tgt = r.target, gap = tgt == null ? null : r.share - tgt;
      const note = tgt == null ? (aimed ? (m.axes.full[ax.id] ? 'outside your aim' : 'uses the room left over') : '') : Math.abs(gap) < 3 ? 'on aim' : gap > 0 ? Math.round(gap) + ' points over' : Math.round(-gap) + ' points under';
      return h('tr',null, h('td',null, l),
        h('td',null, tgt == null ? '·' : pct(tgt)),
        h('td',null, h('div',{class:'bar ' + (tgt == null ? '' : Math.abs(gap) < 3 ? 'calm' : 'amber'), role:'img', 'aria-label':l + ' ordered ' + pct(r.share)}, h('i',{style:'width:' + Math.min(100, r.share) + '%'})), h('span',{class:'small'}, pct(r.share) + (note ? ' · ' + note : ''))),
        shelf ? h('td',{class:'small'}, s ? pct(s.share) : '0%') : null); });
    const unk = m.unknown[ax.id];
    return h('div',{class:'card'}, h('h3',null, ax.t), h('p',{class:'small muted'}, ax.what),
      body.length ? h('div',{class:'tablewrap'}, h('table',{class:'small mixtable'}, h('thead',null, h('tr',null, h('th',null, ax.t), h('th',null,'Aim'), h('th',null,'Ordered'), shelf ? h('th',null,'On the shelf') : null)), h('tbody',null, body))) :
        h('p',{class:'small'}, m.total ? 'Nothing ordered in this period has a ' + ax.t.toLowerCase() + ' yet.' : 'No orders in this period.'),
      unk && m.total ? h('p',{class:'small muted'}, Math.round(unk) + ' of ' + m.total + ' copies ordered have no ' + ax.t.toLowerCase() + ' yet, so they\'re left out of the percentages. ', h('button',{class:'linkbtn small', type:'button', onclick:() => { const q = document.getElementById('tagqueue'); if (q) q.scrollIntoView({behavior:'smooth'}); }}, 'Tag them as you go'), '.') : null);
  }
  function aimEditor(ax, onChange){
    const set = mySet(), rows = set.targets[ax.id];
    const box = h('div',{class:'card'}, h('h3',null, 'Aim: ' + ax.t));
    const sum = () => { const s = sumOf(rows); return s === 100 ? h('p',{class:'small'}, 'Adds up to 100%. ✓') : h('p',{class:'small guard-line'}, 'Adds up to ' + s + '%. ' + (s < 100 ? (100 - s) + '% is left for anything else.' : 'That\'s ' + (s - 100) + '% too much: lower one.')); };
    const save = () => { set.targets[ax.id] = cleanTargets({[ax.id]:rows})[ax.id]; set.at = today(); set.by = A.me ? A.me() : ''; memo = null; A.save(); onChange(); };
    rows.forEach((r, i) => { const n = h('input',{type:'number', min:'0', max:'100', value:String(r.p), style:'width:5em', 'aria-label':'Aim percent for ' + r.l});
      n.addEventListener('change', () => { r.p = Math.max(0, Math.min(100, Math.round(+n.value || 0))); save(); });
      box.append(h('div',{class:'row'}, h('span',{style:'min-width:12em'}, r.l), n, h('span',null,'%'), h('button',{class:'linkbtn small', type:'button', onclick:() => { rows.splice(i, 1); save(); }}, 'Remove'))); });
    if (rows.length) box.append(sum());
    if (ax.id === 'age'){
      if (!rows.length) box.append(h('button',{class:'btn ghost sm', type:'button', onclick:() => { AGE.forEach(a => rows.push({l:a.t, p:25})); save(); }}, 'Start with the four ages, 25% each'));
    } else {
      const opts = (ax.id === 'cat' ? cats() : viewLabels().concat(GUIDE_VIEWS)).filter((c, i, all) => !rows.some(r => norm(r.l) === norm(c)) && all.findIndex(x => norm(x) === norm(c)) === i);
      const name = h('input',{type:'text', maxlength:'60', placeholder:ax.id === 'cat' ? 'A section, like Manga' : 'A label, like Christian', 'aria-label':'New ' + ax.t.toLowerCase() + ' label', list:'mix-' + ax.id + '-opts'});
      const dl = h('datalist',{id:'mix-' + ax.id + '-opts'}, opts.map(o => h('option',{value:o})));
      const p = h('input',{type:'number', min:'0', max:'100', value:'10', style:'width:5em', 'aria-label':'Aim percent for a new ' + ax.t.toLowerCase()});
      box.append(h('form',{class:'row', onsubmit:e => { e.preventDefault(); const l = name.value.trim(); if (!l) return; if (rows.some(r => norm(r.l) === norm(l))) return toast('Already in your aim');
        rows.push({l, p:+p.value || 0}); if (ax.id === 'view' && !set.views.some(v => norm(v) === norm(l))) set.views.push(l); save(); }}, name, dl, p, h('span',null,'%'), h('button',{class:'btn sm', type:'submit'}, 'Add')));
      if (ax.id === 'view' && !newStore()) box.append(h('p',{class:'small muted'}, 'Pick labels from the Fig Tree manga guide\'s lenses (start typing) or type your own. They\'re your store\'s labels: the app only counts them. A viewpoint you tag books with but leave out of the aim still shows in the numbers.'));
    }
    return box;
  }
  // fixp4 (p11): a store not open yet has no orders or Shopify: the aim splits its opening stock budget instead
  const newStore = () => !!(A.openShop && A.openShop.notSelling && A.openShop.notSelling());
  function openingCard(){ const stock = +(((A.openShop.data && A.openShop.data()) || {}).bud || {}).stock || 0, rows = mySet().targets.cat.filter(r => +r.p > 0);
    return h('div',{class:'card'}, h('p',null, h('b',null,'Not open yet? '), 'Set your aim below (say 30% new fiction, 20% kids, 15% used). Once you order, this page counts what you really buy.'),
      stock && rows.length ? h('ul',{class:'small'}, rows.map(r => h('li',null, r.l + ' ' + r.p + '%: about ' + A.money(stock * r.p / 100) + ' of your ' + A.money(stock) + ' opening stock'))) :
        h('p',{class:'small muted'}, stock ? 'Add categories to your aim to split your ' + A.money(stock) + ' opening stock.' : 'Type your opening stock on the startup budget and this splits it by your aim. ', stock ? null : h('a',{href:'#/openshop/budget'},'Startup budget ›'))); }
  async function view(v){
    v.append(head('Stock · ' + A.site().name, 'Your book mix', 'What share of your ordering goes to each category, book age and viewpoint, next to what you aimed for. Fill in tags as you go.'));
    if (!can()){ v.append(h('div',{class:'card'}, 'A shift lead, manager or owner sees the book mix.')); return; }
    const set = mySet(), arg = A.param ? A.param() : '';
    if (/^tag\//.test(arg)){ const t = arg.slice(4);
      v.append(h('div',{class:'card'}, h('h2',null, 'Tag this book'), tagForm(t, '', null, () => { location.hash = '#/bookmix'; }), h('a',{class:'small', href:'#/bookmix'}, 'Back to your book mix'))); }
    const days = h('select',{'aria-label':'Orders from the last'}, [[30,'30 days'],[90,'90 days'],[180,'6 months'],[365,'year']].map(([d, t]) => h('option',{value:String(d), selected:set.days === d}, t)));
    days.addEventListener('change', () => { set.days = +days.value; memo = null; A.save(); A.route(); });
    const m = current();
    if (newStore() && !m.total) v.append(openingCard());
    else v.append(h('div',{class:'card'}, h('div',{class:'row'}, h('label',{class:'small'}, 'Orders from the last ', days)),
      h('p',null, m.total ? h('b',null, m.total + ' copies ordered') : 'No orders in the order log for this period yet.', m.total ? ' (every vendor, from the order log). Percentages count only the copies that have a value for that view.' : ' Orders come from Are my orders all in? and Email watch.'),
      !hasAim() ? h('p',{class:'small'}, isMgr() ? 'No aim set yet. Set one below: say 30% manga, 20% kids... The numbers show either way.' : 'No aim set yet. A manager or the owner sets it.') : null,
      h('p',{class:'small muted'}, 'Nothing is ordered here. The aim never changes a quantity, a price or the 50% margin rule on customer orders, and the already-ordered guard still runs on every reorder.')));
    const shelfBox = h('div'); v.append(shelfBox);
    const fresh = newStore() && !m.total;
    const paint = shelf => { shelfBox.replaceChildren(...AXES.map(ax => axisTable(ax, m, shelf)),
      shelf && !fresh ? h('p',{class:'small muted'}, shelf.src === 'shopify' ? 'On the shelf: Shopify\'s on-hand count today.' : 'On the shelf: this app\'s inventory list' + (shelf.cut ? '. Shopify\'s own count needs the internet.' : isMgr() && !A.demo ? ' (Shopify\'s own counts appear once supabase/bookmix.sql has run).' : '.')) : ''); };
    paint(null);
    loadShelf().then(sh => { const sm = mix(sh.rows, tags(), set.targets, nowYear(), cats()); sm.src = sh.from; sm.cut = sh.cut; paint(sm); if (sh.old) shelfBox.append(sh.old); }).catch(() => {});

    if (isMgr()){ const aims = h('details',{class:'card', open:!hasAim() || aimsOpen}, h('summary',null, h('b',null, 'Set your aim')), h('p',{class:'small'}, 'The share of your ordering you want each kind of book to get. Leave a view empty to just watch it.'));
      AXES.forEach(ax => aims.append(aimEditor(ax, () => { aimsOpen = true; A.route(); }))); v.append(aims); }

    // tag as you go: the most-ordered books that are missing something, then the shelf
    const q = h('div',{class:'card', id:'tagqueue'}, h('h2',null, 'Tag as you go'), h('p',{class:'small muted'}, 'The books you order most that are missing a category, year or viewpoint. A tag on a series covers every volume. Shopify\'s product type and the publisher\'s data fill in what they can.'));
    const seen = new Set(), todo = [];
    m.rows.slice().sort((a, b) => b.q - a.q).forEach(r => { const k = norm(isVolume(r.it.title) ? seriesOf(r.it.title) : r.it.title); if (seen.has(k)) return; seen.add(k);
      if (!r.p.cat || r.p.catSrc === 'guess' || !r.p.age || (viewLabels().length && !r.p.views.length)) todo.push(r); });
    todo.slice(0, 12).forEach(r => q.append(tagForm(r.it.title, r.it.isbn, r.p, () => A.route())));
    if (fresh) return; // nothing ordered before opening: tagging starts with the first order
    if (!todo.length) q.append(h('p',null, m.total ? 'Everything ordered in this period is tagged. 🎉' : 'Nothing to tag yet.'));
    const add = h('input',{type:'text', maxlength:'160', placeholder:'Title or series', 'aria-label':'Tag a title or series'});
    const slot = h('div');
    q.append(h('form',{class:'row', onsubmit:e => { e.preventDefault(); const t = add.value.trim(); if (!t) return; slot.replaceChildren(tagForm(t, '', null, () => A.route())); }}, add, h('button',{class:'btn ghost sm', type:'submit'}, 'Tag another')), slot);
    v.append(q);

    // spreadsheet in and out (for example tags from the manga guide)
    const file = h('input',{type:'file', accept:'.csv,text/csv', 'aria-label':'Tag spreadsheet'});
    file.addEventListener('change', async () => { const f = file.files[0]; if (!f || !W.SSKeep) return; const list = readTagSheet(W.SSKeep.parseCsv(await f.text()));
      list.forEach(saveTag); list.forEach(x => (x.views || []).forEach(l => { if (!mySet().views.some(v => norm(v) === norm(l))) mySet().views.push(l); })); A.save(); toast(list.length + ' tags loaded'); A.route(); });
    v.append(h('details',{class:'card'}, h('summary',null, h('b',null, 'Load or download tags (.csv)')),
      h('p',{class:'small'}, 'Columns: Title or Series, ISBN, Category, Year, Viewpoints (split several with ;), Whole series (yes/no). Loading again updates; nothing is removed.'),
      h('div',{class:'row'}, can() ? file : null, h('button',{class:'btn ghost sm', type:'button', onclick:() => A.download('book-tags-' + today() + '.csv', 'text/csv',
        A.toCsv([['Title or Series','ISBN','Category','Year','Viewpoints','Whole series'], ...tags().map(t => [t.name, t.isbn || '', t.cat || '', t.year || '', (t.views || []).join('; '), t.series ? 'yes' : 'no'])]))}, 'Download'))));
  }

  A.register({id:'bookmix', name:'Your book mix', what:'Aim for a share of ordering by category, book age and viewpoint, see what you actually order and stock, and tag books as you go.', tiers:['lead','manager','owner'],
    views:{bookmix:{t:'Your book mix', ic:'🎯', render:view}}});
  if (A.addScreenTips) A.addScreenTips({bookmix:'What share of your orders goes to each category, book age and viewpoint, next to your aim. Tag books as you go; blanks are fine.'});
  W.SSMix = Object.assign({}, PURE, {chip, lineFor, current, saveTag, mySet, tags, cats, viewLabels, ordered, hasAim});
})();
