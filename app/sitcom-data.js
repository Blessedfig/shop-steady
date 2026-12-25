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
// Each still is a standalone gag (Christian, Dec 3): setup and punchline in 2 or 3 short balloons, punchline last,
// nothing trailing off and nothing spilling under the picture. It frames the lesson; the tutorial below teaches it.
// Staging (Christian, Dec 3): the interactions between characters are the main dynamic. Nobody talks to the reader
// except as a deliberate fourth-wall break for a direct lesson.
// Rules: no words in the art (balloons and caption boxes are drawn here, over the picture, so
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
//   numbers  optional chart beside the picture: what doing it right saves you, in dollars:
//          {head (the one-line headline), rows:[[kind 'good'|'bad'|'plain', label, dollars]], unit ('%' for shares), note, src:[[title, url]]}
//          The picture shows what happens; the numbers show what it costs or saves. Label examples as examples.
//   learn  the takeaway, one or two sentences;  step  which "Do this" step it sets up (1-based), optional
// Per topic: ep (episode title), trope (the classic sitcom setup it is built on, shown on the first slate), and optionally:
//   roscoe  Roscoe's "two shops" card (Goofus and Gallant): {q, cut:{t, gain, cost}, keep:{t, gain, cost}, speech}.
//           Both sides told honestly from the owner's own point of view, landing on why by-the-book wins.
//           Never a how-to for cutting corners.
(function(){
  const WHO = {walt:'Walt', sam:'Sam', june:'June', margot:'Margot', roscoe:'Roscoe', augustus:'Augustus'};
  const ART = ['sitcom-access-1', 'sitcom-adviser-1', 'sitcom-allin-1', 'sitcom-approach-1', 'sitcom-bills-1', 'sitcom-buyused-1', 'sitcom-cash-1', 'sitcom-cash-2', 'sitcom-checkin-1', 'sitcom-checklist-1', 'sitcom-circles-1', 'sitcom-clockin-1', 'sitcom-contracts-1', 'sitcom-cooldown-1', 'sitcom-custbroke-1', 'sitcom-damage-1', 'sitcom-disaster-1', 'sitcom-disaster-2', 'sitcom-disclose-1', 'sitcom-drawer-1', 'sitcom-events-1', 'sitcom-findout-1', 'sitcom-govorder-1', 'sitcom-greet-1', 'sitcom-greet-2', 'sitcom-guide-amazon', 'sitcom-guide-bookazine', 'sitcom-guide-damaged', 'sitcom-guide-ein', 'sitcom-guide-facebook', 'sitcom-guide-faire', 'sitcom-guide-hachette', 'sitcom-guide-harper', 'sitcom-guide-helper', 'sitcom-guide-instagram', 'sitcom-guide-lunar', 'sitcom-guide-macmillan', 'sitcom-guide-mailbox', 'sitcom-guide-orderin', 'sitcom-guide-permit', 'sitcom-guide-pinterest', 'sitcom-guide-prh', 'sitcom-guide-prhss', 'sitcom-guide-quickbooks', 'sitcom-guide-refs', 'sitcom-guide-s211', 'sitcom-guide-san', 'sitcom-guide-scholastic', 'sitcom-guide-shopify', 'sitcom-guide-ss', 'sitcom-guide-storefront', 'sitcom-guide-stripe', 'sitcom-guide-twilio', 'sitcom-handoff-1', 'sitcom-healthwriteoff-1', 'sitcom-help-1', 'sitcom-hiremath-1', 'sitcom-hiring-1', 'sitcom-howlong-1', 'sitcom-incometax-1', 'sitcom-incometax-2', 'sitcom-insurance-1', 'sitcom-insurance-2', 'sitcom-insurance-3', 'sitcom-interview-1', 'sitcom-keepmin-1', 'sitcom-kidsalone-1', 'sitcom-kidsback-1', 'sitcom-kidsbusy-1', 'sitcom-lettinggo-1', 'sitcom-licenses-1', 'sitcom-licenses-2', 'sitcom-listorder-1', 'sitcom-loans-1', 'sitcom-loans-2', 'sitcom-lookback-1', 'sitcom-myweek-1', 'sitcom-neighbors-1', 'sitcom-oneboss-1', 'sitcom-orderonce-1', 'sitcom-outlist-1', 'sitcom-ownerhealth-1', 'sitcom-ownerpay-1', 'sitcom-ownerpay-2', 'sitcom-paidfirst-1', 'sitcom-papers-1', 'sitcom-pickup-1', 'sitcom-pivot-1', 'sitcom-postright-1', 'sitcom-property-1', 'sitcom-property-2', 'sitcom-rarebooks-1', 'sitcom-realnumber-1', 'sitcom-records-1', 'sitcom-records-2', 'sitcom-regulars-1', 'sitcom-reviews-1', 'sitcom-rewards-1', 'sitcom-salestax-1', 'sitcom-salestax-2', 'sitcom-scanner-1', 'sitcom-schedule-1', 'sitcom-sellsocial-1', 'sitcom-shelfphoto-1', 'sitcom-shopifyconnect-1', 'sitcom-shrink-1', 'sitcom-shrink-2', 'sitcom-skills-1', 'sitcom-slowmonth-1', 'sitcom-smalllosses-1', 'sitcom-socialmistakes-1', 'sitcom-staffmeet-1', 'sitcom-staffmissing-1', 'sitcom-structure-1', 'sitcom-structure-2', 'sitcom-struggling-1', 'sitcom-takeorder-1', 'sitcom-talkers-1', 'sitcom-talkers-2', 'sitcom-teamvoice-1', 'sitcom-theft-1', 'sitcom-trends-1', 'sitcom-turndown-1', 'sitcom-upset-1', 'sitcom-vendormeet-1', 'sitcom-voice-1', 'sitcom-wantbook-1', 'sitcom-warmcap-1', 'sitcom-whichplatforms-1', 'sitcom-whodoes-1', 'sitcom-whofor-1', 'sitcom-writeoffs-1', 'sitcom-writeoffs-2'];
  const art = id => ART.includes(id) ? 'art/guides/' + id + '.webp' : null;
  // Scripted and prompted, waiting to be drawn in ChatGPT and pass the art QA (fresh chat, hands, sheets). Until then the
  // scene shows its balloons and numbers without a picture. Move an id to ART once its checked .webp is saved.
  const PENDING = ['sitcom-shopcapital-1','sitcom-paycash-1','sitcom-fivecs-1','sitcom-dscr-1','sitcom-fundingpaths-1','sitcom-buscredit-1','sitcom-persguar-1','sitcom-mca-1','sitcom-loanmeeting-1','sitcom-buybudget-1','sitcom-aichats-1','sitcom-bookmix-1','sitcom-rulechange-1','sitcom-dayoff-1','sitcom-planreaders-1','sitcom-investorfit-1','sitcom-buildingneeds-1'];

  // Keyed by where they're used: lesson:<id> (How business works), guide:<id>, course:<id>, plan:<id>
  const SCENES = {
    'lesson:insurance': {ep:'The Drip', trope:'The disaster episode', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-insurance-1',
        say:[['walt','Caught it. Who needs insurance.', 30], ['sam','I saved the poetry shelf!', 52], ['june','Walt. That was your coffee.', 75]],
        numbers:{head:'A year of coverage: about $1,900. One bad day without it: $35,000 to $80,000.',
          rows:[['good','A year of a business owner\'s policy for a storefront',1920],['bad','Average water or freezing damage claim',35000],['bad','Average customer slip-and-fall claim',45000],['bad','Average fire claim',80000]],
          note:'Claims are 2025 small-business averages, and they cover repairs only, not the weeks you are closed. The policy is the middle of what storefront shops pay ($131 to $190 a month).',
          src:[['The Hartford small-business claims study, Dec 2025','https://www.insurancejournal.com/news/national/2025/12/10/850545.htm'],['Insureon: what a business owner\'s policy costs','https://www.insureon.com/small-business-insurance/business-owners-policy/cost']]},
        learn:'A mug is not a plan. One leak, fire or slip-and-fall can close a shop; insurance turns it into a bad month instead.', step:1},
      {at:'short', title:'Act one: three little words', art:'sitcom-insurance-2',
        say:[['margot','Three words decide what insurance pays you. Anyone?', 20], ['roscoe','Limit, deductible, replacement cost. I\'ll take my gold star in cash.', 82]],
        numbers:{head:'Same fire, same shelves: replacement cost pays you $10,000 more.',
          rows:[['good','Replacement cost pays',19500],['bad','Actual cash value pays',9500]],
          note:'Example: $20,000 of 8-year-old shelving and fixtures, worn to half their value, and a $500 deductible (the usual deductible on a small-business policy).',
          src:[['Insureon: what a business owner\'s policy costs','https://www.insureon.com/small-business-insurance/business-owners-policy/cost']]},
        learn:'Limit: the most they will pay. Deductible: what you pay first. Replacement cost pays new-for-old; actual cash value pays old-minus-wear. Ask for replacement cost.', step:3},
      {at:'steps', title:'The den', art:'sitcom-insurance-3',
        say:[['augustus','1958, my store burned down. The insurance man asked for my copy of the policy.', 28], ['walt','Let me guess. It was in the store.', 66], ['augustus','Right. Keep a copy somewhere that won\'t burn.', 28]],
        numbers:{head:'A 10-minute call each year can be worth $30,000.',
          rows:[['plain','What a total loss would cost to replace today',90000],['bad','What a limit set 5 years ago pays',59500],['good','What it pays after a yearly call to raise the limit',89500]],
          note:'Example: a shop whose stock and fixtures grew from $60,000 to $90,000 since the policy was written, with a $500 deductible. Your limit is the most the policy will ever pay.'},
        learn:'Save your policy in Business records today, and put the renewal date on the calendar.', step:1}
    ],
    roscoe:{q:'Skip the policy, or buy it?',
      cut:{t:'Shop A skips it', gain:'Keeps the premium: often a few thousand dollars a year.',
        cost:'One burst pipe, fire next door or slip on the ice and the bill lands on the owner: stock, repairs, lawyer, and rent while closed. Most leases and every lender require coverage, so skipping can also break the lease or the loan.'},
      keep:{t:'Shop B buys it', gain:'Same disaster, a bad month instead of the end. Business income coverage pays the rent while it is closed, and the premium is a write-off.',
        cost:'The premium, every year, for a fire that may never come.'},
      speech:'Believe me, every bone in my body wants to find you an angle here. I looked. I looked hard. There\'s no angle. So let\'s talk about you. Skipping the policy saves you a car payment a year. In exchange you\'re betting the store, your savings, maybe the house, that nothing goes wrong in a hundred-year-old building in Wisconsin for twenty winters. That\'s not a gamble. That\'s a donation you haven\'t made yet. Buy it, write it off, sleep.'}}
  };

  window.SSSitcomData = {WHO, ART, PENDING, art, SCENES};
})();
