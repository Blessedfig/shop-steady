// Region layer (Christian, Dec 4 2026): the same tutorials, tuned to the people of a region. Each region can
// replace the wording, examples, defaults and comic lines of any lesson, guide extra or sitcom scene, field by field.
// Anything a region leaves out shows the plain ("neutral") version. Regional campaigns sell one region at a time.
//
// Pick a region: Settings saves localStorage 'ss_region'; ?region=neutral|midwest in the address overrides it
// (handy for a before-and-after). Default: midwest (the first region, Antigo and rural Wisconsin).
//
// Rules for writing a region (checked by node tools/scene-lint.js --region):
//   - Everything local must come from research or from Christian. Each region lists its sources in `src`.
//   - Local sayings, jokes and taboos are NOT researched yet. A phrase goes in `phrases` with ok:false until a
//     local person (Christian) confirms it; the lint warns on every unconfirmed phrase, and the app never shows one.
//   - No hype words, no therapy-speak, no current politics, no business cast as a villain, no numbers about local
//     poverty, health or crime, no real townspeople without fresh written consent.
//   - Hard things are weather, not villains: every struggle sits beside a real local strength.
//
// Overlay shape: lessons[<basics lesson id>] = {now, tip, short:[], steps:[], roles:{}, ...} replaces those fields;
// learn['lesson:<id>'] = {exec:[], simple:[]}; scenes['lesson:<id>'] = {<scene index>: {say:[], learn}}.
window.SSRegion = (function(){
  const REGIONS = {
    neutral: {name:'Plain (no region)'},

    midwest: {
      name:'Midwest: Antigo and rural Wisconsin',
      src:['docs/REGIONS.md (Midwest)', 'Antigo character bible (Dec 4 2026 export)', 'knowledge pack research reports on Antigo and Langlade County'],
      // Who reads this, from the research: a factory-and-farm town; three factory shifts, 12-hour hospital nights,
      // the school year; median household income about $46,000; people join things (parish, lodge, club, co-op).
      voice:{
        say:['Plain words and the dollar cost first, then the benefit.', 'Short steps a tired person can do on a break.',
          'Courtesy to every rank: the same respect for the part-timer and the owner.', 'Show the lesson; never preach it.',
          'No current politics. No business is ever the bad guy.', 'Struggles are weather, not villains; pair each with a local strength.'],
        civic:['Talk about it.', 'Be courteous to strangers.', 'Don\'t be a knocker.'] // the town's own 1885 program (researched: fifth-avenue-history.md)
      },
      // Calendar defaults the tutorials use for examples (researched, Design bible: Antigo).
      calendar:{
        peak:'early December, before the Christmas rush',
        slow:'March and April (the weakest months on every local measure; good for setup and training)',
        window:'mid-November to mid-December, the best downtown weeks',
        winter:'frozen pipes, ice dams and icy front steps from December to March',
        harvest:'the seed potato dig, mid-September to October: long days, short window',
        deer:'the gun deer opener weekend in late November (blaze orange), which is also Downtown Widows Weekend',
        shifts:'three factory shifts, 12-hour hospital nights and the school year'
      },
      // Period lines from the town's own newspapers and county history (public domain, each checked against the
      // scan or archive page in the knowledge pack). These are quoted history, used with the date and paper named.
      // Crimes, injuries and deaths stay out (the knowledge pack marks them "not for the game").
      history:[
        {q:'Talk about it. Don\'t be a knocker. Be courteous to strangers. Beautify the streets.', src:'Antigo\'s 1885 "program for city advancement" (fifth-avenue-history.md)', use:'the town\'s civic manners; owner and staff courtesy lessons'},
        {q:'Our annual fire was a little late', src:'Antigo Republican, Jan. 5, 1893, p. 1', use:'the town\'s own deadpan about hard luck; Augustus\'s register'},
        {q:'the city did not own a safe', src:'Weekly News Item, Dec. 12, 1891, p. 5 (the city\'s records burned in the clerk\'s store)', use:'backups and business records'},
        {q:'$40,000 of stock, insured for $28,500', src:'Weekly News Item, Dec. 12, 1891, p. 5 (Strasser\'s general store, the Fifth Avenue fire)', use:'insurance: coinsurance and insuring stock at its peak'},
        {q:'Fire That at First Seems a Joke.', src:'Antigo Daily Journal headline, Dec. 14, 1910, p. 8 (Krom\'s store, stocked for Christmas, a total loss)', use:'insurance: the December peak; small problems taken seriously'},
        {q:'the doors had to be locked', src:'Daily Journal, Dec. 5, 1910, p. 3 (Wigderson\'s opening day, four times so the clerks could keep up)', use:'a good problem: staffing a rush'},
        {q:'a good hotel town and a good show town', src:'Weekly News Item, Dec. 24, 1887, p. 3', use:'local pride, visitors'},
        {q:'Tornado plainly visible from the city', src:'Antigo Daily Journal headline, June 16, 1922, p. 1 (the city was spared)', use:'deadpan weather headlines'},
        {q:'the surprise voters', src:'Dessureau, History of Langlade County (1922), p. 101: settlers camped overnight and outvoted the Wolf River settlement by about six votes in 1879', use:'showing up; civic life'},
        {q:'a barrel of lemonade', src:'Antigo Daily Journal, Feb. 14, 1931, p. 9 (how the town greeted the first train, Aug. 15, 1881)', use:'welcomes and grand openings'},
        {q:'paying for papers in produce', src:'Dessureau 1922, p. 11', use:'barter and trade credit, then and now'}
      ],
      // Present-day speech. The research found dialect only at regional level (North Central English), and nothing on
      // local humor, so every line waited for Christian; he approved all 10 on Dec 6 2026. Use sparingly (Sam, Walt). ok:false lines are never shown.
      phrases:[
        {say:'Come with?', src:'North Central dialect (Antigo regional culture and population studies, weak: region extrapolated to Antigo)', ok:true, by:"Christian, Dec 6 2026"},
        {say:'Bring it with.', src:'same', ok:true, by:"Christian, Dec 6 2026"},
        {say:'How goes it?', src:'same', ok:true, by:"Christian, Dec 6 2026"},
        // Wisconsin Englishes Project and Salmons, via the Midwest research doc (claude.ai/artifact/5vTSaTcU9qtbdTBe4zbqt1).
        // Grammar features first; never spell an accent; the strongest local voice goes to the warmest, smartest character.
        {say:'Come here once.', note:'"once" as a softener (German mal)', src:'Wisconsin Englishes Project', ok:true, by:"Christian, Dec 6 2026"},
        {say:'Is the coffee on yet?', note:'"yet" meaning still', src:'Wisconsin Englishes Project', ok:true, by:"Christian, Dec 6 2026"},
        {say:'Can you borrow me a pen?', note:'"borrow" meaning lend', src:'Wisconsin Englishes Project', ok:true, by:"Christian, Dec 6 2026"},
        {say:'Ope.', note:'northern Wisconsin and Minnesota; a fit for Sam\'s fumbles', src:'Wisconsin Englishes Project', ok:true, by:"Christian, Dec 6 2026"},
        {say:'bubbler', note:'drinking fountain', src:'Wisconsin Englishes Project', ok:true, by:"Christian, Dec 6 2026"},
        {say:'bakery', note:'donuts, rolls and other baked goods, not only the shop', src:'Wisconsin English Words, University Place, PBS Wisconsin (https://pbswisconsin.org/watch/university-place/university-place-wisconsin-english-words-ep-386/)', ok:true, by:"Christian, Dec 24 2026"},
        {say:'golden birthday', src:'Wisconsin Englishes Project', ok:true, by:"Christian, Dec 6 2026"},
        {say:'sheepshead', note:'the card game', src:'Wisconsin Englishes Project', ok:true, by:"Christian, Dec 6 2026"}
      ],

      lessons:{
        insurance:{
          now:'In an old downtown building, one frozen pipe in February or one fall on an icy front step can cost more than the shop clears in a year. A storefront policy runs about $160 a month, and it turns that day into a bad month instead.',
          tip:'You pay a little every month so one bad day doesn\'t take the whole store with it.',
          short:['Insurance moves a big, rare loss off your shoulders for a small, steady price. Most small shops start with a Business Owner\'s Policy (BOP): property (your stock, fixtures and computers, plus the building if you own it), general liability (a customer slips on the ice by your door, or something of theirs gets damaged) and business income (pays your bills while you are closed after a covered loss).',
            'Three words decide what you get back: the limit (the most they pay), the deductible (what you pay first) and replacement cost vs actual cash value (new-for-old, or old minus wear).'],
          steps:['Find your policy (or the declarations page) and save a copy in Business records. No policy? Call an independent agent in town: they quote several companies at once and know which ones pay up after a freeze.',
            'Check the contents limit covers your stock at its peak, early December before the Christmas rush, at what you paid for it, plus fixtures and computers.',
            'Ask your agent five questions: Is it replacement cost? Is there a coinsurance clause? Is employee theft covered? Are frozen pipes and water backup covered? Is business income included, and for how long?',
            'If you own the building: some downtown buildings here go back to the 1880s. Make sure the building limit covers rebuilding today, and ask about "ordinance or law" coverage (an old building must be rebuilt to today\'s code).',
            {t:'Put the renewal date in the store calendar, and log the premium as an Insurance expense.', href:'#/expenses'}],
          addP:{'Coinsurance: the trap in the fine print':['It has happened on Fifth Avenue. In December 1891 a fire took Strasser\'s general store at the Superior corner. The stock was worth $40,000 and insured for $28,500, about 71% (Weekly News Item, Dec. 12, 1891). Under an 80% clause today, that gap would cut every claim, not just the big one.']},
          roles:{staff:'If someone gets hurt or something breaks, help first. Then, before your shift ends, write down what happened, when, and who saw it, and tell the owner. Don\'t say whose fault it was.',
            lead:'Same, plus take photos of the spot (the ice, the wet floor, the shelf) and keep any broken item.'}
        },
        disaster:{
          now:'An hour and a phone video cost nothing, and they decide whether you reopen. Fifth Avenue has burned more than once: in 1891 the city\'s own records went up in the clerk\'s store because "the city did not own a safe" (Weekly News Item, Dec. 12, 1891).',
          tip:'If the store burned tonight, could you prove what was in it? A five-minute video of every shelf answers that.',
          steps:['Walk the store with your phone and record a video of every shelf, fixture and the back room. Redo it every year in early November, before the Christmas stock comes in.',
            {t:'Keep a copy of the app\'s data outside the store: download it under Settings > Setup (once a month is a good habit).', href:'#/setup'},
            'Write down who to call: insurance agent and claim number, landlord, utilities, the furnace repair shop, alarm company, bank, key vendors. Keep a copy at home.',
            'Show every staff member the exits, the fire extinguisher, the power and water shut-offs and the furnace. In a cold snap, everyone should know what to do if the heat fails overnight and the pipes start to freeze.',
            'Use strong passwords and two-step sign-in on email, Shopify and the bank.']
        },
        records:{
          tip:'In 1891 Antigo\'s city records burned because "the city did not own a safe." Every receipt you snap is kept in the app, not in the store. Hosted nightly backups aren\'t running yet (Sign-in safety > Backups shows when they are), so download a copy of your data now and then (Settings > Setup).'
        },
        cash:{
          now:'Add up one month of rent, heat, insurance, loan payments and payroll: that is the cushion to aim for. Here, March and April are the slowest months on every local measure, and the bills don\'t shrink with them. A cushion carries you to summer and the December rush.',
          steps:['Add up one month of fixed costs (rent or mortgage, heat and utilities, insurance, loan payments, payroll, software).',
            'Open a separate savings account for the cushion, and one for taxes (sales tax and income tax). A local credit union or bank is fine.',
            'Set an automatic weekly transfer, even a small one. Raise it after the mid-November to mid-December rush, so it is there in March.',
            {t:'Check "left over this month" every week.', href:'#/week'}]
        },
        // Dec 24 2026: the small-town Midwest as the first worked example of "learn your own town". Region-wide findings
        // only; the visit-and-favor custom is labeled as owners' accounts, because no study measured it.
        neighbors:{
          addP:{'Your region':['Small-town Midwest, as an example. A study of more than 1.5 million Americans put the north-central states in a group it called friendly and conventional (Rentfrow and others, 2013). That is an average, and it says nothing sure about the owner next door.',
            'Even here the states differ. On the 50-state list of strict customs, where 1 is the strictest, Indiana came 15th, Minnesota 28th and Wisconsin 30th (Harrington and Gelfand, 2014).',
            'Some small-town owners here describe a quiet back-and-forth of visits, small purchases and returned favors that nobody explains to a newcomer. We found no study that measured it, so check it in your own town.',
            'Knowing people comes sooner than being trusted. Rural adults are likelier to know most of their neighbors than city adults (40% against 24%), but only about as likely as suburban ones to trust a neighbor with their keys (61% against 62%; Pew Research Center, 2018).',
            // One town, from Christian (Dec 24 2026). Checked: the pronunciation (Wikipedia) and "bakery" (University Place).
            'One town, as an example: Antigo, Wisconsin. These come from one store owner there, so they won\'t fit everyone in town.',
            'Say the name right. Wikipedia gives it as AN-tig-oh, and in everyday talk the T can drop out, closer to "Anigo." Listen first, then say it the way people there do.',
            'Learn the local words. "Bakery" can mean the donuts and rolls, not only the shop that sells them. A University of Wisconsin talk on the state\'s English links that to areas where Germans settled.',
            'Enjoy the deal with them. When a customer tells you how little they paid for something nice, it\'s a good story, not a dig at your prices. Be glad for them, and have a good-value shelf of your own to point to.',
            'Keep it humble. Acting like you know better, or showing off, can cost you. Ask people what they think and talk about the work.',
            'Take price questions at face value. Being careful with money isn\'t an insult to your store. Say the price plainly, offer a lower-cost choice if you have one, and don\'t push.']}
        },
        // One small-town Midwest owner's account (Christian, Dec 25 2026), seen kept apart from heard. The town is not named.
        circles:{
          addP:{'What owners say, and what research shows':['From one store owner in a small Midwest town. Seen first-hand: visitors who want long talks and don\'t buy, anger when that time is cut back, rumors that fade when a new one comes along, and local meetings with few people in the seats. This owner went to the public meetings and groups for about a year and a half and mostly listened. What they saw: joining one group can make you look like the other side to a group that doesn\'t get along with it.',
            'The same owner\'s opinion, not tested: people stay out because getting involved gets punished, and readers go to the comments on a post first, so they take bad ones down right away. Research backs acting fast on abuse. For a fair complaint, it points to answering instead.',
            'Heard from several people there, not checked: groups quietly pulling friends and relatives away from a shop after a falling-out. Several people telling the same story is a good reason to plan for it. It doesn\'t prove each case, and it doesn\'t describe everyone in town.']}
        },
        property:{
          now:'Rent or a mortgage is usually your biggest fixed cost, and an old building adds repair bills on top. Most Fifth Avenue storefronts are brick from the 1890s to the 1910s, rebuilt after the fires. A roof, furnace or wall that old is a bill someone pays, and the lease or the deed decides who.'
        }
      },
      learn:{
        'lesson:insurance':{
          exec:['A storefront policy runs about $160 a month. It covers your stock and fixtures, a customer who slips by your door, and your bills while you are closed after a covered loss.',
            'What you get back depends on three things: the limit, the deductible, and replacement cost versus actual cash value.',
            'Insure your stock at its early-December peak, at what you paid. Too little coverage cuts every claim.',
            'Ask your agent if frozen pipes and water backup are covered. Premiums are a full write-off.']
        }
      },
      scenes:{}
    }
  };

  const pick = () => {
    let r = null;
    try { r = new URLSearchParams(location.search).get('region') || (location.hash.match(/[?&]region=(\w+)/) || [])[1] || localStorage.getItem('ss_region'); } catch (e) {}
    return REGIONS[r] ? r : 'midwest';
  };
  const base = {lessons:{}, learn:{}, scenes:{}};
  const copy = o => JSON.parse(JSON.stringify(o));

  // Lay a region's overlay over the plain data, keeping the plain version so we can switch back without a reload.
  function apply(id){
    const R = REGIONS[id] || {}, B = window.SSBasicsData, LD = window.SSLearnData, SD = window.SSSitcomData;
    if (B) for (const k of Object.keys(R.lessons || {}).concat(Object.keys(base.lessons))) {
      const l = B.lessons[k]; if (!l) continue;
      if (!base.lessons[k]) base.lessons[k] = copy(l);
      const o = copy((R.lessons || {})[k] || {}), add = o.addP; delete o.addP;
      Object.assign(l, copy(base.lessons[k]), o);
      if (add && l.deep) for (const d of l.deep) if (add[d.t]) d.p = (d.p || []).concat(add[d.t]);
    }
    if (LD) for (const k of Object.keys(R.learn || {}).concat(Object.keys(base.learn))) {
      const e = LD[k]; if (!e) continue;
      if (!base.learn[k]) base.learn[k] = copy({exec:e.exec, simple:e.simple});
      Object.assign(e, copy(base.learn[k]), copy((R.learn || {})[k] || {}));
    }
    if (SD) for (const k of Object.keys(R.scenes || {}).concat(Object.keys(base.scenes))) {
      const ep = SD.SCENES[k]; if (!ep) continue;
      if (!base.scenes[k]) base.scenes[k] = copy(ep.scenes);
      ep.scenes = copy(base.scenes[k]);
      for (const [i, s] of Object.entries((R.scenes || {})[k] || {})) Object.assign(ep.scenes[i], copy(s));
    }
    cur = id;
  }
  let cur = 'neutral';
  const api = {REGIONS, current:() => cur, set:id => { try { localStorage.setItem('ss_region', id); } catch (e) {} apply(id); }, apply};
  apply(pick());
  return api;
})();
