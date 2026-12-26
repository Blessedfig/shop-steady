// "Know yourself": the free short Big Five for owners. Used by the plain screen (knowme.js, #/knowme) and by the
// onboarding game, which draws its own scene from the same questions.
// Christian, Dec 26 2026: owners take a Big Five while getting started, as an option, so they know themselves and the
// app can fit how it works with them.
//   - Questions: the Mini-IPIP (Donnellan and others 2006), 20 public-domain statements, 4 per trait. Only "I" was added
//     in front. Do not reword, drop or add any: the scoring was checked on these words. rev:1 = scored backwards.
//   - "calm" is the opposite end of the trait the researchers call neuroticism, so a high score reads the same way
//     (more of it) on all five.
//   - Levels are where the answers fall on the 1 to 5 scale, not a comparison with other people.
//   - For the owner only. Four of the statements are about mood, so never hand this to someone applying for a job.
//   - good / watch / hire are our plain-words advice, not test results. Never write them as a diagnosis.
(function () {
  const ITEMS = [
    { id: 'e1', trait: 'people', t: 'I am the life of the party.' },
    { id: 'a1', trait: 'warmth', t: "I sympathize with others' feelings." },
    { id: 'c1', trait: 'order', t: 'I get chores done right away.' },
    { id: 'n1', trait: 'calm', t: 'I have frequent mood swings.', rev: 1 },
    { id: 'o1', trait: 'curious', t: 'I have a vivid imagination.' },
    { id: 'e2', trait: 'people', t: "I don't talk a lot.", rev: 1 },
    { id: 'a2', trait: 'warmth', t: "I am not interested in other people's problems.", rev: 1 },
    { id: 'c2', trait: 'order', t: 'I often forget to put things back in their proper place.', rev: 1 },
    { id: 'n2', trait: 'calm', t: 'I am relaxed most of the time.' },
    { id: 'o2', trait: 'curious', t: 'I am not interested in abstract ideas.', rev: 1 },
    { id: 'e3', trait: 'people', t: 'I talk to a lot of different people at parties.' },
    { id: 'a3', trait: 'warmth', t: "I feel others' emotions." },
    { id: 'c3', trait: 'order', t: 'I like order.' },
    { id: 'n3', trait: 'calm', t: 'I get upset easily.', rev: 1 },
    { id: 'o3', trait: 'curious', t: 'I have difficulty understanding abstract ideas.', rev: 1 },
    { id: 'e4', trait: 'people', t: 'I keep in the background.', rev: 1 },
    { id: 'a4', trait: 'warmth', t: 'I am not really interested in others.', rev: 1 },
    { id: 'c4', trait: 'order', t: 'I make a mess of things.', rev: 1 },
    { id: 'n4', trait: 'calm', t: 'I seldom feel blue.' },
    { id: 'o4', trait: 'curious', t: 'I do not have a good imagination.', rev: 1 },
  ];
  const SCALE = [
    [1, 'Not me at all'],
    [2, 'Mostly not me'],
    [3, 'In between'],
    [4, 'Mostly me'],
    [5, 'Very me'],
  ];
  const LEVEL = { low: 'Less of this', mid: 'In the middle', high: 'A lot of this' };

  const TRAITS = [
    {
      id: 'curious',
      name: 'Curiosity and new ideas',
      low: {
        good: 'You stick with what works, and customers know what to expect from you.',
        watch: 'A slow slide can look like "how it has always been". Try one small new thing a month.',
        hire: 'someone who likes trying new products and displays',
      },
      mid: {
        good: 'You can enjoy a new idea and still finish the old one.',
        watch: 'Decide on purpose which ideas get your time.',
        hire: 'whoever the job needs; you can work with idea people and steady people',
      },
      high: {
        good: 'You see chances other owners walk past.',
        watch: 'New ideas can crowd out the last one. Finish or drop one before you start the next.',
        hire: 'a finisher who likes the same steady day',
      },
    },
    {
      id: 'order',
      name: 'Order and follow-through',
      low: {
        good: 'You bend easily when the day changes.',
        watch: 'Bills, reorders and taxes slip first. Let the app remember those for you.',
        hire: 'someone exact, for the books and the counting',
      },
      mid: {
        good: 'You keep things in hand without fussing over them.',
        watch: 'The dull jobs still need a set day of the week.',
        hire: 'someone who will own the job you keep putting off',
      },
      high: {
        good: 'People can count on you, and the paperwork gets done.',
        watch: 'You may redo work that was good enough. Say what "done" looks like, then leave it.',
        hire: 'someone who is easy with customers when the plan falls apart',
      },
    },
    {
      id: 'people',
      name: 'Energy from people',
      low: {
        good: 'You listen, and you do your best thinking in quiet.',
        watch: 'A long day at the counter can wear you out. Plan quiet time after it.',
        hire: 'someone who loves greeting people',
      },
      mid: {
        good: 'You can work the room or the back room.',
        watch: 'Notice which one you are avoiding this week.',
        hire: 'someone for the side you enjoy less',
      },
      high: {
        good: 'You make the shop feel alive, and people come back to see you.',
        watch: 'If they only come for you, you can never take a day off. Introduce your staff by name.',
        hire: 'someone who is happy with quiet back-room work',
      },
    },
    {
      id: 'warmth',
      name: 'Warmth and going along',
      low: {
        good: 'You can say no, and hold a price.',
        watch: 'Blunt can land harder than you meant. Say what was good first.',
        hire: 'a kind person for upset customers and new hires',
      },
      mid: {
        good: 'You can be kind and still be firm.',
        watch: 'Decide early which one a hard talk needs.',
        hire: 'whoever the job needs; you can lead soft and tough people',
      },
      high: {
        good: 'People trust you and tell you the truth.',
        watch:
          'Discounts, favors and late talks with staff cost you money. Write the rule down so it is not you saying no.',
        hire: 'someone comfortable holding the line with vendors and late payers',
      },
    },
    {
      id: 'calm',
      name: 'Calm under pressure',
      low: {
        good: 'You notice trouble early because you care how it goes.',
        watch: 'Do not make big money decisions on a bad day. Sleep on it and look at the numbers.',
        hire: 'a steady shift lead who stays level in a rush',
      },
      mid: {
        good: 'You worry about the right things most of the time.',
        watch: 'In a busy season, set one hour a week to look at the numbers so they do not follow you home.',
        hire: 'someone you can hand the keys to for a real day off',
      },
      high: {
        good: 'A bad week does not shake you, and that steadies everyone else.',
        watch: 'You may shrug off a real warning. Let the numbers tell you when to worry.',
        hire: 'someone who speaks up early when something looks wrong',
      },
    },
  ];

  const SRC = [
    ['The questions: Mini-IPIP, 20 items', 'https://pubmed.ncbi.nlm.nih.gov/16768595/'],
    ['Free for anyone to use, business included', 'https://ipip.ori.org/newPermission.htm'],
  ];
  window.SSKnowMeData = { ITEMS, SCALE, LEVEL, TRAITS, SRC };
})();
