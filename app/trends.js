// What will sell (#/trends): a ranked "worth stocking" list of series, mixing three kinds of signal.
//   1. This store  : what sold here (Shopify, last 28 days), what customers asked for at the counter (quick notes), what
//                    regulars like (pasted from the customer sheet), and the keep-in-stock list.
//   2. Outside     : free, public charts and news in trends-data.js (BookScan Top 20 via ICv2, anime seasons, new
//                    editions), plus any newer chart the owner pastes here.
//   3. Can we get it, and is it already coming : the order route and its status (Faire paused, PRH open...), and every
//                    copy already on order from the order log, so a trend never turns into a double order.
// Each row says WHY it ranks there, HOW SURE the call is, and how many to keep on the shelf. Nothing is ordered here:
// "Keep in stock" writes the target, and the reorder screens (with the already-ordered guard) work out what to buy.
// Christian, Dec 4 2026: "I also need a market trend assistant, what series are popular, in stock and will sell".
(function(){
  'use strict';
  const A = window.SSApp; if (!A) return;
  const D = () => window.SSTrendsData || {SOURCES:{}, ROUTES:{}, SERIES:[], CHECKED:''};
  const K = () => window.SSKeep;
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const S = () => A.state();
  const can = () => (RANK[S().tier] || 0) >= 2;
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const site = () => S().site;
  const today = () => A.isoDay(new Date());
  function T(){ const s = S(); s.trends = s.trends || {}; const t = s.trends[site()] = s.trends[site()] || {}; t.charts = t.charts || []; t.likes = t.likes || ''; t.hidden = t.hidden || []; return t; }

  // ---------- words (same matching as keep-in-stock, so the two agree) ----------
  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const STOP = /^(the|a|an|of|and|vol|volume|vols|hc|pb|tp|ln|light|novel|manga|edition|deluxe|omnibus|paperback|hardcover|trade|book|no|box|set|complete|in|1|2|3)$/;
  const words = t => norm(String(t).replace(/\(.*?\)/g, ' ')).split(' ').filter(w => w && !STOP.test(w) && !/^\d+$/.test(w));
  // the series a title belongs to: every important word of the series is in the title (first 3 words is enough for long names)
  function matches(series, title){
    const sw = words(series).slice(0, 3), tw = ' ' + words(title).join(' ') + ' ';
    return sw.length > 0 && sw.every(w => tw.includes(' ' + w + ' '));
  }
  const monthsAgo = (ym, now) => { if (!ym) return 99; const [y, m] = ym.split('-').map(Number), d = new Date(now + 'T12:00:00'); return (d.getFullYear() - y) * 12 + (d.getMonth() + 1 - m); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  const ymLabel = ym => { const [y, m] = String(ym).split('-'); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m - 1] + ' ' + y; };

  // ---------- read a pasted chart ----------
  // Takes ICv2's table copied from the page, or any "rank title publisher" list:
  //   "1 | Chainsaw Man Vol. 22 | VIZ Media"   "1. Chainsaw Man Vol. 22 (VIZ Media)"   "1<TAB>Chainsaw Man Vol. 22<TAB>VIZ Media"
  const PUBS = ['VIZ Media','VIZ','Viz Media','Yen Press','Kodansha','Square Enix','Seven Seas','Dark Horse','Ize Press','Vault Comics','Image Comics','Inklore','Tokyopop','Ghost Ship','J-Novel Club','Airship','Denpa','Vertical'];
  function readChart(text){
    const out = [];
    String(text || '').split(/\n/).forEach(line => {
      const m = /^\s*\|?\s*#?(\d{1,3})[.)\s|\t]+(.{3,160}?)\s*$/.exec(line); if (!m) return;
      let rest = m[2].replace(/\s*\|\s*$/, ''), pub = '';
      const cells = rest.split(/\s*\|\s*|\t+/).filter(Boolean);
      if (cells.length >= 2){ rest = cells[0]; pub = cells[1]; }
      else { const p = PUBS.find(p => new RegExp('[\\s(,-]' + p.replace(/ /g, '\\s') + '\\)?\\s*$', 'i').test(rest)); if (p){ pub = p; rest = rest.replace(new RegExp('[\\s(,-]+' + p.replace(/ /g, '\\s') + '\\)?\\s*$', 'i'), ''); } }
      const rank = +m[1]; if (rank < 1 || rank > 100 || !rest.trim()) return;
      out.push({rank, title:rest.trim(), pub:pub.trim()});
    });
    return out;
  }
  // "Chainsaw Man Vol. 22" -> "Chainsaw Man"
  const seriesOf = t => String(t).replace(/\s*[:,-]?\s*\b(vol(ume)?\.?|#)\s*\d+.*$/i, '').replace(/\s+\b(HC|GN|TP)\b.*$/, '').trim();
  const pubKey = p => { const n = norm(p); if (/viz/.test(n)) return 'VIZ'; const k = Object.keys(D().ROUTES).find(r => norm(r) === n || n.startsWith(norm(r))); return k || p || ''; };

  // ---------- the score: pure, so a test and a one-off report can run it on real data ----------
  // input: {now, outside:[SERIES], sources, routes, charts:[pasted], keep:[rows], sales:[{title, sold}], wants:[{text, at}],
  //         likes:[lines], onOrder:[{t, qty, ven, order, date, state}], partial:[{ven, order, brand, date, known, size}]}
  function build(input){
    const now = input.now, src = Object.assign({}, input.sources), routes = input.routes || {};
    const by = new Map(), get = name => { const k = norm(seriesOf(name)); if (!by.has(k)) by.set(k, {series:seriesOf(name), pub:'', tags:[], chart:[], store:{sold:0, soldTitles:[], asks:0, askText:[], likes:0, shipped:0}, why:[]}); return by.get(k); };
    const hit = (x, t) => matches(x.series, t) || (x.aka || []).some(a => matches(a, t));
    const find = title => { let best = null; by.forEach(x => { if (hit(x, title) && (!best || words(x.series).length > words(best.series).length)) best = x; }); return best; };
    (input.outside || []).forEach(o => { const x = get(o.series); Object.assign(x, {series:o.series, aka:o.aka || [], pub:o.pub, tags:o.tags || [], anime:o.anime, release:o.release, start:o.start}); x.chart = (o.chart || []).map(c => ({src:c[0], rank:c[1], t:c[2]})); });
    // pasted charts (newer than the built-in file) add rows and chart places
    (input.charts || []).forEach(ch => { const id = 'p:' + ch.id; src[id] = {t:ch.source || 'Pasted chart', url:ch.url || '', month:ch.month, kind:'chart'};
      ch.entries.forEach(e => { const x = find(e.title) || get(e.title); if (!x.pub && e.pub) x.pub = pubKey(e.pub); if (!x.chart.some(c => c.src === id && c.rank === e.rank)) x.chart.push({src:id, rank:e.rank, t:e.title.replace(x.series, '').replace(/^[\s,:-]+/, '') || e.title}); }); });
    // the store's own list
    // shorter names first, so "Dragon Maid" claims its own row before "Dragon Maid Elma" looks for one
    (input.keep || []).slice().sort((a, b) => a.series.length - b.series.length).forEach(r => { const ex = by.get(norm(seriesOf(r.series))), f = ex || find(r.series), x = f && (!f.keep || f === ex) ? f : get(r.series); x.keep = r;
      const sold = /sold (\d+)/i.exec(r.why || ''), shipped = /shipped (\d+)/i.exec(r.why || '');
      if (sold) x.store.soldWhy = +sold[1]; if (shipped) x.store.shipped = +shipped[1]; if (/customers? asked|counter/i.test(r.why || '')) x.store.keepAsked = true; });
    (input.sales || []).forEach(s => { const x = find(s.title); if (!x) return; x.store.sold += +s.sold || 0; x.store.soldTitles.push(s.title); x.store.live = true; });
    (input.wants || []).forEach(w => { const x = find(w.text); if (x){ x.store.asks++; x.store.askText.push(w.text); } });
    (input.likes || []).forEach(l => { by.forEach(x => { if (hit(x, l)) x.store.likes++; }); });
    // what this store's buyers go for: the tags of every series with a sale, an ask or a like here
    const fav = {}; by.forEach(x => { const st = x.store, n = (st.live ? st.sold : st.soldWhy || 0) + st.asks * 2 + st.likes * 2 + (st.keepAsked ? 2 : 0); if (n) x.tags.forEach(t => fav[t] = (fav[t] || 0) + n); });
    const favTop = Object.entries(fav).filter(e => e[0] !== 'anime').sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]);

    const rows = [];
    by.forEach(x => {
      const st = x.store, sold = st.live ? st.sold : st.soldWhy || 0, why = [];
      // store part (worth the most: these are this town's buyers)
      let store = Math.min(sold, 10) * 4 + Math.min(st.asks + (st.keepAsked ? 1 : 0), 2) * 8 + Math.min(st.likes, 3) * 4 + Math.min(st.shipped, 6);
      if (x.keep && x.keep.tier === 'Core') store += 4;
      if (sold) why.push({k:'store', t:'Sold ' + sold + (sold === 1 ? ' copy' : ' copies') + ' here ' + (st.live ? 'in the last 28 days' : 'Oct 30-Nov 27')});
      if (st.asks || st.keepAsked) why.push({k:'store', t:st.asks ? st.asks + (st.asks === 1 ? ' counter ask' : ' counter asks') + ' in your quick notes' : 'Customers asked for it at the counter'});
      if (st.likes) why.push({k:'store', t:st.likes + (st.likes === 1 ? ' regular lists' : ' regulars list') + ' it as something they like or want'});
      if (st.shipped && !sold) why.push({k:'store', t:'PRH shipped you ' + st.shipped + ' since October'});
      // outside part, fading with age
      let outside = 0;
      const ch = x.chart.map(c => Object.assign({}, c, {m:(src[c.src] || {}).month})).filter(c => c.m);
      if (ch.length){
        const fresh = Math.min(...ch.map(c => monthsAgo(c.m, now))), best = ch.filter(c => monthsAgo(c.m, now) === fresh).sort((a, b) => a.rank - b.rank)[0]; // the newest month's best place
        const fade = fresh <= 2 ? 1 : fresh === 3 ? 0.7 : fresh <= 6 ? 0.4 : 0;
        outside += fade * ((best.rank <= 3 ? 20 : best.rank <= 10 ? 15 : 10) + Math.min(ch.length - 1, 6) * 1.5);
        if (fade) why.push({k:'out', t:'#' + best.rank + ' on ' + (src[best.src].t.includes('BookScan') ? 'BookScan\'s ' + (/Author/.test(src[best.src].t) ? 'author graphic novel' : /Adult/.test(src[best.src].t) ? 'adult graphic novel' : 'manga') + ' chart' : src[best.src].t) + ', ' + ymLabel(best.m) + ' (' + best.t + ')' + (ch.length > 1 ? '; ' + ch.length + ' places on the charts in all' : ''), url:src[best.src].url});
      }
      if (x.anime){ const a = x.anime, s = src[a.src] || {}, ago = monthsAgo(s.month, now);
        const pts = a.state === 'now' && ago <= 3 ? 12 : a.state === 'next' && ago >= -3 && ago <= 1 ? 10 : a.state === 'recent' ? 5 : 0;
        if (pts){ outside += pts; why.push({k:'out', t:'Anime: ' + a.t, url:s.url}); } }
      if (x.release){ const r = x.release, s = src[r.src] || {}, age = /^\d{4}-\d{2}-\d{2}$/.test(r.when) ? daysBetween(r.when, now) : monthsAgo(s.month, now) * 30;
        if (age <= 90 && age >= -60){ outside += 5; why.push({k:'out', t:'New: ' + r.t, url:s.url}); } }
      const fit = x.tags.filter(t => t !== 'anime' && favTop.includes(t)); // anime already counts on its own
      if (fit.length && !sold && !st.asks){ outside += Math.min(fit.length, 3) * 2; why.push({k:'fit', t:'Like what your customers buy: ' + fit.slice(0, 3).join(', ')}); }
      const score = Math.round(store + outside);
      if (score < 8) return;
      // how sure: both kinds of signal agree = high; one strong signal = medium; one weak = low
      const conf = store >= 12 && outside >= 10 || sold >= 6 ? 'high' : store >= 12 || outside >= 22 || (store >= 8 && outside >= 8) ? 'medium' : 'low';
      // how many of the first volume (or the newest, for a series that already sells) to keep on the shelf.
      // Low confidence is always 1: try one before trusting a trend (over-ordering is the known problem here).
      let keep = conf === 'high' ? (sold >= 8 ? 3 : 2) : conf === 'medium' ? 2 : 1;
      if (conf !== 'high' && !sold && !st.asks) keep = Math.min(keep, conf === 'medium' && outside >= 30 ? 2 : 1);
      const other = conf === 'high' && sold >= 4 ? 2 : 1;
      // already coming: every open order line for this series
      const coming = (input.onOrder || []).filter(l => hit(x, l.t));
      const comingQty = coming.reduce((a, l) => a + (+l.qty || 0), 0);
      const pub = x.pub || '', through = (x.keep && x.keep.through) || (routes[pub] || {}).via || '';
      const route = Object.assign({via:through || 'Find a vendor in Title search', status:'unknown'}, routes[pub] || {});
      if (x.keep && x.keep.through){ route.via = x.keep.through; route.status = /faire/i.test(x.keep.through) ? (routes.VIZ || {}).status || 'unknown' : /prh/i.test(x.keep.through) ? 'open' : /pending/i.test(x.keep.through) ? 'pending' : route.status; }
      const maybe = /faire/i.test(route.via) ? (input.partial || []).filter(p => !p.brand || !pub || /simon|s&s|viz/i.test(p.brand) && pub === 'VIZ' || /hachette|yen/i.test(p.brand) && /Yen|Ize/.test(pub)) : [];
      rows.push({series:x.series, aka:x.aka || [], pub, score, conf, keep, other, start:x.start || 'Vol. 1', why, store:Math.round(store), outside:Math.round(outside),
        sold, asks:st.asks, likes:st.likes, onKeep:x.keep ? {v1:+x.keep.v1 || 0, other:+x.keep.other || 0, tier:x.keep.tier} : null,
        coming, comingQty, maybe, route, isNew:!x.keep && !sold && !st.asks});
    });
    rows.sort((a, b) => b.score - a.score || a.series.localeCompare(b.series));
    rows.forEach((r, i) => r.rank = i + 1);
    return {rows, fav:favTop};
  }

  // ---------- gather this store's data, then build ----------
  let salesCache = null;
  async function loadSales(){
    if (salesCache && salesCache.at === today()) return salesCache.rows;
    if (!isMgr() || !A.sb || A.demo) return null;
    try { const from = A.addDays(today(), -28), r = await A.sb.rpc('restock_sold', {p_from:from, p_to:today(), p_q:null, p_cover:1});
      if (r.error) return null; const rows = (r.data || []).flatMap(g => g.items || []).map(i => ({title:i.title, sold:+i.sold || 0}));
      salesCache = {at:today(), rows}; return rows; } catch(e){ return null; }
  }
  function input(sales){
    const k = K(), open = k ? k.openLines() : {lines:[], partial:[]}, d = D(), t = T();
    const since = A.addDays(today(), -120);
    return {now:today(), outside:d.SERIES, sources:d.SOURCES, routes:d.ROUTES, charts:t.charts,
      keep:(S().keep || []).filter(x => x.site === site()), sales:sales || [],
      wants:(((S().wants || {}).list) || []).filter(w => w.site === site() && String(w.at || '').slice(0, 10) >= since).map(w => ({text:w.text, at:w.at})),
      likes:t.likes.split(/\n/).map(s => s.trim()).filter(Boolean), onOrder:open.lines, partial:open.partial};
  }
  let memo = null; // one build serves every line of a reorder screen
  function current(){ if (memo && Date.now() - memo.at < 3000) return memo.r; memo = {at:Date.now(), r:build(input(salesCache && salesCache.rows))}; return memo.r; }
  // for the reorder screens: is this title part of a series that's trending? (rank and how sure)
  function hotFor(title){
    if (!title) return null; const r = current().rows.find(x => x.conf !== 'low' && x.outside >= 10 && (matches(x.series, title) || x.aka.some(a => matches(a, title))));
    return r ? {series:r.series, rank:r.rank, conf:r.conf, keep:r.keep} : null;
  }
  function hotChip(title){ const x = hotFor(title); return x ? A.h('a',{class:'chip calm', href:'#/trends', title:'Ranked #' + x.rank + ' on What will sell (' + x.conf + ' confidence)'}, '📈 #' + x.rank + ' trending') : null; }

  // ---------- screen ----------
  const {h, head, toast} = A;
  const CONF = {high:['Sure','calm','Sells here and is hot outside.'], medium:['Fairly sure','amber','One strong signal.'], low:['A guess','grey','Try one copy before trusting it.']};
  const ROUTE = {open:['Can order today','calm'], paused:['Vendor paused','amber'], pending:['Account pending','amber'], unknown:['Check a vendor','grey']};
  function rowCard(r){
    const c = CONF[r.conf], rt = ROUTE[r.route.status] || ROUTE.unknown;
    const kp = r.onKeep;
    const keepBtn = can() ? h('button',{class:'btn sm ' + (kp ? 'quiet' : ''), type:'button', onclick:e => {
      const list = S().keep = S().keep || []; let x = list.find(y => y.site === site() && norm(y.series) === norm(r.series));
      if (x && x.v1 >= r.keep) return toast('Keep-in-stock already says ' + x.v1);
      if (!x){ x = {id:A.uid(), site:site(), series:r.series, tier:'Carry', why:'', through:r.route.via || ''}; list.push(x); }
      Object.assign(x, {v1:Math.max(+x.v1 || 0, r.keep), other:Math.max(+x.other || 0, r.other), why:(x.why ? x.why + '; ' : '') + 'trend #' + r.rank + ' (' + r.conf + ') ' + today(), reviewed:today(), by:A.me()});
      A.save(); toast(r.series + ': keep ' + x.v1 + ' of ' + r.start); e.target.textContent = 'Saved ✓'; e.target.disabled = true; }},
      kp ? (kp.v1 >= r.keep ? 'On keep-in-stock' : 'Raise keep to ' + r.keep) : 'Keep ' + r.keep + ' in stock') : null;
    if (keepBtn && kp && kp.v1 >= r.keep) keepBtn.disabled = true;
    return h('div',{class:'item trend'},
      h('b',null, '#' + r.rank + ' ', r.series, r.isNew ? h('span',{class:'chip'}, 'New for you') : null),
      h('span',{class:'row small'}, h('span',{class:'chip ' + c[1], title:c[2]}, c[0]), h('span',{class:'chip ' + rt[1], title:r.route.note || ''}, rt[0]), h('span',{class:'muted'}, (r.pub ? r.pub + ' · ' : '') + 'order through ' + r.route.via)),
      h('ul',{class:'small'}, r.why.map(w => h('li',null, w.k === 'store' ? '🏪 ' : w.k === 'fit' ? '🎯 ' : '🌎 ', w.t, w.url ? [' ', h('a',{href:w.url, target:'_blank', rel:'noopener noreferrer'}, 'source')] : null))),
      h('p',{class:'small'}, h('b',null, 'Keep ' + r.keep + ' of ' + r.start), r.other > 1 ? ', ' + r.other + ' of later volumes' : '', kp ? ' (keep-in-stock now says ' + kp.v1 + ')' : '', '. ', r.conf === 'low' ? 'Try one first.' : ''),
      r.coming.length ? h('div',{class:'guard', role:'status'}, r.coming.slice(0, 4).map(l => h('p',{class:'guard-line'}, h('b',null,'⚠ '), K() ? K().lineText(l) : 'Already ordered ' + l.qty)), r.coming.length > 4 ? h('p',{class:'small'}, '…and ' + (r.coming.length - 4) + ' more lines. ' + r.comingQty + ' copies in all.') : null) : null,
      r.maybe.length ? h('p',{class:'small guard-line'}, '⚠ Might already be in ', r.maybe.map(p => (p.brand || 'Faire') + ' order ' + p.order + (p.size ? ' (' + p.size + ' items, ' + p.known + ' named)' : '')).join(', '), '. Check it on Faire before ordering.') : null,
      r.route.status === 'paused' && r.route.note ? h('p',{class:'small muted'}, r.route.note) : null,
      h('div',{class:'row'}, keepBtn, h('a',{class:'btn ghost sm', href:'#/titles/' + encodeURIComponent(r.series)}, 'Find it in Title search')));
  }
  async function view(v){
    v.append(head('Stock · ' + A.site().name, 'What will sell', 'Series that are popular right now, whether you can get them, and how many to keep. Your own sales and customers count most.'));
    if (!can()){ v.append(h('div',{class:'card'}, 'A shift lead, manager or owner sees this.')); return; }
    const out = h('div');
    v.append(out);
    const paint = sales => {
      const {rows, fav} = build(input(sales)), t = T(), hidden = new Set(t.hidden.map(norm));
      const shown = rows.filter(r => !hidden.has(norm(r.series)));
      const filter = h('select',{'aria-label':'Show'}, [['all','All'],['new','New for you'],['today','Can order today'],['sure','Sure and fairly sure']].map(([v, l]) => h('option',{value:v}, l)));
      const list = h('div',{class:'list'});
      const draw = () => { const f = filter.value; list.replaceChildren(...shown.filter(r => f === 'all' || f === 'new' && r.isNew || f === 'today' && r.route.status === 'open' || f === 'sure' && r.conf !== 'low').slice(0, 40).map(rowCard)); };
      filter.addEventListener('change', draw); draw();
      const coming = rows.filter(r => r.coming.length).length;
      out.replaceChildren(
        h('div',{class:'card'},
          h('p',null, shown.length + ' series ranked. ' + rows.filter(r => r.conf === 'high').length + ' sure, ' + rows.filter(r => r.isNew).length + ' you don\'t carry yet, ' + coming + ' already on order.'),
          fav.length ? h('p',{class:'small'}, 'Your customers lean toward: ' + fav.join(', ') + '.') : null,
          h('p',{class:'small muted'}, sales ? 'Sales: Shopify, last 28 days.' : isMgr() && !A.demo ? 'Sales from Shopify couldn\'t be read, so the keep-in-stock notes stand in for them.' : 'Sales come from the keep-in-stock notes (a manager or owner sees live Shopify sales).',
            ' Outside charts checked ' + A.fmtDate(D().CHECKED) + '.'),
          h('div',{class:'row'}, h('label',{class:'small'}, 'Show ', filter),
            h('button',{class:'btn ghost sm', type:'button', onclick:() => A.download('what-will-sell-' + today() + '.csv', 'text/csv', A.toCsv([['Rank','Series','Publisher','Score','Confidence','Keep (first vol)','Keep (later vols)','Start with','Already on order','Order through','Route status','Why'],
              ...shown.map(r => [r.rank, r.series, r.pub, r.score, r.conf, r.keep, r.other, r.start, r.comingQty, r.route.via, r.route.status, r.why.map(w => w.t).join(' | ')])]))}, 'Download (.csv)'))),
        K() ? K().partialBanner() : null,
        list,
        settings(), sourcesCard());
    };
    paint(salesCache && salesCache.rows);
    if (isMgr() && !A.demo && !(salesCache && salesCache.at === today())) loadSales().then(s => { if (s && v.isConnected) paint(s); });
  }
  function settings(){
    const t = T();
    const ta = h('textarea',{rows:'6', 'aria-label':'Paste a chart', placeholder:'Copy a Top 20 list from ICv2 (rank, title, publisher), a store newsletter or any ranked list, and paste it here.'});
    const month = h('input',{type:'month', value:today().slice(0, 7), 'aria-label':'Month the chart covers'});
    const name = h('input',{type:'text', placeholder:'Where it\'s from (e.g. BookScan Top 20 Manga via ICv2)', 'aria-label':'Chart source'});
    const url = h('input',{type:'url', placeholder:'https:// link (optional)', 'aria-label':'Chart link'});
    const likes = h('textarea',{rows:'4', 'aria-label':'What regulars like', placeholder:'One per line: "Berserk", "Junji Ito", "Jujutsu Kaisen 27"… (no names needed)'}, t.likes);
    likes.addEventListener('change', () => { T().likes = likes.value.slice(0, 5000); A.save(); toast('Saved'); A.route(); });
    return h('details',{class:'card'}, h('summary',null, h('b',null, 'Add a newer chart, or what your regulars like')),
      h('p',{class:'small'}, 'ICv2 posts the BookScan Top 20 lists around the middle of each month. Paste the new one here and the ranking updates.'),
      ta, h('div',{class:'row'}, month, name, url),
      h('button',{class:'btn sm', type:'button', onclick:() => { const e = readChart(ta.value); if (!e.length) return toast('No ranked lines found. Each line needs a number, then the title.');
        if (url.value && !/^https:\/\//.test(url.value)) return toast('Use an https:// link');
        T().charts.unshift({id:A.uid(), month:month.value, source:name.value.trim().slice(0, 120) || 'Pasted chart', url:url.value.trim(), entries:e.slice(0, 100), by:A.me(), at:today()});
        T().charts = T().charts.slice(0, 12); A.save(); toast(e.length + ' ranked titles added'); A.route(); }}, 'Add this chart'),
      t.charts.length ? h('ul',{class:'small'}, t.charts.map(c => h('li',null, ymLabel(c.month) + ' · ' + c.source + ' · ' + c.entries.length + ' titles ',
        h('button',{class:'linkbtn small', type:'button', onclick:() => { T().charts = T().charts.filter(x => x !== c); A.save(); A.route(); }}, 'Remove')))) : null,
      h('h3',null, 'What your regulars like'),
      h('p',{class:'small muted'}, 'Series only, one per line. Each line that names a series counts as one regular who likes it. Leave out names and anything personal.'), likes);
  }
  function sourcesCard(){
    const d = D(), seen = new Set();
    return h('details',{class:'card'}, h('summary',null, h('b',null, 'Where the outside signals come from')),
      h('ul',{class:'small'}, Object.values(d.SOURCES).filter(s => !seen.has(s.url + s.t) && seen.add(s.url + s.t)).map(s => h('li',null, h('a',{href:s.url, target:'_blank', rel:'noopener noreferrer'}, s.t)))),
      h('p',{class:'small'}, h('b',null, 'Free to look at, linked not read: '),
        h('a',{href:'https://trends.google.com/trends/explore?geo=US-WI&cat=316&q=manga', target:'_blank', rel:'noopener noreferrer'}, 'Google Trends (Wisconsin, manga)'), ' · ',
        h('a',{href:'https://www.tiktok.com/tag/booktok', target:'_blank', rel:'noopener noreferrer'}, 'TikTok #BookTok'), ' · ',
        h('a',{href:'https://www.nytimes.com/books/best-sellers/', target:'_blank', rel:'noopener noreferrer'}, 'NYT best sellers'), ' · ',
        h('a',{href:'https://www.edelweiss.plus/', target:'_blank', rel:'noopener noreferrer'}, 'Edelweiss+ (free for stores)'), '.'),
      h('p',{class:'small'}, h('b',null, 'Paid: '), 'Circana BookScan\'s own sales data (by title and region) and ICv2 Pro\'s "actual sales" numbers. The free ICv2 Top 20 lists are enough for this screen.'),
      h('p',{class:'small muted'}, 'Built-in charts last checked ' + A.fmtDate(d.CHECKED) + '. They fade after 3 months, so an old chart stops pushing a series up.'));
  }

  A.register({id:'trends', name:'What will sell', what:'Series that are popular now (outside charts, anime, new editions) mixed with your own sales and counter asks, with how sure the call is, how many to keep, whether you can get it and what is already on order.', tiers:['lead','manager','owner'],
    views:{trends:{t:'What will sell', ic:'📈', render:view}}});
  if (A.addScreenTips) A.addScreenTips({trends:'Ranked series to stock: why, how sure, how many, and what\'s already on order. Nothing is ordered from here.'});
  window.SSTrends = {build, readChart, matches, seriesOf, hotFor, hotChip, current};
})();
