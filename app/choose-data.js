// "Choosing what to do": lessons on the owner's choices, each with a rule and a counter-rule (Christian, Dec 22 2026:
// "for every rule, I would almost do a counter rule when it's not okay, when it's time to not do that one plan. Like an
// alternative"). Same lesson fields as shift-data.js, plus:
//   counter  [[when the rule is wrong, what to do instead], ...]   basics.js shows it open, right under the steps, so
//            nobody learns the rule without its limits. Any lesson can carry one; COUNTERS below adds them to lessons
//            written elsewhere.
// Loads after the other lesson files, because it adds to their lessons and screens.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-22';
  const PORCH = 'https://ryanholiday.net/5-years-of-lessons-from-running-my-own-bookstore/';
  const JOE = 'https://www.npr.org/2020/02/29/810693474/joe-coulombe-founder-and-namesake-of-trader-joes-dies-at-89';
  const SMALL = 'https://smallbizsurvival.com/2007/06/be-specialist-or-be-generalist.html';
  const PORT = 'https://pubsonline.informs.org/doi/fpi/10.1287/mnsc.2020.3929';
  B.chapters.push(['choose', 'Choosing what to do', 'Who the store is for and where your week goes. Every rule here comes with the times to break it.']);

  const L = {
  whofor: {ch:'choose', ic:'🎯', t:'Who the store is for, and what you leave out', min:4, who:'owner',
    gem:'Pick the customer you serve best, and let that decide what you don\'t carry.',
    now:'A small store can\'t out-stock a big one. It can know one kind of customer better than anyone, and that makes ordering, posting and saying no much easier.',
    tip:'Finish this sentence: "People drive past other stores to come here because..."',
    short:['Pick the customer you serve best. Then look at each shelf, event and post and ask whether it\'s for them.',
      'Leaving things out is the hard half. The Painted Porch, a bookstore in small-town Texas, carries about 1,000 titles, only books its owners love. Trader Joe\'s began when a small chain facing 7-Eleven chose well-educated shoppers on modest pay.'],
    steps:['Write down your five best regulars. What do they buy, and what do they have in common?',
      'Ask three of them: "Why do you come here instead of somewhere else?" Write their exact words.',
      'Finish the sentence: "People drive past other stores to come here because..."',
      'Pick one shelf or product that isn\'t for them, and shrink it for 60 days.',
      {t:'Put the check date on the store calendar, then keep it, fix it or put it back.', href:'#/calendar'}],
    counter:[['Your town is too small to fill the store with one kind of customer.', 'Be the generalist: carry a wide range, but keep one section people would drive for.'],
      ['You just opened and don\'t know who buys yet.', 'Stay broad for a season and write down what people ask for. Choose after you\'ve seen it.'],
      ['Most of your sales ride on one trend.', 'Keep a second steady line, so one fad ending can\'t close the store.']],
    roles:{owner:'You choose the customer. Nobody else can do this part for you.', manager:'Bring the owner what regulars say, in their own words.'},
    deep:[{t:'Specialist or generalist?', p:['A small-town business writer describes two plans that work: carry the widest line your town supports, or be so good at one thing that people travel for it. She warns that being mediocre at either is the same as having no plan.']}],
    ev:[['The Painted Porch in Bastrop, Texas carries about 1,000 titles, only books the owners love, and turns down a second location.', 'Ryan Holiday, owner', PORCH, 'some'],
      ['Facing 7-Eleven, Joe Coulombe aimed his small Los Angeles chain at well-educated people on modest pay. The first Trader Joe\'s opened in 1967.', 'NPR, 2020', JOE, 'some'],
      ['In a small town, either carry a broad range or be good enough to draw people from far away.', 'Small Biz Survival', SMALL, 'some']],
    links:[['How you compare','#/compare'],['Regulars','#/customers']],
    unsure:['These are owners\' stories and trade advice, not experiments. No study we found tells a small store how narrow to go.'],
    mentor:{lead:'augustus', say:'A store for everybody is a waiting room.', add:null}},

  myweek: {ch:'choose', ic:'⏳', t:'Which business gets your week', min:4, who:'owner', calc:'week',
    gem:'Look at what each business pays you for an hour of your time, not just what it sells.',
    now:'If you run more than one thing, the scarce part is you. The loudest business usually takes the week, and it isn\'t always the one that pays.',
    tip:'For one week, write down which business each hour went to. Then set the hours next to the money.',
    short:['Set two numbers side by side for each business: what it leaves you after its costs, and the hours it takes from you.',
      'Then choose one to grow, one to keep steady and one to pause. A study of over 5,700 entrepreneurs found that people with several businesses didn\'t start out ahead. They pulled ahead over time, mostly by closing the weak ones.'],
    steps:['List every business or side line you run, including the small ones.',
      'For one normal week, write down the hours each one took from you.',
      'Next to the hours, write what each one leaves you in a month after its costs.',
      'Mark one to grow, one to keep steady and one to pause.',
      {t:'Put a check date 90 days out on the store calendar, and look again then.', href:'#/calendar'}],
    counter:[['It\'s seasonal, like tourism or holiday candy.', 'Judge it on the whole year, not on this month.'],
      ['It\'s new and still inside the test you set for it.', 'Let the test finish. Judge it on the date you picked, not on a bad week.'],
      ['It brings people to your other business.', 'Count that help too. Pause it for two weeks and see if the other one feels it.'],
      ['It\'s your safety net, or the part you love.', 'Keep it on purpose, with a limit on hours, so it can\'t quietly take the week.']],
    roles:{owner:'Be honest about the hours. Driving, messages and worrying in the evening count.'},
    deep:[{t:'Why closing is a strength', p:['People with more than one business can move their time, money and stock to the next thing, so stopping costs them less. The study found that being willing to stop explained more of their lead than picking better ideas at the start.']}],
    ev:[['Among more than 5,700 entrepreneurs, those with several businesses did no better at the start. They pulled ahead over time, mainly by closing ventures that failed early tests.', 'Santamaria, Management Science, 2022', PORT, 'some']],
    links:[['How you compare','#/compare'],['Store calendar','#/calendar']],
    unsure:['The study covers entrepreneurs in general, not small-town shops. The hourly number is a guide; it can\'t measure what a business means to you.'],
    mentor:{lead:'margot', say:'You can have five businesses. You can\'t have five Mondays.', add:null}}
  };
  const S = {strong:'Strong evidence', some:'Some evidence'};
  Object.entries(L).forEach(([k, l]) => { l.id = k; l.checked = CHECKED; l.sources = l.ev.map(e => e[2]);
    l.deep.push({t:'The research behind it', list:l.ev.map(([f, who, , st]) => f+' ('+who+'; '+S[st].toLowerCase()+')')}); B.lessons[k] = l; });

  // Counter-rules for lessons written in other files.
  const COUNTERS = {
    pivot:[['One bad week, or one angry customer.', 'Wait for the check date. One week is noise.'],
      ['The bills can\'t wait for the test to finish.', 'Skip the test. Call the lender, the landlord and the free SBDC advisor this week.']]
  };
  Object.entries(COUNTERS).forEach(([k, c]) => { if (B.lessons[k]) B.lessons[k].counter = c; });

  // Quick tips and simple steps (learnkit.js; learn-data.js merges these in).
  Object.assign(window.SSShiftLearn = window.SSShiftLearn || {}, {
    'lesson:whofor': {exec:['Know your five best regulars.','Ask three why they come.','Shrink one shelf that isn\'t for them.','In a very small town, stay broad.'],
      simple:[{t:'Write the names of five good regulars.'},{t:'Ask three of them why they come here.'},{t:'Write down what they say.'},{t:'Pick one shelf that is not for them.'},{t:'Make it smaller for 60 days.'},{t:'In a very small town, keep a wide mix.'}]},
    'lesson:myweek': {exec:['Hours next to money, for each business.','Grow one, hold one, pause one.','Check again in 90 days.','Judge seasonal work on the whole year.'],
      simple:[{t:'List each business you run.'},{t:'Write the hours each one took this week.'},{t:'Write what each one leaves you in a month.'},{t:'Pick one to grow and one to pause.'},{t:'If one is seasonal, use the whole year.'},{t:'Look again in 90 days.'}]}
  });
  // One comic still each. The pictures aren't drawn yet, so the lesson shows the script card until they are.
  const SC = window.SSSitcomData;
  if (SC) {
    SC.PENDING = [...(SC.PENDING || []), 'sitcom-whofor-1', 'sitcom-myweek-1'];
    Object.assign(SC.SCENES, {
      'lesson:whofor': {ep:'Something for Everybody', trope:'Trying to please everyone', scenes:[
        {at:'now', title:'Cold open', art:'sitcom-whofor-1',
          feel:{walt:'proud: arms wide in front of a table crowded with one of everything', june:'curious: holding up a single book from the middle of the pile'},
          say:[['walt','Now there\'s something here for everybody!', 30], ['june','Great. Where would a mystery reader look?', 70], ['walt','...Under the fishing lures.', 30]],
          numbers:{head:'One small-town store chose to carry far less.', unit:' titles',
            rows:[['good','Titles at The Painted Porch, Bastrop, Texas',1000]],
            note:'The owner\'s own count. One store\'s choice, not a target for yours.',
            src:[['Ryan Holiday: 5 years of lessons',PORCH]]},
          learn:'June\'s rule: shrink one shelf that isn\'t for your best customer, so the people you serve best can find what they came for.', step:4}]},
      'lesson:myweek': {ep:'Five Mondays', trope:'Too many jobs at once', scenes:[
        {at:'now', title:'Cold open', art:'sitcom-myweek-1',
          feel:{walt:'worn out: five sets of keys spread on the counter in front of him', margot:'calm: pen over a notepad with two columns'},
          say:[['walt','Five businesses, Margot. Five!', 30], ['margot','Which one pays you best for an hour?', 70], ['walt','The one I never have time for.', 30]],
          numbers:{head:'An example: the bigger business can pay less for each hour.', unit:'$',
            rows:[['bad','$24,000 a year at 40 hours a week: about $12 an hour',12],['good','$9,000 a year at 6 hours a week: about $29 an hour',29]],
            note:'Example numbers, rounded. Put in your own under "Tell me more".',
            src:[['Study of owners with several businesses',PORT]]},
          learn:'Margot\'s rule: put the hours next to the money for each business, because the busiest one isn\'t always the one that pays you.', step:3}]}
    });
  }
  const at = (view, id) => { B.learnAt[view] = [...(B.learnAt[view] || []), id]; };
  at('compare', 'whofor'); at('compare', 'myweek');
})();
