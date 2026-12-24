// Shoplifting and a shooter: four more "Staying safe" lessons (chapter 'safe', staysafe-data.js) and their checked
// sources (evidence topic 'emergency', round 27).
// Christian, Dec 9 2026: kids put something in their pants; he posted a "whose kids are these?" photo, wasn't sure
// that was the best way, and doesn't want to press charges. "Research what to do with this kind of stuff, how to
// handle a shooter."
//   caught      staff: the in-the-moment words when someone pockets something (offer, never chase)
//   aftertheft  manager: the ladder after a theft (parent, report with no charges, trespass notice, civil demand,
//               juvenile referral) and why a public photo usually backfires
//   shooter     staff: Run, Hide, Fight (CISA/FBI) = Avoid, Deny, Defend (ALERRT); 911 words; when police arrive
//   emergplan   owner: walk the building once: two ways out, a hide room, the basement, people upstairs, the address
//               card, free walk-throughs (police, CISA SAFE, ALERRT CRASE), then print the one-page plan
// RULES (same as staysafe-data.js): calm, practical, never alarmist. Never advise carrying or not; the robbery rule
// stays "hand it over"; staff never chase, grab, block or search. Law checked Dec 9 2026; re-check each January.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-09';
  const U = {
    s94350: 'https://docs.legis.wisconsin.gov/document/statutes/943.50(3)',
    s94351: 'https://docs.legis.wisconsin.gov/document/statutes/943.51',
    s94313: 'https://docs.legis.wisconsin.gov/statutes/statutes/943/ii/13/4m',
    s895035: 'https://law.justia.com/codes/wisconsin/chapter-895/section-895-035',
    s938245: 'https://docs.legis.wisconsin.gov/statutes/statutes/938/v/245/2/a/5/b',
    s938: 'https://docs.legis.wisconsin.gov/statutes/statutes/938.pdf',
    beaufort: 'https://www.aol.com/lawsuit-trip-beaufort-nail-salon-195708492.html',
    hayes2016: 'https://archive.news.ufl.edu/articles/2016/02/the-science-of-stealing.html',
    faulkner: 'https://stacks.cdc.gov/view/cdc/198839',
    cisa2025: 'https://www.cisa.gov/sites/default/files/2025-06/Active-Shooter-Preparedness-Action-Guide_508_20250611.pdf',
    fbibiz: 'https://www.fbi.gov/file-repository/active-shooter-guide-for-businesses-march-2018.pdf',
    fbi2023: 'https://www.fbi.gov/file-repository/2023-active-shooter-report-062124.pdf',
    fbi2024: 'https://www.police1.com/active-shooter/fbi-active-shooter-incidents-dropped-50-in-2024',
    alerrt: 'https://alerrt.org/CivilianResponse',
    safe: 'https://www.cisa.gov/sites/default/files/2023-06/Security%20Assessment%20at%20First%20Entry%20%28SAFE%29%20Fact%20Sheet%202023.pdf',
    cisaas: 'https://www.cisa.gov/active-shooter-preparedness',
    bleed: 'https://www.stopthebleed.org/'
  };

  // [id, topic, claim (plain words), source label, url, year, design, n, effect, grade, fit, seen, uses]
  const ROWS = [
    ['wis895035', 'emergency', 'Parents with custody are jointly liable with their child for retail theft damages under 943.51 (a parent with part-time placement only for their share of the time). Other acts by a child are capped at $5,000; retail theft follows 943.51 instead.', 'Wis. Stat. 895.035 (Justia, 2024 statutes)', U.s895035, 2024, 'State statute', 'n/a', 'Parents liable for retail theft damages', 'official', 'direct', 'statute text', 'lesson:aftertheft'],
    ['wis938245', 'emergency', 'A juvenile deferred prosecution agreement can include counseling, restitution in cash or (if the victim agrees) work for the victim, supervised community service, teen court and more; under 14, at most $250 or 40 hours. It can\'t last over a year.', 'Wis. Stat. 938.245(2)', U.s938245, 2026, 'State statute', 'n/a', 'Under 14: $250 or 40 hours at most', 'official', 'direct', 'statute text', 'lesson:aftertheft'],
    ['wis93817', 'emergency', 'From age 12 a young person can get a municipal citation for an ordinance violation; with no municipal court they go to juvenile court or intake. Juvenile court covers delinquency from age 10.', 'Wis. Stat. 938.17(2), 938.12', U.s938, 2026, 'State statute', 'n/a', 'Citation from age 12', 'official', 'direct', 'statute text', 'lesson:aftertheft'],
    ['beaufort2024', 'emergency', 'A couple sued a nail salon for defamation after its report and video led to their faces being posted online as theft suspects; they say their card payment had failed without them knowing. The post was shared before it came down.', 'News report on a defamation lawsuit, Beaufort, South Carolina', U.beaufort, 2024, 'News report (one case, outcome not reported)', '1 case', 'Not measured', 'thin', 'partly', 'news article', 'lesson:aftertheft'],
    ['cisa2025as', 'emergency', 'Run to the nearest exit away from the threat; if you can\'t, hide where the doors lock; if you can\'t, take cover; fight only as a last resort. Call 911, give first aid when safe, follow police. Warning signs include rising aggression, grievances and statements of revenge.', 'CISA, Active Shooter Preparedness Action Guide, June 2025', U.cisa2025, 2025, 'Federal guidance', 'n/a', 'Advisory', 'official', 'direct', 'full guide', 'lesson:shooter lesson:emergplan'],
    ['fbibiz2018', 'emergency', 'In 160 FBI-studied incidents, more than 60% ended before police arrived; unarmed people stopped the shooter in 21. Hide in a room with thick walls, lock and barricade, lights off, phones silent. When police come, show empty open hands and do what they say.', 'FBI, Active Shooter Guide for Businesses, March 2018', U.fbibiz, 2018, 'Federal guidance with incident study', '160 incidents', '60%+ ended before police arrived', 'official', 'direct', 'full guide', 'lesson:shooter'],
    ['fbi2023as', 'emergency', 'The FBI counted 48 active shooter incidents in the U.S. in 2023; 14 were at businesses (commerce).', 'FBI, Active Shooter Incidents in the United States in 2023', U.fbi2023, 2024, 'Federal incident count', '48 incidents', '14 at businesses', 'official', 'direct', 'report', 'lesson:shooter'],
    ['fbi2024as', 'emergency', 'The FBI counted 24 active shooter incidents in 2024, half of 2023\'s 48, across 19 states.', 'FBI 2024 report, as summarized by Police1, June 2025', U.fbi2024, 2025, 'Federal incident count (news summary)', '24 incidents', 'Down 50% from 2023', 'official', 'partly', 'news summary', 'lesson:shooter'],
    ['alerrt', 'emergency', 'ALERRT (the national center that trains police for active attacks) teaches civilians Avoid, Deny, Defend. Its CRASE class is taught by local police, usually at no cost to businesses and groups.', 'ALERRT, Civilian Response to Active Shooter Events', U.alerrt, 2026, 'Training program page', 'n/a', 'Free class through local police', 'official', 'direct', 'official page', 'lesson:shooter lesson:emergplan'],
    ['cisasafe', 'emergency', 'CISA\'s Security Assessment at First Entry (SAFE) is a free walk-through by a Protective Security Advisor that takes a few hours and points out weak spots and fixes.', 'CISA, SAFE fact sheet, 2023', U.safe, 2023, 'Federal service', 'n/a', 'Free; a few hours', 'official', 'direct', 'fact sheet', 'lesson:emergplan']
  ];

  const L = {
  caught: {ch:'safe', ic:'🫳', t:'When someone pockets something', min:3, who:'staff',
    now:'Most shoplifting, and nearly all of it by kids, is an impulse or a dare. A friendly way out ends most of it in ten seconds, and nobody gets hurt or embarrassed.',
    tip:'See someone slip something into a pocket? Walk over friendly: "Want me to ring that up for you, or should I put it back?" Never block, grab or chase.',
    short:['You don\'t have to catch anyone. You have to give them an easy way to undo it. Walk over, be helpful, and offer two choices that both end with the item paid for or back on the shelf. Nobody says the word "steal".',
      'Kids in a group are acting for their friends. A loud accusation gives them an audience to play to; a quiet, friendly offer takes the audience away. If they hand it over, that\'s the win. If they run, let them go: the item is replaceable, and what you write down afterward is what gets it back.'],
    steps:['Walk over and stand to the side, not between them and the door.',
      'Offer the way out: "Hey, I can ring that up for you up front, or I\'ll put it back for you. Your pick."',
      'They hand it back? "Thanks. Have a good one." That\'s it. No lecture in front of their friends.',
      'They won\'t, or they run? Let them go. Never grab, block a door, follow them outside or search a bag.',
      {t:'Right after, write down what was taken, the time, what they looked like and which way they went. Save the camera clip. Tell the person in charge.', href:'#/incidents'},
      'Kids you recognize? Say so in the note. The owner decides the next step, and a call to a parent usually ends it.'],
    roles:{staff:'Offer, don\'t accuse. Let them go if they run, then write it down.',
      lead:'Save the clip the same day, before the recorder writes over it.',
      manager:'Read the note, then pick the next step from "After a theft".',
      owner:'Decide the store\'s rule once (we offer, we never chase) and put it in the handbook.'},
    deep:[
      {t:'Words that work', list:['"Can I ring that up for you?"','"I\'ll put that back for you, no problem."','"Hey, did you want that? I can hold it at the counter."','To a group of kids: "Guys, I need that one back on the shelf. Thanks."']},
      {t:'Why not stop them?', p:['Wisconsin does let a store hold a suspected shoplifter in a reasonable way, for a reasonable time, to hand them to police or a parent, but not to question or search them against their will (943.50(3)). Holding someone is where clerks get hurt, the wrong person gets stopped, and one bad stop can cost more than a year of theft. This store\'s rule: offer, write it down, never chase.']},
      {t:'Never trade silence for money', p:['Ask for the item back, or ask that it be paid for. Never say "pay me or I\'ll call the police". Tying money to a threat of reporting a crime can be a crime itself. Wisconsin protects a store that files a civil claim in good faith (943.51), which is a different thing.']}],
    ev:[['Wisconsin lets a merchant hold a suspected shoplifter reasonably, for a reasonable time, without questioning or searching them against their will.', 'Wis. Stat. 943.50(3)', U.s94350, 'official'],
      ['Active shoplifters say attentive, friendly staff put them off most.', 'Univ. of Florida Loss Prevention Research Team, 2016', U.hayes2016, 'some'],
      ['In 460 store robberies, clerks who resisted were hurt more often.', 'Faulkner, Hendricks & Landsittel, 2001', U.faulkner, 'some']],
    links:[['Incidents and trespass','#/incidents'],['Watch what people do, not who they are','#/lesson/watch'],['After a theft','#/lesson/aftertheft']],
    unsure:['The friendly-offer script is common loss-prevention practice, not a tested study. It costs nothing and keeps everyone safe.']},

  aftertheft: {ch:'safe', ic:'🧭', t:'After a theft: parents, police and getting paid back', min:5, who:'manager',
    now:'You have more choices than "press charges" or "let it go". With kids, the gentlest step that works is usually the best one, and you can have a police record without charges.',
    tip:'Want it handled without charges? Call the police non-emergency line and say: "I\'d like a report on record and the parents told. I don\'t want charges."',
    short:['Think of it as a ladder, gentlest step first: talk to the parent, make a report with no charges, give a trespass notice, send a civil demand, and only last, a referral for charges. Most kid thefts end on the first or second step, and the item comes back or gets paid for.',
      'A "whose kids are these?" photo feels quick, and sometimes it works. It also risks the wrong kid getting named, comments piling on a child, a defamation claim if you\'re wrong, and parents who get defensive instead of helpful. Giving the clip to police gets the same answer quietly: they can find the family without the whole town watching.'],
    steps:['Save the clip and the note the same day (what, when, who, which way).',
      'You know the family? Call the parent yourself, calmly: what you saw, that you don\'t want charges, and what would make it right (item back or paid for, maybe an apology).',
      'You don\'t know them? Call the police non-emergency line, give them the clip, and say you want a report and the parents told, not charges.',
      {t:'Comes back and steals again, or is rude? Give a trespass notice: written, dated, for a set time. For a minor, give a copy to the parent too. Log it.', href:'#/incidents'},
      'Not paid back? In Wisconsin you can send a civil demand to an adult, or to a child\'s parents, for the value plus a capped penalty. No conviction is needed. Other states set different amounts and steps, so check yours first.',
      'Already posted a photo? Take it down, and let police handle it from here.'],
    numbers:[['Civil demand, adult','Retail value (if not returned unharmed) plus up to 3x; penalty and lawyer fees capped at $500 (943.51)'],
      ['Civil demand, minor or parent','Penalty up to 2x the value; penalty and fees capped at $300 (943.51)'],
      ['Parents','Parents with custody are jointly liable for retail theft damages (895.035)'],
      ['Juvenile deferred prosecution, under 14','At most $250 or 40 hours of work for you (938.245)'],
      ['Municipal citation','Possible from age 12 (938.17)']],
    roles:{lead:'Save the clip and the note. The next step isn\'t yours to pick.',
      manager:'Pick the step from the ladder, write it in the log, and follow up once.',
      owner:'Set the store\'s default (for example: kids, parent first; adults, report and civil demand) so nobody decides angry.'},
    deep:[
      {t:'The ladder', table:[['Step','What happens','Good when'],
        ['1. Talk to the parent','You (or an officer) tell the parent. The item comes back or gets paid for; sometimes an apology.','You know the family, it\'s a first time, it\'s small.'],
        ['2. Report, no charges','An officer writes it up and may talk with the child and parents. There\'s a record if it happens again.','You don\'t know who they are, or you want it on paper without court.'],
        ['3. Trespass notice','A written, dated notice not to come back for a set time. Coming back after that is trespass (943.13).','It happens again, or they were rude or threatening.'],
        ['4. Civil demand','A letter asking for the value plus a capped penalty; small claims court if unpaid. No conviction needed (943.51).','Adults, or parents who won\'t make it right.'],
        ['5. Referral for charges','Police send it to the district attorney or, for kids, juvenile intake, which often uses a deferred prosecution agreement (paying back, community service, counseling).','Repeat thefts, threats, or a big loss.']]},
      {t:'How a no-charges report works', p:['Say what you want: a record, the parents told, the item back. Police and the district attorney make the final call on charges, but they listen to what the store wants, and for a small first theft by a child, a talk and a record is common. Ask the officer what they usually do here.']},
      {t:'Working it off', p:['Some owners let a kid make it right with an apology and an hour of shelving. Do it only with a parent\'s OK, with the parent there or the door open (never alone with a child out of sight), and never in place of pay for real work. A juvenile agreement can set up the same thing officially.']},
      {t:'About posting photos', p:['No Wisconsin law stops a store from posting its own video. The risks are practical: a wrong guess names an innocent person (and a defamation claim can succeed if the post was false, you were careless about checking, and it hurt them), a child gets piled on in the comments, and a family that might have paid you back gets defensive instead. If you post at all, post to ask police to call, show no face of a child, and take it down once you know who it was.']}],
    ev:[['A store can sue for the retail value plus a penalty up to 3x (2x for a minor); penalty and fees together are capped at $500 ($300 for a minor). No conviction needed.', 'Wis. Stat. 943.51', U.s94351, 'official'],
      ['Parents with custody are jointly liable with their child for retail theft damages.', 'Wis. Stat. 895.035', U.s895035, 'official'],
      ['A juvenile deferred prosecution agreement can include paying back or working for the victim; under 14, at most $250 or 40 hours.', 'Wis. Stat. 938.245', U.s938245, 'official'],
      ['From 12, a young person can get a municipal citation; juvenile court covers ages 10 and up.', 'Wis. Stat. 938.17, 938.12', U.s938, 'official'],
      ['Staying after being told to leave, or coming back after being told not to, is trespass.', 'Wis. Stat. 943.13', U.s94313, 'official'],
      ['A couple sued a business for defamation after being posted online as theft suspects; they say their payment had failed.', 'News report, Beaufort, SC', U.beaufort, 'thin']],
    links:[['Incidents and trespass','#/incidents'],['When someone pockets something','#/lesson/caught'],['Cameras and security','#/security']],
    pro:'A lawyer before any civil demand letter, or if a parent or customer threatens to sue.',
    unsure:['No study compares these steps for kids. The ladder is the law laid out gentlest first; ask your local police what they usually do.']},

  shooter: {ch:'safe', ic:'🚨', t:'If someone starts shooting: get out, hide, or fight', min:4, who:'staff',
    now:'This is very rare, and rarer still in a small-town shop. Knowing three words ahead of time is what lets you move in the first seconds instead of freezing.',
    tip:'Gunshots, or someone threatening people with a gun: get out if you can, hide if you can\'t, fight only as a last resort. Call 911 when it\'s safe.',
    short:['The FBI counted 34 active shooter incidents in the whole country in 2025 (24 the year before). The chance one happens in your store is tiny; a fire is far more likely, and the same habits (know two ways out, know one room that locks) help with both.',
      'When they do happen, most are over within minutes, often before police arrive: in an FBI study of 160, more than 60% ended first. So the first minute is yours. The plan is three words, in order: run, hide, fight. Police trainers say the same thing as avoid, deny, defend.'],
    steps:['Run (avoid): get out by the nearest safe way, away from the sound, even if others hesitate. Leave your things. Bring customers with you if you can. Keep your hands visible.',
      'Can\'t get out? Hide (deny): get into a room that locks, lock it, block the door with heavy things, lights off, phone on silent, stay quiet and out of line with the door.',
      'In the basement or a back room when it starts? Stay there, get out of sight of the stairs or door, and block it if you can.',
      'Fight (defend), only if your life is in danger and you can\'t get away: with others if you can, with whatever is at hand, all in.',
      'Call 911 when it\'s safe: the store address, where the shooter is, how many, what they look like, what weapons, how many are hurt. Can\'t talk? Leave the line open.',
      'When police arrive: drop anything in your hands, show empty open hands, do exactly what they say, don\'t run toward them. They go past the hurt to stop the shooter first; help comes right behind them.'],
    roles:{staff:'Learn the three words and the store\'s two ways out and hide room. That\'s the whole job.',
      lead:'On a shift with someone new, point out the exits and the hide room on day one.',
      manager:'Walk new people through the one-page emergency plan and do a ten-minute walk-through once a year.',
      owner:'Make the plan for your building (see "Plan your building for a bad day") and ask police for a free walk-through.'},
    deep:[
      {t:'Three words, three versions', table:[['Who teaches it','Words','Same idea'],
        ['FBI and CISA (federal)','Run, Hide, Fight','Get out, lock out, fight last'],
        ['ALERRT (trains police nationwide)','Avoid, Deny, Defend','Start moving early, put doors and distance between you, defend last'],
        ['ALICE (schools, businesses)','Alert, Lockdown, Inform, Counter, Evacuate','Adds sharing information as it happens']]},
      {t:'What to tell 911', list:['The store\'s address and the nearest cross street','Where the shooter is in the building, or where they went','How many shooters, and what they look like','What weapons you saw','How many people are hurt, and where','Where you are hiding']},
      {t:'Bleeding: the next most useful skill', p:['After any attack or bad accident, the most common preventable death is bleeding. Press hard on the wound with anything, and keep pressing. Free Stop the Bleed classes teach this and how to use a tourniquet in about an hour; a bleeding-control kit can live next to the first aid kit.']},
      {t:'Before: warning signs', p:['CISA lists rising anger or aggression, grudges about being wronged, talk of revenge, and sudden big changes in someone\'s life or behavior. If someone threatens violence, even "joking", write it down and tell police. That\'s how most planned attacks get stopped.']}],
    ev:[['Run to an exit away from the threat; hide where doors lock; fight only as a last resort; call 911 when safe; follow police.', 'CISA, Active Shooter Preparedness Action Guide, 2025', U.cisa2025, 'official'],
      ['In 160 incidents, more than 60% ended before police arrived. When police come, show empty open hands.', 'FBI, Active Shooter Guide for Businesses, 2018', U.fbibiz, 'official'],
      ['48 incidents in the U.S. in 2023, 14 of them at businesses.', 'FBI, Active Shooter Incidents in 2023', U.fbi2023, 'official'],
      ['24 incidents in 2024, down by half.', 'FBI 2024 report (Police1 summary)', U.fbi2024, 'official'],
      ['ALERRT teaches civilians Avoid, Deny, Defend; local police teach its class, usually free.', 'ALERRT, Civilian Response', U.alerrt, 'official']],
    links:[['Plan your building for a bad day','#/lesson/emergplan'],['One-page emergency plan','#/safetyprint'],['Store safety plan','#/safetyplan']],
    unsure:['Run, hide, fight is official guidance built from incident reviews, not a tested trial; nobody can run that study. Every agency teaches the same order.']},

  emergplan: {ch:'safe', ic:'🗺️', t:'Plan your building for a bad day', min:5, who:'owner',
    now:'Old downtown buildings have long rooms, a basement with one stair, and people living upstairs. Walking it once with a bad day in mind takes half an hour, and the same plan covers fire, a fall, a robbery and worse. Some states make this a legal duty. New York employers with 10 or more retail workers in the state need a written violence-prevention policy and staff training. California requires a written plan and training for most workplaces, including small shops with staff that are open to the public. Check your state\'s labor department.',
    tip:'Walk your store once with "where would I go?" in mind: two ways out, one room that locks, where you\'d meet outside. Write it on the safety plan and print the one page.',
    short:['Stand in each room and ask: what are my two ways out? Which room nearby has a solid door that locks from inside? Where does everyone meet outside? Then the basement: with one stair it\'s a dead end, so it\'s a hiding place, not an exit. And the people upstairs: how would you warn them?',
      'Then ask for a free set of expert eyes. Police will walk through a store, CISA sends a security advisor for a few hours at no cost, and local police can teach a free Avoid, Deny, Defend class to you and your staff.'],
    steps:[{t:'Fill in the safety plan: the store\'s address for 911, both ways out, the hide room, the meet spot, and who lives upstairs or next door.', href:'#/safetyplan/edit'},
      'Pick a hide room: solid door, lock on the inside, few windows, something heavy to push against the door. Add a hook-and-eye or door wedge if the lock is weak.',
      'Basement: decide where someone downstairs would hide out of sight of the stairs, and keep that corner clear.',
      'People upstairs: write down how you\'d warn them (a text you can send in two taps, a knock on their door) and post the plan inside each unit.',
      'Tape the address card by the phone: the street address, the nearest cross street, which door.',
      'Call the police non-emergency line and ask for a business security walk-through. Ask about the free ALERRT class too.',
      {t:'Print the one-page plan and post it where staff see it, but customers don\'t.', href:'#/safetyprint'}],
    roles:{manager:'Show each new person the plan, the exits and the hide room in their first week.',
      owner:'Walk the building once now and once a year, and after any change to the layout.'},
    deep:[
      {t:'Free help', table:[['Who','What','How'],
        ['Your police department','A business security walk-through: lights, locks, cameras, layout','Call the non-emergency line'],
        ['CISA SAFE','A Protective Security Advisor walks your building for a few hours and lists fixes. Free.','Email ISDAssessments@cisa.dhs.gov or your CISA region'],
        ['ALERRT CRASE','A free Avoid, Deny, Defend class, taught by local police','Ask your police department, or request one at alerrt.org'],
        ['Stop the Bleed','A one-hour bleeding-control class','Find one at stopthebleed.org']]},
      {t:'Locks and exits: the fire code wins', p:['Never lock or block an exit while people are inside. A hide room locks from the inside; the doors out of the building must always open without a key. If you\'re unsure, ask the fire department when they inspect.']}],
    ev:[['CISA\'s SAFE walk-through is free and takes a few hours.', 'CISA, SAFE fact sheet', U.safe, 'official'],
      ['Planning: a security plan, signs for exits and shelter areas, and a plan for warning signs.', 'CISA, Active Shooter Preparedness Action Guide, 2025', U.cisa2025, 'official'],
      ['Local police teach ALERRT\'s civilian class, usually at no cost.', 'ALERRT, Civilian Response', U.alerrt, 'official']],
    links:[['Store safety plan','#/safetyplan'],['One-page emergency plan','#/safetyprint'],['If someone starts shooting','#/lesson/shooter']],
    unsure:['Every building is different. The walk-through by police or CISA is what fits this plan to yours.']}
  };

  const VOICE = {
    caught:['margot', 'Offer to ring it up. Nine times in ten they take the way out, and you\'ve lost nothing but a minute.'],
    aftertheft:['augustus', 'I called a lot of mothers in forty years. Never once had to call a judge. Start with the mother.'],
    shooter:['roscoe', 'Three words. Out, in, or fight. People who knew the words moved. People who didn\'t, froze. Learn the words.'],
    emergplan:['augustus', 'Walk your building like a stranger would on the worst day. Then go have a nice dinner. You did the job.']
  };
  const ST = {official:'official rules', strong:'strong evidence', some:'some evidence', thin:'thin evidence'};
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    l.deep.push({t:'The research and the rules behind it', list:l.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + ST[st] + ')')});
    B.lessons[k] = l;
  });

  window.SSEmergencyLearn = {
    'lesson:caught': {exec:['Offer: ring it up or put it back.','No accusation, no audience.','Never grab, block or chase.','Write it down, save the clip.'],
      simple:[{t:'Walk over. Stand to the side.'},{t:'Say: want me to ring that up, or put it back?'},{t:'They give it back? Say thanks.'},{t:'They run? Let them go.'},{t:'Write it down. Tell the person in charge.'}]},
    'lesson:aftertheft': {exec:['Gentlest step first.','Parent call, or a report with no charges.','Trespass notice if it repeats.','Civil demand: capped, no conviction needed.','Don\'t post kids\' photos; give the clip to police.'],
      simple:[{t:'Save the clip and the note.'},{t:'Know the family? Call the parent.'},{t:'Don\'t know them? Call police non-emergency: report, no charges.'},{t:'Happens again? Trespass notice.'}]},
    'lesson:shooter': {exec:['Run if you can.','Hide if you can\'t: lock, block, lights off, silent.','Fight only as a last resort.','Call 911 when safe: address, where, how many.','Police: empty hands up.'],
      simple:[{t:'Get out the nearest safe way.'},{t:'Can\'t? Lock yourself in. Block the door.'},{t:'Lights off. Phone silent.'},{t:'Call 911 when safe.'},{t:'Police come: show empty hands.'}]},
    'lesson:emergplan': {exec:['Two ways out from every room.','One hide room that locks inside.','Basement = hide, not exit.','Plan to warn people upstairs.','Free walk-throughs: police, CISA, ALERRT.'],
      simple:[{t:'Walk each room. Find two ways out.'},{t:'Pick a room that locks.'},{t:'Pick a meet spot outside.'},{t:'Fill in the safety plan.'},{t:'Print the one page.'}]}
  };

  B.learnAt = B.learnAt || {};
  B.learnAt.incidents = [...new Set(['caught', 'aftertheft', ...(B.learnAt.incidents || [])])];
  B.learnAt.safetyplan = [...new Set([...(B.learnAt.safetyplan || []), 'emergplan', 'shooter'])];
  B.learnAt.safetyprint = ['shooter', 'emergplan', 'caught'];
  window.SSEmergencyData = {checked:CHECKED, lessons:Object.keys(L), rows:ROWS};
})();

// Sitcom cold opens (sitcom.js), one per lesson, PENDING until drawn and checked (PURPOSE RULE: each shows the step).
(function(){
  const SC = window.SSSitcomData; if (!SC) return;
  const SCN = {
    'lesson:caught': {ep:'Five-Finger Discount', trope:'The kid with bulging pockets', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-caught-1',
        feel:{sam:'friendly, a little nervous: standing to the side of two teens by the manga shelf, hand open, not blocking the aisle', june:'calm backup: at the counter, phone up to save the camera clip'},
        say:[['sam','Hey guys, want me to ring that up, or should I put it back?', 30], ['june','Nice. No chase, no scene. I\'ll save the clip.', 72]],
        numbers:{head:'Holding someone is legal in Wisconsin. Getting it wrong is what costs you.', unit:'$',
          rows:[['good','Cost of a friendly offer',0],['bad','Most a store can win from a minor\'s parents in a civil claim (penalty and fees)',300]],
          note:'Wis. Stat. 943.50(3) and 943.51. The store\'s rule: offer, write it down, never chase.',
          src:[['Wis. Stat. 943.51','https://docs.legis.wisconsin.gov/document/statutes/943.51']]},
        learn:'Offer to ring it up or put it back, because a way out with no audience ends most kid thefts on the spot.', step:2}]},
    'lesson:aftertheft': {ep:'Whose Kids Are These?', trope:'The post that went too far', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-aftertheft-1',
        feel:{walt:'fuming, thumb over the Post button on his phone, a blurry camera still of two kids on screen', augustus:'deadpan: in the wingback, holding out the old desk phone receiver'},
        say:[['walt','I\'m posting this. Somebody knows whose kids these are.', 28], ['augustus','Somebody does. Her name\'s Mrs. Kowalski. Call her.', 72]],
        numbers:{head:'Gentlest step first: most kid thefts end with a parent call.', unit:'steps',
          rows:[['good','Steps on the ladder before charges',4],['bad','Wrong kids a public post can name',1]],
          note:'The ladder: parent, report with no charges, trespass notice, civil demand, then charges.',
          src:[['Wis. Stat. 895.035','https://law.justia.com/codes/wisconsin/chapter-895/section-895-035']]},
        learn:'Augustus\'s rule: call the parent or the police non-emergency line before you post, because quiet gets the item back and a post gets an audience.', step:2}]},
    'lesson:shooter': {ep:'Three Words', trope:'The fire drill nobody takes seriously', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-shooter-1',
        feel:{margot:'serious but warm: pointing to the back door with one hand, a printed one-page plan in the other', sam:'paying attention for once: counting on three fingers'},
        say:[['margot','Out, in, fight. In that order. Where\'s your out?', 28], ['sam','Back door. And the office locks from inside.', 72]],
        numbers:{head:'Most incidents end in minutes, often before police arrive.', unit:'%',
          rows:[['plain','Share of 160 FBI-studied incidents that ended before police got there',60]],
          note:'FBI Active Shooter Guide for Businesses, 2018. Very rare; the same exits help in a fire.',
          src:[['FBI guide for businesses','https://www.fbi.gov/file-repository/active-shooter-guide-for-businesses-march-2018.pdf']]},
        learn:'Know your two ways out and the room that locks before you need them, because the first minute is yours.', step:1}]},
    'lesson:emergplan': {ep:'The Walk-Through', trope:'The friendly cop', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-emergplan-1',
        feel:{walt:'curious: by the back door with a clipboard, pointing at the door', june:'organized: tablet in hand, pointing toward the back room'},
        say:[['walt','Back door\'s our second way out.', 28], ['june','And the back room locks. That\'s our hide room. Writing it down.', 72]],
        numbers:{head:'Free expert eyes on your building.', unit:'$',
          rows:[['good','Police business walk-through',0],['good','CISA SAFE assessment',0],['good','ALERRT class through local police',0]],
          note:'CISA SAFE fact sheet; ALERRT civilian response page.',
          src:[['CISA SAFE','https://www.cisa.gov/sites/default/files/2023-06/Security%20Assessment%20at%20First%20Entry%20%28SAFE%29%20Fact%20Sheet%202023.pdf']]},
        learn:'Walk the building once asking "where would I go?", because a plan made calm is the one you can follow scared.', step:1}]}
  };
  Object.assign(SC.SCENES, SCN);
  Object.values(SCN).forEach(e => e.scenes.forEach(s => { if (!SC.ART.includes(s.art) && !SC.PENDING.includes(s.art)) SC.PENDING.push(s.art); }));
})();
