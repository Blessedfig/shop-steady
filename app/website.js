// Website: the store's website next to its social media, run from the app.
// Christian, Dec 20 2026: "we have to manage the website and social media through here too. It's part of the business
// ... Most other places are going to have these things too, so might as well fold them in."
//   #/website
//     1. Is it up: the site answers (and how fast), when it last changed, what the home page shows now.
//     2. Home page (sites that read a site.json, like The Blessed Fig Tree's): put the sections in the order you want,
//        turn one off for now, and add one line at the top (holiday hours, an event) that goes away on its date.
//        Publish: one tap where the owner connected the site (Edge Function site-publish, one GitHub commit), or
//        "Copy the settings" + "Open the file on GitHub" with no setup at all.
//     3. Other website builders (Shopify, Squarespace, Wix, WordPress): the editor's button, and the notice to paste.
//     4. Keep it right: the four things that go stale (hours, holiday notice, phone and address, fresh photos).
//     5. Owner setup: what the site is built with, its address, its repository, the publishing token.
// Who: the owner, and people on the social team the owner lets "change the website" (Social media › Owner controls).
// Store managers see the status. Data: S().social.settings[site].hub.web = {kind, url, repo, branch, draft}
(function(){
  'use strict';

  const KINDS = {
    none:      {t:'I don\'t have a website yet', edit:() => ''},
    github:    {t:'Its own site files (GitHub Pages)', edit:c => c.repo ? 'https://github.com/' + c.repo : ''},
    shopify:   {t:'Shopify online store', edit:() => 'https://admin.shopify.com/'},
    squarespace:{t:'Squarespace', edit:() => 'https://account.squarespace.com/'},
    wix:       {t:'Wix', edit:() => 'https://manage.wix.com/'},
    wordpress: {t:'WordPress', edit:c => c.url ? c.url.replace(/\/+$/, '') + '/wp-admin/' : ''},
    other:     {t:'Something else', edit:() => ''}
  };
  const ID = /^[a-z0-9-]{1,40}$/;
  const safeLink = s => { s = String(s || '').trim(); return /^https:\/\/[^\s"'<>]{3,300}$/.test(s) || /^(\/|#)[^\s"'<>]{0,200}$/.test(s) || /^[a-z0-9-]+\/[^\s"'<>]{0,200}$/i.test(s) ? s : ''; };
  const okRepo = s => /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(String(s || ''));
  const okUrl = s => /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(String(s || ''));

  // The same rules the site-publish function uses: only order, hidden and notice change; the site's sections list stays.
  function merge(current, edits, today){
    const sections = Array.isArray(current && current.sections) ? current.sections.filter(s => s && ID.test(s.id)) : [];
    if (!sections.length) return {error:'The site\'s settings file has no sections list'};
    const ids = sections.map(s => s.id), e = edits || {};
    const order = Array.isArray(e.order) ? [...new Set(e.order.filter(id => ids.includes(id)))] : [];
    ids.forEach(id => { if (!order.includes(id)) order.push(id); });
    const hidden = Array.isArray(e.hidden) ? [...new Set(e.hidden.filter(id => ids.includes(id)))] : [];
    if (hidden.length === ids.length) return {error:'Keep at least one section showing'};
    const n = e.notice || {}, text = String(n.text || '').replace(/\s+/g, ' ').trim();
    if (text.length > 240) return {error:'The notice is over 240 letters'};
    if (n.link && !safeLink(n.link)) return {error:'The notice link must start with https:// or be a page on the site'};
    const until = /^\d{4}-\d{2}-\d{2}$/.test(String(n.until || '')) ? n.until : '';
    return {updated:today, sections, order, hidden, notice:{text, link:text ? safeLink(n.link) : '', until:text ? until : ''}};
  }
  // Moving one section up (-1) or down (+1) in an order list.
  function move(order, id, dir){ const o = order.slice(), i = o.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= o.length) return o; [o[i], o[j]] = [o[j], o[i]]; return o; }
  const daysSince = (iso, now) => iso ? Math.floor((now - Date.parse(iso)) / 864e5) : null;

  // "No website yet?": one plain public page from the store's own facts (only what customers should see: name, kind,
  // address and map, hours, phone, social links). Nothing private goes on it. f = {name, kind, street, city, state,
  // zip, phone, hours, links:[{t, url}]}. Returns {html, missing:[labels]}.
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function storePage(f){
    f = f || {}; const missing = [];
    const name = String(f.name || '').trim() || (missing.push('store name'), 'Your store');
    const addr = [f.street, [f.city, [f.state, f.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', ');
    if (!f.street) missing.push('street address'); if (!f.hours) missing.push('hours'); if (!f.phone) missing.push('phone');
    const tel = String(f.phone || '').replace(/[^\d+]/g, '');
    const links = (f.links || []).filter(l => l && /^https:\/\//.test(l.url));
    const map = addr ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + ', ' + addr) : '';
    const html = '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<title>' + esc(name) + '</title><meta name="description" content="' + esc([name, f.kind, addr].filter(Boolean).join(' · ')) + '">'
      + '<style>body{margin:0;font:18px/1.5 Georgia,serif;background:#f6f1e6;color:#233}main{max-width:36rem;margin:0 auto;padding:2.5rem 1.25rem}'
      + 'h1{font-size:2.2rem;margin:0 0 .3rem;color:#2f4a3a}.kind{margin:0 0 1.5rem;color:#8a5328}section{margin:1.2rem 0;padding:1rem 1.2rem;background:#fff;border-radius:12px;border:1px solid #e3d9c4}'
      + 'h2{font-size:1rem;margin:0 0 .3rem;letter-spacing:.04em;text-transform:uppercase;color:#8a5328}a{color:#2f4a3a}.links a{display:inline-block;margin:.2rem .8rem .2rem 0}</style></head>'
      + '<body><main><h1>' + esc(name) + '</h1>' + (f.kind ? '<p class="kind">' + esc(f.kind) + '</p>' : '')
      + (f.hours ? '<section><h2>Hours</h2><p>' + esc(f.hours) + '</p></section>' : '')
      + (addr ? '<section><h2>Find us</h2><p>' + esc(addr) + '<br><a href="' + esc(map) + '">Open in Maps</a></p></section>' : '')
      + (tel ? '<section><h2>Call us</h2><p><a href="tel:' + esc(tel) + '">' + esc(f.phone) + '</a></p></section>' : '')
      + (links.length ? '<section class="links"><h2>Follow along</h2><p>' + links.map(l => '<a href="' + esc(l.url) + '">' + esc(l.t) + '</a>').join('') + '</p></section>' : '')
      + '</main></body></html>\n';
    return {html, missing};
  }

  const api = {KINDS, merge, move, safeLink, okRepo, okUrl, daysSince, storePage, esc};
  if (typeof module !== 'undefined' && module.exports){ module.exports = api; return; }

  // ================= the screen =================
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const site = () => S().site;
  const live = () => !A.demo && A.sb;
  const hint = t => h('p',{class:'small muted'}, t);
  const hub = () => A.socialHub ? A.socialHub.hub() : {};
  const web = () => { const x = hub(); x.web = x.web || {kind:'', url:'', repo:'', branch:'main', draft:null}; return x.web; };
  const may = () => A.socialHub ? A.socialHub.access() : {};
  const today = () => new Intl.DateTimeFormat('en-CA', {timeZone:'America/Chicago'}).format(new Date());

  // live look at the site, kept for this visit
  let look = null, lookFor = '', looking = null, setup = null;
  // One look at a time, and everyone who asks meanwhile waits for that same look. (It used to answer "done" at once to a
  // second asker; Social media hub, redrawn while a look was on its way, then asked again without end and froze the app.)
  function check(){
    if (!web().url) return Promise.resolve();
    return looking || (looking = lookNow().finally(() => { looking = null; }));
  }
  async function lookNow(){
    const c = web();
    const out = {at:Date.now()};
    if (A.demo){ Object.assign(out, {status:'up', up:true, ms:380, json:SAMPLE, last:{at:new Date(Date.now() - 2 * 864e5).toISOString(), msg:'Book jar: $525 given'}}); }
    else {
      // Round 55 (zv252, council r113): the app's content policy blocks the browser from reaching other sites, so the
      // tile always said "Not answering". The look runs on the server (site-publish, look:true) on the saved address.
      try { const r = await A.sb.functions.invoke('site-publish', {body:{site:site(), look:true}});
        if (r.error || !r.data) Object.assign(out, {status:'unknown', why:A.netFail(r.error) ? 'net' : 'function'}); else Object.assign(out, r.data); }
      catch(e){ Object.assign(out, {status:'unknown', why:'function'}); }
      out.up = out.status === 'up';
      if (live() && A.myRole && A.myRole !== 'staff') try { const r = await A.sb.rpc('site_settings_get', {p_site:site()}); setup = r.error ? null : r.data; } catch(e){}
    }
    look = out; lookFor = c.url;
  }

  // Up / not answering / answered with an error / turned the check away / couldn't check: never "down" unless it is.
  function upTile(L){
    const at = L.at ? ' · checked ' + A.clockAt(L.at) : '';
    const [cls, big, small] = L.status === 'up' ? ['', '✅ Up', 'Answered in ' + ((L.ms || 0) / 1000).toFixed(1) + ' s' + at]
      : L.status === 'down' ? [' urgent', '⚠️ Not answering', 'No answer, checked twice' + at + '. Open it on your phone; if it won\'t open, call your host.']
      : L.status === 'error' ? [' urgent', '⚠️ Answers with an error', 'The site\'s server gave an error' + (L.http ? ' (' + L.http + ')' : '') + at + '. Try again in a few minutes, then your host.']
      : L.status === 'blocked' ? ['', '🟡 Answers', 'It answered but turned the check away' + at + '. Open the website to look yourself.']
      : ['', '❔ Couldn\'t check from here', L.why === 'address' ? 'The saved address needs to start with https:// (Setup below).' : L.why === 'net' ? 'The app needs the internet to look. This says nothing about your website.' : L.why === 'too-soon' ? 'Checked a moment ago: try again in 15 seconds.' : 'Open the website to look yourself.'];
    return h('div',{class:'tile' + cls}, h('b',null, big), h('span',{class:'small'}, small)); }

  function statusCard(){
    const c = web(), box = h('div',{class:'card'}, h('h2',null,'Is it up?'));
    if (!c.url){ box.append(hint(may().controls ? 'Add your website\'s address under Setup below.' : 'The owner hasn\'t added the website yet.')); return box; }
    if (!look){ box.append(hint('Checking…')); return box; }
    const d = look.last ? daysSince(look.last.at, Date.now()) : null;
    box.append(h('div',{class:'grid g3'},
      upTile(look),
      h('div',{class:'tile' + (d != null && d > 90 ? ' urgent' : '')}, h('b',null, d == null ? '–' : d === 0 ? 'Today' : d + ' day' + (d === 1 ? '' : 's') + ' ago'), h('span',{class:'small'}, look.last ? 'Last change: ' + look.last.msg : 'Last change (connect its repository to see)')),
      h('div',{class:'tile'}, h('b',null, look.json && look.json.notice && look.json.notice.text ? '📣 Notice on' : look.json ? 'No notice' : '–'), h('span',{class:'small'}, look.json && look.json.notice && look.json.notice.text ? look.json.notice.text : look.json ? 'Nothing at the top of the page right now' : 'The line at the top (couldn\'t look)'))),
      h('div',{class:'row'}, h('a',{class:'btn sm',href:c.url,target:'_blank',rel:'noopener'},'Open the website'),
        KINDS[c.kind] && KINDS[c.kind].edit(c) ? h('a',{class:'btn ghost sm',href:KINDS[c.kind].edit(c),target:'_blank',rel:'noopener'}, c.kind === 'github' ? 'Its files on GitHub' : 'Open the editor') : null,
        h('button',{class:'btn ghost sm',type:'button',onclick:async () => { look = null; A.route(); await check(); A.route(); }},'↻ Check again')));
    if (d != null && d > 90) box.append(hint('Over three months without a change. People read an old-looking site as "maybe closed". A new photo or a line about this season is enough.'));
    return box;
  }

  function homeCard(){
    const c = web(), j = look && look.json, a = may();
    const box = h('div',{class:'card',id:'home-page'}, h('h2',null,'Home page'));
    if (!j || !Array.isArray(j.sections)){
      if (look && look.status !== 'up' && c.kind === 'github'){ box.append(hint('The home page settings couldn\'t load because the check couldn\'t reach the site (see Is it up?). Try ↻ Check again.')); if (look.why === 'net'){ box.append(hint('Write your line at the top now and copy it. Paste it in when you\'re back online.'), noticeCopy()); } return box; }
      box.append(hint(c.kind === 'github' ? 'Your site doesn\'t have a settings file (site.json) yet. Once it does, you can order its sections and add a top notice right here.' :
        'Change the page in your website\'s own editor (button above). Want a line at the top for holiday hours? Write it here and copy it over.'));
      if (c.kind && c.kind !== 'github') box.append(noticeCopy());
      return box;
    }
    const d = c.draft && c.draft.base === j.updated ? c.draft : (c.draft = {base:j.updated, order:(j.order || []).slice(), hidden:(j.hidden || []).slice(), notice:Object.assign({text:'', link:'', until:''}, j.notice || {})});
    const names = Object.fromEntries(j.sections.map(s => [s.id, s.t || s.id]));
    const ids = merge(j, d, today()).order || j.sections.map(s => s.id);
    const save = () => A.save();
    box.append(hint('Top to bottom, the way visitors scroll. Turn one off for now and it comes back when you turn it on.'));
    box.append(h('div',{class:'list'}, ids.map((id, i) => { const off = d.hidden.includes(id);
      const sw = h('input',{type:'checkbox',checked:!off,disabled:!a.site,'aria-label':'Show ' + names[id]});
      sw.addEventListener('change', () => { d.hidden = sw.checked ? d.hidden.filter(x => x !== id) : d.hidden.concat(id); save(); A.route(); });
      return h('div',{class:'item'}, h('div',{class:'row'}, h('b',{style:off ? 'opacity:.5' : null}, (i + 1) + '. ' + names[id]), off ? h('span',{class:'chip grey'},'off for now') : null),
        a.site ? h('div',{class:'row'}, h('label',{class:'checkrow small'}, sw, 'Show'),
          h('button',{class:'btn ghost sm',type:'button',disabled:i === 0,'aria-label':'Move ' + names[id] + ' up',onclick:() => { d.order = move(ids, id, -1); save(); A.route(); }},'↑'),
          h('button',{class:'btn ghost sm',type:'button',disabled:i === ids.length - 1,'aria-label':'Move ' + names[id] + ' down',onclick:() => { d.order = move(ids, id, 1); save(); A.route(); }},'↓')) : null); })));
    // the notice
    const t = h('input',{type:'text',maxlength:'240',value:d.notice.text,placeholder:'Closed Christmas Day. Open Dec 26, 10 to 6.','aria-label':'Notice',disabled:!a.site});
    const l = h('input',{type:'text',maxlength:'300',value:d.notice.link,placeholder:'#visit or https://…','aria-label':'Notice link',disabled:!a.site});
    const u = h('input',{type:'date',value:d.notice.until,'aria-label':'Show until',disabled:!a.site});
    [t, l, u].forEach(i => i.addEventListener('change', () => { d.notice = {text:t.value, link:l.value.trim(), until:u.value}; save(); }));
    box.append(h('h3',null,'A line at the top'), hint('Holiday hours, a closing, an event. It goes away by itself after the date.'),
      h('label',{class:'f'},'What it says', t), h('div',{class:'grid g2'}, h('label',{class:'f'},'Tapping it goes to (optional)', l), h('label',{class:'f'},'Show until (optional)', u)));
    if (!a.site){ box.append(hint('Only the owner, or someone the owner lets change the website, can publish.')); return box; }
    // publish
    const changed = JSON.stringify([d.order, d.hidden, d.notice]) !== JSON.stringify([j.order || [], j.hidden || [], Object.assign({text:'', link:'', until:''}, j.notice || {})]);
    const go = async btn => { const m = merge(j, d, today()); if (m.error) return toast(m.error);
      if (A.demo){ look.json = m; c.draft = null; save(); toast('In the live app this goes on the website in about a minute.'); return A.route(); }
      btn.disabled = true; btn.textContent = 'Publishing…';
      const r = await A.sb.functions.invoke('site-publish', {body:{site:site(), order:m.order, hidden:m.hidden, notice:m.notice}});
      btn.disabled = false; btn.textContent = 'Publish';
      if (r.error) return A.fnToast('site-publish', r.error);
      if (!r.data || !r.data.ok) return toast('Didn\'t publish: ' + ((r.data && r.data.error) || 'try again'));
      look.json = m; c.draft = null; save(); toast('Published. It shows on the website in about a minute.'); A.route(); };
    const oneTap = A.demo || (setup && setup.repo);
    box.append(h('div',{class:'row'},
      oneTap ? h('button',{class:'btn sm',type:'button',disabled:!changed,onclick:e => go(e.target)},'Publish') : null,
      h('button',{class:'btn ' + (oneTap ? 'ghost ' : '') + 'sm',type:'button',onclick:e => { const m = merge(j, d, today()); if (m.error) return toast(m.error); A.copy(JSON.stringify(m, null, 2) + '\n', e.target); }},'Copy the settings'),
      c.repo && okRepo(c.repo) ? h('a',{class:'btn ghost sm',href:'https://github.com/' + c.repo + '/edit/' + (c.branch || 'main') + '/site.json',target:'_blank',rel:'noopener'},'Open the file on GitHub') : null,
      changed ? h('button',{class:'linkbtn',type:'button',onclick:() => { c.draft = null; save(); A.route(); }},'Undo my changes') : null),
      oneTap ? hint(changed ? 'Not on the website yet: press Publish.' : 'This is what the website shows now.') :
        hint('No one-tap publishing yet: press Copy the settings, then Open the file on GitHub, select everything there, paste, and press Commit changes. The owner can turn on one-tap publishing under Setup.'));
    return box;
  }
  function noticeCopy(){
    const t = h('input',{type:'text',maxlength:'240',placeholder:'Closed Christmas Day. Open Dec 26, 10 to 6.','aria-label':'Notice to copy'});
    return h('div',{class:'row'}, t, h('button',{class:'btn ghost sm',type:'button',onclick:e => t.value.trim() ? A.copy(t.value.trim(), e.target) : toast('Write it first')},'Copy'));
  }

  function facts(){
    const F = A.facts, g = k => { try { return F ? F.get(k) : null; } catch(e){ return null; } };
    let hours = ''; try { const w = g('hours.week'); if (w) hours = F.hoursText(w); } catch(e){}
    const hub = A.socialHub ? A.socialHub.hub() : {links:{}}, N = window.SSSocialNets || {};
    const links = Object.entries(hub.links || {}).map(([k, v]) => ({t:(N[k] && N[k].t) || k, url:A.socialHub && A.socialHub.profileUrl ? A.socialHub.profileUrl(k, v) : ''})).filter(l => l.url);
    return {name:g('business.name') || A.site().name, kind:g('business.store_type'), street:g('business.street'), city:g('business.city'), state:g('business.state'), zip:g('business.zip'),
      phone:g('business.phone'), hours, links};
  }
  function noSiteCard(){
    const p = storePage(facts()), may = A.socialHub ? A.socialHub.access() : {};
    const frame = h('iframe',{title:'What customers will see',sandbox:'allow-same-origin',style:'width:100%;height:420px;border:1px solid var(--line);border-radius:12px;background:#fff'});
    frame.srcdoc = p.html;
    return h('div',{class:'card',id:'nosite'}, h('h2',null,'No website yet? Start with one simple page'),
      hint('Most people look you up to check three things: are you open, where are you, and how do they reach you. This page answers those from your store facts, and nothing private goes on it.'),
      p.missing.length ? h('p',{class:'small'}, h('b',null,'Still missing: '), p.missing.join(', ') + '. ', h('a',{href:'#/facts'},'Add them in Store facts ›')) : null,
      h('p',{class:'small'}, h('b',null,'What customers will see:')), frame,
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => A.download('index.html', 'text/html', p.html)},'Download the page'),
        may.controls ? h('button',{class:'btn ghost sm',type:'button',onclick:() => { const s = document.getElementById('websetup'); if (s){ s.open = true; s.scrollIntoView({behavior:'smooth'}); } }},'I already have one') : null),
      h('details',{class:'card soft'}, h('summary',null, h('b',null,'Putting it online, in plain words')),
        h('p',{class:'small'}, h('b',null,'A domain '), 'is your address on the web, like yourstore.com. You rent it by the year (usually about $10 to $20 for a .com) from a company called a registrar. You don\'t need one to start: free hosting gives you an address of its own.'),
        h('p',{class:'small'}, h('b',null,'Hosting '), 'is where the page lives. The simplest free way: open Netlify Drop and drag the file you downloaded onto it. It gives you a link right away; you can add your own domain later.'),
        h('p',{class:'small'}, h('b',null,'Your Google listing '), '(Google Business Profile) is free and is where most people find your hours. Put this page\'s link on it.'),
        h('p',{class:'small'}, h('b',null,'Want to sell online later? '), 'Shopify or Square Online make a store site that sells. Come back here and pick it under Setup.'),
        h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'https://app.netlify.com/drop',target:'_blank',rel:'noopener'},'Open Netlify Drop'),
          h('a',{class:'btn ghost sm',href:'https://business.google.com/',target:'_blank',rel:'noopener'},'Your Google listing'))));
  }

  function rightCard(){
    let hrs = ''; try { const w = A.facts && A.facts.get('hours.week'); if (w) hrs = A.facts.hoursText(w); } catch(e){}
    const items = [
      ['🕘 Hours match the door and Google', hrs ? 'Your hours in the app: ' + hrs + '. Check the site says the same.' : 'Wrong hours are the most common website complaint.'],
      ['📣 Holidays and closings are at the top', 'Add a line above a week before; it takes itself down.'],
      ['📞 Phone, address and map work', 'Tap them on your phone once a season.'],
      ['📷 A photo from this season', 'An old photo reads as "maybe closed".']];
    return h('details',{class:'card soft'}, h('summary',null, h('b',null,'Keep it right: four things that go stale')),
      h('div',{class:'list'}, items.map(([t, w]) => h('div',{class:'item'}, h('div',null, h('b',null,t), hint(w))))),
      h('p',{class:'small'}, h('a',{href:'#/socialhub'},'Social media, the other half of getting the word out ›')));
  }

  function setupCard(){
    const c = web();
    const box = h('details',{class:'card',id:'websetup'}, h('summary',null, h('b',null,'⚙️ Setup (owner)')));
    const kind = h('select',{'aria-label':'Built with'}, Object.entries(KINDS).map(([k, v]) => h('option',{value:k,selected:(c.kind || 'none') === k}, v.t)));
    const url = h('input',{type:'url',maxlength:'200',value:c.url,placeholder:'https://www.yourstore.com','aria-label':'Website address'});
    const repo = h('input',{type:'text',maxlength:'200',value:c.repo,placeholder:'owner/repository','aria-label':'Repository'});
    const br = h('input',{type:'text',maxlength:'100',value:c.branch || 'main','aria-label':'Branch',style:'max-width:9rem'});
    // fixp14 (p31): picking "Shopify online store" showed only the GitHub boxes. The GitHub boxes show for GitHub sites
    // only, and a Shopify site gets one line on online orders, pickup and delivery.
    const gh = [h('label',{class:'f'},'GitHub repository (sites built from their own files)', repo), h('label',{class:'f'},'Branch', br)];
    const kindSay = h('p',{class:'small webkindsay'});
    const showKind = () => { const k = kind.value; gh.forEach(x => { x.style.display = k === 'github' ? '' : 'none'; });
      kindSay.replaceChildren(...(k === 'shopify' ? ['Online orders, pickup in store and local delivery are set up in Shopify. ', h('a',{href:'#/guide/online'},'What this app sees of them ›')] : [])); kindSay.style.display = k === 'shopify' ? '' : 'none'; };
    kind.addEventListener('change', showKind); showKind();
    const f = h('form',{class:'grid'}, h('label',{class:'f'},'Built with', kind), kindSay, h('label',{class:'f'},'Address', url), ...gh,
      h('button',{class:'btn sm',type:'submit'},'Save'));
    f.addEventListener('submit', e => { e.preventDefault(); const u = url.value.trim();
      if (u && !okUrl(u)) return toast('The address should start with https://');
      if (repo.value.trim() && !okRepo(repo.value.trim())) return toast('The repository looks like owner/name');
      if (kind.value !== 'none' && !u) return toast('Add the website\'s address');
      Object.assign(c, {kind:kind.value, url:kind.value === 'none' ? '' : u, repo:repo.value.trim(), branch:br.value.trim() || 'main', draft:null}); A.save(); look = null; toast('Saved'); A.route(); });
    box.append(f);
    if (live()){
      const tok = h('input',{type:'password',autocomplete:'off',maxlength:'400','aria-label':'GitHub token'});
      box.append(h('h3',null,'One-tap publishing'),
        hint('On GitHub: Settings › Developer settings › Fine-grained tokens › Generate. Pick only this repository, and give it Contents: Read and write. Paste it here once; it is kept in your database and no phone ever gets it.'),
        setup && setup.repo ? h('p',{class:'small'}, '✅ On for ' + setup.repo + ' since ' + A.fmtDate(setup.saved_at) + '.') : '',
        h('div',{class:'row'}, tok, h('button',{class:'btn sm',type:'button',onclick:async () => { if (!okRepo(c.repo)) return toast('Save the repository first');
          const r = await A.sb.rpc('site_settings_save', {p_site:site(), p_repo:c.repo, p_branch:c.branch || 'main', p_token:tok.value.trim() || null});
          toast(r.error ? (/does not exist/.test(r.error.message) ? 'Run supabase/social-hub.sql first' : r.error.message) : 'Saved'); if (!r.error){ look = null; A.route(); } }}, setup && setup.repo ? 'Save' : 'Turn it on')),
        h('p',{class:'small'}, h('a',{href:'#/socialhub'},'Who may change the website: Social media › Owner controls ›')));
    }
    return box;
  }

  function view(v){
    const a = may();
    const w0 = web(), none = !w0.url || w0.kind === 'none';
    v.append(head('Grow · ' + A.site().name, 'Website', none && !A.demo ? 'Your store on the web: start with one simple page, or connect the site you have.' : 'Is it up, what the home page shows, and the line at the top. Your social media is one tap away.'));
    if (!a.see && !a.site){ v.append(h('div',{class:'card'}, h('p',null, a.why || 'The owner picks who looks after the website.'))); return; }
    const c0 = web(); if (A.demo && !c0.kind && !c0.url) Object.assign(c0, {kind:'github', url:'https://www.example.com', repo:'samplebookshop/website', branch:'main'});
    v.append(h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/socialhub'},'📣 Social media'), h('a',{class:'btn ghost sm',href:'#/guide/online'},'🛒 Online orders and pickup')));
    const c = web();
    if (c.url && lookFor !== c.url && !looking) check().then(() => { if (v.isConnected) A.route(); });
    if (!c.url || c.kind === 'none') v.append(noSiteCard());
    if (c.url && c.kind !== 'none') v.append(statusCard(), homeCard());
    v.append(rightCard());
    if (a.controls) v.append(setupCard());
  }

  const SAMPLE = {updated:'2026-12-20', sections:[{id:'bookjar',t:'Book jar'},{id:'visit',t:'Visit the shop'},{id:'shelves',t:'On the shelves'},{id:'stay',t:'Stay upstairs'},{id:'shop',t:'Shop online'},{id:'explore',t:'Explore the town'}],
    order:['bookjar','visit','shelves','stay','shop','explore'], hidden:[], notice:{text:'', link:'', until:''}};

  A.register({id:'social', name:'Social posts', views:{website:{t:'Website', ic:'🌐', render:view, area:'grow', group:'Get the word out'}}});
  A.website = {status:() => look, check, web};
  if (A.addScreenTips) A.addScreenTips({website:'Is it up, the home page order, a line at the top for holidays, then Publish.'});
})();
