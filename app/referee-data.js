// The app as the neutral referee (Christian, Dec 7 2026). Fixed starter content for referee.js and away.js:
//   RULES      starter house rules, each with the why for the person following it and for the store, and what happens
//              when it's broken. The owner keeps, edits or skips each one; nothing is live until they do.
//   CALLS      kinds of decisions that land on staff (hours cut, raise not now, a rule enforced...), with the questions
//              that make the owner weigh the consequences before deciding.
//   FAIR       the "performance or personal?" questions asked before any write-up.
//   HR_GUIDE   being your own HR in a few plain rules.
//   SITUATIONS what staff ask when the owner is away, and how away.js answers from the owner's limits.
// RULES for this file: plain words, no invented numbers; evidence lives in why-data.js (theme 'fairness').
(function(){
  // [id, area, rule, why for you (the person following it), why for the store, if it's broken]
  const RULES = [
    ['late', 'Time', 'Clock in at your shift start. If you\'ll be more than 5 minutes late, text the person in charge before your shift starts.',
      'A heads-up means nobody is guessing, and a late day stays a small thing instead of a talk.',
      'One person short at opening means a locked door or a line. A text lets someone cover.',
      'First time: a reminder. It keeps happening: a coaching talk with the dates. After that, a written warning.'],
    ['callin', 'Time', 'If you\'re sick, call or text the person in charge as early as you can, 2 hours before your shift if possible. No need to give a medical reason.',
      'You get to rest without worrying, and your private health stays private.',
      'Two hours is enough time to find cover or change the hours on the door.',
      'No call, no show: a talk the same week. Twice in a short time: a written warning.'],
    ['swap', 'Time', 'You can swap a shift with someone at your level. Both of you tell the person in charge, and the schedule gets changed in the app.',
      'You can handle life without asking permission for every change.',
      'The schedule stays true, so pay and coverage stay right.',
      'A swap nobody wrote down: the person on the schedule is the one counted.'],
    ['phone', 'Floor', 'Phones stay out of sight when a customer is in the store, unless you\'re using one for work.',
      'Customers see you as the expert they came in for, not someone they\'re interrupting.',
      'In a small store the person at the counter is the store. Attention is what people come in for.',
      'A reminder in private. If it keeps happening: a coaching talk.'],
    ['drawer', 'Money', 'Count the drawer at the start and end of your shift. If it\'s off by more than $5, write it down with what you think happened. Never cover a shortage from your own pocket.',
      'Counting the same way every time means a short drawer is never pinned on you.',
      'Mistakes caught the same day are cheap. Hidden ones grow.',
      'An honest mistake written down: nothing happens. A shortage hidden or not written down: a written warning.'],
    ['discount', 'Money', 'Discounts follow the posted list. Anything else needs the person in charge, or the owner\'s limits in the app.',
      'You never have to decide alone whether someone "deserves" a deal.',
      'Every discount comes out of the margin that pays wages and rent.',
      'A reminder the first time. Discounts for friends or family without OK: a written warning.'],
    // Starter from a working bookstore owner (Dec 10 2026): condition first, then time.
    // Round 6 bot playtest (Dec 10): the odd moments a new person hits alone, with a safe starter answer each.
    // Starters only: the owner keeps, changes or drops each one in Store rules.
    ['bathroom', 'Customers', 'The restroom is staff only. Say kindly: "I\'m sorry, our restroom is staff only." Point to the nearest public one if the store has written where. A small child who can\'t wait, or someone who is unwell: use your judgment, walk them there and back, and write it down. If someone shows a medical card or doctor\'s note saying they need a restroom, let them use it. In Wisconsin the law can require this when 3 or more of us are working and no public restroom is close by.',
      'You have a kind sentence ready, and room to be human when it matters.',
      'A staff-only restroom keeps the back room, stock and cash safe.',
      'Not a discipline rule.'],
    ['agecontent', 'Customers', 'Adults can buy or order any book the store sells. You don\'t have to ask who it\'s for or judge it. If a request feels off, it\'s fine to say "Let me check with the owner and get back to you today," take their name and number, and tap I need the owner.',
      'You never have to be the one who decides what someone else\'s child reads.',
      'The store stays fair to every customer, and the owner makes the hard calls.',
      'Not a discipline rule.'],
    ['wrongchange', 'Money', 'Customer says they got the wrong change: stay calm, don\'t argue, never pay from your own pocket. Up to the make-it-right limit, you may give it now and write it down. More than that: "I\'ll count the drawer at close and call you today." Write their name, number and the amount. At count-out, if the drawer is over by about that amount, the store pays them back.',
      'The drawer count settles it, so it is never your word against theirs.',
      'Customers are treated fairly and the drawer stays honest.',
      'Not a discipline rule, unless it keeps happening: then more cash practice.'],
    ['firstaid', 'Safety', 'Small injury (nosebleed, small cut, a fall that seems fine): get the first-aid kit, put on gloves, hand them what they need, and never give medicine. Clean blood with gloves and paper towels, bag it, wash your hands. Get the person\'s or parent\'s name and number and write what happened. Anything serious, or you\'re not sure: call 911.',
      'You know the first three things to do without thinking.',
      'A written note of what happened protects the person, you and the store.',
      'Not a discipline rule.'],
    ['building', 'Safety', 'Alarm won\'t arm, a lock won\'t lock, or the power or water acts up: never leave the store unlocked. Text the owner and the manager (numbers on Opening alone). Alarm won\'t arm: try once more, following the panel\'s screen; still no, lock every door, write the error it shows, and wait for a reply before you leave. A gas smell: get out and call 911.',
      'You know when to stay, when to leave, and who to tell.',
      'A building left unlocked or unsafe overnight costs far more than a late text.',
      'Not a discipline rule.'],
    // Round 7 (Dec 11): a lost child, a shoplifter, a dead register, a check, a pickup for a friend, a box of used books
    // and a website return had no answer where a new person looked. Starter rules; the owner edits them under Store rules.
    ['lostchild', 'Safety', 'A parent can\'t find their child: act right away, calmly. Ask the child\'s name, age and what they are wearing. Watch the door (or have someone stand there) so no child leaves without their grown-up. Call the child\'s name through the store and check the kids\' section, restrooms and back room. Not found in 5 minutes, or anything feels wrong: call 911. Then text the owner.',
      'You know the first steps without having to think.',
      'Minutes matter, and a store that acts fast keeps families\' trust.',
      'Not a discipline rule.'],
    ['theft', 'Safety', 'You think someone is taking something: stay friendly and safe. 1. Never block, grab, chase, search or accuse anyone. 2. Walk over and offer help ("Can I ring that up for you?"); that alone stops most of it. 3. If they leave, let them go. 4. Write down what was taken, the time and what they looked like, and tell the owner. 5. Any threat or weapon: step away and call 911.',
      'Nobody expects you to be a guard. Your safety comes first.',
      'A book is replaceable; a wrong accusation or an injury is not.',
      'Not a discipline rule.'],
    ['registerdown', 'Money', 'The register or tablet won\'t work (dead, frozen, after a power flicker): if it stopped in the middle of a sale, first look at Orders on the register; if the payment went through, don\'t charge again. Then check it is plugged in, then hold the power button to restart it. Only the card reader, scanner or receipt printer dropped? Follow How-to guides > Card reader, scanner or printer stopped working. Still down: take cash, or write each sale on paper (title or barcode, price, cash or card, time) to ring in later. Never write down card numbers. Text the owner. Power out completely: close the drawer and stay at the counter.',
      'Customers can still buy, and you have a plan while you wait.',
      'Sales get recorded later instead of lost.',
      'Not a discipline rule.'],
    ['check', 'Money', 'Personal checks: only the owner takes them (the owner deposits them on the bank app). Staff don\'t take a check. Owner in the store: kindly hand the customer to the owner. Owner not in: say "Checks go through the owner. Can I take a card or cash instead?" If not, offer to call or text the owner now, or hold the items until the owner is in (see Hold for a customer).',
      'You never have to judge a check: it goes to the owner.',
      'The owner deposits checks right away, and keeps the bounce risk with the one person who can follow up.',
      'Not a discipline rule.'],
    ['pickupother', 'Customers', 'Someone picking up an order for someone else: ask whose order it is and the phone number on it, and find it on Customer pickup. If both match, hand it over. A deposit already paid shows on the order ("$5 deposit taken"); they pay only the rest. Name or number doesn\'t match, or it feels off: politely hold it and call the number on the order.',
      'You can say yes quickly when it is clearly fine.',
      'The order reaches the right person and the deposit is counted once.',
      'Not a discipline rule.'],
    ['buyused', 'Stock', 'Someone wants to sell or donate used books: the owner decides what the store buys. Price used books shows which ones the store wants and what it offers (cash or store credit). Don\'t pay cash from the drawer unless the owner\'s rule says you can. Not sure? Thank them, take their name and number and a photo of the box, and tap I need the owner.',
      'You never have to haggle or guess a price.',
      'The store buys only what sells, at prices it can live with.',
      'Not a discipline rule.'],
    ['webreturn', 'Customers', 'A return of something bought on the store\'s website follows the same return rule as the counter. On the register, open Orders, search their name or email, open the order, tap Return, and refund it the way they paid. Can\'t find the order? Take their name, number and the item, and tap I need the owner.',
      'One rule for returns, wherever they bought it.',
      'Website customers get the same fair treatment, and the refund is recorded.',
      'Not a discipline rule.'],
    // Round 8 (Dec 11): more everyday asks with no answer. Starter rules; the owner edits them under Store rules.
    ['uncomfortable', 'Safety', 'Someone is making you uncomfortable (asks for your number, hangs around, personal comments): you never have to give out your number, last name, schedule or where you live. Say plainly: "I can\'t give that out. Is there a book I can help you find?" Stay behind the counter, keep your phone in reach, and text the owner or manager now (numbers on I need the owner). If they won\'t leave you alone or you feel unsafe, call 911. Write down what happened.',
      'You have the words ready, and permission to protect yourself.',
      'Staff who feel safe stay, and the store keeps a record if it happens again.',
      'Not a discipline rule.'],
    ['declined', 'Money', 'A card is declined: keep it quiet and kind, never say "declined" loudly. Say: "Sometimes these readers are fussy. Want to try again?" Declined twice: you may type the card in by hand on the register (tap Card, then the option to type the card in) with the customer there, or they can pay cash, or you hold the items until they have the money (see Hold for a customer). Never write a card number down or keep it to run later.',
      'You have words that save the customer\'s pride.',
      'They leave with their dignity and usually come back to buy.',
      'Not a discipline rule.'],
    // fixp1 (p02): low on change mid-rush had no answer. Where the rolls are is the owner's (Store facts), shown on the card.
    ['lowchange', 'Money', 'Low on change at the register (any time of day): 1. Ask the next customers kindly: "Do you have anything smaller, or a card?" 2. Get spare coin rolls and small bills from where the store keeps them (this card says where, once the owner fills it in). 3. Only someone allowed to open the safe opens it. They swap big bills for small ones and leave a slip in the safe: date, amounts, initials. 4. Nobody to help? Tell the manager: "Need change at the register." Never use your own money to make change.',
      'You have a plan for a rush, and the drawer still counts right at the end.',
      'A swap with a slip keeps the safe and the drawer matching, so nobody looks short.',
      'Not a discipline rule.'],
    ['holds', 'Customers', 'Holds are OK sometimes, but people forget them, so keep them short: up to 3 days. Take their name and phone, put the items behind the counter with a slip (name, phone, "hold until" date), and save it on Customer wants > Hold something we have, so it shows on Customer pickup. Text or call them the day before it runs out. Not picked up by the date: the items go back on the shelf. Longer than that: ask for a deposit, or ask the owner.',
      'You can say yes to a regular without checking first, and you know when to put things back.',
      'Forgotten holds tie up stock; a reminder and a set date keep it selling.',
      'Not a discipline rule.'],
    ['taxexempt', 'Money', 'A school, church or other group says it is tax-exempt. Outside Wisconsin, ask for your state\'s sales tax exemption form, filled in and signed; not sure it\'s right, ring it up with tax and tell the owner. In Wisconsin, step by step: 1. Ask for a filled-in Wisconsin form S-211 (exemption certificate): their name and address, what kind of business or group they are, the reason they are exempt ticked, and a signature. A Wisconsin nonprofit must also write its CES number (Certificate of Exempt Status). A government office or public school may give a purchase order or its CES number instead. 2. Anything missing, or not sure? Ring it up with tax as usual. The owner can refund the tax once a complete form comes in (Wisconsin gives 90 days). 3. Form complete: take the tax off this sale on the register (Shopify: "How to take the tax off in Shopify" on this answer\'s page). Not sure how? Ring it with tax and tell the owner. 4. Put the form with the receipt and tell the owner, not urgent, with the I need the owner button (managers: Note to the owner), so the owner files it. The store keeps these forms at least 4 years.',
      'You know exactly what paper to ask for, and ringing it with tax is always a safe fallback.',
      'Without a complete form on file, the store owes the tax itself (Wisconsin DOR, S-211 instructions).',
      'Not a discipline rule.'],
    ['giftwrap', 'Customers', 'The store doesn\'t gift wrap. Kindly say: "Sorry, we don\'t wrap here, but I can put it in a bag for you." Offer a gift receipt (on the register after payment, tap Gift receipt). Something breakable, like a statue: find a box and packing material in the back and pack it safely for them.',
      'A small kindness you can give without asking.',
      'People come back to a store that makes giving easy.',
      'Not a discipline rule.'],
    // Round 9 (Dec 12) surprises with no answer; starters the owner should confirm (council check run-2026-12-12-loop).
    ['faint', 'Safety', 'A customer feels faint, dizzy or sick: 1. Not awake, or not breathing normally? Call 911 on speaker now and do what they say. Otherwise stay with them. 2. Help them sit or lie down. Don\'t make them stand up. 3. Water only if they are fully awake. 4. Call 911 if they pass out, have chest pain, trouble breathing, can\'t speak clearly, or you\'re not sure. 5. Text the owner.',
      'You don\'t have to judge how sick someone is. Staying with them and calling when unsure is always right.',
      'Fast help for a sick customer matters more than any sale.',
      'Not a discipline rule.'],
    ['broke', 'Customers', 'A customer breaks something by accident: 1. Check nobody is hurt. Keep kids away from the pieces. 2. Say: "Don\'t worry, accidents happen." 3. Don\'t charge them, unless the owner\'s rule says so. 4. Clean up with a dustpan or gloves, never bare hands. 5. Write down what broke and its price (Report damage), or tell the owner.',
      'You don\'t have to ask for money in an awkward moment.',
      'A kind word over a broken mug brings a family back; a bill sends them away.',
      'Not a discipline rule.'],
    ['pricetag', 'Money', 'The shelf tag and the register don\'t match: 1. Tag lower: charge the tag price. 2. Tag higher: charge the register price. 3. Register shows $0.00 or no price (with or without a tag)? Don\'t sell it at $0. Ask the owner or a manager for the price (call or text). Can\'t reach them? Set it aside with the customer\'s name and number. 4. Fix or pull the wrong tag. 5. Tell the owner which item it was.',
      'A clear rule means no haggling and no guessing in front of a line.',
      'Honouring the tag keeps trust; fixing it stops the next mix-up.',
      'Not a discipline rule.'],
    // Dec 18 2026 (real counter mistake, no names): money taken for a book under a short name, never ordered, and a date promised.
    ['paidorder', 'Money', 'Taking money for a book we\'ll order: 1. Ring it up with the full title and ISBN, never a nickname or "custom sale" alone, and put their name and phone on the sale. If they say "two more" or "a book for dad", get the titles before they leave. 2. Before they leave, save it in the app (Order a book, with the amount in Deposit taken) so it shows as paid. 3. Don\'t promise a day until it\'s ordered. Say: "I\'ll text you the day it ships." 4. It gets ordered the same day, used copies above all: a used copy left in a basket or saved for later can sell to someone else overnight. 5. Check out one customer\'s books at a time, and clear the basket of anything else first, so nobody\'s order gets mixed in or left behind. A paid order that isn\'t ordered turns red on Are my orders all in?',
      'You never have to remember it: the app does, and it nags until it\'s ordered.',
      'A paid order that never gets placed costs a customer\'s trust, often right before a holiday.',
      'Not a discipline rule.'],
    // Dec 22 2026 counter lesson: an ordered book arrived and nobody knew who it was for (rung up under a nickname), and
    // another customer's delivered book couldn't be found in the store, so it had to be ordered again.
    ['orderin', 'Money', 'A customer\'s ordered book came in: 1. Find who it\'s for: search the title in Are my orders all in? or Who\'s this?, never guess from the register. 2. Put it on the hold shelf behind the counter by last name, with a slip: name, phone, paid or still owes, today\'s date. 3. Mark it Arrived in the app and text them. 4. Can\'t tell who it\'s for? Hold shelf with a "Who is this for?" slip, and tell the owner today. A book that isn\'t on the hold shelf with a slip gets lost or sold.',
      'The slip answers "whose is this?", so you never have to guess.',
      'A book that came in and can\'t be found has to be bought twice.',
      'Not a discipline rule.'],
    ['giftcard', 'Money', 'A customer asks what\'s left on a gift card, or wants to use one: 1. Ask when they got it and how much it was for. 2. Look for that sale in the register\'s order history (search by date, amount or name). Gift cards may be rung up as a custom item there. 3. Found it and no later use: that\'s the amount. 4. Not sure what\'s left: don\'t guess. Take their name, number and the card\'s last 4 digits (if it has a number), and say: "I\'ll check with the owner and call you." Then tell the owner. 5. Using it today: write down the card, the amount used and the date, and tell the owner.',
      'Showing the screen answers it without any back and forth.',
      'Gift cards bring people back; a quick answer keeps that good.',
      'Not a discipline rule.'],
    ['coupon', 'Money', 'A coupon from another store, or a price match: 1. Say: "Sorry, we can only take our own coupons." 2. If the owner\'s rule says the store price-matches, follow that instead. 3. You can still give anything inside your discount limit (Need a decision? > discount).',
      'One plain answer for every coupon means nobody has to make up a policy on the spot.',
      'Big-chain coupons are paid for by big chains; a small store giving them away loses money on every sale.',
      'Not a discipline rule.'],
    // Round 11 (Dec 13) surprises with no store answer; starters the owner should confirm (council item C, run-2026-12-12-loop).
    ['cod', 'Money', 'A delivery driver wants cash on delivery (COD): 1. Don\'t pay cash from the drawer, unless the owner\'s rule says you can. 2. Ask: "Can you leave it and bill the store?" 3. If not, take the invoice (or a photo of it) and the driver\'s phone number. Call or text the owner. 4. The owner says pay: take a paid-out slip, keep the driver\'s receipt with it, and write it on the cash drawer screen. 5. No answer from the owner: don\'t pay. The driver can take the boxes back.',
      'You never have to decide alone to hand over store cash.',
      'Cash paid without an invoice can\'t be checked or gotten back.',
      'Not a discipline rule.'],
    ['group', 'Customers', 'Book club, or a group wants a bulk discount (say 10 copies): 1. Book club: members buy the club book at full price, the list price printed on the book (MSRP). That is part of being in the club, so no discount. Say: "Book club copies are the cover price. Thanks for being in the club!" 2. Another group wants many copies cheaper: you can give up to your own discount limit (Need a decision? > discount). 3. More than that: say "Thanks! The owner sets group prices. They\'ll call you." Write down their name, phone, the titles, how many, and the date they need them by. Tap I need the owner. 4. Not enough copies on the shelf? Start a special order now (Customer wants), so nothing is lost.',
      'You can say yes to your limit and pass the rest on, without haggling.',
      'Big orders are good business; the owner sets a price the store can live with.',
      'Not a discipline rule.'],
    ['job', 'Team', 'Someone asks for a job or wants to apply: 1. Be friendly and honest. Say: "Thanks for asking! We\'re not hiring right now." 2. Don\'t promise anything, not even "maybe later". 3. If they want to leave their name and number in case that changes, type them in the box below and save it for the owner. Not needed if they don\'t offer. 4. Don\'t ask their age, family or health.',
      'You don\'t have to know if the store is hiring. You just pass it on.',
      'Good people walk in; the owner never misses one, and nobody is promised a job by accident.',
      'Not a discipline rule.'],
    ['rude', 'Customers', 'A customer complains a coworker was rude to them: 1. Listen. Let them finish. 2. Say: "I\'m sorry that happened. Thank you for telling us." 3. Don\'t argue, and don\'t talk about your coworker or take sides. 4. Take their name and phone, and say: "The owner will follow up with you." 5. Tell the owner the same day, in private (a text or I need the owner), never in front of the coworker.',
      'You don\'t have to judge a teammate. You listen and pass it on.',
      'The customer feels heard, and the owner hears both sides fairly.',
      'Not a discipline rule.'],
    ['favor', 'Customers', 'A customer asks to charge a phone, or to leave a bag behind the counter: 1. Small favors are fine: a phone can charge if an outlet is free and it stays where you can see it. 2. Bags, money or valuables: don\'t take them behind the counter. Say kindly: "Sorry, we can\'t keep things back here." 3. Whatever you agree to, say kindly: "Sure, but the store can\'t be responsible for it." 4. Not sure? Ask the owner.',
      'You can be kind without taking on someone\'s things.',
      'Nobody can blame the store for a lost bag it never took.',
      'Not a discipline rule.'],
    // Round 13 (Dec 19): a box for someone who isn't the store (an upstairs guest, a neighbour). Starter; owner confirms.
    ['notours', 'Customers', 'A driver wants you to sign for a package that isn\'t for the store (an upstairs guest, a neighbor, a tenant): 1. Don\'t sign for it unless the owner has said staff may. 2. Ask the driver to deliver it to the person, or to leave their usual notice. 3. If the owner says yes: sign with your name, write the person\'s name on it, keep it behind the counter, and text the owner. 4. Never open it, and never hand it to anyone but that person or the owner.',
      'You never take on someone else\'s package without the owner\'s OK.',
      'A signed-for box is the store\'s problem if it goes missing.',
      'Not a discipline rule.'],
    // Round 13 (Dec 19, council r9): a cocoa spill on books matched only "broke something" (pieces, dustpans). Starter.
    ['spill', 'Customers', 'Something spilled (a drink or water) on books or the floor: 1. Hot drink? Check nobody is burned first (Someone got hurt). 2. Put a sign or a chair on the wet spot so nobody slips, or stand by it. 3. Then wipe the floor dry. 4. Move dry books away from it. 5. Wet books: blot with paper towels, don\'t rub. Stand them up with the pages fanned to dry. Don\'t put them back on the shelf. 6. A customer spilled it? Be kind, and don\'t charge them unless the owner\'s rule says so. 7. Tell the owner which books got wet. A leak from the ceiling or a pipe, or water near outlets or cords? Keep people away from it and call or text the owner now.',
      'Nobody slips while you deal with the books.',
      'Blotting saves pages that rubbing would tear.',
      'Not a discipline rule.'],
    // Round 16 (Dec 19, council r16): "can I bring my dog in?" had no answer (zv94, zv96). Service-animal part follows the
    // ADA (28 CFR 36.302(c)); the pet part is a starter the owner sets.
    ['ownerphone', 'Customers', 'A customer wants the owner\'s cell or personal number: 1. Don\'t give out the owner\'s personal number or home address, even if they insist. The numbers on your screens are for staff only. 2. Say kindly: "I can\'t give out personal numbers, but I\'ll make sure they get your message. The owner will call you if they choose to." You are never in trouble for saying no to this. If writing is easier, show them this line. 3. Take their name, number and what it\'s about, and send it to the owner on "I need the owner". 4. If they want to call back, give the store\'s own phone or email. 5. Upset or threatening: stay calm, don\'t argue, and open "Someone is making me uncomfortable".',
      'A personal number given out can\'t be taken back; a message taken gets the same result.',
      'Taking their name and number shows the customer they will be heard.',
      'Not a discipline rule.'],
    ['pets', 'Customers', 'A customer wants to bring a dog or other animal in: 1. First decide: service animal or pet. A service animal is a dog trained to help with a disability. If it\'s not obvious, you may ask only two things: "Is the dog needed because of a disability?" and "What task is it trained to do?" Never ask for papers or a vest, or to see the task. 2. Service animal: always welcome. 3. A pet, or an emotional-support animal (not a service animal under the ADA): the owner hasn\'t written a pet rule yet. Kindly say "Let me check," and text the owner. The customer may step outside for a moment while you check. 4. Any animal that is out of control or has an accident: kindly ask them to take it out. They are welcome back without it.',
      'Service animals are the law; asking more than the two questions is not allowed.',
      'A quick "let me check" keeps the customer welcome while the owner decides about pets.',
      'Not a discipline rule.'],
    ['online', 'Customers', 'A message on Facebook or the website asks if a book is in stock, or for a hold: 1. Only answer the store\'s messages if the owner has said staff do. If not, leave it for the owner. 2. To check: search the title in Title search, then look on the shelf. No Title search? Check the shelf and the Shopify POS product search. 3. Say only what you saw: "Yes, we have 1 copy on the shelf." 4. A hold follows the hold rule (Hold for a customer). 5. Not sure? Reply "Let me check and get back to you today," and tap I need the owner.',
      'You never have to guess. You say what you saw on the shelf.',
      'A quick, true answer online brings the customer in the door.',
      'Not a discipline rule.'],
    ['filming', 'Customers', 'Someone wants to film or take photos in the store: a quick phone photo or video for themselves is fine if it doesn\'t block the aisles or show other customers\' faces up close. Ask them to tag the store if they post it. Anything bigger (a crew, lights, a business shoot) or filming staff: ask the owner first.',
      'You can say yes or "let me check" without guessing.',
      'Posts are free advertising, and customers\' privacy is kept.',
      'Not a discipline rule.'],
    ['donation', 'Customers', 'A school, team or group asks for a donation (raffle basket, gift card, sponsorship): don\'t promise anything. Say: "Thanks for thinking of us! The owner decides these. Can I get your name, number, what it\'s for and the date?" Write it down and tap I need the owner (not urgent unless the date is close).',
      'You never have to say no or yes on the spot.',
      'The owner picks which causes to give to, and nothing is promised by accident.',
      'Not a discipline rule.'],
    // fixp13 (p29): snow on a book club day. The card under it (shifts.js A.weatherCard) has the words and the lists.
    ['weather', 'Safety', 'An event changed or cancelled because of the weather: 1. Check with the person in charge or the owner first. 2. Write one sentence on what is changing. 3. Put it on the door and on Facebook. 4. Tell everyone it touches: people signed up, customers with a hold, and the team still to come. 5. Write it here so the owner sees it.',
      'One clear sentence, told the same way to everyone, means fewer calls and nobody driving in for nothing.',
      'People remember how a store handled a snow day. Telling them early keeps them coming back.',
      'Not a discipline rule.'],
    ['lockout', 'Safety', 'Can\'t get in (key, lockbox or code won\'t work): don\'t force anything. Text the owner and the manager (numbers on Opening alone, which you can read on your phone from outside), and wait somewhere safe. Put an "Opening soon" note on the door if you have one.',
      'Being locked out is never your fault, and you have a next step.',
      'A forced door costs a lock and a day; a late opening costs an hour.',
      'Not a discipline rule.'],
    ['whereorder', 'Customers', '"Where\'s my order?": look them up on Customer pickup (it shows each order and saved request). Ordered but not here yet: "It\'s on its way. I\'ll have the owner call you with a date today," then tap I need the owner (Needed today). Never guess a date.',
      'You have an honest answer, even when you don\'t know the date.',
      'A promised call that happens keeps a customer; a guessed date loses one.',
      'Not a discipline rule.'],
    // Anchor 2 (a12): "customer was rude to me" found the coworker answer. This one is about you.
    ['rudeme', 'Customers', 'A customer is rude or yelling at you: 1. Stay calm. Keep your voice low and slow. 2. You don\'t have to take abuse: yelling, swearing or calling you names. 3. Walk away to the back if you need to, and call or text the owner (or tap I need the owner). 4. It\'s OK to say: "I\'ll have the owner call you." Take their name and number. 5. Tell the owner after, even if it ended fine. If you feel unsafe, call 911.',
      'You\'re never expected to take abuse. Stepping away is allowed.',
      'A calm handoff ends most of these, and the owner decides if that customer is welcome back.',
      'Not a discipline rule. Write down what happened so the owner can follow up.'],
    ['returns', 'Customers', 'Like new or unopened, within 30 days: a full refund the way they paid. Longer than that, or it looks read: store credit. Not sure? Use Need a decision? or ask the owner.',
      'Knowing the rule lets you say yes or no kindly, without calling anyone.',
      'Fair, steady returns keep regulars coming back and stop the few who take advantage.',
      'Not a discipline rule: if you weren\'t sure, write it down and the owner looks at it later.'],
    ['upset', 'Customers', 'If a customer is upset: let them finish, then say "I\'m sorry that happened. Let me see what I can do." Look it up (an order: Customer pickup). Offer what you\'re allowed to (Make something right, in Need a decision?, shows your limit), and promise a call by a set time for the rest. If they\'re rude or threatening, you can step away and text the person in charge.',
      'You\'re never expected to take abuse to make a sale.',
      'Most upset customers stay if they feel heard quickly.',
      'Not a discipline rule. Write down what happened so the owner can follow up.'],
    ['schedule', 'Hours', 'The schedule is posted at least a week ahead. Hours go to who is available, trained for the shift and reliable, in that order.',
      'You can plan your life, and you know what earns more hours.',
      'Steady schedules mean fewer call-outs and less turnover.',
      'If hours have to change, the reason is written down and shown to the person.'],
    ['raise', 'Pay', 'Raises follow the work, not the other way around. Each pay step lists what you can do alone and how steady you\'ve been. Reach the step, keep it up, and the raise comes at your next review, if the store\'s numbers can carry it.',
      'You know exactly what moves your pay, so it\'s never a guessing game, a mood or a favor.',
      'A raise given before the work feels random to everyone, including the person who got it. Tying pay to skills and steadiness keeps it fair and keeps the boss a boss.',
      'Not a discipline rule. If it\'s "not now", you\'re told why and what would change it.']];

  // Decisions that land on a person. ask: the questions the owner answers before deciding. ripple: lib/ripple.js kind.
  const CALLS = {
    hours:{t:'Cut or change someone\'s hours', ic:'⏱️', ripple:'hours',
      ask:['How much does the change save each week, and what does the store lose (coverage, service, them leaving)?', 'Is there a smaller change that does the job?', 'When will you look at it again?']},
    raiseno:{t:'A raise: not now', ic:'💵', ripple:'raise',
      ask:['What would the raise cost each year, with payroll taxes?', 'What would have to be true to say yes (sales, a skill level, a date)?', 'What happens if they leave over it: the cost of hiring and training someone new?']},
    raiseyes:{t:'A raise: yes', ic:'💵', ripple:'raise',
      ask:['What does it cost each year, with payroll taxes?', 'What is it for (a new skill, a review, the market)? Saying it keeps raises fair for everyone.']},
    rule:{t:'Enforce a store rule', ic:'⚖️', ripple:null,
      ask:['Which rule, and what exactly happened (dates, times)?', 'Has anyone else done the same thing? What happened to them?', 'Does the person know the rule? Was it shown to them?']},
    change:{t:'Change a store rule or policy', ic:'📜', ripple:null,
      ask:['What problem does the change fix?', 'Who does it cost something (time, pay, flexibility)?', 'When does it start, and how will everyone hear about it?']},
    other:{t:'Something else that affects staff', ic:'🧭', ripple:null,
      ask:['What are the options, including doing nothing?', 'What does each one cost the store, and what does it cost the people it lands on?', 'When will you look at it again?']}};

  // Performance or personal? Asked one at a time before a warning, a final warning or a separation.
  const FAIR = [
    ['facts', 'What exactly happened? Dates, times, what was seen or said.', 'Facts someone else could check. "Bad attitude" isn\'t a fact; "told a customer \'that\'s not my job\' on 12/3" is.', 'text'],
    ['rule', 'Which store rule or expectation does it break?', 'If there\'s no written rule, the fair first step is writing one and showing it, not a warning.', 'rule'],
    ['same', 'Would you write up anyone else on the team for exactly this?', 'Rules applied to some people and not others are the most common way a fair owner ends up looking unfair.', ['Yes, anyone', 'Not sure', 'No, probably not']],
    ['timing', 'In the last few months, did they complain about something, ask for an accommodation, take leave, report a problem, or have a personal falling-out with you or a manager?', 'Discipline right after any of these can look like payback, even when it isn\'t. The law calls it retaliation.', ['No', 'Yes']],
    ['feel', 'Apart from the work, how do you feel about them right now?', 'Everyone has feelings about people. Naming them is how you keep them out of the decision.', ['Fine, nothing personal', 'Annoyed or frustrated', 'Hurt or let down', 'I don\'t like them much']]];

  // Being your own HR: short, plain rules. Each one is backed in why-data.js (theme 'fairness') or official guidance.
  const HR_GUIDE = [
    ['Write facts, not feelings', 'Dates, times, what was seen or said. Someone who wasn\'t there should be able to picture it.'],
    ['Same rule, same result', 'Before acting, ask what happened the last time someone else did the same thing.'],
    ['Explain the why, even when the answer is no', 'People take bad news far better when the reason is real and told with respect. The reason is what the app keeps for you.'],
    ['Never act on a complaint against you', 'If someone complained, asked for an accommodation or took protected leave, wait, write down only facts, and if you\'re unsure talk to an employment lawyer before any discipline.'],
    ['Same boss every day', 'Be warm, but let pay, hours and discipline follow the written rules, never the mood or the friendship. Switching between friend and boss confuses people more than a steady, kind boss ever does.'],
    ['Raises follow the work', 'Pay for what someone already does, by the pay steps everyone can read. A raise given early, to be nice or to keep someone happy, has nothing to point to and sets the next one up as a negotiation.'],
    ['Know why they\'re here', 'Some people want the work, some want to be part of the place, some want to impress you. Ask early. The ones there to impress you need the work itself to become the reward, or they fade once they have.'],
    ['Cool off before a write-up', 'A day changes nothing about facts, and a lot about feelings. Nothing in a write-up should be news written in anger.'],
    ['Steps, not surprises', 'A talk, then a written warning, then a final warning. Each says what\'s expected and by when.'],
    ['Medical stays out', 'Health papers never go in the HR file or this app. "Can\'t lift over 20 lb until 1/15" is enough for the schedule.'],
    ['When in doubt, ask', 'Wisconsin, like most states, is at-will (Montana is not, once probation ends), but firing for a protected reason is still illegal. Your state labor department (in Wisconsin, the Department of Workforce Development) and the EEOC both answer small employers\' questions.']];

  // What staff ask while the owner is away. kind: limit (owner sets a number), rule (a house rule answers it),
  // ask (goes to the person in charge), emergency (call order). lim: the limit key in away settings.
  // Round k1 (Jan 2027, a coffee shop, a cleaning business and a game shop tried the app): starter answers for the moments a
  // bookstore never has. Same shape as RULES, plus [6] who they suit (A.suits). Starters: the owner keeps, changes or
  // drops each one in Store rules. 'nocounter' = the work is at the customer's place.
  // Food facts checked Jan 1 2027. Cooler 41°F or below (3-501.16) and what a food worker reports (2-201.11: vomiting,
  // diarrhea, jaundice, sore throat with fever, an open infected cut): FDA Food Code 2022, fda.gov/media/184685/download.
  // Throw out after 4 hours above 40°F: fda.gov, Food and Water Safety During Power Outages and Floods. Home 48 hours
  // after symptoms stop: CDC, Norovirus Facts for Food Workers. The nine big allergens: FDA, Food Allergies (FASTER Act).
  const FOOD = {only:['cafe']}, OUT = {only:['nocounter']}, GAMES = {only:['games']};
  // One rule for a cooler that is too warm: Need a decision? and the fridge step on the checklist (shifts.js) say the same.
  const WARM = ['Shut the door. Check the cooler is on, and check again with a second thermometer.', 'Write down the time and the temperature.',
    'Don\'t serve what is inside. Move it to a cooler that works, or onto ice.', 'Warm for 4 hours or more, or nobody knows how long? Throw it out. Never taste it to check.',
    'Tell the manager or the owner now. Take a new reading once it is fixed.'];
  const numbered = L => L.map((t, i) => (i + 1)+'. '+t).join(' ');
  const SHOPS = {not:['bookstore']};
  const KIND_RULES = [
    ['latestaff', 'Hours', 'Someone on the team is late or didn\'t show: 1. Call them, then text. Are they OK? 2. Coming late? Get the time they will be here, and tell who is waiting to go home. 3. Not coming, or no answer after 15 minutes? See who could cover, and ask them. 4. Nobody can? Ask the manager or the owner about opening late or doing less.',
      'You have one thing to do at a time, and it isn\'t yours to fix alone.', 'A call first finds the real problem. Most late people are on their way.', 'Late once with a call: nothing. Again and again: a coaching talk.', null, SHOPS],
    // Jan 1 2027 (k07, k11): starters for the owner to confirm
    ['cancelvisit', 'Customers', 'A customer cancels or skips a visit: 1. Say: "Thanks for telling me. No problem." Don\'t argue. 2. Ask one thing: "Would another day this week work?" Write down the new day. 3. They cancel for good? Ask what we could do better, and thank them. 4. Call or text the manager now, so nobody drives there. 5. A fee is the owner\'s call. Don\'t name one. 6. They paid ahead? Move it to the new day, or use A customer wants a refund.',
      'You have the words, and you don\'t have to talk about money.', 'A kind answer keeps them as a customer. Most people who skip come back.', 'Not telling anyone about a cancelled visit: a reminder.', null, OUT],
    ['cheating', 'Customers', 'Someone says a player cheats, or they argue about a rule: 1. Stop the game for a minute. "Cards down, please. Let me help." 2. Hear each player alone, away from the table. 3. A rules question? Read the card or the printed rules out loud. The person who runs the event decides, and that is final. 4. Can\'t prove it? Don\'t call anyone a cheater. Say you will watch the next game, and do it. 5. You saw it yourself? The person who runs the event decides if they are out for today. Say it quietly, not in front of everyone. 6. Write down who, what and when. Shouting, pushing or threats? Use Trouble between players at a table, or call 911.',
      'You don\'t have to know every rule or decide who is lying.', 'Players come back when they see it was fair.', 'Not a discipline rule.', null, GAMES],
    ['tabletrouble', 'Safety', 'Trouble between players at a table: 1. Someone is scared, grabbed or threatened? Call 911. 2. Go over and say: "Hey, we keep it friendly here. Please stop." 3. Ask the other player, away from the table: "Are you OK?" Offer another seat. 4. It keeps going? Say: "You need to leave for today." 5. They won\'t go, or you don\'t feel safe? Get the manager or the owner. 6. Write down what was said and who saw it.',
      'You don\'t have to decide who is right. You only have to stop it.', 'One player who makes others uneasy empties a table. People come back where it feels safe.', 'Not a discipline rule.', null, GAMES],
    ['openplay', 'Customers', 'Can they play here, and is there a table fee? 1. The owner sets this. Don\'t guess a price. 2. Ask who is in charge today, or tap I need the owner. 3. Say: "Let me check for you. We\'d love to have you play here." 4. Is an event on tonight? Its tables are for the people signed up.',
      'You never have to make up a fee or a rule at the counter.', 'One clear answer keeps the tables fair for everyone.', 'Not a discipline rule.', null, GAMES],
    ['allergy', 'Safety', 'An allergy question, never guess: 1. Say: "Let me check that for you." 2. Read the label or the recipe, every ingredient. The big nine: milk, eggs, fish, shellfish, tree nuts, peanuts, wheat, soy and sesame. 3. Tell them our tools and counters are shared, so a trace can get in. 4. Can\'t find it in writing? Say: "I can\'t be sure, so I wouldn\'t risk it." 5. Someone is reacting (swelling, hives, trouble breathing)? Call 911 now.',
      'You never have to remember what is in everything. "I can\'t be sure" is a good answer.', 'A wrong guess can put someone in the hospital.', 'Guessing about an allergy: a talk the same day.', null, FOOD],
    ['foodsick', 'Safety', 'Someone says our food or drink made them sick: 1. Very sick right now? Call 911. 2. Say: "I\'m so sorry. Thank you for telling me." Don\'t argue, and don\'t say what caused it. 3. On paper, write what they had, the day and time, and their name and number. 4. Stop selling that item. Keep what is left, covered and marked "do not use". 5. Tell the manager or the owner right away. They decide about calling the health department.',
      'You have kind words ready and don\'t have to decide who is right.', 'Acting fast can stop the next person getting sick.', 'Not a discipline rule.', null, FOOD],
    ['coolwarm', 'Safety', 'The cooler is above 41°F: '+numbered(WARM),
      'You don\'t have to judge food by its look or smell.', 'Food that got too warm can make people sick and still look fine.', 'Hiding a warm cooler: a written warning. Reporting one: thank you.', null, FOOD],
    ['wrongorder', 'Customers', 'A cold or wrong drink or plate: 1. Say: "I\'m sorry. I\'ll make you a new one right now." 2. Make it again, free, the way they asked. 3. They want their money back instead? Refund it the way they paid (A customer wants a refund shows your limit). 4. Throw the old one away. Never serve it again or put it back in stock.',
      'You can fix it on the spot without asking.', 'A new drink costs little. A customer who doesn\'t come back costs a lot.', 'Not a discipline rule.', null, FOOD],
    ['unsafe', 'Safety', 'You feel unsafe in a home or on a job: 1. Leave now. Leave the tools behind. You don\'t need a reason. 2. In danger, or someone won\'t let you go? Call 911. 3. Get to your car or a place with people, and lock the doors. 4. Call the manager or the owner. 5. Don\'t go back in, not even for the tools.',
      'Your safety comes before any job. Nobody is in trouble for leaving.', 'Tools and jobs can be replaced.', 'Not a discipline rule.', null, OUT],
    ['brokehome', 'Customers', 'We broke something at a customer\'s place: 1. Anyone hurt? Help them first. 2. Stop, and take a photo before you move anything. 3. Keep the pieces. Don\'t hide it. 4. Call the manager or the owner before you leave. 5. Tell the customer the same day: "I\'m sorry, this broke while we were working. The owner will call you today." Don\'t promise an amount or offer your own money.',
      'Saying it right away keeps an accident an accident.', 'Customers forgive a broken vase. They don\'t forgive finding it later.', 'An accident you told us about: nothing happens. Hiding it: a written warning.', null, OUT],
    ['lockedout', 'Customers', 'Nobody is home, or you can\'t get in: 1. Check the address, the day and the time. 2. Knock, then call and text the customer. 3. Tell the manager. 4. Wait 15 minutes where you can see the door. 5. Don\'t try windows or other doors. 6. Still nobody? Take a photo of the front door and ask the manager if you go to the next job.',
      'You know how long to wait, and the visit is on record.', 'A photo and a text settle it if the customer says nobody came.', 'Not a discipline rule.', null, OUT],
    ['runlate', 'Customers', 'Running late to a job: 1. Text the customer before the start time, not after. 2. Say: "Hi, we\'re running late today. We\'ll be there by ___. Is that still OK?" 3. It isn\'t OK? Offer another time. 4. Tell the manager. The next job today may need a text too.',
      'A text first means no angry face at the door.', 'People plan around us. A heads-up keeps them.', 'Late with no text, again and again: a coaching talk.', null, OUT],
    ['extrawork', 'Customers', 'The customer asks for extra work: 1. Say: "Happy to help. Let me check the time and the price." 2. Text the manager what they want. 3. Price and time agreed by text? Do it, and write it down. 4. No answer, or no time? Finish the work on the list. Say the manager will call about the rest.',
      'You never have to make up a price or say no by yourself.', 'Extra work nobody priced is work nobody gets paid for.', 'A reminder the first time.', null, OUT],
    ['missed', 'Customers', 'We missed something, or they aren\'t happy with the work: 1. Say: "I\'m sorry we missed that. We\'ll make it right." 2. Ask what was missed, and for a photo. 3. Still there? Fix it before you leave. 4. Already gone? Tell the manager, and offer the soonest time to come back. 5. No charge for fixing it. They want money back? Use A customer wants a refund.',
      'You have a clear way to fix it, so it stays small.', 'Going back once is cheaper than losing a regular.', 'A miss you fix: nothing happens. The same miss again and again: a coaching talk.', null, OUT],
    // Jan 1 2027 (k06): the keys people give us. Starter for the owner to confirm: safest default, no codes typed in the app.
    ['homekeys', 'Safety', 'Customers\' house keys: 1. Every key has a number tag. Never a name or an address. 2. The list of which number is whose stays with the owner. 3. Write your name and the time when you take a key, and again when you bring it back the same day. 4. Keys stay on you or locked up, never in the car overnight. 5. Lost one? Call the owner now, not tonight. The owner calls the customer and pays for the lock if they want it changed.',
      'If a key goes missing, the sheet shows you handed yours back.', 'A lost key with no address on it opens nothing.', 'A lost key you report right away: nothing happens. Hiding it: a written warning.', null, OUT],
    ['openedpacks', 'Returns', 'Opened packs or boxes coming back: 1. Opened card packs, booster boxes and blind boxes don\'t come back. Nobody can tell what was inside. 2. Say: "I\'m sorry, once a pack is open we can\'t take it back." 3. Pieces missing, or damaged from the factory? Take a photo, their name and number. The owner asks the maker. 4. Still sealed? Use A customer wants a refund. 5. They push back? Tap I need the owner.',
      'The same answer for everyone, so it isn\'t you against them.', 'An opened pack can\'t be sold again.', 'A reminder the first time.', null, GAMES],
    ['buycards', 'Stock', 'Someone wants to sell or trade cards or games: 1. Don\'t name a price. The owner decides what we buy and what we pay. 2. Say: "Thanks for bringing these in. Let me get your number, and the person who prices them will call you." 3. Take their name, number and photos of the best ones. 4. Don\'t keep their cards, and don\'t pay from the drawer, unless the owner\'s rule says so.',
      'You never have to guess what a card is worth.', 'One wrong price on a good card costs more than a day of sales.', 'Buying without an OK: a talk the same day.', null, GAMES],
    ['deposit', 'Money', 'A deposit or a preorder: 1. Write down the item, their name and number, the price, what they paid and what is left. 2. It came in? Find the paper or the order first, then ring up only what is left. 3. Never promise a date. Release days move. 4. They want the deposit back? Ask the owner first.',
      'The paper answers "what did I pay?", not your memory.', 'A deposit is the customer\'s money until they have the item.', 'A deposit not written down: a coaching talk.', null, GAMES]];
  // The same rule in other words where the starter would be wrong for that kind.
  const KIND_TEXT = [['returns', FOOD, 'Food and drinks don\'t come back. Cold, wrong or not good? Make it again, free, or give the money back the way they paid. Unopened beans, mugs or gift items: a full refund within 30 days. Never put food or drink back in stock.'], ['callin', FOOD, 'If you\'re sick, call or text the person in charge as early as you can, 2 hours before your shift if possible. Tell the manager, in private, if you have any of these: throwing up, diarrhea, yellow skin or eyes, a sore throat with a fever, or an open infected cut. You can\'t work around food with those. After throwing up or diarrhea, stay home until it has been gone for 48 hours. Anything else: no need to give a medical reason.']];
  // k3 (k02, k04, k05): no wet books in a cafe, and a cleaning customer who pays by check is not at a counter
  KIND_TEXT.push(['spill', FOOD, 'Something spilled (a drink, milk or water): 1. Hot drink? Check nobody is burned first (Someone got hurt). 2. Put the wet floor sign or a chair on the spot so nobody slips, or stand by it. 3. Broken cup or glass? Sweep it up with a broom and dustpan, never with your hands. 4. Wipe the floor until it is dry. Use the floor mop, not a counter cloth. 5. It touched food or clean cups? Throw the food out, and wash the cups. 6. A customer\'s drink? Be kind, and make a new one free. A leak from the ceiling or a pipe, or water near outlets or cords? Keep people away from it and call or text the owner now.'],
    ['spill', GAMES, 'Something spilled (a drink or water) on a table, the floor or the games: 1. Hot drink? Check nobody is burned first (Someone got hurt). 2. Put a sign or a chair on the wet spot so nobody slips, or stand by it. 3. Lift dry cards and games away from it first. Ask before you touch a player\'s own cards. 4. Wipe the table and the floor dry. 5. Wet boxes or cards: blot with paper towels, don\'t rub. Don\'t put them back on the shelf. 6. A customer spilled it? Be kind, and don\'t charge them unless the owner\'s rule says so. 7. Write down what got wet. A leak from the ceiling or a pipe, or water near outlets or cords? Keep people away from it and call or text the owner now.'],
    // a check for more than the bill, with "send me the rest back", is a known scam: consumer.ftc.gov/articles/how-spot-avoid-and-report-fake-check-scams
    ['check', OUT, 'A customer pays by check: 1. It should say the business name, today\'s date, and the right amount in numbers and in words. And it is signed. 2. It is for more than the bill? Don\'t take it, and never give money back from it. That is a common trick. 3. Write the house or the invoice number on the back. 4. Put it in an envelope, not loose in the car. Say thank you, and that a receipt is coming. 5. Hand it to the owner the same day, or put it where the owner told you to.']);
  // In a stranger's house "the back" is the wrong way to go (k08).
  { const r = RULES.find(x => x[0] === 'rudeme'); KIND_TEXT.push(['rudeme', OUT, r[2].replace('Walk away to the back if you need to, and call', 'Go outside or to your car if you need to, then call')]); }
  const fits = x => !x || !window.SSApp || !window.SSApp.suits || window.SSApp.suits(x);
  // The rules that suit this kind of business. A bookstore gets exactly RULES.
  const rulesNow = () => RULES.map(r => { const o = KIND_TEXT.find(x => x[0] === r[0] && window.SSApp && fits(x[1])); return o ? r.slice(0, 2).concat(o[2], r.slice(3)) : r; })
    .concat(window.SSApp && window.SSApp.suits ? KIND_RULES.filter(r => fits(r[7])).map(r => r.slice(0, 6)) : []);
  const SITUATIONS = [
    ['refund', '🧾', 'A customer wants a refund or return', 'limit', 'refund', 'Refunds and returns up to (with or without a receipt)'],
    ['discount', '🏷️', 'A customer wants a discount', 'limit', 'discount', 'Discounts up to (%)'],
    ['comp', '🎁', 'Make something right (free item, waive a fee)', 'limit', 'comp', 'Make-it-right up to'],
    ['special', '📚', 'Special order with no deposit', 'limit', 'special', 'Special orders with no deposit up to'],
    ['supplies', '🛒', 'We ran out of supplies (bags, tape, receipt paper)', 'limit', 'supplies', 'Buy supplies up to'],
    ['sick', '🤒', 'I\'m sick, or someone called in', 'rule', 'callin', ''],
    ['upset', '😠', 'A customer is upset', 'rule', 'upset', ''],
    ['early', '🌨️', 'Close early (weather, nobody to cover)', 'close', 'early', ''],
    ['weather', '❄️', 'Event changed or cancelled (weather)', 'rule', 'weather', ''], // fixp13 (p29)
    ['vendor', '📦', 'A vendor or rep is here, or a delivery is wrong', 'ask', '', ''],
    ['money', '💵', 'The drawer is off, or a money question', 'rule', 'drawer', ''],
    ['hurt', '🚑', 'Someone got hurt, fire, break-in, or a threat', 'emergency', '', ''],
    ['firstaid', '🩹', 'A small injury (nosebleed, small cut)', 'rule', 'firstaid', ''],
    ['faint', '😵', 'A customer feels faint, dizzy or sick', 'rule', 'faint', ''],
    ['wrongchange', '🪙', 'A customer says I gave the wrong change', 'rule', 'wrongchange', ''],
    ['whereorder', '📦', '"Where\'s my order?"', 'rule', 'whereorder', ''],
    ['bathroom', '🚻', 'A customer asks to use the restroom', 'rule', 'bathroom', ''],
    ['agecontent', '📕', 'A request that feels off (age, content)', 'rule', 'agecontent', ''],
    ['building', '🔔', 'Alarm, lock, power or water problem', 'rule', 'building', ''],
    ['lockout', '🔑', 'I can\'t get in', 'rule', 'lockout', ''],
    ['lostchild', '🧒', 'A parent can\'t find their child', 'rule', 'lostchild', ''],
    ['theft', '🕵️', 'I think someone is stealing', 'rule', 'theft', ''],
    ['registerdown', '🖥️', 'Register, tablet or card reader won\'t work', 'rule', 'registerdown', ''],
    ['check', '✍️', 'A customer wants to pay by check', 'rule', 'check', ''],
    ['pickupother', '🤝', 'Someone picking up for a friend', 'rule', 'pickupother', ''],
    ['buyused', '📦', 'Someone wants to sell us used books', 'rule', 'buyused', ''],
    ['webreturn', '🌐', 'A return of a website order', 'rule', 'webreturn', ''],
    ['uncomfortable', '🛑', 'Someone is making me uncomfortable', 'rule', 'uncomfortable', ''],
    ['holds', '🗂️', 'Hold for a customer', 'rule', 'holds', ''],
    ['declined', '💳', 'A card is declined', 'rule', 'declined', ''],
    ['lowchange', '🪙', 'Low on change at the register', 'rule', 'lowchange', ''],
    ['taxexempt', '🏫', 'A school or group says it\'s tax-exempt', 'rule', 'taxexempt', ''],
    ['giftwrap', '🎁', 'Gift wrap, a gift receipt, or packing a gift', 'rule', 'giftwrap', ''],
    ['filming', '🎥', 'Someone wants to film or take photos', 'rule', 'filming', ''],
    ['donation', '🎟️', 'A group asks for a donation', 'rule', 'donation', ''],
    ['broke', '💥', 'A customer broke something', 'rule', 'broke', ''],
    ['pricetag', '🏷️', 'The tag price and the register don\'t match', 'rule', 'pricetag', ''],
    ['giftcard', '🎫', 'Gift card balance', 'rule', 'giftcard', ''],
    ['paidorder', '💵', 'I took money for a book we need to order', 'rule', 'paidorder', ''],
    ['orderin', '📦', 'A customer\'s ordered book came in', 'rule', 'orderin', ''],
    ['coupon', '✂️', 'A coupon from another store, or price match', 'rule', 'coupon', ''],
    ['cod', '💵', 'A delivery driver wants cash (COD)', 'rule', 'cod', ''],
    ['group', '📚', 'Book club copies, or a group wants a bulk discount', 'rule', 'group', ''],
    ['job', '🙋', 'Someone wants to apply for a job', 'rule', 'job', ''],
    ['rude', '🗣️', 'A customer complains a coworker was rude', 'rule', 'rude', ''],
    ['rudeme', '😣', 'A customer is rude or yelling at me', 'rule', 'rudeme', ''],
    ['favor', '🔌', 'Charge a phone, or leave something behind the counter', 'rule', 'favor', ''],
    ['notours', '📦', 'A package that isn\'t for the store', 'rule', 'notours', ''],
    ['spill', '☕', 'Something spilled (a drink, water, a leak)', 'rule', 'spill', ''],
    ['pets', '🐕', 'A customer wants to bring a dog or pet in', 'rule', 'pets', ''],
    ['ownerphone', '📵', 'A customer wants the owner\'s cell number', 'rule', 'ownerphone', ''],
    ['online', '💬', 'A Facebook or website message (in stock? a hold?)', 'rule', 'online', ''],
    // Round k1: one kind only ([6], A.suits)
    ['allergy', '🥜', 'An allergy question', 'rule', 'allergy', '', FOOD],
    ['foodsick', '🤢', 'Our food or drink made someone sick', 'rule', 'foodsick', '', FOOD],
    ['coolwarm', '🌡️', 'The cooler is too warm (above 41°F)', 'rule', 'coolwarm', '', FOOD],
    ['wrongorder', '🥤', 'A cold or wrong drink or plate', 'rule', 'wrongorder', '', FOOD],
    ['unsafe', '🛑', 'I feel unsafe here', 'rule', 'unsafe', '', OUT],
    ['brokehome', '🏺', 'We broke something at a customer\'s place', 'rule', 'brokehome', '', OUT],
    ['lockedout', '🚪', 'Nobody is home, or I can\'t get in', 'rule', 'lockedout', '', OUT],
    ['runlate', '⏰', 'We\'re running late to a job', 'rule', 'runlate', '', OUT],
    ['extrawork', '➕', 'They asked for extra work', 'rule', 'extrawork', '', OUT],
    ['missed', '🔁', 'We missed something, or they aren\'t happy', 'rule', 'missed', '', OUT],
    ['openedpacks', '📦', 'Opened packs coming back', 'rule', 'openedpacks', '', GAMES],
    ['buycards', '🃏', 'Someone wants to sell or trade cards', 'rule', 'buycards', '', GAMES],
    ['deposit', '💵', 'A deposit or a preorder', 'rule', 'deposit', '', GAMES],
    ['latestaff', '⏰', 'Someone is late or didn\'t show', 'rule', 'latestaff', '', SHOPS],
    ['cancelvisit', '📅', 'A customer cancels or skips a visit', 'rule', 'cancelvisit', '', OUT],
    ['cheating', '🃏', 'Cheating, or an argument about the rules', 'rule', 'cheating', '', GAMES],
    ['tabletrouble', '🎲', 'Trouble between players at a table', 'rule', 'tabletrouble', '', GAMES],
    ['openplay', '🪑', 'Can they play here? Is there a table fee?', 'rule', 'openplay', '', GAMES],
    ['other', '❓', 'Something else', 'other', '', '']];
  // The same topic with this kind's own things in the title, and no stack of books on a muffin order.
  const SIT_TEXT = [['supplies', FOOD, '🛒', 'We ran out of supplies (cups, lids, milk, sanitizer)'], ['supplies', OUT, '🛒', 'We ran out of supplies (cloths, bags, cleaner)'],
    ['supplies', GAMES, '🛒', 'We ran out of supplies (bags, sleeves, receipt paper)'], ['special', SHOPS, '📦', null]];
  const sitsNow = () => window.SSApp && window.SSApp.suits ? SITUATIONS.map(s => { const o = SIT_TEXT.find(x => x[0] === s[0] && fits(x[1])); return o ? [s[0], o[2], o[3] || s[2]].concat(s.slice(3)) : s; }) : SITUATIONS;
  // Topics that don't fit a kind (the owner's own rule for one brings it back). Nothing here hides one from a bookstore.
  const SIT_NOT = {not:['bookstore']}, SIT_HIDE = [
    [SIT_NOT, ['buyused', 'paidorder', 'orderin', 'group', 'agecontent']],
    [FOOD, ['bathroom', 'webreturn', 'special', 'holds', 'giftwrap', 'pricetag']],
    [OUT, ['uncomfortable', 'broke', 'lockout', 'building', 'faint', 'special', 'whereorder', 'webreturn', 'pickupother', 'holds', 'bathroom', 'registerdown', 'pricetag', 'lowchange',
      'wrongchange', 'money', 'giftwrap', 'giftcard', 'coupon', 'cod', 'theft', 'lostchild', 'pets', 'filming', 'favor', 'notours', 'spill', 'online', 'vendor', 'weather', 'taxexempt']]];
  // The 8 a person reaches for most, first; the rest fold under "All the others" (a bookstore keeps its one list).
  const SIT_TOP = [[FOOD, ['allergy', 'wrongorder', 'refund', 'foodsick', 'coolwarm', 'sick', 'upset', 'hurt']],
    [OUT, ['unsafe', 'brokehome', 'lockedout', 'runlate', 'extrawork', 'missed', 'sick', 'hurt']],
    [GAMES, ['refund', 'openedpacks', 'buycards', 'deposit', 'discount', 'upset', 'sick', 'hurt']],
    [SIT_NOT, ['refund', 'discount', 'upset', 'rudeme', 'sick', 'registerdown', 'money', 'hurt']]];
  // Pay steps: what earns each step, from the app's own numbers. tasks = everyday tasks at "I can do it" (skills.js
  // level 3+), teach = tasks at "I can teach it" (level 4), ontime = % on time over 90 days, weeks = weeks on the team.
  // No dollar amounts here (staff read this); the owner keeps amounts on the Team pay screen.
  const PAY_STEPS = [
    {id:'s1', t:'Starting', tasks:0, teach:0, ontime:0, weeks:0, note:'Learning the basics with someone beside you.'},
    {id:'s2', t:'Step 2', tasks:3, teach:0, ontime:90, weeks:8, NOTES:['Opens or closes, counts the drawer and checks in a delivery alone.', 'Does a normal job alone, start to finish, with nothing missed.'], get note(){ const A = window.SSApp; return this.NOTES[A && A.noCounter && A.noCounter() ? 1 : 0]; }},
    {id:'s3', t:'Step 3', tasks:5, teach:0, ontime:90, weeks:26, note:'Runs a shift alone, handles the odd cases.'},
    {id:'s4', t:'Lead', tasks:6, teach:2, ontime:95, weeks:40, note:'Trains others and is trusted to be in charge.'}];
  const LIMIT_DEFAULTS = {refund:25, discount:10, comp:15, special:40, supplies:40, early:'ask'};

  // RULES is read fresh each time: it follows the kind of business (rulesNow).
  window.SSReferee = {get RULES(){ return rulesNow(); }, get SITUATIONS(){ return sitsNow(); }, WARM, CALLS, FAIR, HR_GUIDE, SIT_HIDE, SIT_TOP, LIMIT_DEFAULTS, PAY_STEPS};
})();
