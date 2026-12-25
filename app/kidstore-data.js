// Kids in the store, breakage, and the small losses of a normal week (Christian, Dec 25 2026: unattended kids, "what
// if something breaks", "day-to-day business happenings that one has to do as write-offs", and how to keep kids busy
// while their parents shop). DRAFTS until he has read them.
//   kidsbusy     staff: give a child a job to do, and ask the grown-up first.
//   kidsalone    staff: a child in the store with no grown-up, up to closing time.
//   custbroke    staff: a customer or a child breaks something.
//   smalllosses  manager: where each everyday loss goes in the books, once.
// The store rules that go with them (kidhello, kidwild, kidalone, kidclosing, broke) are in referee-data.js; the owner
// keeps, changes or skips each one there.
//   - No real child, family or incident here: this repository is public.
//   - Wisconsin law is labelled Wisconsin. IRS lines come from Publications 334, 526 and 547 (2025 returns).
//   - Study records and grades are in evidence-data.js (topic 'kids'). What no study covers sits in `advice`.
(function () {
  const B = window.SSBasicsData;
  if (!B) return;
  const PARENTS =
    'https://codes.findlaw.com/wi/miscellaneous-actions-proceedings-and-procedure-ch-895-to-900/wi-st-895-035/';
  const P334 = 'https://www.irs.gov/publications/p334';
  const P547 = 'https://www.irs.gov/publications/p547';
  const WI201 = 'https://www.revenue.wi.gov/DOR%20Publications/pb201.pdf';
  const SOME = 'some evidence',
    OFFICIAL = 'official rule',
    PRACTICE = 'common practice';

  window.SSShiftLearn = window.SSShiftLearn || {};
  B.learnAt = B.learnAt || {};
  function add({ exec, simple, at, advice, ...lesson }) {
    lesson.checked = '2026-12-25';
    lesson.sources = lesson.ev.map(e => e[2]);
    lesson.deep.push({
      t: 'The research and the rules behind it',
      list: lesson.ev.map(([finding, who, , strength]) => `${finding} (${who}; ${strength})`),
    });
    lesson.deep.push({ t: 'General advice, not research', list: advice });
    B.lessons[lesson.id] = lesson;
    window.SSShiftLearn['lesson:' + lesson.id] = { exec, simple: simple.map(t => ({ t })) };
    at.forEach(view => {
      B.learnAt[view] = [...(B.learnAt[view] || []), lesson.id];
    });
  }

  add({
    id: 'kidsbusy',
    ch: 'shift',
    ic: '🧸',
    t: 'Keep kids busy while their grown-ups shop',
    min: 3,
    who: 'staff',
    at: ['space'],
    now: 'A bored child finds something to do, and it may be your glass shelf. Give them a job first and the parent can shop in peace.',
    tip: 'Say hi to the child too. Then ask the grown-up, "Is it OK if they try our find-it card?"',
    short: [
      "Kids don't need a fancy play area. In one study children asked for small missions: something to find, count or help with. That costs a sheet of paper.",
      "The best moment is before trouble starts. Mothers who kept a child's mind on something had fewer problems in the store than mothers who waited and then said stop.",
    ],
    steps: [
      'Greet the child as well as the grown-up in the first minute.',
      'Ask the grown-up before you hand over anything, even a sticker. Candy above all.',
      'Offer one small job: find five things on a card, pick a book for a pet, or vote for the best cover.',
      'Point out the spot where kids can touch everything. Keep it in sight of the counter and of the aisles parents use.',
      'Finished the card? Make a fuss over it, and put their name for the store cat or the best cover on the wall. First names only, if the grown-up says yes.',
    ],
    counter: [
      [
        "The grown-up doesn't want you to talk to their child.",
        'Smile, leave the card on the counter, and help the grown-up instead.',
      ],
      [
        'A child is upset or having a meltdown.',
        'Skip the game. Give them room, and quietly offer the parent a chair or to hold their things.',
      ],
      [
        'You are alone with a line at the counter.',
        'Hand over the card and go back to the line. The card does the work, not you.',
      ],
    ],
    firm: "You are not a babysitter. The grown-up stays in the store, and you're never alone with a child out of sight.",
    roles: {
      staff: 'Say hi to the child, ask the grown-up, hand over the card.',
      lead: 'Refill the cards and crayons at opening. Toss anything broken or small enough to swallow.',
      manager: 'Move breakables up and kid things down. Try one idea for a month before you buy anything.',
      owner:
        'Pick the spot and spend very little. Nobody has shown that a play corner pays for itself in a small shop.',
    },
    deep: [
      {
        t: 'What you can try, cheapest first',
        table: [
          ['Idea', 'What it takes', 'Watch out for'],
          [
            'A find-it card with five things to spot',
            'Paper and a pencil',
            'Put nothing on it that sits near glass or stairs',
          ],
          ['A little job: "Which cover should go in the window?"', 'Nothing', 'Mean it, and use their pick'],
          ['A basket of store copies to read', 'A few worn books', 'Mark them so nobody tries to buy one'],
          ['A low table with crayons and paper', 'A table in plain sight', 'Crayons stay at the table'],
          ['A seat for the grown-up close by', 'One or two chairs', "Don't block the aisle"],
          ['Someone to run a story time', 'A set hour and a staff member', 'Parents stay in the store'],
        ],
      },
      {
        t: 'Set up the floor so it goes right',
        list: [
          'Breakables go above a small child’s reach, and away from corners and the door.',
          'Fasten tall shelves to the wall. Heavy things go low, and nothing tempting goes on top.',
          'Keep small parts away from children under three.',
          'Put the kids’ spot where the counter can see it, never behind a closed door or down a stairway.',
        ],
      },
      {
        t: 'Can we hire someone to watch the kids?',
        p: [
          'You can have a person lead an activity while the parents shop in the same store. In Wisconsin, state child care rules leave out care where a parent of every child is on the premises shopping.',
          'Once parents can leave, it changes. Being paid to care for four or more children under 7 takes a child care license in Wisconsin. Other states have their own numbers. Ask your insurance agent before you offer either one.',
        ],
      },
    ],
    ev: [
      [
        'In 120 interviews, Hungarian children aged 4 to 7 wanted little missions or challenges in the store more than fancy games. The authors also observed 160 stores.',
        'Deli-Gray, Matura & Árva, 2014',
        'https://doi.org/10.1108/IJRDM-10-2013-0184',
        SOME,
      ],
      [
        "Watching 24 mothers with 2½-year-olds in a supermarket: those who steered the child's attention early saw less misbehavior. It can't prove which caused which.",
        'Holden, 1983',
        'https://doi.org/10.2307/1129881',
        SOME,
      ],
      [
        'Twelve families got a short written guide for shopping trips. Children disrupted less and families had more good moments together.',
        'Clark and others, 1977',
        'https://pmc.ncbi.nlm.nih.gov/articles/PMC1311239',
        SOME,
      ],
      [
        'In over 33,000 supermarket observations in Australia, shoppers with children were 15% faster and did not spend more than others.',
        'Page, Sharp, Lockshin & Sorensen, 2018',
        'https://www.sciencedirect.com/science/article/abs/pii/S0969698917301145',
        SOME,
      ],
      [
        'Wisconsin requires a license to care for four or more children under 7 for pay.',
        'Wis. Stat. 48.65',
        'https://law.justia.com/codes/wisconsin/chapter-48/section-48-65/',
        OFFICIAL,
      ],
      [
        'Care is left out of that rule when a parent of every child is on the premises shopping.',
        'Wisconsin DCF 250.02',
        'https://dcf.wisconsin.gov/files/ccregulation/cclicensing/commentary/250-02.pdf',
        OFFICIAL,
      ],
      [
        'Anchor bookcases to the wall, keep heavy things low, and keep tempting things off the top.',
        'U.S. Consumer Product Safety Commission',
        'https://www.cpsc.gov/Newsroom/News-Releases/2025/CPSC-AnchorIt-Campaign-Marks-10-Years-Fewer-Furniture-Tip-Overs-Lead-to-Safer-American-Households',
        OFFICIAL,
      ],
      [
        'Greet the child, ask the parent before giving a gift, and offer a book or something to color.',
        'Bob Phibbs, the Retail Doctor, on RetailWire',
        'https://retailwire.com/discussion/stores-find-that-kids-can-be-scarier-than-a-bull-in-a-china-shop/',
        PRACTICE,
      ],
    ],
    links: [
      ['Plan the store floor', '#/space'],
      ['Kids in the store without a grown-up', '#/lesson/kidsalone'],
      ['Kids and closed rooms', '#/lesson/kidsback'],
    ],
    advice: [
      'The find-it card, the cover vote and the height of the breakables are our ideas and common shop practice.',
      'The seat for the grown-up and the spot in sight of the counter are common practice too.',
    ],
    unsure: [
      'No study we found tests a play corner in a small shop, or shows that it raises sales. Try the paper version first.',
      'Most of the studies are of supermarkets, and we read summaries of several, not the full papers.',
    ],
    exec: [
      'Say hi to the child.',
      'Ask the grown-up first.',
      'Give one small job.',
      'Breakables up, kid things down.',
      'The grown-up stays in the store.',
    ],
    simple: [
      'Say hi to the child.',
      'Ask the parent if a game is OK.',
      'Give them a find-it card.',
      'Show them the kids’ spot.',
      'Say "Great job" when they finish.',
    ],
  });

  add({
    id: 'kidsalone',
    ch: 'shift',
    ic: '🧒',
    t: 'Kids in the store without a grown-up',
    min: 3,
    who: 'staff',
    at: ['away', 'rules'],
    now: 'Some kids on their own are your best customers. Some are bored, and one may be lost. A plain rule helps you treat them all fairly.',
    tip: 'Start friendly: "Hi! Are you here with someone today?" The answer tells you what to do next.',
    short: [
      'Decide by age and by how they act. A child too young to be alone needs their grown-up found. An older child who shops like anyone else is a customer.',
      'Use the same words for every child, whoever the family is. When behavior is the problem, talk about the behavior.',
    ],
    steps: [
      'Say hello and ask who they are here with.',
      'Too young to be alone? Keep them in plain sight near the counter and find the grown-up. Ask the child for a name, then call out or phone.',
      'Old enough? The same rules as everyone: walk, be gentle with things, put things back.',
      'Trouble? One kind reminder. Then a clear choice: "You can stay if you walk. If not, it\'s time to head out." An older child may leave. A young one waits with you for their grown-up.',
      'Nobody comes, it is near closing, or something feels wrong? Call the police non-emergency line. In danger or hurt, call 911.',
      { t: 'Keeps happening with the same family? Tell the owner, who talks with the parent.', href: '#/needowner' },
    ],
    counter: [
      [
        "They're old enough and causing no trouble.",
        'Leave them be. A kid reading in the corner is what a bookstore is for.',
      ],
      [
        'The weather is dangerous or they seem scared.',
        'Forget the rule. Let them stay warm and in sight, and call their grown-up or the police.',
      ],
      [
        'The parent is next door for five minutes.',
        'Be kind, and tell the parent the rule when they come back: "We need a grown-up in here with the little ones."',
      ],
    ],
    firm: 'Never drive a child anywhere, take one to a back room, grab one, search one, or send a young child outside alone.',
    roles: {
      staff: 'Ask who they are with, keep them in sight, and call for help early.',
      lead: 'Make the phone calls so staff can stay with the child.',
      manager: 'Have the talk with the parent. Say what happened and what you need, without a lecture.',
      owner: 'Set the age, the closing-time wait and the sign. Then hold every family to it.',
    },
    deep: [
      {
        t: 'Words for the parent',
        list: [
          '"We love having them here. We just need a grown-up in the store with anyone under 10."',
          '"They were climbing the shelves, and I was afraid they would get hurt. Can you stay with them next time?"',
          "\"I can't watch them while you're out. I'd hate for something to happen while I'm ringing someone up.\"",
        ],
      },
      {
        t: 'A sign you could use',
        p: [
          '"Kids are welcome here! Under 10, please bring your grown-up in with you." Skip the joke about free espresso and a puppy. It gets a laugh, but it tells good parents their kids are a bother.',
        ],
      },
      {
        t: 'What age is right?',
        p: [
          'Wisconsin has no law that names an age when a child may be left alone, so the age is your choice. Ten is our suggestion, not a legal line. One Wisconsin library uses 13.',
          'Pick one number, write it down, and use it for everybody.',
        ],
      },
      {
        t: 'When to worry, not just enforce',
        p: [
          'A very young child alone, a child with no coat in the cold, one who is hungry, or one who is afraid to go home is not a store-policy problem.',
          'In Wisconsin you can call the county child protection office or the police, and people who report in good faith are protected. You only say what you saw. They sort out the rest.',
        ],
      },
    ],
    ev: [
      [
        'Wisconsin has no law that sets the age when a child may be left unsupervised.',
        'Wisconsin State Law Library',
        'https://wilawlibrary.gov/topics/familylaw/homealone.php',
        OFFICIAL,
      ],
      [
        'Library policies should set ages, say staff do not stand in for parents, plan for closing time, and never have staff drive a child.',
        'Wisconsin Department of Public Instruction, 2026',
        'https://content.govdelivery.com/accounts/WIDPI/bulletins/41236cf',
        PRACTICE,
      ],
      [
        'One Wisconsin library asks for a caregiver with children under 13. Staff wait no more than 15 minutes past closing, then police take over.',
        'Prairie du Chien library policy, 2025',
        'https://www.pdcpubliclibrary.org/uploads/6/8/6/4/68644499/safety_of_children_in_the_library_policy_2025.pdf',
        PRACTICE,
      ],
      [
        'Another has two staff stay with the child until help arrives.',
        'La Crosse Public Library policy',
        'https://www.lacrosselibrary.org/about/policies/child-safety-policy',
        PRACTICE,
      ],
      [
        'Reports of suspected abuse or neglect go to the county or the police, and good-faith reporters are immune from liability.',
        'Wisconsin Department of Children and Families',
        'https://dcf.wisconsin.gov/node/274',
        OFFICIAL,
      ],
    ],
    links: [
      ['Need a decision?', '#/away'],
      ['Keep kids busy while their grown-ups shop', '#/lesson/kidsbusy'],
      ['After a theft: parents, police and getting paid back', '#/lesson/aftertheft'],
    ],
    advice: [
      'Under 10 and the 15-minute wait at closing are starting points. The owner sets the real numbers.',
      'Libraries deal with this every day, so we borrowed their policies. We found no study of what works in stores.',
      'The words for parents and the sign are ours.',
    ],
    unsure: [
      'Store rules on age are common, but local rules can differ. Ask your insurance agent whether your policy has a view on children left alone.',
    ],
    exec: [
      'Ask who they are with.',
      'Little ones stay in sight.',
      'Older kids: same rules as everyone.',
      'Nobody comes? Police non-emergency line.',
      'Never drive, grab or search a child.',
    ],
    simple: [
      'Say hi. Ask who they are here with.',
      'Little child: keep them where you can see them.',
      'Find or call their grown-up.',
      'No one comes: call the police non-emergency line.',
      'Tell the owner.',
    ],
  });

  add({
    id: 'custbroke',
    ch: 'shift',
    ic: '💥',
    t: 'A customer or a kid breaks something',
    min: 3,
    who: 'staff',
    at: ['away'],
    now: 'The mug is already broken. The next thirty seconds decide whether you lose a mug or a family of customers.',
    tip: 'First words: "Is everybody OK?" The mug comes second.',
    short: [
      'For an honest accident, most small shops do best to let it go. You lose what the item cost you, and the family remembers how you treated them.',
      'If they offer to pay, you can say yes. Breaking something on purpose is a different matter, and the owner handles that one.',
    ],
    steps: [
      'Ask if everyone is OK, and move kids back from the pieces.',
      'Say "Don\'t worry, accidents happen," and say it to the child too.',
      'Take a photo, then clean up with a broom or gloves.',
      "They offer to pay? Follow the store's rule. If they pay, ring it like any sale and do not log it as damaged too.",
      {
        t: 'Nobody pays? Write down what broke, then the manager logs it as Damaged at what it cost the store.',
        href: '#/taxlog',
      },
      'Ask what would stop the next one. Often a shelf is too low or too close to the door.',
    ],
    counter: [
      [
        'It was on purpose.',
        'Stay calm and write down what you saw. Get a name if they give one, and let the owner decide about asking for money.',
      ],
      ['It was expensive.', 'Be just as kind. Take a photo and a name and number, and say the owner will call them.'],
      [
        'The same child has broken things before.',
        'Let this one go, then have the owner talk with the parent about staying close.',
      ],
    ],
    firm: 'Never keep a customer or a child in the store until somebody pays.',
    roles: {
      staff: 'Check people, be kind, clean up, write it down. You never have to ask for money.',
      lead: 'Log it the same day and fix the shelf.',
      manager: 'Look at the Damaged list each month. The same shelf twice means move the shelf.',
      owner: 'Set the dollar amount where staff stop letting it go and call you.',
    },
    deep: [
      {
        t: 'Do "You break it, you buy it" signs work?',
        p: [
          'Not the way people think. A sign does not turn an accident into a sale, and a court would likely not treat it as a contract.',
          'If someone was careless you could still ask for the cost, and they can say no. Going to court over a mug costs more than the mug.',
          'A friendlier sign does more: "Please ask, we love to show you the breakables."',
        ],
      },
      {
        t: 'Can we make the parents pay? (Wisconsin)',
        p: [
          "For an ordinary accident, don't count on it. Wisconsin's parent law covers damage from a child's willful, malicious or wanton act, up to $5,000 for each act plus costs. A toddler's elbow is none of those.",
          'A parent may still offer, and some feel better if you let them. "Just what it cost us" is a fair answer.',
        ],
      },
      {
        t: 'What a broken mug costs you',
        table: [
          ['', 'Amount'],
          ['Price on the shelf', '$20.00'],
          ['What it cost the store', '$9.00'],
          ['Tax saved, at about 28%', '$2.52'],
          ['What you are really out', '$6.48'],
        ],
      },
    ],
    ev: [
      [
        "Wisconsin parents with custody can owe up to $5,000 per act, plus costs, for damage from a child's willful, malicious or wanton act.",
        'Wis. Stat. 895.035',
        PARENTS,
        OFFICIAL,
      ],
      [
        'A "you break it, you buy it" sign would likely not hold up as a contract, though a store can still claim for carelessness.',
        'FindLaw, small business blog',
        'https://www.findlaw.com/legalblogs/small-business/do-you-break-it-you-buy-it-signs-have-any-legal-effect/',
        PRACTICE,
      ],
      [
        'Lost stock counts at your cost, once, through cost of goods sold or as a separate loss.',
        'IRS Publication 547',
        P547,
        OFFICIAL,
      ],
    ],
    links: [
      ['Need a decision?', '#/away/broke'],
      ['The small losses of a normal week', '#/lesson/smalllosses'],
      ['Write-offs: what they really save', '#/lesson/writeoffs'],
    ],
    pro: 'A lawyer or small claims court only for big, deliberate damage.',
    advice: [
      'Letting an honest accident go is common shop advice. We found no study that measures what it earns back.',
      'The words to say, and asking what would stop the next one, are ours.',
    ],
    unsure: [
      'Other states have their own parent laws and dollar limits. The sign advice is a general legal article, not a Wisconsin case.',
    ],
    exec: [
      'People first, then the pieces.',
      'Accidents: let it go.',
      'Paid? Ring it. Not paid? Log it. Never both.',
      'Count what it cost you, not the price.',
      'Move the shelf.',
    ],
    simple: [
      'Ask: is everybody OK?',
      'Say: accidents happen.',
      'Keep kids away from the pieces.',
      'Take a photo and sweep up.',
      'Tell the manager what broke.',
    ],
  });

  add({
    id: 'smalllosses',
    ch: 'money',
    ic: '🩹',
    t: 'The small losses of a normal week, and where each one goes',
    min: 5,
    who: 'manager',
    at: [],
    now: 'A cracked mug, a stale snack, a drawer that is $4 short. None of them hurts much alone. Written down, they lower your tax a little and show you what to fix.',
    tip: 'Log it the day it happens, at what you paid for it, in one place only.',
    short: [
      'Two rules cover almost everything. Count what the item cost you, never the price on the tag. And count it once.',
      'Stock you lose is usually already counted. When it is missing from your year-end count, your cost of goods sold goes up by itself. The log explains the gap and gives you proof, but it is not a second write-off.',
    ],
    steps: [
      { t: 'Pick what happened, type what you paid, and add a photo.', href: '#/taxlog' },
      'Lower the count in Shopify, so the shelf and the computer agree.',
      'Ask first if someone else should pay: the vendor for a bad delivery, your insurance for a big loss.',
      'Once a month, read the list. The same reason three times is a thing to fix, not bad luck.',
      { t: 'Count your stock at the end of December. That one count makes the rest come out right.', href: '#/count' },
    ],
    counter: [
      ["It's a few pennies of candy or one bookmark.", 'Skip the item-by-item log. Jot one line for the week.'],
      [
        'The loss is big: a break-in, a flood, a whole shipment.',
        'Treat it as a claim. Photos, police or vendor, then insurance, before you log anything.',
      ],
      [
        'You made no profit this year.',
        'Log it anyway for the fixes and the proof, but expect little or no tax back now.',
      ],
    ],
    firm: 'Never log a loss that did not happen, and never count the same item twice.',
    numbers: [
      ['A $20 mug that cost you $9', 'You count $9. At about 28% that saves about $2.52, so you are out $6.48'],
      [
        'Insurance paid part of it',
        'Counted through cost of goods sold, the insurance money is income. Counted as a separate loss, you take off what insurance paid',
      ],
      ['Given away free, Wisconsin', 'You may owe use tax on what you paid, if you bought it without sales tax'],
    ],
    roles: {
      staff: 'Tell someone the day it happens, and keep the pieces until there is a photo.',
      lead: 'Log it before you go home.',
      manager: 'Read the list each month and fix the cause that shows up most.',
      owner: 'Bring the year’s list and your December count to your tax preparer.',
    },
    deep: [
      {
        t: 'What happened, and where it goes',
        table: [
          ['What happened', 'Where it goes', 'Watch out for'],
          [
            'A customer or kid breaks stock',
            'Log it as Damaged. It is already in cost of goods sold',
            'Do not also list it as an expense',
          ],
          [
            'The store’s own lamp or shelf breaks',
            'Repairs or supplies, with the receipt',
            'You deduct the fix, not the old lamp’s price',
          ],
          [
            'Something is stolen or just missing',
            'Log it as Stolen or missing. Also in cost of goods sold',
            'Big or provable? Police report first',
          ],
          ['Snacks go stale', 'Log them as Expired. Also in cost of goods sold', 'Buy fewer next time'],
          [
            'A box arrives damaged or short',
            'Claim it from the vendor',
            'Only what the vendor will not cover is your loss',
          ],
          [
            'You knock a price down to make it right',
            'It lowers the sale. Ring it as a discount',
            'There is no second deduction for the discount',
          ],
          ['You refund someone', 'It lowers your sales', 'Back on the shelf only if you can sell it'],
          ['Free candy, bookmarks or samples', 'Advertising, at your cost', 'Wisconsin use tax may apply'],
          [
            'Books given to a school or charity',
            'Keep the letter and ask your tax preparer',
            'It depends on whether you bought them this year or earlier',
          ],
          [
            'You take a book home to keep',
            'Not a write-off. Its cost comes out of the store’s costs',
            'Log it as Taken home. Wisconsin use tax may apply',
          ],
          [
            'The drawer is $4 short',
            'Keep the count sheet and tell the owner',
            'Your tax preparer says where it goes. Never from staff pay',
          ],
          [
            'A check bounces or a card sale is reversed',
            'If it never counted as income, there is nothing to deduct',
            'The item you lost is already in cost of goods sold',
          ],
          ['Card fees', 'An ordinary expense', 'Take it from the monthly statement'],
          ['An hour sweeping up glass', 'Your own time is not a deduction', 'Paid staff time already counts as wages'],
        ],
      },
      {
        t: 'Donated stock is the odd one',
        p: [
          'If you bought it and gave it away in the same year, its cost simply stays in cost of goods sold. There is no extra donation deduction.',
          'If it was already on your shelf last January 1, the IRS has you take it out of opening stock and claim it as a gift instead. For a one-owner store that goes on your personal return. Your preparer needs the list and the letter.',
        ],
      },
      {
        t: 'What a normal amount looks like',
        p: [
          'We could not find a trustworthy figure for a small independent shop, so compare with yourself: this month against last month, and this year against last year.',
        ],
      },
    ],
    ev: [
      [
        'Lost stock can be counted through cost of goods sold or as a separate loss, but not both.',
        'IRS Publication 547, Loss of inventory',
        P547,
        OFFICIAL,
      ],
      [
        'Stock you take for yourself or family comes out of the cost of what you bought to sell.',
        'IRS Publication 334, chapter 6',
        P334,
        OFFICIAL,
      ],
      [
        'Stock bought and donated in the same year stays in cost of goods sold. Donated stock from opening inventory comes out of it.',
        'IRS Publications 334 and 526',
        P334,
        OFFICIAL,
      ],
      [
        'On the cash method, an amount you never received or counted as income is not a bad debt deduction.',
        'IRS Publication 334, Bad debts',
        P334,
        OFFICIAL,
      ],
      [
        'Wisconsin use tax can apply when you buy something without sales tax and then use it or give it away.',
        'Wisconsin Department of Revenue, Publication 201',
        WI201,
        OFFICIAL,
      ],
    ],
    links: [
      ['Log a loss', '#/taxlog'],
      ['A customer or a kid breaks something', '#/lesson/custbroke'],
      ['Shrink: where stock disappears', '#/lesson/shrink'],
      ['Write-offs: what they really save', '#/lesson/writeoffs'],
    ],
    pro: 'Your tax preparer once a year for donated stock, use tax and anything over a few hundred dollars.',
    advice: [
      'Logging the same day, and reading the list once a month, are common bookkeeping habits.',
      'The 28% is an example rate for a one-owner Wisconsin store. Yours can differ.',
    ],
    unsure: [
      'The IRS pages we read do not name a line for a short cash drawer. Ask your preparer and do it the same way every year.',
      'Checked against the IRS booklets for 2025 returns. Check again when the 2026 booklets come out.',
    ],
    exec: [
      'Your cost, not the price.',
      'Count it once.',
      'Log it the same day.',
      'Ask who else should pay.',
      'Same loss three times? Fix it.',
    ],
    simple: [
      'Take a photo.',
      'Write what it was and what the store paid for it.',
      'Pick the reason.',
      'Lower the count in Shopify.',
      'Count all stock in December.',
    ],
  });
  // This is the lesson for the write-off form itself, so it is the one that screen offers first.
  B.learnAt.taxlog = ['smalllosses', ...(B.learnAt.taxlog || [])];

  // Cold opens (sitcom.js). Each picture shows the step it teaches. The child is Augustus's granddaughter, and she has no
  // name yet: that is Christian's pick.
  const SC = window.SSSitcomData;
  if (!SC) return;
  function scene(id, ep, trope, { src, numbers, ...rest }) {
    const art = `sitcom-${id}-1`;
    numbers.src = [[src[0], B.lessons[id].ev[src[1]][2]]];
    SC.SCENES['lesson:' + id] = { ep, trope, scenes: [{ at: 'now', title: 'Cold open', art, ...rest, numbers }] };
    if (!SC.ART.includes(art) && !SC.PENDING.includes(art)) SC.PENDING.push(art);
  }

  scene('kidsbusy', 'The Inspector', 'The kid who runs the place', {
    feel: {
      sam: 'crouched to a small child’s height, holding out a card and a pencil like an official badge',
      walt: 'relieved: leaning on the counter while Augustus finally gets to read',
    },
    say: [
      ['sam', 'Inspector, I need five things found. Can you do it?', 30],
      ['walt', 'She was about to inspect the glass shelf.', 72],
    ],
    numbers: {
      head: 'Ask kids what they want in a store, and it is a little mission.',
      unit: 'children',
      rows: [['plain', 'Interviews with children aged 4 to 7', 120]],
      note: 'One study in Hungary. It asked children what they wanted. It did not measure sales.',
    },
    src: ['Deli-Gray, Matura & Árva, 2014', 0],
    learn:
      "Sam's rule: ask the grown-up, then give the child one small job, because a busy child leaves the glass alone.",
    step: 3,
  });

  scene('kidsalone', 'Who Are You Here With?', 'The unexpected guest', {
    feel: {
      june: 'warm and calm: on the phone at the counter, a small child reading on the chair in front of it',
      sam: 'worried: holding his car keys',
    },
    say: [
      ['sam', 'I could just run her home.', 28],
      ['june', "Kind thought. We never drive a kid. Let's call her grandpa.", 70],
    ],
    numbers: {
      head: 'One Wisconsin library waits this long past closing, then calls the police.',
      unit: 'minutes',
      rows: [['plain', 'Longest wait', 15]],
      note: 'A library’s own policy, not a law. Your store picks its own number.',
    },
    src: ['Prairie du Chien library policy', 2],
    learn:
      "June's rule: keep a little one in sight and call their grown-up, because a ride home is never yours to give.",
    step: 2,
  });

  scene('custbroke', 'Bull in the Mug Shop', 'The crash from the next aisle', {
    feel: {
      walt: 'gentle: broom in hand, one palm out to say it is all right',
      margot: 'quietly pleased: showing the height of the low shelf with one flat hand',
    },
    say: [
      ['walt', 'Is everybody OK? Accidents happen.', 32],
      ['margot', "It cost you nine dollars. That shelf is at a five-year-old's elbow.", 72],
    ],
    numbers: {
      head: 'A $20 mug that cost the store $9',
      unit: '$',
      rows: [
        ['bad', 'What it cost you', 9],
        ['good', 'Tax saved, at about 28%', 2.52],
        ['bad', 'What you are out', 6.48],
      ],
      note: 'You count your cost, not the price, and only once.',
    },
    src: ['IRS Publication 547', 2],
    learn: "Margot's rule: be kind about the mug, then move the shelf, because the next elbow is on its way.",
    step: 2,
  });

  scene('smalllosses', 'The Shoebox of Sorrows', 'The box nobody opens', {
    feel: {
      walt: 'sheepish: holding out a shoebox with a cracked mug, a stale snack and a bent book',
      margot: 'kind but firm: one open hand, a sheet of plain bars in the other',
    },
    say: [
      ['walt', 'The mug was twenty dollars. I wrote it off twice.', 30],
      ['margot', 'It cost you nine. And once is plenty.', 72],
    ],
    numbers: {
      head: 'The same mug, counted two ways',
      unit: '$',
      rows: [
        ['bad', "Walt's way: the price, twice", 40],
        ['good', 'The right way: your cost, once', 9],
      ],
      note: 'The IRS lets you count lost stock through cost of goods sold or as a separate loss, never both.',
    },
    src: ['IRS Publication 547', 0],
    learn: "Margot's rule: log what you paid, the day it happens, in one place, because a loss only counts once.",
    step: 1,
  });
})();
