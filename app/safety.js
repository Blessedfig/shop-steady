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
            ? I.week && I.week() ? 'This tablet is in Store mode with a '+A.tierName('staff')+' login, so it stays on the PIN pad and signs out after 7 days without use.'
              : 'This is a shared device (store mode, or marked shared), so it signs out after 12 hours without use and the time clock asks for a PIN. A tablet locked in Store mode with its own '+A.tierName('staff')+' login gets 7 days.'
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

    if (listed === 'owner') v.append(statusCard(sb), backupCard(sb), undoCard(sb), vendorCard(sb), changesCard(sb));
  }

  // Which login the store tablet uses: the one that recorded the newest clock-in made with a PIN.
  // w22 (a06): the same punches Timesheets reads ("🔢 tablet PIN"); n counts them even when they carry no login.
  function tabletLogin(){ const all = []; let n = 0; Object.values(((A.state().shifts || {}).punches) || {}).forEach(L => (L || []).forEach(p => {
      if (p.via === 'tablet' || p.outVia === 'tablet') n++;
      if (p.via === 'tablet' && p.by) all.push([p.in, p.by]); if (p.outVia === 'tablet' && p.outBy) all.push([p.out, p.outBy]); }));
    all.sort((a, b) => String(b[0]).localeCompare(String(a[0]))); return all[0] ? {email:all[0][1], at:all[0][0]} : n ? {n} : null; }
  function tabletCard(){
    const t = tabletLogin(), own = !!t && !!t.email && t.email.toLowerCase() === String(A.myEmail || '').toLowerCase();
    return h('div',{class:'card losttablet'}, h('h2',null,'Lost the store tablet?'),
      t && t.email ? h('p',null,'The last clock-in with a PIN came from a tablet signed in as ', h('b',null, t.email), own ? ' (your own login).' : '.')
        : t ? h('p',null,'People have clocked in with a PIN on the tablet, but those clock-ins don\'t say which login the tablet uses. It is the email you typed when you set the tablet up.')
        : h('p',null,'Nobody has clocked in with a PIN yet, so the app can\'t say which login the tablet uses. It is the email you typed when you set the tablet up.'),
      own ? h('p',null,'You can\'t remove your own login, so use "Sign out other devices" below and change your password now. Then give the next tablet its own Front desk login, so a lost one never has your access.')
        : h('p',null,'Remove that login under Team logins and the tablet is cut off at once: it can\'t load or change anything. The copy on it comes off the next time the app opens there with internet.'),
      own ? null : h('p',{class:'small muted'},'For the new tablet, add a login with a different email. Adding the same email again could let the lost tablet back in.'),
      h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/logins'},'Open Team logins')));
  }
  const when = t => { if (!t) return 'never'; const d = new Date(t), hrs = (Date.now() - d) / 36e5;
    return hrs < 1 ? 'less than an hour ago' : hrs < 36 ? Math.round(hrs)+' hours ago' : Math.round(hrs / 24)+' days ago'; };
  // Wave 10 (zv335 #3) gave these their own zone ("8:22 PM CST"); Dec 27 (a05): that disagreed by 6 hours with the
  // drawer and every other time on a device set to another zone. One clock now: "Dec 24, 8:22 PM", as A.fmtTime.
  // w32 (a05): the database's time, shown in this device's time like every other screen. A time with no zone on it
  // ("2026-12-29 00:30:00") is the database's UTC, never read as local time.
  const stamp = t => A.fmtTime(typeof t === 'string' && /\d\d:\d\d/.test(t) && !/(Z|[+-]\d\d(:?\d\d)?)$/i.test(t) ? t.replace(' ', 'T') + 'Z' : t);
  A.storeTime = stamp;
  // What a shared area holds: records (objects in a list; a list inside a record is part of it), their dollar total and
  // the newest few. Counts the same way as doc_tally() in supabase/safekeep.sql.
  const recs = (d, depth, out) => { if (!d || typeof d !== 'object' || depth > 5) return out;
    if (Array.isArray(d)) d.forEach(x => Array.isArray(x) ? recs(x, depth + 1, out) : x && typeof x === 'object' && out.push(x));
    else Object.values(d).forEach(v => recs(v, depth + 1, out));
    return out; };
  const amtOf = x => typeof x.amt === 'number' ? x.amt : typeof x.amount === 'number' ? x.amount : null;
  const dayOf = x => String(x.date || x.day || x.at || x.in || x.made || x.added || '');
  function tally(d){ const all = recs(d, 0, []), with$ = all.filter(x => amtOf(x) !== null);
    return {n:all.length, has:with$.length > 0, amt:with$.reduce((t, x) => t + amtOf(x), 0),
      newest:all.slice().sort((a, b) => dayOf(b).localeCompare(dayOf(a))).slice(0, 3)}; }
  const NOUN = {exp:['expense','expenses'], inv:['item','items'], notes:['note','notes'], people:['record','records']};
  const many = (n, k) => { const w = NOUN[k] || ['record','records']; return Number(n).toLocaleString()+' '+(n === 1 ? w[0] : w[1]); };
  const holds = (s, k) => many(s.n, k)+(s.has ? ' ('+A.money(s.amt)+')' : '');
  const recLine = x => [dayOf(x) ? (/T/.test(dayOf(x)) ? stamp(dayOf(x)) : A.fmtDate(dayOf(x).slice(0, 10))) : '',
    String(x.note || x.cat || x.name || x.n || x.who || x.title || x.t || x.id || '').slice(0, 60), amtOf(x) !== null ? A.money(amtOf(x)) : ''].filter(Boolean).join(' · ');
  // One change-log line for a shared area, in counts: "12 expenses removed, $832.50". '' when the log has no counts.
  const counted = r => { const b = r.n_before, a = r.n_after, k = r.ref; if (a == null) return '';
    const $ = (r.amt_before != null && r.amt_after != null && +r.amt_before !== +r.amt_after) ? ', '+A.money(Math.abs(r.amt_before - r.amt_after)) : '';
    if (r.op === 'restore') return 'now '+many(a, k)+(r.amt_after ? ' ('+A.money(r.amt_after)+')' : '');
    if (b == null) return a ? many(a, k)+' added' : '';
    return a < b ? many(b - a, k)+' removed'+$ : a > b ? many(a - b, k)+' added'+$ : $ ? 'amounts changed by '+$.slice(2) : ''; };
  const AREA = k => ({shifts:'Schedule and clock', pay:'Pay', payroll:'Payroll', exp:'Expenses', inv:'Inventory', people:'Customers', notes:'Notes', hr:'People files', custmem:'Customer memory', setup:'Setup', mods:'Modules', tax:'Tax records', safe:'Safe', till:'Till', receiving:'Receiving', handbook:'Handbook', training:'Training',
    // Wave 11 (zv344 #5): every shared area has a plain name in the Undo list
    voice:'Team posts', scans:'Scan counts', writeoffs:'Write-offs', trips:'Trips', costs:'Costs', staffnotes:'Staff notes', decisions:'Decisions', requests:'Requests', events:'Events',
    opps:'Opportunities', wants:'Wanted books', social:'Social posts', quests:'Quests', cal:'Calendar', ramp:'First days plans', handmoney:'Handover money', handoff:'Shift handoff',
    skills:'Skill levels', cashflow:'Cash flow', arrivals:'Arrivals', keep:'Keep in stock', listorders:'Customer lists and reorders', knowhow:'Know-how', guideReports:'Guide reports',
    trends:'What will sell', compare:'Compare', checkup:'Checkup', duties:'Owner duties', upkeep:'Upkeep', stays:'Rentals', aimport:'AI chat imports', bookmix:'Book mix', usedin:'Used books in',
    oneoff:'One-off items', intake:'Book intake', staysafe:'Staying safe', changeline:'Changing what you sell', posguide:'Register guide', household:'Household money',
    bizplan:'Business plan', building:'Your building', loanready:'Loan ready', register:'Register', posdesk:'Register desk', posopen:'Register opening'}[k] || k);
  // Wave 7 (zv314 #2, #7): plain words for the owner; the file name and SQL link are for a tech helper.
  const safekeepMissing = (card, title) => card.replaceChildren(h('h2',null,title),
    h('p',null,'Not on yet. It turns on with one setup step that whoever set up your app (or you, under Finish setup) can do.'),
    techFold(h('p',{class:'small'},'Run supabase/safekeep.sql (part of go-live-everything.sql).'), h('a',{class:'btn ghost sm',href:A.SUPA.sql(),target:'_blank',rel:'noopener'},'Open the SQL Editor')));
  // "main:money.margin_target" -> "Money: margin target"; "db:postgres" -> "a setup step"
  const plainRef = ref => { const parts = String(ref || '').replace(/^[\w-]+:/, '').split('.');
    const first = AREA(parts[0]); return (first.charAt(0).toUpperCase() + first.slice(1)).replace(/_/g, ' ') + (parts.length > 1 ? ': '+parts.slice(1).join(' ').replace(/_/g, ' ') : ''); };
  const plainWho = a => a === 'server' ? 'the app\'s server' : /^db:|^postgres$|^supabase/.test(String(a || '')) ? 'a setup step' : String(a || 'someone');
  A.changeWords = {plainRef, plainWho, counted};

  // ---- backups: when the last good one was ----
  // Wave 7 (zv314 #1): the owner reads one plain line and a Download button. Tool names, secrets and file paths
  // sit folded under "For whoever set up your app" (anchor 3: a01, a05).
  // Wave 11 (zv344 #1): the pop-up says "Try that part again", so the button is here too (Today, Sign-in safety)
  const dlBtn = onOk => { if (!A.downloadAll) return null;
    const box = h('span',{class:'row'});
    const go = again => async e => { const b = e.currentTarget, was = b.textContent; b.disabled = true; const r = await A.downloadAll(t => (b.textContent = t), again); b.disabled = false; b.textContent = was; toast(r.text);
      if (r.ok && A.downloadCard) document.querySelectorAll('main .downloadcard').forEach(c => c.replaceWith(A.downloadCard()));
      if (r.ok && onOk) return onOk();
      box.replaceChildren(box.firstChild); if (!r.ok && !r.noServer) box.append(h('button',{class:'btn ghost sm',type:'button',onclick:go(true)},'Try that part again')); };
    box.append(h('button',{class:'btn sm',type:'button',onclick:go(false)},'Download a copy now')); return box; };
  // Anchor 3 (a01, a05, a07): a recent complete download counts, so the owner reads "Last copy: <date>" instead of the
  // warning. When it no longer counts, the warning comes back: that is the weekly reminder.
  // Dec 27 (a05): a download made on another device counts too (A.lastDownload, setup.js)
  // Dec 27 (a05): the reminder comes on Mondays: a copy counts from this week's Monday on (or from the last 2 days).
  const monday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
  const lastCopy = () => { const l = A.lastDownload ? A.lastDownload() : {at:A.state().lastExport, here:true}, t = l && l.at;
    return t && (new Date(t) >= monday() || Date.now() - new Date(t) < 2 * 864e5) ? t : null; };
  const elsewhere = t => { const l = A.lastDownload ? A.lastDownload() : null; return l && !l.here ? 'Your copy from '+stamp(t)+' was downloaded on another device.' : ''; };
  // A store made with tools/new-store.mjs has its database copied daily and kept 7 days (docs/STORES.md); uploads are not in it.
  const COPIED = !!(window.STUBE && window.STUBE.other);
  const NOTSET = COPIED ? 'Your store\'s records are copied every day, and each copy is kept for 7 days. Photos and files are not included.'
    : 'The app can\'t back up by itself yet.', WEEKLY = 'Download a copy weekly; we\'ll remind you on Mondays.';
  // Dec 27 (a05): the two buttons on Backups make the same file; say so under this one
  const sameFile = () => h('p',{class:'small muted'},'"Download a copy now" is the full backup: one .zip with every record and upload, the same file as "Download everything".');
  const techFold = (...kids) => h('details',{class:'techfold'}, h('summary',{class:'small'},'For whoever set up your app'), ...kids);
  // w23 (a05): tool names, file paths and GitHub are for whoever set up the app: Finish setup > For whoever set up your app
  let bkInfo = null; // the last backup check (safekeep_status), for that note
  (A.techNotes = A.techNotes || []).push({t:'Nightly backups', body:() => { const last = bkInfo && bkInfo.last_backup, hrs = last ? (Date.now() - new Date(last.at)) / 36e5 : Infinity;
    return h('div',null,
      bkInfo && bkInfo.none ? h('p',{class:'small'},'The backup check turns on with supabase/safekeep.sql (part of go-live-everything.sql). ', h('a',{href:A.SUPA.sql(),target:'_blank',rel:'noopener'},'Open the SQL Editor'))
        : hrs < 36 ? h('p',{class:'small'},'Last backup: '+last.tables+' tables, '+(last.rows_n || 0).toLocaleString()+' records, '+(last.files || 0)+' files, locked with the passphrase. Putting one back: docs/BACKUPS.md.')
        : h('p',{class:'small'},(last ? 'No nightly backup has run since '+when(last.at)+'.' : 'No backup has run yet.')+' Supabase\'s free plan keeps none. Set it up once (about 5 minutes) in a private GitHub repository, never in the app\'s public one.'),
      bkInfo && bkInfo.last_failed && bkInfo.last_failed.note ? h('p',{class:'small'},'Last error: '+bkInfo.last_failed.note) : null,
      hrs < 36 ? null : h('ol',{class:'small'},
        h('li',null,'Make a private GitHub repository. Copy three files into it from the app\'s code, in the same places: .github/workflows/nightly-backup.yml, tools/backup-db.mjs and tools/restore-db.mjs.'),
        h('li',null,'In that repository, open Settings > Secrets and variables > Actions. Add SUPABASE_URL and SUPABASE_SERVICE_KEY (both in Supabase > Project settings > API), and BACKUP_PASSPHRASE, a long passphrase you make up. Keep it in your password manager: without it a backup can\'t be opened.'),
        h('li',null,'Open Actions > Nightly backup > Run workflow. When it is done, check that a file is listed under Artifacts.'))); }});
  function backupCard(sb){
    const card = h('div',{class:'card'}, h('h2',null,'Backups'), h('p',{class:'muted'},'Checking…'));
    sb.rpc('safekeep_status').then(({data, error}) => {
      // Anchor 6 (a05): plain words for the owner; "not running yet" read as broken even after a download
      const off = (lead) => { const t = lastCopy();
        return [t ? h('div',{class:'card soft'}, h('p',null, elsewhere(t) || 'Your copy from '+stamp(t)+' is on this device.'), h('p',{class:'small muted'},lead+' We\'ll remind you on Mondays.'))
          : h('div',COPIED ? {class:'card soft'} : {class:'card warn',role:'alert'}, h('p',null, lead+' '+WEEKLY),
            h('div',{class:'row'}, dlBtn(() => sb && card.isConnected && card.replaceWith(backupCard(sb)))), A.downloadCard ? sameFile() : null)]; };
      bkInfo = error || !data ? {none:true} : data;
      if (error || !data){ card.replaceChildren(h('h2',null,'Backups'), ...off(NOTSET)); return; }
      const last = data.last_backup, hrs = last ? (Date.now() - new Date(last.at)) / 36e5 : Infinity;
      card.replaceChildren(h('h2',null,'Backups'));
      if (hrs < 36) card.append(h('p',{class:'backupok'}, 'Backed up '+(hrs < 24 && (new Date(last.at).getDate() !== new Date().getDate() || new Date(last.at).getHours() < 6) ? 'last night' : when(last.at))+' ✓'),
        h('p',{class:'small muted'},'A locked copy of everything is made each night and kept for 35 days.'));
      else card.append(...off(last ? 'Automatic backups stopped. The last one was '+when(last.at)+'.' : NOTSET));
      if (data.last_failed) card.append(h('p',{class:'msg err'},'The newest backup didn\'t work ('+when(data.last_failed.at)+'). Ask whoever set up your app to look.'));
    });
    return card;
  }

  // ---- undo a wipe: earlier copies of each shared area ----
  // Wave 10 (zv335 #1, council r127 B): an owner put back an empty copy with no look first and lost every expense.
  // Each copy says what it holds; "See it" shows the copy and what is there now; the confirm says Now and After, and
  // warns in one line when the copy has far fewer records. What is there now is kept as its own copy (restore_doc).
  // Wave 11 (zv344 #2): a database with the older safekeep.sql keeps copies but can't show one (doc_peek). Then the copies
  // are listed without See it / Put this back, and the safety list says "not yet", instead of buttons that do nothing.
  const notSetUp = e => /could not find the function|schema cache|does not exist|PGRST202|42883/i.test(String((e && e.message) || e)+' '+((e && e.code) || ''));
  let peekP = null;
  const peekOk = sb => peekP || (peekP = sb.rpc('doc_peek', {p_key:'exp', p_id:null}).then(r => !(r.error && notSetUp(r.error)), () => true));
  const sendTech = () => h('div',{class:'small'}, h('p',null,'Looking at a copy and putting it back need one more setup step. Send this to whoever set up your app.'),
    techFold(h('p',{class:'small'},'Run the newest supabase/safekeep.sql (part of go-live-everything.sql). It adds doc_peek.'), h('a',{class:'btn ghost sm',href:A.SUPA.sql(),target:'_blank',rel:'noopener'},'Open the SQL Editor')));
  // Vendors live in their own tables, so Undo a wipe doesn't cover them. The database keeps 90 days of what a change replaced
  // (safekeep.sql vendor_changes); the owner puts one back here. The card stays away when there is nothing to put back.
  function vendorCard(sb){
    const card = h('div',{class:'card vendorback'}), WHAT = {vendors:'Vendor', vendor_discounts:'Discount', vendor_aliases:'Vendor name match', vendor_docs:'Vendor paper'};
    // What was different before, in plain words: 'Terms: was "Net 30", then "Net 60"'
    const FIELD = {name:'Name', product_class:'Kind of stock', default_discount:'Discount', free_freight_over:'Free shipping over', how_to_order:'How to order', stock_check_url:'Stock check link', order_url:'Order link', order_method:'How orders go out',
      order_email:'Email for orders', apply_url:'Application link', apply_email:'Application email', lead_days:'Days to arrive', claim_days:'Days to report damage', claim_from:'Damage days count from', claim_how:'How to report damage', setup_steps:'Setup steps', sites:'Places that use it',
      vendor_id:'Which vendor it belongs to', vendor_ids:'Which vendors it belongs to', min_qty:'Smallest quantity', min_order:'Smallest order', san:'SAN', body:'What the paper says'};
    const val = (f, v) => v == null || v === '' ? 'empty' : v === 'true' ? 'yes' : v === 'false' ? 'no' : /discount$/.test(f) && !isNaN(v) ? Math.round(v * 1000) / 10 + '%' : f === 'free_freight_over' ? A.money(+v) : '"' + v + '"';
    const diff = r => { const L = Array.isArray(r.changed) ? r.changed.filter(c => c && c.f) : []; return !L.length ? null : h('ul',{class:'small vendorwas'}, L.map(c => h('li',null,
      h('b',null, FIELD[c.f] || c.f.replace(/_/g, ' ').replace(/^./, x => x.toUpperCase())), 'was' in c && !/_id$/.test(c.f) ? ': was '+val(c.f, c.was)+', then '+val(c.f, c.now) : ' changed'))); };
    card.hidden = true;
    const draw = () => sb.rpc('vendor_changes', {p_limit:40}).then(({data, error}) => {
      const rows = error ? [] : data || []; card.hidden = !rows.length; if (!rows.length) return;
      card.replaceChildren(h('h2',null,'Undo a vendor change'),
        h('p',null,'What each vendor change replaced, kept 90 days. Putting one back can be undone here too.'),
        h('div',{class:'list'}, rows.map(r => h('div',{class:'item'},
          h('b',null, (WHAT[r.tbl] || 'Vendor')+(r.name ? ': '+r.name : '')),
          h('span',{class:'small muted'}, ' '+(r.op === 'delete' ? 'deleted' : r.op === 'put back' ? 'put back' : 'changed')+' '+stamp(r.at)+' by '+plainWho(r.who || '?')), diff(r),
          h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async e => {
            if (!confirm('Put '+(r.name || 'this')+' back to how it was before '+stamp(r.at)+'?')) return toast('Nothing was put back.');
            e.target.disabled = true; let x; try { x = await sb.rpc('vendor_put_back', {p_since:r.at, p_ref:r.ref}); } catch(er){ x = {error:er}; }
            toast(x.error ? 'Could not put it back: '+A.plain(x.error.message || String(x.error)) : x.data ? (r.name || 'It')+' is back as it was.' : 'Nothing to put back: it is already as it was, or its vendor is gone.');
            draw(); }}, 'Put this back'))))));
    }, () => {});
    draw(); return card;
  }
  function undoCard(sb){
    const card = h('div',{class:'card undowipe'}, h('h2',null,'Undo a wipe'));
    const pick = h('select',{'aria-label':'Area to look at'}, h('option',{value:''},'Choose an area…'));
    const list = h('div',{class:'list'});
    card.append(h('p',null,'If a schedule, list or record area was wiped or messed up, put back an earlier copy. What is there now is saved as its own copy first, so this can be undone.'), pick, list);
    const keys = sb.rpc('doc_history_keys').then(({data, error}) => {
      if (error) return safekeepMissing(card, 'Undo a wipe');
      // Wave 11 (zv344 #5): the app's own bookkeeping (screen counts, timings, guide ticks) is not offered to put back
      const rows = (data || []).filter(r => !(A.SYSTEM_AREAS || []).includes(r.key)).sort((a, b) => AREA(a.key).localeCompare(AREA(b.key)));
      if (!rows.length) return list.replaceChildren(h('p',{class:'small muted'},'No earlier copies yet. They build up as people save.'));
      rows.forEach(r => pick.append(h('option',{value:r.key}, AREA(r.key)+' ('+r.copies+(r.copies === 1 ? ' copy)' : ' copies)'))));
    });
    const peek = async (k, id) => { const r = await sb.rpc('doc_peek', {p_key:k, p_id:id == null ? null : id}); if (r.error) throw r.error; return tally(r.data); };
    const side = (title, t, k) => h('div',{class:'peekside'}, h('b',null, title+': '+holds(t, k)),
      t.n ? h('ul',{class:'small'}, t.newest.map(x => h('li',null, recLine(x) || 'a record'))) : h('p',{class:'small muted'},'Empty: nothing in it.'));
    async function seeIt(k, c, box){
      box.replaceChildren(h('p',{class:'small muted'},'Opening…'));
      try { const [was, now] = await Promise.all([peek(k, c.id), peek(k, null)]);
        box.replaceChildren(side('This copy', was, k), side('Now', now, k)); }
      catch(e){ box.replaceChildren(notSetUp(e) ? sendTech() : h('p',{class:'msg err small'},'Could not open this copy: '+A.plain(e.message || String(e)))); }
    }
    async function putBack(k, c, box){
      let was = null, now = null; try { [was, now] = await Promise.all([peek(k, c.id), peek(k, null)]); } catch(e){}
      const far = was && now && now.n > 0 && was.n < now.n / 2;
      if (was && now) box.replaceChildren(side('This copy', was, k), side('Now', now, k));
      const q = (far ? '⚠ This copy has far fewer records than now: '+many(was.n, k)+' instead of '+many(now.n, k)+'.\n\n' : '')
        +'Put '+AREA(k)+' back to the copy from '+stamp(c.replaced_at)+'?\n'
        +(was && now ? 'Now: '+holds(now, k)+'. After: '+holds(was, k)+'.\n' : '')
        +'What is there now is saved as its own copy first, so you can undo this.';
      if (!confirm(q)) return toast('Nothing was put back.');
      let r; try { r = await sb.rpc('restore_doc', {p_id:c.id}); } catch(e){ r = {error:e}; }
      if (r.error && /owner-only/.test(r.error.message || '')) r.error = {message:'Only the owner can put a copy back, signed in with the two-step code if it is on.'};
      if (r.error){ box.append(h('p',{class:'msg err',role:'alert'},'Not put back. '+AREA(k)+' is as it was. '+A.plain(r.error.message || String(r.error))));
        return toast('Could not put it back: '+A.plain(r.error.message || String(r.error))); }
      toast(AREA(k)+' is back to the copy from '+stamp(c.replaced_at)+'. What was there is kept as "before a put-back".');
      if (A.sync) A.sync.pull().catch(() => {});
      show(k);
    }
    const close = (a, b) => Math.abs(new Date(a) - new Date(b)) < 1500;
    async function show(k, at){
      list.replaceChildren(); if (!k) return;
      const [{data, error}, can] = await Promise.all([sb.rpc('doc_copies', {p_key:k}), peekOk(sb)]);
      if (error) return list.replaceChildren(h('p',{class:'msg err'}, A.plain ? A.plain(error.message) : error.message));
      let open = null;
      list.replaceChildren(...(data || []).slice(0, 40).map(c => {
        const box = h('div',{class:'peek'}), has = c.records != null;
        const label = c.why === 'restore' ? ' · before a put-back' : c.pinned && (!has || c.records > 0) ? ' · before a big removal' : '';
        const row = h('div',{class:'item'},
          h('b',null, 'As of '+stamp(c.replaced_at)),
          h('span',{class:'small muted'}, ' '+(has ? (c.records ? holds({n:c.records, has:+c.amt !== 0, amt:+c.amt || 0}, k) : 'empty') : Math.max(1, Math.round(c.size / 1024))+' KB')
            +label+' · saved by '+plainWho(c.saved_by || '?')+', replaced by '+plainWho(c.replaced_by || '?')),
          can ? h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:() => seeIt(k, c, box)},'See it'),
            h('button',{class:'btn ghost sm',type:'button',onclick:() => putBack(k, c, box)},'Put this back')) : null, box);
        if (can && at && !open && close(c.replaced_at, at)){ open = row; seeIt(k, c, box); }
        return row; }));
      if (!can) list.prepend(sendTech());
      if (open) open.scrollIntoView({block:'start'});
    }
    pick.addEventListener('change', () => show(pick.value));
    // From Recent changes: open the area and the copy that change replaced
    card.showChange = async (k, at) => { await keys;
      if (![...pick.options].some(o => o.value === k)) pick.append(h('option',{value:k}, AREA(k)));
      pick.value = k; card.scrollIntoView({block:'start'}); show(k, at); };
    return card;
  }

  // ---- recent changes: who changed what (never the contents) ----
  // Anchor 3 (a05): money actions get their own name in Recent changes, found by the time stamp on the record itself,
  // and they count as important.
  const MONEY = ['duties', 'payroll', 'pay', 'exp', 'tax', 'till', 'safe', 'handmoney', 'cashflow', 'household'];
  const near = (t, at) => !!t && Math.abs(new Date(t) - new Date(at)) < 3 * 60e3;
  // Dec 27 (a05): records saved in one tap share their time; a device clock off from the server's still finds them by
  // how many were added. "Marked 7 sales tax periods paid (before the app)", not "Owner duties changed".
  const batch = (list, r) => { const by = {}, n = r.n_after - r.n_before; list.forEach(x => x && x.at && (by[x.at] = (by[x.at] || []).concat(x)));
    const g = Object.values(by); return g.find(l => near(l[0].at, r.at)) || (n > 1 && g.filter(l => l.length === n).length === 1 ? g.find(l => l.length === n) : null)
      // Anchor 12 (a05): one payment saved on a device whose clock is off: found by its amount ("Payroll changed $1,800")
      // w30 (a05): answers changed in place (2 "amount not entered" rows swapped for 2 with $3,400) add no rows: by amount too
      || ((n >= 1 || (n === 0 && +r.amt_after !== +r.amt_before)) && r.amt_after != null && r.amt_before != null ? one(g.filter(l => (n === 0 || l.length === n) && Math.abs(l.reduce((a, x) => a + (+x.amt || 0), 0) - (r.amt_after - r.amt_before)) < 0.01)) : null); };
  const one = l => (l.length === 1 ? l[0] : null);
  // {t: the name, at: the record's own time (this device's clock, as the record shows it)} or null
  // w29 (security): rows passed in, a time clock fix (or filed answer) names ONE row only, the closest to it in time
  // (it named every row within 3 minutes: two "Fixed Sam's clock-out" rows for two changes).
  const gap = (a, b) => Math.abs(new Date(a) - new Date(b));
  const fits = (x, r) => r.tbl === 'app_docs' && (x.ref === r.ref || r.op === 'insert') && near(x.at, r.at);
  const closer = (x, o, r, rows) => o !== r && fits(x, o) && (gap(x.at, o.at) < gap(x.at, r.at) || (gap(x.at, o.at) === gap(x.at, r.at) && rows.indexOf(o) < rows.indexOf(r)));
  const named = (r, rows) => { if (r.tbl !== 'app_docs') return null; const s = A.state();
    const st = r.ref === 'duties' && batch([].concat(...Object.values(s.duties || {}).map(d => (d && d.stPaid) || [])), r);
    if (st) return {t:st[0].before ? 'Marked '+st.length+' sales tax period'+(st.length === 1 ? '' : 's')+' paid (before the app)' : 'Sales tax periods marked paid', at:st[0].at};
    const p = r.ref === 'payroll' ? s.payroll || {} : {}, est = batch(p.est || [], r), n = est ? new Set(est.map(x => x.y+x.q)).size : 0;
    // Dec 27 (a05): named for what was done; the "I paid it" record on Money now has its time too (books.js)
    // w30 (a05): "Payroll changed · amounts changed by $3,400.00" read as pay changed: named, with the amount
    const estAmt = est ? est.reduce((a, x) => a + (+x.amt || 0), 0) : 0;
    if (est) return {t:'Estimated income tax payment'+(n === 1 ? '' : 's')+' recorded'+(estAmt > 0 ? ': '+A.money(estAmt).replace(/\.00$/, '') : '')+(est[0].before ? ' (before the app)' : ''), at:est[0].at};
    const run = (p.runs || []).find(x => x.paid && near(x.paid.at, r.at));
    if (run) return {t:'Pay run marked paid', at:run.paid.at};
    // Dec 27 (a05): one tap can save more than one area (a clock-out fix also started the Payroll area: "Payroll added";
    // "2025 settled" showed as "Tax records added"). The record's own area, or an area just made, takes the act's name.
    // w36 (a05): the app's own note (auto) names a row only when no record or amount changed in it
    const same = r.n_after === r.n_before && +r.amt_after === +r.amt_before;
    const a = acts(s).filter(x => fits(x, r) && !(x.auto && !same) && !(rows || []).some(o => closer(x, o, r, rows))).sort((x, y) => gap(x.at, r.at) - gap(y.at, r.at))[0];
    return a ? (a.own || a.auto ? a : Object.assign({act:true}, a)) : null; };
  const plainN = n => String(n || 'someone').replace(/ \(sample\)$/, '');
  const dayN = iso => A.fmtDate(String(iso).slice(0, 10)).replace(/, \d{4}$/, '');
  // what was done, with its time: years marked filed, time clock fixes ("Fixed Sam's clock-out Dec 26")
  function acts(s){ const out = [];
    Object.values(s.duties || {}).forEach(d => Object.entries((d && d.filed) || {}).forEach(([y, f]) => f && f.at && out.push({ref:'duties', at:f.at, t:f.settled ? 'Marked '+y+' filed and settled' : 'Answered whether '+y+' is filed'})));
    // w36 (a05): answering "Were your past taxes paid?" writes the owner's answers and the payroll area: named for the answer
    Object.values(s.duties || {}).forEach(d => Object.entries((d && d.yrPaid) || {}).forEach(([y, r]) => { if (!r || !r.at) return;
      const t = 'Answered: '+y+' taxes '+(r.a === 'yes' ? 'paid' : r.a === 'no' ? 'not paid yet' : 'paid in part');
      out.push({ref:'duties', at:r.at, t, own:true}, {ref:'payroll', at:r.at, t, own:true}); }));
    const rs = (s.payroll || {}).rateSeen;
    if (rs && rs.at) out.push(rs.auto ? {ref:'payroll', at:rs.at, t:'Tax rate noted by the app (not an edit)', auto:true} : {ref:'payroll', at:rs.at, t:'Saw the new tax rate', own:true});
    Object.values(((s.shifts || {}).punches) || {}).forEach(l => (l || []).forEach(p => { if (!p || !p.in) return; const who = plainN(p.who), day = dayN(p.in);
      if (p.added && p.added.at) out.push({ref:'shifts', at:p.added.at, t:'Added '+who+'\'s clock-in '+day});
      (p.edits || []).forEach((e, i, E) => { if (!e.at) return; const was = e.was || {}, now = i + 1 < E.length ? (E[i+1].was || {}) : {in:p.in, out:p.out};
        const k = was.in !== now.in && was.out !== now.out ? 'times' : was.in !== now.in ? 'clock-in' : was.out !== now.out ? 'clock-out' : 'time';
        out.push({ref:'shifts', at:e.at, t:'Fixed '+who+'\'s '+k+' '+day}); }); }));
    return out; }
  const moneyName = r => (named(r) || {}).t || '';
  const TBL = {app_docs:'', desk_members:'Logins', desk_pins:'Tablet PINs', security_settings:'Security setting', store_facts:'Store facts', business_papers:'Business papers', business_profile:'Business details',
    receipts:'Receipts', vendors:'Vendors', shopify_conn:'Shopify connection', social_accounts:'Social accounts', phone_settings:'Phone line', purchase_orders:'Orders'};
  const OP = {insert:'added', update:'changed', delete:'removed', restore:'put back'};
  const what = r => TBL[r.tbl] !== undefined ? (TBL[r.tbl] || plainRef(r.ref)) : String(r.tbl || '').replace(/_/g, ' ');
  // w29 (security): a fix keeps the area's label first: "Schedule and clock changed: fixed Sam's clock-out Dec 26"
  const rowTitle = (r, rows) => { const n = named(r, rows), base = what(r)+' '+(OP[r.op] || r.op);
    return !n ? base : n.act ? base+': '+n.t.charAt(0).toLowerCase()+n.t.slice(1) : n.t; };
  A.changeWords = Object.assign(A.changeWords || {}, {moneyName, moneyAt:r => (named(r) || {}).at || '', rowTitle, MONEY});
  function changesCard(sb){
    const card = h('div',{class:'card'}, h('h2',null,'Recent changes'), h('p',{class:'muted'},'Checking…'));
    const draw = async (onlyBig) => {
      const {data, error} = await sb.rpc('audit_recent', {p_limit:60, p_tbl:null, p_ref:null});
      if (error) return safekeepMissing(card, 'Recent changes');
      const rows = (data || []).filter(r => !onlyBig || r.note || r.tbl !== 'app_docs' || MONEY.includes(r.ref));
      const flag = r => r.note === 'big removal' || r.tbl === 'desk_members' || r.tbl === 'security_settings' || r.op === 'delete';
      const toUndo = r => { const u = document.querySelector('main .undowipe'); if (u && u.showChange) u.showChange(r.ref, r.at); else if (u) u.scrollIntoView({block:'start'}); };
      card.replaceChildren(h('h2',null,'Recent changes'),
        h('p',{class:'small muted'},'Who changed what, newest first. Contents are never copied here. Logins, removals and big wipes are marked.'),
        h('label',{class:'checkrow'}, h('input',{type:'checkbox',checked:onlyBig,onchange:e => draw(e.target.checked)}), 'Only the important ones'),
        rows.length ? h('ul',{class:'setuplist'}, rows.map(r => h('li',{class:flag(r) ? 'warn' : ''},
          h('b',null, (flag(r) ? '⚠ ' : '')+rowTitle(r, rows)),
          // w29 (security): always the database's time; a device's clock can be off
          h('span',{class:'small muted'}, ' · '+stamp(r.at)+' · '+plainWho(r.actor)
            +(r.tbl !== 'app_docs' && r.ref ? ' · '+plainRef(r.ref) : '')
            +(r.note === 'big removal' ? ' · a lot was taken out of '+what(r)+(counted(r) ? ': '+counted(r) : '') : (r.note ? ' · '+r.note : '')+(r.tbl === 'app_docs' && counted(r) && !(/^amounts changed/.test(counted(r)) && moneyName(r)) ? ' · '+counted(r) : ''))
            +(r.fields && r.fields.length ? ' · '+r.fields.map(f => String(f).replace(/_/g, ' ')).join(', ') : '')),
          r.note === 'big removal' ? h('button',{class:'linkbtn small',type:'button',onclick:() => toUndo(r)},'See it and put it back ›') : null))) : h('p',{class:'small muted'},'Nothing yet.'));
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
    Promise.all([sb.rpc('security_status'), peekOk(sb)]).then(([{data, error}, can]) => {
      if (error){ card.replaceChildren(h('h2',null,'What\'s protected in your database'),
        A.whyCard('Not checked yet', 'This list appears after supabase/secure.sql has run in Supabase.', [['Open the SQL Editor', A.SUPA.sql()]], {inline:true})); return; }
      const rows = [
        [data.no_rls && !data.no_rls.length, 'Every table is locked to signed-in team members', data.no_rls && data.no_rls.length ? 'Open to the web: '+data.no_rls.join(', ') : ''],
        [data.private_hr, 'Pay, HR, payroll, safe and money records only reach managers and the owner', ''],
        [data.payroll_owner, 'Payroll is owner only', ''],
        [data.pins_server, 'Store-tablet PINs are checked by the server, with lockout after wrong tries', ''],
        [data.history && can, 'Earlier copies of every shared area are kept (the last 15, plus one a day for 14 days), so you can undo a wipe', data.history && !can ? 'Copies are kept, but putting one back needs one more setup step. Send this to whoever set up your app.' : ''],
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
  // Anchor 6 (a05): at most once a day, and not at all with a copy from this week
  const NOTE = 'shop-steady-backup-note';
  A.backupNote = (v, what) => {
    if (A.demo || !A.sb || A.myRole !== 'owner' || lastCopy()) return;
    let was = ''; try { was = localStorage.getItem(NOTE) || ''; } catch(e){}
    const now = new Date(); // redraws in the first minute keep it
    if (was && A.isoDay(new Date(was)) === A.isoDay(now) && now - new Date(was) > 60e3) return;
    const slot = h('div'); v.append(slot);
    backupsOk().then(ok => { if (ok !== false) return;
      if (!was || A.isoDay(new Date(was)) !== A.isoDay(now)) try { localStorage.setItem(NOTE, now.toISOString()); } catch(e){}
      slot.replaceWith(h('p',{class:'small muted early'}, 'Keep your own copy of '+(what || 'this')+'. ', h('a',{href:'#/backups'},'Download a copy now ›'))); });
  };
  // Anchor 3 (a01, a05, a07): the card came back on every visit to Today and right after a download. Now it shows on
  // one day at most once (redraws in the first minute keep it), and a recent complete download turns it into one line.
  const NAG = 'shop-steady-backup-nag';
  const nagNow = () => { let was = ''; try { was = localStorage.getItem(NAG) || ''; } catch(e){}
    const now = new Date();
    if (was && A.isoDay(new Date(was)) === A.isoDay(now) && now - new Date(was) > 60e3) return false;
    if (!was || A.isoDay(new Date(was)) !== A.isoDay(now)) try { localStorage.setItem(NAG, now.toISOString()); } catch(e){}
    return true; };
  // w37 (a01): no bold card on the first screen; "can't back up by itself" sits by the link, "Download a copy weekly ›"
  const copyLine = () => { const t = lastCopy();
    return h('p',{class:'small muted early backupline'}, t ? (elsewhere(t) || 'Your copy from '+stamp(t)+' is on this device.')+' ' : NOTSET+' ', h('a',{href:'#/backups'}, t ? 'Backups ›' : 'Download a copy weekly ›')); };
  // A brand-new store has nothing to lose yet, so the line waits for the first record: a sale, an expense, a customer,
  // stock, or a person besides the owner.
  const anyRecords = () => { const s = A.state(), some = x => !!x && Object.keys(x).length > 0, here = x => some((x || {})[s.site]), sh = s.shifts || {};
    return some(s.exp) || some(s.sales) || here(s.inv) || here((s.people || {}).customers) || here(sh.punches) || here(sh.sched) || some(((s.cashflow || {})[s.site] || {}).days)
      || here(s.receiving) || ((sh.team || {})[s.site] || []).some(p => p.tier !== 'owner' && !/\(sample\)/.test(p.n)); };
  A.backupLine = v => {
    if (A.demo || !A.sb || A.myRole !== 'owner' || !anyRecords()) return;
    const slot = h('div'); v.append(slot);
    backupsOk().then(ok => { if (ok !== false) return;
      if (COPIED || lastCopy() || !nagNow()) return slot.replaceWith(copyLine());
      const card = h('div',{class:'row early backuprow',role:'status'}, copyLine(), dlBtn(() => card.isConnected && card.replaceWith(copyLine())));
      slot.replaceWith(card); });
  };
  A.backupNoteReset = () => { bk = null; };

  // Wave 10 (zv335 #4): owners looked for backups in Settings and found nothing. One place for the backup status, the
  // download, undo copies and recent changes (the same cards stay on Sign-in safety too).
  function backups(v){
    v.append(head('Settings', 'Backups and download', 'Keep a copy of the store\'s records, and put back an earlier copy if something was wiped.'));
    const live = !A.demo && A.sb && A.myRole === 'owner';
    if (live) v.append(backupCard(A.sb));
    else v.append(h('div',{class:'card'}, h('h2',null,'Backups'), h('p',null,'Nightly backups run only once you sign in for real. Until then, download a copy below.')));
    if (A.downloadCard) v.append(A.downloadCard());
    if (live) v.append(undoCard(A.sb), vendorCard(A.sb), changesCard(A.sb));
  }

  A.register({id:'safety', name:'Sign-in safety', what:'Two-step sign-in, signing out other devices, and what the database protects.', tiers:['staff','lead','manager','owner'],
    views:{safety:{t:'Sign-in safety', ic:'🛡️', render}, backups:{t:'Backups and download', ic:'💾', render:backups, min:'owner'}}});
})();
