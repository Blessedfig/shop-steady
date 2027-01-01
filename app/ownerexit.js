// When an owner or partner leaves (#/ownerexit): the paper trail of who owns the store, set up right at the start and
// cleaned up when it changes. One checklist for when an owner or partner leaves, because names are easily left on bank,
// register and vendor accounts.
// Four paths, each a checklist of what to check, who does it (you, the bank, the county, a lawyer) and why:
//   start   - setting it up right (operating agreement with a buy-sell, who is on what, title, a papers box)
//   partner - a partner or co-owner leaves (buyout)
//   spouse  - divorce or separation, when a spouse was on anything
//   sale    - selling or handing the store to someone new (links to the hand-over plan)
// Every path ends in the same "take their name off everything" sweep, built from the Keys and access list.
// RULE: a plan, not legal advice. Lawyer-only steps are marked. No names, account numbers or amounts are stored here:
// only ticks, dates and a short note per step.
// Data: handmoney[site].ownerexit (owner only, same private area as Keys and access).
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner';
  const today = () => isoDay(new Date());
  const X = () => { const s = S(); s.handmoney = s.handmoney || {}; const m = s.handmoney[s.site] = s.handmoney[s.site] || {};
    const x = m.ownerexit = m.ownerexit || {}; x.done = x.done || {}; x.notes = x.notes || {}; return x; };

  // Who does the step: you can do it alone; it needs another office; or it needs a lawyer.
  const WHO = {you:['🙋','You'], office:['🏛️','The bank or office'], lawyer:['⚖️','A lawyer']};

  // [id, who, step, why, link (optional)]
  const PATHS = {
    start:{ic:'🌱', t:'Setting it up right', lead:'Most ownership messes start at the beginning, when everyone gets along. Ten minutes now saves a court fight later.', steps:[
      ['oa','lawyer','Write an operating agreement, even for a one-owner LLC','It is the paper that says who owns the business, who can sign, and what happens when someone leaves, dies or divorces. Without one, state default rules decide, and banks and buyers ask for it.'],
      ['buysell','lawyer','Put a buy-sell section in it','It sets a price formula and a timeline if an owner leaves, so a split is arithmetic instead of a fight. Ask the lawyer to cover divorce, death, disability and someone simply wanting out.'],
      ['spouse','lawyer','Decide, on paper, whether a spouse is an owner','A business started during a marriage is usually marital property in Wisconsin and most states, even if only one name is on it. A marital agreement or a clear note in the operating agreement avoids guessing later.'],
      ['who','you','List who is on what: state filing, IRS, bank signers, building deed, vendor accounts, logins','Formation forms ask for "organizer", "responsible party" and "authorized signer". They are different things. Keep one list of whose name went where.','#/access'],
      ['title','office','Decide whose name the building or lease is in','A building bought in two personal names stays in both names until a deed changes it, no matter who runs the store. Some owners put it in a separate LLC that leases to the store.'],
      ['box','you','Keep the formation papers in one place','Articles, EIN letter, operating agreement, deeds and leases. Every bank, vendor and lawyer will ask for them.','#/papers']]},
    partner:{ic:'🤝', t:'A partner or co-owner leaves', lead:'Follow the buy-sell terms if you have them. If you don\'t, get a lawyer before money changes hands.', steps:[
      ['agree','lawyer','Sign a written buyout or membership transfer','It records the price, the date, who keeps which debts, and that the leaving owner gives up their share. A handshake doesn\'t stop a claim later.'],
      ['records','you','Update the LLC\'s member list and the operating agreement','Wisconsin keeps members off the public record, so the LLC\'s own papers are the proof of who owns it.'],
      ['state','office','Check the state filing: registered agent, organizers, annual report','If the person leaving was the registered agent, file a change of agent with the state. Organizers stay on the original filing as history and don\'t make anyone an owner.','https://dfi.wi.gov/Pages/BusinessServices/BusinessEntities/FileOnline.aspx'],
      ['irs','office','Tell the IRS if the responsible party changes (Form 8822-B, within 60 days)','The IRS sends notices to whoever is listed. It\'s free.','https://www.irs.gov/forms-pubs/about-form-8822-b'],
      ['cpa','lawyer','Ask a CPA whether your tax filing changes','Going from two owners to one can change how the LLC files its taxes for that year.']]},
    spouse:{ic:'💔', t:'Divorce or separation', lead:'The judgment and settlement agreement decide who keeps what. Everything below carries it out, account by account. Go at your own pace; it doesn\'t all have to happen today.', steps:[
      ['decree','you','Get copies of the judgment and the settlement agreement','Banks, the county and vendors will ask to see the part that awards you the business, the building or the account. A certified copy comes from the county Clerk of Court.'],
      ['deed','lawyer','Change and record the deed for any building in both names','A quitclaim deed (or the recorded judgment) moves it into one name at the county Register of Deeds. Keep the recorded copy with its document number: it is the proof.'],
      ['loan','office','Ask each lender about loans in both names','Changing the deed doesn\'t change the loan. Taking someone off a mortgage or loan takes a refinance or the lender\'s release.'],
      ['bank','office','Bank accounts: list every signer, joint owner, card and login','Joint owners usually both have to sign to remove one, unless the judgment says otherwise. Often simplest: open an account in one name, move money and automatic payments, close the joint one.'],
      ['tax','you','File taxes the right way for the year of the divorce','If the divorce is final by December 31, you can\'t file jointly for that year. Change shared tax software logins too.'],
      ['ins','office','Insurance: business, building, car and health','Named insureds, drivers and beneficiaries don\'t change on their own.']]},
    sale:{ic:'🔑', t:'Selling or handing the store over', lead:'The hand-over plan covers teaching the new owner. This covers the paper side.', steps:[
      ['apa','lawyer','Sign a purchase agreement (assets or membership)','Buying the LLC itself brings its debts and contracts along. Buying only the assets leaves most of them behind, but not always all. In Wisconsin, the buyer can owe the seller\'s unpaid sales tax: hold back enough of the price to cover it, and ask the Department of Revenue for a clearance certificate right after the sale. Other states may have a similar rule. The lawyer picks which fits.'],
      ['permits','office','Move or reapply for permits and the seller\'s permit','Most licenses don\'t transfer to a new owner. The new owner registers with the state Department of Revenue and the city or county.'],
      ['vendors','you','Tell each vendor and change the account owner','Vendors put accounts on hold when they hear ownership changed without notice. Send each the new owner\'s name, contact and papers.'],
      ['handover','you','Use the hand-over plan for the day-to-day','Routines, who to call, the first-days plan.','#/handover']]}};

  // The same sweep ends every path: take the person off everything that still carries their name or login.
  const SWEEP = [
    ['s-logins','you','Store logins: the point-of-sale, Shopify users and PINs, this app, social pages','A login nobody remembers is still a working way in. Shopify keeps POS-only users with PINs on the Users list.','#/access'],
    ['s-email','you','Store email: their mailbox, aliases and any forwards to their address','An old forward can quietly copy store mail to someone who left.'],
    ['s-vendors','you','Vendor and wholesale accounts opened in their name or email','Invoices and credit notices go to whoever opened the account.'],
    ['s-notify','you','Who gets order and alert notifications (emails and phones)','Notification lists outlive the people on them.'],
    ['s-domain','you','Website domain and hosting: whose account they are in','Whoever holds the domain account controls the store\'s web address and email.'],
    ['s-mail','you','Old addresses on trademarks, state filings and the IRS','Renewal notices go to the address on file.'],
    ['s-check','you','Look over security alerts for sign-ins you don\'t recognize','Most accounts email a new-device alert. A quick look shows whether anyone else is still getting in.']];

  function stepRow(redraw, id, who, t, why, href){
    const x = X(), own = isOwner(), [ic, wt] = WHO[who] || WHO.you;
    const note = h('input',{type:'text', value:x.notes[id] || '', maxlength:'140', placeholder:'Note (e.g. done at the branch, ask the lawyer)', disabled:!own, 'aria-label':'Note for ' + t});
    // Two owners can have this page open at once: the other one's note is kept, never written over (sync.js)
    const keep = A.noteSaver(note, () => x.notes[id], v => { x.notes[id] = v; });
    note.addEventListener('change', () => { const v = note.value.trim();
      if (/\d{6,}/.test(v.replace(/[\s-]/g, ''))) { note.value = x.notes[id] || ''; return toast('Leave account and ID numbers out. Write where the paper is instead.'); }
      keep(); A.save(true); });
    return h('div',{class:'card grid', style:'gap:.3rem'},
      h('label',{class:'checkrow'}, h('input',{type:'checkbox', checked:!!x.done[id], disabled:!own,
        onchange:e => { if (e.target.checked) x.done[id] = today(); else delete x.done[id]; A.save(true); redraw(); }}), h('b',null, t)),
      h('p',{class:'small muted', style:'margin:0 0 0 2rem'}, ic + ' ' + wt + (who === 'lawyer' ? ' (have one do or check this)' : '') + '. ' + why,
        href ? [' ', h('a',{href, target:/^https:/.test(href) ? '_blank' : null, rel:'noopener'}, 'Open')] : null),
      x.done[id] ? h('p',{class:'small', style:'margin:0 0 0 2rem'}, '✓ Done ' + x.done[id]) : null,
      h('div',{style:'margin-left:2rem'}, note));
  }

  function view(v){
    v.append(head('Settings · owner', 'When an owner or partner leaves', 'Who owns the store lives on a dozen papers and logins. Set it up right at the start, and take a leaving owner, partner or spouse off every one.'));
    if (!isOwner()){ v.append(A.needLevel ? A.needLevel('owner', 'When an owner leaves') : h('p',{class:'msg'}, 'This screen is for the owner.')); return; }
    const body = h('div',{class:'grid'}); v.append(body);
    const redraw = () => body.replaceChildren(...draw());
    const draw = () => {
      const x = X(), pick = x.path || '';
      const out = [h('p',null, 'Pick what\'s happening:'),
        h('div',{class:'row', style:'flex-wrap:wrap'}, Object.entries(PATHS).map(([k, p]) =>
          h('button',{type:'button', class:'btn' + (k === pick ? '' : ' quiet'), 'aria-pressed':String(k === pick),
            onclick:() => { x.path = k; A.save(true); redraw(); }}, p.ic + ' ' + p.t)))];
      if (pick && PATHS[pick]){
        const p = PATHS[pick], all = p.steps.concat(pick === 'start' ? [] : SWEEP), left = all.filter(s => !x.done[s[0]]).length;
        out.push(h('h2',null, p.ic + ' ' + p.t), h('p',null, p.lead),
          h('p',{class:'small'}, left ? left + ' of ' + all.length + ' steps left' : '🎉 All done. Keep the papers in Business papers.'));
        p.steps.forEach(s => out.push(stepRow(redraw, ...s)));
        if (pick !== 'start'){ out.push(h('h3',null,'Take their name off everything'),
          h('p',{class:'small muted'}, 'In Keys and access, use "Someone\'s leaving" for the person: it builds the login checklist from your list.'));
          SWEEP.forEach(s => out.push(stepRow(redraw, ...s))); }
      }
      out.push(h('h3',null,'Bring to the lawyer'),
        h('ul',{class:'small'}, ['The judgment, buyout or purchase agreement', 'Articles of organization and the IRS EIN letter', 'The operating agreement, if you have one', 'Deeds, leases and loan papers for the building', 'A list of accounts in each name (Keys and access)', 'Your questions: what still needs the other person\'s signature, a filing or a court order?']
          .map(t => h('li',null, t))),
        h('p',{class:'small muted'}, 'A plan, not legal advice. Laws differ by state; the steps marked ⚖️ need a lawyer licensed where you are.'));
      return out;
    };
    redraw();
  }

  A.register({id:'ownerexit', name:'When an owner leaves', what:'Set ownership up right at the start, and a step-by-step list for when a partner, spouse or owner leaves: deed, bank, state and IRS filings, vendor accounts and logins.', tiers:['owner'],
    views:{ownerexit:{t:'When an owner leaves', ic:'🧾', render:view, min:'owner', area:'settings', group:'This store'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('ownerexit')) t.modules.push('ownerexit'); });

  window.SSOwnerExit = {PATHS, SWEEP};
})();
