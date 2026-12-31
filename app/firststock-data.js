// "Choosing what to sell": the questions, the ways to test, and the research behind them. Data only: firststock.js reads it.
// Same rules as the evidence base: ev = [finding in plain words, who found it, link, strength], and every link was opened
// and the finding checked on that page (Dec 26 2026). Strength: strong | some | thin | trade (advice from a company that
// sells to stores). The questions fit any shop that buys goods and sells them, so no example names a real store.
(function () {
  // must: a "no" here means leave the line alone; a "no" on the others is something to plan around.
  const QUESTIONS = [
    {
      id: 'know',
      t: 'Do you know it well?',
      good: 'You could name five items a fan would expect to see.',
      how: 'Write down those five items without looking anything up. If you can’t, spend a week with people who buy it.',
      no: 'You’d be relying on a vendor’s list. Find someone who knows it before you order.',
    },
    {
      id: 'like',
      t: 'Will you still like it in three years?',
      good: 'You already read about it for fun.',
      how: 'Think of the dullest part: unpacking, pricing and dusting it. Would you still want it around?',
      no: 'You can sell what you don’t love, but plan for someone on the team who does.',
    },
    {
      id: 'gap',
      t: 'Is it hard to buy near here?',
      good: 'Nobody within a normal drive sells it, or they carry only a little.',
      how: 'Visit every seller within a normal drive, and look at the big stores’ shelves too. Write down what they don’t have.',
      no: 'Someone already does this. You’d need a clear difference: more depth, better help or a different kind.',
    },
    {
      id: 'want',
      must: true,
      t: 'Do enough people here want it?',
      good: 'Strangers ask for it, drive for it or order it online.',
      how: 'Ask ten strangers who buy it where they get it now and what they spent last time. “Nobody sells it here” can also mean nobody wants it.',
      no: 'Not enough people want it, so knowing it well won’t save it.',
    },
    {
      id: 'back',
      t: 'Do buyers come back for more?',
      good: 'It has series, refills, seasons or collectors.',
      how: 'Ask buyers when they last bought it, and when they bought it before that.',
      no: 'Each sale needs a new customer, so it costs more to keep going.',
    },
    {
      id: 'pays',
      must: true,
      t: 'Does each sale leave you enough?',
      good: 'There is still a fair margin after shipping, and the price holds up online.',
      how: 'Take three items. Write the wholesale cost plus shipping, then the price people pay online. The difference is what you really keep.',
      no: 'If each sale leaves too little, selling more of it doesn’t help.',
    },
    {
      id: 'small',
      t: 'Can you start small?',
      good: 'The first order is small, or unsold stock can go back.',
      how: 'Ask the vendor for the opening minimum, the reorder minimum, and whether you can return what doesn’t sell.',
      no: 'A big first order is a bet. Look for another vendor, or share an order with another store.',
    },
  ];

  const TESTS = [
    ['pre', 'Take paid preorders'],
    ['table', 'A table at a market or event'],
    ['shelf', 'One shelf in a store that’s already open'],
    ['online', 'A few items listed online for local pickup'],
  ];

  const EVIDENCE = [
    [
      'People say they’ll buy more than they do: 15.3% of one group said they’d buy a computer within a year, and 5.7% did. So count sales and deposits, not compliments.',
      'Sun & Morwitz, 2010',
      'https://english.ckgsb.edu.cn/wp-content/uploads/2017/12/intention.pdf',
      'strong',
    ],
    [
      'Founders taught to treat a plan as a guess to test earned more on average, and changed course more often. Randomized trial, 116 startups.',
      'Camuffo and others, 2020',
      'https://cepr.org/voxeu/columns/scientific-approach-entrepreneurial-decision-making-evidence-randomised-control-trial',
      'strong',
    ],
    [
      'Early sales are a very good guide to later sales, and stores that act on them earn more. This comes from larger retailers.',
      'Fisher, Raman & McClelland',
      'https://hbswk.hbs.edu/item/rocket-science-retailing',
      'strong',
    ],
    [
      'Knowing the work helps a business succeed, but only a little (a correlation of about 0.10 across 70 samples). It helps most when the knowledge fits the job and the business is young.',
      'Unger and others, 2011',
      'https://ore.exeter.ac.uk/repository/handle/10036/4250',
      'strong',
    ],
    [
      'A town has to be big enough before one shop of a kind can last, and the size it takes depends on the trade. 202 small, isolated towns.',
      'Bresnahan & Reiss, 1991',
      'https://www.its.caltech.edu/%7Emshum/gradio/papers/bresreiss_jpe.pdf',
      'strong',
    ],
    [
      'A gap in what a town sells is a first step, not proof that a store belongs there.',
      'Oklahoma State University Extension',
      'https://extension.okstate.edu/fact-sheets/measuring-community-retail-activity',
      'some',
    ],
    [
      'New stores are told to order wide first, then reorder deeper once something sells.',
      'Faire, a wholesale marketplace',
      'https://www.faire.com/blog/for-retailers/webinar-recap-how-to-place-your-first-wholesale-orders-with-confidence',
      'trade',
    ],
    [
      'Never accept a vendor’s recommended list without checking it title by title.',
      'The Bookstore Training Group',
      'https://openingabookstore.com/bookstore-inventory/',
      'trade',
    ],
  ];

  const UNSURE = [
    'We found no study of small shops that compares ways of choosing a first product line.',
    'Keeping about 30% back for reorders is our rule of thumb. No study sets that number.',
    'Loving what you sell isn’t reliably tied to better results. Knowing it has steadier support.',
  ];

  window.SSFirstStock = { QUESTIONS, TESTS, EVIDENCE, UNSURE };
})();
