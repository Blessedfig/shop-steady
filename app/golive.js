// Finish setup (#/golive, Dec 6 2026, Christian: "Can these be done with less of this?"): one owner screen that checks
// what is already done and walks through only the clicks nobody else can make. No SQL to paste, ever:
//   - GitHub applies every database change and deploys every server function by itself on each merge
//     (.github/workflows/go-live.yml), once two keys are saved in GitHub. That's step 1, done once.
//   - The rest are keys only the owner can get (Shopify app keys, AI key) and Shopify's own "approve" screen.
// It reads public.setup_status() (supabase/setup-status.sql) and the setup-check function (yes/no per key name, never
// the key itself). The Today screen shows a small "Finish setup" card until everything needed is done.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h} = A;
  const S = () => A.state();
  const DB_VERSION = '2026-12-27'; // keep equal to supabase/setup-status.sql
  const GH = 'https://github.com/blessedfig/shop-steady';
  const cfg = window.DESK_CONFIG || {};
  const REF = (/https:\/\/([a-z0-9]+)\.supabase\.co/.exec(cfg.supabaseUrl || '') || [])[1] || 'your-project-ref';
  const ext = (href, text, cls) => h('a',{class:cls || 'btn ghost sm',href,target:'_blank',rel:'noopener'}, text);
  const live = () => !A.demo && !!A.sb;
  const realOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');

  // ---------- reading the status ----------
  let cache = null, loading = null;
  async function load(force){
    if (!live()) return sample();
    if (cache && !force && Date.now() - cache.at < 10 * 60e3) return cache;
    if (loading) return loading;
    loading = (async () => {
      const st = {at:Date.now(), db:null, dbErr:'', fn:null, fnErr:''};
      try { const r = await A.sb.rpc('setup_status'); if (r.error) st.dbErr = r.error.message || 'error'; else st.db = r.data; }
      catch(e){ st.dbErr = String(e && e.message || e); }
      try {
        const r = await A.sb.functions.invoke('setup-check', {body:{}});
        if (r.error){ const s = r.error.context && r.error.context.status; st.fnErr = s === 404 ? 'not-deployed' : (r.error.message || 'error'); }
        else st.fn = r.data;
      } catch(e){ st.fnErr = 'not-deployed'; }
      // No connection is not "not done": nothing is kept, so the next look asks again.
      st.off = !st.db && !st.fn && A.netFail({message:st.dbErr});
      cache = st.off ? null : st; loading = null; return st;
    })();
    return loading;
  }
  // The demo shows a store halfway through, so the screen can be seen without a real database.
  function sample(){
    return {at:Date.now(), sample:true, db:{db_version:DB_VERSION, applied_at:new Date().toISOString(), shopify:{connected:true, shop:'sample-store.myshopify.com', missing_scopes:['read_customers','write_customers','read_discounts','write_discounts']}, two_step_required:false},
      fn:{ok:true, keys:{shopify:{SHOPIFY_CLIENT_ID:true, SHOPIFY_CLIENT_SECRET:true}, ai:{ANTHROPIC_API_KEY:false}, email_orders:{RESEND_API_KEY:false, ORDER_FROM:false}, zoho_watch:{}, gmail_watch:{}, phone:{}}}};
  }
  const allSet = o => !!o && Object.keys(o).length > 0 && Object.values(o).every(Boolean);
  const ownerOnTeam = () => A.teamNow && A.teamNow().some(p => p.tier === 'owner' && !/\(sample\)/.test(p.n) && p.n !== 'Owner');

  // In a store we set up (stores.js), updates, server keys and the AI are ours. Its owner only gets the last two steps.
  const ours = () => !!(window.STUBE && window.STUBE.other);
  const OUR_STEPS = ['auto', 'shopkeys', 'aikey'];
  // Anchor 3 (a01, a03): a store on another register (or none) has no Shopify steps
  const shopReg = () => !A.usesShopify || A.usesShopify();
  const steps = st => allSteps(st).filter(x => !(ours() && OUR_STEPS.includes(x.id)) && (shopReg() || !['shopkeys', 'connect'].includes(x.id)));
  // Each step: done (true), not yet (false) or waiting on step 1 (null).
  function allSteps(st){
    const dbOk = !!st.db && String(st.db.db_version || '') >= DB_VERSION, fnOk = !!st.fn && st.fn.ok;
    const auto = dbOk && fnOk, keys = (st.fn && st.fn.keys) || {}, sh = (st.db && st.db.shopify) || {};
    return [
      {id:'auto', t:'Let GitHub keep the app up to date', done:auto, body:() => autoBody(st, dbOk, fnOk)},
      {id:'shopkeys', t:'Save your Shopify app keys', done:fnOk ? allSet(keys.shopify) : null, body:shopKeysBody},
      {id:'aikey', t:'Save the AI key (Ask a question, receipt reader, shelf count)', done:fnOk ? allSet(keys.ai) : null, body:aiBody},
      {id:'connect', t:sh.connected && (sh.missing_scopes || []).length ? 'Approve Shopify\'s new permissions (once)' : 'Connect Shopify',
        done:st.db ? !!sh.connected && !(sh.missing_scopes || []).length : null, body:() => connectBody(sh)},
      {id:'you', t:'Put yourself on the team with a PIN', done:ownerOnTeam(), body:youBody},
    ];
  }
  // Wave 9 (zv324 #3): GitHub, Supabase and key steps are for a tech helper. The app has no "tech helper" mark,
  // so those steps sit in a "For whoever set up your app" fold, and Today counts only the steps an owner can do.
  const TECH = 'For whoever set up your app';
  const tech = x => OUR_STEPS.includes(x.id);
  const left = st => steps(st).filter(x => !tech(x) && x.done !== true).length;

  // ---------- the step bodies: only the clicks, in order ----------
  const ol = items => h('ol',{class:'small golist'}, items.map(x => h('li',null,x)));
  function copyBtn(text, label){ const b = h('button',{class:'btn ghost sm',type:'button',onclick:() => A.copy(text, b)}, label || 'Copy'); return b; }
  function autoBody(st, dbOk, fnOk){
    const why = !st.db && !st.fn ? null
      : !dbOk ? (st.db ? 'The database is one update behind.' : 'The database hasn\'t had today\'s update yet.')
      : !fnOk ? 'The database is up to date; the server helpers aren\'t deployed yet.' : null;
    return h('div',null,
      h('p',{class:'small'},'Done once, about 3 minutes. After this, every improvement goes live by itself when it\'s merged: no SQL to paste, no code to copy.'),
      why ? h('p',{class:'small'}, h('b',null,'Right now: '), why) : null,
      ol([h('span',null,'In Supabase, make an access token. Name it "GitHub go live" and copy it. ', ext('https://supabase.com/dashboard/account/tokens','Open Supabase tokens')),
          h('span',null,'In GitHub, add a secret named ', h('code',null,'SUPABASE_ACCESS_TOKEN'),' ', copyBtn('SUPABASE_ACCESS_TOKEN','Copy name'),' and paste the token as its value. ', ext(GH+'/settings/secrets/actions/new','Open GitHub secrets')),
          h('span',null,'Add one more secret: name ', h('code',null,'SUPABASE_PROJECT_REF'),' ', copyBtn('SUPABASE_PROJECT_REF','Copy name'),', value ', h('code',null,REF),' ', copyBtn(REF,'Copy value'),'.'),
          h('span',null,'Run it once: open Go live, tap Run workflow, then Run workflow again. It takes about 3 minutes. ', ext(GH+'/actions/workflows/go-live.yml','Open Go live')),
          'Come back here and tap Check again.']));
  }
  function shopKeysBody(){
    return h('div',null, h('p',{class:'small'},'Your store\'s own private Shopify app. The keys go in Supabase only, never in the app or a chat.'),
      ol([h('span',null,'Open the Shopify Dev Dashboard (same Shopify login), open Downtown Stube under Apps, or Create app with that name. ', ext('https://dev.shopify.com/dashboard','Open Dev Dashboard')),
          h('span',null,'Under Versions, the App URL and Redirect URL must both be ', h('code',{style:'word-break:break-all'}, (cfg.supabaseUrl || '').replace(/\/$/,'')+'/functions/v1/shopify-auth'),' ', copyBtn((cfg.supabaseUrl || '').replace(/\/$/,'')+'/functions/v1/shopify-auth'),'.'),
          'On the app\'s Overview, copy the Client ID and the Client secret.',
          h('span',null,'In Supabase secrets, add ', h('code',null,'SHOPIFY_CLIENT_ID'),' and ', h('code',null,'SHOPIFY_CLIENT_SECRET'),', then Save. ', ext(A.SUPA.secrets(),'Open Supabase secrets'))]));
  }
  function aiBody(){
    return h('div',null, h('p',{class:'small'},'One key turns on every helper that reads or writes for you. It is billed by use; the app caps each person per day.'),
      ol([h('span',null,'Create a key in the Claude Console and copy it. ', ext('https://console.anthropic.com/settings/keys','Open Claude Console')),
          h('span',null,'In Supabase secrets, add ', h('code',null,'ANTHROPIC_API_KEY'),' with that key, then Save. ', ext(A.SUPA.secrets(),'Open Supabase secrets'))]));
  }
  function connectBody(sh){
    const re = sh.connected && (sh.missing_scopes || []).length;
    return h('div',null,
      h('p',{class:'small'}, re ? 'Shopify is connected, but rewards and customer memory need two more permissions (customers, discounts). Connect once more and tap Install; nothing else changes.'
        : 'Type your shop\'s name in Shopify (the word after /store/ when you\'re signed in at admin.shopify.com) and tap Connect. Shopify asks you to approve (it may ask for your passkey: that\'s just your Shopify sign-in), then sends you back.'),
      h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/shopify'}, re ? 'Reconnect Shopify' : 'Connect Shopify')));
  }
  function youBody(){
    return h('div',null, h('p',{class:'small'},'So you can clock in, sign checklists and use the store tablet. Your name and a 4 to 6 digit PIN.'),
      h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/start'},'Add me'), h('a',{class:'btn ghost sm',href:'#/team'},'Open Team')));
  }

  // ---------- the screen ----------
  function view(v){
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'},'Owner · '+A.site().name), h('h1',null,'Finish setup'),
      h('p',{class:'muted'},'What\'s done is ticked. Only the clicks nobody else can make are left, in order.'),
      h('p',{class:'small'}, h('a',{href:'#/easysetup'},'Set up rules, hours and limits in one tap'))));
    if (!realOwner()){ v.append(A.needLevel('owner','Finish setup')); return; }
    const box = h('div',null, h('div',{class:'card'}, h('p',{class:'muted'},'Checking…')));
    v.append(box);
    const draw = st => {
      box.replaceChildren();
      const list = steps(st).filter(x => !tech(x)), techList = steps(st).filter(tech), n = list.filter(x => x.done !== true).length;
      const techLeft = techList.filter(x => x.done !== true).length;
      if (st.off) box.append(A.offCard({what:'Checking your setup', by:'nothing to do. Steps that are done stay done, and the store works without this screen.', retry:async () => draw(await load(true))}));
      if (st.sample) box.append(h('p',{class:'small muted'},'Sample: in your store this screen checks the real database and keys.'));
      box.append(h('div',{class:'card'+(n ? '' : ' ok')},
        h('h2',null, st.off ? 'Your steps' : n ? n+' step'+(n > 1 ? 's' : '')+' left for you' : 'All set for you.'),
        !n && techLeft ? h('p',{class:'small'},'Whoever set up your app still has '+techLeft+' step'+(techLeft > 1 ? 's' : '')+' (below). The store works without them.') : null,
        ours() ? h('p',{class:'small'}, 'The database, updates and AI are already set up for you. You need no account for any of them.') : null,
        // w30 (a01): one plain line on where records live (sync.js saves them on the server; the server keeps no backups)
        live() ? h('p',{class:'small gosafe'}, 'Your store\'s records are saved on '+(ours() ? 'our' : 'your store\'s')+' server, so every signed-in phone sees them. ', h('a',{href:'#/backups'},'Download a copy'),' is an extra copy for you.') : null,
        st.db && st.db.applied_at ? h('p',{class:'small muted'},'Database last updated '+A.fmtTime(st.db.applied_at)+'.') : null,
        h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async e => { e.target.disabled = true; e.target.textContent = 'Checking…'; draw(await load(true)); }},'Check again'))));
      let open = false;
      const stepCard = (x, i) => {
        const mark = x.done === true ? '✅' : x.done === null ? '⏳' : '⬜';
        const first = x.done === false && !open; if (first) open = true;
        const d = h('details',{class:'card gostep', open:first || null},
          h('summary',null, h('span',{'aria-hidden':'true'}, mark+' '), h('b',null,(i+1)+'. '+x.t),
            h('span',{class:'sr'}, x.done === true ? ' (done)' : x.done === null ? ' (can\'t check yet)' : ' (to do)')));
        if (x.done === true) d.append(h('p',{class:'small muted'},'Done.'));
        else { if (x.done === null) d.append(h('p',{class:'small muted'},st.off ? 'Can\'t check this one without the internet.' : ours() ? 'We can\'t check this one right now.' : 'This one can be checked once the first step for whoever set up your app is done.')); d.append(x.body()); }
        return d;
      };
      list.forEach((x, i) => box.append(stepCard(x, i)));
      // w23 (a01, a05, a06): server and tool details from other screens (invite, backups, bank link) live here only
      // a store we set up for the owner has nobody else to read them: no tool or account names there
      const notes = ours() ? [] : (A.techNotes || []).map(x => h('details',{class:'card technote'}, h('summary',null, h('b',null,x.t)), x.body()));
      if (techList.length || notes.length) { open = true; // never open a tech step by itself
        box.append(h('details',{class:'card techfold'}, h('summary',null, h('b',null,TECH),
          h('span',{class:'small muted'},' · '+(techLeft ? techLeft+' of '+techList.length+' left' : techList.length ? 'all done' : 'notes')+'. You can skip these.')),
          ...techList.map(stepCard), ...notes,
          ours() ? null : h('p',{class:'small'},'Optional: email purchase orders to vendors needs ', h('code',null,'RESEND_API_KEY'),' and ', h('code',null,'ORDER_FROM'),' in ', ext(A.SUPA.secrets(),'Supabase secrets','linkbtn'),'.'))); }
      const extras = st.fn && st.fn.keys || {};
      box.append(h('details',{class:'card'}, h('summary',null, h('b',null,'Optional, any time')),
        h('ul',{class:'small'},
          h('li',null, (st.db && st.db.two_step_required ? '✅ ' : '⬜ '), h('a',{href:'#/safety'},'Two-step sign-in'),' for everyone (recommended once the team is signed in).'),
          ours() ? null : h('li',null, (allSet(extras.email_orders) ? '✅ ' : '⬜ '), 'Email purchase orders to vendors (one key, set by whoever set up your app).'),
          h('li',null, (allSet(extras.zoho_watch) || allSet(extras.gmail_watch) ? '✅ ' : '⬜ '), h('a',{href:'#/mailwatch'},'Email watch'), ours() ? ': paste an order or bill email and the app reads it.' : ' for order and bill emails (Zoho or Gmail keys).'))));
    };
    load().then(draw, () => draw({db:null, fn:null}));
  }

  // Today: a small card until the needed steps are done (signed-in owner only; nothing in the demo).
  A.goliveCard = v => {
    if (!live() || !realOwner() || A.myRole !== 'owner') return;
    if (A.quickStartLeft && A.quickStartLeft()) return; // w36 (a02): one count on Today: the quick start's step first
    const slot = h('div'); v.append(slot);
    load().then(st => { const n = st.off ? 0 : left(st); if (!n) return;
      slot.append(h('div',{class:'card qsstart'}, h('h2',null,'Finish setup: '+n+' step'+(n > 1 ? 's' : '')+' left'),
        h('p',null,'A few one-time steps only you can do.'),
        h('div',{class:'row'}, h('a',{class:'btn',href:'#/golive'},'Show me')))); }, () => {});
  };
  A.golive = {load, steps, DB_VERSION};

  A.register({id:'setup', name:'Setup', what:'Location name, business type and role names.', tiers:['owner'],
    views:{golive:{t:'Finish setup', ic:'✅', render:view, area:'settings', group:'This store'}}});
})();
