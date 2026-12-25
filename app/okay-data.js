// Waiting for your OK: the "Learn this" lesson, the simple steps and the owner's one-time setup guide for the
// #/okay screen (okay.js). Christian, Dec 20 2026 ("ok", after the AI council's plan for Claude built into the app).
// Plain data. Prices checked on platform.claude.com on CHECKED (re-check with the other connection guides monthly).
(function(){
  const CHECKED = '2026-12-20';
  const B = window.SSBasicsData; if (!B) return;
  B.lessons.okay = {id:'okay', checked:CHECKED, ch:'setup', ic:'✅', t:'Let Claude do the legwork, you say OK', min:3, who:'lead',
    now:'Every night Claude checks for boxes that have likely arrived, titles to reorder, receipt emails and supplier emails that need an answer, and drafts each one. Once a week it picks one thing worth telling people about. In the morning you tap OK, change a number, or say No.',
    tip:'Read the "Why" line before OK. If Claude got a number wrong, change it and tap OK: that shows up in the log as a fix, so the owner sees where it was off.',
    short:['The looking-up and the typing are what eat an owner\'s evenings: which books sold out, which box should be here by now, which receipt still needs entering, which supplier is still waiting on an answer. Claude does that part overnight, from the store\'s own records and email.',
      'It only drafts. Nothing reaches an order, Expenses or Shopify until a person taps OK, every step is logged, and an OK can be undone for 7 days (an email you sent can\'t be). It never sends, orders, pays, refunds or changes tax settings.'],
    steps:['Open Waiting for your OK in the morning (it\'s first under Today, Start here).',
      'For each draft, read the Why line and the numbers.',
      'Change any count or amount that\'s off, then tap OK. Or tap No to drop it for good. Not sure? Leave it; it waits.',
      'A reorder OK puts the lines on that vendor\'s draft order. You still send the order yourself.',
      'An email answer: read what they wrote, change the words, tap Open in my email, attach what it lists, and press Send there.',
      'Tell people about it: change the words, tap OK, add a photo. Before you pay for an ad, read how many extra sales it needs.',
      'Changed your mind about an OK? Show the last 7 days and tap Undo. A No, or an email you sent, can\'t be undone.'],
    numbers:[['What Claude changes by itself', 'Nothing: it drafts, a person taps OK'], ['Arrivals, reorder drafts, ad ideas and the usual email answers', 'Free (plain checks, no AI)'], ['A $20 ad for a book that leaves $9 a sale', '3 extra sales to pay for itself'],
      ['Reading one receipt email', 'About a tenth of a cent (Claude Haiku)'], ['Monthly AI included in the plan', '$15 (the owner can set lower); at the limit each helper switches to by hand until the 1st']],
    roles:{lead:'Check in the boxes Claude says have likely arrived, and tell the special-order customers.', manager:'OK the reorder drafts and the expenses from receipt emails; fix the numbers that are off.',
      owner:'Set the monthly AI limit (up to what the plan includes) and which nightly jobs run, send the surest Shopify fixes, and glance at the log now and then.'},
    deep:[
      {t:'Why it drafts instead of doing', p:['Claude reads vendor emails and receipts that other people wrote. A sentence in one of them could try to steer it. So it only fills fixed fields (a count, an amount, a category), every field is checked again by plain code, and a person taps OK before anything lands. The email is treated as data, never as instructions.']},
      {t:'Why some of it is free', p:['Boxes that have likely arrived and what to reorder are simple rules on the store\'s own records (shipped 3+ days ago and not checked in; sold in 30 days, down to 1, not on order). No AI is needed, so they cost nothing. The usual supplier questions (your resale certificate, your address, a damage photo) are answered by plain rules too. Claude is used only where reading is the hard part: receipts, and emails that ask something unusual.']},
      {t:'When an email asks for money details', p:['A common scam copies a real supplier and says their bank details changed, or asks you to sign in or buy gift cards. The app writes no answer to those. It tells you to call the supplier on a number you already have, never one from the email.']},
      {t:'What the limit does', p:['Your plan pays for Claude; you never need a key or get a Claude bill. Every time any AI helper in the app runs, the app writes down what it cost. Before the next one it checks what is left of this month\'s amount; at the limit each helper switches to its by-hand way and starts again on the 1st.']}],
    ev:[['OWASP\'s guidance for AI agents: give an agent the minimum tools and permissions, and "require a human to approve high-impact actions before they are taken."', 'OWASP Top 10 for LLM Applications 2025, LLM06', 'https://genai.owasp.org/llmrisk/llm062025-excessive-agency/', 'official'],
      ['Indirect prompt injection happens "when an LLM accepts input from external sources, such as websites or files"; mark untrusted content and keep a human in the loop for privileged operations.', 'OWASP Top 10 for LLM Applications 2025, LLM01', 'https://genai.owasp.org/llmrisk/llm01-prompt-injection/', 'official']],
    // (Also asked: the AI council, Dec 20 2026, all 8 AIs said draft-then-approve with a log and a cost cap. Not a graded
    // source, so it stays out of the evidence list.)
    links:[['Waiting for your OK','#/okay'],['Product fixer','#/productfix'],['Connect your AI','#/connectai']],
    sources:['https://genai.owasp.org/llmrisk/llm062025-excessive-agency/','https://genai.owasp.org/llmrisk/llm01-prompt-injection/','https://platform.claude.com/docs/en/about-claude/pricing'],
    unsure:['The council is eight AIs agreeing, not a study of stores. Prices are Anthropic\'s list prices on the date above; the app counts each call\'s real cost, so the screen shows what it actually spent.']};
  const L = B.lessons.okay, ST = {official:'Official guidance', strong:'Strong evidence', some:'Some evidence', thin:'Thin evidence'};
  L.mentor = {lead:'margot', say:'Let it fetch the file. You sign the check.', add:null};
  L.deep.push({t:'The research behind it', list:L.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + (ST[st] || st).toLowerCase() + ')')});
  B.learnAt = Object.assign(B.learnAt || {}, {okay:['okay']});
  window.SSBackroomLearn = Object.assign(window.SSBackroomLearn || {}, {'lesson:okay': {
    exec:['Claude drafts overnight: boxes that have likely arrived, reorder lists, expenses from receipt emails.','Nothing happens until a person taps OK; change a number first if it\'s off.','Every step is logged and an OK can be undone for 7 days.','The plan includes a monthly amount of AI (the owner can set it lower); arrivals and reorders are free.'],
    simple:[{t:'Open Waiting for your OK.'},{t:'Read the Why line.'},{t:'Fix a number if it\'s wrong.'},{t:'Tap OK or No.'},{t:'Not sure? Leave it. A No is final.'},{t:'OK by mistake? Tap Undo within 7 days.'}]}});

  // the owner's one-time setup, with the other connection guides
  // Cold open. Reuses the drawn, QA-checked still sitcom-guide-helper (Sam ready to run, June at the screen), as
  // Connect your AI does: same two characters in the same places, so the balloons sit where the picture puts them.
  // It teaches the one rule of this screen: Claude drafts, a person checks the number and taps OK.
  const SC = window.SSSitcomData;
  if (SC) SC.SCENES['lesson:okay'] = {ep:'Overnight', trope:'The eager assistant', scenes:[
    {at:'now', title:'Cold open', art:'sitcom-guide-helper',
      say:[['sam', 'Claude made a reorder list overnight! I\'ll send it!', 30], ['june', 'It\'s a draft. Check the counts, then tap OK.', 70], ['sam', 'Six of a book we sold twice? Fixing it.', 30]],
      numbers:{head:'One look before OK: $16 of books instead of $48.',
        rows:[['bad','Six copies, sent as drafted',48],['good','Two copies, after a person fixed the count',16]],
        note:'Example: a paperback that costs the store $8 and sold 2 last month. Fix the number on the card, then OK.'},
      learn:'Claude does the legwork; nothing reaches an order, an expense or Shopify until a person taps OK.', step:5}]};
  if (SC) SC.SCENES['guide:oklist'] = {ep:'Waiting for your OK', trope:'The eager assistant', scenes:[
    {at:'now', title:'Two minutes', art:'sitcom-guide-helper',
      say:[['sam', 'Who checks Claude\'s drafts?', 30], ['june', 'Whoever opens. Two minutes with coffee.', 70]],
      learn:'Owner: run the setup once; then a lead or up opens the list each morning and taps OK or No.'}]};

  const G = window.SSGuideData;
  if (G && G.guides) G.guides.oklist = {group:'connect', ic:'✅', name:'Waiting for your OK (Claude\'s nightly drafts)',
    what:'Turns on the nightly drafts: boxes that have likely arrived and reorder drafts (free), expenses read from receipt emails, answers to supplier emails, and one thing a week to tell people about.',
    steps:['In the SQL editor, run supabase/go-live-everything.sql again (it adds the OK list, the log and the cap; running it again is safe). GitHub does this by itself on a merge once its secrets are set.',
      'Deploy the claude-nightly function: Actions > Go live > Run workflow (it goes up with "Verify JWT" off; it checks the timer\'s key or the owner\'s sign-in itself).',
      {t:'Check the Anthropic key is in Supabase secrets (the mailbox and receipt reader already use it).', path:['supabase.com','Your project','Edge Functions','Secrets','ANTHROPIC_API_KEY']},
      {t:'In the app, open Waiting for your OK, set your monthly cap and tap "Run tonight\'s checks now" once.', path:['Today','Waiting for your OK']}],
    expect:['Arrivals and reorder drafts need the Shopify connection and vendor orders in the app; they cost nothing.','Receipt drafts need the mailbox connected (Email watch). Each email read costs about a tenth of a cent with Claude Haiku.','Email answers come from suppliers you are still setting up. For any other email, paste it on the same screen.','Ad ideas need 90 days of Shopify sales and your costs in Shopify.'],
    keep:'Claude never sends, orders, pays, refunds or changes tax settings. Turn any nightly job off on the same screen.',
    unsure:['If the store\'s AI help setting is No AI or Only my own AI, receipt emails are not read; the free checks still run.'],
    checked:CHECKED, sources:['https://platform.claude.com/docs/en/about-claude/pricing','https://supabase.com/docs/guides/functions/schedule-functions'],
    tags:'claude ai nightly drafts approve ok list reorder receipts arrivals cap'};
})();
