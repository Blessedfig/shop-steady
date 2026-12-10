// The paper binder and "Keep your hands in" (Christian, Dec 10 2026; content and reasons in binder-data.js).
//   #/binder              Make the binder: how old the last print is, what's missing before it's useful, the owner copy
//                         (everything) or the store copy (no customers, papers or succession), how many customers, and
//                         where it should live. Manager and owner.
//   #/binderprint/<copy>  The binder itself, built fresh from the app's own data, ready to print (owner | store).
//                         Every page carries the printed-on date. Printing it logs the date, so the app can say when
//                         it's a month old.
//   #/handson             Keep your hands in: an honest note on the crutch, where the freed hours go, and the monthly
//                         manual-day drills (each done by hand, then compared with the app). Anything a drill finds out
//                         of date in the binder is listed on #/binder until the next print.
// What the binder prints (all read from the app, nothing typed twice):
//   If something breaks · Who to call · Logins and where they live (never a password: Keys and access refuses them, and
//   lines that look like one are left out here too) · Ringing up and counting · Opening and closing · Ordering by hand
//   (every vendor) · What the app did by itself · Owner duties · Emergency plan · Business details and papers (owner)
//   · Top customers (owner) · If I can't run the store (owner) · Blank forms.
// Data: handmoney[site].binder = {prints:[{at, by, copy}], cust, drills:{id:[{at, by, note}]}, stale:[{id, at, t}],
//   freed:{hours, split:{bucket:hours}, at}}. handmoney is private to the store manager and owner (supabase/handover.sql).
(function(){
  const A = window.SSApp, D = window.SSBinderData; if (!A || !D) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 1) >= 3;
  const isOwner = () => S().tier === 'owner';
  const today = () => isoDay(new Date());
  const uid = () => (A.uid ? A.uid() : 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const site = () => S().site;
  const storeName = () => (A.site && A.site().name) || 'the store';
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');
  const days = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  const STALE_DAYS = 31;
  const HM = () => { const s = S(); s.handmoney = s.handmoney || {}; return s.handmoney[site()] = s.handmoney[site()] || {}; };
  const X = () => { const m = HM(), x = m.binder = m.binder || {};
    x.prints = x.prints || []; x.drills = x.drills || {}; x.stale = x.stale || []; x.freed = x.freed || {}; x.freed.split = x.freed.split || {};
    if (x.cust == null) x.cust = 100; return x; };
  const lastPrint = () => X().prints.slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0] || null;
  const secret = v => (window.SSAccess && SSAccess.looksSecret) ? SSAccess.looksSecret(v) : false;
  const clean = v => (v == null || secret(v)) ? '' : String(v).trim();
  const BL = '________________________';

  // ---------- what the app knows ----------
  const access = () => (HM().access || {items:[], plan:{}});
  const vendors = () => { const P = A.peopleData ? A.peopleData() : (S().people || {vendors:{}}); return ((P.vendors || {})[site()] || []).filter(v => v.status !== 'Not using'); };
  const customers = () => { const P = A.peopleData ? A.peopleData() : (S().people || {customers:{}}); return (P.customers || {})[site()] || []; };
  const safetyPlan = () => (((S().staysafe || {})[site()] || {}).plan || {});
  const bills = () => ((((S().cashflow || {})[site()] || {}).accounts) || []);
  const checklist = part => { try { return (A.facts && A.facts.checklist) ? (A.facts.checklist(part) || []) : []; } catch (e){ return []; } };
  const guideFor = name => { const G = (window.SSGuideData || {}).guides || {}, n = String(name || '');
    return Object.values(G).find(g => { try { return g.match && new RegExp(g.match, 'i').test(n); } catch (e){ return false; } }) || null; };

  // Top customers: Shopify spend first, then open special orders, then how many orders, then longest known.
  function topCustomers(n){
    const cards = ((S().custmem || {})[site()] || {}).cards || {};
    const open = c => (c.orders || []).filter(o => !['Picked up', 'Back to stock'].includes(o.status));
    const score = c => { const k = cards[c.id] || {}; return [(+k.spent || 0), open(c).length, (+k.nOrders || 0) + (c.orders || []).length]; };
    return customers().filter(c => c && c.n).map(c => ({c, s:score(c), open:open(c)}))
      .sort((a, b) => (b.s[0] - a.s[0]) || (b.s[1] - a.s[1]) || (b.s[2] - a.s[2]) || String(a.c.since || '9').localeCompare(String(b.c.since || '9')))
      .slice(0, n || 0);
  }

  // What's missing before the binder is useful, with where to fix it.
  function gaps(copy){
    const out = [], it = access().items || [], P = safetyPlan();
    if (!it.length) out.push(['No logins listed yet, so the Logins pages will be blank.', '#/access', 'Keys and access']);
    else { const nowhere = it.filter(x => !clean(x.where)).length; if (nowhere) out.push([nowhere + ' of ' + it.length + ' logins don\'t say where the password is kept.', '#/access', 'Keys and access']); }
    const vs = vendors(), noContact = vs.filter(v => !v.phone && !v.email).length;
    if (noContact) out.push([noContact + ' of ' + vs.length + ' vendors have no phone or email to order by when their site is down.', '#/vendors', 'Vendors']);
    if (!checklist('open').length || !checklist('close').length) out.push(['The opening or closing list is empty.', '#/checklists', 'Checklists']);
    if (!P.address || !P.policeLine) out.push(['The safety plan is missing the 911 address or the police number.', '#/safetyplan/edit', 'Safety plan']);
    if (copy === 'owner' && !(access().plan || {}).successor) out.push(['"Who takes over the store" is blank.', '#/access', 'If I can\'t run the store']);
    return out;
  }

  // ---------- the binder itself ----------
  const SECTIONS = [
    ['fails', 'If something breaks'], ['calls', 'Who to call'], ['logins', 'Logins and where they live'], ['ring', 'Ringing up and counting'],
    ['routine', 'Opening and closing'], ['order', 'Ordering by hand'], ['auto', 'What the app did by itself'], ['duties', 'Owner duties by hand'],
    ['emerg', 'Emergency plan'], ['biz', 'Business details and papers', 'owner'], ['cust', 'Top customers', 'owner'],
    ['succ', 'If the owner can\'t run the store', 'owner'], ['forms', 'Blank forms']];

  function printView(v){
    if (!isMgr()){ v.append(head('This store', 'The paper binder', ''), h('div',{class:'card'}, A.needLevel ? A.needLevel('manager', 'The paper binder') : h('p',null,'A store manager or the owner prints this.'))); return; }
    const copy = isOwner() && (A.param && A.param()) !== 'store' ? 'owner' : 'store';
    const x = X(), when = today(), who = A.me ? A.me() : '';
    v.classList.add('binderview');
    v.append(h('div',{class:'row noprint'},
      h('button',{class:'btn', type:'button', onclick:() => { x.prints.push({at:when, by:who, copy}); x.stale = []; A.save(); toast('Logged as printed today. Shred the old copy.'); window.print(); }}, '🖨️ Print it'),
      h('a',{class:'btn ghost', href:'#/binder'}, 'Back'),
      isOwner() ? h('a',{class:'btn ghost', href:'#/binderprint/' + (copy === 'owner' ? 'store' : 'owner')}, copy === 'owner' ? 'Show the store copy' : 'Show the owner copy') : null));
    v.append(h('p',{class:'small muted noprint'}, copy === 'owner' ? 'Owner copy: it has customers\' phone numbers and your business numbers in it. Keep it locked, and shred the old one.' : 'Store copy: no customers, papers or hand-over plan. Fine for the counter.'));
    const pg = (id, t, ...kids) => h('section',{class:'bd-page', id:'bd-' + id}, h('div',{class:'bd-run'}, storeName() + ' · paper binder · printed ' + when), h('h2',{class:'bd-h'}, t), ...kids);
    const tbl = (cols, rows) => h('table',{class:'bd-tbl'}, h('thead',null, h('tr',null, cols.map(c => h('th',null,c)))), h('tbody',null, rows.map(r => h('tr',null, r.map(c => h('td',null, c == null || c === '' ? '' : c)))))) ;
    const blankRows = (cols, n) => tbl(cols, Array.from({length:n}, () => cols.map(() => ' ')));
    const book = h('div',{class:'binder'});

    // cover
    book.append(h('section',{class:'bd-page bd-cover'},
      h('div',{class:'bd-cover-t'}, storeName()), h('div',{class:'bd-cover-s'}, 'Running the store without the app'),
      h('p',{class:'bd-cover-d'}, 'Printed ' + when + (who ? ' by ' + who : '') + ' · ' + (copy === 'owner' ? 'OWNER COPY' : 'Store copy')),
      h('div',{class:'bd-box'}, h('b',null,'Start here. '), 'Something broke? Turn to "If something breaks". Every page says what to do with paper and Shopify alone. Older than a month? Print a new one from the app (Settings, The paper binder) and shred this one.'),
      copy === 'owner' ? h('div',{class:'bd-box bd-warn'}, h('b',null,'Private. '), 'This copy has customers\' phone numbers and business numbers. Keep it locked (office drawer or safe). Never in the open at the counter. Shred, don\'t toss, the old one.') : null,
      h('ol',{class:'bd-toc'}, SECTIONS.filter(s => !s[2] || copy === 'owner').map(s => h('li',null, s[1])))));

    // if something breaks
    book.append(pg('fails', 'If something breaks', ...D.FAILS.map(f => h('div',{class:'bd-fail'},
      h('h3',null, f.ic + ' ' + f.t), h('p',{class:'bd-small'}, h('b',null,'How you can tell: '), f.signs),
      h('ol',null, f.do.map(s => h('li',null,s))), h('p',{class:'bd-small'}, h('b',null,'When it\'s back: '), f.later)))));

    // who to call
    const P = safetyPlan(), plan = access().plan || {};
    const calls = [['Emergency', '911' + (P.address ? ', say: ' + P.address : '')], ['Police, non-emergency', P.policeLine || BL]];
    (S().shifts && S().shifts.team && S().shifts.team[site()] || []).forEach(p => { const n = String(p.n || '').replace(/ \(sample\)$/, ''); if (n) calls.push([n + ' (' + (p.tier || 'staff') + ')', clean(p.phone || p.ph) || BL]); });
    [['accountant', 'Accountant or tax preparer'], ['insurance', 'Insurance agent'], ['lawyer', 'Lawyer']].forEach(([k, t]) => calls.push([t, clean(plan[k]) || BL]));
    (access().items || []).forEach(it => { if (it.locksmith) calls.push(['Rekey: ' + it.name, clean(it.locksmith)]); if (it.changer) calls.push(['Change: ' + it.name, clean(it.changer)]); });
    bills().forEach(b => calls.push(['Bill: ' + b.name + (b.who && b.who !== b.name ? ' (' + b.who + ')' : ''), clean(b.phone) || clean(b.url) || BL]));
    ['Internet company', 'Power company', 'Building owner or landlord', 'Plumber', 'Alarm company', 'Shopify support (in the POS app: the ? Help, or help.shopify.com)'].forEach(t => calls.push([t, BL]));
    book.append(pg('calls', 'Who to call', tbl(['Who', 'Number or how'], calls), h('p',{class:'bd-small'}, 'Blank lines: write them in now, in pen, while the internet works.')));

    // logins
    const items = (access().items || []).slice().sort((a, b) => String(a.kind).localeCompare(String(b.kind)) || String(a.name).localeCompare(String(b.name)));
    book.append(pg('logins', 'Logins and where they live',
      h('p',{class:'bd-small'}, 'Where each password is kept, never the password itself. A password on paper is a password stolen.'),
      items.length ? tbl(['Account', 'Sign-in page', 'Who can get in', 'Password kept', 'Recovery email / phone', 'Codes go to'],
        items.map(it => [it.name, clean(it.url && !/^#/.test(it.url) ? it.url : ''), (it.holders || []).join(', '), clean(it.where) || BL, clean(it.recovery), clean(it.twofa)]))
        : blankRows(['Account', 'Sign-in page', 'Who can get in', 'Password kept', 'Recovery email / phone', 'Codes go to'], 12),
      h('p',{class:'bd-small'}, 'Locked out: use the site\'s own "Forgot password". Someone left: change every shared password they knew.')));

    // ringing up and counting
    book.append(pg('ring', 'Ringing up and counting',
      h('h3',null,'On Shopify POS alone'), h('ol',null, ['Open Shopify POS. Scan the barcode, or search the title. No barcode: Custom sale, type the price, tax on.', 'Discounts: tap the item, Discount (codes need the internet).', 'Pay: Card (reader on), Cash (type what they gave; the change shows), or a custom method like Check.', 'Receipt: email or print, or none.', 'Returns and exchanges need the internet: write it down, give a receipt, and do it in Shopify when it\'s back.'].map(s => h('li',null,s))),
      h('h3',null,'Counting the drawer at close'), h('ol',null, ['Count bills and coins on paper, by kind.', 'Take out the starting cash for tomorrow. What\'s left is the deposit.', 'Compare with Shopify: Cash tracking (or the day\'s cash sales). Write any difference and why.', 'Deposit slip, bag, safe or bank.'].map(s => h('li',null,s))),
      h('h3',null,'Shopify down too'), h('p',null,'Use the paper sales log at the back. Cash or check, or hold the item. Never write a card number.')));

    // opening and closing
    const op = checklist('open'), cl = checklist('close'), list = (t, a) => h('div',{class:'bd-col'}, h('h3',null,t), a.length ? h('ol',{class:'bd-check'}, a.map(s => h('li',null,'☐ ' + s))) : h('ol',{class:'bd-check'}, Array.from({length:8}, () => h('li',null,'☐ ' + BL))));
    book.append(pg('routine', 'Opening and closing', h('div',{class:'bd-2col'}, list('Opening', op), list('Closing', cl))));

    // ordering by hand
    const vs = vendors();
    book.append(pg('order', 'Ordering by hand',
      h('p',{class:'bd-small'}, 'Write every order on the paper order log the minute you place it. Customer orders are new copies.'),
      ...vs.map(vn => { const g = guideFor(vn.name), siteUrl = (g && ((g.site && g.site.url) || (g.apply && g.apply.url))) || '';
        return h('div',{class:'bd-ven'}, h('h3',null, vn.name + (vn.status && vn.status !== 'Active' ? ' (' + vn.status + ')' : '')),
          h('dl',null, [['Carries', vn.covers], ['How to order', vn.how], ['Website', siteUrl], ['Contact', [vn.contact, vn.phone, vn.email].filter(Boolean).join(' · ') || BL],
            ['Minimum', vn.min], ['Terms', vn.terms], ['Days to arrive', vn.lead ? '~' + vn.lead : ''], ['Notes', clean(vn.notes)]].filter(r => r[1]).flatMap(([k, t]) => [h('dt',null,k), h('dd',null, String(t))])));
      }),
      vs.length ? null : blankRows(['Vendor', 'Website', 'Phone / email', 'Account #', 'What they carry'], 10)));

    // automations
    book.append(pg('auto', 'What the app did by itself', h('p',{class:'bd-small'}, 'If the app stops, these stop quietly too. Here is the by-hand way for each.'),
      tbl(['What it did', 'How you\'d notice it stopped', 'By hand'], D.AUTOMATIONS.map(a => [a.t, a.tell, h('ul',null, a.hand.map(s => h('li',null,s)))]))));

    // owner duties
    const DD = window.SSDutiesData, DS = window.SSDuties;
    if (DD && DS){ let c = {}; try { c = DS.ctx(); } catch (e){}
      const ds = DD.DUTIES.filter(d => { try { return !d.show || d.show(c); } catch (e){ return true; } });
      const EV = DD.EVERY || {};
      book.append(pg('duties', 'Owner duties by hand', h('p',{class:'bd-small'}, 'The jobs that keep the business legal and paid. Copy this year\'s dates onto a paper calendar each January.'),
        tbl(['How often', 'What', 'By hand'], ds.map(d => [(EV[d.every] && (EV[d.every].t || EV[d.every])) || d.every, d.t, (d.steps || []).slice(0, 3).join(' ') + (d.url ? ' ' + d.url : '')]))));
    }

    // emergency plan
    if (A.emergencySheet) book.append(pg('emerg', 'Emergency plan', A.emergencySheet()));

    // owner: business details and papers
    if (copy === 'owner'){
      const bizBox = h('div',null, h('p',{class:'bd-small'}, 'Loading business details…'));
      const papersBox = h('div');
      book.append(pg('biz', 'Business details and papers', bizBox, papersBox));
      (async () => {
        const p = A.bizProfile ? await A.bizProfile('paper binder') : null;
        const F = [['legal_name','Legal name'],['dba','Store name'],['entity_type','Business type'],['year_started','Started'],['ein','Federal EIN'],['seller_permit','Seller\'s permit / sales tax no.'],['resale_state','Permit state'],['san','SAN'],['duns','DUNS'],['street','Street'],['city','City'],['state','State'],['zip','ZIP'],['phone','Phone'],['email','Email'],['website','Website']];
        bizBox.replaceChildren(p ? tbl(['', ''], F.map(([k, t]) => [t, clean(p[k]) || BL])) : h('p',null,'Business details couldn\'t be read here. Write them in from Settings, Business details: ' + BL));
        const PP = window.SSPapers;
        if (PP && A.papersLoad && A.papersStatus){ try { await A.papersLoad(); } catch (e){}
          const ST = {file:'Saved in the app', paper:'Paper copy', skip:'Not needed', other:'(for other vendors)', missing:'Missing'};
          papersBox.replaceChildren(h('h3',null,'Business papers'), h('p',{class:'bd-small'}, 'Put a photocopy of each one in the pocket at the back of this binder. Black out bank and card numbers first.'),
            tbl(['Paper', 'Where it is', 'Copy in binder ☐'], PP.papers.map(x => { let st = 'missing'; try { st = A.papersStatus(x.id); } catch (e){} return [x.name, ST[st] || st, '☐']; })));
        }
      })();
    }

    // owner: top customers
    if (copy === 'owner' && x.cust > 0){
      const top = topCustomers(x.cust);
      book.append(pg('cust', 'Top customers', h('p',{class:'bd-small'}, top.length + ' customers, ranked by what they\'ve spent and their open orders. Private: phone numbers and emails. Keep locked.'),
        top.length ? tbl(['#', 'Name', 'Phone', 'Email', 'Likes', 'Open orders'], top.map((t, i) => [String(i + 1), t.c.n.replace(/ \(sample\)$/, ''), clean(t.c.phone), clean(t.c.email), t.c.likes || '', t.open.map(o => o.item + ' (' + o.status + ')').join('; ')]))
          : h('p',null,'No customers in the app yet.')));
    }

    // owner: if the owner can't run the store
    if (copy === 'owner'){
      book.append(pg('succ', 'If the owner can\'t run the store', tbl(['', ''], [['Who takes over', clean(plan.successor) || BL], ['Where the will is', clean(plan.willAt) || BL],
        ['Operating agreement and LLC papers', clean(plan.oaAt) || BL], ['Password manager\'s emergency kit', clean(plan.kitAt) || BL], ['Lawyer', clean(plan.lawyer) || BL], ['Accountant', clean(plan.accountant) || BL]]),
        h('p',{class:'bd-small'}, 'The person taking over: start with "If something breaks", then Who to call. The app\'s Hand-over and Keys and access screens have the full steps.')));
    }

    // blank forms
    D.FORMS.forEach(f => book.append(pg('form-' + f.id, f.t, h('p',{class:'bd-small'}, f.note),
      f.slips ? h('div',{class:'bd-slips'}, Array.from({length:f.slips}, () => h('div',{class:'bd-slip'}, f.fields.map(t => h('div',{class:'bd-line'}, t + ': '))))) : blankRows(f.cols, f.rows))));
    v.append(book);
  }

  // ---------- make the binder ----------
  function binderView(v){
    v.append(head('This store', 'The paper binder', 'Everything to keep the store running without the app, on paper: what to do when something breaks, who to call, where each login lives, ordering by hand, and blank forms.'));
    if (!isMgr()){ v.append(h('div',{class:'card'}, h('p',null,'A store manager or the owner prints the binder. It lives by the register; ask where.'))); return; }
    const x = X(), lp = lastPrint(), age = lp ? days(lp.at, today()) : null;
    v.append(h('div',{class:'card'}, h('h2',null, lp ? (age > STALE_DAYS ? '🟠 Your binder is ' + age + ' days old' : '🟢 Printed ' + lp.at) : '⚪ Never printed'),
      h('p',null, lp ? (age > STALE_DAYS ? 'Logins, vendors and lists have probably changed. Print a fresh one and shred the old one.' : 'Printed ' + age + ' day' + (age === 1 ? '' : 's') + ' ago' + (lp.by ? ' by ' + lp.by : '') + '. Print a new one once a month.') : 'Print one now, so the store can run on paper if the app, Shopify or the internet goes down.'),
      x.stale.length ? h('div',null, h('p',null, h('b',null, 'Out of date since the last print (from drills):')), h('ul',null, x.stale.map(s => h('li',null, s.t + ' (' + s.at + ')')))) : null,
      h('div',{class:'row'}, isOwner() ? h('a',{class:'btn', href:'#/binderprint/owner'}, '🗂️ Owner copy (everything)') : null,
        h('a',{class:isOwner() ? 'btn ghost' : 'btn', href:'#/binderprint/store'}, '📒 Store copy (for the counter)'))));
    const g = gaps(isOwner() ? 'owner' : 'store');
    if (g.length) v.append(h('div',{class:'card'}, h('h2',null,'Fill these in first'), h('p',{class:'small muted'}, 'The binder prints anyway, with blank lines to write in by pen.'),
      h('ul',null, g.map(([t, href, l]) => h('li',null, t + ' ', h('a',{href}, l))))));
    if (isOwner()){
      const sel = h('select',{'aria-label':'Customers in the owner copy'}, [0, 25, 50, 100, 250].map(n => h('option',{value:n, selected:x.cust === n}, n ? 'Top ' + n : 'None')));
      sel.addEventListener('change', () => { x.cust = +sel.value; A.save(); toast(x.cust ? 'The owner copy lists your top ' + x.cust + ' customers.' : 'No customers in the binder.'); });
      v.append(h('div',{class:'card'}, h('h2',null,'What the owner copy adds'),
        h('ul',null, h('li',null,'Business details (legal name, EIN, seller\'s permit) and which papers you have, with a pocket for photocopies.'), h('li',null,'Your top customers: name, phone, email, likes, open orders.'), h('li',null,'If you can\'t run the store: who takes over and where the will and papers are.')),
        h('label',{class:'f'}, 'Customers in the owner copy', sel),
        h('p',{class:'small muted'}, 'Ranked by what they\'ve spent in Shopify, then open special orders. Phone numbers are private: keep this copy locked.')));
    }
    v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'Where it lives, and keeping it fresh')),
      h('ul',null, h('li',null,'Store copy: a binder by the register or in the back room, where a new person would look.'),
        isOwner() ? h('li',null,'Owner copy: locked in the office or safe. One more at home helps if the building is the problem.') : null,
        h('li',null,'Print once a month (the app reminds you after ' + STALE_DAYS + ' days), and after a big change: someone leaves, a new vendor, a new login.'),
        h('li',null,'Shred the old one. Don\'t toss it: it has phone numbers and account names.'),
        h('li',null,'Check it really works: do one manual drill a month on Keep your hands in.')),
      h('a',{class:'btn ghost sm', href:'#/handson'}, '🧤 Keep your hands in')));
    v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'Could it be mailed to me?')),
      h('p',null,'Not from the app yet. A print-and-mail service can post a PDF to your home for about a dollar a letter plus 10 cents a page, but that hands your customer list and business numbers to another company. So: print the owner copy yourself; the store copy (nothing private in it) is the one that could be mailed.'),
      h('p',{class:'small muted'}, 'To keep one at home now: print a second copy, or use Save as PDF in the print box and keep the file somewhere only you can open.')));
    if (helpNew()) v.append(h('p',{class:'small muted'}, 'No passwords are ever printed. The binder says where each one is kept, from Keys and access.'));
  }

  // ---------- keep your hands in ----------
  const drillLog = id => (X().drills[id] = X().drills[id] || []);
  const lastDrill = id => drillLog(id).slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0] || null;
  const overdue = d => { const l = lastDrill(d.id); return l ? days(l.at, today()) - d.every : 9999; };
  const nextDrill = () => D.DRILLS.slice().sort((a, b) => (overdue(b) - overdue(a)) || ((b.kind === 'head') - (a.kind === 'head')))[0];
  const anyDrillSince = n => D.DRILLS.some(d => { const l = lastDrill(d.id); return l && days(l.at, today()) <= n; });

  function measuredHours(){
    try { const T = window.SSTiming; if (!T) return null; const recs = (((S().timing || {})[site()] || S().timing || {}).recs) || [];
      const from = isoDay(new Date(Date.now() - 28 * 864e5)), r = T.compute(recs, {from});
      return r.total ? Math.max(0, r.total.lo) / 3600 / 4 : null; } catch (e){ return null; }
  }

  function handsView(v){
    v.append(head('Grow', 'Keep your hands in', 'The app gives you hours back and quietly takes some know-how with them. Spend the hours on purpose, and do the old way by hand now and then.'));
    if (!isMgr()){ v.append(h('div',{class:'card'}, h('p',null,'For the store manager and the owner.'))); return; }
    const x = X();
    v.append(h('div',{class:'card soft'}, h('h2',null,'The honest part'),
      h('p',null,'This app is a crutch, and a good one: at the start it carries weight you can\'t yet. But skills you stop using fade, and the planning and judgment kind fade fastest. Pilots on autopilot kept their hand-flying and lost their navigating. Here that means: if the app stops one day, can you still order, count, and plan by yourself?'),
      h('p',null,'Two habits fix most of it: give the freed hours a job, and do one hands-on drill a month.'),
      h('a',{href:'#/lesson/handsin'}, 'The research, in 4 minutes')));

    // freed hours
    const meas = measuredHours(), F = x.freed;
    const hrs = h('input',{type:'number', min:'0', max:'80', step:'0.5', value:F.hours != null ? F.hours : (meas != null ? meas.toFixed(1) : ''), placeholder:'e.g. 6', 'aria-label':'Hours a week the app gives back'});
    const left = h('p',{class:'small'});
    const ins = {};
    const upd = () => { const tot = +hrs.value || 0, used = Object.values(ins).reduce((a, i) => a + (+i.value || 0), 0), l = Math.round((tot - used) * 10) / 10;
      left.textContent = tot ? (l > 0 ? l + ' h a week not given a job yet. Unplanned hours tend to vanish.' : l < 0 ? 'That\'s ' + (-l) + ' h more than you have.' : 'Every freed hour has a job.') : ''; };
    const rows = D.FREED.map(b => { const i = ins[b.id] = h('input',{type:'number', min:'0', max:'80', step:'0.5', value:F.split[b.id] || '', 'aria-label':b.t + ', hours a week', class:'bd-hrs'});
      i.addEventListener('input', upd);
      return h('div',{class:'item'}, h('label',{class:'checkline'}, h('span',null, b.ic + ' ', h('b',null, b.t)), h('span',null, i, ' h')), h('ul',{class:'small'}, b.ideas.map(t => h('li',null,t)))); });
    hrs.addEventListener('input', upd);
    const save = h('button',{class:'btn', type:'button', onclick:() => { F.hours = +hrs.value || 0; D.FREED.forEach(b => { F.split[b.id] = +ins[b.id].value || 0; }); F.at = today(); A.save(); toast('Saved. Look at it again in a month.'); }}, 'Save the plan');
    v.append(h('div',{class:'card'}, h('h2',null,'Where the freed hours go'),
      h('label',{class:'f'}, 'Hours a week the app gives back', hrs),
      h('p',{class:'small muted'}, meas != null ? 'Measured on Time back: about ' + meas.toFixed(1) + ' h a week (the careful end).' : 'Not measured yet. ', meas == null ? h('a',{href:'#/oldway'}, 'Time the old way') : null, meas == null ? ' to get a real number; a guess is fine for now.' : ''),
      h('div',{class:'list'}, rows), left, h('div',{class:'row'}, save), F.at ? h('p',{class:'small muted'}, 'Last set ' + F.at + '.') : null));
    upd();

    // drills
    const nd = nextDrill();
    const drillCard = (d, open) => { const l = lastDrill(d.id), od = overdue(d);
      const note = h('input',{type:'text', maxlength:'200', placeholder:'What was hard, or what you looked up (optional)'});
      const staleBox = h('input',{type:'text', maxlength:'160', placeholder:'e.g. PRH phone number changed'});
      const done = h('button',{class:'btn sm', type:'button', onclick:() => {
        drillLog(d.id).push({at:today(), by:A.me ? A.me() : '', note:note.value.trim()});
        if (staleBox.value.trim()) x.stale.push({id:uid(), at:today(), t:d.binder + ': ' + staleBox.value.trim()});
        A.save(); toast(staleBox.value.trim() ? 'Done. The fix is listed on the binder until you print a fresh one.' : 'Done. Nice work.'); A.route(); }}, 'I did it by hand');
      return h('details',{class:'card' + (d === nd ? ' bd-next' : ''), open:!!open}, h('summary',null, h('b',null, d.ic + ' ' + d.t), ' ',
          h('span',{class:'small muted'}, d.min + ' min · ' + (d.kind === 'head' ? 'thinking' : 'hands') + ' · ' + (l ? 'last ' + l.at + (od > 0 ? ', due' : '') : 'never done'))),
        h('ol',null, d.steps.map(s => h('li',null,s))),
        h('p',{class:'small muted'}, 'Uses the binder page: ' + d.binder + '.'),
        h('label',{class:'f'}, 'Notes', note), h('label',{class:'f'}, 'Anything out of date in the binder?', staleBox), h('div',{class:'row'}, done)); };
    v.append(h('h2',null, 'This month\'s drill'), drillCard(nd, true));
    v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'All drills (' + D.DRILLS.length + ')')), h('p',{class:'small muted'}, 'Each comes back every few months. Thinking drills (money, reorder, a bad-Saturday talk-through) matter most: they fade fastest.'),
      h('div',{class:'list'}, D.DRILLS.filter(d => d !== nd).map(d => drillCard(d, false)))));
    v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'Questions for a business that runs steady')), h('ul',null, D.STEADY_QUESTIONS.map(q => h('li',null,q)))));
    v.append(h('div',{class:'row'}, h('a',{class:'btn ghost sm', href:'#/binder'}, '🗂️ The paper binder'), h('a',{class:'btn ghost sm', href:'#/timeback'}, '⏱️ Time back')));
  }

  // ---------- register ----------
  A.register({id:'binder', name:'Paper binder and hands-on drills', what:'A printable binder to run the store without the app (what to do when something breaks, who to call, where each login lives, ordering by hand, the emergency plan, blank forms; the owner copy adds business papers, top customers and the hand-over plan), plus Keep your hands in: where the freed hours go and monthly manual drills.', tiers:['manager','owner'],
    views:{binder:{t:'The paper binder', ic:'🗂️', render:binderView, min:'manager', area:'settings', group:'This store'},
      binderprint:{t:'Paper binder (print)', ic:'🗂️', render:printView, min:'manager', hidden:true, area:'settings'},
      handson:{t:'Keep your hands in', ic:'🧤', render:handsView, min:'manager', area:'grow', group:'Plan ahead'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (Array.isArray(t.modules) && !t.modules.includes('binder')) t.modules.push('binder'); });
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr()) return [];
    const out = [], lp = lastPrint();
    if (!lp){ if (isOwner()) out.push({t:'Print the paper binder, so the store can run without the app', href:'#/binder', area:'settings'}); }
    else if (days(lp.at, today()) > STALE_DAYS) out.push({t:'The paper binder is ' + days(lp.at, today()) + ' days old: print a fresh one', href:'#/binder', area:'settings'});
    if (lp && !anyDrillSince(30)) out.push({t:'Hands-on drill this month: ' + nextDrill().t, href:'#/handson', area:'grow'});
    return out; });
  window.SSBinder = {topCustomers, gaps, nextDrill, lastPrint, STALE_DAYS};
})();
