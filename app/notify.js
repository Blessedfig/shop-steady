// Alerts on this device: a phone, tablet or computer notification when something new needs you, and a morning summary.
//   Shift leads and up turn it on for their own device (Today > Alerts). Nothing is sent anywhere: this device checks
//   the shared data it already syncs, about once a minute, and only shows what is new since it last looked.
//   Managers and owners:  a step reported not done, a new team post, a delivery the front desk checked in,
//                         a drawer count over or short.
//   Shift leads and up:   a new "customer wants" note.
//   Morning summary:      once a day, the first check after 8 AM: what needs you today (the Today list).
// It works while the app is open or in the background. With the app fully closed (Dec 6): "Phone alerts with the app
// closed" subscribes this device to Web Push (push_subs, supabase/push.sql), and the device where something happens
// calls the push-send function (A.pushOut) for three things: a special order on the hold shelf, a step reported
// not done, a new team post.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const KEY = 'shop-steady-alerts', SEEN = 'shop-steady-alerts-seen';
  const LEAD = ['lead','manager','owner'], MGR = ['manager','owner'];
  const supported = () => 'Notification' in window;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch(e){ return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
  const prefs = () => get(KEY, {on:false, morning:true});
  const level = () => A.myRole || S().tier; // signed in: the database's level, never a "View as" choice

  // What to watch: each returns [{id, title, body, href}] for the current store.
  const site = () => S().site;
  const WATCH = {
    reports: {who:MGR, items:() => (((S().shifts || {}).reports) || []).filter(r => r.site === site() && r.status === 'open')
      .map(r => ({id:r.id, title:r.kind === 'repair' ? 'Something broke' : 'Step not done', body:r.task+(r.by ? ' · reported by '+r.by.replace(' (sample)','') : ''), href:'#/checklists'}))},
    team: {who:MGR, items:() => (((S().voice || {}).staff) || []).filter(x => x.site === site() && x.status === 'open')
      .map(x => ({id:x.id, title:'New team post', body:x.what, href:'#/teamvoice'}))},
    delivery: {who:MGR, items:() => (S().receiving || []).filter(x => x.site === site() && x.status !== 'done' && x.desk)
      .map(x => ({id:x.id, title:'Delivery checked in', body:x.ven+(x.ref ? ' '+x.ref : '')+' is ready for you to finish.', href:'#/receiving'}))},
    drawer: {who:MGR, items:() => { if (!A.drawerOn()) return []; const st = S().till && S().till.sites && S().till.sites[site()]; if (!st || !st.sessions) return [];
      const allow = st.allow == null ? 5 : st.allow;
      const first = x => x.recountOut && x.recountOut.was != null ? x.recountOut.was - (x.recountOut.want != null ? x.recountOut.want : x.expected) : 0; // v396: a recount keeps a first count past the limit
      const dd = x => Math.abs(x.diff) > allow || !(Math.abs(first(x)) > allow) ? x.diff : first(x), off = x => x.closeAt && Math.abs(dd(x)) > allow && !x.note;
      return st.sessions.filter(off).map(x => ({id:x.id || x.closeAt, title:'Drawer count off', body:'A drawer closed '+(dd(x) > 0 ? 'over' : 'short')+' by '+A.money(Math.abs(dd(x)))+(x.recountOut ? ' (then recounted)' : '')+'.', href:'#/till'})); }},
    orders: {who:LEAD, items:() => (window.SSTrace && SSTrace.trouble && A.viewOn('trace') ? SSTrace.trouble() : [])
      .map(x => ({id:x.id+':'+x.verdict.code, title:'A customer order needs you', body:x.what+(x.who ? ' · '+x.who : '')+'. '+x.verdict.todo, href:'#/trace'}))
      .concat((window.SSSaleAsk && SSSaleAsk.waiting && A.viewOn('trace') ? SSSaleAsk.waiting() : []).slice(0, 3)
        .map(x => ({id:'sale:'+x.id, title:'Was this an order?', body:A.money(x.net)+' was rung up by hand and no order matches it. Who was it for?', href:'#/trace'})))},
    wants: {who:LEAD, items:() => (((S().wants || {}).list) || []).filter(x => x.site === site() && x.status === 'new')
      .map(x => ({id:x.id, title:'A customer wants…', body:x.text+(x.name ? ' · '+x.name : ''), href:'#/wants'}))}
  };

  async function show(n){
    const opts = {body:n.body, tag:n.tag || n.id, icon:'icons/icon-192.png?v=lit', badge:'icons/favicon-32.png?v=lit', data:{href:n.href || '#/home'}};
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg){ await reg.showNotification(n.title, opts); return; } } catch(e){}
    try { const x = new Notification(n.title, opts); x.onclick = () => { window.focus(); location.hash = opts.data.href; x.close(); }; } catch(e){}
  }

  // first: on the first look (or after turning alerts on) everything already there counts as seen, so no flood.
  function check(first){
    const p = prefs(); if (!p.on || !supported() || Notification.permission !== 'granted' || document.body.classList.contains('kiosk')) return;
    const seen = get(SEEN, {}), lv = level(), out = [];
    for (const k in WATCH){
      if (!WATCH[k].who.includes(lv)) continue;
      let items = []; try { items = WATCH[k].items(); } catch(e){ continue; }
      const was = seen[site()+':'+k];
      if (was && !first) items.filter(x => !was.includes(x.id)).forEach(x => out.push(x));
      seen[site()+':'+k] = items.map(x => x.id).slice(-300);
    }
    // morning summary, once a day after 8 AM
    const today = isoDay(new Date());
    if (p.morning && new Date().getHours() >= 8 && seen._morning !== today && LEAD.includes(lv)){
      seen._morning = today;
      const list = window.SSAreas && SSAreas.needsList ? SSAreas.needsList() : [];
      out.push({id:'morning-'+today, title:'Good morning from '+A.site().name, href:'#/home',
        body:list.length ? (list.length > 1 ? list.length+' things need' : '1 thing needs')+' you: '+list.slice(0,3).map(x => x.t).join('; ')+(list.length > 3 ? '…' : '') : 'Nothing waiting. Have a good day.'});
    }
    put(SEEN, seen);
    out.slice(0, 5).forEach(show);
    if (out.length > 5) show({id:'more', title:(out.length - 5)+' more updates', body:'Open the app to see them all.', href:'#/home'});
  }

  async function turnOn(){
    if (!supported()) return toast('This browser can\'t show alerts. On an iPhone or iPad, add the app to the Home Screen first.');
    const r = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (r !== 'granted') return toast('Alerts are blocked for this app. Allow notifications in the browser or device settings, then try again.');
    put(KEY, Object.assign(prefs(), {on:true})); check(true);
    show({id:'hello', title:'Alerts are on', body:'This device will tell you when something new needs you.', href:'#/home'});
    A.route();
  }

  // ---------- alerts with the app closed (Web Push) ----------
  const PUSH_KINDS = [['orders','Each morning: customer orders in trouble (paid and not ordered, late, nobody told them)',LEAD],['pickup','A special order is on the hold shelf',LEAD],['reports','A checklist step reported not done',MGR],['team','A new team post',MGR],['ownerq','Someone needs the owner',MGR],['desk','A question from the counter (the Send to desk button)',MGR]];
  const pushOk = () => !A.demo && A.sb && 'serviceWorker' in navigator && 'PushManager' in window;
  // Called where the thing happens. Fire and forget: an alert that can't go out never blocks the work. The server answers
  // how many phones it went to (a count, never whose), so the sender can be told when it reached none. null: not known.
  A.pushOut = (kind, title, body, href, to) => { const p = !A.demo && A.sb ? A.sb.functions.invoke('push-send', {body:{action:'send', kind, title, body, href, to}})
    .then(r => r && !r.error && r.data && typeof r.data.sent === 'number' ? r.data.sent : null, () => null) : Promise.resolve(null);
    if (kind === 'ownerq') A.ownerPush = p; return p; };
  // Round 3 (theo): "the owner gets a ping now" to an owner who never turned alerts on, so nobody was told. This says what
  // really happened, with words ready to text. Used after a send that can't wait (frontdesk.js, away.js).
  A.reachOwner = (q, at) => {
    const aw = ((((S().handbook || {})[site()]) || {}).away) || {}, nm = aw.who && !/@/.test(aw.who) ? aw.who : 'the owner', Nm = nm.charAt(0).toUpperCase()+nm.slice(1);
    const num = A.textOwnerSay ? A.textOwnerSay().replace(/^Who to text: /, '') : '', words = 'Question at the store, needed today: '+String(q || '').replace(/^TODAY: /, '').slice(0, 300)+' Please answer in the app under Asked of you, or text me back.';
    const state = h('span',null, Nm+' sees it in the app. It reaches their phone only if they turned phone alerts on.');
    if (A.ownerPush && at && Date.now() - at < 60000) A.ownerPush.then(n => { if (n === 0) state.textContent = 'No phone alert went out: '+nm+' has no alerts on, and sees it only when they open the app.';
      else if (n > 0) state.textContent = 'A phone alert went out to the owner or a manager, whoever has alerts on.'; });
    return h('div',{class:'card soft reachowner'}, h('p',{class:'small'}, h('b',null,'Can\'t wait? Text or call '+nm+' too. '), state), num ? h('p',{class:'small'}, h('b',null,'Who to text: '), num) : null,
      h('p',{class:'small reachwords'}, '“'+words+'”'), h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(words, e.currentTarget)},'Copy this text'))); };
  A.phoneAlertsOn = () => { const p = prefs(); return !!(p.push && p.push.length); };
  // The owner hears about it in the app, once per device, until alerts are on or they say no here.
  const askAlerts = () => { const p = prefs(), team = (((S().shifts || {}).team || {})[site()] || []).some(x => x.tier !== 'owner' && !x.left);
    return S().tier === 'owner' && A.myRole === 'owner' && !A.demo && !!A.sb && team && !(p.push && p.push.length) && !p.no; };
  A.afterAll(() => { if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => askAlerts() ? [{t:'Turn on phone alerts, so your team\'s questions reach you', href:'#/alerts', area:'home', hiddenOk:true}] : []); });

  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g,'+').replace(/_/g,'/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
  const enc = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  async function pushSub(){ const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); }
  async function pushOn(kinds){
    if (!pushOk()) return toast('Sign in on this device first. On iPhone or iPad, add the app to the Home Screen first.');
    const r = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (r !== 'granted') return toast('Alerts are blocked for this app. Allow notifications in the device settings, then try again.');
    try {
      const {data, error} = await A.sb.functions.invoke('push-send', {body:{action:'key'}}); if (error || !data || !data.key) throw error || new Error('no key');
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:b64(data.key)});
      const row = {endpoint:sub.endpoint, p256dh:enc(sub.getKey('p256dh')), auth:enc(sub.getKey('auth')), kinds, device:(navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || 'this device'};
      const {error:e2} = await A.sb.from('push_subs').upsert(row, {onConflict:'endpoint'}); if (e2) throw e2;
      put(KEY, Object.assign(prefs(), {push:kinds})); toast('Phone alerts are on, even with the app closed.'); A.route();
    } catch(e){ console.error(e); toast('Could not turn on phone alerts yet. The store\'s setup may not be finished (Settings > Finish setup).'); }
  }
  // This device stops getting phone alerts: its row is deleted while the sign-in still works, and the browser drops the
  // address, so even a row that could not be deleted leads nowhere (push-send removes those). Also run at sign-out, so
  // the next person's phone, or a device that left the team, never shows the store's alerts. Never waits long.
  A.pushStop = async () => {
    const wait = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(ok, ms))]);
    try {
      const reg = 'serviceWorker' in navigator && await wait(navigator.serviceWorker.getRegistration(), 2000);
      const sub = reg && reg.pushManager && await wait(reg.pushManager.getSubscription(), 2000);
      if (sub){ try { await wait(A.sb.from('push_subs').delete().eq('endpoint', sub.endpoint), 4000); } catch(e){ console.error(e); }
        await wait(sub.unsubscribe(), 4000); }
    } catch(e){ console.error(e); }
    if (localStorage.getItem(KEY)) put(KEY, Object.assign(prefs(), {push:null}));
  };
  async function pushOff(){
    await A.pushStop(); toast('Phone alerts off on this device'); A.route();
  }
  function pushCard(lv){
    const mine = PUSH_KINDS.filter(([, , who]) => who.includes(lv)); if (!mine.length) return null;
    const p = prefs(), on = !!(p.push && p.push.length), pick = new Set(on ? p.push : mine.map(([k]) => k));
    const boxes = mine.map(([k, t]) => h('label',{class:'checkrow'}, h('input',{type:'checkbox',checked:pick.has(k),onchange:e => { e.target.checked ? pick.add(k) : pick.delete(k); if (on) pushOn([...pick]); }}), t));
    return h('div',{class:'card'}, h('h2',null, on ? 'Phone alerts are on, even with the app closed' : 'Phone alerts with the app closed'),
      h('p',{class:'small muted'}, 'For the few things that can\'t wait. Only you choose them, for this device only.'), ...boxes,
      h('div',{class:'row'}, on ? h('button',{class:'btn quiet',type:'button',onclick:pushOff},'Turn phone alerts off')
        : h('button',{class:'btn',type:'button',disabled:!pushOk(),onclick:() => pushOn([...pick])},'🔔 Turn on phone alerts'),
        !on && askAlerts() ? h('button',{class:'btn quiet sm noalerts',type:'button',onclick:() => { put(KEY, Object.assign(prefs(), {no:true})); toast('OK. Today won\'t ask on this device again. Your team is told to text or call you.'); A.route(); }},'Not on this device') : null),
      on || lv !== 'owner' ? null : h('p',{class:'small'}, 'Until this is on, a question from your team waits in the app until you open it. No email goes out.'),
      pushOk() ? null : h('p',{class:'small muted'}, A.demo ? 'Not in the demo: these need a signed-in login.' : 'This browser can\'t get alerts with the app closed. On iPhone or iPad, add the app to the Home Screen first (Share > Add to Home Screen).'));
  }

  function view(v){
    v.append(head('This device', 'Alerts', 'Get a notification on this device when something new needs you, and a short summary each morning.'));
    const p = prefs(), lv = level();
    if (!LEAD.includes(lv)){ v.append(h('div',{class:'card'}, h('p',null,'Alerts are for shift leads, managers and the owner. Front desk counts show on the Home buttons.'))); return; }
    const on = p.on && supported() && Notification.permission === 'granted';
    const what = [MGR.includes(lv) ? 'A checklist step reported not done' : null, MGR.includes(lv) ? 'A new team post' : null,
      MGR.includes(lv) ? 'A delivery the front desk checked in' : null, MGR.includes(lv) && A.drawerOn() ? 'A cash drawer over or short' : null, 'A customer order in trouble: paid and not ordered, late, or nobody told them', 'A new "customer wants" note'].filter(Boolean);
    v.append(h('div',{class:'card'}, h('h2',null, on ? 'Alerts are on for this device' : 'Alerts are off for this device'),
      h('p',{class:'small muted'},'You get one when:'), h('ul',null, what.map(t => h('li',null,t))),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',checked:p.morning !== false,onchange:e=>{ put(KEY, Object.assign(prefs(), {morning:e.target.checked})); toast(e.target.checked ? 'Morning summary on' : 'Morning summary off'); }}),
        'Morning summary after 8 AM: what needs you today'),
      h('div',{class:'row'}, on ? h('button',{class:'btn quiet',type:'button',onclick:()=>{ put(KEY, Object.assign(prefs(), {on:false})); toast('Alerts off on this device'); A.route(); }},'Turn alerts off')
        : h('button',{class:'btn',type:'button',onclick:turnOn},'🔔 Turn on alerts'),
        on ? h('button',{class:'btn ghost sm',type:'button',onclick:()=>show({id:'test', title:'Test alert', body:'This is how alerts look on this device.', href:'#/alerts'})},'Send a test') : null),
      h('p',{class:'small muted'},'These come while the app is open or in the background. On iPhone and iPad, add the app to the Home Screen first (Share > Add to Home Screen). Nothing leaves the store\'s own data.')));
    const pc = pushCard(lv); if (pc) v.append(pc);
  }

  A.register({id:'alerts', name:'Alerts', what:'Notifications on each person\'s own device when something new needs them, and a morning summary.', tiers:['lead','manager','owner'],
    views:{alerts:{t:'Alerts', ic:'🔔', render:view, area:'home', group:'This device'}}});

  // check after every sync and once a minute; the first look only takes note of what is already there
  let started = false;
  const tick = () => { if (!started){ started = true; check(!get(SEEN, null)); } else check(false); };
  document.addEventListener('ss-sync', () => setTimeout(tick, 500));
  setInterval(tick, 60000);
  setTimeout(tick, 3000);
  A.alertsCheck = check; // for tests
})();
