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


  // On the store tablet with someone tapped in: their own level when it is lower than the login's.
  const lower = t => { const w = A.tapTier && A.tapTier(); return w && (A.RANK[w] || 1) < (A.RANK[t] || 1) ? w : t; };
  function render(v){
    v.append(head('Your login', 'Sign-in safety', 'Keep the store\'s money, pay and people records safe, even if a password gets out.'));
    // Round 30 (zv154, council r63): "Turn it off under Sign-in safety" pointed here and there was no switch. First on the
    // page, signed in or not, whenever this device was marked as a shared tablet (not store mode, which has its own way out).
    { let marked = false; try { marked = localStorage.getItem('shop-steady-shared') === '1' && !localStorage.getItem('shop-steady-kiosk'); } catch(e){}
      if (marked){ const c = h('div',{class:'card sharedcard'}, h('h2',null,'This device asks for a PIN'),
        h('p',null,'It was marked as a shared tablet, so clocking in or out needs a PIN.'),
        h('p',{class:'small muted'},'Turning it off takes a manager\'s or the owner\'s PIN (or a manager or the owner signed in here), so nobody can quietly clock in as someone else.'),
        // round 31 (council r66): the page redraws so the Stay signed in card agrees; round 32 (council r69): manager or owner PIN
        h('button',{class:'btn ghost sm sharedoff',type:'button',onclick:() => A.pinOff ? A.pinOff() : null}, 'Stop asking for a PIN on this device'));
        v.append(c); } }
    if (A.demo || !A.sb){
      v.append(h('div',{class:'card'}, h('h2',null,'Two-step sign-in'),
        h('p',null,'Once you sign in for real, you can add a second step to your login: after your password, a 6-digit code from an app on your phone. Someone who learns your password still can\'t get in without your phone.'),
        h('p',{class:'small muted'},'The demo has no real logins, so there is nothing to set up here.')));
      return;
    }
    const sb = A.sb, listed = lower((A.mfa && A.mfa.listed_role) || A.myRole || 'staff'), mineToo = !A.loginIsMine || A.loginIsMine(), high = listed === 'owner' || listed === 'manager';
    // A manager tapped in on a tablet that is signed in as the owner: this is the owner's login, so its password and
    // two-step code are not theirs to change.
    if (!mineToo) v.append(h('div',{class:'card notyourlogin'}, h('h2',null,'This tablet uses someone else\'s login'),
      h('p',null,'It is signed in as '+(A.myEmail || 'another person')+'. Two-step sign-in and signing out other devices belong to that person, so they are not shown here. For your own login, open Sign-in safety on your own phone.')));
    if (mineToo && A.mfa && A.mfa.required && !A.mfa.done && high)
      v.append(h('div',{class:'card warn',role:'alert'}, h('h2',null,'Finish this to open your '+A.tierName(listed)+' screens'),
        h('p',null,'The owner requires two-step sign-in for managers and the owner. Until this login has it, the app shows Staff screens only. Set it up below, then sign out and back in.')));

    // ---- two-step sign-in for this login ----
    const box = h('div',{class:'card'}, h('h2',null,'Two-step sign-in'), h('p',{class:'muted'},'Checking…'));
    if (mineToo) v.append(box);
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
    if (mineToo) draw();

    // ---- the store tablet went missing ----
    if (listed === 'owner') v.append(tabletCard());

    // ---- owner: require it ----
    if (listed === 'owner') v.append(requireCard(sb));

    // ---- other devices ----
    if (mineToo) v.append(h('div',{class:'card'}, h('h2',null,'Signed in somewhere you shouldn\'t be?'),
      h('p',null,'Lost a phone, or used a shared computer? Sign out every other device. This one stays signed in. The others can take up to an hour to notice, and they need the internet to notice.'),
      h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async()=>{
        if (!confirm('Sign out every other phone, tablet and computer on this login?')) return;
        const {error} = await sb.auth.signOut({scope:'others'});
        toast(error ? 'Could not do that right now: '+error.message : 'Done. Every other device is signed out within the hour.'); }}, 'Sign out other devices')),
      helpNew() ? h('p',{class:'small muted'},'If you think someone knows your password, change it too (Password, at the top).') : null));

    // ---- stay signed in ----
    if (window.SSIdle && SSIdle.setStay) {
      const I = SSIdle, box = h('div',{class:'card'});
      const drawStay = () => {
        const sh = I.shared(), on = I.stayOn();
        const tick = h('input',{type:'checkbox',checked:on && !sh,disabled:sh});
        tick.addEventListener('change', () => { I.setStay(tick.checked); toast(tick.checked ? 'This device stays signed in until you sign out.' : 'This device signs out after 12 hours without use.'); drawStay(); });
        box.replaceChildren(h('h2',null,'Stay signed in on this device'),
          h('label',{class:'row'}, tick, h('span',null,'Keep me signed in here until I sign out')),
          h('p',{class:'small muted'}, sh
            ? 'This is a shared device (store mode, or marked shared), so it signs out after 12 hours without use and the time clock asks for a PIN.'
            : on ? 'On: your own phone or computer stays signed in, even after you close the app. Turn it off on a device other people use.'
                 : 'Off: this device signs out after 12 hours without use.'),
          helpNew() ? h('p',{class:'small muted'},'On iPhone, the app on your home screen keeps its own sign-in, separate from Safari: sign in once inside it. Two-step sign-in still asks for a code when you sign in fresh.') : '');
      };
      drawStay(); v.append(box);
    }

    // ---- this device ----
    v.append(h('div',{class:'card'}, h('h2',null,'This device\'s copy'),
      h('p',null,'So the app works without internet, this device keeps a copy of the store\'s records you can see. It comes off when you sign out, when someone else signs in here, and when the app opens after this login was signed out or taken off the team. Without internet it stays, so nobody loses work.'),
      h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async()=>{
        const left = A.sync && A.sync.flush ? await A.sync.flush() : 0;
        if (left) return toast(left+' change'+(left === 1 ? ' is' : 's are')+' still waiting to send. Connect to the internet first, then try again.');
        if (!confirm('Wipe this device\'s copy and sign out? Everything stays safe in the shared copy; it loads again when you sign in.')) return;
        await A.signOutHere(); }}, 'Wipe this device and sign out')),
      helpNew() ? h('p',{class:'small muted'},'Lost a phone? Use "Sign out other devices" above from another device. The lost one loses its sign-in within about an hour, and the copy on it comes off the next time the app opens there with internet. Until then someone who can unlock the phone could still read that copy, so lock or erase the phone too (Find My on iPhone, Find Hub on Android).') : null));

    if (listed === 'owner') v.append(statusCard(sb), backupCard(sb), undoCard(sb), changesCard(sb));
  }

  // Which login the store tablet uses: the one that recorded the newest clock-in made with a PIN.
  function tabletLogin(){ const all = []; Object.values(((A.state().shifts || {}).punches) || {}).forEach(L => (L || []).forEach(p => {
      if (p.via === 'tablet' && p.by) all.push([p.in, p.by]); if (p.outVia === 'tablet' && p.outBy) all.push([p.out, p.outBy]); }));
    all.sort((a, b) => String(b[0]).localeCompare(String(a[0]))); return all[0] ? {email:all[0][1], at:all[0][0]} : null; }
  function tabletCard(){
    const t = tabletLogin(), own = !!t && t.email.toLowerCase() === String(A.myEmail || '').toLowerCase();
    return h('div',{class:'card losttablet'}, h('h2',null,'Lost the store tablet?'),
      t ? h('p',null,'The last clock-in with a PIN came from a tablet signed in as ', h('b',null, t.email), own ? ' (your own login).' : '.')
        : h('p',null,'Nobody has clocked in with a PIN yet, so the app can\'t say which login the tablet uses. It is the email you typed when you set the tablet up.'),
      own ? h('p',null,'You can\'t remove your own login, so use "Sign out other devices" below and change your password now. Then give the next tablet its own Front desk login, so a lost one never has your access.')
        : h('p',null,'Remove that login under Team logins and the tablet is cut off at once: it can\'t load or change anything. The copy on it comes off the next time the app opens there with internet.'),
      own ? null : h('p',{class:'small muted'},'For the new tablet, add a login with a different email. Adding the same email again could let the lost tablet back in.'),
      h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/logins'},'Open Team logins')));
  }
  const when = t => { if (!t) return 'never'; const d = new Date(t), hrs = (Date.now() - d) / 36e5;
    return hrs < 1 ? 'less than an hour ago' : hrs < 36 ? Math.round(hrs)+' hours ago' : Math.round(hrs / 24)+' days ago'; };
  const stamp = t => new Date(t).toLocaleString([], {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
  const AREA = k => ({shifts:'Schedule and clock', pay:'Pay', payroll:'Payroll', exp:'Expenses', inv:'Inventory', people:'Customers', notes:'Notes', hr:'People files', custmem:'Customer memory', setup:'Store setup', mods:'Modules', tax:'Tax records', safe:'Safe', till:'Till', receiving:'Receiving', handbook:'Handbook', training:'Training'}[k] || k);
  // Wave 7 (zv314 #2, #7): plain words for the owner; the file name and SQL link are for a tech helper.
  const safekeepMissing = (card, title) => card.replaceChildren(h('h2',null,title),
    h('p',null,'Not on yet. It turns on with one setup step that your tech helper (or you, under Finish setup) can do.'),
    techFold(h('p',{class:'small'},'Run supabase/safekeep.sql (part of go-live-everything.sql).'), h('a',{class:'btn ghost sm',href:A.SUPA.sql(),target:'_blank',rel:'noopener'},'Open the SQL Editor')));
  // "main:money.margin_target" -> "Money: margin target"; "db:postgres" -> "a setup step"
  const plainRef = ref => { const parts = String(ref || '').replace(/^[\w-]+:/, '').split('.');
    const first = AREA(parts[0]); return (first.charAt(0).toUpperCase() + first.slice(1)).replace(/_/g, ' ') + (parts.length > 1 ? ': '+parts.slice(1).join(' ').replace(/_/g, ' ') : ''); };
  const plainWho = a => a === 'server' ? 'the app\'s server' : /^db:|^postgres$|^supabase/.test(String(a || '')) ? 'a setup step' : String(a || 'someone');
  A.changeWords = {plainRef, plainWho};

  // ---- backups: when the last good one was ----
  // Wave 7 (zv314 #1): the owner reads one plain line and a Download button. Tool names, secrets and file paths
  // sit folded under "For your tech helper".
  const dlBtn = () => A.downloadAll ? h('button',{class:'btn sm',type:'button',onclick:async e => { const b = e.currentTarget, was = b.textContent; b.disabled = true; const r = await A.downloadAll(t => (b.textContent = t)); b.disabled = false; b.textContent = was; toast(r.text); }},'Download a copy now') : null;
  const techFold = (...kids) => h('details',{class:'techfold'}, h('summary',{class:'small'},'For your tech helper'), ...kids);
  function backupCard(sb){
    const card = h('div',{class:'card'}, h('h2',null,'Backups'), h('p',{class:'muted'},'Checking…'));
    sb.rpc('safekeep_status').then(({data, error}) => {
      const off = (lead) => [h('div',{class:'card warn',role:'alert'}, h('p',null, lead),
        h('p',null,'Until they run, download a copy of your records now and keep it with your papers.'), h('div',{class:'row'}, dlBtn()))];
      if (error || !data){ card.replaceChildren(h('h2',null,'Backups'), ...off('Backups aren\'t running yet.'),
        techFold(h('p',{class:'small'},'The backup check turns on with supabase/safekeep.sql (part of go-live-everything.sql).'), h('a',{class:'btn ghost sm',href:A.SUPA.sql(),target:'_blank',rel:'noopener'},'Open the SQL Editor'))); return; }
      const last = data.last_backup, hrs = last ? (Date.now() - new Date(last.at)) / 36e5 : Infinity;
      card.replaceChildren(h('h2',null,'Backups'));
      if (hrs < 36) card.append(h('p',{class:'backupok'}, 'Backed up '+(hrs < 24 && (new Date(last.at).getDate() !== new Date().getDate() || new Date(last.at).getHours() < 6) ? 'last night' : when(last.at))+' ✓'),
        h('p',{class:'small muted'},'A locked copy of everything is made each night and kept for 35 days.'));
      else card.append(...off(last ? 'Backups stopped. The last one was '+when(last.at)+'.' : 'Backups aren\'t running yet.'));
      if (data.last_failed) card.append(h('p',{class:'msg err'},'The newest backup didn\'t work ('+when(data.last_failed.at)+'). Ask your tech helper to look.'));
      card.append(techFold(
        hrs < 36 ? h('p',{class:'small'},'Last backup: '+last.tables+' tables, '+(last.rows_n || 0).toLocaleString()+' records, '+(last.files || 0)+' files, locked with the passphrase. Putting one back: docs/BACKUPS.md.')
          : h('p',{class:'small'},(last ? 'No nightly backup has run since '+when(last.at)+'.' : 'No backup has run yet.')+' Supabase\'s free plan keeps none. Set it up once (about 5 minutes): add 3 secrets in GitHub, then run it. Steps: docs/BACKUPS.md.'),
        data.last_failed && data.last_failed.note ? h('p',{class:'small'},'Last error: '+data.last_failed.note) : null,
        hrs < 36 ? null : h('div',{class:'row'}, h('a',{class:'btn sm',href:'https://github.com/Blessedfig/shop-steady/settings/secrets/actions',target:'_blank',rel:'noopener'},'Open GitHub secrets'),
          h('a',{class:'btn ghost sm',href:'https://github.com/Blessedfig/shop-steady/blob/main/docs/BACKUPS.md',target:'_blank',rel:'noopener'},'Read the steps'))));
    });
    return card;
  }

  // ---- undo a wipe: earlier copies of each shared area ----
  function undoCard(sb){
    const card = h('div',{class:'card undowipe'}, h('h2',null,'Undo a wipe'));
    const pick = h('select',{'aria-label':'Area to look at'}, h('option',{value:''},'Choose an area…'));
    const list = h('div',{class:'list'});
    card.append(h('p',null,'If a schedule, list or record area was wiped or messed up, put back an earlier copy. The copy it replaces is kept too, so this can be undone.'), pick, list);
    sb.rpc('doc_history_keys').then(({data, error}) => {
      if (error) return safekeepMissing(card, 'Undo a wipe');
      if (!(data || []).length) return list.replaceChildren(h('p',{class:'small muted'},'No earlier copies yet. They build up as people save.'));
      data.forEach(r => pick.append(h('option',{value:r.key}, AREA(r.key)+' ('+r.copies+' copies)')));
    });
    pick.addEventListener('change', async () => {
      const k = pick.value; list.replaceChildren(); if (!k) return;
      const {data, error} = await sb.rpc('doc_copies', {p_key:k});
      if (error) return list.replaceChildren(h('p',{class:'msg err'}, A.plain ? A.plain(error.message) : error.message));
      list.replaceChildren(...(data || []).slice(0, 40).map(c => h('div',{class:'item'},
        h('b',null, 'As of '+stamp(c.replaced_at)), h('span',{class:'small muted'}, ' saved by '+(c.saved_by || '?')+', replaced by '+(c.replaced_by || '?')+' · '+Math.max(1, Math.round(c.size / 1024))+' KB'+(c.pinned ? ' · before a big removal' : '')),
        h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async()=>{
          if (!confirm('Put '+AREA(k)+' back to how it was on '+stamp(c.replaced_at)+'? Changes since then in this area are replaced (and kept as a copy you can return to).')) return;
          const r = await sb.rpc('restore_doc', {p_id:c.id});
          if (r.error) return toast('Could not put it back: '+r.error.message);
          toast(AREA(k)+' is back to '+stamp(c.replaced_at)+'.');
          if (A.sync) A.sync.pull().catch(() => {}); }}, 'Put this back')))));
    });
    return card;
  }

  // ---- recent changes: who changed what (never the contents) ----
  function changesCard(sb){
    const card = h('div',{class:'card'}, h('h2',null,'Recent changes'), h('p',{class:'muted'},'Checking…'));
    const TBL = {app_docs:'', desk_members:'Logins', desk_pins:'Tablet PINs', security_settings:'Security setting', store_facts:'Store facts', business_papers:'Business papers', business_profile:'Business details',
      receipts:'Receipts', vendors:'Vendors', shopify_conn:'Shopify connection', social_accounts:'Social accounts', phone_settings:'Phone line', purchase_orders:'Orders'};
    const OP = {insert:'added', update:'changed', delete:'removed', restore:'put back'};
    const draw = async (onlyBig) => {
      const {data, error} = await sb.rpc('audit_recent', {p_limit:60, p_tbl:null, p_ref:null});
      if (error) return safekeepMissing(card, 'Recent changes');
      const rows = (data || []).filter(r => !onlyBig || r.note || r.tbl !== 'app_docs');
      const flag = r => r.note === 'big removal' || r.tbl === 'desk_members' || r.tbl === 'security_settings' || r.op === 'delete';
      const what = r => TBL[r.tbl] !== undefined ? (TBL[r.tbl] || plainRef(r.ref)) : String(r.tbl || '').replace(/_/g, ' ');
      const toUndo = () => { const u = document.querySelector('main .undowipe'); if (u) u.scrollIntoView({block:'start'}); };
      card.replaceChildren(h('h2',null,'Recent changes'),
        h('p',{class:'small muted'},'Who changed what, newest first. Contents are never copied here. Logins, removals and big wipes are marked.'),
        h('label',{class:'checkrow'}, h('input',{type:'checkbox',checked:onlyBig,onchange:e => draw(e.target.checked)}), 'Only the important ones'),
        rows.length ? h('ul',{class:'setuplist'}, rows.map(r => h('li',{class:flag(r) ? 'warn' : ''},
          h('b',null, (flag(r) ? '⚠ ' : '')+what(r)+' '+(OP[r.op] || r.op)),
          h('span',{class:'small muted'}, ' · '+stamp(r.at)+' · '+plainWho(r.actor)
            +(r.tbl !== 'app_docs' && r.ref ? ' · '+plainRef(r.ref) : '')
            +(r.note === 'big removal' ? ' · a lot was taken out of '+what(r) : r.note ? ' · '+r.note : '')
            +(r.fields && r.fields.length ? ' · '+r.fields.map(f => String(f).replace(/_/g, ' ')).join(', ') : '')),
          r.note === 'big removal' ? h('button',{class:'linkbtn small',type:'button',onclick:toUndo},'See it and put it back ›') : null))) : h('p',{class:'small muted'},'Nothing yet.'));
    };
    draw(true);
    return card;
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
        [data.history, 'Earlier copies of every shared area are kept (the last 15, plus one a day for 14 days), so you can undo a wipe', ''],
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

  // ---- early access note (backlog 6): until nightly backups run, pay screens say to keep your own copy ----
  // Owner only, signed in, calm. Asks the database once every 10 minutes; says nothing when backups are working
  // or when it can't tell (sample store, no safekeep.sql yet).
  let bk = null;
  const backupsOk = () => {
    if (bk && Date.now() - bk.at < 10 * 60e3) return bk.p;
    const p = A.sb.rpc('safekeep_status').then(({data, error}) => {
      if (error || !data) return null;
      const last = data.last_backup; return !!(last && (Date.now() - new Date(last.at)) / 36e5 < 36);
    }, () => null);
    bk = {at:Date.now(), p}; return p;
  };
  // Wave 9 (zv325 #1; council r126 G): the warning lives in one owner line on Today, with "Download a copy now",
  // until backups run. Pay screens keep only a one-line link, so Timesheets and Payroll don't read as broken.
  A.backupNote = (v, what) => {
    if (A.demo || !A.sb || A.myRole !== 'owner') return;
    const slot = h('div'); v.append(slot);
    backupsOk().then(ok => { if (ok !== false) return;
      slot.replaceWith(h('p',{class:'small muted early'}, 'Keep your own copy of '+(what || 'this')+'. ', h('a',{href:'#/safety'},'Backups ›'))); });
  };
  A.backupLine = v => {
    if (A.demo || !A.sb || A.myRole !== 'owner') return;
    const slot = h('div'); v.append(slot);
    backupsOk().then(ok => { if (ok !== false) return;
      slot.replaceWith(h('div',{class:'card soft early backupline',role:'status'},
        h('p',null, h('b',null,'Nightly backups aren\'t running yet. '), 'Download a copy of your records now and keep it with your papers.'),
        h('div',{class:'row'}, dlBtn(), h('a',{class:'btn ghost sm',href:'#/safety'},'Backups')))); });
  };
  A.backupNoteReset = () => { bk = null; };

  A.register({id:'safety', name:'Sign-in safety', what:'Two-step sign-in, signing out other devices, and what the database protects.', tiers:['staff','lead','manager','owner'],
    views:{safety:{t:'Sign-in safety', ic:'🛡️', render}}});
})();
