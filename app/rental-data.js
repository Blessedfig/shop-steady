// Rental units: what each place is, what it needs, and the rules behind the cleaning (Christian, Dec 7 2026: "include the
// lists for cleaning the apartments and what we're doing with them for other people to know ... make this applicable to
// the other app as well, for house care, cleaning, assisted living stuff." And: "What are the standard cleaning
// association things for Airbnb that we need to worry about and phase into this?").
//
// SHARED DATA (data rule, Dec 5): plain content with no business or place named, so the services / home-care version of
// the app loads this file as is. A unit here is any place someone cleans on a schedule: a short-stay apartment, a
// client's home, a room. The owner's own units are owner data (typed in the app or brought in from a file), never code.
//
//   LEVELS   how binding a rule is: law (a state rule; region says which state), platform (Airbnb or Vrbo's own rule),
//            best (recommended by a health agency or cleaning pros, not required).
//   SRC      each source, read on its own page on CHECKED: [what it says, who, url, strength]. strength: official |
//            platform | industry. Graded in evidence-data.js (topic 'upkeep') next to upkeep-data.js's sources.
//   RULES    what applies, in plain words, with its level and the turnover step or schedule job that covers it.
//   FEATURES what a unit can have (kitchen, tub, a lending shelf ...). A feature brings its own turnover steps, supplies
//            and deep-clean jobs, so each unit's checklist is only what that unit needs.
//   EXTRA    turnover steps on top of upkeep-data.js TURNOVER: the ones the rules ask for (every unit) and the ones a
//            feature brings. Same shape as TURNOVER plus feat and level.
//   DEEP     the deep-clean and seasonal schedule for one unit (same shape as upkeep TASKS, so upkeep's status() works).
//   par()    the linens and supplies a unit keeps, worked out from its beds, baths and how many it sleeps.
window.SSRentalData = (function(){
  const CHECKED = '2026-12-07';
  const LEVELS = {
    law:['⚖️', 'The law', 'A state rule for short-stay rentals. An inspector can write it up, and a priority item must be fixed right away.'],
    platform:['🏠', 'Airbnb / Vrbo', 'The booking site\'s own rule. A guest can report it, and the listing can be paused or removed.'],
    best:['⭐', 'Best practice', 'Not required. Health agencies or cleaning pros recommend it because it prevents the common problems.']};
  const SRC = {
    atcpfaq:['Wisconsin lodging rule ATCP 72 (2026): each toilet room has hand towels or another way to dry hands (72.17(5)(d)); any mattress protector that keeps fluids off the mattress complies (72.20(8)(d)); bed bugs found: close the room and inspect the rooms beside, above and below (72.19(2)); cleaners stored out of reach of young children (72.20(6)(e)4); a guest register with full name, contact, arrival and departure dates and number of guests (72.24); UL-listed smoke (UL 217) and CO (UL 2034) alarms you can reach to test (72.18(11), (12)); an evacuation diagram in each sleeping room or in the check-in materials, a QR code alone is not enough (72.18(6)(b)1); a home dishwasher must be NSF certified with a sanitize cycle and light (72.20(6)(d)4); bleach must carry sanitizing directions, so scented or "splash-less" bleach does not count (72.20(6)(c)3); outdoor garbage containers have a lid kept closed (72.23(2)(b)).',
      'Wisconsin DATCP, ATCP 72 frequently asked questions', 'https://datcp.wi.gov/Documents2/ATCP72FAQ.pdf', 'official'],
    atcpprep:['What a lodging inspector checks: sheets, pillowcases and towels cleaned between occupancies; blankets, spreads, mattresses and pillows kept clean; mattresses nonabsorbent or covered by a nonabsorbent protector; reusable dishes and utensils sanitized between occupancies (or a sanitization notice); ice trays and buckets cleaned and sanitized between occupancies; windows that open are screened; alarms working and not expired; extinguishers, if present, serviced every year; staff know what to do about rodents, bed bugs and other pests; written procedures for cleaning up vomit and diarrhea; a guest register kept three years.',
      'Wisconsin DATCP, Lodging operation and inspection preparation fact sheet', 'https://datcp.wi.gov/Documents2/LodgingOperationandInspectionPreparationFactSheet.pdf', 'official'],
    atcp72:['Handwashing sinks and bathing fixtures give water of at least 85°F (72.16(2)(c)); guests are told of any water service disruption and given safe water (72.16(2)(d)); the place is run "with a strict regard to public health and safety" (72.15).',
      'Wisconsin Administrative Code ch. ATCP 72', 'https://docs.legis.wisconsin.gov/code/admin_code/atcp/055/72', 'official'],
    datcptrh:['Renting rooms to tourists for under 30 nights in Wisconsin needs a tourist rooming house license from DATCP (or the local health agent), and a pre-inspection before the first license.',
      'Wisconsin DATCP, Tourist rooming houses', 'https://datcp.wi.gov/Pages/Programs_Services/TouristRoomingHouses.aspx', 'official'],
    airbnbrel:['Airbnb host standards: listings clean and free of health hazards such as mold and pests before check-in; cleaned between every stay, including laundry, trash, floors and wiping surfaces; free of extensive dust, pet dander and dirty dishes; the listing describes the place and its amenities accurately from check-in to checkout; guests can get in at check-in (right directions, an updated keycode).',
      'Airbnb Help Center, Host reliability standards', 'https://www.airbnb.com/help/article/2895', 'platform'],
    airbnbchores:['Airbnb checkout-chores rule (announced Oct 20, 2026, for reservations booked from Nov 20, 2026): hosts can no longer require guests to strip beds, start laundry, wash or put away dishes, or carry trash off-site. Hosts may still ask guests to put used dishes in the sink, gather used towels, and sort trash from recycling.',
      'Airbnb house-rules change, as reported by Travel Noire', 'https://travelnoire.com/airbnb-checkout-chores-policy', 'platform'],
    vrbostd:['Vrbo sets no required cleaning list. It points hosts to guidance and lists measures a host may choose: disinfect high-touch surfaces (switches, handles, faucets), clean with disinfectant, wash towels and bedding at 60°C / 140°F between stays, leave days between guests, contactless check-in.',
      'Vrbo Help, About vacation rental cleaning standards', 'https://help.vrbo.com/articles/About-vacation-rental-cleaning-standards', 'platform'],
    gbac:['GBAC STAR, the cleaning accreditation run by ISSA (the cleaning industry association), checks 20 program elements: written roles and procedures, risk assessment, tools, chemicals, inventory, protective gear, waste, training, emergency response, worker health, audits, supplier control and records.',
      'ISSA Global Biorisk Advisory Council, GBAC STAR 20 program elements', 'https://gbac.issa.com/gbac-star-20-program-elements/', 'industry']};

  // ---------- what applies ----------
  // [id, level, plain words, what it means for the person cleaning, where it's covered (turnover step / deep job / guide / 'owner'), sources, region]
  const RULES = [
    ['linens', 'law', 'Clean sheets, pillowcases and towels for every new guest. Blankets, spreads, mattresses and pillows kept clean.', 'Everything that touched the last guest goes in the wash, even if it looks unused. Blankets and pillows get washed on the deep-clean schedule.', 'strip', ['atcpprep'], 'WI'],
    ['protector', 'law', 'Every mattress has a waterproof protector (or is waterproof itself).', 'Look for it when you strip the bed; a stained or torn one gets changed.', 'protector', ['atcpfaq', 'atcpprep'], 'WI'],
    ['handdry', 'law', 'Hand towels (or another way to dry hands) in every bathroom.', 'A fresh hand towel at every bathroom sink, every turnover.', 'handtowel', ['atcpfaq'], 'WI'],
    ['dishes', 'law', 'Dishes and utensils sanitized between guests. A home dishwasher must have a sanitize cycle; bleach must be plain, with sanitizing directions on the label.', 'Run the dishwasher on Sanitize and check the light, or wash, rinse and sanitize by hand. No scented bleach.', 'dishsan', ['atcpprep', 'atcpfaq'], 'WI'],
    ['ice', 'law', 'Ice trays and buckets cleaned and sanitized between guests.', 'Empty, wash and sanitize the ice trays with the dishes.', 'ice', ['atcpprep'], 'WI'],
    ['chem', 'law', 'Cleaning products out of reach of young children.', 'Your products leave with you or go up high; nothing left under a unit\'s sink.', 'chem', ['atcpfaq'], 'WI'],
    ['bugs', 'law', 'Bed bugs: close the room, then check the rooms beside, above and below. Staff know what to do about pests.', 'Look at mattress seams and the headboard while you strip. Any sign: stop, don\'t move linens to another unit, tell the owner.', 'bugs', ['atcpfaq', 'atcpprep'], 'WI'],
    ['alarms', 'law', 'A working smoke alarm on every floor, outside each sleeping area and inside every bedroom; a CO alarm where there\'s a fuel-burning appliance. UL listed, not expired, reachable for testing.', 'Each turnover: every alarm is up, not covered, and not chirping. Monthly: press the test button.', 'alarms', ['atcpfaq', 'atcpprep'], 'WI'],
    ['exits', 'law', 'Every floor with a bedroom has at least two ways out. Ask your inspector what counts as the second one before you list the unit.', 'Keep both ways out clear: nothing stored in front of a door, stair or exit window.', 'owner', ['atcpprep'], 'WI'],
    ['evac', 'law', 'An evacuation map in each bedroom or in the check-in book (a QR code alone doesn\'t count).', 'Check the map is still on the wall in each bedroom.', 'evac', ['atcpfaq'], 'WI'],
    ['screens', 'law', 'Every window that opens has a screen.', 'Torn or missing screen: note it at the end of the turnover.', 'u_screens', ['atcpprep'], 'WI'],
    ['hotwater', 'law', 'Hot water of at least 85°F at every sink and tub; guests told about any water outage.', 'No hot water or low pressure: tell the owner before the next guest comes.', 'low', ['atcp72'], 'WI'],
    ['sick', 'law', 'Written steps for cleaning up vomit and diarrhea.', 'The "Sick-guest cleanup" guide is the written steps. Read it once before you need it.', 'guide:sickclean', ['atcpprep', 'umnsick'], 'WI'],
    ['ext', 'law', 'A fire extinguisher, if there is one, is serviced every year.', 'Gauge in the green and a current tag; the yearly check is on the schedule.', 'u_ext', ['atcpprep'], 'WI'],
    ['register', 'law', 'A guest register for every stay: name, contact, dates, number of guests. Kept 3 years.', 'Owner\'s job. The booking sites\' records count if you can print them.', 'owner', ['atcpfaq', 'atcpprep'], 'WI'],
    ['license', 'law', 'A tourist rooming house license before renting for under 30 nights, with a pre-inspection first.', 'Owner\'s job. One license can cover 2 to 4 units on the same parcel (ask DATCP).', 'owner', ['datcptrh'], 'WI'],
    ['staytax', 'law', 'Stays under a month are usually taxed like a hotel room. Airbnb and Vrbo collect and send in the state sales tax, and any city room tax, on what they book. When a guest books with you directly, that is usually your job.', 'Owner\'s job. Ask the state Department of Revenue about a seller\'s permit and the clerk about room tax.', 'owner', [], 'WI'],
    ['clean', 'platform', 'Cleaned between every stay: laundry, trash, floors, surfaces. No mold, pests, heavy dust, pet hair or dirty dishes at check-in.', 'The turnover list covers each of these.', 'strip', ['airbnbrel'], ''],
    ['accurate', 'platform', 'Everything the listing shows and names is there and working at check-in.', 'Last look: does it match the listing photos? Anything listed that\'s missing or broken goes in the notes.', 'final', ['airbnbrel'], ''],
    ['access', 'platform', 'The guest can get in: the keypad works and the code they were sent is right.', 'Test the keypad on your way out; low battery or a sticky lock goes in the notes.', 'keypad', ['airbnbrel'], ''],
    ['chores', 'platform', 'Guests can\'t be required to strip beds, start laundry, wash or put away dishes, or take trash off-site (Airbnb bookings made from Nov 20 2026). They may be asked to put dishes in the sink, gather towels and sort recycling.', 'Plan your time as if the guest did none of it.', 'owner', ['airbnbchores'], ''],
    ['disinfect', 'best', 'Clean first, then disinfect high-touch spots, and leave it wet for the time on the label.', 'Switches, handles, remotes, faucets, the toilet handle.', 'touch', ['cdcfacility', 'cdcbleach', 'vrbostd'], ''],
    ['hotwash', 'best', 'Wash towels and bedding hot (140°F / 60°C) between stays.', 'Hot setting for sheets and towels unless the label says no.', 'strip', ['vrbostd'], ''],
    ['alarmtest', 'best', 'Press the test button on every alarm once a month; new batteries yearly; replace alarms 10 years after the date on the back.', 'On the deep-clean schedule.', 'u_alarmtest', ['usfa'], ''],
    ['program', 'best', 'A written program: steps for each job, training, protective gear, supply counts, inspections and records. (This is what the paid GBAC STAR accreditation checks.)', 'This app is that program: the steps, the why, the supply list, the schedule and the record of each turnover. Paying for the badge isn\'t worth it for a few units.', 'owner', ['gbac'], '']
  ].map(([id, level, t, means, at, src, region]) => ({id, level, t, means, at, src, region}));

  // ---------- what a unit can have ----------
  // [id, label, icon, supplies it adds to the "anything low?" chips]
  const FEATURES = [
    ['kitchen', 'Kitchen', '🍳', ['Dish soap', 'Coffee and filters']],
    ['dishwasher', 'Dishwasher', '🍽️', ['Dishwasher pods']],
    ['tub', 'Bathtub', '🛁', []],
    ['ac', 'Air conditioning', '❄️', []],
    ['sofabed', 'Sofa bed or daybed', '🛋️', []],
    ['keypad', 'Keypad door lock', '🔢', ['Keypad batteries']],
    ['books', 'Lending shelf (books, games)', '📚', ['Missing books or games']],
    ['snackbar', 'Snack or noodle bar', '🍜', ['Snack or noodle packs', 'Chopsticks and napkins']],
    ['decorlights', 'Decor lights or signs on timers', '🏮', ['LED bulbs']],
    ['slippers', 'Guest slippers', '🩴', ['Slippers']],
    ['floorcushions', 'Floor cushions', '🟫', []],
    ['paperscreens', 'Paper screens or delicate decor', '🏯', []],
    ['kids', 'Crib or kids\' things', '🧸', []],
    ['pets', 'Pets allowed', '🐾', ['Lint rollers']]
  ].map(([id, t, ic, sup]) => ({id, t, ic, sup}));

  // ---------- turnover steps on top of the standard list ----------
  // [id, room (upkeep TURN_ROOMS), what to do, why, feature or null (every unit), level, sources]
  const EXTRA = [
    ['bugs', 'arrive', 'While you strip the beds, look at the mattress seams, the headboard and pillow edges: tiny dark spots, shed skins, eggs or bugs.', 'Caught on the first sign, bed bugs stay in one room. Wisconsin\'s lodging rule says close that room and check the ones beside, above and below, so tell the owner before you move any linens.', null, 'law', ['atcpfaq']],
    ['protector', 'rooms', 'A waterproof protector on every mattress. Stained or torn: change it.', 'The protector is what keeps a mattress from being ruined, and Wisconsin\'s lodging rule asks for one.', null, 'law', ['atcpfaq', 'atcpprep']],
    ['dishsan', 'kitchen', 'Dishes, cups and utensils: dishwasher on its Sanitize cycle (wait for the light), or wash, rinse and sanitize by hand.', 'A guest\'s mouth touched them. Wisconsin\'s lodging rule asks for a sanitize step between guests, not just a rinse.', 'kitchen', 'law', ['atcpprep', 'atcpfaq']],
    ['ice', 'kitchen', 'Empty, wash and sanitize the ice trays.', 'Ice trays are dishes too, and the inspector checks them.', 'kitchen', 'law', ['atcpprep']],
    ['handtowel', 'bath', 'A fresh hand towel at every bathroom sink.', 'Guests need a way to dry their hands; Wisconsin\'s lodging rule asks for it in every bathroom.', null, 'law', ['atcpfaq']],
    ['tubring', 'bath', 'Scrub the tub ring and pull the hair from the tub drain.', 'A ring or hair in the tub is the photo that ends up in a review.', 'tub', 'best', []],
    ['sofabed', 'rooms', 'Sofa bed or daybed: if it was opened or slept on, strip and wash its sheets; fold it back.', 'Guests use the extra bed more than they say.', 'sofabed', 'best', []],
    ['library', 'rooms', 'Count the books (or games) against the shelf card. Write down what\'s missing.', 'Then the owner knows what to restock, or what to ask the guest about, while the stay is fresh.', 'books', 'best', []],
    ['snackbar', 'kitchen', 'Restock the snack or noodle bar to the count on its card, with chopsticks and napkins.', 'It\'s part of what the guest booked; half-empty looks forgotten.', 'snackbar', 'best', []],
    ['lights', 'reset', 'Decor lights and signs: on their timers, every bulb working (LED only, no candles).', 'They\'re in the listing photos, so they have to work when the guest walks in.', 'decorlights', 'best', []],
    ['slippers', 'reset', 'Used slippers in the wash (or trash if disposable); fresh pairs out.', 'Nobody wants a stranger\'s slippers.', 'slippers', 'best', []],
    ['cushions', 'rooms', 'Vacuum and fluff the floor cushions; spot-clean any spill.', 'They sit on the floor where crumbs and feet are.', 'floorcushions', 'best', []],
    ['screens', 'rooms', 'Paper screens and delicate decor: dry dust only, never wet. Note any tear.', 'Water ruins paper; a tear caught today can be charged to the right stay.', 'paperscreens', 'best', []],
    ['kids', 'rooms', 'Crib and kids\' things: wipe and sanitize anything a child puts in a mouth; check the crib is set up safely.', 'Small children put everything in their mouths.', 'kids', 'best', ['cdcece']],
    ['pethair', 'floors', 'Pet stay: lint-roll the couch and bedding, vacuum twice, check for accidents.', 'The next guest may be allergic, and Airbnb counts pet dander as a cleanliness problem.', 'pets', 'platform', ['airbnbrel']],
    ['chem', 'reset', 'Your cleaning products go back in the caddy or up high. Nothing left under the sink.', 'A child could be the next guest; Wisconsin\'s lodging rule asks for chemicals out of their reach.', null, 'law', ['atcpfaq']],
    ['alarms', 'reset', 'Smoke and CO alarms: each one up, not covered, not chirping, light on.', 'A missing or dead alarm fails the inspection and, worse, a guest could sleep through a fire.', null, 'law', ['atcpfaq', 'atcpprep']],
    ['evac', 'reset', 'The exit map is still up in each bedroom.', 'Guests take things down; Wisconsin\'s lodging rule says it has to be there.', null, 'law', ['atcpfaq']],
    ['keypad', 'reset', 'Lock the door from outside and check the keypad works. Low battery light: note it.', 'If the guest can\'t get in, nothing else you did matters.', 'keypad', 'platform', ['airbnbrel']]
  ].map(([id, room, t, why, feat, level, src]) => ({id, room, t, why, feat, level, src, guide:null}));
  // where each extra goes in the standard list: after this standard step
  const AFTER = {bugs:'strip', protector:'beds', dishsan:'dishes', ice:'fridge', handtowel:'bathstock', tubring:'bathroom', sofabed:'beds', library:'under',
    snackbar:'appliances', lights:'setup', slippers:'restock', cushions:'touch', screens:'dust', kids:'touch', pethair:'mop', chem:'restock', alarms:'setup', evac:'setup', keypad:'final'};

  // ---------- deep clean and seasons, per unit ----------
  // same shape as upkeep TASKS (status() works on them); feat = only units with that feature; level as in RULES
  const DEEP = [
    {id:'u_alarmtest', t:'Press the test button on every smoke and CO alarm', every:30, who:'lead', level:'best', src:['usfa', 'atcpprep']},
    {id:'u_under', t:'Move the furniture: vacuum and mop under the beds, couch and tables', every:30, who:'staff', level:'best'},
    {id:'u_base', t:'Baseboards, door frames, doors and switch plates wiped', every:30, who:'staff', level:'best'},
    {id:'u_drains', t:'Clear the drains and wash or replace the shower curtain liner', every:30, who:'staff', level:'best'},
    {id:'u_oven', t:'Inside the oven, the stovetop drip pans and the range hood filter', every:30, feat:'kitchen', who:'staff', level:'best'},
    {id:'u_fridge', t:'Fridge out: wash shelves, drawers and door seals; wipe the top', every:30, feat:'kitchen', who:'staff', level:'best'},
    {id:'u_dwfilter', t:'Clean the dishwasher filter, then run it empty and hot', every:30, feat:'dishwasher', who:'staff', level:'best'},
    {id:'u_ac', t:'Clean the air conditioner filter', every:30, season:[5,6,7,8,9], feat:'ac', who:'staff', level:'best', src:['energystar']},
    {id:'u_pillows', t:'Wash the pillows, comforters, duvets and blankets', every:90, who:'staff', level:'law', src:['atcpprep'],
      how:['Check the care labels; most pillows wash on gentle and dry on low with two tennis balls.', 'Dry completely: a damp pillow grows mildew.']},
    {id:'u_mattress', t:'Vacuum and rotate each mattress; check the seams for bed bugs and the protector for wear', every:90, who:'staff', level:'law', src:['atcpfaq']},
    {id:'u_windows', t:'Wash the windows inside, the tracks and sills', every:90, who:'staff', level:'best'},
    {id:'u_vents', t:'Dust the vents, ceiling fans, light fixtures and tops of cabinets', every:90, who:'staff', level:'best'},
    {id:'u_grout', t:'Scrub the tile grout; check the caulk around the tub and sinks', every:90, who:'staff', level:'best'},
    {id:'u_linens', t:'Count the linens; retire stained or thin ones; reorder to the par list', every:90, who:'lead', level:'best'},
    {id:'u_register', t:'Guest register: every stay has name, contact, dates and guest count; clear out records over 3 years old', every:90, who:'owner', level:'law', src:['atcpfaq', 'atcpprep']},
    {id:'u_upholstery', t:'Steam or shampoo the couch, rugs, cushions and curtains', every:182, who:'pro', level:'best'},
    {id:'u_walls', t:'Spot-wash the walls; touch up scuffs and paint', every:182, who:'staff', level:'best'},
    {id:'u_listing', t:'Walk the listing: every amenity it names is there and working; new photos if the unit changed', every:182, who:'owner', level:'platform', src:['airbnbrel']},
    {id:'u_alarmbatt', t:'New alarm batteries; check each alarm\'s date (replace at 10 years)', every:365, who:'lead', level:'law', src:['usfa', 'atcpprep']},
    {id:'u_ext', t:'Fire extinguisher: gauge in the green, yearly service tag current', every:365, who:'owner', level:'law', src:['atcpprep']},
    {id:'u_screens', t:'Window screens on and whole (spring)', every:365, season:[4,5], who:'staff', level:'law', src:['atcpprep']},
    {id:'u_winter', t:'Get ready for winter: a boot tray and mat at the door, check the windows for drafts', every:365, season:[10,11], who:'staff', level:'best'},
    {id:'u_protectors', t:'Replace worn pillows and mattress protectors', every:365, who:'lead', level:'best'},
    {id:'u_license', t:'Renew the short-stay license (check the date on yours)', every:365, who:'owner', level:'law', src:['datcptrh']}
  ];

  // ---------- par: what a unit keeps on hand ----------
  // Linens: 3 sets per bed (one on, one in the wash, one spare for a same-day turnover).
  const BEDS = {king:'King', queen:'Queen', full:'Full', twin:'Twin', sofa:'Sofa bed', daybed:'Daybed', crib:'Crib'};
  const sizeOf = b => { const s = String(b || '').toLowerCase(); return Object.keys(BEDS).find(k => s.includes(k)) || 'queen'; };
  // a bed list typed as "queen, queen, twin" or "2 queen, twin" becomes ['queen','queen','twin']
  function bedList(text){ const out = [];
    String(text || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).forEach(s => { const m = s.match(/^(\d+)\s*x?\s*(.*)$/i);
      const n = m ? Math.min(+m[1], 12) : 1, k = sizeOf(m ? m[2] : s); for (let i = 0; i < n; i++) out.push(k); });
    return out; }
  function par(u){
    u = u || {}; const beds = Array.isArray(u.beds) ? u.beds.map(sizeOf) : bedList(u.beds), sleeps = Math.max(1, +u.sleeps || beds.length * 2 || 2),
      baths = Math.max(1, +u.baths || 1), has = f => (u.feat || []).includes(f), rows = [];
    const count = {}; beds.forEach(b => count[b] = (count[b] || 0) + 1);
    const pillows = beds.reduce((t, b) => t + (b === 'twin' || b === 'crib' ? 1 : 2), 0);
    Object.entries(count).forEach(([b, n]) => { if (b === 'crib') rows.push(['linen', 'Crib sheets', n * 3, 'Fitted crib sheets only, nothing loose in a crib.']);
      else rows.push(['linen', BEDS[b] + ' sheet sets', n * 3, n + ' bed' + (n > 1 ? 's' : '') + ' × 3: one on, one in the wash, one spare.']); });
    if (pillows) rows.push(['linen', 'Pillowcases', pillows * 3, pillows + ' pillows × 3.'], ['linen', 'Pillow protectors', pillows + Math.ceil(pillows / 2), 'One on each pillow, plus spares.']);
    const realBeds = beds.filter(b => b !== 'crib').length;
    if (realBeds) rows.push(['linen', 'Mattress protectors (waterproof)', realBeds * 2, 'One on each bed and one spare each. Required by law in Wisconsin.'],
      ['linen', 'Duvet covers or blankets', realBeds * 2, 'One on, one spare.']);
    rows.push(['linen', 'Bath towels', sleeps * 3, sleeps + ' guests × 3.'], ['linen', 'Hand towels', baths * 3, 'At least one at every bathroom sink (law), × 3.'],
      ['linen', 'Washcloths', sleeps * 3, sleeps + ' guests × 3.'], ['linen', 'Bath mats', baths * 2, 'One down, one in the wash.']);
    if (has('kitchen')) rows.push(['linen', 'Kitchen towels', 4, 'Two out, two spare.']);
    if (has('slippers')) rows.push(['guest', 'Slippers (pairs)', sleeps * 2, 'One pair per guest, plus the same again.']);
    const tp = baths * 2 + Math.ceil(sleeps / 2) * 2;
    rows.push(['guest', 'Toilet paper rolls in the unit', tp, 'Two per bathroom on the holder and spare, plus two for every two guests.'],
      ['guest', 'Hand soap', baths + 1, 'One at each sink, one spare.'], ['guest', 'Shampoo, conditioner, body wash', 1, 'One full bottle each; refill from big bottles.'],
      ['guest', 'Trash bags', 10, 'A roll in the unit.'], ['guest', 'Paper towels', 2, 'One out, one spare.']);
    if (has('kitchen')) rows.push(['guest', 'Dish soap and sponges', 2, 'One out, one spare.'], ['guest', 'Coffee (servings)', sleeps * 2, 'Two mornings\' worth.'], ['guest', 'Coffee filters', 10, '']);
    if (has('dishwasher')) rows.push(['guest', 'Dishwasher pods', 6, '']);
    if (has('snackbar')) rows.push(['guest', 'Snack or noodle packs', sleeps * 2, 'The count on the card.'], ['guest', 'Chopsticks and napkins', sleeps * 4, '']);
    if (has('decorlights')) rows.push(['guest', 'Spare LED bulbs', 4, 'For the decor lights.']);
    if (has('keypad')) rows.push(['guest', 'Spare keypad batteries', 4, 'Kept in the supply closet, not the unit.']);
    rows.push(['safety', 'Smoke alarms', '1 per bedroom + 1 per floor', 'UL 217, not expired. Required.'], ['safety', 'Carbon monoxide alarm', 'near sleeping areas', 'UL 2034; required where there\'s a fuel-burning appliance.'],
      ['safety', 'Fire extinguisher', 1, 'Mounted near the kitchen; serviced yearly if present.'], ['safety', 'First aid kit', 1, ''], ['safety', 'Evacuation map', '1 per bedroom', 'Or in the check-in book. Required.']);
    return rows.map(([group, item, n, why]) => ({group, item, n, why}));
  }
  const PAR_GROUPS = {linen:'Linens', guest:'Guest supplies (in the unit)', safety:'Safety (fixed)'};

  // ---------- helpers ----------
  const has = (u, f) => !!(u && (u.feat || []).includes(f));
  const fits = (x, u) => !x.feat || has(u, x.feat);
  // the turnover for one unit: the standard steps with that unit's extras slotted in after the step they belong with
  function steps(standard, u){
    const extras = EXTRA.filter(x => fits(x, u)), out = [];
    standard.forEach(s => { out.push(s); extras.filter(x => AFTER[x.id] === s.id).forEach(x => out.push(x)); });
    extras.filter(x => !out.includes(x)).forEach(x => out.push(x));
    return out; }
  const deepFor = u => DEEP.filter(t => fits(t, u));
  const chipsFor = u => FEATURES.filter(f => has(u, f.id)).flatMap(f => f.sup);
  // rules that apply where the units are: law rules only for their region (blank region = everywhere)
  const rulesFor = region => RULES.filter(r => !r.region || !region || r.region === region);
  // a blank unit, and checking a unit brought in from a file (only known fields, sane sizes)
  const STATUS = {live:'Taking guests', getting:'Getting ready', paused:'Paused'};
  const PLAN = {idea:'Idea', planned:'Planned', doing:'Doing now', done:'Done'};
  const str = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
  function clean(u){
    u = u || {}; const name = str(u.name, 60).trim(); if (!name) return null;
    return {name, status:STATUS[u.status] ? u.status : 'live', sleeps:Math.max(0, Math.min(30, +u.sleeps || 0)), beds:bedList(Array.isArray(u.beds) ? u.beds.join(', ') : u.beds),
      bedrooms:Math.max(0, Math.min(20, +u.bedrooms || 0)), baths:Math.max(0, Math.min(10, +u.baths || 0)),
      feat:(u.feat || []).filter(f => FEATURES.some(x => x.id === f)), checkin:str(u.checkin, 10), checkout:str(u.checkout, 10),
      about:str(u.about, 400), entry:str(u.entry), keys:str(u.keys), supplies:str(u.supplies), laundry:str(u.laundry), trash:str(u.trash), parking:str(u.parking), wifi:str(u.wifi),
      rules:(u.rules || []).map(s => str(s)).filter(Boolean).slice(0, 20), quirks:(u.quirks || []).map(s => str(s)).filter(Boolean).slice(0, 30),
      plans:(u.plans || []).map(p => typeof p === 'string' ? {t:str(p), st:'planned', when:''} : {t:str(p.t), st:PLAN[p.st] ? p.st : 'planned', when:str(p.when, 40)}).filter(p => p.t).slice(0, 30),
      rooms:(u.rooms || []).map(s => str(s)).filter(Boolean).slice(0, 20), links:(u.links || []).filter(l => l && /^https:\/\//.test(l.url || '')).map(l => ({t:str(l.t, 60), url:str(l.url, 300)})).slice(0, 6),
      region:str(u.region, 4), checked:str(u.checked, 10),
      // a client's home (units.js): kind 'home' or 'rental'; blank = by the kind of business
      kind:/^(home|rental)$/.test(u.kind) ? u.kind : '', address:str(u.address), every:str(u.every, 40), day:str(u.day, 60), pets:str(u.pets), products:str(u.products),
      extras:(u.extras || []).map(s => str(s)).filter(Boolean).slice(0, 20)};
  }
  // words a shared password or door code would use: these never go in a unit sheet (keys-and-access rule, Dec 5)
  const SECRET = /\b(password|passcode|pin|door code|code is|wifi key)\b\s*[:=]?\s*\S*\d/i;

  return {CHECKED, LEVELS, SRC, RULES, FEATURES, EXTRA, AFTER, DEEP, BEDS, PAR_GROUPS, STATUS, PLAN, SECRET,
    bedList, par, steps, deepFor, chipsFor, rulesFor, has, fits, clean};
})();
