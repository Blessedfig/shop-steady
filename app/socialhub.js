// Social hub: every social account the store has, in one spot, for whoever runs the store's social media.
// Christian, Dec 20 2026: "a dashboard where we can see and interact with all the social medias in one spot within the
// app ... maybe not the day-to-day person, but the one who is doing social media, potentially with the tablet or device
// it's on ... interconnected within everything too. And controlled from the owner dashboard."
//   #/socialhub   one screen, top to bottom:
//     1. This week: posts out vs the store's weekly goal, posts waiting for an OK, posts ready to go out, comments to answer.
//     2. Every account: followers and the last post (live where connected), an Open button for each (Facebook, Instagram,
//        Pinterest, Google Business Profile, TikTok, YouTube), and the Meta inbox for messages.
//     3. Comments to answer, from Facebook and Instagram together, answered right here with a starting line to edit.
//     4. Recent posts with their numbers, and what did best this month.
//     5. Ready to go out: share or copy posts the owner already OK'd (the same posts as #/social).
//     6. Ideas to post, from the rest of the app: events coming up (calendar), social quests, and the weekly rhythm.
//     7. Owner controls: hub on or off, who runs social media and what each may do, store managers, the weekly goal,
//        and the address of each account.
// Who sees it: the owner; store managers unless the owner says no; and the people the owner names (any level, so a
// Front desk person who does the store's social gets one "Social media" button on their home, nobody else does).
// On the store tablet the person is whoever tapped their PIN.
// Live numbers and replies come from the Edge Function social-feed (official APIs, the tokens the owner saved for
// "Post now", supabase/social.sql + supabase/social-hub.sql). Without them the hub still works as the one place with
// every account's button, the posts pipeline, comments in the Meta inbox and the ideas.
// Direct messages stay in Meta's own inbox (Business Suite): Meta only lets apps it has reviewed for Messenger read them.
// Data: S().social.settings[site].hub = {on, goal, mgrs:'reply'|'see'|'none', team:[{who, email, reply, post}],
//        links:{net:url}, done:[comment ids answered or let go], seen:{at, open}}  (shared area 'social', with the posts)
(function(){
  'use strict';

  const NETS = {
    facebook: {t:'Facebook', ic:'📘', live:true, inbox:'https://business.facebook.com/latest/inbox/all', base:'https://www.facebook.com/'},
    instagram:{t:'Instagram', ic:'📸', live:true, inbox:'https://business.facebook.com/latest/inbox/instagram_direct', base:'https://www.instagram.com/'},
    pinterest:{t:'Pinterest', ic:'📌', live:true, base:'https://www.pinterest.com/'},
    google:   {t:'Google Business Profile', ic:'📍', base:'', tip:'Reviews here count more for local search than posts do. Answer every review.'},
    tiktok:   {t:'TikTok', ic:'🎵', base:'https://www.tiktok.com/@'},
    youtube:  {t:'YouTube', ic:'▶️', base:'https://www.youtube.com/@'},
    twitch:   {t:'Twitch', ic:'🟣', base:'https://www.twitch.tv/'}
  };
  // Video and going live (TikTok and Facebook videos, Twitch streams). Each network's own upload or live page; the camera or OBS streams there with the key the network gives.
  const VIDEO = [
    ['tiktok','Post a video','https://www.tiktok.com/tiktokstudio/upload'],
    ['facebook','Post a reel or go live','https://www.facebook.com/live/producer'],
    ['instagram','Post a reel','https://www.instagram.com/'],
    ['youtube','Upload or go live','https://studio.youtube.com/'],
    ['twitch','Go live','https://dashboard.twitch.tv/stream-manager']
  ];
  const DEF = () => ({on:true, goal:4, mgrs:'reply', team:[], links:{}, done:[], seen:null});
  function hubOf(st){ const x = st.hub = Object.assign(DEF(), st.hub || {}); x.team = x.team || []; x.links = x.links || {}; x.done = x.done || []; return x; }

  // A handle or an address, as typed, to a full address (or '' when it can't be one).
  function profileUrl(net, v){
    v = String(v || '').trim(); if (!v) return '';
    if (/^https:\/\/[^\s]+$/i.test(v)) return v;
    if (/^http:\/\//i.test(v)) return 'https://' + v.slice(7);
    if (/^(www\.)?[a-z0-9-]+\.[a-z]{2,}(\/\S*)?$/i.test(v)) return 'https://' + v;
    const n = NETS[net]; if (!n || !n.base) return '';
    const handle = v.replace(/^@/, ''); if (!/^[\w.-]{1,60}$/.test(handle)) return '';
    return n.base + handle + (net === 'instagram' || net === 'pinterest' ? '/' : '');
  }

  // What this person may do here. tier: staff|lead|manager|owner. names: the name (and sign-in email) of who is using it.
  function access(hub, tier, names){
    const none = {see:false, reply:false, post:false, site:false, controls:false};
    if (tier === 'owner') return {see:true, reply:true, post:true, site:true, controls:true};
    if (!hub.on) return Object.assign(none, {why:'The owner turned the social hub off for now.'});
    if (tier === 'manager' && hub.mgrs !== 'none') return {see:true, reply:hub.mgrs === 'reply', post:false, site:false, controls:false};
    const ids = (names || []).filter(Boolean).map(s => String(s).toLowerCase().trim());
    const m = hub.team.find(t => ids.includes(String(t.who || '').toLowerCase().trim()) || (t.email && ids.includes(String(t.email).toLowerCase())));
    if (m) return {see:true, reply:!!m.reply, post:!!m.post, site:!!m.site, controls:false};
    return Object.assign(none, {why:tier === 'manager' ? 'The owner keeps the social hub to the people they named.' : 'The owner picks who runs the store\'s social media. Ask them to add you.'});
  }

  // Monday of this week, as YYYY-MM-DD (local time).
  function weekStart(now){ const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); }
  const localDay = s => { const d = new Date(s); return isNaN(d) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

  // Posts out this week. With live numbers: the busiest network's count (one post shared to Facebook and Instagram is
  // one post). Without: the app's own record of posts marked as posted.
  function weekCount(appPosts, feed, now){
    const from = weekStart(now);
    const live = feed ? Object.values(feed.nets || {}).filter(n => n && n.ok).map(n => (n.posts || []).filter(p => localDay(p.at) >= from).length) : [];
    const own = (appPosts || []).filter(p => p.status === 'posted' && localDay(p.postedAt || p.at) >= from).length;
    return Math.max(own, ...live, 0);
  }

  // Comments nobody has answered or let go, newest first, Facebook and Instagram together.
  function openComments(feed, done){
    const skip = new Set(done || []), out = [];
    Object.entries((feed && feed.nets) || {}).forEach(([net, n]) => { if (n && n.ok) (n.comments || []).forEach(c => { if (!skip.has(c.id)) out.push(Object.assign({net}, c)); }); });
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }

  // The post that did best in the last 30 days (likes + 2 per comment + 3 per share), with the network it was on.
  function best(feed, now){
    const since = new Date(now - 30 * 864e5).toISOString(); let top = null, score = -1;
    Object.entries((feed && feed.nets) || {}).forEach(([net, n]) => { if (n && n.ok) (n.posts || []).forEach(p => {
      if (String(p.at) < since) return; const s = (p.likes || 0) + 2 * (p.comments || 0) + 3 * (p.shares || 0);
      if (s > score){ score = s; top = Object.assign({net, score:s}, p); } }); });
    return score > 0 ? top : null;
  }

  // Ideas from the rest of the app: events in the next two weeks nobody has made a post for yet, then open social quests.
  function ideas(calItems, appPosts, quests, today){
    const used = new Set((appPosts || []).filter(p => p.calId && p.status !== 'declined').map(p => p.calId)), out = [];
    (calItems || []).filter(x => !used.has(x.id)).slice(0, 4).forEach(x => out.push({k:'cal', t:x.t, when:x.date, href:'#/post/cal=' + encodeURIComponent(x.id),
      why:x.date === today ? 'It\'s today: a photo now tells people it\'s happening.' : 'Post about it before the day, then once more on the day.'}));
    (quests || []).slice(0, 3).forEach(q => out.push({k:'quest', t:q.t, href:'#/post/q=' + encodeURIComponent(q.id), why:'A quest the owner set up' + (q.reward ? ' (' + q.reward + ')' : '') + '.'}));
    return out;
  }

  // Starting lines for a reply, always edited by a person before it goes. {name} = the commenter's first name.
  const REPLIES = {
    thanks:['Thank you', 'Thank you, {name}! That means a lot to us.'],
    have:['We have it', 'We have it, {name}! Stop by the counter and we\'ll set it aside for you.'],
    order:['We can order it', 'We can order that for you, {name}. Call us or stop in and we\'ll get it on its way.'],
    sorry:['Sorry, let\'s talk', 'Sorry about that, {name}. Could you send us a message or give us a call so we can make it right?'],
    hours:['Our hours', 'Hi {name}! You can find our hours on our page, and we\'re happy to help when you stop in.']
  };
  const firstName = who => { const s = String(who || '').replace(/^@/, '').trim(); const f = s.split(/[ ._]/)[0]; return f && f.length < 25 ? f.charAt(0).toUpperCase() + f.slice(1) : 'there'; };
  const replyStart = (k, who) => (REPLIES[k] ? REPLIES[k][1] : '').replace('{name}', firstName(who));

  const api = {NETS, VIDEO, DEF, hubOf, profileUrl, access, weekStart, weekCount, openComments, best, ideas, REPLIES, replyStart, firstName};
  if (typeof module !== 'undefined' && module.exports){ module.exports = api; return; }

  // ================= the screen =================
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const site = () => S().site;
  const live = () => !A.demo && A.sb;
  function st(){ const s = S(); s.social = s.social || {}; const x = s.social; x.settings = x.settings || {}; x.posts = x.posts || [];
    return x.settings[site()] || (x.settings[site()] = {nets:{facebook:true, instagram:true, pinterest:false}, tags:'', signoff:'', link:'', approve:'owner'}); }
  const hub = () => hubOf(st());
  const posts = () => (S().social && S().social.posts || []).filter(p => p.site === site());
  const names = () => [A.me(), A.myName, A.myEmail];
  const can = () => access(hub(), S().tier, names());
  const ago = s => { const m = Math.round((Date.now() - new Date(s)) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const num = n => n == null ? '–' : n >= 10000 ? (n / 1000).toFixed(0) + 'K' : n >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(n);
  const hint = t => h('p',{class:'small muted'}, t);

  // ---------- the live numbers (kept on this device for the visit; only counts go into the shared copy) ----------
  let feed = null, feedSite = null, loading = false, feedErr = '', notSetUp = false, tried = null; // tried: the store the hub last loaded for, so a failed load isn't retried in a loop
  async function load(force){
    if (loading) return; if (feed && feedSite === site() && !force) return;
    if (A.demo){ feed = sample(); feedSite = site(); return; }
    if (!live()){ feed = null; return; }
    loading = true; feedErr = '';
    try {
      const r = await A.sb.functions.invoke('social-feed', {body:{site:site(), action:'summary'}});
      if (r.error){ const e = await A.fnErr('social-feed', r.error); feed = null; if (/not-on-team/.test(e.code || '')) feedErr = 'Your login isn\'t on the social team on the server yet. The owner can add it under Owner controls.'; else if (e && /switched on|not running|not deployed|setup file/i.test(e.msg || '')) notSetUp = true; else feedErr = (e && e.msg) || 'Couldn\'t load the live numbers.'; }
      else { feed = r.data; feedSite = site(); remember(); }
    } catch(e){ feedErr = 'Couldn\'t reach the live numbers. Check the connection.'; }
    loading = false;
  }
  function remember(){ const x = hub(), n = openComments(feed, x.done).length; x.seen = {at:new Date().toISOString(), open:n}; A.save(); }
  const connected = () => Object.entries((feed && feed.nets) || {}).filter(([, n]) => n && n.ok).map(([k]) => k);

  // ---------- sections ----------
  function weekCard(){
    const x = hub(), out = weekCount(posts(), feed, Date.now()), w = posts().filter(p => p.status === 'waiting').length, r = posts().filter(p => p.status === 'approved').length;
    const c = feed ? openComments(feed, x.done).length : null, goal = +x.goal || 0;
    const jump = id => () => { const el = document.getElementById(id); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); };
    const tile = (big, t, go, hot) => h(go ? (typeof go === 'string' ? 'a' : 'button') : 'div',{class:'tile' + (hot ? ' urgent' : ''), href:typeof go === 'string' ? go : null, type:typeof go === 'function' ? 'button' : null, onclick:typeof go === 'function' ? go : null}, h('b',{style:'font-size:1.6rem'}, big), h('span',{class:'small'}, t));
    return h('div',{class:'card'}, h('h2',null,'This week'),
      h('div',{class:'grid g4'},
        tile(out + (goal ? ' of ' + goal : ''), 'posts out' + (goal && out < goal ? ' · ' + (goal - out) + ' to go' : goal ? ' · goal met' : ''), null),
        tile(String(w), 'waiting for an OK', can().controls || S().tier === 'manager' ? '#/social' : null, w > 0),
        tile(String(r), 'ready to go out', jump('ready'), r > 0),
        tile(c == null ? '–' : String(c), 'comments to answer', jump('answer'), c > 0)),
      goal ? hint('Steady beats a burst: ' + goal + ' posts a week is the store\'s goal. Stories about the store, the town and the people in it get the most love; a plain product photo gets the least.') : null);
  }

  function accountsCard(){
    const x = hub(), list = Object.keys(NETS), conn = connected();
    const cards = list.map(k => { const n = NETS[k], f = feed && feed.nets && feed.nets[k], url = (f && f.ok && f.url) || profileUrl(k, x.links[k]);
      if (!url && !(f && f.ok)) return null;
      const last = f && f.ok && f.posts && f.posts[0];
      return h('div',{class:'card soft'},
        h('h3',null, n.ic + ' ' + n.t),
        f && f.ok ? h('p',null, h('b',null, num(f.followers)), ' followers' + (f.name ? ' · ' + f.name : '')) : f && !f.ok ? h('p',{class:'small'}, '⚠️ ' + f.error) : hint('Not connected for live numbers.'),
        last ? hint('Last post ' + ago(last.at) + '.') : null,
        n.tip ? hint(n.tip) : null,
        h('div',{class:'row'}, url ? h('a',{class:'btn sm',href:url,target:'_blank',rel:'noopener'},'Open') : null,
          n.inbox ? h('a',{class:'btn ghost sm',href:n.inbox,target:'_blank',rel:'noopener'},'Messages') : null)); }).filter(Boolean);
    const box = h('div',{class:'card'}, h('h2',null,'Your accounts'));
    if (!cards.length) box.append(hint(can().controls ? 'Add your accounts under Owner controls below, and each gets an Open button here.' : 'The owner hasn\'t added the store\'s accounts yet.'));
    else box.append(h('div',{class:'grid g3'}, cards));
    if (!conn.length && can().controls) box.append(hint(feedErr ? 'Live followers, posts and comments didn\'t load this time. Open each account to look.' : live() && notSetUp ? 'Live followers, posts and comments aren\'t set up yet. Ask your helper (whoever set up the app) to connect Facebook once. Everything else here works now.' : live() ? 'Live followers, posts and comments show here once Facebook, Instagram or Pinterest is connected (Social posts › Accounts, for whoever set up the app). Messages always open in Meta\'s inbox: Meta only lets apps it has reviewed read them.' : 'In the live app, connected accounts show their followers, posts and comments here.'));
    return box;
  }

  function commentsCard(){
    const x = hub(), list = feed ? openComments(feed, x.done) : [];
    const box = h('div',{class:'card',id:'answer'}, h('h2',null,'Comments to answer' + (list.length ? ' (' + list.length + ')' : '')));
    if (!feed){ box.append(hint(feedErr || 'Comments show here once Facebook or Instagram is connected. Until then, answer them in Meta\'s inbox (Messages, above).')); return box; }
    if (!list.length){ box.append(hint('All caught up. Nice.')); return box; }
    box.append(hint('Answer within a day, by name. Thank people. If someone is upset, say sorry and take it to a message or a call; never argue in public.'));
    list.slice(0, 12).forEach(c => box.append(commentRow(c)));
    if (list.length > 12) box.append(hint(list.length - 12 + ' more on the networks themselves.'));
    return box;
  }
  function commentRow(c){
    const x = hub(), mayReply = can().reply && (A.demo || connected().includes(c.net));
    const ta = h('textarea',{rows:'2',maxlength:'1000','aria-label':'Your reply to ' + c.who});
    const letGo = () => { x.done.push(c.id); x.done = x.done.slice(-300); remember(); A.route(); };
    const send = async btn => { const m = ta.value.trim(); if (!m) return toast('Write your reply first');
      if (A.demo){ toast('In the live app this answers ' + firstName(c.who) + ' on ' + NETS[c.net].t + '.'); return letGo(); }
      btn.disabled = true; btn.textContent = 'Sending…';
      const r = await A.sb.functions.invoke('social-feed', {body:{site:site(), action:'reply', network:c.net, comment_id:c.id, message:m}});
      btn.disabled = false; btn.textContent = 'Reply';
      // the answer got lost on the way back: it may be up already, so never just "try again"
      if (r.error && A.netFail(r.error) && navigator.onLine !== false) return toast('No answer came back. Look at the post on ' + NETS[c.net].t + ' before you tap Reply again: it may be there already.');
      if (r.error) return A.fnToast('social-feed', r.error);
      if (!r.data || !r.data.ok) return toast('Didn\'t send: ' + ((r.data && r.data.error) || 'try again'));
      toast('Answered on ' + NETS[c.net].t); letGo(); };
    return h('div',{class:'item post'},
      c.img ? h('img',{src:c.img,alt:'',class:'postthumb',loading:'lazy',referrerpolicy:'no-referrer'}) : null,
      h('div',null,
        h('b',null, c.who), h('span',{class:'small muted'}, ' · ' + NETS[c.net].ic + ' ' + NETS[c.net].t + ' · ' + ago(c.at)),
        h('p',{class:'postcap'}, c.text),
        c.postText ? h('p',{class:'small muted'}, 'On: ' + c.postText) : null,
        mayReply ? h('div',{class:'grid'},
          h('div',{class:'row small'}, Object.entries(REPLIES).map(([k, [t]]) => h('button',{class:'chip grey',type:'button',onclick:()=>{ ta.value = replyStart(k, c.who); ta.focus(); }}, t))),
          ta) : null,
        h('div',{class:'row'},
          mayReply ? h('button',{class:'btn sm',type:'button',onclick:e => send(e.target)},'Reply') : null,
          c.postUrl ? h('a',{class:'btn ghost sm',href:c.postUrl,target:'_blank',rel:'noopener'},'Open it') : null,
          h('button',{class:'linkbtn',type:'button',onclick:letGo}, mayReply ? 'No reply needed' : 'Done'))));
  }

  function postsCard(){
    const box = h('div',{class:'card'}, h('h2',null,'Recent posts'));
    if (!feed){ box.append(hint('Posts from every connected account, with likes, comments and viewers, show here.')); return box; }
    const top = best(feed, Date.now());
    if (top) box.append(h('div',{class:'card soft'}, h('p',null, h('b',null,'🏆 Best this month: '), NETS[top.net].t + ', ' + A.fmtDate(top.at)), h('p',{class:'small postcap'}, top.text),
      hint('Do more like this one. Ask yourself what made people stop: a face, a story, the town, something funny?')));
    const all = []; Object.entries(feed.nets || {}).forEach(([net, n]) => { if (n && n.ok) (n.posts || []).forEach(p => all.push(Object.assign({net}, p))); });
    all.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const stat = (ic, v, t) => v == null ? null : h('span',{class:'chip grey',title:t}, ic + ' ' + num(v));
    box.append(h('div',{class:'list'}, all.slice(0, 12).map(p => h('div',{class:'item post'},
      p.img ? h('img',{src:p.img,alt:'',class:'postthumb',loading:'lazy',referrerpolicy:'no-referrer'}) : null,
      h('div',null, h('span',{class:'small muted'}, NETS[p.net].ic + ' ' + NETS[p.net].t + ' · ' + A.fmtDate(p.at)), h('p',{class:'small postcap'}, p.text || '(no words)'),
        h('div',{class:'row'}, stat('👍', p.likes, 'Likes'), stat('💬', p.comments, 'Comments'), stat('🔁', p.shares, 'Shares'), stat('👀', p.views, 'People who saw it'),
          p.url ? h('a',{class:'linkbtn small',href:p.url,target:'_blank',rel:'noopener'},'Open') : null))))));
    return box;
  }

  function readyCard(){
    const r = posts().filter(p => p.status === 'approved');
    const box = h('div',{class:'card',id:'ready'}, h('h2',null,'Ready to go out' + (r.length ? ' (' + r.length + ')' : '')));
    if (!r.length){ box.append(hint('Nothing waiting. Posts the owner OKs land here.')); return box; }
    r.forEach(p => box.append(h('div',{class:'item post'},
      p.photo ? h('img',{src:p.photo,alt:p.item || 'Post photo',class:'postthumb'}) : null,
      h('div',null, h('b',null, p.item || 'Post'), h('span',{class:'small muted'}, ' · ' + p.by + ' · for ' + p.nets.map(n => NETS[n] ? NETS[n].t : n).join(', ')),
        h('p',{class:'small postcap'}, p.caption),
        h('div',{class:'row'},
          A.social ? h('button',{class:'btn sm',type:'button',onclick:() => A.social.share(p)},'Share to an app') : null,
          A.social ? h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(A.social.full(p), e.target)},'Copy the caption') : null,
          A.social && A.social.markPosted ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { A.social.markPosted(p); A.save(); toast('Marked as posted'); A.route(); }},'Mark as posted') : null)))));
    if (S().tier === 'owner' || S().tier === 'manager') box.append(h('p',{class:'small'}, h('a',{href:'#/social'},'One-tap posting and everything else on Social posts ›')));
    return box;
  }

  function ideasCard(){
    const t = A.isoDay(new Date());
    const cal = window.SSCalendar ? SSCalendar.items(t, A.addDays(t, 15)) : [];
    const qs = A.quests && A.quests.list && A.viewOn('quests') ? A.quests.list().filter(q => q.cat === 'social' && q.on !== false && A.quests.left(q) > 0).map(q => ({id:q.id, t:q.t, reward:A.quests.reward(q)})) : [];
    const list = ideas(cal, posts(), qs, t);
    const box = h('div',{class:'card'}, h('h2',null,'Ideas to post'));
    list.forEach(i => box.append(h('div',{class:'item'}, h('div',null, h('b',null, (i.k === 'cal' ? '📅 ' : '⭐ ') + i.t), i.when ? h('span',{class:'small muted'}, ' · ' + (window.SSCalendar ? SSCalendar.when(i.when) : i.when)) : null, hint(i.why)),
      h('a',{class:'btn sm',href:i.href},'Make a post'))));
    box.append(hint((list.length ? 'Or any day: ' : 'Nothing on the calendar soon. Any day: ') + 'something new on the shelf, a staff pick, a peek behind the counter, or a town happening the store is part of.'),
      h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/post'},'📷 Make a post'), A.viewOn('calendar') ? h('a',{class:'btn ghost sm',href:'#/calendar'},'📅 Calendar') : null));
    return box;
  }

  function videoCard(){
    const x = hub(), on = VIDEO.filter(([k]) => x.links[k] || (feed && feed.nets && feed.nets[k] && feed.nets[k].ok));
    const list = on.length ? on : VIDEO;
    return h('div',{class:'card'}, h('h2',null,'🎥 Video and going live'),
      hint('Short videos reach the most new people right now. Film one thing at a time: unboxing a delivery, a staff pick in 30 seconds, the shop at opening. Keep faces of customers and kids out unless they said yes.'),
      h('div',{class:'row'}, list.map(([k, t, url]) => h('a',{class:'btn ghost sm',href:url,target:'_blank',rel:'noopener'}, NETS[k].ic + ' ' + NETS[k].t + ': ' + t))),
      hint('Going live: put it on the store calendar first, so it shows under Ideas and people can be told. To go live, open the Facebook, Instagram or YouTube app on the phone and tap Live. If a network gives you a secret code for a camera, keep it out of the app and off shared notes.'),
      A.viewOn('calendar') ? h('a',{class:'btn sm',href:'#/calendar'},'📅 Plan a live stream') : null);
  }

  function websiteCard(){
    if (!A.website || !A.viewOn('website')) return null;
    const c = A.website.web(), st = A.website.status();
    if (!st && c.url) A.website.check().then(() => { const el = document.getElementById('webcard'); if (el && el.isConnected) el.replaceWith(websiteCard()); });
    const line = !c.url ? 'No website yet? Start with one simple page made from your store facts.' : !st ? 'Checking the website…' : (st.up ? '✅ Up' : st.status === 'unknown' ? '❔ Couldn\'t check from here' : '⚠️ Not answering') + (!st.json ? '' : st.json && st.json.notice && st.json.notice.text ? ' · Notice: ' + st.json.notice.text : ' · No notice at the top');
    return h('div',{class:'card',id:'webcard'}, h('h2',null,'🌐 Your website'), h('p',{class:'small'}, line),
      h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/website'}, can().site ? 'Change the website' : 'Website status'), c.url ? h('a',{class:'btn ghost sm',href:c.url,target:'_blank',rel:'noopener'},'Open it') : null));
  }

  // ---------- owner controls ----------
  let logins = null; // [{email, role, name}] from the database, owner only
  function controlsCard(){
    const x = hub();
    const box = h('details',{class:'card',id:'controls'}, h('summary',null, h('b',null,'⚙️ Owner controls: who runs social media')));
    const on = h('input',{type:'checkbox',checked:x.on}); on.addEventListener('change', () => { x.on = on.checked; A.save(); });
    const goal = h('input',{type:'number',min:'0',max:'21',value:x.goal,style:'max-width:5rem','aria-label':'Posts a week'}); goal.addEventListener('change', () => { x.goal = Math.max(0, Math.min(21, +goal.value || 0)); A.save(); });
    const mg = h('select',{'aria-label':'Store managers'}, [['reply','See it and answer comments'],['see','See it, but not answer'],['none','Not unless I add them below']].map(([v, t]) => h('option',{value:v,selected:x.mgrs === v}, t)));
    mg.addEventListener('change', () => { x.mgrs = mg.value; A.save(); });
    box.append(h('label',{class:'checkrow'}, on, 'The social hub is on for this store'),
      h('label',{class:'f'},'Store managers', mg),
      h('label',{class:'f'},'Goal: posts a week', goal));

    // the team
    const team = h('div',{class:'list'});
    const save = async m => { A.save(); if (live() && m.email){ const r = await A.sb.rpc('social_team_set', {p_site:site(), p_email:m.email, p_on:true, p_can_reply:!!m.reply});
      if (r.error) toast(/does not exist/.test(r.error.message) ? 'Run supabase/social-hub.sql once so their phone can load live numbers' : A.netFail(r.error) ? 'No internet: their phone doesn\'t have this yet. Tick it again when you\'re back online.' : r.error.message); } };
    x.team.forEach(m => {
      const rep = h('input',{type:'checkbox',checked:!!m.reply}); rep.addEventListener('change', () => { m.reply = rep.checked; save(m); });
      const po = h('input',{type:'checkbox',checked:!!m.post}); po.addEventListener('change', () => { m.post = po.checked; save(m); });
      const wb = h('input',{type:'checkbox',checked:!!m.site}); wb.addEventListener('change', async () => { m.site = wb.checked; A.save();
        if (live() && m.email){ const r = await A.sb.rpc('social_team_site', {p_site:site(), p_email:m.email, p_can_site:m.site}); if (r.error) toast(/does not exist/.test(r.error.message) ? 'Run supabase/social-hub.sql once' : r.error.message); } });
      team.append(h('div',{class:'item'}, h('div',null, h('b',null, m.who), m.email ? h('span',{class:'small muted'}, ' · ' + m.email) : null,
        h('label',{class:'checkrow small'}, rep, 'May answer comments as the store'),
        h('label',{class:'checkrow small'}, po, 'Their posts skip the OK and go straight to Ready to go out'),
        h('label',{class:'checkrow small'}, wb, 'May change the website (home page order and the line at the top)'),
        h('button',{class:'linkbtn small',type:'button',onclick:async () => { x.team.splice(x.team.indexOf(m), 1); A.save();
          if (live() && m.email){ const r = await A.sb.rpc('social_team_set', {p_site:site(), p_email:m.email, p_on:false, p_can_reply:false});
            // no connection: their login can still answer, so they stay on the list until the server has it
            if (r.error && A.netFail(r.error)){ x.team.push(m); A.save(); toast('No internet, so ' + m.who + ' is still on. Try again when you\'re back online.'); } } A.route(); }},'Take them off'))));
    });
    const who = h('input',{type:'text',maxlength:'80',list:'shWho',placeholder:'Name as they sign in, or pick','aria-label':'Person'});
    const dl = h('datalist',{id:'shWho'});
    const fill = () => dl.replaceChildren(...(logins || []).filter(l => l.role !== 'owner').map(l => h('option',{value:l.name || l.email}, l.email)));
    if (live() && logins == null) A.sb.rpc('list_members').then(r => { logins = r.error ? [] : r.data || []; fill(); }, () => { logins = []; }); else fill();
    box.append(h('h3',null,'Who runs social media'),
      hint('These people get a "Social media" button on their home screen, on their phone or on the store tablet after their PIN. Everyone else never sees it.'),
      x.team.length ? team : hint('Nobody yet. Add the person who does the store\'s posts.'),
      dl, h('div',{class:'row'}, who, h('button',{class:'btn sm',type:'button',onclick:() => { const n = who.value.trim(); if (!n) return;
        const l = (logins || []).find(z => (z.name || '').toLowerCase() === n.toLowerCase() || z.email === n.toLowerCase());
        if (x.team.some(t => t.who.toLowerCase() === (l ? l.name || l.email : n).toLowerCase())) return toast('Already on the list');
        const m = {who:l ? (l.name || l.email) : n, email:l ? l.email : (/@/.test(n) ? n.toLowerCase() : ''), reply:false, post:false, site:false}; x.team.push(m); save(m); A.route(); }},'Add')),
      live() ? hint('For the store tablet, also add the tablet\'s own login, so the live numbers load there.') : '');

    // account addresses
    box.append(h('h3',null,'Your accounts'), hint('Paste the address of each page, or just the @name. Each gets an Open button.'));
    Object.entries(NETS).forEach(([k, n]) => { const i = h('input',{type:'text',maxlength:'200',value:x.links[k] || '',placeholder:k === 'google' ? 'https://g.page/…' : '@yourstore','aria-label':n.t});
      i.addEventListener('change', () => { const v = i.value.trim(); if (v && !profileUrl(k, v)) return toast('That doesn\'t look like a ' + n.t + ' address'); x.links[k] = v; A.save(); toast(v ? n.t + ' saved' : n.t + ' taken off'); });
      box.append(h('label',{class:'f'}, n.ic + ' ' + n.t, i)); });
    box.append(h('p',{class:'small'}, h('a',{href:'#/social'},'Hashtags, photo checks and one-tap posting are on Social posts › Settings and Accounts ›')));
    return box;
  }

  // ---------- the page ----------
  function view(v){
    const a = can();
    v.append(head('Grow · ' + A.site().name, 'Social media', 'Every account and the website in one spot: what went out, what people said, and what to post next.'));
    if (!a.see){ v.append(h('div',{class:'card'}, h('p',null, a.why), hint('Anyone can still make a post: it goes to the owner for an OK.'), h('a',{class:'btn sm',href:'#/post'},'📷 Make a post'))); return; }
    const bar = h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/post'},'📷 Make a post'),
      live() ? h('button',{class:'btn ghost sm',type:'button',onclick:async e => { e.target.disabled = true; await load(true); A.route(); }}, loading ? 'Loading…' : '↻ Refresh') : null,
      feed && feed.at ? h('span',{class:'small muted'}, 'Live numbers from ' + ago(feed.at)) : A.demo ? h('span',{class:'small muted'},'Sample numbers') : null);
    v.append(bar);
    if (feedErr) v.append(h('div',{class:'card soft'}, h('p',{class:'small'}, '⚠️ ' + feedErr)));
    if (a.controls && !hub().on) v.append(h('div',{class:'card soft'}, h('p',{class:'small'},'The hub is off for everyone but you. Turn it on under Owner controls.')));
    A.add(v, weekCard(), accountsCard(), websiteCard(), commentsCard(), readyCard(), ideasCard(), videoCard(), postsCard());
    if (a.controls) v.append(controlsCard());
    if (tried !== site() && !loading && (A.demo || live())){ tried = site(); load().then(() => { if (v.isConnected) A.route(); }); }
  }

  // ---------- sample numbers for the demo ----------
  function sample(){
    const H = 3600e3, now = Date.now(), at = ms => new Date(now - ms).toISOString();
    const svg = (bg, t) => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="' + bg + '"/><text x="150" y="160" font-size="28" text-anchor="middle" fill="#fff" font-family="Georgia">' + t + '</text></svg>');
    const p1 = {id:'s-fb-1', at:at(26 * H), text:'Our book jar for kids just passed $200. Thank you, neighbors.', img:svg('#2f4a3a','Book jar'), url:'', likes:184, comments:21, shares:6, views:4100};
    return {at:new Date(now).toISOString(), nets:{
      facebook:{ok:true, name:'Sample Bookshop', url:'https://www.facebook.com/', followers:4236, posts:[p1,
        {id:'s-fb-2', at:at(3 * 24 * H), text:'Just in: Sample Manga, Vol. 1. Six copies on the manga wall.', img:svg('#b8642a','Just in'), url:'', likes:41, comments:3, shares:0, views:1350}],
        comments:[{id:'s-c1', at:at(2 * H), who:'Pat Reader (sample)', text:'How do I give to the jar if I live out of town?', postId:'s-fb-1', postText:p1.text, postUrl:'', img:p1.img},
          {id:'s-c2', at:at(20 * H), who:'Jo Neighbor (sample)', text:'Do you have the new Sample Novel in hardcover?', postId:'s-fb-1', postText:p1.text, postUrl:'', img:p1.img}]},
      instagram:{ok:true, name:'@samplebookshop', url:'https://www.instagram.com/', followers:910, posts:[{id:'s-ig-1', at:at(25 * H), text:'Book jar update', img:p1.img, url:'', likes:62, comments:4, shares:null, views:null}],
        comments:[{id:'s-c3', at:at(5 * H), who:'@kim.reads (sample)', text:'This is the sweetest thing 💛', postId:'s-ig-1', postText:'Book jar update', postUrl:'', img:p1.img}]}}};
  }

  A.register({id:'social', name:'Social posts', views:{socialhub:{t:'Social media', ic:'📣', render:view, area:'grow', group:'Get the word out'}}});
  window.SSSocialNets = NETS;
  A.socialHub = {access:can, hub, mayPostNoOk:() => S().tier !== 'owner' && can().post, hubOf, profileUrl};
  // The one button on a Front desk home, only for the people the owner named.
  if (A.tileGate) A.tileGate.socialhub = () => can().see;
  if (A.addScreenTips) A.addScreenTips({socialhub:'This week at the top, then every account, comments to answer, posts ready to share, ideas, video and going live, and what did best.'});
  if (window.SSAreas && SSAreas.needs){
    SSAreas.needs.push(() => { if (!A.viewOn('socialhub') || !can().reply) return []; const s = hub().seen; const n = s ? s.open : 0;
      return n ? [{t:n + ' comment' + (n > 1 ? 's' : '') + ' on social media to answer', href:'#/socialhub', area:'grow'}] : []; });
    SSAreas.needs.push(() => { if (S().tier !== 'owner' || !hub().on || !(+hub().goal)) return []; const d = new Date().getDay();
      if (d !== 4 && d !== 5) return []; const out = weekCount(posts(), feed, Date.now()), g = +hub().goal;
      return out < g - 1 ? [{t:'Social media: ' + out + ' of ' + g + ' posts out this week', href:'#/socialhub', area:'grow'}] : []; });
  }
})();
