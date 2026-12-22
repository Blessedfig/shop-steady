// The store's writing voice: ready-made styles, what each is good and bad for, and the phrases that give AI away.
// Data only (brandvoice.js does the work). Every style says the same thing, "open until 8 this Thursday", so an owner
// compares the voices and not the news.
// COUNTER-RULE (Christian, Dec 22 2026): every rule comes with when it's the wrong one, so each style has a `not`.
(function () {
  // dials: len short|mixed|long · formal casual|everyday|polished · humor none|little|plenty · who I|we|store · emoji no|some
  const STYLES = [
    {
      id: 'neighbor',
      ic: '🏡',
      t: 'Good neighbor',
      line: 'Plain, warm, and to the point.',
      ex: "We're staying open until 8 this Thursday. If your day runs long, we'll be here. Come on in.",
      best: 'Most small-town shops. Hard to get wrong.',
      not: 'It can blend in. Add a few words only you would say.',
      dials: { len: 'short', formal: 'everyday', humor: 'little', who: 'we', emoji: 'no' },
      rules: ['Plain words a neighbor would use.', 'Say the useful thing first, then the friendly thing.'],
      arrived: 'good news from {store}: {what} is in and waiting for you at the counter.',
      bye: 'See you soon!',
    },
    {
      id: 'bythebook',
      ic: '📊',
      t: 'By the book',
      line: 'The business-school way: clear, polished, no jokes.',
      ex: 'Extended hours this Thursday: we will be open until 8 p.m. We look forward to seeing you.',
      best: 'Costly or serious choices: insurance, repairs, health, money.',
      not: 'On social media it can read like a chain store.',
      dials: { len: 'short', formal: 'polished', humor: 'none', who: 'we', emoji: 'no' },
      rules: ['Lead with the facts: what, when, where.', 'Complete sentences. No slang, no jokes.'],
      arrived: 'this is {store}. {what} has arrived and is ready for pickup at the counter.',
      bye: 'Thank you for your business.',
    },
    {
      id: 'storyteller',
      ic: '📖',
      t: 'Storyteller',
      line: 'Starts with a small true moment, then the news.',
      ex: 'Every week somebody tries the door at five past closing. This Thursday it will open. We are here until 8.',
      best: 'Blogs, Facebook, shops with a history or a character behind the counter.',
      not: 'Some people just need the hours. Put the fact first in texts and signs.',
      dials: { len: 'mixed', formal: 'everyday', humor: 'little', who: 'I', emoji: 'no' },
      rules: [
        'Open on one small, real moment from the notes, then get to the news.',
        'Mix short sentences with longer ones.',
        'If the notes hold no story, do not make one up. Ask for one in "missing" and write it straight.',
      ],
      arrived: "it's {store}. {what} made it here, and it's waiting for you at the counter.",
      bye: 'Come tell us what you think of it.',
    },
    {
      id: 'drywit',
      ic: '😏',
      t: 'Dry wit',
      line: 'Straight-faced and a little funny.',
      ex: "We're open until 8 this Thursday. That's two extra hours to tell yourself you're just looking.",
      best: 'Standing out online. Regulars who already like you.',
      not: 'Never for complaints, bad news or someone who is upset. Go plain then.',
      dials: { len: 'short', formal: 'casual', humor: 'plenty', who: 'we', emoji: 'no' },
      rules: [
        'One dry joke at most, said with a straight face.',
        'Joke about the shop or ourselves, never about a customer or a group of people.',
        'The facts must still be clear to someone who misses the joke.',
      ],
      arrived: "it's {store}. {what} is here, sitting at the counter, waiting for you.",
      bye: 'It has been very patient.',
    },
    {
      id: 'fan',
      ic: '🎉',
      t: 'Big fan',
      line: 'Excited, like telling a friend.',
      ex: "Late night this Thursday! We're open until 8 and we can't wait. Bring a friend and stay a while!",
      best: 'Games, comics, crafts, food, events: things people love.',
      not: 'If every post is excited, none of them are. Save it for real news.',
      dials: { len: 'short', formal: 'casual', humor: 'little', who: 'we', emoji: 'some' },
      rules: ['Show real excitement about one specific thing.', 'One exclamation point per short paragraph at most.'],
      arrived: "it's {store}, and {what} is here! It's waiting for you at the counter.",
      bye: "Can't wait to hear what you think!",
    },
    {
      id: 'courtly',
      ic: '🎩',
      t: 'Old-fashioned courtesy',
      line: 'Gracious and unhurried, like a good letter.',
      ex: 'We will be pleased to keep our doors open until eight o’clock this Thursday evening. Do stop in.',
      best: 'Antiques, jewelry, tailoring, inns, rare books.',
      not: 'In short texts or with a younger crowd it can sound like a costume.',
      dials: { len: 'long', formal: 'polished', humor: 'none', who: 'we', emoji: 'no' },
      rules: ['Courteous, complete sentences.', 'Thank people by name when the notes give one.'],
      arrived:
        'this is {store}. We are pleased to say that {what} has arrived and is being held for you at the counter.',
      bye: 'With our thanks.',
    },
    {
      id: 'own',
      ic: '✍️',
      t: 'My own way of writing',
      line: 'Built from things you already wrote.',
      ex: 'Paste a few of your posts or emails below, and the app copies how you write: sentence length, favorite words, jokes and all.',
      best: 'Anyone whose posts already get answered. Hard for anyone to copy.',
      not: 'Needs about 150 of your own words, not words an AI wrote for you.',
      dials: { len: 'mixed', formal: 'everyday', humor: 'little', who: 'we', emoji: 'no' },
      rules: ['Sound like the writing samples: same rhythm, same kinds of words, same humor.'],
      arrived: 'good news from {store}: {what} is in and waiting for you at the counter.',
      bye: 'See you soon!',
    },
  ];

  const DIALS = [
    ['len', 'Sentences', { short: 'Short', mixed: 'Short and long mixed', long: 'Long and winding' }],
    ['formal', 'Feel', { casual: 'Casual', everyday: 'Everyday', polished: 'Polished' }],
    ['humor', 'Humor', { none: 'None', little: 'A little', plenty: 'Plenty' }],
    ['who', 'Who is talking', { I: '"I"', we: '"We"', store: "The store's name" }],
    ['emoji', 'Emoji', { no: 'Never', some: 'Now and then' }],
  ];

  // aud: public and customer use the store's voice; business is plain unless the owner says otherwise.
  // heart: the owner writes it and the app only fixes spelling (Kirk & Givi 2025: people care less for a heartfelt
  // message they think an AI wrote; it matters much less when the AI only edited).
  const KINDS = {
    post: { t: 'A social media post', aud: 'public', say: 'a social media post of two to five short lines' },
    blog: {
      t: 'A blog post',
      aud: 'public',
      say: 'a blog post of 250 to 500 words with a short title on the first line',
    },
    sign: { t: 'A sign for the store', aud: 'public', say: 'a printed sign of at most 25 words' },
    email: {
      t: 'An email to a customer',
      aud: 'customer',
      say: 'an email to a customer, with a subject on the first line',
    },
    reply: { t: 'An answer to a comment or review', aud: 'customer', say: 'a public reply of one to three sentences' },
    heart: { t: 'A thank-you, an apology or sympathy', aud: 'customer', heart: true, say: 'a personal note' },
    vendor: {
      t: 'An email to a vendor',
      aud: 'business',
      say: 'an email to a supplier, with a subject on the first line',
    },
    formal: {
      t: 'A letter to a bank, landlord, insurer or the city',
      aud: 'business',
      say: 'a formal letter, with a subject on the first line',
    },
  };

  // Phrases readers now take as a sign that nobody wrote it. [pattern, the words to show]
  const AI_TELLS = [
    [/\bdelv(e|es|ing)\b/i, 'delve'],
    [/\btapestry\b/i, 'tapestry'],
    [/\btestament to\b/i, 'a testament to'],
    [/\bin today['’]s (fast-paced|digital|busy|ever)/i, "in today's fast-paced"],
    [/\b(elevate|unlock|unleash|supercharge) your\b/i, 'elevate / unlock your'],
    [/\bgame[- ]changer\b/i, 'game-changer'],
    [/\blook no further\b/i, 'look no further'],
    [/\bnestled (in|on|between)\b/i, 'nestled in'],
    [/\bwhether you['’]re an? .{2,40} or\b/i, "whether you're a … or a …"],
    [
      /\b(is|are|it['’]s|we['’]re|this is)(n['’]t| not) (just|only|merely) .{2,60}[,;.—–-]+ ?(it['’]s|they['’]re|we['’]re|but)\b/i,
      "it's not just …, it's …",
    ],
    [/\b(thrilled|excited|delighted) to announce\b/i, 'thrilled to announce'],
    [/\bembark on\b/i, 'embark on'],
    [/\bseamless(ly)?\b/i, 'seamless'],
    [/\bcurated (selection|collection|experience)\b/i, 'curated selection'],
    [/\bhidden gem\b/i, 'hidden gem'],
  ];

  const data = { STYLES, DIALS, KINDS, AI_TELLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else window.SSBrandVoiceData = data;
})();
