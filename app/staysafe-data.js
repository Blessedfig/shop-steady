// "Staying safe and well thought of": lessons for working alone in a big old building, taking people into the
// basement and back rooms, protecting yourself (a neutral overview of the options and Wisconsin law), age-limited
// products, asking someone to leave, and how the town sees you and can push back.
// Christian, Dec 7 2026: "Do we have a self-security kind of part of this? We should have that." He works close to
// 70 hours a week, mostly alone, and leads customers (kids and women too) down to a basement full of valuable stock;
// he sells adult toys and has had to turn kids away and put out unruly adults; his own edgy posting drew eyes and
// enemies before the town came around. The basement and side rooms are needed parts of the store, so the lessons
// teach how to use them safely, never "don't".
// RULES: calm and practical, never alarmist. The app explains options and the law; it never tells anyone to carry a
// weapon or not to, and never teaches how to use force. The robbery rule stays "hand it over" (training.js).
// Same lesson fields as shift-data.js (tip, 30-second version + tick steps, folded go-deeper, ev = research checked on
// the linked page, each graded in evidence-data.js topic 'safety'). Law: Wisconsin + federal, checked Dec 7 2026,
// re-check each January with the other legal facts.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = "2026-12-07";
  B.chapters.push(["safe", "Staying safe and well thought of", "Working alone, the basement walk, protecting yourself, age-limited products, asking someone to leave, and how the town sees you."]);

  const U = {
    osha24: "https://www.dol.gov/index.php/newsroom/releases/osha/osha20240814",
    niosh: "https://cdc.gov/niosh/bulletin/2024/lone-workers.html",
    faulkner: "https://stacks.cdc.gov/view/cdc/198839",
    wellford: "https://nij.ojp.gov/library/publications/multistate-study-convenience-store-robberies-summary-findings",
    scouts: "https://www.scouting.org/health-and-safety/safety-moments/scoutings-barriers-to-abuse/",
    s94123: "https://docs.legis.wisconsin.gov/statutes/statutes/941/iii/23",
    s93948: "https://docs.legis.wisconsin.gov/document/statutes/939.48(1m)",
    s94313: "https://docs.legis.wisconsin.gov/statutes/statutes/943/ii/13/4m",
    s17560: "https://docs.legis.wisconsin.gov/statutes/statutes/175/60/15?down=1",
    s94126: "https://docs.legis.wisconsin.gov/statutes/statutes/941/III/26",
    s941295: "https://law.justia.com/codes/wisconsin/2013/chapter-941/section-941.295/",
    usc922: "https://www.law.cornell.edu/uscode/text/18/922",
    rand: "https://www.rand.org/research/gun-policy/analysis/defensive-gun-use.html",
    angle: "https://www.ucsf.edu/news/2014/01/111286/access-guns-increases-risk-suicide-homicide",
    s94811: "https://docs.legis.wisconsin.gov/statutes/statutes/948/11/2",
    dwd: "https://www.dwd.wisconsin.gov/er/civilrights/discrimination/publicaccommodation.htm",
    s101123: "https://docs.legis.wisconsin.gov/document/statutes/101.123(3)",
    mpp: "https://www.mpp.org/states/wisconsin",
    renton: "https://firstamendment.mtsu.edu/article/city-of-renton-v-playtime-theatres-inc/",
    claiborne: "https://firstamendment.mtsu.edu/article/naacp-v-claiborne-hardware-co/",
    chen: "https://knowledge.wharton.upenn.edu/article/finding-companys-controversy-sweet-spot/",
    hydock: "https://www.nim.org/en/publications/detail/should-your-brand-pick-a-side-how-market-share-determines-the-impact-of-divisive-corporate-political-stances",
    slapp: "https://www.freepress.net/news/anti-slapp-legislation-opposed-legislator-who-targeted-local-paper-fails"
  };

  const L = {
  alone: {ch:"safe", ic:"🔦", t:"Working alone, safely", min:3, who:"staff",
    now:"Most small stores are run by one person for long stretches. The biggest danger of working alone is that help comes late, so a few habits that cost a minute matter most.",
    tip:"Alone in the store today? Tell someone when you open and when you close. It takes ten seconds and it means somebody notices if you don't.",
    short:["Working alone is normal in a small store, and almost every day is a quiet one. The risk is the rare bad moment when nobody else is there: a fall on the basement stairs, a sudden illness, or a customer who means harm. In all three, what hurts most is that nobody knows to come.",
      "So the habits are simple: someone knows when you open and close, you can see who comes in, help is one button away, and you never have so much cash in the drawer that it's worth a fight."],
    steps:["Text your person when you open and when you lock up. Set who that is on Going downstairs.",
      "Greet everyone who walks in, and look up when the door opens.",
      "Keep the drawer low: drop big bills in the safe, and keep the sign that says there's little cash.",
      {t:"Know where the panic button, the first aid kit and both exits are. They're on the store safety plan.", href:"#/safetyplan"},
      "If something feels off, trust it: stay near the counter and the front door, call or text someone, and say out loud that a coworker is on the way if you like."],
    roles:{staff:"Text when you open and close, greet everyone, keep the drawer low.",
      lead:"Make sure whoever closes alone knows the plan and has someone to text.",
      manager:"Put the panic button, cameras and check-in person on the store safety plan, and walk new people through it.",
      owner:"You're probably the one alone most often. The same habits apply to you, maybe most of all."},
    deep:[
      {t:"Why a check-in matters more than a gadget", p:["NIOSH says the most serious risk for people who work alone is that emergency help is delayed. Check-ins, buddy systems and lone-worker devices are what it suggests, though there is little research on which works best. A text to someone at open and close is free and works today."]},
      {t:"Robbery: the rule doesn't change", p:["If someone demands money, hand it over and stay safe. In 460 store robberies, clerks who resisted were hurt more often, and so were clerks in stores with no low-cash policy or drop safe. Call 911 when it's safe."]},
      {t:"Free help", p:["Many police departments will walk through a store and suggest lighting, camera and layout fixes at no charge. Call the non-emergency line and ask for a business security check."]}],
    ev:[["Robbery-related homicide and assault is the leading cause of death for retail workers; OSHA's list for late-night stores is cameras, lighting, a drop safe, low-cash signs and a written plan.", "OSHA news release, Aug 14 2024", U.osha24, "some"],
      ["For people who work alone, the most serious risk is delayed emergency help; buddy systems, check-ins and devices are suggested, with little research on how well they work.", "NIOSH Science Blog / bulletin on lone workers, 2024 (updated 2026)", U.niosh, "thin"],
      ["In 460 convenience-store robberies, resisting, having no cash policy or drop safe, and limited escape routes all went with more injuries.", "Faulkner, Hendricks & Landsittel, 2001", U.faulkner, "some"]],
    links:[["Going downstairs check-in","#/downstairs"],["Store safety plan","#/safetyplan"]],
    unsure:["Most robbery research is from convenience stores open late. A bookstore open in the daytime sees far fewer robberies; the habits are the same and cheap."]},

  downstairs: {ch:"safe", ic:"🪜", t:"Taking someone to the basement or a back room", min:3, who:"staff",
    now:"Basements and side rooms are where the deals and the special stock are, and also where nobody can see you. A little care keeps them a good part of the store.",
    tip:"Before you take someone downstairs, tap Going downstairs. If you're not back up when the timer ends, your phone asks if you're OK and can text your person.",
    short:["Old downtown buildings have basements, side rooms and back halls that feel like another world. Customers love being taken back there, and it builds trust. It also puts you alone with a stranger, out of sight, with valuable stock.",
      "So you set your own line. How comfortable are you being alone with this person for ten minutes, out of sight? Your size, your experience and the person in front of you all change the answer, and a different answer for a different person is fine."],
    steps:[{t:"Tap Going downstairs before you go. It starts a timer.", href:"#/downstairs"},
      "Keep the stranger in front of you, not behind you, and stay nearer the stairs than they are.",
      "Phone in your pocket, lights on, the path back up clear.",
      "Not comfortable? Bring the book up instead: \"Let me grab it for you, it's a maze down there.\"",
      "Tap I'm back up when you're back."],
    roles:{staff:"Use the timer every time, and bring the book up when in doubt. Nobody will ever mind.",
      lead:"Make sure the counter isn't left empty while someone is downstairs, if there are two of you.",
      manager:"A camera on the basement stairs and back rooms, with a screen at the counter, covers the spot the counter can't see.",
      owner:"Decide whether staff may take customers down at all when they're alone, and put it on the safety plan."},
    deep:[
      {t:"Two people, two right answers", p:["A big, experienced owner may be comfortable taking almost anyone down. A small young clerk alone on a Tuesday night may bring every book up. Both are right. The plan is yours, not a rule that ignores who you are."]},
      {t:"What the counter can't see", p:["Theft studies find that visible watching (a camera with a public screen, staff who say hello) cuts theft, and that thieves go where nobody looks. A back room nobody watches is that place, for theft and for worse."]}],
    ev:[["In 460 convenience-store robberies, limited escape routes went with more injuries.", "Faulkner, Hendricks & Landsittel, 2001", U.faulkner, "some"],
      ["Interviews with 148 robbers and 80 clerks: the clerk's behavior mattered more than how many clerks were on duty.", "Wellford et al., NIJ, 1997", U.wellford, "some"],
      ["For people who work alone, the most serious risk is delayed emergency help.", "NIOSH on lone workers, 2024 (updated 2026)", U.niosh, "thin"]],
    links:[["Going downstairs check-in","#/downstairs"],["Store safety plan","#/safetyplan"]],
    unsure:["No study looks at basements in bookstores. This is the robbery and lone-worker research applied to a room nobody can see."]},

  kidsback: {ch:"safe", ic:"🚪", t:"Kids and closed rooms: the open-door rule", min:2, who:"staff",
    now:"Never be alone with a child in a closed room or the basement. It protects the child, and it protects you from a claim you could never disprove.",
    tip:"A kid wants a book from the basement? Bring the parent along, or bring the book up.",
    short:["Kids love the hidden corners of an old store. Youth groups learned the hard way that an adult alone with a child, out of sight, is where harm happens, and where false accusations can't be answered. Their rule is simple: no adult alone with a child.",
      "In a store that means: a child goes to the basement or a closed room only with their parent, or you bring the book up. The door to any room a child is in stays open."],
    steps:["A child asks to see the basement or a back room: \"Let's get your mom or dad, then we'll all go.\"",
      "No grown-up with them? Bring the book up to the counter.",
      "Keep the door open in any room where a child is.",
      "If a child is in the store alone for a long time, check in kindly and let a manager know."],
    roles:{staff:"Never alone with a child out of sight. Bring the parent, or bring the book up.",
      lead:"Remind new people of this on their first day.",
      manager:"Put it in the handbook and the safety plan.",
      owner:"This rule protects your name as much as anyone. One accusation can close a small store, true or not."},
    deep:[{t:"Where the rule comes from", p:["Scouting America's youth protection rules ban one-on-one contact between adults and youth, in person, online, by phone or by text, and require two adults for every activity. A store isn't a scout troop, but the reason is the same."]}],
    ev:[["Scouting America bans one-on-one contact between adults and youth, in person or online, and requires two adults for every activity.", "Scouting America, Barriers to Abuse", U.scouts, "some"]],
    links:[["Store safety plan","#/safetyplan"]],
    unsure:["This is a youth organization's rule, not a study of stores. It's here because it's simple and protects everyone."]},

  protect: {ch:"safe", ic:"🛡️", t:"Protecting yourself: options and Wisconsin law", min:6, who:"owner",
    now:"Many owners think about carrying something for protection. This lays out the options and the rules side by side, so the choice is yours and informed. The app doesn't recommend one.",
    tip:"Thinking about how to protect yourself at the store? Here are the options and the Wisconsin rules, side by side. The choice is yours.",
    short:["Start with what helps everyone: who can see you, who knows where you are, a panic button, a low drawer. Those cut the risk for you and your staff whatever else you choose.",
      "After that, some owners keep pepper spray; some carry a gun. In Wisconsin you may carry a concealed weapon in your own place of business without a license, and you decide whether customers and staff may carry there. That no-license rule is about the owner; don't assume it covers your staff. Each choice has rules, costs and risks, set out below. Whatever you choose, the staff rule in a robbery stays the same: hand it over."],
    steps:[{t:"Fill in the store safety plan first: exits, cameras, panic button, check-in person, cash limit.", href:"#/safetyplan"},
      "Read the options table below and the rules for the one you're considering.",
      {t:"Pick the store's weapons policy on the safety plan. If it's \"no weapons\", print the sign.", href:"#/safetyplan"},
      "Tell your insurance agent what you chose, and ask what it changes.",
      "If you choose to carry, take a class, and decide how it's stored when it's not on you. Never loose behind the counter."],
    numbers:[["Owner carry at your own store","No license needed (Wis. Stat. 941.23(2)(e))"],
      ["No-weapons sign","Says no firearms, at least 5 x 7 inches, prominent, near every entrance (943.13(2)(bm))"],
      ["Sign reaches cars in the lot?","No (943.13(1m)(c))"],
      ["Licensed employees' guns in their own cars","Employer can't ban it (175.60(15m)(b))"],
      ["Pepper spray","Legal for self-defense; misuse is a Class A misdemeanor (941.26(4))"]],
    roles:{staff:"Your rule doesn't change: in a robbery, hand it over. The store's weapons policy is in the handbook.",
      manager:"Know the store's policy and the sign rules; don't make your own.",
      owner:"The policy is yours to set, and the store's insurance should know it."},
    deep:[
      {t:"The options, side by side", table:[["Option","What it needs","What to weigh"],
        ["Habits and layout (sightlines, check-ins, low cash)","A few minutes a day","Helps everyone, every day. The best-supported step."],
        ["Panic button, alarm, cameras with a screen","$0 to a few hundred dollars, maybe a monthly fee","Brings help faster; a visible screen also cuts theft."],
        ["Pepper spray","Buy one with a proper label. Under 18, only if a parent or guardian gave it","Legal for self-defense. Spraying someone outside self-defense is a crime. Can blow back in a small room."],
        ["Stun gun or Taser","Allowed in your own home or business; a carry license elsewhere","Same self-defense rules as any force."],
        ["Carrying a gun","At your own store: no license. Elsewhere: a Wisconsin carry license. A class is wise either way.","Self-defense law limits when deadly force is allowed. A gun in the home goes with higher suicide and homicide risk. Storage when it's not on you. Insurance. How customers and staff feel."]]},
      {t:"When force is allowed (Wis. Stat. 939.48)", p:["You may use only the force you reasonably believe is needed to stop an unlawful attack. Deadly force only when you reasonably believe it's needed to prevent imminent death or great bodily harm. Wisconsin has no statutory duty to retreat, but whether you could have got away can still matter to whether your belief was reasonable.",
        "The \"castle doctrine\" covers a business you own or operate: if someone is unlawfully and forcibly entering, or has forcibly entered, while you're there, the law presumes deadly force was reasonable. It does not cover a customer who walked in during open hours, someone you invited downstairs, or police on duty. Protecting property alone never justifies deadly force."]},
      {t:"The store's policy and the sign", p:["You decide whether customers may carry in your store. To ban it, post a sign at least 5 by 7 inches in a prominent place near every entrance, where people will see it. The ban doesn't reach a gun left in a car in your lot. You can ban employees from carrying while working, but you can't stop a licensed employee from keeping one locked in their own car.",
        "Federal law bars some people from having a gun at all, including anyone with a felony conviction, a domestic-violence conviction or protective order, or who uses illegal drugs. In June 2026 the Supreme Court narrowed the drug-user part (United States v. Hemani): regular marijuana use alone was not enough to charge that person. The ruling is narrow and the law is still on the books, so ask a lawyer."]},
      {t:"What the research says, both sides", p:["How often people use guns in self-defense is disputed: yearly estimates run from just over 100,000 to 4.7 million, depending on how it's measured, and RAND found no study that settles it.",
        "Across 15 studies, people with a gun at home had about three times the odds of suicide and nearly twice the odds of being a homicide victim. That's homes, not stores, but it's the strongest finding there is.",
        "For store robberies, clerks who resisted were hurt more often. For personal attacks, victim surveys find resisting went with less injury. They answer different questions, which is why the staff rule stays \"hand it over\" whatever the owner chooses for themselves."]}],
    pro:"A Wisconsin lawyer before relying on any of this in a real case, and your insurance agent before you change the store's policy.",
    ev:[["Anyone may carry a concealed weapon in their own dwelling or place of business, or on land they own, lease or legally occupy, without a license.", "Wis. Stat. 941.23(2)(e)", U.s94123, "strong"],
      ["Deadly force only when reasonably believed necessary to prevent imminent death or great bodily harm; a presumption covers forcible entry into a business the person owns or operates.", "Wis. Stat. 939.48", U.s93948, "strong"],
      ["A sign at least 5 by 7 inches, prominent, near all entrances bans carrying in a nonresidential building; not a firearm in a vehicle in the lot.", "Wis. Stat. 943.13", U.s94313, "strong"],
      ["An employer may bar carrying at work but may not ban a licensee from keeping a weapon in their own vehicle.", "Wis. Stat. 175.60(15m)", U.s17560, "strong"],
      ["Pepper spray is legal; using it to cause harm is a Class A misdemeanor unless in self-defense.", "Wis. Stat. 941.26(4)", U.s94126, "strong"],
      ["Licensees, and anyone in their own dwelling or place of business, may go armed with an electric weapon.", "Wis. Stat. 941.295(2g) (2013 text)", U.s941295, "strong"],
      ["People with felony or domestic-violence convictions, protective orders, or who use illegal drugs may not have a firearm.", "18 U.S.C. 922(g)", U.usc922, "strong"],
      ["The drug-user ban can't be used against someone just for regular marijuana use; the Court called its ruling a narrow one and left the felony ban alone.", "United States v. Hemani, U.S. Supreme Court, June 18, 2026", "https://www.supremecourt.gov/opinions/25pdf/24-1234_g2bh.pdf", "strong"],
      ["Yearly defensive gun use estimates range from just over 100,000 to 4.7 million; no qualifying studies settle it.", "RAND, Gun Policy in America, updated Jan 29 2026", U.rand, "some"],
      ["Across 15 studies, firearm access at home went with about 3 times the odds of suicide and nearly 2 times the odds of homicide victimization.", "Anglemyer, Horvath & Rutherford, Annals of Internal Medicine 2014", U.angle, "strong"]],
    links:[["Store safety plan","#/safetyplan"],["Print the no-weapons sign","#/safetysign"]],
    unsure:["941.295 was read in its 2013 text (the current official page wouldn't load); the exceptions are believed unchanged. Re-check each January.","This is general information, not legal advice."]},

  adult18: {ch:"safe", ic:"🔞", t:"A kid in the 18+ area", min:2, who:"staff",
    now:"Showing or selling adult pictures or printed matter to someone under 18 is a felony in Wisconsin, even by accident at the counter. A friendly steer and an ID check prevent it.",
    tip:"Someone young near the 18+ shelf? Walk over, be friendly, and steer them to another section.",
    short:["If the store carries adult items, keep anyone under 18 out of that area. Wisconsin's law is about pictures, books, magazines and recordings that are harmful to children, so the packaging and any books or cards in that section count as much as the items.",
      "Most kids wander in by accident. A friendly redirect is all it takes: \"That section's for grown-ups. The manga's this way.\" If someone looks under about 25 and wants to buy from that section, ask for ID every time."],
    steps:["Walk over, smile, and redirect: \"That section's for grown-ups. What are you looking for? I'll show you.\"",
      "Buying from the 18+ section and looks under 25? Ask for a photo ID before you ring it up.",
      "No ID, or under 18? \"Sorry, I can't sell that one.\" Nothing more to explain.",
      {t:"Same kid keeps coming back? Note it in the incident log so the next shift knows.", href:"#/incidents"}],
    roles:{staff:"Redirect kindly, ID anyone who looks young, never sell or show.",
      manager:"Keep that section out of sight from the main aisles and away from the kids' section.",
      owner:"Check your town's zoning code before you add or grow an adult section: many towns define an \"adult business\" by its share of stock or floor."},
    deep:[
      {t:"What the law says (Wis. Stat. 948.11)", p:["Knowingly selling, renting, showing or lending material harmful to children to someone under 18 is a Class I felony when you know or should know their age, or you deal with them face to face. If they showed you an ID or official-looking document and you had reason to believe they were 18, that is a defense. That's why the ID check matters."]},
      {t:"Can I keep kids out of a section?", p:["Yes. Wisconsin's public accommodation law protects age only for lodging, so a store may set an 18+ area."]},
      {t:"Your town's zoning", p:["Cities may zone adult businesses by their \"secondary effects\", as long as other places stay open to them (Renton v. Playtime Theatres, 1986). A small adult shelf in a bookstore usually isn't an \"adult business\", but the line is set in your own town's code."]}],
    ev:[["Selling or showing material harmful to children to someone under 18 is a Class I felony; an ID shown is a defense.", "Wis. Stat. 948.11", U.s94811, "strong"],
      ["Wisconsin's public accommodation law protects age only in lodging.", "Wisconsin DWD, public accommodation", U.dwd, "strong"],
      ["Cities may zone adult businesses by their secondary effects if reasonable alternatives stay open.", "City of Renton v. Playtime Theatres, 1986", U.renton, "strong"]],
    links:[["Incident and trespass log","#/incidents"],["Store safety plan","#/safetyplan"]],
    unsure:["Whether a given toy's packaging is \"harmful to children\" is a legal question. Treat the whole section as 18+."]},

  askleave: {ch:"safe", ic:"👋", t:"Asking someone to leave", min:3, who:"staff",
    now:"You can ask anyone to leave for how they're acting. Once you have, staying is trespass. One calm, clear ask does almost all the work.",
    tip:"Someone smoking, high, or causing trouble? One calm ask: \"I need you to put that out or step outside.\" Then call if they won't.",
    short:["Most people leave when asked once, calmly. Name the behavior, not the person, give one clear ask, and give them room to go. You never need to touch anyone or stand in a doorway.",
      "Smoking tobacco is banned inside Wisconsin stores (your own rule can cover vaping and everything else), and the law asks the store to tell the smoker to stop or leave, and to call police if they refuse. Marijuana is still illegal in Wisconsin. If someone won't leave, or comes back after being told not to, that's trespass: call the non-emergency line, or 911 if anyone is in danger."],
    steps:["Stay calm and keep your distance. Stand to the side, not between them and the door.",
      "One clear ask about the behavior: \"I need you to put that out and head outside.\" \"I need you to leave now. You can come back another day.\"",
      "Don't argue reasons. Repeat the same sentence once if you need to.",
      "Won't leave? \"I'm calling the police now.\" Then call. 911 if anyone is threatened or hurt.",
      {t:"Write it in the incident log, and tick \"told not to come back\" if you said so.", href:"#/incidents"}],
    roles:{staff:"One calm ask, then call. Never touch, never block a door, never chase.",
      lead:"Back up whoever is asking: stand nearby, quietly.",
      manager:"Read the incident log each week, and decide who isn't welcome back.",
      owner:"You can tell someone not to come back. Write it down with the date: saying it is enough to make a later visit trespass, and the note proves you said it."},
    deep:[
      {t:"The rules", table:[["Situation","Rule"],["Smoking tobacco inside","Banned in retail stores. The store must ask them to stop or leave and call police if they refuse. Smoker: $100 to $250. Store: $100, with a warning first."],["Marijuana","Still illegal in Wisconsin."],["Told to leave, or not to come back","Staying or returning is trespass (943.13). Spoken notice counts; writing it down protects you."],["Who you may refuse","Anyone, for behavior. Never because of race, color, creed or religion, sex, sexual orientation, disability, national origin or ancestry."]]},
      {t:"Why one calm sentence works", p:["Arguing gives someone something to push against. One sentence about the behavior, repeated if needed, leaves them a dignified way out, which is all most people want."]}],
    ev:[["Smoking is banned in retail establishments; the person in charge must ask the smoker to stop or leave and notify police if they refuse.", "Wis. Stat. 101.123", U.s101123, "strong"],
      ["Wisconsin has no medical or adult-use marijuana law.", "Marijuana Policy Project, Wisconsin (updated Apr 2026)", U.mpp, "some"],
      ["Entering or staying after the owner or occupant says not to is trespass.", "Wis. Stat. 943.13", U.s94313, "strong"],
      ["Wisconsin's public accommodation law lists the groups a business may not refuse.", "Wisconsin DWD, public accommodation", U.dwd, "strong"]],
    links:[["Incident and trespass log","#/incidents"]],
    unsure:["The calm-words advice is common de-escalation practice, not a tested study."]},

  townsees: {ch:"safe", ic:"🏘️", t:"How the town sees your business", min:4, who:"owner",
    now:"What you sell and how you show up becomes your name in a small town. You can sell what you like; it's worth knowing what it will cost and win you.",
    tip:"Adding a vice line (adult items, vape, edgy merch)? Some people in town will see the whole store differently. Plan for it.",
    short:["Every business type comes with a reputation before you open the door. A bookstore is welcome almost everywhere; a vape shop, a bar or an adult store is welcomed by some and fought by others. Add a vice line to a family store and some people will see the whole store through it.",
      "That isn't a reason not to. It's a reason to decide on purpose: who will love it, who will stop coming, and whether those are the same people who pay your rent. If you bring something that can cause problems, owning the responsibility (keeping it away from kids, being a good neighbor) is what keeps the town on your side."],
    steps:["List the lines in your store that some people in town won't like.",
      "For each: who buys it, who might stop coming because of it, and how big each group is for you.",
      "Keep anything adult or vice out of the kids' sightline and off the front window.",
      "Be visibly good to the downtown: join events, send customers to the shop next door, fix what you break.",
      {t:"Read \"When people push back\" before you need it.", href:"#/lesson/pushback"}],
    roles:{staff:"How you treat people is the store's reputation. Every greeting counts.",
      manager:"Notice who stops coming, and tell the owner.",
      owner:"The reputation is yours to steer. Decide on purpose."},
    deep:[{t:"Small brands can gain from taking a side; small towns change the math", p:["Research on divisive brand stances found a small brand can win net customers even when most people disagree, because few of the people who are against it were customers anyway. Large brands lose more.",
      "In a small town, one store may count much of the town as possible customers, so the \"small brand\" advantage may not hold for long. That's reasoning, not a study."]}],
    ev:[["A small brand can gain net customers from a divisive stance even when most people disagree; large brands face more risk.", "Hydock, Paharia & Blair, NIM Marketing Intelligence Review 2021", U.hydock, "some"]],
    links:[["When people push back","#/lesson/pushback"],["Posting near the edge","#/lesson/edgeposts"]],
    unsure:["No study measures reputation in a small town directly."]},

  edgeposts: {ch:"safe", ic:"🌶️", t:"Posting near the edge", min:4, who:"manager",
    now:"An edgy or political post can bring a new store a lot of eyes fast. It also makes enemies. It can work, but it isn't for everyone, and there are other ways to get noticed.",
    tip:"About to post something edgy or political? Ask: would I be glad this is the first thing a new neighbor sees about the store?",
    short:["Controversy gets people talking, up to a point. Past that point, people go quiet, especially when their own name would be attached. Moderately edgy posts draw comments and shares; very edgy ones lose the middle.",
      "One owner we know built early attention by posting right at the edge of local politics and taste, in a skilled and deliberate way. It drew a lot of eyes, and it made enemies. Over time the store earned the town back and became a place locals bring out-of-town friends. The owner's advice: it worked, but it isn't for everyone. Most stores do better with warmer ways to get noticed."],
    steps:["Before an edgy post: who is it for, and who will it lose you? Say both out loud.",
      "Check it isn't about a real person who could be hurt, and isn't something you'd mind in the paper.",
      "Would you defend it face to face at the counter? If not, don't post it.",
      "Try a warmer way first: an event, a staff pick, a shout-out to another downtown shop, a photo of a regular's find (with permission).",
      "If you go edgy, plan the long game: show up for the town in ways that have nothing to do with the post."],
    roles:{staff:"Edgy posts are the owner's call. Draft them; the owner says OK.",
      manager:"Flag drafts that could start a fight, before the owner sees them.",
      owner:"It's your name. Decide how close to the edge your store goes, once, and write it in the post rules."},
    deep:[
      {t:"The sweet spot", p:["In one study of about 200 online articles, comments rose with controversy up to a moderate level (about 4.6 on a 7-point scale), then fell. In the lab, when people had to put their name to it, controversy cut conversation."]},
      {t:"Other ways to build ties", list:["Host something: a reading, a game night, a kids' story hour.","Partner with another downtown shop: a shared weekend, a map, a punch card.","Show your people: staff picks, the regular who found a first edition.","Help in public: a book drive, the school library, the food pantry.","Answer every review, kindly."]}],
    ev:[["Conversation rose with controversy up to a moderate level, then fell; with names attached, controversy reduced it.", "Chen & Berger, Journal of Consumer Research 2013", U.chen, "some"],
      ["A small brand can gain net customers from a divisive stance; large brands face more risk.", "Hydock, Paharia & Blair 2021", U.hydock, "some"]],
    links:[["Make a post","#/post"],["How the town sees your business","#/lesson/townsees"]],
    unsure:["The owner's story is one owner's experience, not a study."]},

  pushback: {ch:"safe", ic:"🛑", t:"When people push back: what's legal", min:5, who:"owner",
    now:"People who don't like your store have real, legal ways to push back. Knowing which are legal and which aren't keeps you calm and lets you answer the right way.",
    tip:"Someone's campaigning against the store? First sort it: legal pushback you answer with patience, or something illegal you report.",
    short:["In America you can sell what the law allows, and people can push back: a boycott, bad reviews, complaints to the city, a petition for a new ordinance, even a lawsuit. Those are their rights, and most fade if you stay calm and keep being a good neighbor.",
      "Threats, vandalism, false statements of fact, or a city punishing you for lawful speech are not legal. Those you write down and report. Whether you own your building or rent changes how much room you have."],
    steps:["Sort what's happening into legal pushback or not legal (table below).",
      {t:"Not legal: write it in the incident log with dates and photos, and report it.", href:"#/incidents"},
      "Legal: don't fire back in public. Answer once, calmly, then keep doing good work in the open.",
      "A city complaint or ordinance fight: read the code yourself, go to the meeting, and bring neighbors who like you.",
      "Renting? Read your lease's \"use\" clause before you add anything a landlord might object to."],
    roles:{staff:"Stay polite to everyone, including people who don't like the store. Tell the owner about anything said or done.",
      manager:"Keep the log; never answer a campaign online without the owner.",
      owner:"Decide the response. A lawyer for any lawsuit, ordinance fight or threat."},
    deep:[
      {t:"Legal vs not legal", table:[["Legal (expect it)","Not legal"],["Peaceful boycotts and telling others not to shop with you","Threats, vandalism, blocking your door"],["Honest bad reviews and posts","False statements of fact that harm you (defamation)"],["Complaints to the city, code or health inspectors; asking for a new ordinance","A city punishing you for lawful speech"],["Zoning adult businesses into certain areas","Harassment or stalking"],["Lawsuits, even weak ones","—"]]},
      {t:"Owner vs renter", table:[["Question","You own the building","You rent"],["What you may sell or do","Zoning and licenses","Plus the lease's use clause; the landlord can refuse a vice line"],["Signs, murals, flags","City sign code (and historic rules, if any)","Plus landlord consent"],["No-weapons sign, 18+ rules","Your call","Your call as occupant, unless the lease says otherwise"],["Neighbors complain","You answer to the city","The landlord may not renew"],["Changing rooms","Building code and permits","Plus landlord consent"]]},
      {t:"No anti-SLAPP law in Wisconsin", p:["Many states let a judge throw out a lawsuit meant to silence speech early, at the other side's cost. Wisconsin doesn't: a 2026 bill was blocked in the state Senate. A weak suit can still cost money to answer, so think before you name someone publicly."]}],
    ev:[["Peaceful boycotts are protected political expression; liability is limited to people who commit wrongful acts.", "NAACP v. Claiborne Hardware, 1982 (Free Speech Center)", U.claiborne, "strong"],
      ["Cities may zone adult businesses by their secondary effects if reasonable alternatives stay open.", "City of Renton v. Playtime Theatres, 1986", U.renton, "strong"],
      ["Wisconsin's 2026 anti-SLAPP bill was blocked in the state Senate.", "Free Press, Mar 25 2026", U.slapp, "some"]],
    pro:"A lawyer for any lawsuit, cease-and-desist letter, ordinance fight or threat.",
    links:[["Incident and trespass log","#/incidents"],["How the town sees your business","#/lesson/townsees"]],
    unsure:["The owner vs renter table is general; your own lease and your town's code decide."]}
  };

  const VOICE = {
    alone:["margot","Somebody should always know when you opened and when you locked up. That isn't fear. It's paperwork for your own life."],
    downstairs:["augustus","Forty years of basements. I took everybody down, and I'm a lucky man. Use the timer. Luck is not a plan."],
    kidsback:["margot","Open door, parent present. It protects the child, and it protects you from the one claim you can never disprove."],
    protect:["roscoe","Look, I'm not going to tell you what to carry. I'm going to tell you exactly where the line is, because the line is where people ruin their lives."],
    adult18:["roscoe","An ID check takes four seconds. This felony can take three and a half years. Do the math, kid."],
    askleave:["margot","One calm sentence about what they're doing. Then repeat it. Then call. Never touch, never block a door."],
    townsees:["augustus","Sell what you like. Just know the whole town reads your front window, including the people who never come in."],
    edgeposts:["roscoe","I'll be honest, the spicy post works. For a while. Then you spend two years buying coffee for people who used to like you."],
    pushback:["augustus","People boycotted my store in 1968. Most of them came back by Christmas. The ones who didn't, I outlived."]
  };
  const ST = {strong:"Strong evidence", some:"Some evidence", thin:"Thin evidence"};
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = l.checked || CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    l.deep = l.deep || [];
    if (l.ev && l.ev.length) l.deep.push({t:"The research and the rules behind it", list:l.ev.map(([f, who, , st]) => f + " (" + who + "; " + ST[st].toLowerCase() + ")")});
    B.lessons[k] = l;
  });

  // Simple steps + executive summary (learnkit.js; merged into SSLearnData by learn-data.js)
  window.SSStaySafeLearn = {
    "lesson:alone": {exec:["Text someone when you open and close.","Greet everyone; look up when the door opens.","Keep the drawer low.","Know the panic button and exits.","In a robbery, hand it over."],
      simple:[{t:"When you open, text your person."},{t:"Say hi to everyone who comes in."},{t:"Put big bills in the safe."},{t:"Find the panic button and the exits."},{t:"When you lock up, text your person again."}]},
    "lesson:downstairs": {exec:["Tap Going downstairs first.","Stranger in front of you, you nearer the stairs.","Phone on you, lights on.","Not comfortable? Bring the book up."],
      simple:[{t:"Tap Going downstairs."},{t:"Let the customer walk ahead of you."},{t:"Keep your phone in your pocket."},{t:"Find the book."},{t:"Come back up. Tap I'm back up."}]},
    "lesson:kidsback": {exec:["Never alone with a child out of sight.","Bring the parent, or bring the book up.","Doors stay open."],
      simple:[{t:"A child wants to see the basement."},{t:"Say: let's get your mom or dad."},{t:"No grown-up? Bring the book up to the counter."}]},
    "lesson:protect": {exec:["Habits and layout help everyone first.","Owner may carry at own store without a license.","No-weapons sign: 5 x 7 inches, every entrance.","Deadly force only to prevent imminent death or great bodily harm.","Staff rule stays: hand it over."],
      simple:[{t:"Fill in the store safety plan."},{t:"Read the options table."},{t:"Pick the store's weapons policy."},{t:"Tell your insurance agent."}]},
    "lesson:adult18": {exec:["Redirect kids kindly.","ID anyone under about 25 buying 18+.","Never sell or show to under 18.","Check your town's zoning code."],
      simple:[{t:"See a kid near the 18+ shelf."},{t:"Walk over and smile."},{t:"Say: that section's for grown-ups. What are you looking for?"},{t:"Show them another section."}]},
    "lesson:askleave": {exec:["Stay calm, stand to the side.","One clear ask about the behavior.","Repeat once; don't argue.","Won't leave? Call.","Write it in the log."],
      simple:[{t:"Stand to the side, not in the doorway."},{t:"Say: I need you to leave now."},{t:"Say it again if you need to."},{t:"Still there? Call the police."},{t:"Write it in the incident log."}]},
    "lesson:townsees": {exec:["Every business type has a reputation.","Decide on purpose who you'll win and lose.","Keep vice lines out of kids' sight.","Be visibly good to downtown."],
      simple:[{t:"List what some people won't like."},{t:"Think who buys it and who might stop coming."},{t:"Keep adult items away from kids."},{t:"Help at a downtown event."}]},
    "lesson:edgeposts": {exec:["Moderate controversy gets talk; too much loses the middle.","Would you defend it at the counter?","Try a warmer way first.","Edgy is the owner's call."],
      simple:[{t:"Read your post out loud."},{t:"Ask: who will this lose us?"},{t:"Would I say it at the counter?"},{t:"If not, try an event or a staff pick instead."}]},
    "lesson:pushback": {exec:["Sort legal pushback from illegal.","Legal: answer once, calmly.","Illegal: log it and report it.","Renting? Read your use clause.","No anti-SLAPP law in Wisconsin."],
      simple:[{t:"Ask: is this legal pushback, or not?"},{t:"Not legal: write it down and report it."},{t:"Legal: answer once, calmly."},{t:"Keep being a good neighbor."}]}
  };

  // Which screens offer which lessons (counter.js draws the optional "Learn this" strip; first = main lesson).
  B.learnAt = B.learnAt || {};
  Object.assign(B.learnAt, {downstairs:["downstairs","alone","kidsback"], safetyplan:["alone","protect","kidsback"], safetysign:["protect"],
    incidents:["askleave","adult18","pushback"], post:["edgeposts"]});
  B.learnAt.social = [...new Set([...(B.learnAt.social || []), "edgeposts", "townsees"])];
  window.SSStaySafeData = {lessons:Object.keys(L), checked:CHECKED};
})();

// Sitcom stills (sitcom.js): one cold open per lesson. Scripted Dec 7 2026, prompted with the locked art kit; listed in
// PENDING (script cards with the balloons and numbers) until each picture is drawn, checked and moved to ART.
(function(){
  const SC = window.SSSitcomData; if (!SC) return;
  const SCN = {
    'lesson:alone': {ep:'Party of One', trope:'Home alone', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-alone-1',
        feel:{june:'relaxed but alert: behind the counter at closing, keys in one hand, phone in the other, thumb on send', margot:'approving: in the doorway with her coat on, a small nod'},
        say:[['june','Texting Walt "locked up". Ten seconds.', 30], ['margot','Ten seconds, so somebody knows to come.', 72]],
        numbers:{head:'Robbery is the leading cause of death for retail workers. Late at night, alone, the risk runs highest.', unit:'times',
          rows:[['bad','Deadly violence at late-night convenience stores vs all private industry',14]],
          note:'2019 rate, from OSHA\'s Aug 2024 release citing NIOSH. A daytime bookstore sees far less; the habits are the same and cost minutes.',
          src:[['OSHA news release, Aug 14 2024','https://www.dol.gov/index.php/newsroom/releases/osha/osha20240814']]},
        learn:'Margot\'s rule: text your person when you open and when you lock up, because alone, the danger is that nobody knows to come.', step:1}]},
    'lesson:downstairs': {ep:'The Basement Tour', trope:'Going into the creepy basement', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-downstairs-1',
        feel:{walt:'cheerful, trusting: halfway down old stone basement stairs, waving a customer on behind him, flashlight in hand', june:'calm, firm: at the top of the stairs, tablet showing a timer, one eyebrow up'},
        say:[['walt','Come on down, the good stuff\'s in the basement!', 28], ['june','Timer first, Walt. And let him go ahead of you.', 72]],
        numbers:{head:'With the timer, someone notices in minutes. Without it, maybe hours.', unit:'minutes',
          rows:[['good','Until your phone asks "Are you OK?" (timer set to 15)',15],['bad','Until the next customer wonders where you went (a slow afternoon)',120]],
          note:'Example numbers. NIOSH: for people working alone, the worst risk is that help comes late.',
          src:[['NIOSH on lone workers','https://cdc.gov/niosh/bulletin/2024/lone-workers.html']]},
        learn:'Tap Going downstairs before you go, and keep a stranger in front of you, because the basement is the one place nobody can see you.', step:1}]},
    'lesson:kidsback': {ep:'Show Me the Secret Room', trope:'The kid who wanders off', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-kidsback-1',
        feel:{sam:'eager to help: crouched to a kid\'s eye level by the back-room door, pointing down the hall', margot:'warm but firm: hand raised gently, smiling at the kid, glancing at the parent by the shelves'},
        say:[['sam','Want to see the secret room? Come on!', 30], ['margot','Let\'s get your dad first. We all go together.', 72]],
        numbers:{head:'Youth groups\' rule: never one adult alone with a child.', unit:'adults',
          rows:[['good','Adults at every Scouting activity',2],['bad','Adults alone with a child, out of sight',1]],
          note:'Scouting America bans one-on-one contact between adults and youth, in person or online.',
          src:[['Scouting America: Barriers to Abuse','https://www.scouting.org/health-and-safety/safety-moments/scoutings-barriers-to-abuse/']]},
        learn:'Bring the parent, or bring the book up, because being alone with a child out of sight is a risk for the child and for you.', step:1}]},
    'lesson:protect': {ep:'The Line', trope:'The lawyer explains it on a napkin', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-protect-1',
        feel:{roscoe:'earnest for once: drawing a line on a napkin at the counter, pen pressed hard', walt:'thoughtful: arms folded, leaning on the counter, listening'},
        say:[['walt','So can I protect myself in my own store?', 28], ['roscoe','You can. Here\'s exactly where the line is. Stay on this side.', 76]],
        numbers:{head:'How often guns stop attacks is hotly disputed: estimates differ about 47-fold.', unit:'thousand a year',
          rows:[['plain','Lowest yearly estimate of defensive gun uses',100],['plain','Highest yearly estimate',4700]],
          note:'RAND, updated Jan 29 2026. The choice is yours; this lesson only lays out the options and the law.',
          src:[['RAND: defensive gun use','https://www.rand.org/research/gun-policy/analysis/defensive-gun-use.html']]},
        learn:'Roscoe\'s rule: start with the safety plan, then learn exactly where the law\'s line is before you choose anything.', step:1}]},
    'lesson:adult18': {ep:'Wrong Aisle', trope:'The kid in the wrong section', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-adult18-1',
        feel:{sam:'flustered: stepping between a teen and a curtained shelf, hands open, polite smile', roscoe:'deadpan: holding up an ID card between two fingers'},
        say:[['sam','That section\'s for grown-ups! The manga\'s this way.', 28], ['roscoe','And if they\'re buying from it and look under 25? ID. Every time.', 76]],
        numbers:{head:'An ID check takes seconds. Selling to a minor is a felony.', unit:'$',
          rows:[['good','Cost of checking an ID',0],['bad','Most a Class I felony fine can be (plus up to 3.5 years)',10000]],
          note:'Wis. Stat. 948.11 makes it a Class I felony; 939.50 sets the maximum. An ID shown is a defense.',
          src:[['Wis. Stat. 948.11','https://docs.legis.wisconsin.gov/statutes/statutes/948/11/2'],['Wis. Stat. 939.50(3)','https://docs.legis.wisconsin.gov/statutes/statutes/939/iv/50/3']]},
        learn:'Redirect kindly and ID anyone young who buys from that section, because the ID is what the law accepts as your defense.', step:2}]},
    'lesson:askleave': {ep:'Up in Smoke', trope:'The customer who won\'t leave', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-askleave-1',
        feel:{sam:'nervous but trying: standing to the side, not blocking the door, one hand pointing outside', margot:'calm backup: a few steps behind Sam, arms relaxed, steady gaze'},
        say:[['sam','Sir, I need you to put that out and head outside.', 28], ['margot','Good. Same words again if he stalls. Then we call.', 72]],
        numbers:{head:'The law asks the store to speak up.', unit:'$',
          rows:[['bad','Most a smoker can be fined',250],['bad','Store fine if no one asks them to stop (after a warning)',100],['good','Cost of one calm "please put that out"',0]],
          note:'Wis. Stat. 101.123. Marijuana is still illegal in Wisconsin.',
          src:[['Wis. Stat. 101.123','https://docs.legis.wisconsin.gov/document/statutes/101.123(3)']]},
        learn:'One calm sentence about the behavior, repeated once, then call, because arguing gives them something to push against.', step:2}]},
    'lesson:townsees': {ep:'The Back Shelf', trope:'What will the neighbors think', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-townsees-1',
        feel:{walt:'excited: unboxing a carton of novelty items at the counter', augustus:'deadpan: in the wingback, glass in hand, one eyebrow up'},
        say:[['walt','These will fly off the shelf!', 30], ['augustus','So will Mrs. Kowalski. Decide which one you\'d rather keep.', 72]],
        numbers:{head:'Count both sides before you add a line some people won\'t like.', unit:'people',
          rows:[['bad','Regulars lost if 1 in 10 of 400 stop coming',40],['good','New buyers the line must bring in just to break even',40]],
          note:'Example numbers. Research finds small brands can gain from taking a side; in a small town the math can turn fast.',
          src:[['Hydock, Paharia & Blair 2021','https://www.nim.org/en/publications/detail/should-your-brand-pick-a-side-how-market-share-determines-the-impact-of-divisive-corporate-political-stances']]},
        learn:'Augustus\'s rule: decide on purpose who a line wins and who it loses, because the whole town reads your front window.', step:2}]},
    'lesson:edgeposts': {ep:'Going Viral', trope:'The joke that went too far', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-edgeposts-1',
        feel:{june:'gleeful: showing a phone full of notifications', roscoe:'two-faced grin: thumbs up with one hand, the other hand counting on his fingers'},
        say:[['june','Two hundred comments on the store\'s post!', 30], ['roscoe','Great. Now count the people who\'ll never come back.', 72]],
        numbers:{head:'Talk rises with controversy, then falls.', unit:'out of 7',
          rows:[['good','Controversy level that drew the most comments',4.6],['bad','Very controversial: fewer comments, more people silent',7]],
          note:'Chen & Berger 2013, about 200 online articles plus lab studies.',
          src:[['Wharton: finding the controversy sweet spot','https://knowledge.wharton.upenn.edu/article/finding-companys-controversy-sweet-spot/']]},
        learn:'Before an edgy post, say out loud who it will lose you, because moderate gets talk and too far loses the middle.', step:1}]},
    'lesson:pushback': {ep:'The Petition', trope:'The town meeting', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-pushback-1',
        feel:{walt:'rattled: holding up a petition flyer with both hands', augustus:'calm: patting Walt\'s arm, the other hand on his cane'},
        say:[['walt','They\'re petitioning the council against us!', 28], ['augustus','That\'s legal. Go to the meeting. Bring the people who like you.', 74]],
        numbers:{head:'Sort it first: legal pushback you answer, illegal you report.', unit:'kinds',
          rows:[['good','Legal pushback to answer calmly (boycott, reviews, complaints, petitions, lawsuits)',5],['bad','Illegal acts to log and report (threats, vandalism, defamation, retaliation, harassment)',5]],
          note:'From the table in this lesson. Peaceful boycotts are protected speech (NAACP v. Claiborne Hardware, 1982).',
          src:[['NAACP v. Claiborne Hardware','https://firstamendment.mtsu.edu/article/naacp-v-claiborne-hardware-co/']]},
        learn:'Augustus\'s rule: answer legal pushback once and calmly, and keep being a good neighbor in public.', step:3}]}
  };
  Object.assign(SC.SCENES, SCN);
  Object.values(SCN).forEach(e => e.scenes.forEach(s => { if (!SC.ART.includes(s.art) && !SC.PENDING.includes(s.art)) SC.PENDING.push(s.art); }));
})();
