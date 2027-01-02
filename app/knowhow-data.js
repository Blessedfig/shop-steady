// "Teach your store": what the app asks an owner, so a store with no training material ends up with a real one.
// Christian, Dec 5 2026: "a person may not have a good training database to have employees ask, and if there is a way to
// build that it would be cool." The owner answers one short question at a time (type or talk), and each answer becomes a
// lesson the team can read, practice, get signed off on, and ask June about.
//
// AREAS: the parts of a store day, in the order a new hire meets them.
// STARTERS: the typical jobs to capture, so nobody faces a blank page. Each has the question that opens it and an example
//   answer (shown faded, never saved). `day` = the day of a new hire's first week it's needed (1 = first shift).
//   `types` limits a starter to some business types (missing = every store). `for` = the lowest level that does it.
// ASK: the follow-up questions, one per screen, like a short interview. Only "steps" is needed; the rest can be skipped.
(function(){
  const AREAS = [
    ['open', '🔑', 'Opening'],
    ['counter', '🛎️', 'At the counter'],
    ['customers', '😊', 'Helping customers'],
    ['receive', '📦', 'Deliveries and stock'],
    ['orders', '📚', 'Orders and pickups'],
    ['floor', '🧹', 'Shelves, displays and cleaning'],
    ['close', '🌙', 'Closing'],
    ['problems', '🛟', 'When something goes wrong'],
    ['back', '🗂️', 'Back office'],
    ['rental', '🛏️', 'Between guests (rentals)'],
  ];
  // [id, area, title, opening question, example answer, day, for, types, place (a PLACES id it usually happens at)]
  const STARTERS = [
    ['unlock', 'open', 'Unlock and get the store ready', 'Walk me through opening. What do you do first when you walk in?', 'Back door key is on the red ring. Lights: the switch panel by the back room door, all four. Turn the sign to Open last.', 1],
    ['drawerin', 'open', 'Set up the cash drawer', 'How do you set up the drawer before the first customer?', 'Drawer bag is in the safe. Count it to $150 on the Cash drawer screen before opening.', 1],
    ['openchecks', 'open', 'The opening walk-around', 'What do you check on the floor before you open the door?', 'Walk every aisle, pick up anything on the floor, turn on the window lamp, check the bathroom has paper.', 1],
    ['greet', 'counter', 'Greeting people', 'How do you want people greeted when they walk in?', 'Look up and say hi within a few seconds, even if busy. Regulars by name.', 1],
    ['ringup', 'counter', 'Ringing up a sale', 'How do you ring up a sale here? Anything special about our register?', 'Scan the barcode. Used books: type the price on the sticker. Ask if they want a bag.', 1],
    ['returns', 'counter', 'Returns and exchanges', 'What is our rule for returns? What do you say when someone wants one?', 'Like new or unopened within 30 days: full refund. Longer, or it looks read: store credit. No receipt: look them up by name.', 2],
    ['discounts', 'counter', 'Discounts and rewards', 'Which discounts or rewards can staff give, and when?', 'Teachers get 10% with a school ID. Rewards card: scan it before the total.', 2],
    ['phone', 'counter', 'Answering the phone', 'How should the phone be answered, and what do people usually call about?', '"Thanks for calling (store name), this is ___." Most calls are hours, "do you have X", and order pickups.', 2],
    ['find', 'customers', 'Helping someone find a book', 'When someone asks for something, how do you help them find it?', 'Walk them to the section. If we don\'t have it, offer to order it and write it in Customer wants a book.', 1],
    ['recommend', 'customers', 'Recommending something', 'How do you recommend a book (or product) to someone who isn\'t sure?', 'Ask what they read last and liked. Hand them two, not ten. Staff picks shelf by the door.', 3, null, ['bookstore','retail']],
    ['kids', 'customers', 'Kids and families', 'Anything new staff should know about kids and families in the store?', 'Kids\' corner is in the back left. Parents stay with kids under 10. Board books can be handled.', 3],
    ['checkin', 'receive', 'Checking in a delivery', 'A box arrives. What happens to it, step by step?', 'Open it in the back room on the big table. Check it against the packing slip on Check in a delivery. Damaged goes on the red shelf.', 2],
    ['shelving', 'receive', 'Shelving new stock', 'How do new items get from the box to the shelf? Where do they go?', 'Price stickers on the back, top right. New releases on the front table for 6 weeks, then their section.', 2],
    ['outof', 'receive', 'When something runs out', 'What should staff do when something runs out or a customer wants something we don\'t have?', 'Put it in We\'re out of… and tick "A customer asked". Don\'t promise a date.', 1],
    ['specialorder', 'orders', 'Taking a special order', 'How do you take a special order? What do you always get from the customer?', 'Title, author, name, phone. 50% deposit on anything over $30. Tell them about a week.', 2, null, ['bookstore','retail']],
    // Dec 18 2026, from real counter talk (no names): a paid order rung up under a nickname and never placed; a card reader
    // that dropped mid-sale; gift cards, book jar gifts, checkout add-ons and regulars. Each opens the owner's own way of doing it.
    ['paidorder', 'orders', 'Taking money for a book we\'ll order', 'Someone pays now for a book that has to be ordered. What exactly do you do before they leave?', 'Ring it up with the full title and ISBN, not a nickname. Save it in the app with the amount paid. Don\'t promise a day until it\'s ordered; say "I\'ll text you when it ships." Order it the same day.', 2],
    ['sellgift', 'counter', 'Selling a gift card', 'How do you sell a gift card here, and what do you write on it?', 'Ring it as a gift card for the amount. Write the amount and date on the card. Ask who it\'s for and offer a little envelope.', 3],
    ['jargift', 'counter', 'Someone gives to the book jar', 'Someone drops money in the book jar or hands you money for it. What do you do?', 'Say thank you and what it buys ("that\'s a free book for a kid"). Log it on the book jar screen with the amount and the day.', 3],
    ['addons', 'counter', 'Small things at checkout', 'What small things do you offer at the register, and how do you say it without being pushy?', 'Once per sale: "Want a bookmark? They\'re free." Pens and small gifts sit by the register; mention them only if it fits.', 3],
    ['regulars', 'customers', 'Treating your regulars', 'Who are the regulars, and what do you do for them that you don\'t do for everyone?', 'Greet them by name. Hold their stack behind the counter. Save what they\'re hunting for in Who\'s this? so nobody forgets it.', 5, null],
    ['gearfix', 'problems', 'Card reader, scanner or printer stops working', 'When the card reader, scanner or receipt printer stops working mid-sale, what do you do, in order?', 'Tell the customer it\'s the reader, not their card. Press the reader\'s button once. Still out: the connection icon at the top of the register app. Last resort: forget it and pair it again. Details in the how-to guide.', 2],
    // Dec 21 2026 counter lesson: a customer described a gift book (cream cover, blue spine, a horse who gathers lonely animals)
    // and paid before the title was pinned down; the first guess was wrong.
    ['describebook', 'orders', 'They describe a book but don\'t know the title', 'A customer only remembers what a book looks like or is about. How do you find it before taking money?', 'Ask for the cover colors, what happens in it, who it\'s for and when they saw it. Search those words plus "book". Show them the cover on your screen and get a yes before you ring it up. Then write the full title and ISBN on the order.', 2],
    ['pickup', 'orders', 'Customer pickups', 'Where do held orders go, and how do you hand one over?', 'Hold shelf behind the counter, by last name. Ring it up, then tap Picked up.', 1],
    ['dusting', 'floor', 'Keeping shelves neat', 'What does "the shelves look right" mean here? How often?', 'Spines lined up with the shelf edge, faces out on the end caps. Every slow hour, pick one section.', 3],
    ['kidsreset', 'floor', 'Reset the kids\' play area', 'What should the kids\' area look like when it\'s reset? When should someone check it?', 'Toys back in the crate, play-kitchen dishes in the cupboard, rocking chair against the wall, books face out. Check at 2 PM and at close.', 2, null, null, 'kids'],
    ['display', 'floor', 'Window and table displays', 'How do displays get changed, and who decides what goes on them?', 'Front table changes every Monday. The owner picks the theme; staff can suggest.', 5],
    ['cleaning', 'floor', 'Cleaning', 'What gets cleaned, when, and where are the supplies?', 'Supplies under the back room sink. Vacuum Tuesdays and Fridays at close. Bathroom check every shift.', 2],
    ['drawerout', 'close', 'Counting out the drawer', 'How do you close out the cash drawer?', 'Count on the Cash drawer screen, leave $150, rest in the deposit bag, bag in the safe.', 1],
    ['lockup', 'close', 'Locking up', 'Walk me through locking up. What\'s the last thing you do?', 'Check bathroom and back room, lights off at the panel, back door bolt, front door, try the handle.', 1],
    ['handoff', 'close', 'Leaving a note for the next shift', 'What should the next shift know when you leave?', 'Anything promised to a customer, boxes still in the back, anything broken. Use Note for next shift.', 2],
    ['theft', 'problems', 'If you think someone is stealing', 'What should staff do if they think someone is stealing?', 'Stay friendly and close by: "Can I help you find anything?" Never chase or grab. Tell the owner after.', 2],
    ['upset', 'problems', 'An upset customer', 'How do you want an upset customer handled?', 'Listen first, say sorry it happened, offer what the rules allow, then call the owner for anything more.', 2],
    ['broken', 'problems', 'Something breaks (card reader, power, leak)', 'What breaks most often here, and what should staff do?', 'Card reader drops: unplug for 10 seconds. Power out: close the door, cash only. Leak: bucket under the back room sink, call the owner.', 2],
    ['sick', 'problems', 'Calling in sick or late', 'How should staff tell you they\'re sick or running late?', 'Text the owner by 8 AM. Don\'t just message the group chat.', 1],
    ['emergency', 'problems', 'Emergencies', 'Where are the first aid kit, extinguisher and exits? Who gets called?', 'First aid kit above the back room sink. Extinguisher by the front door. 911 first, then the owner.', 1],
    ['ordering', 'back', 'Placing the weekly order', 'How do you decide what to order each week, and where from?', 'Monday: We\'re out of list plus customer asks first. Faire for gifts, publisher sites for books.', 10, 'manager'],
    ['schedule', 'back', 'Making the schedule', 'How do you build the schedule? What are the busy times?', 'Saturdays 10 to 2 need two people. Schedule posted two weeks ahead.', 10, 'manager'],
    ['money', 'back', 'The weekly money check', 'What numbers do you look at each week, and what are you looking for?', 'Sales vs same week last year, labor under 30% of sales, anything with no cost.', 14, 'owner'],
  ];
  // Rentals (Dec 6 2026): the turnover questions from upkeep-data.js, for service and rental locations only, so the person
  // who cleans the units can say how they do it and the app keeps it.
  if (window.SSUpkeepData) SSUpkeepData.TURN_ASK.forEach(([id, q], i) => STARTERS.push([id, 'rental', ['Turnover between guests', 'Sheets and towels', 'What each unit should have', 'Things guests leave behind', 'Damage', 'Each unit\'s quirks', 'How long a turnover takes', 'Deep cleaning'][i], q, ['Windows open, photos of anything broken, strip the beds and start the wash, then kitchen, rooms, bathroom, mop every floor last.', 'Clean sets on the closet shelf in each unit, dirty in the laundry bag by the door. Two sets per bed. Warm wash.', 'Two spare rolls of toilet paper, coffee for two mornings, full hand soap, a spare set of sheets.', 'Bag it with the date and unit, photo it, tell the owner. Open food goes; sealed food stays if the owner says so.', 'A stain that won\'t come out, anything cracked, missing towels. Photo first, then text the owner.', 'Unit B: the lock sticks, pull the door toward you. Unit C: thermostat resets if unplugged.', 'About two hours. Laundry is the slow part.', 'Oven and under the beds every three months; windows in spring and fall.'][i], i < 3 ? 1 : 3, null, ['services']]));
  // Follow-ups, asked one at a time after the steps. [key, question, hint]
  const ASK = [
    ['steps', null, 'One step per line is easiest. Say it like you\'d tell a new person standing next to you.'],
    ['why', 'Why do you do it that way? What goes wrong if someone skips it?', 'This is the part new people never get told. Say what\'s in it for them, too.'],
    ['where', 'Where in the store does this happen?', 'Pick a spot, or type one ("back room, under the desk"). A photo helps people find it the first time.'],
    ['check', 'How does a new person know they did it right?', 'Something they can see: "the drawer screen says balanced", "the sign says Open".'],
    ['whatif', 'What\'s the one thing that goes wrong most, and what should they do then?', 'Optional. The odd cases are what make someone good at a job.'],
  ];
  // Places a store usually has, until the store's own floor plan exists ("Set up your store floor").
  const PLACES = [['front', 'Front counter'], ['window', 'Front window'], ['door', 'Front door'], ['floor', 'Sales floor'], ['kids', 'Kids\' corner'],
    ['hold', 'Hold shelf'], ['back', 'Back room'], ['office', 'Office'], ['safe', 'Safe'], ['bath', 'Bathroom'], ['outside', 'Outside / sidewalk']];
  // Other kinds' own places and day parts (k01-k12, Jan 1 2027); first match wins, and a bookstore keeps the lists above.
  // Ids are kept where the place is the same kind of spot, so a saved answer still finds its name.
  const PLACES_FOR = [
    {only:['nocounter'], places:[['home', 'At the client\'s home'], ['kitchen', 'Client\'s kitchen'], ['bath', 'Client\'s bathroom'], ['outside', 'Client\'s yard or driveway'], ['van', 'The car or van'], ['back', 'Supply room'], ['office', 'Office']]},
    {only:['cafe'], places:[['front', 'Front counter'], ['bar', 'Coffee bar'], ['kitchen', 'Kitchen'], ['dish', 'Dish area'], ['cooler', 'Fridges and cooler'], ['floor', 'Tables'], ['door', 'Front door'], ['back', 'Back room'], ['office', 'Office'], ['safe', 'Safe'], ['bath', 'Bathroom'], ['outside', 'Outside / sidewalk']]},
    {only:['services'], places:[['front', 'Front desk'], ['floor', 'Work area'], ['door', 'Front door'], ['hold', 'Pickup shelf'], ['back', 'Back room'], ['office', 'Office'], ['safe', 'Safe'], ['bath', 'Bathroom'], ['outside', 'Outside / sidewalk']]},
    {not:['bookstore'], places:PLACES.filter(p => p[0] !== 'kids')}];
  const AREA_NAMES = [
    {only:['nocounter'], names:{open:['🔑', 'Before the first job'], counter:['🏠', 'At the client\'s place'], customers:['😊', 'Talking with clients'], receive:['📦', 'Supplies'], orders:['📅', 'Bookings and requests'], floor:['🧹', 'Cleaning and the work itself'], close:['🌙', 'End of the day']}},
    {only:['cafe'], names:{counter:['☕', 'At the counter and bar'], orders:['🧁', 'Orders and pickups'], floor:['🍳', 'Kitchen, tables and cleaning']}},
    {not:['bookstore'], names:{orders:['📋', 'Orders and pickups']}}];
  // Jan 1 2027: starters that don't fit a kind: [fits (A.suits), ids]
  const NOT_ASKED = [
    [{not:['bookstore']}, ['jargift', 'describebook', 'paidorder']],
    [{only:['cafe']}, ['find', 'shelving', 'dusting', 'kidsreset']],
    [{only:['nocounter']}, ['drawerin', 'openchecks', 'greet', 'ringup', 'returns', 'sellgift', 'addons', 'find', 'kids', 'checkin', 'shelving', 'gearfix', 'pickup', 'dusting', 'kidsreset', 'display', 'drawerout', 'theft']]];
  // ...and the ones that need their own words there: [fits, id, [title, question, example]]
  const SAY_FOR = [
    [{only:['nocounter']}, 'unlock', ['Get ready for the day', 'Walk me through the start of a day. What do you do before the first job?', 'Look at today\'s jobs and addresses. Load the car: clean cloths, mop heads, bottles filled. Text the first customer "on my way".']],
    [{only:['nocounter']}, 'outof', ['When a supply runs low', 'What should people do when a bottle or the cloths run low?', 'Write it in the running-low list when you OPEN the last one, not when it is empty.']],
    [{only:['nocounter']}, 'discounts', ['Discounts', 'Who can give a discount, and when?', 'Only the owner. Say: "Let me ask and call you back today."']],
    [{only:['nocounter']}, 'phone', ['Answering the phone', 'How should the phone be answered, and what do people usually call about?', '"Thanks for calling (business name), this is ___." Most calls are prices and changing a day. Take a name, number and address; the owner gives the price.']],
    [{only:['nocounter']}, 'regulars', ['Your regular customers', 'What do you do for your regulars that you don\'t do for everyone?', 'Same person every visit. Know where they like things put back.']],
    [{only:['nocounter']}, 'cleaning', ['Looking after the gear', 'What gets cleaned at the end of a day, and how?', 'Cloths in the wash, hot. Empty the vacuum and wipe the filter. Rinse the mop bucket.']],
    [{only:['nocounter']}, 'lockup', ['Leaving a customer\'s home', 'Walk me through leaving. What\'s the last thing you do?', 'Walk every room, lights how they were, lock the door, try the handle, put the key back in the key bag.']],
    [{only:['nocounter']}, 'broken', ['Something breaks on a job', 'What breaks most often, and what should people do?', 'Theirs: take a photo and call the owner before you leave. Ours: finish by hand and write it down.']],
    [{only:['nocounter']}, 'emergency', ['Emergencies', 'What should people do in an emergency at a customer\'s home?', 'Get out if it isn\'t safe. 911 first, then the owner. First aid kit is in the car.']],
    [{only:['nocounter']}, 'handoff', ['Leaving a note for the next visit', 'What should the next person know about this customer?', 'Anything promised, anything broken, anything they asked for next time.']],
    [{only:['nocounter']}, 'schedule', ['Making the schedule', 'How do you build the schedule? Which days fill up first?', 'Fridays fill first. Group houses by side of town. Posted a week ahead.']],
    [{only:['nocounter']}, 'ordering', ['Buying supplies', 'How do you decide what to buy, and where from?', 'Monday: check the running-low list. Supply house for bottles, the hardware store for anything urgent.']],
    [{only:['cafe']}, 'ordering', ['Placing the weekly order', 'How do you decide what to order each week, and where from?', 'Monday: count milk, beans and cups, then order up to the numbers on the shelf labels.']],
    [{only:['cafe']}, 'ringup', ['Ringing up a sale', 'How do you ring up a sale here? Anything special about our register?', 'Tap the drink, the size, then the milk. Ask for a name for the cup.']],
    [{only:['cafe']}, 'returns', ['When a drink or a plate isn\'t right', 'What do you do when someone says it isn\'t right?', 'Say sorry, make it again, no questions. Still not happy: give the money back.']],
    [{only:['cafe']}, 'display', ['The pastry case and the counter', 'How should the case look, and who changes it?', 'Full at 7, tidied every hour, labels straight. Anything from yesterday comes out before opening.']],
    [{only:['cafe']}, 'addons', ['Small things at checkout', 'What small things do you offer at the register, and how do you say it without being pushy?', 'Once per order: "Anything to eat with that?"']]];
  // Three starter drink cards for a coffee shop: general starting points with the source of every number, for the owner to
  // change. Not a recipe book and not a course. Tea and cold brew are left out: no official source was found to check them against.
  const DRINKS = [
    {task:'drink-espresso', t:'Espresso shot (starter)', src:['espresso: Clive Coffee', 'https://clivecoffee.com/blogs/learn/espresso-extraction-time-ratio-a-complete-guide-clive-coffee'],
      steps:['Put 18 grams of ground coffee in the basket.', 'Level it, then press it flat and firm.', 'Lock it in and start the shot and the timer together.', 'Stop at about 36 grams in the cup.', 'Look at the timer: 25 to 30 seconds is right.'],
      why:'Same weight in, same weight out, same time: every cup tastes the same whoever makes it.', check:'About 36 grams in 25 to 30 seconds.', whatif:'Too fast and sour: grind finer. Too slow and bitter: grind coarser. Change one thing at a time.'},
    {task:'drink-latte', t:'Steam milk for a latte (starter)', src:['milk: Seattle Coffee Gear', 'https://www.seattlecoffeegear.com/blogs/learning-center/how-to-steam-milk-for-espresso'],
      steps:['Start with cold milk in a cold pitcher.', 'Blow the steam wand out once, away from people.', 'Put the tip just under the top of the milk and turn the steam on. Let in a little air while the milk is still cold.', 'Lower the tip so the milk spins.', 'Stop between 140 and 155°F.', 'Wipe the wand and blow it out right away.', 'Pour over the espresso.'],
      why:'Milk that gets too hot tastes burnt. A wand that isn\'t wiped gets crusted and dirty.', check:'Smooth and shiny like wet paint, with no big bubbles.', whatif:'Big bubbles: tap the pitcher and swirl. Too hot: pour it out and start again with cold milk. Someone has an allergy: ask before you start.'},
    {task:'drink-drip', t:'Batch drip coffee (starter)', src:['drip: Specialty Coffee Association', 'https://sca.coffee/s/SCA_Standard_310-2021.pdf'],
      steps:['Put a new paper filter in.', 'Weigh 55 grams of ground coffee for every liter of water.', 'Level the coffee and start the brewer.', 'Wait until it stops dripping before you move the pot.', 'Write the time on the pot.'],
      why:'Weighing it means the first pot and the last pot taste the same.', check:'The brewer\'s water should be 195 to 205°F; the person who looks after the machine checks that.', whatif:'Weak: use a little more coffee. Been sitting a long time: pour it out and make a new one.'}];
  window.SSKnowData = {NOT_ASKED, SAY_FOR, DRINKS, AREAS, STARTERS, ASK, PLACES, PLACES_FOR, AREA_NAMES};
})();
