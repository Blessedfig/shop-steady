// Turning down flirting and personal asks kindly (Christian, Dec 11 2026): "For advances, I deal with them, it's
// hard, do some research on balancing or thwarting those while keeping the customer happy." Bot playtest: a 15-year-old
// staff persona got stuck when a man kept asking for her number.
//   advances  staff (At the counter): a five-step ladder from a light redirect to asking them to leave, warm words for
//             each, lines to avoid, extra rules when the person asked is under 18, and the owner's side (step in, log,
//             trespass notice). Linked from Need a decision? > Someone is making me uncomfortable.
// Evidence graded in evidence-data.js topic 'safety' (rows below, concatenated there). Law checked Dec 11 2026.
// RULES: warm to the person, a wall on the ask. A minor never works the ladder alone. Never touch or block anyone;
// police do the removing.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-11';
  const U = {
    refuse: 'https://www.bauer.uh.edu/vpatrick/docs/dontversuscant.pdf',
    mn: 'https://mn.gov/admin/assets/0150_Boundary%20Settting%20Phrases%20in%20the%20Public%20Sector_tcm36-759863.pdf',
    eeoc: 'https://www.venable.com/insights/publications/2025/09/the-customer-isnt-always-right-employer-liability',
    sydney: 'https://sydney.edu.au/news-opinion/news/2024/06/07/sexual-harassment-rife-in-retail-work.html',
    totc: 'https://talesofthecocktail.org/when-customers-hit-on-the-bartenders/',
    s94313: 'https://docs.legis.wisconsin.gov/document/statutes/943.13(1m)',
    s948075: 'https://docs.legis.wisconsin.gov/statutes/statutes/948/075',
    s813125: 'https://www.womenslaw.org/laws/wi/statutes/813125-harassment-restraining-orders-and-injunctions'
  };

  // [id, topic, claim (plain words), source label, url, year, design, n, effect, grade, fit, seen, uses]
  const ROWS = [
    ['patrick2012', 'safety', 'People who refused a temptation by saying "I don\'t" stuck with it more often than people who said "I can\'t", and "I don\'t" refusals came across as more convincing to others.', 'Patrick & Hagtvedt, Journal of Consumer Research, 2012', U.refuse, 2012, 'Experiments', 'Several studies, students and adults', '"I don\'t" beat "I can\'t"', 'some', 'partly', 'full paper', 'lesson:advances'],
    ['mnboundary', 'safety', 'Set a boundary respectfully but firmly, with "I" statements and a calm, neutral tone; repeat it calmly instead of escalating; practice the phrases ahead of time; step away or get help if it becomes unsafe.', 'State of Minnesota, Boundary-setting phrases in the public sector', U.mn, 2024, 'Government workplace guidance', 'n/a', 'Advisory', 'official', 'partly', 'full guide', 'lesson:advances'],
    ['eeoc3p', 'safety', 'An employer can be liable for a customer harassing an employee if it knew or should have known and didn\'t take immediate, appropriate corrective action. Most federal circuits follow this; policies and training should name customers.', 'Venable LLP on EEOC rules and Bivens v. Zep (6th Cir. 2025), Sept 2025', U.eeoc, 2025, 'Legal summary of federal regulation and case law', 'n/a', 'Employer must act once it knows', 'official', 'direct', 'full article', 'lesson:advances'],
    ['sydney2024', 'safety', 'Up to half of women and one in four men in retail have been sexually harassed at work; young women under 25 are targeted most. Workers want reporting that is safe and want to hear what happened after they report.', 'University of Sydney retail harassment study, June 2024', U.sydney, 2024, 'Review of 4 surveys + interviews and focus groups', '56 workers and managers (plus surveys)', 'Up to 50% of women', 'some', 'partly', 'news release', 'lesson:advances'],
    ['totc2019', 'safety', 'Bartenders who get hit on rely on a coworker taking over, being able to call the owner or a manager without losing standing, a written no-tolerance policy, and banning repeat harassers. Staying polite matters because other guests are watching.', 'Tales of the Cocktail, When customers hit on the bartenders', U.totc, 2019, 'Trade article with practitioner interviews', 'A few bartenders and owners', 'Not measured', 'thin', 'partly', 'full article', 'lesson:advances'],
    ['wis94313b', 'safety', 'Entering or staying on someone else\'s land after the owner or occupant said not to is a Class B forfeiture. Notice can be given in person, out loud or in writing.', 'Wis. Stat. 943.13(1m)', U.s94313, 2026, 'State statute', 'n/a', 'Trespass after notice', 'official', 'direct', 'official page, Dec 11 2026', 'lesson:advances'],
    ['wis948075', 'safety', 'Using a phone or computer to contact someone believed to be under 16, intending sexual contact, is a Class C felony.', 'Wis. Stat. 948.075', U.s948075, 2026, 'State statute', 'n/a', 'Felony', 'official', 'direct', 'official page, Dec 11 2026', 'lesson:advances'],
    ['wis813125', 'safety', 'A person who is repeatedly harassed can ask the circuit court for a harassment restraining order.', 'Wis. Stat. 813.125 (WomensLaw summary)', U.s813125, 2026, 'State statute (summary)', 'n/a', 'Court order available', 'official', 'direct', 'full page', 'lesson:advances']
  ];

  const L = {
  advances: {ch:'counter', ic:'🙅', t:'When a customer flirts or asks for your number', min:4, who:'staff',
    now:'Most people who flirt at a counter take a light hint and keep shopping. You can be warm to the person and still give nothing on the ask, and you never have to handle it alone.',
    tip:'Asked for your number or a date? Smile and say: "I don\'t give that out at work, but I\'m glad you come in. Can I ring that up for you?" Same words again if they push.',
    short:['Be warm to the person and firm on the ask. Turn it back to books first. If they ask again, say a plain no as a rule ("I don\'t date customers"), not a feeling, so it isn\'t about them. If they keep at it, say the same words again instead of explaining: every reason is something to argue with.',
      'Every no ends with a normal store sentence, like "Want me to set that one aside for you?" That\'s what lets a regular stay a regular. If they push past the third try, it isn\'t yours anymore: get the owner or a manager. Under 18? Get an adult the first time anyone asks for your number, socials or when you get off.'],
    steps:['Turn it back to books: "Ha, that\'s kind of you. Were you after the next one in that series?"',
      'Asked again, or asked for your number? A kind, clear no: "I don\'t give that out at work, but I\'m glad you come in. Let me ring that up for you."',
      'Still pushing? Same words, slower and calmer: "Like I said, I don\'t. Anything else I can find for you?" No new reasons.',
      {t:'Third push, or they hang around the counter? Get the owner or a manager now. They take it from here.', href:'#/away/uncomfortable'},
      'Under 18? Skip to the step above the first time anyone asks your age, number, socials, school or when you get off.',
      'Touching, sexual comments or following you: you can ask them to leave, and call for help if they won\'t. A threat, or you feel unsafe: don\'t ask, get away from them and call 911 first.',
      {t:'Afterward, write down what happened: when, their exact words, what you said, how it ended.', href:'#/incidents'}],
    roles:{staff:'Use the words, keep the counter between you, and hand it off any time. Handing it off never gets you in trouble.',
      lead:'If a coworker says your code phrase ("Can you check on the Pell order?"), come right away and take over.',
      manager:'Talk to the customer yourself, quietly and briefly. Then tell the staff member what you did.',
      owner:'Once staff tell you, it\'s yours to act on. Give a trespass notice to anyone who pushes after being told, and to any adult who asks a minor for contact twice.'},
    deep:[
      {t:'The ladder', table:[['Step','When','What to say'],
        ['1. Redirect','A compliment, a "you single?", a first ask','"Ha, that\'s kind of you. So were you after the next one in that series?"'],
        ['2. Kind, clear no','They ask again or ask for a number','"I don\'t date customers, but I\'m real glad you come in. Let me ring that up for you."'],
        ['3. Same words again','They argue, bargain, or try "just coffee"','"Like I said, I don\'t. Anything else I can find for you today?"'],
        ['4. Name it','Third push, personal comments, hanging around','"I need you to drop that. You\'re welcome here to shop, but that\'s not okay." Get the owner or a second person.'],
        ['5. Ask them to leave','Touching, following, a minor targeted, or step 4 ignored (a threat or feeling unsafe: get away and call 911 first, don\'t ask)','"I\'m asking you to leave for today. You can come back when you can keep it to books." Then: "You need to go now, or I\'ll call the police."']]},
      {t:'Lines that help', list:['Number asks: "Our store page is the best way to reach us. Here\'s a bookmark with it."','Gifts or notes: "That\'s thoughtful, but I can\'t take gifts from customers."','Social media: "I keep my personal stuff private. Follow the store though!"','Lingering: "I\'ve got work to catch up on, so I\'ll let you browse."']},
      {t:'Lines to skip', list:['"I have a boyfriend" or "I\'m married": it makes someone else the only reason, and invites "they don\'t have to know." "I don\'t date customers" is true for everyone.','Long apologies or reasons: each one is a door to argue through.','Laughing along to keep the peace: it reads as "maybe later."','Calling them out in front of a line at steps 1 to 3: quiet lets them save face and come back to shop.']},
      {t:'Under 18 on staff', p:['A minor never works this ladder alone. The only job is one line and a step back: "I can\'t help with that. Let me get the owner." Then go to the back or call. No minor closes alone or takes a customer to the basement. The owner tells the customer to stop and leave for the day, tells the parent the same day, and calls police if an adult asks a minor to meet, offers rides or gifts, follows them, or messages them online.']},
      {t:'Keeping the customer', p:['Greet them like any regular next visit. Don\'t bring it up and don\'t go cold: that tells them the line was about the ask, not them. Give them somewhere to put the attention instead, like a special order or the next book in a series. The few you lose by holding the line are usually the ones who would have kept pushing, and they cost you staff and other customers.']},
      {t:'Banning someone in Wisconsin', p:['Telling someone in person or in writing not to come back is legal notice. Coming back after that is trespass, a Class B forfeiture. Put it in writing with the date and give police a copy. If it keeps happening, the person being bothered can ask the county court for a harassment restraining order, and the incident log is what makes that possible.']}],
    ev:[['Saying "I don\'t" holds better, and sounds more convincing, than "I can\'t".', 'Patrick & Hagtvedt, 2012', U.refuse, 'some'],
      ['Be respectful but firm, keep a neutral tone, and repeat calmly instead of escalating; get help if it becomes unsafe.', 'State of Minnesota boundary-setting guide', U.mn, 'official'],
      ['An employer that knew or should have known about customer harassment and didn\'t act can be liable.', 'EEOC rules (Venable summary, 2025)', U.eeoc, 'official'],
      ['Young women in retail are harassed most, and workers stop reporting when they never hear the outcome.', 'University of Sydney retail study, 2024', U.sydney, 'some'],
      ['Bartenders rely on a coworker taking over and an owner who backs them; polite and calm looks good to everyone else.', 'Tales of the Cocktail', U.totc, 'thin'],
      ['Staying or coming back after being told to leave is trespass, a forfeiture.', 'Wis. Stat. 943.13(1m)', U.s94313, 'official'],
      ['Contacting someone believed under 16 by phone or computer for sex is a felony.', 'Wis. Stat. 948.075', U.s948075, 'official'],
      ['Repeated harassment can get a court restraining order.', 'Wis. Stat. 813.125', U.s813125, 'official']],
    links:[['Someone is making me uncomfortable','#/away/uncomfortable'],['Incidents and trespass','#/incidents'],['Asking someone to leave','#/lesson/askleave']],
    unsure:['There\'s little research on turning down flirting while keeping a sale. The words follow the evidence on refusals and boundary setting, plus common bar and retail practice.']}
  };

  const VOICE = {
    advances:['margot', 'Warm face, closed door. "I don\'t date customers" is a rule, and nobody argues with a rule for long.']
  };
  const ST = {official:'official rules', strong:'strong evidence', some:'some evidence', thin:'thin evidence'};
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    l.deep.push({t:'The research and the rules behind it', list:l.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + ST[st] + ')')});
    B.lessons[k] = l;
  });

  window.SSAdvancesLearn = {
    'lesson:advances': {exec:['Warm to the person, firm on the ask.','Say a rule: "I don\'t date customers."','Repeat the same words; no reasons.','End with a normal store sentence.','Third push or a minor asked: get the owner.'],
      simple:[{t:'Smile. Talk about the book.'},{t:'Asked again? Say: I don\'t give that out at work.'},{t:'Asked again? Say the same words.'},{t:'Still going? Get the owner or a manager.'},{t:'Under 18? Get an adult right away.'},{t:'Write down what happened.'}]}
  };

  B.learnAt = B.learnAt || {};
  B.learnAt.incidents = [...new Set([...(B.learnAt.incidents || []), 'advances'])];
  window.SSAdvancesData = {checked:CHECKED, lessons:Object.keys(L), rows:ROWS};
})();

// Sitcom cold open (sitcom.js), PENDING until drawn and checked (PURPOSE RULE: it shows step 2 and the hand-off).
(function(){
  const SC = window.SSSitcomData; if (!SC) return;
  const SCN = {
    'lesson:advances': {ep:'Just Coffee', trope:'The regular who asks one time too many', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-advances-1',
        feel:{june:'warm smile, steady: sliding a book across the counter to an off-panel customer, body already turned to the register', walt:'coming from the back room, friendly but square-shouldered, ready to take over'},
        say:[['june','I don\'t date customers, but I\'m glad you\'re here. Next one in the series?', 28], ['walt','Everything good up here, June? I\'ve got this one.', 72]],
        numbers:{head:'Four kind steps before anyone gets asked to leave.', unit:'steps',
          rows:[['good','Friendly steps on the ladder (redirect, rule, repeat, hand off)',4],['bad','Times a minor on staff handles it alone',0]],
          note:'"I don\'t" holds better than "I can\'t" (Patrick & Hagtvedt, 2012).',
          src:[['Patrick & Hagtvedt, 2012','https://www.bauer.uh.edu/vpatrick/docs/dontversuscant.pdf']]},
        learn:'Say a rule, not a reason, and end on a normal store sentence, because a kind no with a way back keeps the customer and the boundary.', step:2}]}
  };
  Object.assign(SC.SCENES, SCN);
  Object.values(SCN).forEach(e => e.scenes.forEach(s => { if (!SC.ART.includes(s.art) && !SC.PENDING.includes(s.art)) SC.PENDING.push(s.art); }));
})();
