// "I broke something" (Christian, Dec 10 2026): a no-blame way to tell the owner about a break, and the owner's side of
// hearing it. Two lessons, their checked sources (evidence topic 'brokeit', round 28) and two sitcom cold opens.
//   brokeit     staff: make it safe, photo before you clean up, one sentence in the app, tell the person in charge.
//               Honest mistakes told right away are never punished and never come out of your pay.
//   brokereply  manager/owner: "thanks for telling me" first, then sort it (honest mistake, risky shortcut, or a careless
//               choice / hiding it), ask what would stop it next time, make the fix and show it, log the money.
//               The write-off softens the blow but it is still a loss: it saves only your tax rate.
// The screen is brokeit.js (#/broke). RULES: plain words, no invented numbers; the $1,000 example uses the same
// default tax picture as Ripple effects (lib/ripple.js DEFAULTS: federal 12% after QBI, Wisconsin 4.4%, self-employment tax = about 28%). Wage law and IRS rules checked Dec 10 2026;
// re-check each January.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-10';
  const U = {
    ecri: 'https://home.ecri.org/blogs/ismp-alerts-and-articles-library/the-differences-between-human-error-at-risk-behavior-and-reckless-behavior-are-key-to-a-just-culture',
    dwd: 'https://dwd.wisconsin.gov/er/laborstandards/wagededuction.htm',
    s103455: 'https://law.justia.com/codes/wisconsin/chapter-103/section-103-455',
    irstpr: 'https://www.irs.gov/businesses/small-businesses-self-employed/tangible-property-final-regulations',
    edmondson: 'https://web.mit.edu/curhan/www/docs/Articles/15341_Readings/Group_Performance/Edmondson%20Psychological%20safety.pdf',
    frazier: 'https://core.ac.uk/download/217291252.pdf'
  };

  // [id, topic, claim (plain words), source label, url, year, design, n, effect, grade, fit, seen, uses]
  const ROWS = [
    ['ecrijust', 'brokeit', 'A just culture sorts three things. Human error (a slip, not a choice) gets consoling and a fix to the system. At-risk behavior (drifting into a shortcut without seeing the risk) gets coaching, not punishment. Reckless behavior (knowingly ignoring a big risk) is blameworthy and can bring discipline.', 'ECRI and ISMP, "Human error, at-risk behavior and reckless behavior" (after David Marx)', U.ecri, 2026, 'Professional safety guidance (hospitals)', 'n/a', 'Console, coach, or discipline', 'industry', 'partly', 'full page', 'lesson:brokeit lesson:brokereply'],
    ['wiwagededuct', 'brokeit', 'A Wisconsin employer may not take faulty work, loss, theft or damage out of pay unless the worker agrees in writing after it happens, or the employer and a representative the worker picks find it was the worker\'s negligence, carelessness or willful act, or a court finds them liable. Blanket advance agreements don\'t count, and a wrong deduction can cost twice the amount.', 'Wisconsin DWD, Wage deductions (Wis. Stat. 103.455)', U.dwd, 2026, 'State agency guidance on a statute', 'n/a', 'Up to 2x the amount deducted', 'official', 'direct', 'official page', 'lesson:brokeit lesson:brokereply'],
    ['irstpr2026', 'brokeit', 'A small business can deduct property costs up to $2,500 per invoice or item under the de minimis safe harbor. Work that keeps property in ordinary working order is a deductible repair; a betterment, restoration or adaptation is an improvement, written off over years.', 'IRS, Tangible property final regulations', U.irstpr, 2026, 'Federal tax guidance', 'n/a', '$2,500 per item or invoice', 'official', 'direct', 'official page', 'lesson:brokereply']
  ];

  const L = {
  brokeit: {ch:'shift', ic:'🫣', t:'You broke something: say so right away', min:3, who:'staff',
    now:'Everybody breaks things. Telling right away is what this store asks for, and it\'s what keeps you safe: an honest mistake you tell about is never punished and never comes out of your pay.',
    tip:'Broke something? Make it safe, snap a photo, and write one sentence on "I broke something". That\'s the whole job.',
    short:['Tell right away: hiding a break feels safer in the moment, but it isn\'t. It gets found later, and then it looks like hiding, which is the one thing that does get you in trouble. Someone else may get blamed. And the danger (the glass, the wobbly shelf, the cord) stays there for the next person.',
      'Telling turns it into a two-minute thing. The owner\'s first words are "thanks for telling me". The next question isn\'t "whose fault?", it\'s "what would stop this next time?", and you know the answer best because you were there. Most breaks come from the setup: a shelf too close to the door, a box stacked too high, a cord where people walk.'],
    steps:['Make it safe first. Someone hurt? Help them, then tell the person in charge. Glass, water or a cord? Block the spot so nobody walks into it.',
      'Take a photo before you clean up, and keep the pieces. The photo is the proof the store needs for the books or an insurance claim.',
      {t:'Open "I broke something": what broke, one sentence on how, and the photo. Send it.', href:'#/broke'},
      'Big, unsafe, or a customer\'s thing? Tell the person in charge out loud too, right then.',
      'When they ask what would stop it next time, say what you think. You saw it happen.'],
    roles:{staff:'Make it safe, photo, one sentence. Don\'t hide it and don\'t clean it up first.',
      lead:'When someone tells you, say thanks first. Then help make it safe.',
      manager:'Thank them, then read "When someone tells you they broke something".',
      owner:'Write the store\'s promise on the screen in your own words, and log your own breaks there too.'},
    deep:[
      {t:'What counts as an honest mistake', list:['You slipped, bumped, dropped or knocked something over.','You didn\'t know it was fragile, or nobody showed you how.','You took a shortcut everybody takes, without seeing the risk. (That gets a talk about the habit, not a punishment.)']},
      {t:'What\'s different', p:['Hiding a break, blaming someone else, or knowingly doing something risky after you were told not to (standing on a rolling chair, horsing around near the glass case). Those are choices, and choices can have consequences. Breaking something by accident never is.']},
      {t:'Will it come out of my pay?', p:['No. This store promises it won\'t for an honest mistake you report. And in Wisconsin an employer can\'t take damage out of your pay anyway unless you agree in writing after it happened, or it\'s found to be your carelessness by the employer and someone you pick to speak for you, or by a court. Signing a time card or an agreement ahead of time doesn\'t count.']},
      {t:'Why the owner wants to know', p:['Repairs are a cost the store can plan for and partly write off at tax time, but only with a photo and a receipt. A hidden break has no proof, so the store pays all of it. A told break is a cheaper break, and usually a fix that stops the next one.']}],
    ev:[['Honest errors get consoling and a system fix; drifting into a shortcut gets coaching, not punishment; only knowingly ignoring a big risk is blameworthy.', 'ECRI and ISMP, just culture guidance', U.ecri, 'industry'],
      ['Wisconsin employers may not deduct damage from pay without the worker\'s written OK after the fact, a joint finding of carelessness, or a court.', 'Wisconsin DWD, Wage deductions', U.dwd, 'official'],
      ['Teams where people felt safe to speak up talked about errors more and learned more.', 'Edmondson, Administrative Science Quarterly, 1999', U.edmondson, 'some']],
    links:[['I broke something','#/broke'],['Store safety plan','#/safetyplan'],['Say what\'s in your way','#/teamvoice']],
    unsure:['Just-culture rules come from hospitals and airlines, where a hidden mistake can kill someone. A store is lower stakes, but the same thing happens: punish the first report and the next one is hidden.']},

  brokereply: {ch:'team', ic:'🙏', t:'When someone tells you they broke something', min:5, who:'manager',
    now:'How you react the first time someone tells you about a break decides whether you hear about the next one.',
    tip:'First words: "Thanks for telling me. Are you OK?" Later, not in the moment: "What would stop this next time?"',
    short:['Say thanks first, then sort it before you react. Most breaks are honest mistakes: console and fix the setup. Some are a risky shortcut that became a habit: coach the habit, and ask why the shortcut was easier. Only a careless choice made knowingly, or hiding it, gets consequences. A break reported right away is never punished, or you\'ll stop hearing about them.',
      'Then the money, plainly. A repair or replacement of business property is usually a write-off, and that does soften the blow. But a write-off only saves your tax rate on the cost. For a typical owner (about 28% between federal, Wisconsin and self-employment tax) a $1,000 break still costs about $720. It\'s still a loss: the write-off is a discount on a loss, not a refund. And don\'t take it out of their pay: the law mostly forbids it, and it buys silence next time.'],
    steps:[{t:'Say thanks first, before anything else: "Thanks for telling me. Are you OK?" Out loud or on the screen.', href:'#/broke'},
      'Make sure everyone is OK and the spot is safe.',
      'Sort it: honest mistake, risky shortcut, or a careless choice or hiding it. If you\'re angry, sort it tomorrow.',
      'Ask "what would stop this next time?" Write the fix down, make it, and mark it done so the whole team sees it.',
      {t:'Log the money the same day: the repair receipt under Repairs, a damaged book as a write-off at cost, a shipment that came broken as a claim to the vendor.', href:'#/taxlog'},
      'Break something yourself? Log it on the same screen. When the owner does it, everyone learns it\'s normal to tell.'],
    numbers:[['A $1,000 repair, typical owner tax rate (about 28%)','Tax saved about $280; the store is still out about $720'],
      ['In a year with no profit','The write-off saves nothing now (it can carry forward); the store is out the whole $1,000'],
      ['Insurance pays $600 of it','You write off only the $400 insurance didn\'t pay'],
      ['Up to $2,500 per item or invoice','Usually written off in the year you pay (IRS de minimis safe harbor; your accountant makes the choice on the return)'],
      ['Taking it out of their pay (Wisconsin)','Only with their written OK after it happened, a joint finding of carelessness, or a court; a wrong deduction can cost twice the amount']],
    roles:{lead:'Say thanks, make it safe, and pass it on. Sorting it isn\'t yours.',
      manager:'Thank, sort, ask what would stop it, and log the receipt.',
      owner:'Write the promise once, keep it, and log your own breaks. The money card on each report shows what the break really cost.'},
    deep:[
      {t:'Sort it: three kinds', table:[['What happened','What it is','What you do'],
        ['Slipped, dropped, didn\'t know','An honest mistake','Console. Fix the setup. Nothing in the file.'],
        ['A shortcut everybody takes (stacking boxes high, carrying too much)','A risky habit','Coach the habit, and ask why the shortcut was easier than the right way. Fix that.'],
        ['Knew it was risky and did it anyway, or hid it, or blamed someone','A choice','Consequences, by the store rules. Run the "Performance or personal?" check first.']]},
      {t:'Why the write-off isn\'t free money', p:['A deduction lowers the profit you pay tax on. It doesn\'t pay the bill. If your tax rate is 28%, every $1 of repair saves 28¢ in tax and still costs 72¢. In a year with no profit it saves nothing until a later year. So a break is still a loss, which is why the fix matters more than the write-off.']},
      {t:'Repair, replace, or improve?', p:['Putting it back the way it was is a repair, written off the year you pay. Replacing something up to $2,500 per item or invoice is usually written off at once too. A bigger item, or a fix that makes it better than before (a stronger window, a new kind of shelf), can be an improvement spread over years. Ask your accountant when it\'s over $2,500 or part of the building.']},
      {t:'Insurance', p:['Most store policies have a deductible, so small breaks are cheaper to pay yourself. For a big one, call your agent before you fix it and keep the photo, the pieces and the estimate. You write off only what insurance doesn\'t pay.']},
      {t:'Your own breaks', p:['Log them on the same screen. Staff believe what you do more than what you write. An owner who says "I knocked the sign over this morning, here\'s the fix" makes the promise real.']}],
    ev:[['Honest errors get consoling and a system fix; drifting into a shortcut gets coaching, not punishment; only knowingly ignoring a big risk is blameworthy.', 'ECRI and ISMP, just culture guidance', U.ecri, 'industry'],
      ['Feeling safe to speak up went with learning (ρ = .62) and information sharing (.52) across 136 samples.', 'Frazier et al., Personnel Psychology, 2017', U.frazier, 'solid'],
      ['Wisconsin employers may not deduct damage from pay without the worker\'s written OK after the fact, a joint finding of carelessness, or a court; a wrong deduction can cost twice the amount.', 'Wisconsin DWD, Wage deductions', U.dwd, 'official'],
      ['Up to $2,500 per invoice or item can be deducted at once; repairs are deductible, improvements are spread over years.', 'IRS, Tangible property final regulations', U.irstpr, 'official']],
    links:[['I broke something','#/broke'],['Write-offs: what they really save','#/lesson/writeoffs'],['Performance or personal?','#/calls'],['Log it for the books','#/taxlog']],
    pro:'Your accountant for anything over $2,500 or part of the building, and before any pay deduction.',
    unsure:['No study tests a no-blame breakage report in a small shop. The pieces are tested elsewhere (speaking up in teams, just culture in hospitals), and the law and tax rules are official.']}
  };

  const VOICE = {
    brokeit:['augustus', 'Forty years. I broke more than any clerk I ever hired. The ones I trusted were the ones who told me.'],
    brokereply:['margot', 'A write-off is a discount on a loss, not a refund. Thank them, then fix the shelf.']
  };
  const ST = {official:'official rules', solid:'strong evidence', some:'some evidence', industry:'professional guidance', thin:'thin evidence'};
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    l.deep.push({t:'The research and the rules behind it', list:l.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + (ST[st] || st) + ')')});
    B.lessons[k] = l;
  });

  window.SSBrokeLearn = {
    'lesson:brokeit': {exec:['Make it safe.','Photo before you clean up.','One sentence in the app.','Honest mistakes: never punished, never from your pay.','Say what would stop it next time.'],
      simple:[{t:'Anyone hurt? Help first.'},{t:'Block the spot if it\'s not safe.'},{t:'Take a photo. Keep the pieces.'},{t:'Open "I broke something". Send it.'},{t:'Tell the person in charge.'}]},
    'lesson:brokereply': {exec:['Thanks first.','Sort it: mistake, shortcut, or choice.','Ask what would stop it.','Make the fix, show the team.','Write-off saves your tax rate only: still a loss.','Never from their pay.'],
      simple:[{t:'Say: thanks for telling me. Are you OK?'},{t:'Make the spot safe.'},{t:'Ask: what would stop this next time?'},{t:'Make the fix. Mark it done.'},{t:'Log the receipt under Repairs.'}]}
  };

  B.learnAt = B.learnAt || {};
  B.learnAt.broke = ['brokeit', 'brokereply'];
  window.SSBrokeData = {checked:CHECKED, lessons:Object.keys(L), rows:ROWS};
})();

// Sitcom cold opens (sitcom.js), PENDING until drawn and checked (PURPOSE RULE: each shows the step it teaches).
(function(){
  const SC = window.SSSitcomData; if (!SC) return;
  const SCN = {
    'lesson:brokeit': {ep:'The Snow Globe', trope:'The kid who hides the evidence', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-brokeit-1',
        feel:{sam:'sheepish, holding up a phone to photograph a cracked snow globe on the gift shelf, pieces in his other palm, not hiding them', walt:'calm, walking over from the counter with a broom, no frown'},
        say:[['sam','I broke the snow globe. Taking the picture before I sweep.', 30], ['walt','Thanks for telling me. Grab the dustpan, I\'ll grab the box.', 72]],
        numbers:{head:'Told right away, a break is proof and a fix. Hidden, it\'s a mystery and a bill.', unit:'$',
          rows:[['good','Taken out of Sam\'s pay for an honest mistake',0]],
          note:'Wisconsin DWD, wage deductions (Wis. Stat. 103.455). The store\'s promise: honest mistakes, told right away, are never punished.',
          src:[['Wisconsin DWD, wage deductions','https://dwd.wisconsin.gov/er/laborstandards/wagededuction.htm']]},
        learn:'Take the photo before you clean up and send one sentence, because the photo is the proof the store needs and telling is what keeps you safe.', step:2}]},
    'lesson:brokereply': {ep:'It\'s a Write-Off, Right?', trope:'The boss who thinks taxes make it free', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-brokereply-1',
        feel:{walt:'relieved, pointing at a cracked display case, saying it like good news', margot:'warm but firm: holding up a calculator showing 720'},
        say:[['walt','A thousand bucks, but hey, it\'s a write-off!', 28], ['margot','It saves you about two-eighty. You\'re still out seven-twenty.', 72]],
        numbers:{head:'A $1,000 break, written off at a typical owner\'s 28% tax rate', unit:'$',
          rows:[['bad','Repair bill',1000],['good','Tax saved by the write-off',280],['bad','Still out of pocket',720]],
          note:'Federal 12% (after the 20% QBI deduction), Wisconsin 4.4% (both for a single filer earning up to about $50,000), self-employment tax: the Ripple effects default. Your rate may differ.',
          src:[['IRS, tangible property rules','https://www.irs.gov/businesses/small-businesses-self-employed/tangible-property-final-regulations']]},
        learn:'Margot\'s rule: a write-off is a discount on a loss, not a refund, so thank them and fix what caused it.', step:1}]}
  };
  Object.assign(SC.SCENES, SCN);
  Object.values(SCN).forEach(e => e.scenes.forEach(s => { if (!SC.ART.includes(s.art) && !SC.PENDING.includes(s.art)) SC.PENDING.push(s.art); }));
})();
