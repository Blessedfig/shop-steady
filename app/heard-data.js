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
  const SERIOUS = {
    threat: {
      t: 'A threat or violence',
      re: /\b((he|she|they|who|and) (hit|slapped|grabbed|choked|kicked|shoved|pushed|threw \w+( \w+)? at) (me|him|her|us|someone|sam|a coworker)|grabbed (me|my)|(going|gonna) to? ?(hurt|kill|beat|get) (me|him|her|us|you)|(he|she|they|he'?ll|she'?ll|they'?ll) (would |will )?(beat|kill) (me|him|her|us)|(waits?|waiting|waited) (for me )?(by|at|near) my car|scared (of|for my|to (work|be|close|come))|afraid (of|to (work|be|close|come))|screams? (at|in my)|screamed (at|in my)|yell(s|ed|ing)? (at me|in my face)|(has|had|brought|keeps|carries|carrying|pulled) (a|his|her|their) (gun|knife)|threat(en\w*|s)?|stalk\w*|followed me|follows me|(has|had|brought|pulled) a (gun|knife)|punch(ed|es)|hit me|shoved|pushed me|assault\w*|attack(ed|s)? me|hurt me)\b/i,
    },
    harass: {
      t: 'Harassment',
      re: /\b((keeps?|kept|won'?t stop|always|constantly) (asking me (out|on a date)|hitting on|flirting|staring at|touching|texting me|commenting on|making (sexual|dirty|gross) )|(hits|hit|hitting) on me|ask(s|ed|ing)? (me )?for (my number|nudes?|pictures of me)|(dirty|sexual|gross|sex) (jokes?|comments?|pictures?|texts?|messages?)|(brush(es|ed|ing)?|rub(s|bed|bing)?) (up )?(against|on|my) ?(me|back|shoulders?|leg)?|(hand|hands|arm) (on|around) (me|my)|(calls?|called|calling) me (honey|baby|sexy|sweetheart|names|a (bitch|slut|whore|retard|idiot))|bull(y|ies|ied|ying)|more shifts if i|(go|went) out with (him|her|the manager)|looks? (at|down) my (chest|shirt|body|butt|legs)|harass\w*|sexual\w*|grop(e|ed|ing)|touch(es|ed|ing)? me|creep(s|ed|ing)? (me|on)|a creep|creepy (guy|man|dude|customer|coworker)|inappropriate|came on to me|comments? about my (body|looks|chest|butt)|makes? me uncomfortable|uncomfortable around)\b/i,
    },
    unfair: {
      t: 'Treated differently because of who I am',
      re: /\b((calls?|called|calling|said|says) \w+ (the n.?word|a slur)|(jokes?|comments?|makes? fun of|making fun of|mocks?|mocked|mocking) (about |of )?(my|his|her|their) (accent|race|religion|age|wheelchair|weight|skin|hijab|skin colou?r|disability)|too old (for|to)|(only|won'?t|doesn'?t|never) (hires?|promotes?|gives? \w+ to) (white|men|women|young|guys|girls)|go back to (my|your|his|her|their) (own )?country|(cut|cuts|lost|took away) (my )?(hours|shifts?) (after|because) i('?m| am| was| told| said| got)|racis\w*|racial|slurs?|sexis\w*|discriminat\w*|homophob\w*|transphob\w*|because i'?m (a |an )?(woman|girl|man|guy|black|white|hispanic|latin\w|native|asian|gay|lesbian|trans|muslim|jewish|christian|catholic|pregnant|old|disabled|deaf)|pregnan\w*|disabilit(y|ies))\b/i,
    },
    danger: {
      t: 'Someone could get hurt',
      re: /\b((wires?|outlets?|cord|heater|register) (is |are |was |were |keeps? )?(exposed|bare|smok\w*|burn\w*|hot|spark\w*|shock\w*)|exposed wires?|burning smell|smells? like burning|(shelf|shelves|ladder|ceiling|stairs?|railing|step|floor)( \w+)? (is |are |almost |nearly )?(broken|wobbl\w*|loose|falling|fell|about to|cracked|gave way|gives way)|(fell|tripped|slipped|cut (myself|his|her|my hand)|passed out|fainted) (on|off|down|over|at|in|today|yesterday|again)|fire (door|exit|extinguisher)s? (is |are |was )?(locked|blocked|missing|expired|empty)|(drunk|high|drinking) (at|on|during|while) (work|the job|shift|his shift|her shift|working)|came (in|to work) (drunk|high)|unsafe|dangerous|hazard\w*|injur\w*|got hurt|get hurt|gas smell|smell(s|ed)? (of )?gas|smoke|sparks?|sparking|electrocut\w*|shocked me|mold|asbestos|fire exit|blocked exit|concussion|bleeding)\b/i,
    },
    wages: {
      t: 'Pay that is missing or wrong',
      re: /\b((my|the) (hours|check|paycheck|pay) (don'?t|doesn'?t|didn'?t|do not|does not) (match|add up|look right)|(hours|time|punches|overtime) (got |was |were |are |is |keeps? getting )?(changed|edited|erased|deleted|cut|missing|taken off)|(told|asked|made|makes?|making) (me|us) (to )?(clock out|work( \w+)? (off|without|after clocking)|stay after)|(no|never|without|not getting|didn'?t get)( got)?( \w+)? (overtime|tips|last check|final check)|(keeps?|kept|keeping|takes?|took|taking) (our|my|the) tips|short(ed)? (on|me) (my )?(check|hours|pay|\d+ hours)|owe(s|d)? me|not (been |getting |get )?paid|never (got |been )?paid|didn'?t (get )?(paid|pay me)|wasn'?t paid|unpaid|off the clock|wage theft|(missing|short|wrong|late) (pay|hours|check|paycheck)|(pay|paycheck|check) (is|was) (short|wrong|late|missing)|shorted my|took (it |money )?out of my (pay|check)|work(ed|ing)? through (my )?(break|lunch))\b/i,
    },
    theft: {
      t: 'Stealing, or being told to do something wrong',
      re: /\b((takes?|took|taking|pocket(s|ed|ing)?|put(s|ting)?) (\w+ )?(money|cash|twenties|a twenty|bills?|books|merchandise|stuff|product) (from|out of|in|home|without)|pocket(s|ed|ing) (the )?(cash|money|sales?)|(not|without|isn'?t|doesn'?t|never) (ringing|ring|rings) up (her|his|their) \w+|(not|without|isn'?t|never) (ringing|ring|rings) (it|them|things|sales|stuff|people|customers|friends)( up)?|(changes?|changed|changing) (the )?(numbers|counts?|books|records|receipts?)|(told|asked|made) (me|us) (to )?(lie|sign|void|not (tell|say|report)|cover|fake|delete)|(fake|phony) (refunds?|returns?|voids?|discounts?)|refund(s|ed|ing)? (to )?(his|her|their) own card|steal(s|ing)?|stole|embezzl\w*|skimming|fraud\w*|told me to lie|asked me to lie|fake (the )?(numbers|receipts?|records?))\b/i,
    },
    self: {
      t: 'You, right now',
      re: /\b(kill myself|killing myself|suicid\w*|end my life|hurt(ing)? myself|self.?harm\w*|don'?t want to (live|be alive|be here anymore))\b/i,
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
