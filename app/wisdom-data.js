// Eleven lessons for the judgment calls an owner makes (Christian, Dec 25 2026: "we probably need some new lessons",
// drawn from the Peterson Academy psychology and business lectures, plus staff theft from the app review). DRAFTS until
// he has read them. Same lesson fields as neighbors-data.js, plus `counter` and `firm` (counter-rules-data.js).
//   - Own words only: no transcript, slide or long passage.
//   - "A lecturer said it" is never the reason for a line (Christian, Dec 25). Each fact rests on its own study or
//     official page in `ev`. Everything else is listed in `advice` and shown as general advice, not research.
//   - Study records (grade, how far each carries to a small store) are in evidence-data.js.
(function () {
  const B = window.SSBasicsData;
  if (!B) return;
  const LAW = 'https://www.dwd.wisconsin.gov/er/laborstandards/wages.htm';
  const DEDUCT = 'https://dwd.wisconsin.gov/er/laborstandards/wagededuction.htm';
  const ANGER = 'https://www.psychologicalscience.org/journals/psychological-science/0956797621994770/';
  const SOLID = 'strong evidence',
    SOME = 'some evidence',
    OFFICIAL = 'official rule';

  window.SSShiftLearn = window.SSShiftLearn || {};
  B.learnAt = B.learnAt || {};
  // Files a lesson under its id: its source list, "The research behind it", the quick tips and the simple steps.
  function add({ exec, simple, at, advice, ...lesson }) {
    lesson.min = lesson.min || 3;
    lesson.who = 'manager';
    lesson.checked = '2026-12-25';
    lesson.sources = lesson.ev.map(e => e[2]);
    lesson.deep = lesson.deep || [];
    lesson.deep.push({
      t: 'The research behind it',
      list: lesson.ev.map(([finding, who, , strength]) => `${finding} (${who}; ${strength})`),
    });
    lesson.deep.push({ t: 'General advice, not research', list: advice });
    B.lessons[lesson.id] = lesson;
    window.SSShiftLearn['lesson:' + lesson.id] = { exec, simple: simple.map(t => ({ t })) };
    (at || []).forEach(view => {
      B.learnAt[view] = [...(B.learnAt[view] || []), lesson.id];
    });
  }

  add({
    id: 'paidfirst',
    ch: 'choose',
    ic: '💵',
    t: 'Will they really pay for it?',
    at: ['buybudget'],
    gem: 'Before you stock something new, get five people to put money down or name a date.',
    now: 'People say "I\'d buy that" and mean it kindly. If they never come back, you own the stock.',
    tip: 'Next time someone says you should carry something, ask, "Want me to order you one?"',
    short: [
      'A kind word costs nothing, so it tells you very little. A deposit, a preorder or a date on the calendar costs something, so it tells you a lot.',
      'Your own sales beat both. If something like it already sells here, trust that first.',
    ],
    steps: [
      'Write down what you want to try and what the smallest order would cost you.',
      'Pick a goal before you ask anyone. Five firm yeses is a fair start.',
      'Ask for something real: a deposit, a preorder, or "Which day will you pick it up?"',
      'Keep two lists. Firm yeses go on one, "sounds nice" goes on the other.',
      'Goal met? Order close to what people paid for. Goal missed? Order one or two, or skip it.',
    ],
    firm: "If you don't order it, give every deposit back in full, right away.",
    counter: [
      ['It already sells for you.', 'Skip the asking and reorder from your own sales.'],
      [
        'It costs very little and you can send it back.',
        'Put a few on the shelf for a month. The shelf will tell you more than people will.',
      ],
      [
        "It's so new that people can't picture it.",
        'Show them one. Borrow a sample or make a small batch, then ask for the order.',
      ],
    ],
    roles: {
      staff: 'When a customer asks for something new, ask if they want one ordered. Write down their name and answer.',
      lead: 'Keep the firm yeses apart from the "sounds nice" list.',
      manager: 'Bring the owner names and deposits, not a feeling that people want it.',
      owner: "Test your own favorite ideas the hardest. Those are the ones you'll want to excuse.",
    },
    deep: [
      {
        t: 'Words that get a real answer',
        list: [
          '"I can order you one today. It\'s $5 down."',
          '"If I bring this in by the first, would you want me to hold one for you?"',
          '"What did you pay for the last one you bought, and where?"',
        ],
      },
    ],
    ev: [
      [
        'Across 77 studies, people said they would pay about 21% more than they really did, and the gap was wider for specialty goods.',
        'Schmidt & Bijmolt, 2020',
        'https://link.springer.com/article/10.1007/s11747-019-00666-6',
        SOLID,
      ],
    ],
    links: [
      ['Buying budget', '#/buybudget'],
      ['Who the store is for', '#/lesson/whofor'],
    ],
    advice: [
      'Asking for a deposit or a date, and five yeses as the goal, are our rules of thumb.',
      "Trusting your own sales over what people say is common sense. We didn't look for a study of it.",
    ],
    unsure: ['The studies measured price, not whether people came back to buy.'],
    exec: [
      'A nice word is not a sale.',
      'Ask for a deposit or a date.',
      'Set your goal before you ask.',
      'Missed it? Order one or two, or skip it.',
    ],
    simple: [
      'Pick one new thing to sell.',
      'Ask five people to pay a small part now.',
      'Write down who paid.',
      'If five pay, order it.',
      'If not, do not order a lot.',
    ],
  });

  add({
    id: 'slowmonth',
    ch: 'choose',
    ic: '🌨️',
    t: "A slow month: what it is and what it isn't",
    at: ['compare'],
    gem: 'Compare with the same month last year before you decide what a slow month means.',
    now: 'A normal dip can feel like the town turning on you. A real problem can look like a normal dip. The two need different answers.',
    tip: 'Look up this month last year before you change anything.',
    short: [
      'Most stores have a season. Bookstores have a very big one, and February is nowhere near December.',
      "Last month is the wrong thing to compare with. Last year's same month is a fair test, and so is the shop next door.",
    ],
    steps: [
      'Put this month next to the same month last year.',
      'Ask two other shops whether they were slow too.',
      'Check the plain causes: your hours, the weather, road work, your online listing, new reviews, empty shelves.',
      'Ask one person you trust, "Have you heard anything about the store?"',
      'Down only because of the season? Hold your spending steady and wait it out. Down for another reason? Fix that one thing this week.',
    ],
    counter: [
      ["You're down on last year and other shops aren't.", "Don't wait for spring. Look for the cause this week."],
      [
        'The store is less than a year old.',
        'You have no last year yet. Ask shops nearby how their months go, and write yours down.',
      ],
      [
        "You can't cover rent, payroll or tax this month.",
        'The reason can wait. Call the people you owe before the due date and work out a plan.',
      ],
    ],
    roles: {
      staff: 'A quiet day is a good day to clean, count and learn. Pass on what customers say about the store.',
      lead: 'Write down anything that kept people away: snow, road work, a big game.',
      manager: 'Bring the owner the same month last year, not last month.',
      owner: 'Look at the numbers before you ask who is upset with you.',
    },
    numbers: [['U.S. bookstore sales, December to February', 'Down 45% to 49% in each of the last three winters']],
    ev: [
      [
        'U.S. bookstore sales fell 45% to 49% from December to February in each of the last three winters.',
        'U.S. Census Bureau numbers, from the St. Louis Fed',
        'https://fred.stlouisfed.org/data/MRTSSM451211USN',
        'official count',
      ],
    ],
    links: [
      ['How you compare', '#/compare'],
      ['Can I pay my bills?', '#/cashflow'],
      ['Circles, rumors and your time', '#/lesson/circles'],
    ],
    advice: [
      'The list of plain causes, asking two other shops and asking someone you trust are common sense, not a tested checklist.',
    ],
    unsure: [
      'The numbers are for bookstores across the whole country, and other kinds of stores have other seasons. Your own last year is better.',
    ],
    exec: [
      'Compare with last year, not last month.',
      'Ask two other shops.',
      'Check hours, listing, reviews and stock.',
      "Down on last year when others aren't? Act this week.",
    ],
    simple: [
      'Find your sales for this month last year.',
      'Look at this month. Is it lower?',
      'Ask two other shops if they are slow too.',
      'Check your hours and your listing online.',
      'If only you are slow, find out why this week.',
    ],
  });

  add({
    id: 'lettinggo',
    ch: 'people',
    ic: '⚖️',
    t: 'Before you let someone go, check the facts',
    min: 5,
    at: ['hr'],
    gem: 'Check each complaint against the records and hear their side before you decide.',
    now: "A wrong firing costs you a good worker, and it can cost you a claim. Being sure isn't the same as having checked.",
    tip: 'Thinking about letting someone go? Write the reasons down today, and check each one tomorrow.',
    short: [
      'Complaints often reach you through one person. The schedule, the sales and the messages may say something else.',
      'If it is time, do it in a short, private talk with the real reason. In one large study, people who got a full reason filed far fewer claims than people who got none.',
    ],
    steps: [
      'Write each complaint on its own line, with a date.',
      "Check each line against the schedule, the sales or the messages. Cross out what you can't back up.",
      'Tell them what you found and ask for their side. Then stop talking and listen.',
      'Ask yourself: did they know the rule, and have I treated others the same way?',
      'Can it be fixed? Say what has to change and by what date, and write it down.',
      'If not, plan the talk: private, short, near the end of a shift, with one other manager there if you have one.',
      'Say the real reason once. Tell them when the last check comes and how to return keys.',
      { t: 'Write down what was said, and file it that day.', href: '#/hr' },
    ],
    firm: 'Never let someone go for getting hurt, taking leave they have a right to, reporting a problem, or who they are.',
    counter: [
      ['Someone is in danger, or you saw them steal.', 'Send them home right away. Then check the facts and decide.'],
      [
        'They just got hurt, asked for leave or filed a complaint.',
        "Call an employment lawyer before you do anything. The timing can look like payback even when it isn't.",
      ],
      ['They get angry when you ask.', "Don't take anger as proof. Give them a day, then go back to the records."],
      [
        'There is no work for them, and they did nothing wrong.',
        'Say exactly that. Offer a reference, and tell them they can file for unemployment.',
      ],
    ],
    roles: {
      staff: 'If you hear why someone left, keep it to yourself.',
      lead: 'Write down what you saw and when. Leave out what you think it means.',
      manager: 'Bring dates and records to the owner. Never promise or threaten a firing by yourself.',
      owner: 'You make the call and you give the news. Tell the team only that the person no longer works here.',
    },
    pro: 'Talk to an employment lawyer first if the person was hurt, on leave, pregnant, has a disability you know about, or complained about pay or safety.',
    deep: [
      {
        t: 'What to say',
        list: [
          'Open: "I have hard news. Today is your last day."',
          'Reason: "You were more than 30 minutes late nine times since October, and we talked about it twice."',
          'Close: "Your last check comes on the regular payday. Here is how to reach me about it."',
          'Don\'t argue, joke or say "I know how you feel." If they push back, say, "I understand. The decision is made."',
        ],
      },
      {
        t: 'The last check in Wisconsin',
        p: [
          "It is due by the regular payday for that pay period. You can't hold it back until keys or uniforms come home. Other states can be faster, so look up yours.",
        ],
      },
    ],
    ev: [
      [
        'Among 996 Ohio workers who were fired or laid off, 20.3% of those given no explanation filed a claim, against 1.7% of those given a full one.',
        'Lind, Greenberg, Scott & Welchans, 2000 (figures from the Ohio State summary)',
        'https://news.osu.edu/bad-treatment-at-termination---/',
        SOME,
      ],
      [
        'In six studies, people took an angry denial as a sign of guilt, but the wrongly accused were the angrier ones.',
        'DeCelles, Adams, Howe & John, Psychological Science, 2021',
        ANGER,
        SOME,
      ],
      [
        'In Wisconsin the last pay is due by the regular payday.',
        'Wisconsin Department of Workforce Development',
        LAW,
        OFFICIAL,
      ],
    ],
    links: [
      ['HR files', '#/hr'],
      ['Plan the meeting', '#/meetings'],
      ['If someone tells you about a disability', '#/lesson/disclose'],
      ['Money or stock is missing', '#/lesson/staffmissing'],
    ],
    advice: [
      'Checking each complaint line by line, a short talk, the words to say and the time of day are common practice.',
    ],
    unsure: [
      "The Ohio study is from the 1990s and can't prove that explaining is what kept claims down.",
      'This is not legal advice.',
    ],
    exec: [
      'One complaint per line, with a date.',
      'Check each one against the records.',
      'Hear their side.',
      'Private, short, the real reason once.',
      'Hurt, on leave or complained? Lawyer first.',
    ],
    simple: [
      'Write down each problem and the date.',
      'Look at the schedule and messages. Is it true?',
      'Ask the person what happened.',
      'If it can be fixed, say what must change.',
      'If not, meet in private. Say the real reason.',
      'Pay the last check on time.',
    ],
  });

  add({
    id: 'lookback',
    ch: 'store',
    ic: '🔁',
    t: 'Look back for 15 minutes',
    min: 2,
    at: ['events'],
    gem: 'After something big, spend 15 minutes on what happened and change one thing.',
    now: 'The same mix-up at every event costs you every time. A short talk right after is the cheapest fix you have.',
    tip: 'Had a big day? Before everyone forgets, ask, "What one thing would we change?"',
    short: [
      'Memory can flatter us. In one study of online bettors, only about 4 in 100 knew within 10% what they had won or lost that month, and most thought they had lost less.',
      'So write down what you expect before, and look at the real numbers after.',
    ],
    steps: [
      { t: 'Before the event or busy week, write one line: what do you expect?', href: '#/events' },
      'Within a few days, sit down with whoever worked it. Set a timer for 15 minutes.',
      'Ask four things: What did we expect? What happened? Why? What one thing changes next time?',
      'Let staff answer before you do.',
      'Write down the one change, who will do it and by when.',
    ],
    counter: [
      ['People are still upset.', 'Wait a day. Then talk about what happened, not who did it.'],
      [
        'Someone got hurt, or money is missing.',
        "This isn't the tool. Write an incident report and find out the facts first.",
      ],
      ['It went great.', 'Look back anyway. Find out what worked, so you can do it on purpose next time.'],
    ],
    roles: {
      staff: 'Say what you saw, even when it is small. You were closer to it than the owner was.',
      lead: 'Write down problems while they happen, so the talk is short.',
      manager: 'Keep it to 15 minutes and one change. Ask the quiet people first.',
      owner: 'Go last. In three studies, teams talked less when a boss who felt powerful did most of the talking.',
    },
    ev: [
      [
        'Across 46 samples, look-back talks raised performance by about 21% to 25%. They took about 18 minutes.',
        'Tannenbaum & Cerasoli, 2013',
        'https://cebma.org/assets/Uploads/Tannenbaum-Cerasoli.pdf',
        SOLID,
      ],
      [
        'Of 514 customers of a betting site, 21 recalled their month within 10% of the real result, and 65% thought they had lost less than they had.',
        'Study of an Australian betting site, 2022',
        'https://pubmed.ncbi.nlm.nih.gov/34914407/',
        SOME,
      ],
      [
        'In three studies, leaders who felt powerful talked more, their teams shared less, and the teams did worse.',
        'Tost, Gino & Larrick, Academy of Management Journal, 2013',
        'https://scholars.duke.edu/publication/860175',
        SOME,
      ],
    ],
    links: [
      ['Events', '#/events'],
      ['Is that number real?', '#/lesson/realnumber'],
    ],
    advice: ['Writing down what you expect, asking the quiet people first and changing only one thing are our advice.'],
    unsure: [
      'Most of the look-back studies were outside shops. The betting study is about gamblers, so take the point and not the size.',
    ],
    exec: [
      'Write what you expect first.',
      'Look back within a few days.',
      'Staff talk first, owner last.',
      'Change one thing. Name who does it.',
    ],
    simple: [
      'After a big day, sit down together.',
      'Ask: what did we think would happen?',
      'Ask: what did happen? Why?',
      'Pick one thing to change.',
      'Write it down with a name and a date.',
    ],
  });

  add({
    id: 'howlong',
    ch: 'choose',
    ic: '⏳',
    t: 'How long will it really take?',
    min: 2,
    at: ['decide'],
    gem: 'Start from how long the last job like it took, not from how long this one feels.',
    now: "Remodels, new product lines and websites can run late, and the rent doesn't wait for them.",
    tip: 'Before you promise a date, look up how long it took last time.',
    short: [
      'When we plan, we picture it going well. We forget the late delivery and the sick day, though we had both last time.',
      'The last job already has the trouble in it. That makes it a better guess than your plan.',
    ],
    steps: [
      "Find the last job like this one, yours or another owner's.",
      'Write down how long it really took and what it really cost, from the first day to the last.',
      'Use those numbers as your guess. Change them only for a reason you can name.',
      'Work out the rent and pay you would owe if it runs that long.',
      'Tell people the later date.',
    ],
    counter: [
      [
        "You've never done anything like it.",
        'Ask two people who have. Ask how long it took, not how long it should take.',
      ],
      [
        'It has a hard date, like the Christmas rush.',
        "Count back from the date. If the real number doesn't fit, cut the job down now.",
      ],
      ['It is small and easy to undo.', "Just start. You'll learn more in a day than from a plan."],
    ],
    roles: {
      staff: "If you can see it won't be done on time, say so early.",
      lead: 'Write down when a job started and when it was really done.',
      manager: 'Give the owner a date from the last job, and say what could push it.',
      owner: 'Ask, "How long did it take last time?" before you say yes to a date.',
    },
    ev: [
      [
        'Students expected a big project to take 34 days. It took 56. Tying the guess to past jobs took the optimism out.',
        'Buehler, Griffin & Ross, 1994',
        'https://bear.warrington.ufl.edu/brenner/mar7588/Papers/buehler-et-al-1994.pdf',
        SOME,
      ],
    ],
    links: [
      ['Plan a decision', '#/decide'],
      ['Can I pay my bills?', '#/cashflow'],
    ],
    advice: [
      'Working out the rent, telling people the later date and counting back from a hard date are common sense.',
    ],
    unsure: ['The study was about students and school projects. We did not find one on small-store remodels.'],
    exec: [
      'Find the last job like it.',
      'Use its real time and cost.',
      'Work out the rent if it runs late.',
      'Promise the later date.',
    ],
    simple: [
      'Think of the last job like this.',
      'How many days did it really take?',
      'Plan for that many days.',
      'Can you pay the bills that long?',
      'Tell people the later date.',
    ],
  });

  add({
    id: 'realnumber',
    ch: 'choose',
    ic: '🔎',
    t: 'Is that number real?',
    at: ['compare'],
    gem: 'Ask three things first: does it fit what I see, was it counted the same way, and how many sales is it?',
    now: "You get more numbers every month. A wrong one can make you drop a good product or chase a problem that isn't there.",
    tip: 'See a number that shocks you? Find out how it was counted before you act.',
    short: [
      'Small numbers jump around by luck. Something that sells about 9 a month can sell 4 one month and 15 another with nothing going on.',
      'Changes in how you count look like changes in the store. New register, new category, a week of closed days: check for those first.',
    ],
    steps: [
      'Say the number out loud with its count: "down 40%, from 5 sales to 3."',
      'Does it fit what you see on the floor? If not, look at the sales behind it.',
      'Was it counted the same way last time? Same days, same register, same category?',
      'Is it a handful of sales? Wait for two or three more months before you change anything.',
      'Still there after all that? Now act on it.',
    ],
    counter: [
      ['The number is about cash, theft or safety.', 'Look into it today, even if it may turn out to be nothing.'],
      ['You already trust it and keep checking anyway.', 'Decide. More checking can turn into a way to put it off.'],
      [
        'It says what you hoped it would.',
        'Check that one twice. People tend to question bad news and wave good news through.',
      ],
    ],
    roles: {
      staff: 'Ring things under the right category. The numbers start with you.',
      lead: 'Write down closed days and register trouble, so nobody reads them as slow days.',
      manager: 'Give the count next to every percent.',
      owner: 'Look at your numbers often, and act on few of them.',
    },
    numbers: [['Sells 9 a month on average', 'About 4 to 15 in a given month, from luck alone']],
    ev: [
      [
        'In three experiments, people needed less proof for news they wanted. Those given a bad health result were more likely to test again and doubt the test.',
        'Ditto & Lopez, 1992',
        'https://scilit.com/publications/c3ca8beeade0e1940c14a9d5f57ded6c',
        SOME,
      ],
      [
        'When eBay gave small sellers a page of their own numbers in a random test, their revenue rose 3.6% on average.',
        'Bar-Gill, Brynjolfsson & Hak, Management Science, 2024',
        'https://www.nber.org/papers/w31089',
        SOME,
      ],
    ],
    links: [
      ['How you compare', '#/compare'],
      ['A slow month', '#/lesson/slowmonth'],
    ],
    advice: [
      'The three questions are general advice. We found no study that tested them as a set.',
      'Waiting two or three more months is our rule of thumb.',
    ],
    unsure: [
      'The eBay test shows that looking at your own numbers can help. It did not test these questions.',
      'The range of 4 to 15 is our own arithmetic (a 95% range for a steady seller), not a study.',
    ],
    exec: [
      'Does it fit what I see?',
      'Was it counted the same way?',
      'How many sales is it?',
      'Cash, theft or safety: look today.',
    ],
    simple: [
      'Look at the number.',
      'How many sales is it? Under ten is very few.',
      'Did you count the same way last time?',
      'If you are not sure, wait one more month.',
      'If money is missing, look today.',
    ],
  });

  add({
    id: 'adviser',
    ch: 'choose',
    ic: '🧢',
    t: 'Does this adviser really know?',
    min: 2,
    at: ['vendors'],
    gem: 'Ask what matters most, what they tried that failed, and why they might be wrong.',
    now: 'Marketers, consultants and online experts all sell to small stores, and sounding sure is the easy part.',
    tip: 'Before you pay for advice, ask, "What did you try that didn\'t work?"',
    short: [
      "People lean toward advisers who sound certain, even when those advisers aren't right any more often.",
      'So ask about the work itself, and talk to stores they have already helped.',
    ],
    steps: [
      'Ask, "What\'s the one thing that matters most for a store like mine?"',
      'Ask, "What did you try that didn\'t work?"',
      'Ask, "Why might you be wrong about me?"',
      'Call two owners they have worked with. Ask what changed, in dollars or hours.',
      'Start small: one job, one price, and a date when you both look at the result.',
    ],
    firm: 'Never hand over your bank login, your website account or your business listing. Give them their own access, so you can end it.',
    counter: [
      ['It is a licensed job, such as tax, law or wiring.', 'Check the license first. Then ask the questions.'],
      ['They answer all three well and cost a lot.', 'Buy one hour. A good hour is often all you need.'],
      [
        'The advice is free.',
        "Listen, and ask what they sell. Free advice from a seller is still a pitch. SCORE and your small business center aren't selling anything.",
      ],
    ],
    roles: {
      staff: 'Someone at the counter with an offer for the store? Take a card. Never agree or sign.',
      lead: 'Write down who came in and what they wanted to sell.',
      manager: 'Ask the three questions before you bring anyone to the owner.',
      owner: 'Use the same questions on yourself when you give advice.',
    },
    ev: [
      [
        'Two made-up advisers were right equally often. Two thirds of the students would hire the overconfident one.',
        'Price & Stone, Journal of Behavioral Decision Making, 2004 (figures from the Wake Forest summary)',
        'https://news.wfu.edu/2001/10/15/wfu-study-finds-preference-for-overconfident-financial-advisors/',
        SOME,
      ],
    ],
    links: [
      ['Free and low-cost help', '#/lesson/help'],
      ['Contracts', '#/lesson/contracts'],
    ],
    advice: [
      'The three questions, calling two owners and starting with one small job are general advice. No study tested them.',
    ],
    unsure: ['The study used college students and made-up stock advisers, not store owners.'],
    exec: [
      'Sure is not the same as right.',
      'What matters most? What failed? Why might you be wrong?',
      'Call two owners they helped.',
      'Start with one small job.',
    ],
    simple: [
      'Ask: what matters most for my store?',
      'Ask: what did you try that did not work?',
      'Ask: why could you be wrong?',
      'Call two stores they helped.',
      'Pay for one small job first.',
    ],
  });

  add({
    id: 'cooldown',
    ch: 'people',
    ic: '🌬️',
    t: 'Angry? Cool down before you answer',
    min: 2,
    at: ['social'],
    gem: "Slow your breathing first. Write the answer if it helps, but don't send it until you're calm.",
    now: 'One hot answer to a customer, a worker or another shop can follow you for years.',
    tip: 'Feel your face get hot? Step away and take ten slow breaths before you say anything.',
    short: [
      'Anger wants you to act now. Nearly everything in a store can wait ten minutes.',
      "Letting it all out doesn't help. Slowing your body down does.",
    ],
    steps: [
      'Say one plain line: "Give me a few minutes and I\'ll come back to you."',
      'Go somewhere else, even just the back room.',
      'Breathe out slowly, longer than you breathe in, for a few minutes.',
      "Write what you want to say. Leave out the name, so it can't be sent by accident.",
      "Read it again when you are calm. Cut everything that isn't a fact or a next step.",
    ],
    counter: [
      ["Someone isn't safe.", 'Get people away and call for help. Your feelings can wait.'],
      [
        'A customer is waiting for an answer now.',
        'Give the small true part: "You\'re right to ask. I\'ll find out by three." Then keep that time.',
      ],
      [
        'You are still angry the next day.',
        'It may be about something real. Say it plainly, in private, with one example.',
      ],
      [
        'It happens most days.',
        "That's a sign you're worn out. Look at your hours and sleep, and talk to a doctor or a counselor.",
      ],
    ],
    roles: {
      staff: 'You may always say, "Let me get someone to help," and step back. Nobody will be mad at you for it.',
      lead: 'See someone getting heated? Take over the counter: "I\'ve got this one."',
      manager: "Don't write anyone up on the day you are angry.",
      owner: 'Your mood can rub off on the team. Go outside before you go out front.',
    },
    ev: [
      [
        "Across 154 studies and 10,189 people, calming the body lowered anger and venting didn't. Jogging tended to raise it.",
        'Kjaervik & Bushman, Clinical Psychology Review, 2024',
        'https://www.eurekalert.org/news-releases/1037926',
        SOLID,
      ],
      [
        'When a leader was in a good mood, the group was too, and worked together better than groups whose leader was in a bad mood.',
        'The contagious leader, Journal of Applied Psychology, 2005',
        'https://pubmed.ncbi.nlm.nih.gov/15769239/',
        SOME,
      ],
    ],
    links: [
      ['An upset customer', '#/lesson/upset'],
      ['Reviews', '#/lesson/reviews'],
      ['Take a day off', '#/lesson/dayoff'],
    ],
    advice: [
      'Ten breaths and ten minutes are our rules of thumb.',
      "Writing an answer you don't send is common advice. We did not check a study of it.",
    ],
    unsure: ['The studies covered many ways to calm down, such as slow breathing and relaxing muscles.'],
    exec: [
      'Say you will come back to it.',
      'Walk away. Breathe slowly.',
      "Write it, but don't send it.",
      'Skip the long vent.',
    ],
    simple: [
      'Say: give me a few minutes.',
      'Go to another room.',
      'Breathe slowly for a few minutes.',
      'Write what you want to say. Do not send it.',
      'Read it again when you are calm.',
    ],
  });

  add({
    id: 'staffmissing',
    ch: 'protect',
    ic: '🗝️',
    t: 'Money or stock is missing, and it might be staff',
    min: 5,
    at: ['incidents'],
    gem: 'Count again, save the records and look for a mistake before you suspect a person.',
    now: 'Accuse the wrong person and you can lose them and the trust of the team. Look away and it goes on: a typical workplace fraud ran 12 months before anyone caught it.',
    tip: "Drawer short? Count it again with a second person, and don't say a name out loud.",
    short: [
      'Many short drawers have a dull reason: wrong change, a refund rung twice, a missed payout. Rule those out first.',
      "If it keeps happening, let the records lead you: who was on, what was rung, what the camera shows. A nervous face isn't proof. People guess right about lying only about half the time.",
    ],
    steps: [
      'Count again with a second person. Write down the time and both names.',
      'Look for a mistake: refunds, voids, payouts, wrong change, a delivery that came up short.',
      'Save the camera footage and the register records today, before they are erased.',
      'Write down each time it happened and who was on. Look for a pattern over several times, not one.',
      'From now on, two people count the drawer, and each person has their own drawer or PIN.',
      'Pattern points to one person? Talk to your insurance agent and a lawyer before you talk to them.',
      'Then ask, in private and with a witness: "Help me understand these three refunds." Listen and write it down.',
    ],
    firm: "Never take the loss out of someone's pay on your own, search their things, or keep them in a room.",
    counter: [
      [
        'You saw it happen, or it is on camera.',
        'Send them home. Call the police and your insurance agent before you have the talk.',
      ],
      [
        'It was one time and a small amount.',
        'Fix how you count and say so to everyone. Watch the records for a month.',
      ],
      [
        'A co-worker told you.',
        'Thank them, keep their name private, and check it the same way. A tip is a place to look.',
      ],
      [
        'It is someone in your family.',
        "Use the same steps. If you can't be fair about it, ask an accountant to look.",
      ],
    ],
    roles: {
      staff:
        "Count with a second person. If you made a mistake or saw something, tell the owner or manager. You won't be in trouble for telling.",
      lead: "Report a short drawer the same day. Don't question anyone.",
      manager: "Save the records and tell the owner. Don't tell the team who was on.",
      owner: 'Give people a private way to tell you. If the manager handles the money, look at the records yourself.',
    },
    pro: 'Before you accuse, fire or press charges: an employment lawyer. Before you file a claim: your insurance agent, who can tell you if you have crime cover and how fast you must report it.',
    numbers: [
      ['Workplace fraud cases found through a tip', '43% of 2,402 cases, all sizes of business'],
      ['What big chains said they lose stock to', 'Outside theft 36%, staff theft 29%, mistakes 27%'],
    ],
    deep: [
      {
        t: 'The law in Wisconsin',
        p: [
          "You can't just take a shortage out of someone's check. You usually need their signature, given after the loss happened, saying they agree. Getting it wrong can cost you double.",
          'Federal law stops most private employers from using lie detector tests. There is a narrow exception for some theft investigations, with strict rules, so ask a lawyer.',
        ],
      },
      {
        t: 'Make it hard to steal, and hard to be blamed',
        list: [
          'One person per drawer, with their own PIN.',
          'Refunds and voids over a set amount need a second person.',
          'The person who counts the money is not the only one who sees the deposit slip.',
          'Tell everyone the rules protect them too: good records clear honest people.',
        ],
      },
    ],
    ev: [
      [
        'Of 2,402 workplace fraud cases from 143 countries, 43% came to light through a tip. The typical case ran 12 months first.',
        'Association of Certified Fraud Examiners, Report to the Nations, 2026',
        'https://www.acfe.com/en-us/-/media/files/acfe/pdfs/rttn/2026/2026-report-to-the-nations.pdf',
        SOME,
      ],
      [
        'In a survey of 177 retail brands, outside theft was 36% of losses, staff theft 29% and mistakes 27%.',
        'National Retail Federation, National Retail Security Survey, 2023',
        'https://info.apprissretail.com/hubfs/Resource-Center/2023.038-national-retail-security-survey-report-2023.pdf',
        SOME,
      ],
      [
        'In six studies, people took an angry denial as a sign of guilt, but the wrongly accused were the angrier ones.',
        'DeCelles, Adams, Howe & John, Psychological Science, 2021',
        ANGER,
        SOME,
      ],
      [
        'People tell lies from truth about 54% of the time, and police and judges do no better.',
        'Bond & DePaulo, 2006',
        'https://assets.aclu.org/live/uploads/document/foia/2006-Personality-and-Social-Psychology-Review-Accuracy-of-Deception-Judgements.pdf',
        SOLID,
      ],
      [
        "Taking a shortage out of pay usually needs the worker's written OK, given after the loss.",
        'Wisconsin Department of Workforce Development',
        DEDUCT,
        OFFICIAL,
      ],
      [
        'Most private employers may not use lie detector tests on workers.',
        'U.S. Department of Labor, Fact Sheet 36',
        'https://www.dol.gov/agencies/whd/fact-sheets/36-eppa',
        OFFICIAL,
      ],
    ],
    links: [
      ['Shrink: where stock disappears', '#/lesson/shrink'],
      ['Theft, insurance and write-offs', '#/lesson/theft'],
      ['Before you let someone go', '#/lesson/lettinggo'],
    ],
    advice: [
      'The steps, one person per drawer and two people counting are common practice. We did not check a study of them.',
      'No figure says how many short drawers are honest mistakes in a small store. Checking first is the fair way either way.',
    ],
    unsure: [
      "We found no count of staff theft in small stores. The chain numbers are for very big stores, so don't assume yours is the same.",
      'This is not legal advice, and other states have other pay rules.',
    ],
    exec: [
      'Count again with a second person.',
      'Look for a mistake first.',
      'Save footage and records today.',
      "A nervous face isn't proof.",
      'Never take it out of their pay on your own.',
    ],
    simple: [
      'Count the money again with another person.',
      'Look for a mistake.',
      'Save the camera video and the records.',
      'Do not blame anyone yet.',
      'Look for a pattern over many days.',
      'Call a lawyer before you accuse someone.',
    ],
  });

  add({
    id: 'whodoes',
    ch: 'people',
    ic: '👫',
    t: "Who's really doing the most around here?",
    gem: 'Write down what the other person did before you list your own work.',
    now: 'Running the store with a spouse or a partner? You see all of your own work and little of theirs, and that can turn into resentment.',
    tip: 'Feeling like you do it all? Write down three things your partner did this week. Then talk.',
    short: [
      'Nobody has to be lying. You were there for every hour you worked, and you missed most of theirs.',
      'Shared jobs can make it worse. People tend to put in less when nobody can tell who did what. One name on each job helps with that.',
    ],
    steps: [
      'Pick a time once a month when nobody is hungry or closing up.',
      'Each of you writes down what the other one did. Do this part first.',
      'Then write down your own work, with rough hours.',
      'Trade lists. Ask about anything that surprises you.',
      'Split the jobs again. Put one name on each, even the small ones like cleaning the bathroom.',
      'Pick a date to look again.',
    ],
    counter: [
      ['One of you really is carrying it.', 'Go by the hours, not the feelings. Change the split or change the pay.'],
      [
        'One of you put in the money and the other puts in the time.',
        'Those are two different things. Write down what each one earns, with a lawyer or an accountant.',
      ],
      [
        'The talk always turns into a fight.',
        'Bring in someone neutral, such as a counselor or a business mentor. Trade the lists on paper first.',
      ],
      [
        "You're scared of how they'll react.",
        "Then this isn't about chores. Talk to someone outside the store, or call the National Domestic Violence Hotline at 1-800-799-7233.",
      ],
    ],
    roles: {
      staff: "If two owners tell you different things, ask them to sort it out. You don't have to pick a side.",
      lead: 'Put a name on every shared job in the store too.',
      manager: 'Thank people for work nobody saw.',
      owner: 'Say thank you for one exact thing this week.',
    },
    ev: [
      [
        'In a contest with more than 325 museum visitors, teams of three claimed 104% of the work between them, and teams of six claimed 114%. Thinking about the others first lowered it.',
        'Schroeder, Caruso & Epley, Journal of Experimental Psychology: Applied, 2016 (figures from the UCLA Anderson summary)',
        'https://escholarship.org/uc/item/4ps6948f',
        SOME,
      ],
      [
        "Across 78 studies, people put in somewhat less effort in a group than alone. The gap went away when each person's part could be seen just as well both ways.",
        'Karau & Williams, 1993',
        'https://scispace.com/pdf/social-loafing-a-meta-analytic-review-and-theoretical-22g4ic0jro.pdf',
        SOLID,
      ],
    ],
    links: [
      ['Which business gets your week', '#/lesson/myweek'],
      ['When an owner leaves', '#/ownerexit'],
    ],
    advice: ['Trading lists once a month is our advice. No study tested it on couples who run a store.'],
    unsure: ['The gap was small in small teams, and the study was a contest, not a marriage or a store.'],
    exec: [
      'List their work first, then yours.',
      'Trade lists once a month.',
      'One name on every job.',
      'If it really is uneven, go by the hours.',
    ],
    simple: [
      'Sit down together once a month.',
      'Write down what the other person did.',
      'Then write down what you did.',
      'Trade papers.',
      'Put one name on each job.',
    ],
  });

  add({
    id: 'struggling',
    ch: 'people',
    ic: '🫶',
    t: 'Someone on your team is struggling',
    min: 4,
    at: ['hr'],
    gem: 'Say what you noticed, ask how they are, and listen. You can help without knowing what is wrong.',
    now: "In a small store you may be the first to notice. You don't need the perfect words, only a private minute.",
    tip: 'Someone not acting like themselves? Ask today, in private: "You\'ve seemed quiet this week. How are you doing?"',
    short: [
      'Look for a change, not a type of person: late when they never are, snapping at people, giving up on things they liked. It may be money, family, health or a bad week.',
      "You aren't their doctor. Your part is to notice, ask, listen, and help them reach someone who can do more.",
    ],
    steps: [
      'Pick a private spot and a time without a line at the counter.',
      'Say what you saw, not what you think it means: "You\'ve been late three times, and that isn\'t like you."',
      'Ask, "How are you doing?" Then wait, even if it gets quiet.',
      'Ask, "What would help this week?" Offer something real: a shift swap, a shorter day, a quieter job.',
      'Give them a place to call: their doctor, a counselor, or 988 by phone or text at any hour.',
      'Check in again in a few days.',
      'Keep it to yourself. If they tell you about a health problem, keep that note apart from their work file.',
    ],
    firm: 'If someone may hurt themselves or someone else right now, stay with them and call 911. If they talk about suicide, call or text 988 together.',
    counter: [
      [
        'They say nothing is wrong.',
        'Believe them and leave the door open: "All right. I\'m around if that changes." Don\'t dig.',
      ],
      [
        "You're worried they may be thinking about suicide.",
        "Ask them straight out, in plain words. Asking has not been shown to put the idea in anyone's head. Stay with them and call or text 988.",
      ],
      [
        'They tell you they have a condition and need a change at work.',
        "Don't say yes or no on the spot. Thank them, and use the steps in the disability lesson.",
      ],
      [
        "The work still isn't getting done.",
        'Be kind and be clear. Talk about the work itself, and agree on what changes and when.',
      ],
      ["It's you.", 'The same steps work for owners. Tell one person this week, and call or text 988 if it gets dark.'],
    ],
    roles: {
      staff:
        "Worried about someone you work with? Ask how they are, and tell the owner or manager if you think they aren't safe.",
      lead: "Notice changes. Pass on a worry in private, and never talk about someone's health with the team.",
      manager: 'Have the talk yourself if you know them best. Tell the owner only what they need to know.',
      owner: 'Talk about your own hard weeks now and then, if you want to.',
    },
    pro: "For the person: their doctor, a counselor, or 988. For you, before you ask for a doctor's note or send someone home over their health: an employment lawyer.",
    deep: [
      {
        t: 'What not to say or ask',
        list: [
          'Don\'t name a condition: "Are you depressed?" or "Are you off your meds?"',
          "Don't promise to keep a secret if someone may get hurt. Say, \"I'll keep it private unless I'm worried you're not safe.\"",
          'Don\'t say "It could be worse" or "Everybody gets tired."',
          "Don't ask for medical details. You may usually ask only when you can see they can't do the job safely, or when they ask for a change at work.",
        ],
      },
    ],
    ev: [
      [
        'A review of 13 studies found no rise in suicidal thoughts after people were asked about them.',
        'Dazzi and others, 2014',
        'https://www.cambridge.org/core/product/FCAEE9E5BC840D76CF10AEBECD921AC9',
        SOME,
      ],
      [
        'When fire service managers had four hours of training on talking with staff about mental health, work-related sick leave fell 18% over six months. It rose 10% where they had none.',
        'Milligan-Saville and others, Lancet Psychiatry, 2017 (figures from the University of New South Wales summary)',
        'https://www.unsw.edu.au/newsroom/news/2017/10/training-managers-can-improve-workers--mental-health',
        SOME,
      ],
      [
        "An employer can ask medical questions only in a few cases, must keep the answers private, and can't fire someone just for having a mental health condition.",
        'U.S. Equal Employment Opportunity Commission',
        'https://www.eeoc.gov/publications/depression-ptsd-other-mental-health-conditions-workplace-your-legal-rights',
        OFFICIAL,
      ],
      [
        '988 answers calls, texts and chats at any time, including from someone worried about another person.',
        '988 Suicide & Crisis Lifeline',
        'https://988lifeline.org/help-someone-else/',
        OFFICIAL,
      ],
    ],
    links: [
      ['If someone tells you about a disability', '#/lesson/disclose'],
      ['HR files', '#/hr'],
      ['Take a day off', '#/lesson/dayoff'],
    ],
    advice: ['What to say, offering one real thing and checking in again are common practice, not tested in stores.'],
    unsure: [
      'The training trial was in one fire service in Australia, and only 44 managers were in the sick leave count. One of its two ways of counting found no clear drop. We found no study of small stores.',
      "The federal disability law starts at 15 workers. Wisconsin's own law covers a store with even one.",
    ],
    exec: [
      'Say what you saw. Ask how they are.',
      'Listen more than you talk.',
      'Offer one real thing this week.',
      'Call or text 988, any hour.',
      'Danger right now? Stay, and call 911.',
    ],
    simple: [
      'Talk in private.',
      'Say what you saw.',
      'Ask: how are you doing?',
      'Listen. Do not guess what is wrong.',
      'Ask: what would help this week?',
      'Tell them they can call or text 988 any time.',
      'If they are in danger now, stay and call 911.',
    ],
  });

  // The Contracts lesson says what to read before signing. This adds what to do when someone pushes you to hurry.
  const C = B.lessons.contracts;
  if (C) {
    const COOLING = 'https://consumer.ftc.gov/articles/buyers-remorse-ftcs-cooling-rule-may-help';
    const DARK =
      'https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf';
    C.steps.push(
      'Someone rushing you? Say, "I sleep on anything I sign," and ask for the offer in writing with the full cost.',
    );
    C.deep.unshift({
      t: "Someone's rushing you to sign",
      p: [
        "The federal three-day right to cancel doesn't cover things you buy for a business. Once you sign, you may be stuck.",
        'Ask, "What could go wrong with this?" and "Will this price still be here tomorrow?" If a good deal can\'t wait one night, let it go.',
        'The fair side of it: don\'t do it to your customers. Fake "only 1 left" signs and countdowns are on the Federal Trade Commission\'s list of deceptive designs. True counts are fine.',
        'Sign the same day only if you asked for the deal, you know the price is good, and the deadline is real. Waiting a night is general wisdom, not a study result.',
      ],
    });
    C.sources.push(COOLING, DARK);
  }

  // The opening scenes. Each picture shows the lesson's own step (PURPOSE RULE), and each number comes from that
  // lesson's `ev` or `numbers`. Letting go, missing money and struggling stay kind: nobody in them is the joke.
  // A lesson Christian drops takes its scene with it.
  const SC = window.SSSitcomData;
  if (!SC) return;
  const url = (id, i = 0) => B.lessons[id].ev[i][2];
  function scene(id, ep, trope, { title = 'Cold open', numbers, src, ...rest }) {
    if (!B.lessons[id]) return;
    numbers.src = src ? [[src[0], url(id, src[1])]] : [];
    const s = { at: 'now', title, art: `sitcom-${id}-1`, ...rest, numbers };
    SC.SCENES['lesson:' + id] = { ep, trope, scenes: [s] };
  }

  scene('paidfirst', 'Seven Yeses', 'The sure thing', {
    feel: {
      june: 'amused doubt: holding up a glass jar with one bill in it',
      walt: 'proud: one arm on the counter, showing off a full page of check marks',
    },
    say: [
      ['walt', "Seven people said they'd buy a fifty-dollar puzzle!", 59],
      ['june', 'How many put money down?', 31],
      ['walt', 'One. And that was me.', 59],
    ],
    numbers: {
      head: 'People say they will pay more than they do.',
      unit: '%',
      big: 'About 21% more',
      rows: [['bad', 'is what people said they would pay, over what they really paid', 21]],
      note: 'Across 77 studies. The gap was wider for specialty goods.',
    },
    src: ['Schmidt & Bijmolt, 2020', 0],
    learn: "June's rule: ask for something real, like a deposit, a preorder or a pickup day, before you order.",
    step: 3,
  });

  scene('slowmonth', 'Same as Last February', 'The end of the world', {
    feel: {
      walt: 'deflated: slumped on a stool with his mug in both hands',
      augustus: "kind and patient: holding out last year's sales book",
    },
    say: [
      ['walt', "February's half of December. The town has turned on me.", 33],
      ['augustus', 'How was last February?', 62],
      ['walt', 'Half of December.', 33],
    ],
    numbers: {
      head: 'Bookstores drop by almost half after Christmas.',
      unit: '%',
      big: '45% to 49%',
      rows: [
        ['plain', 'drop in U.S. bookstore sales from December to February, in each of the last three winters', 49],
      ],
      note: 'Your store may swing more or less. Your own last year is the better yardstick.',
    },
    src: ['Census Bureau, from the St. Louis Fed', 0],
    learn: "Augustus's rule: put this month next to the same month last year before you decide something is wrong.",
    step: 1,
  });

  scene('lettinggo', 'Six Complaints', 'He said, she said', {
    feel: {
      margot: 'calm and fair: pen in hand, looking up at Walt',
      walt: 'uneasy: rubbing the back of his neck over the list he brought',
    },
    say: [
      ['walt', 'I have six complaints about the new part-timer, Margot.', 66],
      ['margot', 'Who told you each one?', 31],
      ['walt', 'It was all one person.', 66],
    ],
    numbers: {
      head: 'If it does come to that, say the real reason.',
      unit: '%',
      rows: [
        ['good', 'Filed a claim after a full explanation', 1.7],
        ['bad', 'Filed a claim after no explanation', 20.3],
      ],
      note: '996 Ohio workers who were fired or laid off. It shows the two go together, not that one causes the other.',
    },
    src: ['Lind and others, 2000 (Ohio State summary)', 0],
    learn:
      "Margot's rule: check every complaint yourself, and cross out what you can't back up, before you decide anything.",
    step: 2,
  });

  scene('lookback', 'Fifteen Minutes', 'I told you so', {
    feel: {
      june: 'in charge: tablet under one hand, wind-up timer in the other',
      walt: 'caught out: hand on his head, mouth open',
      sam: 'cheerful: holding up an empty cup sleeve',
    },
    say: [
      ['june', 'Last question. What one thing do we change next time?', 20],
      ['sam', 'Cups. We ran out of cups.', 72],
      ['walt', "That's what I said last year!", 47],
    ],
    numbers: {
      head: 'A short look back makes the next one better.',
      unit: '%',
      big: '21% to 25% better',
      rows: [['good', 'on average for teams that talked it over afterward', 25]],
      note: 'Across 46 samples. The talks took about 18 minutes.',
    },
    src: ['Tannenbaum & Cerasoli, 2013', 0],
    learn: "June's rule: write down the one change, who will do it and by when, or you'll learn it again next year.",
    step: 5,
  });

  scene('howlong', 'Two Weekends, Tops', 'The home repair', {
    feel: {
      walt: 'sure of himself: chin up, tape measure on his hip',
      sam: 'eager: hugging a heavy board taller than he is',
    },
    say: [
      ['walt', 'New shelves will take two weekends, tops.', 20],
      ['sam', 'How long did the last ones take?', 57],
      ['walt', 'We finished them at Easter. I started at Halloween.', 20],
    ],
    numbers: {
      head: 'A big job runs longer than it feels like it will.',
      unit: 'days',
      rows: [
        ['plain', 'What they expected', 34],
        ['bad', 'What it took', 56],
      ],
      note: 'Students finishing a big school project, not store owners.',
    },
    src: ['Buehler, Griffin & Ross, 1994', 0],
    learn: "Sam's rule: find the last job like this one, and let how long it really took be your guess.",
    step: 1,
  });

  scene('realnumber', 'Down Forty Percent', 'The false alarm', {
    feel: {
      walt: 'panicked: clutching a stack of cookbooks he is about to clear out',
      margot: 'steady and warm: open hand, folder under her arm',
    },
    say: [
      ['walt', 'Cookbooks are down forty percent! Clear the shelf!', 23],
      ['margot', 'Forty percent of what?', 67],
      ['walt', 'Five. We sold three.', 23],
    ],
    numbers: {
      head: 'Small counts jump around by luck alone.',
      unit: 'sales',
      rows: [
        ['plain', 'A low month', 4],
        ['plain', 'A usual month', 9],
        ['plain', 'A high month', 15],
      ],
      note: 'For something that sells about 9 a month with nothing going on. This is our own arithmetic, not a study.',
    },
    learn: 'Margot\'s rule: say the number with its count, like "down 40%, from 5 sales to 3," before you act on it.',
    step: 1,
  });

  scene('adviser', 'Never Been Wrong', 'The smooth talker', {
    feel: {
      roscoe: 'friendly doubt: both hands on the desk, one eyebrow up',
      walt: 'dazzled: beaming over a shiny brochure',
    },
    say: [
      ['walt', "This fellow says he's never once been wrong, Roscoe.", 78],
      ['roscoe', "Did you call anyone he's helped?", 50],
      ['walt', "He said they're too busy being rich.", 78],
    ],
    numbers: {
      head: 'Sounding sure is not the same as being right.',
      unit: 'out of 3',
      big: '2 in 3',
      rows: [['bad', 'would hire the overconfident adviser, though both were right equally often', 2]],
      note: 'A study of college students choosing between two made-up advisers.',
    },
    src: ['Price & Stone, 2004 (Wake Forest summary)', 0],
    learn: "Roscoe's rule: call two owners they have worked with, and ask what changed in dollars or hours.",
    step: 4,
  });

  scene('cooldown', 'Four Pages', 'The angry letter', {
    feel: {
      sam: 'worried: holding all four pages of the first draft',
      walt: 'calm again: mug in one hand, one small card in the other',
    },
    say: [
      ['walt', 'I answered that review. Four pages.', 76],
      ['sam', 'You sent four pages?', 29],
      ['walt', 'No, I went and breathed a while. Now it says, "Sorry, I\'ll fix it."', 76],
    ],
    numbers: {
      head: 'Calming down works. Letting it all out does not.',
      unit: 'studies',
      rows: [['good', 'taken together: calming the body lowered anger, and venting did not', 154]],
      note: 'With 10,189 people in all. Jogging tended to raise anger.',
    },
    src: ['Kjaervik & Bushman, 2024', 0],
    learn: "Walt's rule: read it again when you're calm, and cut everything that isn't a fact or a next step.",
    step: 5,
  });

  scene('staffmissing', 'The Second Count', "The mystery that wasn't", {
    feel: {
      walt: 'relieved: hand on his chest, holding up one small receipt',
      june: 'steady and kind: counting the drawer with him',
    },
    say: [
      ['walt', "The drawer's forty dollars short. Who do I ask?", 38],
      ['june', 'Ask the drawer first. Count it again with me.', 60],
      ['walt', 'Here it is. One refund, rung up twice.', 38],
    ],
    numbers: {
      head: "You can't tell by someone's face.",
      unit: '%',
      rows: [
        ['plain', 'How often people tell a lie from the truth', 54],
        ['plain', 'Flipping a coin', 50],
      ],
      note: 'Police and judges did no better. So count and check the records before you suspect anyone.',
    },
    src: ['Bond & DePaulo, 2006', 3],
    learn: "June's rule: count again with a second person and look for a mistake before you wonder about a person.",
    step: 1,
  });

  scene('whodoes', 'The Store That Got Done Twice', 'Keeping score', {
    feel: {
      walt: 'sure of himself: holding out a long list',
      augustus: 'deadpan: both hands on his cane, between them',
      june: 'just as sure: holding a list exactly as long',
    },
    say: [
      ['walt', 'I did most of the work this month.', 24],
      ['june', 'Funny. So did I.', 74],
      ['augustus', "Then the store got done twice. Write each other's list first.", 49],
    ],
    numbers: {
      head: 'Add up what each person claims and you get more than all of it.',
      unit: 'percent',
      rows: [
        ['plain', 'All the work there was', 100],
        ['bad', 'What teams of three claimed', 104],
        ['bad', 'What teams of six claimed', 114],
      ],
      note: 'A contest with more than 325 museum visitors. Thinking about the others first lowered it.',
    },
    src: ['Schroeder, Caruso & Epley, 2016', 0],
    learn: "Augustus's rule: write down what the other person did before you write down your own.",
    step: 2,
  });

  scene('struggling', 'Two Mugs', 'The quiet scene', {
    title: 'Before opening',
    feel: {
      walt: 'gentle: leaning in, holding out a second mug',
      sam: 'tired but grateful: reaching for it',
    },
    say: [
      ['walt', "You've been late three times. That isn't like you.", 33],
      ['walt', 'How are you doing?', 33],
      ['sam', 'Not great. Thanks for asking.', 71],
    ],
    numbers: {
      head: 'Learning how to ask may help.',
      unit: '%',
      big: '18% less',
      rows: [['good', 'work-related sick leave after managers had four hours of training on how to talk about it', 18]],
      note: 'One fire service in Australia and only 44 managers. One of its two ways of counting found no clear drop.',
    },
    src: ['Milligan-Saville and others, 2017 (UNSW summary)', 1],
    learn: "Walt's rule: say what you saw, ask how they are, and then wait, even if it gets quiet.",
    step: 3,
  });
})();
