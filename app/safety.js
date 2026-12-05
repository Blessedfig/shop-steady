// Sign-in safety: two-step sign-in (a code from an authenticator app), signing out other devices, and for the owner,
// requiring two-step sign-in for managers and the owner plus a list of which protections are live (supabase/secure.sql).
// Open to every level: anyone can protect their own login. Link: "Sign-in safety" at the top, and Settings.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  // On for every business type (a type that lists its modules gets this one too).
  Object.values(A.D.BUSINESS_TYPES || {}).forEach(t => { if (Array.isArray(t.modules) && !t.modules.includes('safety')) t.modules.push('safety'); });

  const APPS = 'Google Authenticator, Microsoft Authenticator, 1Password, Authy, or the Passwords app on an iPhone';
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');
  const put = (el, ...kids) => { el.append(...kids.filter(k => k != null)); return el; }; // append() would print "null"


  function render(v){
    v.append(head('Your login', 'Sign-in safety', 'Keep the store\'s money, pay and people records safe, even if a password gets out.'));
    if (A.demo || !A.sb){
      v.append(h('div',{class:'card'}, h('h2',null,'Two-step sign-in'),
        h('p',null,'Once you sign in for real, you can add a second step to your login: after your password, a 6-digit code from an app on your phone. Someone who learns your password still can\'t get in without your phone.'),
        h('p',{class:'small muted'},'The demo has no real logins, so there is nothing to set up here.')));
      return;
    }
    const sb = A.sb, listed = (A.mfa && A.mfa.listed_role) || A.myRole || 'staff', high = listed === 'owner' || listed === 'manager';
    if (A.mfa && A.mfa.required && !A.mfa.done && high)
      v.append(h('div',{class:'card warn',role:'alert'}, h('h2',null,'Finish this to open your '+A.tierName(listed)+' screens'),
        h('p',null,'The owner requires two-step sign-in for managers and the owner. Until this login has it, the app shows Staff screens only. Set it up below, then sign out and back in.')));

    // ---- two-step sign-in for this login ----
    const box = h('div',{class:'card'}, h('h2',null,'Two-step sign-in'), h('p',{class:'muted'},'Checking…'));
    v.append(box);
    async function draw(){
      let f; try { const r = await sb.auth.mfa.listFactors(); if (r.error) throw r.error; f = r.data; }
      catch(e){ box.replaceChildren(h('h2',null,'Two-step sign-in'), h('p',{class:'msg err'},'Could not check your login right now. Check the connection and open this screen again.')); return; }
      const on = (f.totp || []).find(x => x.status === 'verified');
      box.replaceChildren(h('h2',null,'Two-step sign-in'));
      if (on){
        put(box, h('p',null, h('span',{class:'chip'},'✓ On'), ' After your password, this login asks for the 6-digit code from your authenticator app.'),
          helpNew() ? h('p',{class:'small muted'},'New phone? Turn it off here on the old phone, then turn it on again and scan the new code with the new phone.') : null,
          h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async()=>{
            if (!confirm('Turn off two-step sign-in for this login? Your password alone will open it again.')) return;
            const {error} = await sb.auth.mfa.unenroll({factorId:on.id});
            if (error) return toast(/aal2|assurance/i.test(error.message) ? 'To turn it off, sign out and sign back in with your code first.' : 'Could not turn it off: '+error.message);
            toast('Two-step sign-in is off for this login.'); draw(); }}, 'Turn it off')));
        return;
      }
      put(box, h('p',null,'After your password, the app also asks for a 6-digit code from an app on your phone. Someone who learns your password still can\'t get in without your phone.'),
        helpNew() ? h('p',{class:'small muted'},(high ? 'Strongly recommended for you: your login opens money, pay and people records. ' : '')+'Any authenticator app works: '+APPS+'.') : null,
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:start},'Turn on two-step sign-in')));
      async function start(){
        // an earlier setup that was never finished blocks a new one: clear it first
        for (const x of (f.all || []).filter(x => x.status !== 'verified')) await sb.auth.mfa.unenroll({factorId:x.id});
        const {data, error} = await sb.auth.mfa.enroll({factorType:'totp', friendlyName:'Downtown Stube '+new Date().toISOString().slice(0,10)});
        if (error) return toast('Could not start the setup: '+error.message);
        const code = h('input',{type:'text',inputmode:'numeric',autocomplete:'one-time-code',maxlength:'8',required:true,placeholder:'123456'});
        const form = h('form',{class:'grid'},
          h('ol',{class:'mfasteps'},
            h('li',null,'Open your authenticator app (',APPS,') and add an account.'),
            h('li',null,'Scan this code with it. On this same phone? Copy the setup key below and paste it in the app instead.')),
          h('img',{src:data.totp.qr_code, alt:'QR code to scan with your authenticator app', width:'180', height:'180', class:'qr'}),
          h('details',null, h('summary',{class:'small'},'Can\'t scan? Use the setup key'),
            h('code',{class:'sqlfix'}, data.totp.secret), h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(data.totp.secret, e.target)},'Copy the key')),
          h('label',{class:'f'},'3. Type the 6-digit code the app shows now', code),
          h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Finish'), h('button',{class:'btn quiet sm',type:'button',onclick:async()=>{ await sb.auth.mfa.unenroll({factorId:data.id}); draw(); }},'Cancel')));
        form.addEventListener('submit', async e => { e.preventDefault();
          const c = code.value.replace(/\D/g,''); if (c.length !== 6) return toast('The code is 6 digits.');
          const {error} = await sb.auth.mfa.challengeAndVerify({factorId:data.id, code:c});
          if (error) { toast('That code did not match. Codes change every 30 seconds: type the one showing now.'); code.select(); return; }
          toast('Two-step sign-in is on. Next time you sign in, have your phone handy.');
          try { const m = await sb.rpc('mfa_status'); if (!m.error) A.mfa = m.data; } catch(err){}
          if (A.mfa && A.mfa.required && (A.mfa.listed_role === 'owner' || A.mfa.listed_role === 'manager')) location.reload(); // opens the full screens
          else draw(); });
        box.replaceChildren(h('h2',null,'Turn on two-step sign-in'), form);
        setTimeout(() => code.focus(), 50);
      }
    }
    draw();

    // ---- owner: require it ----
    if (listed === 'owner') v.append(requireCard(sb));

    // ---- other devices ----
    v.append(h('div',{class:'card'}, h('h2',null,'Signed in somewhere you shouldn\'t be?'),
      h('p',null,'Lost a phone, or used a shared computer? Sign out every other device. This one stays signed in.'),
      h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async()=>{
        if (!confirm('Sign out every other phone, tablet and computer on this login?')) return;
        const {error} = await sb.auth.signOut({scope:'others'});
        toast(error ? 'Could not do that right now: '+error.message : 'Done. Every other device is signed out.'); }}, 'Sign out other devices')),
      helpNew() ? h('p',{class:'small muted'},'If you think someone knows your password, change it too (Password, at the top).') : null));

    if (listed === 'owner') v.append(statusCard(sb));
  }

  function requireCard(sb){
    const card = h('div',{class:'card'}, h('h2',null,'Require it for managers and the owner'));
    const st = A.mfa;
    if (!st){ card.append(A.whyCard('Needs one database step first', 'Run supabase/secure.sql once in Supabase (SQL Editor > paste > Run), then reload this page.', [['Open the SQL Editor', A.SUPA.sql()]], {inline:true})); return card; }
    card.append(h('p',null,'When this is on, a manager or owner login that hasn\'t finished two-step sign-in is treated as Staff: no money, pay, people records or settings until they add it.'),
      h('p',{class:'small muted'},'Staff and shift leads are never blocked. You can only switch this on or off from a login that signed in with its code, so you can\'t lock yourself out by accident.'));
    const sw = h('label',{class:'checkrow'}, h('input',{type:'checkbox',checked:!!st.required,onchange:async e => {
      const want = e.target.checked; e.target.disabled = true;
      const {error} = await sb.rpc('set_require_mfa', {p_on:want});
      e.target.disabled = false;
      if (error){ e.target.checked = !want;
        return toast(/mfa-first/.test(error.message) ? 'Turn on two-step sign-in for your own login first, then sign out and back in with your code.' : 'Could not change it: '+error.message); }
      st.required = want; toast(want ? 'Required from now on for managers and the owner.' : 'No longer required.'); }}), 'Require two-step sign-in for managers and the owner');
    card.append(sw);
    return card;
  }

  function statusCard(sb){
    const card = h('div',{class:'card'}, h('h2',null,'What\'s protected in your database'), h('p',{class:'muted'},'Checking…'));
    sb.rpc('security_status').then(({data, error}) => {
      if (error){ card.replaceChildren(h('h2',null,'What\'s protected in your database'),
        A.whyCard('Not checked yet', 'This list appears after supabase/secure.sql has run in Supabase.', [['Open the SQL Editor', A.SUPA.sql()]], {inline:true})); return; }
      const rows = [
        [data.no_rls && !data.no_rls.length, 'Every table is locked to signed-in team members', data.no_rls && data.no_rls.length ? 'Open to the web: '+data.no_rls.join(', ') : ''],
        [data.private_hr, 'Pay, HR, payroll, safe and money records only reach managers and the owner', ''],
        [data.payroll_owner, 'Payroll is owner only', ''],
        [data.pins_server, 'Store-tablet PINs are checked by the server, with lockout after wrong tries', ''],
        [data.history, 'The last 15 copies of every shared area are kept, so you can undo a wipe', ''],
        [data.guard, 'Staff can\'t wipe out shared areas or change finished clock times', ''],
        [data.ask_limit && data.ai_limit, 'Daily limits on AI help, per person', ''],
        [data.staff_private, 'Front desk logins don\'t see item costs, expenses or other people\'s hours', ''],
        [data.require_mfa, 'Two-step sign-in required for managers and the owner', data.require_mfa ? '' : 'Optional: switch it on above once your own login has it.']];
      card.replaceChildren(h('h2',null,'What\'s protected in your database'),
        h('ul',{class:'setuplist'}, rows.map(([ok, t, note]) => h('li',null, h('span',{class:'done'+(ok ? '' : ' todo')}, h('span',{class:'tick','aria-hidden':'true'}, ok ? '✓' : ''),
          h('span',null, t, h('span',{class:'sr'}, ok ? ' (on)' : ' (not yet)'), note ? h('span',{class:'small muted'},' · '+note) : null))))),
        h('p',{class:'small muted'}, 'Logins: '+Object.entries(data.members || {}).map(([r, n]) => n+' '+A.tierName(r)).join(', ')+'. Check who has access under Team logins.'));
    });
    return card;
  }

  A.register({id:'safety', name:'Sign-in safety', what:'Two-step sign-in, signing out other devices, and what the database protects.', tiers:['staff','lead','manager','owner'],
    views:{safety:{t:'Sign-in safety', ic:'🛡️', render}}});
})();
