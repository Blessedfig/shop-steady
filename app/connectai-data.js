// Connect your AI: the steps, things to try, the "Learn this" lesson, the why line, the how-to guide and the
// sitcom cold open for the Connect your AI screen (connectai.js). Christian, Dec 6 2026: "hook up and integrate your
// Claude, go for it." Plain data; checked against Anthropic's and OpenAI's own docs on CHECKED (re-check monthly
// with the other connection guides: the menus in Claude and ChatGPT move).
(function(){
  const CHECKED = '2026-12-06';
  const fnUrl = name => ((window.DESK_CONFIG || {}).supabaseUrl || 'https://YOUR-PROJECT.supabase.co').replace(/\/$/, '') + '/functions/v1/' + name;
  const SERVER = () => fnUrl('store-mcp');

  // How a person adds the store to their own AI. Each step: text, optional click path, optional code to copy.
  const APPS = {
    claude:{t:'Claude', ic:'✳️', plan:'Works on every Claude plan, including Free (Free allows one custom connector). On a Team or Enterprise plan, an Owner of that Claude organization adds it first; then each person connects.',
      steps:[
        {t:'Open Claude (claude.ai, the desktop app or the phone app) and go to Customize, then Connectors.', path:['claude.ai','Customize','Connectors']},
        {t:'Click "Add custom connector". Name it Downtown Stube and paste this address:', code:SERVER},
        {t:'If it asks how Claude identifies itself, pick "Register automatically". Leave the client ID and secret empty. Click Add.'},
        {t:'Click Connect. A Downtown Stube page opens: sign in with your store email (the same as this app) and tap Allow.'},
        {t:'In a new chat, click + then Connectors and make sure Downtown Stube is on. Ask "What\'s on today?"'}],
      after:'Claude asks before it uses a tool the first time. "Always allow" is fine for the read tools; leave the suggest_ ones on "Ask".',
      src:['https://claude.com/docs/connectors/custom/add-unlisted', 'https://claude.com/docs/connectors/building/authentication']},
    chatgpt:{t:'ChatGPT', ic:'💬', plan:'Needs Developer mode, which is on paid ChatGPT plans and set up on the ChatGPT website (not the phone app). On a Business or Enterprise plan, an admin may have to allow it.',
      steps:[
        {t:'On chatgpt.com open Settings, then Apps (or Apps & Connectors), then Advanced settings, and turn on Developer mode.', path:['chatgpt.com','Settings','Apps','Advanced settings','Developer mode']},
        {t:'Back in Apps, click Create. Name it Downtown Stube, set authentication to OAuth, and paste this address:', code:SERVER},
        {t:'Tick that you trust this app and click Create. A Downtown Stube page opens: sign in with your store email and tap Allow.'},
        {t:'In a new chat, pick Developer mode from the + menu and turn on Downtown Stube. Ask "What\'s on today?"'}],
      after:'ChatGPT asks you to confirm every suggest_ tool. That is a second check on top of the app\'s Accept.',
      src:['https://developers.openai.com/api/docs/guides/developer-mode', 'https://help.openai.com/en/articles/12584461']}
  };

  // Things to ask, by level (the tools behind them are in supabase/functions/store-mcp/tools.ts)
  const TRY = [
    [1, 'What\'s on today?'], [1, 'Do we have the new Wings of Fire, and who has it in stock?'], [1, 'What time do we open Sunday?'],
    [1, 'A customer named Cal wants a puzzle of Antigo. Note it.'],
    [2, 'What needs reordering? Group it by vendor.'], [2, 'Who\'s the lady who orders the dragon books? Is her order in?'],
    [2, 'Add two of Chainsaw Man 19 to the order list for Viz.'],
    [3, 'Here\'s a photo of a Menards receipt. Log it as an expense.'], [3, 'What did we spend on supplies this month?'],
    [3, 'How were sales this week compared with last week?']];

  // What each level's AI can do (also shown on the "Allow?" page, connect-ai.js)
  const CAN = {1:'Today, title search, store facts; suggest a customer note', 2:'+ reorder list, customer lookup, vendor orders; suggest an order line',
    3:'+ expenses, sales, costs, customer memory; suggest an expense', 4:'Same as a manager, plus the owner\'s switch and the log'};

  window.SSConnectAI = {CHECKED, APPS, TRY, CAN, SERVER};
})();

// The lesson, the "?" line, the why, the guide and the cold open.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  B.lessons.connectai = {id:'connectai', checked:'2026-12-06', ch:'setup', ic:'✳️', t:'Ask your own AI about the store', min:4, who:'staff',
    now:'Your own Claude or ChatGPT can answer "what\'s on today?", "what needs reordering?" and "who\'s this customer?" from the store\'s real records, as you, at your level.',
    tip:'Ask it plain questions, the way you\'d ask a coworker. If it wants to change something, it leaves a suggestion, and a shift lead or manager taps Accept when it\'s right.',
    short:['You already ask an AI for help. Connected to the store, it stops guessing: it looks up today\'s schedule, the reorder list, a customer\'s special order or this month\'s expenses, and answers from the records.',
      'It sees only what your login sees, and it can\'t change the store by itself. Anything it wants to add (a customer note, an order line, an expense) waits here until a shift lead or up taps Accept (a manager or the owner for an expense). The owner can turn it off, or keep every AI at a lower level.'],
    steps:['Owner: turn on AI connections on this screen (once).',
      'Pick Claude or ChatGPT below and follow its steps; it takes about two minutes.',
      'When the Downtown Stube page opens, sign in with your store email and tap Allow.',
      'Ask it "What\'s on today?" to check it works.',
      'When it says it saved a suggestion, tell your lead. Leads and up open Waiting for you here and tap Accept or Dismiss.'],
    numbers:[['What your AI can see', 'Only what your login can see'], ['Changes it can make by itself', 'None: it suggests, a lead or up accepts'], ['Suggestions a day per person', 'Up to 60']],
    roles:{staff:'Ask about today, titles and store facts; jot what customers want through it.', lead:'Use it for the reorder list and to find a customer\'s order fast.',
      manager:'Log receipts by photo and check spending; accept the team\'s suggestions here.', owner:'Turn it on, choose the highest level an AI may act at, and look at the log now and then.'},
    deep:[
      {t:'Why it can\'t just change things', p:['An AI reads text other people wrote: customer notes, vendor emails, order notes. A sentence hidden in one of them could try to steer it. So the AI can only suggest, into fixed fields (a note, an order line, an expense with a real category), and a person decides. Nothing reaches the store\'s records, a vendor or a customer without that tap.']},
      {t:'What the owner\'s level cap does', p:['Each person\'s AI acts at their own level. The owner can also set a ceiling for all AI connections, for example Shift lead, so costs, pay and expenses never go to an AI even when a manager is the one asking.']},
      {t:'Where your questions go', p:['Your questions and the answers stay in your Claude or ChatGPT account, under their privacy rules. The store keeps only a short log: who, which AI, which tool, and when. It never stores what you asked.']}],
    ev:[['OWASP\'s guidance for AI agents: limit an agent to the minimum tools and permissions it needs, run its actions "in the context of that specific user", and "require a human to approve high-impact actions before they are taken."', 'OWASP Top 10 for LLM Applications 2025, LLM06 Excessive Agency', 'https://genai.owasp.org/llmrisk/llm062025-excessive-agency/', 'strong'],
      ['Indirect prompt injection happens "when an LLM accepts input from external sources, such as websites or files"; OWASP advises marking untrusted content and human-in-the-loop controls for privileged operations.', 'OWASP Top 10 for LLM Applications 2025, LLM01 Prompt Injection', 'https://genai.owasp.org/llmrisk/llm01-prompt-injection/', 'strong']],
    links:[['Connect your AI','#/connectai'],['Sign-in safety','#/safety'],['Team logins','#/logins']],
    sources:['https://genai.owasp.org/llmrisk/llm062025-excessive-agency/','https://genai.owasp.org/llmrisk/llm01-prompt-injection/','https://claude.com/docs/connectors/custom/add-unlisted','https://developers.openai.com/api/docs/guides/developer-mode'],
    unsure:['OWASP is expert guidance, not a study; there is no research yet on how often small-shop AI connections go wrong. The menus in Claude and ChatGPT change often: if a step looks different, tell the owner (the guide is re-checked monthly).']};
  const L = B.lessons.connectai, ST = {official:'Official guidance', strong:'Strong evidence', some:'Some evidence', thin:'Thin evidence'};
  L.mentor = {lead:'margot', say:'A good assistant brings you the file. It doesn\'t sign the check. Let it fetch; you decide.', add:null};
  L.deep.push({t:'The research behind it', list:L.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + (ST[st] || st).toLowerCase() + ')')});
  B.learnAt = Object.assign(B.learnAt || {}, {connectai:['connectai']});
  // simple steps + executive summary (learnkit.js; learn-data.js merges SSBackroomLearn)
  window.SSBackroomLearn = Object.assign(window.SSBackroomLearn || {}, {'lesson:connectai': {
    exec:['Owner turns it on once and picks the highest level an AI may use.','Each person adds the store to their own Claude or ChatGPT and taps Allow.','The AI reads at your level; it never changes records by itself.','Its suggestions wait here for a shift lead or up to Accept or Dismiss.'],
    simple:[{t:'Open Connect your AI.'},{t:'Pick Claude or ChatGPT.'},{t:'Copy the address. Paste it in your AI app.'},{t:'Sign in with your store email. Tap Allow.'},{t:'Ask: What\'s on today?'},{t:'Did it save a suggestion? Tell your lead. Leads tap Accept or Dismiss here.'}]}});
  // Cold open. Reuses the drawn, QA-checked still sitcom-guide-helper (Sam ready to run, June at the screen): same two
  // characters in the same places, so the balloons sit where the picture puts them.
  const SC = window.SSSitcomData;
  if (SC) SC.SCENES['lesson:connectai'] = {ep:'Fifty Copies', trope:'The eager assistant', scenes:[
    {at:'now', title:'Cold open', art:'sitcom-guide-helper',
      say:[['sam', 'I\'ll tell the AI to order fifty copies of everything!', 30], ['june', 'It can only suggest. A person taps Accept.', 70], ['sam', '...so I\'m the person?', 30]],
      numbers:{head:'One tap between a suggestion and an order: $16 of books instead of $400.',
        rows:[['bad','Fifty copies, ordered by an AI on its own',400],['good','Two copies, after a person checked what really sold',16]],
        note:'Example: one paperback that costs the store $8, which sold 2 copies last month. The Accept tap is where a person checks the number.'},
      learn:'Your AI reads the store as you. Anything it wants to change waits for a person\'s Accept.', step:5}]};
  if (SC) SC.SCENES['guide:aiconnect'] = {ep:'Connect your AI', trope:'The eager assistant', scenes:[
    {at:'now', title:'Two minutes', art:'sitcom-guide-helper',
      say:[['sam', 'Can the AI just look it up for me?', 30], ['june', 'Once the owner turns it on. Two minutes.', 70]],
      learn:'Owner: set up the store\'s AI connection once; then each person adds it to their own Claude or ChatGPT.'}]};

  // the how-to guide (one-time setup for the owner), in the connections group with the others
  const G = window.SSGuideData;
  if (G && G.guides) G.guides.aiconnect = {group:'connect', ic:'✳️', name:'Connect your AI (Claude or ChatGPT)',
    what:'Lets each person on the team ask their own Claude or ChatGPT about the store, signed in as themselves. The AI reads at their level and can only suggest changes, which wait for a person to accept.',
    steps:[{t:'In Supabase, turn on the OAuth server and dynamic client registration.', path:['supabase.com','Your project','Authentication','OAuth Server']},
      {t:'Set the authorization path so the consent page is the app\'s connect-ai.html page (see supabase/AI-CONNECT-SETUP.md for the exact value). Add this as a redirect address:', code:() => (location.origin + location.pathname).replace(/[^/]*$/, '') + 'connect-ai.html'},
      'In the SQL editor, run supabase/go-live-everything.sql again (it adds the AI connection tables; running it again is safe).',
      'Deploy the store-mcp function: Actions > Deploy Supabase functions > Run workflow (it goes up with "Verify JWT" off; it checks every sign-in itself).',
      {t:'In the app, open Connect your AI and turn it on. Pick the highest level an AI may act at.', path:['Settings','Connect your AI']},
      {t:'Connect your own Claude or ChatGPT with the steps on that screen. The address is:', code:() => window.SSConnectAI.SERVER()}],
    expect:['Signing in through an AI counts toward Supabase monthly active users like any sign-in. There is no other cost from the store\'s side.',
      'If two-step sign-in is required for managers, an AI connection acts at Front desk level until Supabase marks OAuth sign-ins as two-step.'],
    keep:'Nobody types a password into Claude or ChatGPT: they sign in on the store\'s own page. Remove a connection in Connect your AI or in the AI app.',
    unsure:['Supabase\'s OAuth server is new; if its dashboard labels differ, follow supabase/AI-CONNECT-SETUP.md and tell the owner.'],
    checked:'2026-12-06', sources:['https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication','https://supabase.com/docs/guides/auth/oauth-server/getting-started','https://claude.com/docs/connectors/building/authentication','https://developers.openai.com/api/docs/guides/developer-mode'],
    tags:'claude chatgpt ai mcp connector assistant'};

  const add = () => { const A = window.SSApp; if (A && A.addScreenTips) A.addScreenTips({connectai:'Hook up your own Claude or ChatGPT: it answers from the store\'s records at your level, and anything it wants to change waits here for a person to tap Accept.'}); };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
