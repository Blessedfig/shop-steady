// Episodes for the family and owner-perk lessons (basics-family-data.js): one cold open each, built on a classic
// sitcom setup. Same fields as sitcom-data.js. Pictures are prompted in art/guides/prompts.json and wait to be drawn
// (not in ART yet, so the balloons and numbers show without a picture). Every joke lands on the lesson's point.
// Numbers: 12% federal (after the 20% business income deduction), 4.4% Wisconsin, 15.3% self-employment tax = about
// 28 cents saved per dollar of business expense; 2026 figures, checked Dec 13, 2026.
(function(){
  const D = window.SSSitcomData; if (!D) return;
  // drawn later (fresh ChatGPT chat per picture, art QA); pending until each checked .webp is in ART
  ['sitcom-familyhire-1','sitcom-familybreaks-1','sitcom-homeoffice-1','sitcom-familycar-1','sitcom-ownerperks-1'].forEach(id => { if (!D.PENDING.includes(id)) D.PENDING.push(id); });
  Object.assign(D.SCENES, {
    'lesson:familyhire': {ep:'Family Business', trope:'Bring your kid to work day', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-familyhire-1',
        say:[['walt','My daughter can dust shelves. I\'ll pay her fifty an hour, all write-off!', 28], ['roscoe','Pay her what you\'d pay Sam, with a time sheet. Then it holds.', 72]],
        numbers:{head:'A 15-year-old paid $12 an hour, 8 hours a week, 40 weeks: the store saves about $1,080 in tax and the child owes nothing.',
          rows:[['plain','Wages paid into the child\'s own account',3840],['good','Store\'s tax saved (income + self-employment + Wisconsin)',1080],['good','Child\'s tax: under 18 in a parent\'s one-owner business, under the $16,100 standard deduction',0],['good','Half saved in a Roth IRA this year',1920]],
          note:'Social Security, Medicare and unemployment taxes don\'t apply to a child under 18 working for a parent\'s sole proprietorship or one-owner LLC. Pay above the going rate gets taken back in an audit.',
          src:[['IRS: Family employees','https://www.irs.gov/businesses/small-businesses-self-employed/family-employees'],['IRS 2026 inflation adjustments','https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill']]},
        learn:'Real work, the going rate, a time sheet and pay into the child\'s own account. Then the wage is a write-off and often tax-free to them.', step:4}]},
    'lesson:familybreaks': {ep:'Baby on Board', trope:'The new baby', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-familybreaks-1',
        say:[['june','New baby, new bills. Tell me there\'s good news.', 28], ['margot','Twenty-two hundred a child, and up to half of daycare back.', 60], ['sam','Babies come with coupons?', 40]],
        numbers:{head:'With one child in daycare, two 2026 credits can take about $2,800 to $3,700 off the tax bill, if you owe that much.',
          rows:[['good','Child tax credit, per child (up to $1,700 even with no tax owed)',2200],['good','Childcare credit: 50% of $3,000 of care at lower incomes',1500],['plain','Same credit above $103,000 income (20%)',600]],
          note:'A credit is a dollar off your tax; a write-off only lowers the income it is figured on. Both need the child\'s Social Security number, and childcare receipts need the provider\'s tax ID.',
          src:[['IRS: Working Families Tax Cuts','https://www.irs.gov/newsroom/working-families-tax-cuts'],['Kiplinger: 2026 family credits','https://www.kiplinger.com/taxes/2026-family-tax-credits-three-irs-changes-you-need-to-know-now']]},
        learn:'Claim every credit first: a credit is a whole dollar. Get the Social Security number early and keep the childcare receipts.', step:1}]},
    'lesson:homeoffice': {ep:'The Guest Room', trope:'The houseguest who won\'t leave', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-homeoffice-1',
        say:[['walt','The guest room\'s my office now. Aunt Edna only sleeps there.', 30], ['roscoe','Then it\'s a guest room, Walt. Business only, or nothing.', 70]],
        numbers:{head:'A 120 square foot room used only for the business saves about $169 the simple way, or about $439 with real costs.',
          rows:[['plain','Simple way: $5 × 120 sq ft',600],['plain','Real-cost way: 10% of $15,600 rent, utilities and insurance',1560],['good','Tax saved, real-cost way (income + self-employment + Wisconsin)',439],['bad','With a guest bed in it: no write-off',0]],
          note:'The space must be used only and regularly for business, and be your main place of business or where you do the admin work with no other fixed place for it.',
          src:[['IRS: Simplified home office FAQ','https://www.irs.gov/businesses/small-businesses-self-employed/faqs-simplified-method-for-home-office-deduction'],['IRS Publication 587','https://www.irs.gov/publications/p587']]},
        learn:'Used only for the business, regularly, and measured. Then pick the simple or real-cost way by the numbers.', step:1}]},
    'lesson:familycar': {ep:'The Long Way Home', trope:'The alibi that falls apart', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-familycar-1',
        say:[['walt','Driving to the store is business. I bring books in the trunk!', 28], ['margot','That\'s a commute with luggage. The bank run counts. Log it.', 72]],
        numbers:{head:'3,000 logged business miles in 2026 save about $627 in tax. The commute saves nothing.',
          rows:[['plain','3,000 business miles × about 74 cents (72.5 to June, 76 from July)',2228],['good','Tax saved (income + self-employment + Wisconsin)',627],['bad','Home to the store, every day',0]],
          note:'Store to the bank, post office, supplier or a customer counts; home to the store does not, unless your home office qualifies as your main place of business. Without a log you can lose the write-off.',
          src:[['IRS 2026 mileage rate','https://www.irs.gov/newsroom/irs-sets-2026-business-standard-mileage-rate-at-725-cents-per-mile-up-25-cents'],['EY: July 1, 2026 rate change','https://taxnews.ey.com/news/2026-1707-irs-adjusts-some-federal-mileage-rates-effective-july-1-2026']]},
        learn:'Log every business trip as you drive: date, from, to, why, miles. Home to the store is a commute, unless your home office is your main place of business.', step:2}]},
    'lesson:ownerperks': {ep:'The Write-Off Spree', trope:'The get-rich-quick scheme', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-ownerperks-1',
        say:[['sam','I bought a $900 shelf we don\'t need. For the write-off!', 28], ['june','That saved $253 and cost $647. Business pricing saves real dollars.', 72]],
        numbers:{head:'Buying for the write-off loses money. A 5% business price on what you already buy is a whole-dollar saving.',
          rows:[['bad','$900 shelf nobody needed: still costs you, after the write-off',647],['good','5% business pricing on $6,000 of supplies',300],['plain','Business Prime Essentials fee (a write-off too)',179]],
          note:'You write off what you actually paid, after discounts and card cash back. A paid membership pays only when the discount and shipping saved beat the fee.',
          src:[['Amazon Business Prime plans','https://business.amazon.com/en/business-prime'],['IRS Publication 334','https://www.irs.gov/publications/p334']]},
        learn:'Never buy for the write-off. Ask every supplier for the business price, and check a membership\'s math before you pay for it.', step:3}]}
  });
})();
