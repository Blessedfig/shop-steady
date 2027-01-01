// Cameras and security (Christian, Dec 9 2026: "Cameras and security need to be a section, with shoplifting trends,
// demographics, facts that reduce or increase that, shrinkage costs, etc"). Fixed data for security.js (#/security) and
// four short lessons in a new "Cameras and security" chapter of How business works.
//
// RULES:
//   - Every number comes from a source read on its own page on CHECKED (records below, graded like evidence-data.js).
//     Where we found nothing, the text says "our estimate" or "our read", never a made-up figure.
//   - Who steals: taught as BEHAVIOR, never looks. The research (Dabney 2004) is why: what people do predicted theft;
//     age, sex and race did not. Survey patterns (Blanco 2008) are shown so nobody carries the usual stereotype around,
//     not so anyone watches a group.
//   - Industry numbers (NRF, LPRC) come from big chains and their loss-prevention staff, and NRF has had to retract a
//     claim (Dec 2023). Shown next to police data (Council on Criminal Justice) and labeled.
//   - Store rule kept from the Safety course: never chase, grab or search anyone. Wisconsin law allows a reasonable
//     detention; the app still says don't, for the person's safety and the store's.
//   - Law facts are Wisconsin + federal, re-checked each January. Not legal advice.
// Builds on: lessons 'theft' and 'shrink' (basics-data.js), evidence round 9 (evidence/09-theft.md), shelf count from
// photos (#/shelf), staff privacy (PR 50), Staying safe (PR 99, if merged: the incident log lives there).
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-09';

  // ---------- Records for SSEvidence (evidence-data.js picks these up; topic 'security', round 26) ----------
  // [id, topic, claim, source label, url, year, design, n, effect, grade, fit, seen, uses]
  const ROWS = [
    ['ccj2025', 'security', 'In 21 big U.S. cities, shoplifting reported to police in 2025 was 10% lower than in 2024 and about 4% lower than in 2019. Police reports almost certainly undercount shoplifting by a lot.', 'Council on Criminal Justice, Crime Trends in U.S. Cities: Year-End 2025', 'https://counciloncj.org/crime-trends-in-u-s-cities-year-end-2025-update/', 2026, 'Police-reported crime, city by city', '21 cities', '2025: -10% vs 2024, -4% vs 2019', 'some', 'partly', 'full report page', 'security:trends lesson:shrinkcost'],
    ['nrf2026', 'security', 'Big retailers\' loss-prevention chiefs reported shoplifting incidents down 12.4% in 2025 from 2024. 63% of them report fewer than half of store thefts to police, mostly because losses are small or police follow-through is weak.', 'National Retail Federation, Impact of Retail Theft and Violence (press release, July 30, 2026)', 'https://nrf.com/media-center/press-releases/retailers-see-fraud-schemes-evolve-as-shoplifting-declines-nrf-study-finds', 2026, 'Industry survey of loss-prevention executives', '66 companies, 143 brands', 'Incidents -12.4% (2025 vs 2024)', 'industry', 'partly', 'press release', 'security:trends'],
    ['nrf2025', 'security', 'The year before, the same survey had shoplifting incidents up 18% (2024 vs 2023) and threats or violence during thefts up 17%.', 'National Retail Federation, Impact of Retail Theft and Violence (press release, Oct 28 2025)', 'https://nrf.com/media-center/press-releases/new-study-finds-retailers-continue-to-contend-with-rising-levels-of-theft-and-violence', 2025, 'Industry survey of loss-prevention executives', '70 companies, 168 brands', 'Incidents +18% (2024 vs 2023)', 'industry', 'partly', 'press release', 'security:trends'],
    ['orcmyth', 'security', 'The claim that organized retail crime caused nearly half of all store losses ($45 billion) was retracted by NRF in Dec 2023: it was really NRF\'s own total-shrink figure, which includes mistakes. NRF\'s survey split was about 36% outside theft, 29% staff theft and 34% errors or unknown; one economist put organized crime nearer 5% of shrink.', 'Retail Dive, "NRF updates crime report after faulty numbers", Dec 2023', 'https://www.retaildive.com/news/nrf-updates-crime-report-faulty-numbers/701396/', 2023, 'Correction of a widely repeated claim', 'n/a', '"Half of losses are organized crime": retracted', 'myth', 'partly', 'news report', 'security:trends lesson:shrinkcost'],
    ['blanco2008', 'security', 'In a national survey of 43,093 adults, 11.3% said they had shoplifted at some point. It was more common among men, people 18 to 29, and people with more education and higher incomes, not less. The strongest links were to impulse-control and substance problems.', 'Blanco et al., American Journal of Psychiatry, 2008 (NESARC)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4104590/', 2008, 'National survey, self-report, cross-sectional', '43,093 adults', '11.3% ever shoplifted', 'solid', 'partly', 'full text', 'security:who lesson:watch'],
    ['clarke2003', 'security', 'What a store sells is the main thing that sets its theft rate. "Hot products" are Concealable, Removable, Available, Valuable, Enjoyable and Disposable (CRAVED). Theft peaks when stores are busiest and near schools, and stores with many exits, restrooms, high displays or crowded aisles lose more. Much of it is opportunistic and by younger people.', 'Clarke, Shoplifting, Problem-Oriented Guides for Police No. 11, 2003', 'https://www.ojp.gov/index.php/ncjrs/virtual-library/abstracts/shoplifting-problem-oriented-guide-police-series-guide-no-11', 2003, 'Review of research for police', 'n/a', 'Not measured', 'some', 'direct', 'abstract', 'security:factors lesson:cameras'],
    ['nasp', 'security', 'About 1 in 11 Americans shoplift, and shoplifters say they are caught about once in every 49 thefts. The group publishes no method behind these figures.', 'National Association for Shoplifting Prevention, The Shoplifting Problem in the Nation', 'https://www.shopliftingprevention.org/the-shoplifting-problem/', null, 'Advocacy figures, no method published', 'n/a', 'Caught about 1 in 49 times', 'industry', 'partly', 'web page', 'security:who'],
    ['swadvice2023', 'security', 'Of 416 managers at small and midsize retailers, 68% said their shrink was above the 1.5%-of-sales industry figure, 46% saw more outside theft, and 54% had put in or updated cameras in the past year.', 'Software Advice, 2023 Retail Shrink Preparations Survey', 'https://www.softwareadvice.com/resources/retail-shrink/', 2023, 'Online survey (self-reported)', '416 managers', '68% above 1.5% shrink', 'industry', 'partly', 'full article', 'lesson:shrinkcost'],
    ['piza2019', 'security', 'Forty years of camera studies: cameras give a significant but modest drop in crime. The biggest, most consistent effect was in parking lots; actively watched systems and cameras combined with other measures did better than cameras alone.', 'Piza, Welsh, Farrington & Thomas, Criminology & Public Policy, 2019 (systematic review)', 'https://www.ojp.gov/ncjrs/virtual-library/abstracts/cctv-surveillance-crime-prevention-40-year-systematic-review-meta', 2019, 'Systematic review and meta-analysis', '40 years of studies', 'Modest drop; largest in parking lots', 'solid', 'partly', 'abstract', 'lesson:cameras security:cameras'],
    ['riteaid2023', 'security', 'The FTC banned Rite Aid from facial recognition for five years: its system made thousands of false matches, and staff followed, searched and accused innocent customers, more often in Black and Asian neighborhoods.', 'Federal Trade Commission, press release, Dec 19 2023', 'https://www.ftc.gov/node/82185', 2023, 'Federal enforcement order', 'n/a', '5-year ban', 'official', 'direct', 'press release', 'lesson:watch security:law'],
    ['verkada2024', 'security', 'A cloud camera company paid a $2.95 million penalty after security failures exposed customers\' camera footage, including from hospitals and schools.', 'U.S. Department of Justice and FTC, Verkada settlement, Sept 4 2024', 'https://www.justice.gov/opa/pr/295m-penalty-and-permanent-injunction-resolves-lawsuit-against-verkada-inc-alleged-unlawful', 2024, 'Federal enforcement settlement', 'n/a', '$2.95M penalty', 'official', 'direct', 'press release', 'lesson:cameras security:buy'],
    ['fcc2022', 'security', 'Since Feb 6 2023 the FCC won\'t authorize new video surveillance gear from companies on its Covered List (including Hikvision and Dahua) unless a plan keeps it out of security uses; in 2026 the FCC also barred importing or selling older, already-approved gear from these companies for the security uses the rule covers (such as public safety, government buildings and critical infrastructure). Cameras you already own can still be used.', 'FCC, Equipment Authorization: Prohibition on Authorization of "Covered" Equipment', 'https://www.fcc.gov/laboratory-division/equipment-authorization-approval-guide/equipment-authorization-system', 2023, 'Federal rule', 'n/a', 'No new authorizations', 'official', 'direct', 'official page', 'security:buy'],
    ['airbnb2024', 'security', 'Airbnb bans indoor cameras in every listing (from April 30, 2024). Outdoor cameras must be disclosed with their general location before booking and can\'t look inside; noise monitors are allowed only in common spaces, disclosed, and record no sound.', 'Airbnb, "An update on our policy on security cameras", 2024', 'https://news.airbnb.com/an-update-on-our-policy-on-security-cameras', 2024, 'Platform rule', 'n/a', 'Indoor cameras banned', 'official', 'direct', 'policy page', 'security:fit'],
    ['wis96831', 'security', 'Wisconsin is a one-party-consent state: recording a conversation you are not part of, with no party\'s consent, is a felony, and the person recorded can sue for at least $1,000 or $100 a day. A store camera that records customers\' sound is that risk.', 'Wis. Stat. 968.31 (via the Reporters Committee recording guide)', 'https://reporterscommittee.org/reporters-recording-guide/wisconsin', null, 'State statute', 'n/a', 'Felony; civil damages', 'official', 'direct', 'guide summary', 'lesson:cameras security:law'],
    ['wis94208', 'security', 'Wisconsin: a camera in a private place where people are nude or partly nude (restrooms, changing rooms) is a crime; video of areas open to the public is not.', 'Wis. Stat. 942.08 (via the Reporters Committee recording guide)', 'https://reporterscommittee.org/reporters-recording-guide/wisconsin#942', null, 'State statute', 'n/a', 'Misdemeanor to felony', 'official', 'direct', 'guide summary', 'lesson:cameras security:law'],
    ['wis94350', 'security', 'Wisconsin lets a merchant or adult employee who has good reason to believe someone stole in front of them hold that person in a reasonable way, for a reasonable time, to hand them to police (or a parent). You must tell them why right away and let them make phone calls, and you can\'t question or search them against their will. Rules differ in other states.', 'Wis. Stat. 943.50(3)', 'https://docs.legis.wisconsin.gov/document/statutes/943.50(3)', null, 'State statute', 'n/a', 'Detention allowed, with limits', 'official', 'direct', 'statute', 'lesson:watch security:law'],
    ['wis94351', 'security', 'Wisconsin lets a store sue a shoplifter for the retail value (if not returned unharmed) plus up to 3 times that as damages, but damages and lawyer fees together are capped at $500 per theft ($300 for a minor). No conviction is needed.', 'Wis. Stat. 943.51', 'https://docs.legis.wisconsin.gov/document/statutes/943.51', null, 'State statute', 'n/a', 'Capped at $500 ($300 minor)', 'official', 'direct', 'statute', 'lesson:footage security:law']
  ];
  const R = {}; ROWS.forEach(r => { R[r[0]] = r; });
  // Lesson "ev" rows point at records by address so the strength box matches them (records in evidence-data.js too).
  const OLD = {
    dabney2004:['Watched on camera for a year, 8.5% of 1,365 drugstore shoppers stole. What they did predicted it; age, sex and race did not.', 'Dabney, Hollinger & Dugan, Justice Quarterly, 2004', 'https://ojp.gov/ncjrs/virtual-library/abstracts/who-actually-steals-study-covertly-observed-shoplifters'],
    hayes2011:['In a randomized trial across 47 stores, public-view camera monitors, camera domes and locked "keeper" boxes all reduced theft opportunity.', 'Hayes & Downs, Security Journal, 2011', 'https://www.ojp.gov/ncjrs/virtual-library/abstracts/controlling-retail-theft-cctv-domes-cctv-public-view-monitors-and'],
    hayes2016:['Active shoplifters said attentive, friendly staff put them off most; busy, distracted moments are when they strike.', 'Univ. of Florida Loss Prevention Research Team (Read Hayes), UF News, 2016', 'https://archive.news.ufl.edu/articles/2016/02/the-science-of-stealing.html'],
    nrf2023:['Shrink averaged 1.6% of sales in 2022; theft by outsiders and staff together was about 65% of it (177 retail brands, mostly large chains).', 'National Retail Federation, National Retail Security Survey 2023', 'https://nrf.com/media-center/press-releases/shrink-accounted-over-112-billion-industry-losses-2022-according-nrf'],
    faulkner2001:['In 460 convenience-store robberies, clerks who resisted were more likely to be hurt.', 'Faulkner, Hendricks & Landsittel, American Journal of Industrial Medicine, 2001', 'https://stacks.cdc.gov/view/cdc/198839'],
    welsh2009:['Across public-area camera studies, crime fell 16% on average, mostly in parking lots (-51%).', 'Welsh & Farrington, Justice Quarterly, 2009', 'https://ojp.gov/ncjrs/virtual-library/abstracts/public-area-cctv-and-crime-prevention-update-systematic-review-and'],
    anzretail2024:['In 22 large retailers, crime cost 0.88% of revenue; staff thefts were fewer but much bigger per case.', '2022 ANZ Retail Crime Study, Security Journal, 2024', 'https://link.springer.com/article/10.1057/s41300-024-00208-5']
  };
  const ev = ids => ids.map(id => R[id] ? [R[id][2], R[id][3], R[id][4]] : OLD[id]).filter(Boolean);

  // ---------- The screen's content ----------
  // Trends: what each counter says, and why they disagree.
  const TRENDS = [
    {t:'Police reports, 21 big cities', n:'2025: down 10% from 2024, and about 4% below 2019', id:'ccj2025'},
    {t:'Big chains\' own survey', n:'2025: incidents down 12.4% from 2024 (after +18% the year before)', id:'nrf2026'},
    {t:'Shrink at big chains', n:'1.6% of sales in 2022, about two-thirds of it theft', id:'nrf2023'},
    {t:'Small and midsize stores', n:'68% said their shrink was above 1.5% of sales (2023, self-reported)', id:'swadvice2023'}
  ];
  const TREND_DISPUTE = ['The two counters measure different things. Police data only sees thefts someone reported, and 63% of big retailers report fewer than half. The chains\' survey comes from loss-prevention chiefs, whose budgets depend on the problem.',
    'NRF also had to retract its "organized crime is half of all losses" figure in 2023. Both counters agree on the direction for 2025: down. Neither measures small downtown stores.',
    'What this means for you: your own counts beat any national number. A bad national year doesn\'t mean your store has a problem, and a good one doesn\'t mean it hasn\'t.'];

  // Who steals: what the research says, in the order a new person needs it.
  const WHO = [
    {t:'There\'s no "look"', p:'Watched on hidden camera for a year, what shoppers did predicted theft. Their age, sex and race didn\'t, and the people the store caught didn\'t match the people who really stole.', id:'dabney2004'},
    {t:'It\'s more common than you\'d guess, and not who you\'d guess', p:'About 1 in 9 adults say they have shoplifted at some point. It was more common among men, people 18 to 29, and people with MORE education and income, not less. The strongest links were to impulse problems and addiction, which you can\'t see either.', id:'blanco2008'},
    {t:'Most of it is opportunity', p:'Much shoplifting is unplanned and done by younger people when a chance shows up: a busy counter, a corner nobody sees. Organized crews are a small share, despite the headlines.', id:'clarke2003'},
    {t:'You won\'t catch most of it, so don\'t try to', p:'Shoplifters say they are caught about once in 49 thefts (an advocacy group\'s figure, no method published). That\'s why prevention (greeting, sightlines, counting) beats catching.', id:'nasp'},
    {t:'The people you know steal bigger', p:'Staff theft is rarer than customer theft but much bigger per case. Split the cash jobs and read your own bank statement.', id:'anzretail2024'}
  ];
  // Watch for these. From the covert-camera study and the police guide; each one alone means nothing.
  const BEHAVIORS = ['Watching you or the counter more than the shelves', 'Lingering in a corner the counter can\'t see, or going back to it', 'Picking up small pricey items and moving them out of sight (into a bag, a coat, a stroller, another item\'s box)', 'A big empty bag, a coat that doesn\'t fit the weather', 'One person keeps you busy while another wanders', 'Leaving fast without stopping at the counter, right after one of the above'];
  const NOT_SIGNS = ['Age, race, how someone dresses, or whether they look like they have money', 'Being nervous or quiet (lots of honest people are)', 'Teenagers just being teenagers in a group (greet them like anyone else)'];

  // What raises and what lowers theft. dir: up | down. src: record ids.
  const FACTORS = [
    {dir:'up', t:'Small, valuable, easy-to-resell goods', p:'"Hot products" are concealable, removable, available, valuable, enjoyable and disposable. Our read for a bookstore: collectible manga and boxed sets, pricey art books, signed or rare books, gift cards, small gifts by the door.', ids:['clarke2003']},
    {dir:'up', t:'Busy or distracted moments', p:'Theft peaks when the store is busiest and the one person working is on the phone or with a customer.', ids:['clarke2003','hayes2016']},
    {dir:'up', t:'Corners the counter can\'t see', p:'High shelves, back rooms, a basement, many exits, restrooms and crowded aisles all give cover.', ids:['clarke2003']},
    {dir:'up', t:'Near a school, after school', p:'Stores near schools see more, mostly opportunistic. The answer is a hello and being seen, not a rule against teens.', ids:['clarke2003','blanco2008']},
    {dir:'up', t:'Cash and jobs in one pair of hands', p:'The same person ringing, counting and depositing, with nobody reading the bank statement, is how staff theft runs for years.', ids:['anzretail2024']},
    {dir:'down', t:'A real hello to everyone, and staying nearby', p:'Shoplifters say being greeted and noticed puts them off most, because now someone could describe them.', ids:['hayes2016','dabney2004']},
    {dir:'down', t:'A camera with a screen people can see', p:'In a 47-store randomized trial, public-view monitors and camera domes cut theft opportunity. The screen says "you\'re on camera" without anyone saying it.', ids:['hayes2011']},
    {dir:'down', t:'Clear sightlines from the counter', p:'Low shelves near the counter, the counter facing the door, and the pricey small things within its view.', ids:['clarke2003']},
    {dir:'down', t:'Locked or behind-the-counter for the few top items', p:'Locked "keeper" boxes reduced theft in the same trial. The trade-off: a customer has to ask, so only do it for the handful of items that walk.', ids:['hayes2011']},
    {dir:'down', t:'Counting by section', p:'You can\'t aim a camera at a problem you haven\'t found. Section counts show where things go missing.', ids:['nrf2023']},
    {dir:'down', t:'Split duties and surprise checks', p:'Two people count the drawer, the person who rings isn\'t the one who deposits, and the owner reads the bank statement.', ids:['anzretail2024']}
  ];
  // What doesn't work, or is a myth.
  const MYTHS = [
    {t:'Watching people because of how they look', p:'It misses the real thieves and drives off good customers. Facial-recognition "watch lists" got a national chain banned from the technology after thousands of false matches.', ids:['dabney2004','riteaid2023']},
    {t:'"Half of all losses are organized gangs"', p:'Retracted by the group that published it. For a small store, the everyday opportunist and plain mistakes matter far more.', ids:['orcmyth']},
    {t:'A sign alone', p:'"Watching eyes" signs moved bike theft to the next unsigned rack instead of ending it. A sign plus a real camera and a hello is different.', ids:[]},
    {t:'Chasing or grabbing someone', p:'Wisconsin allows a reasonable detention, but people get hurt and stores get sued. Store rule: let it go, write it down, save the clip.', ids:['wis94350','faulkner2001']}
  ];

  // Cameras: what to buy. cost lines are labeled estimates unless a source says otherwise.
  const BUY = [
    {t:'A recorder in the store (an NVR)', p:'Wired cameras plug into a small box that records to its own hard drive, so it keeps recording if the internet goes down and you pay no monthly fee. An 8-camera recorder costs about $180 to $520 (one reviewer\'s 2026 prices; check before you buy).', src:['https://pvrblog.com/nvr/best-8-channel/', 'PVR Blog, Best 8-channel NVR for 2026']},
    {t:'Wired PoE cameras over Wi-Fi ones', p:'One network cable carries power and video (PoE). Wi-Fi cameras drop out in old brick buildings and need batteries or outlets.'},
    {t:'Enough detail to see a face at the door', p:'A 4 to 8 megapixel (4K) camera at the door, at head height, facing in. Lower detail is fine for wide views of the floor.'},
    {t:'Skip brands on the FCC\'s Covered List', p:'New video gear from listed companies (including Hikvision and Dahua) can\'t get FCC approval for the security uses the rule covers, and since 2026 older models can\'t be imported or sold for those uses either. Cameras you already own can still be used. Many cheap kits are those brands under another name: check the maker.', ids:['fcc2022']},
    {t:'Pick a company that keeps footage safe', p:'A cloud camera company was fined after footage leaked. Whatever you buy: change the default password, give each person their own login, turn on two-step sign-in and updates, and don\'t open the recorder to the internet except through the maker\'s app.', ids:['verkada2024']},
    {t:'What it costs all in', p:'Our estimate for a small shop: $500 to $1,500 for a recorder and 4 to 6 wired cameras if you install them yourself, plus an electrician or installer if you don\'t. A cloud system adds a yearly fee per camera.', est:true}
  ];
  // Where cameras go. Ticks are saved per store (security.js). why: one line.
  const PLACES = [
    {id:'door', t:'The front door, facing in, at head height', why:'Every face, coming and going. If you can only afford one camera, this is it.'},
    {id:'monitor', t:'A screen by the door showing what the cameras see', why:'The public-view monitor is the piece the randomized trial backs: people see themselves on it.', ids:['hayes2011']},
    {id:'register', t:'Over the register, from behind and above', why:'Shows hands, the drawer and the screen for cash questions. Aim it so it doesn\'t see customers type their card PIN.'},
    {id:'blind', t:'Each corner the counter can\'t see', why:'Back rooms, the basement stairs, the end of a tall aisle. This is where most quiet theft happens.', ids:['clarke2003']},
    {id:'hot', t:'The shelf with the things that walk', why:'Manga sets, art books, gift cards: whatever your counts say goes missing.'},
    {id:'back', t:'The back door and the stock room', why:'Deliveries, staff exits and the door that\'s left propped open.'},
    {id:'outside', t:'Outside: the door, the alley, the parking', why:'Parking lots are where cameras showed their biggest effect. Check with the landlord and the city before mounting on the building.', ids:['piza2019']}
  ];
  const NEVER = ['Restrooms, changing rooms, or anywhere people undress (a crime in Wisconsin)', 'Sound: turn audio recording OFF on every camera. In Wisconsin, recording talk you\'re not part of is a felony. Some states (California and Washington, for example) are stricter: everyone in a private talk must agree, even if you\'re in it', 'A staff break room or anywhere you\'d be watching people rest, not the store', 'Upstairs apartments or rentals: indoor cameras are banned on Airbnb; outdoor ones must be disclosed'];
  // Signs and telling people.
  const SIGNS = ['We found no Wisconsin law that requires a sign for video in a store\'s open areas. Post one anyway: "Video recording in progress" by the door. It does part of the work, and it\'s fair to customers.',
    'Tell staff in writing where the cameras are and what they\'re for (theft, safety, cash questions), who can watch footage, and that there are none in restrooms or the break area. Put it in the handbook. Some states require this. Connecticut, for one, requires written, posted notice to staff for most monitoring; security cameras in areas open to the public are an exception, but a stock room or office is not. Check your state.',
    'Never use the cameras to "watch" someone you\'re upset with. Footage is for incidents, not for checking on people.'];
  // Keeping and sharing footage.
  const KEEP = [
    {t:'How long', p:'We found no Wisconsin rule on how long a store keeps video. Our rule: at least 30 days, or until after your next section count, so a loss you find on a count is still on the recording. The recorder overwrites the oldest days by itself.'},
    {t:'When something happens', p:'Save the clip the same day (most recorders: "Export" or "Lock"), name it with the date and what happened, and write down the time. Footage you didn\'t save is gone in a few weeks.'},
    {t:'If police ask', p:'Give them a copy, keep your own, and write down who took it and when. You don\'t have to have caught anyone to report a theft.'},
    {t:'If there\'s a claim, a lawsuit or an injury', p:'Keep the footage and don\'t edit it until it\'s over. Deleting it can hurt you more than whatever it shows.'},
    {t:'Getting the money back', p:'Wisconsin lets a store sue a shoplifter for what was taken plus damages, capped at $500 per theft ($300 for a minor), no conviction needed. Usually worth it only with a clear clip and a name.', ids:['wis94351']}
  ];

  // Other kinds of business: what changes. Matched by the store's business type (security.js fitFor).
  const FIT = {
    games:{t:'Game and card shops', p:['Singles are small, worth a lot and easy to palm. Keep the good ones in a locked case, and hand over one binder or a few cards at a time.', 'Booster packs and sealed boxes belong behind the counter or in plain sight of it. Empty wrappers on a shelf? Move that shelf first.', 'Buying used cards? Write down who sold them and what you paid, every time. Stolen collections do get offered to shops.', 'A full game night is when nobody watches the shelves. Close the case, and give one person the floor.']},
    retail:{t:'Shops (books, gifts, clothes, games, hardware)', p:['The door and the register cameras come first; then the shelf your counts say loses the most.', 'Clothing adds fitting rooms: count items in and out, and never a camera inside them.']},
    grocery:{t:'Grocery, convenience and liquor stores', p:['Late hours and cash raise robbery risk: low cash in the drawer, a drop safe, a visible counter, and the Safety course\'s hand-it-over rule.', 'Age-restricted goods behind the counter. A camera over the register settles "I gave you a twenty" in seconds.'], ids:['faulkner2001']},
    cafe:{t:'Cafés and food counters', p:['Theft here is mostly at the register and the back door: voids, comps, cash, and deliveries. Point the cameras there more than at the seating.', 'Shoplifting matters little; staff theft and errors matter more. Split the cash jobs.']},
    services:{t:'Services and home cleaning', p:['The risk flips: you\'re in someone else\'s home, and the worry is being accused. Bonding, a trust-building hiring path and a written key log protect you; cameras in clients\' homes are theirs to decide, never yours.', 'Protect the van and the tools: outside camera and lighting where they park.']},
    rentals:{t:'Short-term rentals', p:['No indoor cameras (Airbnb bans them). Outdoor cameras at the entrance only, disclosed in the listing with their location, never looking inside.', 'A noise monitor (decibels only, no recording) in common space is allowed if disclosed.'], ids:['airbnb2024']},
    lot:{t:'Car lots and outdoor yards', p:['This is where cameras have their best record: parking areas. Lighting plus cameras on the lot, and a locked key box with a sign-out log.'], ids:['piza2019']}
  };
  const FIT_MATCH = [[/^games?$|\bgame (and|shop|store)/i, 'games'], [/book|retail|gift|cloth|apparel|boutique|game|toy|hardware|thrift|antique|record|music|craft|florist|pet|bike|outdoor|pharm|beauty/i, 'retail'],
    [/grocer|convenien|liquor|market|gas|deli/i, 'grocery'], [/cafe|café|coffee|food|restaurant|bakery|bar|brew|diner|kitchen/i, 'cafe'],
    [/clean|service|repair|salon|barber|spa|lawn|plumb|electric|handy|care/i, 'services'], [/rental|stay|airbnb|lodg|bnb|apartment|unit/i, 'rentals'], [/car|auto|lot|vehicle|dealer|storage|yard/i, 'lot']];

  // ---------- The lessons (chapter 'security', "Cameras and security") ----------
  B.chapters.push(['security', 'Cameras and security', 'Who steals and why, what cuts it, what it costs you, and cameras set up the right way.']);
  const L = {
    watch: {ch:'security', ic:'👀', t:'Watch what people do, not who they are', min:3, who:'staff',
      now:'Most theft is a chance taken in a busy moment. A hello and being nearby takes the chance away, and never costs you a good customer.',
      tip:'Greet everyone in the first few seconds. If something looks off, offer help and stay close. Never accuse, chase or grab.',
      short:['There is no "look" to a shoplifter. In a year of hidden-camera study, what people did predicted theft and their age, sex and race did not. Surveys find it\'s more common among people with more education and income, not less.',
        'So you watch behavior: someone watching you more than the shelves, slipping something small and pricey out of sight, lingering in the corner you can\'t see. Any one of those alone means nothing. The answer to all of them is the same: be friendly and be near.'],
      steps:['Greet everyone in the first few seconds, with eye contact. Teens too.',
        'If something looks off, walk over and offer help: "Can I help you find something?" Stay nearby. That\'s it.',
        'Never accuse, chase, block, grab or search anyone. Let it go.',
        {t:'Tell the person in charge: what you saw, the time and which way they went. They save the clip.', href:'#/security'}],
      roles:{staff:'Greet, stay near, never confront. Tell the person in charge.', lead:'Keep the counter staffed in busy moments, and save the clip if something happens.', manager:'Look at the counts, not at "types" of people, to decide where to watch.'},
      deep:[{t:'What to watch for', list:BEHAVIORS},
        {t:'What is NOT a sign', list:NOT_SIGNS},
        {t:'Why not chase?', p:['Wisconsin law does let a store hold a suspected shoplifter in a reasonable way for a reasonable time. But clerks who confront people get hurt, the wrong person gets stopped, and one bad stop can cost more than a year of theft. The store\'s rule is the Safety course\'s: you come first.']}],
      ev:ev(['dabney2004','blanco2008','hayes2016','riteaid2023','faulkner2001']),
      links:[['Cameras and security','#/security'],['Shrink: where stock disappears','#/lesson/shrink']],
      sources:['https://docs.legis.wisconsin.gov/document/statutes/943.50(3)'],
      unsure:['The hidden-camera study was in one drugstore; the survey is self-reported. Both point the same way, and both say looks don\'t tell you anything.'],
      mentor:{lead:'augustus', say:'Forty years behind a counter and I never once guessed a thief by his coat. I guessed them by where they kept looking. Say hello and they look somewhere else.', add:{id:'roscoe', say:'The law lets you hold someone. The law also lets them sue you if you\'re wrong. Let it walk, save the tape.'}}},

    cameras: {ch:'security', ic:'📹', t:'Cameras that actually help', min:4, who:'manager',
      now:'A camera nobody sees stops nothing; a camera with a screen by the door does part of a clerk\'s job. Where you put them matters more than how many you buy.',
      tip:'Door first, facing in, with a screen people can see. Then the register and the corners the counter can\'t see. Sound off.',
      short:['In a randomized trial across 47 stores, cameras with a public screen and visible camera domes cut theft. Across forty years of studies, cameras cut crime modestly, most in parking lots, and more when combined with other things (staff, lighting, layout).',
        'So the plan is short: one camera at the door with a screen, one over the register, one on each blind corner. Record video only, locally, with a strong password. Never in restrooms or changing areas.'],
      steps:[{t:'Walk the floor from the counter and tick the corners you can\'t see. Those, the door and the register are your camera list.', href:'#/security'},
        'Put a camera at the door facing in at head height, and a screen by the door showing it.',
        'Turn sound recording off on every camera. Never put one in a restroom, changing room or break area.',
        'Change the recorder\'s default password, give each person their own login, and turn on updates.'],
      roles:{lead:'Know how to find and save a clip on the recorder.', manager:'Keep the camera plan and check one clip a week so you know it works.', owner:'Decide what to buy and who can watch footage; put it in the handbook.'},
      deep:[{t:'Where each camera goes, and why', table:[['Spot','Why']].concat(PLACES.map(p => [p.t, p.why]))},
        {t:'Never point a camera at', list:NEVER},
        {t:'What to buy', list:BUY.map(b => b.t + ': ' + b.p)}],
      ev:ev(['hayes2011','piza2019','welsh2009','clarke2003','verkada2024','wis96831','wis94208']),
      links:[['Cameras and security','#/security'],['Shelf count from photos','#/shelf']],
      sources:['https://docs.legis.wisconsin.gov/document/statutes/942.08','https://www.fcc.gov/laboratory-division/equipment-authorization-approval-guide/equipment-authorization-system'],
      unsure:['The trial\'s effect sizes aren\'t in its published summary, so we can\'t say how much a monitor cuts theft in a small store. Prices change monthly: check before you buy.'],
      mentor:{lead:'margot', say:'Put the camera where your counts say the loss is, not where it looks good. Measure before and after.', add:{id:'roscoe', say:'Video, yes. Sound, no. And nothing in the restroom, ever. That\'s the whole law in two lines.'}}},

    footage: {ch:'security', ic:'💾', t:'Save and share footage the right way', min:3, who:'lead',
      now:'Recorders erase the oldest days by themselves. A clip you meant to save last week may already be gone.',
      tip:'Something happened? Save the clip today, name it with the date, and write down the time.',
      short:['A recorder keeps a few weeks and then records over itself. That\'s fine for everyday, but anything that matters (a theft, a fall, an argument at the counter, a cash question) has to be saved the same day.',
        'When police ask, give a copy and keep yours. If there\'s a claim or a lawsuit, keep it untouched until it\'s over.'],
      steps:['Set the recorder to keep at least 30 days, or past your next section count.',
        'When something happens, export or lock the clip the same day. Name it: date, time, what happened.',
        {t:'Write it down where the store keeps incidents, with the clip\'s name.', href:'#/security'},
        'Police ask for it: give a copy, keep the original, note who took it and when.'],
      roles:{lead:'Save the clip and write the note. You don\'t decide what happens next.', manager:'Decide whether to call police, and keep anything tied to a claim.', owner:'Decide who may watch footage, and how long the store keeps it.'},
      deep:[{t:'Keeping and sharing footage', table:[['When','What to do']].concat(KEEP.map(k => [k.t, k.p]))}],
      ev:ev(['wis94351','nrf2026']),
      links:[['Cameras and security','#/security'],['Theft, insurance and write-offs','#/lesson/theft']],
      sources:['https://docs.legis.wisconsin.gov/document/statutes/943.51'],
      unsure:['We found no Wisconsin rule on how long a store must keep video; 30 days is our rule of thumb, tied to how often you count.'],
      mentor:{lead:'roscoe', say:'Footage you didn\'t save is a story nobody can check. Footage you deleted after a lawsuit is a story the other side gets to tell.'}},

    shrinkcost: {ch:'security', ic:'💸', t:'What theft really costs you', min:3, who:'manager',
      now:'A missing $20 book costs you the $10 you paid for it, and you need many more sales to earn that $10 back.',
      tip:'Put your count\'s shrink into the calculator: it shows how many extra sales it takes to earn the loss back.',
      short:['Shrink is what your records say you have minus what\'s really there. Big chains averaged about 1.6% of sales in 2022, roughly two-thirds of it theft; two out of three small and midsize retailers said theirs was above 1.5%.',
        'The hidden cost: a loss comes straight out of profit. At a 5% profit margin, losing $1,000 of stock at cost takes $20,000 of extra sales to earn back.'],
      steps:[{t:'Count one section and compare with what the system says.', href:'#/count'},
        {t:'Type your shrink into the calculator on Cameras and security.', href:'#/security'},
        'Pick one fix for the section that loses most: a camera, moving it into the counter\'s view, or a lock.',
        'Count that section again in a month and compare.'],
      roles:{manager:'Count by section; the section that loses most gets the fix.', owner:'Look at the yearly cost and decide what a camera or a lock is worth.'},
      deep:[{t:'Where shrink comes from (big-chain survey)', table:[['Source','Share'],['Outside theft (shoplifting, including organized)','About 36%'],['Staff theft','About 29%'],['Mistakes, paperwork, unknown','About 34%']]},
        {t:'Why the national numbers are shaky', p:TREND_DISPUTE}],
      ev:ev(['nrf2023','swadvice2023','ccj2025','anzretail2024','orcmyth']),
      calc:'ripple:order',
      links:[['Cameras and security','#/security'],['Stock counts','#/count'],['Shrink: where stock disappears','#/lesson/shrink']],
      sources:[],
      unsure:['The 1.6% and 1.5% figures are from big chains and self-reported surveys. No one has measured shrink across small downtown stores; yours comes from your own counts.'],
      mentor:{lead:'margot', say:'Theft feels like a moral problem. On the books it\'s a margin problem, and margin problems have numbers.'}}
  };
  Object.keys(L).forEach(k => { L[k].id = k; L[k].checked = CHECKED; B.lessons[k] = L[k]; });
  B.learnAt = Object.assign(B.learnAt || {}, {security:['watch','cameras','footage','shrinkcost']});

  // Sitcom cold opens. Each reuses a still that is already drawn and QA-checked (like the space lesson does), with new
  // balloons that fit what the picture shows, so no new art is needed. If Christian wants fresh stills, prompt them later.
  const SC = window.SSSitcomData;
  if (SC) Object.assign(SC.SCENES, {
    'lesson:watch': {ep:'The Mayor of Main Street', trope:'The over-eager new hire', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-shrink-2',
        say:[['sam','Hi! Welcome in! Let me know if I can help!', 74], ['walt','He greets everybody like they\'re the mayor.', 20], ['june','Good. Nobody pockets a book from the mayor\'s friend.', 50]],
        numbers:{head:'Shoplifters say they get caught about once in 49 thefts. A hello stops more than watching ever catches.',
          rows:[['bad','Thefts that get caught (of 49)',1],['plain','Thefts that get away (of 49)',48]],
          note:'Offenders\' own estimate, from an advocacy group that publishes no method. The direction matches the research: prevention beats catching.',
          src:[['National Association for Shoplifting Prevention','https://www.shopliftingprevention.org/the-shoplifting-problem/']]},
        learn:'Greet everyone in the first few seconds, teens too. Being noticed is what puts people off.', step:1}]},
    'lesson:cameras': {ep:'The Case of the Blind Corner', trope:'The amateur detective', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-theft-1',
        say:[['sam','No witnesses. The culprit picked the one corner we can\'t see.', 22], ['june','Then that corner gets the camera. Not the front window.', 45], ['walt','I bought the camera for the front window.', 78]],
        numbers:{head:'Cameras cut crime most where nobody else is watching.', unit:'%',
          rows:[['good','Drop in crime with cameras in parking lots',51],['plain','Drop with cameras across all public areas',16]],
          note:'Average across controlled studies of public-area cameras (Welsh & Farrington 2009). Inside a store, the same idea: point them at the corners the counter can\'t see.',
          src:[['Welsh & Farrington, Justice Quarterly, 2009','https://ojp.gov/ncjrs/virtual-library/abstracts/public-area-cctv-and-crime-prevention-update-systematic-review-and']]},
        learn:'Walk the floor from the counter. The corners you can\'t see, the door and the register are the camera list.', step:1}]},
    'lesson:footage': {ep:'The Shoebox', trope:'The paper trail', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-records-1',
        say:[['walt','Found it! Every receipt since 2019!', 28], ['margot','Lovely. Now show me last month\'s theft on the camera.', 72], ['walt','The camera keeps three weeks?', 28]],
        numbers:{head:'With a saved clip and a name, Wisconsin lets a store sue for what was taken plus damages.',
          rows:[['good','A $40 book, at retail',40],['good','Damages, up to 3 times its value',120]],
          note:'Wis. Stat. 943.51: damages and lawyer fees together are capped at $500 a theft ($300 for a minor); no conviction needed. Without the clip, it\'s your word.',
          src:[['Wis. Stat. 943.51','https://docs.legis.wisconsin.gov/document/statutes/943.51']]},
        learn:'Recorders erase the oldest days by themselves. Save the clip the same day and name it with the date.', step:2}]},
    'lesson:shrinkcost': {ep:'Just Twelve Books', trope:'The small number that isn\'t', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-shelfphoto-1',
        say:[['walt','Twelve manga sets short. It\'s only twelve.', 78], ['june','At 5% profit, that\'s $7,200 of sales to earn back.', 37]],
        numbers:{head:'Twelve missing boxed sets come straight out of profit.',
          rows:[['bad','Missing at shelf price (12 x $60)',720],['bad','What we paid for them',360],['bad','Extra sales to earn that back at 5% profit',7200]],
          note:'Example numbers: a $60 boxed set bought at half price, and a store keeping 5 cents of profit on each dollar of sales.'},
        learn:'Count by section, put the shrink in the calculator, fix the section that loses most.', step:2}]}
  });

  // Extras for the Simple-steps view and executive summary (learn-data.js merges window.SSSecurityLearn).
  window.SSSecurityLearn = {
    'lesson:watch': {exec:['There is no "look" to a shoplifter: behavior predicts theft, appearance doesn\'t.', 'A friendly hello to everyone and staying nearby is the best-supported cheap defense.', 'Never accuse, chase, grab or search anyone. Tell the person in charge.'],
      simple:[{t:'Say hello to every person who comes in.'}, {t:'If someone hides an item, walk over and say: "Can I help you find something?"'}, {t:'Do not follow them out. Do not touch them.'}, {t:'Tell the manager the time and what you saw.'}]},
    'lesson:cameras': {exec:['Door camera facing in, with a screen people can see, is the first camera.', 'Then the register and each corner the counter can\'t see.', 'Video only, no sound. Never in restrooms, changing rooms or break areas.', 'Local recorder, strong password, updates on, own login per person.'],
      simple:[{t:'Stand at the counter. Write down each place you cannot see.'}, {t:'Put a camera at the front door, facing in.'}, {t:'Put a screen by the door that shows the camera.'}, {t:'Turn off sound on every camera.'}, {t:'Change the password on the recorder.'}]},
    'lesson:footage': {exec:['Recorders erase old days by themselves; save what matters the same day.', 'Keep at least 30 days.', 'Police get a copy; you keep the original.', 'Never delete footage tied to a claim or lawsuit.'],
      simple:[{t:'Open the recorder. Find the time it happened.'}, {t:'Tap Export or Lock. Name the file with the date.'}, {t:'Write a note with the time and the file name.'}]},
    'lesson:shrinkcost': {exec:['Big chains lose about 1.5% to 1.6% of sales to shrink; small stores report as much or more.', 'A loss comes out of profit: at a 5% margin, $1,000 lost at cost needs $20,000 of sales to earn back.', 'Count by section, fix the worst one, count again.'],
      simple:[{t:'Count one section of the store.'}, {t:'Type the missing amount into the calculator.'}, {t:'Fix the section that lost the most.'}, {t:'Count it again next month.'}]}
  };

  window.SSSecurityData = {checked:CHECKED, rows:ROWS, trends:TRENDS, trendDispute:TREND_DISPUTE, who:WHO, behaviors:BEHAVIORS, notSigns:NOT_SIGNS,
    factors:FACTORS, myths:MYTHS, buy:BUY, places:PLACES, never:NEVER, signs:SIGNS, keep:KEEP, fit:FIT, fitMatch:FIT_MATCH, lessons:Object.keys(L),
    // Backing for each lesson (evidence-data.js merges these into SSEvidence.links).
    links:{
      'lesson:watch':{kind:'research', ids:['dabney2004','blanco2008','hayes2016','riteaid2023','faulkner2001'], note:'Behavior beats looks in the one covert-camera study we have; the national survey is self-reported. Wisconsin allows a reasonable detention, but robbery-injury data and the FTC\'s Rite Aid case are why the app says never confront.'},
      'lesson:cameras':{kind:'research', ids:['hayes2011','piza2019','welsh2009','clarke2003','verkada2024','wis96831','wis94208'], vs:['nettle2012'], note:'Visible cameras with a public screen are backed by a randomized trial; camera effects overall are modest and strongest in parking lots. Signs alone can just move theft elsewhere.'},
      'lesson:footage':{kind:'fact', ids:['wis94351','nrf2026'], note:'Saving and sharing steps are practice, not research; no Wisconsin rule sets how long a store keeps video.'},
      'lesson:shrinkcost':{kind:'research', ids:['nrf2023','swadvice2023','ccj2025','anzretail2024'], vs:['orcmyth'], note:'Every shrink figure comes from big chains or self-reported surveys; NRF retracted its organized-crime share in 2023. Your own counts are the number that matters.'}
    }};
})();
