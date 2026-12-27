// Get loan-ready (#/loanready): the data behind the capital and finance section. Christian, Dec 11 2026: a well
// researched section with sitcom stills; then "a loan calculator, how likely we would be
// they or someone else would fund it with their current revenue", "and everything else at play", and "right now
// Shopify will, and a few might, having some options would be useful". capital.js draws it.
//
// What lives here (plain data, no AI text, nothing generated at run time):
//   FACTORS   what a lender weighs, each with its published threshold or an honest "rule of thumb" label
//   OPTIONS   the ways to fund a small store, with the true-cost model, speed, what's needed and who it fits
//   CHECKS    document checklists per loan type (SBA 7(a) small, SBA microloan / WWBIC, credit union, SBA 504)
//   PLAN      the business plan builder's fixed fields
//   PFS       the personal financial statement form (same parts as SBA Form 413); kept on this device only
//   ROWS      evidence records for evidence-data.js (each read on its own page, graded the same way)
//   lessons   seven "Getting loan-ready" lessons (tip, 30 seconds, deep dive, the research), their cold opens, the
//             simple steps + executive summary, the why line and the "?" help
// Rules: never a lending decision; never a percent chance; no lender partnership is claimed; the owner's own
// numbers stay in the owner's books (personal statement on this device only). Re-check the SBA, NCUA and Shopify
// pages each quarter (CHECKED): SBA changed its small-loan rules twice in 2026.
(function(){
  const CHECKED = '2026-12-11';
  const PRIME = {rate:7.25, asOf:'2026-12-11', src:'https://www.bankrate.com/rates/interest-rates/wall-street-prime-rate/'};

  // ---------- Evidence records (topic 'capital'): [id, topic, claim, src, url, year, design, n, effect, grade, fit, seen, uses] ----------
  const ROWS = [
    ['sbasmall2026','capital','From March 1, 2026, SBA no longer uses the FICO SBSS score for 7(a) small loans (up to $350,000). Lenders use their normal commercial credit analysis, need debt service coverage of at least 1.10 (historic, or projected within a year), and must review the last two months of the business\'s operating account.','SBA Procedural Notice 5000-876777, Sunset of SBSS Score for 7(a) Small Loans (copy posted by NAGGL)','https://www.naggl.org/wp-content/uploads/2026/05/5000-876777.pdf',2026,'Official SBA notice','n/a','DSCR 1.10 minimum','official','direct','full text, Dec 11 2026','lesson:dscr lesson:fivecs screen:loanready'],
    ['sbasop81','capital','SBA\'s lender rulebook (SOP 50 10 8.1, effective Oct 1, 2026): every owner of 20% or more must personally guarantee an SBA loan; 100% of owners must be U.S. citizens or nationals living in the U.S.; and the lender must show the money isn\'t available on reasonable terms elsewhere, including from the owners\' own cash.','SBA SOP 50 10 8.1, Lender and Development Company Loan Programs','https://legacy.sba.gov/document/sop-50-10-lender-development-company-loan-programs',2026,'Official SBA rulebook','n/a','20% owners guarantee','official','direct','sections read Dec 11 2026','lesson:persguar lesson:fivecs lesson:loanmeeting screen:loanready'],
    ['sop81sum','capital','Under SOP 50 10 8.1, buying a business needs debt service coverage of 1.25 and at least 10% of the project from the buyer; expansion needs 1.15. Personal financial statements (SBA Form 413) must be dated within 90 days.','StatementsReady summary of SOP 50 10 8.1 (secondary; the SOP is the rule)','https://statementsready.com/blog/sba-sop-50-10-8-1-changes',2026,'Secondary summary of an official rule','n/a','1.15 to 1.25 DSCR','industry','direct','full text, Dec 11 2026','lesson:dscr lesson:loanmeeting'],
    ['sba7aterms','capital','SBA 7(a) maximum fixed rates are prime plus 8% for $25,000 or less, plus 7% to $50,000, plus 6% to $250,000 and plus 5% above; maturities up to 10 years for working capital, stock and equipment and 25 for real estate; SBA guarantees up to 85% of loans of $150,000 or less; the upfront fee is 2% of the guaranteed part on those.','SBA, 7(a) terms, conditions and eligibility','https://www.sba.gov/partners/lenders/7a-loan-program/terms-conditions-eligibility',2023,'Official agency page','n/a','Rate caps by loan size','official','direct','page, Dec 11 2026','lesson:fundingpaths screen:loanready'],
    ['sba7a','capital','A 7(a) loan can be up to $5 million for working capital, equipment, real estate, buying a business or refinancing business debt. The business must be for profit, small, unable to get the credit on reasonable terms elsewhere, and creditworthy with a reasonable ability to repay.','SBA, 7(a) loans (updated Dec 1, 2026)','https://www.sba.gov/funding-programs/loans/7a-loans',2026,'Official agency page','n/a','Up to $5 million','official','direct','page, Dec 11 2026','lesson:fundingpaths screen:loanready'],
    ['sbamicro','capital','SBA microloans go up to $50,000 through nonprofit lenders; the average is about $13,000, the longest term is seven years, rates generally run 8% to 13%, and the money can\'t pay existing debts or buy real estate.','SBA, Microloans','https://www.sba.gov/funding-programs/loans/microloans',2026,'Official agency page','n/a','Average about $13,000','official','direct','page, Dec 11 2026','lesson:fundingpaths lesson:loans screen:loanready'],
    ['sba504','capital','SBA 504 loans (up to $5.5 million, 10, 20 or 25 years) pay for buildings, land and machinery that lasts 10 years or more; they can\'t be used for working capital, stock or rental real estate.','SBA, 504 loans','https://www.sba.gov/loans/504-loans/',2026,'Official agency page','n/a','Buildings and long-life equipment','official','direct','page, Dec 11 2026','lesson:fundingpaths screen:loanready'],
    ['wwbic2026','capital','WWBIC (Wisconsin) lends $1,000 to $100,000 (up to $350,000 with an SBA guarantee) at fixed rates of generally 10% to 12.5% for up to 72 months; it takes a lien on business assets and guarantees from the owner and spouse, invites all credit histories, and gives borrowers free training.','Wisconsin Women\'s Business Initiative Corporation, 2026 lending information','https://www.wwbic.com/wp-content/uploads/2026/04/2026-WWBIC-Lending-Info.pdf',2026,'Lender\'s published terms','n/a','10% to 12.5% fixed','official','direct','full text, Dec 11 2026','lesson:fundingpaths screen:loanready'],
    ['ncua723','capital','Under federal credit union rules, a member\'s business borrowing that adds up to less than $50,000 isn\'t a "commercial loan" for the business-lending rules, and a credit union\'s member business loans are capped at the lesser of 1.75 times its net worth or 1.75 times the minimum net worth the law requires.','12 CFR 723.2 and 723.8 (NCUA), via Cornell LII','https://www.law.cornell.edu/cfr/text/12/723.2',2026,'Federal regulation','n/a','Under $50,000 is simpler','official','direct','full text, Dec 11 2026','lesson:fivecs lesson:loanmeeting screen:loanready'],
    ['ncua2016','capital','NCUA\'s 2016 rule removed the federal requirement that credit union business loans carry the owner\'s personal guarantee; a credit union that skips it documents what offsets the risk instead.','NCUA final rule, Member Business Loans; Commercial Lending, Federal Register, Mar 14, 2016','https://www.govinfo.gov/content/pkg/FR-2016-03-14/html/2016-03955.htm',2016,'Federal rule','n/a','Guarantee is the credit union\'s call','official','direct','summary and rule text, Dec 11 2026','lesson:persguar'],
    ['regb7d','capital','A lender may not require your spouse\'s signature if you qualify for the credit on your own, and may ask for a guarantor but may not insist the guarantor be your spouse. Guarantees are part of the credit deal and covered by the rule.','Regulation B, 12 CFR 1002.7(d) (CFPB)','https://www.consumerfinance.gov/rules-policy/regulations/1002/7/',2026,'Federal regulation','n/a','No required spouse signature','official','direct','full text, Dec 11 2026','lesson:persguar'],
    ['sbcs2026','capital','In the Fed\'s 2025 survey of 6,525 employer firms, 38% applied for a loan, line of credit or cash advance. Small banks fully approved 57% of applicants. Of those not fully approved, 46% blamed strict lender requirements and 37% too much existing debt. 8% applied for a merchant cash advance, and 60% of online-lender borrowers said costs were higher than expected.','Federal Reserve Banks, 2026 Report on Employer Firms (2025 Small Business Credit Survey)','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf',2026,'Large national survey (convenience sample, weighted)','6,525 firms','37% of denials: too much debt','some','direct','report text, Dec 11 2026','lesson:fivecs lesson:mca lesson:fundingpaths screen:loanready'],
    ['acu2026','capital','Reading the same Fed survey, credit union borrowers were the most satisfied: 76% satisfied, 3% dissatisfied, and 94% of approved credit union applicants took the offer.','America\'s Credit Unions (trade association) on the 2025 Small Business Credit Survey','https://www.americascreditunions.org/blogs/americas-credit-unions/fed-survey-small-businesses-rate-credit-unions-highest-satisfaction',2026,'Trade association reading of a survey','n/a','76% satisfied','industry','direct','full text, Dec 11 2026','lesson:fundingpaths'],
    ['sbcsnon2026','capital','Owners with no employees leaned on their own money more than employer firms (64% vs 54%) when money got tight, and about half carried no debt at all.','Federal Reserve Banks, 2026 Report on Nonemployer Firms','https://www.fedsmallbusiness.org/2026-report-on-nonemployer-firms',2026,'Large national survey','n/a','64% used own funds','some','direct','summary page, Dec 11 2026','lesson:fundingpaths'],
    ['petersen1994','capital','In SBA survey data on small firms, close ties with a lender mainly made credit easier to get (more than cheaper); spreading borrowing across many lenders raised the price and lowered availability.','Petersen & Rajan, Journal of Finance, 1994','https://ideas.repec.org/a/bla/jfinan/v49y1994i1p3-37.html',1994,'National survey data, regression','About 3,400 small firms (NSSBF)','Relationships raise availability','solid','partly','abstract, Dec 11 2026','lesson:fivecs lesson:buscredit lesson:loanmeeting'],
    ['brinckmann2010','capital','A meta-analysis of small-firm studies found business planning helps performance, more for established firms than brand-new ones, and best when planning is combined with learning as you go.','Brinckmann, Grichnik & Kapsa, Journal of Business Venturing, 2010','https://ideas.repec.org/a/eee/jbvent/v25y2010i1p24-40.html',2010,'Meta-analysis','Many studies (see paper)','Planning helps, modestly','solid','partly','abstract, Dec 11 2026','lesson:loanmeeting screen:loanready'],
    ['shopcap','capital','Shopify Capital in the U.S. is a loan issued by WebBank: a fixed fee (example: 13% on $100,000) that stays the same however fast you repay, paid by a daily share of sales; at least 60% must be repaid by month 12, and new loans run at most 18 months.','Shopify Help Center, Shopify Capital loans in the United States','https://help.shopify.com/en/manual/finance/shopify-capital/united-states',2026,'Lender\'s own terms','n/a','Fixed fee, faster = higher yearly rate','official','direct','page, Dec 11 2026','lesson:fundingpaths lesson:mca lesson:loans screen:loanready'],
    ['ftcrcg','capital','The FTC says a merchant cash advance company advertised "no upfront fees" and no personal guarantee, then took hidden fees, required personal guarantees and confessions of judgment, and used them to seize owners\' assets; it was banned from the business and ordered to pay over $2.7 million.','Federal Trade Commission, RCG Advances order, June 2022','https://www.ftc.gov/node/79133',2022,'Federal enforcement action','n/a','Banned + $2.7M refunds','official','direct','press release, Dec 11 2026','lesson:mca'],
    ['nycfdl','capital','Since Aug 1, 2023, New York requires nonbank business lenders, including sales-based financing like cash advances, to show an estimated APR on offers up to $2.5 million.','New York Commercial Finance Disclosure Law (Holland & Knight summary)','https://www.hklaw.com/en/insights/publications/2023/03/new-yorks-small-business-commercial-financing-disclosure-law',2023,'State law (law firm summary)','n/a','APR shown on advances','official','partly','summary, Dec 11 2026','lesson:mca'],
    ['paydex','capital','Dun & Bradstreet\'s PAYDEX business score runs 1 to 100: 80 means bills were paid within terms, 100 means ahead of terms; it is dollar-weighted from vendor payment reports in the last 24 months.','Dun & Bradstreet, PAYDEX score fact sheet','https://www.dnb.com/content/dam/web/data-and-ai/cross/content/paydex-score-factsheet/DnB_Paydex_Score_Factsheet.pdf',2026,'Credit bureau\'s own description','n/a','80 = paid on time','industry','direct','full text, Dec 11 2026','lesson:buscredit'],
    ['faireterms','capital','On Faire, 60-day terms come with a spending limit Faire sets and reviews from your business type and size, payment history and sales; while an invoice is overdue you can\'t order on terms.','Faire Help Center, How do 60-day payment terms work?','https://www.faire.com/support/articles/360016658851',2026,'Vendor\'s own terms','n/a','Limit grows with on-time pay','official','direct','page, Dec 11 2026','lesson:buscredit screen:loanready'],
    ['usbank5c','capital','Banks describe judging a business loan by five Cs: character (track record and credit), capacity (cash flow to repay), capital (what the owner has put in), collateral (what secures it) and conditions (the loan\'s purpose and the economy).','U.S. Bank, Business lending: the 5 C\'s of credit','https://www.usbank.com/business-banking/business-lending.html',2026,'Lender\'s own explanation','n/a','Five things lenders weigh','industry','direct','page, Dec 11 2026','lesson:fivecs'],
    ['sbacollat','capital','SBA lenders don\'t require collateral on 7(a) loans of $50,000 or less, and can\'t turn down an SBA loan only because collateral falls short; cash flow, management and collateral are weighed together.','NerdWallet summary of SBA collateral rules','https://www.nerdwallet.com/business/loans/learn/sba-loan-collateral',2026,'Secondary summary of an official rule','n/a','No collateral needed up to $50,000','industry','direct','full text, Dec 11 2026','lesson:fivecs screen:loanready'],
    ['fdicsbls2022','capital','Most small banks rank the business\'s own financial position as the top factor in approving a small business loan; large banks lean on credit bureau data first for loans around $25,000. About 1 in 10 small banks use a credit-scoring model, and 9 in 10 small banks meet the applicant.','FDIC, Small Business Lending Survey (2022 data), sections on underwriting','https://www.fdic.gov/publications/small-business-lending-survey-2024-section-3-loan-underwriting-and-approval','2024','Survey of about 1,300 banks','about 1,300 banks','74% to 82% of small banks: financial position first','official','direct','report, Dec 11 2026','screen:loanready lesson:fivecs'],
    ['cowan2006','capital','About half of community banks used credit scoring on small business loans under $50,000, and most of those scored the owner\'s personal credit, not the business.','Cowan and Cowan, SBA Office of Advocacy report 283','https://corpora.tika.apache.org/base/docs/govdocs1/819/819146.pdf','2006','Bank survey','327 banks','47% scored small loans','some','direct','full text, Dec 11 2026','screen:loanready'],
    ['bcf2009','capital','Of community banks that score small loans, about 86% use only the owner\'s consumer credit score; scoring raised small-loan lending without hurting loan quality.','Berger, Cowan and Frame, Atlanta Fed working paper 2009-9','https://ideas.repec.org/p/fip/fedawp/2009-09.html','2009','Survey plus bank panel','330 institutions','86% owner score only','some','direct','full text, Dec 11 2026','screen:loanready'],
    ['cole1998','capital','Firms with no earlier relationship with a lender were less likely to get credit there; savings accounts and other services with the lender helped.','Cole, Journal of Banking and Finance 22 (draft read)','https://mpra.ub.uni-muenchen.de/4715/1/MPRA_paper_4715.pdf','1998','Survey regression','2,007 applicants','No relationship: lower odds','solid','direct','draft, Dec 11 2026','screen:loanready lesson:fivecs'],
    ['bergerudell1995','capital','Longer bank relationships come with lower rates and less collateral on small business lines of credit.','Berger and Udell, Journal of Business 68(3)','https://doi.org/10.1086/296668','1995','Survey regression','National survey of small firms','Lower rate and collateral','solid','direct','abstract, Dec 11 2026','screen:loanready'],
    ['cole2010','capital','Owners who don\'t apply because they expect a no outnumber those who apply and are turned down by more than two to one, and many look like firms that got approved.','Cole, discouraged borrowers (MPRA)','https://ideas.repec.org/p/pra/mprapa/24691.html','2010','Survey regression','National survey of small firms','More than 2 to 1','solid','direct','abstract, Dec 11 2026','lesson:fivecs'],
    ['hair2025','capital','Relying on credit scores lowers approval for younger owners without matching their real default risk; checking-account cash flow (deposits, overdrafts) improves default prediction.','Hair, Howell, Johnson and Matsumoto, NBER working paper 33367','https://www.nber.org/papers/w33367','2025','Application panel with quasi-random assignment','about 1.1 million applications','+2.4 points approval for owners under 40','some','direct','abstract, Dec 11 2026','screen:loanready'],
    ['crs2025','capital','SBA\'s 2025 rule book cut the no-collateral line to $50,000 and brought back a 10% owner money-in for startups and business purchases (not for an existing store borrowing for stock).','Congressional Research Service, Insight IN12549','https://www.everycrsreport.com/reports/IN12549.html','2025','Official summary','n/a','10% equity for startups and purchases','official','direct','full text, Dec 11 2026','screen:loanready'],
    ['ncuaeg','capital','NCUA tells examiners to look for full debt service coverage math, global cash flow for guarantors, about 3 years of history and stress tests; it sets no coverage number.','NCUA Examiner\'s Guide, commercial loan financial analysis','https://publishedguides.ncua.gov/examiner/content/examinersguide/Commercial&MBL/CommLoanPolicy/FinancialAnalysis.htm','2026','Official guidance','n/a','No set DSCR','official','direct','page, Dec 11 2026','lesson:dscr screen:loanready'],
    ['sbcs2023risk','capital','In the Fed survey, low-risk firms were approved 83% of the time, against 48% for medium- or high-risk firms; credit unions approved about like small banks.','Federal Reserve, Consumer and Community Context, March 2025','https://www.federalreserve.gov/publications/2025-march-consumer-community-context-accessible.htm','2025','Weighted survey','Small Business Credit Survey 2023','About 35 points by risk','some','direct','page, Dec 11 2026','screen:loanready'],
    ['peersense451211','capital','SBA loans to bookstores from 2018 to 2021 defaulted at about 24%, against about 15% across all industries.','PeerSense, SBA loans to book stores (NAICS 451211)','https://peersense.com/sba-industry/book-stores-451211','2026','Vendor compilation of SBA data; method not shown','2,214 loans','+8.5 points','industry','direct','page, Dec 11 2026','lesson:fivecs'],
    ['fedguar2026','capital','59% of firms with debt had signed a personal guarantee; 60% of online-lender borrowers said costs were higher than they expected, against about a third at banks.','Federal Reserve Small Business Credit Survey, 2026 Report on Employer Firms','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf','2026','Weighted survey','6,525 firms','59% guaranteed','some','direct','report, Dec 11 2026','lesson:persguar lesson:mca'],
    ['weigelt2009','capital','Personal guarantees can often be negotiated: a cap, a guarantee that steps down as cash flow improves, this loan only, no spouse when your own assets cover it, or more collateral instead.','Knowledge at Wharton, interview with Keith Weigelt','https://knowledge.wharton.upenn.edu/article/personal-guarantees-put-it-all-on-the-line-but-should-you-when-applying-for-a-bank-loan-small-business-owners-are-al/','2009','Expert view','n/a','Options to limit','concept','direct','page, Dec 11 2026','lesson:persguar'],
    ['robb2014','capital','Startups lean mostly on bank debt, and firms with more outside debt grew more later (a link, not proof the loan caused it).','Robb and Robinson, The capital structure decisions of new firms (Review of Financial Studies)','https://nber.org/system/files/working_papers/w16272/w16272.pdf','2014','Panel (Kauffman Firm Survey)','3,972 firms','Positive link','solid','direct','full text, Dec 11 2026','lesson:fundingpaths'],
    ['cole2018','capital','Startups with debt in the business\'s name were more likely to survive; personal debt used for the business didn\'t help.','Cole and Sokolyk, Journal of Corporate Finance 50','https://ideas.repec.org/a/eee/corfin/v50y2018icp609-625.html','2018','Panel regression','Kauffman Firm Survey','Business debt: higher survival','solid','direct','abstract, Dec 11 2026','lesson:fundingpaths lesson:buscredit'],
    ['barkley2017','capital','Online borrowers look much like firms banks turned down, and their results afterward are hard to tell apart from getting no money, or a bank loan.','Schweitzer and Barkley, Cleveland Fed working paper 17-01','https://www.clevelandfed.org/publications/working-paper/wp-1701-is-fintech-good-for-small-business-borrowers','2017','Survey comparison','Small Business Credit Survey 2015','No clear benefit','some','direct','paper, Dec 11 2026','lesson:fundingpaths lesson:mca'],
    ['aofund2016','capital','Among 104 California firms seeking to refinance, online loans and cash advances averaged a 94% yearly rate; payments took 178% of the owner\'s take-home cash flow; over a quarter had stacked advances; refinancing at about 10% cut payments by more than 60%.','Opportunity Fund, Unaffordable and Unsustainable','https://aofund.org/wp-content/uploads/2016/05/Unaffordable-and-Unsustainable-The-New-Business-Lending-on-Main-Street_Opportunity-Fund-Research-Report_May-2016.pdf','2016','Lender\'s case-file review','104 firms, 150 loans','94% average APR','some','direct','full text, Dec 11 2026','lesson:mca'],
    ['nyagyellow','capital','New York won a $1.065 billion judgment against a cash-advance company that took fixed daily debits over 60 to 90 days at yearly rates up to 820%, from more than 18,000 businesses.','New York Attorney General, press release Jan 2025','https://ag.ny.gov/press-release/2025/attorney-general-james-announces-1-billion-settlement-predatory-lender','2025','State enforcement','18,000+ businesses','Up to 820% APR','official','direct','page, Dec 11 2026','lesson:mca'],
    ['kiva','capital','Kiva U.S. lends $1,000 to $15,000 at 0% interest with no fees, repaid over 12 to 36 months, after 5 to 40 people you know lend first; it can\'t refinance debt.','Kiva, borrow page','https://www.kiva.org/borrow','2026','Lender\'s terms','n/a','0%','official','direct','page, Dec 11 2026','lesson:fundingpaths screen:loanready'],
    ['g19','capital','Bank credit card plans averaged about 21% a year in Q3 2026, and about 22% on accounts charged interest.','Federal Reserve G.19 consumer credit release, Dec 7 2026','https://www.federalreserve.gov/releases/g19/20261207/g19.pdf','2026','Official statistic (consumer cards)','All banks','About 22%','official','direct','release, Dec 11 2026','screen:loanready'],
    ['sbafee2027','capital','For SBA loans approved Oct 2026 to Sep 2027, the upfront fee is 2% of the guaranteed part at $150,000 or less, and 0% at $700,000 or less for businesses in an SBA-defined rural area, manufacturers, and food supply chain businesses on SBA\'s list (one summary says it includes grocery stores).','Coleman Report summary of SBA information notice 5000-881797','https://colemanreport.com/sba-hot-topic-tuesday-grocery-manufacturing-and-rural-businesses-get-new-fy-2027-fee-relief/','2026','Summary of an official notice','n/a','0% to 2%','industry','direct','page, Dec 11 2026','screen:loanready'],
    ['gao2049','capital','GAO found SBA couldn\'t yet show what microloan borrowers achieve; about 73% of the 168 lenders are CDFIs.','GAO-20-49, SBA microloan program','https://gao.gov/products/GAO-20-49','2019','Government audit','168 lenders','Outcomes unknown','official','direct','summary, Dec 11 2026','lesson:fundingpaths'],
    ['ramsey','capital','A respected no-debt camp says run the business debt-free and grow from saved profit, and plan slow seasons so you don\'t need a line of credit.','Ramsey Solutions, how to run a business debt-free','https://www.ramseysolutions.com/business/how-to-run-a-business-debt-free','2026','Expert view','n/a','No debt','concept','direct','page, Dec 11 2026','lesson:fundingpaths'],
  ];
  const LINKS = {
    'lesson:fivecs':{kind:'research', ids:['usbank5c','sbcs2026','petersen1994','sbasmall2026','sbacollat','ncua723','bls2024'], note:'The five Cs are how lenders describe their own judging; no study weighs them against each other. Thresholds are SBA rules or the lender\'s own policy.'},
    'lesson:dscr':{kind:'fact', ids:['sbasmall2026','sop81sum','sbcs2026'], note:'1.10 to 1.25 are SBA minimums; banks and credit unions set their own, and 1.25 is a common rule of thumb, not a law.'},
    'lesson:fundingpaths':{kind:'research', ids:['shopcap','sbamicro','sba7aterms','sba504','wwbic2026','sbcs2026','acu2026','sbcsnon2026','bates1990'], note:'Costs are each lender\'s published terms; satisfaction numbers come from one national survey. Whether to borrow at all is the owner\'s call.'},
    'lesson:buscredit':{kind:'research', ids:['paydex','faireterms','petersen1994'], note:'The bureaus describe their own scores; no study shows how much a business score changes a small store\'s odds once the owner\'s personal credit is counted.'},
    'lesson:persguar':{kind:'fact', ids:['sbasop81','regb7d','ncua2016'], note:'Wisconsin is a marital property state, which can change what a lender may ask of a spouse. Ask a lawyer before you sign.'},
    'lesson:shopcapital':{kind:'research', ids:['shopcap','fedguar2026','barkley2017','aofund2016'], note:'Terms are Shopify\'s own; cost surprises and satisfaction come from the Fed\'s survey; the sales lift is Shopify\'s own study.'},
    'lesson:paycash':{kind:'research', ids:['jpmc2016','robb2014','cole2018','ramsey'], note:'Cash buffers are measured; whether borrowing helps growth is a link in the data, not proof; the no-debt view is expert opinion.'},
    'lesson:mca':{kind:'research', ids:['ftcrcg','nycfdl','sbcs2026','shopcap'], note:'Enforcement cases show the worst actors, not the average advance. The yearly-rate math is plain arithmetic on the offer.'},
    'lesson:loanmeeting':{kind:'research', ids:['sbasop81','sop81sum','sbasmall2026','petersen1994','brinckmann2010','ncua723'], note:'The document list is what SBA requires and lenders commonly ask; your lender\'s list wins.'}
  };

  // ---------- What a lender weighs (the "How likely is a yes?" gauge) ----------
  // Each factor scores 0..1, times its weight (weights add to 100). Bands, never a percent chance: no public model
  // predicts one lender's yes. Thresholds: SBA rules where they exist (src), otherwise marked as a rule of thumb.
  const FACTORS = [
    {id:'dscr', c:'capacity', t:'Cash covers loan payments (lenders say DSCR)', w:28, src:['sbasmall2026','sop81sum','fdicsbls2022','ncuaeg'],
      steps:[[1.25,1,'1.25 or more: common lender policy (SBA\'s small-loan floor is 1.10)'],[1.15,0.75,'1.15 to 1.25: tight for a bank (SBA asks 1.15 for some expansions)'],[1.10,0.5,'1.10 to 1.15: just meets SBA\'s small-loan floor'],[1.0,0.2,'1.00 to 1.10: pays, with nothing to spare'],[0,0,'Under 1.00: the store can\'t cover the payments yet']]},
    {id:'credit', c:'character', t:'Owner\'s personal credit score', w:18, thumb:true, src:['cowan2006','bcf2009','fdicsbls2022','sbcs2023risk'],
      steps:[[740,1,'740 or more'],[680,0.8,'680 to 739'],[640,0.5,'640 to 679: some lenders, more questions'],[580,0.25,'580 to 639: mission lenders (CDFIs) mostly'],[0,0,'Under 580']]},
    {id:'years', c:'character', t:'Time in business', w:8, thumb:true, src:['sbcs2026'],
      steps:[[3,1,'3 years or more'],[2,0.85,'2 years: two tax returns to show'],[1,0.5,'1 to 2 years'],[0,0.2,'Under a year: a plan and your own cash carry it']]},
    {id:'collat', c:'collateral', t:'Collateral covers the loan', w:8, src:['sbacollat','crs2025'],
      steps:[[1,1,'Fully covered after the lender\'s discount'],[0.5,0.6,'Half or more covered'],[0.01,0.3,'Some'],[0,0.1,'None (fine for SBA loans of $50,000 or less)']]},
    {id:'equity', c:'capital', t:'Your own money in the project', w:5, src:['sop81sum','crs2025'],
      steps:[[0.2,1,'20% or more'],[0.1,0.8,'10% to 20%: SBA\'s floor for a purchase'],[0.01,0.4,'Under 10%'],[0,0.2,'None']]},
    {id:'debt', c:'capacity', t:'Debt you already carry', w:10, src:['sbcs2026','aofund2016'],
      steps:[[3,0,'Two or more advances at once (stacking)'],[2,0.45,'A revenue-based loan (like Shopify Capital) being paid on time'],[1,0.6,'Some debt; payments on time'],[0,1,'Little debt, no advances']]},
    {id:'cushion', c:'capital', t:'Cash cushion after the loan', w:5, src:['jpmc2016'],
      steps:[[60,1,'60 days of costs or more'],[27,0.7,'27 to 60 days (27 is the typical small business)'],[14,0.4,'14 to 27 days'],[0,0.1,'Under two weeks']]},
    {id:'books', c:'character', t:'Records and bank statements a lender can read', w:10, src:['mckenzie2017','sbasmall2026','hair2025'],
      steps:[[4,1,'All four: returns filed, books current, statements in hand, no overdrafts'],[3,0.75,'Three of the four'],[2,0.5,'Two of the four'],[1,0.25,'One of the four'],[0,0,'None yet']]},
    {id:'purpose', c:'conditions', t:'What the money is for', w:4, thumb:true,
      steps:[[3,1,'Something that pays itself back (stock that sells, equipment, a building)'],[2,0.7,'Replacing costly debt with cheaper debt'],[1,0.4,'Working capital for a slow season'],[0,0.1,'Covering losses you haven\'t fixed']]},
    {id:'relation', c:'character', t:'History with this lender', w:4, src:['petersen1994','cole1998','bergerudell1995'],
      steps:[[2,1,'Member or customer for years, business account there'],[1,0.6,'Some history'],[0,0.2,'New to them']]}
  ];
  const BANDS = [[75,'strong','Strong: most lenders would look closely','A lender would likely want the full package. Shop it to two or three.'],
    [55,'likely','Likely, with work','Fix the top item below first; it moves the result most.'],
    [35,'long','A long shot today','Mission lenders (a CDFI near you) and SBA microloans fit better than a bank right now.'],
    [0,'notyet','Not yet','Work on the first two items below for a few months; then come back.']];
  // Lenders discount collateral to what a quick sale would bring. Common starting points, not rules: ask your lender.
  const ADVANCE = {realestate:[0.8,'Building or land'], home:[0.75,'Home equity (your house, minus the mortgage)'], equipment:[0.3,'Equipment and fixtures (used)'], inventory:[0.2,'Stock (inventory)'], vehicle:[0.5,'Vehicle'], receivables:[0.7,'Money owed to you'], savings:[0.9,'Savings or CD at the lender'], other:[0.3,'Other']};

  // ---------- Ways to fund it ----------
  // cost: how capital.js turns the amount into a yearly rate (APR) and a total cost. fit: checked against the profile.
  //   apr     a simple loan at `rate` (default from the slider) for `years`
  //   fixed   one fixed fee (feePct) paid back from a share of sales (Shopify Capital)
  //   factor  a merchant cash advance: amount x factor paid back over `months` of daily debits
  //   free    no fee within terms (Faire), or your own cash; investor = a share of profit forever
  const OPTIONS = [
    {id:'shopify', ic:'🛍️', t:'Shopify Capital', kind:'Revenue-based loan (WebBank)', cost:{type:'fixed', feePct:13, remitPct:12}, speed:'Days, if Shopify shows you an offer',
      needs:'Sales through Shopify Payments; offers come by invitation in Shopify admin', src:['shopcap','fedguar2026','barkley2017'],
      good:'Fast and paid from sales, so a slow week pays less. The fee is fixed: paying fast makes the yearly rate climb.', watch:'Takes a share of every sale; 30% due by month 6, 60% by month 12, all by 18. It\'s a secured loan: Shopify may file a lien on the business\'s assets, which another lender will see. Paying early doesn\'t lower a fixed fee. Some offers charge a monthly fee instead: then every month costs more.'},
    {id:'cuterm', ic:'🏦', t:'Credit union or community bank term loan', kind:'Term loan', cost:{type:'apr', add:2}, speed:'2 to 6 weeks',
      needs:'2 to 3 years of tax returns, this year\'s numbers, DSCR around 1.25, collateral, usually a guarantee', src:['ncua723','acu2026','sbcs2026'],
      good:'Usually the cheapest money a small store can get, and a local lender who knows you.', watch:'The strictest about cash flow and records.'},
    {id:'culine', ic:'🔁', t:'Line of credit', kind:'Revolving line', cost:{type:'apr', add:3, years:1, line:true}, speed:'2 to 6 weeks',
      needs:'Same as a term loan; renewed each year', src:['ncua723'],
      good:'For seasonal stock: borrow before the holidays, pay it back after. Interest only on what you use.', watch:'Variable rate; a line used for long-term things never gets paid down.'},
    {id:'sbasmall', ic:'🇺🇸', t:'SBA 7(a) small loan (up to $350,000)', kind:'Bank or credit union loan, SBA guaranteed', cost:{type:'apr', add:'sba', years:10, feePct:2, guar:0.85}, speed:'3 to 8 weeks',
      needs:'DSCR 1.10 or more, 2 months of bank statements, personal guarantee from every 20% owner, all owners U.S. citizens or nationals, money not available elsewhere on reasonable terms', src:['sbasmall2026','sbasop81','sba7aterms','sba7a','sbafee2027'],
      good:'Longer terms (up to 10 years for stock and equipment) mean a smaller payment, so the same cash flow carries a bigger loan.', watch:'Paperwork, a guarantee fee (ask whether you skip the upfront fee: up to $700,000, SBA waives it for rural addresses, manufacturers and food supply businesses on its list), and the guarantee is personal. Its total looks bigger partly because it runs 10 years.'},
    {id:'micro', ic:'🌱', t:'SBA microloan (up to $50,000)', kind:'Through a nonprofit lender', cost:{type:'apr', fixed:10.5, years:6}, speed:'2 to 6 weeks',
      needs:'A business plan, a short training or coaching, often a guarantee; every owner a U.S. citizen or national (since April 2026); credit problems explained, not disqualifying', src:['sbamicro'],
      good:'Made for newer and smaller businesses, with coaching built in.', watch:'Can\'t refinance debt or buy real estate.'},
    // w18 (a02): state lenders show only to a store in that state; elsewhere one line points to the CDFI Fund
    {id:'wwbic', state:'WI', ic:'🧭', t:'WWBIC or another CDFI (Wisconsin)', kind:'Mission lender', cost:{type:'apr', fixed:11.25, years:6, feePct:6, feeLabel:'closing costs (WWBIC estimates 5% to 7%)'}, speed:'WWBIC: usually 6 to 8 weeks for approval, about 4 more with an SBA guarantee, then closing',
      needs:'Wisconsin business; a lien on business assets and guarantees (WWBIC: guarantors must be U.S. citizens or nationals, and applying costs $100, not refunded); all credit histories invited; free training', src:['wwbic2026'],
      good:'Says yes where banks say "not yet", and teaches while it lends.', watch:'Higher rate than a bank; their sheet lists owner and spouse guarantees (see the lesson on guarantees).'},
    {id:'cdfi', noStateMatch:true, ic:'🧭', t:'A CDFI near you (mission lender)', kind:'Mission lender', cost:{type:'apr', fixed:11.25, years:6}, speed:'Often 4 to 10 weeks',
      needs:'Find one at cdfifund.gov (see FAQ: "seeking a loan"); each sets its own rules and fees', src:[], url:'https://www.cdfifund.gov/faq',
      good:'Community lenders that say yes where banks say "not yet", often with free coaching.', watch:'Rates and closing costs run higher than a bank; ask for the yearly rate with fees in writing.'},
    {id:'kiva', ic:'🫱', t:'Kiva U.S. (0% crowdfunded loan)', kind:'Crowdfunded loan', cost:{type:'apr', fixed:0, years:3}, speed:'Weeks: people you know lend first, then the public',
      needs:'Up to $15,000; 5 to 40 people you know lend first within 15 days; a PayPal account; one loan at a time', src:['kiva'],
      good:'No interest and no fees. Your regulars become lenders, and the public sees it.', watch:'Can\'t refinance debt; your own circle has to step up first, in public.'},
    {id:'sba504', ic:'🏛️', t:'SBA 504 (building or big equipment)', kind:'Bank + CDC, fixed rate', cost:{type:'apr', fixed:6.75, years:20}, speed:'2 to 3 months',
      needs:'Buying or fixing a building you work in, or equipment that lasts 10+ years; about 10% down (15% to 20% for a startup or special-use building); every owner a U.S. citizen or national', src:['sba504'],
      good:'Long fixed rate for the building you work in.', watch:'Not for stock or working capital.'},
    // kinds: store types that buy the wholesale goods Faire sells (gifts, books, clothes, toys, pet and home goods)
    {id:'faire', kinds:['bookstore','games','gift','boutique','florist','pets','retail'], ic:'🧺', t:'Faire 60-day terms', kind:'Wholesale terms', cost:{type:'free', note:'No fee listed for paying within terms'}, speed:'At checkout',
      needs:'A Faire account; the limit is Faire\'s, set from your history', src:['faireterms'],
      good:'Stock now, pay in 60 days: it can sell before the bill is due.', watch:'Only for Faire orders; an overdue invoice stops terms.'},
    {id:'card', ic:'💳', t:'Business credit card', kind:'Card', cost:{type:'apr', fixed:22, years:2}, speed:'1 to 2 weeks',
      needs:'Good personal credit; you guarantee it', src:['g19'],
      good:'Small, short buys you pay off in full: then it\'s free.', watch:'Carried for months, it\'s one of the most expensive ways to borrow.'},
    {id:'equip', ic:'🖨️', t:'Equipment financing', kind:'Secured by the equipment', cost:{type:'apr', add:4, years:4}, speed:'Days to 2 weeks',
      needs:'A quote for the equipment', src:[],
      good:'The equipment is the collateral, so less else is at risk.', watch:'Compare the total you\'ll pay with the cash price.'},
    {id:'mca', ic:'⚠️', t:'Merchant cash advance (not Shopify)', kind:'Purchase of future sales', cost:{type:'factor', factor:1.35, months:8}, speed:'1 to 3 days',
      needs:'Bank statements', src:['ftcrcg','nycfdl','sbcs2026'],
      good:'Fast, with few questions.', watch:'Daily debits, yearly rates often in the dozens of percent; some contracts hide guarantees and confessions of judgment. Last resort.'},
    {id:'cash', ic:'💵', t:'Your own cash', kind:'Savings', cost:{type:'free', note:'No interest; it costs your cushion'}, speed:'Today',
      needs:'Money you won\'t need for 6 months', src:['sbcsnon2026','jpmc2016'],
      good:'No payment, no paperwork.', watch:'Every dollar of cushion you spend is a dollar you can\'t use in a slow month.'},
    {id:'investor', ic:'🤝', t:'An investor or partner', kind:'Ownership', cost:{type:'free', note:'No payment; a share of every future profit, forever'}, speed:'Weeks to months',
      needs:'A plan, trust, and a written agreement (a lawyer)', src:[],
      good:'Nothing to repay if it goes badly.', watch:'Can cost far more than any loan if the store does well, and you share the decisions.'}
  ];

  // ---------- Checklists (what to gather), per loan type. Each line: [text, optional source id] ----------
  const COMMON = [
    ['Business tax returns, last 3 years (or since you opened)'], ['Personal tax returns, last 3 years, for every 20% owner'],
    ['This year\'s profit and loss and balance sheet (this screen makes them)'], ['Debt schedule: every loan, card and advance (this screen)'],
    ['Personal financial statement for each owner (this screen; SBA Form 413 for SBA loans)', 'sop81sum'],
    ['What the money is for, with quotes or invoices'], ['Articles of organization, operating agreement, EIN letter, licenses'],
    ['Lease or deed for the store'], ['A short resume for each owner'], ['Photo ID']];
  const CHECKS = {
    cu:{t:'Credit union or bank loan', lines:COMMON.concat([['Last 3 to 12 months of business bank statements'], ['Business plan and next-year projection (newer stores)']])},
    sbasmall:{t:'SBA 7(a) small loan', lines:COMMON.concat([['SBA Form 1919 (borrower information), filled with the lender'], ['IRS Form 4506-C so the lender can pull tax transcripts'],
      ['Last 2 months of statements for the main business account', 'sbasmall2026'], ['Every 20% owner ready to sign a personal guarantee', 'sbasop81'], ['All owners U.S. citizens or nationals living in the U.S.', 'sbasop81'], ['Personal financial statements dated within 90 days', 'sop81sum']])},
    micro:{t:'SBA microloan or WWBIC', lines:COMMON.concat([['Business plan with a 12-month cash flow (the builder below)'], ['A short note explaining any credit problems', 'wwbic2026'], ['All owners U.S. citizens or nationals (at WWBIC, anyone who guarantees the loan too)', 'wwbic2026'], ['Sign up for their free training or coaching', 'wwbic2026']])},
    sba504:{t:'SBA 504 (building or equipment)', lines:COMMON.concat([['Purchase agreement or contractor bids'], ['At least 10% of the project from you (15% if the business is two years old or less or the building is single-purpose, 20% if both)', 'sba504'], ['Appraisal and environmental check (the lender orders them)']])}
  };

  // One "have it" mark per paper (round 55: Get loan-ready said 6 of 12, the Business plan's list 0 of 11 for the same papers).
  // Only lines that mean the same paper share a key; the rest keep their own tick.
  const PAPER_KEYS = [[/^Business tax returns, last 3 years/, 'biztax', 'Business tax returns'], [/^Personal tax returns, last 3 years/, 'perstax', 'Personal tax returns'],
    [/profit and loss and balance sheet/i, 'pl', 'Profit and loss and balance sheet'], [/^(Last 3 to 12 months of business bank statements|Business bank statements, last 3 to 12 months)/, 'bank', 'Bank statements'],
    [/^Debt schedule/, 'debts', 'Debt schedule'], [/^Personal financial statement/, 'pfs', 'Personal financial statement'], [/^(What the money is for, with quotes|Quotes for what the money buys)/, 'quotes', 'Quotes'],
    [/^Lease or deed for the store|^Lease, or deed and mortgage/, 'lease', 'Lease or deed'], [/^Articles of organization/, 'articles', 'Articles and licenses'], [/^(A short resume for each owner|Résumé of each owner)/, 'resume', 'Resumes']];
  const paperKey = t => { const k = PAPER_KEYS.find(([re]) => re.test(t)); return k ? k[1] : null; };

  // ---------- Business plan builder: fixed fields, each with a prompt and an example ----------
  const PLAN = [
    {id:'ask', t:'The ask in one paragraph', q:'How much, for what, and how it gets paid back.', eg:'We are asking for $25,000 over 5 years to add a manga and games wall. It pays back from the extra sales: about $1,400 a month in gross profit against a $522 payment (9.25%).'},
    {id:'biz', t:'The business', q:'What you sell, where, since when, who owns it.', eg:'An independent bookstore on Main Street since 2022, one owner, new and used books, manga and games.'},
    {id:'customers', t:'Customers', q:'Who buys, how often, and why they pick you.', eg:'Families and teens from three counties; manga readers come weekly for new volumes we keep in stock.'},
    {id:'market', t:'Market and competition', q:'Who else sells this, and what you do they don\'t. Lenders rarely know your industry: add a line on its trend.', eg:'The nearest bookstore is 45 minutes away; big-box stores carry 50 titles, we carry 900 and order anything in days.'},
    {id:'team', t:'Management', q:'Who runs it and what they know. Lenders lend to people.', eg:'Owner runs buying and books; a part-time clerk; free SBDC advice yearly; all routines written down in the app.'},
    {id:'ops', t:'How it runs', q:'Hours, suppliers, systems, what keeps it steady if you\'re out.', eg:'Shopify POS, publishers direct and Faire; written opening/closing lists; a printed binder to run it without the owner.'},
    {id:'marketing', t:'Getting the word out', q:'How people find you, and what it costs.', eg:'Facebook and Instagram posts weekly, a rewards card, school book fairs.'},
    {id:'use', t:'Use of the money', q:'Line by line: what you buy, what it costs.', eg:'Shelving $3,000; opening stock $18,000; signs $1,000; cushion $3,000.'},
    {id:'risks', t:'Risks and plan B', q:'What could go wrong, and what you\'d do. Lenders trust owners who name their risks.', eg:'If manga slows, the stock is returnable or sells used; the payment is under 10% of a slow month\'s sales.'}
  ];

  // ---------- Personal financial statement (same parts as SBA Form 413) ----------
  const PFS = {
    assets:[['cash','Cash in banks'],['savings','Savings, CDs'],['retire','Retirement accounts (IRA, 401k)'],['stocks','Stocks and bonds'],['lifeins','Life insurance cash value'],
      ['home','Home (market value)'],['realestate','Other real estate'],['vehicles','Vehicles'],['personal','Other personal property'],['notes','Money owed to you']],
    liabs:[['cards','Credit cards'],['autoloan','Vehicle loans'],['mortgage','Mortgage on home'],['remort','Mortgages on other real estate'],['otherloans','Other loans'],['taxes','Unpaid taxes'],['otherl','Other debts']],
    income:[['salary','Wages or salary (yearly)'],['draw','Owner draws from the business (yearly)'],['rental','Net rental income (yearly)'],['invest','Investment income (yearly)'],['otheri','Other income (yearly)']],
    yearly:[['living','Household living costs (yearly)'],['persdebt','Personal debt payments (yearly)']],
    contingent:[['guar','Loans you\'ve guaranteed for others'],['legal','Legal claims or judgments'],['taxdue','Back taxes owed']]
  };

  // The loan tutorial (Get loan-ready, top card): lesson id, step, what to do on the screen, where.
  const PATH = [
    {id:'paycash', t:'Should you borrow at all?', do:'Set the amount and what it\'s for. If your own cash can cover it and still leave a month of costs in the bank, that may be the better way.', go:'#lr-loan'},
    {id:'dscr', t:'Can the store carry the payment?', do:'Move the years and amount until coverage reads 1.25 or more. Add your household costs so it counts what you live on.', go:'#lr-loan'},
    {id:'fivecs', t:'How a lender will judge you', do:'Fill in the ten things a lender weighs, then fix the first item under "What would raise it".', go:'#lr-odds'},
    {id:'fundingpaths', t:'What each kind of money really costs', do:'Compare the options by yearly rate. Cross off anything that would push coverage under 1.25.', go:'#lr-opts'},
    {id:'shopcapital', t:'If Shopify offers you money', do:'Type the real offer under "Your real offers" and read its yearly rate next to a bank loan.', go:'#lr-opts', side:true},
    {id:'mca', t:'If a cash-advance offer arrives (or you have one)', do:'Get the yearly rate in writing. Already have one? Pick "Paying off costlier debt" to see a refinance.', go:'#lr-opts', side:true},
    {id:'persguar', t:'What a guarantee puts at risk', do:'List your collateral and fill in your personal statement. Talk it over at home.', go:'#lr-collat'},
    {id:'loanmeeting', t:'Get ready for the meeting', do:'Tick what to gather, write the short plan, then print the lender package and add your tax returns.', go:'#lr-gather'},
    {id:'buscredit', t:'After the meeting: build business credit', do:'Pay vendors on time in the business\'s name. Come back to this screen in 90 days and compare.', go:null}];
  window.SSCapitalData = {checked:CHECKED, prime:PRIME, rows:ROWS, links:LINKS, factors:FACTORS, bands:BANDS, advance:ADVANCE, options:OPTIONS, checks:CHECKS, paperKey, plan:PLAN, pfs:PFS, path:PATH,
    topic:{capital:{n:46, t:'Capital, credit and borrowing', report:'evidence/26-capital.md', checked:CHECKED}}};
})();

// ---------- The lessons, their cold opens, simple steps, why line and "?" help ----------
(function(){
  const A = window.SSApp, B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-11';
  if (!B.chapters.some(c => c[0] === 'capital')) B.chapters.push(['capital', 'Getting loan-ready', 'Whether to borrow at all, how lenders judge a small store, what money really costs, and the package a lender asks for.']);
  const L = {
  fivecs: {ch:'capital', ic:'🔎', t:'How a lender judges you: the five Cs', min:4, who:'owner',
    now:'A loan officer reads your store the way you read a used book: quickly, for a few things that tell the whole story. Know the five and you can show them before they ask.',
    tip:'Lenders lend to cash flow first and people second. Collateral is the backup, not the reason.',
    short:['Every lender, from a credit union to the SBA, asks the same five questions. Character: do you pay what you owe, and do you know your business? Capacity: does the store\'s cash cover the payment with room to spare? Capital: how much of your own money is in it? Collateral: what backs the loan if things go wrong? Conditions: what is the money for, and how is the economy for stores like yours?',
      'Capacity carries the most weight: a store that clearly covers its payments gets questions answered in its favor. Weak capacity rarely gets saved by strong collateral. This screen scores all five from your own books, so you see what the officer will see before you sit down.'],
    steps:[{t:'Open Get loan-ready and read "How likely is a yes?".', href:'#/loanready'},
      'Look at the first item under "What would raise it". That is the C to work on first.',
      'Type your personal credit score (free from your card issuer or bank) and your years in business.',
      'List what could back the loan under Collateral.',
      'Write one sentence on what the money is for. If it doesn\'t pay itself back, rethink the loan.'],
    numbers:[['SBA small loans: cash flow must cover payments','At least 1.10 times (from March 2026)'],['Why owners got turned down (Fed survey, 2025)','46% strict requirements; 37% too much existing debt'],['Retail stores still open after 5 years','58% (BLS, stores opened in 2013)']],
    roles:{owner:'Keep the five in your head all year, not just the week you need money. Good months make the record lenders read.'},
    deep:[{t:'What each C really means at the desk', table:[['C','What they check','Where it shows here'],['Character','Credit report, years in business, tax returns filed on time, how you talk about your numbers','Credit, years, records'],['Capacity','Debt service coverage: cash flow ÷ all loan payments','DSCR'],['Capital','Your money in the business and in this project; your net worth','Equity, cushion, personal statement'],['Collateral','What they could sell, at a discount, if you stop paying','Collateral list'],['Conditions','Purpose of the loan, your industry, the local economy','Purpose']]},
      {t:'Why the officer asks about you, not just the store', p:['In a one-owner store, the owner is the business plan. That\'s why they read your personal credit and ask for your personal financial statement: if the store stumbles, you are the one who keeps paying. It isn\'t distrust; it\'s how small loans work everywhere.']},
      {t:'Ask anyway', p:['Owners who never apply because they expect a no outnumber those actually turned down by more than two to one, and many of them look like firms that got approved (Cole). Ask.']},
      {t:'Your industry is part of "conditions"', p:['A compilation of SBA data shows loans to bookstores from 2018 to 2021 defaulted more often than average (about 24% against 15%). Lenders may know that. Answer it before they ask: your sales trend, margins and what sets the store apart. Many lenders don\'t know book-industry trends, so a short paragraph helps.']},
      {t:'Relationships still matter', p:['In SBA survey data, small firms with closer ties to a lender found credit easier to get. Bank where you hope to borrow; let the officer see the deposits come in for a year before you ask.']}],
    ev:[['Banks describe judging business loans by character, capacity, capital, collateral and conditions.','U.S. Bank, 2026','https://www.usbank.com/business-banking/business-lending.html','some'],
      ['Close ties with a lender mainly raised how much credit small firms could get.','Petersen & Rajan, Journal of Finance, 1994','https://ideas.repec.org/a/bla/jfinan/v49y1994i1p3-37.html','strong'],
      ['Of firms not fully approved in 2025, 46% cited strict lender requirements and 37% too much existing debt.','Federal Reserve Banks, 2026 Report on Employer Firms','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf','some']],
    links:[['Get loan-ready','#/loanready'],['Loans and capital','#/loans'],['Can I pay my bills?','#/cashflow']],
    sources:['https://www.usbank.com/business-banking/business-lending.html','https://ideas.repec.org/a/bla/jfinan/v49y1994i1p3-37.html','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf','https://www.naggl.org/wp-content/uploads/2026/05/5000-876777.pdf'],
    unsure:['How much each C counts differs by lender; the weights on this screen are our estimate, not any lender\'s model.']},

  dscr: {ch:'capital', ic:'⚖️', t:'DSCR: will the store\'s cash cover the payment?', min:3, who:'owner',
    now:'One number decides most small loans. It fits on a napkin, and you can know it before the lender does.',
    tip:'DSCR = cash the store makes in a year ÷ all the loan payments in that year. 1.25 means $1.25 for every $1 you owe.',
    short:['Debt service coverage ratio (DSCR) asks: after running the store, how many dollars are left for every dollar of loan payments? Take the year\'s profit, add back interest and depreciation (they\'re on paper or already part of the payment), and divide by every loan payment due that year, the new loan included.',
      'Under 1.00, the store can\'t carry the payments. SBA\'s floor for small loans is 1.10; for larger SBA loans it\'s 1.15 to 1.25; most banks and credit unions want around 1.25. For a one-owner store, lenders also check "global" coverage: your other income and your household costs go in too, because the owner has to eat.'],
    steps:[{t:'Open Get loan-ready. Your DSCR is at the top, from your own books.', href:'#/loanready'},
      'Move the loan amount slider. Watch DSCR drop as the payment grows.',
      'Move the term slider. A longer term lowers the payment and raises DSCR (and the total interest).',
      'Type your household costs and other income (the rentals count). Read the global DSCR next to it.',
      'Aim for 1.25 on both. Under that, borrow less, borrow longer, or grow profit first.'],
    numbers:[['SBA 7(a) small loans (up to $350,000)','1.10 minimum (from March 1, 2026)'],['SBA: loans over $350,000, or your store buying another store like it','1.15'],['SBA: buying a business for the first time, or buying out an owner','1.25'],['Common bank and credit union aim','About 1.25 (rule of thumb)']],
    roles:{owner:'Check DSCR before you even ask. If it\'s under 1.25, the "most you can borrow" line on the screen tells you the amount that fits.'},
    deep:[{t:'A worked example', p:['Profit $38,000, plus $1,600 interest and $2,400 depreciation = $42,000 of cash flow. Existing payments $9,000 a year; a new $25,000 loan at 9.25% for 5 years adds about $6,260. DSCR = 42,000 ÷ 15,260 = 2.75 on the store alone.','Now the owner: living costs $36,000, rental income $9,000. Global cash flow = 42,000 + 9,000 − 36,000 = 15,000; ÷ 15,260 = 0.98. The store is fine; the household is the weak spot. Lenders see this, so you should too.']},
      {t:'Why lenders add depreciation back', p:['Depreciation lowers your taxes but no cash leaves the store. Interest is added back because the payment you divide by already includes it. Owner draws are not added back for a one-owner store: they\'re what you live on.']}],
    ev:[['SBA 7(a) small loans need debt service coverage of at least 1.10, historic or projected within a year (from March 1, 2026).','SBA Procedural Notice 5000-876777','https://www.naggl.org/wp-content/uploads/2026/05/5000-876777.pdf','some'],
      ['Buying a business needs 1.25 and expansion 1.15 under SBA\'s rulebook from Oct 1, 2026.','StatementsReady summary of SOP 50 10 8.1','https://statementsready.com/blog/sba-sop-50-10-8-1-changes','some']],
    links:[['Get loan-ready','#/loanready'],['Tax year','#/books']],
    sources:['https://www.naggl.org/wp-content/uploads/2026/05/5000-876777.pdf','https://statementsready.com/blog/sba-sop-50-10-8-1-changes'],
    unsure:['Lenders calculate cash flow slightly differently (some subtract a fixed owner salary, some use two-year averages). Ask yours how they figure it.']},

  fundingpaths: {ch:'capital', ic:'🧭', t:'Loan, cash, investor or advance: the true cost', min:5, who:'owner',
    now:'"13% fee" and "9.25% rate" sound close. Paid back in 7 months, the first is nearly 38% a year. Line them up the same way before you pick.',
    tip:'Turn every offer into one yearly rate (APR) and one total-dollar cost. Then ask: what will this money earn, and how fast?',
    short:['Bank, credit union and SBA loans charge interest by the year on what you still owe. Revenue-based loans like Shopify Capital charge one fixed fee and take a share of every sale until it\'s paid, so the faster you repay, the higher the true yearly rate. Merchant cash advances work the same way with daily debits and higher fees. Your own cash costs no interest, but it is the cushion that carries you through a slow month. An investor costs no payment, and a share of every good year forever.',
      'The compare table on Get loan-ready works each one out for the amount you\'re thinking about, ranks them for your store, and shows what each needs and how fast it comes. Interest is a write-off; the money you repay (principal) is not.'],
    steps:[{t:'Set the amount and what it\'s for on Get loan-ready.', href:'#/loanready'},
      'Read the compare table: yearly rate, total cost, payment, speed and fit.',
      'For Shopify Capital, type the fee and share of sales from your real offer.',
      'Cross off anything whose payment pushes DSCR under 1.25.',
      'Call the cheapest one that fits first. Keep the fast one as the backup, not the plan.',
      'Ask your county\'s economic development office about a revolving loan fund: small gap loans next to a bank loan.'],
    numbers:[['SBA microloan','Up to $50,000; average about $13,000; up to 7 years; generally 8% to 13%'],['WWBIC (Wisconsin)','$1,000 to $100,000; generally 10% to 12.5% fixed; up to 72 months'],['SBA 7(a) fixed-rate cap, $50,000 to $250,000','Prime + 6% (prime was 7.25% on Dec 11, 2026)'],['Shopify Capital example','$100,000, 13% fee: $13,000 however fast you repay'],['Kiva U.S.','$1,000 to $15,000 at 0%, after people you know lend first']],
    roles:{owner:'Borrow for things that earn money back (stock that sells, equipment, a building), not to cover a loss you haven\'t fixed. When in doubt, call the free SBDC before you sign.'},
    deep:[{t:'Two respected camps', p:['One camp (Dave Ramsey, Mike Michalowicz\'s Profit First) says never borrow: grow from saved profit and plan the slow season ahead. The other (research by Robb and Robinson, Cole and Sokolyk) finds young firms that borrow in the business\'s name survive and grow more, though better firms also get loans more easily, so that\'s a link, not proof. Both agree on the line that matters: borrow only for something that clearly pays itself back, in the store\'s name, at a rate you can see. If that isn\'t clear, the no-debt camp is right.']},
      {t:'Why a fixed fee gets expensive when sales are good', p:['A 13% fee repaid over 18 months is roughly 16% a year. The same fee repaid in 6 months is about 43% a year, because you had the money for less time. Good sales speed up the share-of-sales payback, which raises the true rate. That\'s fine when the money earns more than that; it isn\'t, for slow-selling stock.']},
      {t:'Your own cash isn\'t free', p:['The typical small business holds about 27 days of cash; retail about 19. Spending the cushion on growth means the next slow month gets paid on a card. The compare table shows your cushion after each choice.']},
      {t:'Investors: the cost you can\'t see', p:['Selling 20% of the store for $25,000 costs nothing in a bad year and 20% of the profit in every good one, for as long as the store lasts, plus a voice in decisions. If you expect the store to do well, a loan is usually cheaper.']}],
    ev:[['Shopify Capital\'s fixed fee stays the same however fast you repay; at least 60% is due by month 12.','Shopify Help Center, 2026','https://help.shopify.com/en/manual/finance/shopify-capital/united-states','some'],
      ['SBA microloans: up to $50,000, average about $13,000, up to 7 years, generally 8% to 13%.','SBA, 2026','https://www.sba.gov/funding-programs/loans/microloans','some'],
      ['60% of online-lender borrowers said costs were higher than expected (2025 survey of 6,525 firms).','Federal Reserve Banks, 2026 Report on Employer Firms','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf','some']],
    links:[['Get loan-ready','#/loanready'],['Loans and capital','#/loans'],['Free help','#/lesson/help']],
    sources:['https://help.shopify.com/en/manual/finance/shopify-capital/united-states','https://www.sba.gov/funding-programs/loans/microloans','https://www.wwbic.com/wp-content/uploads/2026/04/2026-WWBIC-Lending-Info.pdf','https://www.sba.gov/partners/lenders/7a-loan-program/terms-conditions-eligibility'],
    unsure:['Rates change with the prime rate; the table\'s defaults are starting points. Your real offer\'s numbers win.']},

  buscredit: {ch:'capital', ic:'📈', t:'Building business credit', min:3, who:'owner',
    now:'A store can have its own credit record, separate from yours. It takes a year or two of small, boring habits to build.',
    tip:'Pay every vendor on or before the due date, in the business\'s name, from the business account. That\'s most of it.',
    short:['Business credit bureaus (Dun & Bradstreet, Experian, Equifax) build a score from how the store pays its vendors. D&B\'s PAYDEX, for one, is 80 when bills are paid within terms and 100 when they\'re paid early. Vendor terms like Faire\'s 60 days grow the same way: on-time payment raises the limit; a late invoice stops terms.',
      'For a small store, the owner\'s personal credit still matters more, because most small loans come with a personal guarantee. So do both: keep personal credit clean, and give the business its own record.'],
    steps:['Keep the business name, address and EIN the same everywhere (bank, Shopify, vendors, the state).',
      'Open accounts in the business\'s name; pay from the business account only.',
      {t:'Put every bill\'s due date in Bills and accounts so nothing is late.', href:'#/bills'},
      'Ask two or three vendors that report payments for terms, and pay a few days early.',
      'Check the store\'s file with D&B once a year (looking is free) and fix mistakes.'],
    numbers:[['PAYDEX 80','Bills paid within terms'],['PAYDEX 100','Bills paid ahead of terms'],['How far back it looks','Payment reports from the last 24 months']],
    roles:{owner:'Never let a vendor invoice slide to fund something else; that\'s the record lenders and vendors both read.'},
    deep:[{t:'Separate money, separate record', p:['Mixing personal and business money hurts twice: the store has no record of its own, and it can weaken the LLC\'s protection. One business account, one business card, everything in the store\'s name.']}],
    ev:[['PAYDEX 80 means bills were paid within terms; 100, ahead of terms; it uses the last 24 months of reports.','Dun & Bradstreet fact sheet','https://www.dnb.com/content/dam/web/data-and-ai/cross/content/paydex-score-factsheet/DnB_Paydex_Score_Factsheet.pdf','some'],
      ['Faire reviews a retailer\'s terms limit from payment history and sales; overdue invoices stop terms orders.','Faire Help Center','https://www.faire.com/support/articles/360016658851','some']],
    links:[['Bills and accounts','#/bills'],['Get loan-ready','#/loanready'],['Business papers','#/papers']],
    sources:['https://www.dnb.com/content/dam/web/data-and-ai/cross/content/paydex-score-factsheet/DnB_Paydex_Score_Factsheet.pdf','https://www.faire.com/support/articles/360016658851'],
    unsure:['Not every vendor reports to the bureaus; ask before you count on one. Paid "credit building" services are rarely needed.']},

  persguar: {ch:'capital', ic:'✍️', t:'Personal guarantees: what you\'re really signing', min:4, who:'owner',
    now:'Your LLC protects your house from the store\'s debts. A personal guarantee is you agreeing, on paper, to step outside that protection for this one loan.',
    tip:'Before you sign, ask three things: is it limited or unlimited, does it cover just this loan or "all debts", and does my spouse have to sign?',
    short:['Most small business loans come with a personal guarantee: if the store can\'t pay, you will, from your own savings and property. SBA requires one from every owner of 20% or more. Credit unions may waive it since a 2016 federal rule change; ask yours whether they do. In a 2025 Fed survey, 59% of firms with debt had signed one.',
      'You can often shape it. A limited guarantee caps what you owe; an unlimited one doesn\'t. Some cover only this loan; some reach "all present and future debts". And under federal rules a lender usually can\'t require your spouse\'s signature if you qualify on your own. There are exceptions. In community property states (Arizona, California, Idaho, Louisiana, Nevada, New Mexico, Texas, Washington and Wisconsin), and in any state when you pledge something you own together, the lender may need your spouse to sign some papers. Ask which papers and why.'],
    steps:['Ask for the guarantee document with the loan papers, not at the closing table.',
      'Find the words "unlimited", "continuing" or "all obligations". Ask whether it can be limited to this loan and a dollar amount.',
      'Ask whether your spouse must sign, and why. If you qualify alone, the rule says they can\'t require it.',
      'List what you could lose on the personal statement (home, savings). Decide if the loan is worth that.',
      'Ask for a guarantee that steps down as the loan is paid or cash flow improves, or offer more collateral for a smaller guarantee.',
      'Have a lawyer read it if the loan is over $25,000 or your house is in it. The SBDC is free for the money question.'],
    numbers:[['Firms with debt that signed a guarantee (Fed survey, 2025)','59%'],['SBA loans','Every 20% owner guarantees'],['Credit union business loans','The credit union\'s call since 2016'],['Spouse\'s signature','Usually can\'t be required if you qualify alone (Reg B), except on papers for things you own together'],['SBA loan, both spouses own part','Shares are added together: at 20% or more combined, both guarantee']],
    roles:{owner:'A guarantee is a promise from your household. Talk it over at home before the meeting, not after.'},
    deep:[{t:'Why lenders ask for it', p:['A small store\'s assets would sell for a fraction of their cost. The guarantee is what makes a $25,000 loan possible at a bank rate. It also tells the lender you\'re all in, which is the "character" C.']},
      {t:'Limited vs unlimited', table:[['Kind','You owe','Ask for it when'],['Unlimited','Everything left on the loan, plus costs','Not a choice on SBA loans if you own 20% or more: SBA requires an unlimited one'],['Limited','Up to a set dollar amount or share','Several owners share a loan, or collateral covers most of it'],['"All debts" (continuing)','This loan and any later ones','Avoid if you can: ask to strike it']]}],
    ev:[['SBA requires each owner of 20% or more to guarantee the loan.','SBA SOP 50 10 8.1','https://legacy.sba.gov/document/sop-50-10-lender-development-company-loan-programs','some'],
      ['A lender may not require the spouse\'s signature if the applicant qualifies alone.','Regulation B, 12 CFR 1002.7(d)','https://www.consumerfinance.gov/rules-policy/regulations/1002/7/','some'],
      ['NCUA removed the federal personal-guarantee requirement for credit union business loans in 2016.','Federal Register, Mar 14, 2016','https://www.govinfo.gov/content/pkg/FR-2016-03-14/html/2016-03955.htm','some']],
    links:[['Get loan-ready','#/loanready'],['Contracts','#/lesson/contracts'],['Free help','#/lesson/help']],
    sources:['https://legacy.sba.gov/document/sop-50-10-lender-development-company-loan-programs','https://www.consumerfinance.gov/rules-policy/regulations/1002/7/','https://www.govinfo.gov/content/pkg/FR-2016-03-14/html/2016-03955.htm'],
    unsure:['This is general information, not legal advice. How a guarantee works with Wisconsin marital property is a question for a Wisconsin lawyer.']},

  mca: {ch:'capital', ic:'⚠️', t:'Merchant cash advances: the traps', min:3, who:'owner',
    now:'The call comes on a bad week: "approved for $40,000 today, no credit check". Know the math before the phone rings.',
    tip:'Ask for the estimated yearly rate (APR) in writing. If they won\'t give it, or the contract has a "confession of judgment", hang up.',
    short:['A merchant cash advance buys a slice of your future sales: you get $20,000 today and owe, say, $27,000, taken out daily or weekly from your bank account. Because it\'s technically not a loan, it can skip loan rules, and the true yearly rate often runs in the dozens of percent.',
      'The worst ones advertise "no fees" and "no personal guarantee", then take hidden fees, slip both into the contract along with a confession of judgment (you agree in advance they can win in court), and come after your house. The FTC banned one such company in 2022. The common trap isn\'t one advance: it\'s a second one to cover the first.'],
    steps:['Get the offer in writing: amount you receive, total you repay, how often they take money.',
      {t:'Type them into Get loan-ready\'s compare table (Cash advance row) and read the yearly rate.', href:'#/loanready'},
      'Search the contract for "confession of judgment", "personal guarantee" and "reconciliation".',
      'Never take a second advance to pay the first. Call the SBDC first (free); a credit union or bank term loan may refinance it cheaper. An SBA loan can\'t pay off an advance that is still running, and microloans and WWBIC loans can\'t pay off debts.',
      {t:'Shopify Capital is a loan with a fixed fee, not this; its own lesson weighs it.', href:'#/lesson/shopcapital'}],
    numbers:[['Owners who applied for a cash advance (2025)','8%'],['Example: $20,000 for $27,000 over 8 months','About 90% a year'],['Average for 104 owners who came to refinance (2016)','94% a year; payments took 178% of take-home cash'],['Terms of 2 to 3 months','Yearly rates in the hundreds (New York case: up to 820%)'],['New York and California','Most cash advance offers must show an APR or estimated APR. Some other states require cost disclosures too: check yours']],
    roles:{owner:'Make it a store rule: no financing decided on the phone, ever. Offers come in writing and wait a day.'},
    deep:[{t:'Why daily payments hurt more than they look', p:['A daily debit comes out on slow Tuesdays too, before rent and payroll. Even when the contract allows a "reconciliation" to lower payments in a slow stretch, you have to ask and prove it, in the middle of the slow stretch.']},
      {t:'Getting out of one', p:['Stop taking new ones. Total what you owe. Ask your credit union or bank about a term loan to pay it off (WWBIC loans can\'t pay off debts). SBA 7(a) can refinance some business debt, but not a cash advance that is still running: SBA allows it only after the advance has been turned into a term loan and paid on for 24 months, with no new advances. Then build the cushion so the next slow month doesn\'t need one.']}],
    ev:[['The FTC says an advance company hid fees and required personal guarantees and confessions of judgment, then seized owners\' assets; it was banned and ordered to pay over $2.7 million.','FTC, RCG Advances, 2022','https://www.ftc.gov/node/79133','some'],
      ['New York requires nonbank providers, including sales-based financing, to disclose an estimated APR on offers up to $2.5 million.','Holland & Knight on New York\'s disclosure law','https://www.hklaw.com/en/insights/publications/2023/03/new-yorks-small-business-commercial-financing-disclosure-law','some']],
    links:[['Get loan-ready','#/loanready'],['Loans and capital','#/loans']],
    sources:['https://www.ftc.gov/node/79133','https://www.hklaw.com/en/insights/publications/2023/03/new-yorks-small-business-commercial-financing-disclosure-law','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf'],
    unsure:['Wisconsin has no APR disclosure law for advances like New York\'s; you have to do the math yourself (the screen does it).']},

  loanmeeting: {ch:'capital', ic:'📁', t:'What to bring to a loan meeting', min:4, who:'owner',
    now:'Officers say the same thing: the owners who get a yes walk in with a folder, not a story. This screen makes the folder.',
    tip:'Bring the package, a one-paragraph ask, and the answer to "how does this get paid back?" in one sentence.',
    short:['A loan officer has to write up your loan for someone else to approve. Everything you hand them that they don\'t have to chase makes that write-up easier and faster: two or three years of tax returns, this year\'s profit and loss and balance sheet, a list of every debt, a personal financial statement, what the money is for, and for newer stores, a short business plan.',
      'Get loan-ready builds most of it from your books: print it, add the tax returns, and you have the package. Ask for a meeting with the business lender, not the teller line, and bring questions of your own: their DSCR target, collateral and guarantee, fees, and how long a yes takes.'],
    steps:[{t:'Fill the checklist for the loan type you want; tick what you have.', href:'#/loanready'},
      'Fill the business plan builder. The ask and the use of money matter most.',
      'Fill your personal financial statement (stays on this device).',
      {t:'Print the lender package and add your tax returns.', href:'#/loanpack'},
      'In the meeting: the ask, the payback sentence, then let them ask. Write down every document they still want.',
      'Ask: your DSCR target? collateral and guarantee? fees? how long to a yes?'],
    numbers:[['SBA personal financial statements','Dated within 90 days'],['SBA small loans','Last 2 months of business bank statements'],['Credit union business loans under $50,000 total','Not a "commercial loan" under federal rules (12 CFR 723.2); the credit union\'s own policy still applies']],
    roles:{owner:'Practice the payback sentence out loud. "The new shelf earns about $1,400 a month in gross profit; the payment is $522" beats ten pages.'},
    deep:[{t:'Questions to ask them', list:['What debt service coverage do you look for, and how do you count owner pay?','What collateral would you take, and at what value?','Is the guarantee limited or unlimited? Does my spouse need to sign?','What fees are there at closing and each year?','How long from a full package to an answer?','Would an SBA guarantee or a line of credit fit better?']},
      {t:'Does a business plan really matter?', p:['A large review of studies found planning helps small firms, more for established ones, and most when the plan gets updated as you learn. For a lender, the plan shows you\'ve thought about risk. Keep it short: the builder has nine fields.']}],
    ev:[['A meta-analysis found business planning helps small-firm performance, more for established firms, best when combined with learning.','Brinckmann, Grichnik & Kapsa, 2010','https://ideas.repec.org/a/eee/jbvent/v25y2010i1p24-40.html','strong'],
      ['SBA personal financial statements must be dated within 90 days under SOP 50 10 8.1.','StatementsReady summary','https://statementsready.com/blog/sba-sop-50-10-8-1-changes','some']],
    links:[['Get loan-ready','#/loanready'],['Lender package','#/loanpack'],['Business papers','#/papers'],['Free help','#/lesson/help']],
    sources:['https://ideas.repec.org/a/eee/jbvent/v25y2010i1p24-40.html','https://statementsready.com/blog/sba-sop-50-10-8-1-changes','https://www.naggl.org/wp-content/uploads/2026/05/5000-876777.pdf'],
    unsure:['Every lender\'s document list differs a little; theirs wins. The package is the owner\'s own numbers, not audited statements.']},

  shopcapital: {ch:'capital', ic:'🛍️', t:'Is Shopify Capital a good deal? Fair, costly, or predatory', min:5, who:'owner',
    now:'The offer shows up in Shopify admin on a good week: money in a day, paid from sales, one fee. Shopify doesn\'t tell you whether it\'s a good idea for you. Here is how to judge it.',
    tip:'It doesn\'t have the usual marks of a predatory loan: one price shown up front, no hidden fees, payments that shrink in a slow week. It doesn\'t show a yearly rate, though. But it can be expensive, it puts a lien on the store, and it\'s best not to rely on taking one after another.',
    short:['In the U.S., Shopify Capital is a loan made by WebBank. You get a lump sum and repay it as a share of each day\'s sales, plus either one fixed fee (say 13%) or a monthly fee. You must have paid 30% by month 6, 60% by month 12, and all of it by month 18. It\'s a secured loan: Shopify can file a lien on the business\'s assets, and paying early doesn\'t lower a fixed fee.',
      'Is it predatory? Groups that set fair-lending standards for small business (the Small Business Borrowers\' Bill of Rights) ask for clear pricing, no hidden fees and fair collection. Shopify\'s terms show the price as one number and adjust to your sales, and it has no confession of judgment, so it meets most of those tests, unlike many cash advances. It doesn\'t show a yearly rate (APR), which the standards ask for; Get loan-ready works it out for you. The catch is cost: a 13% fee paid back in 7 months is about 38% a year, two to four times a credit union loan. And the Fed\'s survey finds online-lender borrowers the least satisfied, with 60% saying costs were higher than they expected.'],
    steps:[{t:'Type the offer\'s fee and share of sales into Get loan-ready, and read the yearly rate.', href:'#/loanready'},
      'Ask: will this money earn more than that rate, within the payback time? Fast-selling stock for a sure season: maybe. A slow month or a loss: no.',
      'Price the same amount at your credit union or a nonprofit lender first (a CDFI; in Wisconsin, WWBIC). If they say yes, the lien and the fee you skip are yours to keep.',
      'If you take it, plan to take it once. Shopify allows a second loan before the first is paid; relying on repeat loans is the treadmill experts warn about.',
      'Planning a bank loan soon? Tell the lender about the Shopify lien up front; they may want it paid off first.'],
    numbers:[['13% fee repaid in 7 months','About 38% a year'],['13% fee repaid in 18 months','About 16% a year'],['Online-lender borrowers who said costs were higher than expected (2025)','60% (banks: about a third)'],['Shopify\'s own study, 6 months after a first loan','Sales about 36% higher than similar shops (likely range 13% to 65%; its own data, not independent)']],
    roles:{owner:'Treat an offer as a price quote, not a gift. Compare it like any other loan, and decide on a slow day, not the day it appears.'},
    deep:[{t:'What the experts say', list:['Federal Reserve survey: online-lender borrowers are among the least satisfied and the most often surprised by cost. Cleveland Fed researchers (Barkley and Schweitzer) found they look much like firms banks turned down.','Karen Mills, former SBA head: small-business online loans lack the clear disclosure consumers get; insist on one yearly rate.','Ami Kassar, loan broker: short payback leads to renewals, and two or three renewals is a treadmill. Use the cheaper options first.','Shopify\'s own study found higher sales six months later; it is the company\'s data on its own product, so read it as a hopeful sign, not proof.','The no-debt camp (Ramsey, Profit First) would say: if the stock is worth buying, save for it.']},
      {t:'How it differs from a cash advance', table:[['','Shopify Capital','Typical cash advance'],['Legal form','A loan from a bank (WebBank)','A "purchase of future sales"'],['Price','One fee shown up front','Factor rate, often plus fees'],['Payments','A share of each sale; less in a slow week','Fixed daily or weekly debits'],['Confession of judgment','None listed','Often in the contract'],['Yearly cost, typical','About 15% to 40%','Often 60% to 150%+']]},
      {t:'For a store like yours', p:['Good fit: a holiday buy of titles you know sell, paid back by January, when the bank can\'t move in time. Poor fit: covering a slow month, slow-turning stock, or paying off another loan. If an advance is already open, the estimate on Get loan-ready counts it as debt a lender will weigh.']}],
    ev:[['Shopify Capital in the U.S. is a secured loan from WebBank, with 30% due by month 6, 60% by month 12, all by 18; early payoff doesn\'t lower a fixed fee.','Shopify Help Center','https://help.shopify.com/en/manual/finance/shopify-capital/united-states','strong'],
      ['60% of online-lender borrowers said costs were higher than expected; satisfaction was lowest for online lenders.','Federal Reserve Small Business Credit Survey, 2026 report','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf','some'],
      ['Online borrowers look much like firms banks turned down, and outcomes are hard to tell apart from no financing.','Schweitzer and Barkley, Cleveland Fed, 2017','https://www.clevelandfed.org/publications/working-paper/wp-1701-is-fintech-good-for-small-business-borrowers','some']],
    links:[['Get loan-ready','#/loanready'],['Loans and capital','#/loans'],['Cash advance traps','#/lesson/mca']],
    sources:['https://help.shopify.com/en/manual/finance/shopify-capital/united-states','https://www.borrowersbillofrights.org/setting-the-standards','https://www.inc.com/ami-kassar/cash-advance-loans-bad-for-you.html','https://shopify.engineering/propensity-score-matching-shopify-capital'],
    unsure:['Shopify sets each offer\'s share of sales from its own risk model and doesn\'t publish the range; use your real offer. The page doesn\'t say whether a personal guarantee is part of the agreement: read yours.']},

  paycash: {ch:'capital', ic:'💵', t:'Why paying cash is often the better way to fund the store', min:4, who:'owner',
    now:'Paying cash for stock feels slow. It is also the one way to fund the store with no rate, no lien, no guarantee and no payment due in a slow month.',
    tip:'Pay cash when the buy can wait or pays back slowly, as long as your cushion stays above a month of costs. Borrow only for something that clearly earns more than the rate, quickly, when paying cash would empty the cushion.',
    short:['Cash costs no interest and asks nothing of you: no lien on the store, no signature on your house, no daily debit on a slow Tuesday. Respected advisers like Dave Ramsey ("grow at the speed of cash") and Mike Michalowicz (Profit First) build whole systems on it: set profit aside first, save for the next big buy, and plan the slow season so you never need a line of credit.',
      'Cash does have a cost: every dollar spent is a dollar of cushion gone. The typical small business holds about 27 days of costs in the bank (retail about 19), and a thin cushion is what turns a bad month into a crisis. And research finds young firms that borrow in the business\'s name often grow more, though better firms also get loans more easily. So the rule isn\'t "never borrow". It\'s: cash first, unless the cushion would fall too low or the buy clearly pays for itself faster than any loan costs.'],
    steps:[{t:'Open Get loan-ready and set the amount; read the "Your own cash" row and your cushion after it.', href:'#/loanready'},
      'Pick your floor: the cushion you never go under (a month of costs is a common start).',
      'If paying cash keeps you above the floor and the buy can wait a few weeks, pay cash.',
      'If it would push you under the floor, compare the cheapest loan against waiting and saving.',
      'Set aside a little from every sale for the next big buy, so next time cash is ready.'],
    numbers:[['Typical small business cash cushion','About 27 days of costs (retail about 19)'],['Cost of $10,000 paid in cash','$0 in interest; $10,000 less cushion'],['Same $10,000 from Shopify Capital at a 13% fee, paid back in 7 months','$1,300, about 38% a year'],['Same $10,000, credit union loan at 9.25%','About $2,530 spread over 5 years (9.25% a year); about $310 if paid off in 7 months']],
    roles:{owner:'Cash is your quietest employee. Keep a floor you never spend, a fund for the next buy, and borrow only when the math is clear on paper.'},
    deep:[{t:'Where the experts land', table:[['Who','Says','Fits a store like yours when'],['Dave Ramsey','Run debt-free; save for growth; plan slow seasons','You can wait and save for the buy'],['Mike Michalowicz (Profit First)','Take profit first; no new debt, even "strategic" debt','You want a habit that builds cash every week'],['Robb and Robinson; Cole and Sokolyk (research)','Firms that borrow in the business\'s name tend to survive and grow more (a link, not proof)','A clear payback and a cushion to protect'],['Fed survey team','Fast online money brings the most cost surprises','You\'re choosing between cash and a quick advance']]},
      {t:'Why paying cash worked', p:['Paying cash kept the store free of a rate, a lien and a daily debit, and kept every future month\'s sales yours. The trade-off is speed and cushion. Watch the cushion: if it ever drops below your floor, cash stops being the cheap choice, because the next surprise would force you into the most expensive money.']}],
    ev:[['The typical small business held about 27 days of cash buffer; retail about 19.','JPMorgan Chase Institute, 2016','https://www.jpmorganchase.com/institute/all-topics/business-growth-and-entrepreneurship/report-cash-flows-balances-and-buffer-days','some'],
      ['Firms that borrow in the business\'s name survive more; personal debt used for the business didn\'t help (better firms may simply choose business debt).','Cole and Sokolyk, 2018','https://ideas.repec.org/a/eee/corfin/v50y2018icp609-625.html','some'],
      ['A respected no-debt camp says grow from saved profit and plan slow seasons instead of a line of credit.','Ramsey Solutions','https://www.ramseysolutions.com/business/how-to-run-a-business-debt-free','thin']],
    links:[['Get loan-ready','#/loanready'],['Cash forecast','#/cashflow'],['The true cost of money','#/lesson/fundingpaths']],
    sources:['https://www.ramseysolutions.com/business/how-to-run-a-business-debt-free','https://www.jpmorganchase.com/institute/all-topics/business-growth-and-entrepreneurship/report-cash-flows-balances-and-buffer-days','https://nber.org/system/files/working_papers/w16272/w16272.pdf','https://ideas.repec.org/a/eee/corfin/v50y2018icp609-625.html'],
    unsure:['No study settles cash versus borrowing for every store; the research shows links, not causes. Your cushion and the buy\'s payback decide it.']}
  };
  const VOICE = {
    fivecs:['margot','Capacity first, character second, collateral last. If you only fix one, fix the first.'],
    dscr:['margot','One-point-two-five. Say it until it sounds like a phone number you know by heart.'],
    fundingpaths:['augustus','I once paid for a delivery truck three times over. The salesman called it a small fee. It was small every month.'],
    buscredit:['augustus','My first supplier gave me thirty days because I paid in twenty-eight. Forty years later his grandson still does.'],
    persguar:['roscoe','The LLC is a fence, kid. The guarantee is a gate in it with your name on the latch. Know which way it swings.'],
    mca:['roscoe','Anybody offering money on the phone, on a Tuesday, with no questions? That\'s not a lender. That\'s a fisherman.'],
    shopcapital:['roscoe','It\'s legal, it\'s honest about the price, and it\'s still not cheap. Those are three different things, June.'],
    paycash:['augustus','I bought my second store with cash I\'d kept in a coffee can for six years. Nobody ever called me about the can.'],
    loanmeeting:['margot','Walk in with the folder. The officer\'s job is to write your loan up; make that the easiest file on their desk.']
  };
  const ST = {strong:'Strong evidence', some:'Some evidence', thin:'Thin evidence'};
  // The path a first-time borrower walks: should I borrow at all, can the store carry it, how lenders judge, what it costs, then the side topics and the meeting.
  const ORDER = ['paycash','dscr','fivecs','fundingpaths','shopcapital','mca','persguar','loanmeeting','buscredit'];
  Object.entries(L).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])).forEach(([k, l]) => {
    l.id = k; l.checked = CHECKED;
    // "In one line" carries the lesson's point (its tip), not just the first fact
    if (!l.gem && l.tip){ const g = l.tip.match(/^.*?[.!?](\s|$)/); l.gem = (g ? g[0] : l.tip).trim(); }
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    if (l.ev && l.ev.length) l.deep.push({t:'The research behind it', list:l.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + ST[st].toLowerCase() + ')')});
    B.lessons[k] = l;
  });

  // simple steps + executive summary (learnkit.js; learn-data.js merges SSBackroomLearn)
  window.SSBackroomLearn = Object.assign(window.SSBackroomLearn || {}, {
    'lesson:fivecs':{exec:['Lenders weigh character, capacity, capital, collateral, conditions.','Capacity (cash flow over payments) counts most.','The screen scores all five from your books.','Fix the top item under "What would raise it" first.'],
      simple:[{t:'Open Get loan-ready.'},{t:'Read How likely is a yes.'},{t:'Read the first line under What would raise it.'},{t:'Type your credit score and years in business.'},{t:'Write what the money is for.'}]},
    'lesson:dscr':{exec:['DSCR = yearly cash flow ÷ yearly loan payments.','1.10 is SBA\'s small-loan floor; aim for 1.25.','Longer terms lower the payment; borrowing less does too.','One-owner stores: check global DSCR with household costs.'],
      simple:[{t:'Open Get loan-ready.'},{t:'Find DSCR at the top.'},{t:'Move the amount slider.'},{t:'Move the years slider.'},{t:'Keep DSCR at 1.25 or more.'}]},
    'lesson:fundingpaths':{exec:['Turn every offer into a yearly rate and a total cost.','Fixed fees cost more the faster you repay.','Your own cash costs your cushion; investors cost a share forever.','Pick the cheapest one that keeps DSCR at 1.25.'],
      simple:[{t:'Set the amount.'},{t:'Read the compare table.'},{t:'Type your real Shopify offer.'},{t:'Cross off any with DSCR under 1.25.'},{t:'Call the cheapest one that fits.'}]},
    'lesson:buscredit':{exec:['Pay vendors on time, in the store\'s name, from the store\'s account.','Same name, address and EIN everywhere.','PAYDEX 80 = on time; 100 = early.','Personal credit still matters most for small loans.'],
      simple:[{t:'Pay each bill by its due date.'},{t:'Pay from the business account.'},{t:'Use the store\'s name on every account.'},{t:'Check the store\'s credit file once a year.'}]},
    'lesson:persguar':{exec:['A guarantee puts your own property behind the loan.','SBA: every 20% owner guarantees.','Ask: limited? this loan only? spouse required?','Big loan or your house in it: a lawyer reads it first.'],
      simple:[{t:'Ask for the guarantee paper early.'},{t:'Look for the word unlimited.'},{t:'Ask if your spouse must sign.'},{t:'List what you could lose.'},{t:'Ask a lawyer if it is big.'}]},
    'lesson:mca':{exec:['A cash advance buys your future sales at a high price.','Get the yearly rate in writing; the screen works it out.','No confession of judgment, no second advance.','Call WWBIC, a CDFI or the SBDC first.'],
      simple:[{t:'Get the offer in writing.'},{t:'Type it into the compare table.'},{t:'Read the yearly rate.'},{t:'Do not sign on the phone.'},{t:'Ask the owner or the SBDC first.'}]},
    'lesson:shopcapital':{exec:['A secured bank loan (WebBank), repaid from sales, one fee.','Meets most fair-lending tests but shows no yearly rate; can be costly (in our examples, about 16% to 38% a year).','Compare with the credit union and WWBIC first.','Best once, for fast-selling stock; avoid relying on repeat loans.'],
      simple:[{t:'Type the offer into Get loan-ready.'},{t:'Read the yearly rate.'},{t:'Ask the credit union the same amount.'},{t:'Only for stock that sells fast.'},{t:'Avoid taking one after another.'}]},
    'lesson:paycash':{exec:['Cash: no rate, no lien, no guarantee, no daily debit.','Its cost is your cushion.','Pay cash if you stay above your floor and the buy can wait.','Borrow only when the payback clearly beats the rate.'],
      simple:[{t:'Set the amount on Get loan-ready.'},{t:'Read your cushion after paying cash.'},{t:'Stay above your floor.'},{t:'Save a little from each sale for the next buy.'}]},
    'lesson:loanmeeting':{exec:['Bring a folder: returns, P&L, balance sheet, debts, personal statement, plan.','Lead with the ask and one payback sentence.','Ask their DSCR target, collateral, guarantee, fees, timing.','The screen prints the package.'],
      simple:[{t:'Tick the checklist.'},{t:'Fill the plan.'},{t:'Fill your personal statement.'},{t:'Print the package.'},{t:'Add your tax returns.'},{t:'Bring it to the meeting.'}]}
  });

  // Cold opens: Margot's high-rise office (set 'margot'), Augustus's den (set 'den'), Roscoe's strip-mall office (set 'roscoe').
  // Each picture shows the lesson's one step (PURPOSE RULE). Scripted and prompted; drawn in ChatGPT and QA-checked
  // before the id moves from PENDING to ART in sitcom-data.js.
  const SC = window.SSSitcomData;
  if (SC) Object.assign(SC.SCENES, {
    'lesson:fivecs':{ep:'The Interview', trope:'The job interview, but for money', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-fivecs-1',
        feel:{margot:'warm but exacting: seated behind her desk, holding up one hand with five fingers spread, counting', walt:'nervous: perched on the guest chair, clutching a crumpled shoebox of receipts on his lap'},
        say:[['walt','I brought everything!', 30], ['margot','You brought a shoebox, Walt. I need five things. Cash flow first.', 70]],
        numbers:{head:'Why owners were turned down (2025 survey, firms not fully approved).', unit:'%',
          rows:[['bad','Lender requirements too strict for them',46],['bad','Too much debt already',37]],
          note:'Federal Reserve Banks, 2026 Report on Employer Firms. Both are things you can see coming on this screen.',
          src:[['Fed: 2026 Report on Employer Firms','https://www.fedsmallbusiness.org/-/media/project/clevelandfedtenant/fsbsite/reports/2026/2026-report-on-employer-firms/2026-report-on-employer-firms.pdf']]},
        learn:'Lenders weigh five things. Cash flow comes first; see yours before they do.', step:1}]},
    'lesson:dscr':{ep:'One Point Two Five', trope:'The magic number', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-dscr-1',
        feel:{margot:'teacherly: behind her desk, holding up a single sheet of paper in one hand and tapping it with a pen in the other', june:'quick: holding her tablet up toward Margot, showing a big green 1.31'},
        say:[['margot','Cash flow over payments. Under one, no loan. Aim for one-twenty-five.', 30], ['june','We\'re at one-thirty-one. Even with the new shelves.', 72]],
        numbers:{head:'$42,000 of yearly cash flow against the payments.', unit:'x',
          rows:[['good','Payments $15,260 a year: covered',2.75],['bad','Add the owner\'s household: global coverage',0.98]],
          note:'Worked example from the lesson: the store covers it; the household is the weak spot.'},
        learn:'Divide the year\'s cash flow by all the year\'s payments. Aim for 1.25, store and household both.', step:2}]},
    'lesson:fundingpaths':{ep:'The Small Fee', trope:'The too-good deal', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-fundingpaths-1',
        feel:{augustus:'deadpan: in wingback R by the globe, glass in hand, peering over reading glasses at a paper Walt holds out', walt:'pleased with himself: in wingback L, holding out a printed offer letter'},
        say:[['walt','Only a thirteen percent fee! Paid back in seven months.', 30], ['augustus','Thirteen percent in seven months. Annualize that, Walt. Slowly.', 72]],
        numbers:{head:'The same 13% fee, paid back faster or slower: the yearly rate.', unit:'%',
          rows:[['bad','Paid back in 7 months',38],['good','Paid back in 18 months',16]],
          note:'Rounded; a fixed fee repaid in even monthly amounts. Shopify Capital\'s fee stays the same however fast you repay.',
          src:[['Shopify Help Center: Shopify Capital (U.S.)','https://help.shopify.com/en/manual/finance/shopify-capital/united-states']]},
        learn:'Turn every offer into a yearly rate and a total cost before you compare.', step:2}]},
    'lesson:buscredit':{ep:'Twenty-Eight Days', trope:'The long game', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-buscredit-1',
        feel:{augustus:'fond: in wingback R, holding up an old faded ledger page toward Sam', sam:'curious: sitting on the footstool, leaning in, notebook on his knee'},
        say:[['sam','You paid every bill two days early? For forty years?', 30], ['augustus','And they gave me terms when the banks wouldn\'t. Boring wins, Sam.', 72]],
        numbers:{head:'What the PAYDEX business score means.',
          rows:[['good','Bills paid ahead of terms',100],['good','Bills paid within terms',80],['bad','Paid more than 120 days late',19]],
          note:'Dun & Bradstreet PAYDEX, 1 to 100, from vendor reports in the last 24 months.',
          src:[['D&B PAYDEX fact sheet','https://www.dnb.com/content/dam/web/data-and-ai/cross/content/paydex-score-factsheet/DnB_Paydex_Score_Factsheet.pdf']]},
        learn:'Pay vendors on time, in the store\'s name, from the store\'s account. That builds the record.', step:2}]},
    'lesson:persguar':{ep:'Sign Here, and Here', trope:'The fine print', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-persguar-1',
        feel:{roscoe:'serious for once: leaning across his desk, one finger on a single line of a loan document', walt:'pen frozen in mid-air above the signature line'},
        say:[['walt','It\'s just the store\'s loan, right?', 30], ['roscoe','Read this line. "Unlimited, continuing." That\'s your house, Walt.', 72]],
        numbers:{head:'What stands behind a $25,000 store loan.',
          rows:[['good','Limited guarantee: the most you could owe personally',10000],['bad','Unlimited guarantee: the most you could owe personally',25000]],
          note:'Example: a guarantee limited to $10,000 versus the whole loan, plus costs. SBA requires a guarantee from every 20% owner.'},
        learn:'Before you sign: limited or unlimited, this loan or all debts, and does your spouse have to sign?', step:2}]},
    'lesson:mca':{ep:'Approved!', trope:'The too-good phone call', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-mca-1',
        feel:{walt:'tempted: at the store counter holding the phone to his ear, eyebrows up, free hand reaching for a pen', june:'alarmed but calm: holding her tablet up beside him showing a big red 90%'},
        say:[['walt','Forty thousand, today, no credit check?', 30], ['june','At about ninety percent a year. Tell them to put it in writing.', 72]],
        numbers:{head:'$20,000 today, $27,000 back over 8 months in daily debits.', unit:'%',
          rows:[['bad','Cash advance: yearly rate',90],['good','SBA microloan: typical yearly rate',11]],
          note:'Rounded example; microloans generally run 8% to 13% (SBA).',
          src:[['FTC: RCG Advances order','https://www.ftc.gov/node/79133'],['SBA: Microloans','https://www.sba.gov/funding-programs/loans/microloans']]},
        learn:'Get the yearly rate in writing. No confession of judgment, and never a second advance to pay the first.', step:1}]},
    'lesson:shopcapital':{ep:'Pre-Approved', trope:'The fine print', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-shopcapital-1',
        feel:{roscoe:'judicious: behind his desk, holding a magnifying glass over the tablet June holds out', june:'curious: sitting in a client chair, holding her tablet out across the desk with both hands'},
        say:[['june','It\'s from Shopify. One fee, paid from sales. Is it a trap?', 30], ['roscoe','Not a trap. Not cheap either. Annualize it, then call the credit union.', 72]],
        numbers:{head:'The same $10,000: what each costs a year.', unit:'%',
          rows:[['bad','Shopify Capital, 13% fee repaid in 7 months',38],['good','Credit union term loan (starting guess)',9]],
          note:'Rounded. Shopify\'s fee is fixed: the faster sales repay it, the higher the yearly rate.',
          src:[['Shopify Help Center: Shopify Capital (U.S.)','https://help.shopify.com/en/manual/finance/shopify-capital/united-states']]},
        learn:'Shopify Capital is honest about its price and still costly. Compare it like any loan, and take it once at most.', step:2}]},
    'lesson:paycash':{ep:'The Coffee Can', trope:'The old-timer\'s secret', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-paycash-1',
        feel:{augustus:'dry and pleased: in wingback R by the globe, holding up an old dented coffee can in one hand', walt:'surprised: in wingback L, holding a plain offer letter, eyebrows up'},
        say:[['walt','You never borrowed for the second store?', 30], ['augustus','Six years of coffee cans. No lien, no rate, no phone calls.', 72]],
        numbers:{head:'Funding $10,000 of stock: what you pay on top.',
          rows:[['good','Paid in cash',0],['bad','Credit union loan, 5 years',2530],['bad','Shopify Capital, 13% fee',1300]],
          note:'Cash costs no interest; its price is the cushion it uses. Keep a floor you never spend.'},
        learn:'Pay cash when you can stay above your cushion floor; borrow only when the payback clearly beats the rate.', step:3}]},
    'lesson:loanmeeting':{ep:'The Folder', trope:'The big meeting', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-loanmeeting-1',
        feel:{margot:'approving: behind her desk, flipping open a neat green folder with tabbed pages', walt:'proud, standing straighter: hands folded in front, wearing a tie'},
        say:[['margot','Returns, P and L, debts, your statement, the plan. Walt, did someone help you?', 30], ['walt','The app printed it. I just added the tax returns.', 72]],
        numbers:{head:'The ten papers on the checklist: handed over on day one, or chased one at a time.',
          rows:[['good','With the package: papers in the folder on the first visit',10],['bad','Without it: papers brought on the first visit',3]],
          note:'Example. Every paper the officer has to chase is another round trip before your loan can go up for approval.'},
        learn:'Bring the folder and one payback sentence. The officer writes your loan up; make that easy.', step:4}]}
  });
  // Learn this strips (counter.js draws them under the screen title)
  B.learnAt = Object.assign(B.learnAt || {}, {loanready:['paycash','dscr','fivecs','fundingpaths','shopcapital','mca','persguar','loanmeeting','buscredit'], loanpack:['loanmeeting','dscr'], loans:['fundingpaths','shopcapital','paycash','mca','loans']});
  const HELP = {
    loanready:'Top: how likely a lender would say yes, from your own books, and what would raise it. Move the sliders to see the payment, DSCR and true cost. Below: compare every way to fund it, your lender package, checklists and the plan.',
    loanpack:'The lender package, ready to print or save as a PDF: profit and loss, balance sheet, debts, coverage, collateral, plan and (if you tick it) your personal statement.'
  };
  const add = () => { if (A && A.addScreenTips) A.addScreenTips(HELP); };
  if (A && A.afterAll) A.afterAll(add); else add();
})();
