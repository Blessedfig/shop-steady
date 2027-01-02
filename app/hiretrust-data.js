// "Hire someone you can trust": the content behind hiretrust.js (owner and manager, People area).
// Rules for this file:
//   - Legal and cost facts come from the official or named sources in SRC, with the date they were last checked.
//     Re-check every few months (guides re-check), and each January with the other yearly figures.
//   - Forms and formalities are a dial, not a wall (Christian, Dec 3 2026): each step says the lightest level it
//     belongs to. 'light' = one hire, someone you know; 'standard' = hiring strangers; 'full' = a growing team.
//     Legal must-dos (FCRA when a screening company is used, Wisconsin record rules) show at every level they apply.
//   - home:true steps only show when the hire works inside clients' homes.
//   - No real owner's name or story here. Examples stay generic ("a cleaning business owner").
(function(){
  const CHECKED = '2026-12-03';
  const SRC = {
    dwd:{t:'Wisconsin DWD: arrest and conviction record discrimination', u:'https://www.dwd.wisconsin.gov/er/civilrights/discrimination/arrest.htm'},
    ftc:{t:'FTC: Using consumer reports, what employers need to know', u:'https://www.ftc.gov/business-guidance/resources/using-consumer-reports-what-employers-need-know'},
    worcs:{t:'Wisconsin DOJ: online criminal record check (WORCS)', u:'https://recordcheck.doj.wi.gov/'},
    doj:{t:'Wisconsin DOJ: criminal background check resources', u:'https://www.wisdoj.gov/Pages/CriminalJusticeServices/criminal-background-check.aspx'},
    ins:{t:'Insureon: house cleaner insurance costs (medians, updated Sept 2026)', u:'https://www.insureon.com/cleaning-business-insurance/house-cleaners/cost'},
    bond:{t:'Insureon: getting a cleaning business bonded and insured', u:'https://www.insureon.com/blog/steps-to-get-your-cleaning-business-bonded-and-insured-and-how-much-it-costs'},
    bls:{t:'BLS: occupational wages by state (May 2025 data)', u:'https://www.bls.gov/oes/2025/may/oessrcst.htm'}
  };

  const LEVELS = [
    ['light','🤝 Light','One hire, someone you or a customer can vouch for. The few must-dos, nothing more.'],
    ['standard','📋 Standard','Hiring someone you don\'t know yet. Add the structured interview, references and a check.'],
    ['full','🗂️ Full','A growing team. Every step, written down the same way for everyone.']
  ];

  // Each step: id, t, ic, lv (lightest level that shows it), home (in-home work only), who (mentor), say, why (for the
  // owner, in their terms), steps (tick-offs), more (folded detail), src (ids), tool (which built-in tool opens)
  const STEPS = [
    {id:'job', t:'Know what you\'re hiring for', ic:'🧭', lv:'light', who:'margot',
      say:'Write the job down before you meet anyone. Otherwise the most charming person becomes the job description.',
      why:'Ten minutes now stops you hiring for the wrong job, and it gives you a fair yardstick for everyone you meet.',
      steps:['Write the job in three lines: what they do, when, and where (store, or clients\' homes)','Pick three must-haves (for example: reliable car, can lift 30 lb, weekends)','Set the pay range and see the true cost per hour'],
      more:'The true cost of a helper is more than the wage: employer payroll taxes, workers\' comp and, for in-home work, a janitorial bond. The sliders below add those up. Check local pay with the BLS wage tables for your state.',
      src:['bls'], tool:'job'},
    {id:'find', t:'Find people through people', ic:'🧑‍🤝‍🧑', lv:'light', who:'augustus',
      say:'The best hires I ever made, somebody I trusted brought to me. A vouch is a reference that shows up before the résumé.',
      why:'Someone vouched for arrives with a reputation they don\'t want to lose. That is half the trust built before day one.',
      steps:['Ask five people you trust: good customers, past staff, church or school friends','Post the job openly too (local groups, a job board, the shop counter). Hiring only by word of mouth can break discrimination law if nearly everyone hired comes from the same group','Note who sent each person, so you can thank them'],
      tool:'find'},
    {id:'interview', t:'Ask everyone the same questions', ic:'🗣️', lv:'standard', who:'margot',
      say:'Same questions, same order, scored right after. It feels stiff for a minute, and it is the single best guard against hiring the most likeable liar.',
      why:'Likeable people get less suspicion, which is unfair both ways. Scoring the same questions for everyone lets you see the person, not the charm.',
      steps:['Print the interview sheet','Ask every question, in order, to every candidate','Score each answer 1 to 5 right after they leave, before you talk it over with anyone'],
      more:'Both "Tell me about a time..." and "What would you do if..." questions predict well when everyone gets the same ones and you score them. Past-behavior questions give you names and places you can check with references. Listen for specifics: names, places, what they did next. Vague answers to a trust question are an answer. Never ask about arrests, age, religion, health, pregnancy or family plans. Skip past pay too, with them and with their references: some states, such as Illinois, ban it. You can ask what they hope to earn.',
      tool:'interview'},
    {id:'refs', t:'References that actually say something', ic:'📞', lv:'standard', who:'margot',
      say:'Most references will only confirm dates. So ask the questions they can answer honestly without getting anyone in trouble.',
      why:'Two short calls can catch what an interview hides, and you only need one clear "I\'d hire them again."',
      steps:['Ask for two people who supervised them, not friends','Call with the script below and write down the exact words','A pause before "would you hire them again" counts as an answer'],
      tool:'refs'},
    {id:'check', t:'The background check, done legally', ic:'⚖️', lv:'standard', who:'roscoe',
      say:'A background check is legal, smart and full of tripwires. Do it in order, in writing, and let the record count only when it fits the job.',
      why:'Doing it right protects you twice: from a bad hire, and from a complaint or lawsuit by a good one you turned down the wrong way.',
      steps:['Decide: Wisconsin DOJ record check (state only), or a screening company (wider, more steps)','If a screening company: give the stand-alone notice and get written permission first','If something comes up: weigh it with the Wisconsin test below and write down why','Before saying no because of the report: send the "before we decide" notice with a copy of the report and the Summary of Rights, then wait','Then the final notice, with the screening company\'s contact and the right to dispute'],
      more:'The record rules here are Wisconsin\'s. Other states and some cities have their own. California, for one, generally bars employers with 5 or more employees from asking about or checking convictions until after a job offer. Hiring outside Wisconsin? Look up your state and city rules before you ask or run anything. Federal (FCRA, when a screening company runs it): the notice must be its own page, not part of the application. You also certify to the company that you will follow the law. Wisconsin: you may not ask about arrests except pending charges, and may not turn someone down over an arrest that never became a conviction. A conviction counts only when it is "substantially related" to the job, meaning the circumstances of the offense and the job overlap (a theft conviction and a job alone in homes with cash lying around likely do). No blanket "no record" rule: each record and each job is weighed on its own, and a customer\'s preference doesn\'t count. The state check (WORCS) is name-based and only covers Wisconsin records with fingerprints; it can miss other states.',
      src:['dwd','ftc','worcs','doj'], tool:'check'},
    {id:'insure', t:'Insurance and bonding, with no hidden costs', ic:'🛡️', lv:'light', who:'roscoe',
      say:'Read what a policy won\'t pay for first. Then ask the agent the questions on this page, in writing.',
      why:'You see the real yearly cost of covering a hire before you commit, and you know which surprise each policy is there for.',
      steps:['Call your agent before the first shift and ask when your state requires workers\' comp. Some require it from the first employee (California), some from the third (Georgia), and Texas leaves it up to most private employers','For in-home work: ask about a janitorial bond','Ask the agent the questions below and keep the answers in writing'],
      src:['ins','bond'], tool:'insure'},
    {id:'trial', t:'A paid trial, side by side', ic:'🧽', lv:'light', home:true, who:'augustus',
      say:'Trust is a ladder, not a door. First shift beside you, then a home where nothing can walk off, then the keys.',
      why:'You see how they really work, they learn your standard with you there, and nobody is risked on day one. Always pay for trial work.',
      steps:['Shift 1 to 2: working beside you, paid','Next: solo in a low-risk place (your own home, an empty move-out clean)','Then: regular clients, starting with ones who know you well'],
      tool:'trial'},
    {id:'rules', t:'In-home rules and proof', ic:'📸', lv:'light', home:true, who:'june',
      say:'Photos at the end of every room, clock-in at every door, and a found-it log. It sounds strict until the first time it proves your person did nothing wrong.',
      why:'If a client says something is missing, you have a time, photos and a record of anything found, not one person\'s word against another\'s. It protects the honest hire as much as the client.',
      steps:['Give the valuables rule on day one (print it below)','Turn on photo proof for their home checklist (People › Team)','Clock in and out at each home from their own phone','Log anything found, with a photo, and tell the client the same day'],
      tool:'rules'},
    {id:'client', t:'Tell clients who is coming', ic:'💌', lv:'standard', home:true, who:'june',
      say:'A short note before the first visit turns a stranger at the door into "the one they told me about."',
      why:'Clients relax, they put valuables away on their own, and they know how to reach you instead of a neighbor.',
      steps:['Send the note before their first visit','Suggest putting cash and jewelry away, as a habit for any visitor','Ask for a quick review after the first few visits'],
      tool:'client'},
    {id:'policy', t:'Write it down once: your hiring policy', ic:'🗂️', lv:'full', who:'margot',
      say:'When you hire one person a year, you can keep it in your head. When it\'s one a season, write the steps down once, and let a manager follow them without you.',
      why:'Every candidate gets the same fair process even when you\'re not the one hiring, and if a decision is ever questioned, the written policy shows it was the rule, not a whim.',
      steps:['Print the one-page policy below and fill in the blanks','Decide who can interview and who makes the final call','Keep applications and candidate notes at least one year after you made them or made the decision, whichever is later, hired or not. That\'s the federal rule once you have 15 employees, and a safe habit before that; your state may ask for longer. If someone files a discrimination complaint, keep them until it\'s over. Then shred.'],
      tool:'policy'},
    {id:'their', t:'Their side: trusted, not watched', ic:'🌱', lv:'light', who:'sam',
      say:'Honestly, the rules made me less nervous. If something went missing, I had my photos. Nobody could just blame the new kid.',
      why:'People do their best work when they know the rules protect them too, and when they can see how trust (and pay) grows.',
      steps:['Explain why each rule protects them, not just you','Tell them what "great" looks like and when pay goes up','Start their first-days plan (Today › Start here)'],
      tool:'their'}
  ];

  const CAST = {
    margot:{name:'Veronica Vance', role:'The MBA, in your corner', ic:'📈'},
    augustus:{name:'Augustus Harlan', role:'Old entrepreneur, investing in downtown', ic:'🧭'},
    roscoe:{name:'Roscoe Pell', role:'The lawyer who knows the lines', ic:'⚖️'},
    june:{name:'June', role:'Gets people using the tools', ic:'📱'},
    sam:{name:'Sam', role:'The new hire', ic:'🙋'}
  };

  // Interview: asked the same way to everyone. trust = character; work = can they do it; home = in-home only.
  const QUESTIONS = [
    ['trust','Tell me about a time you found something valuable that wasn\'t yours. What did you do?'],
    ['trust','Tell me about a mistake you made at work that nobody would have caught. What happened next?'],
    ['trust','Tell me about a time a boss or coworker asked you to cut a corner. What did you say?'],
    ['trust','What would a past boss say is the one thing you could do better?'],
    ['work','Walk me through how you\'d clean a kitchen (or open the store) from start to finish.','Listen for an order, not just a list.'],
    ['work','Tell me about a job where you had to show up early or stay late. How often, and why?'],
    ['work','Tell me about a customer who was hard to please. What did you do?'],
    ['home','Tell me about a time you were trusted with someone\'s keys, home or money. How did it go?'],
    ['home','A client leaves cash on the counter you need to wipe. What do you do?','Good: clean around it, don\'t touch, mention it. Moving it "to be safe" is the wrong habit.'],
    ['fit','Why here, of all places? What do you picture doing on a good day?','Listen for the work itself (helping someone find a book, a tidy shelf), not only wanting to be seen as part of the place or to impress the owner. Both are fine to have; only the first lasts once the newness wears off.'],
    ['fit','What would make this the best job you\'ve had?'],
    ['fit','Is there anything about the schedule or the work that would be hard for you?']
  ];

  const REFS = [
    'How do you know them, and for how long?',
    'Were they ever left alone with money, keys or a customer\'s things? How did that go?',
    'How did they handle a mistake?',
    'Did they show up when they said they would?',
    'Would you hire them again? (Note any pause.)'
  ];

  // Yearly median premiums for small house-cleaning businesses (mostly under 5 staff). Source: ins (Insureon, Sept 2026).
  const INSURANCE = [
    ['General liability', 608, 'Someone else\'s injury or property you damage (a broken lamp, a slip on a wet floor).', 'Your own employees\' injuries, and theft by your employees.'],
    ['Janitorial bond', 112, 'Pays the client back when an employee steals from them.', 'The catch: the bond company expects you to pay it back. It protects the client and your name, not your wallet. Ask what proof it needs before it pays.'],
    ['Workers\' comp', 1204, 'Your employee\'s work injury: medical bills and lost wages.', 'Required in Wisconsin once you have 3 or more employees, or pay $500 or more in wages in a calendar quarter. Price depends on payroll and job type.'],
    ['Commercial auto', 3218, 'Vehicles the business owns or uses for work.', 'A worker\'s own car on their own policy may not cover driving between clients. Ask.'],
    ['Umbrella', 859, 'Extra on top of the others for a big claim.', 'Only kicks in after the others pay their limit.']
  ];
  const AGENT_QS = [
    'What does each policy not cover? Please send the exclusions in writing.',
    'Does the bond require a conviction before it pays? What proof do you need?',
    'Will I have to pay the bond company back if it pays a claim?',
    'How is workers\' comp priced for this job code, and what will the year-end audit look like?',
    'Is anyone driving for work covered when they use their own car?',
    'What changes in price when I add a second or third person?',
    'Are there fees, minimums or a cancellation charge not on this quote?'
  ];

  // The Wisconsin weighing, as questions (dwd). Saved with the candidate so the reasoning is on file.
  const WEIGH = [
    ['conv','Is it a conviction, or a charge that is still pending? (Arrests that didn\'t become convictions can\'t be used.)'],
    ['overlap','Do the circumstances of the offense overlap with this job? (Theft and working alone in homes: likely yes. An old traffic offense and cleaning: likely no.)'],
    ['when','How long ago, and what has happened since? (Work history, references, their explanation.)'],
    ['said','What did they say about it when you asked?']
  ];

  const VALUABLES = ['Never move, count or touch cash, wallets, jewelry, medicine or mail. Clean around them.',
    'If something is in the way, ask the client or call the office before moving it.',
    'If you find something (a ring in the couch, cash on the floor): don\'t pocket it "to give back later". Take a photo, leave it somewhere visible, and log it in the app right away.',
    'Clock in when you arrive and out when you leave, every home.',
    'Photo of each room when it\'s done.',
    'No guests, no one else\'s keys, no borrowing anything, ever.',
    'If something breaks: photo, tell the office the same day. Accidents are forgiven; hiding them is not.'];

  // Wave 2 (zv264): a bookstore owner got janitorial bonds, commercial auto and house-cleaning medians. Shops and cafes
  // (any store type whose base isn't 'services') get these words instead: same number of tick-offs, so ticks keep.
  const RETAIL = {
    job:{steps:['Write the job in three lines: what they do, when, and which tasks (register, shelves, opening, closing)','Pick three must-haves (for example: weekends, can lift 30 lb, good with customers)','Set the pay range and see the true cost per hour'],
      more:'The true cost of a helper is more than the wage: employer payroll taxes and workers\' comp. The sliders below add those up. Check local pay with the BLS wage tables for your state.'},
    check:{more:STEPS.find(x => x.id === 'check').more.replace('a job alone in homes with cash lying around', 'a job alone with the cash drawer')},
    insure:{steps:['Call your agent before the first shift and ask when your state requires workers\' comp. Some require it from the first employee (California), some from the third (Georgia), and Texas leaves it up to most private employers','Ask about employee theft cover (often called crime cover) for cash and stock','Ask the agent the questions below and keep the answers in writing']}
  };
  const WEIGH_RETAIL = WEIGH.map(w => w[0] === 'overlap' ? ['overlap', 'Do the circumstances of the offense overlap with this job? (Theft and closing alone with the cash drawer: likely yes. An old traffic offense and stocking shelves: likely no.)'] : w);
  // For a shop: the policies an agent usually talks through, with no house-cleaning prices (yours depend on your building, sales and payroll).
  const INSURANCE_RETAIL = [
    ['General liability (often in a business owner\'s policy, BOP)', 'Someone else\'s injury in the store (a slip on a wet floor) or property you damage.', 'Your own employees\' injuries, and theft by your employees.'],
    ['Workers\' comp', 'Your employee\'s work injury: medical bills and lost wages.', 'Required in Wisconsin once you have 3 or more employees, or pay $500 or more in wages in a calendar quarter. Price depends on payroll and job type.'],
    ['Employee theft (crime cover)', 'Pays you back when an employee takes cash or stock.', 'Most want proof first, often a police report. Ask what it needs before it pays.'],
    ['Umbrella', 'Extra on top of the others for a big claim.', 'Only kicks in after the others pay their limit.']
  ];
  const AGENT_QS_RETAIL = [
    'What does each policy not cover? Please send the exclusions in writing.',
    'Does my policy cover employee theft of cash or stock? What proof do you need before it pays?',
    'How is workers\' comp priced for this job code, and what will the year-end audit look like?',
    'What changes in price when I add a second or third person?',
    'Are there fees, minimums or a cancellation charge not on this quote?'
  ];

  window.SSHireData = {CHECKED, SRC, LEVELS, STEPS, CAST, QUESTIONS, REFS, INSURANCE, AGENT_QS, WEIGH, VALUABLES, RETAIL, INSURANCE_RETAIL, AGENT_QS_RETAIL, WEIGH_RETAIL};
})();
