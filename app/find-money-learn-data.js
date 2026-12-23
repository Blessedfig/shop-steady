// "Finding money for your store": four short lessons, each opened by a comic still, for Money near you (#/findmoney),
// the walk-through (#/moneypath) and the application (#/moneyapp). Same shape as capital-data.js.
// Every fact was read on its own page on CHECKED. PURPOSE RULE: each picture and joke shows the lesson's one step.
(function () {
  const B = window.SSBasicsData,
    A = window.SSApp;
  if (!B) return;
  const CHECKED = '2026-12-22';
  const SBA = 'https://www.sba.gov/loans/additional-funding-opportunities/grants/',
    FTC = 'https://consumer.ftc.gov/articles/government-grant-scams',
    SBDG = 'https://wedc.org/programs/small-business-development-grant/',
    MATCH = 'https://www.miplace.org/small-business/match-on-main/',
    SBDC = 'https://americassbdc.org/find-your-sbdc/',
    FACADE = 'https://langladecountyedc.org/wp-content/uploads/2012/06/Official-Guidelines-and-application-Rev6.pdf';

  const L = {
    whomoney: {
      ch: 'capital',
      ic: '🧭',
      t: 'Who really has the money',
      min: 3,
      who: 'owner',
      now: 'You heard there’s money out there for small towns. There is. The trick is knowing whose phone to ring.',
      tip: 'Start close to home. Call your county’s economic development office before you call anyone in the capital.',
      short: [
        'Federal and state money rarely goes straight to a store. It goes to a county, a city or a local group, and they hand it out in smaller pieces. Wisconsin’s small business grant works this way: the state gives $50,000 to $250,000 to a local group, and stores apply to that group.',
        'So the person to know is the one down the road. They know what’s open, what’s run out, and what’s coming next month.',
      ],
      steps: [
        { t: 'Open Money near you and type your town.', href: '#/findmoney' },
        'Call the first person on the list. Read the script if you’re nervous.',
        'Ask what’s open, what’s left, and who else to call.',
        'Write down what they said, and set a day to call back.',
        'Book a free hour with a Small Business Development Center adviser.',
      ],
      numbers: [
        ['What Wisconsin gives one local group to pass on', '$50,000 to $250,000'],
        ['What an SBDC adviser costs you', '$0'],
        ['Grants the SBA gives to start or grow a store', 'None'],
      ],
      roles: {
        owner: 'Make the first call yourself. They’re deciding whether to back a person.',
        manager: 'You can make the list and take the notes. Let the owner make the ask.',
      },
      deep: [
        {
          t: 'Who’s who',
          list: [
            'County economic development office: local loan funds and storefront grants.',
            'City hall: downtown districts and building programs.',
            'Regional council: loan funds shared by several counties.',
            'State office: sends money to the groups above.',
            'Small Business Development Center: free help applying.',
            'Community lenders: small loans when a bank says no.',
          ],
        },
      ],
      ev: [
        [
          'Wisconsin’s Small Business Development Grant goes to local groups, which pass it on to small businesses.',
          'Wisconsin Economic Development Corporation',
          SBDG,
          'strong',
        ],
        ['SBDC advice is no-cost.', 'America’s SBDC', SBDC, 'strong'],
      ],
      links: [
        ['Money near you', '#/findmoney'],
        ['Step by step', '#/moneypath'],
      ],
      sources: [SBDG, SBDC, SBA],
      unsure: ['Every county is set up a little differently. If yours has no development office, start at city hall.'],
    },

    grantreal: {
      ch: 'capital',
      ic: '🎁',
      t: 'What “free money” really costs',
      min: 3,
      who: 'owner',
      now: 'A grant never has to be paid back. That doesn’t mean it’s free, or fast.',
      tip: 'Before you apply, ask: how much do I have to spend first, and when do I get paid back?',
      short: [
        'Many store grants pay you back after the work is done, and only part of the bill. That’s called a match. With a half-and-half grant on a $10,000 project, you pay the whole $10,000 first. Then they send you $5,000.',
        'It usually counts as income, so some goes to tax. It can still be a great deal. Just know the real number before you say yes.',
      ],
      steps: [
        { t: 'Open a program and move the Net effect slider.', href: '#/opps' },
        'Find the cash you need up front.',
        'Ask when they pay you back.',
        'Wait for the yes in writing before you spend a dollar.',
        'Keep every receipt.',
      ],
      numbers: [
        ['Your project', '$10,000'],
        ['You pay first', '$10,000'],
        ['A half-and-half grant sends back', '$5,000'],
        ['Tax on it, at 28%', 'About $1,400'],
        ['What it really leaves you', 'About $3,600'],
      ],
      roles: {
        owner: 'If you can’t cover the bill while you wait, ask about a short loan first, or do a smaller project.',
      },
      deep: [
        {
          t: 'Words you’ll hear',
          list: [
            'Match: your share. “One to one” means your dollar for each of theirs.',
            'Reimbursement: you pay first, they pay you back.',
            'In-kind: work or space you give in place of cash. Only some grants count it.',
            'Forgivable loan: a loan you don’t pay back if you keep your promises, like staying open five years.',
          ],
        },
        {
          t: 'Don’t start early',
          p: [
            'Work begun before the yes often doesn’t count. That can mean even a deposit to the contractor. When in doubt, ask in an email so you have the answer in writing.',
          ],
        },
      ],
      ev: [
        [
          'Michigan’s Match on Main pays the store back after it spends, up to $25,000.',
          'Michigan Economic Development Corporation',
          MATCH,
          'strong',
        ],
        [
          'A Wisconsin downtown storefront program pays $1 for each $3 spent and wants approval before work starts.',
          'Langlade County Economic Development Corporation',
          FACADE,
          'strong',
        ],
      ],
      links: [
        ['Grants and loans that fit', '#/opps'],
        ['Compare loans', '#/loanready'],
      ],
      sources: [MATCH, FACADE],
      unsure: [
        'Tax depends on your store. The 28% here is an example (12% federal, 4.4% Wisconsin, plus self-employment tax), so ask your accountant.',
      ],
    },

    grantapp: {
      ch: 'capital',
      ic: '✍️',
      t: 'Write an application people say yes to',
      min: 4,
      who: 'owner',
      now: 'You’re not writing for a professor. You’re writing for a busy person with a stack of these and a score sheet.',
      tip: 'Answer the question they asked, in plain words, with one real number.',
      short: [
        'Good applications are easy to score. They say what’s wrong, what you’ll do, what it costs, and what the town gets. Every answer has a number a stranger could check.',
        '“We need new windows” is a wish. “The windows leak, and it costs us $90 a month in heat” is a reason.',
      ],
      steps: [
        { t: 'Open the application and name your project.', href: '#/moneyapp' },
        'Put a number in “Why does this matter?”',
        'List each thing you’ll buy and what it costs.',
        'Fix what the checker points out.',
        'Ask your free adviser to read it before you send it.',
      ],
      numbers: [
        ['A wish', '“We need new windows.”'],
        ['A reason', '“They leak. It costs us $90 a month.”'],
      ],
      roles: {
        owner: 'Read it out loud. Anywhere you stumble, make it shorter.',
        manager: 'Collect the numbers: the bills, the bids, how many people come in on a Saturday.',
      },
      deep: [
        {
          t: 'What the reader is asking',
          list: [
            'Is this what our money is for?',
            'Will they really do it?',
            'Do the numbers add up?',
            'What does our town get?',
            'Would I be proud to show this one off?',
          ],
        },
        {
          t: 'If they say no',
          p: [
            'Ask what would have made it a yes. Fix that, then ask when the next round opens. You keep everything you wrote, so the second one takes an hour.',
          ],
        },
      ],
      ev: [],
      links: [
        ['Write your application', '#/moneyapp'],
        ['Business plan', '#/bizplan'],
      ],
      sources: [SBDC, SBDG],
      unsure: [
        'This is common practice, not a proven formula. When a program prints its own scoring list, follow that instead.',
      ],
    },

    grantscam: {
      ch: 'capital',
      ic: '🚩',
      t: 'Spot a fake grant',
      min: 2,
      who: 'owner',
      now: '“Congratulations! You’ve been chosen for a government grant.” You didn’t apply. That’s the whole clue.',
      tip: 'If you have to pay to get it, it isn’t a grant.',
      short: [
        'The government doesn’t call, text, email or message you out of the blue to offer a grant. Anyone who does wants your money or your bank details.',
        'Fakes look good. They use real agency names, seals and a caller ID that says Washington. Hang up, then find the agency’s number yourself.',
      ],
      steps: [
        'Don’t click, and don’t call the number they gave you.',
        'Ask yourself: did I apply for this?',
        'Never pay a fee, buy a gift card or give out your bank login.',
        'Check the only free list of federal grants, at grants.gov.',
        'Report it at ReportFraud.ftc.gov.',
      ],
      numbers: [
        ['Fee for a real government grant', '$0'],
        ['Real emails from the SBA end in', '@sba.gov'],
      ],
      roles: {
        owner: 'Tell your staff: nobody gives out store bank details on the phone, however official it sounds.',
        manager: 'Take a name and a number, say the owner will call back, and hang up.',
        staff: 'You can’t get in trouble for hanging up on a prize.',
      },
      deep: [
        {
          t: 'The usual lines',
          list: [
            '“You’ve been selected.”',
            '“There’s a small processing fee.”',
            '“It has to be today.”',
            '“We need your bank login to deposit it.”',
            '“Buy the full grant list for $49.” It’s free.',
          ],
        },
      ],
      ev: [
        [
          'The government won’t contact you out of the blue about a grant, and a real one never asks for payment.',
          'Federal Trade Commission',
          FTC,
          'strong',
        ],
        [
          'The SBA doesn’t give grants for starting or growing a business.',
          'U.S. Small Business Administration',
          SBA,
          'strong',
        ],
      ],
      links: [
        ['Real people near you', '#/findmoney'],
        ['Step by step', '#/moneypath'],
      ],
      sources: [FTC, SBA],
      unsure: [],
    },
  };

  const VOICE = {
    whomoney: ['june', 'The best funding database in this county is named Carol, and she picks up on the second ring.'],
    grantreal: ['augustus', 'I’ve been given free money twice. I could only afford it once.'],
    grantapp: ['margot', 'Give me one number I can check. I’ll forgive a great deal of spelling for one number.'],
    grantscam: ['roscoe', 'Real government money makes you fill out forms until you cry. If it’s easy, it’s a crook.'],
  };
  const WORDS = { strong: 'strong evidence', some: 'some evidence' };
  Object.entries(L).forEach(([k, l]) => {
    l.id = k;
    l.checked = CHECKED;
    l.gem = l.tip;
    l.mentor = { lead: VOICE[k][0], say: VOICE[k][1], add: null };
    if (l.ev.length)
      l.deep.push({
        t: 'The research behind it',
        list: l.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + WORDS[st] + ')'),
      });
    B.lessons[k] = l;
  });

  window.SSBackroomLearn = Object.assign(window.SSBackroomLearn || {}, {
    'lesson:whomoney': {
      exec: [
        'State and federal money mostly reaches stores through a local office.',
        'Call the county first, then the city, the region and the state.',
        'An SBDC adviser helps you apply for free.',
      ],
      simple: [
        { t: 'Open Money near you.' },
        { t: 'Type your town.' },
        { t: 'Call the first person.' },
        { t: 'Write down what they said.' },
      ],
    },
    'lesson:grantreal': {
      exec: [
        'Most store grants pay part of the bill, after you’ve paid it.',
        'It usually counts as income.',
        'Don’t spend before you have the yes in writing.',
      ],
      simple: [
        { t: 'Ask how much you pay first.' },
        { t: 'Ask when they pay you back.' },
        { t: 'Wait for the yes in writing.' },
        { t: 'Keep every receipt.' },
      ],
    },
    'lesson:grantapp': {
      exec: [
        'Say what’s wrong, what you’ll do, what it costs and what the town gets.',
        'Put a number in every answer.',
        'Have an adviser read it first.',
      ],
      simple: [
        { t: 'Name the project.' },
        { t: 'Put in one real number.' },
        { t: 'List what it costs.' },
        { t: 'Fix what the checker says.' },
        { t: 'Send it a week early.' },
      ],
    },
    'lesson:grantscam': {
      exec: [
        'A grant you didn’t apply for is a scam.',
        'Real grants never charge a fee.',
        'Look up the agency’s number yourself.',
      ],
      simple: [
        { t: 'Did you apply? If not, hang up.' },
        { t: 'Never pay a fee.' },
        { t: 'Never share a bank login.' },
        { t: 'Tell the owner.' },
      ],
    },
  });

  // Cold opens. Each picture is scripted in app/art/guides/prompts.json; ids wait in PENDING (sitcom-data.js) until the
  // drawing passes the picture check.
  const SC = window.SSSitcomData;
  if (SC)
    Object.assign(SC.SCENES, {
      'lesson:whomoney': {
        ep: 'On Hold',
        trope: 'The wrong phone call',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-whomoney-1',
            feel: {
              walt: 'worn out: slumped on the counter, phone to his ear, chin in his other hand',
              june: 'amused: beside him, arm raised with an open palm toward the front window, at the shops across the street',
            },
            say: [
              ['walt', 'I’ve been on hold with Washington for two hours.', 37],
              ['june', 'Walt. The grant lady works across the street.', 66],
              ['walt', 'I’m ninth in line, June. I’ve put in the time.', 37],
            ],
            numbers: {
              head: 'What one Wisconsin grant hands to a local group, to pass on to stores.',
              rows: [
                ['good', 'The most a local group can get', 250000],
                ['plain', 'The least', 50000],
              ],
              note: 'The store applies to the local group, never to the state.',
              src: [['WEDC: Small Business Development Grant', SBDG]],
            },
            learn: 'Call the closest office first. That’s where the money for stores ends up.',
            step: 2,
          },
        ],
      },
      'lesson:grantreal': {
        ep: 'Free Money',
        trope: 'The too-good deal',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-grantreal-1',
            feel: {
              walt: 'overjoyed: in wingback L, waving a letter in one hand',
              augustus: 'deadpan: in wingback R, glass in hand, one eyebrow up',
            },
            say: [
              ['walt', 'Five thousand dollars, Augustus. Free!', 32],
              ['augustus', 'You spend ten. In the spring, they mail you five.', 79],
              ['walt', 'So I’ll be rich by spring.', 32],
            ],
            numbers: {
              head: 'A half-and-half grant on a $10,000 project.',
              rows: [
                ['bad', 'You pay first', 10000],
                ['good', 'They send back', 5000],
                ['plain', 'Left after tax, at 28%', 3600],
              ],
              note: 'Example. Tax depends on your store.',
            },
            learn: 'Ask how much you pay first, and when they pay you back.',
            step: 2,
          },
        ],
      },
      'lesson:grantapp': {
        ep: 'It Just Does',
        trope: 'The essay question',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-grantapp-1',
            feel: {
              margot: 'patient but firm: behind her desk, holding up one sheet of paper',
              walt: 'proud, not getting it: in the guest chair, hands folded on his lap',
            },
            say: [
              ['margot', 'Why does it matter? You wrote, “It just does.” Put a number in it.', 32],
              ['walt', 'It just does, twice.', 76],
            ],
            numbers: {
              head: 'The same leaky windows, with a number in it.',
              rows: [
                ['bad', 'Heat lost in one month', 90],
                ['bad', 'Heat lost over a six-month winter', 540],
              ],
              note: 'Example. Your own heating bill is the number to use.',
            },
            learn: 'Put one real number in every answer.',
            step: 2,
          },
        ],
      },
      'lesson:grantscam': {
        ep: 'Congratulations!',
        trope: 'The big prize',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-grantscam-1',
            feel: {
              sam: 'thrilled: standing, holding out his phone to show the screen',
              roscoe: 'pained: behind his desk, one hand over his eyes',
            },
            say: [
              ['sam', 'We won a government grant! They just need a $200 fee.', 71],
              ['roscoe', 'Kid, did we apply for one?', 42],
              ['sam', 'No! That’s how good we are!', 71],
            ],
            numbers: {
              head: 'What it costs to be given a government grant.',
              rows: [
                ['good', 'A real one', 0],
                ['bad', 'The one on Sam’s phone', 200],
              ],
              note: 'The FTC says a real government grant never asks for a payment.',
              src: [['FTC: Government grant scams', FTC]],
            },
            learn: 'Didn’t apply? Then you didn’t win. Never pay a fee for a grant.',
            step: 2,
          },
        ],
      },
    });

  // Evidence records for evidence-data.js, graded like every other lesson's sources. Same field order as capital-data.js:
  // [id, topic, claim, src, url, year, design, n, effect, grade, fit, seen, uses]
  const official = (id, claim, src, url, effect, uses) => [
    id,
    'findmoney',
    claim,
    src,
    url,
    2026,
    'Official agency page',
    'n/a',
    effect,
    'official',
    'direct',
    'page, Dec 22 2026',
    uses,
  ];
  const ROWS = [
    official(
      'fm-sbdg',
      'Wisconsin’s Small Business Development Grant gives $50,000 to $250,000 to local groups, which pass it on to small businesses.',
      'Wisconsin Economic Development Corporation',
      SBDG,
      '$50,000 to $250,000 to each local group',
      'lesson:whomoney lesson:grantapp screen:findmoney',
    ),
    official(
      'fm-sbdc',
      'Small Business Development Centers give no-cost advice to small business owners.',
      'America’s SBDC',
      SBDC,
      'No cost',
      'lesson:whomoney lesson:grantapp screen:findmoney',
    ),
    official(
      'fm-sbagrants',
      'SBA does not provide grants for starting and expanding a business.',
      'U.S. Small Business Administration, Grants',
      SBA,
      'None for starting or growing',
      'lesson:whomoney lesson:grantscam',
    ),
    official(
      'fm-ftc',
      'The government won’t contact you out of the blue about grants, and real government grants never require a payment.',
      'Federal Trade Commission, Government grant scams',
      FTC,
      '$0 fee',
      'lesson:grantscam screen:moneypath',
    ),
    official(
      'fm-match',
      'Match on Main pays back up to $25,000 of a store’s project; the community applies.',
      'Michigan Economic Development Corporation, Match on Main',
      MATCH,
      'Up to $25,000, paid back after',
      'lesson:grantreal',
    ),
    official(
      'fm-facade',
      'A downtown façade program pays $1 for each $3 spent, up to $3,000, and wants approval before work starts.',
      'Langlade County Economic Development Corporation, façade guidelines',
      FACADE,
      '$1 for each $3',
      'lesson:grantreal',
    ),
  ];
  const links = {
    'lesson:whomoney': {
      kind: 'fact',
      ids: ['fm-sbdg', 'fm-sbdc', 'fm-sbagrants'],
      note: 'How state money reaches stores is one Wisconsin program read closely; other states differ in the details.',
    },
    'lesson:grantreal': {
      kind: 'fact',
      ids: ['fm-match', 'fm-facade'],
      note: 'Two programs’ own rules. The tax line is an example, not advice.',
    },
    'lesson:grantapp': {
      kind: 'fact',
      ids: ['fm-sbdc', 'fm-sbdg'],
      note: 'The writing advice is common practice. We found no study that measured it for small-store grants.',
    },
    'lesson:grantscam': { kind: 'fact', ids: ['fm-ftc', 'fm-sbagrants'], note: 'Straight from the two agencies.' },
  };
  window.SSFindMoneyLearn = {
    rows: ROWS,
    links,
    topic: { findmoney: { n: ROWS.length, t: 'Finding grants and loans', report: '', checked: CHECKED } },
  };

  B.learnAt = Object.assign(B.learnAt || {}, {
    findmoney: ['whomoney', 'grantscam', 'grantreal'],
    moneypath: ['grantreal', 'whomoney', 'grantapp', 'grantscam'],
    moneyapp: ['grantapp', 'grantreal'],
    moneyprint: ['grantapp'],
    opps: ['grantreal', 'whomoney', 'help'],
    opp: ['grantreal', 'grantapp', 'help'],
  });
  const HELP = {
    findmoney:
      'Type your town and pick it from the list. You’ll see who to call, closest first. Tap the number to call, then write down what they said. Set a call-back date and it shows on Today.',
    moneypath:
      'Seven steps, one open at a time. Do what it says, tick Done, and the next one opens. You can stop and come back any time.',
    moneyapp:
      'Pick what you’re applying for, or leave it on “Not sure yet.” Answer each question and list what it costs. The box near the bottom tells you what’s still missing. Nothing gets sent from here.',
    moneyprint:
      'The finished copy. Print it, or save it as a PDF from the print box. Anything you haven’t answered says “to follow.”',
  };
  const add = () => {
    if (A && A.addScreenTips) A.addScreenTips(HELP);
  };
  if (A && A.afterAll) A.afterAll(add);
  else add();
})();
