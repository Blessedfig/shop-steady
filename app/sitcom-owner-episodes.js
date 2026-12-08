// Episodes for the owner money lessons (basics-owner-data.js): one cold open each, built on a classic sitcom setup.
// Same fields as sitcom-data.js. Pictures are prompted in art/guides/prompts.json and wait to be drawn (not in ART yet,
// so the balloons and numbers show without a picture). Every joke lands on the lesson's point.
(function(){
  const D = window.SSSitcomData; if (!D) return;
  // drawn later (fresh ChatGPT chat per picture, art QA); listed as pending until each checked .webp is in ART
  ['sitcom-ownerhealth-1','sitcom-healthwriteoff-1','sitcom-hiremath-1'].forEach(id => { if (D.PENDING && !D.PENDING.includes(id)) D.PENDING.push(id); });
  Object.assign(D.SCENES, {
    'lesson:ownerhealth': {ep:'The Cliff', trope:'The windfall that backfires', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-ownerhealth-1',
        say:[['walt','Best year ever! Three hundred dollars over last year!', 28], ['june','And your health help just went from eleven grand to zero.', 72], ['sam','So the raise cost money?', 50]],
        numbers:{head:'One dollar over 400% of the poverty line: a family of 3 goes from paying about $11,100 a year to full price.',
          rows:[['good','Silver for a family of 3 at $109,000 income (capped at 10.22% of income)',11140],['bad','Same family at $109,300: no help, full price',21096]],
          note:'2027 rules: the most a household under the line pays for the benchmark silver plan is 10.22% of income; above 400% ($109,280 for 3) there is no cap. Full price is a rough Wisconsin guess for two 35-year-olds and a child.',
          src:[['IRS Rev. Proc. 2026-26 (2027 help table)','https://www.irs.gov/pub/irs-drop/rp-26-26.pdf'],['HHS 2026 poverty guidelines','https://www.govinfo.gov/content/pkg/FR-2026-01-15/html/2026-00755.htm']]},
        learn:'Know your line. Under it, silver never costs more than 10.22% of income; one dollar over, it is full price. Retirement savings can keep you under it, legally.', step:2}]},
    'lesson:healthwriteoff': {ep:'The Write-Off Fairy', trope:'The misunderstanding', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-healthwriteoff-1',
        say:[['sam','It\'s a write-off, so our insurance is basically free, right?', 30], ['margot','It\'s a discount, Sam. About fifteen cents on the dollar.', 72]],
        numbers:{head:'$8,000 of health premiums written off puts about $1,192 back, not $8,000.',
          rows:[['plain','Health premiums deducted',8000],['good','Tax it really saves (12% federal + 5.3% Wisconsin)',1192],['bad','Still your cost',6808]],
          note:'A self-employed owner\'s health insurance comes off income tax only, never the 15.3% self-employment tax. The 20% business income deduction trims the federal part a little.',
          src:[['IRS Instructions for Form 7206','https://www.irs.gov/pub/irs-prior/i7206--2026.pdf'],['Wisconsin 2026 tax rates','https://www.revenue.wi.gov/Pages/FAQS/pcs-taxrates.aspx']]},
        learn:'A write-off saves your tax rate on the cost, not the cost. Budget the real savings, and keep health insurance out of the store\'s expenses.', step:4}]},
    'lesson:hiremath': {ep:'Help Wanted', trope:'The new hire', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-hiremath-1',
        say:[['walt','Fourteen bucks an hour, twenty hours. Cheap!', 26], ['margot','Sixteen thousand a year, all in. Can you sell $3,240 more a month?', 72], ['augustus','Write the payback month on the wall, Walt.', 50]],
        numbers:{head:'A $14 an hour part-timer costs about $16,340 a year; about $11,600 after the tax it gives back.',
          rows:[['plain','Wages: $14 × 20 hours × 50 weeks',14000],['bad','Payroll taxes, workers\' comp, payroll service',2340],['good','Tax it gives back (about 29% for a one-owner LLC)',4743],['plain','Real cost after tax',11597]],
          note:'Example with a first hire, $1 per $100 workers\' comp, Wisconsin\'s 3.05% new-employer unemployment rate, and a 42% margin for the sales needed.'},
        learn:'Before you hire, know three numbers: the true cost, the extra sales it takes each month, and the month it pays you back.', step:2}]}
  });
})();
