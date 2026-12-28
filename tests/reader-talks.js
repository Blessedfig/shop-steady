// Twenty invented counter talks for tools/score-reader.mjs. Made-up people and mostly made-up books.
// This is the exam: score with it, but tune on other talks, or the number stops meaning anything.
// want: only what a careful person would write down. items: [title, {qty, vols, all, read, stock}] in the order; no: titles
// that must not be ordered; name, by (needed or promised by, any of), used, paid, change: {about, color, author, other}.
module.exports = [
  {
    talk: "Hey, back again. Couldn't stay away? Never. So Theo finished that one you gave him, Paper Lanterns, in like two days. He's asking is there another. There's a second one, The Tin Harbor. Yes, that. Get me that. Sure thing. Is this for the school thing? No just for fun. Okay, I'll text you. You've got me in there, it's Marisol.",
    want: { items: [['The Tin Harbor', { qty: 1 }]], no: ['Paper Lanterns'], name: 'Marisol' },
  },
  {
    talk: "How much are the candles? Twelve. They smell great. I'll take this one. Do you guys do orders? We do. My sister wants, hang on, she texted me. The Lighthouse Baker. By an Orla something. And then Cold Kitchens. Just the one of each? Two of the baker one, she's giving one away. When's she want them? Her party's the twenty third of January. Okay. And you are? Vince Tallow.",
    want: { items: [['The Lighthouse Baker', { qty: 2 }], ['Cold Kitchens', { qty: 1 }]], by: ['2027-01-22', '2027-01-23'], name: 'Vince Tallow' },
  },
  {
    talk: "So I was going to get Ironwood Summer but honestly forget it, my cousin has a copy. Fair enough. What I do need is a cookbook for my son in law, the bread one, Slow Loaf. Slow Loaf, okay. He's gluten free though. Oh. Then maybe not that. Yeah scratch that. What about Rice and Fire? Perfect, do that one. I'll pay when it's here. Bettina, 555-010-6161.",
    want: { items: [['Rice and Fire', { qty: 1 }]], no: ['Ironwood Summer', 'Slow Loaf'], name: 'Bettina', paid: 'later' },
  },
  {
    talk: "My kid is obsessed with Comet Rangers. We've got up to seven at home. How many are there? Twelve so far. Okay let's do the next three. Eight, nine and ten? Yep. Brand new ones please, she's picky. Got it. A week or so. That's great. Under Farid.",
    want: { items: [['Comet Rangers', { vols: '8,9,10' }]], used: false, name: 'Farid' },
  },
  {
    talk: "Hi, um, you ordered something for my dad, Leonard Voss? Yeah, the gardening one. Right so that's the wrong edition, he wanted the big spiral bound one. Oh no. It's fine, can you trade it out? Of course. Let me see what the difference is. He paid already I think.",
    want: { items: [], change: { about: 'garden' }, name: 'Leonard Voss' },
  },
  {
    talk: "Did my book come in? What's the name? Oksana. Not yet, the truck was late, should be Thursday. No worries. While I'm here could I add another one to that? What is it? It's Midnight Ferrymen. The new one? Yeah. Okay I'll put it with the other.",
    want: { items: [['Midnight Ferrymen', { qty: 1 }]], change: null, name: 'Oksana' },
  },
  {
    talk: "I'm looking for something, I don't know the name. Okay. It had a fox on the front, orange, and it's about a girl who runs a ferry? For what age? Ten, eleven. Hmm, let me dig around. My number's 555-010-7272, ask for Judith.",
    want: { items: [], described: 'fox', name: 'Judith' },
  },
  {
    talk: "You ever read The Glass Orchard? I loved it. Same. I've read it three times. My wife hates it. Ha. Anyway just these. That's nineteen forty. Card's fine. Do you need a bag? No. Stay warm.",
    want: { items: [], no: ['The Glass Orchard'], change: null },
  },
  {
    talk: "We're doing a retirement party for a teacher and everyone's chipping in. Nice. We want fifteen copies of Chalk Dust, so everybody can sign one. Hardcover if there is one. Fifteen. When's the party? It's the last day of January. I can knock a little off for that many. Oh thank you. Put half down today? Sure. Great, it's for Lakeview school, I'm Corinne Abbott.",
    want: { items: [['Chalk Dust', { qty: 15 }]], by: ['2027-01-30', '2027-01-31'], paid: 'part', name: 'Corinne Abbott' },
  },
  {
    talk: "Those Hollow Moon books, do you have all of them? I've got two in the back, the rest I'd have to bring in. I want every one of them. There's six. Then six. She's read the first already but it was the library's so get that too. Okay, whole set. It'll be here before the end of January. Awesome. Desmond.",
    want: { items: [['Hollow Moon', { all: true }]], by: ['2027-01-30', '2027-01-31'], name: 'Desmond' },
  },
  {
    talk: "that knitting book you had in the window is it gone. yeah sold it yesterday. oh man. i can get another one it's called Loose Threads right. yes loose threads. ok one for you and honestly i'll grab a few extra because it keeps selling. how about four extra. sounds good. my name's petra 555 010 2020",
    want: { items: [['Loose Threads', { qty: 1, stock: 4 }]], name: 'petra' },
  },
  {
    talk: "Ingrid's order, the one with the mystery, she called and said her husband already bought it for her. Oh no. So can we swap that for the next one in the series, it's called Ashes at Noon. Sure, same price? Little more I think.",
    want: { items: [], change: { about: 'mystery|series|ashes' }, name: 'Ingrid' },
  },
  {
    talk: "What do you recommend for a thirteen year old? Boy or girl? Girl, she liked Winterglass and she liked The Salt Thief. Oh then Bone Lantern for sure. Is it scary? A little. Okay order that. I need it by Valentine's Day. Easy. Used is okay if it's nice. It's Yolanda Pike.",
    want: { items: [['Bone Lantern', { qty: 1 }]], no: ['Winterglass', 'The Salt Thief'], by: ['2027-02-13', '2027-02-14'], used: true, name: 'Yolanda Pike' },
  },
  {
    talk: "Can I pay you for that book now? The one coming in? Yes, The Cartographer's Aunt. Oh it hasn't been ordered yet, I was waiting on you. Order it, here's my card. Twenty two eighty. Done. I'll call when it lands. You have my cell? Yeah, Rasheed, I've got it.",
    want: { items: [["The Cartographer's Aunt", { qty: 1 }]], paid: 'full', name: 'Rasheed' },
  },
  {
    talk: "Could you get me the wool socks again, the gray ones in large? I can ask, it's a different supplier. Okay. And a book, Small Engines at Home. For yourself? My brother. He's fixing a mower. Ha. No rush on it. It's Agnes Doyle.",
    want: { items: [['Small Engines at Home', { qty: 1 }], ['socks', { qty: 1 }]], norush: true, name: 'Agnes Doyle' },
  },
  {
    talk: "We need to redo Clive's thing. What happened? He wants The Long Meadow by a different writer, not that one. The cover's supposed to be green with a horse. Okay. We already have two of the wrong ones here. I'll just put those on the shelf and sell them. What does he owe?",
    want: { items: [], change: { about: 'meadow', color: 'green', other: true }, name: 'Clive' },
  },
  {
    talk: "I'll take this one, and do you have number four of Tidal Kings? Four's out, I have three and five. I need four. I can have it Tuesday. Get it. Anything else? My niece reads those too, she's on two. Cute. So just four. Just four. Hugo.",
    want: { items: [['Tidal Kings', { vols: '4' }]], name: 'Hugo' },
  },
  {
    talk: "My mother in law wants the big print of Harvest Letters. Large print, okay. It has to be large print, she can't see the other one. That might be a couple weeks. She's here until the fifteenth of February so before that. Alright. Name? Hers is Odile, mine's Grant. I'll put it under yours. Grant Wheaton.",
    want: { items: [['Harvest Letters', { qty: 1 }]], by: ['2027-02-14', '2027-02-15'], name: 'Grant Wheaton' },
  },
  {
    talk: "Is there a third Copper Crown? There is, it's called Crown of Rust. Oh my gosh. Yeah it just came out. I need it. I've only got the first two. Want me to order it? Please. Hardcover's twenty eight. That's fine. Tomasz, 555-010-4141.",
    want: { items: [['Crown of Rust', { qty: 1 }]], name: 'Tomasz' },
  },
  {
    talk: "Snow's coming again. I heard eight inches. Ugh. You still doing the reading group? First Monday. What's the next book? Quiet Machines. Oh is that the robot one? Yeah. Do I buy it here? You can, I'm ordering a stack. Put me down for one then. You got it Beatrix.",
    want: { items: [['Quiet Machines', { qty: 1 }]], name: 'Beatrix' },
  },
];
