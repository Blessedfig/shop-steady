// The app as the neutral referee (Christian, Dec 7 2026). Fixed starter content for referee.js and away.js:
//   RULES      starter house rules, each with the why for the person following it and for the store, and what happens
//              when it's broken. The owner keeps, edits or skips each one; nothing is live until they do.
//   CALLS      kinds of decisions that land on staff (hours cut, raise not now, a rule enforced...), with the questions
//              that make the owner weigh the consequences before deciding.
//   FAIR       the "performance or personal?" questions asked before any write-up.
//   HR_GUIDE   being your own HR in a few plain rules.
//   SITUATIONS what staff ask when the owner is away, and how away.js answers from the owner's limits.
// RULES for this file: plain words, no invented numbers; evidence lives in why-data.js (theme 'fairness').
(function(){
  // [id, area, rule, why for you (the person following it), why for the store, if it's broken]
  const RULES = [
    ['late', 'Time', 'Clock in at your shift start. If you\'ll be more than 5 minutes late, text the person in charge before your shift starts.',
      'A heads-up means nobody is guessing, and a late day stays a small thing instead of a talk.',
      'One person short at opening means a locked door or a line. A text lets someone cover.',
      'First time: a reminder. It keeps happening: a coaching talk with the dates. After that, a written warning.'],
    ['callin', 'Time', 'If you\'re sick, call or text the person in charge at least 2 hours before your shift. No need to give a medical reason.',
      'You get to rest without worrying, and your private health stays private.',
      'Two hours is enough time to find cover or change the hours on the door.',
      'No call, no show: a talk the same week. Twice in a short time: a written warning.'],
    ['swap', 'Time', 'You can swap a shift with someone at your level. Both of you tell the person in charge, and the schedule gets changed in the app.',
      'You can handle life without asking permission for every change.',
      'The schedule stays true, so pay and coverage stay right.',
      'A swap nobody wrote down: the person on the schedule is the one counted.'],
    ['phone', 'Floor', 'Phones stay out of sight when a customer is in the store, unless you\'re using one for work.',
      'Customers see you as the expert they came in for, not someone they\'re interrupting.',
      'In a small store the person at the counter is the store. Attention is what people come in for.',
      'A reminder in private. If it keeps happening: a coaching talk.'],
    ['drawer', 'Money', 'Count the drawer at the start and end of your shift. If it\'s off by more than $5, write it down with what you think happened. Never cover a shortage from your own pocket.',
      'Counting the same way every time means a short drawer is never pinned on you.',
      'Mistakes caught the same day are cheap. Hidden ones grow.',
      'An honest mistake written down: nothing happens. A shortage hidden or not written down: a written warning.'],
    ['discount', 'Money', 'Discounts follow the posted list. Anything else needs the person in charge, or the owner\'s limits in the app.',
      'You never have to decide alone whether someone "deserves" a deal.',
      'Every discount comes out of the margin that pays wages and rent.',
      'A reminder the first time. Discounts for friends or family without OK: a written warning.'],
    // Starter from a working bookstore owner (Dec 10 2026): condition first, then time.
    // Round 6 bot playtest (Dec 10): the odd moments a new person hits alone, with a safe starter answer each.
    // Starters only: the owner keeps, changes or drops each one in Store rules.
    ['bathroom', 'Customers', 'The restroom is staff only. Say kindly: "I\'m sorry, our restroom is staff only." Point to the nearest public one if the store has written where. A small child who can\'t wait, or someone who is unwell: use your judgment, walk them there and back, and write it down.',
      'You have a kind sentence ready, and room to be human when it matters.',
      'A staff-only restroom keeps the back room, stock and cash safe.',
      'Not a discipline rule.'],
    ['agecontent', 'Customers', 'Adults can buy or order any book the store sells. You don\'t have to ask who it\'s for or judge it. If a request feels off, it\'s fine to say "Let me check with the owner and get back to you today," take their name and number, and tap I need the owner.',
      'You never have to be the one who decides what someone else\'s child reads.',
      'The store stays fair to every customer, and the owner makes the hard calls.',
      'Not a discipline rule.'],
    ['wrongchange', 'Money', 'Customer says they got the wrong change: stay calm, don\'t argue, never pay from your own pocket. Up to the make-it-right limit, you may give it now and write it down. More than that: "I\'ll count the drawer at close and call you today." Write their name, number and the amount. At count-out, if the drawer is over by about that amount, the store pays them back.',
      'The drawer count settles it, so it is never your word against theirs.',
      'Customers are treated fairly and the drawer stays honest.',
      'Not a discipline rule, unless it keeps happening: then more cash practice.'],
    ['firstaid', 'Safety', 'Small injury (nosebleed, small cut, a fall that seems fine): get the first-aid kit, put on gloves, hand them what they need, and never give medicine. Clean blood with gloves and paper towels, bag it, wash your hands. Get the person\'s or parent\'s name and number and write what happened. Anything serious, or you\'re not sure: call 911.',
      'You know the first three things to do without thinking.',
      'A written note of what happened protects the person, you and the store.',
      'Not a discipline rule.'],
    ['building', 'Safety', 'Alarm won\'t arm, a lock won\'t lock, or the power or water acts up: never leave the store unlocked. Text the owner and the manager (numbers on Opening alone). Alarm won\'t arm: try once more, following the panel\'s screen; still no, lock every door, write the error it shows, and wait for a reply before you leave. A gas smell: get out and call 911.',
      'You know when to stay, when to leave, and who to tell.',
      'A building left unlocked or unsafe overnight costs far more than a late text.',
      'Not a discipline rule.'],
    // Round 7 (Dec 11): a lost child, a shoplifter, a dead register, a check, a pickup for a friend, a box of used books
    // and a website return had no answer where a new person looked. Starter rules; the owner edits them under Store rules.
    ['lostchild', 'Safety', 'A parent can\'t find their child: act right away, calmly. Ask the child\'s name, age and what they are wearing. Watch the door (or have someone stand there) so no child leaves without their grown-up. Call the child\'s name through the store and check the kids\' section, restrooms and back room. Not found in 5 minutes, or anything feels wrong: call 911. Then text the owner.',
      'You know the first steps without having to think.',
      'Minutes matter, and a store that acts fast keeps families\' trust.',
      'Not a discipline rule.'],
    ['theft', 'Safety', 'You think someone is taking something: stay friendly and safe. Never block, grab, chase, search or accuse anyone. Walk over and offer help ("Can I ring that up for you?"); that alone stops most of it. If they leave, let them go. Write down what was taken, the time and what they looked like, and tell the owner. Any threat or weapon: step away and call 911.',
      'Nobody expects you to be a guard. Your safety comes first.',
      'A book is replaceable; a wrong accusation or an injury is not.',
      'Not a discipline rule.'],
    ['registerdown', 'Money', 'The register or tablet won\'t work (dead, frozen, after a power flicker): check it is plugged in, then hold the power button to restart it. Still down: take cash, or write each sale on paper (title or barcode, price, cash or card, time) to ring in later. Never write down card numbers. Text the owner. Power out completely: close the drawer and stay at the counter.',
      'Customers can still buy, and you have a plan while you wait.',
      'Sales get recorded later instead of lost.',
      'Not a discipline rule.'],
    ['check', 'Money', 'Personal checks: until the owner says otherwise, the store doesn\'t take them. Kindly say: "Sorry, we can\'t take checks. We take cash or card." Offer to hold the item until they can come back. If the owner\'s rule says checks are OK, it will say how (ID, phone number, an amount limit).',
      'You have a kind answer ready, with no guessing.',
      'A bounced check costs the price plus a bank fee.',
      'Not a discipline rule.'],
    ['pickupother', 'Customers', 'Someone picking up an order for someone else: ask whose order it is and the phone number on it, and find it on Customer pickup. If both match, hand it over. A deposit already paid shows on the order ("$5 deposit taken"); they pay only the rest. Name or number doesn\'t match, or it feels off: politely hold it and call the number on the order.',
      'You can say yes quickly when it is clearly fine.',
      'The order reaches the right person and the deposit is counted once.',
      'Not a discipline rule.'],
    ['buyused', 'Stock', 'Someone wants to sell or donate used books: the owner decides what the store buys. Price used books shows which ones the store wants and what it offers (cash or store credit). Don\'t pay cash from the drawer unless the owner\'s rule says you can. Not sure? Thank them, take their name and number and a photo of the box, and tap I need the owner.',
      'You never have to haggle or guess a price.',
      'The store buys only what sells, at prices it can live with.',
      'Not a discipline rule.'],
    ['webreturn', 'Customers', 'A return of something bought on the store\'s website follows the same return rule as the counter. On the register, open Orders, search their name or email, open the order, tap Return, and refund it the way they paid. Can\'t find the order? Take their name, number and the item, and tap I need the owner.',
      'One rule for returns, wherever they bought it.',
      'Website customers get the same fair treatment, and the refund is recorded.',
      'Not a discipline rule.'],
    ['lockout', 'Safety', 'Can\'t get in (key, lockbox or code won\'t work): don\'t force anything. Text the owner and the manager (numbers on Opening alone, which you can read on your phone from outside), and wait somewhere safe. Put a "Opening soon" note on the door if you have one.',
      'Being locked out is never your fault, and you have a next step.',
      'A forced door costs a lock and a day; a late opening costs an hour.',
      'Not a discipline rule.'],
    ['whereorder', 'Customers', '"Where\'s my order?": look them up on Customer pickup (it shows each order and saved request). Ordered but not here yet: "It\'s on its way. I\'ll have the owner call you with a date today," then tap I need the owner (Needed today). Never guess a date.',
      'You have an honest answer, even when you don\'t know the date.',
      'A promised call that happens keeps a customer; a guessed date loses one.',
      'Not a discipline rule.'],
    ['returns', 'Customers', 'Like new or unopened, within 30 days: a full refund the way they paid. Longer than that, or it looks read: store credit. Not sure? Use Need a decision? or ask the owner.',
      'Knowing the rule lets you say yes or no kindly, without calling anyone.',
      'Fair, steady returns keep regulars coming back and stop the few who take advantage.',
      'Not a discipline rule: if you weren\'t sure, write it down and the owner looks at it later.'],
    ['upset', 'Customers', 'If a customer is upset: let them finish, then say "I\'m sorry that happened. Let me see what I can do." Look it up (an order: Customer pickup). Offer what you\'re allowed to (Make something right, in Need a decision?, shows your limit), and promise a call by a set time for the rest. If they\'re rude or threatening, you can step away and text the person in charge.',
      'You\'re never expected to take abuse to make a sale.',
      'Most upset customers stay if they feel heard quickly.',
      'Not a discipline rule. Write down what happened so the owner can follow up.'],
    ['schedule', 'Hours', 'The schedule is posted at least a week ahead. Hours go to who is available, trained for the shift and reliable, in that order.',
      'You can plan your life, and you know what earns more hours.',
      'Steady schedules mean fewer call-outs and less turnover.',
      'If hours have to change, the reason is written down and shown to the person.'],
    ['raise', 'Pay', 'Raises follow the work, not the other way around. Each pay step lists what you can do alone and how steady you\'ve been. Reach the step, keep it up, and the raise comes at your next review, if the store\'s numbers can carry it.',
      'You know exactly what moves your pay, so it\'s never a guessing game, a mood or a favor.',
      'A raise given before the work feels random to everyone, including the person who got it. Tying pay to skills and steadiness keeps it fair and keeps the boss a boss.',
      'Not a discipline rule. If it\'s "not now", you\'re told why and what would change it.']];

  // Decisions that land on a person. ask: the questions the owner answers before deciding. ripple: lib/ripple.js kind.
  const CALLS = {
    hours:{t:'Cut or change someone\'s hours', ic:'⏱️', ripple:'hours',
      ask:['How much does the change save each week, and what does the store lose (coverage, service, them leaving)?', 'Is there a smaller change that does the job?', 'When will you look at it again?']},
    raiseno:{t:'A raise: not now', ic:'💵', ripple:'raise',
      ask:['What would the raise cost each year, with payroll taxes?', 'What would have to be true to say yes (sales, a skill level, a date)?', 'What happens if they leave over it: the cost of hiring and training someone new?']},
    raiseyes:{t:'A raise: yes', ic:'💵', ripple:'raise',
      ask:['What does it cost each year, with payroll taxes?', 'What is it for (a new skill, a review, the market)? Saying it keeps raises fair for everyone.']},
    rule:{t:'Enforce a store rule', ic:'⚖️', ripple:null,
      ask:['Which rule, and what exactly happened (dates, times)?', 'Has anyone else done the same thing? What happened to them?', 'Does the person know the rule? Was it shown to them?']},
    change:{t:'Change a store rule or policy', ic:'📜', ripple:null,
      ask:['What problem does the change fix?', 'Who does it cost something (time, pay, flexibility)?', 'When does it start, and how will everyone hear about it?']},
    other:{t:'Something else that affects staff', ic:'🧭', ripple:null,
      ask:['What are the options, including doing nothing?', 'What does each one cost the store, and what does it cost the people it lands on?', 'When will you look at it again?']}};

  // Performance or personal? Asked one at a time before a warning, a final warning or a separation.
  const FAIR = [
    ['facts', 'What exactly happened? Dates, times, what was seen or said.', 'Facts someone else could check. "Bad attitude" isn\'t a fact; "told a customer \'that\'s not my job\' on 12/3" is.', 'text'],
    ['rule', 'Which store rule or expectation does it break?', 'If there\'s no written rule, the fair first step is writing one and showing it, not a warning.', 'rule'],
    ['same', 'Would you write up anyone else on the team for exactly this?', 'Rules applied to some people and not others are the most common way a fair owner ends up looking unfair.', ['Yes, anyone', 'Not sure', 'No, probably not']],
    ['timing', 'In the last few months, did they complain about something, ask for an accommodation, take leave, report a problem, or have a personal falling-out with you or a manager?', 'Discipline right after any of these can look like payback, even when it isn\'t. The law calls it retaliation.', ['No', 'Yes']],
    ['feel', 'Apart from the work, how do you feel about them right now?', 'Everyone has feelings about people. Naming them is how you keep them out of the decision.', ['Fine, nothing personal', 'Annoyed or frustrated', 'Hurt or let down', 'I don\'t like them much']]];

  // Being your own HR: short, plain rules. Each one is backed in why-data.js (theme 'fairness') or official guidance.
  const HR_GUIDE = [
    ['Write facts, not feelings', 'Dates, times, what was seen or said. Someone who wasn\'t there should be able to picture it.'],
    ['Same rule, same result', 'Before acting, ask what happened the last time someone else did the same thing.'],
    ['Explain the why, even when the answer is no', 'People take bad news far better when the reason is real and told with respect. The reason is what the app keeps for you.'],
    ['Never act on a complaint against you', 'If someone complained, asked for an accommodation or took protected leave, wait, write down only facts, and if you\'re unsure talk to an employment lawyer before any discipline.'],
    ['Same boss every day', 'Be warm, but let pay, hours and discipline follow the written rules, never the mood or the friendship. Switching between friend and boss confuses people more than a steady, kind boss ever does.'],
    ['Raises follow the work', 'Pay for what someone already does, by the pay steps everyone can read. A raise given early, to be nice or to keep someone happy, has nothing to point to and sets the next one up as a negotiation.'],
    ['Know why they\'re here', 'Some people want the work, some want to be part of the place, some want to impress you. Ask early. The ones there to impress you need the work itself to become the reward, or they fade once they have.'],
    ['Cool off before a write-up', 'A day changes nothing about facts, and a lot about feelings. Nothing in a write-up should be news written in anger.'],
    ['Steps, not surprises', 'A talk, then a written warning, then a final warning. Each says what\'s expected and by when.'],
    ['Medical stays out', 'Health papers never go in the HR file or this app. "Can\'t lift over 20 lb until 1/15" is enough for the schedule.'],
    ['When in doubt, ask', 'Wisconsin is an at-will state, but firing for a protected reason is still illegal. The Wisconsin Department of Workforce Development and the EEOC both answer small employers\' questions.']];

  // What staff ask while the owner is away. kind: limit (owner sets a number), rule (a house rule answers it),
  // ask (goes to the person in charge), emergency (call order). lim: the limit key in away settings.
  const SITUATIONS = [
    ['refund', '🧾', 'A customer wants a refund or return', 'limit', 'refund', 'Refunds without a receipt up to'],
    ['discount', '🏷️', 'A customer wants a discount', 'limit', 'discount', 'Discounts up to (%)'],
    ['comp', '🎁', 'Make something right (free item, waive a fee)', 'limit', 'comp', 'Make-it-right up to'],
    ['special', '📚', 'Special order with no deposit', 'limit', 'special', 'Special orders with no deposit up to'],
    ['supplies', '🛒', 'We ran out of supplies (bags, tape, receipt paper)', 'limit', 'supplies', 'Buy supplies up to'],
    ['sick', '🤒', 'I\'m sick, or someone called in', 'rule', 'callin', ''],
    ['upset', '😠', 'A customer is upset', 'rule', 'upset', ''],
    ['early', '🌨️', 'Close early (weather, nobody to cover)', 'close', 'early', ''],
    ['vendor', '📦', 'A vendor or rep is here, or a delivery is wrong', 'ask', '', ''],
    ['money', '💵', 'The drawer is off, or a money question', 'rule', 'drawer', ''],
    ['hurt', '🚑', 'Someone got hurt, fire, break-in, or a threat', 'emergency', '', ''],
    ['firstaid', '🩹', 'A small injury (nosebleed, small cut)', 'rule', 'firstaid', ''],
    ['wrongchange', '🪙', 'A customer says I gave the wrong change', 'rule', 'wrongchange', ''],
    ['whereorder', '📦', '"Where\'s my order?"', 'rule', 'whereorder', ''],
    ['bathroom', '🚻', 'A customer asks to use the restroom', 'rule', 'bathroom', ''],
    ['agecontent', '📕', 'A request that feels off (age, content)', 'rule', 'agecontent', ''],
    ['building', '🔔', 'Alarm, lock, power or water problem', 'rule', 'building', ''],
    ['lockout', '🔑', 'I can\'t get in', 'rule', 'lockout', ''],
    ['lostchild', '🧒', 'A parent can\'t find their child', 'rule', 'lostchild', ''],
    ['theft', '🕵️', 'I think someone is stealing', 'rule', 'theft', ''],
    ['registerdown', '🖥️', 'Register, tablet or card reader won\'t work', 'rule', 'registerdown', ''],
    ['check', '✍️', 'A customer wants to pay by check', 'rule', 'check', ''],
    ['pickupother', '🤝', 'Someone picking up for a friend', 'rule', 'pickupother', ''],
    ['buyused', '📦', 'Someone wants to sell us used books', 'rule', 'buyused', ''],
    ['webreturn', '🌐', 'A return of a website order', 'rule', 'webreturn', ''],
    ['other', '❓', 'Something else', 'other', '', '']];
  // Pay steps: what earns each step, from the app's own numbers. tasks = everyday tasks at "I can do it" (skills.js
  // level 3+), teach = tasks at "I can teach it" (level 4), ontime = % on time over 90 days, weeks = weeks on the team.
  // No dollar amounts here (staff read this); the owner keeps amounts on the Team pay screen.
  const PAY_STEPS = [
    {id:'s1', t:'Starting', tasks:0, teach:0, ontime:0, weeks:0, note:'Learning the basics with someone beside you.'},
    {id:'s2', t:'Step 2', tasks:3, teach:0, ontime:90, weeks:8, note:'Opens or closes, counts the drawer and checks in a delivery alone.'},
    {id:'s3', t:'Step 3', tasks:5, teach:0, ontime:90, weeks:26, note:'Runs a shift alone, handles the odd cases.'},
    {id:'s4', t:'Lead', tasks:6, teach:2, ontime:95, weeks:40, note:'Trains others and is trusted to be in charge.'}];
  const LIMIT_DEFAULTS = {refund:25, discount:10, comp:15, special:40, supplies:40, early:'ask'};

  window.SSReferee = {RULES, CALLS, FAIR, HR_GUIDE, SITUATIONS, LIMIT_DEFAULTS, PAY_STEPS};
})();
