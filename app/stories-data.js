// Owner stories vs the evidence: what the textbook (MBA) view says, what real small owners found, what research shows,
// and where they agree or clash. Used by stories.js (#/stories), the training courses, the lessons and June.
//
// RULES for every entry (Christian, Dec 2 2026):
//   - Real, published, attributable sources only. Never invent an owner, a number or a quote.
//   - Paraphrase; quote only words that appear on the linked page.
//   - Say how strong the evidence is (strong | some | thin) and what we could NOT confirm.
//   - verdict: 'agree' (textbook and owners say the same), 'conflict' (they clash), 'depends' (both right, in different situations).
//   - Link each entry to the lessons (basics-data.js ids) and training courses (training.js ids) it backs up.
//   - Re-check sources when you add or change an entry and update `checked`.
// Veronica speaks for the textbook view, Augustus for the owners' (mentor ids from basics-data.js).
(function () {
  const CHECKED = '2026-12-02';
  const STORIES = {
    community: {
      only: ['bookstore'],
      ic: '📚',
      only: ['bookstore', 'retail'], // a store that sells goods Amazon sells too
      t: 'Can a small bookstore beat Amazon?',
      verdict: 'conflict',
      strength: 'some',
      courses: ['frontdesk', 'service'],
      lessons: [],
      tags: 'amazon online competition price community events bookseller recommend',
      mba: "Classic competitive strategy: a small store can't match a giant on price or selection, so it should expect to lose share, or find a niche.",
      owner:
        "The indies that came back stopped playing the price game. They became the place people meet, the person who knows what you'd like, and the room where the town gathers.",
      evidence:
        'Harvard Business School professor Ryan Raffaelli studied independent bookstores in 26 states, with hundreds of interviews. He found the ones that thrived did three things: Community (an authentic local anchor, "buy local" events), Curation (booksellers as trusted guides an algorithm can\'t copy) and Convening (book groups, story hours, music; several stores held over 500 events a year).',
      evSrc: [
        [
          'HBS Working Knowledge, Jan 21, 2020',
          'https://www.library.hbs.edu/working-knowledge/lessons-for-retailers-from-the-rebirth-of-indy-bookstores',
        ],
      ],
      story: {
        who: 'Ann Patchett and Karen Hayes',
        where: 'Parnassus Books, Nashville, Tennessee',
        what: "Nashville lost both of its big bookstores, Davis-Kidd in December 2010 and Borders in March 2011, though Patchett notes both had been profitable. Novelist Ann Patchett put up the money and Karen Hayes built and ran a 2,500-square-foot store that opened in November 2011. Asked why it worked, Patchett doesn't claim a formula: she lists her being an author, Karen's hard work, a brilliant staff, a city that loves independent things, and maybe luck.",
        src: [
          [
            'Ann Patchett, "The Bookstore Strikes Back", The Atlantic, Dec 2012 (reprinted by Lit Hub)',
            'https://lithub.com/the-bookstore-fights-back/',
          ],
        ],
      },
      forYou:
        'Don\'t try to be a cheaper Amazon. The greeting, the "you\'d love this one", the special order and the Saturday story hour are the business, not extras.',
      unsure: ["Raffaelli's count of stores before and after isn't on the article page; we left the numbers out."],
    },

    cashbuffer: {
      ic: '💵',
      t: 'How much cash should the store keep?',
      verdict: 'agree',
      strength: 'strong',
      courses: [],
      lessons: ['cash', 'loans'],
      tags: 'cash cushion reserve savings bank balance buffer emergency slow month winter',
      mba: 'Watch cash flow, not just profit. A profitable business can still fail if the bank account runs dry.',
      owner:
        'Owners say the same thing in plainer words: the slow month is what closes stores, so put something away in the good ones.',
      evidence:
        "The JPMorgan Chase Institute looked at 597,000 small businesses' bank accounts (2015 data). The median business held 27 days of cash buffer: enough to cover 27 days of outflows if no money came in. A quarter held fewer than 13 days. Retail was thinner than average, with a median of 19 days.",
      evSrc: [
        [
          'JPMorgan Chase Institute, "Cash Is King", Sept 2016',
          'https://www.jpmorganchase.com/institute/all-topics/business-growth-and-entrepreneurship/report-cash-flows-balances-and-buffer-days',
        ],
      ],
      story: null,
      forYou:
        "Count your own buffer days: cash in the bank divided by what goes out on an average day. Under 19 means you're thinner than the typical retailer. Build it in your busy season.",
      unsure: ["The data is from 2015, before the pandemic. We haven't found a newer study with the same method."],
    },

    goodjobs: {
      boss: true,
      ic: '🧑‍🤝‍🧑',
      t: 'Should you staff as lean as possible?',
      verdict: 'conflict',
      strength: 'some',
      courses: ['service', 'ordering', 'openclose'],
      lessons: ['hiring'],
      tags: 'staff staffing wages pay turnover hiring labor cost lean schedule',
      mba: 'Labor is usually the biggest controllable cost, so the standard playbook is to schedule as few hours as possible and pay market rate.',
      owner:
        'Owners who tried the opposite found that a calm, well-staffed floor sells more, loses less stock, and keeps people long enough to get good.',
      evidence:
        'MIT\'s Zeynep Ton found a direct link between stores with inventory problems and stores with high turnover and too few staff. Her "good jobs" approach: keep things simple, standardize and empower, cross-train, and staff with some slack so people have time to do the job well.',
      evSrc: [
        [
          'MIT Technology Review, "Working wonders", Feb 26, 2020',
          'https://www.technologyreview.com/2020/02/26/905934/working-wonders/',
        ],
      ],
      story: {
        who: 'Mud Bay',
        where: 'Pet supply stores (50+ locations), US Pacific Northwest',
        what: 'Mud Bay raised starting pay from $11.50 to $15.00 an hour. Turnover fell from almost 50% to 31%, and sales grew 70%. To be honest about the cost: its net margin slipped from 2.2% to 2.0% over the same stretch.',
        src: [
          [
            'MIT Technology Review, "Working wonders", Feb 26, 2020',
            'https://www.technologyreview.com/2020/02/26/905934/working-wonders/',
          ],
        ],
      },
      forYou:
        'Before cutting a shift, count what the cut hours were doing: greeting, checking in boxes, keeping the shelves full. The savings show up right away; the losses show up later and quieter.',
      unsure: [
        "Ton's examples are mostly larger chains (Mercadona, Costco, QuikTrip, Trader Joe's). We haven't found a study of one-location stores yet.",
      ],
    },

    planning: {
      ic: '🗺️',
      t: 'Do you need a full business plan before you open?',
      verdict: 'depends',
      strength: 'strong',
      courses: [],
      lessons: ['loans', 'help'],
      tags: 'business plan planning start opening launch new store forecast',
      mba: 'Write the plan: market, forecasts, budget, break-even. Lenders and investors expect it.',
      owner:
        'Many owners say they learned more in the first month open than in a year of planning, and that the plan was wrong by week two.',
      evidence:
        'A 2010 meta-analysis of studies on small firms (Brinckmann, Grichnik and Kapsa) found that planning does help performance, but how much depends on how new the business is and on the culture around it. The authors recommend planning and learning together, updating the plan as you go, instead of one big plan up front.',
      evSrc: [
        [
          'Journal of Business Venturing 25(1), 2010',
          'https://econpapers.repec.org/RePEc:eee:jbvent:v:25:y:2010:i:1:p:24-40',
        ],
      ],
      story: null,
      forYou:
        'Write a short plan, enough for a lender and to see your break-even. Then treat it as a draft: check it against real sales every month and change it.',
      unsure: ["The paper's summary doesn't say which way newness tips the result; we'd need the full paper for that."],
    },

    growth: {
      ic: '🌳',
      t: 'Should a good store always try to grow?',
      verdict: 'conflict',
      strength: 'thin',
      courses: [],
      lessons: ['loans', 'ownerpay'],
      tags: 'grow growth expand second location sell buyout scale bigger stay small',
      mba: 'Growth builds value. A healthy business should expand: more locations, more sales, an eventual sale.',
      owner:
        'Some of the most admired small companies chose to be great instead of big: they turned down growth that would have cost them control, quality or the life they wanted.',
      evidence:
        'Bo Burlingham\'s book "Small Giants" profiles 14 companies that passed up "the growth treadmill", including Zingerman\'s in Ann Arbor, Anchor Brewing, Righteous Babe Records and Clif Bar. These are case stories, not a study: we only hear from the ones that made it.',
      evSrc: [
        [
          'Bo Burlingham, Small Giants (Penguin)',
          'https://www.penguinrandomhouse.com/books/535902/small-giants-by-bo-burlingham/',
        ],
      ],
      story: {
        who: 'Gary Erickson',
        where: 'Clif Bar, California',
        what: 'In April 2000, Erickson turned down a $120 million offer from Quaker Oats and bought out his 50% co-owner for $60 million to keep the company independent. Twenty-two years later he and his wife sold it to Mondelez for $2.9 billion. Note the twist: Clif Bar did grow, and did sell. The lesson is choosing when and how, not "never grow".',
        src: [
          [
            'Bloomberg Law, June 22, 2022',
            'https://news.bloomberglaw.com/mergers-and-acquisitions/clif-bar-billionaires-reap-2-400-gain-by-rebuffing-early-buyout',
          ],
          ['Clif Bar (Wikipedia)', 'https://en.wikipedia.org/wiki/Clif_Bar'],
        ],
      },
      forYou:
        "Before a second location or a big loan, ask what you'd lose: your Saturdays, your say over what's on the shelf, the store's feel. Growth is a choice, not a duty.",
      unsure: [
        "Survivorship bias: stores that stayed small and closed don't get books written about them.",
        "Why Erickson said no is told in his own book, which we haven't checked yet.",
      ],
    },

    profitfirst: {
      ic: '🏦',
      t: 'Pay yourself first, or the bills first?',
      verdict: 'conflict',
      strength: 'thin',
      courses: [],
      lessons: ['ownerpay', 'cash', 'incometax'],
      tags: 'profit first owner pay draw yourself bank accounts budget spending',
      mba: 'Sales minus expenses equals profit. Profit is whatever is left at the end of the period.',
      owner:
        "Mike Michalowicz, a business owner turned author, flipped it: sales minus profit equals expenses. Set the owner's share aside the day money comes in, and run the store on the rest.",
      evidence:
        "Both formulas are the same arithmetic; the clash is about habit. Michalowicz's reason is Parkinson's law: spending grows to match the money you can see. We have not found an independent study that tests Profit First.",
      evSrc: [
        [
          'Mike Michalowicz, "Take Your Profit First, Always", 2014',
          'https://mikemichalowicz.com/take-profit-first-always/',
        ],
      ],
      story: {
        who: 'Mike Michalowicz',
        where: 'Author of Profit First',
        what: 'He describes running his own companies by "bank balance accounting": looking at the balance and spending as if all of it were his to use, and coming up short. Profit First is the system he built after.',
        src: [['Take Your Profit First, Always', 'https://mikemichalowicz.com/take-profit-first-always/']],
      },
      forYou:
        "Even a small automatic transfer for yourself and for taxes, each time sales come in, beats waiting to see what's left. The Owner pay screen shows a safe amount.",
      unsure: [
        "His figure that 21 of 28 million US small businesses live check to check comes from his own site; we couldn't trace the source.",
      ],
    },

    regulars: {
      ic: '🤝',
      t: 'Keep the customers you have, or chase new ones?',
      verdict: 'agree',
      strength: 'some',
      courses: ['service', 'specialorders', 'frontdesk'],
      lessons: ['shrink'],
      tags: 'regulars loyalty retention repeat customers rewards new customers marketing',
      mba: 'Retention is cheaper than acquisition. Small gains in keeping customers make large gains in profit.',
      owner:
        'Owners would put it as: know your regulars by name, remember what they asked for, and call when it comes in.',
      evidence:
        'The direction holds, but the famous "5% more customers kept, 25% more profit" (Bain) has no published data behind it. What is measured: at a German bank, customers who came by referral were worth 16% to 25% more over time and more likely to stay (Schmitt, Skiera & Van den Bulte, 2011), and store loyalty programs raised members\' spending about 5% (Leenheer et al., 2002), most among occasional buyers.',
      evSrc: [
        [
          'Schmitt, Skiera & Van den Bulte (2011), Wharton summary',
          'https://knowledge.wharton.upenn.edu/article/turning-social-capital-into-economic-capital-straight-talk-about-word-of-mouth-marketing/',
        ],
        ['Leenheer et al., Tilburg CentER (2002)', 'https://core.ac.uk/download/420778285.pdf'],
      ],
      story: null,
      forYou:
        'Special orders, a remembered name and a "your book is here" text are your retention program. Fig Rewards just keeps count.',
      unsure: [
        'Studies are from a bank and supermarkets, not bookstores. Keeping regulars clearly helps; the exact size for a bookstore is unknown.',
      ],
    },
  };
  Object.keys(STORIES).forEach(k => {
    STORIES[k].id = k;
    STORIES[k].checked = STORIES[k].checked || CHECKED;
  });
  const VERDICT = {
    agree: ['Textbook and owners agree', 'calm'],
    conflict: ['Textbook and owners clash', 'amber'],
    depends: ['Both right, in different cases', 'grey'],
  };
  const STRENGTH = { strong: 'Strong evidence', some: 'Some evidence', thin: 'Thin evidence: stories, not studies' };
  window.SSStories = { stories: STORIES, verdict: VERDICT, strength: STRENGTH, checked: CHECKED };
})();
