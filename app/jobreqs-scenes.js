// Comic scenes for these pages (sitcom.js draws them). A new one is a script card until its picture passes the art QA
// (docs/ART-BIBLE.md); then move its id to ART in sitcom-data.js. PURPOSE RULE: each one shows the rule it sits next to.
(function () {
  const SC = window.SSSitcomData;
  if (!SC) return;
  const SCN = {
    'jobreqs:pick': {
      ep: 'One List Fits All',
      trope: 'The overeager new boss',
      scenes: [
        {
          at: 'now',
          title: 'Cold open',
          art: 'sitcom-jobneeds-1',
          say: [
            ['walt', 'One list. Everybody gets every test, every license. Fair is fair!', 21],
            ['sam', 'Why do I need a crane license to shelve books?', 51],
            ['margot', "Start with what they'll touch. Then pick the list.", 71],
          ],
          learn:
            "Go by the task, not the title. A worker near patients, children, chemicals or cash needs more than one who isn't.",
        },
      ],
    },
    'jobreqs:shots': {
      ep: 'Too Soon',
      trope: 'The job interview gone sideways',
      scenes: [
        {
          at: 'now',
          title: 'The interview',
          art: 'sitcom-jobneeds-2',
          say: [
            ['walt', 'Welcome! Coffee? Any medical conditions?', 72],
            ['roscoe', 'Whoa. Offer the job first. Then ask everyone in that job the same thing.', 45],
          ],
          learn: 'Make the offer before any health or shot question, and keep the answers out of the HR file.',
        },
      ],
    },
    'jobreqs:childcare': {
      ep: 'She Only Makes the Soup',
      trope: 'The harmless exception',
      scenes: [
        {
          at: 'now',
          title: "The kids' corner",
          art: 'sitcom-jobneeds-3',
          say: [
            ['walt', "The cook doesn't need a background check. She only makes the soup.", 68],
            ['june', 'And walks past twelve kids to make it.', 21],
          ],
          learn: 'In child care the check follows who can reach a child, not who teaches one.',
        },
      ],
    },
    'jobreqs:build': {
      ep: 'Older Than Me',
      trope: 'The eager handyman',
      scenes: [
        {
          at: 'now',
          title: 'The old window',
          art: 'sitcom-jobneeds-4',
          say: [
            ['sam', "I'll have this old paint sanded off in ten minutes!", 27],
            ['augustus', 'That paint is from 1931. So is the lead in it.', 57],
          ],
          learn:
            'Before anyone sands or scrapes in a home built before 1978, they need the lead-safe certificate. The dust harms children most.',
        },
      ],
    },
  };
  Object.assign(SC.SCENES, SCN);
  Object.values(SCN).forEach(e =>
    e.scenes.forEach(s => {
      if (!SC.ART.includes(s.art) && !SC.PENDING.includes(s.art)) SC.PENDING.push(s.art);
    }),
  );
})();
