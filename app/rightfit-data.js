// "Who fits which job": the content behind rightfit.js (owner and manager, People > Hiring).
// Christian, Dec 26 2026: what type of person to hire for what type of job, how much to weigh personality and IQ tests,
// the résumé and the rest, and how not to hire a second entrepreneur when the job is steady day-to-day work.
// Rules for this file:
//   - traits: the one or two Big Five traits that go most with doing well in that kind of work, with the size of the link
//     from Wilmot & Ones 2021 (corrected; 0 = no link, 1 = perfect). Even the best is a small help. Never a cut-off.
//   - w: how much each part counts, out of 100. The ORDER follows the research (Sackett 2022: same-questions interview
//     .42, showing the work .33, years on a résumé .07). The exact numbers are our own judgment, and the screen says so.
//   - Never describe a person by age, sex, background, health or family. Only what they do and what they want.
//   - Law: Wisconsin and federal. Re-check with the hiring steps each January.
(function () {
  const CHECKED = '2026-12-26';
  const SRC = {
    wilmot: {
      t: 'Wilmot and Ones 2021: personality and performance by kind of job',
      u: 'https://www.Gwern.net/doc/psychology/personality/conscientiousness/2021-wilmot.pdf',
    },
    sackett: {
      t: 'Sackett and others 2022: what predicts job performance',
      u: 'https://www.Gwern.net/doc/statistics/meta-analysis/2021-sackett.pdf',
    },
    eeoc: {
      t: 'EEOC: employment tests',
      u: 'https://eeoc.gov/laws/guidance/employment-tests-and-selection-procedures',
    },
    eeocmed: {
      t: 'EEOC: when a psychological test is a medical exam',
      u: 'https://www.eeoc.gov/laws/guidance/enforcement-guidance-preemployment-disability-related-questions-and-medical',
    },
    karraker: {
      t: 'Karraker v. Rent-A-Center, explained',
      u: 'https://jaapl.org/content/34/2/255.full',
    },
    wi: {
      t: 'Wisconsin law 111.32(6): who counts as an employer',
      u: 'https://codes.findlaw.com/wi/employment-relations-ch-111/wi-st-111-32/',
    },
  };

  // How much of the job is theirs to run. 1 follow the plan, 2 small calls, 3 run it.
  const FREE = {
    1: {
      t: 'Follow the plan',
      d: 'You set how it is done. They do it well, every time.',
      look: 'Someone who likes a steady day, takes direction without a fight, and feels good when the list is done.',
      watch:
        'Someone who mostly talks about what they would change, or who plans to open their own place soon. They may be great, just not for this job.',
      ad: "This is steady, day-to-day work. We'll show you how we do things and you'll always know what's next. If you like a calm routine and good people, you'll like it here.",
      qs: [
        [
          'Tell me about a job where the steps were set for you. What did you like about it, and what got old?',
          'Good: likes knowing what is next, takes pride in doing it right. Careful: every set way was "stupid" or they quit over it.',
        ],
        [
          'What do you want your work to look like two years from now?',
          'Good: steady work, these hours, this kind of place. Careful: running their own business soon. Ask what they want from this job until then.',
        ],
      ],
    },
    2: {
      t: 'Make small calls',
      d: 'You set the goal. They fix everyday problems without asking.',
      look: 'Someone who handles a small problem alone, then tells you about it.',
      watch: 'Someone who freezes without instructions, or who changes your rules without telling you.',
      ad: "You'll have clear goals and room to use your own judgment. We want someone who can solve a small problem and tell us about it after.",
      qs: [
        [
          'Tell me about a time something went wrong and the boss was not there. What did you do?',
          'Good: a sensible fix, and they told the boss. Careful: waited for hours, or hid it.',
        ],
        [
          'Tell me about a rule at work you disagreed with. What did you do about it?',
          'Good: followed it, then raised it. Careful: quietly ignored it.',
        ],
      ],
    },
    3: {
      t: 'Run it themselves',
      d: 'You agree on the numbers and the limits. The rest is theirs.',
      look: 'A builder: someone who has run something, brings a plan, and wants the result on their shoulders. This is the job for a person like you.',
      watch:
        'A builder who will be checked on every hour. If you cannot let go of it yet, hire for "Make small calls" instead.',
      ad: "This one is yours to run. We'll agree on the goals, the budget and the limits, and you'll decide how to get there.",
      qs: [
        [
          'Tell me about something you ran from start to finish. What were the numbers, and what would you do differently?',
          "Good: real numbers, and they own the mistakes. Careful: only big ideas, or it was always someone else's fault.",
        ],
        [
          'What would you need from me, and what would you want me to stay out of?',
          'Good: clear about money limits and check-ins. Careful: "just trust me".',
        ],
      ],
    },
  };

  // free: the usual amount of freedom. learn: how much quick learning helps (1 a little, 2 some, 3 a lot).
  const JOBS = [
    {
      id: 'counter',
      ic: '🛎️',
      t: 'Front counter',
      ex: 'register, greeting, helping people find things',
      free: 1,
      learn: 1,
      who: 'Shows up on time, stays calm when a customer is short with them, and likes people without needing to be the show.',
      need: ['On time, every time', 'Warm with strangers', 'Careful with money'],
      skip: 'Retail experience or deep product knowledge. You can teach both.',
      traits: [
        ['Dependable', 0.23],
        ['Calm under stress', 0.13],
        ['Outgoing', 0.13],
      ],
      tryout:
        'Ten minutes at the counter: greet you as a customer, find an item, ring up a pretend sale and count back the change.',
      qs: [
        [
          'A customer is upset about something that was not your fault. Walk me through what you say.',
          'Good: listens first, fixes what they can, gets help when stuck. Careful: argues about whose fault it was.',
        ],
        [
          'It is slow for two hours. What do you do?',
          'Good: finds the next useful thing. Careful: phone, or "wait for someone to tell me".',
        ],
      ],
      w: { interview: 40, tryout: 30, refs: 20, resume: 10 },
    },
    {
      id: 'stock',
      ic: '📦',
      t: 'Stock and receiving',
      ex: 'unpacking, counting, shelving, moving things',
      free: 1,
      learn: 1,
      who: 'Likes finishing things, notices when a count is off, and is happy working alone for a few hours.',
      need: ['Careful counting', 'Can do the lifting the job needs', 'Finishes what they start'],
      skip: 'Being chatty. A quiet, exact person is often the better hire here.',
      traits: [
        ['Dependable', 0.24],
        ['Calm under stress', 0.14],
      ],
      tryout: 'A box of 20 items and a packing slip with two mistakes in it. See if they find both and tell you.',
      qs: [
        [
          'The slip says 12 and you count 11. What do you do?',
          'Good: counts again, writes it down, tells someone. Careful: signs for 12.',
        ],
        [
          'Tell me about a job where you did the same thing over and over. How did you keep it right?',
          'Good: a system of their own. Careful: got bored and rushed.',
        ],
      ],
      w: { tryout: 45, interview: 30, refs: 20, resume: 5 },
    },
    {
      id: 'clean',
      ic: '🧹',
      t: 'Cleaning and room turnover',
      ex: 'rooms, homes, the shop after closing',
      free: 1,
      learn: 1,
      who: 'Sees the crumb in the corner, works the same way every time, and can be trusted alone with keys.',
      need: ['Thorough without being watched', 'Honest', 'Gets there reliably'],
      skip: 'A polished interview. Some of the best cleaners are quiet in a chair and brilliant in a room.',
      traits: [
        ['Dependable', 0.24],
        ['Calm under stress', 0.14],
      ],
      tryout:
        'A paid hour on a real room with your checklist. Then look where people usually skip: behind the door, under the bed, the drain.',
      qs: [
        [
          'Walk me through how you clean a bathroom, first thing to last.',
          'Good: an order, top to bottom, and what goes on what. Careful: "I just clean it".',
        ],
        [
          'You break something and nobody saw. What happens next?',
          'Good: tells you right away. Careful: a long pause.',
        ],
      ],
      w: { tryout: 45, interview: 25, refs: 25, resume: 5 },
    },
    {
      id: 'maker',
      ic: '🧁',
      t: 'Kitchen, baking or making things',
      ex: 'food, coffee, crafts, repairs',
      free: 1,
      learn: 2,
      who: 'Clean, quick hands, follows the recipe the same way each time, and keeps their head in a rush.',
      need: ['Makes it right twice in a row', 'Cleans as they go', 'Steady in a rush'],
      skip: 'A signature style, unless you want your menu to change.',
      traits: [
        ['Dependable', 0.24],
        ['Calm under stress', 0.14],
      ],
      tryout:
        'Make your best seller from your written recipe, twice. You are checking that the second matches the first.',
      qs: [
        [
          'Orders are stacking up and one comes back wrong. What do you do first?',
          'Good: fixes the wrong one, says how long the rest will be. Careful: speeds up and hopes.',
        ],
        [
          'Tell me about a recipe or method you had to follow that you would have done differently.',
          'Good: followed it and suggested a change. Careful: changed it without saying.',
        ],
      ],
      w: { tryout: 45, interview: 30, refs: 20, resume: 5 },
    },
    {
      id: 'care',
      ic: '🤲',
      t: 'Caring for people',
      ex: 'in-home help, kids, older adults',
      free: 2,
      learn: 2,
      who: 'Patient and kind on a bad day, and does the small things nobody would notice.',
      need: ['Reliable', 'Patient', 'Speaks up when something is wrong'],
      skip: 'A big personality. Steady and kind matters more.',
      traits: [
        ['Dependable', 0.33],
        ['Kind and cooperative', 0.25],
      ],
      tryout: 'A paid visit beside you. Watch how they talk to the person, not to you.',
      qs: [
        [
          'Tell me about someone who was hard to help. What worked?',
          'Good: patience and a specific thing they tried. Careful: blames the person.',
        ],
        [
          'You notice something worrying but you are not sure. What do you do?',
          'Good: writes it down and calls you the same day. Careful: "not my place".',
        ],
      ],
      w: { interview: 35, refs: 30, tryout: 30, resume: 5 },
    },
    {
      id: 'office',
      ic: '🗂️',
      t: 'Books, orders and office work',
      ex: 'bookkeeping, online orders, emails',
      free: 2,
      learn: 2,
      who: 'Exact, private with what they see, and bothered by a number that does not match.',
      need: ['Accurate', 'Keeps things private', 'Finishes before the deadline'],
      skip: 'A sales personality.',
      traits: [
        ['Dependable', 0.25],
        ['Kind and cooperative', 0.18],
      ],
      tryout:
        'A made-up bank page and receipts with three mistakes. Give them 20 minutes. Never use your real books for this.',
      qs: [
        [
          'Tell me about a mistake you caught that others had missed.',
          'Good: how they found it. Careful: cannot think of one.',
        ],
        [
          'Two people need something from you by noon. What do you do?',
          'Good: asks which matters more, tells both. Careful: does neither well.',
        ],
      ],
      w: { tryout: 40, interview: 30, refs: 25, resume: 5 },
    },
    {
      id: 'sales',
      ic: '🤝',
      t: 'Selling bigger things',
      ex: 'cars, furniture, bookings, business accounts',
      free: 2,
      learn: 2,
      who: 'Follows up when they said they would, asks good questions, and hears "no" without taking it home.',
      need: ['Follows up', 'Listens more than they talk', 'Honest about what they sell'],
      skip: 'The smoothest talker. Being outgoing helps less than being dependable.',
      traits: [
        ['Dependable', 0.27],
        ['Outgoing', 0.14],
      ],
      tryout: 'Have them sell you something from your shop. Count the questions they ask before they pitch.',
      qs: [
        [
          'Tell me about a sale you talked someone out of.',
          'Good: put the customer first and can say why. Careful: "I never would".',
        ],
        [
          'How do you keep track of people you said you would call back?',
          'Good: a list, a calendar, anything they really use. Careful: "I remember".',
        ],
      ],
      w: { interview: 40, tryout: 30, refs: 20, resume: 10 },
    },
    {
      id: 'lead',
      ic: '🧭',
      t: 'Shift lead',
      ex: 'opening, closing, looking after the crew',
      free: 2,
      learn: 2,
      who: 'Already the person others ask. Fair, says the hard thing kindly, and follows your rules when you are not there.',
      need: ['Fair to everyone', 'Calls you at the right time, not every time', 'Does the dull jobs too'],
      skip: 'Being the best at the register. Good at the work and good with the crew are different skills.',
      traits: [
        ['Dependable', 0.17],
        ['Outgoing', 0.14],
      ],
      tryout: 'Act out one talk: someone on the crew is late for the third time. You play the late one.',
      qs: [
        [
          'Tell me about a time you had to correct someone you like.',
          'Good: did it soon, in private, and kept the friendship. Careful: avoided it.',
        ],
        [
          'What would you call me about at home, and what could wait?',
          'Good: safety, money and the police now; the rest in a note. Careful: everything, or nothing.',
        ],
      ],
      w: { interview: 45, refs: 25, tryout: 20, resume: 10 },
    },
    {
      id: 'runner',
      ic: '🔑',
      t: 'Runs it while you are away',
      ex: 'store manager, a second location',
      free: 3,
      learn: 3,
      who: 'A builder who has carried a result before, knows their numbers, and wants the keys.',
      need: ['Has run something', 'Reads the numbers', 'Straight with you about bad news'],
      skip: 'Someone who agrees with everything you say.',
      traits: [
        ['Dependable', 0.17],
        ['Outgoing', 0.14],
      ],
      tryout:
        'Give them one real problem and a week. Pay for the time. Ask for a one-page plan with a cost and a date.',
      qs: [
        [
          'Sales drop by a fifth in one month. What do you look at first?',
          'Good: traffic, then what stopped selling, then hours and staff. Careful: straight to a big sale.',
        ],
        [
          'Tell me about bad news you had to bring the owner.',
          'Good: early, with a fix. Careful: the owner found out another way.',
        ],
      ],
      w: { interview: 40, refs: 30, tryout: 20, resume: 10 },
    },
    {
      id: 'pro',
      ic: '🎓',
      t: 'Licensed or expert work',
      ex: 'electrician, accountant, pharmacist, vet',
      free: 2,
      learn: 3,
      who: 'Has the license, keeps learning, and can explain a hard thing simply.',
      need: [
        'A current license, checked with the state',
        'Recent work you can see',
        'Says "I don\'t know" when they don\'t',
      ],
      skip: 'Fame, or a long list of degrees past the one the job needs.',
      traits: [
        ['Curious', 0.2],
        ['Dependable', 0.14],
      ],
      tryout:
        'Look at finished work and call the people it was done for. Ask them to talk you through one hard case, with names left out.',
      qs: [
        [
          'Tell me about a job that went wrong. How did you find out, and what did you change?',
          'Good: found it themselves and changed something. Careful: nothing ever went wrong.',
        ],
        [
          'Explain the hardest part of this work to me as if I were a customer.',
          'Good: plain words. Careful: talks over your head.',
        ],
      ],
      w: { tryout: 45, refs: 25, interview: 25, resume: 5 },
    },
  ];

  const PARTS = {
    interview: { t: 'Interview', d: 'The same questions for everyone, scored right after.' },
    tryout: { t: 'Tryout', d: 'They show you the work. If you will use what they make, pay for the time.' },
    refs: { t: 'References', d: 'People who supervised them, all asked the same questions.' },
    resume: { t: 'Résumé', d: 'Score only proof that they have done these tasks. Not years, schools or polish.' },
    quiz: {
      t: 'Personality questionnaire',
      d: 'How well the traits this job leans on match. Nothing else from the test.',
    },
  };
  const QUIZ_MAX = 10;
  const LEARN = {
    1: 'A little. You can teach this job, so do not pass on a steady person for a quick one.',
    2: 'Some. The tryout will show it.',
    3: 'A lot. The harder the work, the more it counts. Let the license, the tryout and the hard question show it.',
  };

  // How well each one predicts who does the job well (Sackett 2022, Table 3), in plain words.
  const PREDICT = [
    ['Interview, same questions, scored', 0.42, 'Best'],
    ['Test of what they know about the job', 0.4, 'Best'],
    ['Tryout: they do the work', 0.33, 'Strong'],
    ['IQ or general ability test', 0.31, 'Strong in older studies, weaker (.22) in studies since 2000'],
    ['A loose chat', 0.19, 'Small'],
    ['Big Five: dependable', 0.19, 'Small'],
    ['Years of experience on the résumé', 0.07, 'Almost nothing'],
  ];

  const LAW = [
    'Give the same test, at the same point, to everyone up for that job. Never only to the ones you have doubts about.',
    "Test for the job, not in general. Wisconsin's fair employment law covers you from your first employee; the main federal laws start at 15.",
    'Never use a test made to find depression, anxiety or any other condition. The federal appeals court that covers Wisconsin ruled that one well-known test, the MMPI, is a medical exam, and those are off limits before a job offer.',
    'IQ tests carry the most legal risk. Average scores differ between racial groups, so you would have to show that the job needs it. Ford paid $8.55 million over one such test.',
    'Write down only the 1 to 5 score here. Keep the answers and the report out of the app.',
  ];

  window.SSFitData = { CHECKED, SRC, FREE, JOBS, PARTS, QUIZ_MAX, LEARN, PREDICT, LAW };
})();
