// Shopify (store manager and owner): the live link with the store's Shopify.
//   - Status: connected or not, when it last synced (a timer syncs every 15 minutes; "Sync now" runs one at once).
//   - Sales by day, top sellers of the last 30 days with what is left on the shelf, and stock value insights.
//   - Online store: the owner's rules for what shows on the website (in stock with a buffer, photo, ISBN, ships);
//     the app switches products on and off for the Online Store and every change can be undone.
//   - Changes for Shopify: a manager proposes a new cost or vendor for an item; nothing goes to Shopify until the
//     owner taps "Send to Shopify". Each change shows whether it worked.
// The Shopify access token never reaches this page: it stays in the database, readable only by the server functions.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money} = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner');
  const MSG = {connected:'Shopify is connected. The first sync starts now; products can take a few minutes.',
    'bad-signature':'Shopify\'s answer could not be verified. Try Connect again.', expired:'That approval took too long or was started twice. Tap Connect again.',
    'different-shop':'This store is already connected to another Shopify shop. To change it, tap Connect here first.', 'token-failed':'Shopify did not hand over access. Check the app\'s settings and try again.', 'not-configured':'The app\'s Shopify keys are not saved in Supabase yet (secrets SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET, from the Shopify app\'s settings).'};

  async function call(fn, body){
    const {data, error} = await A.sb.functions.invoke(fn, {body});
    if (error) await A.fnThrow(fn, error, null, MSG);
    return data;
  }
  // Products can load page by page (Shopify's fast export needs a switch most owners never see): keep asking for the next
  // pages while this screen is open. Leaving is fine: the 15-minute timer carries on from the same place.
  async function sync(action, btn){
    let r = await call('shopify-sync',{action});
    for (let i = 0; r.more && r.ok && btn.isConnected && i < 80; i++){
      btn.textContent = 'Loading products… '+Number(r.loaded || 0).toLocaleString()+' so far';
      r = await call('shopify-sync',{action:'products'});
    }
    toast((r.notes||[]).join(' · ') || 'Done'); if (btn.isConnected) A.route();
  }
  // The last run in plain words; older runs saved Shopify's raw answer.
  const plainNote = n => /bulkOperationRunQuery/.test(n || '') ? 'Shopify turned down the fast product export. Tap Refresh all products: the app now loads them another way.' : (n || '');
  const busy = async (btn, label, work) => { const t = btn.textContent; btn.disabled = true; btn.textContent = label;
    try { await work(); } catch(e){ A.errToast(e, 'Did not work: '); } finally { btn.disabled = false; btn.textContent = t; } };
  const ago = at => { if (!at) return 'never'; const m = Math.round((Date.now() - new Date(at))/60000);
    return m < 1 ? 'just now' : m < 60 ? m+' min ago' : m < 1440 ? Math.round(m/60)+' h ago' : A.fmtDate(at); };

  const render = v => draw(v).catch(e => v.append(h('div',{class:'card'}, h('p',null,'Could not load Shopify data: '+e.message))));
  async function draw(v){
    v.append(head('Store manager and owner', 'Shopify', 'Sales and stock come in from Shopify every 15 minutes. Changes to Shopify wait for the owner.'), onlineLine());
    if (A.demo || !A.sb){ v.append(h('div',{class:'card'}, h('p',null,'Shopify works in the signed-in app, not the demo.'), S().tier === 'owner' ? guideLink() : null)); return; }
    const p = A.param(); if (p){ v.append(p === 'not-configured' ? A.whyCard('Shopify keys are missing', MSG[p], [['Open Supabase secrets', A.SUPA.secrets()]]) : h('div',{class:'card'}, h('p',null, MSG[p] || p))); history.replaceState(null,'',location.pathname+'#/shopify'); }
    const box = h('div',null, h('p',{class:'muted'},'Loading…')); v.append(box);
    const sr = await A.sb.rpc('shopify_status'), st = sr.data;
    box.textContent = '';
    if (sr.error){ box.append(h('div',{class:'card warn why'}, h('h2',null,'Shopify isn\'t set up in the database yet'),
      h('p',null,'Run supabase/go-live.sql (or shopify.sql) once in Supabase, then reload.', A.sqlLinks('go-live.sql')), h('p',{class:'small muted'}, sr.error.message))); return; }
    box.append(statusCard(st));
    if (!st || !st.connected) return;
    const [days, sellers, sum, changes, online, recent] = await Promise.all([
      A.sb.from('shopify_sales_day').select('*').order('day',{ascending:false}).limit(14),
      A.sb.from('shopify_sellers_30').select('*').order('qty30',{ascending:false}).limit(200),
      A.sb.rpc('shopify_stock_summary'),
      A.sb.from('shopify_changes').select('*').in('status',['pending','failed']).order('id',{ascending:false}).limit(100),
      A.sb.rpc('online_review'),
      A.sb.from('online_changes').select('*').order('id',{ascending:false}).limit(30)]);
    box.append(salesCard(days.data || []), insightsCard(sum.data, sellers.data || []), reorderCard(sellers.data || []), sellersCard(sellers.data || []), changesCard(changes.data || []));
    if (!online.error && online.data) box.append(onlineCard(online.data, recent.data || []));
  }

  // fixp14 (p31): online orders, pickup and delivery are Shopify's; one line says so and opens the page that says what
  // this app sees of them. The full Connect steps open on their own page: the same steps folded three deep under
  // "For whoever set up the app" opened "empty" twice on a phone.
  const onlineLine = () => h('p',{class:'small onlineline'}, '🛒 Online orders, pickup in store and local delivery are set up and handled in Shopify. ', h('a',{href:'#/guide/online'},'What this app sees of them ›'));
  const guideLink = () => h('p',{class:'small shopguide'}, h('a',{href:'#/guide/shopify'},'Connect Shopify, step by step, with pictures ›'));
  function statusCard(st){
    const c = h('div',{class:'card'}, h('h2',null,'Connection'));
    if (st && st.connected){
      c.append(h('p',null, h('span',{class:'chip calm'},'Connected'), ' '+st.shop),
        h('p',{class:'small muted'}, (st.variants||0)+' products and variants · products refreshed '+ago(st.full_at)+' · sales checked '+ago(st.orders_at)+(st.bulk_running ? ' · products still loading' : '')));
      if (st.last) c.append(h('p',{class:'small',style:'overflow-wrap:anywhere'}, st.last.ok ? '' : h('span',{class:'chip red'},'Problem'), ' Last run '+ago(st.last.at)+': '+plainNote(st.last.note)));
      const b1 = h('button',{class:'btn sm',type:'button'},'Sync now'), b2 = h('button',{class:'btn quiet sm',type:'button'},'Refresh all products');
      b1.onclick = () => busy(b1, 'Syncing…', () => sync('sync', b1));
      b2.onclick = () => busy(b2, 'Starting…', () => sync('full', b2));
      c.append(h('div',{class:'row'}, b1, b2));
      if (isOwner()) c.append(h('details',null, h('summary',{class:'small'},'Reconnect'), connectForm(st.shop)));
    } else {
      c.append(h('p',null,'Not connected yet.'));
      // anchor 24 (a08): a login below owner reads "Ask the owner to connect this": no database line, no setup steps.
      // An owner on "View as" gets the one-tap switch back (needLevel).
      if (isOwner()) c.append(connectForm(st && st.shop));
      else if (A.myRole && A.myRole !== 'owner') c.append(h('p',{class:'why small'},'Connecting Shopify is for the owner. Ask the owner to connect this.'));
      else c.append(A.needLevel('owner','Connecting Shopify',{inline:true, open:true}));
    }
    return c;
  }
  // Plain words first (Dec 10: ".myshopify.com address" was jargon for a new owner). Takes the shop's Shopify name,
  // a Shopify admin link (admin.shopify.com/store/NAME) or the old name.myshopify.com form; returns name.myshopify.com,
  // or '' for the shop's own web address (Shopify can't connect with that one).
  function shopAddress(v){
    let x = String(v || '').trim().toLowerCase().replace(/^https?:\/\//,'');
    const adm = x.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/); if (adm) return adm[1] + '.myshopify.com';
    x = x.replace(/[/?#].*$/,'');
    if (/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(x)) return x;
    if (/^[a-z0-9][a-z0-9-]*$/.test(x)) return x + '.myshopify.com';
    return '';
  }
  A.shopAddress = shopAddress;
  function connectForm(shop){
    const inp = h('input',{type:'text',value:(shop || '').replace(/\.myshopify\.com$/,''),placeholder:'Paste the address here, or type the name','aria-label':'Your shop\'s name in Shopify',autocomplete:'off',autocapitalize:'none',spellcheck:'false'});
    const b = h('button',{class:'btn',type:'button'},'Connect Shopify');
    b.onclick = () => busy(b, 'Opening Shopify…', async () => { const sh = shopAddress(inp.value);
      if (!sh) throw new Error(inp.value.trim() ? OWN_ADDRESS : 'Put in your shop\'s name from Shopify first. Step 1 shows where it is.');
      const r = await call('shopify-auth',{action:'start', shop:sh}); if (!r.url) throw new Error(r.hint || r.error || 'no link'); location.href = r.url; });
    // Dec 28 (Christian, on the live app): "It's not clear where to find that info." So the form itself shows where the
    // name is, for a computer and for a phone, and says back what it understood before anyone taps Connect.
    const said = h('p',{class:'small shopsaid', role:'status'});
    const check = () => { const sh = shopAddress(inp.value), typed = inp.value.trim();
      said.className = 'small shopsaid' + (sh ? ' ok' : typed ? ' no' : '');
      said.replaceChildren(...(sh ? ['✓ Your shop\'s name is ', h('b',null, sh.replace('.myshopify.com','')), '. Now tap Connect Shopify.'] : typed ? [OWN_ADDRESS] : [])); };
    inp.addEventListener('input', check); check();
    return h('div',{class:'shopform'},
      h('h3',null,'1. Find your shop\'s name in Shopify'), whereIsName(),
      h('h3',null,'2. Put it here'), h('div',{class:'row'}, inp, b), said,
      h('p',{class:'small muted'},'Shopify asks you to approve. Then you come back here.'),
      whereToFind(), guideLink());
  }
  const OWN_ADDRESS = 'That is not the name Shopify needs. Your shop\'s own web address won\'t work here. Use the word after /store/ shown in step 1.';
  // Two ways to see the name, each with a picture. The one that fits the device in your hand comes first and open.
  function whereIsName(){
    const mark = t => h('mark',null, t);
    const bar = h('div',{class:'shopbar', role:'img', 'aria-label':'Picture of a browser address bar: admin.shopify.com/store/your-shop-name. The last part is marked as the name you need.'},
      h('span',{class:'shopbar-url'}, 'admin.shopify.com/store/', mark('your-shop-name')), h('span',{class:'shopbar-tip'}, 'The yellow part is your shop\'s name.'));
    const list = h('div',{class:'shopbar', role:'img', 'aria-label':'Picture of the Domains screen in the Shopify app: one address ends in .myshopify.com. The part before the dot is marked as the name you need.'},
      h('span',{class:'shopbar-head'}, 'Domains'), h('span',{class:'shopbar-url'}, mark('your-shop-name'), '.myshopify.com'), h('span',{class:'shopbar-tip'}, 'The yellow part is your shop\'s name.'));
    const computer = open => h('details',{class:'shopway', open}, h('summary',null, h('b',null,'On a computer')),
      h('p',{class:'small'},'Open Shopify and sign in. Look at the address at the very top of the window. Copy the whole address, or just the yellow part.'),
      bar, h('p',null, h('a',{class:'btn quiet sm', href:'https://admin.shopify.com', target:'_blank', rel:'noopener'},'Open my Shopify ↗')));
    const phone = open => h('details',{class:'shopway', open}, h('summary',null, h('b',null,'On a phone or tablet')),
      h('p',{class:'small'},'Open the Shopify app (not the register app). Tap the menu, then Settings, then Domains. Look for the address that ends in .myshopify.com.'),
      list);
    const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    return h('div',null, touch ? [phone(true), computer(false)] : [computer(true), phone(false)]);
  }
  // When Connect fails: the one-time app keys Supabase needs, and the sign-in check that ran out.
  function whereToFind(){
    const fn = ((window.DESK_CONFIG || {}).supabaseUrl || 'https://YOUR-PROJECT.supabase.co').replace(/\/$/,'') + '/functions/v1/shopify-auth';
    const ol = items => h('ol',{class:'small'}, items.map(x => h('li',null,x)));
    return h('details',{class:'card',style:'margin-top:.75rem'}, h('summary',null, h('b',null,'Connect didn\'t work?')),
      // anchor 24 (a08): the one-time keys and server steps sit in the "For whoever set up the app" fold
      (A.devFold || (x => h('div',null,x)))(h('div',null,
      h('h3',null,'If Connect says "Shopify keys are not saved"'),
      h('p',{class:'small muted'},'One-time setup: Downtown Stube talks to your store through a private Shopify app that only your store uses.'),
      ol(['In Shopify on a computer, go to Settings > Apps and click Develop apps (then Build apps in Dev Dashboard if it asks). Open Downtown Stube, or click Create app and name it that.',
          h('span',null,'Open Versions, then the Active version. "Allowed redirection URL(s)" must include: ', h('code',{style:'word-break:break-all'},fn), ' On a new app, put the same address in App URL. If not right, click Create version, fix it and click Release.'),
          'Open the app\'s Settings. Under Credentials, copy the Client ID and the Client secret.',
          'New app only: a new version also needs the list of Scopes (the step by step guide linked below this box has it to copy). Then in Settings > Access requests, next to Protected customer data access, click Manage, pick the customer data the app uses and click Request access. Shopify says yes right away.',
          'In Supabase, go to Edge Functions > Secrets. Add SHOPIFY_CLIENT_ID (the Client ID) and SHOPIFY_CLIENT_SECRET (the Client secret), then Save.',
          'Optional, for a very large store: in the Dev Dashboard, open the app\'s Settings > Access requests and click Enable bulk queries. Products then load faster; without it the app loads them page by page.',
          'Come back here and tap Connect Shopify. Shopify shows Install app. Tap it.']),
      h('h3',null,'If it comes back "took too long or was started twice"'),
      h('p',{class:'small muted'},'The server could not save the sign-in check, usually because the latest database update hasn\'t run. ', h('a',{href:'#/golive'},'Open Finish setup'),', then tap Connect again.'),
      h('p',{class:'small muted'},'Never paste the Secret into the app, an email or a chat. It only goes in Supabase Secrets.')), 'Shopify keys, one time'));
  }

  function salesCard(days){
    const c = h('div',{class:'card'}, h('h2',null,'Sales by day'));
    if (!days.length) return c.append(h('p',{class:'muted'},'No sales synced yet.')), c;
    const max = Math.max(...days.map(d => Number(d.net)||0), 1);
    c.append(h('table',{class:'tbl'}, h('thead',null,h('tr',null, h('th',null,'Day'), h('th',null,'Orders'), h('th',null,'Items'), h('th',null,'Sales'), h('th',null,'Cash'), h('th',null,''))),
      h('tbody',null, days.map(d => h('tr',null, h('td',null,A.fmtDate(d.day)), h('td',null,String(d.orders)), h('td',null,String(d.units)), h('td',null,money(d.net)), h('td',null,money(d.cash_net)),
        h('td',null, h('span',{class:'bar',style:'display:inline-block;height:.6rem;border-radius:3px;background:var(--accent,#c9a227);width:'+Math.round(80*(Number(d.net)||0)/max)+'px'})))))));
    c.append(h('p',{class:'small muted'},'Sales are after discounts and before tax; cancelled orders left out.'));
    return c;
  }

  function insightsCard(s, sellers){
    const c = h('div',{class:'card'}, h('h2',null,'What the numbers say'));
    if (!s) return c.append(h('p',{class:'muted'},'Stock numbers come after the first product sync.')), c;
    const tips = [];
    tips.push(h('li',null, h('b',null, money(s.value_cost)), ' tied up in stock at cost ('+s.units+' items, '+money(s.value_retail)+' at retail).'));
    if (s.unsold_60) tips.push(h('li',null, h('b',null, s.unsold_60+' items'), ' in stock with no sale in 60 days, worth '+money(s.unsold_60_cost)+' at cost. Candidates for a sale table, returns to the publisher, or no reorder.'));
    if (s.no_cost) tips.push(h('li',null, h('b',null, s.no_cost+' items'), ' in stock have no cost in Shopify, so margins and the stock value miss them. Receiving fills costs in; you can also propose them below.'));
    if (s.negative) tips.push(h('li',null, h('b',null, s.negative+' items'), ' show negative stock: sold more than Shopify thought you had. Count those first.'));
    const low = sellers.filter(x => x.qty30 >= 2 && (x.available ?? 0) <= Math.ceil(x.qty30/4));
    if (low.length) tips.push(h('li',null, h('b',null, low.length+' good sellers'), ' have a week or less of stock left at the pace of the last 30 days (list below).'));
    c.append(h('ul',null, tips));
    return c;
  }
  function reorderCard(sellers){
    const low = sellers.filter(x => x.qty30 >= 2 && (x.available ?? 0) <= Math.ceil(x.qty30/4)).slice(0, 30);
    const c = h('div',{class:'card'}, h('h2',null,'Reorder soon'));
    if (!low.length) return c.append(h('p',{class:'muted'},'Nothing selling fast is running low.')), c;
    c.append(h('p',{class:'small muted'},'Sold 2 or more in 30 days and a week or less left. Suggested: enough for about a month.'));
    c.append(h('table',{class:'tbl'}, h('thead',null,h('tr',null, h('th',null,'Item'), h('th',null,'Vendor'), h('th',null,'Sold 30d'), h('th',null,'Left'), h('th',null,'Order'))),
      h('tbody',null, low.map(x => h('tr',null, h('td',null, x.title, x.barcode ? h('div',{class:'small muted'},x.barcode) : null), h('td',null,x.vendor || '—'),
        h('td',null,String(x.qty30)), h('td',null,String(x.available ?? '—')), h('td',null, h('b',null, String(Math.max(1, x.qty30 - Math.max(0, x.available||0))))))))));
    return c;
  }
  function sellersCard(sellers){
    const c = h('div',{class:'card'}, h('h2',null,'Top sellers, last 30 days'));
    if (!sellers.length) return c.append(h('p',{class:'muted'},'No sales synced yet.')), c;
    c.append(h('table',{class:'tbl'}, h('thead',null,h('tr',null, h('th',null,'Item'), h('th',null,'Sold'), h('th',null,'Sales'), h('th',null,'Left'))),
      h('tbody',null, sellers.slice(0, 15).map(x => h('tr',null, h('td',null,x.title), h('td',null,String(x.qty30)), h('td',null,money(x.net30)), h('td',null,String(x.available ?? '—')))))));
    return c;
  }

  // ---------- changes for Shopify ----------
  function changesCard(list){
    const c = h('div',{class:'card'}, h('h2',null,'Changes for Shopify'),
      h('p',{class:'small muted'}, 'Find a product and change its price, cost, barcode or vendor. '+(isOwner() ? 'Your changes go straight to Shopify; changes from managers wait here for you.' : 'The owner approves them before they reach Shopify.')));
    const pending = list.filter(x => x.status === 'pending');
    if (list.length) c.append(h('div',{class:'list'}, list.map(x => h('div',{class:'item'},
      h('span',{class:'small muted'}, h('b',null, ({cost:'Cost', vendor:'Vendor', stock:'Stock', barcode:'Barcode', price:'Price', type:'Product type', tracked:'Track stock'})[x.kind] || x.kind), ' · '+(x.note || '#'+x.variant_id)+' · '+(x.created_by || '')),
      h('p',null, (x.old_value ?? '—')+' → ', h('b',null, x.new_value)),
      x.status === 'failed' ? h('p',{class:'small'}, h('span',{class:'chip red'},'Failed'), ' '+(x.error || '')) : null,
      h('div',{class:'row'}, h('button',{class:'linkbtn small',type:'button',onclick:async()=>{ const r = await A.sb.from('shopify_changes').update({status:'dropped'}).eq('id',x.id); if (r.error) toast(r.error.message); A.route(); }},'Drop'))))));
    else c.append(h('p',{class:'muted'},'Nothing waiting.'));
    if (isOwner() && pending.length){
      const b = h('button',{class:'btn',type:'button'},'Send '+pending.length+' to Shopify');
      b.onclick = () => busy(b, 'Sending…', async () => { const r = await call('shopify-sync',{action:'apply', ids:pending.map(x => x.id)}); toast(r.applied+' sent'+(r.failed ? ', '+r.failed+' failed' : '')); A.route(); });
      c.append(h('div',{class:'row'}, b));
    }
    c.append(h('details',{open:true}, h('summary',null,'Change a product (price, cost, barcode, vendor)'), proposeForm()));
    return c;
  }
  function proposeForm(){
    const q = h('input',{type:'search',placeholder:'Title, ISBN, barcode or SKU','aria-label':'Find an item'}), out = h('div',{class:'list'});
    let t = null;
    q.oninput = () => { clearTimeout(t); t = setTimeout(find, 300); };
    async function find(){
      const s = q.value.trim().replace(/[%,()]/g,' '); out.textContent = ''; if (s.length < 3) return;
      const r = await A.sb.from('shopify_variants').select('variant_id,inventory_item_id,product_title,variant_title,vendor,barcode,sku,price,available').neq('status','ARCHIVED')
        .or('product_title.ilike.%'+s+'%,barcode.eq.'+s+',sku.eq.'+s).limit(10);
      if (r.error) return out.append(h('p',{class:'small'}, r.error.message));
      const costs = {}; const ids = (r.data||[]).map(x => x.inventory_item_id).filter(Boolean);
      if (ids.length){ const c = await A.sb.from('shopify_costs').select('*').in('inventory_item_id', ids); (c.data||[]).forEach(x => costs[x.inventory_item_id] = x.cost); }
      (r.data||[]).forEach(x => out.append(item(x, costs[x.inventory_item_id])));
      if (!(r.data||[]).length) out.append(h('p',{class:'small muted'},'No match.'));
    }
    function item(x, cost){
      const name = x.product_title+(x.variant_title && x.variant_title !== 'Default Title' ? ' · '+x.variant_title : '');
      const num = v => v === '' || v == null ? null : Number(v);
      const f = {
        price: h('input',{type:'number',step:'0.01',min:'0',value:x.price ?? '','aria-label':'Price for '+name}),
        cost: h('input',{type:'number',step:'0.01',min:'0',value:cost ?? '','aria-label':'Cost per item for '+name}),
        barcode: h('input',{type:'text',inputmode:'numeric',value:x.barcode || '','aria-label':'Barcode for '+name}),
        vendor: h('input',{type:'text',value:x.vendor || '','aria-label':'Vendor for '+name})};
      const margin = h('p',{class:'small muted'});
      const showMargin = () => { const p = num(f.price.value), c = num(f.cost.value);
        margin.textContent = p > 0 && c != null ? 'Margin '+Math.round(100*(p-c)/p)+'% ('+money(p-c)+' an item)' : ''; };
      f.price.oninput = f.cost.oninput = showMargin; showMargin();
      const save = h('button',{class:'btn sm',type:'button'}, isOwner() ? 'Save to Shopify' : 'Send to the owner');
      save.onclick = () => busy(save, 'Saving…', async () => {
        const rows = [];
        const p = num(f.price.value), c = num(f.cost.value), b = f.barcode.value.trim().replace(/[\s-]/g,''), v = f.vendor.value.trim();
        if (p != null && p !== Number(x.price)) { if (!(p > 0)) throw new Error('Price must be more than 0'); rows.push({kind:'price', old:x.price, val:p.toFixed(2)}); }
        if (c != null && c !== Number(cost)) { if (c < 0) throw new Error('Cost cannot be below 0'); rows.push({kind:'cost', old:cost, val:c.toFixed(2)}); }
        if (b !== (x.barcode || '')) { if (b && !/^[0-9A-Za-z]{4,40}$/.test(b)) throw new Error('That barcode has odd characters'); rows.push({kind:'barcode', old:x.barcode, val:b}); }
        if (v && v !== (x.vendor || '')) rows.push({kind:'vendor', old:x.vendor, val:v});
        if (!rows.length) return toast('Nothing changed');
        const r = await A.sb.from('shopify_changes').insert(rows.map(o => ({kind:o.kind, variant_id:x.variant_id, old_value:o.old == null ? null : String(o.old), new_value:o.val, note:name}))).select('id');
        if (r.error) throw new Error(r.error.message);
        if (isOwner()){ const a = await call('shopify-sync',{action:'apply', ids:(r.data||[]).map(y => y.id)}); toast(a.applied+' saved to Shopify'+(a.failed ? ', '+a.failed+' failed (see Changes)' : '')); }
        else toast('Sent to the owner');
        A.route(); });
      const fld = (label, el) => h('label',{class:'small',style:'display:grid;gap:.2rem;min-width:0'}, label, el);
      return h('div',{class:'item'}, h('b',null,name), h('span',{class:'small muted'}, (x.available ?? '—')+' on hand'+(x.sku ? ' · SKU '+x.sku : '')),
        h('div',{class:'mapgrid'}, fld('Price', f.price), fld('Cost per item', f.cost), fld('Barcode', f.barcode), fld('Vendor', f.vendor)),
        margin, h('div',{class:'row'}, save));
    }
    return h('div',null, q, out);
  }

  // ---------- online store: only what passes the rules shows on the website ----------
  function onlineCard(o, recent){
    const r = o.rules || {};
    const c = h('div',{class:'card'}, h('h2',null,'Online store'),
      h('p',{class:'small muted'},'Every product stays on the register. The website only shows a product that passes these rules, so customers can\'t order what isn\'t on the shelf or shouldn\'t ship. Tag a product "online" in Shopify to always show it (with 1 or more), or "not-online" to never show it.'));
    if (!o.connected_channel) c.append(h('p',null, h('span',{class:'chip red'},'Needs permission'), ' Connect Shopify again (Connection > Reconnect) so the app may switch products on and off for the Online Store.'));
    c.append(h('p',null, h('b',null, String(o.want)), ' of '+o.products+' products pass the rules · ', h('b',null, String(o.online)), ' online now'));
    if (o.known) c.append(h('p',null, h('b',null, String(o.to_hide)), ' to hide and ', h('b',null, String(o.to_show)), ' to show ',
      h('span',{class:'chip '+(r.enabled ? (r.auto ? 'calm' : '') : '')}, !r.enabled ? 'Rules off: nothing changes' : r.auto ? 'Runs on its own after each sync' : 'Applies when the owner taps')));
    else c.append(h('p',{class:'small muted'},'Which products are online now shows after the next product export.'));
    const reasons = Object.entries(o.reasons || {}).sort((a,b) => b[1]-a[1]);
    if (reasons.length) c.append(h('ul',{class:'small'}, reasons.map(([k,n]) => h('li',null, n+' online now but '+k.toLowerCase()))));
    const list = (title, rows, withWhy) => rows.length ? h('details',null, h('summary',{class:'small'}, title+' (first '+rows.length+')'),
      h('table',{class:'tbl'}, h('tbody',null, rows.map(x => h('tr',null, h('td',null, x.title), h('td',{class:'small muted'}, x.vendor || ''), h('td',null, String(x.available)), withWhy ? h('td',{class:'small'}, x.reason) : null))))) : null;
    c.append(list('Would hide', o.hide_sample || [], true), list('Would show', o.show_sample || [], false));
    if (isOwner()){
      const f = {
        enabled: h('input',{type:'checkbox'}), auto: h('input',{type:'checkbox'}),
        min_available: h('input',{type:'number',min:'1',step:'1',value:String(r.min_available ?? 2),style:'max-width:5rem'}),
        need_photo: h('input',{type:'checkbox'}), need_isbn: h('input',{type:'checkbox'}),
        skip_vendors: h('textarea',{rows:'2'}), skip_types: h('textarea',{rows:'2'}), skip_tags: h('textarea',{rows:'2'}), skip_categories: h('textarea',{rows:'2'})};
      ['enabled','auto','need_photo','need_isbn'].forEach(k => f[k].checked = !!r[k]);
      ['skip_vendors','skip_types','skip_tags','skip_categories'].forEach(k => f[k].value = (r[k] || []).join(', '));
      const lab = (el, text) => h('label',{class:'row small'}, el, ' '+text);
      const area = (el, text) => h('label',{class:'small'}, text, el);
      const save = h('button',{class:'btn quiet sm',type:'button'},'Save rules');
      save.onclick = () => busy(save, 'Saving…', async () => {
        const list = k => f[k].value.split(',').map(x => x.trim()).filter(Boolean);
        const {error} = await A.sb.rpc('online_save_rules', {p:{enabled:f.enabled.checked, auto:f.auto.checked, min_available:Number(f.min_available.value)||2,
          need_photo:f.need_photo.checked, need_isbn:f.need_isbn.checked, skip_vendors:list('skip_vendors'), skip_types:list('skip_types'), skip_tags:list('skip_tags'), skip_categories:list('skip_categories')}});
        if (error) throw new Error(error.message); toast('Rules saved'); A.route(); });
      c.append(h('details',null, h('summary',null,'Rules'),
        lab(f.enabled,'Rules on (off: the app only shows what it would do)'), lab(f.auto,'Run on its own after each product sync'),
        h('label',{class:'row small'}, 'Show online when at least ', f.min_available, ' available (the last copy stays on the shelf)'),
        lab(f.need_photo,'Needs a photo'), lab(f.need_isbn,'Books need an ISBN or barcode'),
        area(f.skip_vendors,'Never online from these vendors (food, candy)'), area(f.skip_types,'Never online: these product types'),
        area(f.skip_tags,'Never online: products with these tags'), area(f.skip_categories,'Never online: categories starting with'),
        h('div',{class:'row'}, save)));
      if (r.enabled && (o.to_hide || o.to_show) && o.connected_channel){
        const go = h('button',{class:'btn',type:'button'},'Apply to the online store now');
        go.onclick = () => busy(go, 'Working…', async () => { const x = await call('shopify-sync',{action:'online'}); toast(x.hidden+' hidden, '+x.shown+' shown'+(x.failed ? ', '+x.failed+' failed' : '')+(x.left ? ', '+x.left+' left for the next run' : '')); A.route(); });
        c.append(h('div',{class:'row'}, go));
      }
    }
    if (recent.length) c.append(h('details',null, h('summary',{class:'small'},'Recent online store changes'),
      h('div',{class:'list'}, recent.map(x => h('div',{class:'item'},
        h('span',{class:'small'}, h('b',null, x.action === 'show' ? 'Shown' : 'Hidden'), ' · '+(x.title || '#'+x.product_id)+' · '+(x.reason || '')+' · '+A.fmtDate(x.at)),
        x.status === 'failed' ? h('span',{class:'chip red'},'Failed: '+(x.error || '')) : x.status === 'undone' ? h('span',{class:'chip'},'Undone') : null,
        isOwner() && x.status === 'applied' ? h('button',{class:'linkbtn small',type:'button',onclick:async(e)=>busy(e.target,'Undoing…',async()=>{ await call('shopify-sync',{action:'online-undo', ids:[x.id]}); toast('Undone; tagged so it stays that way'); A.route(); })},'Undo') : null)))));
    return c;
  }

  A.register({id:'shopify', name:'Shopify live sync', what:'Sales and stock from Shopify every 15 minutes, top sellers, what to reorder, stock value, and price, cost, barcode and vendor changes that go to Shopify after the owner approves.', tiers:['manager','owner'],
    views:{shopify:{t:'Shopify', ic:'🛍️', render, min:'manager'}}});
  A.ownerHooks.push(v => { if (A.demo || !A.sb) return; const c = h('div',{class:'card'}, h('h2',null,'Shopify'), h('p',{class:'muted small'},'Checking…')); v.append(c);
    A.sb.rpc('shopify_status').then(({data:s}) => { c.lastChild.remove();
      c.append(!s || !s.connected ? h('p',null,'Not connected. ', h('a',{href:'#/shopify'},'Connect Shopify'))
        : h('p',null, (s.variants||0)+' products synced, last run '+ago(s.last && s.last.at)+'. ', s.last && !s.last.ok ? h('span',{class:'chip red'},'Problem') : null, ' ', h('a',{href:'#/shopify'},'Open'))); }); });
})();
