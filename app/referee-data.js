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
    ['returns', 'Customers', 'Like new or unopened, within 30 days: a full refund the way they paid. Longer than that, or it looks read: store credit. Not sure? Use Need a decision? or ask the owner.',
      'Knowing the rule lets you say yes or no kindly, without calling anyone.',
      'Fair, steady returns keep regulars coming back and stop the few who take advantage.',
      'Not a discipline rule: if you weren\'t sure, write it down and the owner looks at it later.'],
    ['upset', 'Customers', 'If a customer is upset, listen, say sorry it happened, and offer what you\'re allowed to. If they\'re rude or threatening, you can step away and call the person in charge.',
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
