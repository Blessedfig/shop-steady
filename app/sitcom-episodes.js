// Generated from the episode list, then edited by hand: the other lessons in "How business works", each built on a
// classic sitcom setup (the trope shows on the slate). Same fields as sitcom-data.js. Stories and jokes are original.
(function(){
  const D = window.SSSitcomData; if (!D) return;
  Object.assign(D.SCENES, {
    "lesson:structure": {
      "ep": "Two Pockets",
      "trope": "The bet",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-structure-1",
          "say": [
            [
              "roscoe",
              "Walt, if a customer sued the shop tomorrow, could they take your house?",
              30
            ],
            [
              "walt",
              "I'm an LLC. I'm safe.",
              70
            ],
            [
              "roscoe",
              "Not if you keep doing that with the money, you're not.",
              30
            ]
          ],
          "numbers": {
            "head": "Keeping the LLC alive costs $25 a year. One customer injury claim averages $45,000.",
            "rows": [
              [
                "good",
                "Wisconsin LLC annual report, filed online",
                25
              ],
              [
                "bad",
                "Average customer slip-and-fall claim, which can reach your house if the LLC wall fails",
                45000
              ]
            ],
            "note": "The LLC wall only holds if the business has its own bank account and its own records, and its annual report is filed.",
            "wi": true,
            "src": [
              [
                "The Hartford small-business claims study, Dec 2025",
                "https://www.insurancejournal.com/news/national/2025/12/10/850545.htm"
              ],
              [
                "Wisconsin DFI: LLC annual reports",
                "https://www.wdfi.org/corporations/"
              ]
            ]
          },
          "learn": "Keep one bank account that only the business uses. Mixing money is how owners lose the protection their LLC gives them.",
          "step": 2
        },
        {
          "at": "steps",
          "title": "The bet",
          "art": "sitcom-structure-2",
          "say": [
            [
              "june",
              "Five bucks: what kind of business are you, on paper?",
              35
            ],
            [
              "walt",
              "Easy. Wisconsin!",
              65
            ],
            [
              "sam",
              "Wait... does it change what we pay in taxes?",
              50
            ]
          ],
          "learn": "Know what you are (it's on your state filing), and file the LLC's annual report every year. Missing it can end the LLC.",
          "step": 3
        }
      ],
      "roscoe": {
        "q": "Mix the money, or keep it separate?",
        "cut": {
          "t": "Shop A mixes it",
          "gain": "Convenient: one card, one account, no transfers.",
          "cost": "If the store is ever sued, a judge can treat the store and the owner as the same person and reach the house and savings. Taxes get messier too."
        },
        "keep": {
          "t": "Shop B keeps it separate",
          "gain": "The LLC wall holds, the books are clean, and an accountant costs less.",
          "cost": "A transfer when you pay yourself. That's it."
        },
        "speech": "I've met a lot of owners who said \"it's all my money anyway.\" I represented some of them. In court. The wall only works if you stop climbing over it."
      }
    },
    "lesson:licenses": {
      "ep": "The Sign",
      "trope": "The surprise inspection",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-licenses-1",
          "say": [
            [
              "roscoe",
              "Did the city say yes to that sign, Walt?",
              35
            ],
            [
              "walt",
              "There's a yes for signs?",
              62
            ],
            [
              "roscoe",
              "For signs, sales, remodels... and a fine for each one you skip.",
              35
            ]
          ],
          "numbers": {
            "head": "A phone call to the city costs nothing. Redoing work they never approved can cost thousands.",
            "rows": [
              [
                "good",
                "Calling the city clerk first",
                0
              ],
              [
                "bad",
                "Taking down and remaking a $1,500 sign the city never approved",
                1500
              ]
            ],
            "note": "Example. Fees and fines differ by city: ask your clerk what your shop needs before any sign, remodel or sidewalk sale."
          },
          "learn": "Before any sign, remodel or sidewalk sale, ask the city first. It's a phone call now, or a fine and a ladder later.",
          "step": 3
        },
        {
          "at": "steps",
          "title": "Sam makes a call",
          "art": "sitcom-licenses-2",
          "say": [
            [
              "sam",
              "Hi! What licenses does a shop on Main Street need?",
              35
            ],
            [
              "june",
              "He called the clerk himself. One call can save a fine.",
              70
            ]
          ],
          "learn": "Call the city clerk: \"I run a retail shop at [address]. What do I need?\" Write down the answer, the date and who told you.",
          "step": 2
        }
      ],
      "roscoe": {
        "q": "Hang it now, or ask first?",
        "cut": {
          "t": "Shop A just does it",
          "gain": "Saves a phone call and maybe a fee.",
          "cost": "Back fees, fines, a sign that has to come down, and a city office that remembers your name for the wrong reason."
        },
        "keep": {
          "t": "Shop B asks first",
          "gain": "A written yes, a name to point to, and a clerk who now knows you as the shop that asks.",
          "cost": "One phone call and sometimes a small fee."
        },
        "speech": "Look, I love a shortcut. I have personally investigated every shortcut in this county. They all end at the same desk, and the lady at that desk does not laugh. Call first."
      }
    },
    "lesson:salestax": {
      "ep": "The Envelope",
      "trope": "The secret everybody already knows",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-salestax-1",
          "say": [
            [
              "walt",
              "Found money! A whole envelope of it.",
              30
            ],
            [
              "margot",
              "That's not yours, Walt. You just collected it.",
              68
            ],
            [
              "walt",
              "Then whose is it? And when do they want it?",
              30
            ]
          ],
          "numbers": {
            "head": "A shop selling $200,000 a year holds about $11,000 of the state's money. Paying one quarter late costs over $400.",
            "rows": [
              [
                "plain",
                "Sales tax collected in a year (5.5% on $200,000 of sales)",
                11000
              ],
              [
                "bad",
                "One quarter ($2,750) paid 6 months late: 18% interest plus the 6.5% collection fee",
                427
              ],
              [
                "good",
                "A weekly transfer to a tax-only account",
                0
              ]
            ],
            "note": "Example using Wisconsin's 5% state rate plus a 0.5% county tax. Interest and the collection fee are from the Wisconsin DOR.",
            "wi": true,
            "src": [
              [
                "Wisconsin DOR: interest and fees on late tax",
                "https://revenue.wi.gov/pages/faqs/ise-delinq.aspx"
              ]
            ]
          },
          "learn": "Sales tax is never your money: you only hold it for the state. Spend it and you've borrowed from the one lender that never forgets.",
          "step": 3
        },
        {
          "at": "steps",
          "title": "The chore chart",
          "art": "sitcom-salestax-2",
          "say": [
            [
              "margot",
              "Most shops that owe the state never meant to. They just spent it.",
              30
            ],
            [
              "sam",
              "How do you stop spending money that's right there?",
              68
            ]
          ],
          "learn": "Move the sales tax out of spending money every week. Then filing is a transfer, not a scramble.",
          "step": 3
        }
      ],
      "roscoe": {
        "q": "Spend it now, or set it aside?",
        "cut": {
          "t": "Shop A spends it",
          "gain": "Feels like extra cash in a slow month.",
          "cost": "When the return is due the money is gone, plus penalties and interest. Unpaid sales tax can follow the owner personally, even through an LLC."
        },
        "keep": {
          "t": "Shop B sweeps it weekly",
          "gain": "Returns are boring, on time, and paid in full.",
          "cost": "Less cash that looks spendable. It never was."
        },
        "speech": "Every instinct I have says \"it's a loan, you'll pay it back.\" I know. I've said it. Sales tax is the state's money in your drawer, and the state has more lawyers than I do."
      }
    },
    "lesson:property": {
      "ep": "Page Forty",
      "trope": "The misunderstanding",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-property-1",
          "say": [
            [
              "roscoe",
              "Page forty. Who pays when the furnace dies?",
              30
            ],
            [
              "walt",
              "The landlord. Obviously.",
              50
            ],
            [
              "roscoe",
              "Read page forty again. It might be you.",
              30
            ]
          ],
          "numbers": {
            "head": "Under a triple-net lease, a dead furnace can be your $7,000 bill.",
            "rows": [
              [
                "bad",
                "Replacing the furnace yourself under a triple-net lease",
                7000
              ],
              [
                "good",
                "Asking for a repair cap or landlord-paid furnace before you sign",
                0
              ]
            ],
            "note": "Example. Your lease decides who pays for the roof, heat and plumbing. Find that section before you sign or renew."
          },
          "learn": "Find four things in your lease: the rent type, the end date, the renewal rule, and who repairs the roof, heat and plumbing.",
          "step": 1
        },
        {
          "at": "steps",
          "title": "The den",
          "art": "sitcom-property-2",
          "cap": "Augustus owned a building once. He has thoughts.",
          "say": [
            [
              "augustus",
              "I bought my first building in 1962. Best and worst thing I ever did.",
              70
            ],
            [
              "walt",
              "Should I buy mine, or keep renting?",
              30
            ]
          ],
          "learn": "Put the lease end date, or the property tax due dates, in the calendar six months ahead.",
          "step": 4
        }
      ]
    },
    "lesson:cash": {
      "ep": "Snowed In",
      "trope": "The bottle episode: stuck in one room",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-cash-1",
          "say": [
            [
              "walt",
              "Three days snowed in. Good thing I've set Saturday cash aside since June.",
              25
            ],
            [
              "june",
              "That habit just paid the rent. Let's make it automatic.",
              50
            ],
            [
              "sam",
              "What habit? Can I have one?",
              75
            ]
          ],
          "numbers": {
            "head": "Saving $155 a week builds a month of breathing room in a year. Borrowing it instead costs about $1,200.",
            "rows": [
              [
                "plain",
                "One month of fixed costs for an example shop",
                8000
              ],
              [
                "good",
                "Saved in a year at $155 a week",
                8060
              ],
              [
                "bad",
                "Interest to borrow $8,000 for 3 months at 60% a year",
                1200
              ]
            ],
            "note": "Example. Fixed costs are rent, utilities, insurance and loan payments: what you owe even in a month with no sales."
          },
          "learn": "Half of small businesses hold less than a month of cash. A cushion of one month's fixed costs buys time.",
          "step": 3
        },
        {
          "at": "steps",
          "title": "The gauge",
          "art": "sitcom-cash-2",
          "say": [
            [
              "margot",
              "You can be profitable and still run out of money. Happens every winter.",
              25
            ],
            [
              "walt",
              "How? We made money this year!",
              65
            ]
          ],
          "learn": "Check \"left over this month\" every week, and set a small automatic weekly transfer to the cushion.",
          "step": 4
        }
      ]
    },
    "lesson:loans": {
      "ep": "Thirty Grand by Friday",
      "trope": "The get-rich-quick scheme",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-loans-1",
          "say": [
            [
              "walt",
              "Thirty grand by Friday. They just take a little off every sale. Neighborly.",
              30
            ],
            [
              "margot",
              "Walt, that \"little\" might cost you 60% a year.",
              70
            ],
            [
              "walt",
              "Sixty? How do I tell?",
              30
            ]
          ],
          "numbers": {
            "head": "Same $30,000, same 6 months: a cash advance can cost 12 times what a microloan does.",
            "rows": [
              [
                "bad",
                "Cash advance, paid back at 1.35 times what you borrowed",
                10500
              ],
              [
                "good",
                "Microloan at 10% a year, paid back over the same 6 months",
                880
              ]
            ],
            "note": "Example. SBA microloans usually run 8% to 13% a year. A cash advance shows a fee instead of a rate, so turn it into a yearly rate before you sign.",
            "src": [
              [
                "SBA: microloans",
                "https://www.sba.gov/funding-programs/loans/microloans"
              ]
            ]
          },
          "learn": "The yearly rate, not the payment, tells you what money costs. Work it out with the slider before you sign.",
          "step": 2
        },
        {
          "at": "steps",
          "title": "The den",
          "art": "sitcom-loans-2",
          "say": [
            [
              "augustus",
              "My best loan, I almost refused. My worst, I said yes to in a minute.",
              70
            ],
            [
              "walt",
              "How do you tell them apart?",
              30
            ]
          ],
          "learn": "Before you take an advance, ask the SBDC or WWBIC (both free). A microloan may cost far less.",
          "step": 5
        }
      ]
    },
    "lesson:writeoffs": {
      "ep": "It's a Write-Off",
      "trope": "The scheme that backfires",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-writeoffs-1",
          "say": [
            [
              "walt",
              "It's a write-off. So it's basically free.",
              25
            ],
            [
              "june",
              "A $100 write-off still costs you about $60.",
              70
            ],
            [
              "sam",
              "Then what does a write-off actually save?",
              50
            ]
          ],
          "numbers": {
            "head": "A $100 write-off saves you about $41. The other $59 is still yours to pay.",
            "rows": [
              [
                "good",
                "Tax saved on a $100 business expense",
                41
              ],
              [
                "bad",
                "What the $100 still costs you",
                59
              ]
            ],
            "note": "Example for a single-member LLC owner: 22% federal income tax, about 5.3% Wisconsin and the 15.3% self-employment tax. Your rates may differ.",
            "wi": true,
            "src": [
              [
                "IRS: self-employment tax",
                "https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes"
              ]
            ]
          },
          "learn": "A write-off saves your tax rate on the cost, not the cost: a $100 expense still costs about $60. Only spend because the store needs it.",
          "step": 3
        },
        {
          "at": "steps",
          "title": "Snap it",
          "art": "sitcom-writeoffs-2",
          "say": [
            [
              "june",
              "A lost receipt can turn a write-off into a bill.",
              30
            ],
            [
              "sam",
              "So what do I keep? Everything? My lunch?",
              65
            ]
          ],
          "learn": "Log every business expense with a photo of the receipt the day you pay, and write the business reason on anything that could look personal.",
          "step": 1
        }
      ],
      "roscoe": {
        "q": "Run it through the store, or keep it personal?",
        "cut": {
          "t": "Shop A runs personal costs through",
          "gain": "A smaller tax bill this year.",
          "cost": "In an audit it all comes back: the tax, a 20% penalty, interest, and every other receipt now looks suspicious."
        },
        "keep": {
          "t": "Shop B keeps it clean",
          "gain": "An audit is a boring afternoon, and the real write-offs hold up.",
          "cost": "You pay full price for your own TV."
        },
        "speech": "Look, I know a guy who wrote off his boat as a \"floating office.\" I also know where he is now. He's fine. He's just very, very poor. Keep it clean."
      }
    },
    "lesson:incometax": {
      "ep": "April",
      "trope": "The ticking clock",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-incometax-1",
          "say": [
            [
              "walt",
              "Who takes the tax out of the owner's pay?",
              30
            ],
            [
              "june",
              "Nobody. And April remembers.",
              70
            ],
            [
              "walt",
              "So what happens in April?",
              30
            ]
          ],
          "numbers": {
            "head": "Paying a $15,000 tax bill all in April instead of four times a year can add a penalty of about $650.",
            "rows": [
              [
                "plain",
                "Each of four quarterly payments",
                3750
              ],
              [
                "bad",
                "Underpayment penalty if it is all paid in April",
                650
              ]
            ],
            "note": "Example. The IRS charges interest-style penalties on late estimated tax, about 7% a year in recent years.",
            "src": [
              [
                "IRS: estimated taxes",
                "https://www.irs.gov/businesses/small-businesses-self-employed/estimated-taxes"
              ]
            ]
          },
          "learn": "Nobody withholds tax from an owner. Pay four times a year, or April brings a big bill plus a penalty.",
          "step": 3
        },
        {
          "at": "steps",
          "title": "The monster",
          "art": "sitcom-incometax-2",
          "say": [
            [
              "margot",
              "Four dates a year, and April stops being scary.",
              35
            ],
            [
              "walt",
              "Which four? And how much each time?",
              72
            ]
          ],
          "learn": "Take last year's total tax, divide by four, and pay on April 15, June 15, September 15 and January 15. Save each confirmation.",
          "step": 2
        }
      ],
      "roscoe": {
        "q": "Pay quarterly, or settle up in April?",
        "cut": {
          "t": "Shop A waits for April",
          "gain": "Keeps the cash longer.",
          "cost": "One huge bill, an underpayment penalty, and a cash crunch in the slowest season."
        },
        "keep": {
          "t": "Shop B pays four times",
          "gain": "No penalty, no surprise, and April is just paperwork.",
          "cost": "Four small payments a year."
        },
        "speech": "Every April I get calls from people who \"forgot.\" Nobody forgets. They hoped. Hope is not a payment schedule."
      }
    },
    "lesson:ownerpay": {
      "ep": "The Intervention",
      "trope": "The intervention",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-ownerpay-1",
          "say": [
            [
              "sam",
              "He hasn't paid himself since spring.",
              35
            ],
            [
              "june",
              "No pay since spring? That's not a business, Walt. That's an expensive hobby.",
              72
            ]
          ],
          "numbers": {
            "head": "$5,000 into a SEP-IRA saves about $1,350 in tax now and can grow to about $19,000.",
            "rows": [
              [
                "plain",
                "Put in this year",
                5000
              ],
              [
                "good",
                "Income tax saved this year",
                1350
              ],
              [
                "good",
                "What it can grow to in 20 years at 7% a year",
                19348
              ]
            ],
            "note": "Example at a 27% income tax rate. Growth is not guaranteed.",
            "src": [
              [
                "IRS: SEP plans",
                "https://www.irs.gov/retirement-plans/plan-sponsor/simplified-employee-pension-plan-sep"
              ]
            ]
          },
          "learn": "A set draw shows what the store really earns. Pick a draw amount and a day, like every other Friday.",
          "step": 1
        },
        {
          "at": "steps",
          "title": "The den",
          "art": "sitcom-ownerpay-2",
          "say": [
            [
              "augustus",
              "The store will eat everything you feed it, Walt.",
              70
            ],
            [
              "walt",
              "So how much do I take? And when?",
              30
            ]
          ],
          "learn": "Open an IRA or SEP-IRA and set a small monthly contribution.",
          "step": 2
        }
      ]
    },
    "lesson:theft": {
      "ep": "The Case of the Empty Shelf",
      "trope": "The whodunit: everyone is a suspect",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-theft-1",
          "say": [
            [
              "sam",
              "The whole shelf. Gone. Whoever it was, they stood right where I'm standing.",
              30
            ],
            [
              "june",
              "Then do the next hour in the right order, or insurance won't pay.",
              72
            ]
          ],
          "numbers": {
            "head": "Same theft, same $3,000 of stock: the police report decides whether insurance pays.",
            "rows": [
              [
                "good",
                "Insurance pays, with a police report and a list at cost",
                2500
              ],
              [
                "bad",
                "Insurance pays, with no report and no list",
                0
              ]
            ],
            "note": "Example with a $500 deductible. Most policies need a police report for theft; check yours."
          },
          "learn": "Police report first, then photos and a list at cost, then your agent the same day. The order decides what insurance and taxes count.",
          "step": 1
        }
      ],
      "roscoe": {
        "q": "File the report, or just eat the loss?",
        "cut": {
          "t": "Shop A skips the paperwork",
          "gain": "Saves an afternoon and an awkward call.",
          "cost": "No report, no claim, and the IRS can refuse the write-off for an insured loss you never claimed."
        },
        "keep": {
          "t": "Shop B files everything",
          "gain": "Insurance pays what it covers, the rest is a write-off, and the police know the pattern.",
          "cost": "An afternoon of forms."
        },
        "speech": "You know who loves a theft with no police report? The thief. And me, because then I get to explain to you why nobody's paying."
      }
    },
    "lesson:shrink": {
      "ep": "We've Been Robbed!",
      "trope": "Jumping to conclusions",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-shrink-1",
          "say": [
            [
              "sam",
              "Forty books, gone. I think we've been robbed.",
              28
            ],
            [
              "walt",
              "Or the box never came. Most missing stock isn't stolen.",
              52
            ],
            [
              "sam",
              "Then where does it go?",
              28
            ]
          ],
          "numbers": {
            "head": "Over a quarter of missing stock is paperwork and vendor mistakes, not thieves.",
            "unit": "%",
            "rows": [
              [
                "plain",
                "Shoplifting and outside theft",
                36.5
              ],
              [
                "plain",
                "Employee theft",
                30.0
              ],
              [
                "plain",
                "Paperwork and counting errors",
                21.3
              ],
              [
                "plain",
                "Vendor fraud or mistakes",
                5.4
              ],
              [
                "plain",
                "Unknown",
                6.8
              ]
            ],
            "note": "Share of retail inventory loss by cause, from the National Retail Federation's 2017 survey.",
            "src": [
              [
                "NRF National Retail Security Survey 2017",
                "https://nrf.com/research/national-retail-security-survey-2017"
              ]
            ]
          },
          "learn": "Shrink is theft plus counting mistakes, and you can fix both. Check every delivery against the packing slip before shelving.",
          "step": 1
        },
        {
          "at": "steps",
          "title": "Hi, welcome in!",
          "art": "sitcom-shrink-2",
          "say": [
            [
              "sam",
              "Hi! Welcome in!",
              74
            ],
            [
              "june",
              "One hello at the door stops a lot of shoplifting. Want to know why?",
              50
            ]
          ],
          "learn": "Keep the counter where you can see the door and greet everyone who comes in. Count one section a week.",
          "step": 4
        }
      ]
    },
    "lesson:disaster": {
      "ep": "Blackout",
      "trope": "The blackout",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-disaster-1",
          "say": [
            [
              "roscoe",
              "Lights out, and nobody knows where the breaker is.",
              32
            ],
            [
              "margot",
              "Or the water shut-off. Or the extinguisher.",
              62
            ],
            [
              "walt",
              "Behind the furnace. Which helps nobody when I'm in Wausau.",
              50
            ]
          ],
          "numbers": {
            "head": "A 20-minute shelf video can be worth $30,000 at claim time.",
            "rows": [
              [
                "good",
                "Claim with a video of every shelf ($60,000 of stock)",
                59500
              ],
              [
                "bad",
                "Claim if you can only list half of it from memory",
                29500
              ]
            ],
            "note": "Example with a $500 deductible. Insurance pays for what you can show you had."
          },
          "learn": "Show everyone the exits, the fire extinguisher, and the power and water shut-offs, before the night you need them.",
          "step": 4
        },
        {
          "at": "steps",
          "title": "Press play",
          "art": "sitcom-disaster-2",
          "say": [
            [
              "june",
              "After a fire, insurance asks for a list of everything you owned.",
              30
            ],
            [
              "sam",
              "From memory? I can't remember lunch!",
              65
            ]
          ],
          "learn": "Record a video of every shelf, fixture and the back room each year. If insurance ever asks, you press play.",
          "step": 1
        }
      ]
    },
    "lesson:contracts": {
      "ep": "Don't Sign That",
      "trope": "Racing to stop it",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-contracts-1",
          "say": [
            [
              "roscoe",
              "Don't. Sign. That.",
              30
            ],
            [
              "walt",
              "It's a coffee machine lease.",
              60
            ],
            [
              "roscoe",
              "Five years, auto-renew, and your house on the line. Find the way out first.",
              30
            ]
          ],
          "numbers": {
            "head": "Miss the cancel date on an $89-a-month lease and it can cost you four extra years.",
            "rows": [
              [
                "good",
                "Cancelled on time after year one",
                1068
              ],
              [
                "bad",
                "Auto-renewed for five years",
                5340
              ]
            ],
            "note": "Example. Find the cancel and renewal section first and put the cancel-by date on the calendar."
          },
          "learn": "Read the cancel and renewal section first, put the cancel-by date in the calendar, and cross out a personal guarantee you don't want.",
          "step": 1
        }
      ],
      "roscoe": {
        "q": "Sign it fast, or read it first?",
        "cut": {
          "t": "Shop A signs fast",
          "gain": "Done in a minute; the salesperson is happy.",
          "cost": "Auto-renewals you can't escape, a personal guarantee on your house, and fees nobody mentioned."
        },
        "keep": {
          "t": "Shop B reads the cancel section first",
          "gain": "Knows the way out before going in, signs as the LLC, keeps a copy.",
          "cost": "Ten minutes and one awkward \"let me read this.\""
        },
        "speech": "Every contract has a door in and a door out. The salesman shows you the door in. I'm the guy who finds the door out. Read that part first. Then you won't need me. That's the dream, Walt. Me, unemployed."
      }
    },
    "lesson:records": {
      "ep": "The Audit",
      "trope": "The practice run",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-records-1",
          "say": [
            [
              "margot",
              "If the state asked for March's receipts today, could you find them?",
              30
            ],
            [
              "walt",
              "It's a very organized shoebox.",
              68
            ],
            [
              "margot",
              "No receipt can mean the tax plus a 20% penalty.",
              30
            ]
          ],
          "numbers": {
            "head": "If $4,000 of expenses can't be proven, you can owe about $1,900.",
            "rows": [
              [
                "bad",
                "Tax plus the 20% accuracy penalty on $4,000 you can't prove",
                1920
              ],
              [
                "good",
                "Snapping each receipt the day you pay",
                0
              ]
            ],
            "note": "Example at a combined 40% tax rate. Interest can be added on top.",
            "src": [
              [
                "IRS: accuracy-related penalty",
                "https://www.irs.gov/payments/accuracy-related-penalty"
              ]
            ]
          },
          "learn": "An audit is just a request for proof. With receipts it's a boring afternoon; without them it's tax plus a 20% penalty.",
          "step": 1
        },
        {
          "at": "steps",
          "title": "The shoebox retires",
          "art": "sitcom-records-2",
          "say": [
            [
              "june",
              "Ten seconds a receipt now, or a lost weekend at tax time.",
              35
            ],
            [
              "walt",
              "Ten seconds? Show me.",
              72
            ]
          ],
          "learn": "Bring old papers into Business records once, keep business and personal money separate, and keep tax returns forever.",
          "step": 2
        }
      ]
    },
    "lesson:rulechange": {
      "ep": "Three Futures",
      "trope": "The fortune teller",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-rulechange-1",
          "say": [
            [
              "walt",
              "The radio says wages might go up. Or down. Or sideways.",
              30
            ],
            [
              "augustus",
              "Then don't guess, Walt. Run all three. Guessing is for the radio.",
              60
            ],
            [
              "sam",
              "Can the app do sideways?",
              45
            ]
          ],
          "numbers": {
            "head": "A $15 minimum on 40 staff hours a week, from $13 today: about $4,550 more a year. Known early, it is a plan instead of a shock.",
            "rows": [
              [
                "plain",
                "Wages: $2 more an hour, 40 hours a week, 52 weeks",
                4160
              ],
              [
                "plain",
                "Payroll taxes and workers' comp on the extra",
                389
              ],
              [
                "bad",
                "Extra sales needed to cover it at a 42% margin",
                10831
              ]
            ],
            "note": "Example only, not a prediction. 7.65% Social Security and Medicare and workers' comp at about $1 per $100 of pay; unemployment taxes are usually already capped. Try your own numbers in If the rules change.",
            "src": [
              [
                "Wisconsin DWD: minimum wage",
                "https://dwd.wisconsin.gov/er/laborstandards/minimumwage.htm"
              ]
            ]
          },
          "learn": "Try a few futures on your own numbers before the vote, then write down the one number that matters: the extra sales it would take.",
          "step": 1
        }
      ]
    },
    "lesson:hiring": {
      "ep": "Sam's First Day",
      "trope": "The new kid's first day",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-hiring-1",
          "say": [
            [
              "walt",
              "She's good. Her grandma ran the bakery for thirty years.",
              25
            ],
            [
              "june",
              "Good pick. Forms first, though. A hire costs more than the wage.",
              55
            ],
            [
              "sam",
              "More than the wage? How much more?",
              50
            ]
          ],
          "numbers": {
            "head": "A $19,500-a-year part-timer costs about $2,200 more than the wage. Skipping workers' comp can cost far more.",
            "rows": [
              [
                "plain",
                "Wages: $15 an hour, 25 hours a week",
                19500
              ],
              [
                "plain",
                "Employer taxes and workers' comp on top",
                2156
              ],
              [
                "bad",
                "Average workers' comp claim, which you pay yourself if uninsured",
                47316
              ]
            ],
            "note": "Example: 7.65% Social Security and Medicare, federal and Wisconsin unemployment tax, and workers' comp at about $1 per $100 of pay.",
            "wi": true,
            "src": [
              [
                "National Safety Council: workers' comp costs",
                "https://injuryfacts.nsc.org/work/costs/workers-compensation-costs/"
              ]
            ]
          },
          "learn": "The day you hire, you take on workers' comp, unemployment insurance and payroll taxes. Get workers' comp before the first shift.",
          "step": 1
        }
      ],
      "roscoe": {
        "q": "Pay cash under the table, or run payroll?",
        "cut": {
          "t": "Shop A pays cash",
          "gain": "No forms and no payroll taxes, for now.",
          "cost": "If the kid gets hurt there's no workers' comp, so the owner pays the hospital. Back taxes, penalties, and a very interested state."
        },
        "keep": {
          "t": "Shop B runs payroll",
          "gain": "The worker is covered, the costs are write-offs, and the owner sleeps.",
          "cost": "The forms, payroll taxes and a comp policy."
        },
        "speech": "Cash under the table works great right up until somebody falls off a ladder. Then it's the most expensive kid you ever met. Do the forms. Protect the kid. Protect you."
      }
    },
    "lesson:help": {
      "ep": "Walt Asks for Directions",
      "trope": "Too proud to ask",
      "scenes": [
        {
          "at": "now",
          "title": "Cold open",
          "art": "sitcom-help-1",
          "say": [
            [
              "walt",
              "Ed says the SBDC lady fixed his loan. Free.",
              30
            ],
            [
              "june",
              "Ed's right. Wisconsin pays experts to help shops like yours.",
              68
            ],
            [
              "walt",
              "Then I'm calling before Ed takes all the appointments.",
              30
            ]
          ],
          "numbers": {
            "head": "Five hours with a business consultant can run $750. The same help from the SBDC is free.",
            "rows": [
              [
                "bad",
                "5 hours with a private consultant at $150 an hour",
                750
              ],
              [
                "good",
                "5 hours with the Wisconsin SBDC",
                0
              ]
            ],
            "note": "Example consultant rate. The Wisconsin Small Business Development Center offers no-cost one-on-one advising.",
            "wi": true,
            "src": [
              [
                "Wisconsin SBDC",
                "https://wisconsinsbdc.org/"
              ]
            ]
          },
          "learn": "Wisconsin has free business help most owners never use. Book a free session with the SBDC and bring your numbers from this app.",
          "step": 1
        }
      ]
    }
  });
})();
