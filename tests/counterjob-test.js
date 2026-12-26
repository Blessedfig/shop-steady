// Run: node tests/counterjob-test.js [screenshot folder]
// Christian, Dec 26 2026: "I need the app to do the job that this is doing right now." Three kinds of counter ask that the
// chat could do and the app could not, on invented talk, books and people (real ones never go in this repo):
//   A. a whole series buried in a long talk, copies for the shelf, a day we promised, a change to an order
//   B. what is in a series, and which book has the blue cover, from the free book list
//   C. the money when a book on a paid order is swapped
//   D. all of it on the screen
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const L = require(path.join(ROOT, 'app', 'listen.js')),
  F = require(path.join(ROOT, 'app', 'findit.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const DAY = '2026-12-26';
const hear = t => L.read(t, { today: DAY, spoken: true });
const sure = r => r.items.filter(i => i.sure);

// ---------- A. what is heard ----------
const LONG =
  "Welcome in, how can I help? Hi, a couple of things. I'd love to get the entire Emberfall series. We had a set of that once. Uh-huh. Which are you up to? I've read Cinderlight, and I'm reading Emberfall now. My cousin lent it to me. Oh, and I read Ashsong. Great, I can order the set for you. We should have it here by early January. Lovely. Anything else? Are those bookmarks new? They came Monday. The dog ate my last one. No way. Every time. He eats socks too. My neighbor has a goat. A goat? It eats the fence. Did it get cold where you are? The pipes froze. We used a hair dryer. That works. It took all night. Poor you. Is it still windy? A bit. Oh, what about this globe? The stand is cracked. I could do $18 on it. Deal. Mm-hmm. Happy New Year.";
let r = hear(LONG),
  s = sure(r);
ok(s.length === 1 && s[0].title === 'Emberfall' && s[0].all, 'the one thing they asked for is the whole series, out of a long talk');
ok(s[0].read.map(x => x.t).join() === 'Cinderlight,Emberfall,Ashsong' && s[0].read.filter(x => x.now).length === 1, 'which ones they have read, and which they are on');
ok(r.needBy === '2027-01-10' && /early January/i.test(r.promise.words), 'the day we told them is the day it is due');
ok(!r.price, 'a price for something else later on is not put on the order');
ok(!r.items.some(i => /mm|new year/i.test(i.title)), '"Mm-hmm" and "Happy New Year" are not books');
r = hear("The one I'm after is called The Quiet Orchard Handbook. My aunt wants some more of those. Can you order them? Uh-huh. I'm going to get at least 3 copies for our shelf while I'm at it. It should be here in the next few weeks.");
s = sure(r);
ok(s.length === 1 && s[0].stock === 3 && s[0].qty === 1, 'three for the shelf are not three on their bill');
ok(r.needBy === '2027-01-16', 'the next few weeks is three weeks');
ok(L.missing(r).some(x => /How many of The Quiet Orchard/.test(x.ask)), '"some more" is asked back: how many');
r = hear("We need to change Dana McCoy's order. The lantern books we ordered were by the wrong writer, so swap them for the other lantern one by a different author, the one with the blue cover. We can sell those used ones here. Tell me the new total and if there's a refund.");
ok(r.who.name === 'Dana McCoy', 'a last name with a capital inside is heard whole');
ok(r.change && r.change.about === 'lantern' && r.change.color === 'blue' && r.change.otherAuthor && r.change.keepOld && !sure(r).length, 'a change to an order, not a new one: ' + JSON.stringify(r.change));
ok(!L.missing(r).length, 'and nothing already on that order is asked again');
['Do you have the other one? No, just this one. My sister ordered pizza.', 'Is there a different book by her? I love the green ones.', "Can you order Hatchet instead of Dune? It's for Pat."].forEach(t => ok(!hear(t).change, 'not a change to an order: ' + t));

// Eighteen invented talks, each scored before the reader was tuned on it (Dec 26): 29 of 75 details with the old reader,
// 46 of 75 with the new one the first time it heard them. 70 after tuning, so the count may not drop below that.
{
  const has = (r1, re) => sure(r1).find(i => re.test(i.title));
  // prettier-ignore
  const T = [
["My wife's finished Tidewatch and Saltmarsh and now she's hooked. Is there more? Yeah there's five I think. Get her the full Tidewatch set. Okay. It should be here in about two weeks. Her name's Bev Olson, 555-010-2233. Thanks.",[
 r=>has(r,/tidewatch/i),r=>(has(r,/tidewatch/i)||{}).all,r=>((has(r,/tidewatch/i)||{}).read||[]).some(x=>/saltmarsh/i.test(x.t)),r=>/2027-01-0[89]|2027-01-10/.test(r.needBy),r=>/Bev/.test(r.who.name)]],
["Do you have The Copper Garden? We sold the last one Tuesday. Oh shoot. I can get you one. And honestly let's get four extra for the shelf, those fly out of here. It'd be in by mid January. Perfect. I'm Joel, 555-010-9911.",[
 r=>has(r,/copper garden/i),r=>(has(r,/copper garden/i)||{}).stock===4,r=>(has(r,/copper garden/i)||{qty:0}).qty===1,r=>r.needBy==='2027-01-20',r=>r.who.name==='Joel']],
["So Marge O'Neil called. That puzzle book we ordered her is the wrong one. She wants the one with the red cover, by a different author. She already paid. So can we switch it and tell me what I owe her?",[
 r=>r.change,r=>/O'Neil/.test(r.who.name),r=>r.change&&r.change.color==='red',r=>r.change&&/puzzle/i.test(r.change.about),r=>r.change&&r.change.otherAuthor]],
["Hey can we change Tom Becker's order? Instead of the three Riverbend hardcovers he wants the paperbacks. He's already paid for them. What's the difference?",[
 r=>r.change,r=>/Tom Becker/.test(r.who.name),r=>r.change&&/riverbend/i.test(r.change.about)]],
["she's looking for a book her sister told her about, the cover is green and it's about beekeeping. no idea who wrote it. okay let me look. her name is ruth",[
 r=>/beekeeping/i.test(r.described),r=>/green/.test(r.described),r=>/ruth/i.test(r.who.name),r=>!sure(r).length]],
["Good to see you. How's the baby? Growing like a weed. Oh hey, my book club picked Winter Orchard. We need six. By the second week of February. No problem, I'll grab a couple for the store too. It's Nadine. You have my number. New is fine.",[
 r=>has(r,/winter orchard/i),r=>(has(r,/winter orchard/i)||{}).qty===6,r=>(has(r,/winter orchard/i)||{}).stock===2,r=>/2027-02/.test(r.needBy),r=>/Nadine/.test(r.who.name),r=>r.usedOk===false]],
["Hi there. Cold one today. It is. My grandson can't put down The Salt Road books. He's read Driftglass and he's halfway through Low Lantern. I'd like the entire series for him. Sure, we can do that. We'll have them here by late January. Wonderful. It's Phyllis Grant, 555-010-4545.",[
 r=>has(r,/salt road/i),r=>(has(r,/salt road/i)||{}).all,r=>((has(r,/salt road/i)||{}).read||[]).some(x=>/driftglass/i.test(x.t)),r=>((has(r,/salt road/i)||{}).read||[]).some(x=>/low lantern/i.test(x.t)),r=>/2027-01-31/.test(r.needBy),r=>/Phyllis/.test(r.who.name)]],
["Can you find The Goat Keeper's Almanac? I can order that in. Great, two please. You know what, I think I'd sell a few of those. I'll order five more for stock. When will it come? Should be here in ten days. Put it under Wes, 555-010-8080.",[
 r=>has(r,/goat keeper/i),r=>(has(r,/goat keeper/i)||{}).qty===2,r=>(has(r,/goat keeper/i)||{}).stock===5,r=>r.needBy==='2027-01-05',r=>/Wes/.test(r.who.name)]],
["Lynn Parker's order is messed up. We ordered the wrong Heidi. She wants the other one, the illustrated one with the yellow cover. She paid already, so figure out if we owe her.",[
 r=>r.change,r=>/Lynn Parker/.test(r.who.name),r=>r.change&&/heidi/i.test(r.change.about),r=>r.change&&r.change.color==='yellow']],
["For Greg, swap out the used copies of Night Harvest we ordered. He'd rather have new ones. What will that cost him?",[
 r=>r.change,r=>/Greg/.test(r.who.name),r=>r.change&&/night harvest/i.test(r.change.about)]],
["Do you guys have any puzzles? Yeah right over there. These are nice. My mom loves these. I'm waiting on a different one from Amazon. Did you order it already? Yeah. Okay, just this then. Thirty two fifty.",[
 r=>!r.change,r=>!sure(r).length]],
["I want to get my dad something. He loves the Harbor Light mysteries. He has the first three. So four and five. He turns seventy on January ninth. Okay, those are sixteen each. Great, I'll pay now. Carol, 555-010-1212.",[
 r=>has(r,/harbor light/i),r=>String((has(r,/harbor light/i)||{}).vols)==='4,5',r=>/2027-01-0[89]/.test(r.needBy),r=>/Carol/.test(r.who.name),r=>r.paid==='full']],
["Morning. Hey, how was your Christmas? Busy, the kids were wild. So my daughter tore through Glasswing, she got it from you guys. There's more in that series, right? Yeah, there's four I think. I'll take the rest of them then. Okay. When do you need them? No rush. It's Dana Pruitt, 555-010-3131.",[
 r=>has(r,/glasswing/i),r=>(has(r,/glasswing/i)||{}).all,r=>((has(r,/glasswing/i)||{}).read||[]).some(x=>/glasswing/i.test(x.t)),r=>/Dana/.test(r.who.name)]],
["Do you carry Pocket Birds of the Prairie? No but I can get it. How much would that be? Probably twenty. I'll do one. And we should get a couple for the shelf too. Need it before February first. Name's Hal.",[
 r=>has(r,/pocket birds/i),r=>(has(r,/pocket birds/i)||{}).qty===1,r=>(has(r,/pocket birds/i)||{}).stock===2,r=>/2027-0(1-31|2-01)/.test(r.needBy),r=>/Hal/.test(r.who.name)]],
["So on Irene's order, the hardcover of Stonecrop came in beat up. We need to switch it to a paperback. She paid thirty for it, so she'd get some back.",[
 r=>r.change,r=>/Irene/.test(r.who.name),r=>r.change&&/stonecrop/i.test(r.change.about)]],
["My nephew is into those graphic novels, uh, Moon Ferry. Could you order volumes one through three? Used is fine if it's cheaper. He's coming up on the sixteenth of January. Under Pat Lowe. My email is pat at example dot com.",[
 r=>has(r,/moon ferry/i),r=>String((has(r,/moon ferry/i)||{}).vols)==='1,2,3',r=>r.used===true||r.usedOk===true,r=>/2027-01-1[56]/.test(r.needBy),r=>/Pat/.test(r.who.name)]],
["Is it still snowing out there? A little. I'm just killing time till my appointment. Take your time. Oh I read this one, The Quiet Orchard, it was so good. Yeah people like it. Well, have a good one.",[r=>!sure(r).length,r=>!r.change]],
["I called last week about The Beekeeper's Winter and Salt and Cedar. Did they come in? Not yet. Okay, can you add Nettle Wine to that? Sure. One copy? Two. It's Gwen.",[
 r=>has(r,/nettle wine/i),r=>(has(r,/nettle wine/i)||{}).qty===2,r=>/Gwen/.test(r.who.name)]],
  ];
  let n = 0,
    all = 0;
  T.forEach(([talk, checks]) => {
    const r1 = hear(talk);
    all += checks.length;
    n += checks.filter(f => f(r1)).length;
  });
  ok(n >= 70, 'details caught in eighteen more talks: ' + n + ' of ' + all);
}

// A wrong book on an order costs more than a question (Christian's store, Dec 26). Forty-eight invented talks full of books
// that were only talked about: what nobody asked for should wait under "Also heard". 18 wrong lines before the rule. A
// phrase list only goes so far: on the last fifteen, scored before tuning, it caught none of the 6 wrong lines. Two are
// still wrong ("Deep Fog", "Safe Kitchens"), so the count may not go above that.
{
  // prettier-ignore
  const T = [
["I saw Velvet Harbor online for eleven bucks. We can't match that. No, I know, I already ordered it there. What I want from you is Cinder Lane.",["Cinder Lane"]],
["We should order Dust and Honey for the display, right? No we've got a box of it. Oh good. Hi, sorry, can I help you? Yeah, could you order The Paper Orchard? Sure.",["The Paper Orchard"]],
["Can you get Moss Kingdom? Out of print, sorry. Oh well. Then get me Fern Gate instead.",["Fern Gate"]],
["I need a gift for my aunt. She likes Agatha Finch. Okay, Death at Low Tide is a good one. No, she's got that. The Vicar's Clock? Yes, order that one please.",["The Vicar's Clock"]],
["My teacher said I need to read The Iron Shore. Do you want me to order it? No, the library has it.",[]],
["Do you want me to order Blue Thistle too? Not today. Just the Red Anvil then? Yes, just Red Anvil, please order it.",["Red Anvil"]],
["I was going to ask you to order Long Winter Road but I'm broke this month. Ha, I get it. Maybe in spring.",[]],
["Can you order six of The Night Bakery? Six? Yes, Six. For a shower.",["The Night Bakery"]],
["We ordered Stone Harbor last month and I need to return it. Okay do you have the receipt? Here. Want something else? Yeah, order me Glass Mountain.",["Glass Mountain"]],
["I want to thank you for Lemon Street, I adored it. Aw. I'd love more like it. Try Orange Grove. Hmm, what is it about? Two sisters. Nah, not for me.",[]],
["Looking for a Mother's Day thing already? Always early. She wants The Garden of Small Bells. I'll bring it in. Super.",["The Garden of Small Bells"]],
["Marcy ordered Feather Bridge from us, and she wants the audiobook instead. We don't do audio. Then cancel Feather Bridge.",[]],
["You need to watch Harbor Nine, it's so good. Is it on Netflix? I think. Okay. And I need you to order River Hours for me, that's the book.",["River Hours"]],
["Do you have Apple Winter? Right there on the shelf. Oh great, I'll take it. And can you order the next one, Pear Spring?",["Pear Spring","Apple Winter"]],
["I'd like Gravel Songs, no wait, that's the poetry one. I mean Gravel Roads. Gravel Roads, got it.",["Gravel Roads"]],
["She wants me to order Tall Ships, but we don't have room, so I said no. Smart. So nothing today.",[]],
["Give Hank a call, his copy of Owl Creek came in. Will do. Can you also order Finch Hollow for Hank?",["Finch Hollow"]],
["The kids want The Big Muddy Book. They wanted it last year too. Do you want it? If it's under twenty. It's eighteen. Okay order it.",["The Big Muddy Book"]],
["Quiet today. It is. Hey is Marble Court any good? I couldn't finish it. Oh. My sister swears by it. She can keep it. Ha. Okay I came for Low Bridge. We don't have it, I can order one. Do that.",["Low Bridge"]],
["Could you order Night Garden Rules for me? Let me see. It's forty two dollars. Oof. No, leave it.",[]],
["He needs Welding Basics for class. When does class start? The twelfth. I'd have it by the tenth. Great, order it.",["Welding Basics"]],
["I got an email that The Fifth Lantern shipped. That's from another store. Oh right, that's the one I ordered on Amazon. Sorry.",[]],
["Do you need anything ordered, Mom? I think your dad wants Trout Water. He has that one. Does he? Yes, I gave it to him. Then no.",[]],
["Can I get Copper Kettle and Silver Spoon? Copper Kettle's here, and Silver Spoon I'd order. Okay, order Silver Spoon.",["Silver Spoon","Copper Kettle"]],
["We're thinking about Winter Atlas for the book club but nobody's decided. When you know, let me know. I will.",[]],
["Last time you got me Hollow Reed and it was wonderful. Can I get another by her? She wrote Tall Reed too. Get that one.",["Tall Reed"]],
["My son wants Laser Dogs. The whole class is reading Laser Dogs. I'll order it today. Thank you!",["Laser Dogs"]],
["I'd order Bitter Lake if it were shorter. Ha. It's nine hundred pages. No way. Got anything small? This one. I'll take that.",[]],
["Someone put Quill and Ink back in the wrong spot. I'll fix it. And someone called wanting Rough Seas, did you order that? Not yet. Can you do that now? Yes.",["Rough Seas"]],
["Please order two copies of The Small Hours. Two of The Small Hours, sure. Both hardcover.",["The Small Hours"]],
["You recommended Plum Street, right? I did. I want that but on audio. We can't do that. Okay, skip it.",[]],
["I'm after a used copy of Desert Radio. I can look for one. If it's over ten I don't want it.",["Desert Radio"]],
["She said get Tin Whistle Tunes, not the piano one. Tin Whistle Tunes. Right. It's for Saturday.",["Tin Whistle Tunes"]],
["Can you order Pale Rider's Map? Sure, name? Actually hang on, let me ask my husband first. Take your time. He says no.",[]],
["Do you carry the Birchwood Tales? Not anymore. Shame. My grandma read me Birchwood Tales.",[]],
["I need two things. First is Coral Clock. Got it. Second is Tin Soldier's Wife. Okay both ordered by tonight.",["Coral Clock","Tin Soldier's Wife"]],
["He wants Deep Fog for his birthday, but his sister's getting him that one, so I need a different idea. What about Sharp Rain? Sold, order it.",["Sharp Rain"]],
["Is Ember Row the one with the dragon? Yes. My daughter would like that. Should I order one? Let me check her shelf at home and call you.",[]],
["I returned Kite Season yesterday. Yeah I saw. Can I get Kite Weather instead? Order that? Yes please.",["Kite Weather"]],
["Could you get Three Quiet Rooms by Friday? Friday's tight. Then I'd rather get it on my tablet. Okay.",[]],
["We need Safe Kitchens for the staff, I'm ordering that for us. Okay. Hi there, what can I find you? Clay for Beginners. I can order that. Please.",["Clay for Beginners"]],
["I'm looking for Morning Ferry. Aisle two. Oh, there it is. Thanks.",["Morning Ferry"]],
["A lady called about Sand Hotel. What'd she want? Just the price. She'll think about it.",[]],
["Order me Black Kettle, White Kettle. That's one book? Yes. Okay.",["Black Kettle"]],
["Your website says you have Gold Teeth. The website's wrong. Can you order it in? Four weeks. That's too long, never mind.",[]],
["I want Hearth and Stone. Hardcover? Whatever's cheaper. Paperback then. Good.",["Hearth and Stone"]],
["He asked for Bone China but he's grounded. Oh no. So no Bone China. Right. But do order Fractions Made Easy.",["Fractions Made Easy"]],
["I can't remember if I ordered Sugar Moon. Let me look. Nope, nothing here. Then order Sugar Moon please.",["Sugar Moon"]]
  ];
  const p = s => s.toLowerCase().replace(/^the | book$/g, '');
  let right = 0,
    all = 0;
  const wrong = [];
  T.forEach(([talk, want]) => {
    const got = sure(hear(talk)).map(i => p(i.title));
    all += want.length;
    right += want.filter(w => got.some(g => g.includes(p(w)))).length;
    wrong.push(...got.filter(g => !want.some(w => g.includes(p(w)))));
  });
  ok(wrong.length <= 2, 'at most two are ordered that nobody asked for: ' + (wrong.join(', ') || 'none'));
  ok(right >= 28, 'and the wanted ones still are: ' + right + ' of ' + all);
}
r = hear("Ingrid's order, the mystery one, she already has it. Can we swap that for Ashes at Noon?");
ok(r.change && !sure(r).length && r.items.some(i => /Ashes/.test(i.title)), 'a book named in a change is asked about, not ordered twice');

// ---------- B. finding it ----------
const A1 = ['Rowan Vale'],
  SETS = {
    docs: [
      { title: 'Emberfall', author_name: ['Somebody Else'] },
      { title: 'Emberfall', author_name: A1 },
      { title: 'Cinderlight and Emberfall Collection', author_name: A1 },
      { title: 'Lantern Trilogy 4 Books Collection Set by Rowan Vale (Cinderlight, Emberfall, Ashsong and Nightglass)', author_name: A1 },
      { title: 'Rowan Vale: Emberfall Journal', author_name: ['A Press'] },
    ],
  };
s = F.seriesOf(SETS.docs, ['Emberfall', 'Cinderlight']);
ok(s.author === 'Rowan Vale' && s.titles.join() === 'Cinderlight,Emberfall,Ashsong,Nightglass', 'the whole series comes out of the box set’s own title');
ok(F.booksIn('The Reed Trilogy (Reed One / Fire / Songs and Snakes)', 'X').join() === 'Reed One,Fire,Songs and Snakes', '"and" inside a title stays when slashes part them');
ok(F.booksIn('Lantern Serise, Dawn and Dusk. Set of 2 Books', 'X').includes('Dawn'), 'a badly typed set still gives its books');
s = F.seriesOf([{ title: 'Dusk - The Lanterns #2', author_name: A1 }, { title: 'Dawn - The Lanterns #1', author_name: A1 }], ['Dusk']);
ok(s.titles.join() === 'Dawn,Dusk', 'numbered books are put in order');
ok(!F.seriesOf([{ title: 'Other', author_name: ['Q'] }], ['Emberfall']), 'nothing found is said, not guessed');
const LAMPS = [
  { title: 'The lantern', author_name: ['Rowan Vale'], cover_i: 1, isbn: ['9780441013593'] },
  { title: 'The Lantern', author_name: ['Rowan Vale'], cover_i: 5, isbn: ['9780316015844'] },
  { title: 'The Lantern', author_name: ['Ida Moss'], cover_i: 2, isbn: ['9781416936473'] },
  { title: 'The Lantern', author_name: ['Hugh Pell'], cover_i: 3, isbn: ['9780064400558'] },
  { title: "The Lantern Maker's Dog", author_name: ['Bo Finch'], cover_i: 4, isbn: ['9780060254926'] },
];
let list = F.rank(LAMPS, { about: 'lantern', notIsbn: ['9780441013593'], otherAuthor: true });
ok(list.length === 3 && !list.some(b => b.author === 'Rowan Vale') && /Maker/.test(list[2].title), '"by a different author": the author they have is left out, exact titles first');
const px = (r0, g, b, n) => Array.from({ length: n }, () => [r0, g, b, 255]).flat();
ok(F.share(px(30, 90, 200, 3).concat(px(200, 40, 30, 1)), 'blue') === 0.75 && F.share(px(250, 250, 250, 2), 'white') === 1, 'how blue a cover is');
list[1].c = 0.6;
ok(F.byColor(list)[0].author === 'Hugh Pell', 'the blue cover comes first');

// ---------- C. the money ----------
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'customer-order.js'), 'utf8'), ctx);
const O = ctx.window.SSCustomerOrder,
  ord = (price, paid, status, x) => Object.assign({ item: 'The Lantern', price, paid, status: status || 'To order' }, x);
const olds = [ord(16, 16), ord(16, 16), ord(12, 12, 'Ordered', { cost: 4.3 }), ord(12, 12, 'Ordered', { cost: 4.3 })],
  rest = [ord(20, 20), ord(9.99, 9.99)];
let x = O.swapPlan(olds, rest, [12, 12, 12, 12], 5.5);
ok(x.before === 90.72 && x.after === 82.28 && x.back === 8.44 && !x.more, 'cheaper books on a paid order: owe back the difference with its tax, ' + x.back);
ok(x.loss === 8.6 && x.bought === 2, 'only the copies already bought are a loss');
x = O.swapPlan(olds, rest, [18, 18, 18, 18], 5.5);
ok(x.more === 16.88 && !x.back, 'dearer books: what they still owe, ' + x.more);
ok(Math.round(x.each.reduce((a, b) => a + b, 0) * 100) === 5600, 'what they paid moves to the new books to the cent');
x = O.swapPlan([ord(20, 5), ord(20, 5)], [], [4, 4], 5.5);
ok(x.back === 2 && !x.full, 'a deposit bigger than the new price: the rest goes back, with no tax');
x = O.swapPlan([ord(20, 0)], [], [15], 5.5);
ok(!x.back && !x.more, 'nothing paid: nothing to give back');
const folk = [
  { n: 'Dana McCoy', orders: [ord(1, 1, 'Ordered', { item: 'The Lantern (9780441013593)' }), ord(1, 1), ord(1, 1, 'Picked up')] },
  { n: 'Dana Birch', orders: [ord(1, 1)] },
  { n: 'Lee', orders: [ord(1, 1)] },
];
let who = O.findOrders(folk, 'dana mccoy', 'lanterns');
ok(who.length === 1 && who[0].orders.length === 2, 'whose order, and which books on it');
ok(O.findOrders(folk, 'Dana', 'lantern').length === 2, 'only a first name: both are offered, not guessed');
ok(!O.findOrders(folk, 'Dana Lee', 'lantern').some(p => /Birch|McCoy/.test(p.c.n)), 'a different last name is a different person');
const ask = O.swapAsk('Test Books', folk[0], 'The Lantern', { title: 'The Lantern', author: 'Ida Moss', used: true, n: 4, price: 12 }, O.swapPlan(olds, rest, [12, 12, 12, 12], 5.5));
ok(/by Ida Moss/.test(ask) && /\$82\.28 with tax instead of \$90\.72/.test(ask) && /owe you \$8\.44 back/.test(ask) && /\?$/.test(ask), 'the text asks before anything changes: ' + ask);

// ---------- D. on the screen ----------
(async () => {
  let pw;
  try {
    pw = require('playwright');
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    process.exit(fails ? 1 : 0);
  }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await ctx2.clock.install({ time: new Date(2026, 11, 26, 12) });
  await ctx2.route('https://shop.test/**', q => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.request().url()).pathname.replace(/^\/shop-steady/, '')).replace(/\/$/, '/index.html'));
    return fs.existsSync(f) ? q.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }) : q.fulfill({ status: 404, body: 'nf' });
  });
  const sent = [];
  await ctx2.route('https://openlibrary.org/**', q => {
    const u = decodeURIComponent(q.request().url());
    sent.push(u);
    q.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(/lantern/i.test(u) ? { docs: LAMPS } : SETS) });
  });
  const COVER = { 2: '#a33', 3: '#2456b8', 4: '#2456b8' };
  await ctx2.route('https://covers.openlibrary.org/**', q => {
    const id = (/id\/(\d+)/.exec(q.request().url()) || [])[1];
    q.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"><rect width="100" height="150" fill="' + (COVER[id] || '#ddd') + '"/></svg>' });
  });
  const page = await ctx2.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', z => z.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view') && window.SSFast);
  await page.evaluate(() => {
    const st = SSApp.state(),
      line = (i, n, price, x) => Object.assign({ id: 'k' + i, grp: 'g1', at: '2026-12-19', by: 'Sam', item: n, price, paid: price, status: 'To order', when: {}, contacts: [], needBy: '' }, x);
    st.tier = 'owner';
    st.inv[st.site] = ['Cinderlight', 'Emberfall', 'Ashsong', 'Nightglass'].map((t, i) => ({ t, isbn: '97804410135' + ['93', '09', '16', '23'][i], have: 0, price: 18, cost: 9, vendor: 'Penguin' }));
    SSApp.peopleData().customers[st.site].push({
      id: 'cx', n: 'Dana McCoy', phone: '555-010-1234', email: '', orders: [
        line(1, 'The Lantern (9780441013593)', 16), line(2, 'The Lantern (9780441013593)', 16),
        line(3, 'The Lantern (9780441013593), used', 12, { status: 'Ordered', cost: 4.3, orderRef: 'U1' }), line(4, 'The Lantern (9780441013593), used', 12, { status: 'Ordered', cost: 4.3, orderRef: 'U1' }),
        line(5, 'Hatchet', 20), line(6, 'Dune', 9.99, { status: 'Picked up' }),
      ],
    });
    SSApp.save(true);
    location.hash = '#/fast';
  });
  const box = page.getByLabel('What do they want'),
    txt = () => page.locator('main').innerText(),
    shot = async n => OUT && page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  await box.fill(LONG);
  await page.getByText('By Rowan Vale').waitFor();
  let t = await txt();
  ok(/Nightglass/.test(t) && /Cinderlight \(read it already\)/.test(t) && /Emberfall \(reading it now\)/.test(t) && /You told them early January/.test(t), 'screen: the whole series, what they have read, and what we told them');
  await shot('series');
  await page.getByLabel(/Cinderlight/).uncheck();
  await page.getByRole('button', { name: 'Price these' }).click();
  await page.waitForTimeout(500);
  t = await txt();
  ok(/Ashsong/.test(t) && /Nightglass/.test(t) && !/The whole series/.test(t) && !/· Cinderlight/.test(t), 'screen: each book they need is priced on its own line');
  ok(await page.evaluate(() => SSApp.state().listorders[SSApp.state().site].series.emberfall.t.length === 4), 'the store remembers that series');
  await page.getByRole('button', { name: 'Start over' }).click();

  await box.fill('Can you order Ashsong for Pat? No rush. I will also get at least 3 copies for our shelf. 555-010-7777. It is a good one. New only.');
  await page.getByText('For our shelf:').waitFor();
  t = await txt();
  ok(/3 × Ashsong/.test(t) && /Not on their bill/.test(t), 'screen: copies for the shelf are kept off the bill');
  await shot('shelf');
  await page.getByRole('button', { name: 'OK: save it and order it' }).click();
  await page.waitForTimeout(300);
  t = await txt();
  ok(/4 × Ashsong, with 3 for our shelf/.test(t), 'screen: one order to the seller covers both');
  await page.getByRole('button', { name: 'I have the order number' }).click();
  await page.getByLabel('Order number').fill('P-1');
  await page.getByLabel(/latest day/).fill('2027-01-05');
  await page.getByRole('button', { name: /it’s ordered/ }).click();
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSListOrder.ui.Q().filter(q => /Ashsong/.test(q.title)).every(q => q.placed && q.ref === 'P-1')), 'the order number marks the shelf copies ordered too');

  const SWAP = "We need to change Dana McCoy's order. The lantern books we ordered were by the wrong writer, so swap them for the other lantern one by a different author, the one with the blue cover. We can sell those used ones here. Tell me the new total and if there's a refund.";
  await page.evaluate(() => (location.hash = '#/home'));
  await page.evaluate(() => (location.hash = '#/fast'));
  await box.fill(SWAP);
  await page.getByText('Covers with the most blue are first').waitFor({ timeout: 8000 });
  t = await txt();
  ok(/Change an order/.test(t) && !/Ask before they leave/.test(t), 'screen: it knows this changes an order');
  ok(/Hugh Pell/.test(await page.locator('.coverpick').first().innerText()) && !/Rowan Vale/.test(await page.locator('.covers').innerText()), 'screen: the blue cover is first, and the author they have is gone');
  await shot('covers');
  await page.locator('.coverpick').first().click();
  await page.waitForTimeout(400);
  await page.getByLabel('Used copies').check();
  await page.getByLabel(/Our cost for each/).fill('5');
  await page.getByLabel(/Price for each/).fill('12');
  await page.waitForTimeout(100);
  t = await txt();
  ok(/New total \$81\.23 with tax|New total \$82\.28 with tax/.test(t) && /You owe them \$8\.4\d back/.test(t) && /2 copies already bought cost us \$8\.60/.test(t), 'screen: new total, what we owe, and our loss');
  await shot('swap');
  await page.getByRole('button', { name: /said yes: change the order/ }).click();
  await page.waitForTimeout(400);
  t = await txt();
  const c = () => page.evaluate(() => SSApp.peopleData().customers[SSApp.state().site].find(y => y.id === 'cx').orders);
  let o = await c();
  const gone = o.filter(y => y.status === 'Not coming'),
    fresh = o.filter(y => /Swapped for/.test(y.note || ''));
  ok(/Changed for Dana McCoy/.test(t) && gone.length === 4 && fresh.length === 4 && fresh.every(y => y.paid === 12 && y.status === 'To order'), 'the four old ones are closed, four new ones are waiting to be ordered, still paid for');
  ok(fresh[0].owe && Math.abs(fresh[0].owe.amt - 8.44) < 0.02 && gone.every(y => !y.paid && y.swap), 'what we owe stays on the list until it is given: ' + JSON.stringify(fresh[0].owe));
  ok(gone.filter(y => /put it on the shelf/.test(y.note || '')).length === 2, 'the copies already bought are marked for the shelf');
  ok(!sent.some(u => /dana|mccoy/i.test(u)), 'the customer’s name is never sent to the book list');
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await page.waitForTimeout(300);
  o = await c();
  ok(o.length === 6 && !o.some(y => y.swap), 'Undo puts the order back as it was');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing runs off the side');
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
