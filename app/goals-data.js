// Your goal (#/goal): the fixed text behind goals.js. Five ways owners tend to live with a business, the questions
// that sort between them, and the research each one rests on.
//
// RULES (same as why-data.js):
//   - Real, published sources only, each checked on the linked page. Say how far a finding carries to a small store.
//   - No way is the "right" one, and none is written as settling. The owner picks; the questions only suggest.
//   - The five ways are our own plain-word grouping, not a validated test. The screen says so.
//   - No real owner's numbers or plans in here. Examples are blank or made up.
(function(){
  const CHECKED = '2026-12-22';

  // gives/costs: what this life tends to hand you and ask of you. yes/no: what to say yes and no to.
  // watch: the few numbers that matter on this path. steps: [what to do, screen].
  const PATHS = {
    enough: {ic:'🏡', t:'Just big enough', line:'Enough money, a calm week, and time for the people you love.',
      gives:'Evenings, weekends and a business that fits around your life.',
      costs:'You\'ll turn down good ideas on purpose. If you do all the work yourself, a sick week still shuts the doors.',
      yes:'Things that raise profit without adding hours: better margin, fewer slow sellers, simpler days.',
      no:'A second location, longer hours, or a new line that needs you there.',
      watch:['Take-home against your enough number', 'Your hours each week', 'Weeks off you really took'],
      steps:[['Know your bare minimum, so "enough" rests on real bills', 'household'], ['Find the margin you\'re leaving on the table', 'compare'], ['See if the store could run a week without you', 'independence']],
      ev:['hurst','wiklund']},
    craft: {ic:'🌟', t:'Small, and the best at it', line:'One place people love, run your way, known for something.',
      gives:'Pride in the work, loyal regulars and full say over how things are done.',
      costs:'Quality leans on you, so your hours creep up. You have to charge what it\'s worth.',
      yes:'Going deeper: better service, a specialty, events, training your people well.',
      no:'Growth that waters it down, and partners who want a different store.',
      watch:['Take-home against your enough number', 'Regulars who come back', 'Your hours each week'],
      steps:[['Write down how you do things, so quality isn\'t only in your head', 'knowhow'], ['See who your regulars are and what they ask for', 'customers'], ['Check that your prices carry the extra care', 'compare']],
      ev:['burlingham','fauchart','wiklund']},
    grow: {ic:'🚀', t:'Build it bigger', line:'More sales, more people, maybe more locations.',
      gives:'A bigger ceiling, a real team, and in time a business that\'s less about you.',
      costs:'Lean years while the money goes back in. More debt, more payroll, more managing. Outside investors usually want a say.',
      yes:'Hires, systems and debt that pay for themselves within a time you set beforehand.',
      no:'Growing before the first store makes money without you in the room.',
      watch:['Profit after paying yourself', 'Cash for the next 90 days', 'What runs without you'],
      steps:[['Price out the next hire, every hidden cost included', 'decide'], ['Check the cash for the next 90 days', 'cashflow'], ['See where three years of this trend leads', 'heading']],
      ev:['wasserman','founderceo','managers']},
    steady: {ic:'🍞', t:'Bread and butter, plus projects', line:'A few steady earners run by managers, paying for whatever you want to try next.',
      gives:'Income that doesn\'t need you every day, and money and time for new ideas.',
      costs:'You need managers you trust, and pay that keeps them. A steady earner left alone too long stops being steady.',
      yes:'Writing jobs down, handing them off, and a set budget for projects.',
      no:'Feeding a new project with money the steady one needs, or starting two at once.',
      watch:['What each business earns after paying its manager', 'Hours each one still takes from you', 'What\'s left in the project budget'],
      steps:[['Find what still only you can do', 'independence'], ['Write down the first job you\'d hand off', 'knowhow'], ['Price out the manager or lead you\'d need', 'decide']],
      ev:['westhead','lafontaine','founderceo']},
    serial: {ic:'🔁', t:'Build, sell, start again', line:'You love the start. Get it running, sell it, and go do the next one.',
      gives:'Fresh starts, a lump of money when it works, and lessons that carry over.',
      costs:'Income comes in jumps. Many small shops sell for a couple of years\' cash flow, and some never find a buyer.',
      yes:'Clean books, a store that runs without you, and anything a buyer would pay for.',
      no:'Deals, habits and records that only make sense while you\'re the one there.',
      watch:['Yearly cash flow a buyer would see', 'How clean the books are', 'What runs without you'],
      steps:[['Get the tax year clean: it\'s the first thing a buyer asks for', 'books'], ['Find what still only you can do', 'independence'], ['Put the leases, loans and papers in one place', 'records']],
      ev:['lafontaine','bizbuysell','wasserman']}
  };

  // One question at a time. Each answer leans toward one or two paths (points); nothing else is read into it.
  const QUESTIONS = [
    {id:'week', q:'Which week sounds best to you?', a:[
      ['Home for dinner every night, and the bills are paid', {enough:2}],
      ['A regular tells me there\'s nowhere else like this', {craft:2}],
      ['We just signed the lease on a second place', {grow:2}],
      ['The store ran fine without me while I worked on something new', {steady:2}],
      ['I sold what I built, and I\'ve got an idea for the next one', {serial:2}]]},
    {id:'extra', q:'The business has a great year. What do you do with the extra money?', a:[
      ['Take time off, or put it away for the family', {enough:2}],
      ['Make the place better', {craft:2}],
      ['Hire, or open another one', {grow:2}],
      ['Try a completely different idea', {steady:1, serial:1}],
      ['Pay down debt and breathe', {enough:1, steady:1}]]},
    {id:'who', q:'Five years from now, who opens the door each morning?', a:[
      ['Me, and I like it that way', {craft:2, enough:1}],
      ['Me some days, a small crew the rest', {enough:2, craft:1}],
      ['A manager. I check in', {steady:2, grow:1}],
      ['Several managers, in several places', {grow:2, steady:1}],
      ['The new owner', {serial:2}]]},
    {id:'tired', q:'Which would wear you down the most?', a:[
      ['Never being home', {enough:2}],
      ['Doing it badly because we got too big', {craft:2}],
      ['Staying the same size forever', {grow:2}],
      ['Doing the same thing every day', {steady:1, serial:1}],
      ['Being the only one who can do anything', {steady:2}]]}
  ];

  const ENDINGS = [['keep','Keep it as long as I can'], ['family','Hand it to family'], ['sell','Sell it someday'], ['team','Pass it to someone who works here'], ['unsure','I don\'t know yet']];

  // Are you full? What holds a business at its size, and the ways to move that limit (or leave it where it is).
  const LIMITS = {
    me: {t:'My own hours', up:'Hand off one job, or stop doing the work that pays least for the time it takes.', go:['independence','See what someone else could take on']},
    people: {t:'Finding good people', up:'Train someone with no experience on one job, or pay more and charge for it.', go:['hire','Hire someone you can trust']},
    trust: {t:'Trusting someone new', up:'Start small: a first shift beside you, then a job where little can go wrong, then the keys. References, a legal background check and a bond help too.', go:['hire','Hire someone you can trust, step by step']},
    room: {t:'Room or equipment', up:'Clear out what earns least for the space first. It\'s cheaper than moving.', go:['space','Look at your space']},
    town: {t:'Customers in this town', up:'You\'re not full, the town is. Sell something new to the people who already come, or sell beyond town.', go:['trends','See what might sell']},
    money: {t:'Cash to buy stock or tools', up:'Free the cash sitting in slow sellers before you borrow.', go:['cashflow','Check the next 90 days of cash']}
  };
  // Staying this size: what to choose work by, once you can't take it all.
  const AIMS = {
    pay: {t:'The most money for my time', by:'pay for each hour'},
    easy: {t:'The easiest work', by:'how easy it is'},
    nice: {t:'The nicest people', by:'how good they are to work with'},
    goal: {t:'Something else it leads to', by:'whether it helps your other goal'}};
  // How full, by share of the hours you have. Kept under 100 on purpose: something always breaks or runs long.
  const FULL = [
    {to:60, cls:'amber', t:'You have room', p:'There\'s time here for more work, if you want it.'},
    {to:85, cls:'calm', t:'Comfortably busy', p:'Busy, with enough slack for a sick day or a job that runs long.'},
    {to:97, cls:'amber', t:'Nearly full', p:'One surprise now makes everybody wait.'},
    {to:Infinity, cls:'red', t:'You\'re full', p:'Every new yes makes an old promise late.'}];
  const FULL_BY_PATH = {
    enough:'If the money is there too, this is the finish line. Staying here on purpose is a plan.',
    craft:'Being hard to get can be part of being the best, as long as people hear an honest date.',
    grow:'This is the point to add a person or raise prices. Taking more on without either just makes the work worse.',
    steady:'If it\'s full because of you, it isn\'t a steady earner yet. Hand off a job before you start the next project.',
    serial:'A buyer pays for a business with room left to grow. Show them where the room is.'};
  // Saying no without burning a customer, or quoting a silly price and hoping they go away.
  const KIND_NO = ['"We\'re full right now. The soonest I could do it right is March. Want me to put you down?"',
    '"That one\'s not for us, but here\'s who I\'d call."', '"I can do this part by Friday. The rest would have to wait."'];

  // [finding, source, link, how far it carries]
  const EVIDENCE = {
    hurst: ['Most people starting a business don\'t want it to get big. In a national survey of new U.S. owners, nearly three in four wanted a size they could manage themselves or with a few key people, and over half named things like being their own boss or flexible hours among their top two reasons.',
      'Hurst & Pugsley, Brookings Papers on Economic Activity, 2011', 'https://www.nber.org/system/files/working_papers/w17041/w17041.pdf', 'New owners of all kinds of business, asked at the start.'],
    wiklund: ['Across three studies over ten years, small business managers\' feelings about growing had more to do with things other than money. The biggest was worry about their people and losing the feel of a small place.',
      'Wiklund, Davidsson & Delmar, Entrepreneurship Theory and Practice, 2003', 'https://ideas.repec.org/a/sae/entthe/v27y2003i3p247-270.html', 'Small firms in general, not only shops.'],
    burlingham: ['A business writer profiled fourteen companies that turned down endless growth so they could be great at what they do, good to work for and good to their customers.',
      'Bo Burlingham, Small Giants', 'https://www.penguinrandomhouse.com/books/535902/small-giants-by-bo-burlingham/', 'Hand-picked success stories, so it shows the way exists, not how often it works.'],
    fauchart: ['Interviews with founders of 49 sports equipment firms found three kinds of founder: in it for the business, for a community they belong to, or for a cause. Which one they were shaped their early decisions about the firm.',
      'Fauchart & Gruber, Academy of Management Journal, 2011', 'https://infoscience.epfl.ch/record/151894', 'One industry and a small group. This is the closest research to "ways of being" an owner.'],
    wasserman: ['Among more than 6,000 U.S. startups, those where the founder kept more control were worth 17% to 22% less for each extra seat of power held. Getting big and staying in charge can pull against each other.',
      'Wasserman, Strategic Management Journal, 2017 (summary)', 'https://www.strategy-business.com/blog/For-Startups-Giving-Up-Control-Is-Key-to-Creating-Value?gko=5ad79', 'Investor-type startups, not Main Street shops. It matters if you plan to take on investors.'],
    founderceo: ['In a study of about 13,400 manufacturers, firms still run by their founder scored lowest on day-to-day management, and their managers tended to think they were doing better than they were. Growing usually means learning to manage, or hiring someone who can.',
      'Bennett, Lawrence & Sadun, NBER', 'https://www.nber.org/chapters/c13499', 'Factories with 50 or more workers, so only a hint for a store.'],
    managers: ['Interviews at 12 small companies found that as they grew and hired, many managers\' hours came down and their home life improved. The early years and the growth spurts were the hard part.',
      'Study of managers in growing small companies, 2024', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11292885/', 'Twenty people interviewed, so treat it as stories rather than odds.'],
    westhead: ['A survey of 354 Scottish firms compared first-time owners, owners who start one after another, and owners who run several at once. Those running several had more varied experience, more resources and better-looking growth prospects.',
      'Westhead, Ucbasaran, Wright & Binks, Small Business Economics, 2005', 'https://ideas.repec.org/a/kap/sbusec/v25y2005i2p109-132.html', 'It can\'t say whether running several made them stronger or stronger owners run several.'],
    lafontaine: ['Of about 2.3 million small retail businesses opened in Texas over 22 years, a quarter were opened by someone who had done it before, and only 8% by someone still running an earlier one. Having done it before helped the next one last longer, most of all in the same line of business.',
      'Lafontaine & Shaw, Journal of Labor Economics, 2016', 'https://www.nber.org/papers/w20312', 'Small retail, so it fits well.'],
    bizbuysell: ['Small businesses that sold for under $1 million in the summer of 2026 went for about 2.3 times their yearly cash flow on average. The middle retail sale was $272,500.',
      'BizBuySell Insight Report, Q3 2026', 'https://smallbiztrends.com/small-business-sales-fall-7-as-median-sale-prices-jump-17/', 'Only counts businesses that found a buyer on that site.'],
    bresnahan: ['A study of 202 separate small towns looked at how many of each business a town can support. One tire dealer needed about 500 people, and a plumber needed at least twice what a doctor or dentist did. With only one or two tire dealers in town, prices were higher; they fell until there were about three to five.',
      'Bresnahan & Reiss, Journal of Political Economy, 1991', 'https://www.its.caltech.edu/%7Emshum/gradio/papers/bresreiss_jpe.pdf', 'Small U.S. towns, so it fits well, but the numbers are from decades ago. It didn\'t find the same pattern for plumbers.'],
    highway: ['When California road builders already had most of their capacity tied up, they were about half as likely to bid on a new job, and new work cost them more to do.',
      'Jofre-Bonet & Pesendorfer, European Economic Review, 2000', 'https://econ.lse.ac.uk/staff/mpesend/papers/BiddingBehavior.pdf', 'Big highway contracts, not house calls. The way a full business thinks is similar.'],
    queue: ['In the basic math of waiting lines, a shop that is half busy keeps people about twice as long as the job itself takes. At 80% busy it is five times, and at 90% it is ten.',
      'John D. Cook, on server utilization', 'https://www.johndcook.com/blog/?p=1395', 'A simple model with one worker and random arrivals. The shape is right; your real numbers will differ.'],
    harkin: ['Across 138 experiments with nearly 20,000 people, checking progress toward a goal made people more likely to reach it, and more so when they wrote it down. That\'s why this screen asks you to check in every three months.',
      'Harkin et al., Psychological Bulletin, 2016', 'https://eprints.whiterose.ac.uk/id/eprint/91437/', 'Mostly health and personal goals.']
  };

  window.SSGoalsData = {PATHS, QUESTIONS, ENDINGS, LIMITS, AIMS, FULL, FULL_BY_PATH, KIND_NO, EVIDENCE, CHECKED};
})();
