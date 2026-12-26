// Listen for an order (app/listen.js): the order comes out of a long counter talk, and small talk never becomes one.
// Every conversation here is invented. Real ones are private and are never put in this repo.
// want: titles that must be added by themselves. f: the other things on the list. Anything added that isn't wanted fails.
const path = require('path');
const ROOT = path.join(__dirname, '..');
const L = require(ROOT + '/app/listen.js'), FO = require(ROOT + '/app/fastorder.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const DAY = '2026-12-24';
const CASES = [
{id:'browser speech, no punctuation',t:"hey how are you doing today good good we're just looking around oh actually do you have the fellowship of the ring my daughter is reading the hobbit right now and she loves it um let me look no we don't have that one i can order it in for you would that be okay yeah that would be great when do you need it by her birthday is january 15th okay and new or used either is fine as long as it's in decent shape can i get a name dana and a phone number 555 201 3344",want:[/fellowship of the ring/i],f:{used:true,name:/dana/i,phone:/3344/,need:'2027-01-15'}},
{id:'series with small talk',t:"It's freezing out there. I know, the roads are terrible. Are you guys open Christmas Eve? Till two. Okay. So my nephew is into Blue Lock, he has one through four. Can you order five and six? Sure, those are twelve ninety-nine each. New copies? Yes please, new. No rush on it. Okay, it's under Terry, 555-880-1212. I'll pay now. Great.",want:[/blue lock/i],vols:[5,6],f:{used:false,name:/terry/i,phone:/1212/,norush:true,paid:'full'}},
{id:'just browsing',t:"We went to Green Bay last weekend. The Packers game was wild. My wife loved the shops. Oh this is cute. Do you have a bathroom? Yeah, back there on the left. Thank you. My son's reading Percy Jackson at school. Nice, he'll like that. Well, have a good one. You too, Merry Christmas.",want:[]},
{id:'three titles, one dropped',t:"I've got a list. The first one is Where the Red Fern Grows. Got it. Then Hatchet. Okay. And The Giver. Actually, we already have The Giver at home, so skip that one. Okay, so Where the Red Fern Grows and Hatchet. Two copies of Hatchet, please. When do you need them? By next Friday. I can do that. Is it okay if they're used? No, new only, they're gifts.",want:[/red fern/i,/hatchet/i],qty:[1,2],f:{used:false,need:'2027-01-01'}},
{id:'deposit and price',t:"Can you find me a copy of The Way of Kings, hardcover? By Brandon Sanderson. Let me check. It'd be forty dollars. That's fine. I'll put twenty down today. Name's Morgan, my email is morgan@example.com. I need it before February.",want:[/way of kings/i],f:{name:/morgan/i,email:/example/,paid:'part',need:/2027-0[12]-/}},
{id:'forgot the title',t:"I'm looking for this book, I can't remember the name, it has a blue cover and it's about a lighthouse keeper. Do you know who wrote it? No idea. My friend told me about it. Okay, let me take your number, 555-330-9090. It's Alex.",want:[],f:{described:/lighthouse/i,phone:/9090/,name:/alex/i}},
{id:'changes mind',t:"Could you order Dune Messiah for me? Sure, it's eighteen dollars and it'd be here in about two weeks. Oh, two weeks is too long. Never mind, I'll just get it on my Kindle. No problem. Thanks anyway.",want:[]},
{id:'pet store',k:'any',t:"Hi, do you carry the Kong Extreme large? Not on the shelf, but I can order it. Okay, get me three of those. And a bag of Blue Buffalo puppy food, the thirty pound one. I need them by Saturday. Sam, 555-402-7788.",want:[/kong/i,/blue buffalo/i],qty:[3,1],f:{phone:/7788/,name:/sam/i,need:'2026-12-26'}},
{id:'b1 phrases per line',t:"hi there how's it going\ngood cold out\nyeah it is\nso do you guys have fourth wing\nlet me check\nno but i can order it\nokay yeah can you do that\nwould you like it new or used\nnew please\nwhen do you need it\noh by the tenth\nname\nrachel\nand a number\n555 611 2020",want:[/fourth wing/i],f:{used:false,need:'2027-01-10',name:/rachel/i,phone:/2020/}},
{id:'b2 grandma',t:"Hello! I'm hoping you can help me. My granddaughter wants the second Wings of Fire book. The Lost Heir, I think it's called. Okay, let me look. We don't have that on the shelf. I can have it here in about a week. That's perfect, her birthday is the 9th. It's going to be fifteen dollars. Okay. Do I pay now? You can. Alright. My name is Judy Carver. 555-717-3030.",want:[/lost heir|wings of fire/i],f:{need:'2027-01-09',name:/judy/i,price:15,paid:'full',why:/granddaughter/}},
{id:'b3 chatty no order',t:"My sister moved to Denver last year. She loves it. Did you see the new Avatar movie? Not yet. We're going Saturday. It's three hours long. Do you want a bag? No thanks. That's nineteen forty-two. Do you take Discover? We do. Have you read Project Hail Mary? Yeah, loved it. Me too. They're making a movie. Have a good night.",want:[]},
{id:'b4 two kids',t:"I need two things. For my son, Minecraft: The Island. And my daughter wants The Baby-Sitters Club number four. Paperback is fine. Used is okay for hers but his has to be new. No hurry. Put it under Carla. 555-818-4040.",want:[/minecraft|the island/i,/baby-sitters club/i],f:{norush:true,name:/carla/i,phone:/4040/}},
{id:'b5 already have it in stock',t:"Do you have any Brandon Sanderson? Yeah, right over here. We've got Mistborn and Elantris. Oh nice, I'll take Mistborn. Cool, I'll ring you up. Twelve dollars. Do you want a receipt? No. Thanks, have a good one.",want:[/mistborn/i]},
{id:'b6 series list',t:"He's missing some One Piece. He needs volumes 12, 14 and 15. And Naruto, the first three. Used is fine if they're not beat up. What would that run me? About forty bucks. Okay, order them. It's for Phil. My cell is 555-919-5050.",want:[/one piece/i,/naruto/i],f:{used:true,name:/phil/i,yes:true}},
{id:'b7 hardware',k:'any',t:"Morning. I'm after a Stihl chainsaw chain, eighteen inch. We're out. When can you get one? Tuesday. Okay order two. Under Hank. 555-101-6060. I'll pay when I pick them up.",want:[/chain/i],qty:[2],f:{name:/hank/i,paid:'later'}},
{id:'b8 lowercase chat no order',t:"oh my gosh it is so warm in here\nyeah the heater is cranking\nmy husband is parking the car\nwe just had lunch at the diner\noh nice what did you get\nthe fish fry it was so good\ni love your store\nthank you\ndo you have a restroom\nyep right back there",want:[]},
{id:'b9 price too high',t:"Can you get The Lord of the Rings box set? The leather one is ninety dollars. That's more than I want to spend. Is there a cheaper one? The paperback set is thirty-six. Okay, let's do the paperback set. Need it by Valentine's Day. Email is okay? Sure, kim@example.org. Kim.",want:[/lord of the rings/i],f:{email:/kim@/,name:/kim/i,need:'2027-02-14',price:36}},
{id:'c1',t:"Hey, welcome in. Hi. I was wondering if you could track down a book for me. It's called The Women, by Kristin Hannah. Sure thing. Everyone's reading that. I know, my whole office is. Hardcover or paperback? Hardcover's fine. It's thirty dollars. When would you want it? Oh, before my trip on January 20th. Okay. And who's it for? Me, Denise. Number? 555-222-1919. Great, I'll text you.",want:[/the women/i],f:{need:/2027-01-(19|20)/,name:/denise/i,phone:/1919/,price:30}},
{id:'c2',t:"so my grandson he's really into those dog man books\noh yeah those are popular\nhe's got the first ten i think\ncan you get eleven and twelve\nsure\nare they expensive\nabout fifteen each\nokay do that\ndo you need them for christmas\nno there's no rush\nwhat's a good number\n555 404 1177\nand your name\nmarlene",want:[/dog man/i],vols:[11,12],f:{norush:true,name:/marlene/i,phone:/1177/,why:/grandson/}},
{id:'c3',t:"How was your Thanksgiving? Good, we went up to Duluth. My brother made a turkey. He burned it. Oh no. Yeah, it was a disaster. So did you finish that puzzle? The Thomas Kinkade one? Almost. I'm missing one piece. That's the worst. Alright, see you Thursday.",want:[]},
{id:'c4',t:"I need four copies of To Kill a Mockingbird for our book club. We meet February 3rd so I need them before that. Used is totally fine. Can you do that? I can. Used would run about eight apiece. Perfect. Go ahead and order them. It's Gwen from the library, gwen@example.com. I'll pay when they come in.",want:[/mockingbird/i],qty:[4],f:{used:true,need:/2027-02-0[23]/,name:/gwen/i,email:/gwen@/,paid:'later',yes:true}},
{id:'c5',t:"Do you have The Hobbit? Yep, second shelf. Awesome. Do you have the graphic novel version? No, I'd have to order that. How long? A week. Go for it. And could you also get Watership Down? Yep. I'll pay for both today. Name's Theo.",want:[/hobbit/i,/watership down/i],f:{paid:'full',name:/theo/i}},
{id:'c6',t:"This place smells amazing. It's the coffee. Do you guys do book signings? Sometimes. We had an author in October, Nickolas Butler. Oh I love Shotgun Lovesongs. He's great. Well I'm just killing time while my car's in the shop. No problem, look around.",want:[]},
{id:'c7',k:'any',t:"do you carry carhartt beanies\nyeah on the wall there\ni want the orange one\nwe're out of orange but i can order it\nokay two orange ones then\nneed them by january 5th\nit's for deer camp\nname's rick\n555 909 3131",want:[/beanie/i],qty:[2],f:{need:'2027-01-05',name:/rick/i,phone:/3131/}},
{id:'c8',t:"She already read The Hunger Games and Catching Fire. So she needs Mockingjay. New, please, it's a gift. Also Divergent if you can get it. By New Year's. Okay, both are here by the thirtieth. Perfect. Lori, 555-313-7575. Can I leave a deposit? Ten dollars is fine.",want:[/mockingjay/i,/divergent/i],f:{used:false,need:'2027-01-01',name:/lori/i,paid:'part'}},
{id:'d1',t:"Good morning. Morning. My husband's birthday is coming up, February 12th. He's been talking about this history book, Band of Brothers. Do you have it? I don't, but I can get it. How much? Around nineteen. That's not bad. Yeah, let's get it. A used one would be okay too if it's clean. Okay. I need a name. Roberta. And a phone? 555-646-1010.",want:[/band of brothers/i],f:{used:true,need:/2027-02-1[12]/,name:/roberta/i,phone:/1010/,yes:true,why:/husband/}},
{id:'d2',loose:[/warhammer/i],t:"hey do you guys carry warhammer books\nsome yeah over by the window\ncool do you have horus rising\nnot right now i can order it\nyeah order me one of those\nand false gods too\nok that's the second one\nyep\nused okay\nnah i want new\nalright name\ncody\n555 232 8181",want:[/horus rising/i,/false gods/i],f:{used:false,name:/cody/i,phone:/8181/}},
{id:'d3',t:"It's supposed to snow again tonight. Ugh. I just got new tires. Oh good. My mom fell on the ice last week. Is she okay? She's fine, bruised. She's been reading a lot of James Patterson. That'll keep her busy. Ha, yeah. I need to get going. Take care.",want:[]},
{id:'d4',t:"Could you find out if there's a new Colleen Hoover coming? I think it's called Woman Down. Yes, that comes out January 13th. Can I preorder it? Sure. I'll put you down for it. Thirty bucks. Do I pay now or later? Whenever. I'll pay now. It's Paige, paige@example.com.",want:[/woman down/i],f:{name:/paige/i,email:/paige@/,paid:'full',price:30}},
{id:'d5',t:"I want to get my niece a few things. She's eight. Do you have Dog Man? She has the first four. So maybe five, six and seven. And the Bad Guys, book one. When's her birthday? March 2nd. No used, please. It's for Brooklyn but put it under Tanya. 555-787-5656.",want:[/dog man/i,/bad guys/i],vols:[5,6,7],f:{used:false,need:/2027-03-0[12]/,name:/tanya/i,why:/niece/}},
{id:'d6',t:"Did you ever get that copy of Lonesome Dove in? It came in yesterday. Oh great. I'll take it. It's twelve fifty. Here you go. Do you need a bag? No, I'm good. Tell your wife hi. Will do.",want:[/lonesome dove/i]},
{id:'d7',k:'any',t:"I'm looking for a cast iron skillet, twelve inch. We've got ten inch. No, I need the twelve. I can bring one in, it'd be thirty-five dollars. When would it get here? Wednesday. Okay great. I don't need it until the weekend. Marcy. 555-464-2323. I'll pay when I pick it up.",want:[/skillet/i],f:{name:/marcy/i,phone:/2323/,paid:'later',price:35}},
{id:'d8',t:"we were just in your airbnb upstairs it was great\noh thank you so much\nyeah the kids loved it\nwhere are you from\nmilwaukee\nnice\nwe're heading to the casino next\nhave fun\ndo you have any postcards\nright there on the rack\nthanks",want:[]},
{ id: 'any store: brand and thing', k: 'any', t: "Hey there how are you\nGood good. My husband was wondering if you could order a Carhartt beanie, the orange one\nSure how many\nTwo of those please\nWhen do you need them\nBefore February 1st\nAnd what name\nIt's Pat, 555-010-2222", want: [/^Carhartt beanie$/], qty: [2], f: { name: 'Pat', phone: /2222/, need: /2027-0(2-01|1-31)/ } },
{ id: 'any store: several things', k: 'any', t: "Can you get me three Weber propane tanks? And do you carry DeWalt drill bits? No, I can order them. Okay, add those. Need it by January 10. Name's Lee, lee@example.com.", want: [/propane tanks/i, /drill bits/i], qty: [3, 1], f: { name: 'Lee', need: '2027-01-10' } },
];
for (const c of CASES) {
  const r = L.listen(c.t, { today: DAY, kind: c.k }), sure = r.items.filter(i => i.sure), wrong = [];
  c.want.forEach((re, n) => {
    const hit = sure.find(i => re.test(i.title));
    if (!hit) return wrong.push('missed ' + re);
    if (n === 0 && c.vols && String(hit.vols) !== String(c.vols)) wrong.push('volumes ' + hit.vols);
    if (c.qty && hit.qty !== c.qty[n]) wrong.push(hit.title + ' x' + hit.qty);
  });
  sure.filter(i => !c.want.concat(c.loose || []).some(re => re.test(i.title))).forEach(i => wrong.push('made up ' + i.title));
  const got = { used: r.usedOk, name: r.who.name, phone: r.who.phone, email: r.who.email, need: r.needBy, norush: r.norush, paid: r.paid, described: r.described, price: r.price, why: r.why, yes: r.yes };
  Object.entries(c.f || {}).forEach(([k, e]) => { if (!(e instanceof RegExp ? e.test(got[k]) : e === got[k])) wrong.push(k + ' is ' + JSON.stringify(got[k])); });
  ok(!wrong.length, c.id + (wrong.length ? ': ' + wrong.join('; ') : ''));
}

// what is missing becomes a question, and nothing is asked twice
let r = L.listen('Can you order Hatchet for me? It is for Dana. By January 15th.', { today: DAY });
const asks = L.missing(r).map(x => x.k);
ok(r.who.name === 'Dana', '"It is for Dana" is the name');
ok(asks.includes('reach') && asks.includes('used') && !asks.includes('who') && !asks.includes('needBy'), 'asks only for what was not said: ' + asks);
ok(L.missing(r).filter(x => x.must).every(x => /\?$/.test(x.ask)), 'each one is a question to say');
ok(L.missing(L.listen('Can you order Hatchet?', { today: DAY, kind: 'any' })).every(x => x.k !== 'used'), 'a store that sells no used goods is not asked about used');

// what they own is kept apart from what they want
r = L.listen('My nephew loves Blue Lock. He has one through four. Can you order five and six?', { today: DAY });
ok(String(r.items[0].vols) === '5,6' && String(r.items[0].have) === '1,2,3,4', 'volumes they own are not ordered again');

// the AI's reading only fills in: it can't add silently what the rules were sure of and it dropped, or pass junk through
r = L.listen('Can you order Hatchet for me? And something about a lighthouse.', { today: DAY });
let m = L.merge(r, { items: [{ title: 'The Lighthouse Keeper', vols: ['x', 2, -1], qty: 500, asked: true, edition: 'nope' }], who: { name: 'Dana' }, need_by: 'soon', used_ok: null, paid: 'maybe' });
ok(m.items[0].qty === 99 && String(m.items[0].vols) === '2' && m.items[0].ed === '' && m.needBy === '' && m.paid === '', 'bad values from the AI are dropped');
ok(m.items.some(i => /Hatchet/.test(i.title) && !i.sure), 'something the AI left out waits for a tap');
ok(L.merge(r, null) === r && L.merge(r, { error: 'x' }) === r, 'no AI, or an AI error: the rules stand');

// what the AI may leave out, and a change to an order it caught when the rules did not. Hand-written answers: this checks
// how an answer is laid over the rules', not how well the AI reads (tools/score-reader.mjs does that).
r = L.listen('Can we order some more of The Reef Handbook? I will get at least 3 copies for our shelf.', { today: DAY });
m = L.merge(r, { items: [{ title: 'The Reef Handbook', qty: 0, asked: true, vols: [], owned_vols: [2, 'x'] }] });
ok(m.items[0].some && m.items[0].stock === 3 && String(m.items[0].have) === '2', 'how many was never said: still asked, and our shelf copies stay');
m = L.merge(r, { items: [{ title: 'Reef', whole_series: true, asked: true, already_read: ['Tide', 'Kelp'], reading_now: 'Kelp' }] });
ok(m.items[0].read.filter(x => x.now).map(x => x.t).join() === 'Kelp', 'which one they are in the middle of');
r = L.listen('He wants The Long Reef by somebody else, not that one we got him.', { today: DAY });
m = L.merge(r, { items: [{ title: 'The Long Reef', asked: true }], change: { is: true, about: 'The Long Reef', to_author: '', other_author: true, cover_color: 'Grey', keep_old: true } });
ok(m.change && m.change.otherAuthor && m.change.color === 'gray' && m.change.keepOld && !m.items.some(i => i.sure), 'a change the AI caught is a change, and not a second order');
ok(!L.merge(r, { items: [], change: { is: false, about: 'x' } }).change && !L.merge(r, { items: [], change: 'yes' }).change, 'no change, or junk, is no change');

// a short typed list goes to the fast order reader, talk to the listener
r = L.read('after god 1 to 5, two of dune, by january 15, for Pat', { today: DAY });
ok(r.typed && r.items.length === 2 && r.items[0].vols.length === 5 && r.items[1].qty === 2 && r.who.name === 'Pat' && r.needBy === '2027-01-15', 'a typed list still works');

// one decision
(async () => {
  const inv = [{ t: 'Hatchet', isbn: '9781416936473', price: 9.99, cost: 5, have: 1 }], set = { target: 0.5, channels: {} };
  const go = async (t, fix) => { const x = L.read(t, { today: DAY }); return FO.answer(L.asks(x), FO.listReader(inv), { today: DAY, set, fix }); };
  let a = await go('hatchet'); ok(FO.decide(a, set).go === 'shelf', 'on the shelf: nothing to decide');
  a = await go('hatchet', { [a.lines[0].key]: { orderAll: true, pick: 'amazon', typed: { amazon: 7 } } });
  let v = FO.decide(a, set);
  ok(v.go === 'choose' && v.under.length === 1 && v.under[0].holds >= 14 && Math.round(v.under[0].cover * 100) === 30, 'under the margin: the price that keeps it, and what the cover price would make');
  a = await go('some book nobody has'); ok(FO.decide(a, set).go === 'wait', 'no price yet: no decision yet');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
