// "Need a decision?" — the owner's stand-in (Christian, Dec 7 2026): "program this thing to be able to replace you in
// case something bad happens to you or you need to be somewhere else." A newborn at home, a sick day, a manager out:
// staff ask the app first, and it answers the way the owner set it up, within the owner's limits. Only real
// emergencies reach the owner.
//   Owner side: limits (refunds, discounts, making it right, special orders, supplies, closing early), an "I'm away"
//     switch with who's in charge and when they're back, a "before you go" check built from what the app already
//     knows (store rules, How we do it here, who to call, skill levels), and "While you were away": every decision
//     staff made, to look over in one sitting.
//   Staff side: tap the situation. Inside the limit: "Yes, you can", logged. Over it: who to ask and what to tell the
//     customer. A rule covers it: the rule and its why. Emergency: 911 first, then the call order. Anything else:
//     the store's own know-how, then it waits on the owner's list.
// Storage: handbook[site].away (settings, everyone reads) and handbook[site].awayLog (anyone adds). No pay or private
// notes here: staff phones read this area.
(function(){
  const A = window.SSApp, R = window.SSReferee; if (!A || !R) return;
  const {h, head, toast, uid, isoDay, money} = A;
  const S = () => A.state();
  const SYN = {hurt:'injured bleeding fire smoke threat gun knife fight unconscious', faint:'dizzy faint fainted passed woozy sick ill collapse floor seizure diabetic', firstaid:'cut nosebleed bandage scrape',
      broke:'broke broken smashed shattered dropped spilled accident mess', pricetag:'price tag sticker wrong price different mismatch label zero 0.00 $0 blank no price free', giftcard:'gift card balance giftcard left',
      coupon:'coupon price match competitor walmart target amazon cheaper', declined:'card declined denied', lowchange:'coins quarters dimes nickels pennies rolls ones fives', discount:'discount deal cheaper', refund:'refund return money back exchange',
      uncomfortable:'creepy harass number stalking flirt', ownerphone:'cell cellphone personal private mobile owner boss number call text home address', bathroom:'bathroom restroom toilet washroom lavatory loo potty pee',
      cod:'cod c.o.d. cash on delivery driver pay the driver invoice freight', group:'group bulk book club class school many copies wholesale',
      job:'job apply application applying hiring hire work here resume', rude:'rude complain complaint coworker co-worker staff mean attitude',
      rudeme:'rude comes coming again yell yelled yelling yells shout shouting scream screaming swear swore swearing cursing insult insulted names mean angry abuse abusive',
      favor:'charge charger charging phone battery outlet plug bag backpack purse coat jacket umbrella stroller keep leave behind counter favour', online:'facebook message messenger website online instagram dm in stock have it', theft:'steal stealing stole stolen shoplift thief thieves pocketed', lostchild:'lost kid missing child', registerdown:'frozen tablet down crashed', paidorder:'paid deposit took money order custom sale promised', orderin:'came in arrived delivered special order who is it for hold shelf pickup', pets:'dog dogs puppy pet pets cat animal animals service leash emotional support',
      weather:'weather snow snowing storm ice icy blizzard cancel cancelled canceled postpone postponed moved reschedule event', spill:'spill spilled spilt coffee cocoa tea drink soda wet water leak leaking puddle slip slippery mop', notours:'package parcel sign signature signing guest neighbor neighbour tenant upstairs rental addressed ups fedex usps amazon box'};
  // One matcher for every "what do I do?" box (round 15, council r10): word starts only ("pet" no longer finds
  // "competitor"); the title and everyday words count double, the rule text once. Ready answers, best first.
  // Round k1 (coffee shop, cleaning, game shop): a question that clearly is one of the kind's own topics, in everyday words.
  const KQ = {
    allergy:{test:q => !/^\s*do (we|you) (have|carry|sell)\b/.test(q) && /\ballerg\w*|\bingredients?\b|\b(gluten|dairy|nut|peanut|lactose|egg|soy|sesame)[- ]?free\b|\b(vegan|celiac|coeliac)\b|\b(have|has|contains?|any|with|there)\b[^.?!]{0,20}\b(nuts?|peanuts?|almonds?|gluten|dairy|sesame|soy|shellfish)\b/.test(q)},
    foodsick:/\bfood poison\w*|\b(made|making|makes|got)\b(?! sick)[^.?!]{1,25}\b(sick|ill|throw up|vomit)\b|\b(sick|ill|vomit\w*|threw up|throwing up)\b (after|from) (eating|drinking|having|our|the|a|her|his|their|my)\b/,
    coolwarm:{test:q => { const d = (q.match(/\b(\d{2,3})\s?(?:degrees|°|f\b)/) || [])[1]; return (!d || +d > 41) && !/\b(log|checklist|form|sheet|record)\b/.test(q)
      && /\b(cooler|fridge|refrigerator|walk-?in|freezer|reach-?in)\b/.test(q) && (!!d || !/\b(take|taking|write|check|record|read)\b[^.?!]{0,25}\btemp/.test(q)) && (!!d || /\b(warm|not cold|isn'?t cold|broken?|broke|stopp?\w*|died|quit|too hot|above|temp\w*|not working|won'?t cool)\b/.test(q)); }},
    wrongorder:/\b(cold|wrong|burnt|burned|sour|weak|stale|gross)\b(?! brew)[^.?!]{0,15}\b(coffee|drink|latte|food|order|tea|sandwich|espresso|milk|plate)\b|\b(coffee|drink|latte|cappuccino|food|order|tea|sandwich|plate)\b[^.?!]{0,15}\b(is|was|came|too|tastes?)\b[^.?!]{0,12}\b(cold|wrong|burnt|burned|sour|stale|gross)\b|\bremake\b/,
    sick:{test:q => FOODK() && /\bstomach (bug|flu)\b|\b(i|i'?m|i'?ve|barista|cook|server|baker|staff|employee|coworker|worker)\b[^.?!]{0,25}\b(throwing up|threw up|vomit\w*|diarrhea|sick|fever|jaundice)\b/.test(q)},
    brokehome:{test:q => /\b(i|we|cleaner|crew|helper)\b[^.?!]{0,25}\b(broke|cracked|scratched|stained|damaged|shattered|chipped|knocked over|ruined)\b/.test(q) && !/\bbroke down\b|\b(vacuum|mop|van|truck|phone|tablet|mower)\b/.test(q)},
    lockedout:/\b(nobody|no one|noone|not|isn'?t|aren'?t)\b[^.?!]{0,15}\bhome\b|\blocked out\b|\b(can'?t|cannot|couldn'?t) get in(?!\w)|\b(nobody|no one) answers?\b|\bkey (doesn'?t|won'?t|didn'?t) work\b/,
    runlate:{test:q => !STAFFW.test(q) && /\b(running|be|we'?re|i'?m|are|am|arrive|an? hour|minutes?)\b[^.?!]{0,20}\blate\b(?! fees?)|\blate (to|for) (a|the|my|our|her|his|their) (job|house|home|client|customer|appointment|cleaning)\b/.test(q)},
    extrawork:{test:q => !/\bhow (do|can|to)\b[^.?!]{0,10}\b(get|find|win)\b/.test(q) && /\b(extra|add(ed|s|ing)?|also)\b[^.?!]{0,25}\b(rooms?|work|oven|fridge|windows?|basement|garage|laundry|tasks?|clean\w*)\b|\bwhile (you'?re|we'?re|i'?m) (here|there)\b|\b(customer|client|she|he|they|lady|man|woman)\b[^.?!]{0,25}\b(asks?|asked|asking|wants?|said)\b[^.?!]{0,20}\bclean (the |a |her |his |their |my )?(garage|basement|windows?|oven|fridge|attic|porch|car|laundry|yard|closets?)\b|^\s*(can|do|should)?\s*(i|we)?\s*clean (the|a|her|his|their) (garage|basement|attic|porch|car|yard)\s*[?.!]*$/.test(q)},
    missed:{test:q => !/\b(clock|punch|password|pin|invoice|bill|payment|call)\b/.test(q) && /\b(we|you|i|cleaners?|crew|they) (missed|skipped|forgot|didn'?t (clean|do|get))\b|\b(not|isn'?t|un) ?happy (with|about)\b|\bcomplain\w* about (the|our) (clean\w*|work|job)\b/.test(q)},
    latestaff:{test:q => !/\b(customers?|clients?|fees?|bills?|rent|payment|dust|books?|my shift)\b/.test(q) && (/^\s*(running )?late\s*[?.!]*$|\bno[- ]?shows?\b/.test(q) || (STAFFW.test(q) && /\b(late|didn'?t show|hasn'?t shown|not here yet|not coming)\b/.test(q)))},
    cancelvisit:{test:q => OUTK() && !/\b(subscription|event|order|card|app|insurance|policy)\b/.test(q) && /\bcancel\w*\b|\b(call(ed|ing)? (it )?off|skip (this|the|a|her|his|their|next)|doesn'?t want us)\b/.test(q)},
    cheating:{test:q => /\bcheat\w*\b|\b(rules?|judge)[- ](dispute|argument|question|fight|call)\b|\b(fight\w*|argu\w*|disagree\w*)\b[^.?!]{0,20}\b(over|about) (a |the )?rules?\b/.test(q)},
    tabletrouble:{test:q => /\b(table|players?|game night|tournament|event)\b/.test(q) && !/\b(customer service|price|sell)\b/.test(q) && /\b(gross|rude|mean|cheat\w*|fight\w*|arguing|argument|yell\w*|creepy|bully\w*|harass\w*|trouble|uncomfortable|smells?|swear\w*|slurs?)\b/.test(q)},
    openplay:{test:q => /\b(table|open play|play|playing)\b[^.?!]{0,25}\b(fee|cost|free|charge)\b|\b(can|could|may) (they|we|people|customers?|kids|anyone|someone|i) (just )?(play|sit and play|use (a|the) tables?)\b|\btable fees?\b|\bopen play\b/.test(q)},
    openedpacks:/\bopened\b[^.?!]{0,20}\b(packs?|box(es)?|boosters?|games?|cards?)\b|\b(packs?|boosters?|games?|box(es)?|cards?)\b[^.?!]{0,25}\b(opened|already open|unsealed)\b|\bmissing (a )?(pieces?|parts?)\b|\b(return|refund)\w*\b[^.?!]{0,20}\bopen\b/,
    buycards:{test:q => !/\b(gift|credit|debit|business|index|greeting) ?cards?\b|\bcard (reader|machine)\b|\bhow (do|should) (i|we) price\b/.test(q) && (/\btrade[- ]?ins?\b/.test(q) || (/\b(buy\w*|sell|selling|trad(e|es|ing)|worth|pay)\b/.test(q) && /\b(cards|singles?|magic|mtg|pok[eé]mon|yu-?gi-?oh|lorcana|binders?|collections?|minis|miniatures|(used|old) games?)\b/.test(q)))},
    deposit:{test:q => /\b(pre-?orders?|deposits?)\b/.test(q) && !/\b(bank|drawer|safe|security|night|envelope|cash|shopify|online|lease|rent)\b/.test(q)}};
  const FOODK = () => !!(A.suits && A.suits({only:['cafe']})), OUTK = () => !!(A.noCounter && A.noCounter());
  const STAFFW = /\b(baristas?|cleaners?|servers?|cooks?|clerks?|cashiers?|employees?|staff|workers?|co-?workers?|crew member|shifts?|for work|to work)\b/;
  // Safety steps stay under the owner's own words; any other own rule stands alone.
  const KSAFE = ['allergy', 'foodsick', 'coolwarm', 'unsafe', 'sick', 'tabletrouble'];
  const low = q => String(q || '').toLowerCase().replace(/\u2019/g, "'");
  const sitOf = id => R.SITUATIONS.find(x => x[0] === id);
  const myRules = () => (A.storeRules ? A.storeRules() : []).filter(r => r && r.rule && (isMgr() || !r.mgr));
  // The owner's own rule for a topic: the one saved from its starter, or one they wrote that is plainly about it.
  const ownFor = (id, key) => myRules().find(r => r.sid === key) || (KQ[id] && id !== 'sick' ? myRules().find(r => !r.sid && KQ[id].test(low(r.rule))) : null) || null;
  const sitFits = s => { if (s[6] && !(A.suits && A.suits(s[6]))) return false;
    return !(A.suits && R.SIT_HIDE.some(([w, ids]) => ids.includes(s[0]) && A.suits(w))) || !!(s[4] && myRules().some(r => r.sid === s[4])); };
  const SITS = () => R.SITUATIONS.filter(sitFits);
  const ownWd = t => A.ownWords && A.words && !A.words().isBook ? A.ownWords(t) : t; // "a book" in a starter, in this kind's words
  const starterOf = key => bossSay(ownWd((R.RULES.find(x => x[0] === key) || [])[2] || ''));
  // Round k2 (k03, k06, k07, k10): "Tell the manager", said to the manager, and "The owner decides", said to the owner. A
  // starter step that hands it up says what this person does instead: [staff's words, the manager's, the owner's]. A rule
  // the owner wrote stays word for word, and so does a bookstore's page.
  const BOSS = [
    ['Tell the manager or the owner right away. They decide about calling the health department.', 'Call your local health department: they say what to do next. Then tell the owner.', 'Call your local health department: they say what to do next.'],
    ['Tell the manager or the owner now. Take a new reading once it is fixed.', 'Write down what you threw out, and tell the owner. Take a new reading once it is fixed.', 'Write down what you threw out. Take a new reading once it is fixed.'],
    ['4. Call the manager or the owner. 5. Don\'t go back in', '4. Call the owner. 5. Don\'t go back in', '4. Call someone you trust and say where you are. 5. Don\'t go back in'],
    ['Call the manager or the owner before you leave.', 'Call the owner before you leave.', 'Write down what it was, and about what it is worth.'],
    ['The owner will call you today." Don\'t promise an amount or offer your own money.', null, 'I\'ll call you today about making it right." Don\'t promise an amount yet.'],
    ['3. Tell the manager. 4. Wait 15 minutes', '3. Tell the crew. 4. Wait 15 minutes', '3. Tell the crew. 4. Wait 15 minutes'],
    ['and ask the manager if you go to the next job.', 'and go on to the next job.', 'and go on to the next job.'],
    ['Tell the manager. The next job today may need a text too.', 'Look at the next job today. It may need a text too.', 'Look at the next job today. It may need a text too.'],
    ['Text the manager what they want.', 'Work out the extra time and the price.', 'Work out the extra time and the price.'],
    ['4. No answer, or no time? Finish the work on the list. Say the manager will call about the rest.', '4. No time today? Finish the work on the list. Say you will call about the rest.', '4. No time today? Finish the work on the list. Say you will call about the rest.'],
    ['Already gone? Tell the manager, and offer the soonest time to come back.', 'Already gone? Offer the soonest time to come back.', 'Already gone? Offer the soonest time to come back.'],
    ['The owner asks the maker.', null, 'Then ask the maker for the part.'],
    ['They push back? Tap I need the owner.', null, 'They push back? It\'s your call.'],
    ['Don\'t name a price. The owner decides what we buy and what we pay.', null, 'Don\'t name a price until you have looked the cards up.'],
    ['and the person who prices them will call you."', null, 'and I\'ll call you once I\'ve looked them up."'],
    ['and don\'t pay from the drawer, unless the owner\'s rule says so.', null, 'until you agree on a price in writing. 5. New to buying used cards? Write your buying rule first, and ask your city or county if it wants a license for buying used goods.'],
    ['They want the deposit back? Ask the owner first.', null, 'They want the deposit back? That is your call. Write down what you gave back.'],
    ['Ask the manager or the owner about opening late or doing less.', 'Ask the owner about opening late or doing less.', 'Open late or do less today, and put a note on the door.'],
    ['Get the manager or the owner. 6.', 'Call the police. 6.', 'Call the police. 6.'],
    ['1. The owner sets this. Don\'t guess a price. 2. Ask who is in charge today, or tap I need the owner.', null, '1. You set this. Pick one answer: free, a fee for the day, or free with something bought. 2. Write it as your rule, so everyone says the same.'],
    ['call or text the owner (or tap I need the owner). 4. It\'s OK to say: "I\'ll have the owner call you." Take their name and number. 5. Tell the owner after, even if it ended fine.', null, 'take a minute. 4. It\'s OK to say: "Let me call you later today." Take their name and number. 5. Write down what happened, even if it ended fine.'],
    ['the time and what they looked like, and tell the owner.', null, 'the time and what they looked like. It is your call whether to report it to the police.'],
    ['call or text the owner now.', null, 'call the building\'s repair person now.'],
    ['Say: "I\'ll tell the owner', null, 'Say: "I\'ll look at it'],
    ['5. Hand it to the owner the same day, or put it where the owner told you to.', '5. Give it to the owner the same day, and mark the invoice paid.', '5. Deposit it soon, and mark the invoice paid.'],
    ['4. Call or text the manager now, so nobody drives there.', '4. Take it off the schedule, and tell the crew.', '4. Take it off the schedule, and tell the crew.'],
    ['A fee is the owner\'s call. Don\'t name one.', 'A fee is the owner\'s call. Don\'t name one.', 'A late-cancel fee? Only if you told them about it before.'],
    ['Not sure? Use Need a decision? or ask the owner.', null, 'Not sure? It\'s your call.']];
  const bossSay = t => { const own = S().tier === 'owner'; if (!A.suits || !A.suits({not:['bookstore']}) || A.RANK[S().tier] < A.RANK.manager) return t;
    return BOSS.reduce((x, [a, m, o]) => { const to = own ? o : m; return to && x.includes(a) ? x.replace(a, () => to) : x; }, t); };
  A.warmSteps = () => { const now = R.WARM.slice(), t = bossSay(now[4]); now[4] = t; return now; };
  const starterSay = A.starterSay = () => S().tier === 'owner' && A.suits && A.suits({not:['bookstore']}) ? 'It\'s the standard way to handle this. You haven\'t written your own rule for it yet.' : A.STARTER_SAY;
  const kindSit = q => { const s = low(q); if (!s.trim()) return null; const k = Object.keys(KQ).find(id => KQ[id].test(s) && sitFits(sitOf(id)) && (id === 'sick' || sitOf(id)[6])); return k || null; };
  A.SIT_FITS = id => { const s = sitOf(id); return !!s && sitFits(s); };
  const STOP = new Set('the and for her his she him they them our you your with what how can does did was are has have not but this that when who where why from into about there their will just its any all some get got want wants need needs customer customers someone asks asking ask inside store bring'.split(' '));
  // Round 18 (council r21): words that alone can't make a confident match ("left" found gift card balance).
  const GENERIC = new Set('left number numbers phone receipt book books card cards item items help today money pay paid time day thing things want wants what small big new old good bad should grow stay right wrong way make makes making made use using people person log keep keeps dial many week checklist'.split(' ')); // k1: "make", "people", "keep"… alone sent a question to the wrong answer
  const words = t => String(t || '').toLowerCase().split(/[^a-z0-9$.']+/).map(w => w.replace(/^[.']+|[.']+$/g, '')).filter(Boolean);
  const qwords = q => words(q).filter(w => (w.length > 2 || /\d/.test(w)) && !STOP.has(w));
  const starts = (hay, w) => hay.some(x => x.startsWith(w) || (x.length >= 4 && w.startsWith(x) && (x.length > 4 || /^e?s$/.test(w.slice(x.length))))); // plurals of 4-letter words too: "coats" (council r53) // "shoplifting" finds "shoplift"
  // Round 23 (zv126, zv121): "a kid broke a mug... the parent won't pay" suggested the lost-child answer. Some
  // answers need their own key word before they can match at all.
  const FAV = /\b(phones?|charg(er|ing)|battery|outlet|plug|bags?|backpacks?|purses?|coats?|jackets?|umbrellas?|strollers?|leave|left|behind|counter(?![- ]?offer)|hold on to|keep(?! the change)|watch (my|their|her|his))\b/i; // round 26 (zv137): bag, keep, counter (not "keep the change", "counter-offer")
  // "charge" alone, or "charge my phone", is the favor; "I did not charge them" is not (CI: starters11 + needowner23)
  // Anchor 2 (a12): "called me names" found "someone called in" (sick); "rude to me" found the coworker answer.
  const NEED = {supplies:{test:q => !(A.suits && A.suits({not:['bookstore']})) || /\b(out of|ran out|run(ning)? out|low on|no more|need more|need (some|new)|suppl(y|ies)|almost gone|empty|used up|buy)\b/i.test(q)}, coolwarm:{test:q => { const d = (low(q).match(/\b(\d{2,3})\s?(?:degrees|°|f\b)/) || [])[1]; return !(d && +d <= 41) && !/\blog\b/i.test(q); }}, sick:/\b(sick|ill|flu|fever|covid|vomit\w*|throw(ing|s)? up|called in|call(s|ing)? in|call(ed|s|ing)? out|no[- ]show|didn'?t show|not coming|can'?t (come|make it))\b/i,
    rude:{test:q => !/\b(me|my|i)\b/i.test(q) || (/\b(co-?workers?|staff|employees?|clerks?|cashiers?|workers?|teammates?|someone who works)\b/i.test(q) && /\b(rude|mean|attitude|complain\w*|disrespect\w*|snapp\w*)\b/i.test(q))}, favor:{test:q => FAV.test(q) || /^\s*charge\s*$/i.test(q) || /\bcharge (my|a|her|his|their|the|your) /i.test(q)}, lostchild:/\b(lost|missing|can'?t find|cannot find|wander\w*|separated|where'?s? (is )?(my|her|his|their|the) (kid|child|son|daughter))\b/i};
  function findSituations(q, min){
    const qs = qwords(q); if (!qs.length) return [];
    const ks = kindSit(q);
    return SITS().filter(s => s[0] !== 'other' && (s[0] === ks || !(NEED[s[0]] && !NEED[s[0]].test(q)))).map(s => {
      const rule = (R.RULES.find(x => x[0] === s[4]) || [])[2] || '', top = words(s[2] + ' ' + (SYN[s[0]] || '')), body = words(rule);
      const tops = qs.filter(w => starts(top, w)).length, sc = tops * 2 + qs.filter(w => !starts(top, w) && starts(body, w)).length;
      // Wave 6 (zv298, council r124 B13): two title words side by side ("gift card") count as one more specific word,
      // so "how much is left on her gift card, can u ask..." finds Gift card balance.
      const tw = words(s[2]).filter(w => w.length > 2 && !STOP.has(w)), qa = ' '+words(q).join(' ')+' ';
      const pair = tw.slice(1).some((w, i) => qa.includes(' '+tw[i]+' '+w+' ')) ? 1 : 0;
      const strong = qs.filter(w => !GENERIC.has(w) && starts(top, w)).length + pair; // a specific word, not "left" or "number"
      if (s[0] === ks) return {id:s[0], ic:s[1], t:ownWd(s[2]), kind:s[3], sc:sc + 20, tops:tops + 1, strong:strong + qs.length + 1, n:qs.length}; // k1: plainly this topic
      return {id:s[0], ic:s[1], t:ownWd(s[2]), kind:s[3], sc, tops, strong, n:qs.length}; // n: the question's words (june.js: a weak match)
    }).filter(x => x.sc >= (min || 1) && (!(min >= 2) || x.tops)).sort((a, b) => b.sc - a.sc); // strong = a title or everyday-word hit
  }
  A.findSituations = findSituations;
  const CREEPID = () => OUTK() ? 'unsafe' : 'uncomfortable';
  // fixp14 (p32, a clerk alone): her own words ("put a book in their bag", "customer is yelling", "I'm shaken") found
  // nothing or a business lesson. These lead every question box: 'theft', 'rudeme' or 'shaken' (null = none).
  const THEFT = /\b(steal\w*|stole|stolen|shoplift\w*|thie(f|ves)|theft|pocket(ed|ing)|walk(ed|s|ing)? out with|(left|ran|run|walked) (out )?without paying|(took|take|takes|taking)\b[^.?!]{0,30}\b(without paying|and (left|ran|walked))|(put|puts|putting|hid|hide|hiding|slipped|slip|stuffed|stuck)\b[^.?!]{0,30}\b(in|into|under|up) (their|his|her|a) (bag|pocket|backpack|purse|coat|jacket|sleeve|shirt|pants))\b/;
  const RUDE = /\b(angry|furious|yell\w*|rude|swear\w*|scream\w*|shout\w*|cuss\w*|cursing|cursed|insult\w*|abusive)\b|\b(customer|guy|man|woman|lady|person|he|she|they)('s| is| was| are| were| got| gets)? (so |really |very )?(upset|mad)\b|\bupset (customer|guy|man|woman|lady|person)\b/;
  const SHAKEN = /\b(shaken|shook up|shaky|scared|frightened|afraid|terrified|crying|cry|cried|tears|rough (day|shift|moment|night)|bad day|freaked( out)?|panick\w*|anxious|trembling|upset)\b/;
  // fixp15 (p32 #3): "guy keeps asking for my number and won't leave" got "Charge a phone". 'creep' = Someone is making me uncomfortable.
  const CREEP = /\b(creep\w*|stalk\w*|harass\w*|follow(s|ing|ed)? (me|her|us)\b(?! on\b)|won'?t leave (me|her|us)?|will not leave|(won'?t|will not|not|doesn'?t|does not|didn'?t) (let|letting) (me|us|her) (leave|go|out)\b|touch(es|ed|ing)? (me|us)\b|grabb(ed|ing) (me|us)\b|block(s|ed|ing)? the door\b|keeps? (asking|staring|hitting on|touching|bothering|coming back)|(ask\w*|wants?) (for )?my (number|phone|cell|address)|hitting on me|staring at me|uncomfortable|unsafe|(scared|afraid) of (him|her|them|this|that|a|the)\b|(he|she|they|guy|man) (scares|scared) me|makes? me (feel )?(scared|uneasy|unsafe))/;
  A.safeTopic = q => { const s = String(q || '').toLowerCase().replace(/\u2019/g, "'"); if (!s.trim()) return null;
    if (THEFT.test(s)) return 'theft';
    if (CREEP.test(s) && !/\b(co-?workers?|staff|employees?|clerks?|cashiers?|teammates?|boss|manager|owner)\b/.test(s)) return 'creep';
    if (RUDE.test(s) && !/\b(co-?workers?|staff|employees?|clerks?|cashiers?|teammates?|boss|manager|owner)\b/.test(s)) return 'rudeme';
    return SHAKEN.test(s) && !/\b(tax(es)?|money|bills?|loan|payroll|sales|rent|pay)\b/.test(s) ? 'shaken' : null; };
  // The owner's number the way this person already sees it (Opening alone's "Who to text"; hidden on a locked tablet)
  A.textOwnerSay = () => { const on = window.SSShifts && SSShifts.openNote ? SSShifts.openNote() : {}; return on.text && !on.pinHid ? 'Who to text: '+on.text : ''; };
  // k08: "Call the manager" had no number to tap. The numbers are the ones I need the owner already shows this person (Opening
  // alone's "Who to text"), with the same rules: none on a shared tablet nobody tapped in on, and not your own.
  A.callBoss = () => { const t = A.textOwnerSay().replace(/^Who to text: /, ''), me = low(A.me && A.me()).split(' ')[0], out = [];
    t.split(/\s*(?:[;,\n\u00b7]|\bor\b)\s*/i).forEach(p => { const m = p.match(/\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/); if (!m) return;
      const who = p.slice(0, m.index).replace(/[^\p{L}\p{N}'. -]/gu, ' ').replace(/\b(call|text|first|then|at|is|cell|phone)\b/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 30), f = low(who).split(' ')[0];
      if (me && f === me) return; out.push(['Call '+(who || m[0].trim()), 'tel:'+m[0].replace(/[^\d+]/g, '')]); });
    return out.slice(0, 3); };
  // A theft or rude-customer note this person wrote today (the clock-out thanks them for it)
  A.hardToday = who => HB().awayLog.some(x => (x.sit === 'theft' || x.sit === 'rudeme') && x.note && !x.undone && A.samePerson(x.by, who) && new Date(x.at).toDateString() === new Date().toDateString());
  // Dec 24 stress test: "someone is choking" got a lesson, "i smell gas" got "ask the owner", and "the owner texted me to buy
  // gift cards" got the steps to ring them up. Every question box asks this first. Null = an ordinary question.
  const EMERGENCY = [
    ['self', /\b(kill(ing)? (myself|himself|herself|themsel\w+)|suicid\w*|wants? to die|(don'?t|do not|doesn'?t) want to (live|be alive|be here any ?more)|better off dead|end(ing)? my life|hurt(ing)? myself|quiero morir\w*|matarme|suicidar\w*)\b/],
    ['gas', /\bsmell\w*( like| of)? gas\b|\bgas (smell|leak)|\b(huele|olor) a gas\b/],
    ['fire', /\bon fire\b(?! sale)|\b(there'?s|there is|we have|hay) (a |un )?(fire(?! ?(sale|drill|works?|extinguisher|exit))|smoke|incendio|fuego)\b|\bsmell\w* (like )?smoke\b|\b(wires?|outlet|building|store) (is |are )?(smoking|burning)\b/],
    ['danger', /\b(man|woman|guy|lady|kid|person|someone|somebody|customer|they|he|she)\b[^.?!]{0,25}\b(gun|knife)\b|\bshots? fired\b|\bactive shooter\b|\bbomb threat\b|\b(there'?s|there is|has|have|with) (a )?bomb\b|\b(being|getting|got) robbed\b|\bstabbed\b|\btiene (un |una )?(arma|pistola|cuchillo)\b/],
    ['body', /\ballergic reaction\b|\banaphyla\w*|\bepi-?pen\b|\b(throat|tongue|lips?|face) (is |are )?swell\w*|\b(isn'?t|not|stopped|can'?t|cannot|trouble) breath\w*|\bno respira\b|\bheart attack\b|\bchest pains?\b|\bchoking\b|\boverdos\w*|\bunconscious\b|\bunresponsive\b|\bpassed out\b(?! \w*(flyers?|bookmarks?|candy|coupons?|samples?))|\bcollapsed\b|\bseizure\b|\b(having|had) a stroke\b|\bbleeding (a lot|badly|heavily|out|bad)\b|\bse (esta )?(ahoga|desmay)\w*|\binfarto\b|\bataque al corazon\b/],
    ['call', /\b(call|dial|need|llamar?( al)?) (the )?(911|ambulance|paramedics?)\b|^\s*911\s*$|\bemergency\b(?! (exit|contact|plan|light)\w*)/]];
  const URGENT = {
    self:'You matter, and you don\'t have to handle this alone. Call or text 988 now, any hour: a real person answers, free and private. If anyone is in danger right now, call 911. If it\'s someone else, stay with them while you call.',
    gas:'Get everyone outside now. Don\'t flip switches or use anything that sparks. Call 911 from outside, away from the building. Then text the owner.',
    fire:'Get everyone outside now. Call 911 from outside. Leave the money and the stock. Don\'t go back in. Then text the owner.',
    danger:'Your life first. Get out if you can; if you can\'t, hide and stay quiet. If someone wants money, give it. Call 911 as soon as it is safe. Never chase or argue.',
    body:'Call 911 now and put it on speaker. Say the store\'s address first, then do what they tell you: they will talk you through it, CPR too. Send someone for an AED if there is one near. Stay with the person.',
    call:'Call 911 now and put it on speaker. Say the store\'s address first, then what is happening. Don\'t hang up until they say so. Then text the owner.'};
  // Security (Jan 1 2027): one word (book, comics, title) switched the safety steps off, so "tripped over a box of books and is
  // bleeding" got none. Only a real lookup is taken out of the sentence ("do you have a book about suicide"); what is
  // said about a person in the same words stays and is answered.
  const LOOKN = "(?:books?|novels?|title|comics?|manga|isbn|vol(?:ume)?s?|copy|copies|in stock(?! ?room)|on the shelf)";
  const LGAP = "(?:(?!\\b(?:is|was|were|he|she|they|someone|somebody|help|fell|tripped|slipped|bleeding|hurt|burned|burnt|cut|choking|can'?t|not|die|kill)\\b)[^.?!;,])*?\\b";
  const LOOKUP = new RegExp("\\b(?:(?:do|did) (?:we|you|they)(?: still| ever| guys)? (?:have|carry|sell|stock|get)|have you got|where(?:'s| is| are)|look(?:ing|s)? for|search(?:ing)? for|find|order(?:ed|ing)?|wants?(?! to\\b)|need(?! to\\b)|buy|recommend|(?:what|which)(?:'s| is)?(?: the| a)?(?= (?:books?|novels?|comics?|manga|title|copy)\\b)|title of)\\b"+LGAP+LOOKN+"\\b|\\b(?:is|are|got)\\b(?:(?!\\b(?:he|she|they|someone|somebody|help|fell)\\b)[^.?!;,])*?\\bin stock\\b(?! ?room)|\\b(?:books?|novels?|comics?|manga|titles?)\\b(?= (?:about|called|titled|named|on how)\\b)");
  const EVENT = /^[\s,]*(?:(?:and|but|then|who|because|when|he|she|they|i|someone|somebody)\b[^.?!;]*?\b)?(?:fell|fallen|tripped|slipped|collapsed|passed|is|are|was|were|got|just|cut|burn(?:ed|t)|hurt|bleeding|bleeds|choking|not|can'?t|isn'?t|has|have|want|don'?t|call)\b/;
  const noLookup = s => s.split(/(?<=[.?!;\n])/).map(p => { const m = LOOKUP.exec(p); if (!m) return p;
    const pre = p.slice(0, m.index), tail = p.slice(m.index + m[0].length), cut = /(?:,|\b(?:and|but|because)\b)/.exec(tail);
    return pre+' '+(/^(what|which)/.test(m[0]) && /^ (is|has|was|have)\b/.test(tail) ? '' : EVENT.test(tail) ? tail : cut && EVENT.test(tail.slice(cut.index)) ? tail.slice(cut.index) : ''); }).join(' ');
  A.emergency = q => { const s0 = String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u2019/g, "'"); if (!s0.trim()) return null;
    // Asking for a book on it ("do you have a book about suicide") is a stock question.
    const s = /\b(myself|call 911|right now|help)\b/.test(s0) ? s0 : noLookup(s0); if (!s.trim()) return null;
    if (/\b(wants?|looking for|order(ed|ing)?|title|sell|have) [^.,?!]{1,30}\bon fire\b/.test(s) && !/\b(help|now|911)\b/.test(s)) return null; // "customer wants Girl on Fire"
    const hit = EMERGENCY.find(([, re]) => re.test(s));
    if (hit) return {id:hit[0], t:(hit[0] === 'self' ? '\uD83D\uDC9B ' : '\uD83D\uDEA8 ')+URGENT[hit[0]]+(/\b(hay|huele|olor|quiero|respira|ahoga|desmay|infarto|ataque|tiene|llama)/.test(s) ? (hit[0] === 'self' ? ' En espa\u00f1ol: llama al 988 y oprime 2.' : ' En espa\u00f1ol: llama al 911 ahora.') : ''),
      acts:hit[0] === 'self' ? [['Call 988', 'tel:988'], ['Call 911', 'tel:911']] : [['Call 911', 'tel:911']].concat(A.VIEWS.away && A.viewOn('away') ? [['What to do next', '#/away/hurt']] : [])};
    const gc = /\bgift ?cards?\b/.test(s) && /\b(codes?|scratch|photos? of|read (them|the numbers?))\b/.test(s) && /\b(text\w*|email\w*|call\w*|phone|send|owner|boss|manager)\b/.test(s);
    const pw = /\b(ask\w*|wants?|needs?|give|told me)\b[^.?!]{0,60}\b(password|passcode|login code|verification code|card numbers?|remote access)\b/.test(s) && /\b(shopify|bank|support|caller|phone|call\w*|email\w*|text\w*|someone|somebody|microsoft|square)\b/.test(s) && !/\b(i forgot|my password|reset)\b/.test(s);
    return gc || pw ? {id:'scam', t:'\u270B Stop: this is how a common scam works. Don\'t buy, send or read out anything, even if they say they are the owner, the bank or support, and even if it is urgent. Hang up or don\'t reply. Then call the owner on the number you already have.', acts:A.VIEWS.needowner && A.viewOn('needowner') ? [['Tell the owner', '#/needowner']] : []} : null; };
  // "Intro: 1. Do this. 2. Then that." -> intro line + one step per line (round 17: one paragraph was hard to read
  // under stress, with low vision or with phone translate).
  const splitSteps = t => { const parts = String(t || '').split(/\s(?=\d{1,2}\.\s)/); const intro = /^\d{1,2}\.\s/.test(parts[0]) ? '' : parts.shift();
    return {intro:intro.trim(), steps:parts.map(x => x.replace(/^\d{1,2}\.\s/, '').trim())}; };
  A.splitSteps = splitSteps;
  A.stepsEl = t => { const r = splitSteps(t); if (!r.steps.length) return h('p',null, t);
    return h('div',{class:'stepsans'}, r.intro ? h('p',null, h('b',null, r.intro.replace(/:$/, ''))) : null, h('ol',{class:'gsteps',style:'font-size:1.05rem;line-height:1.5'}, r.steps.map(x => h('li',null,x)))); };
  const NEED_CHANGE = 'Need change at the register (low on small bills and coins).'; // fixp1: Low on change
  // The store's own rule for a situation, else the starter (marked).
  A.situationInfo = id => { const st = R.SITUATIONS.find(x => x[0] === id); return st ? {id:st[0], ic:st[1], t:ownWd(st[2]), kind:st[3]} : null; };
  A.situationRule = id => { const st = R.SITUATIONS.find(x => x[0] === id); if (!st) return null; const key = st[4] || id;
    const mine = ownFor(id, key), start = starterOf(key);
    return mine ? {t:!mine.sid && KSAFE.includes(id) && /1\. /.test(start) ? mine.rule+' '+start.slice(start.indexOf('1. ')) : mine.rule, starter:false} : start ? {t:start, starter:true} : null; };
  // Round k1: what Ask says before any word matching: someone unsafe at a customer's place, the kind's own topics, the
  // rules the owner wrote, and three questions that one common word used to send astray (profit, cover, slow stock).
  const UNSAFE = /\b(unsafe|not safe|(don'?t|do not) feel safe|scar(es|ed|y|ing)|afraid|creep\w*|threat\w*|grabb(ed|ing)|touch(es|ed|ing)? (me|us)|alone with (him|her|them)|(won'?t|will not|not|doesn'?t|does not|didn'?t) (let|letting) (me|us) (leave|go|out)|block(s|ed|ing)? the door|follow(s|ed|ing)? (me|us)\b(?! on\b)|harass\w*|naked|undress\w*)\b/;
  A.unsafeOut = q => { const s = low(q); return OUTK() && !/\b(tax(es)?|money|price|quote|bills?|loan|payroll|scratch\w*)\b/.test(s) && (UNSAFE.test(s) || A.safeTopic(q) === 'creep'); };
  // Round k3 (Jan 2027, k03, k07, k08, k11): hurt, bitten, splashed, a child left alone. Plain first steps for every kind of
  // business, before any word matching. Sources: eye and poison line, poison.org/articles/help-for-poisons-splashed-in-the-eye ·
  // burns, redcross.org/take-a-class/resources/learn-first-aid/burns · bites, medlineplus.gov/ency/patientinstructions/000734.htm ·
  // mixing, cdc.gov/hygiene/about/cleaning-and-disinfecting-with-bleach.html · a bad fall, medlineplus.gov/ency/article/000022.htm
  const PC = ['Call Poison Control', 'tel:18002221222'], C911 = ['Call 911', 'tel:911'];
  const WHO2 = "(i|he|she|they|we|someone|somebody|(my |a |our |the |her |his )?(new )?(cleaner|helper|barista|cook|server|employee|staff|worker|co-?worker|clerk|cashier|customer|client|player|kid|child|boy|girl|man|woman|lady|guy|person|crew|teammate|mom|dad|[a-z]+ (?=fell (down|off|on the)\\b)))";
  const FELL = new RegExp('\\b'+WHO2+"('s|s)? (just |has |have |had )?(fell|fallen|slipped|tripped)\\b(?! (asleep|behind|for|through|short|in love|out with|up on|on (hard|bad)))"), HURT = new RegExp('\\b'+WHO2+"('s|s)? (is |was |are |were |got |gets |just |has |have |badly |been )*(hurt|injured|bleeding)\\b(?! (my|her|his|their|our) (feelings|business|sales))");
  const CHEM = /\b(bleach|ammonia|cleaners?|cleaning (spray|stuff|product|liquid)|chemicals?|sanitizer|degreaser|drain opener|toilet cleaner|glass cleaner|disinfectant|lye|acid|spray|soap)\b/;
  // Bleach with any other product warns, whatever the words between ("can I use bleach and vinegar"). Bleach spray is one product.
  const BLEACH = /\b(bleach|clorox)\b/, OTHERCLEAN = /\b(vinegar|ammonia|acids?|peroxide|alcohol|windex|lysol|pine-?sol|limescale|descaler|degreaser|lye|drano|soap|detergent|disinfectants?|sanitizers?|cleaners?|chemicals?|cleaning (spray|stuff|products?|liquid))\b/;
  const bleachMix = s => { const t = s.replace(/\b(bleach|clorox)[- ](based )?(cleaners?|sprays?|wipes|cleaning (spray|stuff|products?|liquid)|disinfectants?|sanitizers?)\b/g, 'bleach'); return BLEACH.test(t) && OTHERCLEAN.test(t) && !/\b(instead of|(rather|better|stronger|safer) than|versus|vs|without)\b/.test(t); };
  function safetyAsk(s0){
    const s = noLookup(low(s0)); if (!s.trim() || /\bworkers?'?s?'? comp\w*\b/.test(s)) return null;
    const own = S().tier === 'owner', up = isMgr0(), calls = A.callBoss(), out = OUTK(), shop = !A.words || A.words().isBook ? 'store' : 'business', tell = own ? 'Write down what happened, and when.' : up ? 'Tell the owner today, and write down what happened.' : 'Tell the manager or the owner now, and write down what happened.';
    const to = own || !A.viewOn('needowner') ? [] : [['I need the owner', '#/needowner']], inc = up && A.VIEWS.incidents && A.viewOn('incidents') ? [['Incidents: write it down', '#/incidents']] : [];
    const say = (id, t, ...a) => ({id, t, acts:a.flat(1).filter(Boolean)});
    if (/\b(dogs?|puppy|cats?|pets?|animal|pit ?bull)\b/.test(s) && !/\bhot ?dogs?\b/.test(s)){
      if (/\b(bit|bite|bites|biting|bitten|attack(s|ed|ing)?|scratched (me|her|him|us|my|them|a))\b/.test(s) && !/\b(a bite|bite to eat|bites? of)\b/.test(s)) return say('dogbite', '🐕 A dog bite:\n1. Get away from the dog first. Close a door between you'+(out ? ', or go outside. Leave the tools.' : '.')+'\n2. Bleeding a lot, or it won\'t stop? Press a clean cloth on it and call 911.\n3. Wash the bite with soap and warm running water for 3 to 5 minutes. Cover it.\n4. The skin is broken? See a doctor within 24 hours. Go right away for the face, a hand or a foot.\n5. Ask the owner of the dog if its shots are up to date. Write down their name and number.\n6. '+tell+(out ? '\nDon\'t go back in while the dog is loose.' : ''), [C911], calls, to, inc);
      if (/\b(not friendly|unfriendly|isn'?t friendly|aggressive|growl\w*|snarl\w*|lung(es|ed|ing)|snapp(ed|ing)|(mean|angry|scary|loose|barking) (dog|one)|dog (is |looks |seems )?(so |very |really )?(mean|angry|scary|loose)|scared of (the|this|that|her|his|their) dog|charg(ed|ing) at)\b/.test(s)) return say('dogmean', '🐕 A dog that isn\'t friendly:\n1. Don\'t go near it or try to calm it. Stand still, then back away slowly. Don\'t run.\n2. '+(out ? 'Go outside and close the door. You don\'t have to work with that dog loose.\n3. Call or text the customer: "Please put the dog in another room or outside. I\'ll wait out here."\n4. They can\'t, or nobody answers? Leave. Call '+(own ? 'the customer later to set a new day.' : up ? 'the owner.' : 'the manager or the owner.')+' Nobody is in trouble for leaving.' : 'Keep other people back. Ask the owner of the dog to take it outside now.\n3. They won\'t, or it gets loose? Keep everyone away and call 911 if anyone could get hurt.\n4. '+tell)+'\nDid it bite? Wash it with soap and running water, and see a doctor within 24 hours.', calls, to, [C911]); }
    if (/\b(eyes?|face)\b/.test(s) && /\b(splash\w*|spray\w*|got|get|went|in|burn\w*|squirt\w*)\b/.test(s) && (CHEM.test(s) || /\bsplash\w*\b/.test(s)) && !/\bwhat (should|do) (i|we) (use|buy)|eye ?shadow|eyeliner|face ?painting\b/.test(s)) return say('eye', '👁️ Cleaner in the eye. Do this now:\n1. Take out contact lenses.\n2. Rinse the eye with lots of room-temperature water for at least 15 to 20 minutes. Use a tap or a cup. Blink while you rinse. Don\'t rub.\n3. Then call Poison Control, 1-800-222-1222. It is free, day and night. Have the bottle next to you.\n4. An hour after you started it still hurts, is red, or you see blurry? Get an eye doctor or urgent care today.\n5. Very bad pain, or you can\'t see? Call 911.\n6. '+tell, [PC, C911], calls, to, inc);
    if (bleachMix(s) || /\b(mix\w*|combin\w*|together|add(ing)?|put)\b/.test(s) && (/\bbleach\b/.test(s) && /\b(vinegar|ammonia|cleaners?|acid|peroxide|alcohol|soap|windex|toilet|lysol|spray|anything|else|other|mix\w*)\b/.test(s) && !/\bbleach (and|with|in|to|into)? ?(the )?water\b/.test(s) || /\bmix\w*\b[^.?!]{0,40}\b(cleaners|chemicals|ammonia|cleaning (products|sprays|stuff))\b/.test(s))) return say('mix', '🛑 No. Never mix bleach with vinegar, ammonia or any other cleaner. It makes a gas that can hurt you.\n1. One product at a time. Rinse with water before you use another one.\n2. Already mixed, or it smells strong? Leave it. Get everyone out to fresh air now.\n3. Trouble breathing? Call 911.\n4. Coughing, dizzy or sore eyes? Call Poison Control, 1-800-222-1222, free, day and night.', [PC, C911]);
    if (/\b(fumes?|smells?|vapors?|breathed|inhaled)\b/.test(s) && /\b(dizzy|light-?headed|cough\w*|headache|sick|nause\w*|burns?|can'?t breathe|hard to breathe|faint)\b|\bdizzy\b[^.?!]{0,30}\b(smell|fumes?|cleaner|bleach|spray)\b|\b(breathed|inhaled)\b/.test(s) && (/\b(smell|fumes?|vapors?)\b/.test(s) || CHEM.test(s))) return say('fumes', '😵 Dizzy or coughing from a smell:\n1. Stop. Go outside to fresh air now. Take everyone with you. Leave the bucket.\n2. Trouble breathing, or someone passes out? Call 911.\n3. Then call Poison Control, 1-800-222-1222, free, day and night. Say what you were using.\n4. Don\'t go back in until the smell is gone.\n5. Could it be gas (like rotten eggs)? Stay out, and call 911 from outside.\n6. '+tell, [PC, C911], calls, to);
    if (/\b(burn(ed|t|s|ing)?|scald\w*)\b/.test(s) && !/\b(burn(ed|t|s|ing)? (out|through|cash|money|a cd|the (coffee|milk|beans|food|toast|muffins?|shot)))\b|\bburnt? (coffee|espresso|milk|beans|food|toast|muffins?|taste|smell)\b|\b(coffee|espresso|milk|latte|drink|food|toast|shot|muffins?|beans)\b[^.?!]{0,14}\b(is|was|are|tastes?|smells?|came)\b[^.?!]{0,10}\bburn/.test(s)
      && (/\b(hand|hands|arm|finger|fingers|face|skin|leg|foot|wrist|thumb|neck|chest|himself|herself|myself|themselves|steam wand|first aid|scald\w*)\b/.test(s) || new RegExp('\\b'+WHO2+"('s|s)? (just |is |was |got |has |have )*(burn(ed|t)|scalded)\\b").test(s) || /^\s*(a )?burns?\s*[?.!]*$|\bburn(ed|t) (me|him|her|them)\b/.test(s))) return say('burn', '🔥 Someone got burned:\n1. Cool it under clean, cool running water for 5 to 20 minutes. Start now. No ice, no butter or cream.\n2. Take off rings, a watch or wet clothes near it. Leave anything that is stuck to the skin.\n3. Cover it loosely with something clean. No sticky bandage on the burn.\n4. Call 911 if it is deep or bigger than their hand, on the face, a hand, a foot or a joint, from electricity or a chemical, or if it is a small child or an older person.\n5. Not sure? Get it looked at today.\n6. '+tell, [C911], calls, to, inc);
    // a child nobody came for (the store is closing), not a question about the store's rule on kids
    if (/\b(kids?|child|children|boy|girl|toddler|minor|\d{1,2}[- ]?(year|yr)s?[- ]?olds?)\b/.test(s) && /\b(left|here|all|home|is|are|sitting)? ?(alone|by (himself|herself|themselves|themself|itself))\b|\bleft (behind|at the (store|shop|cafe))\b|\bno (parents?|grown-?ups?|adults?)\b|\b(parents?|mom|dad|nobody|no one|grown-?ups?)\b[^.?!]{0,20}\b(not (back|here)|aren'?t (back|here)|isn'?t (back|here)|hasn'?t|haven'?t|never|didn'?t|gone|left|came|come)\b/.test(s)
      && !/^\s*(can|may|are|is it|do we|what age|how old)\b|\b(allowed|policy|rule)\b/.test(s)) return say('childalone', '🧒 A child is here alone:\n1. Stay with them where other people can see you both. Two grown-ups is best.\n2. Be kind. Ask their name and a parent\'s name and number. Call that number.\n3. Don\'t let them walk off alone, and don\'t drive them home. Hand them only to someone they know who can show who they are.\n4. Nobody answers in 15 minutes, or it is time to close? Call the police non-emergency number, or 911 if you don\'t have it. Stay until someone comes. Don\'t lock up and leave.\n5. The child is hurt, sick or scared of someone? Call 911 now.\n6. '+tell, [C911], calls, to);
    if (A.suits && A.suits({not:['bookstore']}) && /\b(says?|said|saying|thinks?|claims?|accus\w*|blam\w*)\b[^.?!]{0,30}\b(we|i|me|us|my (cleaner|crew|helper|staff|barista)|our (cleaner|crew|staff)|the (cleaner|crew))\b[^.?!]{0,20}\b(stole|steal\w*|stolen|took|taking|theft|thie(f|ves))\b/.test(s) && !/\b(took (too long|a long|forever|care|the order|a message))\b/.test(s)) return own
      ? say('accused', '⚖️ A customer says something was stolen:\n1. Call them today. Listen, and write down what is missing, which room, and when they last saw it.\n2. Say: "I take this seriously. Let me talk to my team and call you back tomorrow." Don\'t say we did it, and don\'t promise money yet.\n3. Ask each person who was there, alone and kindly: what did you see, and when? Don\'t accuse anyone.\n4. They may file a police report. Say you will help with it.\n5. Call your insurance or bond agent before you pay anything.\n6. Call the customer back when you said you would.', inc)
      : say('accused', '⚖️ A customer says we took something:\n1. Stay calm. Don\'t argue. Don\'t say sorry for taking it, and don\'t offer money.\n2. Say: "I understand you\'re upset. I\'ll tell '+(up ? 'the owner' : 'the manager')+' right now, and they will call you today."\n3. You may show your own bag if you want to. Nobody may search you or make you stay.\n4. They yell, threaten, or block the door? Leave. In danger? Call 911.\n5. Call '+(up ? 'the owner' : 'the manager or the owner')+' before you drive away.\n6. Write down the time, which rooms you were in, and who was with you.\nBeing accused doesn\'t mean you are in trouble.', calls, to, [C911]);
    if (/\bblood\b/.test(s) && A.suits && A.suits({not:['bookstore']}) && !/\b(pressure|type|drive|test|orange|moon|bowl|magic|game|card)\b/.test(s)) return say('blood', '🩸 Blood:\n1. Someone hurt? Help them first. A lot of blood? Call 911.\n2. Nobody there and you don\'t know why? Don\'t touch it. Step out and call '+(own ? 'the customer.' : 'the manager or the owner.')+'\n3. A few drops, and you have gloves? Wipe with paper towels, put them in a bag and tie it. Then use a disinfectant the way its label says. Wash your hands.\n4. No gloves? Leave it, and block the spot.', calls, [C911]);
    if ((FELL.test(s) || HURT.test(s) || /\b(fell|slipped|tripped)\b[^.?!]{0,60}\b(bleed\w*|blood|hurt|injured)\b/.test(s) || /\b(fell|slipped|tripped) (down|off|on) (the|a|some) (stairs?|steps?|ladder|floor|ice|wet)\b|\bbroke (my|his|her|their) (arm|leg|wrist|ankle|foot|hand|finger|nose|hip)\b|\bsprain\w*\b|\b(cut|hurt|injured) (my|his|her|their|my ?self|him ?self|her ?self)( (hand|finger|arm|leg|back|head|foot|knee|thumb|wrist))?\b(?! (hours?|shift|pay|hair))/.test(s)) && (!/\b(sales|price|stock|feelings|hours|budget)\b/.test(s) || /\bbleed\w*\b/.test(s))) return say('hurtnow', '🚑 Someone is hurt:\n1. Is it safe to go to them? Then ask: "Can you hear me? Where does it hurt?"\n2. Call 911 if they don\'t answer, can\'t get up, hit their head, bleed a lot, or their neck or back hurts. Then don\'t move them.\n3. Bleeding? Press a clean cloth on it and keep pressing.\n4. They seem fine? Let them sit, and don\'t leave them alone. Don\'t give them medicine.\n5. Not sure? Call 911. It is never the wrong call.\n6. '+tell+(out && !own ? ' The job can wait.' : ''), [C911], calls, A.VIEWS.away && A.viewOn('away') ? [['The full answer', '#/away/hurt']] : [], to, inc);
    return null; }
  const isMgr0 = () => A.RANK[S().tier] >= A.RANK.manager;
  A.safetyAsk = safetyAsk;
  // "Is someone in danger or hurt?": under every answer that found nothing (june.js)
  A.dangerAct = () => A.VIEWS.away && A.viewOn('away') ? [['🚑 Is someone in danger or hurt?', '#/away/hurt']] : [['🚑 Is someone in danger or hurt? Call 911', 'tel:911']];
  function sitAnswer(id){
    const s = sitOf(id), r = A.situationRule(id); if (!s || !r) return null;
    const st = splitSteps(r.t), on = A.VIEWS.away && A.viewOn('away'), up = A.RANK[S().tier] >= A.RANK.manager;
    return {t:s[1]+' '+ownWd(s[2])+(r.starter && up ? '\nFollow this. '+starterSay() : '')+'\n'+(st.steps.length ? (st.intro && !r.starter ? st.intro+'\n' : '')+st.steps.map((x, i) => (i + 1)+'. '+x).join('\n') : r.t),
      acts:(id === 'unsafe' ? [['Call 911','tel:911']] : []).concat(id === 'unsafe' || id === 'brokehome' ? A.callBoss() : [], on ? [['Open the full answer','#/away/'+id]] : [], (id === 'latestaff' || (id === 'sick' && up)) && A.VIEWS.schedule && A.viewOn('schedule') ? [['Who could cover','#/schedule/cover']] : [], id === 'foodsick' && up && A.VIEWS.incidents && A.viewOn('incidents') ? [['Incidents: write it down','#/incidents']] : [],
        S().tier !== 'owner' && A.viewOn('needowner') ? [['I need the owner','#/needowner']] : [], up && r.starter && A.viewOn('rules') ? [['✍️ Write the store\'s own rule','#/rules/'+(s[4] || id)]] : [])}; }
  // A rule the owner wrote in their own words: at least two telling words of the question, and half of them, are in it.
  function ownAnswer(q){
    const qs = [...new Set(qwords(q).filter(w => !GENERIC.has(w)))]; if (!qs.length) return null;
    const top = myRules().filter(r => !r.sid).map(r => ({r, n:qs.filter(w => starts(words(r.rule), w)).length})).sort((a, b) => b.n - a.n)[0];
    if (!top || !(top.n >= 2 ? top.n * 2 >= qs.length : top.n === 1 && qs.length === 1)) return null;
    return {t:'⚖️ The store\'s rule:\n'+top.r.rule+(top.r.reason || top.r.you ? '\nWhy: '+(top.r.reason || top.r.you) : ''), acts:A.viewOn('rules') ? [['Store rules','#/rules']] : []}; }
  // k02: a how-to the owner published ("Take the fridge temperatures") lost to a built-in answer. Nearly all of its title
  // in the question, and it answers.
  function ownLesson(q){ if (!A.suits || !A.suits({not:['bookstore']})) return null;
    const qs = [...new Set(qwords(q))]; if (qs.length < 2) return null;
    const hit = (A.knowCorpus ? A.knowCorpus() : []).map(x => { const tw = [...new Set(words(x.t).filter(w => w.length > 2 && !STOP.has(w)))], n = tw.filter(w => starts(qs, w) || starts([w], qs.find(y => w.startsWith(y)) || '\n')).length; return {x, n, sh:tw.length ? n / tw.length : 0}; })
      .filter(r => r.n >= 2 && r.sh >= 0.66 && r.n * 2 >= qs.length).sort((a, b) => b.sh - a.sh || b.n - a.n)[0];
    return hit ? {t:'📘 How we do it here: '+hit.x.t+'\n'+hit.x.body, acts:[['Open it', hit.x.href]]} : null; }
  // Round k2: plain questions a cafe, a cleaning crew or a game shop asked and got nothing, or the wrong thing ("workers
  // comp" found a rude coworker). Short, and each one ends at the screen that does it.
  const go2 = (t, v, sub) => A.VIEWS[v] && A.viewOn(v) ? [[t, '#/'+v+(sub ? '/'+sub : '')]] : [];
  // k3: the two states read on the state's own page (dwd.wisconsin.gov/wc/employers; Ohio BWC, "Coverage and Employer/Employee Status" policy)
  const wcState = q => /\bohio\b/.test(q) ? 'OH' : /\bwisconsin\b/.test(q) ? 'WI' : (A.taxState && A.taxState() || {}).code; // a state named in the question wins
  const wcSay = q => { const c = wcState(q), n = ((((S().shifts || {}).team || {})[S().site]) || []).filter(p => !p.left && p.tier !== 'owner').length, have = n ? ' You have '+n+(n === 1 ? ' person' : ' people')+' on Team now.' : '';
    return c === 'WI' ? 'In Wisconsin you must carry it with 3 or more people working for you, full-time or part-time, or once you pay $500 in wages in a quarter.'+have
      : c === 'OH' ? 'In Ohio you must carry it from the first person you hire, even part-time. You buy it from the state (Ohio BWC), not from an insurance company.'+have : 'When you must carry it depends on your state, so check your state\'s rule before the first hire.'; };
  function kindAsk(s){
    if (!A.suits || !A.suits({not:['bookstore']})) return null;
    const up = A.RANK[S().tier] >= A.RANK.manager, own = S().tier === 'owner', food = FOODK(), out = OUTK(), games = A.suits({only:['games']});
    const say = (t, ...a) => ({t, acts:a.flat(1).filter(Boolean)}), boss = own ? [] : go2('I need the owner', 'needowner'), rule = id => { const r = ownFor(id, id); return r ? r.rule : ''; };
    // ---- money, pay, hiring ----
    if (/\bworkers?'?s?'? comp\w*\b/.test(s)) return up ? say('Workers\' compensation pays the doctor and part of the wages when someone is hurt at work. '+wcSay(s)+' '+(wcState(s) === 'OH' ? 'Apply on the BWC website.' : 'Ask an insurance agent for a price for your kind of work.'), go2('Hire someone you can trust', 'hire'), go2('Insurance: why and how', 'lesson', 'insurance'))
      : say('Hurt at work? 1. Get help first. Call 911 if it is bad. 2. Tell the manager or the owner today, even if it seems small. 3. Write down what happened and when. They handle the insurance part.', boss);
    if (out && /\b(bonded|bonding|surety|janitorial bond|bond|insured|liability)\b/.test(s)) // what each covers: insureon.com/cleaning-business-insurance/janitorial-bonds
      return up ? say('Three papers, three jobs:\n1. Liability insurance pays when you break something or someone gets hurt at a client\'s home.\n2. A janitorial bond pays a client back if one of your crew steals. It protects the client: you pay the bond company back.\n3. Workers\' comp pays when your helper gets hurt.\nA client asks? Send them the certificate from your insurance agent. Don\'t say "bonded" until you have it.', own ? go2('What each one costs', 'whatittakes', 'cleaning') : [], go2('Hire someone you can trust', 'hire'))
        : say('Don\'t guess. Say: "Good question. The owner will send you our insurance papers." Then tell the owner who asked.', boss);
    if (/\b(hire|hiring)\b/.test(s) && !/\b(hired|customer|trainer|lawyer|accountant)\b/.test(s) && /\b(hire|hiring) (a|an|another|my|our|someone|somebody|first|new|more|help|people|staff|\d)\b|\bbefore (i|we) hire\b/.test(s))
      return up ? say('Before you hire, in this order:\n1. What the person will really cost, with taxes, for each hour they work.\n2. Is there enough work to pay for it?\n3. Check their references, and a background check if they go into homes or handle cash.\n4. The papers on day one, and workers\' comp for your state.\nHire someone you can trust has each step.', go2('Hire someone you can trust', 'hire')) : say('The owner does the hiring. Know someone good? Tell them.', boss);
    if (/\bfood costs?\b|\bwhere (does|did|do|is|has) (all )?(my|our|the) money (go|going|gone|went)\b|\bwhat (did|do|are) (we|i) spend(ing)?\b(?![^.?!]*\bshould\b)/.test(s))
      return up && A.viewOn('week') ? say('Money shows this month\'s spending, biggest first. '+(food ? 'Food cost is what you spent on food and ingredients, out of what you sold. Weekly summary works it out.' : 'Weekly summary shows it week by week.')+' I won\'t guess a number here.', go2('Money', 'money'), go2('Weekly summary', 'week')) : say('The owner and managers see that. Ask one of them.');
    if (!/\b(sell|sold)\b/.test(s) && /\b(money|cash|spend|spending|budget)\b[^.?!]{0,30}\b(stock|inventory|sealed|box(es)?|shelf|shelves|product)\b|\b(stock|inventory|buying) budget\b/.test(s))
      return up ? say('Stop ordering what you already have weeks of.\n1. Inventory: look for a lot on hand and few sales a week.\n2. Don\'t reorder those. Mark down or bundle the oldest.\n3. Buying budget: what sold comes back first, then it shows what is free for new stock.', go2('Inventory', 'inventory'), A.VIEWS.buybudget && own ? [['Buying budget', '#/buybudget']] : go2('Buying budget', 'buybudget')) : null;
    // ---- the day ----
    if (/\bwhat (do|should) i do first\b|\bwhere do i start\b|\bwhat'?s first\b/.test(s)) return say('1. Clock in on Home.\n2. Open today\'s checklist and start at the top.\n3. Home shows your next step after that.', [['Home', '#/home']], go2('Today\'s checklist', 'checklists'));
    if (/\b(lunch|meal|my|take a|a) breaks?\b|\b(take|get|go (to|on)|have) (my |a )?(lunch|break)\b/.test(s) && !/\b(break ?even|broke|fast|down|menu|glass)\b/.test(s)) return say('Whoever runs the day says when. Ask them at the start of your shift.\nGoing? Tap Start meal break by your clock on Home. Back? Tap End break.', [['Home', '#/home']]);
    if (/\b(key|keys)\b/.test(s) && out && /\b(customer|client|house|home|her|his|their)('?s)?\b|\bwhere('?s| is| are| do)\b|\bwho has\b/.test(s)){ const r = myRules().find(x => /\bkeys?\b/i.test(x.rule));
      if (r) return say('⚖️ The store\'s rule:\n'+r.rule, go2('Store rules', 'rules'));
      return say('1. A number on the tag. Never a name or an address.\n2. Write down who took it and when, and when it came back.\n3. Done? Put it back where it is kept, the same day.\n4. Lost one? Call the manager or the owner now.\nAsk where keys are kept.'.replace('Call the manager or the owner now.', own ? 'Call the customer today and offer to change the lock.' : 'Call the manager or the owner now.').replace('\nAsk where keys are kept.', up ? '\nWrite it as your rule, so everyone does it the same.' : '\nAsk where keys are kept.'), up ? go2('Write the rule', 'rules') : boss); }
    if (out && A.suits({only:['cleaning']}) && /\b(what|which) order\b[^.?!]{0,25}\bclean|\bhow (do|should) (i|we) clean (a|the) (house|home)\b|\bwhere do i start cleaning\b/.test(s)) return say('🧽 One order for every house:\n1. Walk through first. Pick up, and look for anything broken.\n2. Kitchen, then bedrooms, then the bathrooms.\n3. In each room: top to bottom, and dry dusting before wet wiping.\n4. Floors last, walking backward to the door.\n5. Look at each room once more from the door. Lock up.', A.VIEWS.turnover && A.viewOn('turnover') ? [['The whole list, step by step', '#/turnover']] : [], go2('Cleaning guides', 'upkeep'));
    // ---- cafe ----
    if (food){
      // 2 hours: fda.gov/consumers/consumer-updates/are-you-storing-food-safely (1 hour above 90°F)
      if (/\b(milk|cream|half and half|food|eggs?|sandwich\w*)\b/.test(s) && /\b(sit|sits|sat|sitting|left|leave|been) out\b|\bout (of the fridge|all (day|night|morning)|overnight|on the counter)\b|\broom temp/.test(s)) return say('Milk and other cold food: 2 hours out of the fridge at most, 1 hour if it is over 90°F.\n1. Longer than that, or nobody knows? Throw it out. Don\'t smell or taste it to check.\n2. Keep milk in the fridge between drinks. Pour small pitchers.\nYour health department may have its own time rule: ask at the next inspection.');
      if (/\b(expired?|past (its|the) date|out of date|use[- ]by|sell[- ]by|old)\b/.test(s) && /\b(milk|cream|food|date|syrup|pastr\w*)\b/.test(s)) return say('Don\'t serve it. 1. Take it out of the fridge. 2. Throw it out, and write down what and how much. 3. Put the oldest in front, so it gets used first. 4. A lot of it? '+(up ? 'Order less next time: change the cover days on Inventory.' : 'Tell the manager, so the next order is smaller.'), up ? go2('Inventory', 'inventory') : []);
      if (/\bwast(e|ed|ing)\b|\bthrow(ing)? (out|away)\b[^.?!]{0,15}\b(too much|so much|a lot)|\b(too much|so much) (milk|food|pastr\w*)\b/.test(s)) return say('Write down each thing you throw out: what, how much, and why (past its date, spilled, made wrong).'+(up ? '\nSame thing every week? Order less of it: change the cover days on Inventory.' : '\nTell the manager if it is the same thing every day.'), go2('Log waste now', 'checklists', 'waste'), up ? go2('Inventory', 'inventory') : []);
      if (/\bsanitiz\w*\b/.test(s)) return say('1. Mix it the way the label says. More is not better.\n2. Test it with the strip made for that sanitizer, and match the color.\n3. Keep wiping cloths in it. Keep it off the floor and away from food.\n4. Dirty, or the strip is too light? Dump it and make a new one.\nNever mix it with soap or another cleaner.');
      if (/\bback ?-?flush\w*\b/.test(s)) return say('At closing:\n1. Knock out the coffee. Put in the blind basket (no holes).\n2. Add the espresso machine cleaner, the amount on its label.\n3. Lock it in. Run the pump about 10 seconds, then stop about 10 seconds. Do that 5 times.\n4. Rinse: take it out, rinse it, and do the same with only water until it runs clear.\n5. Throw away the first shot after.\nYour machine\'s own book comes first. Some home-style machines can\'t be backflushed.');
      if (/\bgrinder\b/.test(s) && /\b(jam\w*|stuck|broken?|broke|won'?t|not|stopp?\w*|humm\w*)\b/.test(s)) return say('1. Switch it off and unplug it first.\n2. Close the slide and lift off the bean hopper.\n3. Take out the beans. Look for a stone or a hard piece. Use a brush, never your fingers.\n4. Put it back together, plug it in and try a few beans.\n5. Still stuck? Leave it unplugged with a note, and '+(own ? 'call your repair person.' : 'tell the '+(up ? 'owner.' : 'manager.')));
      if (/\bdial(ing)?\b[^.?!]{0,12}\b(in|espresso|grinder)\b|\bespresso (is |runs? |tastes? |shots? )?[^.?!]{0,15}\b(sour|bitter|slow|fast|weak|watery)\b|\bshots? (is |are |runs?|running|pulls?|pulling)[^.?!]{0,12}\b(sour|bitter|slow|fast)\b/.test(s)) return say('Change one thing at a time, and only the grind first:\n1. Use the store\'s numbers: coffee in, coffee out, seconds.\n2. Too fast, thin or sour? Grind finer.\n3. Too slow or bitter? Grind coarser.\n4. After a change, throw away the first bit of coffee. Then pull and time a new shot.\n5. Taste it. Write down the setting.');
      if (!/\b(log|charge|price|cost|list)\b/.test(s) && /\b(how (do|to)|make|making)\b[^.?!]{0,15}\b(mocha|americano|macchiato|cold brew|drinks?)\b/.test(s)) return say('Your store\'s recipe card comes first: cup sizes, shots and syrup are the store\'s choice. The usual way for a milk drink:\n1. Pull the espresso into the cup.\n2. Steam the milk: a little air at the start, then spin it until the pitcher is almost too hot to hold.\n3. Pour the milk in, foam last.\n4. Wipe and purge the steam wand right away.\nMake the first few with someone beside you.'+(up ? '\nWrite your own on How we do it here, so this answers with your recipe.' : ''), up ? go2('Teach your store', 'teach') : go2('How we do it here', 'know'));
    }
    // ---- games ----
    if (games){
      const TERM = '(booster|sealed|single|demo (?:game|copy|copies)|preorder|pre-order|draft|prerelease|expansion|tcg|ccg|sleeve|mini(?:ature)?|living card game|deck ?box)';
      const g = s.match(new RegExp('^\\s*(?:an? |the )?'+TERM+'(?:e?s)?(?: (?:packs?|box(?:es)?|products?))?\\s*[?.!]*$')) || s.match(/\bwhat(?:'?s| is| are| does)\b[^.?!]{0,16}\b(booster|sealed|single|demo (?:game|copy|copies)|preorder|pre-order|draft|prerelease|expansion|tcg|ccg|sleeve|mini(?:ature)?|living card game|deck ?box)s?\b(?![^.?!]*\b(cost|price)\b)/), W2 = {booster:'A booster is a small sealed pack of random cards, used to build a deck or a collection. A booster box is a whole box of them. Nobody knows what is inside, so an opened one can\'t come back.',
        sealed:'Sealed means never opened, still in the maker\'s wrap: packs, boxes and starter decks. The opposite is a single.', single:'A single is one card, sold by itself at its own price. Rare ones stay in the case.', magic:'Magic: The Gathering is a trading card game, the best known one. Each player builds a deck of cards and plays against one or more people. We sell it as sealed packs, boxes and ready-to-play decks. New to it? Show them a ready-to-play deck.', 'deck box':'A deck box is a small case that holds one deck of cards.', 'demo game':'A demo game (or demo copy) is the store\'s own open copy. Customers can try it. It is not for sale.', preorder:'A preorder is paid, or partly paid, before the item comes out. Write down what they paid and what is left.', 'pre-order':'A preorder is paid, or partly paid, before the item comes out. Write down what they paid and what is left.',
        draft:'A draft is an event where players open packs, pick one card at a time and pass the rest, then play with what they picked.', prerelease:'A prerelease is an event to play with a new card set before it goes on sale. The maker sets the dates.', expansion:'An expansion adds to a game they already own. It usually can\'t be played alone: check that they have the base game.', tcg:'A trading card game: players buy random packs and build their own deck. Magic and Pokémon are two.', ccg:'A collectible card game: the same as a trading card game.', sleeve:'A sleeve is a clear cover that protects one card. Sizes differ, so ask which game.', mini:'A mini is a small figure for a tabletop game. Many come in pieces to glue and paint.', miniature:'A miniature is a small figure for a tabletop game. Many come in pieces to glue and paint.'};
      const gk = /^\s*(what(?:'?s| is) )?(the game )?magic( the gathering)?\s*[?.!]*$/.test(s) ? 'magic' : g ? (/^demo/.test(g[1]) ? 'demo game' : g[1].replace('deckbox', 'deck box')) : '';
      if (gk && W2[gk]){ const L = gk === 'booster' && A.haveIt ? A.haveIt('booster').filter(it => +it.have > 0).slice(0, 3) : [];
        return say('🎲 '+W2[gk]+(L.length ? '\nOn our stock list:\n'+L.map(it => '• '+A.haveLine(it)).join('\n')+'\nCheck the shelf: the list can be a little off.' : ''), L.length ? go2('Do we have it?', 'cwant') : []); }
      if (/\bprizes?\b/.test(s)) return say('Prizes as store credit work well: the winner spends it here.\n1. Say before the event what each place wins.\n2. Keep the prizes under what the entries bring in, unless '+(own ? 'you mean to pay for the night.' : 'the owner says so.')+'\n3. On Gift card or store credit, pick Event prize as the reason. Write the event and the place.'+(own || up ? '' : '\n4. Not sure you may give it? Ask who runs the event.'), go2('Gift card or store credit', 'gift'), go2('Events', 'events'));
      if (/\b(when|what time|what day|next|tonight|today)\b/.test(s) && /\b(magic|pok[eé]mon|game|d&d|dnd|commander|draft|prerelease|board ?game)s? (night|event|tournament)|\b(tournament|prerelease)\b/.test(s) && A.eventAsk && A.modOn && A.modOn('events')) return say(A.eventAsk.say(), [[A.eventAsk.t(), A.eventAsk.href()]]);
      if (/\b(how|run|running|start|host|hosting|set up|plan)\b/.test(s) && /\btournaments?\b|\bgame nights?\b/.test(s)) return up ? say('1. Plan it on Events: the game, places, entry price and prizes. Sign-ups start there.\n2. Count it before you print it: places times the entry, less the prizes, less the extra hours.\n3. That night: check people in, mark who paid, and say the rules and the end time out loud.\n4. Use the game maker\'s own app, or one you know, for rounds and pairings. This app doesn\'t do those.\n5. After: write down how many came and what you gave.', go2('Plan it on Events', 'events')) : say('On the night: check people in on Event sign-ups, mark who paid, and say the rules and the end time out loud. Ask who runs the event for the rounds and the prizes.', go2('Event sign-ups', 'signups'));
      if (/\bgames?\b/.test(s) && !/\b(sell|trade|return|refund|open(ed)?|order|broken|missing|night|video)\b/.test(s) && /\b(\d+|two|three|four|five|six)[- ]?(players?|people)\b|\bunder \$?\d+|\bfor (kids?|a (kid|child|gift|family)|\d+ year|families|couples|(two|three|four|five|six|2|3|4|5|6)\b)|\b(recommend|suggest|good|best|pick|choose)\b/.test(s)) return gamePick(s);
    }
    return null; }
  // Round k3: the plain questions the third play asked and got nothing, or the wrong thing. Same shape as kindAsk; asked
  // after the safety steps and the owner's own how-tos. later = figures that take a moment (owner only, june.js / ask.js).
  // Drinks: breville.com/en-us/blog/coffee-and-espresso/how-are-flat-whites-cappuccinos-lattes-different (sizes, foam) ·
  // webstaurantstore.com/blog/4614 (latte, cappuccino) · date labels, datcp.wi.gov/Documents/DateMarkingFactSheet.pdf ·
  // license, fda.gov/food/food-industry/how-start-food-business · driving, dol.gov/agencies/whd/fact-sheets/22-flsa-hours-worked
  const DRINKW = [[/\biced (coffee|latte)\b/, 'Iced coffee', 'iced', '1. Fill the cup with ice.\n2. Use coffee made strong for ice, or coffee that has cooled in the fridge. Hot coffee straight on ice gets weak.\n3. Leave room for milk. Ask: "Milk or sugar?"\n4. An iced latte? Espresso first, then ice, then cold milk.'],
    [/\bcappuccino/, 'Cappuccino', 'cappuccino', '1. Use a small cup, about 5 to 6 oz. Pull the espresso into it.\n2. Steam the milk with more air than for a latte, so you get thick foam.\n3. About one part espresso, one part hot milk, one part foam.\n4. Wipe and purge the steam wand right away.'],
    [/\b(hot chocolate|hot cocoa|cocoa)\b/, 'Hot chocolate', 'chocolate', '1. Put the chocolate in the cup, the amount on its label.\n2. Steam the milk, the same as for a latte.\n3. Add a little milk and stir until it is smooth. Then fill the cup.\n4. For a child: not too hot. Say "Careful, it\'s hot," and use a lid.\n5. Wipe and purge the steam wand right away. It has milk in it: a milk allergy matters here.'],
    [/\bflat whites?\b/, 'Flat white', 'flat white', '1. Use a small cup, about 5 to 6 oz. Pull the espresso into it.\n2. Steam the milk smooth, with only a thin layer of fine foam (about 1/4 inch).\n3. Whole milk is the usual one. They ask for another milk? Use that.\n4. Wipe and purge the steam wand right away.'],
    [/\bsteam(ing)?\b[^.?!]{0,12}\bmilk\b|\bmilk\b[^.?!]{0,12}\b(steam|foam|froth)\w*\b|\bfroth(ing)?\b/, 'Steam milk', 'steam', '1. Cold milk, cold pitcher, filled to just under the spout.\n2. Purge the wand. Put the tip just under the top of the milk.\n3. Let in a little air for a few seconds, until the pitcher feels warm.\n4. Then push the tip deeper so the milk spins. Stop at 140 to 155°F.\n5. Wipe the wand with a damp cloth and purge it right away.\n6. Tap and swirl the pitcher. New milk every time: don\'t steam it twice.\nThe wand and the milk burn. Keep your hand off the wand.'],
    [/\blattes?\b/, 'Latte', 'latte', '1. Pull the espresso into the cup.\n2. Steam the milk: a little air at the start, then spin it until the pitcher is almost too hot to hold.\n3. Pour about three parts milk to one part espresso. A thin layer of foam goes on last.\n4. Wipe and purge the steam wand right away.']];
  const DAYW = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\btomorrow\b|\bweekend\b|\bnext week\b/;
  const PERSONW = '(cleaner|helper|barista|cook|server|clerk|cashier|employee|worker|staff|person|crew member|crew|team member|people|hand)';
  function kindNow(s, tp){
    if (!A.suits || !A.suits({not:['bookstore']})) return null;
    const own = S().tier === 'owner', up = isMgr0(), food = FOODK(), out = OUTK(), games = A.suits({only:['games']}), cleaning = A.suits({only:['cleaning']});
    const say = (t, ...a) => ({t, acts:a.flat(1).filter(Boolean)}), boss = own ? [] : go2('I need the owner', 'needowner'), ask = up ? 'the owner' : 'the manager or the owner';
    if (/\b(keep|keeps|always|stop|prevent|again and again)\b[^.?!]{0,30}\b(stolen|steal\w*|theft|shoplift\w*|missing)\b/.test(s) && up) return say('🕵️ Things keep going missing:\n1. Put the small, costly ones in a locked case or behind the counter.\n2. Say hello to everyone who comes in, and ask if they need help.\n3. Count that shelf every day at opening and closing. Write the number down. Then you know which day it happened.\n4. Keep the shelf where the register can see it.\n5. Never accuse, chase or hold anyone. Call the police with the count and the times.', go2('Inventory', 'inventory'), go2('What to do when you see it', 'away', 'theft'));
    if (tp) return null;
    // ---- the owner can't be reached ----
    if (!own && /\b(owner|boss|manager)\b/.test(s) && /\b(not|isn'?t|won'?t|doesn'?t|didn'?t|can'?t|no)\b[^.?!]{0,25}\b(answer\w*|pick(ing)? up|reply\w*|respond\w*|reach|call(ing)? back|here)\b/.test(s) && !/\b(number|home)\b/.test(s)) return say('The owner isn\'t answering?\n1. Someone in danger? Don\'t wait: call 911.\n2. See what you can approve yourself: refunds, discounts and the other limits.\n3. More than your limit, or not on the list? Don\'t guess. Say: "I\'ll have the owner call you," and take their name and number.\n4. Send it on I need the owner. It waits there until they see it.', go2('What you can approve yourself', 'away'), boss);
    // ---- your own numbers ----
    if (/\b(did|do|are|am|were) (we|i) (even )?(make|making|made|losing|lose|lost)\b[^.?!]{0,12}\b(any )?(money|profit)\b|\bhow much (money )?(did|have|do) (i|we) (make|made|earn\w*)\b/.test(s) && up){
      const mk = A.monthAsked ? A.monthAsked(s) : null, t0 = A.isoDay(new Date()), wk = A.weekOf ? A.weekOf(/\blast week\b/.test(s) ? A.addDays(t0, -7) : t0) : null;
      if (!own && !mk) return A.viewOn('week') ? say('Weekly summary shows it, week by week.', go2('Weekly summary', 'week')) : null;
      if (own && mk && window.SSJune) return Object.assign(say('Adding up that month…', go2('Money', 'money')), {later:() => SSJune.answer(s, true)});
      if (own && !mk && A.weekPlain && !/\b(today|yesterday|year)\b/.test(s)) return Object.assign(say('Weekly summary shows it: sales in, what was spent, and what is left.', go2('Weekly summary', 'week'), go2('Money', 'money')), {later:async () => { const w = await A.weekPlain(wk).catch(() => '');
        return say(w ? '💵 '+w+'\nThe same numbers, line by line, are on Weekly summary.' : 'No sales are typed for that week yet, so I can\'t say. Type them on Today\'s sales, then look at Weekly summary.', go2('Weekly summary', 'week'), w ? go2('Money', 'money') : go2('Today\'s sales', 'sales')); }}); }
    // ---- who owes the business ----
    if (/\bwho (still )?owes\b|\b(what|how much) (am i|are we|is) owed\b|\bowed to (me|us)\b|\b(hasn'?t|has not|have not|haven'?t|didn'?t|did not|won'?t|will not|never|not|refus\w*)( yet)? (to )?(pay|paid|paying)\b(?! (taxes|rent|the))|\b(late|overdue|unpaid|past due) (payments?|invoices?|bills?|customers?)\b/.test(s) && !/\b(card|declined|shift|paycheck|my pay|get paid|paid me for (my|the) (shift|hours?)|i (haven'?t|didn'?t) (get|got|been) paid)\b/.test(s) && !/\bi (have not|haven'?t|didn'?t|did not) pa(y|id)\b/.test(s)){
      if (!up) return say('Money a customer owes is for '+ask+'. Don\'t ask the customer for it yourself. Write down who it is and what they said, and pass it on.', boss);
      const L = own && A.owedLate ? A.owedLate() : [], sum = L.reduce((a, x) => a + (+x.amt || 0), 0);
      return say((L.length ? '💵 Late now: '+money(sum)+' from '+L.length+(L.length === 1 ? ' customer' : ' customers')+'.\n'+L.slice(0, 5).map(x => '• '+x.who+': '+money(+x.amt)+(x.due ? ', due '+A.fmtDate(x.due) : '')).join('\n')+'\n' : own && A.viewOn('owed') ? 'Nothing is marked late on Owed to us.\n' : '')
        +'A customer hasn\'t paid:\n1. Send a kind reminder today, with the invoice. Most people forgot.\n2. No answer in a week? Call. Ask for one day they will pay, and write it down.\n3. '+(out ? 'Don\'t do the next visit until the old one is paid. Tell them before, not at the door.' : 'Nothing more on credit until the old bill is paid.')+'\n4. Still nothing? Send one last letter with a date. After that, small claims court is the next step.', go2('Owed to us', 'owed'), boss); }
    // ---- hiring ----
    if (up && !/\b(hired|customer wants)\b/.test(s) && new RegExp('\\b(afford|hire|hiring|add|get|need) (to hire )?(a |an |my )?(another|second|third|fourth|extra|more|one more|first|new) '+PERSONW+'s?\\b|\\bafford (to hire|a '+PERSONW+'|help)\\b|\\bwhen (should|do|can) (i|we) (start )?hir(e|ing)\\b').test(s)) return say('Can you pay one more person? Work it out before you ask anyone:\n1. Hours a week × their pay, plus about 10% for payroll taxes and workers\' comp. That is the cost.\n2. What those hours bring in. '+(out ? 'Count the jobs you turned away or put off.' : 'Count the hours when you can\'t keep up.')+'\n3. Can you pay it for 3 months even if sales stay the same? Then it is safe.\n4. Not sure? Start with a few hours on the busiest day'+(out ? 's' : '')+'.\nThe time to hire is when the work is there every week, not for one busy one.', go2('Hire someone you can trust', 'hire'), own ? go2('Can I pay my bills?', 'cashflow') : []);
    if (/\b(thin|short)[- ]?(staff\w*|crew|handed)?\b[^.?!]{0,10}\b(staff\w*|crew|handed|people)\b|\bshort[- ]?(staffed|handed)\b|\bthin (on )?(staff|crew)\b|\b(staff|crew) (is |looks )?(thin|short)\b|\bnot enough (people|staff|help)\b/.test(s)) return up ? say('Short on people that day:\n1. Open Schedule on that day. See who is free, and ask them first.\n2. Ask someone to start earlier or stay one hour later.\n3. Nobody? Do less: '+(food ? 'a short menu, and prep the day before.' : out ? 'move a job to another day. Text that customer today.' : 'shorter hours, and no big deliveries that day.')+'\n4. Put a note on the door if the hours change.', go2('Who could cover', 'schedule', 'cover'), go2('Schedule', 'schedule')) : say('Tell whoever runs the day, as early as you can. Know someone who could come in? Say so. Do the customers first, and the rest when it is quiet.', go2('Schedule', 'schedule'), boss);
    if (/\bwho('?s| is| are)? (works?|working|on|scheduled|in)\b/.test(s) && DAYW.test(s)) return say('Who works each day is on Schedule.', go2('Schedule', 'schedule'));
    // ---- a customer's phone ----
    { const m = s.match(/^\s*(?:what(?:'?s| is) )?([a-z]+(?: [a-z.]+){0,2}?)(?:'s)? (?:phone(?: number)?|cell(?: number)?|number|address)\s*[?.!]*$/);
      if (m && !/\b(the|my|our|your|a|an|owner|boss|store|shop|card|tax|order|gift|phone|route|account|model|serial|part|invoice|check|license|emergency|manager|poison|police|home|customers?|how|what|which|lost|wrong|lot|this|their|his|her)\b/.test(m[1])) return up ? say('Customers\' phone numbers are on Who\'s this?: type the name.'+(out ? ' The houses you clean are on their own list.' : ''), go2('Who\'s this?', 'whois'), out ? go2('Houses', 'units') : go2('Customer pickup', 'pickup'))
        : say('Customers\' phone numbers are kept private. Ask '+ask+' to call for you'+(A.viewOn('pickup') && !out ? ', or look at their order on Customer pickup.' : '.'), !out ? go2('Customer pickup', 'pickup') : [], boss); }
    // ---- stock ----
    if (!food && !out && /\b(what|which|anything|stuff|things?|items?|stock)\b[^.?!]{0,25}\b(not|isn'?t|aren'?t|never|doesn'?t|don'?t|won'?t) (sell\w*|mov(e|ing))\b|\bslow (stock|movers|sellers)\b|\bdead stock\b/.test(s)) return A.viewOn('inventory') ? say('Inventory has a list called Not moving: what has not sold in 30 days, and the money stuck in it.\n1. Mark down the oldest, or bundle it with something that sells.\n2. Don\'t reorder it.', go2('Not moving, on Inventory', 'inventory')) : say('A manager sees that on Inventory. Tell them what you notice sitting on the shelf.');
    if (/\bstore credit\b/.test(s) && /\b(what(?:'?s| is| does)|mean|explain)\b/.test(s) && !/\b(rule|policy|owe|limit|balance|left|total)\b/.test(s)) return say('🎁 Store credit is money a customer can spend here later. It is not cash, and it can\'t be paid out.\n1. We give it '+(out ? 'when the owner says so.' : 'for some returns'+(games ? ', for trade-ins and as prizes.' : '.'))+'\n2. It is written down with a number and the amount.\n3. They buy something: take it off, and tell them what is left.', go2('Gift card or store credit', 'gift'));
    // ---- at the counter ----
    if (!out && /\b(can'?t|cannot|couldn'?t|no way to) break (a|the|this)\b|\b(don'?t|do not|didn'?t|not) (have )?enough change\b|\b(don'?t|do not) have (any )?change\b|\b(low|short|out|running low|running out) (on|of) (change|ones|fives|tens|twenties|quarters|coins|small bills)\b|\bno (more )?(change|small bills|coins)\b|\bchange for (a|an) (\$ ?)?(50|100|fifty|hundred)\b(?![^.?!]*\b(dollar )?(pack|item|drink|game|coffee)\b)/.test(s)) return sitAnswer('lowchange');
    // ---- cafe ----
    if (food){
      if (/\b(food |health |business )?(licen[sc]e|permit)s?\b/.test(s) && !/\b(driver|liquor|music)\b/.test(s)) return up ? say('Yes, almost everyone who makes or sells food and drinks needs one.\n1. Your county or state health department gives it. Call them first: they say which one, what it costs, and how long it takes.\n2. They look at the plan of your kitchen and inspect it before you open.\n3. New owner, new address, or a new kitchen? You usually need a new one.\n4. Hang it where people can see it, and write down when it runs out.', go2('What it takes to run one', 'whatittakes', (A.site() || {}).type), go2('Papers and renewals', 'papers')) : say('The owner keeps the licenses. It should hang where people can see it. An inspector asks? Call '+ask+'.', boss);
      if (/\bdate[- ]?(labels?|mark\w*|sticker\w*)\b|\blabels?\b[^.?!]{0,20}\b(write|food|milk|prep)\b|\bwrite on\b[^.?!]{0,15}\blabels?\b/.test(s)) return say('🏷️ On every label: what it is, and the day it was made or opened.\n1. Cold, ready-to-eat food you made or opened keeps 7 days at most, at 41°F or colder. The day you make or open it is day 1.\n2. Write the throw-out day too: made Monday, throw out after Sunday.\n3. The maker\'s own date comes first if it is sooner.\n4. No label, or past the day? Throw it out.\nYour health department\'s rule wins if it is stricter.', go2('Today\'s checklist', 'checklists'));
      if (/\bhow (much|many)\b[^.?!]{0,30}\b(milk|cream|beans|coffee|cups|pastr\w*|bread|food)\b[^.?!]{0,20}\border\b|\border\b[^.?!]{0,15}\bhow (much|many)\b/.test(s)) return say('I don\'t know what you use, so count it once:\n1. For a week, write down how many gallons you open each day.\n2. Count the days until the delivery after this one.\n3. Order: gallons a day × those days, plus one spare day, less what is in the fridge now.\n4. Threw some out last week? Order that much less. Ran out? One day more.\nExample: 4 a day × 3 days + 4 spare − 2 left = 14 gallons.', go2('Inventory', 'inventory'), go2('What was thrown out', 'checklists', 'waste'));
      if (/\b(wast(e|ed|ing)|thr(ow|ew|own)[^.?!]{0,20}(out|away)|tossed|expired|spoiled)\b/.test(s) && /\b(log|write|record|where|track|note)\b/.test(s) || /^\s*waste( log)?\s*$|\b(milk|food|cream|pastr\w*)\b[^.?!]{0,10}\b(thrown|tossed|threw)\b/.test(s)) return say('Log waste is on the closing list. Write what, how much, and why.'+(up ? ' The week\'s total shows on Checklists.' : ''), go2('Log waste now', 'checklists', 'waste'));
      if (/\b(espresso )?machine\b/.test(s) && /\b(down|broken?|broke|no (pressure|water|steam)|won'?t|not working|leak\w*|stopped|error|dead)\b/.test(s) && !/\b(card|register|dish|ice|washing|credit)\b/.test(s)) return say('☕ The espresso machine is down:\n1. Leaking, smoking, or steam where it shouldn\'t be? Turn it off. Don\'t open it: it is hot and under pressure.\n2. Is it plugged in and on? Is the water on, or the tank full?\n3. Turn it off, wait a minute, turn it on. Give it time to heat up. Look at the pressure gauge.\n4. Still down? Put up a note: "Drip coffee, tea and cold drinks today."\n5. '+(own ? 'Call your repair person.' : 'Tell '+ask+' now, so they can call the repair person.')+' Say the make, the model, and what you saw.', go2('Who to call', 'handbook'), boss);
      const ask2 = /\b(how|make|making|what|recipe|steam\w*|froth\w*|which)\b/.test(s) && !/\b(cost|charge|price|sell|sick|allerg\w*|cold|wrong|refund|money|log|order)\b/.test(s), d = ask2 || /^\s*[a-z ]{4,20}\s*[?.!]*$/.test(s) ? DRINKW.find(x => x[0].test(s)) : null;
      if (d && !/\b(nuts?|milk allergy|contains?)\b/.test(s)){ const c = (A.knowCorpus ? A.knowCorpus() : []).find(x => low(x.t).includes(d[2]));
        return c ? say('☕ Your store\'s own card: '+c.t+'\n'+c.body, [['Open the card', c.href]]) : say('☕ '+d[1]+', the usual way:\n'+d[3]+'\n'+(up ? 'You have no recipe card for it yet. Write yours once (cup size, shots, syrup) and this answers with it.' : 'There is no recipe card for it yet. Ask which cup size and how many shots.'), up ? go2('Write the card', 'teach') : boss); }
      if (/\bwhat('?s| is) a shot\b|\bespresso shot\b[^.?!]{0,10}\b(mean|is)\b/.test(s)) return say('☕ A shot is a small, strong coffee made by pushing hot water through fine coffee. It is about 1 to 1.5 oz, and it goes in every latte and cappuccino. A double uses twice as much. Ask which one your store uses in each cup.'); }
    // ---- cleaning ----
    if (out){
      if (/\btax(es|ed)?\b/.test(s) && /\b(clean\w*|charge|customers?|clients?|sales tax|services?|house|invoice)\b/.test(s) && !/\b(income|payroll|1099|write[- ]?off|deduct\w*|set aside|owe)\b/.test(s)){ if (!up) return say('Don\'t guess about tax. Tell the customer: "The owner will tell you." Then pass it on.', boss);
        const n = A.serviceTaxNote ? A.serviceTaxNote() : null, ts = A.taxState ? A.taxState() : {}, site = A.stateTaxHelp && ts.code ? (A.stateTaxHelp(ts.code) || {}) : {};
        return n ? say('🧾 '+n.t+(n.taxed ? '\n1. Get a sales tax permit from the state before you charge it.\n2. Add the tax on every invoice, on its own line.\n3. Keep it apart. It is the state\'s money, not yours.' : ''), [['The state\'s own page', n.url]], go2('Your taxes', 'taxes')) : say('🧾 It depends on the state. Some tax house cleaning, many don\'t.\n'+(ts.label ? 'I have no checked answer for '+ts.label+', so I won\'t guess. ' : 'No state is picked yet. ')+'Ask your state\'s tax office: "Is house cleaning taxed? And office cleaning?" Write down the answer and the date.', site.site ? [[(site.label || 'Your state')+'\'s tax office', site.site]] : []); }
      if (/\b(checks?)\b/.test(s) && /\b(pay|paid|pays|paying|gave|wrote|wants?|take|accept)\b/.test(s) && !/\b(paycheck|background|check (on|in|out|my|the|if|with))\b/.test(s)) return sitAnswer('check');
      if (/\b(driv(e|ing)|travel(ling|ing)?)\b/.test(s) && /\b(paid|pay|between|count\w*|hours|time)\b/.test(s) && !/\b(license|invoice|customer pay)\b/.test(s)) return say('🚗 Driving from one job to the next, during the day, is work time. It is paid.\nDriving from home to the first house, and home from the last one, usually isn\'t.\n'+(up ? '1. Have people stay clocked in from the first house to the last. Then the drive is counted.\n2. They use their own car? Agree on gas or miles in writing.\nThat is the federal rule. Your state may ask for more.' : '1. Stay clocked in between houses.\n2. A drive is missing from your hours? Say so the same day.'), [['The federal rule', 'https://www.dol.gov/agencies/whd/fact-sheets/22-flsa-hours-worked']], up ? go2('Timesheets', 'timesheets') : go2('My hours and pay', 'myhours'), up ? [] : boss);
      if (/\bclock(ed|ing)? ?(in|out)\b/.test(s) && /\b(house|home|customers?|clients?|phone|how do (my|they|the)|from|away|job|site)\b/.test(s) && !/\b(forgot|wrong|missed|fix|late)\b/.test(s)) return up ? say('📱 From their own phone, one tap, wherever they are:\n1. Team: add each person with their email, and send the invite.\n2. They open the invite on their phone and sign in.\n3. At the first house they tap Clock in on Home. After the last one, Clock out.\n4. Their hours show on Timesheets.\nNo phone? They text you the times, and you add them on Timesheets.', go2('Team', 'team'), go2('Timesheets', 'timesheets')) : say('📱 On your own phone: open the app, and tap Clock in on Home when you get to the first house. Tap Clock out after the last one.\nNo Clock in button? Ask the owner to link your login to your name. Until then, text them the times.', [['Home', '#/home']], boss);
      if (/\bnext (house|job|client|customer|clean\w*|home|visit|stop)\b/.test(s)){ const t = A.myShiftsText ? A.myShiftsText() : ''; return say((t ? t.split('\n')[0]+'\n' : '')+'The house, the time and how to get in come from whoever plans the day. Not clear? Ask before you drive.', go2('My schedule', 'schedule'), go2('Houses', 'units'), boss); }
      if (/\bfound\b[^.?!]{0,25}\b(money|cash|wallet|jewel\w*|ring|phone|purse)\b/.test(s)) return say('Leave it where you found it, or put it where they will see it, in the same room.\n1. Take a photo.\n2. Text '+(own ? 'the customer' : ask)+' now: what, which room, what time.\n3. Never take it home "to keep it safe".', boss);
      if (/\bhow long\b/.test(s) && /\b(cleaner|disinfect\w*|spray|toilet|sit|wait|bleach)\b/.test(s)) return say('The label says it: look for "contact time" or "leave on for".\n1. Spray it, and keep it wet the whole time.\n2. Do another job in the same room while you wait.\n3. Then scrub, wipe or rinse the way the label says.\nNever put a second product on top while you wait.', go2('Cleaning guides', 'upkeep'));
      if (cleaning && /\b(shoes|parking|vacuum bag)\b/.test(s)) return null; }
    // ---- games ----
    if (games){
      if (/\bprice\b/.test(s) && /\b(singles?|(magic|pok[eé]mon|trading|rare|old) cards?|cards)\b/.test(s) && /\b(how|what)\b/.test(s)) return up ? say('🃏 One card at a time:\n1. Find the exact card: name, set, number, and if it is shiny (foil).\n2. Look at its condition: corners, edges, scratches. Worn cards sell for less.\n3. Look up what that same card really sells for today, not what people ask for it.\n4. Price it near that. Write the price and the day on the sleeve.\n5. Prices move. Check the costly ones every week.') : say('Don\'t guess a card\'s price. Ask who prices them, or take the customer\'s name and number.', boss);
      if (/\b(save|hold|reserve|book|get)\b[^.?!]{0,15}\b(seat|spot|place)s?\b/.test(s)) return say('Sign them up, so the place is theirs:\n1. Event sign-ups: tap the event, then add their name.\n2. Mark paid, or "Pays at the door".\n3. Full? Take their name and number, in case someone drops out.', go2('Event sign-ups', 'signups'), go2('Events', 'events'));
      if (/\btables?\b/.test(s) && /\b(clos(e|ing)|end of (the )?(night|day)|lock up)\b/.test(s)) return say('🪑 The play tables, at closing:\n1. 15 minutes before: "We close in 15 minutes. Finish this game."\n2. Look under and around each table for cards, dice and bags. Put what you find in a bag with today\'s date, behind the counter.\n3. Count the pieces of the store\'s own games and put them back.\n4. Trash out, wipe the tables, chairs in.', go2('The closing list', 'checklists', 'close')); }
    // ---- opening a shop ----
    if (up && (/\b(cost|how much|money)\b[^.?!]{0,30}\b(to )?(open|start)(ing)?\b(?! (the|my) (drawer|register|day|box|packs?))/.test(s) && !/\b(drawer|what time|hours)\b/.test(s))) return say('It depends on the rent and how much stock you start with, so I won\'t guess one number. Add up:\n1. Before the door opens: deposit and first rent, permits, shelves and equipment, sign, the register, and the first stock.\n2. Three months of rent, pay and bills, because the first months are slow.\n3. 10% extra for what you forgot.\nThe opening plan adds it up with your own numbers.', go2('What it takes to run one', 'whatittakes', (A.site() || {}).type), own ? go2('The opening plan, step by step', 'openshop') : []);
    if (up && !food && !out && /\bwhat (should|do|can) (i|we) (stock|order|buy|carry)( first)?\b[^.?!]{0,10}$|\b(first|opening) (stock|order|inventory)\b/.test(s)) return say('Start small, and with what people already ask for:\n'+(games ? '1. Card packs and boxes of the two or three games people near you play. Ask at a local game night.\n2. 30 to 50 board games: family, party, two-player. One or two of each.\n3. Sleeves, dice, deck boxes, snacks. Small, and they sell with everything.' : '1. The 20% of things most people ask for.\n2. One or two of each, not ten.\n3. Small add-ons by the register.')+'\n4. Keep a third of the stock money back. Use it after 30 days, on what sold.', A.VIEWS.buybudget ? go2('Buying budget', 'buybudget') : [], own ? go2('The opening plan, step by step', 'openshop') : []);
    return null; }
  // k12: "a 2 player game under $30" was looked up as a title. The questions to ask, and what is in stock at that price. The
  // stock list has no player counts, so it says to read the box.
  function gamePick(s){
    const m = s.match(/\b(?:under|below|less than|up to|max)\s*\$?(\d+(?:\.\d+)?)|\$(\d+(?:\.\d+)?)/), max = m ? +(m[1] || m[2]) : 0;
    const ppl = (s.match(/\b(\d+|two|three|four|five|six)[- ]?(?:players?|people)\b/) || [])[1] || '', asks = ['How many will play?', 'How old are they?', 'How long do they want to play?', 'What game did they like before?'].filter((x, i) => i || !ppl);
    const NOT = /\b(cards?|boosters?|packs?|singles?|dice|sleeves?|paints?|brush\w*|mats?|deck ?box\w*|binders?|snacks?|sodas?|drinks?|candy|shirts?|mugs?|minis?|miniatures?)\b/i;
    const L = (((S().inv || {})[S().site]) || []).filter(it => it && it.t && (+it.have || 0) > 0 && (!max || (+it.price > 0 && +it.price <= max)) && (/\b(board|family|party|strategy|kids?'?) ?games?\b/i.test((it.cat || '')+' '+it.t) || !NOT.test((it.cat || '')+' '+it.t))).slice(0, 5);
    return {t:'🎲 '+(ppl ? 'For '+ppl+(ppl === '1' ? ' player' : ' players')+(max ? ' at '+money(max)+' or less' : '')+'. Our list doesn\'t say how many can play, so I can\'t pick by that. Read the side of the box.\n' : '')+(ppl ? 'Ask' : 'Ask four things')+':\n'+asks.map((x, i) => (i + 1)+'. '+x).join('\n')+'\nThen show two games, not ten, and say which one you would pick.'
      +(L.length ? '\nIn stock'+(max ? ' at '+money(max)+' or less' : '')+':\n'+L.map(it => '• '+it.t+(+it.price > 0 ? ' · '+money(+it.price) : '')+' · '+(+it.have)+' in stock').join('\n')+(ppl ? '' : '\nThe players and the age are on the side of the box.') : max ? '\nNothing on the stock list with a price of '+money(max)+' or less. Look at the shelf too.' : ''), acts:go2('Look one up', 'cwant')}; }
  A.firstAnswer = q => { const s = low(q); if (!s.trim()) return null;
    { const m = safetyAsk(q); if (m && (m.id === 'accused' || (!A.unsafeOut(q) && A.safeTopic(q) !== 'creep'))) return m; }
    if (A.unsafeOut(q)) return sitAnswer('unsafe');
    const tp = A.safeTopic(q), ks = kindSit(q);
    if (!tp && !(ks && KSAFE.includes(ks) && !/\bhow (do|should|to)\b/.test(s))){ const l = ownLesson(q); if (l) return l; }
    { const k3 = kindNow(s, tp); if (k3) return k3; }
    const ka = !tp && kindAsk(s); if (ka) return ka;
    if (ks && (!tp || (/^(rudeme|shaken)$/.test(tp) && !/\b(yell\w*|scream\w*|swear\w*|threat\w*|insult\w*)\b/.test(s)))) return sitAnswer(ks);
    if (tp) return null;
    const own = ownAnswer(q); if (own) return own;
    const up = A.RANK[S().tier] >= A.RANK.manager, when = /\b(today|yesterday|month|year|goal|january|february|march|april|june|july|august|september|october|november|december)\b/.test(s);
    if (!when && !/\bhow (do|can|should|to)\b|%|\$/.test(s) && (/\b(make|made|making|earn\w*|turn\w*)\b[^.?!]{0,12}\b(money|profit)\b|\b(are|am|were) (we|i) (even )?profitable\b|\bhow (did|are|is) (we|i|business|the (shop|store|cafe|café|week)) (do|doing|going|go)\b/.test(s)))
      return up && A.viewOn('week') ? {t:'Weekly summary shows it, week by week: sales in, what was spent, and what is left. I won\'t guess a number here.', acts:[['Weekly summary','#/week'], ['Money','#/money']]}
        : {t:'The owner and managers see that. Ask one of them.', acts:[]};
    if (A.VIEWS.schedule && A.viewOn('schedule') && !/\bmy shift\b|\b(customers?|clients?|fees?|bills?|rent|payment|books?|dust)\b/.test(s) && ((STAFFW.test(s) && /\b(late|no[- ]?show\w*|didn'?t show|not coming|cover)\b/.test(s)) || /\b(need|find|get|who (can|could)) (a |some(one|body) to )?cover\b/.test(s)))
      return {t:'Someone late or not coming in:\n1. Call or text them first. Are they OK?\n2. Still short? See who could cover, and text them.\n3. Nobody can? '+(S().tier === 'owner' ? 'Open late or close early, and put a note on the door.' : 'Tell the owner.'), acts:[['Who could cover','#/schedule/cover']]};
    if (/\bhow many (people|staff|baristas?|cleaners?|servers?|clerks?)\b[^.?!]{0,15}\b(need|schedule|have on|put on)\b/.test(s) && A.VIEWS.schedule && A.viewOn('schedule'))
      return {t:'Schedule shows who is on each day. Look at the same day last week: was it a scramble, or too quiet? Add or drop one person from there.', acts:[['Schedule','#/schedule']]};
    const toOwn = S().tier !== 'owner' && A.viewOn('needowner') ? [['I need the owner','#/needowner']] : [];
    if ((FOODK() || OUTK()) && /\bwhat (should|do|can) (i|we) charge\b|\bhow much (should|do|can) (i|we) charge\b|\b(what|how much) (does|do|did|will)\b[^.?!]{1,40}\bcosts? (me |us )?to (make|do|clean)\b|\bwhat should (a|an|one|my) [^.?!]{1,30}\bcost\b|\bquot(e|ing) (a|the|this|for)\b|\bhow (do|should) (i|we) price\b/.test(s))
      return up ? {t:'I won\'t guess a price. Work it out:\n'+(FOODK() ? '1. Add up what goes in it, the cup and the lid too.\n2. Add the minutes of work it takes.\n3. Add a share of the rent and bills, and something to keep.' : '1. Count the hours it will take, and the drive.\n2. Times what an hour of work costs you, pay and payroll taxes.\n3. Add supplies, gas and insurance, and something to keep.')+'\nThen check what others near you charge.', acts:S().tier === 'owner' && A.suits({only:['cleaning']}) ? [['Price a cleaning','#/hire/price']] : []}
        : {t:'Prices are the owner\'s call. Don\'t guess a number. Take their name and number, and what they want.', acts:toOwn};
    if (FOODK() && /\b(health|food) (inspect\w*|department|dept)\b|\binspect(or|ion)\b/.test(s))
      return up ? {t:'Ask your local health department for the form its inspectors use. Put its lines on a checklist, and walk through it once a week.\nHave these ready to show:\n1. The fridge and freezer temperatures: Checklists.\n2. What was thrown out, and why: Log waste.\n3. Cleaning and repairs, with dates: Upkeep.\n4. Your license, on the wall.\nThey found something? Fix it while they are there if you can.', acts:[].concat(go2('Fridge temperatures, on Checklists', 'checklists'), go2('Waste log', 'checklists', 'waste'), go2('Upkeep', 'upkeep'))}
        : {t:'An inspector is here? Be polite, let them in, and call the manager or the owner now. Answer what you know. Don\'t guess.', acts:toOwn};
    if (A.words && !A.words().isBook && /\b(stock|items?|inventory|products?|games?|things?)\b/.test(s) && /\b(slow|dead|stale)\b|\b(not|isn'?t|aren'?t|doesn'?t|don'?t|won'?t|never) (sell|sells|selling|moving|move)\b/.test(s))
      return !A.viewOn('inventory') ? {t:'A manager sees that on Inventory. Tell them what you notice sitting on the shelf.', acts:[]} : {t:'Inventory shows what you have and how much of it. Look for items with a high count that you keep walking past. Mark them down, bundle them, or stop ordering them.', acts:[['Inventory','#/inventory']]};
    return null; };
  // Big pointers to ready answers, for screens that would otherwise say "not written down yet".
  // opts.strong (round 23, council r40): only situations hit by a real topic word, not "pay"/"charge" in passing.
  A.readyAnswers = (q, n, opts) => { const hits = findSituations(q, 2).filter(x => !(opts && opts.strong) || x.strong >= 1).sort((a, b) => b.strong - a.strong || b.sc - a.sc).slice(0, n || 2); if (!hits.length) return null;
    return h('div',{class:'readyans'}, h('p',{class:'small'}, h('b',null,'Ready answer on Need a decision?')),
      ...hits.map(x => h('a',{class:'btn ghost',href:'#/away/'+x.id,style:'display:flex;min-height:3rem;font-size:1.1rem;text-align:left;justify-content:flex-start;margin:.25rem 0'}, h('span',{'aria-hidden':'true'}, x.ic+' '), x.t+' ›'))); };
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager && (A.demo || !A.myRole || A.RANK[A.myRole] >= A.RANK.manager);
  // Wave 10 (zv332 #7, council r127 F): limits, I'm away and who's in charge are the owner's alone (the server keeps them too)
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const HB = () => { const s = S(); s.handbook = s.handbook || {}; const x = s.handbook[s.site] = s.handbook[s.site] || {};
    x.away = x.away || {}; x.away.lim = Object.assign({}, R.LIMIT_DEFAULTS, x.away.lim || {}); x.awayLog = Array.isArray(x.awayLog) ? x.awayLog : []; x.contacts = x.contacts || []; return x; };
  const AW = () => HB().away;
  const today = () => isoDay(new Date());
  // fixw40 (r06): "Away from" starts it by itself on that day (saving ahead said "Welcome back.")
  const tripNow = () => { const a = AW(); return !!(a.on && (!a.from || a.from <= today()) && (!a.until || a.until >= today())); };
  // fixp13 (p30): regular days off ("I'm in Fri-Sun only"): away.offDays [0-6, Sunday = 0], every week, next to the trip dates
  const DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const weekOff = () => (Array.isArray(AW().offDays) ? AW().offDays : []).includes(new Date().getDay());
  const awayNow = () => tripNow() || weekOff();
  const backOn = () => tripNow() ? AW().until || '' : ''; // a regular day off has no "until"
  const awaySoon = () => { const a = AW(); return !!(a.on && a.from && a.from > today() && (!a.until || a.until >= a.from)); };
  const owner = () => AW().who || 'The owner';
  // fixp6 (p13): expenses someone else logged from the day the owner left (to the day back), not looked over yet
  const expAway = () => { const a = AW(), f = a.from || (a.on && a.at ? isoDay(new Date(a.at)) : ''); if (!isOwner() || !f) return [];
    return (S().exp || []).filter(x => x.by && !x.seen && x.at && x.site === S().site && isoDay(new Date(x.at)) >= f && (!a.until || isoDay(new Date(x.at)) <= a.until)); };
  const inCharge = () => AW().charge || 'the person in charge';
  // fixp5 (p13): over a limit while the owner is away, one plain line with their note (no new approver: policy stays theirs)
  const awaySay = () => { if (!awayNow()) return null; const a = AW();
    return h('p',{class:'msg warn awaysay'}, h('b',null, owner()+' is away'+(backOn() ? ' until '+A.fmtDate(backOn())+': tell the customer when they can expect an answer.' : ': tell the customer you will call when they are back.')), ' Take their name and number below.', a.note ? ' Their note: '+a.note : ''); };
  const fmtLim = (k, v) => k === 'discount' ? v+'%' : money(+v || 0);
  // Anchor 3 (a11): $25.32 went over a $25 limit only because of the tax. Same rule, said plainly.
  const taxOver = (v, L) => { const r = A.salesTax ? A.salesTax() : null; return r > 0 && L > 0 && v > L && v / (1 + r / 100) <= L + 0.005; };
  // Anchor 4 (a11): over by less than $1 says so plainly: "$25.32 with tax is 32¢ over your $25.00 limit". Wording only.
  const overSay = (v, L) => { const c = Math.round((v - L) * 100), tx = taxOver(v, L);
    return tx || c < 100 ? money(v)+(tx ? ' with tax' : '')+' is '+(c < 100 ? c+'¢ ' : '')+'over your '+fmtLim('refund', L)+' limit' : 'That\'s over your '+fmtLim('refund', L)+' limit'; };
  // Wave 10 (zv338, council r127): a clerk without the cash training gets someone to hand over the cash. Store policy, so
  // it stays until the owner says otherwise. Wave 12 (a11): then the answer no longer also says "Nobody needs to call anyone".
  const fetchWho = () => { let on = []; try { on = window.SSShifts && SSShifts.onClock ? SSShifts.onClock() : []; } catch(e){}
    const m = on.find(p => A.RANK[p.tier] >= A.RANK.manager && !A.samePerson(p.n, A.me())), c = AW().charge;
    return m ? m.n : c && !A.samePerson(c, A.me()) ? c : 'a manager or the owner'; };
  const cashSay = () => { const b = A.cashRefundBlock && A.cashRefundBlock();
    // Dec 27 anchor 12 (a11): it didn't say why. The reason is the cash training (the store's rule), so it says so.
    return b === 'train' ? 'Get '+fetchWho()+' to hand over the cash, until you finish the cash training.' : b === 'count' ? 'Count the drawer in first (Cash drawer), then hand over the cash.' : ''; };
  A.refundCashSay = cashSay;
  // fixw34 (anchor 22, a11): after a yes, where to do the return in one line ("Orders" read as part of this app):
  // "Now in the Shopify POS app (the register): Orders → find the sale → Return → Cash".
  const TENDER = {check:'Check or bank transfer', cash:'Cash', card:'Card (the way they paid)', gift:'Gift card'};
  // fixw40 (r05): "Sell them a gift card" read as taking their money. It is given, and the item goes back in stock.
  const giftSay = v => 'Give them a gift card for '+(+v > 0 ? money(+v) : 'the amount')+' (no money taken: it is their store credit). Put the item back in stock';
  // fixp4 (p10): with the app's gift card list on, the credit is made here (Make the store credit), so the register
  // never also says "give them a gift card": one credit, not two
  const appCr = () => !!(A.giftRefundBtn && A.viewOn && A.viewOn('gift'));
  const crReg = v => appCr() ? 'store credit (no sale to find? Just put the item back in stock). Then tap Make the store credit below: no gift card on the register' : 'store credit or a gift card (no sale to find? '+giftSay(v)+')';
  const retNow = x => OUTK() ? h('p',{class:'small regsteps retnow'}, h('b',null,'Now: '), x.paid === 'none' ? 'take it off the invoice, and tell them the new total.' : 'pay them back '+(RET_TO[x.paid] || 'the way they paid')+', and write it on that job.') : h('p',{class:'small regsteps retnow'}, h('b',null,'Now in '+(A.regApp ? A.regApp() : 'your register')+': '),
    'Orders → find the sale → Return → '+(x.how === 'full' ? TENDER[x.paid] || 'the way they paid' : crReg(x.amt))+'.'+(/^food or drink/.test(x.ans || '') ? ' Don\'t put it back in stock.' : ''));
  // fixw34 (anchor 22, a11): a cash refund waits for a manager or the owner (cash training not done) and nobody who can
  // hand it over is on the clock: one tap to reach the owner, and what to say. The cash rule itself stays the owner's.
  // The owner's number is used only when they said "anything over the limits" may reach them (away or not; security v413).
  const sentLine = at => h('p',{class:'small sentok cashasked',role:'status'}, '✓ Sent to the owner at '+A.clockAt(at)+' (needed today). Their answer shows under My questions.');
  const cashAlone = x => {
    if (x.how !== 'full' || x.paid !== 'cash' || !A.cashRefundBlock || A.cashRefundBlock() !== 'train') return null;
    let on = []; try { on = window.SSShifts && SSShifts.onClock ? SSShifts.onClock() : []; } catch(e){}
    if (on.some(p => A.RANK[p.tier] >= A.RANK.manager && !A.samePerson(p.n, A.me()))) return null;
    const a = AW(), amt = money(+x.amt || 0), hid = A.sharedTablet && A.sharedTablet() && !A.whoNow();
    const ph = !hid && a.reach === 'over' ? String(a.phone || '').replace(/[^\d+]/g, '') : '';
    const ask = 'Cash refund of '+amt+' waiting at the store. I can\'t hand over cash yet (cash training). Can you come in or call me?';
    const box = h('div',{class:'cashalone'}, h('p',{class:'small'}, h('b',null,'No manager or owner here right now.')));
    if (ph) box.append(h('a',{class:'btn sm textowner',href:'sms:'+ph+'?&body='+encodeURIComponent(ask+' - '+String(A.me() || '').replace(' (sample)',''))},'Text the owner now'));
    else if (x.cashAsk) box.append(sentLine(x.cashAsk));
    else if (A.ownerAsk) box.append(h('button',{class:'btn sm cashsend',type:'button',onclick:e => { const e2 = HB().awayLog.find(y => y.id === x.id) || x; if (e2.cashAsk) return;
      if (!A.ownerAsk(ask, true)) return; e2.cashAsk = new Date().toISOString(); const k = A.knowMine && A.knowMine().find(a => !a.done && a.q === ('TODAY: '+ask).slice(0, 1200)); if (k) e2.cashAskId = k.id; A.save(); e.currentTarget.replaceWith(sentLine(e2.cashAsk)); }},'Send to the owner (needed today)'));
    box.append(h('p',{class:'small cashsay'}, h('b',null,'Nobody here? Say: '), '"Sorry for the wait. A manager has to hand over cash refunds. Can I take your name and number? We\'ll call you as soon as your '+amt+' is ready."'));
    return box; };
  // fixp7 (p18): a cash refund written down while the cash had to wait (cash training, drawer not counted in) is not
  // given yet. Once it is handed over, "I gave the cash" marks it, and the urgent ask to the owner closes as handled.
  const heldCash = x => !!(x && x.wait && !x.gave && x.how === 'full' && x.paid === 'cash' && x.ok);
  const gaveSay = x => 'Handled: the cash was given by '+String(x.gaveBy || '').replace(' (sample)', '')+' at '+A.clockAt(x.gave)+'. Nothing to do.';
  const cashAskOf = x => x.cashAskId && A.knowAsksAbout ? A.knowAsksAbout(y => y.id === x.cashAskId)[0] : null;
  const gaveIt = (x, undo) => { const e2 = HB().awayLog.find(y => y.id === x.id) || x, a = cashAskOf(e2);
    if (undo){ if (a && a.done === 'reply' && a.reply === gaveSay(e2)){ delete a.done; delete a.reply; delete a.repliedBy; delete a.repliedAt; } delete e2.gave; delete e2.gaveBy; }
    else if (!e2.gave){ e2.gave = new Date().toISOString(); e2.gaveBy = A.me(); if (a && !a.done) Object.assign(a, {done:'reply', reply:gaveSay(e2), repliedBy:A.me(), repliedAt:e2.gave}); }
    A.save(); return e2; };
  const heldLine = (x, redo) => { const b = A.cashRefundBlock && A.cashRefundBlock(), amt = money(+x.amt || 0);
    if (x.wait && x.gave) return h('p',{class:'small cashgave',role:'status'}, '✓ Cash given by '+String(x.gaveBy || '').replace(' (sample)', '')+' at '+A.clockAt(x.gave)+'.'+(x.cashAskId ? ' The ask to the owner is closed: nothing for them to do.' : '')+' ',
      Date.now() - Date.parse(x.gave) < 2 * 6e4 ? h('button',{class:'linkbtn',type:'button',onclick:() => redo(gaveIt(x, true))},'Undo') : '');
    if (!heldCash(x)) return null;
    return h('p',{class:'retheld'}, h('b',null,'Written down, not given yet: '), b === 'train' ? 'the cash waits for '+fetchWho()+' (or for you, once you finish the cash training). ' : b === 'count' ? 'the cash waits until the drawer is counted in (Cash drawer). ' : 'hand over the '+amt+' now. ',
      // fixp8 (p18): the training comes back to this refund; the count-in is one tap from here
      b === 'train' ? h('a',{class:'btn sm trainnow',href:'#/cashtrain/refund.'+x.id},'Take the 5-minute cash training now') : !b ? h('button',{class:'btn sm cashgivebtn',type:'button',onclick:() => redo(gaveIt(x))},'I gave the '+amt+' cash')
        : b === 'count' ? h('a',{class:'btn sm countinnow',href:'#/till'},'Count the drawer in ›') : ''); };
  // Round 42 (zv200, council r87): Saved by you today showed a 12% discount as "$12.00". One way to show a decision's amount.
  A.fmtSitAmt = (sit, v) => fmtLim((R.SITUATIONS.find(s => s[0] === sit) || [])[4], v);
  // Wave 9 (zv326 #1, council r126 E): one plain result line for a return, from the store's rule and the answers:
  // "Full refund to their card: $18.99", "Store credit: $18.99", or "Ask the owner" when the rule doesn't decide.
  const RET_TO = {check:'by check or bank transfer', none:'off what they owe', cash:'in cash', card:'to their card', gift:'to the gift card or store credit'};
  const retRes = (how, paid) => how === 'full' ? 'Full refund'+(RET_TO[paid] ? ' '+RET_TO[paid] : ', the way they paid') : how === 'credit' ? 'Store credit'
    : how === 'ask' ? 'Ask the owner' : how === 'elsewhere' ? 'No refund (not bought here)' : how === 'rule' ? 'No refund (the store\'s rule)' : '';
  const noRef = how => how === 'elsewhere' || how === 'rule'; // anchor 5 (a01): the owner's rule says no return for this item
  A.retLine = x => { const t = x.res || retRes(x.how, x.paid); return t ? t+(+x.amt > 0 && !noRef(x.how) ? ': '+money(+x.amt) : '') : ''; };
  // Anchor 5 (a01): "the limit the owner set" only once the owner saved the limits; before that it is the app's starter
  const limWho = () => AW().limAt ? 'the limit the owner set' : 'starter limit; the owner can change it';
  const ownRet = () => A.storeRule ? A.storeRule('returns') : A.storeRules && A.storeRules().find(x => x.sid === 'returns');
  let pick = null, jump = false, retKeep = null, retPre = null, retIds = 0;
  // Wave 6 (zv298 #3, council r124 B13): Ask answers "no receipt return" with the short rule here, and its button opens
  // the return questions with "No receipt" already picked. The limit is the owner's number, never a guess.
  A.noReceipt = () => { const mine = ownRet(), lim = AW().lim.refund;
    return {rule:mine ? mine.rule : 'No receipt means store credit, not cash.', starter:!mine,
      steps:['Look for the sale under their name or the date (Customer pickup, or Orders on the register). Found it? Then it is a return with a receipt.',
        'Not found: store credit at today\'s price'+(+lim ? ', up to '+fmtLim('refund', lim)+' on your own ('+limWho()+')' : '')+'. Say kindly: "I can do store credit for it today."',
        (+lim ? 'Over '+fmtLim('refund', lim)+', or they want cash: ' : 'They want cash: ')+'don\'t give it yet. Tap I need the owner.'],
      go:Object.assign(() => { retPre = {q:{here:null, cond:null, when:null, rec:'no', paid:null}, at:Date.now()}; lastParam = ''; location.hash = '#/away/refund'; A.route(); }, {href:'#/away/refund'})}; };

  // A return asks about the real case first: condition, how long ago, receipt (round 4 bots: the refund answer only
  // checked the dollar limit and said "Yes" to a read paperback with no receipt). Uses the store's returns rule, or the
  // starter rule until the owner writes one.
  // st.v tells the amount check below what this answered, so the screen never says two different things (round 10:
  // helper said store credit, the amount box said "Yes, go ahead", read as a cash refund for a book bought on Amazon).
  // Wave 4 (zv282, council r122): the picks lived only in this card, so any redraw of the screen (a sync, a module
  // loading) wiped them and the Check button said "answer the questions first". They are kept (retKeep) until another
  // situation is opened, 2 hours at most. Once all four are answered, a short answer line shows by the questions and the
  // full answer scrolls into view. We're already on Need a decision?, so the rule doesn't send people here again.
  function returnHelp(r, st){
    st = st || {};
    // fixw40 (r03): "looks read" only in a bookstore
    const book = !A.words || A.words().isBook, readW = t => book ? t : t.replace(/looks read/g, 'looks used');
    const start = readW(((R.RULES.find(x => x[0] === 'returns') || [])[2] || '').replace(/ Not sure\? Use Need a decision\? or ask the owner\./, ' Not sure? Ask the owner.'));
    if (!retKeep || Date.now() - retKeep.at > 2 * 36e5) retKeep = retLoad() || {q:{ban:null, here:null, cond:null, when:null, rec:null, paid:null}, at:Date.now()};
    const q = retKeep.q, out = h('div',{tabindex:'-1',class:'retout'}), pin = h('p',{class:'msg retpin',hidden:true}), rule = h('p',{class:'retrule',style:'font-size:1.05em;margin:.3em 0'});
    // Dec 27 anchor 10 (a11): the whole refund card was a live region, so each tapped answer read it all out. Now only the verdict line.
    // Wave 7 (zv313 #1): the days come from the owner's rule ("within 14 days"), 30 until it has a number
    const fit = A.returnFit ? A.returnFit(r ? r.rule : start) : {days:null, off:[], except:false}, days = fit.days || 30;
    // Anchor 5 (a01): the owner's rule names things that can't be returned (cut yarn, final sale): that is asked first
    const ban = !!(r && fit.except);
    // fixw40 (r03): the owner's rule says no cash refunds, or store credit / exchanges only: the helper never answers
    // "Full refund in cash" (or a full refund at all) against it. It points to the rule and to the owner.
    const rt = r ? String(r.rule || '').toLowerCase() : '';
    const noCash = /\bno cash\b|\bnot (in|as) cash\b|\bnever (give |refund )?(in )?cash\b|\bcash refunds? (are )?not\b/.test(rt);
    const creditOnly = /\b(store credit|exchanges?) only\b|\bonly (store credit|exchanges?)\b/.test(rt);
    const ruleStop = full => !r || !full ? '' : creditOnly ? 'store credit or exchanges only' : noCash && q.paid === 'cash' ? 'no cash refunds' : '';
    // fixw42 (b02): with no receipt the clerk has only the price sticker (before tax). The box asks for that, and the
    // credit adds the store's sales tax, unless the owner's rule says no tax ('' = the rule doesn't say: tax is added).
    const taxRule = /\b(before|without|no|minus|less|excluding|not including)\s+(sales\s+)?tax\b|\bpre-?tax\b/.test(rt) ? 'no' : /\b(with|plus|add|adds|including|incl\.?)\s+(the\s+)?(sales\s+)?tax\b|\btax included\b/.test(rt) ? 'yes' : '';
    const outK = OUTK(), GAMEK = () => !!(A.suits && A.suits({only:['games']})), isFood = () => FOODK() && q.item === 'food';
    st.noRec = () => q.rec === 'no' && !noRef(st.v) && !isFood();
    st.taxRule = taxRule;
    st.credit = v => { const r = A.salesTax ? +A.salesTax() || 0 : 0; v = +v || 0;
      return !st.noRec() || !(r > 0) || taxRule === 'no' || !(v > 0) ? v : Math.round(v * (100 + r)) / 100; };
    // Round k1: food is made again or refunded, never restocked; an opened pack can't be sold again
    // Round k2 (k07): a cleaning isn't "like new" or bought on Amazon. Two questions: would going back fix it, and how they paid.
    const Q = outK ? [['back','Can we go back and fix it, free?',[['yes','Yes, they want that'],['no','No, they want money back']]], ['paid','How did they pay?',[['cash','Cash'],['card','Card'],['check','Check or bank transfer'],['none','Not paid yet']]]] : [...(FOODK() ? [['item','What is it?',[['food','Food or drink'],['goods','Something else (a mug, a bag of beans)']]]] : []), ...(ban ? [['ban','Is it something your rule says can\'t be returned?',[['no','No'],['yes','Yes']]]] : []),['here','Did they buy it here?',[['yes','Yes'],['unsure','Not sure'],['else','Somewhere else (Amazon, another store)']]],
      ['cond','How is it?',[['new','Like new or unopened'],['used',book ? 'Looks read or used' : 'Looks used']].concat(GAMEK() ? [['opened','Opened packs or boxes']] : [])],
      ['when','When did they buy it?',[['in','In the last '+days+' days'],['old','Longer ago, or not sure']]],
      ['rec','Proof they bought it here?',[['yes','Receipt, or I found it under their name'],['gift','Gift receipt (it was a present)'],['no','No receipt']]],
      // Wave 5 (zv289): how they paid, so a cash refund reaches the drawer count-out
      ['paid','How did they pay?',[['cash','Cash'],['card','Card'],['gift','Gift card or store credit']]]];
    // Anchor 19 (a11): the questions still to answer before Check (none once the answer is already "no refund")
    // How they paid is asked only while it could still be a full refund (store credit doesn't need it)
    st.left = () => { if (outK) return q.back === 'no' ? (q.paid ? [] : ['How did they pay?']) : [q.back ? 'They want money back? Tap that above' : 'Can we go back and fix it, free?'];
      if (isFood()) return q.paid ? [] : ['How did they pay?'];
      if ((ban && q.ban === 'yes') || q.here === 'else' || q.cond === 'opened') return [];
      const rest = Q.filter(([k]) => k !== 'paid' && !q[k]).map(x => x[1]), full = (q.here === 'yes' || (q.here === 'unsure' && q.rec !== 'no')) && q.cond === 'new' && q.when === 'in' && q.rec === 'yes';
      return rest.concat(!q.paid && (rest.length || full) ? ['How did they pay?'] : []); };
    // How to actually do it on the register (round 5: "it says store credit but not how").
    // Wave 10 (zv338 #3): only the steps for the answer given, so a full refund doesn't read like store credit.
    const how = v => h('p',{class:'small regsteps'}, h('b',null,'On the register: '), 'once Check says yes, Orders → find the sale (name, date or receipt number) → Return → pick the item → '
      + (v === 'full' ? 'refund it '+(RET_TO[q.paid] || 'the way they paid')+'.' : (appCr() ? 'refund it to store credit. No sale to find? Put the item back in stock and write why in the note above. The credit is made in this app after Check, not as a gift card on the register.' : 'refund it to store credit or a gift card. No sale to find? '+giftSay(st.amt && st.credit(st.amt.value))+', and write why in the note above.')));
    // Wave 9 (zv326 #1): the answers are saved with the decision, in short words the owner can read
    const ANS = {back:{yes:'we go back and fix it', no:'they want money back'}, item:{food:'food or drink', goods:'not food'}, ban:{no:'not an item the rule excludes', yes:'an item the store\'s rule excludes'}, here:{yes:'bought here', unsure:'not sure it was bought here', else:'bought somewhere else'}, cond:{new:'like new', used:'looks used', opened:'opened packs'},
      when:{in:'in the last '+days+' days', old:'longer ago or not sure'}, rec:{yes:'receipt or found', gift:'gift receipt', no:'no receipt'}, paid:{cash:'paid cash', card:'paid by card', gift:'paid by gift card or store credit', check:'paid by check or bank transfer', none:'not paid yet'}};
    // The pin: one result line, with the amount once it is typed below. Anchor 4 (a11): it leads with what you can do
    // ("You can do this" or "Over your limit: send it to the owner") and one next step; the rest is under Why? below.
    // fixp10 (p21): quiet (after Check or Send): A.srSay reads the one verdict, so this live line says nothing then
    // fixp12 (p21): the line is no live region any more (it was read with the verdict, and again on later screens). A new
    // rule line (after a tap, or the amount crossing the limit) is read once through A.srSay; after Check or Send, never.
    let pinWas = '';
    const pinSpeak = quiet => { const b = pin.querySelector('.retline'), t = pin.hidden || !b ? '' : b.textContent.replace(/^→ /, '').trim(); if (t !== pinWas && t && quiet !== true && A.srSay) A.srSay(t); pinWas = t; };
    const pinSay = quiet => { pinDraw(quiet); pinSpeak(quiet); };
    const pinDraw = quiet => { const how = st.v, amt = st.amt ? st.credit(st.amt.value) : 0;
      // fixw35 (anchor 23, a11): the rule's answer, in one big line above Check, as soon as the answers decide it. The
      // line keeps its space while empty, so Check doesn't move under a finger.
      rule.replaceChildren(h('b',null,'The rule says: '+(how ? retRes(how, q.paid) : '…'))); rule.style.visibility = how ? '' : 'hidden'; if (st.taxSay) st.taxSay();
      out.hidden = false; pin.hidden = !how; if (!how) return pin.replaceChildren();
      const over = !noRef(how) && st.lim && amt > st.lim, line = A.retLine({how, paid:q.paid, amt});
      // Anchor 7 (a11): "You can do this" sat next to "Get a manager to hand over the cash". Only the line that fits this person.
      const cashNow = how === 'full' && q.paid === 'cash' && !over && st.lim ? cashSay() : '';
      const logged = amt && HB().awayLog.find(x => x.sit === 'refund' && x.by === A.me() && !x.undone && x.amt === amt && Date.now() - Date.parse(x.at) < 10 * 6e4);
      // fixw34 (anchor 22, a11): once checked and yes, the box under Check says it all (decision, register steps, Undo).
      // This line and the answer below hide, so three boxes don't repeat it with an old "Next: tap Check my limit".
      const doneYes = !!(logged && logged.ok && !over && !noRef(how) && how !== 'ask' && (logged.how || null) === how);
      if (doneYes){ out.hidden = pin.hidden = true; rule.style.visibility = 'hidden'; return pin.replaceChildren(); }
      // w29 (a11): once it went to the owner, an old "send it… Next: tap Check" read as more to do. It says sent, no Next.
      // fixp11 (p25 #3): sent to the owner as "Ask the owner": done, no "Next: tap Check my limit"
      if (logged && logged.sent && how === 'ask') return pin.replaceChildren(h('b',{class:'retline'}, '→ Sent to the owner.'), ' Done. Tell the customer the owner will call.');
      if (logged && logged.sent && over) return pin.replaceChildren(h('b',{class:'retline'}, '→ Over your limit: sent to the owner.'), ' '+overSay(amt, st.lim)+'.');
      const typeIt = t => st.amt ? h('button',{class:'linkbtn amtnow',type:'button',onclick:() => { st.amt.scrollIntoView({block:'center'}); st.amt.focus(); }}, t) : t;
      pin.replaceChildren(h('b',{class:'retline'}, '→ '+(noRef(how) ? line+'.' : how === 'ask' && st.stop ? 'Ask the owner: your store\'s rule says '+st.stop+'.' : how === 'ask' ? 'Ask the owner. The store rule doesn\'t decide this one.'
        : over ? 'Over your limit: send it to the owner.' : !st.lim ? line+'. The owner set no limit, so ask them first.' : (cashNow ? '' : 'You can do this. ')+line+(st.lim && !amt ? (/,/.test(line) ? ',' : '')+' if it\'s '+fmtLim('refund', st.lim)+' or less' : '')+'.')), ' ',
        how === 'full' && fit.except && !ban && !over ? 'First check the store rule above: some things get no refund. ' : '',
        // fixw38 (anchor 26, a08): over the limit, Send is right here at once (it writes the decision down, as Check does)
        noRef(how) ? 'Say it kindly, as below.' : over ? h('span',null, overSay(amt, st.lim)+'.', logged || !st.check ? '' : [' ', h('button',{class:'btn sm sendnext',type:'button',onclick:() => st.check(),'aria-label':'Send to the owner. Next: add their phone, then send'},'Send to the owner ›')]) // anchor 11 (a08): once logged, the one status line is just above
        : how === 'full' && !q.paid ? 'Next: tap How did they pay?' : amt ? (st.lim && how !== 'ask' ? 'Inside your '+fmtLim('refund', st.lim)+' limit. ' : '')+'Next: tap Check my limit.'
        : h('span',null,'Next: ', typeIt(st.noRec() ? 'type the price on the sticker above' : 'type the total on the receipt above'), ' and tap Check.'), cashNow ? h('b',{class:'cashfetch'},' '+cashNow) : ''); };
    if (st.amt) st.amt.addEventListener('input', pinSay);
    st.pinSay = pinSay;
    // w28 (a11): the answers picked, repeated in the result in short words ("Cash · receipt · like new")
    const SHORT = {back:{yes:'we fix it', no:'money back'}, item:{food:'food or drink', goods:'not food'}, ban:{no:'no', yes:'yes'}, here:{yes:'yes', unsure:'not sure', else:'somewhere else'}, paid:{cash:'cash', card:'card', gift:'gift card', check:'check or transfer', none:'not yet'}, rec:{yes:'receipt', gift:'gift receipt', no:'no receipt'}, cond:{new:'like new', used:'looks used', opened:'opened packs'}, when:{in:'last '+days+' days', old:'longer ago'}};
    // fixw38 (anchor 26, a11): the line sits right above Check my limit, and updates on every tap
    // fixp9 (p21, screen reader): every question in order, each with its name ("Bought here: yes · Paid: card"), and the
    // line keeps its space from the start, so Check doesn't move down after the first tap.
    const SQ = outK ? [['back','Fix it'],['paid','Paid']] : [...(FOODK() ? [['item','What']] : []), ['ban','Rule excludes it'],['here','Bought here'],['cond','Condition'],['when','When'],['rec','Proof'],['paid','Paid']].filter(([k]) => ban || k !== 'ban'), segs = {}, asked = k => outK ? k === 'back' || q.back === 'no' : !FOODK() || k === 'item' || (q.item === 'goods' ? true : q.item === 'food' && k === 'paid');
    const chosenEl = h('p',{class:'small retchosen'});
    const chosen = () => { const any = SQ.some(([k]) => q[k]); chosenEl.style.visibility = any ? '' : 'hidden';
      chosenEl.replaceChildren(h('b',null,'Your answers:'), ' '+SQ.filter(([k]) => asked(k)).map(([k, l]) => l+': '+(q[k] ? SHORT[k][q[k]] : 'not yet')).join(' · ')); };
    // and the space under the questions only grows, so what is below doesn't jump while tapping
    const hold = () => requestAnimationFrame(() => { if (out.isConnected && out.offsetHeight > (parseFloat(out.style.minHeight) || 0)) out.style.minHeight = out.offsetHeight+'px'; });
    const say = () => { sayNow(); hold(); };
    const sayNow = () => {
      Object.keys(segs).forEach(k => { segs[k].style.display = asked(k) ? '' : 'none'; });
      st.paid = q.paid; st.stop = ''; chosen(); if (st.recSay) st.recSay();
      st.ans = Object.keys(ANS).filter(k => q[k] && asked(k) && (ban || k !== 'ban')).map(k => ANS[k][q[k]]).join(', ');
      if (outK){ st.v = q.back === 'no' ? 'full' : null; pinSay();
        if (!q.back) return out.replaceChildren();
        if (q.back === 'yes') return out.replaceChildren(h('div',{class:'msg redoback'}, h('p',null, h('b',null,'Go back, no charge. '), 'Say: "I\'m sorry we missed that. We\'ll make it right. When can we come?"'),
          h('p',null,'1. Write down which job and what was missed. Ask for a photo. 2. Set the soonest day that suits them. 3. Tell whoever goes, with the photo.'), h('p',{class:'small'},'No refund to check. That\'s all.')));
        return out.replaceChildren(h('div',{class:'msg'}, h('p',null, h('b',null, q.paid === 'none' ? 'Take it off what they owe. ' : 'Pay it back the way they paid. '), 'In the note: which job, and what was missed.'),
          h('p',{class:'small'},'Part of the job was fine? Offer part of the price first.'))); }
      if (isFood()){ st.v = 'full'; pinSay(); const up = st.lim ? ' (up to '+fmtLim('refund', st.lim)+' on your own)' : '';
        return out.replaceChildren(h('div',{class:'msg foodback'}, h('p',null, h('b',null,'First: make it again, free. '), 'Say: "I\'m sorry. I\'ll make you a new one right now." Then you\'re done here.'),
          h('p',null, h('b',null,'They want their money back? '), 'Refund it the way they paid'+up+'. Type the amount above and tap Check my limit.'),
          h('p',null,'Throw the old one away. Never put it back in stock.'), h('p',{class:'small'}, 'It made them sick? ', h('a',{href:'#/away/foodsick'},'Do this instead ›')))); }
      if (ban && q.ban === 'yes'){ st.v = 'rule'; pinSay(); return out.replaceChildren(h('div',{class:'msg err'}, h('b',null,'No refund: your store\'s rule says this can\'t be returned. '),
        'Say kindly: "I\'m sorry, our rule is that this can\'t be returned." Show them the rule above if they ask. Don\'t give money or store credit for it.')); }
      if (q.here === 'else'){ st.v = 'elsewhere'; pinSay(); return out.replaceChildren(h('div',{class:'msg err'}, h('b',null,'No refund: it wasn\'t bought here. '),
        'Say kindly: "I\'m sorry, we can only take back things bought here. The place you got it from can help with the return." Don\'t give money or store credit for it unless the owner\'s rule says so.')); }
      if (q.cond === 'opened'){ const o = ownFor('openedpacks', 'openedpacks'), no = !o || /\b(no|not|never|can'?t|final)\b/i.test(o.rule); st.v = no ? 'rule' : 'ask'; pinSay();
        return out.replaceChildren(h('div',{class:'msg err'}, h('b',null, no ? 'No refund: opened packs can\'t come back. ' : 'The store has its own rule for opened packs. '), o ? 'The store\'s rule: '+o.rule+' ' : 'Say: "I\'m sorry, once a pack is open we can\'t take it back." ',
          'Missing pieces, or damaged from the factory? ', h('a',{href:'#/away/openedpacks'},'Do this ›'))); }
      st.v = null;
      // w23 (a08): one question left blank gave no answer and no reason. Say which one is still to answer.
      const left = Q.filter(([k]) => k !== 'paid' && !q[k]).map(x => x[1]), any = Q.some(([k]) => q[k]);
      if (left.length){ pinSay(); return out.replaceChildren(any ? h('p',{class:'small retleft'}, h('b',null,'Still to answer: '), left.join(' · ')) : '', q.here === 'unsure' ? h('p',{class:'small'}, h('b',null,'Not sure? '), 'Look for our price sticker or stamp, or find the sale on the register (name, date or card). Still can\'t tell: treat it as no receipt, or ask the owner.') : ''); }
      // Wave 9 (zv326 #1): "Not sure" where they bought it, but a receipt or the sale was found: it was bought here
      const here = q.here === 'unsure' && q.rec !== 'no' ? 'yes' : q.here;
      const full = here === 'yes' && q.cond === 'new' && q.when === 'in' && q.rec === 'yes', gift = q.rec === 'gift' && q.cond === 'new';
      // Not sure it was bought here and no receipt: the rule doesn't decide it ("Not sure? Ask the owner.")
      const stop = ruleStop(full); st.stop = stop;
      st.v = q.here === 'unsure' && q.rec === 'no' ? 'ask' : stop ? 'ask' : full ? 'full' : 'credit'; pinSay();
      if (stop) return out.replaceChildren(h('div',{class:'msg warn retstop'}, h('b',null,'Check your store\'s rule above: it says '+stop+'. '),
        'Don\'t give '+(stop === 'no cash refunds' ? 'cash' : 'money back')+'. Type the amount above and tap Check my limit, then send it to the owner. Or tap ', h('a',{href:'#/needowner'},'I need the owner'), '.'));
      if (st.v === 'ask') return out.replaceChildren(h('div',{class:'msg warn'}, h('b',null,'Ask the owner first. '),
        'Nobody can tell if it was bought here, and the store rule doesn\'t decide that. Don\'t give money or store credit yet. Say kindly: "Let me check with the owner. Can I take your number?" Then type the amount above and tap Check my limit.'));
      // Round 33 (zv165, council r71): "Store credit." read as a go-ahead before the amount was checked ($28 over a $25
      // limit). The answer names the limit first, and over it goes to the owner.
      const upto = st.lim ? ' if it\'s '+fmtLim('refund', st.lim)+' or less' : '', cash = full && q.paid === 'cash' && !st.lim ? cashSay() : ''; // with a limit, the line above says it
      // Wave 10 (zv332 #3): one limit line, not "yours to decide" next to "don't give it yet"
      // Anchor 4 (a11): three rules at once was too much with a customer waiting. The line above leads; these fold.
      out.replaceChildren(h('details',{class:'retwhy'}, h('summary',null,'Why? The full rule and the register steps'), st.lim ? h('p',{class:'small refundlim'}, h('b',null,'Over '+fmtLim('refund', st.lim)+'? '), 'Type the amount above: it goes to the owner first. ', st.amt ? h('button',{class:'linkbtn',type:'button',onclick:() => { st.amt.scrollIntoView({block:'center'}); st.amt.focus(); }},'Type the amount now ›') : '') : '',
        h('div',{class:'msg'}, h('b',null, full ? 'Full refund, '+({cash:'in cash', card:'back to their card', gift:'back to the gift card or store credit'}[q.paid] || 'the way they paid')+upto+'. ' : gift ? 'Store credit'+upto+', or swap it for another '+(book ? 'book' : 'item')+'. ' : 'Store credit'+upto+'. '),
        full ? (fit.except && !ban ? 'First check the store rule above: some things get no refund. ' : '')+'Then check the amount above against your limit.' : gift ? 'The money goes to the person who has the gift, not back to the buyer\'s card.' : q.rec === 'no' ? 'No receipt: first try their name on Customer pickup. Not found? Store credit at today\'s price, said kindly: "I can do store credit for it today."'
          : 'Say it kindly: "I can give you store credit for it today." If they push back, take their name and number and the owner gets back to them.'),
        cash ? h('p',{class:'msg warn cashfetch'}, h('b',null, cash)) : '', how(st.v)),
        // fixp15 (p32 #6): out of the fold, and I need the owner opens with the ask written
        full ? '' : h('p',{class:'small nocredit'}, 'They won\'t take store credit? Stay kind: "I understand. Let me get the owner to look at it." Then tap ', isOwner() || !A.needOwnerDraft
          ? h('a',{href:'#/needowner'},'I need the owner') : h('button',{class:'linkbtn',type:'button',onclick:() => { const a = st.amt ? st.credit(st.amt.value) : 0, n = st.note ? st.note.value.trim() : ''; // k1 (f): the amount, the note and the answers went missing, and it wasn't marked needed today
            A.needOwnerDraft('A customer won\'t take store credit for a return'+(q.rec === 'no' ? ' (no receipt)' : '')+'. They want their money back. What should I do?'+(a > 0 ? ' Amount: '+money(a)+'.' : '')+(st.ans ? ' It is: '+st.ans+'.' : '')+(n ? ' Note: '+n : ''), false, true); }},'I need the owner'), '.'));
    };
    // Wave 7 (zv312 #1): a closer logged a cash refund as a Paid out, so the sale stayed on the books. Register first.
    // Anchor 2 (a08): a clerk did the register step first and had given back $48 over a $25 limit. The limit check comes first.
    const order = outK ? h('ol',{class:'small retorder'}, h('li',null,'Find out which job, and what was missed.'), h('li',null,'Offer to go back and fix it, free. Most people say yes.'), h('li',null,'They want money back? Type how much and tap Check my limit. Over your limit: stop, it goes to the owner first.')) : h('ol',{class:'small retorder'}, h('li',null, r ? 'Answer the questions below. They are a guide: your store\'s rule above comes first.' : 'Answer the questions below: they say refund or store credit.'),
      h('li',null,'Type the total on the receipt and tap Check my limit. Over your limit: stop, it goes to the owner first.'),
      h('li',null,'Check says yes? Then do the return on '+(A.regSay ? A.regSay() : 'the register')+'. That takes the sale off'+(FOODK() ? '. Food and drink never go back in stock.' : ' and puts the item back in stock.')+' A cash refund is counted at the drawer count-out by itself: don\'t also log it as a Paid out.'));
    // fixp4 (p10): at a rush on a phone the rule pushed the questions down. It folds there ("The store's rule").
    const wide = !window.matchMedia || !matchMedia('(max-width: 700px)').matches;
    const card = h('div',{class:'card soft'}, h('details',{class:'retrulefold',open:wide ? '' : null}, h('summary',null, h('b',null,'The store\'s rule')),
      h('p',{class:'small'}, h('b',null, r ? 'Your store\'s rule: ' : 'Starter rule (the owner can change it in Store rules): '), r ? r.rule : outK ? 'Go back and fix it, free, as soon as you can. They still want money back: all or part of that job\'s price, the way they paid.' : (FOODK() ? 'Food or drink: make it again, or refund it the way they paid. Anything else: ' : '')+start), order),
      // fixp3 (p06): each question is a real heading and names its answers' group
      ...Q.map(([k, t, opts], qi, all, qid = 'retq'+(++retIds)+'-'+k) => segs[k] = h('div',{class:'seg',role:'group','aria-label':t,'aria-labelledby':qid}, h('h3',{class:'small segq',id:qid}, t),
        opts.map(([v, lab]) => h('button',{type:'button','aria-pressed':String(q[k] === v),class:q[k] === v ? 'on' : null,onclick:e => { const was = !pin.hidden; q[k] = v; retKeep.at = Date.now(); retSave(); if (st.changed) st.changed();
          e.currentTarget.parentNode.querySelectorAll('button').forEach(b => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); say();
          if (!was && !pin.hidden) setTimeout(() => pin.scrollIntoView({block:'nearest', behavior:'smooth'}), 30); }}, lab))))); // fixp9 (p21): the focus stays on the answer tapped (it jumped to the result, so the next answer was the wrong one)
    // Dec 27 anchor 9 (a08, 2 rounds): the answer grew above the amount box, so a typed amount or note landed on the
    // wrong thing. The questions stay above; the answer line and its details go under the Check button (st.res).
    st.res = [pin, out]; st.rule = rule; st.chosenEl = chosenEl;
    say();
    return card;
  }

  // Anchor 19 (a11): what was sent, in short words: "$25.32 cash refund"
  const PAYW = {check:'check or transfer ', none:'', cash:'cash ', card:'card ', gift:'gift card '};
  const sentWhat = (x, st) => x.sit === 'refund' && +x.amt > 0 ? money(+x.amt)+' '+(x.how === 'credit' ? 'store credit' : (PAYW[x.paid] || '')+'refund') : (st[2] || x.sit)+(x.amt ? ': '+fmtLim(st[4], x.amt) : '');
  // Anchor 4 (a11): the owner's answer to a decision sent as needed today (I need the owner's reply), if any
  // Security read (Jan 1 2027): only the owner's or a manager's answer counts, and it says whose it is. The database marks who
  // answered (ansRank: 4 owner, 3 manager, 1 closed by the person who asked); an older answer goes by the name on it. The ask
  // has to name this amount, so the answer to another ask never shows here.
  const askOf = x => { const a = x.askId && A.knowAsksAbout ? A.knowAsksAbout(y => y.id === x.askId)[0] : null, k = (R.SITUATIONS.find(s => s[0] === x.sit) || [])[4];
    return !a || a.back || !a.done || a.done === 'back' || (+x.amt > 0 && !String(a.q).includes(fmtLim(k, x.amt))) ? null : a; };
  const ansRank = a => a.ansRank || (a.repliedBy && A.samePerson(a.repliedBy, a.by) ? 1 : a.repliedBy && team3(a.repliedBy) ? 3 : 4);
  const team3 = n => (((S().shifts || {}).team || {})[S().site] || []).some(p => p.tier !== 'owner' && A.samePerson(p.n, n));
  const bareBy = a => String(a.repliedBy || 'Someone').replace(' (sample)', '');
  const ownerSaid = x => { const a = askOf(x), k = a && ansRank(a); return !a || k < 3 ? '' : a.done === 'reply' ? a.reply : (k > 3 ? 'the owner' : bareBy(a))+' marked it done'; };
  const whoSaid = x => { const a = askOf(x); return a && ansRank(a) === 3 ? bareBy(a) : 'The owner'; };
  const closedSay = x => { const a = askOf(x); return a && ansRank(a) < 3 ? 'Closed by '+bareBy(a)+(a.reply ? ': '+a.reply : '') : ''; }; // not an answer
  // fixw35 (anchor 23, a11): Undo on a sent ask takes it back on the owner's list too (struck through, "Taken back", no
  // Reply), and the customer's phone waits in this person's drafts for the next send (a5: it came back empty).
  const takeBack = x => { x.undone = new Date().toISOString(); if (A.giftUndoFor) A.giftUndoFor(x); /* fixp3 (p06): the store credit it made goes too */ const a = x.askId && A.knowAsksAbout ? A.knowAsksAbout(y => y.id === x.askId)[0] : null;
    if (a){ a.back = x.undone; if (!a.done) a.done = 'back'; }
    const gc = A.giftTakeBack ? A.giftTakeBack(x) : ''; if (gc) toast('Undone.' + gc); // its store credit, if one was made
    const p = phoneDrafts['sent:'+x.id] || phOf(x); if (p) phoneDrafts['sit:'+x.sit] = p; A.save(); }; // fixp12: the number typed on this device
  // Dec 27 (a11): a refund this person sent as needed today, still without the owner's answer (shifts.js says so at clock-out)
  A.refundsWaitingToday = () => HB().awayLog.filter(x => x.sit === 'refund' && x.sent && !x.undone && !ownerSaid(x) && new Date(x.sent).toDateString() === new Date().toDateString()).length; // fixp4: Pass on today's numbers
  A.refundWaiting = name => HB().awayLog.find(x => x.sit === 'refund' && x.sent && !x.undone && !ownerSaid(x) && new Date(x.sent).toDateString() === new Date().toDateString() && A.samePerson(x.by, name)) || null;
  // fixp5 (p13): store credit given on Gift cards (gift.js) by anyone but the owner goes on this list too, and a return's
  // credit uses the same refund limit (the owner's number, never changed here). creditWaiting: a refund still waiting for
  // the owner for this customer (same phone, or same amount sent today), or answered; creditClose: given as store credit instead.
  A.refundLim = () => +AW().lim.refund || 0;
  const cuOf = x => (A.creditCust && x && x.id ? A.creditCust(x.id) : ''); // security read v459: the name lives in custmem (gift.js)
  // fixp12 (p21): so does the phone (A.creditPhone). An older line may still carry it (x.phone): managers and the owner only.
  // Below manager (View as Front desk too) a number is never shown: "phone on file".
  const phOf = x => (!x || !isMgr() ? '' : (A.creditPhone && x.id ? A.creditPhone(x.id) : '') || x.phone || '');
  const custSay = x => { const t = [cuOf(x), phOf(x)].filter(Boolean).join(', '); return t || (x && (x.hasPh || x.phone) ? 'phone on file' : ''); };
  const cuLine = x => { const t = custSay(x); return t ? ' · customer '+t : ''; };
  // the customer on an ask's line in Asked of you and My questions (knowhow.js, frontdesk.js), managers and the owner only
  A.askCust = id => { if (!id || !isMgr()) return ''; const x = HB().awayLog.find(y => y.askId === id), t = x ? [cuOf(x), phOf(x)].filter(Boolean).join(', ') : ''; return t ? 'Customer: '+t : ''; };
  A.creditLog = o => { const e = Object.assign({id:'w'+uid(), at:new Date().toISOString(), by:A.me(), sit:'refund', seen:false, how:'credit', res:'Store credit'}, o); HB().awayLog.unshift(e); HB().awayLog.splice(200); return e; };
  const dig = x => String(x || '').replace(/\D/g, '').slice(-10);
  // fixp10 (security read v453): a match by amount alone is someone else's until a person says so: only a phone match
  // (digits, last 10) comes back with ph set, and gift.js pre-ticks only that one. An ask the owner (or a manager) already
  // answered comes back too, with said, so a store credit can close it; gave: the answer reads as the refund given or a
  // yes (or the cash was handed over), and gift.js refuses the credit unless they tick "this is a different return".
  const saidGave = (x, said) => !!x.gave || (!!said && (/ marked it done$/.test(said) || (/\b(refund(ed)?\b.{0,20}\b(given|done|made|issued|back)|refunded|gave (it|them|the)|yes|ok(ay)?|go ahead|approved?)\b/i.test(said) && !/store credit|gift card|\b(no|not|never|declined?)\b|n't/i.test(said))));
  A.creditWaiting = (amt, ph) => HB().awayLog.filter(x => x.sit === 'refund' && x.sent && !x.undone && !x.gc && !x.repl && !noRef(x.how) && ((dig(ph).length >= 7 && dig(phOf(x)) === dig(ph)) || (+amt > 0 && +x.amt === +amt && new Date(x.sent).toDateString() === new Date().toDateString())))
    .map(x => { const said = ownerSaid(x); return Object.assign({}, x, {ph:dig(ph).length >= 7 && dig(phOf(x)) === dig(ph), said, who:said ? whoSaid(x) : '', gave:saidGave(x, said)}); })
    .sort((p, q) => (q.ph - p.ph) || (!!p.said - !!q.said));
  A.creditClose = (id, no, said) => { const x = HB().awayLog.find(y => y.id === id); if (!x) return; if (no) x.gc = no; else delete x.gc;
    const a = x.askId && A.knowAsksAbout ? A.knowAsksAbout(y => y.id === x.askId)[0] : null; if (!a) return;
    if (no && !a.done) Object.assign(a, {done:'reply', reply:said, repliedBy:A.me(), repliedAt:new Date().toISOString()}); else if (!no && a.done === 'reply' && a.reply === said){ delete a.done; delete a.reply; delete a.repliedBy; delete a.repliedAt; } };
  // a waiting refund replaced by an over-limit store credit ask: close the old ask so the owner can't say yes to both
  A.creditReplace = (id, said) => { const x = HB().awayLog.find(y => y.id === id); if (!x) return; x.repl = new Date().toISOString(); const a = x.askId && A.knowAsksAbout ? A.knowAsksAbout(y => y.id === x.askId)[0] : null; if (a && !a.done) Object.assign(a, {done:'reply', reply:said, repliedBy:A.me(), repliedAt:x.repl}); };
  A.creditUndo = id => { const x = HB().awayLog.find(y => y.id === id); if (x && !x.undone) x.undone = new Date().toISOString(); };
  // Wave 6 (zv300 #6): the finished drawer count a logged cash refund went into (counted out later the same day), if any
  const countedIn = x => { if (x.sit !== 'refund' || x.paid !== 'cash' || x.how !== 'full' || !x.ok) return null;
    const ss = ((((S().till || {}).sites || {})[S().site]) || {}).sessions || [];
    return ss.find(o => o.closeAt && o.closeAt > x.at && new Date(o.closeAt).toDateString() === new Date(x.at).toDateString() && (o.closingIn || !o.inAt || o.inAt <= x.at)) || null; };

  // ---------- staff: tap the situation ----------
  function answerFor(sit){
    const [id, ic, t0, kind, key] = sit, t = ownWd(t0), a = AW(), lim = a.lim, box = h('div',{class:'card away',role:key === 'refund' ? null : 'status'}, h('h2',null, h('span',{'aria-hidden':'true'}, ic+' '), t));
    const hm = s => A.clockAt(s);
    const log = (o) => { if (o.note && selfHarm(o.note)) o = Object.assign({}, o, {note:''}); const e = Object.assign({id:'w'+uid(), at:new Date().toISOString(), by:A.me(), sit:id, seen:false}, o); HB().awayLog.unshift(e); HB().awayLog.splice(200); A.save(); return e; };
    log.topic = t; // wave 5 (zv289): "Ask the owner" under a note carries the topic over
    const ownerLc = () => owner() === 'The owner' ? 'the owner' : owner();
    const mgrAsks = isMgr() && !isOwner(), boss = () => mgrAsks && (!a.charge || (A.samePerson && A.samePerson(a.charge, A.me()))) ? ownerLc() : inCharge();
    const escal = awayNow() ? 'Ask '+boss()+' (call or text). If they can\'t be reached, tell the customer: "I\'ll have '+owner()+' get back to you by '+(backOn() ? A.fmtDate(backOn()) : 'the next business day')+'." Take their name and number below.'
      : 'Ask '+ownerLc()+(mgrAsks ? '' : ' or '+inCharge())+' before you say yes.'; // w30 (a08): a manager is the person in charge
    if (kind === 'limit'){
      const L = +lim[key] || 0, amt = h('input',{type:'number',min:'0',step:key === 'discount' ? '1' : '0.01',inputmode:'decimal','aria-label':key === 'discount' ? 'Discount in percent' : 'Amount in dollars','aria-describedby':key === 'refund' ? 'taxin' : null,placeholder:key === 'discount' ? '%' : '$'});
      const note = h('input',{maxlength:'200',placeholder:'What it was for, customer\'s name and number if they\'re waiting'});
      const out = h('div',{class:'awayres',tabindex:'-1'}), rh = {}; // wave 12 (a11): right under the button, so the answer shows where you tapped
      // Round 19 (zv108, zv110, council r24): the over-limit result was wiped by the next redraw a few seconds later, so
      // "Send to the owner" vanished. The result is drawn from the saved entry, every time, until it's sent or undone.
      // fixp4 (p10): a line of customers: once a return is done, one tap empties the form for the next one
      const nextRet = hide => key !== 'refund' ? null : h('button',{class:'btn sm retnext',type:'button',hidden:hide || null,onclick:() => { retKeep = null; retDrop(); delete lastRes[id]; delete amtDrafts[id]; delete phoneDrafts['sit:'+id]; if (A.srSay) A.srSay(''); // fixp12 (p21): the last return's words aren't read again
        // fixp10 (p21): the refund card stays open, blank, with focus on its first question (it jumped to the top)
        box.querySelectorAll('input').forEach(i => { i.value = ''; }); pick = id; A.route(); setTimeout(() => { const b = document.querySelector('main .away-ans .seg button'); if (b){ b.scrollIntoView({block:'center'}); b.focus({preventScroll:true}); } }, 60); }}, 'Next return');
      // fixp9 (p21): the verdict is read out in short words (a status box drawn new was not read), and over the limit it
      // says it is not sent yet (Send to the owner › only opens the phone box)
      const verdictSay = entry => { const b = A.srSay && out.querySelector('.msg b'); if (b) A.srSay(b.textContent.trim()+(entry.ok || entry.sent || noRef(entry.how) ? '' : ' Not sent yet. Add their phone if they\'ll leave it, then tap Send.')); };
      const showRes = entry => { const v = entry.amt, ok = entry.ok, n = entry.note || '', cin = countedIn(entry);
        // Wave 6 (zv300 #6): once a cash refund is in a finished drawer count, Undo would make that count wrong
        const undo = cin ? h('span',{class:'small muted refundcounted'}, 'In the drawer count of '+hm(cin.closeAt)+', so it can\'t be undone here. A manager can correct the count on Drawer counts.') : h('button',{class:'btn quiet sm',type:'button',onclick:e => { takeBack(entry); chkSet(); if (rh.pinSay) rh.pinSay(); e.currentTarget.replaceWith(h('span',{class:'small',role:'status'},'Undone. The owner sees it was taken back.')); }}, 'Not doing it? Undo this '+(entry.amt ? fmtLim(key, entry.amt)+' ' : '')+'('+hm(entry.at)+')');
        if (key === 'refund' && noRef(entry.how)) return out.replaceChildren(h('div',{class:'msg err'}, h('b',null, entry.how === 'rule' ? 'No refund: the store\'s rule says this can\'t be returned. ' : 'No refund: it wasn\'t bought here. '), 'See the answer below for what to say. ', undo, nextRet()));
        if (ok){ const yes = key !== 'refund' ? 'Yes, go ahead. ' : entry.how === 'full' ? (entry.paid === 'cash' ? (!A.drawerOn() ? 'Yes, refund it in cash, on the register. ' : heldCash(entry) ? 'Yes, refund it in cash. ' : !cin && cashSay() ? 'Yes, refund it in cash. '+cashSay()+' ' : cin || !(A.afterCountOut && A.afterCountOut()) ? (FOODK() ? 'Yes, refund it in cash. The drawer count asks if it was sold on this same shift. ' : 'Yes, refund it in cash. It fills Cash refunds given when the drawer is counted out. ') : 'Yes, refund it in cash. The drawer is already counted out today, so this refund is not in that count: tell the manager. ') : 'Yes, refund it the way they paid. ') : entry.how === 'credit' ? 'Yes, as store credit (not cash). ' : 'Yes, up to the limit. Answer the questions above first: they say whether it\'s a refund or store credit. ';
          // council r92: a "yes" to a discount says how to put it on the register, with the number she typed
          const reg = key === 'discount' && A.discountSteps ? h('div',{class:'discsteps'}, h('b',null,'On the register:'), h('ol',{class:'gsteps'}, A.discountSteps().map(t => h('li',null, t.replace('the number (for 10% off, type 10)', v)))), h('p',{class:'small muted'}, 'Checked against Shopify Help on '+A.fmtDate(A.discountChecked())+'.')) : '';
          // fixw34 (anchor 22, a11): this is the one box after a yes. It says where to do the return ("Orders" read as
          // part of this app), and a cash refund that waits for a manager while nobody is here gets a way to reach the owner.
          const rs = key === 'refund' && entry.how !== 'ask' && !(A.giftMadeFor && A.giftMadeFor(entry)) ? retNow(entry) : null /* fixp3 (p06): store credit made: no register steps */, alone = key === 'refund' ? cashAlone(entry) : null;
          return out.replaceChildren(h('div',{class:'msg'}, h('b',null,yes), entry.res && !heldCash(entry) ? h('span',{class:'retsaved'}, 'Saved: '+A.retLine(entry)+'. ') : '', key === 'refund' ? heldLine(entry, showRes) || '' : '', h('b',{class:'sentok'}, '✓ Sent to the owner\'s list at '+hm(entry.at)+'.'), key === 'refund' && /^Get /.test(cashSay()) ? ' ' : ' Nobody needs to call anyone. ', reg, rs, alone, key === 'refund' && entry.how === 'credit' && A.giftRefundBtn ? A.giftRefundBtn(entry) : null, nextRet(entry.how === 'credit' && appCr() && +entry.amt > 0 && !A.giftMadeFor(entry)), undo)); } // feature 3: Make the store credit (gift.js)
        const say = key === 'refund' ? '"Let me check with the owner. Can I take your number? They\'ll get back to you." ' : L ? 'You can offer up to '+fmtLim(key, L)+' now, on your own: "I can do '+fmtLim(key, L)+' today, and I\'ll ask the owner about the rest." ' : '';
        // Anchor 4 (a11): after the send, say when it went and where the owner's answer will show (right here)
        // fixp2 (p06): not read out again: the pop-up after Send says it once
        const sendBox = !A.ownerAsk ? null : entry.sent ? h('p',{class:'msg sentowner'}, h('b',null,'✓ Sent to the owner at '+hm(entry.sent)+(awayNow() ? '.' : ' (needed today).')), custSay(entry) ? ' Customer: '+custSay(entry)+'.' : '', ' ', ownerSaid(entry) ? h('b',{class:'owneranswer'}, (whoSaid(entry) === 'The owner' ? 'Their' : whoSaid(entry)+'\'s')+' answer: '+ownerSaid(entry)) : closedSay(entry) || 'Their answer shows here.')
          : (() => { const ph = h('input',{type:'tel',autocomplete:'off',placeholder:'If they\'ll leave it',value:(entry.id in phoneDrafts ? phoneDrafts[entry.id] : phoneDrafts['sit:'+id]) || '',oninput:() => { phoneDrafts[entry.id] = ph.value; }});
            return h('div',{class:'row'}, h('label',{class:'f'},'Customer\'s phone', ph), h('button',{class:'btn sendown',type:'button',onclick:() => {
              // the saved entry, read fresh (a sync may have swapped the list since this was drawn), so the send is kept
              const e2 = HB().awayLog.find(x => x.id === entry.id) || entry; if (e2.sent) return showRes(e2);
              // fixw40 (r08): an answer changed after Check (Gift card, then Card) goes with the send, not the old one
              if (key === 'refund' && rh.v && !noRef(rh.v)){ e2.how = rh.v; e2.paid = rh.paid || null; e2.ans = rh.ans || ''; e2.res = retRes(rh.v, rh.paid); e2.stop = rh.stop || ''; }
              // fixp12 (p21): the phone goes to the private customer area (A.creditKeepPh), never on this line or in the ask's words
              const pv = ph.value.trim(); if (pv){ e2.hasPh = true; phoneDrafts['sent:'+e2.id] = pv; } e2.sent = new Date().toISOString(); delete phoneDrafts[e2.id]; delete phoneDrafts['sit:'+id];
              // Dec 27 (a11): a note typed after Check still goes with the send
              const n2 = n || note.value.trim().slice(0, 300); if (n2 && !e2.note) e2.note = n2;
              const askd = e2.how === 'ask' ? (e2.stop ? ' asked. The store rule says '+e2.stop+'.' : ' asked. The store rule doesn\'t decide this one.') : ' asked, over the '+fmtLim(key, L)+' limit.';
              const q = t+': '+fmtLim(key, v)+askd+' Not given yet.'+(e2.ans ? ' ('+e2.ans+')' : '')+(n2 ? ' Note: '+n2 : '')+(pv ? ' Customer phone on file.' : '');
              A.ownerAsk(q, true, false, {quiet:true}); const k = A.knowMine && A.knowMine().find(a => a.q === ('TODAY: '+q).slice(0, 1200)); if (k) e2.askId = k.id;
              A.save(); showRes(e2); if (rh.pinSay) rh.pinSay(true); touched = false; chkSet();
              if (pv && A.creditKeepPh) A.creditKeepPh(e2.id, pv).then(ok => { if (!ok) toast('The customer\'s phone didn\'t reach the owner (no connection?). Text it to them.'); });
              // fixp12 (p21): one message for the send (it was three): this toast, read out once
              if (A.srSay) A.srSay(''); toast('Sent to the owner at '+hm(e2.sent)+(pv ? ', with the customer\'s phone' : '')+'.'); }}, awayNow() ? 'Send to the owner' : 'Send to the owner (needed today)')); })(); // anchor 10 (a08): a sign it went
        // Dec 27 anchor 12 (a11): replaceChildren writes a null as the word "null", so empty parts are left out
        // fixw38 (anchor 26, a08): a refund over the limit opens with what to do, not "not given"
        out.replaceChildren(...[h('div',{class:'msg err'}, h('b',null, entry.how === 'ask' ? (entry.stop ? 'Ask the owner: your store\'s rule says '+entry.stop+'. Not given yet. ' : 'Ask the owner: the store rule doesn\'t decide this one. Not given yet. ') : key === 'refund' ? 'Over your '+fmtLim(key, L)+' limit: send it to the owner. '+(taxOver(v, L) || v - L < 1 ? overSay(v, L)+'. ' : '') : 'That\'s over the '+fmtLim(key, L)+' limit: not given. '), h('span',null, say, awayNow() && boss() === ownerLc() ? '' : escal)), // fixp5: asking the away owner: the line below says it
          // Anchor 11 (a08): "On the owner's list" and "Next: send it" read as sent and not sent. One status line.
          awaySay(), // fixp5 (p13): the owner is away: when to expect an answer, not "needed today"
          entry.sent ? null : h('p',{class:'small sentok'}, 'Not sent to the owner yet (written down at '+hm(entry.at)+'). Add the customer\'s phone if they\'ll leave it, then tap Send:'), sendBox, entry.sent ? nextRet() : null, h('p',{class:'small undofar',style:'margin-top:1.5rem'}, (undo.tagName === 'BUTTON' && (undo.className = 'linkbtn small'), undo))].filter(Boolean)); }; // fixp8 (p18): Undo a smaller link, set apart from Send
      { const e = lastRes[id] && HB().awayLog.find(x => x.id === lastRes[id]); if (e && !e.undone && (Date.now() - Date.parse(e.at) < 2 * 36e5 || (e.ok === false && !e.sent && String(e.at).slice(0, 10) === new Date().toISOString().slice(0, 10)))){ showRes(e);
        if (e.amt && !noRef(e.how)){ amt.value = String(e.sticker || e.amt); note.value = e.note || ''; } } } // anchor 4 (a08): the amount stays with its answer
      { const dr = amtDrafts[id]; if (dr && Date.now() - dr.at < 2 * 36e5 && !amt.value && !note.value){ amt.value = dr.v; note.value = dr.n; } }
      // Anchor 19 (a11): with sales tax, one line under the amount (it never blocks).
      // Anchor 20 (a11): the box is tax included, so the line takes tax out instead of adding it again
      const tin = key === 'refund' ? h('span',{class:'small muted taxin',id:'taxin'},'Type the total on the receipt, tax included.') : '';
      // fixw42 (b02): no receipt: the box is the sticker price, and the line says the credit with tax (or the rule's no tax)
      const amtLab = h('span',null, key === 'discount' ? 'How much off (%)' : 'How much'), cr = v => key === 'refund' && rh.credit ? rh.credit(v) : +v || 0;
      const taxSay = () => { if (!tin) return; if (OUTK()) return tin.textContent = 'How much to give back.'; const r = A.salesTax ? +A.salesTax() || 0 : 0, v = +amt.value || 0, nr = rh.noRec && rh.noRec();
        amtLab.textContent = nr ? 'Price on the sticker' : 'How much';
        // fixp11 (p25 #3): "Ask the owner" gives nothing yet, so no "Store credit: $…" line
        if (nr && rh.v === 'ask') return tin.textContent = 'No receipt: type the price on the sticker. Nothing is given until the owner answers.';
        if (nr) return tin.textContent = !(r > 0) ? 'No receipt: type the price on the sticker. No sales tax rate is set, so the credit is the sticker price.'
          : rh.taxRule === 'no' ? (v > 0 ? 'Store credit: '+money(v)+'. Your store\'s rule says no tax added.' : 'No receipt: type the price on the sticker. Your store\'s rule says no tax added.')
          : (v > 0 ? 'Store credit: '+money(cr(v))+' ('+money(v)+' + '+r+'% sales tax).' : 'No receipt: type the price on the sticker, before tax. The app adds the '+r+'% sales tax.')+(rh.taxRule ? '' : ' Your store\'s rule doesn\'t say, so tax is added.');
        tin.textContent = r > 0 && v > 0 ? 'Receipt total, tax included. That\'s '+money(Math.round(v * 10000 / (100 + r)) / 100)+' before tax.' : 'Type the total on the receipt, tax included.'; };
      rh.recSay = () => { taxSay(); if (chk) chkSet(); }; rh.taxSay = taxSay;
      const keepDraft = () => { amtDrafts[id] = {v:amt.value, n:note.value, at:Date.now()}; taxSay(); chkSet(); }; amt.addEventListener('input', keepDraft); note.addEventListener('input', keepDraft);
      // w29 (a11): after "✓ Sent", Check lit up again and read like a step still to do. It stays off until something changes.
      // Anchor 19 (a11): a refund's Check waits for every question, and says which: "Answer: How did they pay?"
      let chk = null, touched = false; rh.changed = () => { touched = true; chkSet(); };
      const need = h('p',{class:'small chkneed',id:'chkneed-'+id,hidden:true});
      function chkSet(){ if (!chk) return; const e = lastRes[id] && HB().awayLog.find(x => x.id === lastRes[id]), left = key === 'refund' && rh.left ? rh.left() : [];
        chk.disabled = left.length > 0 || (!touched && !!(e && e.sent && !e.undone && cr(amt.value) === e.amt && note.value.trim() === (e.note || '')));
        chk.style.display = !touched && e && !e.undone && cr(amt.value) === e.amt && A.giftMadeFor && A.giftMadeFor(e) ? 'none' : ''; // fixp3 (p06): done once the store credit is made (a new amount brings it back)
        if (key === 'refund' && OUTK() && !isOwner()) chk.textContent = L > 0 && cr(amt.value) > L ? 'Send to the owner (over your '+fmtLim(key, L)+' limit)' : 'Check my limit'; // k3 (k07): two buttons for one send
        need.textContent = left.length ? 'Answer: '+left.join(' · ') : ''; need.hidden = !left.length; }
      // Wave 10 (zv332 #3): a manager is told what they may approve, for themselves or for a clerk who asks
      // w27 (a08): it didn't say what the clerk's own limit is. The owner sets one limit for both.
      box.append(h('p',null, L && isMgr() && !isOwner() ? 'You\'re a manager: up to '+fmtLim(key, L)+' is yours to approve, yours or a '+clerkWd()+'\'s. A '+clerkWd()+'\'s own limit is the same. More than that, the owner decides.'
        : L ? 'Up to '+fmtLim(key, L)+' is yours to decide. '+(a.limAt ? 'The owner set this so you don\'t have to wait.' : 'Starter limit; the owner can change it.') : 'The owner hasn\'t set a limit for this, so it needs a yes from them'+(mgrAsks ? '' : ' or '+inCharge())+'.'),
        h('div',{class:'grid g2'}, h('label',{class:'f'}, amtLab, amt, tin), h('label',{class:'f'},'Note', note)),
        chk = h('button',{class:'btn chkbtn',type:'button','aria-describedby':'chkneed-'+id,onclick:e => { let v = +amt.value || 0;
          // An empty box after a log (zv300 #5; anchor 4 keeps the amount, but it can be cleared): the case just written
          // down (same person, 10 minutes) is the one it repeats, and the round 34 guard below still catches it
          const last = !v && !note.value.trim() && lastRes[id] && HB().awayLog.find(x => x.id === lastRes[id] && x.by === A.me() && !x.undone && x.amt && Date.now() - Date.parse(x.at) < 10 * 6e4);
          const raw = v; if (last) v = last.amt; else v = cr(v);
          if (selfHarm(note.value)){ const bx = selfBox(note.value, () => bx.remove()); note.value = ''; delete amtDrafts[id]; e.currentTarget.after(bx); return; }
          if (!(v > 0)) return toast('Enter the amount');
          // Round 34 (zv167, council r73): a second tap after the page grew recorded the same decision twice.
          // Round 36 (zv178, council r77): the guard lived in memory, so after a reload the same $20 went on the list twice.
          // It now reads the saved list: same situation, person and amount, same note (or, with no note, same answer), 10 minutes.
          const nt = last ? last.note || '' : note.value.trim(), prev = last || HB().awayLog.find(x => x.sit === id && x.by === A.me() && !x.undone && x.amt === v && Date.now() - Date.parse(x.at) < 10 * 6e4 && (nt || x.note ? (x.note || '') === nt : (x.how || null) === (rh.v || null)))
            // Wave 12 (a11): the same amount and answer sent under a minute ago (by anyone, any note) is asked about too
            || HB().awayLog.find(x => x.sit === id && !x.undone && x.amt === v && (x.how || null) === (rh.v || null) && Date.now() - Date.parse(x.at) < 6e4);
          const rec = again => { delete amtDrafts[id]; if (key === 'refund') retDrop(); const entry = log(Object.assign({amt:v, note:nt}, !last && v !== raw ? {sticker:raw} : {}, {ok:v <= L && rh.v !== 'ask', lim:L, how:rh.v || null, paid:rh.paid || null}, key === 'refund' && rh.v === 'full' && rh.paid === 'cash' && v <= L && A.cashRefundBlock && A.cashRefundBlock() ? {wait:A.cashRefundBlock()} : {}, key === 'refund' && rh.v ? {res:retRes(rh.v, rh.paid), ans:rh.ans || '', stop:rh.stop || ''} : {}, again ? {again:true} : {})); lastRes[id] = entry.id; showRes(entry); if (rh.pinSay) rh.pinSay(true); verdictSay(entry);
            // anchor 17 (a08): over the limit, Send sat below the screen. The Send button comes into view with the verdict.
            setTimeout(() => { const sb = out.querySelector('.sendown'); out.scrollIntoView({block:'nearest'}); if (sb) sb.scrollIntoView({block:'nearest'}); out.focus({preventScroll:true}); }, 30); }; // anchor 4 (a08): the amount stays, so the answer above still matches it (a second tap is caught below)
          if (prev){ lastRes[id] = prev.id; showRes(prev);
            return A.undoToast('This '+fmtLim(key, v)+' was already recorded at '+hm(prev.at)+', so it wasn\'t added twice. A second one (another item)?', () => rec(true), 12000, 'Record it again'); }
          const one = key === 'refund' && OUTK() && !isOwner() && L > 0 && v > L && rh.v !== 'ask'; rec(); if (one){ const sb = out.querySelector('.sendown'); if (sb) sb.click(); } const b = e.currentTarget; b.disabled = true; setTimeout(() => { b.disabled = false; chkSet(); }, 1500); }},'Check my limit'), out, need, h('p',{class:'small muted'},'Tapping it checks your limit and writes your decision on the owner\'s list. Over it? Send it to the owner next, right here.'));
      const rid = key === 'refund' ? 'returns' : key === 'discount' ? 'discount' : null, r = key === 'refund' ? ownRet() : rid && A.storeRules && A.storeRules().find(x => x.sid === rid);
      // fixw38: the result line's "Send to the owner ›" checks (writes it down), then the phone box and Send come into view
      rh.check = () => { if (!chk.disabled) chk.click(); else if (need.textContent) toast(need.textContent); };
      if (key === 'refund'){ box.insertBefore(returnHelp(r, Object.assign(rh, {lim:L, amt, note})), box.children[1]); if (rh.res) need.after(...rh.res); if (rh.rule) chk.before(rh.rule); if (rh.chosenEl) chk.before(rh.chosenEl); }
      taxSay(); chkSet();
      // Round 35 (zv172, council r76): from Ring up a sale there was no way back but the browser's Back.
      if (key === 'refund'){ let fs = 0; try { fs = +sessionStorage.getItem('ss-from-sale') || 0; } catch(e){}
        box.insertBefore(h('p',{class:'small upsetlink'}, h('a',{href:'#/away/rudeme'},'Customer upset or yelling? What to say ›')), box.children[1]); // fixp14 (p32): the calm-down help, from the refund
        if (fs) box.insertBefore(h('p',null, h('a',{class:'btn ghost sm backsale',href:'#/ringup',onclick:() => { try { sessionStorage.removeItem('ss-from-sale'); } catch(e){} }},'← Back to the sale')), box.children[1]); }
      else if (r) box.append(h('p',{class:'small'}, h('b',null,'Store rule: '), r.rule, r.you ? ' Why: '+r.you : ''));
    } else if (kind === 'rule'){
      const r = ownFor(id, key), safeOwn = r && !r.sid && KSAFE.includes(id);
      // No store rule yet: the app's starter, marked so nobody takes it for the owner's word (round 11, council item C).
      // Dec 27 anchor 11 (a12): someone was just yelled at. Their card starts kind; the "no rule yet" line is for managers up.
      // fixp1 (p02): on every card, not only that one (it showed on almost every staff answer).
      const kind = id === 'rudeme', boss = A.RANK[S().tier] >= A.RANK.manager;
      if (kind) box.append(h('p',{class:'rudekind'}, h('b',null,'Sorry that happened. You did nothing wrong.')));
      box.append(r ? h('div',null, h('p',null, h('b',null,'The store rule: '), r.rule), r.you ? h('p',{class:'small'}, h('b',null,'Why: '), r.you) : null)
        : h('div',null, !boss ? null : h('p',{class:'small muted starter-mark'}, h('b',null,'Follow this. '), starterSay(), boss ? h('span',null,' ', h('a',{href:'#/rules/'+(key || id)},'Write the store\'s own rule ›')) : null), A.stepsEl(starterOf(key))), safeOwn ? A.stepsEl(starterOf(key)) : '', id === 'unsafe' || id === 'brokehome' ? h('div',{class:'row callboss'}, (id === 'unsafe' ? [['Call 911','tel:911']] : []).concat(A.callBoss()).map(([t2, href], i) => h('a',{class:i && id === 'unsafe' ? 'btn ghost' : 'btn',href}, t2))) : '',
        (id === 'missed' || id === 'wrongorder' || id === 'openedpacks') && sitFits(sitOf('refund')) ? h('p',null, h('a',{class:'btn ghost sm',href:'#/away/refund'},'A customer wants a refund ›')) : '',
        id === 'missed' && boss && A.noCounter() && A.viewOn('calendar') ? h('p',null, h('button',{class:'btn ghost sm returnvisit',type:'button',onclick:() => { A.calPre = {at:Date.now(), t:'Return visit: ', kind:'job', date:'', note:'We missed something. No charge.'}; location.hash = '#/calendar/list'; }},'Put a return visit on the calendar')) : '', // round 3 (k07)
        id === 'runlate' && A.copy ? h('button',{class:'btn ghost sm',type:'button',onclick:() => A.copy('Hi, we\'re running late today. We\'ll be there by ___. Is that still OK?')},'Copy the text to send') : '',
        h('p',{class:'small muted'}, awayNow() ? inCharge()+' is in charge today.' : ''));
      // fixp1 (p02): typing a card in follows the owner's Store fact; low on change shows where the rolls are and
      // one tap to tell the manager.
      if (key === 'registerdown' && A.byHandLine) box.append(A.byHandLine());
      if (key === 'buyused' && A.usedNoBuyEl && A.viewOn('usedin')) box.append(A.usedNoBuyEl()); // fixp6 (p16): what we don't buy + the buying screen
      if (key === 'declined' && A.cardByHand && A.cardByHand() === 'no' && !r) box.append(h('p',{class:'small byhand'}, h('b',null,'Typing a card in: '), 'the owner says no. Cash, another card, or hold the items.'));
      if (key === 'lowchange') box.append(h('div',{class:'lowchange'}, A.changeWhere ? A.changeWhere() : null, A.needOwnerDraft && !boss && A.viewOn('needowner') ? h('p',null, h('button',{class:'btn ghost',type:'button',onclick:() => A.needOwnerDraft(NEED_CHANGE, true)},'Tell the manager: need change')) : null));
      // Round 37 (zv182, council r78): the money topic had nothing for a cash sale after the count-out.
      if (key === 'drawer' && A.drawerOn() && A.tillLateSteps) box.append(h('p',{class:'small latesale'}, h('b',null,'A cash sale after the drawer is counted out? '), A.tillLateSteps()+' ', h('a',{href:'#/till/late'},'Add it to tonight\'s count ›')));
      const on = window.SSShifts && SSShifts.openNote ? SSShifts.openNote() : {};
      if (/^(building|lockout|firstaid)$/.test(key) && on.text) box.append(h('p',null, h('b',null,'Who to text: '), on.text, h('span',{class:'small muted'},' · For staff only: never give this number to customers.')));
      else if (/^(building|lockout|firstaid)$/.test(key) && on.pinHid && A.pinHideNote) box.append(A.pinHideNote()); // wave 10 (zv336 #4)
      if (key === 'lockout' && A.VIEWS.doors && A.viewOn('doors')) box.append(h('p',null, h('a',{class:'btn ghost sm',href:'#/doors'},'🔑 Look up the code'), ' ', h('a',{class:'small',href:'#/doors/stuck-nobody'},'Nobody answers?'))); // Dec 26: codes are in Door codes
      if (key === 'lockout' && on.solo) box.append(h('p',{class:'small'}, h('b',null,'The owner wrote: '), on.solo));
      if (id === 'sick'){ const sch = A.VIEWS.schedule && A.viewOn('schedule'); if (sch) box.append(h('a',{class:'btn ghost sm',href:'#/schedule/cover'},'See who could cover'));
        // fixp14 (p29): the person in charge read only the sick person's steps. Theirs: mark it, find a cover, tell the owner, close early.
        if (sch && A.runsDayMe && A.runsDayMe()) box.append(h('div',{class:'card soft chargesick'}, h('p',null, h('b',null,'Running the store today?')),
          h('ol',{class:'small'}, h('li',null,'Mark who called out: ', A.suits && A.suits({not:['bookstore']}) ? h('a',{href:'#/schedule/cover'},'Who could cover ›') : h('a',{href:'#/'},'Today\'s team ›')), h('li',null,'See who could cover, and text them: ', h('a',{href:'#/schedule/cover'},'Who could cover ›')),
            h('li',null,'Tell the owner what is open. ', A.viewOn('needowner') && A.needOwnerDraft && !isOwner() ? h('button',{class:'linkbtn',type:'button',onclick:() => A.needOwnerDraft(A.calloutSay ? A.calloutSay() : '', true)},'Write it for me ›') : null),
            h('li',null,'Nobody can come? Close early or open late. The door note is on Who could cover.')))); }
      if (id === 'latestaff' && A.VIEWS.schedule && A.viewOn('schedule')) box.append(h('a',{class:'btn ghost sm',href:'#/schedule/cover'},'Who could cover ›'));
      // Round k2 (k03, k06): the manager's and the owner's own part. Before, it only told them to tell themselves.
      const on3 = k => A.VIEWS[k] && A.viewOn(k), link = (href, t2) => h('a',{href}, t2);
      if (id === 'foodsick' && boss) box.append(h('div',{class:'card soft bosspart'}, h('p',null, h('b',null,'Running the place today?')), h('ol',{class:'small'},
        h('li',null,'Call your local health department. Tell them what was eaten and when.'),
        on3('incidents') ? h('li',null,'Write it down, no health details beyond what they told you: ', link('#/incidents','Incidents: Customer got sick ›')) : null,
        on3('checklists') ? h('li',null,'Look at today\'s fridge temperatures: ', link('#/checklists','Today\'s checklist ›')) : null,
        h('li',null,'Ask the team, in private, if anyone who made food was sick.'), isOwner() ? h('li',null,'Call your insurance agent if they ask for money.') : h('li',null,'Tell the owner today.'))));
      if (id === 'brokehome' && boss) box.append(h('div',{class:'card soft bosspart'}, h('p',null, h('b',null, isOwner() ? 'You\'re the owner. Next:' : 'You\'re the manager. Next:')), h('ol',{class:'small'},
        on3('incidents') ? h('li',null,'Write it down with the client\'s name, the room and the photo: ', link('#/incidents','Incidents ›')) : null,
        h('li',null,'Call the client today. Go and look if it is worth more than a little.'), isOwner() ? null : h('li',null,'Ask the owner how much you may offer.'),
        h('li',null,'Agree on a repair or a replacement. Ask for a receipt or a quote.'),
        h('li',null, isOwner() ? 'Small? Paying it yourself is often simpler. Big? Call your insurance agent before you promise anything.' : 'A big amount goes to the owner, who calls the insurance agent first.'),
        h('li',null,'Put what you agreed in a text or an email, and keep the receipt.'))));
      if (id === 'weather' && A.weatherCard) box.append(A.weatherCard()); // fixp13 (p29): the words and everyone to tell (shifts.js)
      // Round 26 (zv138, council r49; open since round 23): the wrong-change answer named a make-it-right limit with no number.
      if (id === 'wrongchange') box.append(h('p',{class:'card soft limitnum'}, h('b',null,'Make-it-right limit at this store: '+money(+lim.comp || 0)+'. '), a.limAt ? null : h('span',{class:'small muted'},'(the app\'s starting amount until the owner sets their own) '), +lim.comp > 0 ? 'Up to that, you may give it back now and write it down. More than that: don\'t pay now; take their name and number and say the drawer gets counted at close.' : 'The owner set no amount: don\'t pay now; take their name and number and tell the owner.', A.VIEWS.till && A.viewOn('till') ? h('span',null,' ', h('a',{href:'#/till'},'Cash drawer ›')) : null));
      if (id === 'money' && A.VIEWS.till && A.viewOn('till')) box.append(h('a',{class:'btn ghost sm',href:'#/till'},'Open the cash drawer screen'));
      const go = (href, t) => h('a',{class:'btn ghost sm',href}, t), on2 = k => A.VIEWS[k] && A.viewOn(k);
      if (id === 'cod' && on2('till')) box.append(go('#/till','Open the cash drawer screen'));
      if (id === 'group') box.append(h('div',{class:'row'}, go('#/away/discount','Check my discount limit'), on2('cwant') ? go('#/cwant','Start a special order') : null));
      if (id === 'taxexempt' && A.taxExemptBox) box.append(A.taxExemptBox()); // fixp15 (p34): the owner button named as on screen + Shopify steps (owed.js)
      if (id === 'rude' || id === 'rudeme' || id === 'online') box.append(h('a',{class:'btn ghost sm',href:'#/needowner'},'I need the owner'));
      if (id === 'online') box.append(h('div',{class:'row'}, on2('titles') ? go('#/titles','Title search') : null, go('#/away/holds','The hold rule')));
      if (id === 'job'){ box.append(jobForm(log)); return box; }
      // w29 (a12): the rough-moment box goes to the owner, so it needs words (it said "optional", then Send asked for them)
      if (id !== 'foodsick') /* on paper only: a customer's health stays out of the shared notes */ box.append(noteForm(log, id === 'rudeme' ? 'What happened (a few words)' : 'Write down what happened (optional)', id === 'rudeme', id === 'theft'));
    } else if (kind === 'close'){
      const e = lim.early;
      box.append(h('p',null, e === 'yes' ? 'Yes, you can close early when it isn\'t safe to stay open or nobody can cover. Put a sign on the door, update the hours online if you can, and write it here.'
        : e === 'no' ? 'The store stays open on its posted hours. If it isn\'t safe (weather, a threat), safety comes first: close, and call '+inCharge()+'.'
        : 'Ask '+inCharge()+' first. If nobody answers and it isn\'t safe to stay open, safety comes first: close and write it here.'), noteForm(log, 'Why and what time you closed'));
    } else if (kind === 'emergency'){
      const calls = HB().contacts.filter(c => c.name);
      box.append(h('p',null, h('b',null,'If anyone could get hurt, or there\'s fire, gas, a break-in or a threat: call 911 first.'), ' Can\'t call? Text 911 where your county takes texts, or ask anyone nearby to call for you. Then text the owner.'),
        h('ol',null, h('li',null,'911'), awayNow() && a.reach !== 'none' ? h('li',null, owner()+(a.phone ? ' · '+a.phone : '')+' (emergencies always reach them)') : null,
          h('li',null, inCharge()), calls.map(c => h('li',null, c.role+': '+c.name+(c.phone ? ' · '+c.phone : '')))),
        A.VIEWS.handbook ? h('a',{class:'btn ghost sm',href:'#/handbook'},'Who to call for what') : '', noteForm(log, 'What happened (after everyone is safe)'));
    } else if (kind === 'ask'){
      box.append(h('p',null,'Vendors and deliveries wait for '+inCharge()+' or the owner. Be friendly, take the rep\'s card or photo the packing slip, and don\'t sign for anything damaged without writing "damaged" on it.'),
        A.VIEWS.checkin && A.viewOn('checkin') ? h('a',{class:'btn ghost sm',href:'#/checkin'},'Check in a delivery') : '', noteForm(log, 'Who came, or what was wrong'));
    } else {
      const q = h('input',{maxlength:'1000','data-count':'',placeholder:'What do you need to know?','aria-label':'What do you need to know?'}), out = h('div');
      // Round 28 (zv144, council r55): typed here, went to help a customer, came back to an empty box. Kept until asked.
      const dropQ = keepDraft(q, 'other');
      const back = q.value ? h('p',{class:'small muted draftback'},'Your unsent words are back. Tap Ask when ready.') : '';
      // Round 31 (zv158, zv157, zv155; council r64): after Ask, the box kept the words next to "unsent words are back",
      // and a redraw a few seconds later wiped the answer and its "needed today" button. Now the box clears, the first
      // line says it was sent, and the answer stays on screen until something else is asked or "Done with this" is tapped
      // (same day only, 8 hours at most).
      const show = (t, fresh) => {
        const hits = window.SSKnow && SSKnow.search ? SSKnow.search(t).slice(0, 3) : [];
        // k1: "the man in this house scares me" got "No rule for exactly this yet" and a later answer. Safety steps come first,
        // and the ask goes as needed today at once.
        if (selfHarm(t)){ lastAsk = null; return out.replaceChildren(selfBox(t, () => { out.replaceChildren(); q.focus(); })); } // before anything is saved
        const em = A.emergency(t), saf = !em && safetyAsk(t), uns = !em && A.unsafeOut(t), hot = uns || saf || (em && em.id !== 'scam');
        if (fresh){ log({note:t, ok:null, asked:true}); if (hot && A.ownerAsk) A.ownerAsk(t, true, false, {quiet:true}); else if (A.knowAsk) A.knowAsk(t); lastAsk = {t, at:Date.now(), urgentAt:hot && A.ownerAsk ? Date.now() : null}; }
        const safe = em ? {t:em.t, acts:em.acts} : uns && !(saf && saf.id === 'accused') ? sitAnswer('unsafe') : saf || null;
        if (safe) return out.replaceChildren(h('div',{class:'msg err urgent',role:'alert'}, A.stepsEl(safe.t.replace(/\n/g, ' ')), h('div',{class:'row'}, safe.acts.filter(x => typeof x[1] === 'string').map(([l, href]) => h('a',{class:'btn',href}, l)))),
          lastAsk.urgentAt ? h('p',{class:'small',role:'status'}, 'Sent to the owner as "needed today" at '+A.fmtTime(new Date(lastAsk.urgentAt).toISOString())+'. Don\'t wait for an answer: call.') : '',
          h('button',{class:'btn ghost sm askdone',type:'button',onclick:() => { lastAsk = null; out.replaceChildren(); q.focus(); }},'Done with this'));
        const ks = kindSit(t), kr = ks && sitAnswer(ks);
        const loc0 = kr ? {say:() => kr.t, href:'#/away/'+ks, t:'the full answer'} : A.askLocal && A.askLocal(t), loc = loc0 && !loc0.maybe ? loc0 : null; // the built-in answers (card reader down, a big bill, returns...)
        const maybe = loc0 && loc0.maybe ? loc0 : null; // council r61: a "can they / do we" question only matched by one word
        const sentLine = () => h('p',{class:'small',role:'status'}, 'Sent with "needed today" at '+A.fmtTime(new Date(lastAsk.urgentAt).toISOString())+'. The owner gets it on their phone; their answer shows under I need the owner > My questions.');
        out.replaceChildren(h('p',{class:'msg ok askedsent',role:'status'}, h('b',null,A.offline && A.offline.word() ? A.offline.word()+' ' : '✓ Sent to the owner\'s list: '), '"'+t+'". Their answer shows under I need the owner > My questions.'),
          loc ? h('div',{class:'msg'}, h('p',null, loc.say()), loc.href ? h('a',{class:'btn ghost sm',href:loc.href}, 'Open '+loc.t+' ›') : '') : '',
          // Round 13 (Dec 19, council): a word match isn't an answer. Say plainly there's no rule for this exact thing,
          // and show matches only as "maybe related", so nobody follows the wrong rule (a guest's package got the Holds rule).
          loc ? '' : h('p',{class:'msg err nomatch'}, h('b',null,'No rule for exactly this yet. '), 'Until the owner answers, don\'t guess.'),
          maybe && maybe.href ? h('p',{class:'small'}, 'Maybe related (not an answer to this): ', h('a',{href:maybe.href}, maybe.t)) : '',
          hits.length ? h('div',null, h('p',{class:'small'}, loc ? 'Here\'s how the store does it:' : 'Maybe related (not an answer to this):'), hits.map(x => h('a',{class:'btn ghost sm',href:'#/know/'+x.id}, x.t))) : '',
          loc ? '' : h('div',{class:'msg'}, h('b',null,'If a customer is waiting, say: '), A.SAFE_SAY || '"Good question. Let me check with the owner and get back to you as soon as I can. Can I get your name and number?"'),
          h('p',{class:'small'}, 'If it can\'t wait: '+escal),
          !A.ownerAsk ? '' : lastAsk.urgentAt ? sentLine()
            : h('button',{class:'btn sm',type:'button',onclick:e => { A.ownerAsk(t, true, !(loc || hits.length)); lastAsk.urgentAt = Date.now(); e.currentTarget.replaceWith(sentLine()); }},'Customer waiting? Send it now as needed today'),
          h('button',{class:'btn ghost sm askdone',type:'button',onclick:() => { lastAsk = null; out.replaceChildren(); q.focus(); }},'Done with this'));
      };
      box.append(h('div',{class:'row'}, q, h('button',{class:'btn sm',type:'button',onclick:() => {
        const t = q.value.trim(); if (!t) return; dropQ(); q.value = ''; if (back) back.remove();
        show(t, true); out.scrollIntoView({block:'nearest'}); }},'Ask')), back, out);
      if (lastAsk && Date.now() - lastAsk.at < 8 * 36e5) show(lastAsk.t, false);
    }
    return box;
  }
  // Someone wants a job (round 11: a shy 16-year-old had nowhere to put the name). A name left anyway goes on the owner's list for later.
  function jobForm(log){
    const f = (lab, a) => { const i = h('input', Object.assign({maxlength:'80','aria-label':lab}, a)); return [h('label',{class:'f'}, lab, i), i]; };
    const [l1, nm] = f('Their name', {autocomplete:'off'}), [l2, ph] = f('Their phone', {type:'tel',autocomplete:'off'}), [l3, wh] = f('When they can work', {placeholder:'e.g. weekends, after 3 on school days'});
    return h('div',{class:'card soft'}, h('h3',null,'If they want to leave a name, in case that changes'), l1, l2, l3,
      h('button',{class:'btn sm',type:'button',onclick:e => { const n = nm.value.trim(), p = ph.value.trim(); if (!n || !p) return toast('Write their name and phone first');
        if (A.ownerAsk) A.ownerAsk('Someone wants a job: '+n+', '+p+(wh.value.trim() ? ', can work '+wh.value.trim() : '')+'. Left in case you hire later. No need to call.', false);
        log({note:'Job applicant: '+n+' (sent to the owner)', ok:null}); const b = e.currentTarget; b.disabled = true; b.textContent = 'Saved for the owner ✓';
        b.after(h('p',{class:'small',role:'status'}, 'Say: "Thanks! If that changes, we have your number."')); }}, 'Save for the owner'));
  }
  let lastAsk = null; // Something else: the question just asked and its answer, kept on screen across redraws (round 31)
  const phoneDrafts = {}; // typed phone numbers kept on this device until sent (a sync can replace the saved entries)
  const lastRes = {}; // situation -> the entry just checked, so a redraw keeps its result on screen
  const amtDrafts = {}; // w27 (a08): an amount (and note) typed but not checked yet, so a redraw doesn't empty the box
  // Dec 27 (read of v398): on the store tablet the next person saw a half-typed amount, a "Sent ✓" line and its words.
  // What this screen holds belongs to one person (the tapped-in one), and a lock drops it.
  const whoKey = () => { const kw = A.whoNow && A.whoNow(); return kw ? 'id:'+kw.id : A.me(); };
  let heldFor = null;
  const dropHeld = () => { lastAsk = null; retKeep = null; retPre = null; [phoneDrafts, lastRes, amtDrafts, noted].forEach(m => Object.keys(m).forEach(k => delete m[k])); };
  const heldMine = () => { const k = whoKey(); if (k !== heldFor){ if (heldFor !== null) dropHeld(); heldFor = k; } };
  document.addEventListener('ss-lock', () => { dropHeld(); heldFor = null; retDrop(); });
  // fixw36 (anchor 24, a11): after a reload the refund amount came back but not the answers, and Check stayed grey. The
  // answers are kept on this device for the same person (whoKey) and go on a lock, a logged refund or another situation.
  const RETK = 'ss-retkeep:';
  const retSave = () => { try { if (retKeep) localStorage.setItem(RETK+whoKey(), JSON.stringify(retKeep)); } catch(e){} };
  const retLoad = () => { try { const d = JSON.parse(localStorage.getItem(RETK+whoKey()) || 'null'); return d && d.q && Date.now() - d.at < 2 * 36e5 ? d : null; } catch(e){ return null; } };
  const retDrop = () => { try { Object.keys(localStorage).filter(k => k.startsWith(RETK)).forEach(k => localStorage.removeItem(k)); } catch(e){} };
  // Round 28 (zv144 lost a typed question; council r55): anything typed in a box here is kept on this device, per
  // signed-in person, until it is saved or asked, the same day only (8 hours at most), so helping a customer in between loses nothing.
  // Security (Jan 1 2027): words about ending a life are saved nowhere: not in the notes, the questions or this device's
  // drafts. The person gets 988 and 911, and may tap Tell the owner, which sends a plain "can we talk" and none of their words.
  const selfHarm = t => { const u = A.emergency(t); return !!u && u.id === 'self'; };
  const TALK = 'Can we talk today? Please call me or come find me.';
  function selfBox(t, done){
    const u = A.emergency(t), said = h('p',{class:'small',role:'status'}, 'What you wrote was not saved or sent to anyone.');
    const tell = isOwner() || !A.ownerAsk ? null : h('button',{class:'btn ghost tellowner',type:'button',onclick:e => { e.currentTarget.remove(); A.ownerAsk(TALK, true, false, {quiet:true}); said.textContent = 'Sent to the owner and managers: "'+TALK+'" Nothing else was sent. Don\'t wait for them: call or text 988 now.'; }},'Tell the owner');
    return h('div',{class:'msg err urgent selfhelp',role:'alert'}, h('p',null, h('b',null, u.t)), h('div',{class:'row'}, u.acts.map(([l, href]) => h('a',{class:'btn',href}, l)), h('a',{class:'btn',href:'sms:988'},'Text 988')), said,
      tell ? h('p',{class:'small'}, 'Want the owner to check on you? It sends only: "'+TALK+'"') : null,
      h('div',{class:'row'}, tell, done ? h('button',{class:'btn ghost sm askdone',type:'button',onclick:done},'Done with this') : null)); }
  function keepDraft(inp, k){
    const K = 'ss-draft:'+whoKey()+':'+k;
    try { const d = JSON.parse(localStorage.getItem(K) || 'null'); if (d && d.t && Date.now() - d.at < 8 * 36e5 && new Date(d.at).toDateString() === new Date().toDateString()) inp.value = d.t; } catch(e){}
    inp.addEventListener('input', () => { try { if (inp.value.trim() && !selfHarm(inp.value)) localStorage.setItem(K, JSON.stringify({t:inp.value, at:Date.now()})); else localStorage.removeItem(K); } catch(e){} });
    return () => { try { localStorage.removeItem(K); } catch(e){} };
  }
  // Wave 5 (zv289 #3): the save redrew the screen, so "Ask the owner ›" was gone before the tap ("reset to Save note").
  // What was just written is kept here, so a redraw shows the same line, and the link opens I need the owner filled in.
  const noted = {};
  // k3 (k10, k12): a saved note shows at once under "What you asked or decided today" (and the owner's list), no reload
  let mineNow = null; const showMine = () => { const a = document.querySelector('main .minetoday'), b = document.querySelector('main .awayreview'); if (mineNow && a) a.replaceWith(mineNow()); if (b) b.replaceWith(review()); };
  // rough: a rough moment with a customer (Dec 27, a12: the note "went nowhere"). It goes the way I need the owner goes,
  // so it is under My questions, and the owner and managers see it under Asked of you. Only the person's own words go.
  // fixp14 (p32): fair: a theft note. It saved "stole… I think it was <a name>". The box says what to write, and a note
  // that accuses or names someone gets one gentle check before it saves (never a block; nothing is kept anywhere new).
  const UNFAIR = t => /\b(stole|stolen|steal\w*|thie(f|ves)|shoplifter\w*)\b/i.test(t) || /\b([Ii]t was|[Tt]hat was|[Ii]t's|[Ww]as probably|[Pp]robably)\s+[A-Z][a-z]+\b/.test(t);
  function noteForm(log, label, rough, fair){
    const t = h('input',{maxlength:'300',placeholder:label,'aria-label':label}), drop = keepDraft(t, 'note:'+label), nk = (log.topic || '')+'|'+label;
    const fairBox = fair ? h('div',{class:'msg warn small fairask',role:'status',hidden:true}) : null;
    const fairAsk = b => { if (!fair || t.dataset.ok === t.value || !UNFAIR(t.value)) return false;
      fairBox.replaceChildren(h('p',null, h('b',null,'Write what you saw, not who you think it was. '), 'Someone may not have taken it, or may be someone else.'),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { fairBox.hidden = true; t.focus(); }},'Change it'),
          h('button',{class:'btn ghost sm',type:'button',onclick:() => { fairBox.hidden = true; t.dataset.ok = t.value; b.click(); }},'Save as it is')));
      fairBox.hidden = false; return true; };
    if (fair) t.addEventListener('input', () => { fairBox.hidden = true; });
    // Round 28 (zv143, zv145): "Written ✓" didn't say whether the owner would see it, so they sent it twice.
    // Council r55: short, and one button that carries the words over to I need the owner, so nothing is typed twice.
    // Dec 27 (read of v398): staff logins can read where it is kept, so not "only". Private things go to Let it out.
    const where = said => rough ? h('p',{class:'small notewhere roughsent',role:'status'}, (A.savedWord || String)('Sent to the owner ✓ The owner and managers see this. It is under My questions on '), h('a',{href:'#/needowner'},'I need the owner ›'))
      : h('p',{class:'small notewhere',role:'status'}, 'Written down. The owner sees it on their list. ',
      h('button',{class:'linkbtn',type:'button',onclick:() => { delete noted[nk]; A.needOwnerDraft((log.topic ? log.topic+': ' : '')+said); }},'Need an answer? Ask the owner ›'));
    const n = noted[nk] && Date.now() - noted[nk].at < 2 * 36e5 ? noted[nk] : null, done = rough ? 'Sent ✓' : 'Written ✓';
    // w28 (a12): who reads it was said only after saving. Now before typing, with the private place next to it.
    const pre = rough ? h('p',{class:'small roughwho'}, h('b',null,'The owner and managers will read this.'),
      A.VIEWS.teamvoice ? h('span',null,' Something private about a coworker or you? Use ', h('a',{href:'#/teamvoice'},'Let it out ›')) : '') : null;
    return h('div',null, pre, fair ? h('p',{class:'small fairhint'}, 'What you saw: item, time, what they looked like, which way they went, what you did. Don\'t guess names or write "stole".') : null,
      h('div',{class:'row'}, t, h('button',{class:'btn quiet sm',type:'button',onclick:e => { if (!t.value.trim()) return toast('Write a few words first'); if (selfHarm(t.value)){ const bx = selfBox(t.value, () => bx.remove()); t.value = ''; drop(); e.currentTarget.parentNode.after(bx); return; } if (fairAsk(e.currentTarget)) return; log.last = t.value.trim(); noted[nk] = {said:log.last, at:Date.now()}; log({note:log.last, ok:null}); showMine(); t.value = ''; drop(); e.target.textContent = done;
      // fixw37 (anchor 25, a12): "Sent to the owner ✓" was said twice (a message and the line below). The line says it once.
      if (rough && A.ownerAsk) A.ownerAsk('Rough moment with a customer: '+log.last, false, true, {rough:true, quiet:true}); // gap: not a call to the owner on the first-week score
      const b = e.currentTarget; if (!b.parentNode.parentNode.querySelector('.notewhere')) (fairBox || b.parentNode).after(where(log.last)); }}, n ? done : rough ? 'Send to the owner and managers' : 'Save note')), fairBox, n ? where(n.said) : null);
  }

  // ---------- owner: limits, away switch, before you go, while you were away ----------
  function ownerPart(v){
    const a = AW();
    const f = h('form',{class:'card grid'}, h('h2',null,'Your limits'), h('p',{class:'small muted'},'What anyone working can decide without asking you, whether you\'re here or not. Set them once; staff see "yes, go ahead" inside them.'),
      h('div',{class:'grid g2'}, R.SITUATIONS.filter(s => s[3] === 'limit').map(s => h('label',{class:'f'}, s[5], h('input',{type:'number',min:'0',name:s[4],value:String(a.lim[s[4]])})))),
      h('label',{class:'f'},'Closing early', h('select',{name:'early'}, [['ask','Ask the person in charge first'],['yes','They can decide (safety or no cover)'],['no','Stay open on posted hours']].map(([k, t]) => h('option',{value:k,selected:a.lim.early === k}, t)))),
      h('button',{class:'btn sm',type:'submit'},'Save limits'));
    f.addEventListener('submit', e => { e.preventDefault(); if (!isOwner()) return toast('Only the owner can change these.'); const d = new FormData(f);
      // fixw40 (r09): each changed limit shows in Changes, in words ("Refunds up to: $50.00 → $75.00")
      const was = Object.assign({}, a.lim), EARLY = {ask:'ask first', yes:'they can decide', no:'stay open'}, said = [];
      R.SITUATIONS.filter(s => s[3] === 'limit').forEach(s => { a.lim[s[4]] = Math.max(0, +d.get(s[4]) || 0); if (+was[s[4]] !== a.lim[s[4]]) said.push(s[5]+': '+fmtLim(s[4], was[s[4]])+' → '+fmtLim(s[4], a.lim[s[4]])); });
      a.lim.early = String(d.get('early')); if (was.early !== a.lim.early) said.push('Closing early: '+(EARLY[was.early] || was.early)+' → '+EARLY[a.lim.early]); a.limAt = new Date().toISOString();
      if (said.length) a.log = (Array.isArray(a.log) ? a.log : []).concat([{at:a.limAt, by:A.me(), t:'Changed your limits: '+said.join('; ')}]).slice(-50);
      A.save(); toast(said.length ? 'Saved' : 'Saved (nothing changed)'); A.route(); });

    // fixw40 (r06): the Going away form has its own page (#/away/going); here one line says where it stands.
    v.append(ready(), f, goingLine(), review());
  }
  function goingLine(){ const a = AW();
    const t = awayNow() ? '🌙 You\'re away'+(backOn() ? ' until '+A.fmtDate(backOn()) : '') : awaySoon() ? 'Going away '+A.fmtDate(a.from)+(a.until ? ' to '+A.fmtDate(a.until) : '') : 'Going away?';
    return h('div',{class:'card goingline'}, h('h2',null, t), h('p',{class:'small muted'}, (a.charge ? a.charge : 'The most senior person working')+' is in charge while you\'re away.'),
      h('a',{class:'btn sm',href:'#/away/going'}, awayNow() || awaySoon() ? 'Change or end it' : 'Set it up')); }
  function goingForm(){
    const a = AW(), ppl = (A.teamNow ? A.teamNow() : []);
    const w = h('form',{class:'card grid'}, h('h2',null, awayNow() ? '🌙 You\'re away' : awaySoon() ? 'Going away '+A.fmtDate(a.from) : 'Going away?'),
      h('p',{class:'small muted'},'A newborn, a sick day, a trip, or a manager out: switch this on and everyone sees who\'s in charge and that the app answers first.'),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'on',checked:!!a.on}), 'I\'m away'),
      h('label',{class:'f'},'Away from (empty: from now)', h('input',{type:'date',name:'from',value:a.from || '',onchange:e => { if (e.target.value) e.target.form.elements.on.checked = true; }})),
      h('label',{class:'f'},'Back on', h('input',{type:'date',name:'until',value:a.until || ''})),
      h('fieldset',{class:'f awaydays'}, h('legend',null,'Days you\'re not in, every week (optional)'),
        h('div',{class:'row'}, DOW.map((d, i) => h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'off',value:String(i),checked:(a.offDays || []).includes(i)}), d)))),
      h('label',{class:'f'},'Your name as staff know it', h('input',{name:'who',maxlength:'40',value:a.who || String(A.me()).split(/[ @]/)[0]})),
      h('label',{class:'f'},'Who\'s in charge', h('select',{name:'charge'}, h('option',{value:''},'(the most senior person working)'), ppl.filter(p => p.tier !== 'owner').map(p => h('option',{value:p.n,selected:a.charge === p.n}, p.n)))),
      h('label',{class:'f'},'Reach you for', h('select',{name:'reach'}, [['emergency','Emergencies only'],['over','Emergencies, and anything over the limits'],['none','Nothing: the person in charge decides']].map(([k, t]) => h('option',{value:k,selected:(a.reach || 'emergency') === k}, t)))),
      h('label',{class:'f'},'Number for emergencies (optional)', h('input',{type:'tel',name:'phone',maxlength:'30',value:a.phone || '',autocomplete:'off'})),
      h('label',{class:'f'},'A short note for the team (optional)', h('textarea',{name:'note',maxlength:'300',rows:'2',placeholder:'Example: Rent is paid. Call me only if the store can\'t open.'}, a.note || '')), // fixp5 (p13)
      h('p',{class:'small muted awayphone-note'},'Staff can see this number and the note.'),
      h('button',{class:'btn sm',type:'submit'},'Save'));
    w.addEventListener('submit', e => { e.preventDefault(); if (!isOwner()) return toast('Only the owner can change these.'); const d = new FormData(w), was = awayNow();
      const from = String(d.get('from') || ''), until = String(d.get('until') || '');
      if (from && until && until < from) return toast('Back on is before Away from. Check the dates.');
      const offDays = d.getAll('off').map(Number).filter(n => n >= 0 && n < 7).sort();
      if (offDays.length) a.offDays = offDays; else delete a.offDays;
      Object.assign(a, {on:!!d.get('on'), from, until, who:String(d.get('who') || '').trim(), charge:String(d.get('charge') || ''), reach:String(d.get('reach')), phone:String(d.get('phone') || '').trim(), note:String(d.get('note') || '').trim().slice(0, 300), at:new Date().toISOString(), by:A.me()});
      A.save(); toast(awaySoon() ? 'Saved. '+(a.charge || 'The most senior person working')+' will be in charge from '+A.fmtDate(a.from).replace(/, \d{4}$/, '')+'.'
        : tripNow() ? 'Everyone sees it on Today. Go rest.' : offDays.length ? 'Saved. Every '+offDays.map(n => DOW[n]).join(', ')+': '+(a.charge || 'the most senior person working')+' is in charge.'
        : was ? 'Welcome back.' : 'Saved.'); A.route(); });
    return w;
  }
  // fixw40 (r06): #/away/going, the owner's own page for going away: the form, Before you go, While you were away
  function goingPage(v){
    v.append(head('People', 'Going away', 'Pick who\'s in charge and the dates. The app answers staff the way you set it up, and logs every decision for you.'));
    if (!isOwner()){ v.append(h('p',null, awayNow() ? owner()+' is away. '+(AW().charge ? AW().charge+' is in charge.' : '') : 'The owner sets this.'), h('a',{class:'btn sm',href:'#/away'},'Need a decision? ›')); return; }
    v.append(goingForm(), ready(), review(), h('p',{class:'small'}, h('a',{href:'#/away'},'Your limits and the staff answers: Need a decision? ›')),
      A.VIEWS.ramp ? h('p',{class:'small'}, 'Handing the store to a manager? ', h('a',{href:'#/ramp'},'Make a two-week hand-over plan ›')) : ''); // fixp13 (p30)
  }

  // Wave 10 (zv332 #3, #7): a manager sees what they may approve, not the owner's settings form
  function mgrPart(v){
    // w27 (a08): one list didn't say what a clerk may do. The clerk's and the manager's limits side by side (read only).
    v.append(h('div',{class:'card mylimits'}, h('h2',null,'What you can approve yourself'), limTable('You (manager)'),
      h('p',{class:'small muted'}, 'The owner sets these (one limit for '+(clerkWd() === 'clerk' ? 'clerks' : clerkWd()+'s')+' and managers), and who\'s in charge. More than a limit: tap the situation above and it goes to the owner.')), review());
  }
  const clerkWd = () => FOODK() ? 'barista' : A.suits && A.suits({only:['cleaning']}) ? 'cleaner' : OUTK() ? 'crew member' : 'clerk'; // k2: "A clerk" in a cafe
  function limTable(mine){ const a = AW(), isBook = !A.words || A.words().isBook, game = A.suits && A.suits({only:['games']});
    return h('table',{class:'mtable limtable'}, h('thead',null, h('tr',null, h('th',{scope:'col'},'Decision'), h('th',{scope:'col'},'A '+clerkWd()), h('th',{scope:'col'}, mine || 'A manager'))),
      h('tbody',null, R.SITUATIONS.filter(s => s[3] === 'limit' && (isBook || sitFits(s))).map(s => h('tr',null, h('th',{scope:'row'}, s[5].replace(/ \(%\)$/, '').replace(/ up to\b/, '')), h('td',null, fmtLim(s[4], a.lim[s[4]])), h('td',null, fmtLim(s[4], a.lim[s[4]])))),
        // fixp12 (p21): store credit for books bought as a lot isn't a refund: the used-book buying rules apply (usedin.js)
        (isBook || game) && A.giftNewMax && A.VIEWS.gift && A.viewOn('gift') ? h('tr',{class:'limlot'}, h('th',{scope:'row'}, isBook ? 'Store credit for books bought as a lot' : 'Store credit for cards or games traded in'), h('td',null, (isBook ? 'Used-book buying rules: over ' : 'Over ')+money(A.giftNewMax())+' a manager\'s PIN'), h('td',null, 'No refund limit (it isn\'t a refund)')) : null));
  }
  // w33 (a08): What I can do › Returns named no limit. The same table there (read only).
  A.limitsTable = () => A.VIEWS.away && A.viewOn('away') ? h('div',{class:'mylimits'}, limTable(S().tier === 'manager' ? 'You (manager)' : null),
    h('p',{class:'small muted'}, 'More than a limit? ', h('a',{href:'#/away/refund'},'Need a decision? › refund'), ' sends it to the owner.')) : null;
  // Before you go: what the stand-in can answer from, built from what's already in the app.
  function ready(){
    const rules = A.storeRules ? A.storeRules().length : 0, know = A.knowCorpus ? A.knowCorpus().length : 0, calls = HB().contacts.filter(c => c.name).length;
    const ch = AW().charge, lv = t => ch && A.skills ? A.skills.levelOf(ch, t) : 0, need = A.drawerOn() ? ['opening','closing','drawer'] : ['opening','closing'], core = need.filter(t => lv(t) >= 3).length;
    // fixp13 (p30): each line says what is there and what is missing ("1 of 5 store rules written: 4 more")
    const more = (n, goal, t) => n >= goal ? n+' '+t : n+' of '+goal+' '+t+': '+(goal - n)+' more';
    const items = [[rules >= 5, more(rules, 5, 'store rules written'), '#/rules', 'Write rules'], [know >= 5, more(know, 5, 'how-tos in How we do it here'), '#/teach', 'Teach your store'],
      [calls >= 2, more(calls, 2, 'people on the who-to-call list'), '#/handover', 'Add who to call'],
      [!!ch && core === need.length, ch ? ch+' is in charge. '+(A.drawerOn() ? 'Can open, close and count the drawer alone: ' : 'Can open and close alone: ')+core+' of '+need.length : 'Nobody picked to be in charge', ch ? '#/skills' : '#/away/going', ch ? 'Skill levels' : 'Pick who']];
    const done = items.filter(x => x[0]).length;
    return h('div',{class:'card'}, h('h2',null,'Before you go · '+done+' of '+items.length), h('p',{class:'small muted'},'The app can only stand in for what it knows. Each of these makes it answer more, and call you less.'),
      h('div',{class:'list'}, items.map(([ok, t, href, label]) => h('div',{class:'item row'}, h('span',null,(ok ? '✓ ' : '○ ')+t), ok ? null : A.VIEWS[href.slice(2).split('/')[0]] ? h('a',{class:'btn ghost sm',href}, label) : null))),
      A.VIEWS.independence ? h('p',{class:'small'}, h('a',{href:'#/independence'},'Could the store run without you? The full check')) : null);
  }
  function review(){
    const L = HB().awayLog, open = L.filter(x => !x.seen), ex = expAway(), nOpen = open.length + ex.length;
    const c = h('div',{class:'card awayreview'}, h('h2',null,'While you were away'+(nOpen ? ' · '+nOpen+' to look over' : '')));
    // fixp6 (p13): expenses someone else logged while the owner was away wait here too (Looked over = the Expenses one)
    if (ex.length) c.append(h('div',{class:'list awayexp'}, ex.map(x => h('div',{class:'item'}, h('p',null, 'Expense: '+money(+x.amt)+' · '+(x.payee || x.cat)+' · '+A.fmtDate(x.date).replace(/, \d{4}$/, '')+(x.note ? ' · '+x.note : '')),
      h('span',{class:'small muted'}, 'Paid by '+String(x.by).replace(' (sample)', '').split(/[ @]/)[0]+' · look over '), h('button',{class:'linkbtn small',type:'button',onclick:() => { x.seen = new Date().toISOString(); A.save(); A.route(); }},'Looked over')))));
    if (!L.length){ if (ex.length) return c; c.append(h('p',{class:'small muted'},'Nothing yet. Every decision staff make here shows up in this list.')); return c; }
    const sitT = id => (R.SITUATIONS.find(s => s[0] === id) || [null, '', id])[2];
    // Anchor 17 (a08): "Full refund to their card: $42.50 ⚠ over limit" read as given. Over the limit, it is an ask
    // until someone answers: "Asked: full refund to their card $42.50 (over the $25.00 limit), not given yet".
    const askedLine = x => { const key = (R.SITUATIONS.find(s => s[0] === x.sit) || [])[4], said = ownerSaid(x);
      const what = x.res ? x.res.charAt(0).toLowerCase()+x.res.slice(1)+' '+money(+x.amt) : fmtLim(key, x.amt);
      return '⚠ Asked: '+what+(+x.lim > 0 ? ' (over the '+fmtLim(key, x.lim)+' limit)' : '')+(said ? '. '+(whoSaid(x) === 'The owner' ? '' : whoSaid(x)+'\'s ')+(whoSaid(x) === 'The owner' ? 'Answer: ' : 'answer: ')+said : x.undone ? '' : ', not given yet'); };
    c.append(h('div',{class:'list'}, L.slice(0, 30).map(x => h('div',{class:'item'+(x.seen ? ' muted' : '')},
      h('span',{class:'small muted'}, A.fmtTime(x.at)+' · '+x.by+' · '+sitT(x.sit)+(x.undone ? ' · taken back (undone)' : '')+(x.again ? ' · recorded again on purpose (same amount minutes before)' : '')), h('p',null, (x.amt ? (x.ok === false && x.how !== 'ask' ? askedLine(x) : (x.ok ? '✓ ' : x.how === 'ask' ? '⚠ not given, ask the owner · ' : '⚠ over limit · ')+(x.res ? A.retLine(x) : fmtLim((R.SITUATIONS.find(s => s[0] === x.sit) || [])[4], x.amt)))+' · ' : '')+(x.note || '')),
      x.ans ? h('p',{class:'small muted retans'}, 'Their answers: '+x.ans) : null,
      isMgr() && custSay(x) ? h('p',{class:'small retphone'}, 'Customer: '+custSay(x)) : null, // Dec 27 (a11); fixp10 (p21): and the name; fixp12: managers too
      !x.seen ? h('button',{class:'linkbtn small',type:'button',onclick:() => { x.seen = new Date().toISOString(); A.save(); A.route(); }},'Seen') : null))),
      nOpen > 1 ? h('button',{class:'btn ghost sm',type:'button',onclick:() => { open.concat(ex).forEach(x => x.seen = new Date().toISOString()); A.save(); A.route(); }},'Mark all seen') : '',
      isOwner() ? h('p',{class:'small muted'},'If the same question keeps coming up, make it a store rule or raise the limit, and it stops reaching you.') : ''); // w27 (a08): the owner's tip
    return c;
  }

  let lastParam = '';
  function view(v){
    const a = AW(); heldMine(); if (A.creditMovePh) A.creditMovePh(HB().awayLog); // fixp12 (p21): older lines' phones go private
    if (A.param() === 'going'){ lastParam = 'going'; return goingPage(v); }
    // #/away/<situation> opens that answer directly (links from Customer pickup and Ask)
    // fixp8 (p18): #/away/refund.<id>: back from the cash training to that refund, its result open
    const bk = /^refund\.(\w+)$/.exec(A.param() || ''), be = bk && HB().awayLog.find(x => x.id === bk[1] && !x.undone && A.samePerson(x.by, A.me()));
    if (bk && bk[0] !== lastParam){ lastParam = bk[0]; if (be){ pick = 'refund'; jump = true; lastRes.refund = be.id; } }
    const prm = A.param(); if (!bk && prm && prm !== lastParam && R.SITUATIONS.some(x => x[0] === prm)){ pick = prm; jump = true; retKeep = prm === 'refund' && retPre ? retPre : null; retPre = null; } if (!bk) lastParam = prm;
    v.append(head('Today', 'Need a decision?', awayNow() ? owner()+' is away'+(backOn() ? ' until '+A.fmtDate(backOn()) : '')+'. '+(a.charge ? a.charge+' is in charge. ' : '')+'Tap what\'s going on; the app answers the way the owner set it up.'
      : 'Tap what\'s going on. The app answers the way the owner set it up, so you don\'t have to wait for anyone.'));
    // 33 situations by round 8: a word box narrows them (the grid stays whole when it is empty)
    // k1: 53 topics was a wall, most of them a bookstore's. Other kinds see the 8 they need most, then "All the others".
    const all = SITS(), topIds = ((A.suits && R.SIT_TOP.find(([w]) => A.suits(w))) || [])[1] || null, fold = s => !!topIds && s[0] !== 'other' && !topIds.includes(s[0]);
    const first = topIds ? topIds.map(id => all.find(s => s[0] === id)).concat(all.filter(s => s[0] === 'other')).filter(Boolean) : all;
    const gridOf = (L, lab) => h('div',{class:'sit-grid',role:'group','aria-label':lab}, L.map(s => h('button',{type:'button','data-sit':s[0],'aria-pressed':String(pick === s[0]),onclick:() => { pick = pick === s[0] ? null : s[0]; jump = !!pick; retKeep = null; retDrop(); A.route(); }}, h('span',{'aria-hidden':'true'}, s[1]), ownWd(s[2]))));
    const grid = gridOf(first, 'What\'s going on'), more = topIds ? h('details',Object.assign({class:'card soft allsits'}, pick && fold(R.SITUATIONS.find(x => x[0] === pick) || ['other']) ? {open:''} : {}), h('summary',null,'All the others ('+all.filter(fold).length+')'), gridOf(all.filter(fold), 'More topics')) : null;
    const btns = () => [grid, more].filter(Boolean).flatMap(g => [...g.querySelectorAll('button[data-sit]')]);
    const find = h('input',{type:'search',placeholder:'Type a word: card, child, tax, hold…',autocomplete:'off'});
    // Everyday words for each button, and never an empty result (round 9: "dizzy" and "gift card" found nothing).

    const SAFETY = /\b(sick|ill|faint|dizz|hurt|bleed|blood|breath|chest|seizure|unconscious|passed out|collaps|fire|smoke|threat|weapon|gun|knife|fight|overdose|allerg)/;
    const MONEY = /\b(price|cost|pay|paid|money|cash|card|coupon|discount|refund|charge|\$)/;
    const none = h('p',{class:'msg', role:'status', hidden:true}), safelead = h('p',{class:'msg warn safelead', hidden:true});
    const urgent = h('div',{class:'msg err urgent', role:'alert', hidden:true});
    // Round 14 (Dec 19): "split", "two cards", "each pay half" is a ringing question, not a decision: point to the steps.
    const PAYWAY = /\b(split|two cards|2 cards|separate cards|half|halves|each pay)/;
    const payhint = h('p',{class:'msg payhint', hidden:true}, h('b',null,'Paying in parts? '), 'Two cards, or some cash and the rest on card: ', h('a',{href:'#/ringup/twocards'},'steps on Ring up a sale ›'));
    // Round 32 (zv162): selling a gift card is a ringing job, not a decision.
    const gifthint = h('p',{class:'msg gifthint', hidden:true}, h('b',null,'Selling a gift card? '), h('a',{href:'#/ringup/giftcard'},'Steps on Ring up a sale ›'), ' Checking what\'s left: the Gift card balance button below.');
    find.addEventListener('input', () => { const q = find.value.trim().toLowerCase(), w = q.split(/\s+/).filter(x => x.length > 1); let shown = 0;
      { const u = A.emergency(find.value) || (!A.unsafeOut(find.value) && A.safeTopic(find.value) !== 'creep' ? safetyAsk(find.value) : null); urgent.hidden = !u; urgent.replaceChildren(...(u ? [u.id in URGENT || u.id === 'scam' ? h('p',null,h('b',null,u.t)) : A.stepsEl(u.t.replace(/\n/g, ' ')), h('div',{class:'row'}, u.acts.map(([t, href]) => h('a',{class:'btn',href}, t)))] : [])); }
      const tp = A.safeTopic(find.value), fm = tp === 'theft' || tp === 'creep' ? [] : findSituations(q), hits = new Set(fm.map(x => x.id)); if (tp) hits.add(tp === 'theft' ? 'theft' : tp === 'creep' ? CREEPID() : 'rudeme'); if (A.unsafeOut(find.value)) hits.add('unsafe'); if (more) more.open = !!w.length || !!(pick && fold(R.SITUATIONS.find(x => x[0] === pick) || ['other'])); // theft, creep: only that answer
      const weak = !tp && fm.length > 0 && fm.every(x => !x.strong); // fixp15 (p32 #3): only loose matches: say Nothing found too
      // fixp14 (p32): "shoplifter", "stole", "yelling", "I'm shaken": the safety answer leads, above the buttons
      safelead.hidden = !tp; safelead.replaceChildren(...(!tp ? [] : [h('b',null, tp === 'theft' ? '🕵️ Think someone is taking something? ' : tp === 'creep' ? '🛑 Someone making you uncomfortable? ' : tp === 'rudeme' ? '😣 A customer is rude or yelling? ' : 'Shaken up? You did nothing wrong. '),
        h('a',{href:'#/away/'+(tp === 'shaken' ? 'rudeme' : tp === 'creep' ? CREEPID() : tp)}, tp === 'theft' || tp === 'creep' ? 'Safety steps first ›' : 'What to do ›')]));
      btns().forEach(b => { const st = R.SITUATIONS.find(x => x[0] === b.dataset.sit);
        b.hidden = !!w.length && st[0] !== 'other' && !hits.has(st[0]); if (!b.hidden && st[0] !== 'other') shown++; });
      none.hidden = !w.length || (shown > 0 && !weak);
      payhint.hidden = !PAYWAY.test(q); gifthint.hidden = !/gift ?(card|cert)/.test(q);
      none.replaceChildren(...(SAFETY.test(q) ? [h('b',null,'Anyone sick, hurt or unsafe: '), 'their safety comes first. Stay with them and call 911 if you\'re not sure. Then tap 🚑 Someone got hurt below, and text the owner.']
        : MONEY.test(q) ? [h('b',null,'A money or price question: '), 'don\'t promise anything you\'re not sure of. Anything inside your limits (discount, refund) is yours to give. Otherwise say: ', A.SAFE_SAY || '"Let me check with the owner and get back to you as soon as I can."', ' Then tap ❓ Something else to send it to the owner.']
        : [h('b',null,'Nothing found. '), (weak ? 'Nothing written for that exactly. ' : 'Nothing written for that yet. ')+'A customer asking? Say: ', A.SAFE_SAY || '"Let me check with the owner and get back to you as soon as I can."', ' Then tap ❓ Something else', ...(isOwner() ? ['.'] : [', or ', h('a',{class:'btn ghost sm',href:'#/needowner'},'I need the owner')]), ' If you feel unsafe, call 911.'])); });
    const s = pick && R.SITUATIONS.find(x => x[0] === pick);
    // Dec 27 (a11): a direct link (Return or refund) opens on that topic; the other topics fold under it.
    const direct = !!s && pick === prm, rest = [h('label',{class:'f'}, 'Find what\'s going on', find), urgent, safelead, payhint, gifthint, none, grid, more].filter(Boolean);
    if (!direct) v.append(...rest);
    // Dec 27 anchor 14 (a11): a refund sent to the owner vanished from Return or refund. Today's sends wait on top, with the answer.
    const waits = []; if (s && s[0] === 'refund') HB().awayLog.filter(x => x.sit === 'refund' && x.sent && !x.undone && A.samePerson(x.by, A.me()) && new Date(x.sent).toDateString() === new Date().toDateString()).slice(0, 3).forEach(x => {
      const said = ownerSaid(x), tm = A.clockAt(x.sent);
      // fixp12 (p21): a store credit ask says store credit, and the customer (name for managers; never a number below manager)
      waits.push(h('p',{class:'msg '+(said ? 'ok' : 'warn')+' refundwait'}, h('b',null, (x.gc ? 'Given as store credit '+x.gc : said ? whoSaid(x)+' answered' : closedSay(x) ? 'Not answered by the owner' : 'Waiting on the owner')+': '+fmtLim('refund', x.amt)+(x.how === 'credit' ? ' store credit' : ' refund')+', sent '+tm+'.'), custSay(x) ? ' Customer: '+custSay(x)+'.' : '', said ? ' Their answer: '+said : closedSay(x) ? ' '+closedSay(x) : '')); });
    // The answer opens where the eye is (zero-experience test, Dec 10: it drew far below the tapped button).
    if (s){ const ans = answerFor(s); ans.classList.add('away-ans'); ans.setAttribute('tabindex','-1');
      // k1: it opened under all 53 topics, thousands of pixels below the tap. It opens right under the topic tapped.
      const at = direct ? null : btns().find(b => b.dataset.sit === s[0]);
      if (at) at.after(h('div',{class:'sit-open',style:'grid-column:1/-1;min-width:0'}, ...waits, ans)); else v.append(...waits, ans);
      if (direct) v.append(h('details',{class:'card othertopics'}, h('summary',null,'Other topics ›'), ...rest));
      // fixw37 (anchor 25, a11): after a reload and the PIN it opened past "Waiting on the owner": that line leads
      if (jump){ jump = false; const top = v.querySelector('.refundwait') || ans; setTimeout(() => { top.scrollIntoView({block:'start', behavior:'smooth'}); ans.focus({preventScroll:true}); }, 30); } }
    // What I decided today, so a "written down for the owner" is something you can see (round 5: "I can't find it").
    const mineEl = () => { const mine = HB().awayLog.filter(x => x.by === A.me() && String(x.at).slice(0, 10) === new Date().toISOString().slice(0, 10)).slice(0, 8);
    return mine.length ? h('section',{class:'card minetoday','aria-label':'What you asked or decided today'}, h('h2',null,'What you asked or decided today'),
      h('ul',{class:'list'}, mine.map(x => { const st = R.SITUATIONS.find(y => y[0] === x.sit) || [];
        const said = x.sent ? ownerSaid(x) : '', lead = x.sent && x.ok === false && !x.undone; // anchor 19 (a11): sent: the status leads
        return h('li',null, lead ? h('span',{class:'sentlead'}, h('b',null, said ? whoSaid(x)+' answered: ' : closedSay(x) ? closedSay(x)+' · ' : 'Waiting for the owner: '), sentWhat(x, st)+(x.how === 'ask' ? '' : ' (over your limit)')+(x.note ? ' · '+x.note : '')+cuLine(x)+' · sent '+A.clockAt(x.sent))
          : h('span',null, (st[2] || x.sit)+(x.res ? ' · '+A.retLine(x) : x.amt ? ': '+fmtLim(st[4], x.amt) : '')+(x.note ? ' · '+x.note : '')+cuLine(x)), ' ',
          lead ? null : h('span',{class:'chip'+(x.undone ? ' grey' : said ? ' calm' : x.ok === false ? ' amber' : '')}, x.undone ? 'Taken back' : x.ok === false ? (said ? whoSaid(x)+' answered' : x.sent ? 'Sent to the owner '+A.clockAt(x.sent)+' · needed today' : x.how === 'ask' ? 'Not given · ask the owner' : 'Not given · over the limit') : x.wait && x.gave ? 'Cash given '+A.clockAt(x.gave) : x.seen ? 'Owner saw it' : x.asked ? 'Asked the owner' : 'Written down'), // fixp8 (p18)
          said ? h('span',{class:'small owneranswer'}, ' Their answer: '+said) : null,
          !x.undone && pick === x.sit && lastRes[x.sit] === x.id ? h('span',{class:'small muted'},' · shown above') : null,
          !x.undone && x.ok === false && !x.sent && !(pick === x.sit && lastRes[x.sit] === x.id) ? h('button',{class:'linkbtn small',type:'button',onclick:() => { lastRes[x.sit] = x.id; pick = x.sit; jump = true; A.route(); }},' Send to the owner') : null,
          !x.undone && x.amt && !(pick === x.sit && lastRes[x.sit] === x.id) ? countedIn(x) ? h('span',{class:'small muted'},' · in the drawer count') : h('button',{class:'linkbtn small',type:'button',onclick:() => { takeBack(x); A.route(); }},' Undo '+fmtLim(st[4], x.amt)+' ('+A.clockAt(x.at)+')', h('span',{class:'sr'},' '+(st[2] || x.sit))) : null); })),
      h('p',{class:'small muted'},'The owner sees these too.')) : h('section',{class:'minetoday',hidden:true}); };
    mineNow = mineEl; v.append(mineEl());
    if (isOwner()) ownerPart(v); else if (isMgr()) mgrPart(v);
  }
  // The card on Today (and the Front desk home) while the owner is away; for the owner, what waits for them.
  function card(){
    if (!A.VIEWS.away || !A.viewOn('away')) return null;
    if (isMgr() && S().tier === 'owner' && !awayNow()){ const n = HB().awayLog.filter(x => !x.seen).length, e = expAway().length; if (!n && !e) return null;
      const say = [n ? n+' decision'+(n > 1 ? 's' : '') : '', e ? e+' expense'+(e > 1 ? 's' : '') : ''].filter(Boolean).join(' and ');
      return h('div',{class:'card away'}, h('h2',null,'While you were away'), h('p',null, say+' from the team, ready to look over.'), h('a',{class:'btn sm',href:'#/away'},'Look over')); }
    if (!awayNow()) return null; const a = AW();
    // fixw40 (r06): the owner sees it too (it was the manager's ~115th line): who's in charge, and one tap to change it
    if (isOwner()) return h('div',{class:'card away awaypin',role:'note'}, h('h2',null,'🌙 You\'re away'+(backOn() ? ' until '+A.fmtDate(backOn()) : '')),
      h('p',null, (a.charge ? a.charge : 'The most senior person working')+' is in charge. Staff see this at the top of Today.'), a.note ? h('p',{class:'small awaynote'}, 'Your note: '+a.note) : null, h('a',{class:'btn sm',href:'#/away/going'},'Change or end it'));
    return h('div',{class:'card away awaypin',role:'note'}, h('h2',null,'🌙 '+owner()+' is away'+(backOn() ? ' until '+A.fmtDate(backOn()) : '')),
      a.note ? h('p',{class:'awaynote'}, h('b',null,'Their note: '), a.note) : null, // fixp5 (p13)
      h('p',null, (a.charge ? a.charge+' is in charge. ' : '')+'Before you call anyone, ask the app: refunds, discounts, call-ins, closing early and more are already decided.'),
      h('a',{class:'btn sm',href:'#/away'},'Need a decision?'));
  }
  A.awayCard = card; A.awayNow = awayNow;
  // fixp6 (p13): Ask the app (june.js, ask.js) says what the owner set: "Pat is away until Jan 8. Dana is in charge. Their note: …"
  A.awayLine = () => { if (!awayNow()) return ''; const a = AW();
    return owner()+' is away'+(backOn() ? ' until '+A.fmtDate(backOn()) : weekOff() ? ' today' : '')+'. '+(a.charge ? a.charge+' is in charge. ' : '')+(a.note ? 'Their note: "'+a.note+'" ' : ''); };
  // fixp5 (p13): the day the owner left (for "Add everything since …"), and the money decisions from a day on, in words
  A.ownerAwayFrom = () => tripNow() ? AW().from || (AW().at ? isoDay(new Date(AW().at)) : '') : weekOff() ? today() : '';
  // fixp6 (p13): a refund sent to the owner, then asked again as store credit on Gift cards ("Instead of the $64.00 refund
  // sent at …" in that ask): the store credit ask replaces it. Summaries say it once; My questions folds the old one.
  const insteadOf = y => { if (y.how !== 'credit' || !y.sent || y.undone || !y.askId || !A.knowAsksAbout) return null;
    const a = A.knowAsksAbout(z => z.id === y.askId)[0], m = a && /\(Instead of the (\$[\d,.]+) refund sent at /.exec(a.q || ''); if (!m) return null;
    return HB().awayLog.filter(x => x !== y && x.sit === 'refund' && x.sent && x.how !== 'credit' && !x.undone && x.sent <= y.at && money(+x.amt) === m[1]).sort((p, q) => q.sent.localeCompare(p.sent))[0] || null; };
  const replaced = () => { const m = new Map(); HB().awayLog.forEach(y => { const x = insteadOf(y); if (x) m.set(x.id, y); }); return m; };
  A.awayAsked = id => !!id && HB().awayLog.some(x => x.askId === id); // shifts.js: asks these lines already say
  A.awayAskReplaced = id => { const x = id && HB().awayLog.find(z => z.askId === id), y = x && replaced().get(x.id); return y ? y.askId : ''; };
  A.awayDecided = d => { const rp = replaced(), by = new Map([...rp].map(([k, y]) => [y.id, k]));
    return HB().awayLog.filter(x => !x.undone && !x.gc && !rp.has(x.id) && +x.amt > 0 && x.at && isoDay(new Date(x.at)) >= d && !(x.sit === 'refund' && noRef(x.how))).reverse().map(x => {
    // fixp10 (p21): a store credit reads as one ("Store credit given: $18.00 (SC-…)"), with the customer's name when typed
    const st = R.SITUATIONS.find(s => s[0] === x.sit) || [], who = A.samePerson(x.by, A.me()) ? '' : ' ('+String(x.by).replace(' (sample)', '').split(/[ @]/)[0]+')', nt = String(x.note || '').replace(/^Given on Gift cards:? ?/, ''), n = (cuOf(x) ? ' · '+cuOf(x) : '')+(nt ? ' · '+nt.slice(0, 80) : '');
    // fixp12 (p21): a store credit for books bought as a lot (Gift cards) is one "Store credit given" line, not "Something else"
    const lot = x.sit !== 'refund' && x.ok && x.card ? /^Store credit \(([^)]*)\):? ?(.*)$/.exec(nt) : null;
    if (lot) return 'Store credit given: '+money(+x.amt)+' ('+x.card+'), '+lot[1].toLowerCase()+who+(cuOf(x) ? ' · '+cuOf(x) : '')+(lot[2] ? ' · '+lot[2].slice(0, 80) : '');
    const what = x.sit === 'refund' ? (x.ok ? (x.how === 'credit' ? 'Store credit given: '+money(+x.amt)+(x.card ? ' ('+x.card+')' : '') : 'Refund given: '+A.retLine(x)) : (x.how === 'credit' ? 'Store credit ' : 'Refund ')+money(+x.amt)+(x.sent ? ' sent to you'+(ownerSaid(x) ? ' (answered)' : ' (waiting)') : ' over the limit, not sent')+(by.has(x.id) ? ', instead of the refund' : ''))
      : (x.sit === 'comp' ? 'Made it right' : st[2] || x.sit)+': '+fmtLim(st[4], x.amt)+(x.ok ? '' : x.sent ? ' (over the limit, sent to you)' : ' (over the limit, not given)');
    return what+who+n; }); };
  // Jan 1 2027 (k11): what was written down with no money on it ("no returns on opened packs, explained it"), for the owner's note
  A.awayNoted = d => HB().awayLog.filter(x => !x.undone && !x.gc && x.note && (!(+x.amt > 0) || noRef(x.how)) && x.at && isoDay(new Date(x.at)) >= d).reverse()
    .map(x => 'Written down: '+((R.SITUATIONS.find(s => s[0] === x.sit) || [])[2] || 'a decision')+' · '+String(x.note).slice(0, 120));
  // fixw40 (r06): while the owner is away, the card leads Today for everyone (areas.js), not folded under More
  A.awayPin = () => awayNow() ? card() : null;
  // Anchor 10 (a08): Store rules named no dollar limit. The money limits in one line at its top.
  // fixp4 (p10): the owner sees (information only) when returns keep hitting the clerk limit. The limit stays theirs.
  const overWeek = () => { const since = Date.now() - 7 * 864e5, L = HB().awayLog.filter(x => x.sit === 'refund' && !x.undone && +x.lim > 0 && +x.amt > +x.lim && !noRef(x.how) && Date.parse(x.at) > since && !A.samePerson(x.by, owner()));
    return L.map(x => +x.amt).sort((p, q) => p - q); };
  A.retOverLine = () => { const v = overWeek(), n = v.length; if (n < 3) return null;
    const cut = n >= 5 ? Math.floor(n / 5) : 0, lo = v[cut], hi = v[n - 1 - cut], r = m => '$'+Math.round(m);
    return 'Returns went over the clerk limit '+n+' times this week (most were '+(r(lo) === r(hi) ? r(lo) : r(lo)+'-'+r(hi))+'). Change the limit ›'; };
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { const t = isOwner() && A.viewOn('away') ? A.retOverLine() : null; return t ? [{t, href:'#/away', area:'home', last:true}] : []; });
  A.limitsLine = () => { const a = AW(), L = a.lim;
    return h('p',{class:'msg small limitsline'}, h('b',null,'Money limits: '), 'refunds up to '+fmtLim('refund', L.refund)+' · discounts up to '+fmtLim('discount', L.discount)+' · making it right up to '+fmtLim('comp', L.comp)+'. ',
      a.limAt ? null : h('span',{class:'small muted'},'(starter amounts; the owner can change them) '), h('a',{href:'#/away'},'Need a decision? ›')); };
  A.homeHooks.push(v => { if (S().tier === 'staff' || (awayNow() && window.SSAreas)) return; const c = card(); if (c) v.prepend(c); }); // away: pinned on Today instead
  A.register({id:'away', name:'Need a decision?', what:'The owner\'s stand-in: staff tap the situation and get the owner\'s answer within the owner\'s limits; an "I\'m away" switch with who\'s in charge; every decision logged for the owner to look over.', tiers:['staff','lead','manager','owner'],
    views:{away:{t:'Need a decision?', ic:'🙋', render:view, area:'home', group:'Run the shift'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('away')) t.modules.push('away'); });
  if (A.addScreenTips) A.addScreenTips({away:'Tap what\'s going on. Inside the owner\'s limits the answer is yes; over them, it says who to ask and what to tell the customer.'});
  A.badges.away = () => awayNow() ? {t:owner()+' away', hot:true} : null;
})();
