// Fixed content for Meeting notes (#/meetings, meetings.js): the kinds of talk and what the note taker may do in each,
// "should I use it?", the words to read out loud, and one lesson. Data only. Sources checked CHECKED.
// The rules are stricter than Wisconsin law on purpose: the law lets one person in the talk agree for everybody, but
// a store runs on trust, and a dozen other states need everyone's yes. So the app always asks everyone.
(function () {
  const CHECKED = '2026-12-24';
  const RCFP = 'https://reporterscommittee.org/reporters-recording-guide/wisconsin';
  const CFR = 'https://www.law.cornell.edu/cfr/text/29/1602.14';
  const EEOC = 'https://www.eeoc.gov/laws/guidance/promising-practices-preventing-harassment?renderforprint=1';
  const MAYER =
    'https://www.mayerbrown.com/en/insights/publications/2026/06/ai-notetakers-productivity-tool-or-emerging-legal-risk';
  const MDN = 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API';

  // hr: sensitive. Listening needs its own owner switch and a device that keeps the sound to itself, and the app's AI
  // never sees the words.
  const KINDS = {
    team: { ic: '👥', t: 'Team meeting', hr: false, tip: 'Good fit. Everyone wants the same list of who does what.' },
    vendor: {
      ic: '📦',
      t: 'Supplier, rep or contractor',
      hr: false,
      tip: 'Good fit. Prices, dates and promises are easy to forget. Ask them first; they may be in a state that needs their yes.',
    },
    plan: { ic: '🧭', t: 'Planning with a partner or manager', hr: false, tip: 'Good fit for decisions and to-dos.' },
    one: {
      ic: '☕',
      t: 'One-on-one or coaching',
      hr: true,
      tip: 'Usually better typed. People open up less when something is listening. Two or three lines you both agree on is plenty.',
    },
    hr: {
      ic: '📁',
      t: 'HR: complaint, warning or letting someone go',
      hr: true,
      tip: 'Always write this one down. Write what was said and done, who was there and what happens next. Leave out guesses and health details.',
    },
  };

  const USE = [
    ['Good fit', 'calm', ['Team meetings', 'Supplier and contractor talks', 'Planning with a partner']],
    [
      'Write it down, but think before listening',
      'amber',
      [
        'Complaints, warnings and firings: a written record is expected, a word-for-word one is a choice. It can make people hold back, and it can be asked for in a lawsuit.',
        'One-on-ones and coaching',
        'Job interviews',
      ],
    ],
    [
      'Leave it off',
      'red',
      [
        'Talking with your lawyer (it could cost you the right to keep that talk private)',
        "Anyone's health, pregnancy or disability",
        'Staff talking with each other about pay, conditions or a union. Never listen in on that.',
        'Any time one person would rather not. No reason needed.',
      ],
    ],
  ];

  const SCRIPT =
    "I'd like the app to take notes while we talk. It turns our words into text. It doesn't save the sound. I'll check the notes before they're kept, and you can ask me to pause any time. Is that okay with everyone? If anyone would rather not, I'll just write notes by hand, and that's fine.";

  const SOURCES = [
    ['Wisconsin recording law (Reporters Committee guide)', RCFP],
    ['How long to keep staff records: 29 CFR 1602.14', CFR],
    ['EEOC: document every complaint', EEOC],
    ['Mayer Brown, June 2026: the risks of AI note takers', MAYER],
    ['MDN: where a browser turns speech into words', MDN],
  ];

  window.SSMeetingsData = { KINDS, USE, SCRIPT, SOURCES, CHECKED };

  // ---------- the lesson ----------
  const B = window.SSBasicsData;
  if (!B) return;
  B.lessons.notetaker = {
    id: 'notetaker',
    checked: CHECKED,
    ch: 'team',
    ic: '🗒️',
    t: 'When to let something take notes, and when to turn it off',
    min: 3,
    comic: false, // asking for a yes is words, not a method a picture shows (PURPOSE RULE, Dec 6 2026)
    who: 'manager',
    now: 'A note taker is great for remembering who said they would do what. In the wrong talk it makes people go quiet, or leaves a record you never meant to make.',
    tip: 'Ask everyone out loud first. One no means you write by hand.',
    short: [
      'Use it for team meetings, suppliers and planning. For complaints, warnings and firings, always keep a written record, and think hard before keeping every word.',
      'Turn it off for your lawyer, for anything about health, and any time someone would rather not.',
    ],
    steps: [
      'Pick what kind of talk it is.',
      'Say out loud that notes are being taken, and how.',
      'Get a yes from each person, including anyone on the phone. One no: write by hand.',
      'Pause when the talk turns private.',
      'Read the notes the same day and fix what is wrong.',
      'Keep the short version: what was decided, who does what, and by when.',
    ],
    firm: 'Never listen in on a talk you are not part of, and stop when anyone says no.',
    counter: [
      [
        'Asking for a yes would stop someone from telling you about a problem.',
        'Leave the app off and just listen. Write down what they said by hand the same day.',
      ],
      [
        'It is a complaint, a warning or a firing.',
        'Type a clear summary instead: what was said and done, who was there, and what happens next.',
      ],
      [
        'It is a two-minute talk with one thing to do.',
        'Skip the notes. Put the job straight on the list, with a name and a date.',
      ],
    ],
    numbers: [
      ['People who must agree under Wisconsin law', '1'],
      ['People who must agree in this app', 'Everyone'],
      ['Keep staff records at least', '1 year'],
    ],
    roles: {
      staff: 'You can always say no to being recorded.',
      manager: 'Ask first, every time, and check the notes the same day.',
      owner: 'Decide if listening is allowed at all, and separately for HR talks.',
    },
    deep: [
      {
        t: 'What the law says',
        p: [
          "In Wisconsin a person who is part of a talk may record it. Recording a talk you are not part of, with nobody's okay, is a felony. About a dozen states, including Illinois, California and Washington, need everyone's okay, so a call across state lines is safest with everyone's yes.",
          'Federal rules say to keep staff records for one year from when they were made or from the decision they are about, whichever is later. If you fire someone, keep their records one year from that day. If a discrimination charge is filed, keep everything about it until it is over.',
        ],
      },
      {
        t: 'Why written beats word for word in most HR talks',
        p: [
          'The EEOC says to document every complaint from start to finish. That means a clear written record, not a recording. Lawyers who study note takers warn that recording an investigation can make people hold back, and that a word-for-word record can be asked for in a lawsuit.',
          'Notes made by a machine can also be wrong, so a person has to read them before anyone relies on them.',
        ],
      },
    ],
    ev: [
      [
        'Wisconsin lets someone who is part of a conversation record it; recording without the needed consent is a felony.',
        'Reporters Committee, Wisconsin recording guide',
        RCFP,
        'official',
      ],
      [
        'Keep personnel records one year from when they were made or the action they are about; one year from a firing; and until the end of any discrimination charge.',
        '29 CFR 1602.14',
        CFR,
        'official',
      ],
      [
        'Employers should "appropriately document every complaint, from initial intake to investigation to resolution."',
        'EEOC, Promising practices for preventing harassment',
        EEOC,
        'official',
      ],
      [
        "Get every person's informed consent, take extra care or skip the tool for legal advice and HR investigations, and have a person check the notes.",
        'Mayer Brown, June 2026',
        MAYER,
        'industry',
      ],
    ],
    links: [
      ['Meeting notes', '#/meetings'],
      ['HR files', '#/hr'],
      ['Notes and logs', '#/notes'],
    ],
    sources: [RCFP, CFR, EEOC, MAYER],
    unsure: [
      "This is general information, not legal advice. The Mayer Brown page is a law firm's advice, not a rule. For a firing, a harassment complaint or a talk across state lines, ask an employment lawyer. Checked " +
        CHECKED +
        '.',
    ],
    mentor: {
      lead: 'roscoe',
      say: 'Ask first, out loud, every time. Nobody ever lost a case because they were polite about the microphone.',
      add: null,
    },
  };
  B.learnAt = Object.assign(B.learnAt || {}, { meetings: ['notetaker'] });
  window.SSShiftLearn = window.SSShiftLearn || {};
  window.SSShiftLearn['lesson:notetaker'] = {
    exec: [
      'Good for team meetings, suppliers and planning.',
      'Ask everyone out loud. One no means write by hand.',
      'HR talks: always write them down, rarely word for word.',
      'Off for lawyers and health.',
      'Read and fix the notes the same day.',
    ],
    simple: [
      { t: 'Open Meeting notes.' },
      { t: 'Tap the kind of talk.' },
      { t: 'Type who is there.' },
      { t: 'Read the words on the screen out loud.' },
      { t: "Everyone said yes? Tap Start listening. If not, tap I'll type." },
      { t: 'Read the notes, fix them, and save.' },
    ],
  };
})();
