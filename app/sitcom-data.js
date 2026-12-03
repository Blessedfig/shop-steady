// Sitcom stills: the lessons and guides taught through short '80s/'90s TV sitcom scenes with the app's cast.
// One to three stills per lesson, placed BETWEEN its sections (never a wall of comics up front). Each still teaches
// one thing the reader is about to do, and ends with a takeaway that points at the real step.
//
// The cast and how they play (Christian, Dec 3 2026):
//   walt      the lovable lead, the owner: big-hearted, nosy, a little behind on paperwork; his mug is in every scene
//   sam       the oafish new kid with a huge heart: really cares, sometimes can't pull it off, grows into the best of
//             them all. He is the next entrepreneur; the story is grooming him to run his own shop someday
//   june      the tech one: gets people to actually USE the app; her charm lets her tease and push from every side
//   margot    the warm, commanding sitcom mom: runs the room, firm and fond, never flustered for long
//   roscoe    fast-talking lawyer, a rule breaker at heart trying to teach you the rules (that conflict is the joke);
//             Goofus-and-Gallant: what YOU gain or lose by cutting corners vs. by the book, and why the book wins.
//             "Asking for a client"; the PG will-they-won't-they with Margot, kept professional
//   augustus  a respectable '90s sitcom dad who sits you down for the lesson, with deadpan on top: long shaggy-dog
//             setups, a dry anti-climax, then one sincere line. Jokes are original, never borrowed.
//
// Staging (Christian, Dec 3): the interactions between characters are the main dynamic. Nobody talks to the reader
// except as a deliberate fourth-wall break for a direct lesson.
// Rules: no words in the art (balloons, caption boxes and the laugh-track sign are drawn here, over the picture, so
// they stay readable, translatable and screen-reader friendly). Art: app/art/guides/prompts.json ids sitcom-<topic>-<n>,
// made with the art bible pipeline (docs/ART-BIBLE.md); list the id in ART below once the .webp is in the build.
// Until then the scene shows as a script card, so a lesson can get its scenes before its pictures.
//
// Scene fields:
//   at     where it goes: 'now' (after "Why it matters"), 'short' (after the 30-second version),
//          'steps' (after "Do this"), 'end' (before "Go deeper")
//   title  the scene's name, like an episode beat ("Cold open")
//   art    picture id;  cap  optional caption box (narration, top left)
//   say    balloons: [who, text, x]  x = where the speaker's head is, in % across the picture. Balloons sit in a
//          band above the picture (they never cover the art) and their tails point down at x.
//   after  optional script lines under the picture (the beat after the still): [who, text]
//   laugh  the studio audience sign: LAUGHTER, APPLAUSE, OOOOH!, AWWW, CHEERS
//   learn  the takeaway, one or two sentences;  step  which "Do this" step it sets up (1-based), optional
// Per topic: ep (episode title), trope (the classic sitcom setup it is built on, shown on the first slate), and optionally:
//   roscoe  Roscoe's "two shops" card (Goofus and Gallant): {q, cut:{t, gain, cost}, keep:{t, gain, cost}, speech}.
//           Both sides told honestly from the owner's own point of view, landing on why by-the-book wins.
//           Never a how-to for cutting corners.
(function(){
  const WHO = {walt:'Walt', sam:'Sam', june:'June', margot:'Margot', roscoe:'Roscoe', augustus:'Augustus'};
  const ART = ['sitcom-insurance-1','sitcom-insurance-2','sitcom-insurance-3'];
  const art = id => ART.includes(id) ? 'art/guides/' + id + '.webp' : null;

  // Keyed by where they're used: lesson:<id> (How business works), guide:<id>, course:<id>, plan:<id>
  const SCENES = {
    'lesson:insurance': {ep:'The Drip', trope:'The disaster episode', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-insurance-1',
        say:[['walt','Caught it! Who needs insurance?', 30], ['sam','I saved the poetry shelf!', 52], ['june','Walt. That was your coffee.', 75]],
        laugh:'LAUGHTER',
        learn:'A mug is not a plan. One leak, fire or slip-and-fall can close a shop; insurance turns it into a bad month instead.', step:1},
      {at:'short', title:'Act one: three little words', art:'sitcom-insurance-2',
        say:[['margot','Three words decide what you get back: the limit, the deductible, and...', 20], ['roscoe','Ooh! Replacement cost versus actual cash val...', 82]],
        after:[['margot','Hand up first, Roscoe. ...Yes. Very good. Gold star.'], ['walt','(under his breath) Eleven years they\'ve been doing this.']],
        laugh:'OOOOOH!',
        learn:'Limit: the most they will pay. Deductible: what you pay first. Replacement cost pays new-for-old; actual cash value pays old-minus-wear. Ask for replacement cost.', step:3},
      {at:'steps', title:'The den', art:'sitcom-insurance-3',
        cap:'Augustus has a story. It is going somewhere. Eventually.',
        say:[['augustus','1958. Hardware store. Burned to the ground. Insurance man asks, "Do you have a copy of your policy?" I said, "I did. It was in the store."', 28], ['walt','...So what happened?', 66]],
        after:[['augustus','Walt. It was in the store.'], ['augustus','Keep a copy somewhere that isn\'t the thing you\'re insuring, and call your agent every year. That\'s the whole lesson. The rest is just fire.']],
        laugh:'LAUGHTER',
        learn:'Save your policy in Business records today, and put the renewal date on the calendar.', step:1}
    ],
    roscoe:{q:'Skip the policy, or buy it?',
      cut:{t:'Shop A skips it', gain:'Keeps the premium: often a few thousand dollars a year.',
        cost:'One burst pipe, fire next door or slip on the ice and the bill lands on the owner: stock, repairs, lawyer, and rent while closed. Most leases and every lender require coverage, so skipping can also break the lease or the loan.'},
      keep:{t:'Shop B buys it', gain:'Same disaster, a bad month instead of the end. Business income coverage pays the rent while it is closed, and the premium is a write-off.',
        cost:'The premium, every year, for a fire that may never come.'},
      speech:'Believe me, every bone in my body wants to find you an angle here. I looked. I looked hard. There\'s no angle. So let\'s talk about you. Skipping the policy saves you a car payment a year. In exchange you\'re betting the store, your savings, maybe the house, that nothing goes wrong in a hundred-year-old building in Wisconsin for twenty winters. That\'s not a gamble. That\'s a donation you haven\'t made yet. Buy it, write it off, sleep.'}}
  };

  window.SSSitcomData = {WHO, ART, art, SCENES};
})();
