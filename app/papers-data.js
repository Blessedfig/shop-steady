// Business papers kit: the papers vendor applications ask for, why they ask, where to get each one, and how to keep it.
// Used by papers.js (#/papers, the kit) and guides.js (each vendor guide's "Papers this vendor needs", with ticks).
// Paper fields: id (same id as its how-to guide where there is one), ic, name, short (chip label), group,
//   why       : why vendors ask for it, in plain words (the vendor's side)
//   mine      : why keeping it ready is good for you (the owner's side)
//   get       : where to get it, step by step in one or two sentences
//   guide     : how-to guide id with the full steps (guides-data.js), when there is one
//   biz       : the Business details box that holds its number, when it has one
//   kind      : 'file' (PDF or picture) | 'photo' (take pictures) | 'sign' (draw your signature here)
//   per       : 'vendor' when you keep one per vendor (the S-211 names the vendor), or a number of files to keep
//   expires   : true when it runs out (ask for the date)
//   credit    : true when only credit (terms) applications ask for it; prepaying skips it
//   types     : business types it applies to (all when missing)
//   keep      : what to leave out or black out before uploading
//   links     : [[text, url]] official pages
// Nothing here holds a store's real numbers. Those are typed by the owner into Business details, and files go to the
// private business-papers bucket (supabase/papers.sql).
(function () {
  const GROUPS = [
    ['basic', 'Almost every vendor asks'],
    ['proof', 'Proof you are a real store'],
    ['some', 'Some vendors ask'],
    ['credit', 'Only if you ask for credit (terms)'],
  ];
  const PAPERS = [
    {
      id: 'ein',
      ic: '🏛️',
      group: 'basic',
      name: 'EIN letter from the IRS (CP 575 or 147C)',
      short: 'EIN letter',
      guide: 'ein',
      biz: 'ein',
      kind: 'file',
      why: 'Vendors put your federal tax ID on their customer record and credit checks, and the name on the letter shows them the exact legal name the IRS knows you by. A mismatch is the most common reason an application stalls.',
      mine: 'You stop digging through drawers every time a form asks for your "FEIN". One upload, and every application, bank and accountant gets the same right number.',
      get: 'The IRS mailed (or showed online) a CP 575 notice when you got your EIN. Lost it? Call the IRS Business line at 800-829-4933 and ask for Letter 147C ("EIN Previously Assigned"); they can fax or mail it to you.',
      links: [['IRS: understanding your CP 575', 'https://www.irs.gov/individuals/understanding-your-cp575-notice']],
    },
    {
      id: 'permit',
      ic: '🧾',
      group: 'basic',
      name: "Seller's permit (state sales tax registration)",
      short: "Seller's permit",
      guide: 'permit',
      biz: 'seller_permit',
      kind: 'file',
      expires: true,
      why: 'It proves the state lets you sell and collect sales tax. Its number goes on every resale certificate, and marketplaces like Faire check it before they stop charging you tax.',
      mine: 'With the number and a copy on file you can fill any "resale tax ID" box in seconds, and the app reminds you before it runs out (Wisconsin renews every two years for $10; other states differ: check yours).',
      get: 'Wisconsin mails the permit after you register online (BTR). Lost it? Print the certificate from My Tax Account > View Mail, or call the Department of Revenue at (608) 266-2776.',
      links: [['Wisconsin Business Tax Registration', 'https://tap.revenue.wi.gov/BTR/']],
    },
    {
      id: 's211',
      ic: '📝',
      group: 'basic',
      name: 'Signed resale certificate (Wisconsin S-211), one per vendor',
      short: 'Resale cert (S-211)',
      guide: 's211',
      kind: 'file',
      per: 'vendor',
      why: "Without it the vendor has to charge you sales tax on everything you buy to resell. The vendor keeps your signed certificate to show the state why they didn't charge tax, so most won't open an account or ship until they have it.",
      mine: 'No sales tax on stock means more of each sale stays yours. Keep one signed copy per vendor so you can resend it when they ask again (they do).',
      get: 'Fill in the S-211E on the Department of Revenue site (free), naming the vendor as the seller, tick Continuous, sign, and save the PDF. Wisconsin only: other states have their own form or the SST form.',
      links: [
        ['Wisconsin S-211E (fill in online)', 'https://revenue.wi.gov/Pages/SalesAndUse/ExemptionCertificate.aspx'],
      ],
    },
    {
      id: 'signature',
      ic: '✍️',
      group: 'basic',
      name: 'Your signature',
      short: 'Signature',
      kind: 'sign',
      why: "Paper and Word applications (S&S, Bookazine, Macmillan, and Scholastic if you ask for credit) need the owner's signature before the vendor will process them. A form with no signature comes back to you, and the clock starts over.",
      mine: 'Sign once on this screen and you can drop it onto PDF and Word forms without printing. Note: Macmillan (MPS) takes only a real ink signature, so print, sign by hand and scan for them.',
      get: 'Draw it below with your finger or mouse, or upload a photo of your signature on white paper.',
      keep: 'Only the owner can see it. Use it only on forms you have read and mean to sign.',
    },
    {
      id: 'storefront',
      ic: '📸',
      group: 'proof',
      name: 'Storefront photos (sign, door with hours, full shelves)',
      short: 'Storefront photos',
      guide: 'storefront',
      kind: 'photo',
      per: 3,
      why: 'Wholesale-only vendors (comics distributors like Lunar, Faire, some publishers) sell only to real shops, not to resellers working from home. A photo of your sign and stocked shelves is the quickest proof.',
      mine: 'Three good photos answer the "are you a real store?" question for every vendor, and they double as pictures for your website and social posts.',
      get: "In daylight: the outside with your sign, the front door with your hours, and the inside with full shelves. Take them from this screen with your phone's camera.",
    },
    {
      id: 'lease',
      ic: '🏠',
      group: 'proof',
      name: 'Lease (first page and signature page) or deed',
      short: 'Lease page',
      kind: 'file',
      why: "It shows you really occupy the address on your application, and that it's a business address (some vendors won't ship to a home). Some vendors take it in place of a storefront photo.",
      mine: 'One scan answers proof-of-address for vendors, insurance and loans, and the app can remind you before the lease ends.',
      get: 'Scan the first page (names and address) and the signature page of your lease. Own the building? The deed or a property tax bill works.',
      keep: 'You may black out the rent amount. Vendors only need names, address and dates.',
      expires: true,
    },
    {
      id: 'articles',
      ic: '📜',
      group: 'proof',
      name: 'Articles of organization (LLC) or business registration',
      short: 'Articles (LLC)',
      kind: 'file',
      why: 'Credit departments and banks use it to confirm your business legally exists and to match its exact legal name and owners. Some publishers ask for it with the application.',
      mine: 'Having the filed copy settles "what is our exact legal name?" for good, and it is the first thing a bank or a buyer of the business asks for.',
      get: "In Wisconsin, the Department of Financial Institutions (DFI) keeps it. Look up your LLC on DFI's corporate records search, then order a copy online (a small fee), or find the copy DFI emailed when you filed.",
      links: [
        ['Wisconsin DFI corporate records search', 'https://apps.dfi.wi.gov/apps/corpsearch'],
        ['Order copies and certificates (DFI)', 'https://apps.dfi.wi.gov/apps/oos'],
      ],
    },
    {
      id: 'w9',
      ic: '📄',
      group: 'some',
      name: 'W-9 (filled in and signed)',
      short: 'W-9',
      kind: 'file',
      why: 'Anyone who might pay your business (co-op money, consignment, event fees, rebates, refunds by check) asks for a W-9 so their records have your legal name and tax ID for 1099s.',
      mine: 'Fill it in once with your EIN (not your Social Security number), sign it, and send the same PDF every time. Redo it only if your name, address or tax setup changes.',
      get: 'Download the current W-9 from the IRS, type your legal name, business type and EIN, sign and date it.',
      keep: 'Use the EIN, never your Social Security number.',
      links: [['IRS Form W-9 (PDF)', 'https://www.irs.gov/pub/irs-pdf/fw9.pdf']],
    },
    {
      id: 'coi',
      ic: '🛡️',
      group: 'some',
      name: 'Insurance certificate (COI, ACORD 25)',
      short: 'Insurance cert',
      kind: 'file',
      expires: true,
      why: 'Landlords, event venues, schools, markets and some vendors ask for proof of general liability insurance before you set up, sell on their site or carry their goods on consignment. Book publishers rarely ask.',
      mine: 'Your agent makes one free, usually the same day. Keeping the latest one here means you can say yes to an event on the spot.',
      get: 'Ask your insurance agent for a "certificate of insurance" (ACORD 25). If someone wants to be named on it, give the agent their exact name and address.',
    },
    {
      id: 'san',
      ic: '🏷️',
      group: 'some',
      name: 'SAN letter or PRH RHID email',
      short: 'SAN',
      guide: 'san',
      biz: 'san',
      kind: 'file',
      types: ['bookstore'],
      why: 'Publishers and Pubnet use your Standard Address Number to know which store and address an order is for. Some applications ask; many say it is optional.',
      mine: 'With it on file you can type the same number everywhere, and electronic ordering (Pubnet, EDI) works without mix-ups.',
      get: 'Bowker issues SANs (about $150). Penguin Random House gives its own RHID free when your account opens; save that welcome email.',
    },
    {
      id: 'refs',
      ic: '🤝',
      group: 'credit',
      name: 'Reference sheet (trade and bank references)',
      short: 'References',
      guide: 'refs',
      kind: 'file',
      credit: true,
      why: 'Paying later (terms) is a loan from the vendor. They call your references to see if you pay other vendors on time.',
      mine: "One sheet you reuse for every credit application. While you prepay, you don't need it.",
      get: 'List 3 vendors who give you terms (name, credit contact, your account number with them) and your bank (name and branch phone). Ask each reference first.',
      keep: "Write the bank's name and phone only. Bank account numbers stay on paper, not in the app.",
    },
    {
      id: 'financials',
      ic: '📊',
      group: 'credit',
      name: "Yearly sales summary (or last tax return's first page)",
      short: 'Sales summary',
      kind: 'file',
      credit: true,
      why: "Credit applications ask for yearly sales or financial statements to decide how much credit to give (Scholastic above $5,000, Bookazine's credit section).",
      mine: 'A one-page sales summary from Shopify keeps your full tax return private while still answering the question.',
      get: 'Shopify admin > Analytics > Reports > Sales over time, set to last year, export or print to PDF.',
    },
  ];
  const byId = {};
  PAPERS.forEach(p => {
    byId[p.id] = p;
  });
  window.SSPapers = { groups: GROUPS, papers: PAPERS, byId };
})();
