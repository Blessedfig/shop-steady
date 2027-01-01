// Social posts: anyone on the team drafts a post (a photo from the phone or tablet camera and a few lines), the owner
// (or a store manager, if the owner allows it) says OK, and then it goes out on Facebook, Instagram and Pinterest.
//   #/post    everyone: make a post (from a quest, or on its own), see mine, fix one that came back with a note.
//   #/social  managers and the owner: Waiting for OK, Ready to go out, Posted, Accounts, Settings.
// Going out, three ways, best first:
//   1. Post now: the store's own accounts, connected once (Facebook Page, Instagram business account, Pinterest
//      board), through each network's official API. Server side: supabase/social.sql + functions/social-post.
//      Owner only; tokens stay in the database and are never sent to a phone.
//   2. Share: the phone's share sheet hands the photo and caption to the Instagram, Facebook or Pinterest app.
//   3. Save the photo and copy the caption, then post by hand. Then "Mark as posted" (with the link if you like).
// Nothing goes public without that OK: staff can't post, and "Post now" is only on the owner's screen.
// Data: S().social (shared area 'social'): {posts:[post], settings:{[site]:{nets, tags, signoff, link, checks, approve}}}
//   post {id, site, by, at, kind, item, caption, photo, nets[], status:'waiting'|'changes'|'approved'|'posted'|'declined',
//         note, qid, calId, okBy, okAt, posted:{net:{url, at}}, postedAt}
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, isoDay, addDays, uid} = A;
  const S = () => A.state();
  const MGR = ['manager','owner'];
  const isOwner = () => S().tier === 'owner';
  const live = () => !A.demo && A.sb;
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('social')) t.modules.push('social'); });

  const NETS = {facebook:['Facebook','📘'], instagram:['Instagram','📸'], pinterest:['Pinterest','📌']};
  const KINDS = {arrival:'Something new on the shelf', pick:'Staff pick', event:'An event coming up', display:'A display or the shop', behind:'Behind the scenes', sale:'A sale or deal', other:'Something else'};
  // the same kinds of post in the kind's own words: nobody cleans a shelf full of new arrivals (k08), a café's news is the menu
  const kinds = () => A.noCounter() ? {display:'A job we finished', pick:'A tip from the crew', event:KINDS.event, behind:KINDS.behind, sale:KINDS.sale, other:KINDS.other}
    : A.suits({only:['cafe']}) ? Object.assign({}, KINDS, {arrival:'Something new on the menu', display:'The food, the drinks or the shop'}) : KINDS;
  const AWAY_STARTS = {display:() => 'Another job done this week. ', pick:i => 'A tip from '+first(A.me())+': '+(i || ''), behind:() => 'How we work: '};
  const STARTS = { // "Start me off": a first line to edit, never posted as is without a person reading it
    arrival:i => 'Just in: '+(i || 'something new')+'. ',
    pick:i => 'Staff pick from '+first(A.me())+': '+(i || '')+'. ',
    event:i => { const [what, when] = String(i || '').split(' · '); return (what || 'Something fun')+' is coming up at '+A.site().name+(when ? ': '+when : '')+'. '; },
    display:() => 'New on the shop floor this week. ',
    behind:() => 'A peek behind the counter: ',
    sale:i => 'This week only: '+(i || '')+'. ',
    other:() => ''};
  const CHECKS = ['No customer\'s face unless they said OK', 'No children\'s faces', 'Prices and names are right', 'Nothing private in the photo (screens, receipts, the back room)'];
  const first = s => String(s || '').split(/[ @(]/)[0];

  function X(){ const s = S(); s.social = s.social || {}; const x = s.social; x.posts = x.posts || []; x.settings = x.settings || {}; return x; }
  const site = () => S().site;
  // The feed screen (socialhub.js) may have made these settings first, without the photo checks: they are filled in here,
  // so the privacy boxes under a post never go missing. An owner who clears the list keeps it empty.
  const st = () => { const x = X(), s = x.settings[site()] || (x.settings[site()] = {nets:{facebook:true, instagram:true, pinterest:false}, tags:'', signoff:'', link:'', approve:'owner'});
    if (!Array.isArray(s.checks)) s.checks = CHECKS.slice(); return s; };
  const posts = () => X().posts.filter(p => p.site === site());
  const byId = id => X().posts.find(p => p.id === id);
  const canOk = () => isOwner() || (S().tier === 'manager' && st().approve === 'manager');
  const onNets = () => Object.keys(NETS).filter(n => st().nets[n]);
  const full = p => [p.caption.trim(), st().signoff, st().tags].map(s => String(s || '').trim()).filter(Boolean).join('\n\n');

  // ---------- mistake checker (Christian, Dec 6 2026: "people making social and algorithm issues constantly") ----------
  // Warns, never blocks: each flag says why in one line and how to fix it. Rules from the Dec 6 research (lesson
  // socialmistakes, social-learn-data.js; evidence records metabait, metalinkcap, metaorig2026, mosseri2025).
  const LINK_RE = /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|org|net|shop|store|co|us|io|link|ly)(\/\S*)?\b/i;
  const BAIT_RE = /\b(like\s*(and|&|\+)\s*share|share\s+(this\s+)?to\s+win|share\s+if|like\s+if|tag\s+(a|your|\d+|two|three|some)\s*(friends?|one|someone|people)?|tag\s+someone|comment\s+(yes|below|["'][^"']{1,12}["'])\s*(to|if)?|react\s+with|vote\s+with\s+(a\s+)?(like|heart|reaction))\b/i;
  const NEXT_RE = /\b(hold|message|dm|call|stop\s+(in|by)|come\s+(in|by|see)|visit|pick\s*(it\s+)?up|on\s+the\s+(front\s+)?(table|shelf|shelves|counter)|in\s+(the\s+)?store|open\s+(today|till|until|at)|ask\s+(us|at)|reserve|save\s+(one|a\s+copy)|join\s+us|see\s+you)\b/i;
  function check(text, photo){
    const t = String(text || ''), out = [];
    if (LINK_RE.test(t)) out.push(['link', 'There is a web link in the post.', 'Facebook shows link posts the least, and many Pages get only about 2 free link posts a month. Say "message us to hold one" instead, or add the link as the first comment after it posts.']);
    if (BAIT_RE.test(t)) out.push(['bait', 'It asks people to like, share, tag or comment to win.', 'Facebook pushes these posts down. Ask a real question instead ("Which one should we stock next?"), or run the giveaway in the store.']);
    if (!photo) out.push(['photo', 'No photo yet.', 'Your own photo or short clip from the store is what Facebook and Instagram favor, and Instagram needs one.']);
    const tags = (t.match(/#[\w\u00C0-\u024F]+/g) || []).length;
    if (tags > 5) out.push(['tags', tags+' hashtags.', 'Instagram allows 5 at most, and hashtags don\'t raise Facebook reach. Keep 0 to 3 local or topic tags.']);
    const letters = t.replace(/[^A-Za-z]/g, ''), caps = letters.replace(/[^A-Z]/g, '').length;
    if ((letters.length > 20 && caps / letters.length > 0.6) || /!{3,}|you won'?t believe/i.test(t)) out.push(['shout', 'It reads like clickbait (all capitals, "!!!" or "you won\'t believe").', 'Facebook pushes clickbait down. Say it plainly; the photo does the shouting.']);
    if (t.trim().length > 15 && !NEXT_RE.test(t)) out.push(['next', 'No next step.', 'End with one thing to do: "message us to hold one", "on the front table now", or the store phone number.']);
    return out;
  }
  function checkBox(list){
    if (!list.length) return h('p',{class:'small postcheck ok'}, '✓ No common mistakes found.');
    return h('div',{class:'postcheck', role:'status'}, h('p',{class:'small'}, h('b',null,'Before it goes out'), ' · tips, not rules: you can still send it. ', h('a',{href:'#/lesson/socialmistakes'},'Why?')),
      h('ul',{class:'small'}, list.map(([k, w, fix]) => h('li',{'data-check':k}, h('b',null,w), ' ', fix))));
  }
  A.socialCheck = check;

  // ---------- make a post ----------
  function prm(){ const out = {}; String(A.param() || '').split('&').forEach(kv => { const [k, v] = kv.split('='); if (k) out[k] = decodeURIComponent(v || ''); }); return out; }
  function composer(v){
    const who = A.me(); // taken now: on the store tablet a PIN tap only lasts two minutes, and writing a post takes longer
    const p0 = prm(), editing = p0.edit ? byId(p0.edit) : null, q = A.quests && A.quests.byId(p0.q || (editing && editing.qid));
    const cal = p0.cal && window.SSCalendar ? window.SSCalendar.items(addDays(isoDay(new Date()), -1), addDays(isoDay(new Date()), 60)).find(x => x.id === p0.cal) : null;
    v.append(head('Get the word out · '+A.site().name, editing ? 'Fix the post' : 'Make a post', q ? 'Quest: '+q.t+' ('+A.quests.reward(q)+')' : 'A photo and a few lines. '+(isOwner() ? 'You' : 'The owner')+' will look it over before it goes out.'));
    if (editing && editing.note) v.append(h('div',{class:'card'}, h('p',null, h('b',null,'Note from '+(editing.okBy || 'the owner')+': '), editing.note)));
    let photo = editing ? editing.photo : null;
    const prev = h('div',{class:'postphoto'}, photo ? h('img',{src:photo,alt:'Photo for the post'}) : h('p',{class:'muted small'},'No photo yet.'));
    const inv = ((S().inv || {})[site()] || []);
    const dl = h('datalist',{id:'postitems'}, inv.slice(0, 600).map(i => h('option',{value:i.t + (i.a ? ' by '+i.a : '')})));
    const f = h('form',{class:'card grid'},
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:async()=>{ if (!A.scanner) return toast('The camera isn\'t available here');
        const d = await A.scanner.photo({max:1080, quality:0.72}); if (d){ photo = d; prev.replaceChildren(h('img',{src:d,alt:'Photo for the post'})); recheck(); } }},'📷 Take or pick a photo')),
      prev,
      h('label',{class:'f'},'What is it?', h('select',{name:'kind'}, Object.entries(kinds()).map(([k,t]) => h('option',{value:k, selected:(editing ? editing.kind : cal ? 'event' : q && /pick/i.test(q.t) ? 'pick' : q && /behind/i.test(q.t) ? 'behind' : 'arrival') === k}, t)))),
      h('label',{class:'f'},A.words().isBook ? 'The book, item or event (optional)' : A.noCounter() ? 'The job or event (optional)' : 'The item or event (optional)', h('input',{type:'text',name:'item',list:'postitems',maxlength:'140',value:editing ? editing.item || '' : cal ? cal.t+' · '+window.SSCalendar.when(cal.date)+(cal.time ? ' at '+window.SSCalendar.fmtTime(cal.time) : '') : ''})), dl,
      h('label',{class:'f'},'What you want to say', h('textarea',{name:'caption',rows:'5',maxlength:'1800',required:true,placeholder:'Two or three lines in your own words. Why would someone love it?'}, editing ? editing.caption : '')),
      h('button',{class:'linkbtn',type:'button',onclick:()=>{ const d = new FormData(f), ta = f.elements.caption; if (ta.value.trim() && !confirm('Replace what you wrote with a starting line?')) return;
        ta.value = ((A.noCounter() && AWAY_STARTS[d.get('kind')]) || STARTS[d.get('kind')] || STARTS.other)(String(d.get('item') || '').trim()); ta.focus(); }},'Start me off'),
      h('div',{class:'postcheckwrap'}),
      h('fieldset',{class:'f'}, h('legend',null,'Where it should go'), onNets().map(n => h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'net_'+n,checked:editing ? editing.nets.includes(n) : true}), NETS[n][1]+' '+NETS[n][0]))),
      st().checks.length ? h('fieldset',{class:'f'}, h('legend',null,'Before you send it'), st().checks.map((c, i) => h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'chk_'+i,required:true}), c))) : null,
      h('p',{class:'small muted'},'Added at the end when it posts: '+([st().signoff, st().tags].filter(Boolean).join(' · ') || 'nothing yet (the owner can add hashtags under Settings).')),
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'}, isOwner() ? 'Save, ready to go out' : 'Send for OK'), h('a',{class:'btn ghost',href:'#/'+(A.viewOn('quests') && !isOwner() ? 'quests' : 'social')},'Cancel')));
    const recheck = () => { const w = f.querySelector('.postcheckwrap'); if (w) w.replaceChildren(checkBox(check(f.elements.caption.value+'\n'+[st().signoff, st().tags].join('\n'), photo))); };
    f.elements.caption.addEventListener('input', recheck); f.addEventListener('click', () => setTimeout(recheck, 0)); f.addEventListener('change', recheck); recheck();
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      const nets = onNets().filter(n => d.get('net_'+n));
      if (!photo){ const need = nets.filter(n => n === 'instagram' || n === 'pinterest');
        if (need.length) return toast(need.map(n => NETS[n][0]).join(' and ') + (need.length > 1 ? ' need' : ' needs') + ' a photo. Add one, or untick ' + (need.length > 1 ? 'them' : 'it') + '.');
        if (!confirm('Send it without a photo? Posts with a photo do much better.')) return; }
      if (!nets.length) return toast('Pick at least one place for it to go');
      const rec = {kind:d.get('kind'), item:String(d.get('item') || '').trim(), caption:String(d.get('caption')).trim(), photo, nets};
      const skip = !isOwner() && A.socialHub && A.socialHub.mayPostNoOk(); // the owner said this person's posts skip the OK (Social media › Owner controls)
      let p = editing;
      if (p){ Object.assign(p, rec, {status:isOwner() || skip ? 'approved' : 'waiting', note:'', at:new Date().toISOString()}); }
      else { p = {id:uid(), site:site(), by:who, at:new Date().toISOString(), status:isOwner() || skip ? 'approved' : 'waiting', qid:q ? q.id : null, calId:cal ? cal.id : null, ...rec}; X().posts.push(p); }
      if (isOwner() || skip){ p.okBy = isOwner() ? A.me() : A.me()+' (no OK needed)'; p.okAt = new Date().toISOString(); }
      if (q && !A.quests.recFor(p.id)) A.quests.submit(q.id, {postId:p.id, calId:p.calId, note:p.item || kinds()[p.kind] || KINDS[p.kind], by:p.by});
      const rq = A.quests && A.quests.recFor(p.id); if (rq && isOwner()) A.quests.check(rq, true);
      A.timing && A.timing.unit(1); A.save(); toast(isOwner() || skip ? 'Ready to go out' : 'Sent for OK. You\'ll see it under Quests.');
      A.go(isOwner() ? 'social' : skip && A.viewOn('socialhub') ? 'socialhub' : (A.viewOn('quests') ? 'quests' : 'post'));
    });
    v.append(f);
    if (A.edgyWatch) A.edgyWatch(f.elements.caption); // staysafe.js: a warning (never a block) on political or edgy wording
    const mine = posts().filter(p => p.by === who && p.id !== (editing && editing.id)).sort((a,b) => b.at.localeCompare(a.at)).slice(0, 6);
    if (!editing && mine.length) v.append(h('div',{class:'card'}, h('h2',null,'Your posts'), h('div',{class:'list'}, mine.map(p => postLine(p, {mine:true})))));
  }

  // ---------- one post ----------
  const CH = {waiting:['Waiting for OK','amber'], changes:['Sent back with a note','amber'], approved:['Ready to go out','sky'], posted:['Posted','calm'], declined:['Not this one','grey']};
  function postLine(p, o){
    o = o || {};
    const [t, c] = CH[p.status] || ['', 'grey'];
    return h('div',{class:'item post'},
      p.photo ? h('img',{src:p.photo,alt:p.item || 'Post photo',class:'postthumb'}) : null,
      h('div',null, h('b',null, p.item || kinds()[p.kind] || KINDS[p.kind] || 'Post'), h('span',{class:'small muted'}, (o.mine ? '' : p.by+' · ')+A.fmtDate(p.at)+' · '+p.nets.map(n => NETS[n] ? NETS[n][0] : n).join(', ')),
        h('p',{class:'small postcap'}, p.caption),
        p.boost && !o.mine ? h('p',{class:'small muted'}, '📣 Ad idea: $'+p.boost.usd+' over '+p.boost.days+' days, shown to people near the store.'+(p.boost.need ? ' It needs '+p.boost.need+' extra sale'+(p.boost.need > 1 ? 's' : '')+' to pay for itself.' : '')+' Only you can start it: once the post is up, tap Boost on it in Facebook. You see the cost there before you pay.') : null,
        h('div',{class:'row'}, h('span',{class:'chip '+c}, t), p.status === 'changes' && o.mine ? h('a',{class:'btn sm',href:'#/post/edit='+p.id},'Fix it') : null,
          ...Object.entries(p.posted || {}).filter(([, r]) => r.url).map(([n, r]) => h('a',{class:'chip calm',href:r.url,target:'_blank',rel:'noopener'}, 'See it on '+(NETS[n] ? NETS[n][0] : n)))),
        p.note && p.status !== 'posted' ? h('span',{class:'small'}, 'Note: '+p.note) : null));
  }
  function reviewCard(p){
    const cap = h('textarea',{rows:'4',maxlength:'1800','aria-label':'Caption'}, p.caption), note = h('input',{type:'text',maxlength:'200',placeholder:'Note for '+first(p.by)+' (what to change, or a thank-you)','aria-label':'Note'});
    const q = p.qid && A.quests ? A.quests.byId(p.qid) : null;
    if (A.edgyWatch) setTimeout(() => A.edgyWatch(cap), 0);
    return h('div',{class:'card'}, postLine(p),
      q ? h('p',{class:'small muted'},'Quest: '+q.t+' · '+A.quests.reward(q)+(q.bonus ? '. Your OK counts the quest; you add the bonus to pay under Quests.' : '')) : null,
      checkBox(check(full(p), p.photo)),
      h('label',{class:'f'},'Caption (you can fix it here)', cap), note,
      h('div',{class:'row'},
        h('button',{class:'btn sm',type:'button',onclick:()=>{ p.caption = cap.value.trim(); p.status = 'approved'; p.okBy = A.me(); p.okAt = new Date().toISOString(); p.note = note.value.trim();
          const r = A.quests && A.quests.recFor(p.id); if (r) A.quests.check(r, true, p.note); A.save(); toast('OK. It\'s ready to go out.'); A.route(); }},'OK it'),
        h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ if (!note.value.trim()) return toast('Write a note so '+first(p.by)+' knows what to change'); p.caption = cap.value.trim(); p.status = 'changes'; p.note = note.value.trim(); p.okBy = A.me(); A.save(); toast('Sent back with your note'); A.route(); }},'Send back with a note'),
        h('button',{class:'linkbtn',type:'button',onclick:()=>{ p.status = 'declined'; p.note = note.value.trim(); p.okBy = A.me(); const r = A.quests && A.quests.recFor(p.id); if (r) A.quests.check(r, false, p.note); A.save(); A.route(); }},'Not this one')));
  }

  // ---------- going out ----------
  const blobOf = data => { const [m, b] = data.split(','), bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], {type:(m.match(/:(.*?);/) || [])[1] || 'image/jpeg'}); };
  const fileName = p => (p.item || kinds()[p.kind] || KINDS[p.kind] || 'post').replace(/[^\w]+/g, '-').toLowerCase().slice(0, 40)+'.jpg';
  async function share(p){
    const text = full(p);
    try {
      if (p.photo && navigator.canShare){ const file = new File([blobOf(p.photo)], fileName(p), {type:'image/jpeg'});
        if (navigator.canShare({files:[file]})){ await navigator.share({files:[file], text}); A.copy(text); return true; } }
      if (navigator.share){ await navigator.share({text}); return true; }
    } catch(e){ if (e && e.name === 'AbortError') return false; }
    toast('This device can\'t share straight to apps. '+(p.photo ? 'Save the photo and copy the caption instead.' : 'Copy the caption instead.')); return false;
  }
  function savePhoto(p){ if (!p.photo) return toast('No photo on this one'); const a = h('a',{href:p.photo, download:fileName(p)}); document.body.append(a); a.click(); a.remove(); }
  function markPosted(p, net, url){ p.posted = p.posted || {}; p.posted[net || 'other'] = {url:url || '', at:new Date().toISOString()};
    if (p.nets.every(n => p.posted[n]) || !net){ p.status = 'posted'; p.postedAt = new Date().toISOString(); } }
  let accounts = null; // [{network, account_name, connected_at}] from the database (owner and managers)
  async function loadAccounts(){ if (!live()) return accounts = []; const r = await A.sb.rpc('social_accounts_list', {p_site:site()}); accounts = r.error ? [] : (r.data || []); return accounts; }
  async function postNow(p, nets, btn){
    btn.disabled = true; btn.textContent = 'Posting…';
    const r = await A.sb.functions.invoke('social-post', {body:{site:site(), post_id:p.id, nets, caption:full(p), title:(p.item || kinds()[p.kind] || KINDS[p.kind] || '').slice(0, 100), link:st().link || '', image:p.photo}});
    btn.disabled = false; btn.textContent = 'Post now';
    if (r.error) return A.fnToast('social-post', r.error);
    const res = (r.data && r.data.results) || {}, bad = [];
    Object.entries(res).forEach(([n, x]) => { if (x.ok) markPosted(p, n, x.url); else bad.push((NETS[n] ? NETS[n][0] : n)+': '+(x.error || 'failed')); });
    A.save(); toast(bad.length ? 'Some didn\'t post. '+bad.join(' · ') : 'Posted'); A.route();
  }
  function readyCard(p){
    const conn = (accounts || []).map(a => a.network), can = p.nets.filter(n => conn.includes(n) && !(p.posted || {})[n]);
    const link = h('input',{type:'url',placeholder:'Link to the post (optional)','aria-label':'Link to the post'});
    return h('div',{class:'card'}, postLine(p),
      h('details',null, h('summary',null,'The full caption'), h('pre',{class:'small postcap'}, full(p))),
      h('div',{class:'row'},
        isOwner() && live() && can.length ? h('button',{class:'btn sm',type:'button',onclick:e=>{ if (confirm('Post this now to '+can.map(n => NETS[n][0]).join(' and ')+'? It will be public.')) postNow(p, can, e.target); }},'Post now') : null,
        h('button',{class:'btn '+(isOwner() && live() && can.length ? 'ghost ' : '')+'sm',type:'button',onclick:()=>share(p)},'Share to an app'),
        p.photo ? h('button',{class:'btn ghost sm',type:'button',onclick:()=>savePhoto(p)},'Save the photo') : null,
        h('button',{class:'btn ghost sm',type:'button',onclick:e=>A.copy(full(p), e.target)},'Copy the caption')),
      // a typo spotted at the last look: fix it or drop it before it goes out (zv268)
      h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/post/edit='+p.id},'Edit'),
        h('button',{class:'linkbtn',type:'button',onclick:()=>{ if (!confirm('Delete this post? It has not gone out yet.')) return;
          X().posts = X().posts.filter(y => y.id !== p.id); A.save(); toast('Post deleted'); A.route(); }},'Delete')),
      isOwner() && live() && !can.length && p.nets.length ? h('p',{class:'small muted'},'Connect your accounts under Accounts to post with one tap.') : null,
      h('div',{class:'row'}, link, h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ markPosted(p, null, link.value.trim()); A.save(); toast('Marked as posted'); A.route(); }},'Mark as posted')));
  }

  // ---------- accounts (owner) ----------
  const HOW = {
    facebook:{id:'Facebook Page ID', idHelp:'Your Page › About › Page transparency, or Meta Business Suite › Settings.', token:'Page access token',
      help:'In Meta for Developers, make an app (type Business), add your Page, and create a long-lived Page access token with pages_manage_posts and pages_read_engagement. Paste it here once.'},
    instagram:{id:'Instagram business account ID', idHelp:'Your Instagram must be a business or creator account linked to the Facebook Page. Graph API Explorer: me/accounts?fields=instagram_business_account.', token:'Access token (the same long-lived Page token works)',
      help:'The token needs instagram_basic and instagram_content_publish. Instagram needs a photo on every post.'},
    pinterest:{id:'Board ID', idHelp:'From the Pinterest API: GET /v5/boards lists your boards with their IDs.', token:'Pinterest access token',
      help:'In developers.pinterest.com, make an app on your business account and get an access token with boards:read and pins:write.'}
  };
  // Paused for now (Dec 4 review): one-tap posting needs each network's developer app review, so it waits behind "Advanced".
  // Draft, owner OK, then Share or Copy is the everyday way.
  function accountsTab(outer){
    const body = h('div',{class:'grid'});
    outer.append(h('p',{class:'muted'},'The everyday way: the owner says OK, then "Share to an app" or "Copy the caption" on the Ready list. No setup needed.'),
      h('details',{class:'card'}, h('summary',null,'For whoever set up the app: one-tap posting (a one-time technical setup)'), body));
    if (!isOwner()){ body.append(A.needLevel('owner','Connecting the store\'s accounts'), h('p',{class:'small muted'},'Until then, use Share or Save the photo.')); return; }
    if (!live()){ body.append(h('div',{class:'card'}, h('p',null,'Connecting accounts works in the live app. In the meantime, "Share to an app" posts from a phone in two taps.'))); return; }
    const box = h('div',{class:'grid'}, h('p',{class:'muted'},'Loading…')); body.append(box);
    loadAccounts().then(list => {
      box.replaceChildren(h('p',{class:'small muted'},'Each network\'s own official API, set up once. The token is kept in your database and only the posting service can read it; no phone ever gets it. You can take it out any time.'));
      onNets().concat(Object.keys(NETS).filter(n => !st().nets[n])).forEach(n => {
        const a = list.find(x => x.network === n), H = HOW[n];
        const f = h('form',{class:'card grid'}, h('h2',null, NETS[n][1]+' '+NETS[n][0]+(a ? ' · connected' : '')),
          a ? h('p',{class:'small'}, 'Posting as '+(a.account_name || a.account_id)+' since '+A.fmtDate(a.connected_at)+'.') : h('p',{class:'small muted'}, H.help),
          h('label',{class:'f'}, H.id, h('input',{type:'text',name:'acct',required:true,maxlength:'64',value:a ? a.account_id || '' : '',pattern:'[0-9A-Za-z_\\-]+'}), h('span',{class:'small muted'}, H.idHelp)),
          h('label',{class:'f'},'Name to show here', h('input',{type:'text',name:'name',maxlength:'80',value:a ? a.account_name || '' : '',placeholder:A.site().name})),
          h('label',{class:'f'}, H.token+(a ? ' (leave empty to keep the one you saved)' : ''), h('input',{type:'password',name:'token',autocomplete:'off',required:!a,maxlength:'1000'})),
          A.guide ? A.guide(n) : null,
          h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'}, a ? 'Save' : 'Connect'),
            a ? h('button',{class:'linkbtn',type:'button',onclick:async()=>{ if (!confirm('Disconnect '+NETS[n][0]+'? The saved token is deleted.')) return;
              const r = await A.sb.rpc('social_account_remove', {p_site:site(), p_network:n}); toast(r.error ? r.error.message : 'Disconnected'); A.route(); }},'Disconnect') : null));
        f.addEventListener('submit', async e => { e.preventDefault(); const d = new FormData(f);
          const r = await A.sb.rpc('social_account_save', {p_site:site(), p_network:n, p_account_id:String(d.get('acct')).trim(), p_name:String(d.get('name') || '').trim(), p_token:String(d.get('token') || '').trim() || null});
          toast(r.error ? (/does not exist/.test(r.error.message) ? 'Run supabase/social.sql first' : r.error.message) : 'Saved'); if (!r.error) A.route(); });
        box.append(f);
      });
    });
  }

  // ---------- settings ----------
  function settingsTab(body){
    const s = st(), own = isOwner();
    const f = h('form',{class:'card grid'}, h('h2',null,'Where this store posts'),
      own ? null : A.needLevel('owner','Changing networks, photo checks and who says OK',{inline:true}),
      Object.entries(NETS).map(([n, [t, ic]]) => h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'net_'+n,checked:!!s.nets[n],disabled:!own}), ic+' '+t)),
      h('h2',null,'Added to every post'),
      h('label',{class:'f'},'Sign-off (optional)', h('input',{type:'text',name:'signoff',maxlength:'200',value:s.signoff || '',placeholder:A.site().name+' · open till 6 today'})),
      h('label',{class:'f'},'Hashtags (optional)', h('input',{type:'text',name:'tags',maxlength:'300',value:s.tags || '',placeholder:'#shoplocal #bookstore'})),
      h('label',{class:'f'},'Link for Pinterest pins (your website)', h('input',{type:'url',name:'link',maxlength:'300',value:s.link || '',placeholder:'https://'})),
      h('h2',null,'Photo checks'),
      h('label',{class:'f'},'What the team ticks before sending (one per line)', h('textarea',{name:'checks',rows:'4',disabled:!own}, s.checks.join('\n'))),
      h('h2',null,'Who says OK'),
      h('label',{class:'f'},'Before a post goes out', h('select',{name:'approve',disabled:!own}, h('option',{value:'owner',selected:s.approve !== 'manager'},'Only me (the owner)'), h('option',{value:'manager',selected:s.approve === 'manager'},'Me or a store manager'))),
      h('p',{class:'small'}, h('a',{href:'#/socialhub'},'Who runs social media, and what each person may do: Social media › Owner controls ›')),
      h('button',{class:'btn',type:'submit'},'Save'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      if (own){ Object.keys(NETS).forEach(n => { s.nets[n] = !!d.get('net_'+n); }); s.checks = String(d.get('checks') || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8); s.approve = d.get('approve'); }
      s.signoff = String(d.get('signoff') || '').trim(); s.tags = String(d.get('tags') || '').trim(); s.link = String(d.get('link') || '').trim();
      A.save(); toast('Saved'); });
    body.append(f);
  }

  // ---------- the managers' screen ----------
  let tab = 'waiting';
  function view(v){
    v.append(head('Grow · '+A.site().name, 'Social posts', 'The team makes posts, '+(st().approve === 'manager' ? 'you or a manager' : 'the owner')+' says OK, then they go out.'));
    const w = posts().filter(p => p.status === 'waiting'), r = posts().filter(p => p.status === 'approved');
    const tabs = [['waiting','Waiting for OK ('+w.length+')'],['ready','Ready to go out ('+r.length+')'],['posted','Posted'],['accounts','Accounts'],['settings','Settings']];
    v.append(h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/post'},'📷 Make a post'), A.viewOn('quests') ? h('a',{class:'btn ghost sm',href:'#/quests'},'⭐ Quests') : null));
    v.append(h('div',{class:'tabs',role:'tablist'}, tabs.map(([k,t]) => h('button',{type:'button',role:'tab','aria-selected':String(tab === k),onclick:()=>{ tab = k; A.route(); }}, t))));
    const body = h('div',{class:'grid'}); v.append(body);
    if (tab === 'waiting'){
      if (!canOk()) body.append(h('p',{class:'small muted'},'The owner says OK to posts at this store. You can still look them over.'));
      body.append(...(w.length ? w.map(p => canOk() ? reviewCard(p) : h('div',{class:'card'}, postLine(p))) : [h('p',{class:'muted'},'Nothing waiting. When someone sends a post, it shows here.')]));
      const back = posts().filter(p => p.status === 'changes');
      if (back.length) body.append(h('div',{class:'card'}, h('h2',null,'Sent back for a fix'), h('div',{class:'list'}, back.map(p => postLine(p)))));
    } else if (tab === 'ready'){
      const draw = () => { body.replaceChildren(...(r.length ? r.map(readyCard) : [h('p',{class:'muted'},'Nothing ready. Posts you OK show up here.')])); };
      draw(); if (accounts == null && isOwner() && live()) loadAccounts().then(() => { if (tab === 'ready' && body.isConnected) draw(); });
    } else if (tab === 'posted'){
      const list = posts().filter(p => p.status === 'posted' || p.status === 'declined').sort((a,b) => (b.postedAt || b.at).localeCompare(a.postedAt || a.at)).slice(0, 40);
      body.append(h('div',{class:'card'}, list.length ? h('div',{class:'list'}, list.map(p => postLine(p))) : h('p',{class:'muted'},'Nothing posted yet.')));
      // tidy: photos on posts that went out more than three weeks ago are dropped so the shared copy stays small
      const old = addDays(isoDay(new Date()), -21); let n = 0; X().posts.forEach(p => { if (p.photo && (p.status === 'posted' || p.status === 'declined') && (p.postedAt || p.at).slice(0,10) < old){ p.photo = null; n++; } }); if (n) A.save();
    } else if (tab === 'accounts') accountsTab(body);
    else settingsTab(body);
  }

  A.register({id:'social', name:'Social posts', what:'The team drafts posts with a photo from the store tablet or a phone; the owner says OK; they go out on Facebook, Instagram and Pinterest (official APIs) or through the phone\'s share sheet.', tiers:['staff','lead','manager','owner'],
    views:{social:{t:'Social posts', ic:'📣', render:view, min:'manager', area:'grow', group:'Get the word out'},
           post:{t:'Make a post', ic:'📸', render:composer, area:'grow', group:'Get the word out'}}});

  if (window.SSAreas){
    SSAreas.needs.push(() => { if (!canOk() || !A.viewOn('social')) return []; const n = posts().filter(p => p.status === 'waiting').length;
      return n ? [{t:n+' post'+(n > 1 ? 's' : '')+' waiting for your OK', href:'#/social', area:'grow'}] : []; });
    SSAreas.needs.push(() => { if (!MGR.includes(S().tier) || !A.viewOn('social')) return []; const n = posts().filter(p => p.status === 'approved').length;
      return n ? [{t:n+' post'+(n > 1 ? 's' : '')+' ready to go out', href:'#/social', area:'grow'}] : []; });
  }
  // Demo: a post waiting for OK and one ready, so the flow can be tried.
  if (A.demo){ const x = X(); if (!x.posts.some(p => /\(sample\)/.test(p.by))){
    const svg = (bg, t) => 'data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="'+bg+'"/><text x="300" y="310" font-size="44" text-anchor="middle" fill="#fff" font-family="Georgia">'+t+'</text></svg>');
    x.posts.push({id:'demo-post-1', site:'main', by:'Alex (sample)', at:new Date(Date.now()-3600e3).toISOString(), kind:'pick', item:'Little Women by Louisa May Alcott', caption:'Staff pick from Alex: Little Women. I read it in one weekend and still think about the ending. Come find it on the front table.', photo:svg('#2f4a3a','Staff pick'), nets:['facebook','instagram'], status:'waiting', qid:'qs-main-pick'},
      {id:'demo-post-2', site:'main', by:'Jordan (sample)', at:new Date(Date.now()-864e5).toISOString(), kind:'arrival', item:'Spy x Family, Vol. 1', caption:'Just in: Spy x Family, Vol. 1. Six copies on the manga wall, and volume 2 is on the way.', photo:svg('#b8642a','Just in'), nets:['facebook','instagram'], status:'approved', okBy:'Owner', okAt:new Date().toISOString()}); } }
  A.social = {posts, full, share, markPosted};
})();
