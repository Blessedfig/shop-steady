// Story scenes for the game look (Dec 20 2026, AI council run "game mode", see docs/STORY-MODE.md).
// Running the real store is the game: each scene plays when the store's own data says something real happened,
// and every choice opens the real screen where the work gets done. The story never branches; the work does.
//
// One scene = one job (teach, mark progress, help decide, build a habit). Rules every scene follows (tests/story-test.js):
//   - "when" only names facts from story.js FACTS. A fact that can't be known (no data yet) never fires a scene.
//   - 4 to 8 short lines; cast from the six-person lineup; {store} is the only placeholder (no customer or staff names).
//   - Every scene ends with a "Not now" choice. Choices only open screens; nothing is changed from a scene.
//   - No streaks, no ranking, no "failed / behind / should have". A count of good days, never a chain to break.
//   - Owner only for now (audience 'owner'). Money and people scenes come later, after the 3-week test.
// Christian is the final editor of every line.
(function(root){
  'use strict';
  const STORY = {
    chapters: [
      {id:1, t:'Finding Your Feet', what:'Sam thinks running a bookstore means selling books. Walt and the mentors show him it means systems you can count on, and you prove each one by doing it in your real store.'}
    ],
    scenes: [
      {id:'ch1-open-for-business', chapter:1, order:1, t:'Open for Business', audience:'owner', priority:50,
        job:'Build confidence in the store\'s foundations.',
        when:{fact:'setup.done', eq:true},
        cast:['walt','june'],
        lines:[
          {who:'june', mood:'celebrating', text:'{store} is set up. Name, you, your register. That was the boring part, and it\'s done.'},
          {who:'walt', mood:'happy', text:'Now the real work: the same good start every morning.'},
          {who:'june', mood:'thinking', text:'Your opening checklist is that start. Five to nine steps, the ones that really matter.'},
          {who:'walt', mood:'proud', text:'Short lists get done. Long lists get skimmed.'}
        ],
        choices:[
          {label:'Look over my opening checklist', go:'checklists'},
          {label:'Not now', go:null}
        ]},

      {id:'ch1-before-the-bell', chapter:1, order:2, t:'Before the Bell', audience:'owner', priority:40,
        job:'Show why preparing before the door opens pays off.',
        when:{fact:'checklist.open_done_days', gte:1},
        cast:['walt','sam'],
        lines:[
          {who:'sam', mood:'surprised', text:'Every step of the opening list, ticked. Before the first customer, even.'},
          {who:'walt', mood:'happy', text:'That\'s the quiet win nobody sees. Lights on, till counted, door unlocked on time.'},
          {who:'sam', mood:'thinking', text:'So when it gets busy, there\'s nothing left to remember?'},
          {who:'walt', mood:'proud', text:'Right. The list remembers, so your head is free for the people.'}
        ],
        choices:[
          {label:'Open today\'s checklist', go:'checklists'},
          {label:'Not now', go:null}
        ]},

      // Blind audition winner (3 of 3 council votes). "Paid but never ordered" is the real alarm on Order a book.
      {id:'ch1-a-book-we-dont-have', chapter:1, order:3, t:'A Book We Don\'t Have', audience:'owner', priority:90,
        job:'Teach the full special-order loop: order it, give a realistic date, call when it lands.',
        when:{fact:'orders.paid_count', gte:1},
        cast:['sam','walt','augustus'],
        lines:[
          {who:'sam', mood:'celebrating', text:'First special order! I wrote it on my hand so we won\'t forget.'},
          {who:'walt', mood:'happy', text:'Good instinct, wrong notebook, Sam. The app\'s holding it now.'},
          {who:'augustus', mood:'thinking', text:'Taking the order is the handshake. Ordering the book is keeping your word.'},
          {who:'walt', mood:'thinking', text:'Three steps: order it from the supplier, give the customer a realistic date, call when it lands.'},
          {who:'augustus', mood:'proud', text:'Quote a date you can beat, not one you hope for. Customers forgive slow. They don\'t forgive surprised.'},
          {who:'sam', mood:'worried', text:'And if I forget step one?'},
          {who:'walt', mood:'happy', text:'There\'s a "paid but never ordered" alarm for that. It remembers so you don\'t have to. Your hand can retire.'}
        ],
        choices:[
          {label:'Order it from the supplier', go:'@order'},
          {label:'Tell the customer the arrival date', go:'@order'},
          {label:'Not now', go:null}
        ]},

      // A count of mornings, never a streak: missing a day takes nothing away.
      {id:'ch1-getting-the-hang', chapter:1, order:4, t:'Getting the Hang of It', audience:'owner', priority:30,
        job:'Build the habit of repeatable systems, without streak pressure.',
        when:{fact:'checklist.open_done_days', gte:3},
        cast:['sam','margot'],
        lines:[
          {who:'margot', mood:'happy', text:'Three mornings now with the whole opening list done.'},
          {who:'sam', mood:'surprised', text:'I didn\'t even notice. It just felt like opening.'},
          {who:'margot', mood:'proud', text:'That\'s a system. It works on your tired days too, not only your good ones.'},
          {who:'sam', mood:'thinking', text:'So if a step always gets skipped, maybe it\'s the wrong step?'},
          {who:'margot', mood:'proud', text:'Exactly. Fix the list, not the person.'}
        ],
        choices:[
          {label:'Tune my opening checklist', go:'checklists'},
          {label:'Not now', go:null}
        ]},

      {id:'ch1-finding-your-feet', chapter:1, order:5, t:'Finding Your Feet', audience:'owner', priority:20,
        job:'Mark real progress and point to the next thing to learn.',
        when:{seen:['ch1-open-for-business','ch1-before-the-bell','ch1-a-book-we-dont-have','ch1-getting-the-hang']},
        cast:['walt','sam'],
        lines:[
          {who:'sam', mood:'thinking', text:'Set up, opened right, first special order looked after. Is that the whole job?'},
          {who:'walt', mood:'happy', text:'That\'s the floor you stand on. You found your feet in your own store, not a practice one.'},
          {who:'sam', mood:'surprised', text:'So what\'s next?'},
          {who:'walt', mood:'proud', text:'Pick one thing to learn this week. One. The store will still be here.'}
        ],
        choices:[
          {label:'Pick a lesson in How business works', go:'basics'},
          {label:'Not now', go:null}
        ]}
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = STORY;
  else root.SSStoryData = STORY;
})(typeof window !== 'undefined' ? window : this);
