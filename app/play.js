// Opening Day (#/play): the store's setup played as a short visual-novel game (Christian, Dec 26 2026: "if I can
// onboard like a little game like this, and then I can move into using the app ... with all the information uploaded
// into it"; "we want people to do less work, not more").
//
// How it works
//   - Scenes in the painted, locked sets (art/sets). Characters step on stage one at a time, the moment they start
//     talking; whoever isn't talking dims. Standing cut-outs where we have them (art/cast), framed faces until then.
//   - Every answer is saved where the app already keeps it (store setup, team, store facts), the moment it's given.
//     Nothing lives only in the game, so the player walks straight into a filled-in app at the end.
//   - Less work: a step the app already knows (from Shopify, an earlier answer, a fact) is shown for a one-tap "keep",
//     or skipped. Every question has "Skip for now". Progress is saved, so it can be left and picked up again.
//   - "Get to know yourself" uses the owner's short personality check (A.knowMe, knowme.js) when that file is loaded.
//     Its answers stay with that owner on this device: the game only reads its result to show it.
//   - Voices: "Read aloud" uses the device's own speech for now (off by default). A line may name a recorded file
//     (voice:'art/voice/<id>.mp3'); when one exists it plays instead. Everything works with no sound at all.
//   - Keys: Enter or Space for the next line, 1-9 for choices, Esc to leave (progress kept).
(function(){
  'use strict';
  const A = window.SSApp; if (!A) return;
  const {h, toast} = A;
  const S = () => A.state();
  const site = () => A.site();
  const isOwner = () => S().tier === 'owner';
  const SETUP = () => { const s = S().setup[site().id] = S().setup[site().id] || {}; return s; };
  const P = () => { const s = SETUP(); s.play = s.play || {i:0, did:{}}; s.play.did = s.play.did || {}; return s.play; };
  const real = p => !/\(sample\)/.test(p.n);
  const ownerOnTeam = () => A.teamNow().some(p => p.tier === 'owner' && real(p) && p.n !== 'Owner');
  const helpers = () => A.teamNow().filter(p => p.tier !== 'owner' && real(p));
  const sampleName = n => /Blessed Fig|Upstairs stays|Sample/i.test(n || '') && !A.demo;
  const fact = k => { try { return A.facts && A.facts.has && A.facts.has(k) ? A.facts.get(k) : null; } catch(e){ return null; } };
  const setFact = async (k, v) => { if (!A.facts) return false; try { await A.facts.set(k, v, {source:'typed'}); return true; } catch(e){ toast(e.message); return false; } };
  const first = s => String(s || '').trim().split(/\s+/)[0];

  // ---------- the cast ----------
  const NAMES = {walt:'Walt', sam:'Sam', june:'June', margot:'Margot', augustus:'Augustus', roscoe:'Roscoe'};
  // Standing cut-outs (see-through webp, made with tools/cut-figure.py). Everyone else shows their framed face for now.
  const STAND = {margot:{ask:'art/cast/margot-ask.webp', thanks:'art/cast/margot-thanks.webp'}};

  // ---------- hours presets ----------
  const DAYS = ['mon','tue','wed','thu','fri','sat','sun'];
  const week = (open, from, to) => { const w = {}; DAYS.forEach(d => { w[d] = open.includes(d) ? [from, to] : null; }); return w; };
  const HOURS = [
    ['Tuesday to Saturday, 10 to 6', week(['tue','wed','thu','fri','sat'], '10:00', '18:00')],
    ['Monday to Saturday, 9 to 5', week(['mon','tue','wed','thu','fri','sat'], '09:00', '17:00')],
    ['Every day, 10 to 8', week(DAYS, '10:00', '20:00')]];

  // ---------- the scenes ----------
  // A step: {set, who, mood, say, pose?, ask?, when?(), voice?}. say may be a function (it reads live data).
  // ask: {kind:'text'|'choice'|'pin'|'custom', ...}. A step whose when() is false is passed over.
  const STEPS = [
    // 1. Out front
    {set:'shop-E', who:'walt', mood:'happy', say:'Well, look at that. A storefront with your name on it. Or it will be.'},
    {set:'shop-E', who:'walt', mood:'proud', id:'route', say:'I\'m Walt. I\'ve run a shop on Main Street longer than I\'ve had this mustache. So tell me: is your store already open, or are we opening a new one together?',
      ask:{kind:'choice', opts:() => [['run','My store is already open'],['new','I\'m opening a new store'],['takeover','I\'m taking over a store someone else ran']], cur:() => P().route, save:v => { P().route = v; return true; }}},
    // ---------- Playthrough 1: opening a real store (Christian, Dec 26 2026). Each chapter hands over the real screen
    // that does the work, so it ends with a plan, the paperwork in order and one launch list. Never files or pays. ----------
    // 1. Pick a field
    {set:'shop-E', who:'walt', mood:'thinking', route:'new', id:'into', say:'Good. Most of the shops that make it here started with something the owner already loved. What are you into? Books, plants, toys, tools, yarn... say it plain.',
      ask:{kind:'text', ph:'Comics and board games', max:80, val:() => P().into || '', save:v => { if (v) P().into = v; return true; }}},
    {set:'shop-E', who:'walt', mood:'happy', route:'new', id:'ntype', say:() => (P().into ? 'Love it. ' : '') + 'Which of these is closest? It picks the words the app uses and the tools that start switched on.',
      ask:{kind:'choice', opts:() => Object.entries(A.D.BUSINESS_TYPES).map(([id, t]) => [id, t.name]), cur:() => site().type,
        save:v => { const st = SETUP(); if (v !== st.type && S().mods[site().id]) delete S().mods[site().id]; st.type = v; A.fillSwitchers(); return true; }}},
    {set:'shop-E', who:'walt', mood:'proud', route:'new', id:'takes', when:() => hasView('whatittakes'), say:'Before you fall in love, see what a week of running one really looks like: hours, money, the hard parts.',
      ask:{kind:'go', view:'whatittakes', label:'What it takes'}},

    // 2. Field research
    {set:'shop-C', who:'june', mood:'happy', route:'new', say:'Hi! June. Before anyone spends a dollar, we check that people here will actually buy it. Four quick checks. Tell me what you know; "not yet" is a fine answer.'},
    {set:'shop-C', who:'june', mood:'thinking', route:'new', id:'r-rivals', say:'One: who else sells this within a 30-minute drive? Count the shops, plus the big stores that carry it.',
      ask:{kind:'choice', opts:() => [['0','Nobody nearby'],['1-2','One or two'],['3+','Three or more'],['?','Not checked yet']], cur:() => R().rivals, save:v => { R().rivals = v; return true; }}},
    {set:'shop-C', who:'june', mood:'thinking', route:'new', id:'r-town', say:'Two: how many people live within that drive? The free census map tells you in a minute.',
      ask:{kind:'choice', opts:() => [['<10k','Under 10,000'],['10-50k','10,000 to 50,000'],['50k+','Over 50,000'],['?','Not checked yet']], cur:() => R().town, save:v => { R().town = v; return true; },
        link:['Open the census map', 'https://data.census.gov/profile']}},
    {set:'shop-C', who:'june', mood:'happy', route:'new', id:'r-talks', say:'Three: talk to five people who\'d be your customers. Ask what they buy now, where, and what\'s annoying about it. How many have you talked to?',
      ask:{kind:'choice', opts:() => [['0','None yet'],['1-4','A few'],['5+','Five or more']], cur:() => R().talks, save:v => { R().talks = v; return true; }}},
    {set:'shop-C', who:'june', mood:'celebrating', route:'new', id:'r-test', say:'Four, the big one: has anyone paid you for it yet? A market table, an online listing, a preorder. Money beats "I\'d totally buy that" every time.',
      ask:{kind:'choice', opts:() => [['yes','Yes, people have paid'],['no','Not yet']], cur:() => R().test, save:v => { R().test = v; return true; }}},
    {set:'shop-C', who:'june', mood:() => researchScore() >= 3 ? 'celebrating' : 'thinking', route:'new', say:() => researchSay()},

    // 3. Where it goes
    {set:'margot-A', who:'margot', pose:'ask', route:'new', say:'Margot Vance. Now the building. Rent or buy, how big, which rooms sell and which hold stock. A lender will ask, and so will the city.'},
    {set:'margot-A', who:'margot', pose:'ask', route:'new', id:'nplace', say:() => fact('business.city') ? 'You\'re looking in ' + fact('business.city') + (fact('business.state') ? ', ' + fact('business.state') : '') + '. Still right?' : 'Which town are you looking at? Town and state, like "Antigo, WI".',
      ask:{kind:'text', ph:'Town, ST', max:60, val:() => fact('business.city') ? fact('business.city') + (fact('business.state') ? ', ' + fact('business.state') : '') : '',
        save:async v => { if (!v) return true; const m = /^\s*(.+?)\s*,\s*([A-Za-z]{2})\s*$/.exec(v); if (!m) { toast('Type it like "Antigo, WI".'); return false; }
          return (await setFact('business.city', m[1])) && (await setFact('business.state', m[2].toUpperCase())); }}},
    {set:'margot-A', who:'margot', pose:'thanks', route:'new', id:'building', when:() => hasView('building') || hasView('space'), say:'When you have a place in mind, put it in here once: rent, size, rooms. The plan and the paperwork both read from it.',
      ask:{kind:'go', view:() => hasView('building') ? 'building' : 'space', label:'Your building'}},

    // 4. What to sell first
    {set:'shop-D', who:'sam', mood:'happy', route:'new', id:'firststock', when:() => hasView('firststock'), say:'Hey, I\'m Sam! The back room is where the first order lands. Compare a few lines, test one, and order wide but shallow. Keep about a third of the money back for what sells.',
      ask:{kind:'go', view:'firststock', label:'Choosing what to sell'}},

    // 5. Money
    {set:'den-A', who:'augustus', mood:'happy', route:'new', say:'Augustus Harlan. Sit. Every shop I ever opened died or lived on one number: how long the cash lasts if sales come in slow.'},
    {set:'den-A', who:'augustus', mood:'thinking', route:'new', id:'loanready', when:() => hasView('loanready'), say:'Add up what it costs to open, where the money comes from, and what a loan would really cost you a month. This works it out with you.',
      ask:{kind:'go', view:'loanready', label:'Get loan-ready'}},
    {set:'den-A', who:'augustus', mood:'thinking', route:'new', id:'nmargin', say:'And the margin you need on what you sell. Under it, the app gives you a nudge.',
      ask:{kind:'choice', opts:() => [['0.4','40%'],['0.5','50% (most shops)'],['0.6','60%']], cur:() => { const m = fact('money.margin_target'); return m != null ? String(m) : null; },
        save:async v => setFact('money.margin_target', +v)}},
    {set:'den-A', who:'augustus', mood:'proud', route:'new', id:'nknowme', when:() => !!(A.knowMe && A.knowMe.status() !== 'done' && A.knowMe.status() !== 'skipped'),
      say:'One more thing nobody tells you. Knowing how you work matters as much as knowing the shop. Twenty quick statements, about three minutes. It stays with you on this device.',
      ask:{kind:'knowme'}},
    {set:'den-A', who:'augustus', mood:'happy', route:'new', when:() => !!(A.knowMe && A.knowMe.status() === 'done' && A.knowMe.result()), ask:{kind:'knowmeResult'},
      say:'Here\'s what I see. It\'s not a verdict, just a mirror.'},

    // 6. The plan
    {set:'margot-A', who:'margot', pose:'ask', route:'new', id:'bizplan', when:() => hasView('bizplan'), say:'Now the business plan. It already has what you told us, and it teaches each part as you fill the rest. Pick who it\'s for: a loan, an investor, or you.',
      ask:{kind:'go', view:'bizplan', label:'Business plan'}},

    // 7. Paperwork
    {set:'roscoe-A', who:'roscoe', mood:'happy', route:'new', say:'Roscoe Pell. Here\'s where people get burned: the wrong license, a missed tax account, a sign permit nobody mentioned. Not you.'},
    {set:'roscoe-A', who:'roscoe', mood:'thinking', route:'new', id:'govpath', when:() => hasView('govpath'), say:'Every form from the feds down to the city, in order, with the fee and the official page. You press Submit and you pay. I never do it for you. That\'s the rule, and it\'s a good one.',
      ask:{kind:'go', view:'govpath', label:'Start or register a business'}},
    {set:'roscoe-A', who:'roscoe', mood:'thinking', route:'new', id:'npapers', when:() => !hasView('govpath'), say:'The full paperwork guide is coming in the next update. For now I\'ll put it on your launch list so nothing slips.',
      ask:{kind:'choice', opts:() => [['ok','Put it on my list']], save:() => true}},

    // 8. Launch day
    {set:'shop-E', who:'walt', mood:'celebrating', route:'new', id:'launch', say:'Look at you. Here\'s your launch packet. What\'s done is done, and what\'s left is in order. When it\'s all ticked, you pay the fees, press Submit, and open the door.', ask:{kind:'launch'}},
    // ---------- Playthrough 2: taking over (Christian, Dec 27 2026). The hand-off game: it teaches what the last person
    // left in the app, and turns every hole into a question to ask them. It never invents an answer. With nothing left
    // (or by choice) it plays Augustus's old shop from play-story.js, labelled as made-up story notes. ----------
    {set:'shop-E', who:'walt', mood:'happy', route:'takeover', say:'Taking over? Good. Most people get a key, a handshake and a "you\'ll figure it out." You\'re getting more than that.'},
    {set:'den-A', who:'augustus', mood:'thinking', route:'takeover', id:'tsource', say:() => (STORY() ? STORY().intro + ' ' : '') + 'Whose notes do you want to learn from?',
      ask:{kind:'choice', opts:() => [['real', 'What this store left in the app' + (leftCount() ? '' : ' (nothing yet)')], ['story', 'Practice with Augustus\'s old shop (made-up notes)']],
        cur:() => P().tsrc, save:v => { P().tsrc = v; return true; }}},
    {set:'shop-C', who:'june', mood:'thinking', route:'takeover', say:() => tStory() ? 'Here\'s what Augustus left behind. These are story notes, made up for practice, not rules for your store.' : 'Here\'s everything the last person left in the app. Green is there; a circle means nobody wrote it down yet.', ask:{kind:'left'}},
    {set:'shop-D', who:'sam', mood:'happy', route:'takeover', say:() => tStory() ? 'Okay, I read these three times. They\'re actually good. Let\'s go one at a time.' : 'These are the jobs they wrote down, step by step. One at a time, so it sticks.', ask:{kind:'routines'}},
    {set:'roscoe-A', who:'roscoe', mood:'thinking', route:'takeover', say:'Who you call when it breaks. Names and roles live here. Passwords and codes never do: you get those from the last person, in person, and you change them.', ask:{kind:'contacts'}},
    {set:'den-A', who:'augustus', mood:'proud', route:'takeover', say:() => tStory() ? 'Now the holes. Every store has them. Tap one and ask me. That\'s the whole trick: ask while the person is still around.' : 'Now the holes. Nobody guesses these. Send the questions to the person who ran it while they still pick up the phone.', ask:{kind:'gaps'}},
    {set:'shop-E', who:'walt', mood:'celebrating', route:'takeover', say:'That\'s the hand-over. Here\'s your first week, one thing at a time.', ask:{kind:'tfinish'}},
    // ---------- Setting up the app for a store that's already open ----------
    {set:'shop-E', who:'walt', mood:'happy', route:'run', say:'Then let\'s set the app up around it. About ten minutes, and you can stop any time.'},

    {set:'shop-E', route:'run', who:'walt', mood:'thinking', id:'name',
      say:() => SETUP().name && !sampleName(SETUP().name) ? 'I see the sign says "' + SETUP().name + '". Keep it?' : 'First things first. What\'s the shop called?',
      ask:{kind:'text', ph:'Main Street Books', max:60, val:() => sampleName(site().name) ? '' : site().name,
        save:v => { if (!v) return false; SETUP().name = v; A.fillSwitchers(); return true; }}},
    {set:'shop-E', route:'run', who:'walt', mood:'happy', id:'type', say:'And what kind of business is it? This picks the words the app uses and which tools start switched on.',
      ask:{kind:'choice', opts:() => Object.entries(A.D.BUSINESS_TYPES).map(([id, t]) => [id, t.name]), cur:() => site().type,
        save:v => { const st = SETUP(); if (v !== st.type && S().mods[site().id]) delete S().mods[site().id]; st.type = v; A.fillSwitchers(); return true; }}},

    // 2. At the counter: the register
    {set:'shop-C', route:'run', who:'june', mood:'happy', say:'Hi! June. I do the techy stuff so you don\'t have to.'},
    {set:'shop-C', route:'run', who:'june', mood:'thinking', id:'pos', say:() => SETUP().pos === 'shopify' ? 'You told me Shopify rings up your sales. Still right?' : 'What rings up your sales? If it\'s Shopify, I can pull your products, sales and stock in by myself, so you don\'t type any of it.',
      ask:{kind:'choice', opts:() => [['shopify','Shopify'],['shopify-later','Shopify, but connect later'],['none','Something else, or nothing yet']], cur:() => SETUP().pos,
        save:v => { SETUP().pos = v; return true; }}},
    {set:'shop-C', route:'run', who:'june', mood:'celebrating', when:() => SETUP().pos === 'shopify', say:'Perfect. When we\'re done here I\'ll hand you the 2-minute connect. After that, sales and stock just show up.'},
    {set:'shop-C', route:'run', who:'june', mood:'happy', when:() => SETUP().pos === 'none', say:'No problem. The schedule, time clock, checklists and training all work without a register.'},

    // 3. You
    {set:'shop-C', route:'run', who:'walt', mood:'happy', id:'you', when:() => !ownerOnTeam(), say:'Now, who\'s the boss? Your first name, and a PIN for the store tablet. Four to six digits. You\'ll clock in with it.',
      ask:{kind:'pin', ph:'Your first name', save:async (n, pin) => { const r = await A.teamAdd({n, tier:'owner', pin, email:A.myEmail || ''}); if (r !== 'ok'){ toast(r); return false; } return true; }}},
    {set:'shop-C', route:'run', who:'walt', mood:'proud', when:() => ownerOnTeam(), say:() => 'And you\'re already on the team, ' + first((A.teamNow().filter(p => p.tier === 'owner' && real(p) && p.n !== 'Owner').pop() || {}).n) + '. Your PIN works on the store tablet.'},

    // 4. Margot's office: where and when
    {set:'margot-A', route:'run', who:'margot', pose:'ask', say:'Margot Vance. I keep things on paper so they don\'t live only in your head. Two quick ones, and then you never type them again.'},
    {set:'margot-A', route:'run', who:'margot', pose:'ask', id:'place', say:() => fact('business.city') ? 'You\'re in ' + fact('business.city') + (fact('business.state') ? ', ' + fact('business.state') : '') + '. Still right?' : 'Where is the shop? Town and state is plenty, like "Antigo, WI".',
      ask:{kind:'text', ph:'Town, ST', max:60, val:() => fact('business.city') ? fact('business.city') + (fact('business.state') ? ', ' + fact('business.state') : '') : '',
        save:async v => { const m = /^\s*(.+?)\s*,\s*([A-Za-z]{2})\s*$/.exec(v || ''); if (!m) { toast('Type it like "Antigo, WI".'); return false; }
          return (await setFact('business.city', m[1])) && (await setFact('business.state', m[2].toUpperCase())); }}},
    {set:'margot-A', route:'run', who:'margot', pose:'ask', id:'hours', say:() => fact('hours.week') ? 'I have your hours as ' + A.facts.hoursText(fact('hours.week')) + '. Keep them?' : 'When are you open? Pick one, or tell me in your own words, like "Tuesday to Saturday 10 to 6".',
      ask:{kind:'hours', save:async w => setFact('hours.week', w)}},
    {set:'margot-A', route:'run', who:'margot', pose:'thanks', say:'Your checklists, the staff handbook and the time clock all use those now. That\'s the point of writing it down once.'},

    // 5. The reading nook: your first helper
    {set:'shop-B', route:'run', who:'sam', mood:'happy', id:'helper', say:() => helpers().length ? 'Hey! I see ' + helpers().map(p => first(p.n)).join(' and ') + ' on the team already. Anyone else helping out?' : 'Hi, I\'m Sam! I\'m the new guy. Is there someone who helps you at the shop? I can save them a spot.',
      ask:{kind:'helper', save:async (n, tier, pin) => { const r = await A.teamAdd({n, tier, pin, email:''}); if (r !== 'ok'){ toast(r); return false; } return true; }}},

    // 6. The back room: the opening list
    {set:'shop-D', route:'run', who:'sam', mood:'thinking', id:'open', when:() => !!openList().length,
      say:() => 'This is the opening list I follow every morning: ' + openList().slice(0, 4).join(', ') + (openList().length > 4 ? ', and ' + (openList().length - 4) + ' more.' : '.') + ' Does that sound like your shop?',
      ask:{kind:'choice', opts:() => [['keep','Sounds right'],['later','I\'ll change it later']], save:v => { if (v === 'later') P().did.fixOpen = true; return true; }}},

    // 7. The den: money, and getting to know yourself
    {set:'den-A', route:'run', who:'augustus', mood:'happy', say:'Ah. Sit, sit. Augustus Harlan. I\'ve opened more shops than I\'ve had hot dinners, and I\'ve had a lot of hot dinners.'},
    {set:'den-A', route:'run', who:'augustus', mood:'thinking', id:'margin', say:'One number before you order a single book for a customer: what margin do you need? Under that, the app gives you a nudge.',
      ask:{kind:'choice', opts:() => [['0.4','40%'],['0.5','50% (most shops)'],['0.6','60%']], cur:() => { const m = fact('money.margin_target'); return m != null ? String(m) : null; },
        save:async v => setFact('money.margin_target', +v)}},
    {set:'den-A', route:'run', who:'augustus', mood:'proud', id:'knowme', when:() => !!(A.knowMe && A.knowMe.status() !== 'done' && A.knowMe.status() !== 'skipped'),
      say:'Now, the thing nobody tells you. Knowing how you work matters as much as knowing your shop. Twenty quick statements, about three minutes. What you answer stays with you on this device. Nobody else sees it, not even your staff.',
      ask:{kind:'knowme'}},
    {set:'den-A', route:'run', who:'augustus', mood:'happy', when:() => !!(A.knowMe && A.knowMe.status() === 'done' && A.knowMe.result()), ask:{kind:'knowmeResult'},
      say:'Here\'s what I see. It\'s not a verdict, just a mirror.'},

    // 8. Roscoe: the papers, once
    {set:'roscoe-A', route:'run', who:'roscoe', mood:'happy', say:'Roscoe Pell. I know where the lines are, and I know why you stay on the right side of them.'},
    {set:'roscoe-A', route:'run', who:'roscoe', mood:'thinking', id:'papers', say:'Got your business papers handy? Your registration, tax number, seller\'s permit. Snap them once and the app fills in the forms vendors ask for. No rush. I\'ll put it on your list.',
      ask:{kind:'choice', opts:() => [['now','Put it on my list'],['skip','I\'ll find them later']], save:v => { P().did.papers = v === 'now'; return true; }}},

    // 9. Out front, lights on
    {set:'shop-E', route:'run', who:'walt', mood:'celebrating', id:'done', say:() => 'That\'s it. ' + (site().name || 'Your shop') + ' is open for business. Everything you told us is already in the app. Here\'s what\'s left, in order:', ask:{kind:'finish'}}
  ];
  const hasView = v => !!(A.VIEWS && A.VIEWS[v] && (!A.viewOn || A.viewOn(v)));
  const R = () => { P().research = P().research || {}; return P().research; };
  const researchScore = () => { const r = R(); return (r.rivals === '0' || r.rivals === '1-2' ? 1 : 0) + (r.town && r.town !== '?' ? 1 : 0) + (r.talks === '5+' ? 1 : 0) + (r.test === 'yes' ? 1 : 0); };
  function researchSay(){ const r = R(), n = researchScore();
    if (n >= 3) return 'That\'s a real signal. ' + (r.test === 'yes' ? 'People already paid you, which beats any survey. ' : '') + 'I\'ll put the open checks on your launch list.';
    const todo = [r.rivals === '?' || !r.rivals ? 'count the shops nearby' : null, !r.town || r.town === '?' ? 'look up the town size' : null, r.talks !== '5+' ? 'talk to five customers' : null, r.test !== 'yes' ? 'get one paid test sale' : null].filter(Boolean);
    return 'Not proven yet, and that\'s normal at this stage. Before you sign a lease: ' + todo.join(', ') + '. It\'s all on your launch list.'; }
  const openList = () => { try { return (A.facts && A.facts.checklist && A.facts.checklist('open')) || []; } catch(e){ return []; } };

  // ---------- voices ----------
  const VOICE = 'ss.playvoice';
  const voiceOn = () => { try { return localStorage.getItem(VOICE) === 'on'; } catch(e){ return false; } };
  const PITCH = {walt:0.8, sam:1.1, june:1.25, margot:1.0, augustus:0.7, roscoe:0.9};
  let audio = null;
  function speak(step, text){
    if (audio){ audio.pause(); audio = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (!voiceOn()) return;
    if (step.voice){ audio = new Audio(step.voice); audio.play().catch(() => {}); return; }
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text); u.pitch = PITCH[step.who] || 1; u.rate = 1.02; speechSynthesis.speak(u);
  }

  // ---------- the stage ----------
  let root = null, stage = null, box = null, keyFn = null;
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function sprite(who, step){
    const pose = step.pose && STAND[who] && STAND[who][step.pose];
    const el = h('div',{class:'plspr' + (pose ? ' stand' : ' face'), 'data-who':who});
    if (pose) el.append(h('img',{src:pose, alt:'', decoding:'async'}));
    else el.append(h('img',{src:'art/emotes/' + who + '-' + ((typeof step.mood === 'function' ? step.mood() : step.mood) || 'happy') + '.webp', alt:'', decoding:'async'}));
    return el;
  }
  // The speaker steps on; the last speaker stays at the side, dimmed; anyone older steps off.
  function cast(step){
    const now = [...stage.querySelectorAll('.plspr')];
    let me = now.find(x => x.dataset.who === step.who);
    const fresh = sprite(step.who, step);
    if (me){ me.replaceWith(fresh); fresh.className = me.className.replace(/ (stand|face)/, '') + (fresh.className.includes('stand') ? ' stand' : ' face'); fresh.classList.remove('dim','enter'); me = fresh; }
    else { me = fresh; me.classList.add('enter'); stage.append(me); requestAnimationFrame(() => me.classList.add('in')); }
    [...stage.querySelectorAll('.plspr')].forEach(x => { if (x !== me) x.classList.add('dim'); else x.classList.add('in'); });
    const others = [...stage.querySelectorAll('.plspr')].filter(x => x !== me);
    others.slice(0, -1).forEach(x => x.remove());
    me.classList.remove('left'); others.slice(-1).forEach(x => x.classList.add('left'));
  }

  function setScene(set){
    if (root.dataset.set === set) return;
    root.dataset.set = set;
    root.style.backgroundImage = 'url("art/sets/set-' + set + '.webp")';
    if (window.SSMusic) SSMusic.place(set); // each place has its own tune (music.js), when music is on
    stage.textContent = ''; // a new room: everyone steps off
  }

  function close(){
    if (window.SSMusic){ const g = document.querySelector('.gscene'); if (g && window.SSGame && SSGame.on()) SSMusic.place(g.dataset.set); else SSMusic.pause(); }
    if ('speechSynthesis' in window) speechSynthesis.cancel(); if (audio) audio.pause();
    document.removeEventListener('keydown', onKey); if (root) root.remove(); root = null;
    document.body.classList.remove('playing');
  }
  function onKey(e){ if (keyFn) keyFn(e); }

  const skipStep = st => (st.route && st.route !== (P().route || 'run')) || (st.when && !st.when());
  function next(){ P().i++; A.save(); show(); }
  function back(){ let i = P().i - 1; while (i > 0 && skipStep(STEPS[i])) i--; P().i = Math.max(0, i); A.save(); show(); }

  function show(){
    if (!root) return;
    let i = P().i;
    while (i < STEPS.length && skipStep(STEPS[i])) i++;
    if (i >= STEPS.length) i = STEPS.length - 1;
    P().i = i;
    const step = STEPS[i], text = typeof step.say === 'function' ? step.say() : step.say;
    setScene(step.set); cast(step);
    const mine = STEPS.filter(st => !st.route || st.route === (P().route || 'run')), at = mine.indexOf(step);
    const bar = root.querySelector('.plprog i'); if (bar) bar.style.width = Math.round(100 * Math.max(0, at) / Math.max(1, mine.length - 1)) + '%';
    box.textContent = '';
    const line = h('p',{class:'plline','aria-live':'polite'});
    box.append(h('span',{class:'plname'}, NAMES[step.who] || step.who), line);
    const act = h('div',{class:'plact'});
    box.append(act);
    // Lines appear quickly letter by letter; a tap shows the whole line. Reduced motion shows it at once.
    let shown = reduce() ? text.length : 0, timer = null;
    const done = () => shown >= text.length;
    const tick = () => { shown = Math.min(text.length, shown + 2); line.textContent = text.slice(0, shown); if (!done()) timer = setTimeout(tick, 16); else ready(); };
    const finish = () => { clearTimeout(timer); shown = text.length; line.textContent = text; ready(); };
    line.addEventListener('click', () => { if (!done()) finish(); });
    speak(step, text);
    let built = false;
    function ready(){ if (built) return; built = true; buildAsk(step, act); }
    keyFn = e => {
      if (e.key === 'Escape'){ e.preventDefault(); leave(); return; }
      if (!done() && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); finish(); return; }
      const n = +e.key; const opts = act.querySelectorAll('.plopt');
      if (n >= 1 && n <= opts.length && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')){ e.preventDefault(); opts[n - 1].click(); }
    };
    if (shown >= text.length){ line.textContent = text; ready(); } else tick();
  }

  // ---------- questions ----------
  function row(...k){ return h('div',{class:'plrow'}, ...k); }
  const nextBtn = (label, fn) => h('button',{class:'btn',type:'button',onclick:fn || next}, label || 'Next ▸');
  const skipBtn = () => h('button',{class:'linkbtn',type:'button',onclick:next}, 'Skip for now');
  const busy = async (btn, fn) => { btn.disabled = true; try { if (await fn()) next(); } finally { if (root) btn.disabled = false; } };

  function buildAsk(step, act){
    const a = step.ask;
    if (!a){ const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true}); return; }
    if (a.kind === 'text'){
      const inp = h('input',{type:'text', maxlength:String(a.max || 60), placeholder:a.ph || '', value:(a.val && a.val()) || '', 'aria-label':NAMES[step.who] + ' asks'});
      const go = h('button',{class:'btn',type:'button',onclick:() => busy(go, async () => a.save(inp.value.trim()))}, inp.value ? 'Keep it ▸' : 'Next ▸');
      inp.addEventListener('input', () => { go.textContent = 'Next ▸'; });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go.click(); } });
      act.append(inp, row(go, skipBtn())); inp.focus({preventScroll:true});
    }
    else if (a.kind === 'choice'){
      const cur = a.cur && a.cur();
      const list = h('div',{class:'plopts'}, a.opts().map(([v, t], k) => h('button',{class:'plopt' + (String(cur) === String(v) ? ' cur' : ''), type:'button',
        onclick:async e => { e.currentTarget.disabled = true; if (await a.save(v)) next(); else e.currentTarget.disabled = false; }}, h('kbd',null, String(k + 1)), t, String(cur) === String(v) ? h('span',{class:'plnow'},' (now)') : null)));
      act.append(list, row(skipBtn(), a.link ? h('a',{href:a.link[1], target:'_blank', rel:'noopener'}, a.link[0] + ' ↗') : null));
      const f = list.querySelector('.cur') || list.querySelector('.plopt'); if (f) f.focus({preventScroll:true});
    }
    else if (a.kind === 'pin'){
      const n = h('input',{type:'text', maxlength:'40', autocomplete:'given-name', placeholder:a.ph, 'aria-label':'Your first name'});
      const pin = h('input',{type:'password', inputmode:'numeric', pattern:'\\d{4,6}', maxlength:'6', autocomplete:'off', placeholder:'PIN', 'aria-label':'Your PIN, 4 to 6 digits'});
      const go = h('button',{class:'btn',type:'button',onclick:() => busy(go, async () => a.save(n.value.trim(), pin.value.trim()))}, 'Next ▸');
      act.append(row(n, pin), row(go, skipBtn())); n.focus({preventScroll:true});
    }
    else if (a.kind === 'hours'){
      const cur = fact('hours.week');
      const list = h('div',{class:'plopts'},
        cur ? h('button',{class:'plopt cur',type:'button',onclick:next}, h('kbd',null,'1'), 'Keep ' + A.facts.hoursText(cur)) : null,
        HOURS.map(([t, w], k) => h('button',{class:'plopt',type:'button',onclick:async e => { e.currentTarget.disabled = true; if (await a.save(w)) next(); else e.currentTarget.disabled = false; }}, h('kbd',null, String(k + (cur ? 2 : 1))), t)));
      const say = h('input',{type:'text', maxlength:'120', placeholder:'Or say it: Tuesday to Saturday 10 to 6, closed Sunday', 'aria-label':'Your hours in your own words'});
      const go = h('button',{class:'btn ghost',type:'button',onclick:() => busy(go, async () => {
        const hit = (A.facts.parse(say.value, {}) || []).find(x => x.key === 'hours.week');
        if (!hit){ toast('I didn\'t catch the hours. Try "Monday to Friday 9 to 5".'); return false; }
        return a.save(hit.val); })}, 'Use these');
      say.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go.click(); } });
      act.append(list, row(say, go), row(skipBtn()));
      const f = list.querySelector('.plopt'); if (f) f.focus({preventScroll:true});
    }
    else if (a.kind === 'helper'){
      const n = h('input',{type:'text', maxlength:'40', placeholder:'Their first name', 'aria-label':'Their first name'});
      const lvl = h('select',{'aria-label':'Their level'}, ['staff','lead','manager'].map(t => h('option',{value:t}, A.tierName(t))));
      const pin = h('input',{type:'password', inputmode:'numeric', maxlength:'6', autocomplete:'off', placeholder:'Their PIN', 'aria-label':'Their PIN, 4 to 6 digits'});
      const go = h('button',{class:'btn',type:'button',onclick:() => busy(go, async () => a.save(n.value.trim(), lvl.value, pin.value.trim()))}, 'Add them ▸');
      act.append(row(n, lvl, pin), row(go, h('button',{class:'linkbtn',type:'button',onclick:next}, helpers().length ? 'That\'s everyone' : 'Just me for now')));
      n.focus({preventScroll:true});
    }
    else if (a.kind === 'knowme') knowme(step, act);
    else if (a.kind === 'knowmeResult'){
      const r = A.knowMe.result() || [];
      act.append(h('ul',{class:'plknow'}, r.map(x => h('li',null, h('b',null, x.name + ' (' + x.level + '): '), x.good, x.watch ? h('span',null,' Watch for: ' + x.watch) : null,
        x.hire ? h('span',{class:'small muted'},' Hire beside you: ' + x.hire + '.') : null))),
        h('p',{class:'small muted'}, '🔒 Only you see this. It stays on this device. It isn\'t shared with staff, sent to an AI or used in hiring. ',
          h('a',{href:'#/knowme', onclick:() => close()}, 'Change your answers any time'), '; the settings below follow your new answers.'));
      const sug = (A.knowMe.suggest && A.knowMe.suggest()) || [];
      if (sug.length) act.append(h('p',{class:'small'}, 'Settings that may suit you (nothing changes unless you tick it):'),
        h('div',{class:'plopts'}, sug.map(s => s.set ? h('label',{class:'plopt'}, h('input',{type:'checkbox', checked:!!s.on, onchange:e => s.set(e.target.checked)}), ' ' + s.t, h('span',{class:'small muted'}, ' ' + s.why))
          : h('p',{class:'small'}, h('a',{href:s.href, onclick:() => close()}, s.t), ' ', h('span',{class:'muted'}, s.why)))));
      const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true});
    }
    else if (a.kind === 'finish') finale(act);
    else if (a.kind === 'go') goStep(a, act);
    else if (a.kind === 'launch') launch(act);
    else if (a.kind === 'left') leftStep(act);
    else if (a.kind === 'routines') routinesStep(act);
    else if (a.kind === 'contacts') contactsStep(act);
    else if (a.kind === 'gaps') gapsStep(act);
    else if (a.kind === 'tfinish') tFinish(act);
  }

  // A chapter that hands over a real screen: open it now (the game remembers where you were), or put it on the launch list.
  const viewOf = a => typeof a.view === 'function' ? a.view() : a.view;
  const OPENED = () => { P().opened = P().opened || {}; return P().opened; };
  function goStep(a, act){
    const v = viewOf(a), seen = OPENED()[v];
    const go = h('button',{class:'btn',type:'button',onclick:() => { OPENED()[v] = true; P().i++; A.save(); close(); location.hash = '#/' + v;
      toast('Opening Day waits for you. Pick it up from Today or Settings when you\'re ready.'); }}, (seen ? 'Open ' : 'Open ') + a.label + ' ▸');
    act.append(row(go, h('button',{class:'linkbtn',type:'button',onclick:next}, seen ? 'Next' : 'Later, put it on my list')));
    go.focus({preventScroll:true});
  }
  // The launch packet: what's done, and what's left in order, each one tap away. The fees are paid on the official pages.
  function launch(act){
    P().done = true; A.save(true);
    const r = R(), items = [];
    const add = (ok, t, href, ext) => items.push(h('li',{class:ok ? 'ok' : ''}, ok ? '✓ ' : '○ ', href && !ok ? h('a',{href, onclick:ext ? null : () => close(), target:ext ? '_blank' : null, rel:ext ? 'noopener' : null}, t) : t));
    add(!!SETUP().type || !!P().into, 'Pick a field' + (P().into ? ': ' + P().into : ''));
    add(r.rivals && r.rivals !== '?', 'Count the shops that sell it nearby');
    add(r.town && r.town !== '?', 'Look up how many people live within a 30-minute drive', 'https://data.census.gov/profile', true);
    add(r.talks === '5+', 'Talk to five would-be customers');
    add(r.test === 'yes', 'Get one paid test sale');
    [['building','Put your building in once'],['firststock','Choose what to sell first'],['loanready','Work out startup money and any loan'],['bizplan','Write the business plan']]
      .forEach(([v, t]) => { if (hasView(v)) add(!!OPENED()[v], t, '#/' + v); });
    const gn = A.govpathNext ? (() => { try { return A.govpathNext(); } catch(e){ return null; } })() : undefined;
    if (hasView('govpath')) add(gn === null, gn ? 'Paperwork, next: ' + gn.t : 'Paperwork: every form in order, with fees', gn ? gn.href : '#/govpath');
    else add(false, 'Paperwork guide (coming in the next update)');
    const left = items.filter(x => !x.classList.contains('ok')).length;
    act.append(h('p',{class:'small'}, left ? left + ' left. Each fee is paid by you on the official page; nothing is filed for you.' : 'All done. Pay the fees on the official pages, press Submit, and open the door.'),
      h('ul',{class:'plleft pack'}, items));
    sandboxBox(act);
    act.append(row(h('a',{class:'btn',href:'#/home',onclick:() => close()}, 'Go to my shop ▸'), h('button',{class:'linkbtn',type:'button',onclick:() => { P().i = 0; P().done = false; A.save(); show(); }}, 'Start over')));
  }

  // ---------- Playthrough 2: what the last person left ----------
  const STORY = () => window.SSPlayStory || null;
  const tStory = () => P().tsrc === 'story' && !!STORY();
  const HBK = () => A.handbook || null;
  function realLeft(){
    const hb = HBK() ? HBK().HB() : {know:[], contacts:[]}, s = A.state(), here = s.site;
    const kh = (s.knowhow && Array.isArray(s.knowhow.items) ? s.knowhow.items : []).filter(x => x.site === here && x.status === 'ready' && (x.steps || []).length);
    const cl = part => { try { return (A.facts && A.facts.checklist && A.facts.checklist(part)) || []; } catch(e){ return []; } };
    return {
      routines:kh.map(x => ({t:x.t, steps:x.steps, why:x.why || '', href:'#/know/' + x.id})),
      know:(hb.know || []).filter(k => k.a && String(k.a).trim()),
      contacts:(hb.contacts || []).filter(c => c.name && String(c.name).trim()),
      hours:!!fact('hours.week'), open:cl('open').length, close:cl('close').length};
  }
  const leftCount = () => { const r = realLeft(); return r.routines.length + r.know.length + r.contacts.length + (r.hours ? 1 : 0) + r.open + r.close; };
  function left(){
    if (!tStory()) return realLeft();
    const st = STORY();
    return {routines:st.routines, know:[], contacts:st.contacts, hours:true, open:3, close:3, story:true};
  }
  const storyTag = () => tStory() ? h('p',{class:'small plstory'}, '📖 Story notes from ' + STORY().shop + ', made up for practice. Not rules for your store.') : '';
  function leftStep(act){
    const L = left(), item = (ok, t) => h('li',{class:ok ? 'ok' : ''}, ok ? '✓ ' : '○ ', t);
    const qs = (HBK() && HBK().KNOW_QS) || [];
    act.append(storyTag(), h('ul',{class:'plleft pack'},
      item(L.hours, 'Open hours'),
      item(L.open || L.close, 'Opening and closing lists' + (L.open || L.close ? ' (' + L.open + ' and ' + L.close + ' steps)' : '')),
      item(L.routines.length, 'How we do it here: ' + (L.routines.length ? L.routines.length + (L.routines.length === 1 ? ' job' : ' jobs') + ' written step by step' : 'no jobs written down')),
      item(L.contacts.length, 'Who to call: ' + (L.contacts.length ? L.contacts.length + (L.contacts.length === 1 ? ' name' : ' names') : 'nobody listed')),
      L.story ? null : item(L.know.length, 'Things only they knew: ' + L.know.length + ' of ' + qs.length + ' answered')));
    if (!L.story && !leftCount()) act.append(h('p',{class:'small'}, 'Nothing was left in the app. That\'s common, and it\'s fixable: the next steps turn it into questions for the person who ran it.'));
    const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true});
  }
  function routinesStep(act){
    const rs = left().routines.slice(0, 3);
    if (!rs.length){ act.append(h('p',{class:'small'}, 'No jobs were written down. Your first week, write the three you do every day: ', h('a',{href:'#/teach', onclick:() => close()}, 'Teach your store'), '.'));
      const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true}); return; }
    let k = 0;
    const one = () => {
      const r = rs[k]; act.textContent = '';
      act.append(storyTag(), h('p',{class:'small muted'}, (k + 1) + ' of ' + rs.length), h('h3',{class:'plh'}, r.t), h('ol',{class:'plleft'}, r.steps.map(t => h('li',null, t))),
        r.why ? h('p',{class:'small'}, h('b',null,'Why: '), r.why) : '');
      const b = k < rs.length - 1 ? nextBtn('Got it, next one ▸', () => { k++; one(); }) : nextBtn('Got it ▸');
      act.append(row(b, r.href ? h('a',{class:'linkbtn',href:r.href,onclick:() => close()}, 'Open it in the app') : null)); b.focus({preventScroll:true});
    };
    one();
  }
  function contactsStep(act){
    const cs = left().contacts, roles = (HBK() && HBK().CONTACT_ROLES) || [];
    const have = new Set(cs.map(c => c.role));
    act.append(storyTag(), cs.length ? h('ul',{class:'plleft'}, cs.map(c => h('li',null, h('b',null, c.role + ': '), c.name))) : h('p',{class:'small'}, 'Nobody is listed yet.'));
    const miss = tStory() ? [] : roles.filter(r => !have.has(r)).slice(0, 5);
    if (miss.length) act.append(h('p',{class:'small'}, 'Still to find out: ' + miss.join(', ') + '. ', h('a',{href:'#/handover', onclick:() => close()}, 'Add them in Hand-over')));
    const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true});
  }
  function gapsStep(act){
    if (tStory()){
      act.append(storyTag(), h('div',{class:'plopts'}, STORY().gaps.map(g => {
        const ans = h('p',{class:'small plans', hidden:true}, 'Augustus: "' + g.a + '"');
        return h('div',null, h('button',{class:'plopt',type:'button',onclick:e => { ans.hidden = false; e.currentTarget.setAttribute('aria-expanded','true'); }, 'aria-expanded':'false'}, 'Ask: ' + g.q), ans);
      })));
      const b = nextBtn(); act.append(row(b)); return;
    }
    const hb = HBK() ? HBK().HB() : {know:[]}, qs = (HBK() && HBK().KNOW_QS) || [];
    const open = qs.filter(q => !(hb.know || []).some(k => k.q === q && k.a && String(k.a).trim()));
    if (!open.length){ act.append(h('p',{class:'small'}, 'Every question already has an answer. That\'s rare. Read them in ', h('a',{href:'#/handbook', onclick:() => close()}, 'How this store runs'), '.'));
      const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true}); return; }
    const msg = 'Hi! I\'m taking over at ' + ((A.site && A.site().name) || 'the store') + '. Could you help me with a few things only you know? Short answers are perfect.\n\n' + open.map((q, k) => (k + 1) + '. ' + q).join('\n') + '\n\nThank you so much.';
    act.append(h('p',{class:'small'}, open.length + ' things nobody wrote down. Never guess these; ask:'), h('ol',{class:'plleft'}, open.map(q => h('li',null, q))),
      row(h('button',{class:'btn ghost',type:'button',onclick:async () => { try { await navigator.clipboard.writeText(msg); toast('Copied. Send it to the person who ran the store.'); } catch(e){ toast('Copy didn\'t work here. The questions are in Hand-over too.'); } }}, 'Copy the questions'),
        h('a',{class:'linkbtn',href:'#/handover', onclick:() => close()}, 'Write the answers in Hand-over')));
    const b = nextBtn(); act.append(row(b));
  }
  function tFinish(act){
    P().done = true; A.save(true);
    const st = tStory(), todo = [
      ['Read How this store runs, start to end', '#/handbook'],
      [st ? 'Write your own store\'s first three jobs (the story notes stay in the game)' : 'Write down one job they didn\'t', '#/teach'],
      ['Change every code and password the last person knew', '#/handover'],
      ['Learn three regulars\' names by Friday', null]];
    act.append(h('ol',{class:'plleft'}, todo.map(([t, href]) => h('li',null, href ? h('a',{href, onclick:() => close()}, t) : t))));
    sandboxBox(act);
    act.append(row(h('a',{class:'btn',href:'#/home',onclick:() => close()}, 'Go to my shop ▸'), h('button',{class:'linkbtn',type:'button',onclick:() => { P().i = 0; P().done = false; A.save(); show(); }}, 'Play it again')));
  }

  // ---------- Hand-off to the store sandbox ----------
  // The plan as one plain file (format sandbox-plan/1) that the sandbox game opens. It goes nowhere by itself:
  // the person saves or copies it. Their own Big Five goes in only if they tick the box (format you/1, 0-100,
  // n = worry), and never into a link. knowMe's 1-5 traits: curious=o, order=c, people=e, warmth=a, calm=100-n.
  function youScores(){
    const r = A.knowMe && A.knowMe.result && A.knowMe.result();
    if (!r) return null;
    const by = Object.fromEntries(r.map(x => [x.id, Math.round((x.score - 1) / 4 * 100)]));
    if ([by.curious, by.order, by.people, by.warmth, by.calm].some(v => typeof v !== 'number')) return null;
    return {format:'you/1', source:'own', big5:{o:by.curious, c:by.order, e:by.people, a:by.warmth, n:100 - by.calm}};
  }
  // Numbers the sandbox needs that Opening Day doesn't ask elsewhere. Typed here, kept with the game's progress.
  const SAND = () => { P().sand = P().sand || {}; return P().sand; };
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) && n >= 0 ? n : null; };
  function hoursOf(){
    const w = fact('hours.week'); if (!w || typeof w !== 'object') return {};
    const days = Object.values(w).filter(d => Array.isArray(d) && d[0] && d[1]);
    if (!days.length) return {};
    const len = d => { const [h1, m1] = d[0].split(':').map(Number), [h2, m2] = d[1].split(':').map(Number); return Math.max(0, (h2 * 60 + m2 - h1 * 60 - m1) / 60); };
    const total = days.reduce((t, d) => t + len(d), 0);
    return {daysWeek:days.length, hoursDay:Math.min(24, Math.max(1, Math.round(total / days.length * 2) / 2)), openHours:Math.round(total * 10) / 10};
  }
  // Format sandbox-plan/1, agreed with the sandbox: no name, address, city or research answers, and nothing
  // guessed; unknown numbers are left out.
  function sandboxPlan(withYou){
    const st = SETUP(), bt = (A.D && A.D.BUSINESS_TYPES) || {}, sd = SAND(), hrs = hoursOf();
    const type = st.type || fact('business.type') || null, m = fact('money.margin_target');
    const plan = {format:'sandbox-plan/1', sample:false, field:(type && bt[type] && bt[type].name) || P().into || type || null};
    const put = (k, v) => { if (v != null && v !== '') plan[k] = v; };
    put('salesYear', num(sd.salesYear));
    if (typeof m === 'number' && m > 0 && m < 1) put('cogsPct', Math.round((1 - m) * 100) / 100);
    const mon = {};
    if (num(sd.rent) != null) mon.rent = num(sd.rent);
    if (num(sd.payroll) != null) mon.payroll = num(sd.payroll);
    if (Object.keys(mon).length) plan.monthly = mon;
    put('cash', num(sd.cash));
    put('hoursDay', hrs.hoursDay); put('daysWeek', hrs.daysWeek); put('openHours', hrs.openHours);
    put('sqft', num(fact('building.sales_floor_sqft')) || num(fact('building.total_sqft')));
    if (typeof m === 'number') put('marginTarget', m);
    if (withYou){ const y = youScores(); if (y) plan.you = y; }
    return plan;
  }
  function sandboxBox(act){
    const y = youScores(), sd = SAND();
    const use = h('input',{type:'checkbox'});
    const field = (k, label, hint) => {
      const i = h('input',{type:'text', inputmode:'decimal', value:sd[k] != null ? sd[k] : '', placeholder:hint, 'aria-label':label,
        onchange:e => { sd[k] = e.target.value.trim(); A.save(); }});
      return h('label',{class:'plsandf'}, h('span',null,label), i);
    };
    const file = () => JSON.stringify(sandboxPlan(use.checked), null, 2);
    const ready = () => { if (num(sd.salesYear) != null) return true; toast('Put in a guess at a year\'s sales first. A rough one is fine.'); act.querySelector('.plsandf input').focus(); return false; };
    const save = h('button',{class:'btn ghost',type:'button',onclick:() => { if (!ready()) return;
      const url = URL.createObjectURL(new Blob([file()], {type:'application/json'}));
      const a = h('a',{href:url, download:'sandbox-plan.json'}); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000); toast('Saved sandbox-plan.json. In the sandbox, choose Open my plan.'); }}, 'Save plan for the sandbox');
    const copy = h('button',{class:'linkbtn',type:'button',onclick:async () => { if (!ready()) return;
      try { await navigator.clipboard.writeText(file()); toast('Copied. In the sandbox, choose Open my plan and paste it.'); } catch(e){ toast('Copy didn\'t work here. Use Save instead.'); } }}, 'Copy it');
    act.append(h('div',{class:'plsand'},
      h('p',null, h('b',null,'Try it before you sign anything. '), 'Take this plan into the sandbox, run a pretend year, and see what changes. Three numbers it needs (your best guess):'),
      h('div',{class:'plsandg'}, field('salesYear','Sales in a year ($)','e.g. 150000'), field('rent','Rent a month ($)','0 if you own'), field('cash','Cash on day one ($)','in the bank')),
      y ? h('label',{class:'small plsandy'}, use, ' Use my personality scores there too (off unless you tick it)') : null,
      h('p',{class:'small muted'}, 'The file has no name, address or town in it. Your hours and margin come from what you already told us.'),
      row(save, copy)));
  }

  // The owner's short personality check, one statement at a time, in the den.
  function knowme(step, act){
    const K = A.knowMe;
    const start = h('button',{class:'btn',type:'button',onclick:() => ask()}, 'Let\'s do it ▸');
    act.append(row(start, h('button',{class:'linkbtn',type:'button',onclick:() => { K.skip(); next(); }}, 'Not now')));
    start.focus({preventScroll:true});
    function ask(){
      const it = K.next(); if (!it){ next(); return; }
      const line = box.querySelector('.plline'); const total = K.items.length, at = K.items.findIndex(x => x.id === it.id) + 1;
      line.textContent = '"' + it.t + '"';
      act.textContent = '';
      act.append(h('p',{class:'small muted'}, at + ' of ' + total + ' · How much is this you?'),
        h('div',{class:'plopts scale'}, K.scale.map(([v, t]) => h('button',{class:'plopt',type:'button',onclick:() => { K.answer(it.id, v); ask(); }}, h('kbd',null, String(v)), t))),
        row(h('button',{class:'linkbtn',type:'button',onclick:() => next()}, 'Finish later')));
      const f = act.querySelector('.plopt'); if (f) f.focus({preventScroll:true});
    }
  }

  // The end: what was filled in, and the short list of what's left, each one tap away.
  function finale(act){
    const st = SETUP(); st.quick = st.quick || {}; st.quick.done = true; P().done = true; A.save(true);
    if (A.trial) try { A.trial.setupDone(); } catch(e){}
    const left = [];
    if (st.pos === 'shopify') left.push(['Connect Shopify (2 minutes)', '#/shopify']);
    if (P().did.papers) left.push(['Snap your business papers', '#/papers']);
    if (P().did.fixOpen) left.push(['Make the opening list yours', '#/checklists']);
    left.push(['Set up the store tablet', '#/start']);
    act.append(h('ol',{class:'plleft'}, left.map(([t, href]) => h('li',null, h('a',{href, onclick:() => close()}, t)))));
    sandboxBox(act);
    act.append(row(h('a',{class:'btn',href:'#/home',onclick:() => close()}, 'Go to my shop ▸'), h('button',{class:'linkbtn',type:'button',onclick:() => { P().i = 0; P().done = false; A.save(); show(); }}, 'Play it again')));
  }

  function leave(){ close(); if (location.hash.startsWith('#/play')) location.hash = '#/home'; }

  function open(){
    if (root) return;
    root = h('div',{class:'play', role:'dialog', 'aria-modal':'true', 'aria-label':'Opening Day'});
    stage = h('div',{class:'plstage','aria-hidden':'true'});
    box = h('section',{class:'plbox'});
    const vbtn = h('button',{class:'plbtn',type:'button','aria-pressed':String(voiceOn()), title:'Read lines aloud',
      onclick:() => { try { localStorage.setItem(VOICE, voiceOn() ? 'off' : 'on'); } catch(e){} vbtn.setAttribute('aria-pressed', String(voiceOn())); vbtn.textContent = voiceOn() ? '🔊' : '🔈'; if (!voiceOn() && 'speechSynthesis' in window) speechSynthesis.cancel(); }}, voiceOn() ? '🔊' : '🔈');
    const top = h('div',{class:'pltop'},
      h('span',{class:'pltitle'}, 'Opening Day'),
      h('span',{class:'plprog','aria-hidden':'true'}, h('i')),
      h('button',{class:'plbtn',type:'button',title:'Back one line',onclick:back}, '◂'),
      vbtn,
      window.SSMusic ? SSMusic.button('plbtn') : null,
      h('button',{class:'plbtn',type:'button',title:'Leave (your progress is saved)',onclick:leave}, '✕'));
    root.append(top, stage, box);
    document.body.append(root); document.body.classList.add('playing');
    document.addEventListener('keydown', onKey);
    show();
  }

  function view(v){
    if (!isOwner()){ v.append(A.needLevel('owner','Opening Day')); return; }
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'},'Set up your store'), h('h1',null,'Opening Day')),
      h('div',{class:'card'}, h('p',null,'Your store\'s setup, played as a short story with the cast. About ten minutes. Everything you answer goes straight into the app, and you can leave and come back.'),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:open}, P().i ? 'Keep playing' : 'Play'), h('a',{class:'btn ghost',href:'#/start'}, 'Plain setup instead'))));
    open();
  }

  // Leaving by the back button or a link closes the game (progress is kept).
  window.addEventListener('hashchange', () => { if (root && !location.hash.startsWith('#/play')) close(); });
  A.play = {open, steps:STEPS, sandboxPlan, youScores};
  A.register({id:'setup', name:'Setup', what:'Location name, business type and role names.', tiers:['owner'],
    views:{play:{t:'Opening Day', ic:'🎬', render:view, area:'settings', group:'This store'}}});
})();
