// Downtown Stube app shell. Generic core lifted from the Steady Shift test app (app/app.js):
// tiny element builder, saved state, hash router, role ("View as") and store switchers, switchable modules,
// calendar/ICS/CSV/Teams/Google Chat helpers, and Supabase sign-in (password, emailed code, persistent session).
// Feature modules (inventory.js, and later schedule.js, time.js...) plug in through window.SSApp.
(function(){
  if (window.STUBE && window.STUBE.hold) return; // leaving for another store's page (stores.js): touch nothing
  const D = window.APP_DATA;
  const $ = id => document.getElementById(id);
  // Dec 27 (a02, a04, a06, a11): signed out or on a new device, show this device's last store name (name only, kept by
  // the sign-in code below) or nothing, never the app's built-in store name, which read as someone else's store.
  try { const nm = localStorage.getItem('shop-steady-store-name'), fl = document.querySelector('#firstload b');
    if (nm){ if (fl) fl.textContent = 'Opening '+nm+'…'; document.title = nm; } } catch(e){}

  // ---------- tiny element builder (never sets innerHTML from user text) ----------
  // Only web, mail, phone, in-app (#) and relative links, plus image data: a vendor website saved as "javascript:..." is dropped.
  const safeUrl = v => { const t = String(v).replace(/[\u0000-\u0020]/g, '').toLowerCase();
    return !/^[a-z][a-z0-9+.-]*:/.test(t) || /^(https?|mailto|tel|sms|blob):/.test(t) || /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/.test(t); };
  function h(tag, attrs, ...kids){
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs){
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if ((k === 'href' || k === 'src' || k === 'action') && !safeUrl(v)) e.setAttribute(k, '#'); // links typed into records can't run code
      else e.setAttribute(k, v);
    }
    for (const c of kids.flat(9)){
      if (c == null || c === false) continue;
      e.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return e;
  }
  // Append optional parts to an element that already exists, skipping empty ones the way h() does. The browser's own
  // append() prints null as the word "null" (Dec 17 owner round: "null" under Quick start step 3). Use add(el, ...).
  const add = (el, ...kids) => { for (const c of kids.flat(9)){ if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); } return el; };
  // One answer for "the card reader stopped working" (council Dec 18): Ring up shows the short one, Ask and Skills the
  // full one. The owner's written Store rule, when there is one, still comes first where the app shows rules.
  // Round 14 (Dec 19, council r8): staff couldn't tell if a starter answer was the store's rule. One line, everywhere.
  const STARTER_SAY = 'It\'s the standard way to handle this. The owner hasn\'t written their own rule for it yet.';
  const READER = {
    short: 'The card reader stops working? Mid-sale: check Orders first so you don\'t charge twice. 1. Restart it once (hold its power button, or unplug it 10 seconds). 2. Tell the customer it\'s the reader, not their card, and offer cash. 3. No cash? Write the sale on paper and hold the item. 4. Text the owner (no answer: a manager). Never write a card number on paper. All steps: How-to guides > Card reader, scanner or printer stopped working.',
    full: 'Stopped in the middle of a sale? First look at Orders on the register: if the payment went through, don\'t charge again. 1. Restart the reader once (hold its power button, or unplug it for 10 seconds). Still out: tap the connection icon at the top of the register and reconnect it. 2. Still down? Tell the customer it\'s the reader, not their card. 3. Offer cash. 4. No cash: write the sale on paper (title, price, their name and number) and hold the item, then text the owner; if the owner doesn\'t answer, tell a manager. Never write a card number on paper. Keying a card in on the register: only if your store rules say so. All steps: How-to guides > Card reader, scanner or printer stopped working.',
  };
  const pad = n => String(n).padStart(2,'0');
  const isoDay = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  function addDays(s, n){ const d = new Date(s+'T12:00:00'); d.setDate(d.getDate()+n); return isoDay(d); }
  // Dec 31 (r04): n months on, kept on day `day` (default: s's own day) or the month's last day when it is shorter.
  // Jan 31 -> Feb 28 -> Mar 31, never Jan 31 -> Mar 3 (setMonth rolls over and skips February).
  function addMonths(s, n, day){ const [y, m, d0] = String(s).slice(0,10).split('-').map(Number), last = new Date(y, m-1+n+1, 0, 12).getDate();
    return isoDay(new Date(y, m-1+n, Math.min(day || d0, last), 12)); }
  // Kept, not made anew for every date and price: building one of these is the slow part, and a busy screen asks hundreds of times.
  const DAY_FMT = new Intl.DateTimeFormat(undefined, {month:'short',day:'numeric',year:'numeric'});
  // Dec 27 (a05): one clock. Every time on screen is this device's time, through these two (the backup panel and Recent
  // changes too, A.storeTime): a backup said "1:07 PM CST" while the drawer said "7:07 PM" on a device set to UTC.
  // Today, the schedule and the time clock all go by the device's clock, so the times shown do too.
  const TIME_FMT = new Intl.DateTimeFormat(undefined, {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const CLOCK_FMT = new Intl.DateTimeFormat(undefined, {hour:'numeric',minute:'2-digit'});
  const MONEY_FMT = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
  const fmtDate = s => { if(!s) return ''; const d = new Date(s.length === 10 ? s+'T12:00:00' : s); return isNaN(d) ? s : DAY_FMT.format(d); };
  // Dec 27 (a07, a09): the big days many stores close, by name (Schedule, Weekly, the Close card). One helper for all.
  const holidayName = d => { const x = new Date(String(d).slice(0, 10)+'T12:00:00'), m = x.getMonth() + 1, n = x.getDate(), w = x.getDay();
    return m === 1 && n === 1 ? 'New Year\'s Day' : m === 7 && n === 4 ? 'Fourth of July' : m === 12 && n === 25 ? 'Christmas'
      : m === 11 && w === 4 && n > 21 ? 'Thanksgiving' : m === 5 && w === 1 && n > 24 ? 'Memorial Day' : m === 9 && w === 1 && n <= 7 ? 'Labor Day' : ''; };
  const fmtTime = s => { const d = new Date(s); return isNaN(d) ? '' : TIME_FMT.format(d); };
  // "7:07 PM": the time of day alone (see TIME_FMT). Use this, not toLocaleTimeString.
  const clockAt = s => { const d = new Date(s); return isNaN(d) ? '' : CLOCK_FMT.format(d); };
  // Anchor 7 (a05, a07, a09): hours next to pay, to the minute, so hours x rate checks by hand ("9 h 58 min", not "10 h")
  // Dec 27 (a02): a money box takes "31,200" or "$642.80". '' is null; anything else not a number is NaN.
  const amt = v => { const s = String(v == null ? '' : v).replace(/[$,\s]/g, ''); return s === '' ? null : /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN; };
  const fmtHrs = m => { m = Math.round(+m || 0); const H = Math.floor(m/60), M = m % 60; return M ? (H ? H+' h '+M+' min' : M+' min') : H+' h'; };
  // $1,800.00 with thousands commas, the same way on every screen (en-US, whatever the device's language).
  const money = n => (n < 0 ? '-$' : '$') + MONEY_FMT.format(Math.abs(+n || 0));
  const uid = () => Math.random().toString(36).slice(2,9);
  // Demo only: believable daily sales for a small-town bookstore, the same numbers every time for a given day, so the
  // demo's Money, weekly summary and tax year look like a real store instead of $0. Never used once signed in.
  // About $300-700 a day, busier Fridays and Saturdays and in December, closed Sundays; items cost about half of sales.
  function demoSales(from, to){
    let net = 0, cogs = 0, orders = 0;
    for (let d = new Date(from+'T12:00:00'), end = new Date(to+'T12:00:00'), now = Date.now(); d < end && d.getTime() <= now; d.setDate(d.getDate()+1)){
      const wd = d.getDay(); if (wd === 0) continue;
      const k = d.getFullYear()*372 + d.getMonth()*31 + d.getDate(), r = ((Math.sin(k)*10000) % 1 + 1) % 1;
      const day = (330 + 240*r) * (wd === 5 ? 1.25 : wd === 6 ? 1.45 : 1) * (d.getMonth() === 11 ? 1.7 : d.getMonth() === 0 ? 0.75 : 1);
      net += day; cogs += day * (0.46 + 0.06*r); orders += Math.round(day / 24);
    }
    net = Math.round(net*100)/100; cogs = Math.round(cogs*100)/100;
    return {net, cogs, covered:net, missing:0, orders, lines:orders ? Math.round(orders*1.6) : 0};
  }
  // Database and network messages in plain words, so nobody sees "JWT expired" or "violates check constraint".
  const PLAIN = [
    [/failed to fetch|networkerror|load failed|network request failed/i, 'No connection right now. Your change is kept on this device and goes through when you\'re back online.'],
    [/jwt expired|invalid jwt|refresh token|session.*(missing|expired)/i, 'Your sign-in ran out. Sign out and back in, then try again.'],
    [/\bnot-member\b/, 'This login is not on the store\'s team list. Ask the owner to add you under Team logins.'],
    [/\bbig-removal\b/, 'That would remove most of a shared list, so it was not saved. A store manager can make big clean-ups.'],
    [/\bpunch-(changed|removed)\b/, 'Finished clock times can only be fixed by a store manager (Timesheets). Nothing was changed.'],
    [/\bpunch-time-device\b/, 'Your clock-in or clock-out did not save: this device\'s clock looks wrong. Set its date and time to automatic, then clock in again. Your other changes (checklist ticks and the rest) were kept.'],
    [/\bpunch-wait\b/, 'Saved. One clock time from this device was old or ran into another one, so it waits for the owner or a manager to OK it. Nothing is lost.'],
    [/\bpunch-time\b/, 'Clock times have to be for right now. Ask a store manager to fix an earlier time on Timesheets.'],
    [/\bmfa-first\b/, 'Turn on two-step sign-in for your own login first (Sign-in safety), then sign in again with your code.'],
    [/could not find the function|schema cache|(function|relation) .* does not exist/i, 'This part isn\'t set up in the database yet. The owner runs the setup file for it once in Supabase.'],
    [/permission denied|row-level security|violates row/i, 'Your login can\'t change that. Ask a store manager or the owner.'],
    [/duplicate key value/i, 'That one is already there.'],
    [/violates (check|not-null|foreign key)|invalid input syntax/i, 'Something in that entry doesn\'t fit. Check the numbers and dates and try again.'],
    [/rate limit|too many requests|\b429\b/i, 'Too many tries in a short time. Wait a minute and try again.']];
  const plain = msg => { const m = String(msg == null ? '' : msg); const hit = PLAIN.find(([re]) => re.test(m)); return hit ? hit[1] : m; };
  // Emotes: the cast's faces by feeling (art/emotes/<who>-<mood>.webp, 6 cast x 6 moods; list in art/emotes/emotes.json).
  // A missing file falls back to the plain face in art/faces/. Decorative, so alt is empty.
  const EMO_WHO = ['walt','sam','june','margot','augustus','roscoe'], EMO_MOODS = ['happy','proud','thinking','worried','surprised','celebrating'];
  function emote(who, mood, size){
    who = EMO_WHO.includes(who) ? who : 'june'; mood = EMO_MOODS.includes(mood) ? mood : 'happy'; size = size || 40;
    return h('img',{class:'emote', src:'art/emotes/'+who+'-'+mood+'.webp', alt:'', width:String(size), height:String(size), loading:'lazy', decoding:'async',
      onerror:e => { if (!/faces\//.test(e.target.src)) e.target.src = 'art/faces/'+who+'.webp'; }});
  }
  // toast(msg) or toast(msg, {who, mood}). A face shows only when the caller names a cast member (no unexplained character, Dec 9).
  // Wave 11 (zv344 #8): offline, signed in, a plain "Saved" says where it is saved
  const offSaved = t => { const a = window.SSApp; if (a && a.savedWord) return a.savedWord(t); // pass 2 (p05): offline.js, also when the server can't be reached
    if (navigator.onLine !== false || !a || a.demo || !a.sb) return t;
    if (!/^Saved\b/.test(t) || /on this device|kept here/.test(t)) return t;
    const up = 'It goes up when you\'re online.', m = /^Saved([.!:]|$)\s*/.exec(t); // w29: "Saved: Sysco $612.40 on …" too
    return m ? 'Saved on this device. ' + up + ' ' + t.slice(m[0].length) : t.replace(/^Saved\b/, 'Saved on this device').replace(/[.!]?$/, '. ' + up); };
  function toast(msg, o){ const text = offSaved(plain(msg)).trim();
    const face = o && o.who && o.mood ? emote(o.who, o.mood, 32) : null;
    const t = h('div',{class:'toast'+(text.length > 70 ? ' long' : '')+(face ? ' has-emote' : ''),role:'status'}, face, h('span',null,text)); itemOf(t, o);
    t.dataset.page = pageOf(); t.dataset.at = String(Date.now()); if (o && o.first) t.dataset.keep = '1'; tray(t); notSaved(text, o && o.ask); // fixw36 (a08): closes on a page change like an Undo
    setTimeout(()=>t.remove(), Math.min(9000, Math.max(2600, text.length * 55))); } // long messages stay long enough to read
  // fixw30 (anchor 18: a01, a07, a08): a Save that saved nothing was easy to miss in a passing message. A Save-type tap
  // that saved nothing and got a message says it by the button too: "Not saved: …" (gone on the next tap or typing).
  let saves = 0, saveTap = null, lastSave = 0;
  const SAVEWORD = /^(Save|Add|Send|Next|I paid|Finish|Fix|Done|Use)/i, WENT = /^(Saved|Added|Sent|Logged|Done|Changed|Updated|Fixed|Marked|Recorded|Moved|Removed|Copied|Thanks|You're|Undone)|✓/i;
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('main button, main input[type=submit]');
    if (!b || !(b.type === 'submit' || SAVEWORD.test((b.textContent || b.value || '').trim()))) return;
    document.querySelectorAll('main .notsaved').forEach(x => x.remove()); saveTap = {b, at:Date.now(), n:saves}; }, true);
  // ask: a calm "one more step" (anchor 19, a12: a count within the limit asks for a recount), not a failure
  function notSaved(text, ask){ const t = saveTap; if (!t || Date.now() - t.at > 1500 || saves !== t.n || !t.b.isConnected || WENT.test(text)) return; saveTap = null;
    const host = t.b.parentNode && t.b.parentNode.classList.contains('row') ? t.b.parentNode : t.b;
    if (host.nextElementSibling && host.nextElementSibling.classList.contains('cl-offask')) return; // fixp9 (p20): the open PIN box already says it
    const m = ask ? h('p',{class:'msg small notsaved',role:'status'}, ask) : h('p',{class:'msg err small notsaved',role:'alert'}, 'Not saved: '+text); host.after(m);
    const box = t.b.closest('form') || t.b.closest('.card'); if (box) box.addEventListener('input', () => m.remove(), {once:true}); }
  // Owner message boxes (round 11: text was cut at about 120 characters with no warning). Any box marked data-count
  // shows "N characters left" under it, only in the last 100 characters.
  document.addEventListener('input', e => { const t = e.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-count') || !(t.maxLength > 0)) return;
    const left = t.maxLength - t.value.length, host = t.parentNode && t.parentNode.classList.contains('row') ? t.parentNode : t;
    let c = host.nextElementSibling; if (!c || !c.classList.contains('charleft')){ c = h('p',{class:'small muted charleft'}); host.after(c); }
    c.hidden = left > 100; c.textContent = left+' character'+(left === 1 ? '' : 's')+' left'; });
  // Wave 11 (zv346 #4; roadmap step 1, no silent taps): a form button with an empty or wrong box did nothing that some
  // people could see. Say which box, by the box (and in a message). A box can say its own line with data-need; a form
  // with its own words for this says data-ownmsg.
  let needSaid = false;
  document.addEventListener('invalid', e => { const el = e.target, f = el && el.form;
    if (!f || f.hasAttribute('data-ownmsg') || needSaid) return; needSaid = true; setTimeout(() => { needSaid = false; });
    const lab = el.closest('label'), own = lab ? [...lab.childNodes].filter(n => n.nodeType === 3 || (n.tagName === 'SPAN' && !n.classList.contains('small'))).map(n => n.textContent).join(' ') : '';
    const name = (own.trim() || el.getAttribute('aria-label') || el.placeholder || 'this box').split(/ \(|: |\. /)[0].trim().slice(0, 50), v = el.validity;
    const t = el.dataset.need || (v.valueMissing ? (el.type === 'checkbox' ? 'Tick "' + name + '" first.' : 'Fill in "' + name + '" first.')
      : v.rangeUnderflow || v.rangeOverflow ? 'Check "' + name + '": ' + (el.min !== '' && el.max !== '' ? 'from ' + el.min + ' to ' + el.max : el.min !== '' ? 'at least ' + el.min : 'at most ' + el.max) + '.'
      : 'Check "' + name + '".');
    // Anchor 20 (a06): one message, by the box: inside its label when the form is a grid (it landed in another
    // column), no "Not saved" copy by the button, and a message only when the box can't be seen (a closed fold).
    const inside = !!(lab && lab.parentNode && lab.parentNode.classList && lab.parentNode.classList.contains('grid')), host = lab || el;
    let m = inside ? lab.querySelector('.needmsg') : host.nextElementSibling;
    if (!m || !m.classList.contains('needmsg')){ m = h('p',{class:'msg err small needmsg',role:'alert'}); if (inside) lab.append(m); else host.after(m); }
    m.textContent = t; (el.type === 'radio' ? el.closest('fieldset') || f : el).addEventListener('input', () => m.remove(), {once:true}); saveTap = null; // k08, k12: any answer to the question clears its line
    if (el.offsetParent === null) toast(t); else if (el.focus) el.focus(); }, true);
  // "Done · Undo" for a few seconds after something is removed or changed by one tap (playtest Dec 9: a slip had no way back).
  // Wave 2 (zv270, zv266; council r120): two saves showed two messages in one stack, each with an Undo, and a tap on
  // the top Undo took back the older save. One message with an Undo at a time: a new one closes the older messages
  // (o.keep: a second note about the same item, such as "check that phone", stays beside it).
  function undoToast(text, fn, ms, label, o){
    if (!(o && o.keep)) document.querySelectorAll('#toasttray .toast:not([data-keep])').forEach(x => x.remove());
    const t = h('div',{class:'toast long',role:'status'}, offSaved(text)+' ', h('button',{class:'linkbtn',type:'button',onclick:() => { t.remove(); try { fn(); } catch(e){ console.error(e); } }}, label || 'Undo'));
    // Round 33 (zv163, zv164; council r70): an Undo followed people to other pages, where a stray tap could undo a real
    // hold or a safety switch. It closes when the page changes (not in the first moment, so a save that opens its page keeps it).
    // w28 (a08): "Message cleared. Put it back", then Today at once: it followed them for 20 seconds. o.strict: any page change closes it.
    t.dataset.page = pageOf(); t.dataset.at = String(Date.now()); if (o && o.strict) t.dataset.strict = '1';
    t.dataset.undo = '1'; itemOf(t, o); tray(t); setTimeout(() => t.remove(), ms || 10000); return t;
  }
  // Anchor 20 (a09, a10): old messages stayed after their item changed again ("Unticked: … Undo" after the re-tick,
  // "isn't told until you tap Tell" after Tell). o.item names what a message is about: a newer message about the same
  // item closes it, and toastDone(item) closes it when the thing is redone.
  function itemOf(t, o){ if (!(o && o.item)) return; toastDone(o.item); t.dataset.item = String(o.item); }
  function toastDone(item){ document.querySelectorAll('#toasttray .toast[data-item]').forEach(x => { if (x.dataset.item === String(item)) x.remove(); }); }
  // fixp5 (p14, big text on a phone): a result drawn below (or above) what is on screen comes into view, under the
  // messages at the top. Nothing moves when it can already be seen.
  function seeIt(el){ if (!el || !el.isConnected) return; const r = el.getBoundingClientRect(), tr = document.getElementById('toasttray');
    const tb = tr && tr.children.length && tr.getBoundingClientRect().top < innerHeight / 2 ? tr.getBoundingClientRect().bottom : 0, top = Math.max(16, tb + 8);
    if (r.height && r.top >= top && r.bottom <= innerHeight) return; window.scrollTo(0, Math.max(0, scrollY + r.top - top)); }
  // Round 34 (zv167, zv168; council r73): every message was drawn at the same spot, so two or three sat on top of each
  // other. They stack in one column above the bottom bar, newest last. Wave 2 (zv266): old messages stuck to new ones,
  // so a new plain message closes the older plain ones (a message with an Undo is never closed by a plain one).
  function tray(t){
    let c = document.getElementById('toasttray');
    if (!c){ c = h('div',{id:'toasttray'}); document.body.append(c); }
    // fixw36 (anchor 24, a08): a refund showed the same words in four stacked messages. The same words never show twice.
    const said = x => { const s = x.querySelector(':scope > span'); return (s ? s.textContent : x.firstChild ? x.firstChild.textContent : '').trim(); };
    // a plain message never takes an Undo away: with the same words already there with an Undo, it is left out
    if (!t.dataset.undo && [...c.children].some(x => x.dataset.undo && said(x) === said(t))) return;
    [...c.children].forEach(x => { if (x !== t && said(x) === said(t)) x.remove(); });
    c.append(t);
    // fixw38 (anchor 26, a08): o.first ("Sent to the owner ✓") stays first, over messages the next page shows
    if (!t.dataset.undo) [...c.children].forEach(x => { if (!x.dataset.undo && !x.dataset.keep && x !== t) x.remove(); });
    t.dataset.shown = String(Date.now());
  }
  // fixw33 (anchor 21, a12): a message never sits over the button someone scrolls to. A finger or wheel scroll closes
  // the plain messages shown for 2 s or more (an Undo stays its 10 s).
  const scrollAway = () => document.querySelectorAll('#toasttray .toast:not([data-undo])').forEach(x => { if (Date.now() - +x.dataset.shown > 2000) x.remove(); });
  ['touchmove', 'wheel'].forEach(t => window.addEventListener(t, scrollAway, {passive:true}));
  // Every name kept in this browser for this store. Object.keys(localStorage) only works in the home store: in any other
  // store the storage is a wrapper (stores.js) and its keys are method names, so clean-ups quietly did nothing.
  const storeKeys = st => { st = st || localStorage; const out = []; for (let i = 0; i < st.length; i++) out.push(st.key(i)); return out; };
  const pageOf = () => (location.hash.split('/')[1] || 'home').split('?')[0];
  window.addEventListener('hashchange', () => { const pg = pageOf();
    document.querySelectorAll('.toast[data-page]').forEach(t => { if (t.dataset.page !== pg && (t.dataset.strict || Date.now() - +t.dataset.at > (t.dataset.keep ? 4000 : 1500))) t.remove(); }); });
  function copy(text, btn){
    const done = () => { if(btn){ const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(()=>btn.textContent=o,1500);} else toast('Copied'); };
    try { navigator.clipboard.writeText(text).then(done, ()=>toast('Select the text and copy it')); } catch(e){ toast('Select the text and copy it'); }
  }
  function head(eyebrow, title, lede){ return h('div',{class:'head'}, h('span',{class:'eyebrow'},eyebrow), h('h1',null,title), lede ? h('p',{class:'muted'},lede) : null); }

  // ---------- saved state (this browser only; move to Supabase tables when ready) ----------
  const KEY = 'shop-steady-v1';
  // Demo mode: no Supabase set up yet, or someone chose "Try the demo" (?demo in the address). Sample data only.
  // Signed in, a device starts empty and fills from the shared copy: sample records must never reach real data.
  const cfg = window.DESK_CONFIG || {};
  // stores.js decides, and gives the demo its own saved names, so it never touches a real store's copy on this device.
  const demo = window.STUBE ? !!window.STUBE.demo : /[?&]demo\b/.test(location.search) || !cfg.supabaseUrl || /YOUR-PROJECT-REF/.test(cfg.supabaseUrl);
  // Any store but the home store (stores.js) starts as one unnamed shop; its owner names it in quick start.
  if (!demo && window.STUBE && window.STUBE.other) D.SITES.splice(0, D.SITES.length, {id:'main', name:'Your store', type:'retail'});
  // A link to an app page that opens this same store on any device.
  const storeLink = p => window.STUBE ? window.STUBE.link(p) : new URL(p || './', location.href).href.split(/[?#]/)[0];
  const fresh = () => Object.assign(demo ? JSON.parse(JSON.stringify(D.SEED)) : {inv:{}, exp:[]}, {tier:'owner', site:D.SITES[0].id, mods:{}, setup:{}});
  let S; try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch(e){ S = fresh(); }
  S.setup = S.setup || {};
  // A real store never shows the demo's made-up records (Christian, Dec 9 2026: Stock in his own store listed
  // "Sample Novel", "Sample mug" and $66.60 at cost). They came from a phone that had opened the demo earlier, and
  // the first sync carried them into the shared copy. Signed in, they are taken out of this device's copy at start
  // and after every pull (sync.js), and that removal syncs, so the shared copy is cleaned too.
  // Only the demo's own records match: its placeholder ISBNs and SKUs, its booking codes, and the "(sample)" /
  // "Sample" labels it puts on everything else. Each record is judged on its own fields, so a real record that only
  // contains a sample note loses the note, not itself.
  const SAMPLE_CODES = new Set(['9780000000101','9780000000200','9780000000309','9780000000408','9780000000217','9780000000224',
    'GIFT-MUG-01','STAY-TOWEL-SET','STAY-COFFEE-24']);
  const isSample = x => { if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
    if (SAMPLE_CODES.has(String(x.isbn || '')) || SAMPLE_CODES.has(String(x.sku || ''))) return true;
    if (x.via === 'sample' || x.src === 'sample' || /^(HMSAMPLE|SAMPLE-)/.test(String(x.code || ''))) return true;
    if (['note','by','who','from'].some(k => String(x[k] || '').trim() === 'Sample')) return true;
    return Object.values(x).some(v => typeof v === 'string' && (/\(sample\)/i.test(v) || /^(Sample Guest|Sample Bank|Sample Credit Union)$/.test(v.trim()))); };
  function scrubSamples(st, keys){ let n = 0;
    const walk = (v, d) => { if (d > 6 || !v || typeof v !== 'object') return v;
      if (Array.isArray(v)){ for (let i = v.length - 1; i >= 0; i--){ if (isSample(v[i])){ v.splice(i, 1); n++; } else walk(v[i], d + 1); } return v; }
      Object.keys(v).forEach(k => { if (/^Sample (loft|suite)$/.test(k)){ delete v[k]; n++; } else walk(v[k], d + 1); }); return v; };
    (keys || Object.keys(st)).forEach(k => { if (!['tier','site','setup','mods'].includes(k) && st[k] && typeof st[k] === 'object') walk(st[k], 0); });
    return n; }
  // Before the demo had its own names (Dec 31 2026) it was saved where a real store's copy goes. Two kinds of leftovers,
  // and all of such a copy goes, not just the records marked as samples (it also holds made-up bills, people and pay):
  //   - nobody signed in to it and it never synced: it is only the demo's
  //   - it holds the demo's own stock list: someone tapped "Start over with sample data" over a real copy. Sent on, that
  //     would read as every real record removed, so the real one loads again from the shared copy instead.
  // sync.js start() clears the rest of it.
  const oldDemo = () => { try { return !localStorage.getItem('shop-steady-who') && !Object.keys(JSON.parse(localStorage.getItem('shop-steady-sync') || '{}') || {}).length; } catch(e){ return false; } };
  const startedOver = () => Object.values(S.inv || {}).some(l => Array.isArray(l) && l.filter(x => x && (SAMPLE_CODES.has(String(x.isbn || '')) || SAMPLE_CODES.has(String(x.sku || '')))).length > 2);
  // The mark stays on the device until sync.js forget() has taken the leftovers off: closed halfway, opened offline or
  // signed out in between, the app must not take what is left for changes someone made. Without room for the mark,
  // nothing is written, so the next start finds the same leftovers.
  const DEMOLEFT = 'ss-demo-left';
  let demoLeft = false; try { demoLeft = !demo && !!localStorage.getItem(DEMOLEFT); } catch(e){}
  // The demo opened first after that update: what was typed in the old one is still under the plain name. Bring it along.
  if (demo) try { const L = window.STUBE && window.STUBE.raw, k = 'demo:' + KEY, was = L && !L.getItem(k) && !L.getItem('shop-steady-who') && !Object.keys(JSON.parse(L.getItem('shop-steady-sync') || '{}') || {}).length && L.getItem(KEY);
    if (was && scrubSamples(JSON.parse(was))){ L.setItem(k, was); S = JSON.parse(was); S.setup = S.setup || {}; } } catch(e){}
  if (demoLeft) S = fresh();
  else if (!demo){
    const over = startedOver(), n = scrubSamples(S), only = (over || n) && oldDemo();
    demoLeft = over || !!only;
    // Nobody ever signed in to it: what was typed there is still in the demo. (Over a real copy it can't be told apart: it goes.)
    if (only) try { const L = window.STUBE && window.STUBE.raw, k = 'demo:' + KEY; if (L && !window.STUBE.other && !L.getItem(k)) L.setItem(k, L.getItem(KEY)); } catch(e){}
    if (demoLeft) S = fresh();
    if (demoLeft || n) try { if (demoLeft) localStorage.setItem(DEMOLEFT, '1'); localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){}
  }
  // save(true) stores on this device only; a plain save() also tells sync.js to send the change to the server.
  // If this device's storage is full the write fails: say so plainly (once a minute at most) instead of silently
  // losing it; the change still goes to the server when signed in, and sync.js stops trusting this device's copy.
  let full = false, fullSaid = 0;
  function save(localOnly){
    try { localStorage.setItem(KEY, JSON.stringify(S)); full = false; }
    catch(e){ full = true; if (Date.now() - fullSaid > 60000){ fullSaid = Date.now(); try { window.SSApp.toast('This device\'s storage is full, so changes can\'t be kept on it. Stay online so they reach the shared copy, and free up space (Settings > Storage).'); } catch(_){} } }
    if (window.SSApp && window.SSApp.onSaveName) window.SSApp.onSaveName();
    if (!localOnly && window.SSApp && window.SSApp.onSaved) window.SSApp.onSaved(); // pass 2 (p05): offline.js counts one save as one item
    if (!localOnly){ saves++; if (acted && Date.now() - acted.at < 3000) lastSave = Date.now(); if (window.SSApp && window.SSApp.onSave) window.SSApp.onSave(); }
    return !full;
  }
  // Setup per location: the owner's name for it, its business type and any renamed tiers.
  // A real store the owner hasn't named yet gets a plain placeholder, never the demo's store names (zv255, zv257:
  // a brand-new store opened as "The Blessed Fig Tree"). named:false until the owner types a name.
  const unnamed = id => D.SITES[0].id === id ? 'Your store' : 'Second location';
  // (The demo can mark a location as never named with name:'' to show the "not set up yet" banner, wave 4.)
  const setupOf = id => { const base = D.SITES.find(x => x.id === id) || D.SITES[0]; const o = S.setup[base.id] || {}, named = !!o.name || (demo && o.name !== '');
    // A saved kind the app no longer knows reads as a plain shop, never as a bookstore (Store-type words, Dec 24).
    return {id:base.id, name:o.name || (named ? base.name : unnamed(base.id)), named, type:(D.BUSINESS_TYPES[o.type] ? o.type : o.type ? 'retail' : base.type) || 'retail', tiers:o.tiers || {}}; };
  const site = () => setupOf(S.site);
  // Dec 27 (a01, a02, a05): the places the owner made: the named ones and the one you are in. Store pickers, "All
  // stores" lines and all-store sums use these, so a second place nobody made never shows or counts.
  const liveSites = () => D.SITES.filter(s => s.id === S.site || setupOf(s.id).named);
  // Shopify's sales come in without saying which of these places made them, so with two or more they count once, at the
  // first. shopHere(place): do they count there ('all' too)? The demo has its own made-up sales for each place.
  const shopSite = () => (liveSites()[0] || D.SITES[0]).id;
  const shopHere = id => demo || !id || id === 'all' || liveSites().length < 2 || id === shopSite();
  const shopName = () => setupOf(shopSite()).name;
  const shopElse = () => 'Shopify\'s sales all count at '+shopName()+', so no sale counts twice. If some of them were made here, they are in the numbers there. Sales Shopify doesn\'t have can be typed on Today\'s sales here.';
  const siteLive = id => liveSites().some(s => s.id === id);
  // a place the app knows that nobody made (all-store sums leave its records out; records with no store still count)
  const siteGone = id => D.SITES.some(s => s.id === id) && !siteLive(id);
  // Expenses saved for no store, or for a place nobody made: one line says so, with a list to sort them.
  // w32 (a07): x.notStore marks one the owner said is not the store's (personal or another business): kept, never in
  // any store's totals (books.js counted(), taxlog), and not asked about again.
  const strayExp = () => (S.exp || []).filter(x => !siteLive(x.site) && !x.notStore);
  // anchor 19 (a05): say whether they count. note: the screen's own words ('' = none); Money and Expenses leave them out
  // w32 (a07 PAYING-BLOCKER): one tap moved all of them (rental towels and cleaning) and changed past weeks silently.
  // Now a list: each one "This store" / "Not the store's", a Save, Undo, and what it changed in the week's left over.
  // fixw36 (a07): ym ('2026-12') lists only that month's, so December's never show under November's spending
  const strayOpen = {};
  const expTwin = x => { const k = y => String(y.payee || y.note || '').trim().toLowerCase(), t = Date.parse(x.date);
    return (S.exp || []).find(y => y !== x && !y.notStore && +y.amt === +x.amt && k(y) && k(y) === k(x) && Math.abs(Date.parse(y.date) - t) <= 7 * 864e5) || null; };
  function strayLine(note, ym){ const st = strayExp().filter(x => !ym || String(x.date).startsWith(ym)); if (!st.length || S.tier !== 'owner') return null;
    const tot = st.reduce((t, x) => t + (+x.amt || 0), 0), md = d => fmtDate(d).replace(/, \d{4}$/, '');
    const list = h('div',{class:'straylist',hidden:true}, h('p',{class:'small muted'}, 'Pick one for each, then Save. "Not the store\'s" keeps it on record, out of every store\'s totals.'),
      // fixp8 (p19): who typed each one, and a likely copy (same amount and payee or note within 7 days) is flagged
      h('ul',{class:'setuplist'}, st.map(x => h('li',null, h('span',null, md(x.date)+' · '+(x.payee || x.note || x.cat || 'Expense')+(x.payee && x.note ? ' ('+x.note+')' : '')+' · '+money(+x.amt || 0)+' · '+(x.by ? 'by '+String(x.by).replace(/ \(sample\)$/, '') : /\(sample\)/.test(x.note || '') ? 'sample' : 'who typed it was not kept')),
        expTwin(x) ? h('span',{class:'small warn straytwin',style:'display:block'}, 'Maybe typed twice: same amount and payee on '+md(expTwin(x).date)+'.') : null,
        h('div',{class:'row',role:'radiogroup','aria-label':'Whose is it?'}, h('label',{class:'small'}, h('input',{type:'radio',name:'stray-'+x.id,value:'here'}), ' This store'), ' ',
          h('label',{class:'small'}, h('input',{type:'radio',name:'stray-'+x.id,value:'not'}), ' Not the store\'s (personal or another business)'), ' ',
          h('button',{class:'linkbtn small straydel',type:'button',onclick:() => { const i = S.exp.indexOf(x); if (i < 0) return; S.exp.splice(i, 1); save(); route(); // fixp9 (p22): a copy or mistake goes
            undoToast('Removed '+money(+x.amt || 0)+' · '+(x.payee || x.note || x.cat || 'Expense')+'.', () => { S.exp.splice(Math.min(i, S.exp.length), 0, x); save(); route(); }); }},'Remove'))))),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => sortStray(st, list)},'Save')));
    // fixw37 (a05): the list closed by itself when Money drew again (the tax adding up). It stays open (strayOpen, this page)
    const sk = 'stray' + (ym || ''); list.dataset.keepopen = sk; if (strayOpen[sk]) list.hidden = false;
    const b = h('button',{class:'linkbtn',type:'button','aria-expanded':String(!list.hidden),onclick:() => { list.hidden = !list.hidden; strayOpen[sk] = !list.hidden; b.setAttribute('aria-expanded', String(!list.hidden)); }},'See them and choose ›');
    // fixp11 (p24): "3 expenses have no store" next to two that read as new: a likely copy is counted as one
    const cp = st.filter((x, i) => { const y = expTwin(x), j = y ? st.indexOf(y) : -2; return y && j < i; }).length;
    return h('div',{class:'small stray-exp'}, h('p',{class:'small'}, st.length+(st.length === 1 ? ' expense' : ' expenses')+' ('+money(tot)+') '+(st.length === 1 ? 'has' : 'have')+' no store'+(cp ? ' ('+cp+(cp === 1 ? ' looks' : ' look')+' like a copy)' : '')+(note == null ? ' (not in Spent until moved)' : note ? ' '+note : '')+': ', b), list); }
  async function sortStray(st, list){
    const pick = st.map(x => [x, (list.querySelector('input[name="stray-'+x.id+'"]:checked') || {}).value]).filter(p => p[1]);
    if (!pick.length) return toast('Pick This store or Not the store\'s for at least one.');
    // the weeks of the ones that move here: their left over before and after (weekly.js), so nothing changes silently
    const W = window.SSApp || {}, wkOf = W.weekOf, left = W.weekLeftAt, wks = wkOf && left ? [...new Set(pick.filter(p => p[1] === 'here').map(p => wkOf(p[0].date)))].sort().reverse().slice(0, 2) : [];
    const was = await Promise.all(wks.map(w => left(w).catch(() => null)));
    const old = pick.map(([x]) => [x, x.site, x.notStore]), here = site();
    pick.forEach(([x, v]) => { if (v === 'here') x.site = S.site; else { x.notStore = true; x.site = ''; } }); // '' : no place ever counts it
    save();
    const now = await Promise.all(wks.map(w => left(w).catch(() => null)));
    const cur = wkOf ? wkOf(isoDay(new Date())) : '', wkName = w => w === cur ? 'This week\'s' : wkOf && w === wkOf(addDays(isoDay(new Date()), -7)) ? 'Last week\'s' : 'Week of '+fmtDate(w).replace(/, \d{4}$/, '')+':';
    const whole = v => (v < 0 ? '−' : '')+money(Math.abs(Math.round(v))).replace(/\.00$/, '');
    const chg = wks.map((w, i) => was[i] != null && now[i] != null && Math.round(was[i]) !== Math.round(now[i]) ? wkName(w)+' left over: '+whole(was[i])+' → '+whole(now[i]) : '').filter(Boolean);
    const nH = pick.filter(p => p[1] === 'here').length, nN = pick.length - nH;
    route();
    undoToast('Saved: '+[nH && nH+' moved to '+here.name, nN && nN+' marked not the store\'s'].filter(Boolean).join(', ')+'.'+(chg.length ? ' '+chg.join('. ')+'.' : ''),
      () => { old.forEach(([x, s0, n0]) => { x.site = s0; if (n0) x.notStore = n0; else delete x.notStore; }); save(); route(); toast('Put back as they were.'); }, 15000); }
  const btype = () => D.BUSINESS_TYPES[site().type] || D.BUSINESS_TYPES.retail || Object.values(D.BUSINESS_TYPES)[0];
  const tierName = id => (site().tiers[id] || (btype().tiers||{})[id] || (D.TIERS.find(t => t.id === id)||{}).name || id);
  const tier = () => { const t = D.TIERS.find(t => t.id === S.tier) || D.TIERS[0]; return {id:t.id, name:tierName(t.id)}; };

  // ---------- views, modules and role tiers ----------
  // VIEWS: id -> {t:title, ic:icon, mod:module id}. Modules switch on/off per store and per role (owner decides).
  const VIEWS = {home:{t:'Home', ic:'🏠'}}, R = {}, homeHooks = [], ownerHooks = [];
  // Each Home card remembers which module added it (the one registered just before), so areas.js can show it in that module's area.
  let lastMod = null;
  [homeHooks, ownerHooks].forEach(arr => { arr.push = function(...fs){ fs.forEach(f => { if (typeof f === 'function' && !f.mod) f.mod = lastMod; }); return Array.prototype.push.apply(this, fs); }; });
  // A view can also say min:'manager' (that role and up, whatever the module allows) and hidden:true (reached by link only).
  // area:'money' (with group:'Books and taxes') puts it in one of the five owner areas; see areas.js.
  function register(mod){ // mod: {id, name, what, tiers:[...], views:{id:{t,ic,render,min,hidden,area,group}}}
    D.MODULES[mod.id] = D.MODULES[mod.id] || {name:mod.name, what:mod.what, tiers:mod.tiers};
    lastMod = mod.id;
    for (const v in mod.views){ const x = mod.views[v];
      if (VIEWS[v] && VIEWS[v].mod && VIEWS[v].mod !== mod.id) console.warn('View "'+v+'" from '+mod.id+' replaces the one from '+VIEWS[v].mod);
      VIEWS[v] = {t:x.t, ic:x.ic, mod:mod.id, min:x.min, hidden:!!x.hidden, area:x.area, group:x.group}; R[v] = x.render; }
  }
  // A module starts on when the location's business type lists it (or lists no modules at all); the owner can change it.
  // A kind's `hide` list (biztypes-data.js) starts those tools off, e.g. ISBN search for a café; the owner can still turn them on.
  // Wave 8: a rental tool hidden for the kind stays on once this location has a unit or a stay in (D.BIZ.NO_RENT).
  const hasRent = () => { const u = (S.upkeep || {})[S.site] || {}, st = (S.stays || {})[S.site] || {}; const own = btype().fam === 'away' ? (u.units || []).filter(n => ((u.info || {})[n] || {}).kind === 'rental') : u.units || []; return !!(own.length || (st.inc || []).length); };
  const kindHides = m => (btype().hide || []).includes(m) && !(D.BIZ && (D.BIZ.NO_RENT || []).includes(m) && hasRent());
  const modState = m => ((S.mods[S.site]||{})[m]) || {on:(!btype().modules || btype().modules.includes(m)) && !kindHides(m), tiers:(D.MODULES[m]||{}).tiers || D.TIERS.map(t=>t.id)};
  // The kind's words: word('things') is "books" in a bookstore and "cleanings" for a cleaning business.
  const WORDS = {thing:'item', things:'items', place:'store', ready:'your order is ready', job:'order'};
  const word = k => (btype().words || {})[k] || WORDS[k] || k;
  // Store-type words (Christian's pick, Dec 24; zv255-257 and the Dec 17 owners saw book words in a hardware store,
  // a cafe and a salon). words() is the counter's vocabulary for this store: what a customer asks for, what it's
  // called, how to order one in. A bookstore reads exactly as before; any other kind, or one we don't know, gets plain
  // shop words, never book words. kind: bookstore | retail | food | services (from the type's base).
  const KW = {
    bookstore:{thing:'book', things:'books', name:'title', find:'Title, author or ISBN', quick:'Title, author, their name and phone', caught:'Title, author, anything you caught.',
      example:'e.g. Abby wants I Have No Mouth and I Must Scream, Harlan Ellison', orderFor:'special order a book', order:'Order a book', dontHave:'A book we don\'t have', so:'special order', sos:'special orders'},
    retail:{find:'Item name, brand or barcode', quick:'What they want, their name and phone', caught:'What they want, anything you caught.',
      example:'e.g. Abby wants the blue rain jacket in a medium', orderFor:'order something for a customer', order:'Order for a customer', so:'customer order', sos:'customer orders'},
    food:{find:'Item name or barcode', quick:'What they want, their name and phone', caught:'What they want, how many, when they need it.',
      example:'e.g. Abby wants two dozen scones for Friday at 9', orderFor:'take an order for a customer', order:'Take a customer order', so:'customer order', sos:'customer orders'},
    services:{find:'Product name, brand or barcode', quick:'What they want, their name and phone', caught:'What they want, anything you caught.',
      example:'e.g. Abby wants a bottle of the shampoo we use', orderFor:'order something for a customer', order:'Order for a customer', so:'customer order', sos:'customer orders'}
  };
  // work done at the customer's place: the quick note is a new job, not a product to order in
  const AWAYW = {quick:'What they need, their name and phone', caught:'What they need, and anything you caught.', example:'e.g. Abby wants the work done before the end of the month'};
  function words(){
    const t = btype(), b0 = t.base || (t.usesIsbn ? 'bookstore' : ''), b = b0 === 'cafe' ? 'food' : KW[b0] ? b0 : 'retail', k = noCounter() ? Object.assign({}, KW[b], AWAYW, t.id === 'cleaning' ? {example:'e.g. Abby wants a deep clean before they move out'} : {}) : KW[b], tw = t.words || {};
    // retail and food say the kind's own thing (game, dish); services sell products at the counter, so "item"
    const thing = b === 'bookstore' ? 'book' : b !== 'services' && tw.thing ? tw.thing : 'item', things = b === 'bookstore' ? 'books' : b !== 'services' && tw.things ? tw.things : 'items';
    // Wave 5 (zv287): a salon says clients and services. who/whos and service/services default to customer and item.
    const who = tw.who || 'customer', out = {};
    Object.entries(k).forEach(([x, v]) => { out[x] = who === 'customer' ? v : v.replace(/\bcustomer/g, who); });
    return Object.assign({name:'item name', dontHave:'Something we don\'t have'}, out, {kind:b, isBook:b === 'bookstore', thing, things, a:(/^[aeiou]/.test(thing) ? 'an ' : 'a ')+thing, type:t.name || '',
      who, whos:tw.whos || who + 's', Who:who.charAt(0).toUpperCase() + who.slice(1), service:tw.service || thing, services:tw.services || things});
  }
  // Jan 1 2027 (k01-k12: the app played as a coffee shop, a cleaning company and a game shop): does a built-in lesson,
  // answer, rule or choice belong to this kind of business? only:[...] = just these, not:[...] = all but these. Each name
  // is a kind (games), its base (bookstore, retail, cafe = every food kind, services) or 'nocounter' (work done at the
  // customer's place: cleaning, lawn, contractor). Nothing said = it suits everyone. Data stays plain: {.., only:['cafe']}.
  const noCounter = () => btype().fam === 'away' && (btype().hide || []).includes('till');
  const kindNames = () => { const t = btype(); return [t.id || site().type, t.base].concat(noCounter() ? ['nocounter'] : []); };
  const suits = x => { const k = kindNames(), has = l => l.some(n => k.includes(n));
    return !x || ((!x.only || has(x.only)) && (!x.not || !has(x.not))); };
  // one line per kind: forKind({bookstore:'..', games:'..', nocounter:'..'}, 'everyone else'); the first name that fits wins
  const forKind = (o, other) => (Object.entries(o).find(([k]) => suits({only:[k]})) || [0, other])[1];
  // k01, k02 (Jan 1 2027): "your books" (the accounts), "a master copy" and "ready to copy" are not stock: never swapped
  const KEEP = /\b(?:from your(?: own)? books|master copy|ready to copy)\b/g, keepPut = s => s.replace(KEEP, x => '\u0001' + KEEPS.indexOf(x) + '\u0001'), keepGet = s => s.replace(/\u0001(\d)\u0001/g, (_, i) => KEEPS[+i]), KEEPS = ['from your books', 'from your own books', 'master copy', 'ready to copy'];
  // Book words in a shared lesson line, swapped for this store's words (a bookstore gets the line untouched).
  const ownWords = s => { const w = words(); if (w.isBook || typeof s !== 'string') return s;
    // round 3: what to write down about the item, and showing it, in words that fit what the store sells
    s = s.replace('(edition, format, volume)', w.kind === 'food' ? '(flavor, size, how many)' : forKind({games:'(the full name, which edition, base game or expansion)'}, '(size, color, how many)')).replace('wrong edition', 'wrong item').replace(/\beach series\b/g, 'each item').replace('toward the shelf or the book', 'toward the shelf or the item')
      .replace('Volume 1 matters most: it\'s where every new reader starts. Keep it deeper than the later volumes.', 'Your best sellers matter most. Keep more of those, and fewer of everything else.').replace('Volume 1 matters most: keep it deeper.', 'Your best sellers matter most: keep more of those.').replace('Core series: 2-3 of vol 1, 1-2 of the rest. Others: 1.', 'Sells every week: enough to last until the next delivery. Others: 1 or 2.')
      .replace(/(show (?:them|her|him) (?:the|a) book) cover-out/gi, '$1').replace(/hand it over cover-out/g, 'hand it over').replace(/(name), cover-out, /g, '$1, show it, ').replace(/is a copy that has to come back/g, 'is an item that has to come back');
    if (w.kind === 'services') s = s.replace(/\bevery shelf\b/g, 'every room'); // w37 (a03): a salon's backup tip
    if (w.who !== 'customer') s = s.replace(/\bcustomers\b/g, w.whos).replace(/\bcustomer\b/g, w.who).replace(/\bCustomers\b/g, w.Who + 's').replace(/\bCustomer\b/g, w.Who);
    return keepGet(keepPut(s).replace(/\ba book\b/g, w.a).replace(/\bbooks\b/g, w.things).replace(/\bbook\b/g, w.thing).replace(/\btitles\b/g, w.name+'s').replace(/\btitle\b/g, w.name)); };
  // Stock screens (boxes, counts, claims) say item, whatever the kind sells: a café's box has items in it, not dishes.
  const stockWords = s => words().isBook || typeof s !== 'string' ? s : keepGet(ownWords(keepPut(s).replace(/\b(?:book|title)s\b/g, 'items').replace(/\b(?:Book|Title)s\b/g, 'Items').replace(/\ba (?:book|title|copy)\b/g, 'an item').replace(/\bA (?:book|title|copy)\b/g, 'An item').replace(/\b(?:book|title)\b/g, 'item')
    .replace(/\bcopies\b/g, 'items').replace(/\bcopy of\b/g, 'of').replace(/\bcopy\b/g, 'item').replace(/\bISBNs\b/g, 'item numbers').replace(/\bISBN\b/g, 'item number').replace(/\bitems and items\b/g, 'items')));
  // Screen names in the kind's words (titles in biztypes-data.js); the screen's own name comes back for other kinds.
  // Wave 8 (zv316): a book icon (Inventory, Keep in stock) reads as a box for any other kind.
  const retitle = () => { const t = btype().titles || {}, book = words().isBook; for (const v in VIEWS){ const x = VIEWS[v]; if (x.t0 == null) x.t0 = x.t; x.t = t[v] || x.t0;
    if (x.ic0 == null) x.ic0 = x.ic; x.ic = !book && x.ic0 === '📚' ? '📦' : x.ic0; } };
  // Painted icons (critique Dec 6) in the comic style, art/icons/<id>.webp, keyed by view or area id
  // (list: art/icons/icons.json). Used on the tabs, the area doors and the Front desk buttons, where a whole row
  // can be painted; screen grids keep emoji so one row never mixes the two. Anything without one keeps its emoji.
  const PAINTED = new Set(["home", "money", "people", "stock", "grow", "learn", "settings", "checklists", "cwant", "pickup", "checkin", "till", "schedule", "clock", "jot", "ask", "handoff", "teamvoice", "quests", "training", "knowhow", "skills", "handbook", "scan", "orders", "vendors", "custmem", "bills", "taxlog", "safety"]);
  const icon = (key, emoji) => PAINTED.has(key)
    ? h('span',{class:'ic pic','aria-hidden':'true'}, h('img',{src:'art/icons/'+key+'.webp', alt:'', width:'64', height:'64', decoding:'async'}))
    : h('span',{class:'ic','aria-hidden':'true'}, emoji);
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  // Signed in, "View as" offers only your own level and below (the database says which level you have).
  // Wave 6 (zv296, council r124 A1): on the shared tablet the person tapped in with their PIN acts with their own level,
  // never the login's (a manager tapped in on the owner's login could make themselves Owner and saw the owner's to-dos).
  // Nobody tapped in there is Front desk: anyone at the counter may be standing at it, whoever's login it is signed in with.
  const tapTier = () => sharedTablet() ? levelOf(whoNow()) : null;
  // The level of the person who typed their PIN. The Team list says it, but that list is a shared record a Front desk
  // login can write to, so when the database can say too (kw.lvl, from check_pin_level) it is never more than that.
  // Asked and the database knows of no level for them: manager and owner screens stay shut. Never asked (an older
  // database, the demo): the Team list alone, as before.
  const levelOf = kw => { const p = kw && ((S.shifts && S.shifts.team && S.shifts.team[S.site]) || []).find(x => kw.id ? x.id === kw.id : x.n === kw.n), t = p && RANK[p.tier] ? p.tier : 'staff';
    if (!kw || kw.lvl === undefined) return t;
    return rankTier(Math.min(RANK[t], RANK[kw.lvl] || RANK.lead)); };
  let loginRole; // the login's level from the database (sync.js); SSApp.myRole reads lower while someone lower is tapped in
  const roleNow = () => { const t = tapTier(); return t && loginRole && (RANK[t] || 1) < (RANK[loginRole] || 1) ? t : loginRole; };
  const myRank = () => { const t = tapTier(), r = window.SSApp && window.SSApp.myRole ? (RANK[window.SSApp.myRole] || 1) : 4; return t ? Math.min(r, RANK[t] || 1) : r; };
  const rankTier = n => Object.keys(RANK).find(k => RANK[k] === n) || 'staff';
  // Tapped in: the screens use that person's level; after Switch or the auto-lock they read as Front desk ('-'). The
  // login's own level comes back when the device is no longer the store tablet.
  function tapSync(){ const kw = sharedTablet() && whoNow(), id = kw ? kw.id : sharedTablet() ? '-' : '';
    if (id === (S.tapId || '')) return;
    if (id){ if (!S.tapId) S.ownTier = S.tier; S.tapId = id; S.tier = rankTier(myRank()); }
    else { if (S.ownTier) S.tier = S.ownTier; delete S.tapId; delete S.ownTier; }
    save(true); try { if (rendered) window.SSApp.fillSwitchers(); } catch(e){ /* not drawn yet */ } }
  const clampTier = () => { tapSync(); if ((RANK[S.tier] || 1) > myRank()){ S.tier = rankTier(myRank()); save(true); } };
  // Counting a cash drawer is the store's choice: some stores don't count every shift. Off hides the count screens, steps
  // and reminders; nothing counted before is erased, and sales, refunds, the Safe log and the money pages never read it.
  const DRAWER_VIEWS = ['till', 'drawerlog', 'cashtrain'];
  const drawerOn = () => modState('till').on && !(((S.mods[S.site] || {}).nodrawer || {}).on);
  const setDrawer = on => { const m = S.mods[S.site] = S.mods[S.site] || {}, st = modState('till'); m.nodrawer = {on:!on}; if (on && !st.on) m.till = Object.assign({}, st, {on:true}); save(); renderNav(current); };
  const SHOP_ONLY = ['productfix', 'pricecheck']; // round 3 (k01, k02): these two only read a Shopify product list
  const viewOn = v => { const m = VIEWS[v] && VIEWS[v].mod; if (!m) return true; if (SHOP_ONLY.includes(v) && window.SSApp && window.SSApp.ownStock && window.SSApp.ownStock() && !((S.mods[S.site] || {})['view:'+v] || {}).on) return false; if (DRAWER_VIEWS.includes(v) && !drawerOn()) return false; if ((btype().hideViews || []).includes(v) && !((S.mods[S.site] || {})['view:'+v] || {}).on) return false; if (VIEWS[v].min && (RANK[S.tier]||1) < RANK[VIEWS[v].min]) return false;
    const st = modState(m); return st.on && st.tiers.includes(S.tier); };
  // k08 (the app played as a cleaning company): tiles for a counter and a stock room, where the work is done at the
  // customer's place. Only the buttons go: the screens still open from a link, a search or an old bookmark.
  const COUNTER_ONLY = ['ringup', 'sell', 'till', 'checkin', 'gift', 'posguide', 'trace', 'downstairs', 'scan', 'fast', 'neworder', 'signups', 'refund', 'cardcheck', 'stack', 'usedin', 'oneoff'],
    COUNTER_HOME = COUNTER_ONLY.concat(['pickup', 'cwant', 'sellus']); // a cleaner's own Home: a lead takes the requests
  // Going downstairs is about a basement: a bookstore keeps its button, any other kind has it once a room there is one
  const basement = () => { try { return window.SSApp.facts.spaces().some(x => (x.level != null && x.level !== '' && +x.level <= 0) || /basement|cellar|downstairs/i.test(x.name || '')); } catch(e){ return false; } };
  const fits = (k, home) => k === 'downstairs' && !words().isBook && !basement() ? false : !noCounter() || !(home ? COUNTER_HOME : COUNTER_ONLY).includes(k);
  const listed = v => viewOn(v) && !!VIEWS[v] && !VIEWS[v].hidden && fits(v);

  // The first level (Front desk) gets a simple app: a few big buttons, no side menu, no level switcher.
  // Six daily buttons; the rest wait under "More" (critique Dec 6: 17 tiles was too many for the counter).
  // "Customer wants…" is one door for books to order, quick notes, sold-out items and customer comments.
  // Round 15 (council r11): Ring up a sale moved up from More (zv92, zv94 hunted for it with a customer waiting).
  // Wave 5 (zv290, council r123 B13): the note for the next shift moved up from More, next to the checklist.
  const SIMPLE = [['checklists','✅','Today\'s checklist'],['ringup','🧾','Ring up a sale'],['sell','🧾','Ring up a sale'],['handoff','🔁','Note for next shift'],['cwant','🙋','Customer wants…'],['pickup','🛍️','Customer pickup'],['checkin','📦','Check in a delivery'],
                  ['till','💵','Cash drawer'],['schedule','📅','My schedule and pay'],['needowner','✋','I need the owner'],['away','🧭','Need a decision?'],
                  ['refund','↩️','Return or refund','#/away/refund','away'], // anchor 3 (a11): added last, nothing moves
                  ['rough','😣','Rough moment with a customer?','#/away/rudeme','away'], // anchor 14 (a11, a12): the rude-customer help, added last
                  ['signups','🎟️','Event sign-ups'], // feature 2 (Dec 31): only while an event is planned in the next 2 weeks (events.js tileGate), added last
                  ['gift','🎁','Gift card or store credit'], // feature 3 (Dec 31): gift.js, added last
                  ['sellus','📚','Someone\'s selling us books','#/usedin/buy','usedin'],
                  ['unsafe','🆘','I feel unsafe','#/away/unsafe','away'], ['lowsup','🧴','Supplies are low','#/out','out'],
                  ['cleanhouse','🧽','Clean a house','#/turnover','turnover'], ['houses','🏠','Houses you clean','#/units','units']]; // k08 (round 2): cleaning only, added last // fixp6 (p16): step 6 of Price used books, added last
  const SIMPLE_MORE = [['doors','🔑','Door codes'],['fast','🎤','Listen for an order'],['trace','🔎','Where is it?'],['neworder','📝','Take a customer order'],['calendar','🗓️','What\'s coming up'],['stack','📚','Price a stack'],['usedin','🏷️','Price used books'],['oneoff','🏺','Add a one-off item'],['socialhub','📣','Social media and website'],['posguide','🧭','Guide me in Shopify POS'],['cardcheck','📇','Check a rewards phone number'],['turnover','🛏️','Turnover between guests'],['teamvoice','💬','Let it out: rants and ideas'],['ask','🙋','Ask a question'],['quests','⭐','Quests and bonuses'],
                  ['training','🎓','Training'],['knowhow','🏪','How we do it here'],['skills','🪜','What I can do'],['handbook','📖','How this store runs'],['rules','⚖️','Store rules']];
  const simple = () => S.tier === 'staff';
  // Front desk tiles show what is waiting behind them ("2 on hold", "3 of 5 done"). A module adds one with
  // SSApp.badges.pickup = () => ({t:'2 on hold', hot:true}); hot ones stand out. Empty or null shows nothing.
  const badges = {};
  // A tile can also wait for a module's own yes: SSApp.tileGate.socialhub = () => onTheTeam. No yes, no tile.
  const tileGate = {unsafe:() => noCounter(), lowsup:() => noCounter(), cleanhouse:() => suits({only:['cleaning']}), houses:() => suits({only:['cleaning']}), turnover:() => !suits({only:['cleaning']})}, menuGate = {}; // fixp3 (p08): menuGate[k] shows a front desk Menu entry its Home tile hides
  const badgeOf = k => { try { const b = badges[k] && badges[k](); return b && b.t ? b : null; } catch(e){ console.error(e); return null; } };
  const WEEKDAY = {weekday:'long', month:'long', day:'numeric'};
  // The person's first name for "Good morning, Christian". The sign-in name falls back to the email when nobody typed a
  // name, and "owner@…" read as "Hi, owner" (Christian, Dec 9): an email is never a name. Then their own row on the team list.
  function firstName(){
    const A = window.SSApp, ok = n => (n = String(n || '').replace(/ \(sample\)$/,'').trim()) && !/@/.test(n) ? n.split(/\s+/)[0] : '';
    // Wave 6 (zv296): on the shared tablet, the person tapped in (not the login: "Good afternoon, Olive" greeted the manager).
    const kw = sharedTablet() && whoNow(); if (kw) return ok(kw.n);
    // fixw32 (a06): "View as" Front desk is a preview: no "Good morning, <owner>" on the clerk's screen
    if (previewFrom()) return '';
    let n = ok(A.myName); if (n) return n;
    const em = String(A.myEmail || (/@/.test(A.myName || '') ? A.myName : '')).toLowerCase();
    const team = ((S.shifts || {}).team || {})[S.site] || [];
    const me = em && team.find(p => String(p.email || '').toLowerCase() === em);
    return me ? ok(me.n) : '';
  }
  // Before the store has a name, a plain welcome: no sign-in name, no time-of-day hello (council r119 #7).
  // k05: "St Mark church, Linda" got "Hi St". The first name only when the name is clearly one person's; anything else
  // (a church, a school, a company, a couple, a title) is greeted by the whole name.
  const hiName = n => { const s = String(n || '').replace(/ \(sample\)$/, '').replace(/\s+/g, ' ').trim(), w = s.split(' ');
    return !s ? 'there' : w.length < 2 ? s : w.length > 3 || /[,&+/\d]/.test(s) || /^(st|saint|mt|the|mr|mrs|ms|mx|dr|rev|pastor|fr|sr|team|city|town|village|county)\.?$/i.test(w[0])
      || /\b(and|of|inc|llc|ltd|co|corp|company|church|chapel|parish|ministr\w*|temple|synagogue|mosque|school|college|university|library|museum|club|group|team|center|centre|office|hotel|inn|motel|clinic|hospital|hall|bank|cafe|café|bar|grill|restaurant|shop|store|studio|salon|apartments?|properties|realty|association|society|foundation|department|dept|family)\b/i.test(s) ? s : w[0]; };
  const hello = () => { if (!site().named) return 'Welcome'; const hr = new Date().getHours(), n = firstName(); return (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening')+(n ? ', '+n : ''); };
  // No name yet (signed in as the owner): one small link to add it, right under the hello.
  function nameAsk(){
    const A = window.SSApp; if (!site().named || firstName() || previewFrom() || A.demo || !A.sb || A.myRole !== 'owner' || !A.myEmail || kioskDev() || sharedTablet() || S.kioskWho) return null;
    const box = h('span',{class:'nameask'});
    const open = () => { const inp = h('input',{type:'text',maxlength:'40',autocomplete:'given-name',placeholder:'Your first name','aria-label':'Your first name'});
      const save = async e => { e.preventDefault(); const n = inp.value.trim(); if (!n) return;
        const r = await A.sb.rpc('set_member', {p_email:A.myEmail, p_role:'owner', p_name:n}); if (r.error) return toast(r.error.message);
        A.myName = n; toast('Nice to meet you, '+n.split(/\s+/)[0]+'.'); route(); };
      box.replaceChildren(h('form',{class:'row nameform',onsubmit:save}, inp, h('button',{class:'btn sm',type:'submit'},'Save'))); inp.focus(); };
    box.append(h('button',{class:'linkbtn small',type:'button',onclick:open},'What should we call you?'));
    return box;
  }
  // After an emailed-code sign-in with no password yet: one quiet line on Today, never a pop-up over it (Dec 10).
  function pwLine(){
    // Anchor 10 (a01): never on a store tablet or a shared device, where a PIN person could set the signed-in login's password
    const n = window.SSApp.pwNudge; if (!n || kioskDev() || sharedTablet() || S.kioskWho) return null;
    const gone = () => { window.SSApp.pwNudge = null; route(); };
    return h('p',{class:'pwline small'}, '🔑 Choose a password, so next time you can sign in without waiting for an email. ',
      h('button',{class:'linkbtn',type:'button',onclick:() => n.open(gone)},'Choose one'), ' · ',
      h('button',{class:'linkbtn',type:'button',onclick:() => { n.later(); gone(); }},'Not now'));
  }
  const homeTile = (k, ic, t, href, cls) => { const b = badgeOf(k);
    return h('a',{class:'tile big'+(cls ? ' '+cls : ''),href:href || '#/'+k,'aria-label':b ? t+', '+b.t : null}, icon(k, ic), k === 'checklists' ? h('h2',{class:'hb'},t) : h('b',null,t), // fixp3 (p06): a heading to jump to
      b ? h('span',{class:'badge'+(b.hot ? ' hot' : ''),'aria-hidden':'true'}, b.t) : null); };
  // Anchor 5 (a11): the store-mode "Hi, Sam" screen shows the main Home buttons too, the same tiles in Home's order
  const homeTiles = ks => { const els = SIMPLE.filter(([k,,,,vk = k]) => ks.includes(k) && fits(k, true) && VIEWS[vk] && viewOn(vk) && (!tileGate[k] || (() => { try { return tileGate[k](); } catch(e){ return false; } })()))
    .map(([k, ic, t, href]) => homeTile(k, ic, t, href)); return els.length ? h('div',{class:'bigtiles'}, els) : null; };
  function simpleHome(v){
    const owner = window.SSApp.myRole === 'owner' || (window.SSApp.demo && RANK[S.tier] >= RANK.owner);
    let line = badges._today ? (() => { try { return badges._today(); } catch(e){ return ''; } })() : '';
    if (owner && /^(No shift|Not on the schedule)/.test(line)) line = ''; // owners aren't on the schedule; "No shift for you today" read as wrong (Dec 9)
    // Dec 27 anchor 13 (a12): on a phone the clock card sat ~950px down under the customer box. Clocked out: Clock in here.
    const cs0 = window.SSApp.clockState ? window.SSApp.clockState() : null;
    const hiIn = cs0 && !cs0.in && !cs0.shiftToday && !cs0.refused && window.SSApp.clockInNow
      ? h('button',{class:'btn hiclockin',type:'button',onclick:() => { const err = window.SSApp.clockInNow(); if (err) toast(err); }},'Clock in') : null;
    const dayP = h('p',{class:'muted'}, new Date().toLocaleDateString(undefined, WEEKDAY) + (line ? ' · '+line : '')); try { if (window.SSApp.evTodayLink) window.SSApp.evTodayLink(dayP); } catch(e){} // fixp9 (p20): today's event links to its sign-ups (events.js)
    v.append(h('div',{class:'simplehead'}, h('h1',{class:'simplehi'}, hello()), dayP, nameAsk(), hiIn));
    // "What do I do right now?" one answer, by moment (Christian, Dec 9: the most intuitive first thing):
    //   starting a shift  -> a big Clock in, then this shift's checklist
    //   a job waiting     -> the one next step (checklist, plan), then the customer box
    //   at the counter    -> "A customer wants…" with Scan, first
    // Everything else sits under it and in the buttons.
    const A = window.SSApp, cs = A.clockState ? A.clockState() : null;
    let nx = null; try { nx = window.SSRamp && SSRamp.nextUp(); } catch(e){}
    const nextCard = () => window.SSJune ? SSJune.home() : window.SSRamp ? SSRamp.card() : null;
    // fixp14 (p29): a call-out morning: Today's team above "A customer wants" for whoever runs the day (shifts.js A.teamFirst)
    const team = A.teamToday ? A.teamToday() : null, teamUp = !!(team && A.teamFirst && A.teamFirst());
    const jot = () => { if (teamUp && !team.parentNode) add(team); return A.quickJot ? A.quickJot() : null; };
    const add = el => { if (el) v.append(el); };
    // Wave 1 (zv260, council r119): the last shift's note leads Today, above the clock and the next step (handoff.js)
    add(A.homeClockOut ? A.homeClockOut() : null); // Dec 27 anchor 11 (a11): on the clock? Clock out at the top (shifts.js)
    add(A.handoffCard ? A.handoffCard() : null);
    add(A.tellCard ? A.tellCard() : null); // Dec 27 (a09): a schedule change the manager told them about (shifts.js)
    // Wave 3 (zv275, council r121): a new clerk's three first steps, short and dismissible, at the top (ramp.js)
    add(window.SSRamp && SSRamp.firstWeek ? SSRamp.firstWeek() : null);
    let mc = null;
    const starting = !!(cs && !cs.in && cs.shiftToday);
    if (starting){ mc = cs.card(true); add(mc); if (teamUp) add(team); if (nx && nx.kind !== 'clear') add(nextCard()); }
    else if (nx && nx.kind !== 'clear'){ add(nextCard()); add(jot()); }
    else add(jot());
    add(window.SSJune && SSJune.askLine ? SSJune.askLine() : null); // one slim line to ask anything (Dec 11)
    if (team && !team.parentNode) add(team); // fixp13 (p29): who works today; in charge today: the whole team card (shifts.js)
    add(A.rushRow ? A.rushRow() : null); // fixp4 (p10): Return, Gift card or credit, Hold in one row on a phone (frontdesk.js)
    const below = starting ? null : A.myClock ? A.myClock() : null; if (below) mc = below;
    const aw = A.awayCard ? A.awayCard() : null; if (aw) v.append(aw); // the owner is away: who's in charge, ask the app first
    if (below) v.append(below); // clock out and breaks, under the main thing
    add(pwLine());
    const tile = homeTile;
    // One thing at a time: the end-of-day recap and "Do this next" (ramp.js) sit above the buttons.
    if (window.SSRamp){ const m = SSRamp.askMode && SSRamp.askMode(); if (m) v.append(m); const r = SSRamp.recap(); if (r) v.append(r); }
    const rf = window.SSTraining && SSTraining.refreshCard ? SSTraining.refreshCard() : null; if (rf) v.append(rf); // spaced quick-check refresher (training.js)
    // On a new person's first days, buttons their plan hasn't reached yet wait under "More" (never locked).
    const later = window.SSRamp && SSRamp.simpleLater ? SSRamp.simpleLater() : null;
    const keys = SIMPLE.filter(([k,,,,vk = k]) => fits(k, true) && VIEWS[vk] && viewOn(vk) && (!tileGate[k] || (() => { try { return tileGate[k](); } catch(e){ return false; } })())), moreKeys = SIMPLE_MORE.filter(([k]) => fits(k, true) && VIEWS[k] && viewOn(k) && (!tileGate[k] || (() => { try { return tileGate[k](); } catch(e){ return false; } })()));
    const tiles = keys.filter(([k,,,,vk = k]) => !later || !later.has(vk)).map(([k,ic,t,href]) => tile(k, ic, t, href));
    const waiting = later ? [...keys, ...moreKeys].filter(([k,,,,vk = k]) => later.has(vk)).map(([k,ic,t,href]) => tile(k, ic, t, href)) : [];
    const more = moreKeys.filter(([k]) => !later || !later.has(k)).map(([k,ic,t]) => tile(k, ic, t));
    // Clock in right here on a tablet; phones keep the store tablet as the time clock.
    const tablet = Math.min(screen.width, screen.height) >= 600 && (navigator.maxTouchPoints > 0 || matchMedia('(any-pointer:coarse)').matches);
    const clock = VIEWS.clock && viewOn('kiosk');
    if (clock && (tablet || (window.SSApp.clockShared && window.SSApp.clockShared())) && !mc) tiles.unshift(tile('clock', '⏱️', 'Clock in or out', '#/clock'));
    v.append(h('div',{class:'bigtiles'}, tiles));
    if (A.brokeCard) v.append(A.brokeCard()); // wave 3 (zv274): something broke goes to the owner as a repair (shifts.js)
    const sl = !mc && A.sharedClockLine ? A.sharedClockLine() : null; if (sl) v.append(sl); // PINs on: the time fix stays one tap from Home
    if (more.length) v.append(h('details',{class:'card later'}, h('summary',null, 'More: training and your store\'s how-tos'), h('div',{class:'bigtiles'}, more)));
    if (waiting.length) v.append(h('details',{class:'card later'}, h('summary',null, waiting.length+' more buttons open up as your first days go'),
      h('div',{class:'bigtiles'}, waiting), h('button',{class:'linkbtn small',type:'button',onclick:()=>window.SSRamp.showAll()},'Show them all now')));
    const hint = clock && !tablet && !mc && window.SSApp.clockHint ? window.SSApp.clockHint() : null;
    if (hint) v.append(h('p',{class:'small muted'}, hint));
  }
  R.home = v => {
    if (simple()) return simpleHome(v);
    if (window.SSAreas) return window.SSAreas.today(v);
    v.append(head(site().name+' · '+btype().name, 'Good to see you', 'Pick what you need. Owners can turn modules on or off for each role under Modules.'));
    const g = h('div',{class:'grid g3'});
    Object.keys(VIEWS).filter(k => k !== 'home' && listed(k)).forEach(k => g.append(h('a',{class:'tile',href:'#/'+k}, h('span',{class:'ic','aria-hidden':'true'},VIEWS[k].ic), h('b',null,VIEWS[k].t))));
    v.append(g);
    homeHooks.forEach(f => { try { f(v); } catch(e){ console.error(e); } });
    if (S.tier === 'owner') ownerHooks.forEach(f => { try { f(v); } catch(e){ console.error(e); } });
  };
  VIEWS.modules = {t:'Modules', ic:'🧩'};
  // k01, k04, k08: what a tool does, for a store that isn't a bookstore (a bookstore reads the tool's own line)
  const MODWHAT = {
    catalog:'One search across every vendor\u2019s item list with stock, cost, margin and special-order price; managers load vendor item lists (CSV), Faire exports and stock files.',
    orders:'One order per vendor, with stock per line; send by upload file, email or the vendor\u2019s site, then it waits in Receiving.',
    receiving:'Track orders from Faire, Amazon and your other vendors; read invoices and packing slips; check shipments in and update your counts.',
    keepstock:'How many of each item to keep, the log of every order you placed, and the "already ordered" warning on every reorder.',
    reinvest:'Where the next money for stock should go: refills first, then what sells fastest, filled to a budget.',
    series:'For things sold in numbered sets: gaps, sold-out ones that were selling, what to order and who asked.',
    trends:'What is popular now, mixed with your own sales and what customers ask for, with how sure the call is.',
    listorder:'Order a whole customer list: shelf first, margin per item with the price that hits your target, arrival vs needed-by, one order sheet per vendor.',
    testbuys:'A monthly budget for trying new items, with a keep-or-stop scorecard.'};
  R.modules = v => {
    v.append(head('Owner', 'Modules and who sees them', 'Sell or switch on each module separately, or as a bundle. Changes apply to this store.'));
    if (S.tier !== 'owner'){ v.append(needLevel('owner', 'Changing modules')); return; }
    // fixp14 (p31): online orders, pickup and delivery are not a module here: Shopify does them. Say so where an owner looks.
    v.append(h('div',{class:'card soft modonline'}, h('p',{class:'small'}, h('b',null,'Online orders, pickup and local delivery'), ' are not a module here: you set them up in Shopify. ', h('a',{href:'#/guide/online'},'What this app sees of them ›'))));
    // Jan 1 2027 (k01-k12): book tools that start off for this kind sit folded at the end, not between its own
    const bookTools = words().isBook ? null : h('details',{class:'card modbooks'}, h('summary',null, h('b',null,'Made for bookstores'), ' (off for this store)'));
    for (const m in D.MODULES){
      if (m === 'setup') continue; // always on for the owner
      const st = modState(m), card = h('div',{class:'card'}, h('h2',null,D.MODULES[m].name), h('p',{class:'small muted'},!words().isBook && MODWHAT[m] || stockWords(D.MODULES[m].what)), D.PAUSED && D.PAUSED[m] ? h('p',{class:'small'},D.PAUSED[m]) : null);
      const set = () => { S.mods[S.site] = S.mods[S.site] || {}; S.mods[S.site][m] = st; save(); renderNav(current); };
      card.append(h('label',{class:'checkrow'}, h('input',{type:'checkbox',checked:st.on,onchange:e=>{st.on = e.target.checked; set();}}), 'On for this store'));
      D.TIERS.forEach(t => card.append(h('label',{class:'checkrow'}, h('input',{type:'checkbox',checked:st.tiers.includes(t.id),onchange:e=>{st.tiers = e.target.checked ? [...new Set([...st.tiers,t.id])] : st.tiers.filter(x=>x!==t.id); set();}}), tierName(t.id))));
      (bookTools && !st.on && ((D.BIZ || {}).BOOKISH || []).concat('bookintake', 'series').includes(m) ? bookTools : v).append(card);
    }
    if (bookTools && bookTools.children.length > 1) v.append(bookTools);
  };

  function renderNav(view){
    const nav = $('nav'); nav.textContent = '';
    if (window.SSAreas && !simple()){ window.SSAreas.nav(nav, view); return menuLinks(nav); }
    Object.keys(VIEWS).filter(listed).filter(k => k !== 'modules' || S.tier === 'owner')
      .forEach(k => nav.append(h('a',{href:'#/'+k,'aria-current':k===view?'page':null}, icon(k, VIEWS[k].ic), VIEWS[k].t)));
    menuLinks(nav);
  }
  // fixw37 (anchor 25, a12): ☰ Menu had settings only. It starts with Home and the screens this person can open
  // (the same list as the tabs). On a locked store tablet: Home only.
  function menuLinks(nav){ const tm = $('topMore'); if (!tm) return; let box = $('menuLinks');
    if (!box){ box = h('nav',{class:'menulinks',id:'menuLinks','aria-label':'Screens'}); tm.prepend(box); }
    const locked = kioskDev() && !whoNow(), gate = k => { const g = menuGate[k] || tileGate[k]; return !g || (() => { try { return g(); } catch(e){ return false; } })(); };
    // front desk: the same buttons as Home (not every screen)
    // fixp12 (p27): plus Training, so a lesson the owner made is one tap away (its Home tile stays under More)
    const L = locked ? [] : simple() ? SIMPLE.filter(([k,,,,vk = k]) => fits(k, true) && VIEWS[vk] && viewOn(vk) && gate(k)).map(([k,ic,t,href]) => h('a',{class:'topbtn',href:href || '#/'+k}, ic+' '+t)).concat(VIEWS.training && viewOn('training') ? [h('a',{class:'topbtn',href:'#/training'},'🎓 Training')] : [])
      : [...nav.querySelectorAll('a[href^="#/"]')].filter(a => a.getAttribute('href') !== '#/home').map(a => h('a',{class:'topbtn',href:a.getAttribute('href')}, a.textContent.trim()));
    box.replaceChildren(h('a',{class:'topbtn menuhome',href:locked ? '#/kiosk' : '#/home'},'🏠 Home'), ...L); }
  // w33 (a01): the owner's or manager's Menu has the counter tablet setup; not shown on the store tablet itself
  function kioskLink(){ const who = document.querySelector('header .who'); let kl = $('kioskLink');
    if (who && !kl){ kl = h('a',{class:'topbtn',id:'kioskLink',href:'#/kiosk'},'Store tablet (Store mode)'); who.insertBefore(kl, $('safetyLink')); }
    let shared = false; try { shared = !!localStorage.getItem('shop-steady-kiosk') || localStorage.getItem('shop-steady-shared') === '1'; } catch(e){}
    if (kl) kl.style.display = (RANK[S.tier] || 1) >= RANK.manager && VIEWS.kiosk && viewOn('kiosk') && !shared ? '' : 'none'; }
  function fillSwitchers(){ retitle();
    // The header names the store you're in, with the app's name small (bot playtests: "Downtown Stube" up top and
    // "Pine Street Books" on every page read as two different places).
    // Not named yet: just the app's name, so nothing reads as the store's name (zv255). Wave 8 (zv316, zv318): under
    // the store's name it says "app", so owners don't read it as someone else's store.
    // fixw22 (12 of 12 bots still read it as another business): a named store shows only its own name, here and in
    // the browser tab. The product name stays where no store is named yet.
    const br = document.querySelector('header .brand'), sn = site() && site().named && site().name;
    // Dec 27 (a01, a06, a12): not named yet, the header and the tab say "Your store", never the app's sample name
    if (br && !sn) br.replaceChildren(h('span',{class:'mark','aria-hidden':'true'}), 'Your store');
    if (br && sn) br.replaceChildren(h('span',{class:'mark','aria-hidden':'true'}), h('span',{class:'brand-txt'}, h('span',{class:'brand-store'}, sn)));
    document.title = sn || 'Your store';
    const ts = $('tierSel'), ss = $('siteSel'); ts.textContent = ''; ss.textContent = '';
    clampTier();
    // Anchor 10 (a09, a08): a level above yours is left out of the list, not only hidden (still refused below if picked)
    D.TIERS.forEach(t => { if (RANK[t.id] <= myRank()) ts.append(h('option',{value:t.id,selected:t.id===S.tier},tierName(t.id))); });
    // Dec 27 (a01): the store picker listed a "Second location" nobody made. It lists the places that have a name (and
    // the one you are in), shows only when there are two, and never to the front desk.
    // w31 (a03): "Add a second location" sat in the top bar and one tap made a location. It is on Setup now, with a question
    // first and a way to remove one (setup.js).
    kioskLink();
    const live = liveSites(), sw = ss.closest('label');
    live.forEach(s => ss.append(h('option',{value:s.id,selected:s.id===S.site},setupOf(s.id).name)));
    if (sw) sw.hidden = live.length < 2 || S.tier === 'staff';
  }
  // Wave 4 (zv286; council r122 #20): picking a lower level in "View as" is a preview. Signed in, your login says so;
  // in the demo this device remembers the level you came from (this tab only), so "Back to Owner" knows the way.
  const PREVKEY = 'ss-preview-from';
  const previewFrom = () => { const A = window.SSApp;
    if (A.myRole) return (RANK[A.myRole] || 1) > (RANK[S.tier] || 1) ? A.myRole : null;
    let f = null; try { f = sessionStorage.getItem(PREVKEY); } catch(e){}
    return f && (RANK[f] || 0) > (RANK[S.tier] || 1) && (RANK[f] || 0) <= myRank() ? f : null; };
  const sharedTablet = () => { try { return !!localStorage.getItem('shop-steady-kiosk') || localStorage.getItem('shop-steady-shared') === '1'; } catch(e){ return false; } };
  // Wave 7 (zv311 #4): a level above yours (Owner for a tapped-in manager) is hidden; if it is picked anyway, say why.
  $('tierSel').addEventListener('change', e => { const was = S.tier, want = e.target.value; S.tier = want; clampTier();
    if (S.tier !== want) toast('You can view the app as '+tierName(S.tier)+' or below. That is your level here.');
    try { if ((RANK[S.tier] || 1) < (RANK[was] || 1)){ if (!sessionStorage.getItem(PREVKEY) || (RANK[sessionStorage.getItem(PREVKEY)] || 0) < (RANK[was] || 1)) sessionStorage.setItem(PREVKEY, was); }
      else if ((RANK[S.tier] || 1) >= (RANK[sessionStorage.getItem(PREVKEY)] || 0)) sessionStorage.removeItem(PREVKEY); } catch(err){}
    save(true); fillSwitchers(); go('home'); });
  $('siteSel').addEventListener('change', e => { S.site = e.target.value; save(); fillSwitchers(); route(); });
  let current = 'home', param = '';
  function go(v){ if (location.hash === '#/'+v) route(); else location.hash = '#/'+v; }
  // Nov 2026: the first level (Bookseller) became the basic one: store mode, checklists, schedule, own pay, Team voice.
  // Stock, receiving, customers and vendors, notes and tax records start at Shift lead. Owners who saved module
  // settings before that get the change once; they can still turn any module back on for the first level.
  const BASIC_OFF = ['count','inventory','notes','people','taxlog','receiving'];
  function basicTier(){
    if (!S.mods || S.mods._basic2 || (window.SSApp.myRole && window.SSApp.myRole !== 'owner')) return;
    for (const site in S.mods) if (site !== '_basic2' && S.mods[site]) BASIC_OFF.forEach(m => { const st = S.mods[site][m]; if (st && st.tiers) st.tiers = st.tiers.filter(t => t !== 'staff'); });
    S.mods._basic2 = true; save();
  }
  const kioskDev = () => { try { return !!localStorage.getItem('shop-steady-kiosk'); } catch(e){ return false; } };
  // Wave 6 (zv293, Christian picked "Build it next"): on a shared device (store mode, or marked shared) the person who
  // tapped their name and PIN on "Who's working?" is the one using the app until Switch or the auto-lock. The lock
  // time is the owner's setting (minutes, default 5). Elsewhere a PIN tap still lasts 2 minutes.
  // Dec 27 anchor 16 (a10): 2 minutes by default (it was 5); the owner's own pick stays.
  const lockMs = () => { const o = (S.shifts && S.shifts.opts && S.shifts.opts[S.site]) || {}; return Math.max(1, +o.lockMin || 2) * 60000; };
  const whoMs = () => sharedTablet() ? lockMs() : 120000;
  // Dec 27 anchor 14 (a10): real time on this device (Date.now, never an app clock offset). A tap-in stamped in the
  // future (the device clock was set back) no longer stays open for good: it counts as timed out.
  const whoNow = () => { const kw = S.kioskWho, d = kw && Date.now() - kw.at; return kw && kw.n && d > -60000 && d < whoMs() ? kw : null; };
  // Store mode: the manager or owner who tapped in with their PIN, while it is still open (no lock since the last tap).
  function storeOpenFor(){ const kw = whoNow(); if (!kw) return null;
    const p = ((S.shifts && S.shifts.team && S.shifts.team[S.site]) || []).find(x => x.id === kw.id);
    return p && RANK[levelOf(kw)] >= RANK.manager ? p : null; }
  // May the person here change the login this device is signed in with (its password, its two-step code)? On the store
  // tablet only someone tapped in at the login's own level or above: a clerk, or a manager on the owner's login, may not.
  function loginIsMine(){ if (!sharedTablet()) return true; const A = window.SSApp, kw = whoNow(); if (!kw || !storeOpenFor()) return false;
    return RANK[levelOf(kw)] >= (RANK[(A.mfa && A.mfa.listed_role) || loginRole] || 1); }
  // Wave 8 (zv317 #5, council r125): the owner stayed tapped in on the store tablet after closing and opening the app
  // again (inside the lock time). A fresh open starts at "Who's working?" when a manager or the owner was tapped in, or
  // someone the team list doesn't know. Anchor 5 (a01): a reload too (a closed app on a tablet often comes back as a
  // reload), so Money never opens again without the PIN. fixw33 (anchor 21, a10): a clerk too ("reload kept me signed
  // in"): every fresh open of a shared device starts at "Who's working?". What they typed waits for their own PIN.
  try { if (S.kioskWho && sharedTablet()){ S.kioskWho = null; save(true); sessionStorage.removeItem('ss-tellq'); } } catch(e){}
  // The level of the person at this device. On a shared tablet the login may be the owner's while a clerk is tapped in, so
  // a screen everyone can open, but that shows more to a manager, asks this and not the login. Nobody tapped in = staff.
  function tierHere(){ if (!sharedTablet()) return S.tier;
    const kw = whoNow(), t = kw ? levelOf(kw) : 'staff';
    return (RANK[t] || 1) < (RANK[S.tier] || 1) ? t : S.tier; }
  // The device's own login is below manager: the server keeps the schedule, the clock settings, the drawer settings and the
  // like as they were (supabase/secure.sql), whoever typed a PIN here. Those controls are not shown then, only ownPhone().
  const lowLogin = () => !demo && !!loginRole && (RANK[loginRole] || 1) < RANK.manager;
  const ownPhone = what => h('p',{class:'small muted ownphone'}, what + ' on your own phone, signed in as you.');
  const highLogin = () => (RANK[S.ownTier] || 1) > 1; // the tablet is signed in above Front desk
  // Wave 7 (zv305 #4): screens a manager's PIN never opens (Settings, Team logins) say "Only the owner".
  function ownerOnly(v){ const a = window.SSAreas && SSAreas.AREAS.find(x => x.id === v); if (a) return !!a.owner;
    if (!VIEWS[v]) return false; const t = S.tier; let ok; S.tier = 'manager'; try { ok = viewOn(v); } finally { S.tier = t; } return !ok; }
  function storeLocked(v){
    if (!sharedTablet() || !VIEWS[v] || v === 'kiosk' || v === 'clock') return false;
    if (storeOpenFor()) return false;
    // Wave 4 (zv279, zv283): Today and the area pages carry the owner's cards (tax due, money left, labor, missed drawer
    // counts) when the tablet is signed in above Front desk. They wait for a manager's or the owner's PIN too.
    if ((v === 'home' || (window.SSAreas && SSAreas.AREAS.some(a => a.id === v))) && (S.tier !== 'staff' || (!whoNow() && highLogin()))) return true;
    const t = S.tier; let ok; S.tier = 'staff'; try { ok = viewOn(v); } finally { S.tier = t; }
    // Wave 3 (zv271): the Money page showed "spent this month" and totals by category to anyone at the counter.
    // Sign-in safety and Connect your AI are open to every level on your own phone, but on the shared tablet they act on
    // whoever's login it is signed in with, so they wait for a manager's or the owner's PIN too.
    return !(ok && !['money', 'safety', 'connectai'].includes(v));
  }
  // Wave 4 (zv283): an unlock stayed open until someone found Done. Each tap keeps it open; the lock time with no tap,
  // a new PIN, Done or Switch closes it, and the screen goes back to "Who's working?".
  let wasOpen = null, bumped = 0, lastAct = 0;
  const bump = e => { lastAct = Date.now(); const kw = whoNow(); if (!sharedTablet() || !kw) return; if (!(e && warnEl && warnEl.contains(e.target))) hideWarn();
    if (Date.now() - bumped < 5000) return; bumped = Date.now(); kw.at = bumped; save(true); };
  ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, bump, true));
  // Wave 6: typed text on the screen is kept as a draft for the same person before the auto-lock, and put back when
  // they come back to that screen (8 hours at most).
  const LOCKDRAFT = 'ss-lockdraft';
  function lockCheck(){
    if (!rendered || !sharedTablet() || !S.kioskWho || whoNow()) return;
    autoLock(); }
  function autoLock(){ hideWarn(); payAt = 0; keepFor(S.kioskWho);
    S.kioskWho = null; save(true); dropUndo(); lockEvent(); location.hash = '#/kiosk'; route(); // v396: the auto-lock clears held drafts too
  }
  // The typed text and the screen, kept for the same person's next PIN (the auto-lock, and a reload or close: fixw33)
  function keepFor(kw){ if (!kw) return; const main = $('main'), pay = payShown();
    const typed = main && [...main.querySelectorAll(TYPED)].some(el => el.value.trim() && el.value !== dflt(el));
    // Private words stay off the device's storage: those two screens look after their own drafts.
    try { if (typed && !/^#\/(teamvoice|meetings)/.test(location.hash)) localStorage.setItem(LOCKDRAFT, JSON.stringify({id:kw.id, hash:location.hash, vals:typedNow(main), at:Date.now()})); } catch(e){}
    // Dec 27 anchor 10 (a10): after the PIN, the same person goes back to the screen they were on (not anyone else)
    // Anchor 16 (a10): never back to a screen with pay showing
    try { if (!pay && !/^#\/(kiosk|home)?$/.test(location.hash || '#/')) localStorage.setItem(LOCKBACK, JSON.stringify({id:kw.id, hash:location.hash, at:Date.now()})); } catch(e){}
  }
  window.addEventListener('pagehide', () => { if (rendered && sharedTablet() && whoNow()) keepFor(whoNow()); });
  // Dec 27 anchor 16 (a10): a clerk checked their pay and walked away. With pay showing it locks after 30 s with no tap,
  // and leaving that screen locks at once if they are not clocked in and it showed for 30 s. Before any idle lock a
  // "Still here?" bar gives 10 s and an "I'm here" button (a drawer count keeps its typed numbers for the same person).
  const PAY_MS = 30e3, WARN_MS = 10e3;
  let payAt = 0, warnEl = null;
  const payShown = () => !!document.querySelector('main details.mypay[open]');
  function hideWarn(){ if (warnEl){ warnEl.remove(); warnEl = null; } }
  function showWarn(left){ const s = Math.max(1, Math.ceil(left / 1000));
    if (!warnEl){ const till = /^#\/till/.test(location.hash);
      warnEl = h('div',{class:'lockwarn',role:'alert'}, h('span',{class:'sr'}, 'Still here? The tablet locks in 10 seconds.'+(till ? ' Your typed counts stay for you.' : '')),
        h('span',{'aria-hidden':'true'}, 'Still here? Locking in ', h('b',{class:'lw-s'}), ' s'+(till ? '. Your typed counts stay for you.' : '')),
        h('button',{class:'btn sm',type:'button',onclick:() => { bump(); hideWarn(); }}, 'I\'m here'));
      document.body.append(warnEl); }
    warnEl.querySelector('.lw-s').textContent = s; }
  function idleTick(){ if (!rendered) return; lockCheck();
    const kw = sharedTablet() && whoNow(); if (!kw){ hideWarn(); return; }
    const now = Date.now(), pay = payShown();
    // a tap inside the 5 s save gap still counts
    if (lastAct > kw.at + 1000 && now - kw.at > whoMs() - WARN_MS - 2000){ kw.at = lastAct; save(true); }
    if (pay && !payAt) payAt = now; else if (!pay && !/^#\/myhours/.test(location.hash)) payAt = 0;
    // fixw33 (anchor 21, a10): tapped in again after clocking out to check something and walked off: "Hi, Kayla" and
    // Clock in stayed for anyone. Someone not working now (not on the clock, no start time sent) locks after 30 s too.
    // Front desk and shift leads only (a manager or the owner doing paperwork keeps the owner's lock time), and not on the
    // drawer screen: counting a stack of bills can take longer than 30 s without a tap.
    const off = (RANK[levelOf(kw)] || 1) < RANK.manager && !!(window.SSShifts && SSShifts.workingId) && !SSShifts.workingId(kw.id) && !/^#\/(till|cashtrain)/.test(location.hash);
    const left = Math.max(kw.at, lastAct) + (pay || off ? Math.min(PAY_MS, whoMs()) : whoMs()) - now;
    if (left <= 0) autoLock(); else if (left <= WARN_MS) showWarn(left); else hideWarn(); }
  setInterval(idleTick, 1000);
  document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.mypay') && e.target.open && !payAt) payAt = Date.now(); }, true);
  window.addEventListener('hashchange', e => { const was = payAt, kw = sharedTablet() && whoNow(); payAt = 0;
    if (!was || !kw || !/#\/myhours/.test(e.oldURL || '') || /#\/myhours/.test(location.hash) || Date.now() - was < PAY_MS) return;
    if (window.SSShifts && SSShifts.inNow && SSShifts.inNow(kw.id)) return;
    autoLock(); });
  const LOCKBACK = 'ss-lockback';
  // The screen to go back to for this person (30 minutes at most), or ''. Read once: any tap-in clears it.
  function lockBack(id){ let d = null; try { d = JSON.parse(localStorage.getItem(LOCKBACK) || 'null'); localStorage.removeItem(LOCKBACK); } catch(e){}
    return d && d.id === id && Date.now() - d.at < 30 * 60e3 ? d.hash : ''; }
  // Wave 9 (zv327 #8): an Undo belongs to the person who did it, so a lock takes it away.
  // Anchor 4 (a10): so does any other message or tip ("You are $2.00 over…" stayed on Who's working?).
  const dropUndo = () => document.querySelectorAll('#toasttray .toast, .lk-tip').forEach(x => x.remove());
  function lockDraft(main){ let d = null; try { d = JSON.parse(localStorage.getItem(LOCKDRAFT) || 'null'); } catch(e){}
    const kw = whoNow(); if (!d || !kw) return;
    if (Date.now() - d.at > 8 * 3600e3){ try { localStorage.removeItem(LOCKDRAFT); } catch(e){} return; }
    if (d.id !== kw.id || d.hash !== location.hash) return;
    try { localStorage.removeItem(LOCKDRAFT); } catch(e){}
    putTyped(main, d.vals || {}); toast('The app locked while you typed. Your text is back.'); }
  setInterval(() => { if (!rendered) return; if (!sharedTablet() || wasOpen === null) return; const open = !!storeOpenFor(); if (open !== wasOpen) route(); }, 5000);
  const LOCKED_OPEN = ['kiosk', 'clock', 'jot', 'needowner', 'doors']; // Door codes asks for a PIN itself (doors.js)
  // Dec 27 anchor 11 (a10): Lock / switch person keeps the screen too, like the auto-lock (the same person's PIN only).
  // Clock out and Done lock without it: the next tap-in starts on the Hi card.
  function lockSwitch(){ const kw = whoNow();
    try { if (kw && !/^#\/(kiosk|home)?$/.test(location.hash || '#/')) localStorage.setItem(LOCKBACK, JSON.stringify({id:kw.id, hash:location.hash, at:Date.now()})); } catch(e){}
    lockNow(); }
  function lockNow(){ S.kioskWho = null; save(true); dropUndo(); lockEvent(); location.hash = '#/kiosk'; route(); }
  // Screens drop what they hold for the person (Tell queue, expense draft and photo) on 'ss-lock'.
  function lockEvent(){ try { sessionStorage.removeItem('ss-tellq'); document.dispatchEvent(new Event('ss-lock')); } catch(e){} }
  let routeLater = 0, inCarry = false, changedEl = null, clearing = false; // keep-typing redraws (council r110, below)
  let pressed = false, afterTap = null; // a finger (or mouse button) is down: a box's redraw waits for the tap (Dec 27, a03)
  let press = 0; const tapDone = n => { if (n !== press || !pressed) return; pressed = false; const f = afterTap; afterTap = null; if (f) f(); };
  document.addEventListener('pointerdown', () => { pressed = true; press++; }, true);
  document.addEventListener('click', () => { const n = press; if (pressed) setTimeout(() => tapDone(n), 0); }, true);
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { const n = press; setTimeout(() => tapDone(n), 400); }, true));
  let lastWho = '', lastTier = ''; // the tapped-in person's id and the level at the last draw
  let lastHash = null; // re-drawing the same screen (a tick, an add) keeps your place; a new screen starts at the top
  // fixw30 (a06, a07): Today's "Fix it" opens #/timesheets/fix.<id>, which tidies its address to #/timesheets. That is
  // still the same screen: the next redraw keeps the open form and what was typed in it.
  { const rs = history.replaceState.bind(history);
    history.replaceState = (st, t, url) => { const was = location.hash; rs(st, t, url); if (rendered && lastHash === was) lastHash = location.hash; }; }
  // Coming back to the app after the phone closed it (switching apps can do that): the first draw puts back the
  // screen's place and open sections, if it is the same screen and under an hour old (Christian, Dec 9).
  const PLACE = 'ss-place';
  let pendingPlace; // read once, kept until the screen itself (not "Loading this screen…") is drawn
  function savePlace(){ if (!rendered || $('app').hidden) return;
    try { localStorage.setItem(PLACE, JSON.stringify({hash:location.hash, y:window.scrollY, open:[...openParts($('main'))], at:Date.now()})); } catch(e){} }
  function takePlace(){ let p = null;
    try { p = JSON.parse(localStorage.getItem(PLACE) || 'null'); localStorage.removeItem(PLACE); } catch(e){}
    // Dec 27 (a02): Business details opens at the top after a reload (it landed mid-form, so a save looked lost)
    return p && p.hash === location.hash && !/^#\/bizinfo/.test(p.hash) && Date.now() - p.at < 60 * 60e3 && p.y > 0 ? p : null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') savePlace(); });
  window.addEventListener('pagehide', savePlace);
  function route(){
    if (pendingPlace === undefined) pendingPlace = takePlace();
    const back = pendingPlace && pendingPlace.hash === location.hash ? pendingPlace : null;
    // Dec 27 (read of v398): another person tapped in is not a redraw: nothing typed is carried over to them
    const wk = (whoNow() || {}).id || '', same = (rendered && location.hash === lastHash && wk === lastWho && S.tier === lastTier) || !!back, y = back ? back.y : window.scrollY;
    if (rendered && lastWho && wk && wk !== lastWho) lockEvent(); // w29 (security): one person to the next, no lock between: drafts go too
    clampTier();
    basicTier();
    retitle();
    const m = (location.hash||'').match(/^#\/([a-z]+)(?:\/(.*))?/);
    rendered = true;
    if (m && !VIEWS[m[1]] && !allDone){ renderNav('home'); const main = $('main'); main.textContent = '';
      main.append(h('div',{class:'view'}, h('div',{class:'card',role:'status'}, h('b',null,'Loading this screen…'), h('span',{class:'small'},'The app is still arriving on this device. It opens by itself in a moment.'))));
      return; }
    pendingPlace = null;
    // A screen this person can't open right now: explain why on the screen itself, don't drop them Home quietly.
    const blocked = m && VIEWS[m[1]] && !viewOn(m[1]) ? m[1] : null;
    current = m && VIEWS[m[1]] && viewOn(m[1]) ? m[1] : 'home';
    param = m && m[2] ? decodeURIComponent(m[2]) : '';
    // Dec 27 (a10): Lock means locked. On the store tablet with nobody tapped in, Back opened Checklists and the drawer
    // with no name on them. Then only "Who's working?", the time clock, the customer note, I need the owner and the
    // "A manager opens this one" card show; anything else goes to "Who's working?".
    if (kioskDev() && !whoNow() && !LOCKED_OPEN.includes(blocked || current) && !storeLocked(blocked || current)){ location.replace('#/kiosk'); return; }
    renderNav(current); netbar(); kioskLink();
    const main = $('main');
    // Redrawing the screen someone is on (a sync, a save): keep the sections they opened and the page height,
    // so the page doesn't jump back up while they read (Christian, Dec 9: a lesson jumped to the top).
    // fixw30 (a05, a01): a redraw waits for a short pause in typing (up to 2 s), so a number half typed ("612.")
    // is not cut short by the box being drawn again
    { const a = document.activeElement, now = Date.now();
      if (same && !back && !inCarry && a && main.contains(a) && a.matches(CARRY) && now - keyAt < 300 && (!heldAt || now - heldAt < 2000)){
        heldAt = heldAt || now; const bgWas = window.SSApp.keepTyped; clearTimeout(routeLater);
        routeLater = setTimeout(() => { window.SSApp.keepTyped = window.SSApp.keepTyped || bgWas; route(); }, 300); return; }
      heldAt = 0; }
    const keep = back ? new Set(back.open || []) : same ? openParts(main) : null;
    // A sync redraw (sync.js) keeps what someone typed but hadn't saved yet (round 3: a box's sender, typed then
    // the button tapped, came out as "Box with no order yet").
    // fixw30 (anchor 18: a01, a05-a08): every redraw of the same screen for the same person keeps what they changed since
    // it drew (text, picks, and on a background redraw ticks too), except the boxes a Save or other tap just used.
    const bg = !!window.SSApp.keepTyped; window.SSApp.keepTyped = false;
    const typed = same ? keptNow(main, bg) : null;
    // Round 28 (zv145, council r56): a background sync redraw closed the open "A hold?" box under a big-font phone user,
    // so Save as a hold seemed to do nothing. Boxes marked data-keepopen stay open across a redraw of the same screen.
    const openBoxes = same ? [...main.querySelectorAll('[data-keepopen]')].filter(b => !b.hidden).map(b => b.dataset.keepopen) : [];
    // Round 22 (zv120, keyboard only, council r36): a redraw of the same screen dropped keyboard focus to the top
    // (13 Tabs back to "Helped a customer"). Keep it on the same button, or the one in its place.
    const focusWas = same ? focusNow(main) : null;
    // Round 54 (zv247, zv248, zv250, council r110): a box saves on "change" and its screen redraws, which happened in the
    // middle of moving to the next box, so that box was replaced and the keys went nowhere ("amounts emptied themselves").
    // Wait for the move to land, then redraw and put the person back in the box they are in, with its text and cursor.
    const ev = window.event;
    // Emptying the screen can make the box being typed in fire its own "change" as it goes: that save runs, its redraw waits.
    if (clearing){ clearTimeout(routeLater); routeLater = setTimeout(() => { inCarry = true; try { route(); } finally { inCarry = false; } }, 0); return; }
    // Dec 27 (a03, a10): the press of a tap takes focus from the box, so the box saves and redraws before the finger lifts,
    // and the tap lands on a button that is gone ("the first tap did nothing"). That redraw waits until the tap is done.
    if (same && !back && ev && ev.type === 'change' && ev.target && ev.target.matches && ev.target.matches(TYPED) && !inCarry){
      const carryNow = () => { inCarry = true; try { route(); } finally { inCarry = false; changedEl = null; } };
      changedEl = ev.target; clearTimeout(routeLater); routeLater = setTimeout(() => { if (pressed) afterTap = carryNow; else carryNow(); }, 0); return; }
    // fixw30 (a06): any redraw of this screen waits while a finger is down, so the tap lands on the button it pressed
    const tapEv = window.event && /^(click|submit|pointerup|mouseup|touchend|keydown|keyup|change|input)$/.test(window.event.type); // the tap's own redraw goes at once
    if (same && !back && pressed && !inCarry && !tapEv){ clearTimeout(routeLater); afterTap = () => { inCarry = true; try { route(); } finally { inCarry = false; } }; return; }
    const carry = same ? typingNow(main) : null; waitKeys = carry;
    if (back) main.style.minHeight = (back.y + innerHeight) + 'px';
    else if (same) main.style.minHeight = main.offsetHeight + 'px';
    clearing = true; try { main.textContent = ''; } finally { clearing = false; }
    document.body.classList.toggle('simple', simple());
    document.body.classList.toggle('stafflogin', window.SSApp.myRole === 'staff');
    const view = h('div',{class:'view'});
    // w28 (a11): in store mode the person started on the "Hi, Sam" screen; ← Home goes back there, not to another Home
    const homeAt = sharedTablet() && whoNow() && VIEWS.kiosk && viewOn('kiosk') ? '#/kiosk' : '#/home';
    // fixw39 (anchor 27, a11): the locked PIN screen IS the tablet's home; "← Home" there went nowhere, so it has none
    const lockedHome = current === 'kiosk' && sharedTablet() && !whoNow();
    if (lockedHome) { /* no back link on the lock screen */ }
    else if (simple() && current !== 'home' && !(current === 'kiosk' && homeAt === '#/kiosk')) view.append(h('a',{class:'btn ghost sm backhome',href:homeAt},'← Home'));
    else if (window.SSAreas) window.SSAreas.crumb(view, current);
    // Viewing below your own level ("View as")? Say so on every screen, with the way back.
    const A = window.SSApp;
    // (Not on a shared store tablet: it may be signed in as the owner on purpose.)
    // Wave 4 (zv286): the Front desk screens say "Previewing" too, so another person's shift never reads as yours.
    const pf = previewFrom();
    if (pf && !(simple() && sharedTablet()))
      view.append(h('div',{class:'viewbar'+(simple() ? ' previewbar' : ''),role:'note'}, h('span',null, simple() ? '👀 Previewing as '+tier().name+' (example). This is what they see.' : 'You are viewing as '+tier().name+'. Some '+tierName(pf)+' tools are hidden.'),
        h('button',{class:'linkbtn',type:'button',onclick:()=>{ S.tier = pf; try { sessionStorage.removeItem(PREVKEY); } catch(e){} save(true); A.fillSwitchers(); route(); }},'Back to '+tierName(pf)+' view')));
    // Store mode (the shared counter tablet): screens above Front desk wait for a manager's PIN (playtest Dec 9: one tap
    // on a menu opened Money and pay on the counter tablet).
    wasOpen = sharedTablet() ? !!storeOpenFor() : null;
    // Store mode, Today while nobody is tapped in (or the owner's Today for someone without a manager's PIN):
    // "Who's working?" instead (wave 6).
    const wn = sharedTablet() && whoNow();
    if (!blocked && current === 'home' && (storeLocked('home') || (sharedTablet() && !wn && viewOn('kiosk'))) && VIEWS.kiosk){ location.replace('#/kiosk'); return; }
    // Wave 6: who is using the app, on every screen, with Switch (back to "Who's working?").
    if (wn) view.append(h('div',{class:'viewbar storeopen whobar',role:'status'}, h('b',null, String(wn.n).replace(' (sample)','')), h('span',{'aria-hidden':'true'},' · '),
      // Wave 9 (zv327 #7): "Switch" read as "switch people", and a teen leaving looked for Lock. Same button, clearer words.
      h('button',{class:'linkbtn whoswitch',type:'button',onclick:lockSwitch},'Lock / switch person')));
    // Wave 6: a clerk tapped in gets the lock card (with the way to a manager's PIN), not "not on for your level".
    if (blocked ? (wn || highLogin()) && storeLocked(blocked) : storeLocked(current)){ const own = ownerOnly(blocked || current); // wave 7 (zv305 #4)
      view.append(h('div',{class:'card soft',role:'note'}, h('h2',null, own ? '🔒 Only the owner opens this one' : '🔒 A manager opens this one'),
        h('p',null, own ? 'This tablet is the store tablet. This screen opens only after the owner taps in with their PIN. A manager\'s PIN does not open it.' : current === 'safety' || current === 'connectai' ? 'This tablet is the store tablet, so screens about its sign-in open only after a manager or the owner taps in with their PIN. For your own login, use your own phone.' : 'This tablet is the store tablet, so money, pay and team screens open only after a manager or the owner taps in with their PIN.'),
        h('a',{class:'btn',href:'#/kiosk'},'Tap in with a PIN'),
        // Marked as shared by mistake (not store mode): the way out stays here, behind a manager's PIN (shifts.js pinOff)
        current === 'safety' && !kioskDev() && A.pinOff ? h('button',{class:'btn ghost sm sharedoff',type:'button',onclick:() => A.pinOff()}, 'Stop asking for a PIN on this device') : null)); main.append(view); lastHash = location.hash; window.scrollTo(0,0); return; }
    let drawn = null; if (blocked) cantOpen(view, blocked); else drawn = (R[current] || R.home)(view);
    // "?" explain-this on every title, and (guided mode) a first-time tip (ramp.js)
    if (!blocked && window.SSRamp && window.SSRamp.decorate) try { window.SSRamp.decorate(view, current); } catch(e){ console.error(e); }
    // optional "Learn this" strip on the everyday Front desk screens (counter.js)
    if (!blocked && A.learnThis) try { A.learnThis(view, current); } catch(e){ console.error(e); }
    // number screens: why the section is here, and what fills it with one button to connect it (fillin.js)
    if (!blocked && A.fillIn) try { A.fillIn.decorate(view, current); } catch(e){ console.error(e); }
    // "Something here confusing?" at the foot of the screen, and the private screen-use count (trial.js)
    if (!blocked && A.trial) A.trial.decorate(view, current);
    // quiet per-task timing for Time back (timing.js): no names, owner sees totals only
    if (A.timing) A.timing.decorate(view, blocked ? '' : current);
    main.append(view);
    lastHash = location.hash; lastWho = wk; lastTier = S.tier; // fixw30: another level (View as) is not the same screen
    const restore = () => {
      if (!view.isConnected) return;
      if (keep) reopen(main, keep);
      if (typed) putLate(main, typed, view, 0);
      openBoxes.forEach(k => { const b = main.querySelector('[data-keepopen="'+k+'"]'); if (b && b.hidden){ if (b.reopen) b.reopen(); else b.hidden = false; } });
      if (focusWas) putFocus(main, focusWas);
      if (carry) putTyping(main, carry, view);
      if (wn) lockDraft(main);
      window.scrollTo(0, same ? y : 0);
      // fixp5 (p14): a save that made the screen shorter left an empty page under the kept place: show its last part
      const vb = view.getBoundingClientRect().bottom; if (same && vb < innerHeight / 3) window.scrollTo(0, Math.max(0, scrollY + vb - innerHeight * 0.8)); };
    // Round 55 (zv251, zv253, zv254, council r112): Get loan-ready and Household money draw after reading their numbers
    // first, so open sections, typed text and focus were put back before there was anything to put them into (sections
    // snapped shut, a tick and fast-typed numbers were lost). Such a screen returns a promise: restore when it is done
    // (or after 1.5 seconds at most), and scroll now so the page doesn't jump while it draws.
    if (drawn && typeof drawn.then === 'function'){ window.scrollTo(0, same ? y : 0); let did = false; const once = () => { if (!did){ did = true; restore(); } };
      drawn.then(once, once); setTimeout(once, 1500); }
    else restore();
    if (same) setTimeout(() => { main.style.minHeight = ''; }, back ? 4000 : 2000); else main.style.minHeight = '';
  }
  // The box someone is typing in, across a redraw of the same screen (council r110): its place, text and cursor.
  function typingNow(main){ const el = document.activeElement; if (!el || !main.contains(el) || !el.matches(CARRY)) return null;
    const seen = {}; let k = null; main.querySelectorAll(CARRY+',select').forEach(x => { const kk = fieldKey(x, seen); if (x === el) k = kk; });
    let a = null, b = null; try { a = el.selectionStart; b = el.selectionEnd; } catch(e){}
    return {k, v:el.value, a, b, mine:el !== changedEl}; }
  function putTyping(main, c, view, n){ const seen = {}; let el = null; main.querySelectorAll(CARRY+',select').forEach(x => { if (fieldKey(x, seen) === c.k) el = x; });
    // Some screens draw after a short wait (Household money reads its numbers first): try again for up to a second.
    if (!el){ if ((n || 0) < 20 && view && view.isConnected) setTimeout(() => putTyping(main, c, view, (n || 0) + 1), 50); else if (waitKeys === c) waitKeys = null; return; }
    if (waitKeys === c) waitKeys = null;
    if (el.tagName === 'SELECT') return;
    if (document.activeElement && document.activeElement !== document.body && document.activeElement !== el && main.contains(document.activeElement)) return; // they moved on
    // The box showed up late and they are already typing in it: the older text must not go over the new.
    if (n && document.activeElement === el && el.value && el.value !== el.defaultValue) return;
    // Text typed into the box after the last save (not the box that just saved) goes back in and still saves on leaving.
    if (c.mine && el.value !== c.v){ el.value = c.v; el.dataset.typing = '1'; el.dispatchEvent(new Event('input', {bubbles:true})); }
    try { el.focus({preventScroll:true}); if (c.a != null) el.setSelectionRange(c.a, c.b);
      else if (el.type === 'number'){ const L = el.value.length; el.type = 'text'; el.setSelectionRange(L, L); el.type = 'number'; } } catch(e){} } // number boxes have no cursor API: put it at the end
  // fixw30 (a05): keys typed while the box is being drawn again go into it once it is back ("1700" came out "170")
  let waitKeys = null, keyAt = 0, heldAt = 0;
  document.addEventListener('keydown', e => { if (e.isTrusted && e.target && e.target.matches && e.target.matches(CARRY) && (e.key.length === 1 || /^(Backspace|Delete)$/.test(e.key))) keyAt = Date.now(); }, true);
  document.addEventListener('keydown', e => { const c = waitKeys, a = document.activeElement; if (!c || !e.isTrusted || e.ctrlKey || e.metaKey || e.altKey) return;
    if (a && a !== document.body) return; // only while no box or button has the keys
    if (e.key.length === 1) c.v += e.key; else if (e.key === 'Backspace') c.v = c.v.slice(0, -1); else return;
    c.mine = true; if (typeof c.a === 'number') c.a = c.b = c.v.length; e.preventDefault(); }, true);
  // Typed but not yet saved: it saves after a short pause, when leaving a refilled box, and when the app is hidden or closed
  // (an owner reloaded mid-answer and lost it, every time). Only boxes someone really edited.
  const flushTyping = el => { if (el && el.dataset && el.dataset.typing && el.isConnected){ delete el.dataset.typing; el.dispatchEvent(new Event('change', {bubbles:true})); } };
  let idleSave = 0;
  document.addEventListener('input', e => { const el = e.target; if (!el.matches || !el.matches(TYPED) || !e.isTrusted && !el.dataset.typing) return;
    el.dataset.typing = '1'; clearTimeout(idleSave); if (!/^(date|time|datetime-local|month)$/.test(el.type)) idleSave = setTimeout(() => { if (document.activeElement === el) flushTyping(el); }, 2000); }, true);
  document.addEventListener('change', e => { if (e.target && e.target.dataset) delete e.target.dataset.typing; }, true);
  document.addEventListener('focusout', e => flushTyping(e.target), true);
  const flushActive = () => { clearTimeout(idleSave); flushTyping(document.activeElement); };
  window.addEventListener('pagehide', flushActive);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushActive(); });
  const FOCUSABLE = 'button:not([disabled]),a[href],select,summary,input[type=checkbox],input[type=radio]';
  // Council r36: a stable key first (id, data-*, href), then the words with any "(3)" count taken off, then position.
  const focusKey = el => { const d = Object.keys(el.dataset || {}).map(k => k+'='+el.dataset[k]).join(',');
    return el.tagName+'|'+(el.id ? '#'+el.id : d ? d : el.getAttribute('href') && el.getAttribute('href') !== '#' ? 'href='+el.getAttribute('href')
      : (el.getAttribute('aria-label') || el.textContent || el.value || '').replace(/\(\d+\)|\d+/g, '#').trim().slice(0, 80)); };
  function focusNow(main){ const el = document.activeElement; if (!el || !main.contains(el) || !el.matches(FOCUSABLE)) return null;
    const all = [...main.querySelectorAll(FOCUSABLE)], k = focusKey(el);
    return {k, nth:all.filter(x => focusKey(x) === k).indexOf(el), idx:all.indexOf(el)}; }
  function putFocus(main, f){ const all = [...main.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null);
    // something else already took focus on purpose (an answer box, a new field): leave it
    if (document.activeElement && document.activeElement !== document.body && main.contains(document.activeElement)) return;
    const same = all.filter(x => focusKey(x) === f.k), el = same[Math.min(f.nth, same.length - 1)] || all[Math.min(f.idx, all.length - 1)];
    const hd = !el && main.querySelector('h1, h2'); if (hd && !hd.hasAttribute('tabindex')) hd.setAttribute('tabindex', '-1');
    try { (el || hd) && (el || hd).focus({preventScroll:true}); } catch(e){} }
  // fixw30 (a06, a07): time and date-and-time boxes count too (a missed clock-out's time was not kept across a redraw)
  const TYPED = 'input:not([type]),input[type=text],input[type=search],input[type=tel],input[type=email],input[type=number],input[type=date],input[type=time],input[type=datetime-local],input[type=month],input[type=url],textarea';
  // fixw30 (a01): the box being typed in can be a PIN box too (kept in memory only, never in a draft): a PIN typed as a
  // redraw landed came out short ("Use 4 to 6 digits")
  const CARRY = TYPED+',input[type=password]';
  // Two forms with the same box names (count in, count out) name themselves with data-boxes, so typing never crosses from one to the other.
  const fieldKey = (el, seen) => { const t = ((el.form && el.form.dataset.boxes) || '') + (el.getAttribute('aria-label') || el.name || el.placeholder || el.id || ''); seen[t] = (seen[t] || 0) + 1; return t + '#' + seen[t]; };
  // Selects count too (a bot's "Question" pick on Team voice came back as "Idea" after a sync redraw).
  const dflt = el => el.tagName === 'SELECT' ? ([...el.options].find(o => o.defaultSelected) || el.options[0] || {}).value : el.defaultValue;
  function typedNow(main){ const seen = {}, out = {}; main.querySelectorAll(TYPED+',select').forEach(el => { const k = fieldKey(el, seen); if (el.value !== '' && el.value !== dflt(el)) out[k] = el.value; }); return out; }
  // Dec 27 anchor 14 (a10): a box the person already typed in since this screen drew is never written over.
  const TICKS = 'input[type=checkbox],input[type=radio]';
  const touched = new WeakSet(), typedAt = new WeakMap();
  ['input', 'keydown', 'change'].forEach(t => document.addEventListener(t, e => { if (e.isTrusted && e.target && e.target.matches && e.target.matches(TYPED+',select,'+TICKS)){ touched.add(e.target); typedAt.set(e.target, Date.now()); } }, true));
  // fixw30: the part of the screen a tap or Enter just acted on (its form or card). A redraw right after it is that
  // action's own (a Save clears its form), so those boxes are not put back. A background redraw (a sync) keeps them.
  let acted = null; const actOn = el => { const m = $('main'); if (!el || !el.closest || !m || !m.contains(el)) return;
    acted = {el:el.closest('form') || el.closest('.card') || m, at:Date.now()}; };
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('button,[role=button],input[type=submit],a'); if (b) actOn(b); }, true);
  document.addEventListener('submit', e => actOn(e.target), true);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.isTrusted) actOn(e.target); }, true);
  const tickKey = (el, seen) => { const l = el.closest('label'), t = el.getAttribute('aria-label') || el.name || (l ? l.textContent.trim().slice(0, 60) : '') || el.value; seen[t] = (seen[t] || 0) + 1; return t + '#' + seen[t]; };
  // What to put back after a redraw: on a background redraw every changed box (as before) and every changed tick;
  // otherwise only boxes the person changed since the last save, outside the part they just acted on.
  function keptNow(main, bg){ const used = !bg && acted && Date.now() - acted.at < 10e3 && acted.el.isConnected ? acted.el : null;
    const seen = {}, vals = {}, ticks = {}, tseen = {}, at = {};
    main.querySelectorAll(TYPED+',select').forEach(el => { const k = fieldKey(el, seen);
      if (el.value === '' || el.value === dflt(el)) return;
      // a save made by a tap since it was typed used it (a later redraw must not bring an order or a form back)
      const t = typedAt.get(el) || 0;
      if (bg || (touched.has(el) && t > lastSave && !(used && used.contains(el) && t < acted.at))){ vals[k] = el.value; at[k] = t; } });
    if (bg) main.querySelectorAll(TICKS).forEach(el => { const k = tickKey(el, tseen); if (touched.has(el) && el.checked !== el.defaultChecked) ticks[k] = el.checked; });
    return {vals, ticks, at}; }
  // fixw30 (a07): a part drawn a moment later (Payroll's take-home boxes) gets its typing back too: try for a second
  function putLate(main, t, view, n){ const left = putTyped(main, t.vals, t.ticks, t.at);
    if (left && n < 20 && view.isConnected) setTimeout(() => putLate(main, {vals:left, at:t.at}, view, n + 1), 50); }
  function putTyped(main, vals, ticks, at){ const seen = {}, left = Object.assign({}, vals); main.querySelectorAll(TYPED+',select').forEach(el => { const k = fieldKey(el, seen);
    if (vals[k] != null) delete left[k];
    if (vals[k] != null && !touched.has(el) && (el.value === '' || el.value === dflt(el))){ el.value = vals[k]; touched.add(el); if (at && at[k]) typedAt.set(el, at[k]); if (el.tagName !== 'SELECT') el.dispatchEvent(new Event('input', {bubbles:true})); } /* no change event: some selects act on change */ });
    // a tick changed and not yet saved goes back as it was (no change event: a tick's own handler already ran)
    if (ticks){ const ts = {}; main.querySelectorAll(TICKS).forEach(el => { const k = tickKey(el, ts);
      if (ticks[k] != null && !touched.has(el) && !el.disabled && el.checked === el.defaultChecked && el.checked !== ticks[k]){ el.checked = ticks[k]; touched.add(el); } }); }
    return Object.keys(left).length ? left : null; }
  // Open <details> sections, named by their summary text (and which one of that name), so a redraw can open them again.
  const partKey = (d, seen) => { const t = d.dataset.part || ((d.querySelector('summary') || {}).textContent || '').trim().slice(0, 80);
    seen[t] = (seen[t] || 0) + 1; return t + '#' + seen[t]; };
  function openParts(main){ const seen = {}, out = new Set();
    main.querySelectorAll('details').forEach(d => { const k = partKey(d, seen); if (d.open) out.add(k); }); return out; }
  function reopen(main, keep){ if (!keep.size) return; const seen = {};
    main.querySelectorAll('details').forEach(d => { if (keep.has(partKey(d, seen)) && !d.open) d.open = true; }); }
  window.addEventListener('hashchange', () => { if (!$('app').hidden) route(); });
  // A mouse wheel over a focused number box steps its value (Chromium): 21.49 became 21.48 while scrolling a count-out
  // (round 10). Blur it so the page scrolls and the number stays as typed. Council check Dec 13 (run-2026-12-12-loop).
  document.addEventListener('wheel', e => { const el = document.activeElement;
    if (el && el.tagName === 'INPUT' && el.type === 'number' && (e.target === el || el.contains(e.target))) el.blur(); }, {passive:true, capture:true});

  // Front desk (and everyone on a phone, see styles.css) gets a slim header: the level and store switchers, Password and Sign out sit behind one Menu button.
  { const mb = $('menuBtn'), top = document.querySelector('header.top');
    if (mb && top){ mb.addEventListener('click', () => { const open = !top.classList.contains('open'); top.classList.toggle('open', open); mb.setAttribute('aria-expanded', String(open)); });
      window.addEventListener('hashchange', () => { top.classList.remove('open'); mb.setAttribute('aria-expanded','false'); });
      // Escape closes the menu and puts focus back on its button (round 22, zv120 keyboard only)
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && top.classList.contains('open')){ top.classList.remove('open'); mb.setAttribute('aria-expanded','false'); mb.focus(); } }); } }

  // Offline: a plain banner says the work is safe on this device and how much is waiting to send (sync.js tells us).
  function netbar(){
    const bar = $('netbar'); if (!bar) return;
    if (window.SSApp && window.SSApp.netbar) return window.SSApp.netbar(bar); // pass 2 (p05): offline.js lists what waits
    const sy = window.SSApp && window.SSApp.sync, off = navigator.onLine === false, failing = !!(sy && sy.failing && sy.failing());
    if (!off && !failing){ bar.hidden = true; return; }
    const w = sy && sy.changes ? sy.changes() : sy && sy.waiting ? sy.waiting() : 0, stuck = !off && w > 0;
    bar.hidden = !(off || stuck);
    if (bar.hidden) return;
    bar.textContent = (off ? 'You\'re offline. Keep working: everything is saved on this device' : 'Can\'t reach the server right now. Your work is saved on this device')
      + (w ? ' and '+w+' change'+(w === 1 ? ' is' : 's are')+' waiting to send.' : '.') + (off ? ' It sends by itself when the internet is back.' : ' It will try again.');
  }
  window.addEventListener('online', netbar); window.addEventListener('offline', netbar); document.addEventListener('ss-sync', netbar);

  // ---------- calendar, spreadsheet and chat helpers (no customer details leave the app: title, role, link) ----------
  const TZ = D.TIMEZONE || 'America/Chicago';
  const appUrl = e => storeLink() + (e.link || '');
  const compact = (date, time) => date.replace(/-/g,'') + (time ? 'T'+time.replace(':','')+'00' : '');
  function addMin(time, m){ const [hh,mm] = time.split(':').map(Number); const t = hh*60+mm+m; return pad(Math.floor(t/60)%24)+':'+pad(t%60); }
  function gcalUrl(e){
    const dates = e.time ? compact(e.date,e.time)+'/'+compact(e.date,addMin(e.time,e.dur||60)) : compact(e.date)+'/'+compact(addDays(e.date,1));
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent(e.title)+'&dates='+dates+'&ctz='+encodeURIComponent(TZ)+'&details='+encodeURIComponent((e.note||'')+'\n\n'+appUrl(e));
  }
  function outlookUrl(e){
    const p = new URLSearchParams({path:'/calendar/action/compose', rru:'addevent', subject:e.title, body:(e.note||'')+'\n\n'+appUrl(e)});
    if (e.time){ p.set('startdt', e.date+'T'+e.time+':00'); p.set('enddt', e.date+'T'+addMin(e.time,e.dur||60)+':00'); }
    else { p.set('startdt', e.date); p.set('enddt', addDays(e.date,1)); p.set('allday','true'); }
    return 'https://outlook.office.com/calendar/0/deeplink/compose?'+p.toString();
  }
  const icsEsc = s => String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
  function icsFold(line){ const out = []; while (line.length > 74){ out.push(line.slice(0,74)); line = ' '+line.slice(74); } out.push(line); return out.join('\r\n'); }
  function toIcs(list){ // US Central time zone block; change TZID rules if the store is elsewhere
    const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
    const L = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Downtown Stube//App//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',
      'BEGIN:VTIMEZONE','TZID:'+TZ,'BEGIN:DAYLIGHT','TZOFFSETFROM:-0600','TZOFFSETTO:-0500','TZNAME:CDT','DTSTART:19700308T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU','END:DAYLIGHT',
      'BEGIN:STANDARD','TZOFFSETFROM:-0500','TZOFFSETTO:-0600','TZNAME:CST','DTSTART:19701101T020000','RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU','END:STANDARD','END:VTIMEZONE'];
    list.forEach(e => {
      L.push('BEGIN:VEVENT','UID:'+e.id+'-'+e.date+'@shop-steady.app','DTSTAMP:'+stamp);
      if (e.time) L.push('DTSTART;TZID='+TZ+':'+compact(e.date,e.time),'DTEND;TZID='+TZ+':'+compact(e.date,addMin(e.time,e.dur||60)));
      else L.push('DTSTART;VALUE=DATE:'+compact(e.date),'DTEND;VALUE=DATE:'+compact(addDays(e.date,1)));
      L.push('SUMMARY:'+icsEsc(e.title),'DESCRIPTION:'+icsEsc((e.note||'')+'\n'+appUrl(e)),'URL:'+appUrl(e),'END:VEVENT');
    });
    L.push('END:VCALENDAR'); return L.map(icsFold).join('\r\n')+'\r\n';
  }
  const csvCell = s => { s = String(s==null?'':s); if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'"+s; /* plain numbers like -12.00 stay numbers */ return /[",\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s; };
  const toCsv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n')+'\r\n';
  function download(name, type, text){
    if (download.grab) return download.grab(name, text); // fixp12 (p28): Year-end for your accountant puts the files in one zip
    const a = h('a',{href:URL.createObjectURL(new Blob([text],{type})), download:name});
    document.body.append(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('Downloaded '+name);
  }
  // Microsoft Teams: Workflows "Send webhook alerts to a channel" (old Office 365 connectors were retired). Google Chat: incoming webhook.
  const teamsPayload = e => ({type:'message', attachments:[{contentType:'application/vnd.microsoft.card.adaptive', content:{type:'AdaptiveCard', version:'1.4',
    body:[{type:'TextBlock', text:e.title, wrap:true, weight:'Bolder'},{type:'TextBlock', text:fmtDate(e.date)+(e.time?' · '+e.time:''), isSubtle:true},{type:'TextBlock', text:e.note||'', wrap:true}],
    actions:[{type:'Action.OpenUrl', title:'Open in the app', url:appUrl(e)}]}}]});
  const chatPayload = e => ({text:'*'+e.title+'*\n'+fmtDate(e.date)+(e.time?' · '+e.time:'')+'\n'+(e.note||'')+'\n<'+appUrl(e)+'|Open in the app>'});

  // ---------- "why can't I?" ----------
  // A screen that hides or locks something because of the level, "View as", a module switch or a missing setting
  // says why here, in plain words, with the button or link that fixes it. Never hide an action without one of these.
  const supaDash = () => { const m = /https:\/\/([a-z0-9]+)\.supabase\.co/.exec(cfg.supabaseUrl || ''); return 'https://supabase.com/dashboard'+(m ? '/project/'+m[1] : ''); };
  const SUPA = {sql:() => supaDash()+'/sql/new', secrets:() => supaDash()+'/functions/secrets', functions:() => supaDash()+'/functions', users:() => supaDash()+'/auth/users'};
  const who = min => min === 'owner' ? 'the '+tierName('owner') : 'a '+tierName(min)+(min === 'manager' ? ' or the '+tierName('owner') : ' and up');
  const ext = (href, text, cls) => h('a',{class:cls || 'btn ghost sm',href,target:'_blank',rel:'noopener'}, text);
  // A store we set up (stores.js): the database, server and AI accounts are ours, so its owner is never sent to them.
  const OURS = 'This part is ours to switch on, not yours. Everything else keeps working.';
  const oursOnly = () => !!(window.STUBE && window.STUBE.other);
  const ourSite = href => /^https:\/\/([a-z.]*supabase\.com|github\.com|console\.anthropic\.com|platform\.claude\.com)\b/.test(String(href || ''));
  // The fix for "I'm the owner but the app says I'm not": one line for Supabase's SQL Editor, for this login only.
  function ownerFix(){
    if (oursOnly()) return h('p',{class:'small'},'Is this your store? Then your login was set up at the wrong level. Tell whoever set the store up for you; it is their fix, not yours.');
    const email = String((window.SSApp && window.SSApp.myEmail) || 'you@example.com').replace(/'/g, "''");
    const sql = "update public.desk_members set role = 'owner' where email = '"+email+"';";
    const b = h('button',{class:'btn sm',type:'button',onclick:()=>copy(sql, b)},'Copy the fix');
    return h('div',{class:'whyfix'}, h('p',{class:'small'},'Is this your store? Then your login is not marked as owner in the database yet. Copy this line, paste it in Supabase > SQL Editor, press Run, then reload this page:'),
      h('code',{class:'sqlfix'}, sql), h('div',{class:'row'}, b, ext(SUPA.sql(), 'Open the SQL Editor')),
      h('p',{class:'small muted'},'If someone else is the owner, ask them to raise your level under Team logins.'));
  }
  // needLevel('owner', 'Connecting Shopify') -> a card (or, with {inline:true}, a short line) that says whether
  // "View as" or the login's own level is the reason, with a one-tap switch when it is only "View as".
  function needLevel(min, what, o){
    o = o || {};
    const A = window.SSApp, need = RANK[min] || 4, mine = myRank(), signed = !!A.myRole;
    const box = h('div',{class:o.inline ? 'why small' : 'card warn why', role:'note'});
    if (!o.inline) box.append(h('h2',null, what+' is for '+who(min)));
    if (mine >= need){
      const sw = h('button',{class:'btn sm',type:'button',onclick:()=>{ S.tier = min; save(true); A.fillSwitchers(); route(); }},'Switch to '+tierName(min)+' view');
      box.append(h('p',null, (o.inline ? what+' is for '+who(min)+'. ' : '')+'You are viewing the app as '+tier().name+' ("View as" at the top). '), h('div',{class:'row'}, sw));
    } else if (signed){
      box.append(h('p',null, (o.inline ? what+' is for '+who(min)+'. ' : '')+'Your login'+(A.myEmail ? ' ('+A.myEmail+')' : '')+' is set as '+tierName(A.myRole)+' in the database.'));
      // anchor 24 (a08): no database line or "I'm the owner" button for a login below owner; they ask the owner
      if (min === 'owner') box.append(h('p',{class:'small muted'},'Ask the owner to do this. If you are the owner, your login was set up at the wrong level: ask whoever set up your app to fix it.'));
      else box.append(h('p',{class:'small muted'},'The owner can raise your level under Team logins.'));
    } else box.append(h('p',null,'Pick '+tierName(min)+' in "View as" at the top.'));
    return box;
  }
  // "Run supabase/x.sql": Finish setup (automatic updates), or the SQL Editor and the file itself, one tap each (the owner's job; others are told to ask).
  const REPO = 'https://github.com/blessedfig/shop-steady/blob/main/supabase/';
  function sqlLinks(file){
    if (oursOnly()) return h('span',{class:'small'},' ' + OURS);
    if (window.SSApp.myRole && window.SSApp.myRole !== 'owner') return h('span',{class:'small'},' Ask the owner to do this.');
    // Since Dec 6 GitHub applies every database file by itself (Finish setup turns that on), so lead with that;
    // the SQL Editor stays as the by-hand fallback.
    return h('span',{class:'sqllinks small'}, ' ', h('a',{class:'linkbtn',href:'#/golive'},'Open Finish setup'), ' · by hand: ', ext(SUPA.sql(),'SQL Editor','linkbtn'), file ? [' · ', ext(REPO+file, file, 'linkbtn')] : null);
  }
  // A thing that needs a setting outside the app (a Supabase secret, a SQL file, a deployed function).
  // whyCard('The AI key is not set', 'Add ANTHROPIC_API_KEY ...', [['Open Supabase secrets', SUPA.secrets()]])
  function whyCard(title, text, links, o){
    o = o || {};
    if (oursOnly() && (links || []).some(l => ourSite(l[1]))){ text = OURS; links = links.filter(l => !ourSite(l[1])); o = Object.assign({}, o, {staff:OURS}); }
    const owner = !window.SSApp.myRole || window.SSApp.myRole === 'owner';
    const box = h('div',{class:o.inline ? 'why small' : 'card warn why', role:'note'}, o.inline ? null : h('h2',null,title),
      h('p',null, o.inline ? title+'. ' : '', owner ? text : (o.staff || 'Ask the owner to set this up.')));
    if (owner && links && links.length) box.append(h('div',{class:'row'}, links.map(([t, href], i) => /^#/.test(href) ? h('a',{class:i ? 'btn ghost sm' : 'btn sm',href},t) : ext(href, t, i ? 'btn ghost sm' : 'btn sm'))));
    return box;
  }
  // What a Supabase function's error means, in words: not deployed, a missing secret, or the person's level.
  const SECRET = {ask:'ANTHROPIC_API_KEY', 'doc-import':'ANTHROPIC_API_KEY', 'note-polish':'ANTHROPIC_API_KEY', 'meeting-notes':'ANTHROPIC_API_KEY', 'order-listen':'ANTHROPIC_API_KEY', hear:'OPENAI_API_KEY', 'records-import':'ANTHROPIC_API_KEY', 'page-assist':'ANTHROPIC_API_KEY',
    'phone-line':'ANTHROPIC_API_KEY (and TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)', mailbox:'ANTHROPIC_API_KEY', 'send-order':'RESEND_API_KEY and ORDER_FROM', 'amazon-business-order':'AMAZON_LWA_CLIENT_ID, AMAZON_LWA_CLIENT_SECRET, AMAZON_REFRESH_TOKEN, AMAZON_GROUP_ID and AMAZON_BUYER_EMAIL (after Amazon approves the app)', 'shopify-auth':'SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET'};
  const FEATURE = {ask:'Full answers to questions', 'doc-import':'Reading photos and papers', 'note-polish':'Tidying up notes', 'meeting-notes':'Sorting meeting notes', 'order-listen':'Listening for an order', hear:'Better hearing', 'records-import':'Sorting business records', 'page-assist':'The page helper',
    'phone-line':'The phone order line', mailbox:'Reading the store email', 'send-order':'Sending orders by email', 'amazon-business-order':'Ordering from Amazon Business', 'shopify-auth':'Connecting Shopify'};
  async function fnErr(fn, error, data){
    let code = data && data.error, status = 0;
    if (error){ status = error.context && error.context.status || 0; if (!code) try { code = (await error.context.json()).error; } catch(e){} }
    const name = String(fn).split('?')[0], A = window.SSApp;
    const owner = !A.myRole || A.myRole === 'owner', ask = ' Ask the owner to set it up.';
    let msg = code || (error && error.message) || 'Something went wrong', fix = null;
    // Plain words first (playtest Dec 9: "doc-import ... not deployed" read as "I broke it"); the setup detail sits behind the owner's link.
    const feat = FEATURE[name] || 'This part of the app', soon = ' Everything else works, and you can do this by hand meanwhile.';
    if (code === 'ai-cap'){ if (A.ai) A.ai.noteCap(); msg = feat+' uses AI, and this month\'s AI help is used up. It comes back on the 1st.'+soon; }
    else if (code === 'ai-off') msg = feat+' uses AI, and this store runs without the app\'s AI.'+soon;
    else if (navigator.onLine === false) msg = 'You\'re offline. '+feat+' needs the internet; it works again once you\'re back online.'+soon;
    else if (/not-configured|no-key/.test(code || '')) { msg = feat+' isn\'t switched on for this store yet.'+soon+(owner ? '' : ask); fix = SUPA.secrets(); }
    else if (code === 'bad-key') { msg = feat+' stopped working: its account key was turned down. It needs a fresh key.'+(owner ? '' : ask); fix = SUPA.secrets(); }
    else if (code === 'limit') msg = 'That\'s today\'s limit for this login. It resets tomorrow.';
    else if (code === 'not-set-up') { msg = 'This needs the latest database update. Finish setup shows the one-time step that makes updates automatic.'+(owner ? '' : ask); fix = '#/golive'; }
    else if (code === 'no-stripe') { msg = 'The store\'s Stripe key is not saved yet (Supabase secret PHONE_STRIPE_KEY).'+(owner ? '' : ask); fix = SUPA.secrets(); }
    else if (code === 'owner-only') msg = 'Only the '+tierName('owner')+' can do this. Your login is set as '+tierName(A.myRole || S.tier)+'.';
    else if (code === 'manager-only') msg = 'Only a '+tierName('manager')+' or the '+tierName('owner')+' can do this. Your login is set as '+tierName(A.myRole || S.tier)+'.';
    else if (status === 404 || (error && /FunctionsFetchError|Failed to send a request/i.test(error.name+' '+error.message))) { msg = feat+' isn\'t switched on for this store yet.'+soon+(owner ? '' : ask); fix = SUPA.functions(); }
    // In a store we set up, a missing key or an update behind is our job: say so, and give no link to our accounts.
    if (oursOnly() && fix && (ourSite(fix) || code === 'not-set-up')){ msg = feat+' isn\'t switched on yet. That is ours to fix, not yours.'+soon; fix = null; }
    // The owner (who sets the app up) gets the exact key name on the link, not in the message.
    const fixText = owner && fix && /secrets$/.test(fix) && SECRET[name] ? 'Set it up: Supabase secret '+SECRET[name] : null;
    return {code, msg, fix: owner ? fix : null, fixText};
  }
  // fnErr as a toast with a way to fix it: the message, then (for the owner) the Supabase page that fixes it.
  function fixToast(r){
    if (!r.fix) return toast(r.msg);
    r = Object.assign({}, r, {msg:plain(r.msg)});
    const web = /^https?:/.test(r.fix);
    const t = h('div',{class:'toast long',role:'status'}, r.msg+' ', h('a',{href:r.fix,target:web ? '_blank' : null,rel:web ? 'noopener' : null,onclick:()=>t.remove()}, r.fixText || (web ? 'How to switch it on (for whoever set up the app)' : 'Fix it')));
    document.body.append(t); setTimeout(()=>t.remove(), 9000);
  }
  async function fnToast(fn, error, data){ const r = await fnErr(fn, error, data); fixToast(r); return r; }
  // An Error from a function call that knows its fix (e.fix): toast it with the link.
  const errToast = (e, prefix) => fixToast({msg:(prefix || '')+(e && e.message || e), fix:e && e.fix});
  // Throw what a function call's error means, carrying the fix link.
  async function fnThrow(fn, error, data, words){ const r = await fnErr(fn, error, data); const e = new Error((words && r.code && words[r.code]) || r.msg); e.fix = r.fix; e.code = r.code; throw e; }
  // A screen someone can't open here: say why (level, "View as", module switched off) instead of going Home quietly.
  function cantOpen(v, id){
    const x = VIEWS[id], st = x.mod ? modState(x.mod) : null, modName = x.mod && D.MODULES[x.mod] ? D.MODULES[x.mod].name : x.t;
    v.append(head('Can\'t open this here', x.t, null));
    // Store-type words (Dec 24): a book tool that starts off for this kind says so, and the owner can still turn it on.
    const bookOff = (btype().hideViews || []).includes(id) && !((S.mods[S.site] || {})['view:'+id] || {}).on;
    const forBooks = (bookOff && (!D.BIZ || !D.BIZ.BOOK_VIEWS || D.BIZ.BOOK_VIEWS.includes(id))) || (st && !st.on && ((D.BIZ && D.BIZ.BOOKISH) || []).includes(x.mod) && (btype().hide || []).includes(x.mod) && !words().isBook);
    const asA = (/^[aeiou]/i.test(btype().name || '') ? 'an ' : 'a ')+(btype().name || 'shop').toLowerCase();
    const why = forBooks ? h('p',null, h('b',null,'Why it\'s off: '), 'it\'s made for bookstores (titles, ISBNs, publishers). This store is set up as '+asA+', so it starts off.')
      : bookOff ? h('p',null, h('b',null,'Why it\'s off: '), 'this store is set up as '+asA+', which doesn\'t usually need it, so it starts off.') : null;
    if (x.min && (RANK[S.tier]||1) < RANK[x.min]) v.append(needLevel(x.min, x.t));
    else if (DRAWER_VIEWS.includes(id) && !drawerOn()){
      const card = h('div',{class:'card warn why',id:'modoff'}, h('h2',null,'This store doesn\'t count a cash drawer'), h('p',null,'Cash sales and refunds still show on the money pages. Only the counting is switched off.'));
      if (S.tier === 'owner') card.append(h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { setDrawer(true); toast('Drawer counts are on'); route(); }},'Start counting a drawer')));
      else card.append(h('p',null,'Ask the owner to turn this on.'));
      v.append(card);
    }
    else if (bookOff){
      const card = h('div',{class:'card warn why',id:'modoff'}, h('h2',null, x.t+' is switched off for this store'), why);
      if (S.tier === 'owner') card.append(h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:()=>{
        S.mods[S.site] = S.mods[S.site] || {}; S.mods[S.site]['view:'+id] = {on:true}; save(); renderNav(current); toast(x.t+' is on'); route(); }},'Turn on '+x.t)));
      else card.append(h('p',null,'Ask the owner to turn this on.'));
      v.append(card);
    }
    else if (st && !st.on){
      // Say what it does and switch it on right here (owner only), not a trip to the long Modules page (zv268)
      const m = D.MODULES[x.mod] || {}, card = h('div',{class:'card warn why',id:'modoff'}, h('h2',null, modName+' is switched off for this store'),
        m.what ? h('p',null, h('b',null,'What it does: '), m.what) : null, why, D.PAUSED && D.PAUSED[x.mod] ? h('p',{class:'small muted'}, D.PAUSED[x.mod]) : null);
      if (S.tier === 'owner') card.append(h('p',{class:'small'},'You can turn it off again any time.'), h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:()=>{
        S.mods[S.site] = S.mods[S.site] || {}; S.mods[S.site][x.mod] = Object.assign({}, st, {on:true}); save(); renderNav(current); toast(modName+' is on'); route(); }},'Turn on '+modName)));
      else card.append(h('p',null,'Ask the owner to turn this on.'));
      v.append(card);
    } else if (st){
      const ok = D.TIERS.map(t => t.id).filter(t => st.tiers.includes(t)), reach = ok.filter(t => RANK[t] <= myRank()).sort((a,b) => RANK[b] - RANK[a])[0];
      const card = h('div',{class:'card warn why'}, h('h2',null, modName+' is on for '+(ok.map(tierName).join(', ') || 'nobody')+' only'));
      if (reach){ card.append(h('p',null,'You are viewing the app as '+tier().name+'.'), h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:()=>{ S.tier = reach; save(true); window.SSApp.fillSwitchers(); route(); }},'Switch to '+tierName(reach)+' view'))); }
      else card.append(h('p',null,'Your level can\'t open it. The owner can change who sees it under Modules, or raise your level under Team logins.'));
      v.append(card);
    }
    v.append(h('p',null, h('a',{class:'btn ghost sm',href:'#/home'},'← Home')));
  }

  // Core first (Dec 6): index.html loads only the core; later.js fetches every other module after it.
  // afterAll(fn) runs fn once every module has run (at once if they already have). The first screen waits up to
  // 1.5 s for them (a cached visit is done by then); on slow internet it shows the core and refreshes when they arrive.
  let allDone = false, rendered = false; const afterQ = [], doneQ = [];
  const afterAll = fn => { if (allDone) { try { fn(); } catch(e){ console.error(e); } } else afterQ.push(fn); };
  const whenAll = ms => new Promise(res => { if (allDone) return res(); doneQ.push(res); if (ms) setTimeout(res, ms); });
  function laterDone(){
    if (allDone) return; allDone = true;
    afterQ.splice(0).forEach(fn => { try { fn(); } catch(e){ console.error(e); } });
    doneQ.splice(0).forEach(r => r());
    if (!rendered || $('app').hidden) return;
    try { window.SSApp.fillSwitchers(); } catch(e){ console.error(e); }
    // Don't wipe what someone is typing: then only the menu refreshes.
    // Wave 4 (zv284): someone in an empty second box lost the first box they had typed. In a box at all: only the menu.
    // Otherwise the redraw keeps what was typed and not yet saved, like a sync redraw.
    const f = document.activeElement, typing = f && $('main').contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName);
    if (typing) renderNav(current); else { window.SSApp.keepTyped = true; route(); }
  }
  // A page without later.js (all scripts listed in the HTML) is complete once it has loaded.
  window.addEventListener('load', () => { if (!window.SSLater) laterDone(); });
  // The person doing something: who tapped in on the store tablet, else the signed-in person's name, else the level.
  // On the store tablet with nobody tapped in (after Switch or the auto-lock) it is the tablet itself, never the name on the
  // login: work done at the counter was written down as the owner's (Dec 24 stress test).
  const me = () => (whoNow() || {}).n || (sharedTablet() ? 'Store tablet' : '') || (window.SSApp && window.SSApp.myName) || tier().name;
  // w29 (security): the "I need the owner" draft on this device is kept by person id (the tapped-in person, or this login's
  // team id), not by first name, so two people with one name never see each other's draft. No id known: the name, as before.
  const needOwnerKey = () => { const w = whoNow(), A = window.SSApp || {}, id = w ? w.id : !sharedTablet() && A.myPay && A.myPay.id;
    return 'ss-needowner-draft:'+(id ? 'p'+id : me()); };
  // w29 (security): a draft kept on the store tablet belongs to the tapped-in person ("ss-wantdraft:p12"); elsewhere the plain key
  const personKey = base => { const w = sharedTablet() && whoNow(); return w ? base+':p'+w.id : base; };
  window.SSApp = {forKind, hiName, fits, stockWords, D, h, add, READER, STARTER_SAY, me, needOwnerKey, personKey, demoSales, state:()=>S, save, isSample, scrubSamples, toast, undoToast, toastDone, seeIt, emote, copy, site, liveSites, shopHere, shopElse, shopName, siteLive, siteGone, strayExp, strayLine, tier, btype, suits, noCounter, word, words, ownWords, tierName, setupOf, fresh, fmtDate, holidayName, fmtTime, clockAt, fmtHrs, amt, money, head, download, toIcs, toCsv, gcalUrl, outlookUrl, csvCell,
    plain, teamsPayload, chatPayload, R, VIEWS, register, viewOn, modOn:m => modState(m).on, previewFrom, listed, simple, RANK, route:()=>route(), go, isoDay, addDays, addMonths, uid, renderNav:()=>renderNav(current), fillSwitchers, netbar:()=>netbar(), param:()=>param, homeHooks, ownerHooks, badges, tileGate, menuGate, firstName, pwLine,
    storeKeys, storeLink, homeTiles, whoNow, whoMs, tierHere, lowLogin, ownPhone, drawerOn, setDrawer, tapTier, levelOf, loginIsMine, lockNow:() => lockNow(), lockBack, sharedTablet, needLevel, whyCard, fnErr, fnToast, fixToast, errToast, fnThrow, SUPA, ownerFix, sqlLinks, icon, afterAll, whenAll, laterDone, allLoaded:() => allDone, storageFull:() => full};

  // Wave 6 (zv296): myRole is the login's level, or the tapped-in person's when that is lower. sync.js reads loginRole
  // for what this device may send, so a clerk's clock-in on the owner's tablet still goes out.
  Object.defineProperty(window.SSApp, 'myRole', {get:roleNow, set:v => { loginRole = v; }, enumerable:true, configurable:true});
  // Wave 9 (zv324 #6, zv325 #4): one employer-tax share wherever labor includes it (Social Security, Medicare,
  // unemployment: about 11% for a small shop), said in words: "$198.50 pay + about $21.84 employer taxes".
  // Anchor 9 (a07): once a pay run this year is marked paid, the estimate uses its real share (employer taxes / wages),
  // so Money's estimate and Payroll's real run agree. Before that, or when the share looks wrong: the usual 11%.
  window.SSApp.PAYROLL_TAX_STD = 0.11;
  // Dec 27 (a07): with no paid run yet, the newest saved pay run this year (its figured employer taxes / wages), so
  // Timesheets doesn't say 11% while the pay run says 8.9%. null: no run to go by.
  const runTax = () => { try {
    const A = window.SSApp, S = A.state(), y = isoDay(new Date()).slice(0, 4), runs = ((S.payroll || {}).runs) || [];
    const r = runs.filter(x => x.site === S.site && x.status === 'paid' && x.paid && +x.paid.gross > 0 && String(x.paid.on || x.payday || '').slice(0, 4) === y)
      .sort((a, b) => String(a.paid.on || a.payday).localeCompare(String(b.paid.on || b.payday))).pop();
    let k = r ? +r.paid.tax / +r.paid.gross : 0;
    const u = !r && A.payroll && A.payroll.employerCost && runs.filter(x => x.site === S.site && x.status !== 'paid' && String(x.payday || '').slice(0, 4) === y && (x.rows || []).length)
      .sort((a, b) => String(a.payday).localeCompare(String(b.payday))).pop();
    if (u){ const g = u.rows.reduce((t, x) => t + (+x.gross || 0), 0); if (g > 0) k = A.payroll.employerCost(u.rows, y, u).total / g; }
    if (!r && !u && A.payroll && A.payroll.ytdTax) k = A.payroll.ytdTax(y) || 0; // fixp1 (p03): wages before the app saved
    return k > 0 && k < 0.25 ? Math.round(k * 1000) / 1000 : null;
  } catch(e){ return null; } };
  Object.defineProperty(window.SSApp, 'PAYROLL_TAX', {enumerable:true, configurable:true, get:() => runTax() || 0.11});
  // Dec 28 (a09): a pay rate has a start day, so a raise never reprices weeks already worked. pay.people[id].hist =
  // [{rate, from}] oldest first (from '' = always); rate stays the newest one. No hist: the one rate, every day.
  // A signed-in staff phone can't read the pay area: it uses its own my_pay answer (with hist when the server sends it).
  window.SSApp.rateOn = (p, day) => {
    const A = window.SSApp, S = A.state(), id = p && typeof p === 'object' ? p.id : p, pp = (S.pay || {}).people || {}, my = A.myPay;
    const e = pp[id] || (my && id && my.id === id ? my : {}), L = Array.isArray(e.hist) && e.hist.length ? e.hist : null;
    if (!L) return +(e.rate != null ? e.rate : (p && p.rate) || 0) || 0;
    day = day || isoDay(new Date()); let r = L[0];
    L.forEach(x => { if (!x.from || x.from <= day) r = x; });
    return +r.rate || 0;
  };
  // Timesheets: "Employer taxes add about 8.9% on top (from your last pay run: ...)", or the usual 11% with why it varies
  window.SSApp.payTaxSay = () => { const k = runTax();
    return 'Employer taxes add about ' + (k ? Math.round(k * 1000) / 10 + '% on top (from your last pay run: Social Security, Medicare, unemployment).'
      : '11% on top (Social Security, Medicare, unemployment; less once someone passes the yearly wage caps).'); };
  window.SSApp.payTax = cost => { const pay = Math.round(cost / (1 + window.SSApp.PAYROLL_TAX) * 100) / 100; return money(pay) + ' pay + about ' + money(Math.round((cost - pay) * 100) / 100) + ' employer taxes'; };
  Object.defineProperty(window.SSApp, 'loginRole', {get:() => loginRole, enumerable:true, configurable:true});

  // ---------- sign-in: password, emailed code fallback, persistent session, invite only ----------
  function gate(msg, err){ $('app').hidden = true; if (!user) $('main').textContent = ''; // the last screen doesn't stay behind the sign-in
    $('gate').hidden = false; let nm = ''; try { nm = localStorage.getItem('shop-steady-store-name') || ''; } catch(e){}
    document.title = nm ? nm+': sign in' : 'Sign in'; const m = $('gateMsg'); m.textContent = msg||''; m.hidden = !msg; m.className = 'msg'+(err?' err':''); }
  // The second step of two-step sign-in: only the code form shows until it is done (see safety.js).
  function mfaStep(on){ ['pwForm','codeForm'].forEach(id => { if ($(id)) $(id).hidden = on || (id === 'codeForm'); });
    const soft = $('sendBtn') && $('sendBtn').closest('.card'); if (soft) soft.hidden = on;
    if ($('demoBtn')) $('demoBtn').hidden = on;
    $('mfaForm').hidden = !on; if (on) setTimeout(() => $('mfaCode').focus(), 50); }
  window.SSApp.demo = demo; window.SSApp.demoLeft = demoLeft;
  $('demoBtn') && $('demoBtn').addEventListener('click', () => location.assign(location.pathname+'?demo#/home'));
  if (window.SSApp.demo){
    $('gate').hidden = true; $('app').hidden = false; $('whoEmail').textContent = 'Demo with sample data';
    $('signOut').textContent = 'Leave demo'; $('signOut').addEventListener('click', () => location.assign(location.pathname+'#/home')); // back to the real store
    const db = $('demoBar'); if (db && D.DEMO){ db.textContent = D.DEMO.banner; db.hidden = false; } // fixp1: "Demo store, made-up numbers."
    const show = () => whenAll(1500).then(() => { const fl = document.getElementById('firstload'); if (fl) fl.remove(); fillSwitchers(); route(); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
    return;
  }
  let user = null, how = '';
  // The sign-in part did not download: say so. (It used to open as the demo, over this device's real copy.)
  if (!window.supabase){ gate('The app didn\'t finish loading. Check the internet and reload this page. Nothing on this device was lost.', true);
    document.querySelectorAll('#gate form, #gate .card.soft').forEach(x => { x.hidden = true; }); const fl = $('firstload'); if (fl) fl.remove(); return; }
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {auth:{flowType:'implicit',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  window.SSApp.sb = sb;
  // Name this device's own store, never the app's built-in first store (zv301, council r124 A9). Sign-out wipes the
  // store copy, so the last name the owner gave is kept on its own; no name known: no name shown.
  const gs = $('gateStore'), T = window.STUBE, NAMEKEY = 'shop-steady-store-name';
  const known = () => { const s = site(); if (s.named) try { localStorage.setItem(NAMEKEY, s.name); } catch(e){}
    try { return localStorage.getItem(NAMEKEY) || ''; } catch(e){ return ''; } };
  window.SSApp.onSaveName = known;
  const nm = known();
  const gEye = document.querySelector('#gate .eyebrow'); if (gEye && nm) gEye.textContent = nm; // fixw22: the store's own name once known
  if (gs && T) gs.append(nm ? 'This sign-in is for '+nm+'. ' : '', T.other ? 'Store code: '+T.code+'. ' : '', h('a',{href:'store.html'},'Not your store?'));
  const emailVal = () => $('email').value.trim().toLowerCase();
  $('pwForm').addEventListener('submit', async e => {
    e.preventDefault(); gate(''); how = 'password';
    const msg = window.SSPw ? await SSPw.signIn(sb, emailVal(), $('password').value) : 'Password sign-in is not available. Use the email code.';
    if (msg){ gate(msg, true); $('password').value = ''; }
  });
  $('sendBtn').addEventListener('click', async () => {
    const email = emailVal(); if (!email){ gate('Type your email above first.', true); return; }
    const {error} = await sb.auth.signInWithOtp({email, options:{shouldCreateUser:false, emailRedirectTo:storeLink()}});
    if (error) return gate(/signups? not allowed|not found/i.test(error.message) ? 'That email is not set up yet. Ask the owner to add you.' : 'Could not send the email: '+error.message, true);
    if (window.SSLink) SSLink.asked(email); // their own link then signs them in with one tap (lib/linkask.js)
    gate('Check '+email+' for a sign-in email. Type the code below, or tap the link.'); $('codeForm').hidden = false; $('code').focus();
  });
  $('codeForm').addEventListener('submit', async e => {
    e.preventDefault(); how = 'code';
    const {error} = await sb.auth.verifyOtp({email:emailVal(), token:$('code').value.replace(/\D/g,''), type:'email'});
    if (error) gate('That code did not work or has expired. Send a new one.', true);
  });
  $('mfaForm').addEventListener('submit', async e => {
    e.preventDefault();
    const code = $('mfaCode').value.replace(/\D/g,''); if (code.length !== 6){ gate('The code is 6 digits.', true); return; }
    try {
      const {data:f, error:e1} = await sb.auth.mfa.listFactors(); if (e1) throw e1;
      const t = (f.totp || []).find(x => x.status === 'verified'); if (!t) throw new Error('no-factor');
      const {error} = await sb.auth.mfa.challengeAndVerify({factorId:t.id, code}); if (error) throw error;
      $('mfaCode').value = ''; gate('');  // the signed-in event that follows opens the app
    } catch(err){ gate(/invalid|expired|code/i.test(err.message||'') ? 'That code did not match. Codes change every 30 seconds: type the one showing now.' : 'Could not check the code. Try again in a moment.', true); $('mfaCode').select(); }
  });
  $('mfaCancel').addEventListener('click', () => { mfaStep(false); sb.auth.signOut(); });
  // Sign out: send anything not saved yet, then take this device's copy of the store off (sync.js wipe) so the next
  // person on this phone or tablet can't read it. If changes can't be sent (offline), ask first: only those changes are
  // kept aside, and they go out when the same person signs in here again. One way out for every sign-out button.
  async function signOutHere(){
    // Dec 27 (a03): a form half filled (Today's sales) asks first. Screens add a check to SSApp.unsaved.
    const un = (window.SSApp.unsaved || []).map(f => { try { return f(); } catch(e){ return ''; } }).filter(Boolean);
    if (un.length && !confirm('Sign out? '+un.join(' '))) return false;
    // Anchor 22 (a08): on a shared or store tablet one stray tap signed everyone out. Ask first there.
    else if (!un.length && sharedTablet() && !confirm('Sign out of this tablet? Everyone will need the store\'s sign-in email and password to use it again.')) return false;
    const sy = window.SSApp.sync;
    if (sy && sy.flush){
      const left = await sy.flush();
      if (left && !confirm(left+' change'+(left === 1 ? ' has' : 's have')+' not reached the shared copy yet (no connection?).\n\nOK: sign out and keep them on this device until you sign in again.\nCancel: stay signed in and try again when you\'re online.')) return false;
    }
    if (window.SSApp.pushStop) await window.SSApp.pushStop(); // no more phone alerts on this device (notify.js)
    if (sy && sy.wipe) try { await sy.wipe(); } catch(e){ console.error(e); }
    try { sessionStorage.setItem('ss-signed-out', '1'); } catch(e){} // wave 7 (zv314 #7): say so on the sign-in screen
    await dropSignIn(); return true;
  }
  // With no internet Supabase keeps the sign-in and only reports an error: take it off this device ourselves.
  async function dropSignIn(){
    try { await sb.auth.signOut(); } catch(e){}
    if (keptSignIn()){ try { await sb.auth.signOut({scope:'local'}); } catch(e){}
      if (keptSignIn()){ storeKeys().filter(k => SIGNIN.test(k)).forEach(k => localStorage.removeItem(k)); location.reload(); } }
  }
  // The sign-in Supabase keeps in this browser. Still there with no session to use = it ran out and only needs the
  // internet to renew, so the person is still signed in here as far as this device knows.
  const SIGNIN = /^sb-.+-auth-token$/;
  const keptSignIn = () => { try { return storeKeys().some(k => SIGNIN.test(k) && /refresh_token/.test(localStorage.getItem(k) || '')); } catch(e){ return true; } };
  window.SSApp.signOutHere = signOutHere;
  $('signOut').addEventListener('click', signOutHere);
  // The server said this person is off the team (sync.js removedNow): the copy comes off, unsent changes with it.
  const OFF_TEAM = 'This login is no longer on the store\'s team, so the store\'s records were taken off this device. Think that\'s a mistake? Ask the owner.';
  let offMsg = '';
  window.SSApp.removed = async () => { offMsg = OFF_TEAM; user = null;
    if (window.SSApp.pushStop) await window.SSApp.pushStop();
    try { await window.SSApp.sync.wipe({drop:true}); } catch(e){ console.error(e); }
    gate(offMsg, true); await dropSignIn(); };
  $('pwChange').addEventListener('click', () => { if (!loginIsMine()) return toast('This is the store tablet. Change your own password on your own phone.'); if (window.SSPw && user) SSPw.change(sb, user); });
  async function onSession(session){
    const sy = window.SSApp.sync, here = localStorage.getItem('shop-steady-who');
    if (!session){
      mfaStep(false);
      // The sign-in ran out while there was no internet (or the server was down): it renews by itself, so keep everything.
      if (here && keptSignIn()){ if (!user){ gate('Can\'t reach the server right now, so your sign-in could not be renewed. The app opens by itself once you\'re back online. Everything on this device is kept.'); renewing(true); } return; }
      // Signed out: here, by the 12-hour limit, or from another phone ("Sign out other devices"). The copy comes off;
      // changes that were never sent are kept aside for the same person (sync.js wipe).
      let bye = false; try { bye = sessionStorage.getItem('ss-signed-out') === '1'; sessionStorage.removeItem('ss-signed-out'); } catch(e){}
      user = null; renewing(false); gate(offMsg || (bye ? 'You\'re signed out. Sign in again below when you need to.' : ''), !!offMsg);
      if (here && sy && sy.wipe){ if (window.SSApp.pushStop) await window.SSApp.pushStop(); try { await sy.wipe(); } catch(e){ console.error(e); } }
      return; }
    if (user && user.id === session.user.id){ if (sy && sy.failing && sy.failing()) sy.push(); return; } // pass 3 (p05): renewed: send what waited
    // Supabase says "signed in" twice at every start. Opening twice side by side mixed up unsent changes being put back.
    if (opening === session.user.id) return; opening = session.user.id;
    try { await openFor(session, sy, here); } finally { opening = null; }
  }
  let opening = null;
  // pass 3 (p05): "opens by itself" didn't: after a failed renewal the sign-in library waits a minute before it tries again.
  // Back online, every 10 s while this waits, and on "Try again now": renew with the same kept sign-in and open the app.
  // No new session rule: nothing opens without the server renewing the sign-in.
  let renewT = null;
  async function renewSignIn(){
    if (sb.auth.lastRefreshFailure){ // the library's one-minute wait after a failed try: skipped only once the server answers
      try { await fetch(cfg.supabaseUrl + '/auth/v1/health', {headers:{apikey:cfg.supabaseKey}, cache:'no-store'}); } catch(e){ return false; }
      sb.auth.lastRefreshFailure = null; }
    let s = null; try { s = (await sb.auth.getSession()).data.session; } catch(e){}
    if (s && !user) onSession(s);
    return !!s; }
  window.SSApp.renewSignIn = renewSignIn;
  function renewing(on){ clearInterval(renewT); renewT = on ? setInterval(() => { if (user) renewing(false); else if (navigator.onLine !== false) renewSignIn(); }, 10000) : null;
    let b = $('renewBtn'); if (on && !b) $('gateMsg').after(b = h('button',{id:'renewBtn',class:'btn',type:'button',onclick:async () => { b.disabled = true;
      if (!await renewSignIn()) gate('Still can\'t reach the server. Check the wifi; the app keeps trying by itself every 10 seconds.', true); b.disabled = false; }},'Try again now'));
    if (b) b.hidden = !on; }
  window.addEventListener('online', () => { if (renewT || user) renewSignIn(); });
  async function openFor(session, sy, here){
    let r; try { r = await sb.rpc('is_desk_member'); } catch(e){ r = {error:e}; }
    const mine = !!here && !!sy && !!sy.tag && here === sy.tag(session.user.email);
    // Off the team: only a clear "no" counts. What this person left on this device goes with them.
    if (!r.error && r.data === false){
      if (mine) return window.SSApp.removed();
      if (sy && sy.dropAside) sy.dropAside(session.user.email);
      offMsg = 'This email is not on the staff list yet. Ask the owner to add you.'; gate(offMsg, true); await sb.auth.signOut(); return; }
    // No connection (a reload on bad wifi) or a server problem: the same person who used this device last opens their copy
    // and works offline; it syncs once the connection is back. Signing them out here used to lock them out until then.
    if ((r.error || !r.data) && !mine){
      const net = navigator.onLine === false || (r.error && /fetch|network|load failed|timed? ?out/i.test(r.error.message || ''));
      gate(net ? 'No connection right now. Sign-in needs the internet the first time on this device; try again when you\'re back online.' : 'Could not check access. Try reloading in a minute.', true); return; }
    // Two-step sign-in: a login with an authenticator app set up types its code before the app opens.
    try { const {data:al} = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (al && al.nextLevel === 'aal2' && al.currentLevel !== 'aal2'){ gate(''); mfaStep(true); return; } } catch(e){}
    mfaStep(false); renewing(false);
    user = session.user;
    if (location.hash && /access_token|error/.test(location.hash)) history.replaceState(null,'',location.pathname+location.search+'#/home');
    window.SSApp.myEmail = (user.email || '').toLowerCase();
    $('whoEmail').textContent = user.email || ''; $('gate').hidden = true; $('app').hidden = false;
    offMsg = '';
    if (window.SSApp.sync) try { await window.SSApp.sync.start(sb); } catch(e){ console.error(e); }
    if (!user) return; // taken off the team while loading
    fillSwitchers(); route();
    // No pop-up over the first screen: the password ask waits as one quiet line on Today (A.pwLine).
    if (window.SSPw) SSPw.afterSignIn(sb, user, how, {nudge:(open, later) => { window.SSApp.pwNudge = {open, later}; if (!location.hash || /^#\/home\b/.test(location.hash)) route(); }});
  }
  // Start once every module script has run: a quick sign-in check could otherwise finish before sync.js loads,
  // leaving the device unsynced and at whatever level it last showed.
  const boot = () => whenAll(1500).then(() => { const fl = document.getElementById('firstload'); if (fl) fl.remove(); return bootIn(); });
  const bootIn = () => (window.SSIdle ? SSIdle.guard(sb) : Promise.resolve()).then(() => {
    sb.auth.onAuthStateChange((_e, session) => setTimeout(() => onSession(session), 0));
    sb.auth.getSession().then(({data}) => onSession(data.session));
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
