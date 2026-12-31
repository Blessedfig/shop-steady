// "Learn this" for the newest setup screens (Dec 8 2026, Christian: "More images and tutorials?"). Three short lessons
// for screens that had none, plus existing lessons placed on screens where the job happens, plus "?" lines for screens
// that had no help line. Same lesson fields and pattern as shift-data.js and social-learn-data.js.
//   govorder        Start or register a business (#/govpath): the order of the paperwork, free official forms, look-alike bills
//   shopifyconnect  Shopify (#/shopify): one login per person, never the owner's password, two-step on
//   scanner         Scanners and cameras (#/scanner): pair it, test it in a text box, then scan
// Official pages only (IRS, Wisconsin DFI, Shopify Help Center); CHECKED below, re-checked monthly with the guides.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-08';

  const IRS_EIN = 'https://www.irs.gov/businesses/small-businesses-self-employed/apply-for-an-employer-identification-number-ein-online';
  const DFI_SUS = 'https://dfi.wi.gov/Pages/BusinessServices/BusinessEntities/SuspiciousNotices.aspx';
  const SH_SEC = 'https://help.shopify.com/manual/your-account/account-security';
  const SH_STAFF = 'https://help.shopify.com/manual/your-account/staff-accounts/staff-permissions';
  const SH_HID = 'https://help.shopify.com/en/manual/sell-in-person/hardware/barcode-scanners/hid-scanners';

  const L = {
  govorder: {ch:'setup', ic:'🏛️', t:'Government paperwork in the right order (and never pay for a free form)', min:3, who:'owner',
    now:'Opening a business means forms from the state, the IRS, the state tax office and your city or county. Done in order, each form already has what it asks for. Done out of order, you wait on numbers you don\'t have yet.',
    tip:'File only on the government\'s own website. The IRS number (EIN) is free. A letter that looks like a bill for a "certificate of status" is not from the state.',
    short:['The order is the same almost everywhere: the state first (your LLC or other business), then the IRS number, then state taxes (a seller\'s permit if you sell things), then city and county licenses and zoning. Each step asks for the number the step before gave you.',
      'Look-alike companies watch new business filings and mail official-looking letters offering the same forms for many times the real fee. The IRS says plainly that an EIN never costs anything, and Wisconsin\'s business office warns about mailed "certificate of status" offers that look like invoices.'],
    steps:['Pick your business structure first (see the lesson on LLCs and S-corps).',
      'Register the business with the state on its own site (in Wisconsin: the Department of Financial Institutions).',
      'Get your EIN on irs.gov. It is free and takes minutes, online on weekdays from 6 in the morning to 1 at night, Eastern time.',
      'Register for state taxes and your seller\'s permit with the state revenue office.',
      'Ask the city and county what licenses, inspections and zoning sign-offs your kind of business needs.',
      'Put every renewal and annual report date on the store calendar the day you file.',
      'Before paying any letter, look up the sender. If it is not the agency\'s own site or address, call the agency first.'],
    numbers:[['What an EIN costs at irs.gov','$0'],['Wisconsin LLC filing online (DFI)','$130'],['Wisconsin LLC annual report (DFI)','$25']],
    roles:{staff:'Give any government-looking letter to the owner; don\'t pay it or call the number on it.', manager:'Keep the renewal dates on the calendar and the papers in Business records.', owner:'File on official sites only, in order, and keep each confirmation in Business records.'},
    deep:[{t:'Why the order matters', p:['The IRS form asks for your legal business name and structure, which the state filing sets. The state tax registration asks for your EIN. Local licenses often ask for your seller\'s permit number. Filing out of order means starting a form you can\'t finish.']},
      {t:'Look-alike bills', p:['Private companies send letters that look like state invoices, offering a "certificate of status" or a filing service at prices well above the real fee. In Wisconsin a properly formed business does not have to buy a certificate of status to stay valid. If a letter is unclear, call the agency on the number from its own website, not the number on the letter.']}],
    ev:[['The IRS gives EINs online for free, and warns: "Beware of websites that charge for an EIN. You never have to pay a fee for an EIN."', 'IRS, Apply for an EIN online', IRS_EIN, 'official'],
      ['Wisconsin DFI warns of mailed solicitations designed to look like invoices; a business properly formed or registered does not have to buy a certificate of status to remain valid.', 'Wisconsin DFI, Suspicious Notices and Solicitations', DFI_SUS, 'official']],
    links:[['Start or register a business','#/govpath'],['Business details','#/bizinfo'],['Business papers','#/papers']], sources:[IRS_EIN, DFI_SUS],
    unsure:['Fees and office names here are Wisconsin\'s, checked ' + CHECKED + '. Other states use different offices and fees; the Start or register screen lists the ones for your state and type of business.']},

  shopifyconnect: {ch:'setup', ic:'🛒', t:'Shopify: one login per person, never the owner\'s password', min:2, who:'owner',
    now:'Shopify holds your sales, stock and customers. Its own security page says the owner should never share their login, even with staff: each person gets their own staff account with only the permissions they need.',
    tip:'Give each person their own Shopify staff account or POS PIN, turn on two-step sign-in for the owner, and remove a person\'s access the day they leave.',
    short:['A shared owner password means anyone who ever knew it can change prices, refund orders or see customers, and you can\'t tell who did what. Separate staff accounts fix both: each person sees only what their job needs, and the log shows who changed what.',
      'Two-step sign-in (a code or passkey on your phone) stops someone who guessed or stole the password. Shopify requires it for Shopify Payments.'],
    steps:['Owner: turn on two-step sign-in or a passkey in your Shopify account settings.',
      'Add each person as their own staff member in Shopify (POS-only staff sign in with a PIN, no email needed).',
      'Give each person only the permissions their job needs.',
      'Connect Shopify to this app from this screen as the owner. Nobody types the Shopify password into this app.',
      'When someone leaves, remove their Shopify access that day, and update Keys and access.'],
    numbers:[['Logins shared between people','0'],['Staff accounts','One per person'],['Owner sign-in','Password plus a code or passkey']],
    roles:{staff:'Use your own PIN or login; never someone else\'s.', manager:'Ask the owner for an account with the permissions you need instead of borrowing one.', owner:'Two-step on, one account per person, remove access the day someone leaves.'},
    deep:[{t:'What Shopify says', p:['Shopify\'s account security page: the store owner shouldn\'t share their login credentials with anyone, including staff, and each user should have a unique staff account with specific permissions. Two-step sign-in and passkeys add a second lock.']}],
    ev:[['Shopify: "the store owner shouldn\'t share their login credentials with anyone, including their staff"; "each user accessing the store should have a unique staff account with specific permissions"; two-step authentication is required to use Shopify Payments.', 'Shopify Help Center, Account security', SH_SEC, 'official'],
      ['Shopify lets the owner set each staff member\'s permissions, so each person sees only what their job needs.', 'Shopify Help Center, Setting staff account permissions', SH_STAFF, 'official']],
    links:[['Shopify','#/shopify'],['Keys and access','#/access'],['Team logins','#/logins']], sources:[SH_SEC, SH_STAFF],
    unsure:['Shopify renames its settings menus now and then; if a step looks different, the guide is re-checked monthly. Checked ' + CHECKED + '.']},

  scanner: {ch:'shift', ic:'🔫', t:'A barcode scanner in two minutes: pair it, test it, scan', min:2, who:'staff',
    now:'Most barcode scanners act like a keyboard: they "type" the number wherever the cursor is. So setup is just pairing it like a keyboard and testing it in a text box.',
    tip:'Pair it in the tablet\'s Bluetooth settings, scan any book into a text box to check the number appears, then scan in the app.',
    short:['A scanner in keyboard mode (called HID) needs no driver or app: it types the barcode number and presses Enter. That\'s why it works in this app, in Shopify POS and in any text box.',
      'Two things trip people up: the on-screen keyboard hides while a scanner is connected (it counts as a keyboard), and a scanner paired to one tablet won\'t type on another until you pair it there.'],
    steps:['Charge the scanner and turn it on.',
      'Open the tablet\'s Bluetooth settings and pick the scanner (or plug it in with USB).',
      'Open any text box (the search box here works) and scan a book. The number should appear.',
      'If nothing appears, check the scanner is paired to this tablet, not another one.',
      'If the on-screen keyboard vanished, that\'s the scanner counting as a keyboard: turn the scanner off to type by hand.',
      'Now scan on any screen with the 🔫 or 📷 button.'],
    numbers:[['Apps or drivers to install','0'],['Barcodes per scan','1'],['Time to set up','About 2 minutes']],
    roles:{staff:'Pair, test in a text box, scan.', manager:'Label each scanner with the tablet it\'s paired to.', owner:'Keep a spare charged; a scanner costs less than an hour of hand-typing.'},
    deep:[{t:'What "HID" means', p:['HID scanners emulate a keyboard: the scanner types the barcode into whatever has the cursor, so no special software is needed. They read one barcode at a time, which is fine for a counter or a shelf count.']}],
    ev:[['Shopify: HID scanners "emulate a keyboard"; pair them in the device\'s system settings, test by scanning into a text field, and the on-screen keyboard is hidden while one is connected; they scan one barcode at a time.', 'Shopify Help Center, HID barcode scanners', SH_HID, 'official']],
    links:[['Scanners and cameras','#/scanner']], sources:[SH_HID],
    unsure:['Scanner brands differ a little; a few ship in a different mode and need one setup barcode from their own manual. Checked ' + CHECKED + '.']}
  };
  const S = {official:'official guidance'};
  const VOICE = {govorder:['roscoe','I\'ve seen the letters. Gold seal, scary font, $85 for a form the state gives you free. Go to the real site. Every time.'],
    shopifyconnect:['margot','One person, one login. Then the record tells you who did what, and nobody has to guess.'],
    scanner:['june','It\'s a keyboard that only knows numbers. Pair it, test it in a text box, done.']};
  Object.keys(L).forEach(k => { const l = L[k]; l.id = k; l.checked = CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    l.deep.push({t:'The sources behind it', list:l.ev.map(([f, who, , st]) => f+' ('+who+'; '+(S[st] || st)+')')});
    B.lessons[k] = l; });

  // Simple steps + quick summary (learnkit.js; merged into SSLearnData by learn-data.js through SSShiftLearn).
  window.SSShiftLearn = window.SSShiftLearn || {};
  Object.assign(window.SSShiftLearn, {
    'lesson:govorder': {exec:['State first, then the IRS number, then state taxes, then city and county.','File only on the agency\'s own site.','The EIN is free at irs.gov.','Letters selling a "certificate of status" are not from the state.','Put every renewal date on the calendar.'],
      simple:[{t:'Open Start or register a business.'},{t:'Do the first step on the list.'},{t:'Use only the link on that step.'},{t:'Save the paper or number you get in Business records.'},{t:'Then do the next step.'},{t:'If a letter asks for money, show it to the owner first.'}]},
    'lesson:shopifyconnect': {exec:['Never share the owner\'s Shopify login.','One staff account or POS PIN per person.','Only the permissions each job needs.','Two-step sign-in on for the owner.','Remove access the day someone leaves.'],
      simple:[{t:'Use your own Shopify login or PIN.'},{t:'Never use someone else\'s.'},{t:'If you need more access, ask the owner.'},{t:'Owner: turn on two-step sign-in.'},{t:'Owner: when someone leaves, remove them that day.'}]},
    'lesson:scanner': {exec:['Scanners act like a keyboard.','Pair it in the tablet\'s Bluetooth settings.','Test it in any text box.','The on-screen keyboard hides while it\'s on.','Scan on any screen with the scan button.'],
      simple:[{t:'Turn the scanner on.'},{t:'Open Bluetooth settings on the tablet.'},{t:'Tap the scanner\'s name.'},{t:'Tap a text box. Scan a book.'},{t:'See the number? It works.'},{t:'No number? Ask a manager.'}]}
  });

  // Cold opens (sitcom.js). Script card until each still is drawn and checked; storyboards in _art/sets/storyboards.json.
  // Purpose rule: each gag is the lesson's mistake, and the takeaway is the fix.
  const SC = window.SSSitcomData;
  // All three cold opens drawn and checked (Dec 8): nothing pending here.
  if (SC) Object.assign(SC.SCENES, {
    'lesson:govorder': {ep:'Official Business', trope:'The con artist at the door', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-govorder-1',
        say:[['walt','The state wants $85 for a "certificate of status"!', 30], ['roscoe','That\'s not the state. I know that font. I almost paid one.', 70], ['walt','...Almost?', 30]],
        numbers:{head:'The look-alike letter vs the real thing.', rows:[['bad','A mailed "certificate of status" offer (typical price in these letters)',85],['good','What a properly formed Wisconsin business must buy to stay valid',0],['good','An EIN at irs.gov',0]],
          note:'The $85 is an example of what these letters ask; prices vary. Wisconsin DFI: a business properly formed does not have to buy a certificate of status. IRS: an EIN never costs a fee.',
          src:[['Wisconsin DFI, Suspicious Notices', DFI_SUS],['IRS, Apply for an EIN online', IRS_EIN]]},
        learn:'Roscoe\'s rule: pay government fees only on the agency\'s own site. If a letter looks official, call the agency on the number from its website.', step:7}]},
    'lesson:shopifyconnect': {ep:'The Password Is Walt', trope:'The secret everybody knows', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-shopifyconnect-1',
        say:[['sam','The Shopify password is on the sticky note under the register!', 30], ['margot','Then everyone who ever worked here is the owner.', 70], ['sam','Even the guy from 2019?', 30]],
        numbers:{head:'A shared password stays shared: everyone who ever saw it can still sign in.', unit:'people', rows:[['bad','Who can still sign in as the owner, password shared since 2019',9],['good','Who can sign in, one account each, removed when they left',2]],
          note:'Example: a store that has had 9 people over the years, 2 working now. Shopify: the owner shouldn\'t share their login with anyone, including staff; each user gets a unique staff account with specific permissions.',
          src:[['Shopify Help Center, Account security', SH_SEC]]},
        learn:'Veronica\'s rule: one login per person, two-step on for the owner, and remove access the day someone leaves.', step:2}]},
    'lesson:scanner': {ep:'Beep', trope:'The new gadget', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-scanner-1',
        say:[['walt','It beeps but nothing happens. It\'s broken.', 30], ['june','It\'s typing into the tablet in the back room.', 70], ['walt','So the back room bought forty books.', 30]],
        numbers:{head:'Forty books checked in: about 13 minutes typing, 2 minutes scanning.', unit:'min', rows:[['bad','Typing 40 ISBNs by hand (about 20 seconds each)',13],['good','Scanning them (about 3 seconds each)',2]],
          note:'Example timings for a 13-digit ISBN typed and checked by hand vs one scan; your own times will differ. Typing also adds typos; a scan reads the number exactly.'},
        learn:'June\'s rule: a scanner types wherever it\'s paired. Pair it to this tablet, test it in a text box, then scan.', step:3}]}
  });

  // Where each lesson shows ("Learn this" strip on the screen where the job happens). Existing lessons go on screens
  // that had none, where they are the job's own how-to.
  Object.assign(B.learnAt, {
    govpath:['govorder','licenses','structure'],
    shopify:['shopifyconnect'],
    scanner:['scanner'],
    ripple:['hiremath','writeoffs','ownerhealth'],
    setup:['structure','licenses'],
    start:['structure','licenses'],
    facts:['records'],
    handover:['access','records'],
    independence:['handoff','checklist'],
    testbuys:['trends','keepmin'],
    trial:['pivot'],
    golive:['shopifyconnect','disaster'], easysetup:['shopifyconnect'], bringin:['shopifyconnect'],
    storeway:['greet','teamvoice'],
    glance:['allin','bills'],
    changes:['access']
  });
  if (B.tipAt) ['govpath','shopify','scanner','ripple','golive','storeway','glance'].forEach(k => delete B.tipAt[k]);

  // "?" lines for screens that had none (ramp.js loads late, so register after the page is built; see backroom-data.js).
  const HELP = {
    govpath:'Pick your kind of business and answer a few chips. The steps come in the order you need them, each with the official site to file on. Nothing is sent from here.',
    golive:'What is already done is ticked. Only the few clicks nobody else can make are left, and each says where to click.',
    post:'Your own photo, two lines in your words, one next step. The checker warns about links and "share to win" but never blocks you.',
    purchases:'Every expense this year and how it counts for taxes: now, through cost of goods sold, over several years, or not at all. Change one if it looks wrong.',
    payrollpaid:'Every pay run this year, what it cost, and each person\'s wages so far.',
    opp:'One grant, loan or credit: how well it fits your store, the amount, and where to apply.',
    shipment:'One delivery: add the invoice or packing slip, count what came, and note anything missing or damaged.',
    hrfile:'One person\'s file. Medical papers never go in the app; the file says where they belong.',
    hirecand:'One page per candidate: who sent them, interview scores, references, the check, the trial and your decision.',
    decision:'One decision: move the sliders to see every hidden effect (taxes, cash, risk), then write down what you chose.'
  };
  const addHelp = () => { const A = window.SSApp; if (A && A.addScreenTips) A.addScreenTips(HELP); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addHelp); else setTimeout(addHelp, 0);
  window.SSSetupLearn = {lessons:Object.keys(L), help:HELP, checked:CHECKED};
})();
