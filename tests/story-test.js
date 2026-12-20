// Run: node tests/story-test.js
// Story mode (game look, Dec 20 2026): the council's guardrails as checks.
//   content: facts exist, cast exists, 4-8 lines, only {store}, a "Not now" on every scene, choices open real screens,
//            no streak / blame words, owner only.
//   engine:  unknown never fires, one catch-up scene for a store with history, one unprompted scene a day,
//            nothing on a shared counter device, nothing for staff, nothing with the story switched off.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const D = require(path.join(root, 'app/story-data.js'));
const E = require(path.join(root, 'app/story.js'));
const emo = JSON.parse(fs.readFileSync(path.join(root, 'app/art/emotes/emotes.json'), 'utf8'));

// every view id registered anywhere in the app
const views = new Set(['home']);
fs.readdirSync(path.join(root, 'app')).filter(f => f.endsWith('.js')).forEach(f => {
  const s = fs.readFileSync(path.join(root, 'app', f), 'utf8');
  for (const m of s.matchAll(/views:\{([\s\S]*?)\}\}\)/g)) for (const v of m[1].matchAll(/(?:^|[,{\s])([a-z]+):\{t:/g)) views.add(v[1]);
});

const BANNED = /\b(fail(ed|ing)?|behind|streak|lost|should have|lazy|late again|you forgot)\b/i;
const ids = new Set(D.scenes.map(s => s.id));
ok(ids.size === D.scenes.length, 'scene ids are unique');
ok(D.scenes.filter(s => s.chapter === 1).length === 5, 'chapter 1 has 5 scenes');
D.scenes.forEach(s => {
  const w = s.when || {};
  ok(w.seen ? w.seen.every(id => ids.has(id)) : !!E.FACTS[w.fact], s.id + ': "when" names a real fact or real scenes');
  ok(s.lines.length >= 4 && s.lines.length <= 8, s.id + ': 4 to 8 lines');
  ok(s.cast.every(c => emo.faces[c]) && s.lines.every(l => s.cast.includes(l.who) && emo.moods.includes(l.mood)), s.id + ': cast and moods exist in the emote set');
  const text = s.lines.map(l => l.text).join(' ') + ' ' + s.choices.map(c => c.label).join(' ');
  ok(!/\{(?!store\})[^}]*\}/.test(text), s.id + ': no placeholder but {store} (no customer or staff names)');
  ok(!BANNED.test(text), s.id + ': no streak or blame words');
  ok(s.choices.some(c => c.go === null && /not now/i.test(c.label)), s.id + ': has a "Not now"');
  ok(s.choices.length >= 2 && s.choices.length <= 3, s.id + ': 2 or 3 choices');
  ok(s.choices.every(c => c.go === null || c.go === '@order' || views.has(c.go)), s.id + ': every choice opens a real screen');
  ok(s.audience === 'owner', s.id + ': owner only for now');
  ok(Object.keys(s).every(k => ['id','chapter','order','t','audience','priority','job','when','cast','lines','choices'].includes(k)), s.id + ': no fields that change data');
});

// ---------- facts ----------
const now = Date.parse('2026-12-20T12:00:00'), site = 'main';
const day = n => E.isoDay(now - n * 86400000);
const C = extra => Object.assign({site, now, openLen:3, quickHidden:false}, extra || {});
let f = E.facts({}, C({openLen:0}));
ok(f['checklist.open_done_days'] === null, 'no checklist data: opening days is unknown, not 0');
ok(f['setup.done'] === false && f['orders.paid_count'] === 0, 'empty store: setup not done, no paid orders');
const s1 = {setup:{main:{quick:{done:true}}}, shifts:{v:1, checks:{['main:' + day(0)]:{open0:1, open1:1, open2:1}, ['main:' + day(1)]:{open0:1, open1:1}, ['main:' + day(3)]:{open0:1, open1:1, open2:1}, ['main:' + day(20)]:{open0:1, open1:1, open2:1}, ['other:' + day(2)]:{open0:1, open1:1, open2:1}}}};
f = E.facts(s1, C());
ok(f['setup.done'] === true, 'quick start done counts as set up');
ok(f['checklist.open_done_days'] === 2, 'counts only full openings, this store, last 14 days (got ' + f['checklist.open_done_days'] + ')');
ok(E.facts({}, C({quickHidden:true}))['setup.done'] === true, '"I\'m already set up" counts as set up');
const s2 = {people:{customers:{main:[{orders:[{paid:0, at:'2026-12-01'}, {paid:12.5, at:'2026-12-05'}]}], other:[{orders:[{paid:9}]}]}}, wants:{list:[{site:'main', paid:true, paidAt:'2026-12-02'}, {site:'main', paid:true, status:'declined'}]}};
ok(E.facts(s2, C())['orders.paid_count'] === 2, 'paid orders from Customers and Order a book, this store, not declined');
ok(E.paidOrders(s2, site)[0].where === 'wantbook', 'the first paid order opens the screen it lives on');

// ---------- engine ----------
const owner = {tier:'owner', shared:false, quiet:false, now};
const all = {'setup.done':true, 'checklist.open_done_days':5, 'orders.paid_count':1};
let r = E.pick(all, [], owner);
ok(r && r.scene.id === 'ch1-a-book-we-dont-have' && r.backfill.length === 3, 'store with history: one catch-up scene (the special order), 3 filed as caught up');
ok(E.pick({'setup.done':false, 'checklist.open_done_days':null, 'orders.paid_count':0}, [], owner) === null, 'unknown and false facts fire nothing');
ok(E.pick(all, [], Object.assign({}, owner, {tier:'manager'})) === null, 'no scenes for anyone but the owner');
ok(E.pick(all, [], Object.assign({}, owner, {shared:true})) === null, 'no scenes on a shared counter device');
ok(E.pick(all, [], Object.assign({}, owner, {quiet:true})) === null, 'no scenes with the story switched off');
const today = E.isoDay(now);
const log1 = [{id:'ch1-open-for-business', st:'shown', day:today}];
r = E.pick(all, log1, owner);
ok(r && r.scene.id === 'ch1-a-book-we-dont-have', 'after one scene today, only a scene about something just done may follow');
ok(E.pick({'setup.done':true, 'checklist.open_done_days':5, 'orders.paid_count':0}, log1, owner) === null, 'one unprompted scene a day');
const log3 = [0, 1, 2].map(i => ({id:'x' + i, st:'shown', day:today}));
ok(E.pick(all, log3, owner) === null, 'never more than 3 scenes a day');
const seen4 = ['ch1-open-for-business','ch1-before-the-bell','ch1-a-book-we-dont-have','ch1-getting-the-hang'].map(id => ({id, st:'caughtup', day:'2026-12-01'}));
r = E.pick(all, seen4, owner);
ok(r && r.scene.id === 'ch1-finding-your-feet', 'chapter end plays once the other four are seen or caught up');
ok(E.chapterOf(seen4) === 1 && E.chapterOf(seen4.concat({id:'ch1-finding-your-feet'})) === 2, 'chapter comes from the log');
ok(E.fill('{store} is set up.', {store:'The Blessed Fig Tree'}) === 'The Blessed Fig Tree is set up.' && E.fill('{store}', {}) === 'The store', '{store} has a fallback');

// ---------- wiring ----------
const html = fs.readFileSync(path.join(root, 'app/index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'app/sw.js'), 'utf8');
ok(html.indexOf('story-data.js') > html.indexOf('game.js') && html.indexOf('story.js') > html.indexOf('story-data.js'), 'index.html loads story files after game.js');
ok(sw.includes("'./story-data.js'") && sw.includes("'./story.js'"), 'story files work offline (service worker)');
ok(/game-quiet/.test(fs.readFileSync(path.join(root, 'app/game.js'), 'utf8')), 'Look menu has "Game, story off"');

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
