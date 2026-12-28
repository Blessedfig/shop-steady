// The "Allow this AI?" page (app/connect-ai.html). Supabase Auth's OAuth 2.1 server sends a person here, with
// ?authorization_id=..., when they connect Claude or ChatGPT to the store (supabase/AI-CONNECT-SETUP.md).
// It signs them in if needed (the same sign-in as the app, shared on this device), shows which AI is asking, where it
// sends them back to, the level it will act at and what it can and can't do, and then Allow or Don't allow.
// Nothing about the store is shown here; the AI reads through supabase/functions/store-mcp with the person's sign-in.
// ?demo shows a sample (for tests and screenshots).
(function(){
  if (window.STUBE && window.STUBE.hold) return; // another store's page is opening (stores.js)
  // Never inside another site's page: someone could hide this page under their own button and catch a tap on Allow.
  // (lib/idle.js, loaded just before, blanks the page and moves it out of the frame.)
  if (window.top !== window.self) { document.body.textContent = ''; return; }
  const $ = id => document.getElementById(id);
  const box = $('box'), lede = $('lede');
  const LEVEL = {staff:'Front desk', lead:'Shift lead', manager:'Store manager', owner:'Owner'};
  const CAN = {
    1:['What\'s on today: who\'s working, checklists, customer requests, special orders','Search titles and what vendors have in stock','The store\'s facts: hours, rooms, routines','Suggest a "customer wants" note'],
    2:['What needs reordering','Look up a customer and their special orders','Orders to vendors','Suggest an item for the order list'],
    3:['Expenses and sales, costs and margins','Customer memory notes','Suggest an expense from a receipt']};
  function h(tag, attrs, ...kids){ const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(k => k != null && e.append(k.nodeType ? k : document.createTextNode(String(k)))); return e; }
  const show = (...els) => box.replaceChildren(...els);
  const say = (t, bad) => show(h('p', {class:'msg' + (bad ? ' bad' : '')}, t));
  const hostOf = u => { try { return new URL(u).host; } catch(e){ return ''; } };

  const qs = new URLSearchParams(location.search), id = qs.get('authorization_id') || '';
  const cfg = window.DESK_CONFIG || {};
  const demo = qs.has('demo') || !cfg.supabaseUrl || /YOUR-PROJECT-REF/.test(cfg.supabaseUrl);

  function consent(o){
    const lvl = {staff:1, lead:2, manager:3, owner:4}[o.role] || 1, host = hostOf(o.redirect), local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    $('title').textContent = 'Allow ' + o.client + '?';
    lede.textContent = o.client + ' wants to use ' + o.store + ' as you.';
    const can = [1, 2, 3].filter(n => n <= lvl).flatMap(n => CAN[n]);
    show(
      h('div', {class:'card'},
        h('p', null, h('strong', null, 'Signed in as '), o.email, ' · ', h('strong', null, LEVEL[o.role] || o.role), o.capped ? ' (the owner set AI connections to this level)' : ''),
        h('p', {class:'small'}, 'After you allow it, it sends you back to ', h('strong', null, host || 'an unknown address'), '.'),
        local ? h('p', {class:'msg warn small'}, 'This goes back to a program on this computer (Claude Code or similar). Only allow it if you just started connecting it yourself.') : null),
      h('div', {class:'card'}, h('h2', null, 'It can'), h('ul', null, can.map(t => h('li', null, t)))),
      h('div', {class:'card'}, h('h2', null, 'It can\'t'), h('ul', null,
        h('li', null, 'Change anything by itself. Its suggestions wait in the app until a person taps Accept.'),
        h('li', null, 'See anything your level can\'t see in the app.'),
        h('li', null, 'Send anything to vendors or customers, or touch money in Shopify.'))),
      o.off ? h('p', {class:'msg bad'}, o.isOwner ? 'AI connections are turned off for the store. Turn them on to finish.' : 'The owner hasn\'t turned on AI connections yet. Ask them to turn it on in Settings > Connect your AI, then try again.') : null,
      h('div', {class:'row'},
        o.off && o.isOwner ? h('button', {class:'btn', type:'button', onclick:o.turnOn}, 'Turn on AI connections') : null,
        h('button', {class:'btn', type:'button', disabled:o.off, onclick:o.allow}, 'Allow'),
        h('button', {class:'btn ghost', type:'button', onclick:o.deny}, 'Don\'t allow')),
      h('p', {class:'small muted'}, 'You can disconnect it any time in the app: Settings > Connect your AI. The owner sees a log of what each AI connection looked at.'));
  }

  if (demo){
    consent({client:'Claude', store:'The Blessed Fig Tree', email:'owner@example.com', role:'owner', redirect:'https://claude.ai/api/mcp/auth_callback',
      allow:() => say('Demo: Claude would now be connected.'), deny:() => say('Demo: not connected.')});
    return;
  }
  // The shared store tablet: whoever is standing there would connect their AI to the tablet's login. Refused, always.
  let shared = true; try { shared = !!localStorage.getItem('shop-steady-kiosk') || localStorage.getItem('shop-steady-shared') === '1'; } catch(e){}
  if (shared){ $('title').textContent = 'Not on the store tablet'; lede.textContent = 'This is a shared device, so an AI can\'t be connected here.';
    say('Connect your AI on your own phone or computer, signed in with your own login. Nothing was connected.', true); return; }
  if (!id){ say('This page opens by itself when you connect Claude or ChatGPT to the store. To start, open the app: Settings > Connect your AI.'); lede.textContent = ''; return; }

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {auth:{flowType:'implicit', persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}});

  function signInForm(msg){
    $('title').textContent = 'Sign in to connect'; lede.textContent = 'Use the same sign-in as the app.';
    const email = h('input', {type:'email', id:'em', autocomplete:'username', required:true});
    const pw = h('input', {type:'password', id:'pw', autocomplete:'current-password'});
    const code = h('input', {type:'text', id:'cd', inputmode:'numeric', autocomplete:'one-time-code', maxlength:'8'});
    const note = h('p', {class:'msg small', role:'status', hidden:!msg}, msg || '');
    const tell = (t, bad) => { note.hidden = !t; note.textContent = t; note.className = 'msg small' + (bad ? ' bad' : ''); };
    const codeRow = h('div', {class:'grid', hidden:true}, h('label', {class:'f', for:'cd'}, 'Code from the email', code),
      h('button', {class:'btn', type:'button', onclick:async () => { const {error} = await sb.auth.verifyOtp({email:email.value.trim().toLowerCase(), token:code.value.replace(/\D/g, ''), type:'email'});
        if (error) tell('That code didn\'t work or has expired. Send a new one.', true); else start(); }}, 'Sign in with the code'));
    show(h('div', {class:'card grid'},
      h('label', {class:'f', for:'em'}, 'Email', email), h('label', {class:'f', for:'pw'}, 'Password', pw),
      h('div', {class:'row'},
        h('button', {class:'btn', type:'button', onclick:async () => { const {error} = await sb.auth.signInWithPassword({email:email.value.trim().toLowerCase(), password:pw.value});
          pw.value = ''; if (error) tell('That email and password didn\'t match. Try again, or get an email code.', true); else start(); }}, 'Sign in'),
        h('button', {class:'btn ghost', type:'button', onclick:async () => { const e = email.value.trim().toLowerCase(); if (!e) return tell('Type your email first.', true);
          const {error} = await sb.auth.signInWithOtp({email:e, options:{shouldCreateUser:false}});
          if (error) return tell('Couldn\'t send the email. Is this the email the owner added?', true);
          tell('Check ' + e + ' for a code.'); codeRow.hidden = false; code.focus(); }}, 'Email me a code')),
      codeRow, note));
  }

  async function mfaIfNeeded(){
    try { const {data:al} = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!al || al.nextLevel !== 'aal2' || al.currentLevel === 'aal2') return true; } catch(e){ return true; }
    $('title').textContent = 'Your two-step code'; lede.textContent = 'Type the 6-digit code from your authenticator app.';
    const c = h('input', {type:'text', id:'mfa', inputmode:'numeric', autocomplete:'one-time-code', maxlength:'6'});
    show(h('div', {class:'card grid'}, h('label', {class:'f', for:'mfa'}, 'Code', c), h('button', {class:'btn', type:'button', onclick:async () => {
      try { const {data:f} = await sb.auth.mfa.listFactors(); const t = (f.totp || []).find(x => x.status === 'verified');
        const {error} = await sb.auth.mfa.challengeAndVerify({factorId:t.id, code:c.value.replace(/\D/g, '')}); if (error) throw error; start(); }
      catch(e){ c.select(); } }}, 'Continue')));
    return false;
  }

  async function start(){
    const {data:{session}} = await sb.auth.getSession();
    if (!session) return signInForm();
    if (!(await mfaIfNeeded())) return;
    say('Checking…');
    const {data:d, error} = await sb.auth.oauth.getAuthorizationDetails(id);
    if (error || !d) return say('This connection request has expired or was already used. Start connecting again from Claude or ChatGPT.', true);
    if (d.redirect_url && !d.authorization_id) { location.assign(d.redirect_url); return; } // already allowed before
    const [{data:member}, {data:chk}, {data:setup}] = await Promise.all([sb.rpc('is_desk_member'), sb.rpc('ai_check'), sb.from('app_docs').select('data').eq('key', 'setup').maybeSingle()]);
    if (!member){ await sb.auth.oauth.denyAuthorization(id, {skipBrowserRedirect:true}); return say('This email isn\'t on the store\'s team, so it can\'t connect an AI. Ask the owner to add you under Settings > Team logins.', true); }
    const c = chk || {}, role = c.role || c.listed_role || 'staff';
    const store = (setup && setup.data && setup.data.main && setup.data.main.name) || 'the store';
    const go = async (approve) => { say(approve ? 'Connecting…' : 'Cancelling…');
      const {data:r, error:e} = approve ? await sb.auth.oauth.approveAuthorization(id, {skipBrowserRedirect:true}) : await sb.auth.oauth.denyAuthorization(id, {skipBrowserRedirect:true});
      if (e || !r || !r.redirect_url) return say('That didn\'t go through. Start connecting again from Claude or ChatGPT.', true);
      say(approve ? 'Connected. Taking you back…' : 'Not connected. Taking you back…'); location.assign(r.redirect_url); };
    consent({client:(d.client && (d.client.name || d.client.client_name)) || 'An AI app', store, email:session.user.email, role,
      capped:c.listed_role && c.role && c.listed_role !== c.role, redirect:d.redirect_uri || '', off:c.ok === false && c.why === 'off', isOwner:c.listed_role === 'owner',
      turnOn:async () => { const {error:e} = await sb.rpc('ai_connect_set', {p:{on:true}}); if (e) say('Couldn\'t turn it on: only the owner can.', true); else start(); },
      allow:() => go(true), deny:() => go(false)});
  }
  start().catch(() => say('Something went wrong. Reload the page, or start connecting again from Claude or ChatGPT.', true));
})();
