// Online orders to pull (front desk and up): every book bought on the website or a marketplace is pulled from the shelf
// right away, so a missing copy is found while the buyer can still be helped.
//   - Orders: web order lines from the last 14 days that nobody has pulled yet (online_pull_list in online-safe.sql).
//     Found: it goes in the pickup or mail bin. Can't find it: the book is hidden online at once (shopify-sync
//     "online-miss" tags it not-online), and the screen gives the words for the buyer: special order with a date,
//     or a refund.
//   - Is it there?: five books that are online now, picked fresh each day. Checking them keeps the counts honest.
//   - Facebook and other copied posts: when a single sells anywhere, take its copied posts down by hand.
// Nothing here changes a count. A miss is fixed by a recount (Shelf count), which also restarts the count clock.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const storeName = () => { try { return (A.facts && A.facts.get('business.name')) || 'our store'; } catch(e){ return 'our store'; } };

  const DEMO = {orders:[
      {line_id:1, order_name:'#9611', at:new Date().toISOString(), product_id:11, title:'Demon Slayer, Vol. 1', qty:1, available:3, barcode:'9781974700523'},
      {line_id:2, order_name:'#9612', at:new Date().toISOString(), product_id:12, title:'The Hobbit (hardcover)', qty:1, available:2, barcode:'9780547928227'}],
    spots:[{product_id:13, title:'Where the Crawdads Sing', available:2}, {product_id:14, title:'Spy x Family, Vol. 3', available:4}], done_today:3};

  const busy = async (btn, label, work) => { const t = btn.textContent; btn.disabled = true; btn.textContent = label;
    try { await work(); } catch(e){ toast(e.message || String(e)); } finally { btn.disabled = false; btn.textContent = t; } };

  async function load(){
    if (A.demo || !A.sb) return DEMO;
    const {data, error} = await A.sb.rpc('online_pull_list');
    if (error) throw new Error(error.message);
    return data || {orders:[], spots:[], done_today:0};
  }

  async function mark(row, kind, found, note){
    if (A.demo || !A.sb){ toast(found ? 'Marked found (demo)' : 'Hidden online (demo)'); return; }
    const {error} = await A.sb.rpc('online_pull_mark', {p:{line_id:row.line_id || null, order_name:row.order_name || null, product_id:row.product_id || null,
      variant_id:row.variant_id || null, title:row.title || '', kind, found, note:note || null}});
    if (error) throw new Error(error.message);
    if (!found && row.product_id){
      const {data, error:e2} = await A.sb.functions.invoke('shopify-sync', {body:{action:'online-miss', product_id:row.product_id, title:row.title}});
      if (e2) toast('Saved, but hiding it online failed. Tell the manager.'); else if (data && data.note) toast(data.note);
    }
  }

  function words(row){
    return h('div',{class:'card soft'},
      h('p',null, h('b',null,'What to tell the buyer'), ' (copy, then send from the order in Shopify):'),
      h('p',{class:'small'}, 'Hi! Thanks for ordering ' + row.title + ' from ' + storeName() + '. We just went to pull it and our last copy is gone, sorry about that. ' +
        'We can order you a new copy, usually here in 3 to 7 days, at no extra cost. Or we can refund you right away. Which would you like?'),
      h('p',{class:'small muted'}, 'Then open "Order a book for a customer" for the special order, or refund it in Shopify. The book is hidden online already.'));
  }

  function orderRow(row, onDone){
    const box = h('div',{class:'item'});
    const found = h('button',{class:'btn sm',type:'button'},'✓ Found it');
    const miss = h('button',{class:'btn quiet sm',type:'button'},'Can\'t find it');
    found.onclick = () => busy(found, 'Saving…', async () => { await mark(row, 'order', true); toast('Put it in the online orders bin'); onDone(); });
    miss.onclick = () => busy(miss, 'Hiding it…', async () => { await mark(row, 'order', false, 'not on shelf'); box.replaceChildren(h('b',null, row.title), words(row)); });
    box.append(h('div',null, h('b',null, row.title), h('div',{class:'small muted'},
      [row.order_name, (row.qty || 1) + ' cop' + ((row.qty || 1) === 1 ? 'y' : 'ies'), row.available != null ? row.available + ' on hand by Shopify' : null, row.barcode || row.sku].filter(Boolean).join(' · '))),
      h('div',{class:'row'}, found, miss));
    return box;
  }

  function spotRow(row, onDone){
    const box = h('div',{class:'item'});
    const yes = h('button',{class:'btn quiet sm',type:'button'},'It\'s there');
    const no = h('button',{class:'btn quiet sm',type:'button'},'Not there');
    yes.onclick = () => busy(yes, 'Saving…', async () => { await mark(row, 'spot', true); onDone(); });
    no.onclick = () => busy(no, 'Hiding it…', async () => { await mark(row, 'spot', false, 'spot check'); toast('Hidden online. Recount it when you can.'); onDone(); });
    box.append(h('div',null, h('b',null, row.title), h('div',{class:'small muted'}, (row.available ?? '?') + ' on hand by Shopify')), h('div',{class:'row'}, yes, no));
    return box;
  }

  async function view(v){
    v.append(head('Online orders · ' + A.site().name, 'Online orders to pull', 'Pull each online order as soon as it comes in. If the book is not there, the app hides it online so nobody else buys it.'));
    const body = h('div',null, h('p',{class:'muted small'},'Loading…')); v.append(body);
    let d; try { d = await load(); } catch(e){ body.replaceChildren(h('p',{class:'small'},'Could not load the list: ' + e.message)); return; }
    const redo = () => A.route();
    const orders = d.orders || [], spots = d.spots || [];
    body.replaceChildren(
      h('div',{class:'card'}, h('h2',null, orders.length ? orders.length + ' to pull' : 'Nothing to pull'),
        orders.length ? h('div',{class:'list'}, orders.map(r => orderRow(r, redo))) : h('p',{class:'small muted'},'New website and marketplace orders show here within 15 minutes.')),
      spots.length ? h('div',{class:'card'}, h('h2',null,'Is it there? (' + spots.length + ' today)'),
        h('p',{class:'small muted'},'Five books that are online right now. Look for each one. It takes a minute and keeps the website honest.'),
        h('div',{class:'list'}, spots.map(r => spotRow(r, redo)))) : null,
      h('details',{class:'card soft'}, h('summary',null,'Sold a single that is also on Facebook or another site?'),
        h('p',{class:'small'},'Books on the Online shelf may also be posted on Facebook Marketplace, Mercari or Whatnot. When one sells anywhere, ring Facebook sales through the register, then take down its other posts by hand. Vendoo takes down the Mercari, Poshmark, Depop, Whatnot and eBay posts by itself; Facebook it can\'t see.')),
      isMgr() ? h('p',{class:'small'}, h('a',{href:'#/shopify'},'Online store rules and miss rate')) : null);
  }

  A.register({id:'pull', name:'Online orders to pull', what:'Every website or marketplace order to pull from the shelf, with Found or Can\'t find it. A missing book is hidden online at once and the screen gives the words for the buyer. Plus five quick "Is it there?" checks a day.', tiers:['staff','lead','manager','owner'],
    views:{pull:{t:'Online orders to pull', ic:'📦', render:view, area:'stock', group:'Shelves'}}});
  if (A.addScreenTips) A.addScreenTips({pull:'Pull every online order right away. Can\'t find it? Tap it: the app hides it online, and you get the words for the buyer.'});
})();
