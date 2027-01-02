// "Bring in your AI chats": the plain-code half (no AI, no network). Christian, Dec 6 2026: owners already keep half
// their business in a personal ChatGPT / Claude / Gemini chat; bring the useful parts into the app's fixed homes.
// This file reads the export files those tools give you, sorts each chat with keyword rules, hides personal ones,
// splits a chat into lines and guesses a home for each line. Storage is done by aichats.js into existing tables.
// Works in the browser (window.SSAIChatsData) and in Node (module.exports) so tests can run it without a page.
//
// Export formats (checked Dec 6 2026):
//   ChatGPT  zip -> conversations.json: [{id, title, create_time (sec), mapping:{node:{message:{author:{role}, content:{parts}}, parent, children}}, current_node}]
//            (newer exports may split it into conversations-000.json, ...; every one is read)
//   Claude   zip -> conversations.json: [{uuid, name, created_at, chat_messages:[{sender:'human'|'assistant', text, content:[{type:'text', text}]}]}]
//   Gemini   Takeout zip -> My Activity/Gemini Apps/MyActivity.json: [{header, title:'Prompted ...', time, safeHtmlItem:[{html}]}]
//            (one prompt and its answer per entry; entries from the same day are kept as separate chats)
(function(){
  // ---------- zip, read with the browser's own inflater (DecompressionStream), no library ----------
  async function inflateRaw(bytes){
    const ds = new DecompressionStream('deflate-raw');
    const out = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  // Returns [{name, text}] for the .json (and .html) files in a zip. Other files (images, audio) are skipped unread.
  async function unzip(buf, want){
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    want = want || (n => /\.json$/i.test(n));
    let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
    if (eocd < 0) throw new Error('That file is not a zip the app can read.');
    let n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true); const out = [], dec = new TextDecoder();
    for (let k = 0; k < n && p + 46 <= u8.length; k++){
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
      if (name.endsWith('/') || !want(name)) continue;
      const lnl = dv.getUint16(lo + 26, true), lel = dv.getUint16(lo + 28, true), start = lo + 30 + lnl + lel, raw = u8.subarray(start, start + csize);
      let data; if (method === 0) data = raw; else if (method === 8) data = await inflateRaw(raw); else continue;
      out.push({name, text:dec.decode(data)});
    }
    return out;
  }

  // ---------- one shape for every tool: {id, src, title, at (YYYY-MM-DD), msgs:[{who:'me'|'ai', t}]} ----------
  const day = d => { const x = new Date(d); return isNaN(x) ? '' : new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const clean = s => String(s == null ? '' : s).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  const strip = html => String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d|div)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  function fromChatGPT(list){
    return list.filter(c => c && c.mapping).map(c => {
      const m = c.mapping, path = []; let node = c.current_node && m[c.current_node] ? c.current_node : null;
      if (!node){ // no current node: walk from the root down the first child
        let root = Object.keys(m).find(k => !m[k].parent || !m[m[k].parent]); const seen = new Set();
        while (root && !seen.has(root)){ seen.add(root); path.push(root); root = (m[root].children || [])[0]; }
      } else { const seen = new Set(); while (node && m[node] && !seen.has(node)){ seen.add(node); path.unshift(node); node = m[node].parent; } }
      const msgs = path.map(k => m[k].message).filter(x => x && x.author && ['user','assistant'].includes(x.author.role) && x.content)
        .map(x => ({who:x.author.role === 'user' ? 'me' : 'ai', t:clean((x.content.parts || []).map(p => typeof p === 'string' ? p : (p && p.text) || '').join('\n') || x.content.text || '')}))
        .filter(x => x.t);
      return {id:'gpt:' + (c.id || c.conversation_id || c.title + c.create_time), src:'ChatGPT', title:clean(c.title) || 'Untitled', at:day((c.create_time || 0) * 1000), msgs};
    });
  }
  function fromClaude(list){
    return list.filter(c => c && Array.isArray(c.chat_messages)).map(c => ({id:'claude:' + (c.uuid || c.name + c.created_at), src:'Claude', title:clean(c.name) || 'Untitled', at:day(c.created_at),
      msgs:c.chat_messages.map(x => ({who:x.sender === 'human' ? 'me' : 'ai', t:clean(x.text || (x.content || []).filter(p => p && p.type === 'text').map(p => p.text).join('\n'))})).filter(x => x.t)}));
  }
  function fromGemini(list){
    return list.filter(e => e && /gemini|bard/i.test(e.header || '') && e.title).map((e, i) => {
      const q = clean(String(e.title).replace(/^(Prompted|Asked|Said)\s*/i, '')), a = clean(strip(((e.safeHtmlItem || [])[0] || {}).html));
      return {id:'gemini:' + (e.time || i) + ':' + q.slice(0, 40), src:'Gemini', title:q.slice(0, 80) || 'Untitled', at:day(e.time), msgs:[{who:'me', t:q}, a ? {who:'ai', t:a} : null].filter(Boolean)};
    });
  }
  // Any file the export gave us -> chats. Unknown JSON is skipped.
  function readFile(name, text){
    let j; try { j = JSON.parse(text); } catch(e){ return []; }
    if (!Array.isArray(j)) j = Array.isArray(j && j.conversations) ? j.conversations : [];
    if (!j.length) return [];
    if (j.some(c => c && c.mapping)) return fromChatGPT(j);
    if (j.some(c => c && Array.isArray(c.chat_messages))) return fromClaude(j);
    if (j.some(c => c && c.header && c.title)) return fromGemini(j);
    return [];
  }
  // A dropped File (zip or json) -> {chats, src, files}. `getBuf` lets Node tests pass a Buffer.
  async function readExport(name, buf){
    const files = /\.zip$/i.test(name) ? await unzip(buf, n => /(^|\/)(conversations[^/]*|MyActivity)\.json$/i.test(n)) : [{name, text:new TextDecoder().decode(buf)}];
    const seen = new Set(), chats = [];
    files.forEach(f => readFile(f.name, f.text).forEach(c => { if (!seen.has(c.id)){ seen.add(c.id); chats.push(c); } }));
    chats.sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    return {chats, files:files.map(f => f.name), src:[...new Set(chats.map(c => c.src))].join(', ')};
  }

  // ---------- sort, by keywords only ----------
  // Each group: words that point to it. A chat goes to the group with the most hits in its title (counted 3x) and
  // in what the owner typed. Personal and art win when they hit at all in the title, so private life stays hidden.
  const GROUPS = [
    ['store', '🏪', 'Store and customers', /\b(store|shop|bookstore|customer|counter|register|pos|shopify|inventory|stock|shelf|shelves|display|sale|sales|staff|employee|hire|hiring|schedule|theft|shoplift|stolen|special order|pre-?order|book ?club|event|manga|reading|section|checkout)\b/i],
    ['vendors', '📦', 'Vendors and ordering', /\b(vendor|supplier|wholesale|faire|ingram|penguin|prh|harper|macmillan|hachette|simon|scholastic|yen press|viz|amazon business|freight|invoice|net ?\d+|distributor|order(ed|ing)? from|publisher|reorder|shipping|ship|ups|usps|fedex|whatnot)\b/i],
    ['money', '💰', 'Money and tax', /\b(tax|taxes|write.?off|deduct|irs|sales tax|use tax|llc|ein|bank|loan|credit|cash flow|margin|profit|revenue|gross|net|payroll|overtime|wage|insurance|budget|price|pricing|bookkeeping|quickbooks|receipt)\b/i],
    ['building', '🏠', 'Building and rentals', /\b(building|airbnb|vrbo|rental|tenant|guest|lease|apartment|unit|landlord|inspection|egress|window|roof|furnace|plumb|electric|square f(oo|ee)t|sq\.? ?ft|renovat|remodel|lockbox|license)\b/i],
    ['town', '🗺️', 'Town and community', /\b(downtown|town|city|county|village|community|local|chamber|library|school|farmers market|parade|festival|ordinance|council|tourism|tourist|season(al)?|slow (week|month|day)|main street)\b/i],
    ['marketing', '📣', 'Posts and marketing', /\b(post|caption|facebook|instagram|tiktok|pinterest|marketing|promo|advert|ad\b|video|script|logo|flyer|poster|newsletter|website|review|google review|brand)\b/i],
    ['ideas', '💡', 'Ideas and plans', /\b(idea|plan|business model|feasibility|start(ing)? a|expand|growth|grow|app\b|project|concept|pitch|cooperative|nonprofit|franchise|side business)\b/i]
  ];
  // Whole words only, so "cookbook", "painting", "shipping weight" or "vendor relationship" don't hide a store chat.
  const PERSONAL = /\b(baby|babies|pregnan\w*|giving birth|birth plan|newborn|breastfeed\w*|ultrasound|anatomy scan|doctor|medical|symptoms?|diagnos\w*|kidneys?|cancer|my injury|sick|illness|pain|painful|medications?|medicine|epidural|therapy|therapist|depressed|depression|anxiety|weight loss|lose weight|my weight|diet|fasting|gym|workouts?|dating|date night|girlfriend|boyfriend|wife|husband|spouse|marriage|marry|divorce|custody|my ex|romantic|attractive|crush|sex|sexual|love life|family boundar\w*|ghosted|ghosting|tattoos?|religion|religious|bible|god|prayers?|jung|jungian|dream interpretation|astrology|horoscope|recipes?|cooking|chicken|dinner|songs?|movies?|watch order|video games?|anime recommendations?|dna|ancestry|percentile|my cat|my dog|pets?)\b/i;
  const ART = /\b(illustrat\w*|images?|pictures?|portraits?|drawings?|draw|paint|gouache|sketch(es)?|render(ing)?|sprites?|pixel art|tilesets?|textures?|character sheets?|lineup|art style|artwork|storyboards?|landscape|scenes?|create (a|an)? ?\w+ (art|image))\b/i;
  const hits = (re, s) => (String(s || '').match(new RegExp(re.source, 'gi')) || []).length;
  function sortChat(c){
    const mine = c.msgs.filter(m => m.who === 'me').map(m => m.t).join('\n').slice(0, 6000);
    if (ART.test(c.title) || (hits(ART, mine) >= 2 && !GROUPS.some(g => hits(g[3], c.title)))) return {group:'art', hidden:true};
    if (PERSONAL.test(c.title)) return {group:'personal', hidden:true};
    let best = null, score = 0;
    GROUPS.forEach(g => { const n = hits(g[3], c.title) * 3 + hits(g[3], mine); if (n > score){ score = n; best = g[0]; } });
    if (best && hits(PERSONAL, mine) > score) return {group:'personal', hidden:true};
    if (!best && hits(PERSONAL, mine) >= 1) return {group:'personal', hidden:true};
    return {group:best || 'other', hidden:false, score};
  }

  // ---------- lines and where each one goes ----------
  // HOMES: the app's fixed places a kept line can go. `test` guesses the home from the words; the owner can change it.
  const HOMES = [
    ['fact', '🧱', 'Store fact', 'Store facts: hours, sizes, margin, address. Every screen reads it from there.', /\b(open|close[sd]?|hours?|days a week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|sq\.? ?ft|square f(ee|oo)t|margin|\d+ ?%|address|founded|since \d{4}|we own|lease)\b/i],
    ['routine', '🧑‍🏫', 'How we do it here', 'A draft lesson in Teach your store. You finish the steps and why there.', /\b(always|every (day|morning|night|week|shift)|first|then|before (you|we)|after (you|we)|make sure|check|count|greet|recommend|restock|clean|lock|unlock|policy|rule|never|don'?t let|ask (them|the customer))\b/i],
    ['vendor', '📦', 'Vendor know-how', 'A buying lesson in Teach your store, so whoever orders knows it.', /\b(faire|ingram|penguin|prh|harper|hachette|macmillan|scholastic|yen press|viz|amazon|publisher|distributor|freight|free shipping|minimum|net ?\d+|terms|invoice|order from|units)\b/i],
    ['town', '🗺️', 'Town note', 'Town notes: slow seasons, events, local rules and people. Seasonal screens read them.', /\b(antigo|downtown|town|county|city|local|library|school|farmers market|flea market|festival|tourist|season|slow|ordinance|summer|winter|fall|spring|january|february|march|april|may|june|july|august|september|october|november|december)\b/i],
    ['customer', '🧠', 'Customer note', 'A note in Notes, kind "Customer". Put it on the person in Who\'s this? later.', /\b(customer|regular|she|he|they) (asked|wants|likes|buys|ordered|came in|said)\b|\b(grandma|grandpa|mom|dad|kid|teacher|class|book club member)\b/i],
    ['post', '📣', 'Post draft', 'A draft in Social posts, waiting for your OK like any post.', /\b(facebook|instagram|post|caption|#\w+|📚|✨|🎉|giveaway|contest|show me your|come (in|by)|stop (in|by))\b/i],
    ['idea', '💡', 'Idea for later', 'Ideas: things to try, with the date and the chat it came from.', /\b(idea|could|maybe|what if|try|plan|someday|later|expand|add a|start a|launch)\b/i]
  ];
  const HOME = Object.fromEntries(HOMES.map(x => [x[0], x]));
  function guessHome(t){ let best = 'idea', score = 0;
    HOMES.forEach(([k, , , , re]) => { const n = hits(re, t) + (k === 'idea' ? -0.5 : 0); if (n > score){ score = n; best = k; } });
    return best; }
  // Lines worth looking at: what the owner typed (facts about their own store) first, then the AI's sentences that
  // carry a number, a name or a rule. Greetings, questions back, filler and "ChatGPT can make mistakes" are dropped.
  const FILLER = /^(thanks|thank you|ok|okay|yes|no|sure|cool|nice|lol|haha|great|perfect|hmm+|yep|nope|seriously\??|got it|edit|writing|is this conversation helpful|chatgpt can make mistakes|claude can make mistakes|worked for|thought for)\b/i;
  function splitLines(t){
    return String(t || '').split(/\n+|(?<=[.!?])\s+(?=[A-Z0-9"“])/).map(s => s.replace(/^[\s>*#•\-–\d.)]+/, '').replace(/\*\*/g, '').trim()).filter(s => s.length >= 18 && s.length <= 400 && !FILLER.test(s));
  }
  function linesOf(c, max){
    max = max || 40; const out = [], seen = new Set();
    const add = (t, who) => { const k = t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (seen.has(k)) return; seen.add(k); out.push({t, who, home:guessHome(t)}); };
    c.msgs.filter(m => m.who === 'me').forEach(m => splitLines(m.t).forEach(t => add(t, 'me')));
    const useful = /\d|\$|%|\b(always|never|rule|law|statute|must|should|best|minimum|maximum|deadline|free|per|each)\b|[A-Z][a-z]+ [A-Z][a-z]+/;
    c.msgs.filter(m => m.who === 'ai').forEach(m => splitLines(m.t).filter(t => useful.test(t) && !/\?$/.test(t)).forEach(t => add(t, 'ai')));
    return out.slice(0, max);
  }

  // ---------- "Sum this up for my store app": the prompt, and the reader for its answer (no AI on our side) ----------
  // Tested Dec 6 2026 in ChatGPT: the first version pulled in the AI's own advice and things from its memory (37 lines,
  // mostly advice dressed as routines). Asking for only what the owner said or decided, from this chat only, with the
  // AI's own ideas marked, gave 14 lines that were all true.
  const SUM_PROMPT = 'For my store app, list only what I told you or decided in this chat, not your advice. Rules: one short line each, written the way I\'d say it. ' +
    'Start each line with exactly one label: FACT: (a number or detail about my store), ROUTINE: (a job we do, steps in order), ' +
    'VENDOR: (a supplier and its terms, minimums or how to order), TOWN: (a local season, event, rule or place), CUSTOMER: (what a customer wants, first name only), ' +
    'POST: (post text I approved), IDEA: (something I said I might try). Add your best 3 suggestions at the end as IDEA: lines ending with (your suggestion). ' +
    'If you are unsure of a line, end it with (check). Use only this chat, not memory. No personal or family details, passwords, card or tax ID numbers. Plain text, no headings, no other words.';
  const LABEL = {FACT:'fact', ROUTINE:'routine', HOW:'routine', VENDOR:'vendor', SUPPLIER:'vendor', TOWN:'town', LOCAL:'town', CUSTOMER:'customer', POST:'post', IDEA:'idea'};
  function readSummary(text){
    return String(text || '').split(/\n+/).map(s => s.replace(/^[\s>*•\-–\d.)]+/, '').replace(/\*\*/g, '').trim())
      .map(s => { const m = s.match(/^([A-Z]+)\s*[:\-–]\s*(.+)$/); if (!m || !LABEL[m[1]]) return null;
        let t = m[2].trim(), who = 'me', check = false;
        if (/\(\s*(your|ai'?s?)\s+suggestion\s*\)\s*$/i.test(t)){ who = 'ai'; t = t.replace(/\s*\(\s*(your|ai'?s?)\s+suggestion\s*\)\s*$/i, ''); }
        if (/\(\s*check\s*\)\s*$/i.test(t)){ check = true; t = t.replace(/\s*\(\s*check\s*\)\s*$/i, ''); }
        return {t, home:LABEL[m[1]], who, check}; })
      .filter(x => x && x.t.length >= 3);
  }
  // Nothing that looks like a password, card or ID number is ever kept (same idea as Keys and access).
  function looksSecret(t){
    const s = String(t || '');
    return /\b(pass(word|code)?|pin|login)\s*(is|=|:)\s*\S/i.test(s) || /\b(?:\d[ -]?){13,19}\b/.test(s) || /\b\d{3}-\d{2}-\d{4}\b/.test(s) || /\b\d{2}-\d{7}\b/.test(s);
  }

  // ---------- the store card to paste into the AI's project instructions ----------
  function storeCard(o){
    o = o || {};
    return ['I run ' + (o.name || 'a small store') + (o.kind ? ', ' + o.kind : '') + (o.town ? ', in ' + o.town : '') + '.',
      o.hours ? 'Open: ' + o.hours + '.' : '', o.role ? 'I am the ' + o.role + '.' : '', o.margin ? 'Every sale or order keeps at least ' + o.margin + ' margin.' : '',
      'Answer as an experienced small-shop operator. Keep it practical for a small independent store with a small team and little spare time.',
      'Don\'t ask me questions unless the answer would change a lot; state your assumptions in one line each. Mark anything you\'re guessing with (guess).',
      'Rank options by money per hour of my time, and show the math on any discount or price.',
      'When something is worth keeping for the store, end with lines that start FACT:, ROUTINE:, VENDOR:, TOWN:, CUSTOMER:, POST: or IDEA: so I can paste them into my store app.',
      'Never ask me for passwords, card numbers or tax ID numbers.'].filter(Boolean).join(' ');
  }
  // How to ask a business question. Tested Dec 6 2026 in ChatGPT on the same January-sales question: the bare question
  // got generic ideas, a coupon that never checked the margin rule and invented details; this shape got assumptions
  // stated, guesses marked, the margin math on every discount, a ranked list and a calendar.
  const ASK_PARTS = [
    ['Who to be', 'Act as an experienced owner of a store like mine.'],
    ['The facts', 'My store: [kind, town, hours, team size]. My margins: [books, gifts]. My rule: [for example, every order keeps 50% margin].'],
    ['The goal', 'I want [result] without [what you can\'t give up: margin, hours, cash].'],
    ['How to answer', 'Don\'t ask questions; state assumptions. Give the 5 best moves ranked by money per hour of my time, each with cost, likely effect and how sure you are. Show the math on any discount. Mark guesses with (guess).'],
    ['What to skip', 'Then three things not to do.'],
    ['For the app', 'End with FACT:, ROUTINE:, VENDOR:, TOWN: or IDEA: lines worth saving.']];
  function askPrompt(o){
    o = o || {};
    const facts = [o.kind ? 'My store: ' + (o.name ? o.name + ', ' : '') + o.kind : 'My store: ' + (o.name || '[name, kind]'), o.town ? 'in ' + o.town : '', o.hours ? 'open ' + o.hours : ''].filter(Boolean).join(', ') + '.';
    return ['Act as an experienced owner of a store like mine.', facts, o.margin ? 'My rule: every sale or order keeps at least ' + o.margin + ' margin.' : '',
      'Goal: [what you want] without [what you can\'t give up: margin, hours, cash].',
      'Don\'t ask me questions; state each assumption in one line. Give the 5 best moves ranked by money per hour of my time, each with cost, likely effect, and how sure you are (high/medium/low) and why.',
      'Show the math on any discount or price. Mark anything you\'re guessing with (guess). Then three things not to do.',
      'End with lines that start FACT:, ROUTINE:, VENDOR:, TOWN: or IDEA: worth saving in my store app.'].filter(Boolean).join(' ');
  }

  // ---------- how to get your file (tick-off guides; menus move, so each has a last-checked date) ----------
  const GUIDES = {
    chatgpt:{t:'ChatGPT', checked:'2026-12-06', url:'https://help.openai.com/en/articles/7260999-how-can-i-export-my-data-from-chatgpt', steps:[
      'On a computer, sign in at chatgpt.com.', 'Open your profile menu, then Settings, then Data controls.', 'Next to Export data, tap Export, then Confirm export.',
      'Wait for the email (minutes, sometimes days). The download link lasts 24 hours.', 'Download the zip while signed in, then drop it below. You don\'t need to unzip it.'],
      setup:'Make a Project called "The store" (sidebar, Projects, New project) and pick project-only memory if it offers it. Paste the store card into the project\'s instructions and add files like your price list. Ask every store question inside it.'},
    claude:{t:'Claude', checked:'2026-12-06', url:'https://support.claude.com/en/articles/9450526-how-can-i-export-my-data', steps:[
      'On a computer, sign in at claude.ai (the phone apps can\'t export).', 'Open Settings, then Privacy.', 'Tap Export data.',
      'Wait for the email. The link lasts 24 hours and may only work once.', 'Download the zip, then drop it below.'],
      setup:'Make a Project called "The store" (Projects, New project). Paste the store card into its instructions and add files like your price list. Ask every store question inside it.'},
    gemini:{t:'Gemini', checked:'2026-12-06', url:'https://support.google.com/gemini/answer/16920332', steps:[
      'Go to takeout.google.com, signed in to the Google account you use for Gemini.', 'Tap Deselect all.', 'Tick My Activity, open its settings, deselect everything, and tick only Gemini Apps.',
      'Next step: pick "Send download link via email", .zip, then Create export.', 'When the email comes (the link lasts 7 days), download the zip and drop it below.'],
      setup:'Gems on personal Google accounts became Skills in November 2026 (old Gems go away Dec 17, 2026). Make a skill called "The store", paste the store card as its instructions, and attach files like your price list.'},
    copilot:{t:'Copilot', checked:'2026-12-06', url:'https://support.microsoft.com/en-us/privacy/manage-your-copilot-activity-history-in-the-privacy-dashboard', paste:true, steps:[
      'Copilot\'s export is a spreadsheet file (account.microsoft.com/privacy, Copilot, Export all activity history). The app can\'t read that file yet.',
      'Instead, open each useful Copilot chat and send it the summary prompt below.', 'Paste each answer into the box below. The app sorts the lines by itself.'],
      setup:'Copilot has no project space for a personal account the way ChatGPT and Claude do. Paste the store card at the start of a store chat, and keep store questions in that one chat.'}
  };

  const api = {unzip, readExport, readFile, fromChatGPT, fromClaude, fromGemini, GROUPS, sortChat, HOMES, HOME, guessHome, splitLines, linesOf, SUM_PROMPT, readSummary, looksSecret, storeCard, ASK_PARTS, askPrompt, GUIDES};
  if (typeof window !== 'undefined') window.SSAIChatsData = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
