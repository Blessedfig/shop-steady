// "When to break this rule" for the lessons written in other files (Christian, Dec 22 2026: "for every rule, I would
// almost do a counter rule when it's not okay, when it's time to not do that one plan. Like an alternative").
//   counter  [[when the rule is wrong, what to do instead], ...]
//   firm     the part that never bends (law, safety, honesty); basics.js shows it first on the card
// These are plain reasoning from each lesson's own text, not new research, so they carry no numbers or laws the lesson
// doesn't already have (the one addition is 988, the national crisis line). A new fact belongs in the lesson, with its
// source. Lessons in choose-data.js carry their own. Loads after every lesson file.
(function () {
  const B = window.SSBasicsData;
  if (!B) return;
  const RULES = {
    // Set it up right
    structure: {
      firm: 'Never count a personal bill as a store expense.',
      counter: [
        [
          "Someone pushes the S-corp, but your profit isn't steady yet.",
          'Keep the simple LLC taxes for now. Look again in the fall with the Year-end plan and an accountant.',
        ],
        [
          'A landlord or lender wants your personal guarantee.',
          "Don't count on the LLC to protect you there. Ask them to drop or limit it, and have a lawyer read it before you sign.",
        ],
        [
          'You already paid a personal bill from the business account.',
          'Record it that day as an owner draw. Pay the next one from your own account.',
        ],
      ],
    },
    licenses: {
      firm: 'Never sell, build or put up a sign without a permit you need.',
      counter: [
        [
          'The clerk will only answer by phone.',
          'Write down the answer, the name and the date. Then email the clerk your notes and ask, "Did I get this right?"',
        ],
        ["The sidewalk sale permit won't come in time.", 'Hold the sale inside the store, or move it to a later date.'],
        [
          'Your question is about sales tax or food, not a city rule.',
          'Call the Department of Revenue about sales tax. For food, ask the clerk which state or local office gives the license.',
        ],
      ],
    },
    salestax: {
      firm: 'File every return on time, and never spend the tax you collected.',
      counter: [
        [
          'A school, church or nonprofit hands you an exemption certificate.',
          "Check that it's filled in all the way before you take off the tax. Keep a copy in case an auditor asks.",
        ],
        [
          "You're buying something the store will use, like a printer.",
          "Don't use the resale certificate. Pay the tax when you buy, or report use tax on your return.",
        ],
        [
          "You can't pay the full amount by the due date.",
          "File on time anyway. Call your state's tax department before the due date and ask how to pay the rest. In Wisconsin, that's the Department of Revenue at (608) 266-2776.",
        ],
      ],
    },
    insurance: {
      firm: "Never go without workers' compensation once your state says you need it. The safest plan is to have it before the first shift.",
      counter: [
        [
          'Only your own things were damaged, barely over your deductible.',
          'Ask your agent if a claim could raise your premium. Pay it yourself and the part under your deductible may be a write-off, but not the part insurance would have paid.',
        ],
        [
          'The premium is more than the store can pay.',
          "Ask the agent to price a higher deductible. Don't cut the contents limit below what your stock is worth.",
        ],
        [
          'You rent your space.',
          "Check who the lease says insures the building. If it's the landlord, cover your stock, fixtures, computers and liability.",
        ],
      ],
    },
    property: {
      counter: [
        [
          "The landlord wants a long lease and you're still testing the spot.",
          'Ask for a shorter lease with a right to renew. Get the renewal rule in writing.',
        ],
        [
          'Buying the building would use up your whole cushion.',
          "Keep renting for now. Ask the SBDC to check the numbers for free, and look again when you'd have cash left for repairs.",
        ],
        [
          'Something breaks, and the lease says the landlord fixes it.',
          "Call the landlord right away, then send photos in writing. Don't pay for the repair unless the lease or the landlord says so.",
        ],
      ],
    },
    // Money in, money out
    cash: {
      firm: 'Never use the sales tax money to cover a bill.',
      counter: [
        [
          'A slow month leaves you short on rent or payroll.',
          "Use the cushion, because that is what it's for. Start the weekly transfer again when sales pick up.",
        ],
        [
          "This week's transfer would leave a bill unpaid.",
          'Make the cushion transfer smaller, or skip it this week. Still move the sales tax.',
        ],
        [
          'The cushion is full and you still owe on loans.',
          'Put the cushion transfer toward your most expensive loan. First check that paying early really lowers what you owe.',
        ],
      ],
    },
    loans: {
      counter: [
        [
          'Your most expensive debt is an advance with a fixed fee.',
          'Ask if paying early lowers the fee. If not, put extra money on the next most expensive debt that charges interest.',
        ],
        [
          "You'd be borrowing to pay old bills, not to earn more.",
          "Don't sign yet. Call the people you owe before the due date, and see the SBDC for free.",
        ],
        [
          'The lowest rate asks for your house as collateral.',
          'Ask about a smaller loan or a microloan that leaves the house out. See the SBDC and an accountant before you choose.',
        ],
      ],
    },
    writeoffs: {
      firm: 'Never log a personal cost as a store expense, and never make up a receipt.',
      counter: [
        [
          'You lost the receipt.',
          'Ask the seller for a copy. Until it comes, log the cost with your card statement and a note on what it was for.',
        ],
        ['One bill is part store and part personal.', "Log only the store's share. Write down how you figured it."],
        [
          'You bought books or goods to resell.',
          'Log them once, under Inventory purchases. They count against your profit when they sell, not the day you buy them.',
        ],
        [
          "You're buying something in December only to lower your taxes.",
          'Keep the money. Put the item on a list, and buy it when the store needs it.',
        ],
      ],
    },
    incometax: {
      firm: "Always file your return and report all your income, even if you can't pay it all.",
      counter: [
        [
          "This year's profit is far below last year's.",
          "Don't just copy last year's tax. Ask an accountant to work out smaller payments from what you expect to owe this year.",
        ],
        [
          "This year's profit is much higher than last year's.",
          "The safe payments stop the penalty, but you'll still owe the rest. Move extra into your tax savings every week until April.",
        ],
        [
          "You can't make the full payment this quarter.",
          'Pay what you can by the date and the rest soon after. If you still owe in April, file and ask about a payment plan.',
        ],
      ],
    },
    ownerpay: {
      counter: [
        [
          'Your set draw would leave rent, payroll or taxes short.',
          'Take a smaller draw, or skip this one. Write it down, so you can see what the store really earns.',
        ],
        [
          'The store has no safety cushion yet.',
          "Keep the retirement amount very small for now. Put the rest into the store's savings until the cushion is built.",
        ],
        [
          'You have employees and were about to open a SEP-IRA.',
          'Price it first, because eligible employees must get the same percent. Ask an accountant to compare it with a SIMPLE IRA.',
        ],
      ],
    },
    // Protect what you built
    theft: {
      firm: "Never put stock ahead of anyone's safety, and never deduct the same loss twice.",
      counter: [
        [
          'The thief is still in the store.',
          "Keep people away from them and call 911. Photos and lists can wait until police say it's safe.",
        ],
        [
          'You only found the items missing at count time.',
          "It's usually not an insurance claim. Let the year-end count show the loss, and don't add it to Write-offs too.",
        ],
        [
          'You think someone on staff took it.',
          "Don't accuse them. Save the records and footage and tell the owner first. The owner can call the police, the accountant and the insurance agent.",
        ],
      ],
    },
    shrink: {
      firm: 'Always write down the real count, even when it comes up short.',
      counter: [
        [
          'A delivery lands while customers are waiting.',
          'Help the customers first. Set the boxes aside marked "not checked" and go through them when it\'s quiet.',
        ],
        [
          'Shoppers are browsing the section you planned to count.',
          'Count a quieter section, or do that one before opening. Items moving around will throw off your count.',
        ],
        [
          'You see someone hide an item.',
          "Don't accuse them or block their way. Note what you saw and tell the person in charge right away.",
        ],
      ],
    },
    disaster: {
      firm: 'People get out first. Never stay or go back in for stock.',
      counter: [
        [
          "There's fire, smoke or a gas smell right now.",
          'Leave the shut-offs and the stock alone. Get everyone out, then call 911 from outside.',
        ],
        [
          'Reaching a shut-off means stepping into water.',
          'Stay out of the water. Call the utility company from your contact list and keep everyone away.',
        ],
        [
          'A lot of new stock came in since your last video.',
          "Don't wait for November. Film the new shelves this week and save the video somewhere other than the store.",
        ],
      ],
    },
    contracts: {
      counter: [
        [
          "They won't drop the personal guarantee.",
          'Ask for a dollar limit or an end date on it, or try another company. Have a lawyer read it before you agree.',
        ],
        [
          'It\'s an online "I agree" you can\'t change.',
          'Pick a shorter plan if they have one, or another company. Save a copy of the terms and the cancel-by date.',
        ],
        [
          "You read it twice and still can't follow it.",
          "Stop and don't sign yet. Ask them to explain it in writing, or pay a lawyer to go through it.",
        ],
      ],
    },
    records: {
      firm: 'Never make up or change a receipt, a date or a mileage log.',
      counter: [
        [
          'The receipt is lost or too faded to read.',
          'Ask the seller for a copy. Save it with the card statement and a note on what you bought.',
        ],
        [
          'One receipt mixes store and personal items.',
          "Record only the store's part and note which items those are. If the store paid for everything, pay back the personal part.",
        ],
        [
          'You never filed a return for that year.',
          "The three-year rule doesn't apply. Keep those records and call an accountant about filing.",
        ],
      ],
    },
    // Growing a team
    hiring: {
      firm: 'Never call an employee a contractor, and never pay anyone off the books.',
      counter: [
        [
          "Workers' comp won't be ready by the first shift.",
          'Move the start date. Don\'t let them work a "practice" shift while you wait.',
        ],
        [
          'You need one job done, not steady help.',
          'Pay a business that does that work, like a cleaning company or a bookkeeping service.',
        ],
        [
          'The person runs their own business and sets their own hours.',
          'They may be a contractor. Ask an accountant before you put them on payroll or leave them off.',
        ],
      ],
    },
    rulechange: {
      firm: 'Once a pay or tax rule starts, follow it from the first day.',
      counter: [
        [
          'The rule has passed and has a start date.',
          'Stop guessing with what-ifs. Get the exact rate and date from your payroll service and update your plan.',
        ],
        [
          "It's only a proposal in the news.",
          "Save your plan and stop there. Don't raise prices or cut hours for a rule that may never pass.",
        ],
        [
          "You're short on cash for this month's bills.",
          "Leave the what-if for later. Work on this month's cash first and book a free SBDC session.",
        ],
        [
          'A good worker may leave over pay now.',
          "Don't wait for a law. Run the cost of a raise for them and decide on today's numbers.",
        ],
      ],
    },
    // Getting help
    help: {
      counter: [
        [
          'You got a tax notice or a lawsuit.',
          "Don't wait for a free session. Call an accountant or enrolled agent for taxes, or a lawyer for a lawsuit.",
        ],
        [
          "You're staff, and it means sharing the store's numbers.",
          "Don't book it yourself. Write the question down and give it to the owner or manager.",
        ],
        [
          'The choice is small and easy to undo.',
          "If it's yours to make, try it for a short time and write down what happened. Save the experts for bigger ones.",
        ],
      ],
    },
    // Money in, money out
    ownerhealth: {
      firm: 'Always report your real income, even when it costs you help.',
      counter: [
        [
          "You'd buy something the store doesn't need to stay under the line.",
          "Don't buy it. Ask an accountant if retirement savings or an HSA would bring your income down instead.",
        ],
        [
          "You'll be far over the 400% line no matter what.",
          'Stop planning around the line. Budget for full price, and compare plans by what the whole year would cost.',
        ],
        [
          'A slow stretch drops your income for a few months.',
          "In Wisconsin, check BadgerCare now. It looks at your income month by month, not at the whole year. In another state, check that state's Medicaid program and ask how it counts income.",
        ],
      ],
    },
    healthwriteoff: {
      counter: [
        [
          "Your spouse's job offers a plan that pays part of the cost.",
          "Don't count on the write-off for those months. Compare the price of the job's plan with yours.",
        ],
        [
          'The store is heading for a loss this year.',
          'Plan on no health write-off, and budget for the whole premium. On the Marketplace, update your expected income too.',
        ],
        [
          'The premiums are for your staff, not your family.',
          "Don't count them in your own health write-off. They're a store expense, like wages. Ask your tax preparer about a QSEHRA or the small business health credit.",
        ],
      ],
    },
    // Growing a team
    hiremath: {
      firm: "Even a short or part-time hire gets legal pay, payroll taxes and any required workers' comp.",
      counter: [
        [
          'You only need help for the holidays.',
          'Skip the full-year math. Price just those weeks and agree on an end date before they start.',
        ],
        [
          "You're worn out and can't cover every shift.",
          "Don't wait for a hire to pay for itself. Buy back a few hours a week that your budget can carry.",
        ],
        [
          "The work you'd hand off is mostly computer chores.",
          'Price a software tool or a paid service first. Hire when you need a person with customers.',
        ],
      ],
    },
    // Reading people
    greet: {
      counter: [
        [
          'Someone comes in angry or crying.',
          'Skip the big smile. Turn toward them, keep your face calm, and quietly ask how you can help.',
        ],
        [
          "They're on the phone or talking with someone.",
          "Give a small nod and don't interrupt. Say hello when they finish or look your way.",
        ],
        [
          'A big group comes in all at once.',
          'Give one warm hello to the whole group. Then greet each person as they come near you.',
        ],
      ],
    },
    talkers: {
      counter: [
        [
          'The store is quiet and your tasks are done.',
          'Let the chat run. Ask what they like and tell them about the next event.',
        ],
        [
          'The long chat is about something they may buy.',
          "Keep going, because that's helping a customer. If someone else is waiting, help them, then come back.",
        ],
        [
          'The chat gets too personal or makes you uncomfortable.',
          'You don\'t owe a warm ending. Say "I have to get back to work," step away, and tell the person in charge.',
        ],
        [
          "They tell you they're hurt or in danger.",
          "Don't wrap up. Get the person in charge, and call 911 if anyone could be in danger.",
        ],
      ],
    },
    approach: {
      counter: [
        [
          'Someone is reaching or climbing for a high item.',
          "Don't wait for a signal. Go over now and offer to get it down for them.",
        ],
        [
          'The store is about to close.',
          "Don't wait for a signal. Kindly tell them when you close and ask if you can find something for them.",
        ],
        [
          "They already told you they don't want help.",
          'Skip the one question and the favorite. Stay where they can see you and let them come to you.',
        ],
      ],
    },
    upset: {
      firm: 'If you feel unsafe, step back and get help. No sale comes before your safety.',
      counter: [
        [
          "You don't know yet what went wrong.",
          "Say you're sorry for the trouble, but don't guess at the cause. Look up the order or sale with them.",
        ],
        [
          'Someone got hurt.',
          "Forget the refund talk. Get them help, call 911 if it's serious, and get the person in charge.",
        ],
        [
          'The same complaint comes back after you fixed it.',
          "Don't offer a second fix. Read what was written down last time and hand it to the manager.",
        ],
      ],
    },
    warmcap: {
      counter: [
        [
          'The customer knows more about it than you do.',
          "Don't try to match them. Ask what they think of it, then offer what you can do, like order or hold it.",
        ],
        [
          "They've already decided and want to pay.",
          'Stop adding facts. Ring it up, thank them, and tell them the next step if there is one.',
        ],
        [
          "It's a cheap item, but it matters a lot to them.",
          "Go by how much they care, not the price. Slow down, smile calmly, and check it's the right one.",
        ],
      ],
    },
    voice: {
      counter: [
        [
          'The caller is upset or shares bad news.',
          "Drop the bright voice. Speak low and slow, and say you're sorry to hear it.",
        ],
        [
          "You're not sure of the answer.",
          "Don't try to sound sure. Say you'll check, and tell them when you'll call back.",
        ],
        [
          "The customer asked for texts or can't hear calls well.",
          'Write to them. Put the problem, the fix and the next step in one short message.',
        ],
        [
          'You get voicemail, or someone else picks up.',
          "Leave your name, the store and a number to call. Don't say what they ordered.",
        ],
      ],
    },
    staffmeet: {
      counter: [
        ['The problem is about one person.', 'Keep it out of the group. Talk with that person alone, and soon.'],
        [
          'Something is unsafe or broken today.',
          "Don't wait for an agenda. Keep everyone away from it, tell everyone on shift now, and put it in the shift note.",
        ],
        [
          'The update is big news, like new hours or a closing.',
          "Don't leave it in a shift note. Tell people in person and leave time for questions.",
        ],
      ],
    },
    vendormeet: {
      counter: [
        [
          "The publisher's discount is set for every store.",
          "Don't spend the call on the discount. Ask about minimums and terms.",
        ],
        [
          "You don't know a fair price for this line.",
          "Don't name a number yet. Get their price sheet, compare it with another vendor, then make your offer.",
        ],
        [
          'The rep says a number before you do.',
          "Don't bargain up from theirs. Say your own number next, with your reason.",
        ],
        [
          "It's a local maker who is new to selling.",
          'Skip the high opening number. Ask what it costs them to make, then find a split that works for both.',
        ],
      ],
    },
    interview: {
      firm: 'Ask only about the job, and pay for every trial shift.',
      counter: [
        [
          'An applicant asks for a change for a health reason.',
          "Work out a change, like giving them the questions in writing. Score the answers the same way as everyone's.",
        ],
        ['An answer is too short to score.', 'Ask "Can you tell me more?" Give every applicant that same chance.'],
        [
          'Some of your applicants have never had a job.',
          'Ask everyone "What would you do if..." questions. Leave out ones that need past work.',
        ],
      ],
    },
    oneboss: {
      counter: [
        [
          'Someone could get hurt while you check the rule.',
          'Do the safe thing now. Tell the other owner the same day and write the rule together.',
        ],
        [
          'A customer needs an answer and nobody can be reached.',
          "Pick a small fix you can undo, and say it's for this time only. Settle the rule together later that day.",
        ],
        [
          'A staffer needs something different for a health reason.',
          'Don\'t answer "same rules for everyone." Talk privately about what would help, and make a reasonable change.',
        ],
      ],
    },
    disclose: {
      firm: 'Keep it private, and never punish anyone for telling you.',
      counter: [
        [
          "They say they don't need anything changed.",
          "Don't push a fix. Thank them and tell them they can ask any time.",
        ],
        [
          'They tell you where other people can hear.',
          "Don't talk it through there. Thank them and find a private place to talk that same day.",
        ],
        [
          'They say they might hurt themselves or someone else.',
          "Stop talking about the job. Call 911 if it's happening now, or call 988, the crisis line, together. Stay with them if it's safe.",
        ],
      ],
    },
    turndown: {
      firm: 'Never give a made-up reason.',
      counter: [
        [
          "Your first choice hasn't said yes yet.",
          "Don't turn down your close second. Tell them you're still deciding and name the day you'll call.",
        ],
        [
          'The honest reason would only hurt them.',
          "Leave the reason out. Say you won't be moving forward with them, thank them by name, and wish them well.",
        ],
        [
          'They want to argue about the decision.',
          "Don't add more reasons. Say once that the decision is made, thank them, and end the call kindly.",
        ],
      ],
    },
    // At the counter
    drawer: {
      counter: [
        [
          'Someone threatens you and demands the cash.',
          "Skip every step here. Hand it over, stay calm, and call the police once they're gone and you're safe.",
        ],
        [
          "The customer's hands are full, or they can't hold out a hand.",
          'Lay the change on the counter where you can both see it. Count it up out loud there.',
        ],
        [
          'You already put their bill away, and now they say it was bigger.',
          "Close the drawer and get a lead. Offer to count the drawer and call them if it's over.",
        ],
      ],
    },
    checklist: {
      firm: "Never tick a step you didn't do.",
      counter: [
        [
          'Someone is hurt, or you smell smoke.',
          "Leave the list and take care of people first. Afterward, go back and report any step that didn't get done.",
        ],
        [
          'The next step is blocked, like a customer still in that aisle.',
          'Leave it unticked and do the next one you can. Come back to it before you finish.',
        ],
        [
          'You did the work but forgot to tick as you went.',
          'Walk back and look at each step again. Tick only what you can see is done.',
        ],
      ],
    },
    pickup: {
      counter: [
        [
          "It's a surprise gift, and that person is standing right there.",
          "Keep the cover hidden and don't say the title. Let the buyer peek in the bag to check it.",
        ],
        [
          'The book is about something private, like an illness or a divorce.',
          'Hand it over cover down and say, "Here\'s your order." Let them check it quietly.',
        ],
        [
          "A friend came to get it and can't say if it's right.",
          'Check it against the order yourself. Ask the friend to have the customer call if anything is off.',
        ],
      ],
    },
    takeorder: {
      counter: [
        [
          'Other people in line can hear the phone number.',
          'Turn the screen so the customer can check the number with their eyes. Read only the book part out loud.',
        ],
        [
          "It's a gift, and they don't know the edition or volume.",
          "Don't pick for them. Save the order with a note that it's waiting, and ask them to find out before a lead orders.",
        ],
        [
          "They don't want to give a phone number.",
          "Ask for another way to reach them, like email. If they won't give one, get a lead before you take the order.",
        ],
      ],
    },
    findout: {
      counter: [
        [
          "They know the exact book and they're in a hurry.",
          'Skip the extra question. Take them straight to it, or look it up right away.',
        ],
        [
          'The book is about something painful, like an illness or a loss.',
          "Don't ask who it's for. Ask about the book: \"Would you like a guide, or someone's own story?\"",
        ],
        [
          'Finding out will take longer than they can wait.',
          "Write down the question and how to reach them. Ask a lead when they'll hear back, and tell them that.",
        ],
      ],
    },
    // Behind the counter
    listorder: {
      counter: [
        [
          "The only shelf copy is worn, and it's meant as a gift.",
          'Leave it on the shelf and order a new copy. Tell the manager about the worn one.',
        ],
        [
          'The first vendor has it, but it would arrive too late.',
          "Keep checking down the list for one that makes the date. Show the manager the cost and margin before it's ordered.",
        ],
        [
          'The flag says raise the price, but the customer already agreed to one.',
          "Don't order that book yet. Ask the manager whether to keep the old price, try another vendor, or call the customer first.",
        ],
      ],
    },
    wantbook: {
      counter: [
        [
          'The book is on your shelf right now.',
          'Skip the date question and the options. Walk them to it and put it in their hand.',
        ],
        [
          "You can't find a cost or a date you trust.",
          "Don't quote one. Take their number, send the request to the owner, and tell them the store will call with a price.",
        ],
        [
          "It's a gift, and nothing will arrive in time.",
          'Tell them now. Offer something on the shelf today, or a card that says the book is on its way.',
        ],
      ],
    },
    orderonce: {
      counter: [
        [
          'The copy on its way is already promised to a customer.',
          "That one won't reach the shelf. Add one for the shelf to the running list, and note who the first is for.",
        ],
        [
          "The log says it's coming, but the vendor canceled it.",
          "Paste the vendor's cancel email into Orders all in? so the log stops counting that copy. Then reorder it.",
        ],
        [
          "A customer needs it before the vendor's list is big enough to send.",
          "Don't wait for the list to fill. Ask the owner to order it now or approve a faster vendor.",
        ],
      ],
    },
    bookmix: {
      counter: [
        [
          "A customer orders a book from a category you're already over on.",
          'Order it for them. A book with a buyer waiting comes before the aim.',
        ],
        [
          'A category is under its aim, but its books just sit there.',
          'Stop ordering more to hit the number. Show the owner the sales and ask to lower that aim.',
        ],
        [
          "Most of what you ordered isn't tagged yet.",
          "Don't steer by the percentages yet. Tag your top books first, then look at the mix again.",
        ],
      ],
    },
    keepmin: {
      counter: [
        [
          'Volume 1 sits, but the newest volume keeps selling out.',
          'Keep one of volume 1 and raise the number for the other volumes. Tell the manager why.',
        ],
        [
          'One person bought the whole set, so last month looks big.',
          "Don't treat it as Core yet. Keep 1 of each and see if anyone else buys it.",
        ],
        [
          'The screen says reorder, but you can see the copies right there.',
          "Don't order. Check in any waiting box and ask the manager to fix the count first.",
        ],
      ],
    },
    trends: {
      counter: [
        [
          "You're new to a category, so your own sales can't tell you much.",
          'Let the chart suggest a few first volumes. Keep one of each, then let your own sales take over.',
        ],
        [
          'It says "Sure," but the event behind those sales is over.',
          "Don't raise the target. Keep one copy and see if it still sells without the event.",
        ],
        [
          'A customer wants to buy a book marked "A guess."',
          'Take it as a customer order. That copy has a buyer, so the keep-one limit is only for the shelf.',
        ],
      ],
    },
    shelfphoto: {
      counter: [
        [
          'Books are stacked, facing out, or two rows deep.',
          'The photo will miss some. Scan the books on that shelf by hand instead.',
        ],
        [
          'Customers are shopping in that section.',
          'Do another section, or wait until the aisle is clear. Keep people out of the photos.',
        ],
        [
          'New books were shelved there but never checked in.',
          "Check that box in first, then take the photos. That way the count won't look wrong because of the box.",
        ],
      ],
    },
    damage: {
      firm: 'Never claim damage that happened in your store.',
      counter: [
        [
          'The box is wet, moldy or leaking.',
          "Don't dig through it. Move other stock away from it, photograph the outside, and get the manager.",
        ],
        [
          'A customer is waiting for the damaged copy.',
          "File the claim, but don't leave them waiting on it. Tell them today, and ask the manager about ordering another copy.",
        ],
        [
          'The claim window has already closed.',
          'Ask the vendor anyway, and give the true delivery date. If they say no, ask the owner to log a write-off.',
        ],
      ],
    },
    allin: {
      counter: [
        [
          'The box lands when the store is packed.',
          'Open it and pull special orders and damaged books first. Count the rest before you leave today.',
        ],
        [
          "A customer's book came in, but it's damaged or the wrong one.",
          "Don't tap Tell yet. Start the claim, then call and tell them what happened and what comes next.",
        ],
        [
          "The vendor canceled a book nobody is waiting for, and it wasn't selling.",
          "Don't reorder it just to close the line. Tell the manager you'd let it go.",
        ],
      ],
    },
    regulars: {
      firm: 'Never write health, family troubles, money, religion or other private details on a card.',
      counter: [
        [
          "They're with someone, and their order could be a gift.",
          "Say hello by name and leave the book out of it. Bring it up when they're alone.",
        ],
        [
          "You aren't sure this is the same person.",
          'Don\'t guess a name out loud. Ask, "What name should I look under?"',
        ],
        [
          'They ask you not to keep notes about them.',
          'Say "Of course," and clear the notes that day. Keep only what an open order needs.',
        ],
      ],
    },
    bills: {
      counter: [
        [
          'There may not be enough in the bank to cover the payment.',
          'Tell the owner today. They can call the lender before the due date and ask what options there are.',
        ],
        [
          "The bill looks wrong, or you don't know what it's for.",
          "Don't pay it just to be on time. Call the company now, ask how to dispute it and what's still due.",
        ],
        [
          'An email gives you a new pay link or new bank details.',
          "Don't use them. Go to the pay page you already saved, or call a number you had before.",
        ],
      ],
    },
    papers: {
      firm: 'Never use a resale certificate to skip tax on something you plan to keep or use.',
      counter: [
        [
          "You don't know the vendor, and they contacted you first.",
          "Don't send papers yet. Look up their phone number yourself, call, and ask how stores open an account.",
        ],
        [
          "You're buying something for the store to use, like a shelf.",
          'Leave the certificate out of that order and pay the sales tax on it.',
        ],
        [
          "The vendor says your state's form won't work for them.",
          'Ask which form they accept and why. Check with your accountant before you sign it.',
        ],
      ],
    },
    aichats: {
      counter: [
        [
          "The AI's answer is about taxes, the law or safety.",
          'Save it as a question to check. Ask your accountant, a lawyer or the official office before your team follows it.',
        ],
        [
          'The chat has a price or vendor terms from a while ago.',
          "Check the vendor's site or your last invoice first. Keep the line only if it's still true.",
        ],
        [
          'A useful chat includes private things about a worker or a customer.',
          'Leave those lines out. Keep only the general lesson, with no names.',
        ],
      ],
    },
    access: {
      firm: "Access ends when the person's job ends, even when you part as friends.",
      counter: [
        [
          'They gave notice and still have shifts to work.',
          'Make their list now. Leave on only what those shifts need, and turn off the rest when the last one ends.',
        ],
        [
          'Their login is the only way into an account.',
          'Add the owner and move the recovery email and code phone to the store first. Then turn theirs off the same day.',
        ],
        [
          'Nobody left, but a password may have gotten out.',
          "Don't wait for someone to leave. Change it today and tell the owner which account it was.",
        ],
      ],
    },
    buybudget: {
      counter: [
        [
          "Those sales came from one big order or an event that's over.",
          'Untick those lines. Restock what sells in a normal month, and leave the rest of the money unspent.',
        ],
        [
          'Restocking everything would leave you short for a bill.',
          'Tick only the Core series for now. Show the owner the cash on the bill date before adding more.',
        ],
        [
          "Nothing you'd really sell is left to reach free shipping.",
          'Pay the shipping, or hold the order if nobody is waiting. Skip the filler books.',
        ],
      ],
    },
    // Growing a team
    dayoff: {
      firm: 'If anyone could be in danger, call 911 first, day off or not.',
      counter: [
        [
          "You can't tell if it's a real emergency.",
          'Ask if waiting could hurt someone or damage the store. If yes, reach the owner now.',
        ],
        [
          "A customer's deadline comes before the owner is back.",
          "Don't just promise a callback. Ask the lead if they can handle it. If it's a sales call, the answer is still no.",
        ],
        [
          "You're the owner, and the store needs you that day.",
          'Work it, then take a different day off that week. Tell staff and change the sign on the door.',
        ],
      ],
    },
    // Money in, money out
    compare: {
      counter: [
        [
          'You do every job yourself, so your profit looks high.',
          "Subtract what you'd pay someone to work your hours. Compare the number that's left.",
        ],
        [
          'The yardstick beside your number says "Loose".',
          "Don't set a goal from it. Compare with your own number from last year.",
        ],
        [
          "A big part of what you sell isn't books.",
          'Compare only your book sales with the bookstore margin. Track the other goods against their own margin last year.',
        ],
        [
          'Your one-month trial would land in the December rush.',
          'Wait for a normal month to start. The rush can make any change look like it worked.',
        ],
      ],
    },
    // Set it up right
    space: {
      firm: 'Never let a walkway get narrower than 36 inches.',
      counter: [
        [
          'Someone could trip, or a walkway is too narrow.',
          "Don't test it for weeks. Fix it today, even if you're in the middle of trying another change.",
        ],
        [
          'The holiday rush is about to start.',
          'Leave the big moves for a slow month, so regulars can find things. Change one small display for now.',
        ],
        [
          'A wall or fixed shelf blocks the view from the counter.',
          'Clear tall displays off the top of the shelf. Walk that aisle often, and say hello to whoever is there.',
        ],
      ],
    },
    connectai: {
      firm: 'Never type a password or card number into an AI.',
      counter: [
        [
          "The AI's answer doesn't match the shelf or the app.",
          'Go by what you can check yourself. Count the shelf or open the record, then tell your manager what was wrong.',
        ],
        [
          "Your question would include a customer's private details.",
          'Leave the details out of the chat. Look up the order under Customers in the app instead.',
        ],
        [
          "A suggestion is waiting that you didn't ask for.",
          "Don't tap Accept. Show it to the manager or owner, and let them decide if it should be dismissed.",
        ],
      ],
    },
    okay: {
      firm: "Never check in a box you haven't counted, or OK a receipt you can't match.",
      counter: [
        [
          "Claude says a box has likely arrived, but you can't find it.",
          'Leave the draft waiting. Check where deliveries get left, then ask the manager to get the tracking from the vendor.',
        ],
        [
          'A book sold out because of one big order or event.',
          "Managers: lower the count to a normal month's sales, or tap No. Shift leads: tell the manager before the draft gets an OK.",
        ],
        [
          'A receipt email is from a seller nobody knows.',
          "Don't tap OK or open its links. Ask the manager or owner if the store really bought it.",
        ],
      ],
    },
    // Running the shift
    checkin: {
      firm: 'Never mark a box complete if nobody counted it.',
      counter: [
        [
          "A customer needs help while you're in the middle of a box.",
          'Help them first. Note where you stopped, keep the box off the shelves, and finish the count after.',
        ],
        [
          'The box shows up crushed or torn.',
          "Don't unpack yet. Take photos of the box as it came, then scan and check each item.",
        ],
        [
          'No delivery on the screen matches the box.',
          'Don\'t pick the closest one. Use "A box nobody expected?" to scan it in, then keep the box and slip aside for a manager.',
        ],
      ],
    },
    outlist: {
      counter: [
        [
          'The book may just be in the wrong spot or in the back.',
          "Check the back room, the hold shelf and the shelves nearby first. List it only if you can't find it.",
        ],
        ["It's already on the list.", "Don't add it twice. If a customer just asked for it, tell the lead who orders."],
      ],
    },
    clockin: {
      firm: 'Never work off the clock, and never punch in for someone else.',
      counter: [
        [
          "The tablet and your phone both won't let you clock in.",
          'Tell a manager your exact start time before you begin. Clock in once it works, and ask them to fix the time.',
        ],
        [
          'Someone is hurt or in danger the second you walk in.',
          'Help first and clock in right after. Tell a manager the time you really started so they can fix it.',
        ],
        [
          "You're home when you remember you missed a punch.",
          "Don't punch now to fill the gap. Message a manager today with the real times.",
        ],
      ],
    },
    schedule: {
      counter: [
        [
          "Someone's life changed, like a new class or a new baby.",
          "Don't copy last week. Ask which hours work now and build them a new steady shift.",
        ],
        [
          'A holiday or big event needs more hands than a normal week.',
          'Keep the regular shifts as the base. Add open shifts for the extra hours, and post them early.',
        ],
        [
          'Someone calls out right before their shift.',
          "Don't wait for an open shift to get noticed. Call people one by one, starting with those well under 40 hours.",
        ],
      ],
    },
    handoff: {
      counter: [
        [
          "It can't wait for morning, like a leak or a broken lock.",
          'Call the manager now, before you leave. Then write the note too.',
        ],
        [
          'A customer needs an answer before the next shift starts.',
          "Call the customer yourself before you leave. If you can't, ask the manager who will.",
        ],
        [
          "It's private, like a coworker's health or a problem between staff.",
          'Leave it out of the note. Tell the manager in person.',
        ],
      ],
    },
    // Growing the store
    rewards: {
      firm: 'Never sign anyone up without asking.',
      counter: [
        ['The customer has already told you no.', 'Skip the question. Thank them and let them pay.'],
        [
          "There's a long line and this person isn't a member yet.",
          'Ask the question, but save the sign-up. Invite them to join after the rush or on their next visit.',
        ],
        ['The customer is upset or came in with a problem.', 'Fix the problem first. Leave rewards for another day.'],
      ],
    },
    teamvoice: {
      counter: [
        [
          'Someone could get hurt today, like on a broken step.',
          'Keep people away from it and tell the person in charge right now. Write it here afterward.',
        ],
        [
          "It's about how a person is treating you or someone else.",
          "Tell the manager in private. If it's about the manager, go straight to the owner.",
        ],
        [
          "It's a small fix you're already allowed to make.",
          'Just fix it. Write it here only if it keeps coming back.',
        ],
      ],
    },
    events: {
      counter: [
        [
          "You've run the same event several times and almost nobody came.",
          'Stop repeating it. Show the manager your counts and suggest a new day or a different event.',
        ],
        [
          'The event is a memorial or another serious gathering.',
          'Skip the sales table. Welcome people, count who came, and leave it there.',
        ],
        [
          "You don't have enough staff for the event and the counter.",
          'Move the date, or ask the club to lead its own meeting so staff can stay at the register.',
        ],
      ],
    },
    skills: {
      counter: [
        [
          "The store is packed and the lead can't really watch.",
          'Stick to jobs you can already do. Ask the lead to pick a quiet hour for the new one.',
        ],
        [
          "You did it once and still aren't sure of it.",
          "Don't ask for the sign-off yet. Do it again with the lead watching until you can do it alone.",
        ],
        [
          'A customer needs that job done right now.',
          'Get a lead to do it, and watch how they do it. Save your own try for a calm time.',
        ],
      ],
    },
    reviews: {
      firm: 'Never pay for a review, write your own, or threaten someone over a bad one.',
      counter: [
        [
          "The customer has a problem you haven't fixed yet.",
          'Fix the problem before you bring up reviews. Then ask for an honest one, the same way you ask everyone.',
        ],
        [
          'A bad review makes you angry.',
          "Don't answer yet. Write a draft, have someone you trust read it, and post a calm reply within the week.",
        ],
        [
          'The review seems fake or meant for another store.',
          "Reply once: you can't find this visit, and would they call the store. Then report it to Google and don't argue.",
        ],
      ],
    },
    pivot: {
      counter: [
        ['One bad week, or one angry customer.', 'Wait for the check date. One week is noise.'],
        [
          "The bills can't wait for the test to finish.",
          'Skip the test. Call the lender, the landlord and the free SBDC advisor this week.',
        ],
      ],
    },
    // Cameras and security
    watch: {
      firm: 'Never accuse, chase, block, grab or search anyone.',
      counter: [
        [
          'The person is angry, threatening or makes you feel unsafe.',
          'Keep your distance and get the person in charge. Call 911 if anyone is in danger.',
        ],
        [
          'They said no thanks and want to browse alone.',
          "Give them room. Straighten a shelf nearby so you're close without hovering.",
        ],
        [
          "You're alone at the register and can't leave it.",
          'Say hello from where you are. Tell the person in charge what you saw as soon as you can.',
        ],
      ],
    },
    cameras: {
      firm: 'Never put a camera in a restroom or changing area, and never record sound.',
      counter: [
        [
          "You can't pay for the whole plan right now.",
          'Buy the front door camera first. Move small, pricey items to where the counter can see them.',
        ],
        [
          'Your counts point to paperwork mistakes, not theft.',
          'Hold off on cameras. Fix how boxes get checked in and counted first.',
        ],
        [
          "You rent, and the outside wall isn't yours.",
          'Keep cameras inside, facing the door, until the landlord and the city both say yes.',
        ],
      ],
    },
    footage: {
      firm: 'Never edit or delete footage tied to a claim, a lawsuit or an injury.',
      counter: [
        ['Someone is hurt or in danger right now.', 'Help them and call 911 first. Save the clip later the same day.'],
        [
          "The person asking for a copy isn't the police.",
          "Don't hand it over or show it. Save the clip, take their name and number, and give both to the manager.",
        ],
        [
          "The clip won't export, or you don't have a login.",
          'Write down the date, time and camera. Get the manager today, before the recorder erases it.',
        ],
        [
          'It was an ordinary day and nothing went wrong.',
          "Don't save clips just in case. Let the recorder write over them.",
        ],
      ],
    },
    shrinkcost: {
      counter: [
        [
          'The gap could be a counting or paperwork mistake.',
          "Don't buy a fix yet. Count the section again and check its recent deliveries and returns.",
        ],
        [
          'The fix costs more than that section loses in a year.',
          "Skip the camera or lock. Move the items into the counter's view instead.",
        ],
        [
          'A lock would keep honest customers from looking at the item.',
          'Put one copy out where the counter can see it, and keep the rest behind the counter.',
        ],
      ],
    },
    // Getting loan-ready
    paycash: {
      counter: [
        [
          'Paying cash would drop your cushion under a month of costs.',
          'Buy a smaller amount, or wait and save. If neither works, compare the cheapest loan on Get loan-ready.',
        ],
        [
          "Something broke and the store can't open without it.",
          'Fix it now. If cash would fall under your floor, call your credit union for a price before you take a fast advance.',
        ],
        [
          'The vendor gives you time to pay at no extra cost.',
          'Take the terms and hold your cash. Set the money aside as the stock sells, and pay by the due date.',
        ],
      ],
    },
    dscr: {
      counter: [
        [
          'The new loan pays off an old one.',
          'Take the old payment out before you do the math. Counting both makes the store look weaker than it is.',
        ],
        [
          'Most of your sales come in a few busy months.',
          "Check your slowest month too. If it can't cover the payment, set payment money aside in the busy months or borrow less.",
        ],
        [
          'Last year had a one-time windfall or a one-time big repair.',
          'Work it out with and without that item. Show the lender both, with the paperwork.',
        ],
        [
          'You land between 1.10 and 1.25.',
          "Don't give up yet. Ask an SBA lender about a small loan, or try a smaller amount or a longer term.",
        ],
        [
          'The loan is to buy a store or buy out a partner.',
          "SBA wants at least 1.25 for your first store or a partner's share, and 1.15 to add a store. Work on the price or the amount first.",
        ],
      ],
    },
    fivecs: {
      counter: [
        [
          'The store is too new to show a cash flow record.',
          'Lead with your own money in, your credit and a short plan. Show how the payment gets covered.',
        ],
        [
          "Cash flow is strong, but the purchase won't pay itself back.",
          'Skip the loan, even if the lender would say yes. Save for it or pick a buy that earns.',
        ],
        [
          "Cash flow can't cover the payment this year.",
          "Don't lean on collateral to save it. Ask for less, or work on profit with the free SBDC and apply later.",
        ],
      ],
    },
    fundingpaths: {
      counter: [
        [
          'The cheapest loan would arrive after the season you need it for.',
          'Make a smaller buy from cash above your cushion. Use the fast offer only if the stock will clearly earn more than it costs.',
        ],
        [
          "The cheapest total cost comes with a payment you can't carry.",
          'Ask for a longer term or borrow less. A bit more interest beats missing payments.',
        ],
        [
          "It's an investor offer, so there is no rate.",
          "Write down their share of a good year's profit, times the years you plan to run the store. Compare that with the loan's cost.",
        ],
        [
          "The money would cover a loss you haven't fixed.",
          "Don't pick any of them yet. Take your numbers to the free SBDC and fix the loss first.",
        ],
      ],
    },
    shopcapital: {
      counter: [
        [
          'The money is for a slow month or an old debt.',
          'Pass, even if the terms look fair. Call the free SBDC and ask your credit union about a term loan.',
        ],
        [
          'You plan to ask a bank for a loan soon.',
          'Talk to the bank before you accept. Ask how a Shopify lien would affect your loan.',
        ],
        [
          "Holiday stock will surely sell, and the bank can't move in time.",
          'Work out the yearly rate first. If the stock earns more, take it once and only for that stock.',
        ],
        [
          'A new offer shows up before the last one is paid.',
          'Let it sit. Finish paying the first one, and build your cushion from sales.',
        ],
      ],
    },
    mca: {
      counter: [
        [
          'You already have an advance and the debits are too much.',
          'Turn down any new advance. Ask for a reconciliation in writing, then call the SBDC or your credit union about a cheaper term loan.',
        ],
        [
          'They put the yearly rate in writing, and it looks okay.',
          'Search the contract anyway. Walk away if it has a confession of judgment, and have a lawyer explain any personal guarantee.',
        ],
        [
          'You turned it down, but a bill is still due this week.',
          'Call whoever you owe today and ask for a later date. Then call the free SBDC about what to do next.',
        ],
      ],
    },
    persguar: {
      counter: [
        [
          "The lender says the guarantee can't be limited.",
          'Ask them to cover this loan only and strike "all debts". On a regular loan, ask a credit union if it would waive the guarantee.',
        ],
        [
          'It is an SBA loan and you own 20% or more.',
          "You have to sign a full guarantee, and the lender can't waive it. Compare a regular loan before you sign.",
        ],
        [
          'You and your spouse own the house together.',
          "Don't settle it with the loan officer alone. Ask a lawyer in your state what your signature puts at risk.",
        ],
        [
          'You already signed one.',
          'Get a copy and check if it reaches later loans. Ask the lender to release or lower it as the loan gets paid down.',
        ],
      ],
    },
    loanmeeting: {
      firm: 'Never make up, hide or change a number to make the package look better.',
      counter: [
        [
          "You don't know yet if this lender makes loans like yours.",
          'Make a short call first. Ask for their document list and their DSCR target, then build the package to fit.',
        ],
        [
          "Your tax returns or books aren't finished.",
          "Tell the officer what's missing and when you'll have it. Move the meeting if the numbers aren't ready.",
        ],
        [
          'One of your years looks bad.',
          'Bring it up before they find it. Say what happened, what you changed, and show the months since.',
        ],
      ],
    },
    buscredit: {
      counter: [
        [
          'The bill is wrong, or the goods never came.',
          "Write to the vendor before the due date and say what's wrong. Pay the part you agree you owe.",
        ],
        [
          "You can't cover every bill due this week.",
          'Call the vendor before the due date and ask for a new date. Get it in writing and keep it.',
        ],
        [
          'Paying early would eat into your cushion.',
          'Pay on the due date instead. That still counts as paying within terms.',
        ],
      ],
    },
    // Your business plan and building
    planreaders: {
      counter: [
        [
          'The lender or investor has their own form or list.',
          'Use theirs. Copy your answers over from the master so the words and numbers still match.',
        ],
        [
          'Nobody is asking for a plan, and you just need direction.',
          'Skip the lender and investor versions. Keep a short, dated master copy and use it to run the store.',
        ],
        [
          'Something big changes before the three-month check.',
          'Update the master now. A lost lease or a sudden sales drop makes the old numbers wrong.',
        ],
      ],
    },
    investorfit: {
      firm: 'Never take investor money, even from family, before a lawyer checks the deal.',
      counter: [
        [
          'Your idea could grow far beyond one store.',
          'Pitch only that part to an angel. Keep the store itself on a loan, a note or a revenue share.',
        ],
        [
          'The person wants to work in the store as a partner.',
          'A share of the store may fit here. Have a lawyer write down the work, the pay and how either of you can leave.',
        ],
        [
          'Even a note or revenue share would strain your slow months.',
          "Don't take the money yet. Start with a smaller version you can pay for from saved profit.",
        ],
      ],
    },
    buildingneeds: {
      firm: 'Broken alarms and blocked exits get fixed now, whatever the savings say.',
      counter: [
        [
          'The system is already failing or past its years.',
          "Don't start a slow savings plan for it. Get a pro to look now, and get prices for the repair.",
        ],
        [
          'You rent the building.',
          'Read the lease for who fixes what. Save for your parts, and ask the landlord in writing about the rest.',
        ],
        [
          'The full set-aside would drain your cushion.',
          'Start with the system that would do the most harm if it failed next. Add the others as cash allows.',
        ],
      ],
    },
    // Staying safe and well thought of
    alone: {
      firm: 'If someone demands money, hand it over.',
      counter: [
        [
          'Walking over to greet someone feels unsafe.',
          'Say hello from the counter and stay near the front door. Call or text someone.',
        ],
        [
          "Your check-in person doesn't answer your text.",
          "Text your manager or a coworker instead. Keep trying until someone knows you're there alone.",
        ],
        [
          'The drawer is too full, but a customer is watching.',
          "Don't move cash in front of them. Drop the big bills in the safe once they've left.",
        ],
      ],
    },
    downstairs: {
      firm: 'Never go down with someone who makes you uneasy, and never take a child down without their parent.',
      counter: [
        [
          "You're not comfortable, but there's too much to carry up.",
          'Bring up a few pieces, or show photos on your phone. Offer a time when two people are working.',
        ],
        [
          "You're alone and other customers are in the store.",
          'Stay up front. Offer to hold the item, or set a time when someone else can watch the counter.',
        ],
        [
          'You went down for a book and a customer followed you.',
          "Say you're needed at the counter and have them go up first. If they won't let you leave, call 911.",
        ],
      ],
    },
    kidsback: {
      firm: 'Never take a child alone into a closed room or the basement.',
      counter: [
        [
          'A child is hurt or in danger in a back room.',
          "Go help right away. Keep the door open, call out for another adult, and call 911 if it's serious.",
        ],
        [
          'A child has already gone downstairs on their own.',
          'Call them up from the top of the stairs. No answer? They may be hurt, so go now, with another adult if one is there.',
        ],
        [
          "The item can't be carried up and no parent is there.",
          'Tell the child it has to wait. They can come back and see it with their mom or dad.',
        ],
      ],
    },
    protect: {
      firm: 'Never use deadly force just to protect property, and never leave a weapon loose behind the counter.',
      counter: [
        [
          "You can't lock a gun up every time it's off you.",
          "Don't keep one at the store. Pick another option from the table, like a panic button or an alarm.",
        ],
        [
          'The law may bar you from having a gun.',
          'Leave guns out of your plan and ask a lawyer. Use check-ins, a low drawer, cameras and a panic button.',
        ],
        [
          'You, or someone close to you, is having a very dark time.',
          'Keep guns out of the plan. Call or text 988, the free crisis line, any hour. Use check-ins and a panic button.',
        ],
      ],
    },
    adult18: {
      firm: 'Never show or sell anything from the 18+ section to someone under 18.',
      counter: [
        [
          "A parent says it's fine for their kid.",
          "Still say no, and don't sell it if it's for the kid. The parent can look alone while the kid stays in another section.",
        ],
        [
          "Someone young-looking says they're an adult.",
          "Don't argue or guess. Ask kindly for a photo ID, and let them stay if it shows they're 18 or older.",
        ],
        [
          "The ID looks wrong or doesn't match the person.",
          "Don't make the sale and don't accuse them. Say, \"Sorry, I can't sell that one,\" and get the manager if they argue.",
        ],
        [
          "You're under 18 yourself.",
          "Don't handle, show or ring up anything from that section. Get an adult coworker or the manager to do it.",
        ],
      ],
    },
    askleave: {
      firm: 'Never touch anyone, block a door or chase, and never turn someone away for who they are.',
      counter: [
        ["They're threatening someone or have a weapon.", 'Skip the ask. Move away, get out if you can, and call 911.'],
        [
          "They seem sick, hurt or badly confused, or won't wake up.",
          "Don't send them outside. Call 911 and stay where you can see them until help comes.",
        ],
        [
          "It's a young child with no grown-up around.",
          "Don't send them out alone. Ask who they came with, and get your manager to help reach a parent.",
        ],
      ],
    },
    townsees: {
      firm: 'Always keep anything adult away from kids.',
      counter: [
        [
          "One person complains loudly, but your regulars don't mind.",
          "Don't drop the line over one voice. Hear them out, then look at who still comes in and what they buy.",
        ],
        [
          'The line some people dislike is what pays your rent.',
          "Keep it, off the front window and out of kids' sight. Put extra work into being a good neighbor.",
        ],
        [
          'People object to who you welcome, not what you sell.',
          "Don't weigh that as a cost. Keep welcoming everyone and treat every customer the same.",
        ],
      ],
    },
    edgeposts: {
      firm: 'Never post something that could hurt a real person.',
      counter: [
        [
          'Something bad just happened and people are hurting.',
          "Hold the edgy post, even if it's approved. Stay quiet, or share a way to help.",
        ],
        [
          'A book or event at the store is political by itself.',
          "You can still post it. Share the plain facts, like what it is and when, and get the owner's OK first.",
        ],
        [
          "The post is already up and it's hurting someone.",
          "Take it down and tell the owner right away. Say sorry plainly, and don't argue in the comments.",
        ],
      ],
    },
    pushback: {
      firm: 'Never answer pushback with threats or false claims.',
      counter: [
        [
          'Someone is in danger right now.',
          "Don't stop to sort it or log it. Get safe and call 911, then write it down after.",
        ],
        [
          'You get a lawsuit or a cease-and-desist letter.',
          "Don't answer it yourself, even once. Save every page and call a lawyer right away.",
        ],
        [
          'The complaint is right.',
          "Don't just wait for it to fade. Fix the problem, thank the person, and say what you changed.",
        ],
        [
          'A false claim about the store is spreading.',
          'Save a copy with the date before it disappears. Talk to a lawyer before you name anyone in public.',
        ],
      ],
    },
    caught: {
      firm: 'Never grab, block a door, chase, follow anyone outside or search a bag.',
      counter: [
        [
          "You're not sure you saw them take anything.",
          "Don't mention the item. Say hello, ask what they're looking for, and stay nearby to help.",
        ],
        [
          "They're angry, or walking over feels unsafe.",
          'Skip the offer, stay near the counter and let them go. Call 911 if anyone is in danger.',
        ],
        [
          'The person taking things is a coworker.',
          "Don't confront them. Write down what you saw and tell the manager or owner in private.",
        ],
      ],
    },
    aftertheft: {
      firm: 'Never ask for money in exchange for not calling the police.',
      counter: [
        [
          "You're not sure you have the right person.",
          "Don't call a family or send a letter. Give the clip to the police and let them find out who it was.",
        ],
        [
          'They threatened or hurt someone.',
          'Skip the gentle first steps. Call the police, give them the clip and the note, and ask about a trespass notice.',
        ],
        [
          "You're worried a child won't be safe if the parent is told.",
          "Don't call the parent yourself. Tell the police what worries you before anyone contacts the family.",
        ],
      ],
    },
    shooter: {
      firm: 'Leave your things behind, and always show police empty, open hands.',
      counter: [
        [
          'The nearest way out leads toward the shooter.',
          "Don't take it. Use the other way out, or hide if you can't get there safely.",
        ],
        [
          "Other people freeze or won't leave.",
          "Tell them once to come with you, then go. Don't stay behind to talk them into it.",
        ],
        [
          "You have to hide and the door doesn't lock.",
          'Block it with heavy things. Turn the lights off, silence your phone, and stay quiet and out of line with the door.',
        ],
        [
          "You're hiding and talking could give you away.",
          "Turn your phone's sound all the way down. Call 911, don't talk, and leave the line open.",
        ],
      ],
    },
    emergplan: {
      firm: 'Never lock or block an exit while people are inside.',
      counter: [
        [
          'The danger is a fire.',
          "Don't use the hide room or the basement. Get everyone out, go to the meet spot, and call 911.",
        ],
        [
          'No room has a solid door that locks from inside.',
          "Pick the strongest door that isn't a way out. Add a door wedge on the inside, and ask the fire department before adding a lock.",
        ],
        [
          'Someone upstairs may not hear a knock or manage the stairs.',
          'Ask them now what would work. Write it on the plan so you can tell 911 who needs help.',
        ],
      ],
    },
    // Cleaning and upkeep
    sweep: {
      counter: [
        [
          'The store is open and people are using the door.',
          "Don't leave a pile there. Sweep one section at a time and pick up each small pile right away.",
        ],
        ['The mess is wet.', "Put the broom away. Wipe or mop it, and put out the wet floor sign until it's dry."],
        [
          "There's broken glass on the floor.",
          "Keep people back and sweep that spot by itself first. Don't pick up pieces with bare hands.",
        ],
      ],
    },
    mop: {
      firm: 'Never mix floor cleaner with bleach or any other cleaner.',
      counter: [
        [
          "It's one spill in the middle of the day.",
          'Put out the sign and mop just that spot. Save the whole floor for closing.',
        ],
        [
          'Customers need to walk through while you mop.',
          "Do one side at a time so there's a dry path. If you can't leave one, wait until closing.",
        ],
        [
          'The floor is wood or laminate.',
          'Use a barely damp mop, never a wet one. Ask the manager which cleaner the floor maker allows.',
        ],
      ],
    },
    dust: {
      counter: [
        [
          'Customers are standing under the high shelves.',
          'Dust a quiet section instead. Do the high shelves before opening or after closing.',
        ],
        [
          "You can't reach the top safely from the step stool.",
          'Leave it and tell the manager what you skipped. Never climb a shelf or a chair.',
        ],
        [
          'The shelf is full of books.',
          "Don't use a damp cloth around them. Follow the book dusting steps, a few books at a time.",
        ],
      ],
    },
    glass: {
      counter: [
        [
          'The sun is beating on the window.',
          'Do the shaded glass first. Come back to this one when the sun has moved.',
        ],
        [
          "It's a screen, or the glass is tinted or coated.",
          "Don't mist it. Use a clean dry cloth, and ask the manager before using any cleaner.",
        ],
        [
          'The glass is chipped or cracked.',
          "Don't press on it or wipe it. Keep people away from it and tell the manager right away.",
        ],
      ],
    },
    restroom: {
      firm: 'Never mix bleach with ammonia or any other cleaner.',
      counter: [
        [
          'Someone was sick in there.',
          'Close the restroom. Follow the sick-guest cleanup steps instead of this routine.',
        ],
        [
          'Soap, towels or paper runs out between cleanings.',
          'Restock it right now. The full cleaning can wait for its usual time.',
        ],
        [
          'Customers keep needing the restroom while you clean.',
          'Restock and wipe up what you can see. Save the disinfecting for a quiet time, when it can sit as long as the label says.',
        ],
      ],
    },
    kidswipe: {
      firm: "Keep wipes and sprays where children can't reach them.",
      counter: [
        [
          'Kids are playing there right now.',
          'Just bag the toys that went in mouths. Do the wiping after they leave, so surfaces can stay wet and air dry.',
        ],
        [
          'A toy or book would be ruined by getting wet.',
          'Take it out of the play area. Ask the manager if it can be cleaned another way or should be replaced.',
        ],
        [
          'Someone threw up in the play area.',
          'Close the area and move the kids out. Use the sick-guest cleanup steps, not the regular wipe-down.',
        ],
      ],
    },
    vacuum: {
      counter: [
        [
          'The carpet is wet.',
          'Blot it with towels and let it dry before you vacuum. If someone was sick, use the sick-guest cleanup steps instead.',
        ],
        [
          "The rug has fringe, or it's wool or delicate.",
          "Turn off the beater bar and stay off the fringe. If you can't turn it off, ask the manager first.",
        ],
        [
          'The store is busy or an event is going on.',
          'Pick up what you can see by hand. Vacuum before opening or after closing.',
        ],
      ],
    },
    mats: {
      counter: [
        [
          'The mat is soaked and customers are still coming in.',
          "Swap in a dry one. If you don't have one, take it up, put out the sign and keep dry mopping.",
        ],
        [
          'A corner stays curled after you flip or tape it.',
          'Take the mat up now. Tell the manager it needs replacing.',
        ],
        [
          'People are coming through the door while you clean it.',
          'Wait for a quiet minute before you lift it. A half-rolled mat in the doorway can trip someone.',
        ],
      ],
    },
    winter: {
      firm: 'Never leave ice on the walk or slush by the door for later.',
      counter: [
        [
          "The snow won't stop during open hours.",
          "Don't wait for it to end. Clear the entrance and walk in rounds, and spread ice melt each time.",
        ],
        [
          "A patch of ice won't come up.",
          "Spread ice melt, block that spot and send people around it. Tell the manager it's still there.",
        ],
        [
          "You're alone in the store and can't leave the counter.",
          'Put out the mats and the sign. Call the manager right away to get the walk cleared.',
        ],
      ],
    },
    books: {
      counter: [
        [
          'The book is old, loose or crumbling.',
          "Don't brush it. Lay it flat somewhere safe and ask the manager how to handle it.",
        ],
        [
          'You see mold or feel damp on a book.',
          "Don't brush or open it. Move it away from the other books, wash your hands, and tell the manager right away.",
        ],
        [
          'The cover is sticky or stained, more than dusty.',
          "Don't rub or spray it. Set it aside and ask the manager if it should come off the shelf.",
        ],
      ],
    },
    chemicals: {
      firm: 'Never mix two products, and never mix bleach with anything but water.',
      counter: [
        [
          "The bottle has no label, or you can't read it.",
          "Don't use it or sniff it. Set it out of children's reach and tell the manager.",
        ],
        [
          "There's no window, door or fan to move the air.",
          "Don't use strong products in there. Clean with soap and water, and ask the manager what's safe to use.",
        ],
        [
          "It's only dust, crumbs or a fingerprint.",
          'Skip the disinfectant. A damp cloth or a little soap does the job.',
        ],
      ],
    },
    leaks: {
      firm: 'If you smell gas or hear hissing, leave, touch no switches, and call from outside.',
      counter: [
        [
          "The small valve is stuck or won't turn.",
          "If water is spraying or flooding, shut the main and call the owner. For a drip, don't force it; use a bucket and report it.",
        ],
        [
          'The toilet is about to overflow.',
          'Close the valve behind it before you reach for the plunger. Plunge once the water stops rising.',
        ],
        [
          'Someone already poured drain cleaner into the clog.',
          "Don't plunge it, because it can splash on you. Close the restroom and tell the manager what was used.",
        ],
        [
          'Water is near outlets, cords or the electrical panel.',
          'Stay out of the water and keep others out. Shut the main only if you can reach it dry, then call the owner.',
        ],
      ],
    },
    sickclean: {
      firm: "Never mix bleach with anything but water, and keep everyone out until you're done.",
      counter: [
        [
          "You don't have gloves, a mask or the right bleach.",
          "Don't start. Block off the area and call the manager to bring supplies.",
        ],
        [
          'Bleach would ruin the surface.',
          'Use a disinfectant labeled for norovirus and follow its label. For carpet or a couch, soak it up and steam clean.',
        ],
        [
          'Books or other stock are close to the mess.',
          "Don't put bleach on them or sell them. Keep them inside the closed area and ask the manager what to throw out.",
        ],
      ],
    },
    // Getting the word out
    postright: {
      counter: [
        [
          'Your photo shows a customer or a child.',
          "Take it again with no people in it. To use a customer's face, get a written yes first, and never use a child's.",
        ],
        [
          "There's only one left, or it isn't in the store yet.",
          "Don't offer to hold one for everybody. Say how many there are, and ask the manager if you can offer to order more.",
        ],
        [
          'The news is a closing, a storm or a change in hours.',
          "Skip the selling lines. Post the plain facts: what changed, which days, and when you're open again.",
        ],
      ],
    },
    socialmistakes: {
      counter: [
        [
          "People can't act without the link, like a ticket page.",
          'Put it in the first comment, or spend one of your few link posts on it.',
        ],
        [
          "The item isn't in yet, so you can't take your own photo.",
          "Use the maker's photo if they allow it, and say it's coming. Post your own when it arrives.",
        ],
        [
          'Messages come in while customers are lined up at the counter.',
          'Serve the people in front of you first. Answer the messages as soon as the line clears.',
        ],
      ],
    },
    sellsocial: {
      counter: [
        [
          'Several people ask for the same last copy.',
          'Hold it for the first person who asked. Offer to order one for each of the others.',
        ],
        [
          'The buyer lives too far away to pick it up.',
          "Don't put it on hold. If you ship, send it once they've paid; if you don't, tell them kindly.",
        ],
        [
          'The pick-up day passed and nobody came.',
          'Stop holding it. Message them once, then put it back on the shelf for the next buyer.',
        ],
      ],
    },
    whichplatforms: {
      counter: [
        [
          'Customers keep telling you they found you somewhere else.',
          'Make that place one of your two. Drop the one nobody mentions.',
        ],
        [
          "You can't keep up with two right now.",
          'Keep your Google listing correct and post only on Facebook. Add the second when you have the time.',
        ],
        [
          'Most of your sales ship from your website.',
          'Local platforms matter less for you. Try Pinterest gift guides that lead to your website.',
        ],
        [
          "Your test month wasn't normal, like the holiday rush.",
          "Don't keep or drop anything yet. Test one more ordinary month, then decide.",
        ],
      ],
    },
    // Set it up right
    govorder: {
      firm: 'Never pay for an EIN, and never open without the permits you need.',
      counter: [
        [
          "You're about to sign a lease on a space.",
          'Talk to the city first. Ask if zoning allows your kind of shop there, then go back to the state filing.',
        ],
        [
          'Your business is not in Wisconsin.',
          'Keep the order, but not these fees and office names. Find yours on the Start or register screen.',
        ],
        [
          "You're stuck on a form and want to pay for help.",
          'Call the agency first, using the number on its own website. If you still need help, hire an accountant or lawyer you chose yourself.',
        ],
      ],
    },
    shopifyconnect: {
      firm: "Never share the owner's password, not even once.",
      counter: [
        [
          'Someone forgets their PIN while a line is waiting.',
          'Have a coworker ring people up on their own PIN. Ask the owner to set a new one.',
        ],
        [
          'A helper is only here for a day.',
          'Give them work away from the register, like shelving or bagging. If they must ring sales, set up their own PIN for that day only.',
        ],
        [
          'The owner will be away, and a job needs more access.',
          "Before leaving, the owner adds that one permission to the manager's own account. Remove it when they're back.",
        ],
      ],
    },
    // Running the shift
    scanner: {
      counter: [
        [
          "The barcode is torn, missing or won't read.",
          'Turn the scanner off so the on-screen keyboard comes back. Then type the number or the title.',
        ],
        [
          "It won't pair and a customer is waiting.",
          'Stop fixing it. Use the camera button or type the number, and work on the scanner after they leave.',
        ],
        [
          "The scanner is labeled for another tablet that's in use.",
          'Leave it there. Ask the manager for the spare and pair that one.',
        ],
      ],
    },
    // Buying stock
    buyused: {
      firm: "Never lowball a seller who doesn't know what they have, and never sell a moldy book.",
      counter: [
        [
          'One book in the box might be truly valuable.',
          'Keep it out of the one offer. Tell the seller, and suggest a second opinion before you agree on a price.',
        ],
        [
          'The box is wet, smells musty or has fuzzy spots.',
          "Don't look through it near your stock. Turn the box down kindly.",
        ],
        [
          "It's a good, clean book, but you already have plenty.",
          'Pass on it. Tell the seller you have enough copies right now, and name a place that takes donations.',
        ],
        [
          "The books carry another store's tags or a library's marks.",
          'Wait on the offer. Check with that store or library first.',
        ],
      ],
    },
    rarebooks: {
      firm: "If you think a seller's book may be valuable, tell them before you make an offer.",
      counter: [
        [
          'The first look shows a book-club copy or a worn, common printing.',
          'Skip the deeper checks. Price it like your other used books and move on.',
        ],
        [
          "You can't find any sold prices for it.",
          "Don't guess, and don't copy asking prices. Ask a specialist dealer before you buy or price it.",
        ],
        [
          "It's an older book with no number line.",
          "Look up that publisher's first-edition marks in a reference guide, or ask a specialist dealer.",
        ],
        [
          "The seller wants an answer now and you aren't sure.",
          "Don't make a rushed offer. Say you need time to check, take photos, and set a day to call them.",
        ],
      ],
    },
  };
  Object.entries(RULES).forEach(([id, r]) => {
    if (B.lessons[id]) Object.assign(B.lessons[id], r);
  });
})();
