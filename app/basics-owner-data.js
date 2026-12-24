// Owner money lessons for "How business works" (basics.js), added to SSBasicsData after basics-data.js loads:
//   ownerhealth     health insurance for you, the owner: price vs help, BadgerCare / Marketplace / full price, the
//                   400% cliff, married vs not, premium vs deductible
//   healthwriteoff  insurance write-offs in real dollars: business insurance vs the self-employed health deduction,
//                   its rules, and the tax it really saves; QSEHRA and the small business health credit for staff
//   hiremath        can I afford to hire? true cost, tax back, break-even, when growth beats the income you gave up
// Same three layers as every lesson: one-line tip, 30-second version with steps, folded deep dive. The sliders are the
// Ripple kinds in lib/ripple-owner.js (cover, plan, sehi, hiregrow). Figures checked 2026-12-08 against the sources
// listed; re-check each November (open enrollment) and January.
(function(){
  const D = window.SSBasicsData; if (!D) return;
  const CHECKED = '2026-12-08';
  const L = {
  ownerhealth: {ch:'money', ic:'🩺', t:'Health insurance for you, the owner', min:5, who:'owner',
    now:'No employer picks a plan for you. Your income decides your help, and one dollar too many can cost thousands.',
    tip:'A health plan\'s price is set by your age and plan level. Your income only decides how much help you get toward it.',
    short:['As an owner you buy your own health coverage. In Wisconsin it comes in three tiers, set by your household income: BadgerCare (free state coverage) for adults up to the poverty line and kids up to about three times it; Marketplace plans with help from HealthCare.gov up to 400% of the poverty line; and full price above that.',
      'The 400% line is a cliff: one dollar over it and all help stops at once, which can cost a family $10,000 or more a year. Retirement savings and the health insurance write-off lower the income that counts, legally.'],
    steps:['Write down who is in your tax household (you, a spouse if married, the kids you claim) and your expected profit this year.',
      'Open the sliders below and see which tier each person lands in, married and not married.',
      'On HealthCare.gov, use "preview plans" with your ZIP code and ages to get the real prices (open enrollment for 2027 on HealthCare.gov runs Nov 1 to Jan 31, 2027, extended this year; states with their own marketplace set their own dates).',
      'Compare plan levels with "Premium vs deductible" below before you pick: the cheapest monthly price is not always the cheapest year.',
      'Report big income changes to HealthCare.gov during the year, so April doesn\'t bring a payback. Since tax year 2026 there is no cap: if you end the year over the 400% line, you pay back all the help paid in advance.',
      'From July 2027 in Wisconsin (current members: at renewals after September 1, 2027), some adults 19 to 64 on BadgerCare without a child under 19 at home must also show 80 hours of work, school or volunteering, or $580 of household income, in one month. Some people are exempt. Keep your sales and hours records. Other states may start earlier.'],
    proof:['Form 1095-A from HealthCare.gov (every January)','Premium statements for every month you paid','Your profit and loss, to show the income your help was based on'],
    numbers:[['Poverty line, 2026 (used for 2027 help)','$15,960 for 1, $21,640 for 2, $27,320 for 3, +$5,680 each'],
      ['BadgerCare (Wisconsin), adults and parents','Up to 100% of the poverty line ($1,330 a month for 1, $2,277 for 3, through Jan 31, 2027; these change each February)'],
      ['Medicaid in other states','40 states and DC cover most adults up to 138% of the poverty line; the rest set their own limits. Check yours at HealthCare.gov'],
      ['BadgerCare, kids and pregnant people','Up to 306% ($5,518 a month for 2, $6,967 for 3)'],
      ['Marketplace help, 2027','You pay 2.15% to 10.22% of income toward the benchmark silver plan; the rest is help'],
      ['The cliff (400%)','$63,840 for 1, $86,560 for 2, $109,280 for 3, $132,000 for 4: above it, no help'],
      ['Most a plan can make you pay, 2027','$12,000 one person, $24,000 a family (premiums not counted)']],
    pro:'A free Marketplace navigator (Covering Wisconsin, or HealthCare.gov\'s "find local help") checks your choice at no cost. An accountant for the income side: how retirement savings and the write-off move you against the cliff.',
    deep:[
      {t:'The three tiers, with real dollars', p:['For a family of 3 on the benchmark silver plan in 2027:'],
        table:[['Household income','% of poverty line','Coverage','You pay toward silver'],
          ['Up to $27,320','Up to 100%','BadgerCare for everyone','$0'],
          ['$40,980','150%','Marketplace + help; kids on BadgerCare','About $147 a month (4.30% of income)'],
          ['$68,300','250%','Marketplace + help; kids on BadgerCare','About $493 a month (8.66%)'],
          ['$95,620','350%','Marketplace + help for everyone','About $814 a month (10.22%)'],
          ['$109,290','Just over 400%','Full price, no help','Often $1,700+ a month for two adults and a child']]},
      {t:'The cliff, and how owners stay under it legally', p:['Below 400% you never pay more than 10.22% of income for the benchmark plan. One dollar above, you pay the full price. Near the line, an extra $1,000 of profit can cost $10,000 of help.','What counts is profit, not sales, minus half your self-employment tax, retirement savings for yourself (SEP-IRA, solo 401(k), traditional IRA), an HSA, and the self-employed health insurance write-off. A December SEP contribution, or buying equipment the store needs anyway, can bring you back under. The Year-end plan shows where you will land.']},
      {t:'Married or not: why it changes the math', p:['Married couples must file jointly to get Marketplace help, and then both incomes count for one household. Not married, each parent is their own tax household with the kids they claim, so a lower-earning parent and the kids may land on BadgerCare while the other gets Marketplace help.','Neither is always better: at some incomes marriage saves thousands, at others it costs thousands (other credits change too). Slide both ways below, and ask a tax pro before a big decision. This is math, not advice about your relationship.']},
      {t:'Premium vs deductible: paying more each month for less later', p:['A low premium usually means a high deductible. For a quiet year the low premium wins; for a planned birth, surgery or ongoing care, a plan with a lower out-of-pocket maximum often wins even at a higher price. Under 250% of the poverty line, silver comes with a much lower deductible, so pick silver.','Since 2026 every bronze plan can be paired with a Health Savings Account: up to $4,500 single or $9,000 family in 2027 goes in before income tax and stays yours.'], calc:'ripple:plan'},
      {t:'BadgerCare vs the Marketplace: different clocks', p:['BadgerCare looks at your income month by month now; the Marketplace looks at the whole year\'s expected income and squares up on your tax return. A slow winter can qualify you for BadgerCare even if the year ends higher. Pregnancy brings BadgerCare up to 306% plus 12 months after the birth that income changes can\'t end.']}],
    calc:'ripple:cover', links:[['Health insurance write-off','#/lesson/healthwriteoff'],['Paying yourself and retiring','#/lesson/ownerpay'],['Year-end plan','#/yearend'],['Ripple: premium vs deductible','#/ripple/plan']],
    sources:['https://www.govinfo.gov/content/pkg/FR-2026-01-15/html/2026-00755.htm','https://www.irs.gov/pub/irs-drop/rp-26-26.pdf','https://www.dhs.wisconsin.gov/badgercareplus/fpl.htm',
      'https://www.milliman.com/en/insight/2027-aca-oop-max-limits-released-group-health','https://www.irs.gov/pub/irs-drop/rp-26-24.pdf','https://www.healthinsurance.org/obamacare/beware-obamacares-subsidy-cliff/'],
    unsure:['Plan prices, deductibles and out-of-pocket limits in the sliders are typical 2027 guesses, not your county\'s plans: HealthCare.gov\'s preview has the real ones.',
      'The 400% cliff is the law for 2026 and 2027 as of Dec 2026. If Congress brings back the extra help, the cliff goes away; re-check each fall.']},

  healthwriteoff: {ch:'money', ic:'🧾', t:'Insurance write-offs: what they really save', min:4, who:'owner',
    now:'"Health insurance is a write-off" sounds like it\'s free. It saves your income tax rate on it, often 15 to 17 cents a dollar.',
    tip:'An $8,000 health insurance write-off doesn\'t save $8,000. At a 12% federal and 5.3% Wisconsin bracket it saves about $1,200.',
    short:['Business insurance (liability, property, workers\' comp, business auto) is a business expense: 100% deductible, and it saves both income tax and 15.3% self-employment tax, roughly 29 cents a dollar for most small owners.',
      'Your own family\'s health insurance is different. As a self-employed owner you deduct it on your personal return, so it saves income tax only (federal plus Wisconsin), never self-employment tax. A $6,000 to $11,000 deduction usually saves about $900 to $1,900. If you\'re on the Marketplace, it also lowers your income, which can bring a little more help.'],
    steps:[{t:'Log business insurance premiums as an Insurance expense, the day you pay.', href:'#/expenses'},
      'Keep health insurance OUT of the store\'s expenses: it goes on Form 7206 with your personal return.',
      'Count the months you (or a spouse through their job) could get an employer plan: those months don\'t count.',
      'Run the sliders below with your real premiums and profit, so you budget the real savings, not the deduction.',
      'Give your tax preparer the 1095-A and your premium statements.'],
    proof:['Business insurance policies and premium receipts','Health premium statements for each month','Form 1095-A if on the Marketplace','Form 7206 with your return'],
    numbers:[['Business insurance','100% business expense: saves income + self-employment tax'],
      ['Self-employed health insurance','You, spouse, dependents, kids under 27: saves income tax only'],
      ['Real savings, 12% federal + 5.3% Wisconsin','About $894 on $6,000, $1,192 on $8,000, $1,639 on $11,000 (with the 20% business income deduction)'],
      ['Cap','No more than profit minus half your self-employment tax and your retirement savings'],
      ['QSEHRA for staff, 2027','Up to $6,700 single, $13,550 family a year, tax-free to them (owner can\'t join)'],
      ['Small business health credit','Up to 50% of premiums you pay for staff, 2 years. The full 50% needs 10 or fewer full-time-equivalents and average wages of $34,000 or less (2026). Above either, it shrinks, and it is gone by 25 full-time-equivalents or $69,000, sometimes sooner']],
    pro:'Your tax preparer when you are on the Marketplace: the write-off and the help depend on each other (IRS Pub. 974), and software works it out.',
    deep:[
      {t:'The rules that shrink the health write-off', list:['No month counts if you, or your spouse through their job, could get an employer plan that pays part of it, even if you turned it down.',
        'It can\'t be more than your business profit minus half your self-employment tax and your own retirement savings. A loss year means no write-off.',
        'Only what you paid counts: Marketplace help paid to the insurer is not your money.',
        'It does not lower self-employment tax, and it can\'t also go on Schedule A as a medical expense.',
        'Medicare premiums count; long-term care premiums count only up to an age-based limit.']},
      {t:'Real dollars: deduction vs tax saved', p:['Tax saved = the deduction times your income tax rates. With the 20% business income deduction the federal part shrinks a bit.'],
        table:[['Health premiums deducted','At 12% fed + 5.3% WI','At 22% fed + 5.3% WI','As a business expense instead (with 15.3% SE)'],
          ['$6,000','About $894','About $1,374','About $1,742'],['$8,000','About $1,192','About $1,832','About $2,322'],['$11,000','About $1,639','About $2,519','About $3,193']]},
      {t:'Once you have staff: QSEHRA and the tax credit', p:['A QSEHRA lets a business with fewer than 50 full-time staff and no group plan repay employees\' own health premiums, tax-free to them and deductible to you, up to $6,700 single or $13,550 family in 2027. The owner of a sole-member LLC can\'t join as an employee. If your spouse is on the payroll, ask your tax pro.',
        'The small business health care tax credit pays back up to 50% of the premiums you pay for staff on a SHOP plan, for two years in a row, if you have fewer than 25 full-time-equivalents with average wages under $69,000 (2026). Owners and family don\'t count. It is a credit: a dollar off your tax, not a deduction.']}],
    calc:'ripple:sehi', links:[['Health insurance for you','#/lesson/ownerhealth'],['Insurance: why and how','#/lesson/insurance'],['Write-offs: what they really save','#/lesson/writeoffs'],['Expenses','#/expenses']],
    sources:['https://www.irs.gov/pub/irs-prior/i7206--2026.pdf','https://www.irs.gov/publications/p974','https://www.irs.gov/pub/irs-prior/i8941--2026.pdf','https://www.peoplekeep.com/blog/qsehra-contribution-limits','https://www.revenue.wi.gov/Pages/FAQS/pcs-taxrates.aspx'],
    unsure:['The 2027 QSEHRA limits come from a summary of Rev. Proc. 2026-35 (PeopleKeep); we did not open the IRS file itself.',
      'The dollar examples assume the whole deduction falls in one bracket and ignore the back-and-forth with Marketplace help.']},

  hiremath: {ch:'team', ic:'🌱', t:'Can I afford to hire? The real math', min:5, who:'owner',
    now:'A hire is the biggest bet most small owners make. Know the true cost, the sales it takes, and the month it pays you back.',
    tip:'A $14 an hour part-timer costs the store about $16,300 a year, and you need about $3,200 more in sales a month to carry them.',
    short:['A first hire costs about 12 to 17% more than the wage: payroll taxes, workers\' comp and a payroll service. All of it is a business expense, so it saves income tax and self-employment tax, roughly 29 cents a dollar for most owners.',
      'Taking less income for a while to grow is a fair choice when you know three numbers: the extra sales it takes to break even, the month growth beats the income you gave up, and whether your lowest month still covers your household budget.'],
    steps:['Write down what the hire will free you to do, or what new sales they bring (longer hours, events, online orders).',
      'Run "Hire to grow" below with your pay rate, hours and your real household budget as "the least you can live on".',
      'If year one dips under your budget, start with fewer hours, start before the holidays, or save the cushion it shows first.',
      {t:'Put the payback month in the store calendar and check it when it comes.', href:'#/calendar'},
      {t:'Then follow "Your first hire" for the papers.', href:'#/lesson/hiring'}],
    proof:['Your before-and-after sales by month','Payroll reports and time records','The written plan: what the hire should bring and by when'],
    numbers:[['Part-time: $14 × 20 hrs × 50 wks','About $16,340 a year all in; about $3,240 more sales a month at a 42% margin; about $11,600 after the write-off'],
      ['Full-time: $15 × 40 hrs × 50 wks','About $33,720 a year; about $6,690 more sales a month; about $23,930 after the write-off'],
      ['Tax back on wages','About 29% for a sole-member LLC at 12% federal (income + self-employment + Wisconsin)'],
      ['Workers\' comp required','Wisconsin: from $500 in wages in a quarter, or 3 employees. Other states have different rules: check yours before the first day'],
      ['Health credit for staff coverage','Up to 50% of premiums, 2 years, under 25 FTEs (see Insurance write-offs)']],
    pro:'An accountant for one hour before the first hire: it confirms your tax rate and whether your lower profit changes your household\'s health help. The SBDC can review the plan for free.',
    deep:[
      {t:'Growth vs income: when giving up pay is worth it', p:['A hire usually costs money for the first months while they learn. The dip is real, but so is what comes after: once their extra sales pass their cost, every month adds to your profit. The question is not "will I make less this year" but "will the dip fit my budget, and when do I get it back?"',
        'If the hire never pays for itself even when up to speed, it is a lifestyle choice (more time off), which can be a fine choice too. Just make it on purpose, with the real price in front of you.']},
      {t:'The hidden help: lower profit, lower taxes, maybe more health help', p:['Every dollar of wages comes off your profit before income tax and self-employment tax. If your household is on the Marketplace, a lower profit can also raise your help, or bring you back under the 400% cliff. A higher profit later works the other way: watch the cliff as you grow.']},
      {t:'What changes as you add more people', table:[['Staff','What starts'],['1','Payroll taxes, workers\' comp (Wisconsin: from $500 a quarter; other states differ), unemployment insurance, I-9, new-hire report'],['Under 25 FTE','Small business health credit possible if you offer a SHOP plan'],['Under 50 FTE','QSEHRA possible; no federal duty to offer health coverage'],['50+ full-time equivalents','Must offer affordable coverage or pay a federal penalty']]}],
    calc:'ripple:hiregrow', links:[['Your first hire: papers','#/lesson/hiring'],['Ripple: hire someone','#/ripple/hire'],['Payroll','#/payroll'],['Health insurance write-off','#/lesson/healthwriteoff']],
    sources:['https://www.dwd.wisconsin.gov/wc/employers/','https://www.irs.gov/pub/irs-prior/i8941--2026.pdf','https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes','https://www.irs.gov/pub/irs-drop/rp-26-26.pdf'],
    unsure:['Workers\' comp at $1 per $100 of pay is a typical retail guess; your agent quotes the real rate.']}
  };
  const VOICE = {
    ownerhealth:['margot','Price the plan by the year, not the month. Premiums plus the most you could pay is the number that decides.', 'roscoe','The cliff is a line in the law, and the law lets you stay under it: retirement savings, timing, records. Never by hiding income.'],
    healthwriteoff:['margot','A deduction is a discount at your tax rate. Budget the discount, not the sticker.', 'augustus','Insure the store first. A policy that saves the business saves your family\'s income too.'],
    hiremath:['augustus','I took less for two years to hire my first clerk. Best money I never had. Know your payback month, and keep your promise to check it.', 'margot','Break-even sales per month: one number, written on the wall.']
  };
  Object.keys(L).forEach(k => { L[k].id = k; L[k].checked = CHECKED; const v = VOICE[k]; if (v) L[k].mentor = {lead:v[0], say:v[1], add:v[2] ? {id:v[2], say:v[3]} : null}; D.lessons[k] = L[k]; });
  // point the older lessons at the new ones
  const link = (id, label, href) => { const l = D.lessons[id]; if (l && !(l.links || []).some(x => x[1] === href)) (l.links = l.links || []).push([label, href]); };
  link('insurance', 'Health insurance for you, the owner', '#/lesson/ownerhealth');
  link('insurance', 'Insurance write-offs: what they really save', '#/lesson/healthwriteoff');
  link('writeoffs', 'Insurance write-offs: what they really save', '#/lesson/healthwriteoff');
  link('ownerpay', 'Health insurance for you, the owner', '#/lesson/ownerhealth');
  link('hiring', 'Can I afford to hire? The real math', '#/lesson/hiremath');
})();
