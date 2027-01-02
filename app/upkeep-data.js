// Cleaning and upkeep: how to clean each thing properly, and what the building needs and how often.
// Christian, Dec 6 2026: "We need to add in cleaning and maintenance stuff that can also double as a cleaning guide for
// the other app, like how to sweep in a pattern properly."
//
// SHARED DATA (data rule, Dec 5): this file is plain, fixed content with no store in it, so the services / home-cleaning
// version of the app can load the same file. Nothing here says "bookstore" unless the item is only for books
// (only:'books'), and rental or client-home items are only:'rooms'. The store-side screen (upkeep.js) and the lessons
// library read it; nothing is generated at run time.
//
//   SRC     every source, read on its own page on CHECKED: [what it says, who, url, strength]. strength: official
//           (government rule or guidance), industry (a cleaning or conservation manual, no study behind it).
//           The same rows are graded in evidence-data.js (topic 'upkeep') so the evidence box can show them.
//   GUIDES  technique guides. Each: gem (the point in one line), steps (short, in order), why (for the person
//           doing it), store (why it matters to the place), mistakes, supplies, safety, client (what changes when
//           you clean in someone else's home or a rental), src, part ('open'|'close') when it fits a daily
//           checklist, pic (a diagram id drawn by upkeep.js, only where the picture shows the technique).
//   TASKS   recurring upkeep with how often: every (days), busy {months, every} for a busier season, season
//           (months it can be done in), who (staff|lead|manager|owner|pro), how (short steps), guide (the
//           lesson that teaches it), src.
// PURPOSE RULE (Christian, Dec 6): a picture only where it shows the technique. Two diagrams (sweep path, mop path),
// no decorative art.
window.SSUpkeepData = (function(){
  const CHECKED = '2026-12-06';
  const SRC = {
    dialin:['A starting recipe is 18 g of coffee in, 36 g of espresso out, in 26 to 30 seconds. Too fast: grind finer. Too slow: grind coarser.',
      'La Marzocco Home, How to Dial In Your Grinder for Espresso', 'https://home.lamarzoccousa.com/how-to-dial-in-your-grinder-for-espresso/', 'industry'],
    cafiza:['Backflush each group with a blind filter and up to 1/2 teaspoon (3 g) of cleaner: 10 seconds on, 10 seconds off, 5 times; then 5 times without cleaner; then make and discard an espresso.',
      'Urnex, Cafiza instructions for professional espresso machines', 'https://www.webstaurantstore.com/documents/pdf/cafiza_espresso_machine_cleaning_powder_-_urnex_professional.pdf', 'industry'],
    sanibucket:['Sanitizer for wiping cloths: chlorine 50 to 100 ppm, quat 200 to 400 ppm or as the maker says. Check it with test strips, keep the cloths under the solution, and change it every 2 to 4 hours or when it is cloudy.',
      'Brazos County Health District, Sanitizer Fact Sheet', 'https://health.brazoscountytx.gov/wp-content/uploads/2025/11/Sanitizer-Fact-SheetHoja-informative-sobre-desinfectante-accessible.pdf', 'official'],
    truecoil:['Check the condenser coil every 30 days and clean it monthly or as needed: brush away from the fins, not across them, or vacuum them. Clean door gaskets with warm soapy water, no sharp tools.',
      'True Manufacturing, Quick Start Manual (commercial refrigerators)', 'https://www.truemfg.com/wp-content/uploads/2026/02/Quick-Start-Manual_EN.pdf', 'industry'],
    // (Hoshizaki Australia says at least twice a year: https://hoshizaki.com.au/announcements/hoshizaki-maintenance/)
    hoshi:['Inspect the ice machine\'s air filters every two weeks and wash them if dirty; clean and sanitize the icemaker and ice bin at least once a year, more often in some water conditions.',
      'Hoshizaki, KMD-460 icemaker manual', 'https://www.partstown.com/modelManual/HOS-KMD-460MAJ-KMD-460MWJ_iom.pdf', 'industry'],
    lamarz:['Every three to four months a qualified technician replaces the group gaskets and the diffuser screens.',
      'La Marzocco, Linea PB manual (chapter 8)', 'https://lamarzoccousa.com/wp-content/uploads/2023/09/MAN.10.1.03_LINEAPB_EN_V4.1_ONLINE-1.pdf', 'industry'],
    cdcproc:['Clean from cleaner to dirtier areas and from high to low, floors last. Mop in a figure-8 pattern with overlapping strokes, turning the mop head every 5 to 6 strokes. Put out wet floor signs, never shake mop heads or cloths, and keep a disinfectant wet for its full contact time.',
      'CDC, Environmental Cleaning Procedures', 'https://www.cdc.gov/healthcare-associated-infections/hcp/cleaning-global/procedures.html', 'official'],
    stolaf:['Sweep from a corner with the broom flush to the baseboard, in short strokes of two to four feet. Wet mop the edges first, then open floor in figure-eight strokes, turning the mop every four or five. Glass: a light spray that doesn\'t drip, wiped with a dry cloth. Vacuum along the traffic path, overlapping each pass.',
      'St. Olaf College Facilities, Custodial Methods', 'https://wp.stolaf.edu/facilities/?p=194', 'industry'],
    epaiaq:['Place barrier mats at all entrances to cut the dust and dirt that come in; vacuum with high-efficiency filters; remove dust with a damp cloth.',
      'U.S. EPA, IAQ Tools for Schools', 'https://www.epa.gov/node/61507', 'official'],
    oshawws:['Floors kept clean and, as far as feasible, dry; walking surfaces kept free of spills, leaks, snow and ice, inspected regularly, and a hazard fixed or guarded before anyone walks there again.',
      'OSHA, 29 CFR 1910.22', 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.22', 'official'],
    oshawinter:['Clear walking surfaces of snow and ice and spread deicer as quickly as possible after a storm. On slick ground, take short steps and walk slower; wear boots with good rubber treads.',
      'OSHA, Winter Weather hazards', 'https://www.osha.gov/winter-weather/hazards', 'official'],
    cmmice:['Ice melt leaves a high-pH haze, and dirt releases best near pH 7, so a plain mop smears it. Use an ice-melt remover, then a neutralizer near the mats.',
      'Cleaning & Maintenance Management, Removing ice melt and salt', 'https://cmmonline.com/articles/quick-tip-removing-ice-melt-and-salt', 'industry'],
    cdcbleach:['Never mix bleach (or any disinfectant) with other cleaners. Ventilate, check the label for gloves or eye protection, and clean visible dirt with soap or detergent before disinfecting.',
      'CDC, Cleaning and Disinfecting with Bleach', 'https://www.cdc.gov/hygiene/cleaning/disinfecting-bleach.html', 'official'],
    cdcfacility:['Clean high-touch surfaces (counters, door handles, rails, touchpads, restroom fixtures) regularly; clean before you disinfect; disinfect where someone was ill; keep chemicals out of reach of children.',
      'CDC, When and How to Clean and Disinfect a Facility', 'https://cdc.gov/hygiene/cleaning/facility.html', 'official'],
    cdcece:['Sanitize toys that go in children\'s mouths, after cleaning them. A bleach soak (1 tablespoon per gallon, at least 2 minutes) is not rinsed; air dry. Wash cloth toys in the warmest water allowed and dry completely. Keep a disinfectant wet for the label\'s contact time.',
      'CDC, Cleaning and disinfecting early care and education settings', 'https://www.cdc.gov/hygiene/cleaning/early-care-education-settings.html', 'official'],
    nedcc:['Hold a book firmly closed, clean the top edge first, and brush or vacuum away from the spine, never back and forth. Use a HEPA vacuum with a soft brush or a magnetic cloth; no feather dusters. Let washed shelves dry completely before books go back.',
      'Northeast Document Conservation Center, Cleaning Books and Shelves (leaflet 4.3)', 'https://www.nedcc.org/assets/media/documents/Preservation Leaflets/4_03_CleanBksShelves_2021.pdf', 'industry'],
    oshasan:['Workplaces kept clean as far as the work allows; every washroom sink has running water, hand soap and towels or a dryer.',
      'OSHA, 29 CFR 1910.141', 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.141', 'official'],
    energystar:['Inspect, clean or change furnace and air conditioner filters once a month; book a cooling check-up in spring and a heating check-up in fall.',
      'ENERGY STAR, Maintenance checklist', 'https://www.energystar.gov/saveathome/heating-cooling/maintenance-checklist', 'official'],
    umnsick:['Vomit or diarrhea: keep people out; gloves, apron and mask; soak it up with paper towels or kitty litter and scrape it up; clean with soap and water; then disinfect with unscented bleach (1/3 cup of 5.25% bleach per gallon, or 1/4 cup of 6%) or a product labeled for norovirus, kept wet for the label time, over the area and about 25 feet around it. Carpets: don\'t vacuum; steam clean. Linens: kept apart, prewash, then the hottest wash and dry. Bag everything, wash hands.',
      'University of Minnesota Extension, Cleaning up vomit and diarrhea', 'https://extension.umn.edu/sanitation-and-preventing-illness/clean-vomit-and-diarrhea', 'industry'],
    usfa:['Test smoke alarms monthly, replace batteries at least once a year, and get new alarms 10 years from the manufacture date.',
      'U.S. Fire Administration (FEMA), Smoke alarms', 'https://www.usfa.fema.gov/prevention/home-fires/prepare-for-fire/smoke-alarms/', 'official'],
    oshafire:['Portable fire extinguishers are mounted where people can reach them, looked over every month, and given a maintenance check every year.',
      'OSHA, 29 CFR 1910.157', 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.157', 'official'],
    oshaexit:['Exit routes stay free of anything stored in them, even for a while; each exit is marked by a lit EXIT sign; the route is lit well enough to see along it.',
      'OSHA, 29 CFR 1910.37', 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.37', 'official'],
    mnemerg:['Battery emergency lights get a 30-second test every month and a 90-minute test every year (NFPA 101, 7.9.3).',
      'Minnesota Department of Health, Battery emergency lighting', 'https://www.health.mn.gov/facilities/regulation/engineering/lscbatopliting.pdf', 'official'],
    epaleak:['A faucet dripping once a second wastes more than 3,000 gallons a year. Toilet check: a few drops of food coloring in the tank; color in the bowl after 10 minutes means a leak. Replace toilet flappers at least every five years.',
      'U.S. EPA WaterSense, Fix a Leak Week', 'https://www.epa.gov/watersense/fix-leak-week', 'official'],
    okstate:['Gutters and downspouts clog with leaves in fall; water that sits there can freeze into an ice dam and damage the roof. Service the heat and change filters in fall.',
      'Oklahoma State University Extension, Fall home maintenance', 'https://extension.okstate.edu/articles/2021/home-maintenance_fall.html', 'official'],
    airbnb:['Work from a routine and a checklist so nothing is forgotten; check under beds and inside drawers for things left behind; open windows rather than masking smells with sprays; keep spare clean sheets and towels for same-day turnovers; deep clean every two or three months.',
      'Airbnb Resources, Putting the cleaning process into practice', 'https://www.airbnb.co.nz/resources/hosting-homes/a/airbnbs-5step-cleaning-process-explained-187', 'industry'],
    wadoh:['Know where the gas valve (and a wrench), the water main and the electrical panel are before you need them. Shut gas off only if you smell gas or hear hissing; the gas company turns it back on.',
      'Washington State Department of Health, Turning off the utilities', 'https://doh.wa.gov/ko/node/6451', 'official']
  };

  const GUIDES = [
    {id:'sweep', ic:'🧹', t:'Sweep in a pattern', min:3, part:'close', pic:'sweep', check:'Sweep the floor',
      gem:'Start in the far corner, push short strokes along the walls, then sweep the open floor in lanes toward one pile by the door.',
      supplies:['An angled broom', 'A dustpan with a rubber edge', 'A dust mop for big open floors'],
      steps:['Pick up anything big first (paper, clips, receipts) and move small rugs out of the way.',
        'Start in the corner farthest from the door. Put the broom flat against the baseboard.',
        'Use short strokes, about 2 to 4 feet. Pull dirt out of the corners and along the walls first.',
        'Sweep the open floor in lanes. Each lane overlaps the last a little, and every lane moves toward one pile near the door.',
        'Keep the broom low and push. Don\'t flick: flicking throws dust into the air and onto the shelves.',
        'Sweep the pile into the dustpan in short strokes, then back the pan up an inch and catch the last line.',
        'Reach under shelves and displays with the broom or the dust mop. That\'s where dust collects.'],
      why:'One pass, one pile. You never sweep the same spot twice, you never walk through what you already cleaned, and you finish at the door.',
      store:'Grit on the floor is what people see first and what scratches floors and slips feet. The law asks a workplace to keep floors clean and dry.',
      mistakes:['Sweeping toward the middle of the room, so the pile gets walked through', 'Long, fast strokes that send dust flying', 'Sweeping a wet spill (wipe or mop it instead)'],
      client:'In someone\'s home, ask before moving furniture or rugs, and sweep before you mop or vacuum.',
      src:['stolaf', 'cdcproc', 'oshawws']},

    {id:'mop', ic:'🪣', t:'Mop in a figure 8, toward the door', min:3, part:'close', pic:'mop',
      gem:'Sweep first, edge along the walls, then mop in figure 8s in small squares, backing toward the door so you never step on the wet floor.',
      supplies:['A mop and a bucket with a wringer (two buckets is best: one cleaner, one rinse)', 'Floor cleaner, mixed as the label says', 'A wet floor sign'],
      steps:['Sweep or dust mop first. Mopping over grit turns it into mud.',
        'Put the wet floor sign out where people walk in.',
        'Wring the mop well. A damp mop cleans; a dripping one leaves streaks and slips.',
        'Start in the far corner. Run the mop along the baseboard first, without bumping it.',
        'Mop the open floor in a figure 8, overlapping each stroke, in squares about the size of a parking space.',
        'Turn the mop head over every 4 to 6 strokes. Rinse and wring it between squares.',
        'Back toward the door as you go, so you never step on wet floor.',
        'Change the water when it looks cloudy. Leave the sign out until the floor is dry.'],
      why:'The figure 8 keeps the dirt in front of the mop instead of pushing it to the side, and backing toward the door means you never leave footprints or trap yourself.',
      store:'Wet floors are a slip risk until they dry: the sign is your protection as much as the customer\'s.',
      mistakes:['Mopping before sweeping', 'Shaking out a mop head (it spreads what you just picked up)', 'Too much water on wood floors'],
      safety:['Never mix floor cleaner with bleach or any other cleaner.'],
      client:'Ask what the floor is. Wood and laminate get a barely damp mop; follow the floor maker\'s cleaner.',
      src:['cdcproc', 'stolaf', 'oshawws', 'cdcbleach']},

    {id:'dust', ic:'🪶', t:'Dust from the top down', min:2,
      gem:'High to low, clean to dirty, and floors last: dust falls, so you only clean each surface once.',
      supplies:['A microfiber or slightly damp cloth (it holds dust instead of moving it)', 'A step stool for high shelves'],
      steps:['Start at the highest point: light fixtures, the tops of tall shelves, vents.',
        'Work down: shelf tops, then shelf fronts, then counters, then the base.',
        'Fold the cloth in quarters. Turn to a clean side when one gets gray.',
        'Wipe in one direction. Don\'t snap, flick or shake the cloth.',
        'Do the floors last, after the dust has come down.'],
      why:'Dust falls. Clean the low things first and you get to clean them again when the high ones drop their dust.',
      store:'Dusty shelves tell a customer nobody has looked here in a while. Dust also makes the air worse for anyone with allergies.',
      mistakes:['A dry feather duster (it moves dust into the air)', 'Spraying cleaner straight onto electronics'],
      client:'Ask about anything fragile or valuable before you lift it; dust around it if they\'d rather you didn\'t touch it.',
      src:['cdcproc', 'epaiaq', 'stolaf']},

    {id:'glass', ic:'🪟', t:'Streak-free glass and the front door', min:2, part:'open', check:'Wipe the front door glass',
      gem:'A light mist, never a drip; wipe top to bottom with a clean dry cloth, and finish the handle and the kid-height smudges.',
      supplies:['Glass cleaner', 'Two microfiber cloths (one to wipe, one dry to buff) or paper towels'],
      steps:['Spray lightly, just enough to wet the smudge. Stop before it runs.',
        'Near a sign, a screen or a frame, spray the cloth instead of the glass.',
        'Wipe from the top down in an S pattern, so drips land on glass you haven\'t done yet.',
        'Buff with the dry cloth until nothing streaks.',
        'Do the door handle and push plate last. Those are the most-touched spots in the building.'],
      why:'Too much spray is what streaks. A light mist and a dry cloth do it in one pass.',
      store:'The front door is the first thing a customer touches and looks through. Fingerprints there say more than a clean back room.',
      mistakes:['Cleaning glass in hot direct sun (it dries before you wipe)', 'A dirty or fabric-softened cloth'],
      client:'Same method on mirrors and shower doors; check before using anything on tinted or coated glass.',
      src:['stolaf', 'cdcfacility']},

    {id:'restroom', ic:'🚻', t:'Clean the restroom in the right order', min:4, part:'open', check:'Check and clean the restroom',
      gem:'Restock first, then clean top to bottom and cleanest to dirtiest: mirror, sink, handles, then the toilet, then the floor out the door.',
      supplies:['Gloves', 'Restroom cleaner-disinfectant', 'A toilet brush', 'Cloths in two colors (one for sinks, one only for the toilet)', 'Soap, paper towels and toilet paper to restock'],
      steps:['Put on gloves. Restock soap, towels and toilet paper first, so you don\'t forget.',
        'Empty the trash.',
        'Spray the mirror, sink, faucet, door handle and light switch. Wipe them with the sink cloth.',
        'Toilet last: spray the seat and outside, and let it sit as long as the label says. Flush, scrub the bowl along the water line with the brush.',
        'Wipe the toilet top to bottom with the toilet cloth: handle, lid, seat, base.',
        'Sweep, then mop the floor, backing out the door.',
        'Wash your hands when you\'re done.'],
      why:'Clean to dirty and top to bottom means the toilet cloth never touches the sink, and the floor catches everything last.',
      store:'Customers judge a whole business by its restroom. The law also asks for soap, running water and towels at every sink.',
      mistakes:['One cloth for everything', 'Wiping the disinfectant off before its contact time is up', 'Mixing bleach with another cleaner'],
      safety:['Never mix bleach with ammonia or any other cleaner. The fumes are dangerous.', 'Open the door or run the fan while you clean.'],
      client:'At a client\'s or rental, check what products are there and follow their labels; never mix two of them.',
      src:['cdcproc', 'cdcbleach', 'oshasan', 'stolaf']},

    {id:'kidswipe', not:['cafe', 'services'], ic:'🧸', t:'Wipe down the kids\' area', min:3,
      gem:'Bag the toys that went in mouths, clean then sanitize every hard surface, keep it wet for the label time, let it air dry before toys go back.',
      supplies:['A bag for mouthed or sticky toys', 'Disinfecting wipes or sanitizer approved for toys (read the label)', 'Clean towels to air dry on'],
      steps:['Bag the hard toys that went in mouths or got sticky.',
        'Wipe off visible dirt first. Sanitizer doesn\'t work well through grime.',
        'Wipe every hard surface: play furniture, chairs, the toy crate, hard toys, board-book covers, door handles, the gate.',
        'Leave the surface wet as long as the label says (its "contact time").',
        'Let everything air dry before toys go back. Follow the label on whether to rinse toys kids put in their mouths.',
        'Plush and cloth toys: machine wash in the warmest water the tag allows and dry completely, or rotate them out.',
        'Log the date on the checklist.'],
      why:'Kids put everything in their mouths, and colds and stomach bugs ride on hands and toys. A wipe that stays wet long enough actually kills germs; a quick swipe mostly moves them.',
      store:'Parents notice a clean play area, and they come back where they trust it.',
      mistakes:['Wiping it dry right away (the sanitizer never gets its time)', 'Putting wet toys back in a closed crate'],
      safety:['Keep wipes and sprays where children can\'t reach them.'],
      unsure:['Measles spreads through the air, so wiping doesn\'t stop it. Vaccination, staying home when sick and fresh air do.'],
      client:'Same steps for a family\'s playroom or a rental with a toy shelf.',
      src:['cdcece', 'cdcfacility', 'cdcproc']},

    {id:'vacuum', ic:'🌀', t:'Vacuum rugs and carpet', min:2,
      gem:'Pick up first, then slow, overlapping passes following the way people walk; the entry and the main path get the most.',
      supplies:['A vacuum with a high-efficiency (HEPA) filter', 'The crevice tool for edges'],
      steps:['Pick up coins, clips and anything that could jam the vacuum.',
        'Start at the far end and follow the path people walk to the other end.',
        'Push and pull slowly. Each pass overlaps the last by a couple of inches.',
        'Do the edges and corners with the crevice tool.',
        'Empty the canister or change the bag when it\'s full. A full one barely picks up.'],
      why:'Slow passes give the vacuum time to pull grit out of the fibers; fast passes just comb the top.',
      store:'Grit ground into carpet wears it out early, and a good filter keeps the dust from blowing back into the air.',
      mistakes:['Racing over the carpet', 'Vacuuming up something wet'],
      client:'Ask about delicate rugs (fringe, wool) before using the beater bar.',
      src:['stolaf', 'epaiaq']},

    {id:'mats', ic:'🚪', t:'Keep the entry mats working', min:2,
      gem:'The mat catches the dirt before it reaches the floor, but only if it\'s cleaned, flat and dry.',
      supplies:['The vacuum', 'A broom', 'A wet floor sign for winter days'],
      steps:['Vacuum the mat. If it\'s heavy with dirt, take it outside and shake it.',
        'Lift it and sweep (or mop) under it. Dirt and water hide there.',
        'Let it dry flat. A wet mat is a slip risk and starts to smell.',
        'Check the corners and edges. A curled corner is a trip waiting to happen: flip, tape or replace it.',
        'In winter, add a second mat if you have one, and check them every few hours on a slushy day.'],
      why:'Most dirt walks in on shoes. Cleaning one mat takes two minutes; cleaning what gets past it takes the whole floor.',
      store:'Mats at every entrance keep dirt and dust out; a flat, dry mat also keeps people from tripping or slipping.',
      mistakes:['Mopping around the mat and never under it', 'Leaving a soaked mat down'],
      client:'At a rental turnover, shake the door mats and photograph any that need replacing.',
      src:['epaiaq', 'oshawws']},

    {id:'winter', ic:'❄️', t:'Snow, salt and slush', min:3, part:'open', check:'Clear and salt the walk (if it snowed)',
      gem:'Outside: clear and salt the walk as soon as the snow stops. Inside: mats, a sign, and a dry mop by the door, then a neutral cleaner for the white salt haze.',
      supplies:['A shovel and ice melt by the door', 'Extra mats', 'A wet floor sign', 'A dry mop or squeegee', 'Ice-melt remover or a neutral (pH 7) floor cleaner'],
      steps:['After snow: shovel the walk and the entrance, then spread ice melt. Do it before people arrive if you can.',
        'Take short steps and walk slowly on anything slick. Wear boots with good treads.',
        'Put down the winter mats and the wet floor sign.',
        'Every hour or two on a slushy day, dry mop the slush inside the door.',
        'At closing, clean the white haze: ice-melt remover or neutral cleaner, then rinse the mop. Ordinary mopping just smears salt around.'],
      why:'Salt left on the floor dulls and eats the finish, and a wet entry is the most likely place in the building for someone to fall, including you.',
      store:'The law asks a workplace to keep walking surfaces free of snow and ice. Many towns also give you a set number of hours after a snowfall to clear the public sidewalk.',
      mistakes:['Using rock salt indoors as a "quick fix"', 'Leaving slush to dry into salt crust'],
      safety:['Ice melt can irritate skin and paws: keep the bag closed and away from kids and pets.'],
      unsure:['Sidewalk clearing deadlines are set by each town. Check your city\'s rule and put it in the store facts.'],
      client:'Rentals: the walk to the door is usually the host\'s job, not the guest\'s. Check before the guest arrives.',
      src:['oshawinter', 'oshawws', 'cmmice']},

    {id:'books', ic:'📚', t:'Dust books and shelves without damaging them', min:3, only:'books',
      gem:'Hold the book closed, clean the top edge first, and brush away from the spine. A soft brush, a HEPA vacuum or a magnetic cloth; never a feather duster or a spray.',
      supplies:['A soft brush, or a HEPA vacuum with a soft brush attachment', 'Magnetic (electrostatic) dust cloths for shelves', 'A cart to set books on'],
      steps:['Take a few books off at a time and set them on the cart, in order.',
        'Hold each book firmly closed, so no dust slips between the pages.',
        'Clean the top edge first; it\'s usually the dirtiest.',
        'Brush or vacuum outward, away from the spine, in one direction. Never back and forth.',
        'Wipe the empty shelf with a magnetic cloth. If you wash it, let it dry completely before the books go back.',
        'Put the books back in order, spines even with the shelf edge.'],
      why:'Brushing toward the spine pushes grit into the binding, and back-and-forth rubbing grinds it into the cover. Away from the spine, one way, lifts it off.',
      store:'Dusty books look old even when they\'re new. Water or spray on a shelf can stain the books or grow mold behind them.',
      mistakes:['A feather duster (even a "magnetic" one)', 'Cleaning spray on the books or on a shelf with books still on it', 'Putting books back on a damp shelf'],
      client:'The same method works on a family\'s bookshelves or a rental\'s book nook.',
      src:['nedcc', 'epaiaq']},

    {id:'chemicals', ic:'🧪', t:'Cleaning products: use them safely', min:2, who:'staff',
      gem:'One product at a time, read the label, open a window, gloves if the label says, and clean before you disinfect.',
      supplies:['Gloves', 'The products in their original labeled bottles'],
      steps:['Read the label before you use a product for the first time: what it\'s for, gloves or goggles, and how long it stays wet.',
        'Never mix two products, and never mix bleach with anything but water.',
        'Open a door or window, or run the fan.',
        'Clean off dirt first with soap or a regular cleaner. Disinfectant doesn\'t work through grime.',
        'Keep every product in its original labeled bottle, out of children\'s reach.',
        'Something splashed in your eyes or you feel sick from fumes: get fresh air, rinse with water, and call Poison Control (1-800-222-1222).'],
      why:'Mixed cleaners can make a gas that hurts your lungs in seconds. One product, read once, is all it takes to never find out.',
      store:'A clearly labeled shelf of a few products is safer and cheaper than a cupboard of half-used bottles.',
      mistakes:['Pouring a product into an unlabeled spray bottle', 'Adding more product thinking it cleans better'],
      client:'At a client\'s home, use their products only after reading the label, or bring your own labeled kit.',
      src:['cdcbleach', 'cdcfacility']},

    {id:'leaks', ic:'🔧', t:'Plumbing quick fixes and shutoffs', min:3, who:'staff',
      gem:'Know where the water shutoffs are before you need them; a running toilet or a drip gets the dye test and a note, and water that won\'t stop gets the main shut off.',
      supplies:['Food coloring', 'A flange plunger (for toilets)', 'A flashlight'],
      steps:['Learn where the shutoffs are: the small valve under each sink and behind each toilet, and the water main. Turn right (clockwise) to close.',
        'Toilet keeps running? Put a few drops of food coloring in the tank. Color in the bowl after 10 minutes means the flapper leaks. Flush, then report it.',
        'Faucet drips? Close the valve under the sink if it\'s bad, and report it. One drip a second is more than 3,000 gallons a year.',
        'Toilet clogged? Use a flange plunger: a good seal, then steady pushes. No chemical drain cleaner on top of a clog.',
        'Water spraying or the floor flooding: close the nearest valve, or the main, then call the owner and a plumber.',
        'Smell gas or hear hissing? Leave, then call the gas company from outside. Don\'t switch anything on or off.'],
      why:'Thirty seconds at the right valve turns a flood into a mop job. Knowing where it is matters more than knowing how to fix anything.',
      store:'Leaks raise the water bill every day they run, and a slow drip under a sink can rot a floor out of sight.',
      mistakes:['Mixing drain cleaners or adding one after another', 'Ignoring a "little" running toilet'],
      safety:['Only the gas company turns gas back on after it has been shut off.'],
      client:'At a rental, keep the shutoff locations and the plumber\'s number in the turnover notes.',
      src:['epaleak', 'wadoh', 'cdcbleach']},
    {id:'sickclean', ic:'🤢', t:'Sick-guest cleanup: vomit or diarrhea', min:5, who:'staff', only:'rooms',
      gem:'Keep people out, soak it up, wash with soap, then bleach-disinfect the spot and about 25 feet around it, and keep it wet for the label time.',
      supplies:['Disposable gloves, an apron and a mask', 'Paper towels, kitty litter or baking soda', 'A paper plate or cardboard to scrape with', 'Plain (unscented) bleach or a disinfectant labeled for norovirus', 'Trash bags'],
      steps:['Keep everyone out of the area. Put on gloves, an apron and a mask.',
        'Cover it with paper towels or kitty litter. Scrape it up with a paper plate or cardboard. Bag it.',
        'New gloves. Wash the area with soap and water and throw those cloths away.',
        'Mix plain bleach: 1/3 cup of regular (5.25%) bleach, or 1/4 cup of 6% bleach, in a gallon of water. Never mix it with anything else.',
        'Wet the spot and everything within about 25 feet of it. Keep it wet for the time on the label, then wipe or air dry.',
        'Carpet or a couch: don\'t vacuum. Soak it up, then steam clean.',
        'Sheets and towels: bag them apart from other laundry; prewash, then the hottest wash and dry.',
        'Tie up the bag, take it to the outside bin, wash your hands for 20 seconds. Tell the owner; the unit may need to stay closed a few hours.'],
      why:'The stomach bug (norovirus) spreads from tiny drops for hours and survives ordinary cleaners. These steps are what stops it reaching you and the next guest.',
      store:'Wisconsin\'s lodging rule asks for written steps for exactly this; this guide is those steps. A cleaner who has read it once won\'t panic the day it happens.',
      mistakes:['Vacuuming it up (it sprays the germs into the air)', 'Cleaning only the spot you can see', 'Scented or "splash-less" bleach, which isn\'t made to disinfect'],
      safety:['Never mix bleach with ammonia, vinegar or any other cleaner.', 'Open a window or run the fan.', 'If you get sick in the next two days, don\'t clean or handle food until 3 days after you feel better.'],
      client:'In a client\'s home, use their bleach only if the label has disinfecting directions; otherwise use yours.',
      src:['umnsick', 'cdcbleach']}
  ];

  // Recurring upkeep. every = days. season = months (1-12) it is due in. busy = a busier season with its own days.
  // who: the lowest role that usually does it ('pro' = book a professional). area groups the schedule.
  const AREAS = {clean:['🧽','Deeper cleaning'], safety:['🧯','Safety checks'], air:['🌬️','Heat and air'], water:['🚰','Water and plumbing'], lights:['💡','Lights'], outside:['🏠','Outside and roof']};
  const TASKS = [
    {id:'kidswipe', not:['cafe', 'services'], area:'clean', t:'Wipe down the kids\' area', every:7, busy:{months:[11,12,1,2,3], every:3}, who:'staff', guide:'kidswipe', src:['cdcece'],
      why:'Weekly; twice a week in cold and flu season.'},
    {id:'mats', area:'clean', t:'Clean under the entry mats', every:7, who:'staff', guide:'mats', src:['epaiaq']},
    {id:'deepdust', area:'clean', t:'Dust the high places: vents, light fixtures, tops of shelves', every:30, who:'staff', guide:'dust', src:['cdcproc']},
    {id:'booksdust', area:'clean', t:'Dust one section of books and shelves', every:7, who:'staff', guide:'books', only:'books', src:['nedcc'],
      why:'One section a week gets around the store without a dusting day.'},
    // Coffee shop and kitchen machines: only what a maker writes in its own manual. Yours may differ: its manual wins.
    {id:'coils', only:['cafe'], area:'clean', t:'Clean the fridge and cooler condenser coils', every:30, who:'lead', src:['truecoil'],
      how:['Take off the front grill to reach the coil. Turn the unit off first if its manual says so.', 'Brush the dust off in the direction of the fins, never across them, or use a shop vacuum.', 'Dust that won\'t come off: call a technician.', 'Then wipe the door gaskets with warm soapy water. No sharp tools.']},
    {id:'icefilter', only:['cafe'], area:'clean', t:'Check the ice machine\'s air filter', every:14, who:'staff', src:['hoshi'],
      how:['Take the filter out and look at it.', 'Dirty: wash it in warm water with a mild cleaner, rinse, and put it back.']},
    {id:'iceclean', only:['cafe'], area:'clean', t:'Clean and sanitize the ice machine and its bin', every:182, who:'manager', src:['hoshi'],
      why:'Makers ask for once or twice a year at least, more often with hard water.', how:['Follow the cleaning pages of your machine\'s own manual, or book a service company.', 'Throw out the first ice it makes afterward.']},
    {id:'espgasket', only:['cafe'], area:'clean', t:'New group gaskets and screens on the espresso machine', every:120, who:'pro', src:['lamarz'],
      how:['A qualified technician does this every 3 to 4 months.', 'Ask them to look at the water filter on the same visit.']},
    {id:'windows', area:'clean', t:'Wash all the windows inside', every:30, who:'staff', guide:'glass', src:['stolaf']},
    {id:'chemshelf', area:'clean', t:'Look over the cleaning shelf: labels on, lids tight, nothing mixed', every:90, who:'lead', guide:'chemicals', src:['cdcbleach']},

    {id:'smoke', area:'safety', t:'Test the smoke and CO alarms', every:30, who:'lead', src:['usfa'],
      how:['Press and hold the test button on each alarm for a few seconds.', 'Look and listen: the light flashes and it beeps loudly. Can\'t hear it? Watch for the flashing light, or ask someone to listen.',
        'No beep or no light: put in a new battery and test again.', 'Still nothing: tap Left for the owner, and say which alarm in the Note for the next shift. Don\'t take it down.']},
    {id:'smokebatt', area:'safety', t:'New alarm batteries, and check each alarm\'s date', every:365, who:'lead', src:['usfa'],
      how:['Replace the batteries (or the backup battery in wired alarms).', 'Read the date on the back. Ten years old or more: replace the whole alarm.', 'Sealed 10-year alarms: follow the maker\'s directions.']},
    {id:'extmonth', area:'safety', t:'Look over the fire extinguishers', every:30, who:'lead', src:['oshafire'],
      how:['Each one is in its place, nothing in front of it.', 'Pin and seal in place, the gauge needle in the green.', 'No dents, rust or a cracked hose. Write the date on the tag.']},
    {id:'extyear', area:'safety', t:'Yearly extinguisher service', every:365, who:'pro', src:['oshafire'],
      how:['Book a fire extinguisher company. They tag each one.']},
    {id:'exits', area:'safety', t:'Walk the exit routes', every:7, who:'staff', src:['oshaexit'],
      how:['Nothing stored in the way, not even boxes "for a minute".', 'Exit doors open from the inside without a key.', 'Every EXIT sign is lit.']},
    {id:'emlights', area:'safety', t:'Test the exit signs and emergency lights (30 seconds)', every:30, who:'lead', src:['mnemerg'],
      how:['Hold each unit\'s test button for 30 seconds.', 'Every bulb stays on the whole time. Write down any that dim or go out.']},
    {id:'emlights90', area:'safety', t:'Yearly 90-minute emergency light test', every:365, who:'manager', src:['mnemerg'],
      how:['Switch off the circuit (or ask an electrician) and time 90 minutes.', 'Any light that fades early needs a new battery.']},
    {id:'shutoffs', area:'safety', t:'Show everyone the shutoffs: water main, gas valve, electrical panel', every:365, who:'manager', guide:'leaks', src:['wadoh'],
      how:['Label each one.', 'Hang the gas wrench by the gas valve.', 'Walk each new person past them in their first week.']},

    {id:'filter', area:'air', t:'Check the furnace / AC filter', every:30, who:'lead', src:['energystar'],
      how:['Slide the filter out and hold it to the light.', 'Can\'t see light through it: replace it with the same size (printed on the edge).', 'Write the date on the new one.']},
    {id:'heatcheck', area:'air', t:'Heating check-up by a pro', every:365, season:[8,9,10], who:'pro', src:['energystar', 'okstate']},
    {id:'coolcheck', area:'air', t:'Cooling check-up by a pro', every:365, season:[3,4,5], who:'pro', src:['energystar']},

    {id:'undersink', area:'water', t:'Look under the sinks and around the water heater for drips', every:30, who:'staff', guide:'leaks', src:['epaleak']},
    {id:'toiletdye', area:'water', t:'Toilet leak test (food coloring)', every:90, who:'staff', guide:'leaks', src:['epaleak'],
      how:['A few drops of food coloring in the tank.', 'Wait 10 minutes without flushing.', 'Color in the bowl: the flapper leaks. Flush, and report it.']},
    {id:'flapper', area:'water', t:'Replace the toilet flappers', every:1825, who:'manager', src:['epaleak']},

    {id:'bulbs', area:'lights', t:'Walk the lights: replace burned-out or flickering bulbs', every:7, who:'staff', src:['oshaexit'],
      how:['Look up in every room, the restroom, the back room and the exits.', 'Replace with the same kind (LED, same color warmth).', 'Out of bulbs: add them to the "We\'re out of" list.']},

    {id:'gutters', area:'outside', t:'Clean the gutters and downspouts', every:150, season:[4,5,10,11], who:'pro', src:['okstate'],
      how:['Spring and late fall, after the leaves drop.', 'Ladder work: two people, or book someone.', 'Check that each downspout runs away from the building.']},
    {id:'snowkit', area:'outside', t:'Stock the winter kit: shovel, ice melt, extra mats', every:365, season:[10,11], who:'lead', guide:'winter', src:['oshawinter']}
  ];

  // ---------- Turnover: cleaning a rental between guests (Dec 6 2026) ----------
  // Order follows the guides above:
  // air out and look first, start laundry first (longest step), then high to low and clean to dirty, bathroom after the
  // rooms, floors last, then reset, restock and the "anything low?" question that feeds the supply list.
  // Each step: [id, room, what to do, why, guide (a lesson id) or null, sources]. by = who said it (the owner's own reasons).
  // k04 (round 2): the opening and closing steps a new barista can't guess, three to five short lines each. A store's own
  // how-to for the step comes first (shifts.js knowFor). [words in the step, steps, source in SRC or null].
  // Sanitizer strengths are the health department sheet's; the label of the product in the store wins.
  const HOWS = [
    [/\bdial in\b/i, ['Turn the machine on early: it needs to be fully hot first. Your machine\'s guide says how long.', 'Weigh 18 g of ground coffee, tamp it level, and start a timer with the shot.', 'Aim for 36 g of espresso in 26 to 30 seconds. Your store\'s own recipe wins.', 'Too fast? Grind finer. Too slow? Grind coarser. Change one thing, then pull another.', 'Taste it before the first customer. Never done it? Ask someone to stand with you the first time.'], 'dialin'],
    [/\bbackflush/i, ['Gloves and eye protection on: the water is hot and the cleaner is strong.', 'Put the blind filter (no holes) in the handle with up to 1/2 teaspoon (3 g) of espresso machine cleaner. Lock it in.', 'Run the brew 10 seconds, stop 10 seconds. Do that 5 times.', 'Take the handle out, rinse it under the group, and do the same 5 times with no cleaner.', 'Pull one espresso and throw it away. Your machine\'s own guide wins: some machines must not be backflushed.'], 'cafiza'],
    [/\bsanitizer\b/i, ['Mix it as the label says, in the marked bucket. Never mix two cleaners.', 'Dip a test strip made for that sanitizer. Bleach (chlorine): 50 to 100 ppm. Quat: 200 to 400 ppm, or what its label says.', 'Too weak or too strong? Pour it out and mix again.', 'Keep the cloths down in the bucket between wipes.', 'Make a new bucket every 2 to 4 hours, or as soon as it looks cloudy.'], 'sanibucket']];
  const TURN_ROOMS = {arrive:['🚪','Walk in'], kitchen:['🍳','Kitchen'], rooms:['🛏️','Bedrooms and living room'], bath:['🛁','Bathroom'], floors:['🧹','Floors last'], reset:['✨','Reset and check']};
  const TURNOVER = [
    ['air', 'arrive', 'Open a window or run the fan.', 'Fresh air clears the last guest\'s smells better than any spray, and you\'ll be using cleaners.', null, ['airbnb', 'cdcbleach']],
    ['look', 'arrive', 'Walk through every room before touching anything. Photo anything broken, stained or left behind.', 'Photos taken before you clean are the proof if something needs to be fixed, charged to the guest, or returned to them.', null, ['airbnb']],
    ['strip', 'arrive', 'Strip the beds and gather every towel. Start the first load of laundry now.', 'Laundry is the longest part of a turnover. Started first, it\'s done by the time the rooms are.', null, ['airbnb']],
    ['trash', 'arrive', 'Empty every trash can and recycling bin. New bags in.', 'Trash is the first smell a new guest notices.', null, []],
    ['dishes', 'kitchen', 'Load and run the dishwasher. Check cupboards for dirty dishes put away.', 'Guests put dishes away dirty more often than you\'d think. The next guest finds them.', null, []],
    ['fridge', 'kitchen', 'Empty the fridge and freezer of guest food and wipe the shelves.', 'Leftovers turn into a smell by the next stay.', null, []],
    ['appliances', 'kitchen', 'Wipe the microwave inside, the stovetop and the coffee maker. Empty the coffee grounds.', 'The microwave and coffee maker are the first things a guest uses in the morning.', null, []],
    ['counters', 'kitchen', 'Clean the counters, sink, faucet and cabinet handles, then disinfect them. Leave it wet for the label\'s time.', 'Clean first so the disinfectant can work; it only kills germs if it stays wet long enough.', 'chemicals', ['cdcfacility']],
    ['dust', 'rooms', 'Dust from the top down: shelves, lamps, headboards, then tables (furniture polish on wood).', 'Dust falls, so top first means you only clean each surface once.', 'dust', ['cdcproc']],
    ['under', 'rooms', 'Check under the beds, in drawers and closets, and behind the couch cushions.', 'That\'s where guests leave chargers, socks and earrings, and where the next guest looks first.', null, ['airbnb']],
    ['beds', 'rooms', 'Check the mattress protector and pillows for stains. Make each bed with fresh sheets.', 'A clean-looking bed with a stained protector underneath is the review nobody wants.', null, []],
    ['touch', 'rooms', 'Wipe the light switches, door handles, remotes, lamp switches and thermostat.', 'Every guest touches these; few people think to clean them.', null, ['cdcfacility']],
    ['glass', 'rooms', 'Mirrors and glass: a light mist, wiped dry.', 'Smudges show up in every photo a guest takes.', 'glass', ['stolaf']],
    ['bathroom', 'bath', 'Clean the bathroom in order: mirror, sink and faucet, tub or shower, toilet last.', 'Clean to dirty: the toilet cloth never touches the sink.', 'restroom', ['cdcproc']],
    ['bathstock', 'bath', 'Fresh towels, two spare rolls of toilet paper, hand soap, shampoo and body wash.', 'Running out of toilet paper is the most common small complaint, and the easiest to prevent.', null, []],
    ['sweep', 'floors', 'Sweep or vacuum every floor, from the far corner toward the door.', 'Floors last, because everything above them drops dust and crumbs while you clean.', 'sweep', ['stolaf']],
    ['mop', 'floors', 'Mop the hard floors every turnover, the bathroom floor always, backing out the door.', 'Different people, different feet: the next guest walks barefoot on whatever the last one tracked in.', 'mop', ['cdcproc']],
    ['restock', 'reset', 'Restock the kitchen and bathroom supplies, and put a clean set of sheets and towels back in the closet.', 'The next cleaner, or you on a same-day turnover, will need the spare set.', null, ['airbnb']],
    ['setup', 'reset', 'Set the thermostat, close the windows, lights off, lock up.', 'A cold or stuffy room is the first impression; the lock is the last.', null, []],
    ['final', 'reset', 'Last look from the door: does it look like the listing photos? Take a photo of each room.', 'After-photos show the unit was ready, if a guest ever says it wasn\'t.', null, ['airbnb']],
    ['low', 'reset', 'Anything low, broken or left behind? Tell the app before you leave.', 'So the owner buys it before the next turnover, and nobody has to ask.', null, []]
  ].map(([id, room, t, why, guide, src]) => ({id, room, t, why, guide, src}));
  // Someone lives here (a house cleaning client, not a rental between guests; k05-k08, Jan 1 2027): their food, drawers,
  // beds and supplies are theirs. {step id: its own words [what, why]}; a step not named here is left out.
  const HOME = {air:null,
    look:['Walk through every room before you touch anything. Photo anything already broken or stained.', 'A photo taken first shows it was like that when you came in.'],
    trash:['Empty the trash cans the client asked you to. New bags in.', 'Papers near a desk may not be trash. Not sure? Leave it and ask.'],
    dishes:['Dishes in the sink: wash them or load the dishwasher, if the client asked for that.', 'Leave the cupboards closed. A dish put away in the wrong spot is a phone call later.'],
    appliances:['Wipe the microwave inside, the stovetop and the outside of the fridge and other appliances. Inside the oven only if it is on their extras list.', 'Their food stays where it is. The inside of the fridge or oven is an extra only the client can ask for.'],
    counters:null, dust:null,
    beds:['Make the beds. Change the sheets only if the client left clean ones out.', 'Going through closets to look for sheets is not part of the job.'],
    touch:['Wipe the light switches, door handles and remotes. Leave the thermostat as it is set.', 'These are the most-touched spots in a home.'],
    glass:null, bathroom:null, sweep:null, mop:null,
    setup:['Windows, lights, thermostat and alarm: back the way you found them. Lock up.', 'The client comes home to a house that is clean and otherwise unchanged.'],
    final:['Last look from each doorway. Take done photos if the client is OK with photos of their home.', 'Done photos answer "was this room cleaned?" without an argument.'],
    low:['Anything broken, or supplies of yours running low? Tell the app before you leave.', 'So the owner can call the client first, and buy what you need.']};
  const homeSteps = () => TURNOVER.filter(s => s.id in HOME).map(s => HOME[s.id] ? Object.assign({}, s, {t:HOME[s.id][0], why:HOME[s.id][1], guide:s.guide}) : s.id === 'air' ? Object.assign({}, s, {why:'You will be using cleaners, and fresh air clears their smell.'}) : s.id === 'bathroom' || s.id === 'glass' || s.id === 'mop' ? Object.assign({}, s, {t:s.t.replace(' every turnover', ''), why:{bathroom:s.why, glass:'Smudges are the first thing the light shows.', mop:'Bare feet walk here right after you leave.'}[s.id]}) : s);
  // What a unit needs on hand. kit = the cleaner's kit; guest = what the guest uses up.
  const SUPPLIES = {
    kit:['All-purpose cleaner', 'Disinfectant spray or wipes', 'Glass cleaner', 'Furniture polish (Pledge)', 'Toilet bowl cleaner', 'Scrub brush and toilet brush',
      'Microfiber cloths', 'Mop and bucket', 'Broom and dustpan', 'Vacuum bags or filters', 'Gloves', 'Trash bags', 'Laundry detergent'],
    guest:['Toilet paper', 'Paper towels', 'Hand soap', 'Dish soap', 'Dishwasher pods', 'Shampoo, conditioner, body wash', 'Coffee and filters', 'Sponges', 'Spare sheets and towels']};
  // A rental cleaning kit and what each unit keeps on hand (par). [group, item, how many, rough price, why]. Prices are rough
  // (Dec 2026, big-box or Amazon), for planning only. Linens: 2 to 3 sets per bed (Nest Bedding): one on the bed, one in
  // the wash, one spare for a same-day turnover or a guest who needs to change them.
  const KIT = [
    ['carry', 'Cleaning caddy with a handle', '1 per cleaner', '$8-25', 'Everything in one trip from the supply area to the unit.'],
    ['carry', 'Laundry bag or basket for dirty linens', '1 per unit', '$10-20', 'Dirty linens never sit on a clean floor or bed.'],
    ['tools', 'Microfiber cloths, two colors', '24-pack', '$12-20', 'One color for kitchen and rooms, the other only for the bathroom.'],
    ['tools', 'Mop and bucket with wringer (or a flat mop with washable pads)', '1 + 4 pads', '$25-45', 'Floors every turnover, bathroom floors always.'],
    ['tools', 'Broom and dustpan', '1', '$15-25', 'Sweep before you mop.'],
    ['tools', 'Toilet brush, kept in each unit', '1 per unit', '$5-10', 'One per bathroom, so it never travels.'],
    ['tools', 'Scrub brush and non-scratch sponges', '1 + 6-pack', '$8-12', 'Tub, shower and sink.'],
    ['tools', 'Gloves', '1 box', '$8-15', 'Bathrooms and anything a guest left.'],
    ['tools', 'Step stool', '1', '$20-35', 'Dust the tops of things; check smoke alarms.'],
    ['chem', 'All-purpose cleaner', '1 per caddy + 1 spare', '$4-8', 'Counters, handles, switches.'],
    ['chem', 'Disinfectant spray or wipes (read the contact time)', '1 + 1 spare', '$5-10', 'Kitchen and bathroom after cleaning.'],
    ['chem', 'Glass cleaner', '1', '$4-6', 'Mirrors and glass.'],
    ['chem', 'Furniture polish (Pledge)', '1', '$5-8', 'Wood furniture and headboards.'],
    ['chem', 'Toilet bowl cleaner', '1 per unit', '$3-5', 'Kept with the toilet brush.'],
    ['chem', 'Laundry detergent', '1 big jug', '$12-20', 'Sheets and towels every turnover.'],
    ['linen', 'Sheet sets, matching', '2-3 per bed', '$25-50 a set', 'One on, one in the wash, one spare.'],
    ['linen', 'Bath towels, hand towels, washcloths', '3 sets per guest the unit sleeps', '$8-15 a set', 'Enough for the bed count, the wash and a spare.'],
    ['linen', 'Mattress and pillow protectors', '1 on + 1 spare per bed', '$15-30', 'A stain stays on the protector, not the mattress.'],
    ['guest', 'Toilet paper', '2 spare rolls in the unit + case in storage', '$20-30 a case', 'The most common small complaint.'],
    ['guest', 'Paper towels, trash bags, dish soap, sponges, dishwasher pods', 'one in use + one spare each', '$30-45 to start', 'Running out mid-stay means a message to you.'],
    ['guest', 'Hand soap, shampoo, conditioner, body wash', 'one full each', '$15-30', 'Refill from big bottles to save money.'],
    ['guest', 'Coffee, filters, sugar, creamer', 'two mornings\' worth', '$10-20', 'The first thing a guest looks for.']];
  const KIT_GROUPS = {carry:'To carry it', tools:'Tools', chem:'Cleaners', linen:'Linens (per unit)', guest:'Guest restock (per unit)'};
  // Questions the person who cleans can answer by typing or talking (Teach your store, starters for service businesses).
  const TURN_ASK = [
    ['turnover', 'Walk me through a turnover, from opening the door to locking up. What do you do first?'],
    ['turnlinens', 'Where do the clean and dirty sheets and towels go? How many sets does each unit have, and what washer settings do you use?'],
    ['turnstock', 'What should each unit always have, and how many (toilet paper, coffee, soap)?'],
    ['turnleft', 'What do you do with things guests leave behind, and with food in the fridge?'],
    ['turndamage', 'What counts as damage, and who do you tell? What did the last broken thing look like?'],
    ['turnquirks', 'What\'s different about each unit (a sticky lock, a fussy thermostat, a drain that clogs)?'],
    ['turntime', 'How long does a turnover take, and what slows you down?'],
    ['turndeep', 'What gets a deep clean, and how often (oven, under furniture, windows, mattress)?']];

  // ---------- pure helpers (tested in tests/upkeep-test.js) ----------
  const DAY = 864e5;
  const dt = s => new Date(s + 'T12:00:00');
  const iso = d => d.toISOString().slice(0, 10);
  const monthOf = s => dt(s).getMonth() + 1;
  // the days between, in the season that applies today
  function everyOf(task, today, own){ if (own && own > 0) return own;
    const m = monthOf(today); return task.busy && task.busy.months.includes(m) ? task.busy.every : task.every; }
  // {state:'due'|'soon'|'ok'|'new'|'off', next:'YYYY-MM-DD'|null, late:days}. last = 'YYYY-MM-DD' or null.
  // Never logged: a safety check is due right away; anything else is 'new' (log it the next time it's done), so a new
  // store doesn't open to twenty things due at once.
  function status(task, last, today, own){
    const inSeason = !task.season || task.season.includes(monthOf(today));
    if (!last) return !inSeason ? {state:'off', next:null, late:0} : task.area === 'safety' ? {state:'due', next:today, late:0} : {state:'new', next:null, late:0};
    const n = everyOf(task, today, own), next = iso(new Date(dt(last).getTime() + n * DAY));
    const late = Math.round((dt(today) - dt(next)) / DAY);
    if (!inSeason) return {state:'off', next, late:0};
    if (late >= 0) return {state:'due', next, late};
    return {state:late >= -Math.min(7, Math.ceil(n / 4)) ? 'soon' : 'ok', next, late};
  }
  const EVERY = [[1,'every day'],[3,'every few days'],[7,'every week'],[14,'every 2 weeks'],[30,'every month'],[90,'every 3 months'],[150,'twice a year'],[182,'twice a year'],[365,'every year'],[1825,'every 5 years']];
  function everyLabel(n){ const x = EVERY.find(([d]) => d === n); return x ? x[1] : 'every ' + n + ' days'; }
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function seasonLabel(ms){ return ms ? ms.map(m => MONTHS[m - 1]).join(', ') : ''; }
  // only:'books' items show where the business sells books; only:'rooms' where it has guest rooms or client homes
  // (Your units or Turnover on; anchor 4, a10: a bookstore saw the sick-guest guide with sheets and "the unit").
  // Everything else everywhere.
  // only or not as a list names kinds of business: the screen checks those with A.suits (shell.js)
  const fits = (x, kind) => !x.only || Array.isArray(x.only) || x.only === kind;

  return {CHECKED, SRC, GUIDES, TASKS, AREAS, TURN_ROOMS, TURNOVER, homeSteps, HOWS, SUPPLIES, TURN_ASK, KIT, KIT_GROUPS, status, everyOf, everyLabel, seasonLabel, fits};
})();

// ---------- the guides as lessons (chapter "Cleaning and upkeep") ----------
// Same lesson shape as shift-data.js, so they show in the lessons library, as "Learn this" on the upkeep screen and in
// Simple steps (learnkit.js). Built from the shared data above; no text is repeated here.
(function(){
  const U = window.SSUpkeepData, B = window.SSBasicsData; if (!U || !B) return;
  B.chapters.push(['upkeep', 'Cleaning and upkeep', 'How to clean each thing properly, and what the building needs and when: the same methods professional custodians use.']);
  const STR = {official:'official guidance', industry:'cleaning manual'};
  const learn = window.SSUpkeepLearn = window.SSUpkeepLearn || {};
  U.GUIDES.forEach(g => {
    const ev = g.src.map(k => U.SRC[k]).filter(Boolean).map(([claim, who, url, st]) => [claim, who, url, st === 'official' ? 'official' : 'industry']);
    const deep = [];
    if (g.supplies) deep.push({t:'What you need', list:g.supplies});
    if (g.mistakes) deep.push({t:'Common mistakes', list:g.mistakes});
    if (g.safety) deep.push({t:'Safety', list:g.safety});
    if (g.client) deep.push({t:'In a client\'s home or a rental', p:[g.client]});
    deep.push({t:'Where this comes from', list:ev.map(([f, who, , st]) => f + ' (' + who + '; ' + STR[st] + ')')});
    B.lessons[g.id] = {id:g.id, not:g.not, ch:'upkeep', ic:g.ic, t:g.t, min:g.min, who:g.who || 'staff', gem:g.gem, tip:g.gem,
      now:g.why, short:[g.gem, g.store].filter(Boolean), steps:g.steps.slice(), numbers:[],
      roles:{staff:'You do it. The steps are the whole job.', lead:'Show a new person once, then watch them do it once.',
        manager:'Put the daily ones on the checklist and the rest on the upkeep schedule.', owner:'The method is the standard; how often is your call.'},
      deep, ev, pic:g.pic || null, unsure:g.unsure || [], comic:false, // no sitcom episode: these teach a physical method, and a
      // still only earns its place where it shows the method (PURPOSE RULE); the sweep and mop paths are diagrams instead
      links:[['Cleaning and upkeep', '#/upkeep']], sources:[...new Set(ev.map(e => e[2]))], checked:U.CHECKED};
    learn['lesson:' + g.id] = {exec:[g.gem].concat(g.mistakes ? ['Avoid: ' + g.mistakes[0].toLowerCase() + '.'] : []),
      simple:g.steps.map(t => ({t}))};
  });
  B.learnAt = B.learnAt || {};
  B.learnAt.upkeep = ['sweep', 'mop', 'restroom'];
})();
