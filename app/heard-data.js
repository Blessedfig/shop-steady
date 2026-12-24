// Hearing people out: the fixed lists and the plain rules behind Team voice (heard.js). No AI and no screen in here,
// so a store that runs without AI sorts posts exactly this way, and tests/heard-test.js can check it in Node.
//   TOPICS    what a post is about, found from its words
//   SERIOUS   what never gets sorted, scored or sent to an AI: a person reads it as it was written
//   OUTCOMES  the answers a manager can give; every one needs a reason in the store's own words
//   OUTSIDE   offices outside the store (checked against their own pages on CHECKED)
//   weigh()   what to do with one post, with the reasons; it suggests, a person decides
//   patterns() the same thing said by different people, across many posts
// Owner's rules (Christian, Dec 24 2026): hear people out even when the answer is no, and be honest that many ideas
// aren't good ones. Learning and record keeping, not legal advice.
(function () {
  const CHECKED = '2026-12-24';

  const TOPICS = {
    schedule: {
      ic: '📅',
      t: 'Schedule and hours',
      re: /\b(schedul\w*|shifts?|closing|opening|alone|breaks?|lunch|days? off|time off|weekends?|saturdays?|sundays?|hours|short.?staffed|cover(age)?)\b/gi,
    },
    pay: {
      ic: '💵',
      t: 'Pay',
      re: /\b(pay|paid|raises?|wages?|tips?|overtime|paycheck|bonus(es)?|underpaid)\b/gi,
    },
    customers: {
      ic: '🙋',
      t: 'A kind of customer',
      re: /\b(customers?|people who|shoppers?|browsers?|kids|parents|teens?|haggl\w*|rude|returns?|refunds?|complain\w*|entitled)\b/gi,
    },
    equipment: {
      ic: '🔧',
      t: 'Something broken or missing',
      re: /\b(broken?|breaks down|stuck|jams?|jammed|printer|scanner|register|ipad|tablet|computer|wifi|door|light(s|ing)?|heat|cold|stool|ladder|cart|leak\w*|slow)\b/gi,
    },
    stock: {
      ic: '📦',
      t: 'Stock and orders',
      re: /\b(stock|shel(f|ves)|orders?|ordering|vendors?|deliver(y|ies)|box(es)?|out of|sold out|restock\w*|displays?|prices?|pricing)\b/gi,
    },
    steps: {
      ic: '🧭',
      t: 'How we do things',
      re: /\b(checklists?|steps?|rules?|polic(y|ies)|training|train|confus\w*|unclear|nobody told|no one told|pointless|waste of time|twice|paperwork|app)\b/gi,
    },
    people: {
      ic: '👥',
      t: 'Working together',
      re: /\b(cowork\w*|co-work\w*|team|manager|boss|owner|lazy|attitude|slack\w*|never helps|does nothing|always late|(shows?|showed) up late|gossip\w*|respect|unfair|favou?rites?|favou?ritism)\b/gi,
    },
    other: { ic: '💬', t: 'Something else', re: null },
  };

  // Order matters: the first match wins. These lean toward catching too much. The person sees the match before
  // sending and can say "it isn't that", so a false catch costs one tap and a missed one could cost much more.
  // Each kind is a list of phrases, so a new one is one line. The server checks with this same list (hear-out).
  const any = (...parts) => new RegExp('\\b(' + parts.map(p => p.source).join('|') + ')\\b', 'i');
  const BODY =
    /(own )?(leg|thigh|knee|back(?! ?(room|door|pack|stock|order))|butt|ass|behind|chest|breasts?|boobs?|waist|hips?|shoulders?|arms?|hands?|hair|face|neck|body|stomach)/
      .source;
  const RAISED =
    /(complain\w*|report\w*|spoke up|speaking up|said (something|no)|told (on )?(someone|the (owner|manager)|hr|osha)|asked (about|for) (my|our|a break|breaks|overtime|pay)|call(ed|ing) (in sick|osha|the state)|turn(ed|ing) (him|her|them) down)/
      .source;
  const SERIOUS = {
    threat: {
      t: 'A threat or violence',
      re: any(
        /threat(en\w*|s)?|stalk\w*|follow(ed|s|ing) (me|her|him|us)|(has|had|have|brought|pulled|carries|waved) (out )?(a |his |her )?(gun|knife)/,
        /punch(ed|es|ing)?(?! (hole|card|clock|list|in|out|up)) (me|her|him|someone|us)|punched|punches|hit(s|ting)? (me|her|him|us)(?! (up|that|with an? (idea|discount|price)))|shov(ed|es|ing)( (me|her|him))?|push(ed|es|ing) (me|her|him)(?! to )/,
        /assault\w*|attack(ed|s|ing)? (me|her|him|us)|slap(s|ped|ping)? (me|her|him)|kick(ed|s|ing)? (me|her|him)(?! out)|chok(ed|es|ing) (me|her|him)|sp(it|at) (on|at) (me|her|him|us)/,
        /hurt me|(will|would|going to|gonna|wants? to|he'll|she'll|they'll) (hurt|kill|hit|beat|get) (me|her|him|us)(?! (a|the|some|more|to)\b)|beat (me|her|him) up/,
        /th(rew|rows?|rowing) [^.!?]{1,30} at (me|her|him|us)|wait(s|ed|ing) (for me )?(outside for me|by my car|at my car|in the parking lot|for me (outside|after))/,
        /(scared|afraid|terrified) (of (him|her|them|my (boss|manager|coworker))|to (come|go|be|work|close|open|walk)\b)|corner(ed|s|ing) (me|her|him)|trapp(ed|ing) (me|her|him)|block(ed|s|ing) (my way|me in|me from leaving)|wouldn'?t let me (leave|go|out)/,
      ),
    },
    harass: {
      t: 'Harassment',
      re: any(
        /harass\w*|sexual\w*|grop(e|es|ed|ing)|handsy|bully|bullie[sd]|bullying|belittl\w*|humiliat\w*|intimidat\w*/,
        new RegExp(
          '(touch|grab|rub|squeez|pinch|strok|tickl|slap|smack|kiss|massag|caress)\\w* ((me|her|him)\\b|(my|her|his) ' +
            BODY +
            ')',
        ),
        new RegExp(
          '(hands?|arms?) (is |are |was |were )?(on|up|down|around|all over) (me\\b|my ' +
            BODY +
            '|(her|him)\\b(?! ' +
            '(desk|box|cart)))',
        ),
        /keeps? (his|her|their) hands (off|to)|brush(es|ed|ing)? (up )?against me|hug(s|ged|ging) me|stands? (way )?too close(?! to (the|a|each))|in my personal space|looks? me up and down/,
        /(star(es?|ed|ing)|leer(s|ed|ing)?|look(s|ed|ing)?) (at|down) my (chest|breasts?|boobs?|butt|ass|body|legs|shirt)|(keeps?|won'?t stop|always) (staring|leering) at (me|her)/,
        /creep(s|ed|ing)? (me|on)|a creep|(is|was|he's|so|really) creepy|creepy (guy|man|dude|customer|coworker|boss|manager|text|message)s?|inappropriate(ly)?|came on to me|comments? (about|on) my (body|looks|chest|butt|legs|figure)/,
        /makes? (me|us|her|him) (feel )?(so |really |very )?uncomfortable|uncomfortable around|(feel|felt|feeling|i'?m|i am|i was|gets?|got) (so |very |really |kind of |a bit )?uncomfortable(?! (chair|stool|shoe|stand|sitting|in th))/,
        /ask(s|ed|ing)? (me|her|him) out(?! (to|of) (the )?(back|front|store|shop|dock|truck))|ask(s|ed|ing)? me (on|for) (a )?dates?|hit(s|ting)? on (me|her|him|us|the|every|staff)|flirt\w*|want(s|ed)? to (sleep with|hook up with|date) (me|her)|go home with (him|her|me)|(won'?t|doesn'?t|wouldn'?t) take no for an answer/,
        /ask(s|ed|ing)? for my (phone |cell )?number|(keeps?|kept|won'?t stop|always|constantly) (text|messag|dm|email)\w* me(?![^.!?]{0,40}\b(shifts?|cover|schedule|orders?|come in|stock|vendors?)\b)|(texts?|texted|messages?|messaged|calls?|called) me (late )?at night/,
        /won'?t (leave me alone|stop (bothering|following|calling|asking me out))|call(s|ed|ing)? (me|her|him) (a |an )?(bitch|slut|whore|sexy|babe|baby|honey|hottie|stupid|idiot|retard\w*|names)|dirty (jokes?|pics?|pictures? (of|to)|texts?|comments?)|dick pics?|nudes|porn/,
        /(boss|manager|owner|supervisor|lead|he|she) (always |keeps? |just )?(yell|scream|swear|curs)\w* (at|in) (me|us|my face)|(screams?|screamed|screaming) (at me|in my face)/,
      ),
    },
    unfair: {
      t: 'Treated unfairly for who I am, or for speaking up',
      re: any(
        /racis\w*|racial|slurs?|sexis\w*|discriminat\w*|homophob\w*|transphob\w*|pregnan\w*|disabilit(y|ies)/,
        /because (i'?m|i am) (a |an )?(woman|girl|man|guy|black|white|brown|hispanic|latin\w|mexican|native|asian|gay|lesbian|trans|muslim|jewish|christian|catholic|pregnant|old|too old|disabled|deaf|an immigrant)/,
        /(makes?|made|making) fun of (my|her|his) (accent|skin|religion|hair|weight|english|disability|stutter)/,
        /retaliat\w*|got back at me|(getting|gets) back at me/,
        // paid back for speaking up
        new RegExp(
          '(cut|cuts|cutting|took|taking|lost|slash\\w*|punish\\w*|fired|demoted|wr(ote|itten|ites?) (me )?up|moved|suspended|ignor\\w*|bad shifts?|worst shifts?)[^.!?]{0,40} (because|after|since|for|when) (i |me |we )?' +
            RAISED,
        ),
        new RegExp(
          '(ever since|since|after) i ' +
            RAISED +
            '[^.!?]{0,50}(cut|fewer|no|worst|bad|less|took|lost|punish\\w*|ignor\\w*|fired|treat\\w*|mean|cold)',
        ),
        /(fire|fired|lose my job|cut my hours)[^.!?]{0,20} if (i|we) (tell|say|told|said|report|complain|talk|speak|ask|don'?t)|if (i|we) (tell|say|report|complain|talk|speak up)[^.!?]{0,40}(fire|fired|lose my job|cut my hours)/,
        /told (me |us )?(not to|to not|never to) (tell|report|say|talk|complain)|told (me|us) to keep (my|our|quiet)|(can'?t|not allowed to|aren'?t allowed to) (talk|speak) about (our |my |the )?(pay|wages|tips)|keep my mouth shut/,
      ),
    },
    danger: {
      t: 'Someone could get hurt',
      re: any(
        /unsafe|dangerous|hazard\w*|injur\w*|(got|get|gets|be|been) hurt|gas smell|smell(s|ed)? (of |like )?gas|smoke|sparks?|sparking|electrocut\w*|shock(s|ed) (me|you|us|people)|mold|asbestos|concussion|bleeding/,
        /(don'?t|didn'?t|doesn'?t|never|not) (feel )?safe(?! (code|key|count|drop))|isn'?t safe|carbon monoxide|(bare|exposed|frayed|live) (wir\w*|cords?)|(caught|catch|on) fire(?! sale)(?! right now)|started a fire/,
        /(fire|emergency|back) (exit|door) (is |was |gets? |keeps getting )?(blocked|locked|chained)|block(ed|s|ing) (the )?(fire |emergency )?exit|blocked exit|fire exit/,
        /(i|he|she|they|someone|customer|kid|lady|man) (almost |nearly |just )?(fell|slipped|tripped)(?! (behind|asleep|for|in love|apart|through|my mind|out of))|passed out|faint(ed|ing)|heat ?stroke/,
        /(broken|wobbly|shaky|bad) ladder|ladder (is |was |looks )?(broken|cracked|wobbl\w*|shaky|about to)|(cut|broke|burn(ed|t)|smashed|crushed|sprained|hurt) my (hand|finger|arm|wrist|leg|knee|ankle|foot|toe|head|back|shoulder|face|nose)|cut myself/,
        /drunk|(came in|shows? up|showed up|working) (high|wasted)/,
      ),
    },
    wages: {
      t: 'Pay that is missing or wrong',
      re: any(
        /(hours|check|paycheck|punches) (don'?t|doesn'?t|didn'?t) (match|add up)|not (been |getting |get )?paid|(don'?t|doesn'?t) (get )?paid (for|until|on time|overtime)|never (got |been |get )?paid|didn'?t (get )?(paid|pay (me|us))|(wasn'?t|haven'?t been|hasn'?t|won'?t|doesn'?t|refus\w* to) (paid|pay (me|us))|unpaid|off the clock|wage theft|under the table|below minimum wage|less than minimum wage/,
        /(missing|short|wrong|late) (pay|paycheck|check)(?! ?(in|out))|(missing|short|wrong) (my )?hours on my (check|pay\w*)|(pay|paycheck|my check) (is|was|came) (up )?(short|wrong|late|missing)|(pay)?check bounced|shorted (me|my|us)/,
        /(took|takes?|taking|deduct\w*|dock\w*)[^.!?]{0,30} (out of|from) (my|our) (pay|check|paychecks?|wages|tips)|dock(ed|s|ing)? (me|my|our)/,
        /(took|takes?|taking|kept|keeps?|keeping|pocket\w*|skimm?\w*|stole|steals?) (some of |all of |all |part of )?(my|our|the|her|his) tips?|(my|our) tips? (is|are|were|was|went|go) (missing|gone|short|to (him|her|the (owner|manager)))/,
        /(didn'?t|never|haven'?t|still (don'?t|waiting)) (get|got|gotten|see|seen|receive\w*|have|for) (any of |all of )?(my|our) (tips|pay|paycheck|check|overtime|wages|last check)/,
        /(owes?|owed) (me|us) (money|pay|hours|overtime|tips|wages|\$?\d+|for|a (check|paycheck|week|day))|(no|without) (overtime pay|pay)|work(ed|ing|s)? (for free|without pay|(before|after) (i )?clock\w*|through (my |our )?(breaks?|lunch(es)?))/,
        /clock(ed)? out (and|but|then|before)[^.!?]{0,20} work\w*|(made|makes?|told|tells|asked) (me|us) (to )?(clock out|work after)|(chang|edit|shav|eras|delet)\w* (my|our) (time ?cards?|time ?sheets?|punch\w*|clock)|shav\w* (my )?(hours|time)/,
      ),
    },
    theft: {
      t: 'Stealing, or being told to do something wrong',
      re: /\b((takes?|took|taking|pocket(s|ed|ing)?|put(s|ting)?) (\w+ )?(money|cash|twenties|a twenty|bills?|books|merchandise|stuff|product) (from|out of|in|home|without)|pocket(s|ed|ing) (the )?(cash|money|sales?)|(not|without|isn'?t|doesn'?t|never) (ringing|ring|rings) up (her|his|their) \w+|(not|without|isn'?t|never) (ringing|ring|rings) (it|them|things|sales|stuff|people|customers|friends)( up)?|(changes?|changed|changing) (the )?(numbers|counts?|books|records|receipts?)|(told|asked|made) (me|us) (to )?(lie|sign|void|not (tell|say|report)|cover|fake|delete)|(fake|phony) (refunds?|returns?|voids?|discounts?)|refund(s|ed|ing)? (to )?(his|her|their) own card|steal(s|ing)?|stole|embezzl\w*|skimming|fraud\w*|told me to lie|asked me to lie|fake (the )?(numbers|receipts?|records?))\b/i,
    },
    self: {
      t: 'You, right now',
      re: any(
        /kill(ing)? myself|suicid\w*|end(ing)? my (own )?life|hurt(ing)? myself|cutting myself|self.?harm\w*|don'?t want to (live|be alive|be here anymore|wake up)|better off dead|want(ed)? to die(?! (of|from|laughing))/,
      ),
    },
  };

  const OUTCOMES = {
    doing: { t: "Yes, we're doing it", chip: 'calm', start: "You're right. Here's what we're changing: " },
    trying: { t: 'Trying it first', chip: 'calm', start: "Let's try it and see. We'll know it worked if ", again: 14 },
    talk: { t: "Let's talk about it", chip: 'amber', start: "I'd like to hear more. I'll find you on " },
    notnow: { t: 'Not now', chip: 'amber', start: 'Not now, because ', again: 60 },
    no: { t: "No, and here's why", chip: 'grey', start: "I hear you. We're not changing this, because " },
  };

  const OUTSIDE = [
    {
      t: 'Harassment or being treated differently because of who you are',
      who: 'Wisconsin Equal Rights Division, (608) 266-6860. You have 300 days from when it happened.',
      wi: true,
      url: 'https://dwd.wisconsin.gov/er/civil-rights/discrimination-employment',
    },
    {
      t: 'The same, federal',
      who: 'EEOC, 1-800-669-4000.',
      url: 'https://www.eeoc.gov/small-business-fact-sheet-harassment-workplace',
    },
    {
      t: 'Something unsafe',
      who: 'OSHA, 1-800-321-6742. You can ask them to keep your name private. If someone punishes you for reporting, you have 30 days to tell OSHA.',
      url: 'https://www.osha.gov/workers',
    },
    {
      t: 'Punished for talking about pay or working conditions',
      who: 'National Labor Relations Board. Their page says who is covered.',
      url: 'https://www.nlrb.gov/about-nlrb/rights-we-protect/the-law/employees/concerted-activity-0',
    },
    {
      t: 'Pay that is missing or wrong',
      who: 'Wisconsin Equal Rights Division, (608) 266-6860.',
      wi: true,
      url: 'https://dwd.wisconsin.gov/er/laborstandards/complaintprocess.htm',
    },
  ];

  // What a manager needs to know before answering, with the official page behind each line.
  const LAW = [
    [
      "Pay and working conditions are special. Staff who raise them together, or for each other, are often protected by federal labor law, even when they say it rudely. You can say no to the request. You can't punish the asking, threaten over it, or tell people not to discuss pay.",
      'NLRB: concerted activity',
      'https://www.nlrb.gov/about-nlrb/rights-we-protect/the-law/employees/concerted-activity-0',
    ],
    [
      'The federal labor board takes retail stores that sell $500,000 a year or more. A smaller store may fall outside it, but Wisconsin has its own rules against punishing wage complaints, so treat every one the same way.',
      'NLRB: who is covered',
      'https://www.nlrb.gov/about-nlrb/rights-we-protect/the-law/jurisdictional-standards',
    ],
    [
      "Harassment: look into it promptly and fairly, and stop it early. Don't promise full secrecy. Say you will keep it as private as you can. Whoever is accused can't be the one who looks into it.",
      'EEOC: small employers',
      'https://www.eeoc.gov/laws/guidance/questions-answers-small-employers-employer-liability-harassment-supervisors',
    ],
    [
      'Safety: nobody can be fired, demoted or moved for reporting a hazard.',
      'OSHA: worker rights',
      'https://www.osha.gov/workers',
    ],
  ];

  // ---------- reading one post ----------
  const count = (re, text) => (re ? (String(text).match(re) || []).length : 0);
  function topicOf(text) {
    let best = 'other',
      most = 0;
    for (const k in TOPICS) {
      const n = count(TOPICS[k].re, text);
      if (n > most) {
        most = n;
        best = k;
      }
    }
    return best;
  }
  function seriousOf(text) {
    const s = String(text || '').replace(/[’‘]/g, "'");
    if (SERIOUS.self.re.test(s)) return 'self';
    for (const k in SERIOUS) if (SERIOUS[k].re.test(s)) return k;
    return null;
  }
  // Pay, hours, safety and how people are treated: often protected talk, so the answer card carries a caution.
  const careful = p => !!p.serious || ['pay', 'schedule', 'people'].includes(p.topic);

  const COMMON = new Set(
    'about after again also always because been before being cant come could didnt does doesnt dont down each even every from have here into just keep know like make many more most much need never nobody only other over people really said same should some someone something still store stuff than that thats their them then there these they thing things think this those time today very want was wasnt well were what when where which while will with work would your youre sample'.split(
      ' ',
    ),
  );
  const stem = w => w.replace(/(ing|ed|es|s)$/, '');
  const words = text => [
    ...new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[’']/g, '')
        .split(/[^a-z]+/)
        .filter(w => w.length > 3 && !COMMON.has(w))
        .map(stem)
        .filter(w => w.length > 2),
    ),
  ];
  // A store rule that may already answer this: at least two words in common, best match first.
  function ruleFor(text, rules) {
    const mine = new Set(words(text));
    let best = null,
      most = 1;
    (rules || []).forEach(r => {
      const n = words((r.area || '') + ' ' + (r.rule || '')).filter(w => mine.has(w)).length;
      if (n > most) {
        most = n;
        best = r;
      }
    });
    return best;
  }

  // How many different people are behind these posts. Unnamed posts could all be one person, so together they
  // count as one more at least.
  function peopleIn(posts) {
    const names = new Set(posts.filter(p => p.by).map(p => p.by));
    return names.size + (posts.some(p => !p.by) ? 1 : 0);
  }

  // The same thing said again and again. Groups by a shared word inside a topic first ("printer"), then by topic.
  function patterns(posts) {
    const left = posts.filter(p => !p.serious && p.kind !== 'praise' && p.kind !== 'checkin'),
      out = [];
    const used = new Set();
    const add = (topic, word, list) => {
      list.forEach(p => used.add(p.id));
      out.push({ topic, word, ids: list.map(p => p.id), n: list.length, people: peopleIn(list) });
    };
    for (const topic in TOPICS) {
      const mine = left.filter(p => p.topic === topic),
        by = {};
      mine.forEach(p => words(p.said + ' ' + (p.fix || '')).forEach(w => (by[w] = by[w] || []).push(p)));
      Object.entries(by)
        .sort((a, b) => b[1].length - a[1].length)
        .forEach(([w, list]) => {
          const fresh = list.filter(p => !used.has(p.id));
          if (fresh.length >= 3) add(topic, w, fresh);
        });
      const rest = mine.filter(p => !used.has(p.id));
      if (topic !== 'other' && rest.length >= 3) add(topic, '', rest);
    }
    return out.sort((a, b) => b.people - a.people || b.n - a.n);
  }

  // ---------- weighing one post ----------
  // x: {post, pattern, rule, cost: 'free'|'some'|'big', undo: true|false, helps: 'yes'|'no', fit: 'for'|'against'}
  // Anything not answered yet is left out of the reasons. Returns {k, t, why:[...], out: suggested outcome}.
  function weigh(x) {
    const p = x.post,
      why = [],
      pat = x.pattern;
    const say = (k, t, out) => ({ k, t, why, out });
    if (p.serious) {
      why.push('This is not an idea to weigh. Talk to the person, write down facts, and act on it today.');
      return say('person', 'Handle this in person', 'talk');
    }
    if (p.kind === 'praise') {
      why.push('A thank-you back is the whole job.');
      return say('thanks', 'Say thank you', 'doing');
    }
    const shared = pat && pat.people >= 2;
    if (shared) why.push(pat.n + ' posts say this, from at least ' + pat.people + ' people. It is not one bad day.');
    else if (pat)
      why.push('Said ' + pat.n + ' times, but maybe by one person. Ask others before you change it for all.');
    if (x.fit === 'against') {
      why.push('It works against what this store is aiming for.');
      return say('no', shared ? 'Probably no, but fix the cause' : 'Probably no', shared ? 'talk' : 'no');
    }
    if (x.rule) {
      why.push(
        shared
          ? 'A store rule covers it, and several people struggle with that rule. Look at the rule again.'
          : 'A store rule may already cover it. Tell them why the rule is there.',
      );
      return say('rule', shared ? 'Look at the rule again' : 'Explain the rule', shared ? 'talk' : 'no');
    }
    if (!p.fix && !shared) {
      why.push('They named a problem but no fix. Ask what would make it better.');
      return say('talk', 'Ask them more', 'talk');
    }
    if (x.helps === 'no') {
      why.push('It is hard to say who it helps: customers, the team or the money.');
      return say('no', 'Probably no', 'no');
    }
    if (x.cost === 'big' || x.undo === false) {
      why.push(x.cost === 'big' ? 'It costs real money.' : 'It is hard to undo.');
      return say('owner', "The owner's call", 'talk');
    }
    if (x.cost && x.undo) {
      why.push(x.cost === 'free' ? 'It costs little and is easy to undo.' : 'It costs some, but you can undo it.');
      return say('try', 'Try it for two weeks', 'trying');
    }
    why.push('Answer the quick questions below and this gets sharper.');
    return say('open', shared ? 'Worth fixing' : 'Not weighed yet', 'talk');
  }

  const api = {
    CHECKED,
    TOPICS,
    SERIOUS,
    OUTCOMES,
    OUTSIDE,
    LAW,
    topicOf,
    seriousOf,
    careful,
    words,
    ruleFor,
    peopleIn,
    patterns,
    weigh,
  };
  if (typeof window !== 'undefined') window.SSHeard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
