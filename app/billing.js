// Plan and billing (#/billing), OWNER ONLY: what this app costs the store, the next charge, and one tap to Stripe's own
// pages to start paying, change the card, see receipts or cancel. Card numbers are only ever typed on Stripe's pages.
// A store that Shopify bills picks the plan on Shopify's page instead and pays it on its Shopify bill (b.via === 'shopify').
// One flat fee per store, never per person. The amount comes from Stripe, so no price is written in the app.
//   - Trial ending, a failed card or a cancellation shows at the top of the owner's Today. Staff never see money.
//   - Paused (trial over or unpaid past the grace days, or canceled): screens show a "paused" card, but the time clock,
//     schedule, timesheets, sign-in safety, the full data download and this screen stay open. Nothing is deleted.
//   - If the billing service can't be reached, the app stays open. A bad connection never locks a store out.
//   - The home store never pays. Its owner sees every store here instead, and can lengthen a trial or make a store free.
// Server side, rules and setup: supabase/functions/billing, docs/BILLING.md.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  const URL_ = window.STUBE_BILLING, CODE = window.STUBE ? window.STUBE.code : 'home', OTHER = CODE !== 'home';
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('billing')) t.modules.push('billing'); });
  const isOwner = () => A.state().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const OPEN = ['billing', 'setup', 'clock', 'kiosk', 'schedule', 'timesheets', 'safety']; // always reachable, paused or not
  let B = null, checkedAt = 0;

  const usd = (cents, cur) => (cents / 100).toLocaleString('en-US', {style:'currency', currency:(cur || 'usd').toUpperCase(), minimumFractionDigits:cents % 100 ? 2 : 0});
  const day = t => new Date(t).toLocaleDateString(undefined, {month:'long', day:'numeric', year:new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});
  const daysTo = t => Math.ceil((new Date(t) - Date.now()) / 86400000);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  async function call(action, more){
    const {data} = await A.sb.auth.getSession();
    const r = await fetch(URL_, {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + (data.session ? data.session.access_token : '')}, body:JSON.stringify({store:CODE, action, ...more})});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'try-again'), {code:j.error});
    return j;
  }
  const WORDS = {'has-plan':'This store already has a plan. Reload this screen to see it.', 'billed-elsewhere':'This store isn\'t billed through Stripe.', 'cancel-first':'This store has a plan running. It has to end first, or the store would be charged twice.',
    'link-first':'Connect your Shopify first, under Stock, Shopify. Then come back here.', 'no-plan':'There\'s no plan to change yet.', 'owner-only':'Only the owner can do this.', signin:'Your sign-in ran out. Sign in again, then try once more.'};
  const say = e => toast(WORDS[e.code] || 'Couldn\'t reach billing. Nothing was charged or changed. Try again in a minute.');

  // ---------- is the app open? ----------
  async function check(fresh){
    if (!OTHER || A.demo || !A.sb || !A.myRole || !URL_) return;
    checkedAt = Date.now();
    const was = !!(B && B.paused);
    try { B = await call('status', {fresh:!!fresh}); } catch(e){ return; } // unknown: leave things as they are, open if never known
    if (was !== !!B.paused || (location.hash || '#/home') === '#/home') A.route();
  }
  // sync.js says when sign-in is done; after that, look again every 6 hours the app is in use.
  document.addEventListener('ss-sync', () => { if (A.myRole && Date.now() - checkedAt > 6 * 3600000) check(); });
  check(); // this file loads after sign-in may already be done
  const holds = v => !!(B && B.paused) && !OPEN.includes(v);
  function pausedCard(v){
    const own = A.myRole === 'owner';
    v.append(head('Paused', 'This store\'s app is paused', null),
      h('div',{class:'card warn why',role:'note'}, h('h2',null, own ? 'Nothing has been deleted' : 'Please tell the owner'),
        h('p',null, own ? 'Start or fix the plan and every screen opens again right away. You can also download everything you\'ve entered.' : 'The owner can turn it back on. Nothing you entered is lost. You can still clock in and out and see the schedule.'),
        h('div',{class:'row'}, own ? [h('a',{class:'btn',href:'#/billing'},'Plan and billing'), h('a',{class:'btn ghost',href:'#/setup'},'Download your data')]
          : [A.VIEWS.clock ? h('a',{class:'btn',href:'#/clock'},'Clock in or out') : null, h('a',{class:'btn ghost',href:'#/schedule'},'Schedule')])));
  }
  // At the top of the owner's Today (areas.js), never folded into a list: missing this could close the store's app.
  function todayCard(){
    if (!isOwner() || !B || !B.on) return null;
    const t = B.state === 'unpaid' ? (B.via ? 'Shopify shows no plan for this app. Fix it by ' : 'The app\'s payment didn\'t go through. Fix the card by ') + day(B.pause_on) + '.'
      : B.state === 'trial' && daysTo(B.trial_ends) <= 5 ? 'Your free trial ends ' + day(B.trial_ends) + '.'
      : B.state === 'trial-over' ? 'Your free trial is over. The app pauses ' + day(B.pause_on) + '.'
      : B.state === 'ending' ? 'Your plan is canceled. The app stays open until ' + day(B.cancel_at) + '.' : '';
    return t ? h('div',{class:'why small',role:'note'}, h('p',null, t + ' ', h('a',{href:'#/billing'},'Plan and billing'))) : null;
  }

  // ---------- the owner's screen ----------
  function leave(action){ return async e => {
    const b = e.currentTarget; b.disabled = true;
    try { location.assign((await call(action)).url); } catch(err){ say(err); b.disabled = false; }
  }; }
  const start = t => h('button',{class:'btn',type:'button',onclick:leave('checkout')}, t);
  const manage = (t, quiet) => h('button',{class:'btn' + (quiet ? ' ghost' : ''),type:'button',onclick:leave('portal')}, t);

  function cancelShop(){ return h('button',{class:'btn ghost',type:'button',onclick:async e => {
    const btn = e.currentTarget;
    if (!btn.dataset.sure){ btn.dataset.sure = '1'; btn.textContent = 'Yes, cancel at the end of the days I paid for'; return; }
    btn.disabled = true;
    try { await call('cancel'); toast('Canceled. You won\'t be charged again.'); A.route(); } catch(err){ say(err); btn.disabled = false; }
  }},'Cancel the plan'); }
  // Shopify shows the price and takes the charge, so before there is a plan we don't know the amount.
  function shopPlan(b, card){
    const stop = b.pause_on ? day(b.pause_on) : '', left = daysTo(b.trial_ends), again = b.restart || b.state === 'ending';
    const pick = b.linked ? [start(again ? 'Start the plan again on Shopify' : 'Pick the plan on Shopify')] : [h('a',{class:'btn',href:'#/shopify'},'Connect your Shopify')];
    const how = b.linked ? 'Shopify shows the price before you agree, and adds it to your Shopify bill.' : 'Connect your Shopify first. The plan is paid on your Shopify bill.';
    if (b.state === 'paid') return card('soft', 'Your plan is on', [(b.amount ? usd(b.amount, b.currency) + ', on your Shopify bill.' : 'It\'s on your Shopify bill.') + (b.renews_at ? ' Next charge: ' + day(b.renews_at) + '.' : '')], b.linked ? [cancelShop()] : []);
    if (b.state === 'ending') return card('warn', 'Your plan ends ' + day(b.cancel_at), ['You won\'t be charged again. Changed your mind? Pick the plan again. Shopify starts a new month that day and credits the days left.'], pick);
    if (b.state === 'unpaid') return card('warn', b.paused ? 'Paused: Shopify shows no plan for this store' : 'Shopify shows no plan for this store', ['This can happen when a Shopify bill isn\'t paid. Check your bill in Shopify first, then pick the plan again if it\'s gone.', b.paused ? 'Nothing was deleted.' : 'Everything keeps working until ' + stop + '.'], pick);
    if (b.state === 'trial') return card('soft', plural(Math.max(1, left), 'day') + ' left in your free trial', ['Free until ' + day(b.trial_ends) + '. The charge starts the day you pick the plan, so there\'s no need to do it early.', how], pick);
    return card('warn', b.paused ? 'The app is paused' : b.state === 'ended' ? 'Your plan has ended' : 'Your free trial is over', [b.paused ? 'Nothing was deleted. Pick the plan and every screen opens again.' : 'Everything keeps working until ' + stop + '.', how], pick);
  }

  function plan(b){
    const fee = b.amount ? usd(b.amount, b.currency) + ' a month' : '', stop = b.pause_on ? day(b.pause_on) : '';
    const firstLine = b.first_charge ? 'Your first charge is ' + fee + ' on ' + day(b.first_charge) + ', when the trial ends. Nothing today.' : 'Your first charge is ' + fee + ' today.';
    const card = (cls, title, lines, buttons) => h('div',{class:'card' + (cls ? ' ' + cls : '')}, h('h2',null,title), lines.filter(Boolean).map(l => h('p',null,l)), h('div',{class:'row'}, buttons));
    if (b.via === 'shopify') return shopPlan(b, card);
    if (b.state === 'free') return card('soft', 'Your store uses the app free', ['There\'s nothing to pay and nothing to set up.'], []);
    if (b.state === 'shopify') return card('', 'Shopify bills you for this app', ['The charge is on your Shopify bill. Change or cancel it in Shopify, under Settings, then Apps.'], []);
    if (b.state === 'paid') return card('soft', 'Your plan is on', [b.renews_at ? 'Next charge: ' + (b.next_amount != null ? usd(b.next_amount, b.currency) + ' ' : '') + 'on ' + day(b.renews_at) + '.' : null], [manage('Change card, receipts or cancel')]);
    if (b.state === 'ending') return card('warn', 'Your plan ends ' + day(b.cancel_at), ['You won\'t be charged again. Changed your mind? Turn it back on before then.'], [manage('Turn it back on')]);
    if (b.state === 'unpaid') return card('warn', b.paused ? 'Paused: the last payment didn\'t go through' : 'The last payment didn\'t go through', [b.paused ? 'Pay it and every screen opens again right away. Nothing was deleted.' : 'This happens when a card expires. Fix it by ' + stop + ' and nothing changes for your team.'],
      [b.restart ? start('Start the plan again') : manage('Fix the card')]);
    if (b.state === 'trial') return card('soft', plural(Math.max(1, daysTo(b.trial_ends)), 'day') + ' left in your free trial', ['Free until ' + day(b.trial_ends) + '. ' + (b.first_charge ? 'Set up payment now and you keep every free day. ' : '') + firstLine], [start('Set up payment')]);
    return card('warn', b.paused ? 'The app is paused' : b.state === 'ended' ? 'Your plan has ended' : 'Your free trial is over', [b.paused ? 'Nothing was deleted. Start the plan and every screen opens again right away.' : 'Everything keeps working until ' + stop + '.', firstLine], [start('Start the plan')]);
  }

  async function view(v){
    v.append(head('Settings · owner only', 'Plan and billing', 'One flat fee for your store. Everyone who works here is included.'));
    if (!isOwner()){ v.append(A.needLevel('owner', 'Plan and billing')); return; }
    const box = h('div',{class:'grid'}, h('p',{class:'muted',role:'status'},'Checking your plan…')); v.append(box);
    const paid = A.param() === 'paid';
    let b = null;
    if (A.demo || !URL_ || !A.sb) b = {on:false}; // the public demo never shows a price that isn't final
    else try { b = await call(OTHER ? 'status' : 'stores', {fresh:true}); }
    catch(e){ box.replaceChildren(h('div',{class:'card warn'}, h('h2',null,'Couldn\'t check your plan'), h('p',null, WORDS[e.code] || 'The billing service didn\'t answer. Your app keeps working as usual.'), h('div',{class:'row'}, h('button',{class:'btn ghost',type:'button',onclick:() => A.route()},'Try again')))); return; }
    if (!b.on){ box.replaceChildren(h('div',{class:'card soft'}, h('h2',null,'Free while we\'re testing'), h('p',null,'There\'s nothing to pay right now. You\'ll hear the price here before anything is ever charged.'))); return; }
    if (b.stores){ box.replaceChildren(storesList(b)); return; }
    const wasPaused = !!(B && B.paused); if (OTHER) B = b;
    if (wasPaused && !b.paused) A.renderNav();
    box.replaceChildren(...[
      b.test ? h('p',{class:'why small',role:'note'},'Test mode: no real money moves.' + (b.via ? '' : ' Use Stripe\'s test card, 4242 4242 4242 4242.')) : null,
      paid && b.state === 'paid' ? h('p',{role:'status'}, h('b',null,'Thank you! '), 'Your plan is set up. Stripe emails your receipts.') : null,
      paid && b.state !== 'paid' ? h('p',{class:'why small',role:'status'},'Stripe hasn\'t confirmed the plan yet. This can take a minute. Reload before trying again, so you don\'t set it up twice.') : null,
      plan(b),
      ['free', 'shopify'].includes(b.state) ? null : h('div',{class:'card'}, h('h2',null,'How it works'), h('ul',null,
        h('li',null, h('b',null, b.via ? 'One fee for this store' : usd(b.amount, b.currency) + ' a month for this store'), ', plus sales tax where it applies. Hiring someone never raises it.'),
        h('li',null,'Month to month. Cancel here any time, and the app stays open for the days you paid for.'),
        h('li',null, b.via ? 'If Shopify stops the plan over an unpaid bill, we don\'t shut you out: you have 14 days to fix it.' : 'If a card fails, we don\'t shut you out: you have 14 days to fix it.'),
        h('li',null,'Your records are yours. ', h('a',{href:'#/setup'},'Download them all'), ' whenever you like, even if the app is paused.'),
        h('li',null, b.via ? 'You pay on your Shopify bill. We never see your card number.' : 'You pay on Stripe\'s page. We never see your card number.')))].filter(Boolean));
  }

  // ---------- the home store's owner: every store ----------
  function storesList(b){
    const WORD = {free:'Free', shopify:'Billed by Shopify', paid:'Paying', ending:'Canceled', ended:'Ended', unpaid:'Payment failed', trial:'Free trial', 'trial-over':'Trial over'};
    const when = r => r.state === 'trial' ? 'until ' + day(r.trial_ends) : r.state === 'paid' && r.renews_at ? 'next charge ' + day(r.renews_at) : r.state === 'ending' ? 'open until ' + day(r.cancel_at) : r.paused ? 'paused' : r.pause_on ? 'pauses ' + day(r.pause_on) : '';
    const set = (r, more) => async e => { const btn = e.currentTarget; btn.disabled = true;
      try { const n = await call('set', {code:r.code, ...more}); btn.closest('.card').replaceWith(storesList(n)); toast('Saved'); } catch(err){ say(err); btn.disabled = false; } };
    const paying = b.stores.filter(r => r.state === 'paid').length;
    return h('div',{class:'card'}, h('h2',null,'Stores using the app'),
      b.test ? h('p',{class:'why small',role:'note'},'Test mode: no real money moves.') : null,
      h('p',null,'Your own store never pays. New stores pay ' + (b.amount ? usd(b.amount, b.currency) + ' a month' : 'on their Shopify bill') + ' after a 14-day free trial, which starts the first time their owner opens the app.' + (b.stores.length ? ' ' + paying + ' of ' + plural(b.stores.length, 'store') + ' paying.' : '')),
      b.stores.length ? null : h('p',{class:'muted'},'No other stores yet. Each one shows up here when its owner first opens the app.'),
      b.stores.map(r => h('div',{class:'item'}, h('div',null, h('b',null, r.code), ' · ' + (WORD[r.state] || r.state) + (when(r) ? ', ' + when(r) : '') + (r.billed_by === 'shopify' && r.state !== 'shopify' ? ' · through Shopify' : '')),
        h('div',{class:'row'}, ['trial', 'trial-over'].includes(r.state) ? h('button',{class:'btn ghost sm',type:'button',onclick:set(r, {trial_days:14})},'14 more free days') : null,
          r.billed_by !== 'stripe' ? h('button',{class:'btn ghost sm',type:'button',onclick:set(r, {billed_by:'stripe'})}, r.billed_by === 'free' ? 'Stop being free' : 'Bill it here instead')
            : ['trial', 'trial-over', 'ended'].includes(r.state) ? [h('button',{class:'btn ghost sm',type:'button',onclick:set(r, {billed_by:'free'})},'Make it free'),
              h('button',{class:'btn ghost sm',type:'button',onclick:set(r, {billed_by:'shopify'})},'Shopify bills it')] : null))));
  }

  A.register({id:'billing', name:'Plan and billing', what:'Owner only. What the app costs your store, the next charge, receipts, and changing the card or canceling.', tiers:['owner'],
    views:{billing:{t:'Plan and billing', ic:'💳', render:v => { view(v); }, min:'owner'}}});
  A.billing = {holds, pausedCard, todayCard, check, now:() => B};
})();
