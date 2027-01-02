// Listen for an order: the short, fixed list of things to catch while a customer talks, and the reader that catches them.
// Christian, Dec 24 2026: he talks into Claude while people give him their order, and "Claude doesn't pick it up the same
// way in that conversation. There's just a lot of dialogue. So there needs to be specific things it's looking for."
//
//   FIELDS    the list itself. The screen, the AI helper (supabase/functions/order-listen) and the Claude chat skill all
//             work from this one list, so they look for the same things and ask the same questions.
//   listen()  a whole conversation in, only the order out. Rules only: works with no AI and no internet.
//               items   what they asked for. "sure" when they asked for it, "maybe" when it was only mentioned: a maybe is
//                       shown for one tap and is never added by itself, so small talk can't turn into an order.
//               the rest: who, how to reach them, needed by, used OK, pickup or mail, the price said, paid, their yes, why
//               read    on a whole series: what they said they have read or are reading now
//               shelf   copies to bring in for the store itself ("and get three for our shelf")
//               promise the day we told them ("it should be here by the 10th")
//               change  a change to an order we already have ("swap it for the one by a different author, red cover")
//   missing() what is still not known, each as one short question to ask before they leave.
//   merge()   the AI helper's answer laid over the rules' answer. The AI can never remove something the rules were sure of.
//
// Any kind of store: the words that differ (volume, omnibus, size, color) are in PACKS. Books are the first one filled in.
// Privacy: only the fields come out. The words themselves are dropped by the screen as soon as they are read.
(function () {
  'use strict';
  const inNode = typeof module !== 'undefined' && module.exports;
  const LO = inNode ? require('./listorder.js') : window.SSListOrder;
  const WB = inNode ? require('./wantbook.js') : window.SSWantBook;
  const FO = inNode ? require('./fastorder.js') : window.SSFastOrder;

  // ---------- the list ----------
  // k: field, t: its name on the screen, ask: the question when it wasn't said, must: the order can't be saved without it.
  const FIELDS = [
    { k: 'items', t: 'What they want', ask: 'What are we getting for you today?', must: true },
    { k: 'which', t: 'Exactly which one', ask: 'Which one is that?', must: true },
    { k: 'qty', t: 'How many', ask: 'Just the one?' },
    { k: 'needBy', t: 'Needed by', ask: 'When do you need it by?', must: true },
    { k: 'used', t: 'New or used', ask: 'Is a used copy in good shape okay, or new only?' },
    { k: 'who', t: 'Who it is for', ask: 'What name should I put it under?', must: true },
    { k: 'reach', t: 'How to reach them', ask: 'What is the best number to text when it is in?', must: true },
    { k: 'price', t: 'Price you told them', ask: '' },
    { k: 'paid', t: 'Paid or not', ask: 'Would you like to pay now, or leave a deposit?' },
    { k: 'yes', t: 'Their yes', ask: 'Want me to go ahead and order it?', must: true },
  ];

  // ---------- what differs by kind of store ----------
  const PACKS = {
    book: {
      thing: 'book',
      used: true,
      // words that say which one, kept with the item
      detail:
        /\b(?:hard ?cover|hard ?back|paper ?back|soft ?cover|mass market|board book|box(?:ed)? set|omnibus|deluxe|light novel|manga|audio ?book|large print|in color|black and white)\b/gi,
      // a thing of this kind, said without its name
      loose: /^(?:books?|manga|novels?|copies|copy|series|volumes?|paperbacks?|hardcovers?|comics?|graphic novels?)$/i,
      which: 'Which book is that? The author or what is on the cover helps.',
    },
    any: {
      thing: 'item',
      used: false,
      detail:
        /\b(?:size \w+|(?:extra |x-?)?(?:small|large)|medium|x{1,3}l|\d+(?:\.\d+)?[- ]?(?:inch|foot|ft|oz|ounce|pound|lb|gallon|pack|count)s?|red|orange|yellow|green|blue|purple|pink|black|white|gr[ae]y|brown|tan|navy|gold|silver)\b/gi,
      loose: /^(?:items?|things?|stuff|some|products?|ones?)$/i,
      which: 'Which one is that? The brand, size or color helps.',
    },
  };

  // ---------- small helpers ----------
  const NUM = {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    couple: 2,
    dozen: 12,
  };
  const NUMW =
    '(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)';
  // "two orange ones", "three copies", "two of those"
  // "the whole Reef series", "all of the Reef books"
  const WHOLE =
    /\b(?:whole|entire|full|complete) (?:[\w'’]+ ){0,4}?(?:series|set|run|collection)\b|\b(?:all|the rest) (?:of them\b|(?:of )?the [\w'’ ]{2,40} books\b)/i;
  const COUNT = new RegExp('\\b(' + NUMW + ') (?:(?:\\w+ )?(?:ones|copies)\\b|of (?:those|them|each)\\b)', 'i');
  const num = w => (/^\d+$/.test(w || '') ? +w : NUM[String(w || '').toLowerCase()] || 0);
  const plain = s =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const SMALL = /^(?:the|a|an|of|and|in|on|to|for|at|with|from|or|by|is|vs)$/i;

  // Words people open a sentence with, days, holidays, places and shops, and the register: a capital letter on one of these
  // doesn't make it a title.
  const NOT_TITLE = new RegExp(
    '^(?:i|im|ive|ill|id|you|your|youre|he|she|we|they|it|its|this|that|these|those|there|here|what|whats|when|where|who|whos|why|how|which|' +
      'yes|yeah|yep|yup|no|nope|not|ok|okay|oh|ooh|ah|um|uh|hey|hi|hello|well|so|but|and|or|because|if|then|now|also|just|like|maybe|perfect|mm|hmm|mhm|huh|' +
      'great|good|cool|awesome|nice|sure|right|alright|thanks|thank|sorry|please|gotcha|exactly|wow|all|any|some|do|did|does|can|could|would|' +
      'will|have|has|had|is|are|was|were|let|lets|get|got|put|take|give|go|see|look|make|sold|probably|actually|honestly|otherwise|mom|dad|' +
      'mother|father|grandma|grandpa|god|jesus|merry|happy|christmas|holidays?|thanksgiving|easter|halloween|monday|tuesday|wednesday|thursday|' +
      'friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|facebook|messenger|' +
      'instagram|youtube|pinterest|tiktok|google|amazon|target|walmart|costco|ebay|etsy|shopify|faire|claude|barnes|noble|nobles|xbox|' +
      'playstation|nintendo|wisconsin|michigan|minnesota|illinois|florida|california|canada|england|germany|spain|bluetooth|keurig|adhd|ai|' +
      'tv|dvd|cd|usa|us|mr|mrs|ms|dr|kindle|audible|spotify|netflix|disney|hulu|receipt|visa|mastercard|apple|android|iphone|wifi|new|used|book|books|volume|volumes|part|number|' +
      'one|back|vip|every|everyone|everything|nothing|something|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|the|a|an|my|our|his|her|their|for|on|in|of|to|with|' +
      'about|out|really|very|even|still|day|days|eve|years|valentines?|patricks|only|people|usually|sometimes|wait|enjoy|careful|jackets?|order|ordered|add|check|print|text|email)$',
  );
  const CONTRACTION =
    /^(?:i|you|we|they|he|she|it|that|this|there|these|those|what|who|here|where|how|when|lets?)(?:ve|s|re|ll|d|m)$/;
  const notTitle = w => NOT_TITLE.test(w) || CONTRACTION.test(w) || /^\d+$/.test(w);
  // First names heard at a counter: "Andy and Randy" are people, and "Mary Stuart, The Crystal Cave" is an author and a book.
  const FIRST = new RegExp(
    '^(?:aaron|adam|alex|alice|amanda|amber|amy|andrea|andrew|andy|angela|angie|ann|anna|anne|anthony|ashley|barb|barbara|ben|beth|betty|bill|billy|' +
      'bob|bobby|brad|brandon|brenda|brian|bruce|bryan|bryce|carl|carol|caroline|carrie|cathy|charles|charlie|cheryl|chris|christina|christine|cindy|' +
      'claire|clara|connie|craig|crystal|dan|dana|daniel|danielle|dave|david|dawn|deb|debbie|deborah|debra|dennis|derek|diana|diane|don|donna|dorothy|' +
      'doug|drew|dylan|ed|eddie|edward|eileen|elaine|elizabeth|ellen|emily|emma|eric|erica|erin|ethan|eva|evan|evelyn|frank|fred|gail|gary|george|' +
      'gina|glen|gloria|grace|greg|hannah|heather|heidi|helen|henry|holly|ian|jack|jackie|jacob|james|jamie|jan|jane|janet|jason|jean|jeff|jen|jenna|' +
      'jennifer|jenny|jeremiah|jeremy|jerry|jess|jesse|jessica|jill|jim|jo|joan|joe|john|jon|jordan|jose|joseph|josh|joyce|juan|judy|julia|julie|justin|' +
      'karen|kate|katherine|kathleen|kathy|katie|kayla|keith|kelly|ken|kevin|kim|kris|kyle|larry|laura|lauren|leah|lee|leo|leslie|linda|lisa|lori|lucas|' +
      'lucy|luke|lynn|maggie|marcia|margaret|maria|marie|marilyn|mark|martha|martin|mary|matt|max|megan|melissa|michael|michelle|mike|molly|monica|' +
      'nancy|natalie|nate|nathan|nick|nicole|noah|nora|olivia|owen|pam|pat|patricia|patrick|patty|paul|paula|peggy|peter|phil|rachel|ralph|randy|ray|' +
      'rebecca|renee|rich|richard|rick|rob|robert|robin|roger|ron|rose|roy|russ|ruth|ryan|sally|sam|samantha|sandra|sandy|sara|sarah|scott|sean|shannon|' +
      'sharon|sheila|shelby|shelly|sherry|sophia|stacy|stephanie|steve|steven|sue|susan|tammy|tanya|ted|teresa|terry|theresa|tim|tina|todd|tom|tony|' +
      'tracy|tyler|valerie|vicki|victoria|vince|virginia|walt|walter|wanda|wayne|wendy|will|william|winter|zach)$',
  );
  // Things people ask a counter for that aren't orders
  const SHOP =
    /^(?:(?:the|a|an|your|any|some|public|gift) )*(?:rest ?rooms?|bath ?rooms?|toilets?|wi ?fi|parking|bags?|receipts?|discover|american express|amex|venmo|pay ?pal|cash ?app|cash|checks?|credit cards?|cards?|gift ?cards?|coupons?|change|hours|pens?|minutes?|seconds?|discounts?|trash|water|kids|time|event calendar|postcards?|books?|(?:the )?(?:new|good|other|more) books?)$/;
  // An order is being placed. STRONG: this names the thing itself. WEAK: also said about lunch, so it needs a real title.
  const STRONG =
    /\b(?:look(?:ing)? for|do you (?:guys )?(?:have|carry|sell|stock)|(?:can|could) (?:you|we|i) (?:please )?(?:get|order|grab|find|bring in)|(?:special )?order(?:ed)?(?: me| us)?(?: in)?|(?:it'?s|is) called|(?:in the market|searching) for|(?:i'?m|we'?re) after|interested in|(?:book|one|series|manga|novel|game|toy|brand) (?:called|named|titled)|cop(?:y|ies) of|bring (?:in )?|put (?:me|us|him|her) down for|write down|(?:club|class|group|teacher|school) (?:picked|chose|needs|wants|is (?:reading|doing)))\b/i;
  const WEAK =
    /\b(?:really |all |super |so )into\b|\b(?:i|we|he|she|they|you)(?:'?d| would| do| really| also| just)*\s+(?:like|love|want|need|take)s?\b|\b(?:wants?|needs?|i'?ll take|gimme|give me|get|grab|add|pick up|asking (?:for|about)|for sure|on (?:the|my) list|reserve|hold)\b/i;
  // Said about a thing they don't want ordered: they own it, it's over, it's sold, it's a story
  const NOT_ORDER =
    /\b(?:already (?:have|has|had|own|read|got|bought)|(?:i|we|he|she|they)(?:'ve|'s| have| has)? (?:just |already )?(?:sold|read|finished|played|loved|watched|bought|restocked)|(?:don'?t|doesn'?t|do not|didn'?t|not) (?:want|need|have|like|order|get)|couldn'?t (?:re)?order|sold out|used to|when i was|remember|my favou?rite|childhood|listen(?:ing|ed)? to|playing|have you (?:ever )?(?:read|seen|watched)|that was|thank you for|welcome)\b/i;
  const CANCEL =
    /\b(?:never ?mind|forget (?:it|that|about)|scratch that|cancel (?:that|it|them)|(?:don'?t|do not) (?:order|get|bother with) (?:it|that|them|those|any)|(?:ignore|skip|leave) that(?: one)?|(?:ignore|skip) (?:it|them))\b/i;
  // A wrong book on an order costs more than a question. These make an item a question ("Also heard") and never an order line,
  // until somebody plainly says to order it.
  // Said about the item itself: already ordered, only nearly asked for, or taken back in the same breath.
  const DOUBT_IN = new RegExp(
    "\\b(?:(?:we|i|he|she|they|[A-Z][a-z]+) (?:already |just )?ordered|(?:was|were) (?:going|gonna|about|planning) to|almost (?:ordered|bought|got)|(?:need|want|have) to return|came in|cancel|(?:said|told (?:him|her|them)) no|but (?:we|i|he|she|they) (?:don'?t|can'?t|couldn'?t|won'?t)|instead of|(?:'d|would) (?:order|buy|get|take) [^.?!]* if|never ?mind|forget (?:it|that)|no,? wait)\\b",
  );
  // Only offered or wondered about: it takes a yes to make it an order.
  const OFFER =
    /\b(?:(?:do|did|would) (?:you|he|she|they) (?:want|like|need) (?:me|us) to|want me to|(?:should|shall) (?:i|we)|we should|(?:i|we) could|you (?:might|should|could)|try|how about|what about|(?:need|have|supposed) to read)\b/i;
  // Said right after it: they can't have it, don't need it, or it is about something they have.
  const DOUBT_AFTER =
    /\b(?:out of (?:print|stock)|discontinued|(?<!\bwe ?)(?:has|have|had|'ve|'s) (?:got )?(?:it|that|one|that one|a copy|a box|plenty|some|loads|lots)(?: of (?:it|them|those))?(?: already| at home)?(?=[.,!]|$)|library|broke|not (?:today|now|for me|this (?:time|month|week))|maybe (?:later|next|in|another|some)|too (?:much|expensive|pricey|scary|long|old|young)|(?:need|want|have) to return|can'?t (?:get|afford)|changed my mind|i'?ll (?:pass|think)|let me (?:think|ask|check (?:with|her|his|their|at home))|says no|not any ?more|(?:'d|would) rather|(?:getting|got|buying|bought) (?:him|her|them|me) (?:that|it|one)|hold off|(?:leave|skip) (?:it|that)|audio ?book)\b/i;
  const USED_ASK = /\b(?:used|new|bag|receipt)\b/i;
  const GO_ON =
    /^(?:(?:yes|yeah|yep|yup|sure|okay|ok|please|perfect|great|then|so|alright|oh|absolutely|definitely)[, ]+)*(?:(?:can|could|would|will) you )?(?:please )?(?:(?:i(?:'ll| will| want to)?|let'?s|we'?ll) )?(?:please )?(?:order|get|grab|take|do|bring in|go ahead(?: and (?:order|get))?)(?: me| us| him| her)?(?:(?: (?:it|that|that one|this|this one|them|one|both))\b|(?:,? please)?[.!]?$)/i;
  const YES_NOW =
    /^(?:yes|yeah|yep|yup|sure|please|absolutely|definitely|perfect|ok|okay|that (?:one|works))\b(?!.*\b(?:no|not|but|don'?t|library)\b)/i;
  const LATER =
    /\b(?:(?:do|get|worry about|order) (?:it|that|them|\w+)? ?later|not (?:right )?now|(?:do|get) ([\w' ]{2,40}?) later)\b/i;

  // ---------- sentences ----------
  // Dictation arrives with periods (a phone) or as one run per pause (the browser's own listening: the screen sends a line
  // per pause). Money and abbreviations keep their dots.
  // The browser's own listening sends no periods and no capitals, so a long run is cut where a person would take a breath:
  // before the words that open a new thought. A first name after "name", "under" or "it's" gets its capital back.
  const BREATH = new RegExp(
    '\\s+(?=(?:(?:oh|um|uh|okay|ok|actually|yeah|yes|yep|sure|perfect|great|alright|never ?mind|no we|no i|no it|thank you|thanks)\\b|(?:and |but |so )?(?:' +
      "do you|did you|are you|can (?:you|i|we)|could (?:you|i|we)|would (?:you|that)|when (?:do|would|does)|is (?:that|it|there)|what(?:'s| is| was)|how (?:many|much|about|are)|" +
      "i(?:'m| am|'ll| will| can| need| want| would|'d| have| think| don't)|we(?:'re|'ll| don't| can| have| need)|he(?:'s| has| is| wants| likes| loves)|she(?:'s| has| is| wants| likes| loves)|it(?:'s| is| would|'ll)|that(?:'s| would)|let me|" +
      "no rush|new or used|new only|used is|either is|(?:my|the) (?:name|number|phone)|name(?:'s| is)|under)\\b|(?<!\\b(?:for|to|with|and|of|is|by|from|like|when|if|before|because|that|get|tell) )(?:my|her|his|our) (?:grand)?(?:son|daughter|kids?|mom|dad|wife|husband|sister|brother|niece|nephew|friend|birthday)\\b))",
    'gi',
  );
  const breathe = line => {
    const words = line.split(/\s+/).length,
      stops = (line.match(/[.?!,;](?=\s|$)/g) || []).length;
    const cut = words < 12 || stops * 25 > words ? line : line.replace(BREATH, '\n');
    return cut.replace(/\b(names?(?: is|'s)?|under|it's|this is|i'm|a name) ([a-z]{3,})\b/g, (m, a, b) =>
      FIRST.test(b) && !/^(?:will|mark|may|max)$/.test(b) ? a + ' ' + b[0].toUpperCase() + b.slice(1) : m,
    );
  };
  function sentences(text) {
    return String(text || '')
      .split(/\r?\n+/)
      .map(breathe)
      .join('\n')
      .replace(/(\d)\.(\d)/g, '$1\u0001$2')
      .replace(/\b(vol|vols|no|mr|mrs|ms|dr|jr|sr|st|ed)\.\s/gi, '$1 ')
      .split(/(?<=[.?!;])\s+|\r?\n+/)
      .map(s => s.replace(/\u0001/g, '.').trim())
      .filter(Boolean);
  }

  // ---------- titles ----------
  // Runs of capitalized words, small words allowed inside: "The Boy, the Mole, the Fox, and the Horse"
  function capRuns(s, answer) {
    const toks = s.replace(/["“”]/g, ' ').match(/[A-Za-zÀ-ÿ0-9][\wÀ-ÿ'’&-]*[,:]?/g) || [];
    const out = [];
    // The whole sentence is a title: "I Still Believe in Miracles.", "Where the Wild Things Are."
    const big = toks.filter(t => !SMALL.test(t.replace(/[,:]$/, '')));
    if (
      big.length > 1 &&
      toks.length > 2 &&
      big.every(t => /^[A-ZÀ-Þ0-9]/.test(t)) &&
      big.some(t => !notTitle(plain(t))) &&
      !/^(?:thank|merry|happy)\b/i.test(s) &&
      (answer || !notTitle(plain(big[0])))
    )
      return [
        {
          t: s.replace(/^["“\s]+|["”.?!\s]+$/g, ''),
          real: Math.max(2, big.filter(t => !notTitle(plain(t))).length),
          first: true,
          whole: true,
          at: 0,
          end: toks.length - 1,
        },
      ];
    let run = [];
    const close = () => {
      while (run.length && (SMALL.test(run[run.length - 1].w) || /^(?:&|\d+)$/.test(run[run.length - 1].w))) run.pop();
      // At the start of a sentence every word has a capital, so "So Orb" is Orb. Further in, "One Piece" is a title.
      while (
        run.length &&
        notTitle(plain(run[0].w)) &&
        !/^(?:the|a|an|my|new)$/i.test(run[0].w) &&
        (run[0].i === 0 ||
          /^(?:i|we|he|she|it|you|they)$/.test(plain(run[0].w)) ||
          CONTRACTION.test(plain(run[0].w)) ||
          run.length < 2)
      )
        run.shift();
      // "The" alone in front of a dropped word
      while (run.length && /^(?:a|an|my|new)$/i.test(run[0].w) && run[0].i === 0 && run.length < 3) run.shift();
      const real = run.filter(t => /^[A-ZÀ-Þ]/.test(t.w) && !notTitle(plain(t.w)));
      if (real.length)
        out.push({
          t: run
            .map(t => t.w + (t.c && t !== run[run.length - 1] ? t.c : ''))
            .join(' ')
            .trim(),
          real: real.length,
          first: run[0].i === 0,
          at: run[0].i,
          end: run[run.length - 1].i,
        });
      run = [];
    };
    toks.forEach((raw, i) => {
      const c = /[,:]$/.test(raw) ? raw.slice(-1) : '',
        w = raw.replace(/[,:]$/, ''),
        cap = /^[A-ZÀ-Þ]/.test(w),
        bad = notTitle(plain(w)),
        small = SMALL.test(w);
      if (
        cap &&
        (!bad ||
          small ||
          (i > 0 &&
            !/^I(?:'|$)/.test(w) &&
            (/^[A-ZÀ-Þ]/.test(toks[i + 1] || '') ||
              (/^(?:where|when|what|how|who|why|if|all|one)$/i.test(w) &&
                /^(?:the|a|an|of|to)$/.test(toks[i + 1] || '') &&
                /^[A-ZÀ-Þ]/.test(toks[i + 2] || '')))))
      )
        run.push({ w, c, i });
      else if (cap && bad && run.length) {
        // "Where the Wild Things Are", "Fire and Blood": a common word inside a run stays
        const next = toks[i + 1] || '';
        if (/^[A-ZÀ-Þ]/.test(next) || /^(?:are|be|is|day|night|book)$/i.test(w)) run.push({ w, c, i });
        else close();
      } else if (small && run.length) run.push({ w, c, i });
      else close();
      // a comma ends a run unless the list goes on with "the" ("the Mole, the Fox")
      if (c === ',' && run.length && !/^(?:the|and|or)$/.test((toks[i + 1] || '').replace(/,$/, ''))) close();
    });
    close();
    return out;
  }

  // What comes after "looking for", "can you order": the thing, up to where the talk moves on
  const STOP =
    /\s+(?:please|if you|if we|if i|if that|because|cause|but|so (?:i|we|he|she|that)|and (?:i|we|he|she|they|then|if|see|maybe)|for (?:my|me|him|her|them|christmas|a gift|a present|now|later|today)|when|by (?:next|this|christmas|monday|tuesday|wednesday|thursday|friday|saturday|sunday|the end)|before|in (?:here|stock|for|right|there)|right away|right now|as well|too|today|tonight|tomorrow|or (?:something|anything|not)|you know|i think|that (?:i|we|he|she|you)|in the|on the list|from (?:you|here|the)|here|there)\b.*$/i;
  function afterCue(s) {
    const cue =
      /\b(?:looking for|look for|(?:i'?m|we'?re) after|(?:really )?into|do you (?:guys )?(?:have|carry|sell|stock)|(?:can|could) (?:you|we|i) (?:please )?(?:get|order|grab|find|bring in)(?: me| us| him| her)?(?: in)?|order(?: me| us| him| her)?(?: in)?|bring in|interested in(?: like)?(?: ordering| getting| buying)?|(?:called|named|titled)|cop(?:y|ies) of|down for|(?:i|we|he|she|they)(?:'?d| would| do| really| also| just)*\s+(?:like|want|need|take)s?|(?:i'?ll|we'?ll) take|grab|add|get(?: me| us| him| her)?)\s+(.{2,140})$/i.exec(
        s,
      );
    if (!cue) return '';
    let t = cue[1].replace(/[.?!,;:]+$/, '').replace(STOP, '');
    // "called X" inside what came after wins
    const inner = /\b(?:called|named|titled|cop(?:y|ies) of)\s+(.+)$/i.exec(t);
    if (inner) t = inner[1];
    return t
      .replace(
        /^(?:(?:a|an|some|any|the|that|this|those|these|another|one|two|her|his|my|to|get|order|in|of|have|like|maybe|also)\s+)+(?=\S)/i,
        m => (/\bthe\s+$/i.test(m) ? 'the ' : ''),
      )
      .trim();
  }
  const afterCueRaw = s =>
    (new RegExp(
      '\\b(?:order|get|need|want|take|have|grab|looking for)s?(?: me| us)?\\s+(' + NUMW + '\\s.+)$',
      'i',
    ).exec(s) || ['', ''])[1];
  // words no title is made of: the phrase is talk, not a thing
  const TALK =
    /\b(?:i|im|you|we|they|he|she|it|them|that|this|those|these|him|her|us|me|something|anything|stuff|things?|know|think|going|gonna|wanna|figure|check|help|see|look|sit|go|come|talk|money|bag|receipt|card|water|coffee|time|minute|second|day|week|here|there|home|work|price|phone|number|name|color|kind|lot|bit|more|less|much|many|other|one|ones|rest|everything|what|how|where|who|when|out|up|down|back|over|ready|done|sure|okay|yeah)\b/i;

  // After a plain ask ("do you have ready player one") only a pronoun, or nothing but talk words, rules a phrase out
  const PRONOUN =
    /\b(?:i|im|you|we|they|he|she|it|them|that|this|those|these|him|her|us|me|something|anything|stuff|things?)\b/i;
  const talky = (t, strong) =>
    strong
      ? PRONOUN.test(plain(t)) ||
        plain(t)
          .split(' ')
          .every(w => TALK.test(w) || SMALL.test(w))
      : TALK.test(plain(t));

  // volume numbers near a title: "volumes 1 to 5", "1-8", "part 1", "Book 7", "the first 5", "3rd and 4th books"
  const ORD = {
    first: 1,
    second: 2,
    third: 3,
    fourth: 4,
    fifth: 5,
    sixth: 6,
    seventh: 7,
    eighth: 8,
    ninth: 9,
    tenth: 10,
  };
  function volumes(s) {
    let m,
      out = [];
    const add = (a, b) => {
      for (let v = a; v <= (b || a) && out.length < 60; v++) if (v && !out.includes(v)) out.push(v);
    };
    const RANGE = new RegExp(
      '\\b(?:vol(?:ume)?s?|books?|parts?|numbers?|issues?|#)?\\s*(' +
        NUMW +
        ')\\s*(?:-|–|to|through|thru)\\s*(' +
        NUMW +
        ')\\b(?!\\s*(?:%|percent|dollars|weeks?|days?|business|years?|months?|hours?|minutes?|bucks|books?\\b))',
      'gi',
    );
    let t = ' ' + s + ' ';
    if ((m = new RegExp('\\bthe first (?!one\\b)(' + NUMW + ')\\b(?!\\s*(?:time|day|week|thing))', 'i').exec(t)))
      add(1, num(m[1]));
    while ((m = RANGE.exec(t))) if (num(m[2]) > num(m[1])) add(num(m[1]), num(m[2]));
    t = t.replace(RANGE, ' ');
    const MANY = new RegExp(
      '\\b(?:vol(?:ume)?s?|books|parts|numbers|issues|#)\\s*(' +
        NUMW +
        '(?:\\s*,\\s*(?:and\\s+)?' +
        NUMW +
        ')+(?:\\s*,?\\s*(?:and|&)\\s*' +
        NUMW +
        ')?)\\b',
      'gi',
    );
    while ((m = MANY.exec(t))) m[1].split(/\W+/).forEach(x => add(num(x)));
    const ONE = new RegExp(
      '\\b(?:vol(?:ume)?s?|books?|parts?|issue|number|#)\\s*(\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)(?:\\s*(?:and|or|,|&)\\s*(' +
        NUMW +
        '))?\\b',
      'gi',
    );
    while ((m = ONE.exec(t))) {
      add(num(m[1]));
      if (m[2]) add(num(m[2]));
    }
    const TH =
      /\b(\d{1,2})(?:st|nd|rd|th)(?:\s*(?:and|,|&)\s*(\d{1,2})(?:st|nd|rd|th))?\s+(?:book|volume|part|one|novel)/gi;
    while ((m = TH.exec(t))) {
      add(+m[1]);
      if (m[2]) add(+m[2]);
    }
    const W =
      /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)(?:\s+and\s+(second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth))?\s+(?:books?|volumes?|parts?)\b/gi;
    while ((m = W.exec(t))) {
      add(ORD[m[1].toLowerCase()]);
      if (m[2]) add(ORD[m[2].toLowerCase()]);
    }
    // "book 7 and the 4 before it"
    if ((m = new RegExp('\\b(?:the )?(?:other )?(' + NUMW + ') before (?:it|that)', 'i').exec(t)) && out.length)
      add(Math.max(1, Math.min(...out) - num(m[1])), Math.min(...out) - 1);
    if (
      (m = new RegExp('\\b(?:the )?(?:other )?(' + NUMW + ') after (?:it|that)', 'i').exec(t)) &&
      out.length &&
      !/\bnot\b/i.test(t)
    )
      add(Math.max(...out) + 1, Math.max(...out) + num(m[1]));
    return out.sort((a, b) => a - b);
  }
  const same = (a, b) => {
    const x = plain(a),
      y = plain(b);
    if (!x || !y) return false;
    if (x === y) return true;
    // one is the other with words left out ("Circle of Quartet" / "Circle of Magic Quartet")
    const f = Math.max(FO.fit({ title: a }, b), FO.fit({ title: b }, a));
    return f >= 0.85;
  };

  // ---------- people ----------
  const CAPD = "[A-Z](?:['’][A-Z])?[a-z'’]+(?:[A-Z][a-z]+)?"; // McKay, O'Brien
  const NAMEY = '(' + CAPD + '(?:\\s' + CAPD + ')?)';
  // "false gods too", "and false gods": small letters, right after something they ordered
  const TOO = /^(?:oh )?(?:and |also |plus )+((?:the |a )?[a-z][\w' ]{3,40}?)(?: too| as well| also| please)+[.!]?$/;
  const badName = n => !n || NOT_TITLE.test(plain(n.split(' ')[0])) || /^(?:Sure|Free|Real|Fun|Sale|Shelf)$/.test(n);
  function person(ss) {
    const hits = [];
    const RX = [
      // "I'm Joel, 555-010-9911"
      [new RegExp("\\b(?:I'?m|[Tt]his is|[Ii]t'?s) " + NAMEY + '[,.]? *\\(?\\d{3}\\b'), 4.6],
      // about somebody who isn't here: "Marge called", "Marge's order"
      [
        new RegExp('\\b' + NAMEY + ' (?:called|emailed|texted|stopped (?:in|by)|came (?:by|back)|ordered|paid)\\b'),
        4.3,
      ],
      [new RegExp('\\b(' + NAMEY.slice(1, -1).replace(/'’\]/g, ']') + ")['’]s (?:order|books?|stuff)\\b"), 4.3],
      [
        new RegExp(
          "\\b(?:[Mm]y name is|[Nn]ame(?:'s| is)?|[Uu]nder(?: the name)?|[Ll]ast name(?: is)?|[Pp]ut (?:it|that|them) under)\\s+" +
            NAMEY,
        ),
        5,
      ],
      [new RegExp('\\b(?:order(?:ed)?|bring|get|hold|set|put|need)\\b[^.?!]{0,80}\\bfor ' + NAMEY + '\\s*[,.?!]?$'), 4],
      [new RegExp("^(?:[Aa]nd )?(?:[Tt]his is|[Ii]t(?:'?s| is)|[Tt]hat(?:'?s| is))?\\s*[Ff]or " + NAMEY + '\\b'), 4],
      [new RegExp('^' + NAMEY + ' (?:wants|needs|is looking for|would like|asked for|wanted)\\b'), 4],
    ];
    ss.forEach((s, i) => {
      const one = plain(
          (/^(?:(?:[Ii]t'?s|[Tt]his is|[Ii]'?m|[Mm]y name'?s|[Oo]h|[Uu]m|[Yy]eah|[Ss]ure)[, ]+)*([A-Z][a-z]+)\b/.exec(
            s,
          ) || ['', ''])[1],
        ),
        asked = /\bnames?\b.*\??$|\bwho(?:'s| is) (?:it|this) for\b/i.test(ss[i - 1] || ''),
        full = new RegExp(
          "^(?:(?:[Ii]t'?s|[Tt]his is|[Ii]'?m|[Oo]h|[Uu]m|[Yy]eah|[Ss]ure|[Mm]e|[Ff]or)[, ]+)*" +
            NAMEY +
            '(?=\\s*(?:[.,!]|$|and\\b|from\\b|\\d))',
        ).exec(s);
      // "It's Alex.", "Sam, 555-402-7788", or the answer to "what name?"
      const word = plain(s);
      if (/^names?$|\bname\??$/i.test((ss[i - 1] || '').trim()) && /^[a-z]{3,}(?: [a-z]{3,})?$/.test(s) && !badName(s))
        hits.push({ n: s.replace(/\b[a-z]/g, c => c.toUpperCase()), w: 5 });
      else if (
        /^[A-Z][a-z]{2,}[.!]?$/.test(s) &&
        !notTitle(word) &&
        /\d{3}\W+\d{4}|@/.test(ss.slice(Math.max(0, i - 1), i + 2).join(' '))
      )
        hits.push({ n: s.replace(/\W+$/, ''), w: 4.1 });
      else if (/^(?:it'?s|this is) [A-Z][a-z]+(?: from\b|,).*(?:@|\d{3}\W+\d{4})/i.test(s) && full && !badName(full[1]))
        hits.push({ n: full[1], w: 4.2 });
      else if (FIRST.test(word) && /\d{3}\W+\d{4}|@/.test(ss.slice(Math.max(0, i - 2), i + 3).join(' ')))
        hits.push({ n: s.replace(/\W+$/, ''), w: 4.2 });
      // "It's Nadine. You have my number."
      if (
        full &&
        !badName(full[1]) &&
        (i === ss.length - 1 ||
          /\b(?:my|the|your|our) (?:number|phone|cell|email)\b/i.test(ss.slice(i, i + 3).join(' '))) &&
        /^(?:[Ii]t'?s|[Tt]his is|[Ii]'?m) \S+(?: \S+)?[.!]$/.test(s)
      )
        hits.push({ n: full[1], w: 4.2 });
      if (
        full &&
        !badName(full[1]) &&
        (asked ||
          (FIRST.test(one) &&
            (/^\S+(?: \S+)?,? *\(?\d{3}/.test(s) ||
              (/^(?:it'?s|this is|i'?m)\b/i.test(s) &&
                s.split(/\s+/).length < 8 &&
                /\bnumber\b|\d{3}\W+\d{4}|@/i.test(ss.slice(Math.max(0, i - 2), i + 3).join(' '))))))
      )
        hits.push({ n: full[1], w: 4.5 + i / 1e4 });
      RX.forEach(([r, w]) => {
        const m = r.exec(s);
        if (m && !badName(m[1])) hits.push({ n: m[1].replace(/\s+(?:And|The|For|He|She|I)$/, ''), w: w + i / 1e4 });
      });
    });
    hits.sort((a, b) => b.w - a.w);
    return hits.length ? hits[0].n : '';
  }
  // A number read out in pieces, with the other person saying "yep" between: "715. Yep. 555. Yep. 0134."
  function phoneIn(text) {
    const t = String(text || '').replace(
      /\b(?:yep|yes|yeah|okay|ok|uh-?huh|mm-?hmm|right|got it|and|area code)\b[.,]?/gi,
      ' ',
    );
    const m = /(?:^|[^\d$.])(?:\+?1[\s.-]+)?\(?(\d{3})\)?[\s.,-]{0,6}(\d{3})[\s.,-]{0,6}(\d{4})(?!\d)/.exec(
      t.replace(/\s+/g, ' '),
    );
    return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
  }

  // ---------- when, used, pickup, money ----------
  function when(ss, today) {
    // a date only counts next to a word about getting it, so "I walked to work today" is not a deadline
    const near =
      /\b(?:need|want|get|have|order|here|in|arrive|pick|come|by|before|for christmas|birthday|when does|ready|gift|present|due)\b/i;
    let out = { needBy: '', needWords: '', norush: false };
    const DAYS =
        'first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth'.split(
          '|',
        ),
      FEAST = [
        [/valentine/i, '02-14'],
        [/new year/i, '01-01'],
        [/st\.? patrick|saint patrick/i, '03-17'],
        [/fourth of july|july 4/i, '07-04'],
        [/halloween/i, '10-31'],
      ];
    const MON = 'january|february|march|april|may|june|july|august|september|october|november|december';
    // "before my trip on January 20th", "we meet February 3rd so I need them before that"
    const plainDate = x => {
      const d = new RegExp('\\b(?:' + MON + ') \\d{1,2}(?:st|nd|rd|th)?\\b', 'i').exec(x);
      return d && /\b(?:before|by) (?:that|then|my|our|the|her|his|their)\b/i.test(x) ? 'need it by ' + d[0] : x;
    };
    ss.forEach((said, i) => {
      // "by the second week of February" is the end of that week
      const line = said
        .replace(
          new RegExp('\\b(?:the )?(first|second|third|fourth|last) week (?:of|in) (' + MON + ')\\b', 'i'),
          (m, k, mon) => mon + ' ' + { first: 7, second: 14, third: 21, fourth: 28, last: 28 }[k.toLowerCase()],
        )
        .replace(
          new RegExp('\\b(' + MON + ') (' + DAYS.join('|') + ')\\b', 'i'),
          (m, mon, k) => mon + ' ' + (DAYS.indexOf(k.toLowerCase()) + 1),
        )
        // "the sixteenth of January"
        .replace(
          new RegExp('\\b(?:the )?(' + DAYS.join('|') + ') of (' + MON + ')\\b', 'i'),
          (m, k, mon) => mon + ' ' + (DAYS.indexOf(k.toLowerCase()) + 1),
        );
      // when it gets here is not when they need it
      if (out.needBy && /\b(?:here|in|arrives?|ready|come) by\b/i.test(line) && !/\bneed|want\b/i.test(line)) return;
      // "When do you need it?" "Saturday." and "her birthday is the 15th" say it without "by"
      const asked = [1, 2].some(k =>
          /\bwhen(?:'s| (?:do|would|did|does|are|is))\b.*\b(?:need|want|birthday|like|by)\b/i.test(ss[i - k] || ''),
        ),
        heard = line.replace(
          /\bthe (first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|thirtieth)\b(?! (?:one|book|volume|part))/i,
          (m, w) => 'the ' + (DAYS.indexOf(w.toLowerCase()) + 1 || 30) + 'th',
        ),
        s = plainDate(
          (asked && !/\b(?:by|before)\b/i.test(line) && line.split(/\s+/).length < 9
            ? 'need it by ' + heard.replace(/^(?:oh|um|uh|well|probably|maybe|on|like)[, ]+/i, '')
            : heard
          ).replace(
            /\b(birthday|turns \w+|turning \w+)(?:'s| is|,)?(?: coming up)?,?(?: on)? (?=(?:the \d|\d|mon|tues|wednes|thurs|fri|satur|sun|this|next|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d))/i,
            '$1, need it by ',
          ),
        );
      if (
        /\b(?:no rush|no hurry|whenever (?:it|they|you)|doesn'?t matter when|take your time|not in a (?:rush|hurry)|i can wait)\b/i.test(
          s,
        )
      )
        out = { needBy: '', needWords: 'no rush', norush: true };
      if (
        !/\b(?:by|before|for christmas|needs? (?:it|them|that|those) (?:by|for|before)|in time for|for (?:valentine|halloween|new year)|birthday|(?:need|want|get|have) (?:it|them|that|those) (?:tomorrow|today|this week|next week)|right away|as soon as|asap)\b/i.test(
          s,
        ) ||
        !near.test(s)
      )
        return;
      if (/\b(?:right away|asap|as soon as (?:possible|you can))\b/i.test(s) && !out.needWords)
        out = { needBy: '', needWords: 'as soon as it can', norush: false, soon: true };
      const w = WB.parseSpoken(s.replace(/\bin time for\b/i, 'by'), today);
      if (w.needBy) out = { needBy: w.needBy, needWords: w.needWords, norush: false };
      else {
        // "before February", "by March": the first of it, or the day before
        const m = new RegExp(
          '\\b(by|before) (?:the (?:start|beginning|first) of )?(' + MON + ')\\b(?! \\d| the)',
          'i',
        ).exec(s);
        // "the 10th": the next one coming
        const nth = /\b(?:by|before)\b[^.?!]{0,12}?\b(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/i.exec(s);
        const feast = /\b(?:by|before|in time for|for)\b/i.test(s) && FEAST.find(f => f[0].test(s));
        if (feast) {
          const d = today.slice(0, 5) + feast[1];
          out = {
            needBy: d >= today ? d : +today.slice(0, 4) + 1 + '-' + feast[1],
            needWords: s.slice(0, 40),
            norush: false,
          };
        } else if (nth && +nth[1] > 0 && +nth[1] < 32) {
          const d = new Date(today + 'T12:00:00Z');
          for (let k = 0; k < 62 && (d.getUTCDate() !== +nth[1] || !k); k++) d.setUTCDate(d.getUTCDate() + 1);
          out = { needBy: d.toISOString().slice(0, 10), needWords: nth[0], norush: false };
        } else if (m) {
          const k = MON.split('|').indexOf(m[2].toLowerCase()),
            y = +today.slice(0, 4) + (k + 1 <= +today.slice(5, 7) ? 1 : 0),
            d = new Date(Date.UTC(y, k, /before/i.test(m[1]) ? 0 : 1));
          out = { needBy: d.toISOString().slice(0, 10), needWords: m[0], norush: false };
        }
      }
    });
    return out;
  }
  // They are fine with used / want new. The question alone ("new or used?") is not an answer.
  function usedAnswer(ss) {
    let out = null;
    ss.forEach((s, i) => {
      const talk = ss.slice(Math.max(0, i - 2), i + 1).join(' '),
        yes = /^(?:yes|yeah|yep|sure|please)\b/i;
      if (/\b(?:a )?used (?:one|cop(?:y|ies)|ones)\b[^?]{0,20}\b(?:ok|okay|fine|good|works)\b/i.test(s)) out = true;
      if (
        /\bused\b.*(?:ok|okay|fine)\??$/i.test(ss[i - 1] || '') &&
        /^(?:nah|no|nope|i want new|i'?d rather)\b/i.test(s)
      )
        out = false;
      if (
        /\b(?:either(?: one| way)?(?:'s| is| would be)? (?:totally |perfectly )?(?:fine|ok|okay|good|works)|doesn'?t matter|don'?t care)\b/i.test(
          s,
        ) &&
        /\bused\b/i.test(talk)
      )
        out = true;
      if (/^new (?:is|would be) (?:fine|good|best|better)\b/i.test(s)) out = false;
      if (
        /^(?:yes|yeah|yep|no|sure)?[, ]*(?:please|let'?s do|just)?[, ]*(?:brand )?new(?: ones?| copies)?(?:,? please\b.*)?[.!]?$/i.test(
          s,
        )
      )
        out = false;
      if (
        /\?$/.test(s) &&
        /\bnew\b/i.test(s) &&
        !/\bused\b/i.test(s) &&
        yes.test(ss[i + 1] || '') &&
        /\b(?:cop|only|one)/i.test(s)
      )
        out = false;
      if (/\?$/.test(s) && !/\bused[,.]/i.test(s)) {
        const next = ss[i + 1] || '';
        if (
          /\bused\b/i.test(s) &&
          !/\bnew\b/i.test(s) &&
          /^(?:yes|yeah|yep|sure|that'?s (?:fine|okay|ok)|fine|okay)\b/i.test(next)
        )
          out = true;
        return;
      }
      if (
        /\b(?:used (?:is |are |would be |copies are |copy is |ones are )?(?:totally |perfectly |just )?(?:fine|ok|okay|good|great|works|alright)|(?:don'?t|doesn'?t) (?:mind|have to be new|need to be new|care if (?:it'?s|they'?re) used)|(?:doesn'?t|don'?t) (?:have|need) to be new|(?:do|get|grab|order) [\w ,']{0,30}\bused\b)/i.test(
          s,
        ) ||
        /(?:^|[?] )used[,.]?(?: okay| please| is fine)?[.!]?$/i.test(s) ||
        /^used\b[,.]/i.test(s)
      )
        out = true;
      if (
        /\b(?:(?:wants?|needs?|has to be|have to be|must be|only|prefer(?:ably)?) (?:it |them )?(?:brand )?new\b|(?:not|no) used\b|new only|brand new)/i.test(
          s,
        )
      )
        out = false;
      if (/^new[.!]?$/i.test(s)) out = false;
    });
    return out;
  }
  function how(text) {
    if (
      /\b(?:(?:mail|ship) (?:it|them|those|that|the \w+)(?! (?:here|to (?:the|our|your) (?:store|shop)))|(?:mailed|shipped|delivered) to (?:my|her|his|their|the) (?:house|home|address|place)|can you (?:mail|ship) )/i.test(
        text,
      )
    )
      return 'mail';
    if (/\b(?:pick (?:it|them|those) up|(?:i'?ll|we'?ll) (?:come|stop|swing) (?:in|by|back))\b/i.test(text))
      return 'pickup';
    return '';
  }
  // "forty dollars", "twelve ninety-nine", "twenty down" in figures
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 },
    TEENS = { thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const figures = s => {
    const T = Object.keys(TENS).join('|'),
      ONES = 'one|two|three|four|five|six|seven|eight|nine';
    return s
      .replace(
        new RegExp('\\b(' + T + ')(?:[- ](' + ONES + '))?\\b', 'gi'),
        (m, a, b) => TENS[a.toLowerCase()] + (b ? NUM[b.toLowerCase()] : 0),
      )
      .replace(new RegExp('\\b(' + Object.keys(TEENS).join('|') + ')\\b', 'gi'), m => TEENS[m.toLowerCase()])
      .replace(
        /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?=dollars|bucks)/gi,
        m => NUM[m.trim().toLowerCase()] + ' ',
      )
      .replace(/\b(five|six|seven|eight|nine|ten|eleven|twelve) (?=\d\d\b)/gi, m => NUM[m.trim().toLowerCase()] + ' ')
      .replace(/\b(\d{1,2}) (\d[05]|\d9)\b(?! ?(?:dollars|bucks|pages|copies|\d))/g, '$$$1.$2');
  };
  // seen: the sentences where something they asked for was named. A price long after that is about something else.
  function money(ss, seen) {
    const out = { price: 0, paid: '', dep: 0 };
    ss.forEach((said, i) => {
      const s = /\d{3}/.test(said) ? said : figures(said);
      const p =
          /\$\s?(\d{1,4}(?:\.\d\d)?)/.exec(s) ||
          /\b(\d{1,4}(?:\.\d\d)?) (?:dollars|bucks)\b/i.exec(s) ||
          /\b(?:set|book|copy|one|it|that|they|total)(?:'s| is|'re| are)\s+(\d{2,3}(?:\.\d\d)?)[.?!]?$/i.exec(s),
        plainPrice = p && !/^\$|dollars|bucks/i.test(p[0]);
      // a price about the order, not the register, a jar or another store
      if (
        p &&
        (!seen.length || seen.some(j => Math.abs(i - j) <= 20)) &&
        (plainPrice ||
          /\b(?:it'?s|it is|that'?s|that is|comes to|about|around|bucks|be|cost|costs|for|price|each|total|charge)\b/i.test(
            s,
          )) &&
        !/\b(?:jar|donat|target|amazon|barnes|budget|on there|left|spent|change|charge|bedroom|night|sell|making|paid off|store|months?|worth|my cost|costs? (?:me|us))\b/i.test(
          s,
        )
      )
        out.price = +p[1];
      if (
        /\b(?:prepay|pre-?pay|pay (?:for (?:it|them|that|those|everything|both|all of it) |it )?(?:now|today|ahead|up front|upfront)|(?:already|all) paid|paid in full|paid for it)\b/i.test(
          s,
        ) &&
        !/\b(?:not paid|didn'?t pay|haven'?t paid|don'?t (?:have|need) to pay)\b/i.test(s)
      ) {
        const reply = ss.slice(i, i + 3).join(' ');
        if (
          !/\?$/.test(s) ||
          /\b(?:yes|yeah|yep|sure|perfect|that'?s what|absolutely|of course|you can|alright)\b/i.test(reply)
        )
          out.paid = 'full';
      }
      const d =
        /\b(?:deposit of|put|leave|left|gave|give you|take)\s+\$?(\d{1,4}(?:\.\d\d)?)\b[^.]{0,20}\b(?:down|deposit)\b|\$(\d{1,4}(?:\.\d\d)?) (?:deposit|down)\b/i.exec(
          s,
        );
      if (d) {
        out.paid = 'part';
        out.dep = +(d[1] || d[2]);
      }
      const lay =
        /\bdeposit\b/i.test(ss.slice(Math.max(0, i - 2), i).join(' ')) &&
        /\$?(\d{1,4}(?:\.\d\d)?)(?: dollars| bucks)?\b/.exec(s);
      if (lay && !d && !out.paid && !/\d{3}/.test(s)) {
        out.paid = 'part';
        out.dep = +lay[1];
      }
      if (/\bpay (?:when|at) (?:it|they|i|we|pick)|pay (?:for it )?later\b/i.test(s)) out.paid = 'later';
    });
    return out;
  }
  const YES =
    /\b(?:(?:yes|yeah|yep|sure|okay|ok|perfect)[,.]? (?:please )?(?:go ahead|order (?:it|them|that|those)|let'?s do (?:it|that)|do it|get (?:it|them))|go ahead (?:and|with)|(?:please )?order (?:it|them|that|those)(?: all)?(?: in)?(?: for (?:me|us|him|her))?|let'?s (?:order|do (?:it|that|those)|get (?:it|them|that|those)(?: ordered)?)|order me one|go for it|i'?ll take (?:it|them|that|those|both|all)|(?:can|could|would) i (?:pre-?)?pay|we'?ll take (?:it|them)|sounds good,? order|i (?:want|would like) to order (?:it|them|that|those))\b/i;
  function whyFor(text) {
    const m =
      /\b(?:for|it'?s for|gift for|present for) (?:my|our|her|his|their) ((?:grand)?(?:son|daughter|kid|kids|child|children|mom|mother|dad|father|wife|husband|sister|brother|niece|nephew|boyfriend|girlfriend|friend|teacher|class|boss|parents?|ma|pa|mother|father|family))(?:'s)?( birthday)?/i.exec(
        text,
      );
    const w =
      /\b(?:my|our) ((?:grand)?(?:son|daughter|kids?)|mom|dad|wife|husband|sister|brother|niece|nephew|friend) (?:wants|needs|loves|(?:is|he'?s|she'?s) (?:really )?into|asked for|a few things|something)\b|\b(?:my|our) (husband|wife|mom|dad|son|daughter|sister|brother|niece|nephew|friend|grandson|granddaughter)'?s birthday\b/i.exec(
        text,
      );
    const bits = [];
    text = text.replace(/[^.?!\n]*\?/g, ' ').replace(/[^.!\n]*\bfor christmas[.?!]?\s+(?:no|nope)\b/gi, ' ');
    if (!m && w) bits.push('for their ' + (w[1] || w[2]).toLowerCase() + (w[2] ? ' birthday' : ''));
    if (m) bits.push('for their ' + m[1].toLowerCase() + (m[2] || ''));
    else if (/\bbirthday (?:gift|present)|\bfor (?:a|his|her|their) birthday\b/i.test(text)) bits.push('birthday gift');
    if (/\bfor christmas\b|christmas (?:gift|present)/i.test(text)) bits.push('Christmas');
    if (/\b(?:book club|for (?:my|the|our) class(?:room)?|for school)\b/i.test(text))
      bits.push(/book club/i.test(text) ? 'book club' : 'school');
    return bits.join(', ');
  }
  // They can't name it but describe it: "the cover is white with a blue spine", "it's about a horse that..."
  function described(ss) {
    const start = ss.findIndex(s =>
      /\b(?:description|don'?t (?:know|remember) (?:the|what it'?s) (?:name|title|called)|can'?t (?:think of|remember) the (?:name|title)|what was it called|the cover (?:is|was|has)|the one (?:about|with) (?:a|the))\b/i.test(
        s,
      ),
    );
    if (start < 0) return '';
    return ss
      .slice(start, start + 9)
      .filter(s => /\b(?:cover|spine|about|story|author|colou?r|character|picks? up|kind of book|written)\b/i.test(s))
      .slice(0, 4)
      .join(' ')
      .slice(0, 220);
  }

  // ---------- the reader ----------
  // Asking someone to name it: what they answer is the thing itself.
  const NAME_IT =
    /\b(?:(?:what'?s|what is|say|repeat|give me) the (?:name|title)|what (?:book|series|title|game|one)\b[^.]*\?|which (?:one|book|series|title)|name of (?:it|the)|that(?:'s| is) for$|one more time)/i;
  // Opens a list: "we need the following books ordered in", "a couple of other things by you"
  const LIST_OPEN =
    /\b(?:the following|(?:need|want|looking for|get|order) (?:a couple|a few|two|three|four|five|some) (?:of )?things|these (?:books|titles|ones)|(?:couple|few) (?:of )?(?:books|titles|things)|(?:have|got|made|brought) (?:a|my|this|the) list|here'?s (?:my|the|his|her) list|(?:book|christmas) list)\b/i;
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The ask points straight at it: "we need Orb", "can you order the Farmer", "look those up for Siege of Terra"
  const GOVERN =
    "\\b(?:look(?:ing)? (?:\\w+ ){0,3}for|look (?:\\w+ ){0,3}up(?: for)?|do you (?:guys )?(?:have|carry|sell|stock)|order(?:ed|ing)?|get|grab|bring|find|add|need(?:s|ed)?|wants?|take|interested in|called|named|titled|picked|chose|cop(?:y|ies) of|down for|asking (?:for|about)|asked (?:for|about)|that is for|that's for|hold|reserve)(?:\\s+(?!not\\b|and\\b|but\\b|if\\b|to\\b)[\\w']+){0,3}?\\s+(?:the |a |some |any )?";
  const governed = (s, t) =>
    new RegExp(GOVERN + esc(plain(String(t).split(',')[0])) + '\\b', 'i').test(
      s
        .split(/[,;:]/)
        .map(plain)
        .join(' | ')
        .replace(/\bthats for\b/g, "that's for"),
    );

  // "I'll get at least 3 copies for our shelf": for the shelf, not for the customer
  const SHELF =
    /\b(?:(?:in|for|on) (?:the |our )?(?:store|shop|shelf|shelves|stock)|for (?:us|ourselves)|(?:other|more) people (?:would|will|might|want))\b/i;
  const READ =
    /\b(?:(?:i|he|she|they|we|my \w+)(?:'ve|'m|'s|'re| have| has| am| is| are)?(?: \w+){0,2} (?:read|reading|finished|on|halfway through|in the middle of)|(?:i|he|she|they) read|(?:tore|flew|raced|blew) through)\b/i;
  function shelfCopies(ss) {
    let out = null;
    ss.forEach((s, i) => {
      if (!SHELF.test(s) || !/\b(?:bring|get|order|add|want|put|keep|grab|cop(?:y|ies)|more)\b/i.test(s)) return;
      const m = new RegExp(
        '\\b(at least |a minimum of )?(' +
          NUMW +
          '|a couple)(?: (?:more|extra|other))?(?: of (?:them|those|these))?(?: cop(?:y|ies))?(?=\\s*(?:,|[.?!]|$|in\\b|for\\b|on\\b|because\\b|cause\\b|to\\b))',
        'i',
      ).exec(s.replace(/\b(?:one|ones) (?:of|that)\b/gi, ' '));
      if (m && num(m[2].replace(/^a /i, ''))) out = { qty: num(m[2].replace(/^a /i, '')), least: !!m[1], at: i };
    });
    return out;
  }
  // "We should have it by early January": the day we told them, as the last day it can still be true
  function promised(ss, today) {
    const MON = 'january|february|march|april|may|june|july|august|september|october|november|december',
      WILL =
        /\b(?:(?:we|i|they|it|those|these|that)(?:'ll| will| should|'d| can| could)(?: \w+){0,2} (?:have|be|get|come|arrive)\b.*\b(?:in|here|ready|arrive)|(?:will|should|can) (?:be|come|arrive)(?: \w+){0,2} (?:in|here|ready)|bring (?:it|them|that|those|these|one)(?: \w+){0,2} in)\b/i,
      iso = d => d.toISOString().slice(0, 10),
      now = new Date(today + 'T12:00:00Z');
    let out = { by: '', words: '' };
    ss.forEach((s, i) => {
      if (/\?$/.test(s) || !WILL.test(s)) return;
      const m = new RegExp('\\b(early|mid|middle of|late|the end of|end of)[- ]?(' + MON + ')\\b', 'i').exec(s),
        w = new RegExp(
          '\\b(?:in |the |next |about |within |a )*(few|couple(?: of)?|' +
            NUMW +
            ')(?:(?: to | or |-)(' +
            NUMW +
            '))? (day|week)s?\\b',
          'i',
        ).exec(s),
        d = new Date(now);
      if (m) {
        const mo = MON.split('|').indexOf(m[2].toLowerCase()),
          y = now.getUTCFullYear() + (mo < now.getUTCMonth() ? 1 : 0),
          k = m[1].toLowerCase();
        out = {
          by: iso(
            new Date(Date.UTC(y, /late|end/.test(k) ? mo + 1 : mo, /early/.test(k) ? 10 : /mid/.test(k) ? 20 : 0, 12)),
          ),
          words: m[0],
          at: i,
        };
      } else if (w) {
        const n = /few/i.test(w[1]) ? 3 : /couple/i.test(w[1]) ? 2 : num(w[2] || w[1]);
        if (!n) return;
        d.setUTCDate(d.getUTCDate() + n * (/week/i.test(w[3]) ? 7 : 1));
        out = { by: iso(d), words: w[0].trim(), at: i };
      }
    });
    return out;
  }
  // A change to an order we already have. It needs both halves: words that point at an order that exists, and words that
  // ask for a different thing. "Do you have the other one?" from someone browsing is neither.
  const COLORS = 'red|orange|yellow|green|blue|purple|pink|black|white|gr[ae]y|brown|gold';
  function changing(ss, name) {
    const HAVE =
        /\b(?:(?:we|i|you|he|she|they)(?:'ve| have| had)? (?:already )?ordered|(?:his|her|their|that|the|my|[a-z]+['’]s) order\b(?! (?:of|for)\b)|for (?:those|the) ([\w' ]{3,30}?) books?\b(?! ?club)|wrong (?:one|ones|book|books|copy|copies)|overall (?:amount|price|total)|already paid)/i,
      DIFF =
        /\b(?:the other ([\w']+ )?(?:one|ones|book|version)|(?:one|ones|book) by (?:the other|a different)|instead of|swap|switch|exchange|trade (?:it|them|that|those) (?:out|for)|different (?:one|book|author|edition)|wrong (?:one|ones|book|books|copy|copies)|change (?:the|his|her|their|that|my) order)\b/i,
      near = i => ss.slice(Math.max(0, i - 4), i + 5).join(' ');
    const i = ss.findIndex((s, k) => DIFF.test(s) && HAVE.test(near(k)));
    if (i < 0) return null;
    const about = near(i),
      not = new Set(plain(name).split(' ')),
      other = DIFF.exec(ss[i]),
      word =
        (HAVE.exec(about) || [])[1] ||
        (/\bcop(?:y|ies) of ([\w'’ ]{3,40}?) (?:that )?(?:we|i|you|she|he|they)(?:'ve| have)? ordered\b/i.exec(about) ||
          [])[1] ||
        (/\b(?:hard ?cover|paper ?back|cop(?:y|ies)) of ((?:the |The )?[A-Z][\w'’]+(?: [A-Z][\w'’]+)*)/.exec(about) ||
          [])[1] ||
        (/\bwrong ((?:the |The )?[A-Z][\w'’]+(?: [A-Z][\w'’]+)*)/.exec(about) || [])[1] ||
        // "that puzzle book we ordered her", "instead of the three Riverbend hardcovers"
        (/\b(?:that|those|the|his|her|their) ([\w' ]{3,30}?) (?:books?|ones?) (?:that )?(?:we|i|you|she|he|they)(?:'ve| have)? ordered\b/i.exec(
          about,
        ) || [])[1] ||
        (new RegExp(
          '\\binstead of (?:the |those |that |his |her |their )?(?:' +
            NUMW +
            " )?((?!it\\b|them\\b|that\\b|this\\b)[\\w' ]{3,40}?)(?: (?:books?|hard ?covers?|paper ?backs?|copies|ones?))?(?= (?:he|she|they|we|i)\\b|[.,?!]|$)",
          'i',
        ).exec(about) || [])[1] ||
        (other[1] && !/^(?:good|new|used|big|small|last|first)\b/i.test(other[1]) ? other[1] : '') ||
        '',
      cover = new RegExp('\\b(' + COLORS + ')\\b(?=[^.?!]{0,30}\\b(?:cover|one|spine|jacket|book)\\b)', 'i').exec(
        about,
      ),
      by = /\bby ([A-Z][\w.'’-]+(?: [A-Z][\w.'’-]+){1,2})/.exec(about);
    return {
      about: word
        .trim()
        .split(/\s+/)
        .filter(w => w && !not.has(plain(w)))
        .join(' '),
      otherAuthor: /\bby (?:the other|a different|another)\b|different author/i.test(about),
      author: by ? by[1] : '',
      color: cover ? cover[1].toLowerCase().replace('grey', 'gray') : '',
      keepOld:
        /\b(?:take (?:the|a) loss|eat the cost|keep (?:them|those|the (?:other|old) ones?) (?:for|on|in)|(?:sell|shelve) (?:them|those))\b/i.test(
          about,
        ),
      reprice: /\b(?:new price|new total|add on|take away|difference|refund|owe)\b/i.test(about),
    };
  }

  function listen(text, opts) {
    const o = opts || {},
      today = o.today || new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10),
      books = o.kind !== 'any',
      pack = PACKS[o.kind] || PACKS.book,
      ss = sentences(text),
      who = {
        name: person(ss),
        phone: phoneIn(text),
        email: (/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/.exec(text) || [''])[0],
      },
      found = [],
      used = new Set(),
      nameWords = plain(who.name).split(' ').filter(Boolean),
      // A phone's dictation writes capitals, so a title in small letters is just talk. The browser's own listening doesn't.
      cased = ss.filter(s => /^["“$]?[A-Z\d]/.test(s)).length >= ss.length * 0.6 && ss.length > 0;
    let last = null,
      listTill = -1,
      eachQty = 0;

    const clean = title => {
      const t = String(title)
        .replace(/^(?:the )?(?:whole|entire|full|complete|rest of the|all of the) (?=\S+ )/i, '')
        .replace(/^(?:the )?(?:book|manga|series|game|novel)s? (?:called |named )?/i, '')
        .replace(/[\s,.;:!?-]+$/, '')
        .replace(/\s+for ((?:\S+ )?\S+)$/i, (m, n) =>
          plain(n)
            .split(' ')
            .every(w => nameWords.includes(w))
            ? ''
            : m,
        )
        .replace(/\s+(?:books?|volumes?|vol|parts?|number|series|manga)$/i, '')
        .trim();
      if (
        !plain(t) ||
        /[$%]|\ban? hour\b/i.test(t) ||
        /^(?:before|by|after|until|till|around)\b.*\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d+(?:st|nd|rd|th))/i.test(
          t,
        ) ||
        pack.loose.test(t) ||
        /^(?:(?:happy|merry) )?(?:new years?(?: eve)?|christmas|holidays|thanksgiving|easter|birthday)$/i.test(
          plain(t),
        ) ||
        SHOP.test(plain(t)) ||
        /^(?:names?|under|by)\b/i.test(plain(t))
      )
        return '';
      return plain(t)
        .split(' ')
        .every(w => notTitle(w) || SMALL.test(w) || nameWords.includes(w))
        ? ''
        : t;
    };
    const put = (title, i, cue) => {
      const t = clean(title);
      if (!t) return null;
      let it = found.find(x => x.title && same(x.title, t));
      if (!it) {
        it = {
          title: t,
          vols: [],
          qty: 0,
          author: '',
          isbn: '',
          detail: [],
          all: false,
          off: false,
          cue: 0,
          no: 0,
          n: 0,
          seen: [],
        };
        found.push(it);
      } else if (plain(t).split(' ').length > plain(it.title).split(' ').length) it.title = t;
      it.n++;
      it.seen.push(i);
      it.cue = Math.max(it.cue, cue);
      return it;
    };
    const addVols = (it, vs) => {
      vs.forEach(v => it.vols.includes(v) || it.vols.push(v));
      it.vols.sort((a, b) => a - b);
    };
    const owned = s => {
      const own = /\b(?:has|have|had|owns?|got|read|finished|up to)\b[^.?!]*[.?!]?$/i.exec(s);
      if (!own || /\b(?:do you|let'?s get|you (?:guys )?have|we have|need|want|order|get me|looking for)\b/i.test(s))
        return null;
      const v = volumes(own[0]);
      return v.length ? v : null;
    };
    const fill = (it, s) => {
      // "he has one through four" is what they own: kept apart, so it is never ordered twice (and the profile can use it)
      const own = owned(s);
      if (own) it.have = [...new Set((it.have || []).concat(own))].sort((a, b) => a - b);
      else addVols(it, volumes(s));
      (s.match(pack.detail) || []).forEach(d => it.detail.includes(d.toLowerCase()) || it.detail.push(d.toLowerCase()));
      if (WHOLE.test(s)) it.all = true;
      const q = new RegExp(
        '\\b(' + NUMW + '|a couple)\\s+(?:more\\b|cop(?:y|ies)\\b|of (?:them|those|these)\\b)',
        'i',
      ).exec(s);
      // copies for our own shelf are counted apart from the customer's
      if (q && !SHELF.test(s)) it.qty = num(q[1].replace(/^a /i, '')) || it.qty;
    };
    const near = (it, i, n) => i - it.seen[it.seen.length - 1] <= n;

    // Names said with capitals anywhere, so a later mention in small letters is still the same thing. A one-word sentence
    // ("Mate.") could be a title: it only counts when an ask points at it somewhere.
    const names = [];
    ss.forEach((s, i) => {
      const one = /^([A-Z][a-z]{3,})[.!]$/.exec(s);
      if (one && !notTitle(plain(one[1])) && !FIRST.test(plain(one[1]))) names.push({ t: one[1], one: true });
      capRuns(s, NAME_IT.test(ss[i - 1] || '')).forEach(r => {
        const nw = plain(r.t).split(' ');
        if ((nw.length === 2 && FIRST.test(nw[0]) && r.real === 2) || nw.every(w => FIRST.test(w) || w === 'and'))
          return;
        if (clean(r.t) && !(r.first && r.real === 1 && plain(r.t).split(' ').length < 2))
          names.push({
            t: r.t,
            one:
              plain(r.t)
                .replace(/^(?:the|a|an) /, '')
                .split(' ').length < 2,
          });
      });
    });

    // "Haiku, the Farmer, and the Sweetest Fig" is three books when one of them was also named alone. "The Boy, the Mole,
    // the Fox, and the Horse" never is.
    const pairs = names.filter(n => / and /i.test(n.t));
    pairs.forEach(p => {
      const [a, b] = p.t.split(/ and /i).map(x => plain(clean(x)).replace(/^(?:the|a|an) /, ''));
      const by1 = names.some(
        n => n !== p && !/ and /i.test(n.t) && [a, b].includes(plain(n.t).replace(/^(?:the|a|an) /, '')),
      );
      if (by1) names.splice(names.indexOf(p), 1, ...p.t.split(/ and /i).map(t => ({ t, one: !/ /.test(t) })));
    });
    const alone = names.map(n => plain(n.t).replace(/^(?:the|a|an) /, ''));
    const runsOf = (s, answering) =>
      capRuns(s, answering).flatMap(r => {
        const parts = r.t.split(/\s*,\s*(?:and\s+)?(?=the\b|and\b)/i).map(x => x.replace(/^(?:and )?the /i, ''));
        // "Where the Red Fern Grows and Hatchet": two books, because one of them was named by itself too
        if (parts.length < 2 && / and /.test(r.t)) {
          const two = r.t.split(/ and (?=\S+(?: \S+)*$)/);
          if (two.length === 2 && two.some(x => alone.includes(plain(x).replace(/^(?:the|a|an) /, ''))))
            return two.map((t, k) => ({ t, real: 2, first: r.first && !k, at: r.at + k, end: r.end }));
        }
        return parts.length > 1 && parts.some(x => alone.includes(plain(x)))
          ? parts.map((t, k) => ({ t, real: 2, first: r.first && !k, at: r.at + k, end: r.end }))
          : [r];
      });
    ss.forEach(s =>
      runsOf(s).forEach(
        r =>
          /,/.test(s) &&
          !/,/.test(r.t) &&
          !FIRST.test(plain(r.t).split(' ')[0]) &&
          clean(r.t) &&
          names.push({ t: r.t, one: !/ /.test(r.t) }),
      ),
    );

    ss.forEach((s, i) => {
      const strong = STRONG.test(s),
        weak = WEAK.test(s),
        neg = NOT_ORDER.test(s),
        prev = ss[i - 1] || '',
        answering = NAME_IT.test(prev) || (NAME_IT.test(ss[i - 2] || '') && plain(prev).split(' ').length < 4),
        inList = i <= listTill,
        vs = volumes(s),
        mine = [];
      if (LIST_OPEN.test(s) && (strong || weak || /\blist\b/i.test(s))) listTill = i + 5;
      // an ISBN is always the thing itself
      (s.match(/\b97[89](?:[ -]?\d){10}\b/g) || []).forEach(x => {
        const isbn = LO.isbn13(x);
        if (!isbn) return;
        const it = { title: '', isbn, vols: [], qty: 0, author: '', detail: [], cue: 3, no: 0, n: 1, seen: [i] };
        found.push(it);
        mine.push(it);
      });
      // An order read out as a list: "death note all in one, after god 1 to 8, platinum end 1 to 5". No talk around it, so it
      // goes to the fast order reader, which is built for exactly that.
      const ws = plain(s.replace(/#/g, ' ')).split(' '),
        talk =
          ws.filter(w => TALK.test(w) && !/^(?:one|other|all|over|more|the)$/.test(w)).length +
          ws.filter(w => CONTRACTION.test(w)).length,
        listy =
          books &&
          !neg &&
          !owned(s) &&
          !talk &&
          ws.length < 45 &&
          !/\b(?:each|more|total|other)\b/i.test(s) &&
          (vs.length ||
            /[a-z]\s+\d{1,3}(?:\s*(?:-|to)\s*\d{1,3})?(?=\s*(?:,|and\b|[.]|$))/i.test(s) ||
            /\d+ of [a-z]/i.test(s) ||
            /\b(?:all in one|in one big|omnibus|box set)\b/i.test(s));
      if (listy) {
        FO.parse(
          s.replace(/^[^\w]+/, '').replace(/^.{0,60}?\b(?:wants?|needs?|looking for|asked for|would like)\s+/i, ''),
          today,
        ).books.forEach(b => {
          if (!b.title || !clean(b.title)) {
            const to = mine[mine.length - 1] || (last && last.vols.length && near(last, i, 1) ? last : null);
            if (to && b.vols.length) {
              addVols(to, b.vols);
              to.cue = 3;
            }
            return;
          }
          const it = put(b.title, i, b.vols.length || b.ed ? 3 : 1);
          if (!it) return;
          addVols(it, b.vols);
          it.ed = it.ed || b.ed;
          it.all = it.all || !!b.all;
          it.author = it.author || b.author || '';
          if (b.qty > 1) it.qty = b.qty;
          mine.push(it);
        });
      }
      const wrote = /, by ([A-Z][\w.'’-]+(?: [A-Z][\w.'’-]+){1,2})/.exec(s);
      if (wrote) s = s.replace(wrote[0], '');
      const byline = /^(?:it'?s |that'?s )?by ([A-Z][\w.'’-]+(?: [A-Z][\w.'’-]+){1,2})[.!?]?$/i.exec(s);
      if (byline && last && !last.author) {
        last.author = byline[1];
        used.add(i);
        return;
      }
      // "Then Hatchet." in the middle of a list
      const more =
        last &&
        last.cue >= 2 &&
        near(last, i, 3) &&
        /^(?:[Oo]h |[Aa]nd |[Aa]lso |[Pp]lus )+((?:the |a )?[A-Z][\w'’-]+(?: [A-Z][\w'’-]+)*)(?=[.!]?$| (?:if you|please|too|as well)\b)/.exec(
          s,
        );
      if (more && !neg && !FIRST.test(plain(more[1]).split(' ')[0])) mine.push(put(more[1], i, 3));
      const too = !cased && last && last.cue >= 2 && near(last, i, 3) && TOO.exec(s);
      if (too && !TALK.test(too[1])) mine.push(put(too[1], i, 3));
      const also =
        inList && /^(?:and |then |also |next |plus |and then |oh and )+((?:the |a )?[A-Z][\w'’-]+)[.!]?$/.exec(s);
      if (also && !FIRST.test(plain(also[1]))) mine.push(put(also[1], i, 3));
      if (!mine.length) {
        const q = /["“]([^"”]{2,100})["”]/.exec(s);
        if (q && !/\b(?:said|says|like,?|goes|writes|wrote|was like)\b[^"“]*["“]/i.test(s))
          mine.push(put(q[1], i, strong || weak || answering ? 3 : 1));
        let author = '';
        runsOf(s, answering).forEach(r => {
          const wn = plain(r.t)
              .split(' ')
              .filter(w => !SMALL.test(w)),
            point = governed(s, r.t);
          if (
            wn.every(w => nameWords.includes(w) || FIRST.test(w)) &&
            !vs.length &&
            !/\b(?:called|titled|cop(?:y|ies) of|do you have)\b/i.test(s)
          )
            return;
          // "Mary Stuart, The Crystal Cave": first and last name only is the author of what comes next
          if (
            r.real === 2 &&
            wn.length === 2 &&
            FIRST.test(wn[0]) &&
            !vs.length &&
            (!point || new RegExp('\\bany(?:thing)? (?:by )?' + esc(plain(r.t))).test(plain(s)))
          ) {
            if (inList || answering || i + 1 < ss.length) author = r.t;
            return;
          }
          // one capital word is a name or a place unless the ask points at it
          if (wn.length < 2 && !point && !vs.length && !answering) return;
          if (r.first && r.real < 2 && !point && !vs.length && !answering) return;
          const by = /^(.+?) by ([A-ZÀ-Þ].+)$/.exec(r.t),
            goesOn = /^(?:and|also|plus|then)\b/i.test(s) && last && near(last, i, 3) && last.cue >= 2 && vs.length,
            cue =
              answering || inList || goesOn
                ? 3
                : point && (strong || weak || /\b(?:that(?:'s| is) for|look)\b/i.test(s))
                  ? 3
                  : vs.length && (strong || weak)
                    ? 2
                    : 1,
            // a thing with no title is its whole phrase: "a Carhartt beanie", not "Carhartt"
            whole = !books && point && (strong || weak) ? afterCue(s.replace(/,.*$/, '')) : '',
            it = put(
              whole && plain(whole).includes(plain(r.t)) && !talky(whole, strong) && plain(whole).split(' ').length <= 7
                ? whole.replace(new RegExp('^' + NUMW + '\\s+(?=\\S)', 'i'), '')
                : by
                  ? by[1]
                  : r.t,
              i,
              cue,
            ),
            many = whole && new RegExp('^(' + NUMW + ')\\s+(?=\\S)', 'i').exec(afterCueRaw(s));
          if (!it) return;
          if (many && num(many[1]) > 1) it.qty = num(many[1]);
          it.author = it.author || (by ? by[2] : author);
          author = '';
          mine.push(it);
        });
        // said before with capitals, now in small letters or on its own
        const ps = ' ' + plain(s) + ' ';
        names.forEach(n => {
          const p = plain(clean(n.t)).replace(/^(?:the|a|an) /, '');
          if (!p || !ps.includes(' ' + p + ' ')) return;
          if (mine.some(x => x && same(x.title, n.t))) return;
          const point = governed(s, p) || new RegExp('\\b(?:bring|order|get) ' + esc(p) + ' (?:in|for)\\b').test(ps);
          if (n.one && !point && !found.some(x => same(x.title, n.t))) return;
          const it = put(n.t, i, point && !neg ? 3 : (strong || weak) && !neg ? 2 : inList || answering ? 3 : 1);
          if (it) mine.push(it);
        });
        // no capitals at all (the browser's own listening), or a store where things have no titles: what follows the ask
        if (!mine.filter(Boolean).length && (strong || weak) && !neg && (!cased || !books)) {
          const t = afterCue(s),
            n = plain(t).split(' ').length;
          if (t && n <= 9 && !talky(t, strong) && !pack.loose.test(t)) {
            const tv = volumes(t),
              unit = '(?:vol(?:ume)?s?|books?|parts?|#)',
              span = NUMW + '(?:\\s*(?:-|to|through|thru|and)\\s*' + NUMW + ')*',
              qty = !books && new RegExp('^(' + NUMW + ')\\s+(?=\\S)', 'i').exec(afterCueRaw(s)),
              bare =
                t
                  .replace(new RegExp('^' + unit + '\\s+' + span + '\\s+of\\s+', 'i'), '')
                  .replace(
                    new RegExp(
                      '\\s+(?:' + unit + '\\s*)' + span + '\\s*$|\\s+\\d+(?:\\s*(?:-|to|through)\\s*\\d+)?\\s*$',
                      'i',
                    ),
                    '',
                  ) || t,
              by = /^(.+?) by (\w[\w.'’ -]+)$/i.exec(bare),
              it = put(by ? by[1] : bare, i, strong || tv.length || !books ? 3 : 1);
            if (it) {
              if (by) it.author = by[2];
              if (qty) it.qty = num(qty[1]);
              mine.push(it);
            }
          }
        }
      }
      if (wrote && mine.filter(Boolean).length === 1) mine.filter(Boolean)[0].author = wrote[1];
      const its = [...new Set(mine.filter(Boolean))],
        off = LATER.exec(s);
      its.forEach(it => {
        if (its.length === 1 && (!listy || !it.vols.length || /\bfirst\b/i.test(s))) fill(it, s);
        // having read one of a series they want whole is no reason to leave the series out
        if (neg && !(it.all && READ.test(s))) it.no++;
        const got = READ.exec(s);
        if (got && !strong) it.got = /reading/i.test(got[0]) ? 'reading' : it.got || 'read';
        if (off) it.later = true;
      });
      const lone = !its.length && last && !neg,
        before = last;
      // "Can you order five and six?" about the series just named
      const next =
        lone &&
        !strong &&
        (last.have || []).length &&
        near(last, i, 3) &&
        new RegExp(
          "^(?:so |maybe |then |just |how about |and |let'?s do |get )*(" +
            NUMW +
            '(?:\\s*(?:,|and|to|through|-)+\\s*' +
            NUMW +
            ')*)[.!?]?$',
          'i',
        ).exec(s);
      const bare =
        next ||
        (lone &&
          strong &&
          near(last, i, 6) &&
          new RegExp(
            '\\b(?:get|order|bring in|find|want|need|grab)(?: me| us| him| her)?(?: in)? (' +
              NUMW +
              '(?:\\s*(?:,|and|to|through|thru|-)+\\s*' +
              NUMW +
              ')*)(?=\\s*(?:[.?!,]|$|in\\b|for\\b|please))',
            'i',
          ).exec(s));
      if (its.length) {
        last = its.filter(x => !x.later).pop() || found.filter(x => !x.later && !x.off).pop() || null;
        used.add(i);
      } else if (
        bare &&
        !vs.length &&
        ((last.have || []).length || last.vols.length || /and|to|through|,/.test(bare[1]))
      ) {
        addVols(last, volumes('volumes ' + bare[1]).concat(bare[1].split(/\W+/).map(num).filter(Boolean)));
        last.cue = 3;
        used.add(i);
      } else if (lone && near(last, i, 5) && COUNT.test(s) && !SHELF.test(s)) {
        last.qty = num(COUNT.exec(s)[1]);
        fill(last, s);
        used.add(i);
      } else if (lone && near(last, i, 6) && (strong || weak) && WHOLE.test(s)) {
        // "He loves The Salt Road books. ... I'd like the entire series for him."
        const of = found.filter(x => !x.off && !x.got && near(x, i, 6)).pop() || last;
        Object.assign(of, { all: true, cue: 3, no: 0 });
        last = of;
        used.add(i);
      } else if (
        lone &&
        near(last, i, 3) &&
        new RegExp(
          "^(?:(?:so|and|great|okay|ok|sure|yes|yeah|perfect),? )*(?:(?:we|i|they)(?:'ll| would|'d)? (?:need|want|take|like) (?=\\S+[.!]?$)|(?=\\S+,? please))(" +
            NUMW +
            ')(?:,? please)?[.!]?$',
          'i',
        ).test(
          // "One copy? Two."
          /^(?:just )?(?:one|1|a|how many)\b[^.?!]{0,20}\?$/i.test(ss[i - 1] || '') ? 'we need ' + s : s,
        )
      ) {
        // "My book club picked Winter Orchard. We need six."
        last.qty = num(/(\w+)(?:,? please)?[.!]?$/i.exec(s)[1]);
        last.cue = Math.max(last.cue, 2);
        used.add(i);
      } else if (bare && !vs.length && num(bare[1])) {
        // "When can you get one? Tuesday. Okay, order two."
        last.qty = num(bare[1]);
        last.cue = Math.max(last.cue, 2);
        used.add(i);
      } else if (lone && vs.length && (near(last, i, 3) || (/\bfirst\b/i.test(s) && near(last, i, 24)))) {
        // still about the last one named
        fill(last, s);
        last.cue = Math.max(last.cue, 2);
        used.add(i);
      } else if (
        lone &&
        strong &&
        near(last, i, 6) &&
        found.filter(x => !x.off && near(x, i, 6)).length === 1 &&
        /\bthe (?:second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|next) one\b/i.test(s) &&
        ORD[/\bthe (\w+) one\b/i.exec(s)[1].toLowerCase()]
      ) {
        // "Can you get the third one?" about the only thing named: volume 3
        addVols(last, [ORD[/\bthe (\w+) one\b/i.exec(s)[1].toLowerCase()]]);
        last.cue = 3;
        used.add(i);
      } else if (
        lone &&
        near(last, i, 2) &&
        (YES.test(s) ||
          /\b(?:want|need|get|order|grab|take|price) (?:me |us |him |her )?(?:(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) of |a couple of )?(?:that|this|it|them|those|one of those)\b/i.test(
            s,
          ))
      ) {
        last.cue = Math.max(last.cue, 2);
        fill(last, s);
        used.add(i);
      } else if (!its.length && last && near(last, i, 4) && last.vols.length) {
        // "No, it's the 4 before it"
        const m = new RegExp('\\b(?:the )?(' + NUMW + ') (before|after) (?:it|that)', 'i').exec(s);
        const seven = last.from || last.vols[last.vols.length - 1];
        if (m) {
          const n = num(m[1]),
            range = /before/i.test(m[2]) ? [seven - n, seven - 1] : [seven + 1, seven + n],
            not = /\bnot\b/i.test(s);
          for (let v = Math.max(1, range[0]); v <= range[1]; v++) {
            if (not) last.vols = last.vols.filter(x => x !== v);
            else if (!last.vols.includes(v)) last.vols.push(v);
          }
          last.vols.sort((a, b) => a - b);
          used.add(i);
        }
      }
      const about = new RegExp('\\b(' + NUMW + ') after (?:it|that)', 'i').exec(s);
      if (its.length === 1 && about) its[0].from = Math.max(...its[0].vols) - num(about[1]);
      // "And then 5 each of the other 3. Of the farmer, Idoku, and the weight of a mass."
      const each = new RegExp('\\b(' + NUMW + ') each\\b|\\$?\\b(' + NUMW + ') of the other', 'i').exec(s);
      if (eachQty && /^of\b/i.test(s)) {
        s.replace(/^of\s+/i, '')
          .split(/\s*,\s*(?:and\s+)?|\s+and\s+(?=the\b)/i)
          .filter(x => x && !/\bwh(?:at|ich)\b|\bother\b/i.test(x))
          .forEach(x => its.push(put(x.replace(/^the\s+/i, '').replace(/[.?!]+$/, ''), i, 3)));
        for (let k = its.length - 1; k >= 0; k--) if (!its[k] || its.indexOf(its[k]) !== k) its.splice(k, 1);
      }
      if (each && !its.length) eachQty = num(each[1] || each[2]);
      else if (each) its.forEach(it => (it.qty = num(each[1] || each[2])));
      else if (eachQty && /^of\b/i.test(s) && its.length) {
        its.forEach(it => ((it.qty = eachQty), (it.cue = 3), (it.no = 0)));
        eachQty = 0;
      } else if (its.length) eachQty = 0;
      if (CANCEL.test(s)) {
        // "don't order them": everything still open. "ignore that one": the last one.
        const all = /\b(?:them|those|any)\b/i.test(s);
        found
          .filter(x => (all ? !x.off : x === before || (x === last && its.length && its[0].cue < 2)))
          .forEach(x => (x.off = true));
        used.add(i);
      }
    });

    // "She's looking for more", "order some more of those": how many was never said
    ss.forEach((s, i) => {
      if (!/\b(?:some more|a few more|more of (?:them|those|these)|looking for more)\b/i.test(s)) return;
      const it = found.filter(x => !x.off && x.cue >= 2 && x.seen[0] <= i && near(x, i, 6)).pop();
      if (it) it.some = true;
    });
    const maybeOff = it => it.no > 0 && it.no >= it.n - it.no;
    const doubted = it => {
      let d = false;
      it.seen.forEach((i, k) => {
        const s = ss[i],
          next = Math.min(it.seen[k + 1] == null ? ss.length : it.seen[k + 1], i + 6),
          other = ss.findIndex((x, j) => j > i && found.some(f => f !== it && f.cue >= 1 && f.seen.includes(j))),
          end = other < 0 ? next : Math.min(next, other);
        if (DOUBT_IN.test(s)) d = true;
        else if (OFFER.test(s)) d = true;
        else if (STRONG.test(s) && !NOT_ORDER.test(s)) d = false;
        for (let j = i + 1; j < end; j++) {
          // a "nah" further on answers something else: used or new, a bag, a receipt
          if (
            DOUBT_AFTER.test(ss[j]) ||
            (j <= i + 2 && /\b(?:nah|no thank(?:s| you))\b/i.test(ss[j]) && !USED_ASK.test(ss[j - 1]))
          )
            d = true;
          else if (d && (GO_ON.test(ss[j]) || (j === i + 1 && OFFER.test(s) && YES_NOW.test(ss[j])))) d = false;
        }
      });
      return d;
    };
    const vague = [];
    ss.forEach((s, i) => {
      if (
        !/\b(?:has|had|owns?|read) the\b|\bnot sure\b/i.test(s) &&
        !found.some(f => f.cue >= 3 && f.vols.length && f.seen.includes(i - 1) && STRONG.test(s)) &&
        /\b(?:one other one|the (?:third|other|last|second) one(?: as well| too)?|(?:one|two|three|a couple) more(?= of| books?| cop|\s*[.?!,]|$)|another one of those|something (?:else )?like (?:that|it))/i.test(
          s,
        ) &&
        (STRONG.test(s) || WEAK.test(s) || /\bbooks?\b|as well/i.test(ss.slice(Math.max(0, i - 1), i + 1).join(' '))) &&
        found.some(f => f.cue >= 2 && f.seen.some(j => Math.abs(j - i) < 6))
      )
        vague.push(s.slice(0, 90));
    });
    const desc = described(ss),
      change = changing(ss, who.name),
      shelf = shelfCopies(ss),
      told = promised(ss, today),
      ask = found.filter(x => !x.off),
      m = money(
        ss,
        ask.filter(x => x.cue >= 2).flatMap(x => x.seen),
      ),
      w = when(ss, today),
      u = pack.used ? usedAnswer(ss) : false,
      all = ss.join(' ');
    // The whole of a series: the other books of it they named are what they have read, not more to order
    const whole = ask.filter(x => x.all && !x.vols.length && x.cue >= 2),
      series = whole.length === 1 ? whole[0] : null,
      others = series ? ask.filter(x => x !== series && x.got && !x.vols.length && (x.cue < 2 || maybeOff(x))) : [];
    if (series) {
      // "Oh, and I read Ashsong": one word is only a title here, next to the series they are talking about
      const read = [];
      ss.forEach((x, i) => {
        if (!READ.test(x) || !series.seen.some(j => Math.abs(i - j) <= 6)) return;
        x.split(/\b(?:and|but|then)\b|,/).forEach(part => {
          const m = READ.exec(part);
          if (!m) return;
          capRuns(part, true).forEach(y => {
            const t = clean(y.t);
            if (!t || nameWords.includes(plain(t))) return;
            const had = read.find(z => same(z.t, t)),
              now = /reading|through|middle|\bon$/i.test(m[0]);
            if (had) had.now = had.now || now;
            else read.push({ t, now });
          });
        });
      });
      series.read = read;
    }
    // our own copies are of the last thing named before that
    const forShelf = shelf ? ask.filter(x => x.cue >= 2 && x.seen[0] <= shelf.at).pop() : null;
    if (forShelf) forShelf.stock = shelf.qty;
    const items = ask
      .filter(x => !others.includes(x))
      .map(x => ({
        title: x.title.replace(/^([a-z])/, c => c.toUpperCase()),
        author: x.author,
        isbn: x.isbn,
        vols: x.vols,
        have: (x.have || []).filter(v => !x.vols.includes(v)),
        all: !!x.all && !x.vols.length,
        read: x.read || [],
        stock: x.stock || 0,
        some: !!x.some && !x.qty,
        ed: x.ed || (/box/.test(x.detail.join()) ? 'box' : /omnibus|deluxe/.test(x.detail.join()) ? 'omni' : ''),
        detail: x.detail,
        qty: x.qty || 1,
        qtySaid: !!x.qty,
        sure:
          x.cue >= 2 &&
          !maybeOff(x) &&
          !x.later &&
          // a change to an order we have is asked about first, and a number is not a title
          !change &&
          !new RegExp('^' + NUMW + '$', 'i').test(x.title) &&
          !doubted(x),
        later: !!x.later,
        n: x.n,
      }));
    return {
      items,
      off: found.filter(x => x.off).map(x => x.title),
      vague: [...new Set(vague)].slice(0, 3),
      described: desc,
      who,
      needBy: w.needBy || (w.norush ? '' : told.by),
      needWords: w.needWords,
      norush: w.norush,
      promise: told.by ? { by: told.by, words: told.words } : null,
      shelf: shelf ? { qty: shelf.qty, least: shelf.least } : null,
      change,
      usedOk: u,
      how: how(all),
      price: m.price,
      paid: m.paid,
      dep: m.dep,
      yes: ask.length > 0 && ss.some(s => YES.test(s) && !CANCEL.test(s)),
      why: whyFor(all),
      kind: PACKS[o.kind] ? o.kind : 'book',
      skipped: Math.max(0, ss.length - used.size),
    };
  }

  // What still has to be asked, in the order to ask it. have: fields already typed on the screen.
  function missing(r, have) {
    const h = have || {},
      pack = PACKS[r.kind] || PACKS.book,
      sure = r.items.filter(x => x.sure),
      f = k => FIELDS.find(x => x.k === k),
      out = [],
      add = (k, ask) => out.push({ k, t: f(k).t, ask: ask || f(k).ask, must: !!f(k).must });
    // a change to an order we already have: the rest is on that order
    if (r.change && !sure.length) {
      if (!r.who.name && !h.name) add('who', 'Whose order is it?');
      return out;
    }
    if (!sure.length && r.described) add('which', pack.which);
    else if (!sure.length && !r.items.length) add('items');
    r.vague.forEach(v => add('which', 'You said "' + v.replace(/[.?!]+$/, '') + '". Which one is that?'));
    sure
      .filter(x => x.all)
      .forEach(x =>
        add(
          'which',
          (x.read || []).length
            ? 'Do they own ' +
                x.read
                  .map(y => y.t)
                  .join(', ')
                  .replace(/, ([^,]*)$/, ' and $1') +
                ', or want those in the set too?'
            : 'All of ' + x.title + ', or which ones do they still need?',
        ),
      );
    sure.filter(x => x.some).forEach(x => add('qty', 'How many of ' + x.title + '?'));
    if (!r.needBy && !r.norush && !h.needBy) add('needBy');
    if (pack.used && r.usedOk == null && h.usedOk == null) add('used');
    if (!r.who.name && !h.name) add('who');
    if (!r.who.phone && !r.who.email && !h.contact) add('reach');
    if (!r.paid && !h.paid) add('paid');
    if (!r.yes && !h.yes) add('yes');
    return out;
  }

  // The AI helper's answer (same shape, checked here because it is only a guess) laid over the rules' answer.
  function merge(rules, ai) {
    if (!ai || !Array.isArray(ai.items)) return rules;
    const str = (x, n) =>
        String(x == null ? '' : x)
          .slice(0, n || 120)
          .trim(),
      day = x => (/^\d{4}-\d\d-\d\d$/.test(x) ? x : ''),
      items = ai.items
        .slice(0, 40)
        .map(x => ({
          title: str(x.title, 160),
          author: str(x.author, 80),
          isbn: LO.isbn13(x.isbn) || '',
          vols: (Array.isArray(x.vols) ? x.vols : [])
            .map(Number)
            .filter(v => v > 0 && v < 1000)
            .slice(0, 60),
          have: (Array.isArray(x.owned_vols) ? x.owned_vols : [])
            .map(Number)
            .filter(v => v > 0 && v < 1000)
            .slice(0, 60),
          all: !!x.whole_series,
          read: (Array.isArray(x.already_read) ? x.already_read : [])
            .slice(0, 20)
            .map(t => ({ t: str(t, 120), now: !!x.reading_now && same(str(t, 120), str(x.reading_now, 120)) }))
            .filter(y => y.t),
          stock: Math.max(0, Math.min(99, Math.round(+x.shelf_copies || 0))),
          ed: /^(?:one|box|omni)$/.test(x.edition) ? x.edition : '',
          detail: x.detail ? [str(x.detail, 60)] : [],
          qty: Math.max(1, Math.min(99, Math.round(+x.qty || 1))),
          qtySaid: +x.qty > 0,
          some: false,
          sure: x.asked === true,
          later: false,
          n: 1,
        }))
        .filter(x => x.title || x.isbn);
    // what the rules caught about the same item and the AI left empty stays
    items.forEach(x => {
      const was = rules.items.find(y => (x.isbn && x.isbn === y.isbn) || same(x.title, y.title));
      if (!was) return;
      if (!x.qtySaid) Object.assign(x, { qty: was.qty, qtySaid: was.qtySaid, some: !!was.some });
      if (!x.stock) x.stock = was.stock || 0;
      if (!x.read.length) x.read = was.read || [];
      if (!x.have.length) x.have = (was.have || []).filter(v => !x.vols.includes(v));
      if (!x.author) x.author = was.author;
      if (!x.isbn) x.isbn = was.isbn;
    });
    // a change to an order we have is never also a new order by itself: with one, the book they named is only a maybe
    const c = ai.change && ai.change.is === true ? ai.change : null,
      old = rules.change || {},
      change = c
        ? {
            about: str(c.about, 80) || old.about || '',
            otherAuthor: c.other_author === true || !!old.otherAuthor,
            author: str(c.to_author, 80) || old.author || '',
            color: str(c.cover_color, 20).toLowerCase().replace('grey', 'gray') || old.color || '',
            keepOld: c.keep_old === true || !!old.keepOld,
            reprice: true,
          }
        : rules.change;
    if (c)
      items
        .filter(x => [c.about, c.to_title].some(t => t && same(x.title, str(t, 160))))
        .forEach(x => (x.sure = false));
    // the rules were sure and the AI didn't have it: kept for a person to judge, never dropped and never added by itself
    rules.items
      .filter(x => x.sure && !items.some(y => (x.isbn && x.isbn === y.isbn) || same(x.title, y.title)))
      .forEach(x => items.push(Object.assign({}, x, { sure: false })));
    const w = ai.who || {};
    return Object.assign({}, rules, {
      items,
      change,
      vague: (Array.isArray(ai.unclear) ? ai.unclear : [])
        .map(x => str(x, 90))
        .filter(Boolean)
        .slice(0, 3),
      described: items.some(x => x.sure) ? '' : rules.described || str(ai.described, 220),
      who: {
        name: str(w.name, 80) || rules.who.name,
        phone: rules.who.phone || str(w.phone, 20),
        email: rules.who.email || str(w.email, 120),
      },
      needBy: day(ai.need_by) || rules.needBy || (ai.no_rush === true ? '' : day(ai.promised_by)),
      needWords: str(ai.need_words, 40) || rules.needWords,
      promise: day(ai.promised_by) ? { by: day(ai.promised_by), words: '' } : rules.promise,
      norush: ai.no_rush === true || (rules.norush && !day(ai.need_by)),
      usedOk: typeof ai.used_ok === 'boolean' ? ai.used_ok : rules.usedOk,
      price: +ai.price_said > 0 ? +ai.price_said : rules.price,
      paid: /^(?:full|part|later)$/.test(ai.paid) ? ai.paid : rules.paid,
      dep: +ai.deposit > 0 ? +ai.deposit : rules.dep,
      yes: ai.customer_said_yes === true || rules.yes,
      why: str(ai.why, 80) || rules.why,
      ai: true,
    });
  }

  // One way in for the screen. Talk goes to the listener; a short typed list ("after god 1 to 5, two of dune, by Friday")
  // has no talk to leave out, so the fast order reader takes it and every line counts.
  function read(text, opts) {
    const o = opts || {},
      r = listen(text, o),
      // these never come as a plain list
      talk = o.spoken || r.change || r.shelf || sentences(text).length > 4 || String(text).split(/\s+/).length > 60;
    if (talk) return r;
    const p = FO.parse(
      text,
      o.today || new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10),
    );
    if (!p.books.length) return r;
    return Object.assign(r, {
      items: p.books.map(b => ({
        title: b.title,
        author: b.author || '',
        isbn: b.isbn || '',
        vols: b.vols,
        have: [],
        all: !!b.all,
        ed: b.ed || '',
        detail: [],
        qty: b.qty || 1,
        qtySaid: b.qty > 1,
        sure: true,
        later: false,
        n: 1,
        book: b,
      })),
      vague: [],
      who: Object.assign({}, r.who, { name: r.who.name || p.name || '' }),
      needBy: p.needBy || r.needBy,
      needWords: p.needWords || r.needWords,
      usedOk: p.usedOk || r.usedOk,
      typed: true,
    });
  }
  const keyOf = x => x.isbn || plain(x.title);

  // The sure items as asks for the price engine (fastorder.js answer()).
  function asks(r, extra) {
    const e = extra || {};
    return {
      books: r.items
        .filter(x => x.sure)
        .map(
          x =>
            x.book || {
              said: x.title || x.isbn,
              title:
                r.kind === 'any'
                  ? [x.title].concat(x.detail.filter(w => !plain(x.title).includes(plain(w)))).join(', ')
                  : x.title,
              series: '',
              vols: x.vols.slice(),
              ed: x.ed || '',
              kind: /light novel/.test(x.detail.join()) ? 'novel' : /manga/.test(x.detail.join()) ? 'manga' : '',
              qty: x.qty,
              isbn: x.isbn,
              author: x.author,
              comma: true,
              all: x.all,
            },
        ),
      needBy: e.needBy != null ? e.needBy : r.needBy,
      needWords: r.needWords,
      usedOk: e.usedOk != null ? e.usedOk : r.usedOk === true,
      name: r.who.name,
    };
  }

  const api = { FIELDS, PACKS, listen, read, keyOf, missing, merge, asks, sentences };
  if (inNode) module.exports = api;
  else window.SSListen = api;
})();
