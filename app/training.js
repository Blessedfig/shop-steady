// Training: short courses for every job, each a few lessons and a quick check (all answers right to pass).
//   - Built-in courses cover the everyday work; the owner can edit any of them, hide ones that don't fit,
//     and add their own (store policies, how we greet people, anything).
//   - "Who it's for" sets the lowest level that sees a course (Ordering from vendors is managers only).
//   - Cash handling stays in the Cash drawer module (passing it is what unlocks the register); it is listed here.
//   - Passes are kept per person and shown to managers, and in store mode the tapped-in person is the one who passes.
//   - Every lesson says WHY, from the side of the person doing it ("Why this helps you"), and managers also see why it
//     helps the store. The owner adds their own reasoning, one quick prompt at a time (#/reasons, type or talk), and it
//     shows to the team as "Why we do it this way". Real owners' stories behind the advice: stories.js (#/stories).
// Data: the shared doc 'training' = {edits:{id:course}, custom:[course], hidden:{id:true}, done:{id:{name:iso}},
//   reasons:{'course|lesson title':{t, by, at} or {ok:true, by, at} when the owner agrees with the built-in why}}.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, uid} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const TR = () => { const s = S(); const t = s.training = s.training || {}; t.edits = t.edits || {}; t.custom = t.custom || []; t.hidden = t.hidden || {}; t.done = t.done || {}; t.reasons = t.reasons || {}; return t; };
  const tapped = () => A.whoNow();
  const teamHere = () => ((S().shifts && S().shifts.team && S().shifts.team[S().site]) || []);
  const actor = () => { const k = tapped(); if (k) return {n:k.n, tier:A.levelOf(k)}; return {n:A.me(), tier:S().tier}; };
  const touch = () => { const k = S().kioskWho; if (k){ k.at = Date.now(); A.save(true); } };
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const isMgr = () => RANK[S().tier] >= 3 && (A.demo || !A.myRole || RANK[A.myRole] >= 3);

  // [id, icon, title, for (lowest level), minutes, lessons [[title, text, why for the person doing it, why for the store]], quiz [[question, [options], right index]]]
  // Jan 1 2027 (k04, k08, k12: a new barista, cleaner and game clerk got bookstore lessons): a lesson or question may end
  // with {only:[...]} or {not:[...]} (A.suits, shell.js); BK(book line, line for everyone else) where swapping the word
  // isn't enough; {out} in a line becomes that screen's live title. A kind's own lessons take the place of the ones it
  // drops, so no course gets longer. Course ids never change, so passes keep counting. See fit() below.
  const BK = (book, other, by) => () => A.words().isBook ? book : (Object.entries(by || {}).find(([k]) => A.suits({only:[k]})) || [0, other])[1]; // by: {cafe:..} where one kind needs its own line
  const SHOP = {not:['nocounter']}, AWAY = {only:['nocounter']}, FOOD = {only:['cafe']}, CLEAN = {only:['cleaning']}, GAMES = {only:['games']}, BOOKS = {only:['bookstore']};
  const BUILT = [
    {id:'frontdesk', ic:'🛎️', t:'Front desk basics', names:[['cafe','First days behind the counter'],['nocounter','First days on the job'],['games','First days at the game counter']], for:'staff', min:5, lessons:[
      // starter day-1 lessons for a coffee shop, a crew that works at the customer's place, and a game shop
      ['Make the basics with someone beside you', '1. Watch each drink or dish made once. 2. Make it yourself with someone beside you, from the store\'s own recipe card. 3. Taste it together. Start with the few things people order most.', "Nobody expects you to know the whole menu today. Five things made well beats thirty half-remembered.", "The same recipe every time means the same taste, and less poured down the sink.", FOOD],
      ['Today\'s work', '1. Open {schedule} to see when you work. 2. Ask the person in charge for the addresses, and about keys, alarms and pets at each one. 3. Clock in when you start.', "You walk in knowing what to expect, so there are no surprises at the door.", "Nobody goes to the wrong place or sets off an alarm.", '#/schedule', AWAY],
      ['Load the car', 'Before you leave, check your supplies, tools, gloves and clean cloths against the list for today. Keep chemicals upright, closed and out of the seats.', "One missing thing can mean a drive back in the middle of a job.", "A full car in the morning keeps the whole day on time.", AWAY],
      ['Top to bottom, dry to wet', '1. Start high: dust the tops first, so it falls on what you haven\'t done yet. 2. Do the dry jobs (dust, sweep, vacuum) before the wet ones (wipe, mop). 3. Work from the far corner back to the door.', "You never clean the same spot twice, and you don't walk over your own wet floor.", "The same order every time is how nothing gets missed.", CLEAN],
      ['Done photos', 'When you finish, walk through once and look with fresh eyes. If your boss wants photos, take only the work you did: no people, mail, medicine or family pictures. Send them the way your boss asks and nowhere else.', "If anyone asks later, the photo shows it was done and nothing was broken.", "A quick photo settles most questions before they turn into a complaint.", AWAY],
      ['Help someone pick a game', 'Ask three things: how many players, how old, and how long they want to play. Then show two or three games that fit, not ten. Not sure of one? Read the box together or ask someone who has played it.', "You don't have to know every game. Three questions get you most of the way.", "A game that fits gets played, and people come back for the next one.", GAMES],
      ['Cards behind the counter', 'Keep single cards and packs behind the counter or in the locked case, facing the customer so they can see them. Take out one thing at a time, and put it back before you take out the next.', "With one thing out at a time, you always know what's missing.", "Cards are small and worth a lot, so they are the easiest thing to lose.", GAMES],
      ['Greet everyone', 'Say hello to each person within a few seconds of them coming in, even if you are busy. Eye contact and a smile are enough while you finish what you are doing.', BK("Someone who has been noticed is easier to help, kinder to you, and far less likely to slip something into a bag. Two seconds of hello makes the rest of your shift calmer.", "Someone who has been noticed is easier to help and kinder to you. Two seconds of hello makes the rest of your shift calmer.", {games:"Someone who has been noticed is easier to help, kinder to you, and far less likely to slip a pack into a pocket."}), BK("Regulars come back to the store where someone looked up. A hello is also the cheapest theft deterrent there is.", "Regulars come back to the store where someone looked up, even in a long line.", {games:"Players come back to the store where someone looked up. A hello is also the cheapest theft deterrent there is."}), SHOP],
      ['Customer pickup', 'Open {pickup}, type part of their name or phone number and you will see what is waiting. Hand it over, ring it up on the register, then tap Picked up.', "Tapping Picked up means nobody calls them tomorrow asking if they still want it, and nobody asks you where their order went.", BK("Paid-for orders leave the hold shelf, and the pickup list stays true.", "Finished orders leave the list, so it stays true."), {not:['nocounter','games']}],
      ['Check in a delivery', BK('Open {checkin}, pick the shipment that matches the packing slip and scan each item. Tap Mark 1 damaged for anything bent, torn or wet and set it aside. Tap Done checking in when the box is empty.', 'Open {checkin}, pick the shipment that matches the packing slip and scan each item. Tap Mark 1 damaged for anything bent, torn or wet and set it aside. Tap Done checking in when the box is empty.', {cafe:'1. Cold food first: check it is cold, then put it away before anything else. 2. Open {checkin}, pick the delivery that matches the slip and tap what came. 3. Tap Mark 1 damaged for anything crushed, leaking or open. 4. Tap Done checking in.'}), "The box only gets checked once. Whatever you catch now, the vendor credits. Whatever you miss turns into someone hunting for something that never came.", "Vendors only credit shortages and damage reported soon after delivery. This step is real money.", SHOP],
      ['We\'re out of…', 'When something runs out or runs low, scan it or type it in {out} and tap Out or Running low. Tick "A customer asked for it" if someone wanted it. The manager sees the list.', "Five seconds now means next time a customer asks, you get to say \"it's right here\" instead of apologizing.", "Empty shelves are sales nobody sees you lose. This list is how they get seen.", SHOP],
      ['Running low on supplies', 'Last bottle, last roll, last box? Type it in {out} and tap Out or Running low. The person who orders sees the list.', "Say it when you open the last one, and you never run out in the middle of a job.", "Ordering a week early costs less than a dash to the store.", '#/out', AWAY],
      // fixp11 (p25 #7): the three things a new hire did on day one, each with a link to its screen (5th item)
      ['Special orders', '1. Open {wantbook}. 2. Type what they want, their name and phone. 3. Save it. The owner orders it.', "The app tells you what to say and about any deposit, so you don't have to guess.", "A saved order with a phone number is a sale that comes back.", '#/wantbook', {only:['bookstore','retail'], not:['games','carlot']}],
      ['Gift cards', '1. Open {gift}. 2. To sell one: tap + Sell a new gift card, type the amount, tap Save the card. 3. To use one: type its number, tap Find. The store\'s rules (expires? online?) are under Sell a new gift card.', "The app keeps every balance, so you never do the math.", "Each card is money the store owes until it is used.", '#/gift', SHOP],
      ['Returns', '1. Open Return. 2. Tap the answers (bought here? receipt? how they paid?). 3. The app says what to do and what to say. Not sure? It sends it to the owner.', "You never have to decide a hard return alone.", "The same rule for every customer, whoever is working.", '#/away/refund', {not:['nocounter','cafe']}],
      // never guess on an allergy: FDA lists nine major allergens; the person asking decides, with the right facts
      ['Allergies and mix-ups', 'Someone says they have an allergy? Never guess. Get the person in charge, or read them the label. Made something wrong? Say sorry and make it right the way {rules} says.', "You are never the one who has to be sure. Asking is the right answer every time.", "A wrong guess about an allergy can put someone in the hospital.", '#/rules', FOOD],
      ['When you are not sure', BK('Use Ask the app on Today, or ask the shift lead. It is always fine to tell a customer "Let me find out for you."', 'Use Ask the app on Today, or ask the person in charge. It is always fine to tell a customer "Let me find out for you."'), "Nobody expects you to know everything in your first weeks. A wrong guess is what gets you in trouble; \"let me find out\" never does.", "One wrong promise costs more than one minute of a customer waiting."]],
      quiz:[
      ['A customer walks in while you are on the phone. What do you do?', ['Ignore them until the call ends','Smile or wave so they know you saw them','Hang up right away'], 1, SHOP],
      ['Someone asks if there are nuts in something and you aren\'t sure. What do you do?', ['Say you don\'t think so','Get the person in charge, or read the label together','Tell them to try a little'], 1, FOOD],
      ['Which do you do first in a room?', ['Mop the floor','Dust the high places','Wipe the sink'], 1, CLEAN],
      ['You open the last bottle of something. What do you do?', ['Nothing, there is still some left','Type it in {out} and tap Running low','Wait until it is empty'], 1, AWAY],
      ['A client isn\'t happy and you don\'t know what to promise. What do you say?', ['"It\'s free next time"','"Let me find out for you," then call your boss','Nothing'], 1, AWAY],
      ['A box arrives with one book bent. What do you do?', ['Shelve it anyway','Tap Mark 1 damaged on its line and set it aside','Throw it away'], 1, {not:['nocounter','cafe']}],
      [BK('A customer asks for a title we are out of. What else do you do?', 'A customer asks for something we are out of. What else do you do?'), ['Nothing','Add it in {out} and tick "A customer asked for it"','Tell them to try online'], 1, SHOP]]},
    {id:'specialorders', ic:'📚', t:'Special orders and pickups', for:'staff', min:4, only:['bookstore','retail'], not:['carlot'], lessons:[
      ['Taking an order', BK('Write down the exact item (title, author or product, and the ISBN or SKU if you can find it), the customer\'s name and the best phone number. Tell them how long it usually takes and ask a shift lead to place it if you cannot.', 'Write down the exact item (its full name, the maker, and the barcode or SKU if you can find it), the customer\'s name and the best phone number. Tell them how long it usually takes and ask a shift lead to place it if you cannot.'), BK("A wrong ISBN or a missing phone number turns into a book nobody can match to a person, and an awkward call you have to make. Thirty seconds now saves you that.", "The wrong item or a missing phone number turns into a box nobody can match to a person, and an awkward call you have to make. Thirty seconds now saves you that."), "A special order is a sale that's already made. Getting the details right is how it stays made."],
      ['Deposits', 'Follow the store\'s rule on deposits or prepaying. If you are not sure, ask before promising anything.', "If you promise something the store can't do, you end up in the middle. Checking first keeps the customer's frustration off you.", "Deposits cover the cost when someone never picks up."],
      ['When it arrives', 'Checking in a delivery tells you when an item is a special order. Put it on the hold shelf with the customer\'s name, then call or text them and tap "It\'s here, told them".', "A named spot on the hold shelf means anyone on any shift can hand it over, without calling you at home.", "A quick \"it's here\" message is what turns a one-time order into a regular."],
      ['Pickup', 'Find them in {pickup}, ring it up on the register and tap Picked up.', "Closing it out keeps the list short, so the next person can see at a glance what's really waiting.", "The pickup list only helps if finished orders leave it."]],
      quiz:[
      ['What do you always write down on a special order?', ['Only the title','The item, the customer\'s name and phone number','Their home address'], 1],
      ['A scanned item says "Special order for Sam". Where does it go?', ['On the regular shelf','On the hold shelf with Sam\'s name','Back in the box'], 1]]},
    {id:'service', ic:'😊', t:'Customer service', for:'staff', min:4, lessons:[
      ['Help them find it', 'Walk them to the item when you can instead of pointing. If we don\'t have it, offer to order it or suggest something close.', "Walking them there takes a minute and usually ends in a sale and a thank-you. Pointing usually ends with them back at the counter, confused, or gone.", "Being walked to the shelf is a reason to shop here instead of online.", {not:['nocounter','cafe']}],
      ['Ask, then repeat it back', 'Ask what they would like and say it back before you start. Regular? Use their name if you know it. Long wait? Say so first: "About ten minutes, is that OK?"', "Saying it back catches the mistake before you make it twice.", "Getting it right the first time is the fastest service there is.", FOOD],
      ['Start with what matters to them', 'Say who you are, ask what matters most today and if anything is off limits. Before you go, ask them to look with you if they are home.', "You spend your time on the thing they will check first.", "Most complaints are about one thing nobody asked about.", AWAY],
      ['Returns and complaints', 'Listen to the whole story without arguing, say sorry that it happened, and follow the store\'s return rules. If it is outside the rules, ask a manager instead of saying no yourself.', "You never have to be the one who says no. Passing it to a manager keeps you from being the bad guy, and from bending a rule you'd be asked about later.", "Exceptions stay consistent when one person makes them.", {not:['nocounter','cafe']}],
      ['It wasn\'t right', 'Cold, wrong or not what they expected? 1. Say sorry. 2. Make it again, free. 3. They want their money back instead? Open Return: it shows your limit. Past it, ask the person in charge.', "You can fix most of it on the spot, without asking.", "A new drink costs little. A regular who doesn't come back costs a lot.", '#/away/wrongorder', FOOD],
      ['We missed something', '1. Listen, and say sorry. 2. Ask what was missed. 3. Still there? Fix it before you leave. 4. Already gone? Tell your boss and offer the soonest time to go back.', "You have a clear way to fix it, and money questions go to your boss.", "Going back once is cheaper than losing a regular.", '#/away/missed', AWAY],
      ['Upset customers', 'Stay calm and keep your voice low. You never have to put up with threats or abuse: get a manager, and if you feel unsafe, step away.', BK("You matter more than any sale. The store would rather lose a customer than have you hurt or scared.", "You matter more than any sale. The store would rather lose a customer than have you hurt or scared.", {nocounter:"You matter more than any job. We would rather lose a customer than have you hurt or scared."}), "Staff who feel backed up stay, and keeping good people is cheaper than hiring new ones."],
      ['Remember what they ask for', 'Write requests down in {custvoice}. It is how the store decides what to stock.', BK("The things you log are the things that show up on the shelf. Customers notice that you remembered, and they come back to you.", "The things you log are the things that show up on the shelf. Customers notice that you remembered, and they come back to you.", {cafe:"The things you log are what ends up on the menu. Customers notice that you remembered, and they come back to you."}), "Requests are the cheapest, most accurate buying guide a store can have.", '#/custvoice', SHOP]],
      quiz:[
      ['A customer wants to return something past the return window. What do you do?', ['Say no and walk away','Listen, then ask a manager','Give cash back from the drawer'], 1, {not:['nocounter','cafe']}],
      ['A customer is upset about what they got. What do you do?', ['Argue','Listen, say sorry, and ask a manager if the rules don\'t cover it','Walk away'], 1, {only:['nocounter','cafe']}],
      ['A customer asks for something we don\'t carry. What helps most?', ['Say we don\'t have it',BK('Offer to order it and write it down in {custvoice}', 'Offer something close and write it down in {custvoice}'),'Send them to another store'], 1, SHOP]]},
    {id:'openclose', ic:'🔑', t:'Opening and closing', for:'staff', min:3, lessons:[
      ['Use the checklist', 'Opening and closing steps are in Today\'s checklist. Tick each step as you do it. If you cannot do one, tap "Something\'s wrong" and say why.', "A ticked step is on the record as done by you. If something goes wrong later, the checklist speaks for you.", "The same steps every day, whoever is working, without the owner having to be there."],
      ['Clock in and out', BK('Tap Clock in on Today on your own phone (once a manager links your login), or tap in on the store tablet with your PIN. Clock in when you start working, clock out before you leave, and count the cash drawer out first if you had it.', 'Tap Clock in on Today on your own phone (once a manager links your login), or tap in on the store tablet with your PIN. Clock in when you start working, clock out before you leave, and count the cash drawer out first if you had it.', {nocounter:'Tap Clock in on Today on your own phone (once your boss links your login). Clock in when you start working and clock out when you finish. Forgot? Tell your boss the same day.'}), "The clock is your pay. Every minute you tap in is a minute you get paid for, with nobody's memory involved.", "Accurate hours keep payroll right and the store on the right side of wage rules."],
      ['Leaving a place', 'Windows shut, lights and water off, doors locked, alarm the way you found it. Keys go back where your boss keeps them, never in the car. Then clock out.', "A two-minute check means nobody calls you at night about a door.", "People give us their keys. This is how we keep earning that.", AWAY],
      ['Locking up', 'Check the back door, bathrooms and lights, and make sure no one is still in the store before you lock the front.', "If you're the last one out, an open door is on you. A one-minute walk-through means you can go home and stop thinking about it.", "Most break-ins and losses after hours start with a door or window someone forgot.", SHOP]],
      quiz:[
      ['You cannot finish a closing step. What do you do?', ['Skip it quietly','Tap "Something\'s wrong" and say why','Tick it anyway'], 1],
      ['What comes before clocking out if you ran the register?', ['Count the cash drawer out','Nothing','Turn off the lights'], 0, SHOP],
      ['Where do a client\'s keys go at the end of the day?', ['In your car','Back where your boss keeps them','Under the mat'], 1, AWAY]]},
    // Facts checked Jan 1 2027. Hot drinks, spills, shoes: osha.gov/etools/young-workers-restaurant-safety/serving.
    // Burns (cool water 10-15 min, no ice): medlineplus.gov/ency/patientinstructions/000662.htm. Hands 20 seconds, home 48
    // hours after vomiting or diarrhea: cdc.gov/norovirus/communication-resources/facts-for-food-workers.html. What to
    // report: FDA Employee Health Policy Tool (fda.gov/media/179698). Bleach: cdc.gov/natural-disasters/safety and
    // poison.org/articles/chlorine-gas. Ladders: OSHA 3625. Leaving and checking in: NIOSH 2012-118. Needles: medlineplus.gov/ency/patientinstructions/000442.htm.
    {id:'safety', ic:'🛟', t:'Safety', for:'staff', min:5, lessons:[
      ['Unsafe home? Leave', 'If anyone threatens you, is drunk or high, or the place just feels wrong, go. You don\'t need a reason or a finished job. Get to your car, then call your boss. In danger? Call 911.', "Nobody will ever be upset that you left. Supplies can be replaced. You can't.", "No job is worth an injury. The owner calls the client, not you.", AWAY],
      ['Check in and out', 'Text your check-in person when you get to each address and when you leave. Running late? Say so. They call you if they don\'t hear.', "When you work alone, the real danger is that nobody knows to come. Ten seconds of texting fixes that.", "The owner always knows where everyone is, and that they got home.", AWAY],
      ['Never mix cleaners', 'Never mix bleach with ammonia (many glass cleaners) or an acid (vinegar, some toilet bowl cleaners), or with any other cleaner: it makes a poison gas. Open a window, and rinse before you change products. Strong smell or stinging eyes? Get out to fresh air, then call Poison Control: 1-800-222-1222. Trouble breathing? 911.', "In a small bathroom the gas has nowhere to go but you.", "One bottle at a time, each in its own labeled bottle, is the whole rule.", CLEAN],
      ['Needles and blood', 'Look before you reach into trash, bedding or behind furniture. See a needle or blood? Don\'t touch it. Stop and call your boss. Got stuck? Wash it with soap and water, then get medical help right away.', "Treatment after a needle stick works best when it starts fast.", "Your boss decides with the client what happens next. It is never your job to guess.", CLEAN],
      ['Ladders', 'Check it is not damaged and all its feet are flat and steady. Face it going up and down, keep three points touching (two feet and a hand), and never work on the top. Can\'t reach? Leave it and tell your boss.', "Even a short fall can break a bone.", "No high shelf or light is worth a fall.", AWAY],
      ['Dogs and other pets', 'Ask before the first visit if there are pets and where they will be. Dog loose and nobody home told you? Don\'t go in: call your boss. Never reach over a dog or go near its food. Keep doors shut so none gets out.', "A friendly dog can act differently when its owner is out.", "A lost or hurt pet is the worst call to make to a client.", AWAY],
      ['Burns and steam', 'Steam and hot drinks burn in a second. Say "hot behind you" when you carry something hot, point steam away from you, and use a dry cloth. Burned? Cool water over it for 10 to 15 minutes, no ice, then tell the person in charge.', "Even a small scald hurts for days.", "A calm pace at the machine costs less than one bad burn.", FOOD],
      ['Wash your hands', 'Soap and water, 20 seconds: when you start, before you touch food or cups, and after the restroom, trash, money, your phone, your face or raw food. Gloves don\'t replace washing.', "It also keeps you from catching what everyone else has.", "Clean hands are one of the best protections your customers have.", FOOD],
      ['Sick? Stay away from food', 'Vomiting, diarrhea, yellow skin or eyes, a sore throat with a fever, or an infected cut: don\'t work with food. Call the person in charge yourself; don\'t put it in a note everyone reads. After vomiting or diarrhea, stay home until 48 hours after it stops.', "You won't be in trouble for it. Coming in is what makes people sick.", "One sick shift can make a lot of customers ill. Your health department may have its own rule too.", FOOD],
      ['Wet floors', 'Wipe up spills and dropped ice right away and put the wet floor sign out. Wear closed shoes that don\'t slip. Lift boxes with your legs, and split the heavy ones.', "A fall with a hot drink in your hand is two injuries at once.", "Injuries cost the store in workers' comp, coverage and short shifts.", FOOD],
      ['You come first', 'If anyone threatens you or demands money, do what they ask and stay safe. Call 911 when it is safe, then the manager.', "Money can be replaced and insured. You can't. Nobody will ever be upset that you handed it over.", "No amount in the drawer is worth an injury, a lawsuit or losing a good employee.", SHOP],
      ['Emergencies', 'Know where the first aid kit, fire extinguisher and exits are. In a fire, get everyone out and call 911 from outside.', "In a real emergency nobody thinks clearly. Knowing where things are before you need them is the whole trick.", "Minutes matter in a fire or an injury, and so does being able to show you trained people."],
      ['Slips and lifting', 'Clean up spills right away or block them off. Lift boxes with your legs, and split heavy boxes instead of straining.', "A hurt back can follow you for years. Splitting a box costs one minute.", "Injuries cost the store in workers' comp, coverage and short shifts.", {not:['cafe']}],
      ['Report it', 'Tell a manager about any injury, even a small one, the same day.', "Telling someone the same day makes it simple for workers' comp to cover you if a small cut turns into something bigger.", "Reporting late can complicate a claim, and the store needs to know about hazards to fix them."],
      ['Working alone', 'Text the store\'s check-in person when you open and when you lock up. Greet everyone who comes in, keep the drawer low, and know where the panic button is.', "When you're alone, the real danger is that nobody knows to come. Ten seconds of texting fixes that.", "A staff member who is safe alone is a store that can stay open with one person on.", SHOP],
      ['Going downstairs', 'Tap Going downstairs before you take anyone to the basement or a back room. Keep a stranger in front of you, your phone on you, and bring the book up if you are not comfortable.', "If you're not back up when the timer ends, your phone asks if you're OK and can text your person. And bringing a book up is always allowed.", "The back rooms are part of the store. Using them safely keeps them that way.", BOOKS],
      ['Kids and closed rooms', BK('Never be alone with a child in the basement or a closed room. Bring the parent along, or bring the book up. Doors stay open.', 'Never be alone with a child in a back room or a closed room. Bring the parent along. Doors stay open.'), "This rule protects you from a claim you could never disprove, as much as it protects the child.", "One accusation, true or not, can close a small store.", {only:['bookstore','retail']}],
      ['Someone pockets something', 'Walk over friendly and offer: "Want me to ring that up, or should I put it back?" If they run, let them go. Never grab, block a door, chase or search. Write down what, when, who and which way, and tell the person in charge.', "You never have to catch anyone. A friendly way out ends most of it, and nobody gets hurt over a book.", "Chasing and grabbing is how clerks get hurt and the wrong person gets stopped; the note and the camera clip are what get the item back.", {only:['bookstore','retail']}],
      ['If someone starts shooting', 'Run if you can: the nearest safe way out. Can\'t? Hide: lock and block a door, lights off, phone silent. Fight only as a last resort. Call 911 when safe with the address. When police come, show empty hands.', "It's very rare. Knowing three words ahead of time is what lets you move instead of freeze.", "Most incidents end within minutes, so the first minute is yours. The one-page emergency plan shows this store's exits and hide room.", SHOP]],
      quiz:[
      ['Someone demands the money in the drawer. What do you do?', ['Refuse','Give it and stay safe, then call 911 and the manager','Chase them'], 1, SHOP],
      ['You get to a home and someone there is shouting at you. What do you do?', ['Start quickly and get it over with','Leave, then call your boss','Argue'], 1, AWAY],
      ['The bathroom needs bleach, and you just used a glass cleaner. What do you do?', ['Spray both, it cleans better','Rinse well and open a window first, and never mix the two','Add vinegar'], 1, CLEAN],
      ['There is a loose dog inside and nobody told you. What do you do?', ['Go in slowly','Stay out and call your boss','Give it a treat'], 1, AWAY],
      ['You burn your hand on steam. What comes first?', ['Ice','Cool running water for 10 to 15 minutes','Keep working'], 1, FOOD],
      ['You were throwing up last night but feel fine now. What do you do?', ['Come in and wear gloves','Call the person in charge and stay home','Come in and only take orders'], 1, FOOD],
      ['A customer you don\'t know wants a book from the basement. What comes first?', ['Tap Going downstairs, or bring the book up','Go down and leave the counter','Send them down alone'], 0, BOOKS],
      ['A child asks to see the basement. What do you do?', ['Take them down','Get their parent to come too, or bring the book up','Tell them to go look'], 1, BOOKS],
      [BK('Two kids slip a comic into a backpack. What do you do?', 'Two kids slip something into a backpack. What do you do?'), ['Block the door','Offer to ring it up or put it back, and let them go if they run','Grab the backpack'], 1, {only:['bookstore','retail']}],
      ['You hear gunshots near the front. What comes first?', ['Get out the nearest safe way, or lock yourself in if you can\'t','Go look','Call your family'], 0, SHOP],
      [BK('You cut your hand on a box cutter. It is small. What do you do?', 'You cut your hand on a box cutter. It is small. What do you do?', {nocounter:'You cut your hand on a broken glass. It is small. What do you do?'}), ['Nothing','Treat it and tell a manager the same day','Wait until your next shift'], 1]]},
    {id:'pos', ic:'🧾', t:'The register (Shopify POS)', for:'staff', min:3, not:['nocounter'], view:'posguide', lessons:[
      ['Ringing up', 'Scan each item. If it will not scan, search by title or type the barcode. Check the total with the customer before they pay.', "Checking the total together catches mistakes while they're easy to fix, before they turn into a refund or a short drawer.", "Fewer voids and refunds, and customers trust the price they see."],
      ['Discounts', 'Only use the discounts the store allows, and only when they apply. Ask a lead if you are not sure.', "Sticking to the store's discounts means you never have to explain why the drawer or the numbers look off.", "Every unplanned discount comes straight out of the store's thin margin."],
      ['Cash', 'Count change back to the customer. Keep large bills on top of the drawer until the sale is done.', "Counting change back and keeping big bills out until the sale is done stops the most common short-change trick, and a balanced drawer is your proof you did it right.", "Drawer shortages are one of the most common, and most preventable, retail losses."]],
      quiz:[
      ['An item will not scan. What do you do?', ['Guess the price','Search for it by title or type the barcode','Give it away'], 1]]},
    {id:'ordering', ic:'🗂️', t:'Ordering from vendors', for:'manager', min:4, lessons:[
      ['What to reorder', BK('Check the "Out or running low" list on Today and the reorder hints on the Shopify screen. Customer requests come first.', 'Check the "Out or running low" list on Today, then {inventory}. Customer requests come first.'), "Customer requests first means part of every order already has a buyer waiting. That's money back fast, and a customer who tells their friends.", "Cash spent on stock that sits is cash the store can't use for anything else."],
      ['Placing orders', 'Use the vendor\'s own site or rep. Add the order in Receiving so the front desk can check it in when it comes.', "If it's in Receiving, the front desk can check it in without you there. You don't become the bottleneck on your day off.", "Every expected box is tracked, so short shipments get caught."],
      ['Finishing a delivery', 'After the front desk checks a box in, open it in Receiving, review short and damaged items, and finish it so costs and stock are right.', "Your cost and stock numbers are only as good as this step. Skip it and every margin and reorder number you look at later is wrong.", "Costs feed the books and taxes; stock counts feed every reorder."]],
      quiz:[
      ['Why add an order in Receiving when you place it?', ['So the front desk can check it in','It is not needed','To pay the bill'], 0]]},
    {id:'policies', ic:'📋', t:'Store policies', for:'staff', min:3, ownerFirst:true, lessons:[
      ['Returns', 'Owner: write your return rule here (for example, receipt within 30 days for store credit).'],
      ['Dress and phones', 'Owner: what to wear, and when phones are fine.'],
      ['Calling in', 'Owner: who to call and how early if you are sick or late.']],
      quiz:[]}
  ];
  const CASH = {id:'cash', ic:'💵', t:'Cash handling', for:'staff', min:5, link:'#/cashtrain'};
  // Read-only guide in the How-to area (guides.js): how buying wholesale works, with an "At the counter" line for new staff.
  const VENDORS = {id:'vendorbasics', ic:'🤝', t:'How vendor accounts work', get for(){ return A.words().isBook ? 'staff' : 'manager'; }, not:['services'], min:8, link:'#/vendorbasics'}; // k04: not a day-1 job for a barista
  // Body-language lessons ("Reading people" in How business works, cues-data.js), listed here so staff find them.
  const CUES = {id:'cues', ic:'👋', t:'Body language at the counter', for:'staff', min:4, not:['nocounter'], link:'#/lesson/greet'};
  // This store's own know-how (knowhow.js, Teach your store), listed so staff find it with the other courses.
  const KNOW = {id:'knowhow', ic:'🏪', t:'How we do it here', for:'staff', min:10, link:'#/knowhow'};
  const hasKnow = () => !!(A.knowDone && A.VIEWS.knowhow && A.viewOn('knowhow') && A.knowDone(A.me()).total);
  const hasCues = () => !!(window.SSBasicsData && window.SSBasicsData.lessons.greet);

  // A built-in course in this kind's words: its own name, only the lessons and questions that suit it, live screen names.
  const SCR = {wantbook:['wantbook','neworder']}; // the order screen: a bookstore's own, else Take a customer order
  const scrId = id => (SCR[id] || [id]).find(v => A.VIEWS[v] && A.viewOn(v)) || id;
  const say = x => { const s = typeof x === 'function' ? x() : x; if (typeof s !== 'string') return s;
    return A.ownWords(s).replace(/\{([a-z]+)\}/g, (_, id) => (A.VIEWS[scrId(id)] || {}).t || id); };
  const rule = l => { const z = l[l.length - 1]; return z && typeof z === 'object' && !Array.isArray(z) ? z : null; };
  const fit = c => { const own = (c.names || []).find(([k]) => A.suits({only:[k]})), keep = l => A.suits(rule(l)), bare = l => rule(l) ? l.slice(0, -1) : l;
    return {...c, t:own ? own[1] : c.t,
      lessons:(c.lessons || []).filter(keep).map(bare).map(([t, b, why, store, go]) => [t, say(b), say(why), say(store), ...(go ? [go.replace(/^#\/wantbook$/, '#/'+scrId('wantbook'))] : [])]),
      quiz:(c.quiz || []).filter(keep).map(([q, o, a]) => [say(q), o.map(say), a])}; };
  const courses = () => { const t = TR();
    return [...(A.drawerOn() ? [CASH] : []), ...(A.guideData ? [VENDORS] : []), ...(hasCues() ? [CUES] : []), ...(hasKnow() ? [KNOW] : []), ...BUILT.map(c => t.edits[c.id] ? {...c, ...t.edits[c.id], edited:true} : fit(c)), ...t.custom]
      .filter(c => A.suits(c) && !(c.view && !(A.VIEWS[c.view] && A.viewOn(c.view)))); };
  const visible = c => !TR().hidden[c.id] && RANK[S().tier] >= RANK[c.for || 'staff'] && !(c.ownerFirst && !c.edited && !isOwner());
  // A pass is saved under the name used that day: the login ("Kayla Berg") on a phone, the team name ("Kayla") on the
  // tablet. A pass on someone's own phone never showed for the manager (stress test, Dec 24), so both count as theirs.
  const passIn = (o, n) => { if (!o) return null; if (o[n]) return o[n]; const k = Object.keys(o).find(x => o[x] && A.samePerson(x, n)); return k ? o[k] : null; };
  const passed = (c, n) => c.id === 'knowhow' ? (d => d.total && d.passed === d.total)(A.knowDone(n)) : passIn(c.id === 'cash' ? S().till && S().till.trained : TR().done[c.id], n);

  // ---------- the why behind each step ----------
  // Each course's evidence theme in why-data.js (the deep layer: reasoning, research, sources).
  const COURSE_WHY = {frontdesk:'regulars', specialorders:'regulars', service:'regulars', openclose:'checklists', pos:'shrink', ordering:'outofstock'};
  const rkey = (c, t) => c.id+'|'+t;
  const ownerName = () => { const o = teamHere().find(p => p.tier === 'owner'); return (o && o.n) || 'the owner'; };
  function whyBox(c, t, why, store){
    const r = TR().reasons[rkey(c, t)], mgr = RANK[S().tier] >= 3;
    if (!why && !(r && r.t) && !isOwner()) return null;
    return h('div',{class:'trwhy'},
      why ? h('p',{class:'small'}, h('b',null,'Why this helps you: '), why) : null,
      store && mgr ? h('p',{class:'small muted'}, h('b',null,'Why it helps the store: '), store) : null,
      r && r.t ? h('p',{class:'small trmine'}, h('b',null,'Why we do it this way'+(r.by ? ' · '+r.by : '')+': '), r.t) : null,
      isOwner() && !(r && (r.t || r.ok)) ? h('a',{class:'small',href:'#/reasons/'+encodeURIComponent(rkey(c, t))},'✍️ Add your own reason') : null);
  }
  const goLink = (go, t) => { const v = go && go.split('/')[1]; return v && A.VIEWS[v] && A.viewOn(v) ? h('p',{class:'small'}, h('a',{class:'trgo',href:go}, 'Open '+t+' ›')) : null; };
  // Every step the owner can explain, in course order.
  // Training steps first, then every screen in the app (why.js), so the owner's reasoning covers the whole store.
  const SCREENC = {id:'screen', ic:'🧭', t:'Screens in the app'};
  const screenSteps = () => { const W = window.SSWhy, VI = A.VIEWS, help = (window.SSRamp && SSRamp.helpLines && SSRamp.helpLines()) || {};
    return W ? Object.keys(W.screens).filter(k => VI[k] && A.viewOn(k)).map(k => ({c:SCREENC, t:VI[k].t, b:(typeof help[k] === 'string' ? help[k] : help[k] && help[k].t) || '', why:W.screens[k][0], k:'screen|'+k})) : []; };
  const steps = () => courses().filter(c => !c.link && !TR().hidden[c.id] && !(c.ownerFirst && !c.edited)).flatMap(c => (c.lessons||[]).filter(l => l[0]).map(l => ({c, t:l[0], b:l[1], why:l[2], store:l[3], k:rkey(c, l[0])}))).concat(screenSteps());
  A.ownerReason = k => TR().reasons[k] || null;
  const answered = x => { const r = TR().reasons[x.k]; return !!(r && (r.t || r.ok)); };
  A.trainingCourse = id => courses().find(c => c.id === id && visible(c));
  A.courseName = id => (courses().find(c => c.id === id) || {}).t || ''; // the name this kind sees ('' = no such course here)
  A.trainingReasons = () => { const all = steps(); return {done:all.filter(answered).length, total:all.length}; };

  // One step at a time, like a quick interview: the step, the app's reason, and "why do YOU do it this way?"
  // Type or talk; "That's my reason too" is one tap; skip goes to the next. Never more than one question on screen.
  function reasons(v){
    v.append(h('a',{class:'small',href:'#/training'},'← All training'));
    if (!isOwner()){ v.append(A.needLevel('owner','Adding your reasons')); return; }
    const all = steps(), want = A.param() || '', skipped = reasons.skipped = reasons.skipped || new Set();
    const x = all.find(y => y.k === want) || all.find(y => !answered(y) && !skipped.has(y.k)) || all.find(y => !answered(y));
    const done = all.filter(answered).length;
    v.append(head('Owner · Training', 'Why you do it this way', 'Your team follows a step better when they know the reason. One step at a time; a sentence or two is plenty.'));
    v.append(h('div',{class:'trbar','aria-label':done+' of '+all.length+' explained'}, h('span',{style:'width:'+Math.round(done/Math.max(1, all.length)*100)+'%'})),
      h('p',{class:'small muted'}, done+' of '+all.length+' steps explained'));
    if (!x){ v.append(h('div',{class:'card'}, h('h2',null,'🎉 Every step has a reason'), h('p',{class:'small'},'Your team sees them under each lesson. Change one any time from its course.'))); return; }
    const r = TR().reasons[x.k] || {};
    const box = h('textarea',{rows:'4',placeholder:'For example: "I learned this the hard way when…" or "Customers here expect…"','aria-label':'Your reason'}, r.t || '');
    const save = (val, ok) => { const tr = TR(); if (!val && !ok){ delete tr.reasons[x.k]; } else tr.reasons[x.k] = ok ? {ok:true, by:A.me(), at:new Date().toISOString()} : {t:val, by:A.me(), at:new Date().toISOString()};
      A.save(); toast(ok ? 'Got it' : 'Saved. Your team will see it.'); location.hash = '#/reasons'; A.route(); };
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = Rec ? h('button',{class:'btn ghost',type:'button',onclick:()=>{ const rec = new Rec(); rec.lang = 'en-US'; rec.interimResults = false;
      mic.textContent = '🎙️ Listening…'; mic.disabled = true;
      rec.onresult = e => { const said = Array.from(e.results).map(z => z[0].transcript).join(' '); box.value = (box.value ? box.value.trim()+' ' : '')+said; };
      rec.onend = rec.onerror = () => { mic.textContent = '🎙️ Talk'; mic.disabled = false; box.focus(); }; rec.start(); }},'🎙️ Talk') : null;
    v.append(h('div',{class:'card grid trask'},
      h('span',{class:'small muted'}, (x.c.ic || '🎓')+' '+x.c.t),
      h('h2',null, x.t), h('p',{class:'small'}, x.b),
      x.why ? h('div',{class:'trwhy'}, h('p',{class:'small'}, h('b',null,'What the app tells them: '), x.why)) : null,
      h('label',{class:'grid'}, h('b',null,'Why do you do it this way? What taught you that?'), box),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:()=>save(box.value.trim())},'Save and next'), mic,
        x.why ? h('button',{class:'btn ghost',type:'button',onclick:()=>save('', true)},'That\'s my reason too') : null,
        h('button',{class:'btn quiet',type:'button',onclick:()=>{ skipped.add(x.k); location.hash = '#/reasons'; A.route(); }},'Skip for now'))));
    const st = A.storyCard && A.storyCard({course:x.c.id}, true); if (st) v.append(st);
  }

  function list(v){
    const me = actor();
    v.append(head('Training', 'Training', 'Short courses for your job. Read the lessons, then answer a few questions.'));
    const all = courses().filter(visible);
    v.append(h('div',{class:'list'}, all.map(c => { const p = passed(c, me.n);
      return h('a',{class:'item',href:c.link || '#/course/'+c.id,style:'display:block;text-decoration:none;color:inherit;padding:.9rem'},
        h('b',{style:'font-size:1.1rem'}, (c.ic || '🎓')+' '+c.t), ' ',
        p ? h('span',{class:'chip calm'},'Done') : h('span',{class:'chip grey'},'About '+(c.min || 3)+' min'),
        c.for !== 'staff' ? h('span',{class:'small muted'},' · '+A.tierName(c.for)+' and up') : null,
        c.ownerFirst && !c.edited ? h('div',{class:'small muted'},'Only you see this until you fill it in.'+(Object.keys((TR().fallback || {})[c.id] || {}).length ? ' Read the store rules instead for now: '+Object.keys(TR().fallback[c.id]).join(', ')+'.' : '')) : null); })));
    if (isMgr()) v.append(progress(all));
    if (isOwner()) v.append(ownerTools());
  }

  function progress(all){
    const names = teamHere().filter(p => p.tier !== 'owner' && !p.left);
    if (!names.length) return h('div',{class:'card'}, h('h2',null,'Who has finished'), h('p',{class:'small muted'},'Add your team on the Team screen and their progress shows here.'));
    return h('div',{class:'card'}, h('h2',null,'Who has finished'), h('div',{style:'overflow-x:auto'}, h('table',{class:'tbl'},
      h('thead',null, h('tr',null, h('th',null,''), all.map(c => h('th',{class:'small'}, c.t)))),
      h('tbody',null, names.map(p => h('tr',null, h('td',null,p.n), all.map(c => h('td',null, RANK[p.tier] < RANK[c.for || 'staff'] ? '' : passed(c, p.n) ? '✓' : '·'))))))));
  }

  function course(v){
    const c = courses().find(x => x.id === A.param());
    v.append(h('a',{class:'small',href:'#/training'},'← All training'));
    // Round 22 (zv120 dead end, council r34): the store's own course the owner hasn't written yet. The week asks for it,
    // so staff read the store rules (returns, holds, discounts) instead and tick it here; the owner is told it's unwritten.
    if (c && c.ownerFirst && !c.edited && RANK[S().tier] >= RANK[c.for || 'staff']){ const me = actor(), p = passed(c, me.n);
      v.append(head('Training', c.t, 'The owner hasn\'t written this one for the store yet.'));
      v.append(h('div',{class:'card'}, h('p',null,'Until they do, read the store rules instead: returns, holds and discounts are there, with what you can do on your own.'),
        h('ol',{class:'small'}, h('li',null,'Open Store rules and read Returns, Holds and Discounts.'), h('li',null,'Come back and tap "I read the store rules". That counts for this job.')),
        p ? h('div',{class:'msg'},'✓ '+me.n+' read the store rules on '+A.fmtDate(String(p).slice(0,10))+'.') : null,
        h('div',{class:'row'}, h('a',{class:'btn ghost',href:'#/rules'},'Store rules'),
          p ? null : h('button',{class:'btn',type:'button',onclick:() => { TR().done[c.id] = TR().done[c.id] || {}; TR().done[c.id][me.n] = new Date().toISOString();
            const fb = TR().fallback = TR().fallback || {}; (fb[c.id] = fb[c.id] || {})[me.n] = true;
            A.save(); toast('Counted for this job, until the owner writes the store\'s own version.'); A.route(); }},'I read the store rules'))));
      return; }
    if (!c || !visible(c)){ v.append(h('div',{class:'card'},'That course was not found.')); return; }
    if (c.link){ location.hash = c.link; return; }
    const me = actor(), p = passed(c, me.n);
    v.append(head('Training', c.t, (c.quiz||[]).length ? 'Read it through, then answer '+c.quiz.length+' question'+(c.quiz.length > 1 ? 's' : '')+'.' : 'Read it through, then tap I\'ve read it.'));
    if (p) v.append(h('div',{class:'msg'}, '✓ '+me.n+' finished this on '+A.fmtDate(String(p).slice(0,10))+'. You can read it again any time.'));
    v.append(h('div',{class:'card'}, h('ol',{class:'grid'}, (c.lessons||[]).map(([t,b,why,store,go]) => h('li',null, h('b',null,t), h('p',{class:'small'},b), goLink(go, t), whyBox(c, t, why, store))))));
    // The research and owners' stories come AFTER the quick check (rounds 4-6: every bot scrolled past German banks
    // and Bain figures to reach the quiz). Still one tap away for anyone who wants the why.
    const later = () => { if (A.researchBox) v.append(A.researchBox('course:'+c.id, ['owner','manager'].includes(A.state().tier)));
      const th = A.whyDeep && A.whyDeep(COURSE_WHY[c.id], '🔬 The research behind this course'); if (th) v.append(th);
      const st = A.storyCard && A.storyCard({course:c.id}); if (st) v.append(st); };
    const pass = () => { TR().done[c.id] = TR().done[c.id] || {}; TR().done[c.id][me.n] = new Date().toISOString(); A.save(); toast('Done. Nice work!'); A.go('training'); };
    if (!(c.quiz||[]).length){ v.append(h('button',{class:'btn',type:'button',onclick:pass},'I\'ve read it')); }
    else {
      const f = h('form',{class:'card grid'}, h('h2',null,'Quick check'), c.quiz.map(([q,opts], i) => h('fieldset',{class:'grid'}, h('legend',null, (i+1)+'. '+q),
        opts.map((o, j) => h('label',{class:'checkrow'}, h('input',{type:'radio',name:'q'+i,value:String(j),required:true,'data-need':'Answer question '+(i+1)+' first.',onchange:touch}), o)))),
        h('button',{class:'btn',type:'submit'},'Check my answers'));
      f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), wrong = c.quiz.map(([,,a], i) => +d.get('q'+i) === a ? null : i+1).filter(Boolean);
        if (wrong.length){ const fs = f.querySelectorAll('fieldset')[wrong[0] - 1]; if (fs) fs.scrollIntoView({block:'center'}); // your right answers stay
          return toast('Not yet: look again at question'+(wrong.length > 1 ? 's ' : ' ')+wrong.join(', ')+'. Your other answers are kept.', {ask:'Not yet: look again at question'+(wrong.length > 1 ? 's ' : ' ')+wrong.join(', ')+'.'}); } pass(); });
      v.append(f);
    }
    later();
    if (isOwner()) v.append(h('p',null, h('a',{class:'btn ghost sm',href:'#/courseedit/'+c.id},'Edit this course')));
  }

  // ---------- owner: edit, hide, add ----------
  // Lessons are typed as "Title: text", one per paragraph. Questions as a block: the question, then each answer
  // on its own line, with a * in front of the right one; a blank line between questions.
  const lessonsText = c => (c.lessons||[]).map(([t,b,why,store]) => t+': '+b+(why ? '\nWhy it helps them: '+why : '')+(store ? '\nWhy it helps the store: '+store : '')).join('\n\n');
  const quizText = c => (c.quiz||[]).map(([q,o,a]) => [q, ...o.map((x,j) => (j === a ? '* ' : '- ')+x)].join('\n')).join('\n\n');
  const parseLessons = s => s.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(x => {
    const ls = x.split('\n'), pick = re => { const j = ls.findIndex(y => re.test(y.trim())); return j < 0 ? '' : ls.splice(j, 1)[0].trim().replace(re, '').trim(); };
    const store = pick(/^why it helps the store:\s*/i), why = pick(/^why( it helps (them|you))?:\s*/i); x = ls.join('\n').trim();
    const i = x.indexOf(':'), out = i > 0 && i < 60 ? [x.slice(0,i).trim(), x.slice(i+1).trim()] : ['', x];
    if (why || store) out.push(why, store); return out; });
  const parseQuiz = s => s.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(b => { const ls = b.split('\n').map(x => x.trim()).filter(Boolean);
    const q = ls[0], opts = ls.slice(1).map(x => x.replace(/^[-*•]\s*/,'')), right = ls.slice(1).findIndex(x => x.startsWith('*'));
    return [q, opts, right]; });

  function edit(v){
    v.append(h('a',{class:'small',href:'#/training'},'← All training'));
    if (!isOwner()){ v.append(A.needLevel('owner','Changing training')); return; }
    const id = A.param(), t = TR(), isNew = id === 'new';
    const c = isNew ? {id:'c'+uid(), ic:'🎓', t:'', for:'staff', min:3, lessons:[], quiz:[]} : courses().find(x => x.id === id);
    if (!c || c.link){ v.append(h('div',{class:'card'},'That course can\'t be edited here.')); return; }
    const custom = isNew || t.custom.some(x => x.id === c.id);
    v.append(head('Owner · Training', isNew ? 'New course' : 'Edit: '+c.t, 'Keep lessons short. One idea each.'));
    const f = h('form',{class:'card grid'},
      h('label',null,'Course name', h('input',{type:'text',name:'t',value:c.t,required:true,maxlength:'60'})),
      h('label',null,'Who it\'s for', h('select',{name:'for'}, ['staff','lead','manager'].map(x => h('option',{value:x,selected:c.for === x}, A.tierName(x)+(x === 'staff' ? ' (everyone)' : ' and up'))))),
      h('label',null,'Lessons: "Title: text", with a blank line between lessons. Add a line starting "Why it helps them:" to say what\'s in it for the person doing it.', h('textarea',{name:'lessons',rows:'10'}, lessonsText(c))),
      h('label',null,'Questions (optional): the question, then each answer on its own line. Put * in front of the right answer and - in front of the others. Blank line between questions.', h('textarea',{name:'quiz',rows:'8'}, quizText(c))),
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Save'),
        !isNew && !custom && t.edits[c.id] ? h('button',{class:'btn ghost',type:'button',onclick:()=>{ delete t.edits[c.id]; A.save(); toast('Back to the original'); A.go('training'); }},'Back to the original') : null,
        custom && !isNew ? h('button',{class:'btn ghost',type:'button',onclick:()=>{ if (!confirm('Delete this course?')) return; t.custom = t.custom.filter(x => x.id !== c.id); A.save(); A.go('training'); }},'Delete course') : null));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      const quiz = parseQuiz(String(d.get('quiz')||'')), bad = quiz.findIndex(([q,o,a]) => !q || o.length < 2 || a < 0);
      if (bad >= 0) return toast('Question '+(bad+1)+' needs at least two answers, with a * in front of the right one.');
      const out = {t:String(d.get('t')).trim(), for:String(d.get('for')), lessons:parseLessons(String(d.get('lessons')||'')), quiz};
      out.min = Math.max(2, Math.round((out.lessons.length + out.quiz.length) * 0.7));
      if (custom){ const x = t.custom.find(y => y.id === c.id); if (x) Object.assign(x, out); else t.custom.push({id:c.id, ic:'🎓', ...out}); }
      else { t.edits[c.id] = out;
        // Council r34: "read the store rules" stood in until the owner wrote this course. Now it's written, those people take the real one.
        const fb = (t.fallback || {})[c.id]; if (fb){ Object.keys(fb).forEach(n => { if (t.done[c.id]) delete t.done[c.id][n]; }); delete t.fallback[c.id]; } }
      A.save(); toast('Saved'); location.hash = '#/course/'+c.id; });
    v.append(f);
  }

  function ownerTools(){
    const t = TR();
    const rs = A.trainingReasons();
    return h('div',{class:'card'}, h('h2',null,'Your courses'), h('p',{class:'small muted'},'Edit any course to match how your store works, hide ones that don\'t fit, or add your own.'),
      h('a',{class:'item trnudge',href:'#/reasons',style:'display:block;text-decoration:none;color:inherit'}, h('b',null,'✍️ Tell your team why'), ' ',
        h('span',{class:'chip '+(rs.done >= rs.total ? 'calm' : 'grey')}, rs.done+' of '+rs.total),
        h('div',{class:'small muted'}, rs.done ? 'Pick up where you left off. One step at a time.' : 'One quick question per step: why do you do it this way? Type or talk.')),
      h('div',{class:'list'}, courses().map(c => h('div',{class:'item'}, h('b',null,c.t), c.for !== 'staff' ? h('span',{class:'small muted'},' · '+A.tierName(c.for)+' and up') : null,
        h('div',{class:'row'},
          c.link ? h('span',{class:'small muted'}, c.id === 'cash' ? 'Lives in Cash drawer' : c.id === 'cues' ? 'Lives in How business works' : c.id === 'knowhow' ? 'Lives in Teach your store' : 'Lives in the How-to area') : h('a',{class:'btn quiet sm',href:'#/courseedit/'+c.id},'Edit'),
          h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ if (t.hidden[c.id]) delete t.hidden[c.id]; else t.hidden[c.id] = true; A.save(); A.route(); }}, t.hidden[c.id] ? 'Show it' : 'Hide it'))))),
      h('a',{class:'btn',href:'#/courseedit/new'},'Add a course'));
  }

  // ---------- refreshers ----------
  // Spaced quick checks (testing beats re-reading, more with the answer explained; spacing beats cramming:
  // Rowland 2014, Cepeda 2006, Wisniewski 2020; evidence-data 'design:quiz'). A week after someone passes a course
  // with questions, Today offers two of its questions; a month after that, two more; then it stops.
  const GAPS = [7, 30];
  const RF = () => { const t = TR(); return t.refresh = t.refresh || {}; };
  function refreshDue(n){
    n = n || actor().n; const now = Date.now();
    return courses().filter(c => visible(c) && !c.link && (c.quiz||[]).length).map(c => {
      const done = (TR().done[c.id] || {})[n]; if (!done) return null;
      const r = (RF()[c.id] || {})[n] || {k:0, at:done}; if (r.k >= GAPS.length) return null;
      const due = Date.parse(r.at) + GAPS[r.k] * 864e5; return due <= now ? {c, r, due} : null; }).filter(Boolean).sort((a, b) => a.due - b.due)[0] || null;
  }
  // The lesson a question comes from: the one sharing the most words with the question and its right answer.
  const words = t => new Set(String(t).toLowerCase().match(/[a-z]{4,}/g) || []);
  function lessonFor(c, text){ const w = words(text); let best = null, top = 0;
    (c.lessons || []).forEach(l => { const lw = words(l[0]+' '+l[1]); let n = 0; w.forEach(x => { if (lw.has(x)) n++; }); if (n > top){ top = n; best = l; } });
    return top >= 2 ? best : null; }
  const pick = (c, k) => { const q = c.quiz.map((x, i) => i); const seed = (c.id.length * 7 + k * 3) % q.length; return [q[seed], q[(seed + 1) % q.length]].filter((x, i, a) => a.indexOf(x) === i); };
  function refreshCard(){ const d = refreshDue(); if (!d) return null;
    return h('a',{class:'card refreshcard', href:'#/refresh/'+d.c.id, style:'display:block;text-decoration:none;color:inherit'},
      h('b',null,'🔁 Quick refresher: '+d.c.t), h('p',{class:'small muted'}, 'Two questions from a course you passed '+(d.r.k ? 'a while' : 'a week')+' ago. About a minute. Answering again is what makes it stick.')); }
  A.homeHooks.push(v => { if (A.simple && A.simple()) return; const c = refreshCard(); if (c) v.append(c); });
  function refresh(v){
    const c = courses().find(x => x.id === A.param()), me = actor();
    v.append(h('a',{class:'small',href:'#/home'},'← Today'));
    if (!c || !(c.quiz||[]).length){ v.append(h('div',{class:'card'},'That refresher was not found.')); return; }
    const r = (RF()[c.id] || {})[me.n] || {k:0}, qs = pick(c, r.k);
    v.append(head('Training', 'Quick refresher: '+c.t, 'Two questions. You see the right answer and why right after.'));
    const f = h('form',{class:'card grid'}, qs.map(i => { const [q, opts] = c.quiz[i]; return h('fieldset',{class:'grid', 'data-q':String(i)}, h('legend',null, q),
      opts.map((o, j) => h('label',{class:'checkrow'}, h('input',{type:'radio',name:'q'+i,value:String(j),required:true,'data-need':'Answer every question first.'}), o))); }),
      h('button',{class:'btn',type:'submit'},'Check my answers'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f); let right = 0;
      qs.forEach(i => { const [, opts, a] = c.quiz[i], got = +d.get('q'+i), ok = got === a; if (ok) right++;
        const fs = f.querySelector('[data-q="'+i+'"]'), les = lessonFor(c, c.quiz[i][0]+' '+opts[a]);
        fs.append(h('p',{class:'small '+(ok ? 'ok' : 'warn')}, ok ? '✓ Right. ' : '✗ The answer is: '+opts[a]+'. ', les && les[2] ? 'Why it matters: '+les[2] : '')); });
      const t = RF(); t[c.id] = t[c.id] || {}; t[c.id][me.n] = {k:r.k + 1, at:new Date().toISOString(), right, of:qs.length}; A.save();
      f.querySelector('button[type=submit]').replaceWith(h('div',{class:'msg'}, right === qs.length ? 'Both right. Nice: that one is sticking.' : 'Now you have it. '+(r.k + 1 < GAPS.length ? 'One more refresher comes in about a month.' : 'That was the last refresher for this course.'),
        ' ', h('a',{href:'#/course/'+c.id},'Read the course again')));
    });
    v.append(f);
  }
  window.SSTraining = Object.assign(window.SSTraining || {}, {refreshDue, refreshCard, GAPS});

  A.register({id:'training', name:'Training', what:'Short courses for every job, each step with why it helps the person doing it, and a quick check: front desk, special orders, customer service, opening and closing, safety, the register, cash and ordering. The owner can edit them and add their own.', tiers:['staff','lead','manager','owner'],
    views:{training:{t:'Training', ic:'🎓', render:list}, course:{t:'Course', ic:'🎓', render:course, hidden:true}, courseedit:{t:'Edit course', ic:'🎓', render:edit, hidden:true, min:'owner'},
      reasons:{t:'Why you do it this way', ic:'✍️', render:reasons, hidden:true, min:'owner'},
      refresh:{t:'Quick refresher', ic:'🔁', render:refresh, hidden:true}}});
})();
