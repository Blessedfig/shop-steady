#!/usr/bin/env node
// Scene lint for the comic world (Christian, Dec 4 2026): every storyboard and script passes before a picture is
// drawn, and every finished picture passes after. Rules live in _art/sets/scene-rules.json, each with its source.
//
//   node tools/scene-lint.js                 both passes, everything
//   node tools/scene-lint.js --before [id]   storyboards (_art/sets/storyboards.json), art prompts, scripts
//   node tools/scene-lint.js --after [id]    finished pictures: file, size, ART list, a signed-off QA record
//   node tools/scene-lint.js --qa <id>       print the after-drawing checklist for one picture
//   --strict  warnings fail too;  --quiet  only problems
//
// FAIL = must fix before drawing (or before shipping a picture). WARN = look at it; fine if it's the joke.
// Words inside "no ...", "not ...", "never ...", "instead of ..." and "(... )" asides that negate are ignored, so
// "closed smile, no smirk" passes.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const R = JSON.parse(fs.readFileSync(path.join(ROOT, '_art/sets/scene-rules.json'), 'utf8'));
const args = process.argv.slice(2), flag = f => args.includes(f);
const only = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--qa') || null;
const STRICT = flag('--strict'), QUIET = flag('--quiet');
const doBefore = flag('--before') || !(flag('--after') || flag('--region')), doAfter = flag('--after') || !(flag('--before') || flag('--region'));

const out = []; // {where, level, rule, msg}
const add = (where, level, rule, msg) => out.push({ where, level, rule, msg });
const rx = s => new RegExp(s, 'i');
// Drop negated phrases so "no smirk" or "not pointing" don't trip the rule they obey.
const positive = t => String(t || '')
  .replace(/\((?:[^()]*\b(?:no|not|never)\b[^()]*)\)/gi, ' ')
  .replace(/\b(?:no|not|never|instead of|rather than|without)\b[^.;:,]*/gi, ' ');

// ---------- data ----------
const SB = JSON.parse(fs.readFileSync(path.join(ROOT, '_art/sets/storyboards.json'), 'utf8')).frames;
const PROMPTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/art/guides/prompts.json'), 'utf8'));
function loadScenes() {
  const ctx = { window: {}, document: { addEventListener() {} } }; vm.createContext(ctx);
  for (const f of ['sitcom-data.js', 'sitcom-episodes.js', 'sitcom-guides.js', 'sitcom-ramp.js', 'basics-data.js', 'cues-data.js', 'counter-data.js', 'backroom-data.js', 'shift-data.js', 'find-money-learn-data.js']) {
    const p = path.join(ROOT, 'app', f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
  }
  return ctx.window.SSSitcomData || { SCENES: {}, ART: [] };
}
const SIT = loadScenes();
const castOf = id => (PROMPTS.images.find(i => i.id === id) || {}).cast || null;

// ---------- geometry (same camera math as storyboard.py) ----------
function inShot(cam, p) {
  const [[cx, cy], [tx, ty], fov] = cam; const dx = tx - cx, dy = ty - cy, L = Math.hypot(dx, dy);
  const vx = p[0] - cx, vy = p[1] - cy, depth = (vx * dx + vy * dy) / L; if (depth <= 5) return { ok: false };
  const lat = (vx * -dy + vy * dx) / L; // + is screen right
  const ang = Math.atan2(Math.abs(lat), depth) * 180 / Math.PI;
  return { ok: ang <= fov / 2 + 4, lat: lat / depth, depth };
}
const inZone = (z, p) => z && p[0] >= z.x[0] && p[0] <= z.x[1] && p[1] >= z.y[0] && p[1] <= z.y[1];

// ---------- text rules shared by storyboard people and prompt scene lines ----------
function personText(where, who, text, frame) {
  const t = positive(text);
  const pointRx = rx(`\\b(point|points|pointing|jab|jabs|jabbing|wag|wags|wagging)\\b[^.;]*?\\b(at|toward|towards)\\s+(${R.people_words})\\b`);
  if (pointRx.test(t)) add(where, 'FAIL', 'no-pointing', `${who} points at a person. Point at things; call on people with an open palm (Cues ch. 5).`);
  if (/\b(looks?|looking|stares?|staring|glances?)\s+(straight\s+)?(at|into|out at)\s+(the\s+)?(viewer|camera|reader|audience)\b/i.test(t) && !frame.fourth_wall && !/^(mentor|ref-)/.test(String(where).split(' ')[1] || ''))
    add(where, 'FAIL', 'gaze', `${who} looks at the viewer. Characters play to each other unless the frame is marked fourth_wall (cast direction).`);
  if (/\bsmirk/i.test(t) && who !== 'roscoe') add(where, 'FAIL', 'smirk', `${who} smirks. A one-sided smirk reads as contempt; tease with an eyebrow raise and a closed smile (Cues ch. 6).`);
  const nev = R.character_never[who];
  if (nev && rx(`\\b(${nev.words})`).test(t)) add(where, 'FAIL', 'in-character', `${who}: "${t.match(rx(`\\b(${nev.words})\\w*`))[0]}". ${nev.why}.`);
  if (nev && nev.warn_words && rx(`\\b(${nev.warn_words})`).test(t)) add(where, 'WARN', 'in-character', `${who}: "${t.match(rx(`\\b(${nev.warn_words})\\w*`))[0]}". ${nev.warn_why || nev.why}.`);
  const closed = rx(`(${R.closed_cues})`), warm = rx(`(${R.warm_feelings})`);
  if (closed.test(t) && warm.test(t) && !frame.joke && !(frame.jokes || []).includes(who))
    add(where, 'WARN', 'mixed-signal', `${who} shows a closed cue ("${t.match(closed)[0]}") with a warm feeling. Mixed signals read as false unless they are the joke; mark joke:true if so (Cues ch. 6).`);
  const hands = 2 * (t.match(/\b(both hands|each hand)\b/gi) || []).length +
    (t.match(/\b(one hand|other hand|left hand|right hand|free hand)\b/gi) || []).length;
  if (hands > 2) add(where, 'FAIL', 'hands', `${who} uses ${hands} hands in the blocking. Everyone has exactly two (art QA 1).`);
}

// ---------- BEFORE: storyboards ----------
function lintFrame(f) {
  const W = 'storyboard ' + f.id, S = R.sets[f.set];
  if (!S) { add(W, 'FAIL', 'set', `unknown set "${f.set}"`); return; }
  const cam = S.cams[f.cam]; if (!cam) add(W, 'FAIL', 'camera', `set ${f.set} has no camera ${f.cam}`);
  if (!f.who || !f.who.length) add(W, 'FAIL', 'blocking', 'no one in the frame');
  const all = (f.who || []).map(w => [w.does, w.feel].join(' ')).join(' ') + ' ' + (f.title || '');
  const posAll = positive(all).toLowerCase();
  for (const [thing, why] of Object.entries(S.not_here || {}))
    if (new RegExp(`\\b${thing}\\b`, 'i').test(posAll)) add(W, 'FAIL', 'set-props', `"${thing}": ${why} (locked sets).`);
  for (const c of R.continuity) if (posAll.includes(c.if) && posAll.includes(c.and)) add(W, 'FAIL', 'continuity', c.fail + ' (docs/CONTINUITY.md).');
  const xs = [];
  for (const w of f.who || []) {
    const P = `${W} / ${w.name}`;
    if (!R.cast.includes(w.name) && !R.extras.includes(w.name)) add(P, 'WARN', 'cast', `"${w.name}" is not in the cast or the extras list`);
    if (!w.feel) add(P, 'FAIL', 'feel', 'no feel line: name the emotion, then the body that shows it (art bible)');
    else if (!/[:,]/.test(w.feel)) add(P, 'WARN', 'feel', 'feel should be "emotion: posture, hands, gaze" so the body is spelled out');
    if (!w.does) add(P, 'FAIL', 'blocking', 'no does line');
    if (!Array.isArray(w.at)) add(P, 'FAIL', 'blocking', 'no position on the plan');
    personText(P, w.name, [w.does, w.feel].join('. '), f);
    if (cam && Array.isArray(w.at)) {
      const s = inShot(cam, w.at); if (!s.ok) add(P, 'FAIL', 'camera', `at ${w.at} is outside camera ${f.cam}'s view`);
      else xs.push({ name: w.name, lat: s.lat, sx: w.screen ? w.screen[0] : null });
      if (S.solid && !/\b(sits?|sitting|perched|stands?) on (the |a )?(counter|stool|ladder|stepladder|table)/i.test(w.does || ''))
        for (const [thing, b] of Object.entries(S.solid))
          if (w.at[0] > b[0] && w.at[0] < b[2] && w.at[1] > b[1] && w.at[1] < b[3]) add(P, 'FAIL', 'plan', `stands inside the ${thing} on the plan (${w.at})`);
      if (S.zones) {
        const d = positive(w.does || '');
        if (/behind the counter/i.test(d) && !inZone(S.zones.behind_counter, w.at)) add(P, 'FAIL', 'plan', `"behind the counter" but ${w.at} is not behind it on the plan`);
        if (/customer side/i.test(d) && !inZone(S.zones.customer_side, w.at)) add(P, 'FAIL', 'plan', `"customer side" but ${w.at} is not on the customer side`);
      }
    }
  }
  // Screen placement must keep the plan's left-to-right order (storyboard thumbnail vs plan).
  const placed = xs.filter(x => x.sx != null);
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
    const a = placed[i], b = placed[j];
    if (Math.abs(a.lat - b.lat) > 0.06 && Math.sign(a.lat - b.lat) !== Math.sign(a.sx - b.sx))
      add(W, 'WARN', 'placement', `${a.name} and ${b.name} swap sides between the plan and the thumbnail`);
  }
  if (f.set === 'shop' && f.cam !== 'E' && !(f.who || []).some(w => w.name === 'walt' && /mug/i.test(w.does + w.feel)) && (f.who || []).some(w => w.name === 'walt'))
    add(W, 'WARN', 'sheet', 'Walt has his mug in every store scene (cast direction); say where it is');
}

// ---------- BEFORE: art prompts ----------
function lintPrompt(img) {
  const W = 'prompt ' + img.id, t = img.prompt || '';
  for (const c of img.cast || []) if (!R.cast.includes(c)) add(W, 'WARN', 'cast', `unknown cast "${c}"`);
  if (/["“][^"”]{2,}["”]/.test(t) && /\b(sign|screen|paper|poster|label|book|card)\b[^.]*["“]/i.test(t)) add(W, 'FAIL', 'no-text', 'asks for words in the art; balloons and captions carry all words');
  const frame = SB.find(f => f.id === img.id) || {};
  // Split the scene line into stretches that each belong to one person: a stretch runs from a cast name (not a
  // possessive like "Walt's card") to the next one, so "Walt grins. Roscoe crosses his arms" judges each man alone.
  const body = t.split(/Everyone plays|Placement, left to right/)[0];
  const names = (img.cast || []).map(c => c.charAt(0).toUpperCase() + c.slice(1));
  const hits = [];
  for (const n of names) { const re = new RegExp(`\\b${n}\\b(?!['’]s)`, 'g'); let m; while ((m = re.exec(body))) { const before = body.slice(Math.max(0, m.index - 12), m.index); if (m.index === 0 || /([.;:,!?]\s*|\b(and|while|then|as|but)\s+)$/i.test(before)) hits.push([m.index, n.toLowerCase()]); } }
  hits.sort((a, b) => a[0] - b[0]);
  const segs = {};
  hits.forEach(([i, c], k) => { segs[c] = (segs[c] || '') + ' ' + body.slice(i, k + 1 < hits.length ? hits[k + 1][0] : body.length); });
  for (const [c, txt] of Object.entries(segs)) personText(W + ' / ' + c, c, txt, frame);
  const S = R.sets[img.setting === 'shop' ? 'shop' : img.setting];
  if (S) for (const [thing, why] of Object.entries(S.not_here || {}))
    if (new RegExp(`\\b${thing}\\b`, 'i').test(positive(t))) add(W, 'FAIL', 'set-props', `"${thing}": ${why}.`);
  if (/^sitcom-/.test(img.id) && img.setting === 'shop' && !SB.find(f => f.id === img.id)) add(W, 'WARN', 'storyboard', 'store picture has no storyboard frame yet (storyboard first, art bible)');
}

// ---------- BEFORE: scripts (balloons, voices, the flaw -> wisdom -> app beat) ----------
function lintScripts() {
  for (const [key, ep] of Object.entries(SIT.SCENES || {})) {
    const W = 'script ' + key; let speakers = new Set(), learn = '';
    (ep.scenes || []).forEach((s, i) => {
      const P = `${W} #${i + 1}`, say = s.say || [];
      if (say.length < 2 || say.length > 3) add(P, 'FAIL', 'gag', 'a gag is 2 or 3 balloons, punchline last');
      const cast = s.art ? castOf(s.art) : null;
      for (const [who, text] of say) {
        speakers.add(who);
        if (!R.cast.includes(who) && !R.extras.includes(who)) add(P, 'WARN', 'cast', `speaker "${who}" is not in the cast`);
        if (text.length > 80) add(P, 'FAIL', 'gag', `balloon over 80 characters (${text.length})`);
        if (/(\.\.\.|…)\s*$/.test(text)) add(P, 'FAIL', 'gag', 'balloon trails off');
        if (cast && R.cast.includes(who) && !cast.includes(who)) add(P, 'FAIL', 'continuity', `${who} speaks but is not in picture ${s.art} (cast ${cast.join(', ')})`);
        const ln = R.line_never[who];
        if (ln) {
          const hit = ln.literal ? text.includes(ln.words) : rx(`\\b(${ln.words})`).test(text);
          if (hit) add(P, ln.warn ? 'WARN' : 'FAIL', 'voice', `${who}: "${text}". ${ln.why}.`);
        }
      }
      if (!s.learn) add(P, 'WARN', 'why', 'no takeaway (learn) linking the gag to the real step');
      learn += ' ' + (s.learn || '') + ' ' + JSON.stringify(s.numbers || '');
    });
    // The beat (Christian, Dec 4): the flaw causes trouble, a mentor's wisdom names the fix, the app makes it easy.
    const crew = [...speakers].some(s => R.crew.includes(s)), mentor = [...speakers].some(s => R.mentors.includes(s));
    const app = rx(`\\b(${R.app_words})\\b`).test(learn);
    const miss = [!crew && 'flaw (no crew member on screen)', !(mentor || /\b(why|because|rule)\b/i.test(learn)) && 'wisdom (no mentor or reason)', !app && 'app (takeaway never names the app step)'].filter(Boolean);
    if (miss.length) add(W, 'WARN', 'beat', 'flaw -> wisdom -> app beat is missing: ' + miss.join('; '));
    if (key.startsWith('lesson:') && ep.roscoe && /\b(here'?s how|step \d)/i.test(JSON.stringify(ep.roscoe.cut || ''))) add(W, 'FAIL', 'voice', "Roscoe's corner-cutting side reads like a how-to");
  }
}

// ---------- REGION and culture rules (Antigo character bible, Midwest distill, Dec 4 2026) ----------
// Checks every comic balloon and takeaway, and every field a region overlay writes, for the culture rules in
// scene-rules.json "region". Also checks the overlay itself: every field it replaces must exist in the plain
// lesson, every region names its sources, and every local phrase waits for a local's OK.
function loadRegion() {
  const ctx = { window: {}, document: { addEventListener() {} }, location: { search: '?region=neutral', hash: '' }, localStorage: { getItem() { return null; }, setItem() {} }, URLSearchParams };
  vm.createContext(ctx);
  for (const f of ['basics-data.js', 'learn-data.js', 'region-data.js']) {
    const p = path.join(ROOT, 'app', f); if (fs.existsSync(p)) try { vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f }); } catch (e) { add('region ' + f, 'WARN', 'load', 'could not load: ' + e.message); }
  }
  return ctx.window;
}
function cultureText(where, text) {
  const t = String(text || ''), G = R.region || {};
  for (const [rule, g] of Object.entries(G)) {
    if (g.names) { const hit = g.names.find(n => rx(`\\b${n}\\b`).test(t)); if (hit) add(where, 'FAIL', 'culture', `"${hit}": ${g.why}.`); continue; }
    const m = t.match(rx(g.words)); if (m) add(where, g.warn ? 'WARN' : 'FAIL', 'culture', `"${m[0]}": ${g.why}.`);
  }
}
const strings = o => typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(strings) : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : [];
function lintRegion() {
  for (const [key, ep] of Object.entries(SIT.SCENES || {})) (ep.scenes || []).forEach((s, i) => {
    for (const [, text] of s.say || []) cultureText(`script ${key} #${i + 1}`, text);
    cultureText(`script ${key} #${i + 1} learn`, s.learn);
  });
  const W = loadRegion(), RG = W.SSRegion, B = W.SSBasicsData, LD = W.SSLearnData;
  if (!RG) return;
  for (const [id, reg] of Object.entries(RG.REGIONS)) {
    if (id === 'neutral') continue;
    const P = 'region ' + id;
    if (!(reg.src || []).length) add(P, 'FAIL', 'sources', 'a region must list its sources (src)');
    (reg.phrases || []).forEach(ph => { if (!ph.ok) add(P, 'WARN', 'phrase', `"${ph.say}" waits for a local's OK (never shown until ok:true)`); if (!ph.src) add(P, 'FAIL', 'phrase', `"${ph.say}" has no source`); });
    (reg.history || []).forEach(hq => { if (!hq.src || !/\d{4}/.test(hq.src)) add(P, 'FAIL', 'history', `"${hq.q}" needs a dated source`); });
    for (const [lid, o] of Object.entries(reg.lessons || {})) {
      const base = B && B.lessons[lid];
      if (!base) { add(`${P} lesson:${lid}`, 'FAIL', 'overlay', 'no such lesson in basics-data.js'); continue; }
      for (const f of Object.keys(o)) if (f !== 'addP' && !(f in base)) add(`${P} lesson:${lid}`, 'FAIL', 'overlay', `field "${f}" is not in the plain lesson, so nothing shows it`);
      for (const t of Object.keys(o.addP || {})) if (!(base.deep || []).some(d => d.t === t)) add(`${P} lesson:${lid}`, 'FAIL', 'overlay', `addP names a missing deep section "${t}"`);
      const txt = strings(o).join(' ');
      cultureText(`${P} lesson:${lid}`, txt);
      if (o.now && !/\$\d|\bcosts?\b|\bhours?\b|\bfree\b/i.test(o.now.split(/(?<=\.)\s/).slice(0, 2).join(' '))) add(`${P} lesson:${lid}`, 'WARN', 'cost-first', 'state the dollar cost in the first two sentences of "now" (distill rule 1)');
    }
    for (const [k, o] of Object.entries(reg.learn || {})) {
      if (LD && !LD[k]) add(`${P} ${k}`, 'FAIL', 'overlay', 'no such learn entry in learn-data.js');
      cultureText(`${P} ${k}`, strings(o).join(' '));
    }
    for (const [k, o] of Object.entries(reg.scenes || {})) {
      const ep = (SIT.SCENES || {})[k]; if (!ep) { add(`${P} ${k}`, 'FAIL', 'overlay', 'no such episode'); continue; }
      for (const [i, sc] of Object.entries(o)) {
        if (!ep.scenes[i]) add(`${P} ${k} #${+i + 1}`, 'FAIL', 'overlay', 'no such scene');
        for (const [, text] of sc.say || []) { cultureText(`${P} ${k} #${+i + 1}`, text); if (text.length > 80) add(`${P} ${k} #${+i + 1}`, 'FAIL', 'gag', 'balloon over 80 characters'); }
        for (const ph of reg.phrases || []) if (!ph.ok && strings(sc).join(' ').includes(ph.say)) add(`${P} ${k}`, 'FAIL', 'phrase', `uses unconfirmed phrase "${ph.say}"`);
      }
    }
  }
}

// ---------- AFTER: finished pictures ----------
function webpSize(p) {
  const b = fs.readFileSync(p); if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
  const k = b.toString('ascii', 12, 16);
  if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (k === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return null;
}
const QA_PATH = path.join(ROOT, '_art/sets/qa.json');
const QA = fs.existsSync(QA_PATH) ? JSON.parse(fs.readFileSync(QA_PATH, 'utf8')) : {};
function qaChecklist(id) {
  const f = SB.find(x => x.id === id); const lines = [`After-drawing check for ${id} (zoom to 100%, then crop each person and each hand):`];
  lines.push('- hands: every person two arms, two hands, five fingers; every held thing is in one of those hands');
  lines.push('- hand_direction: trace each hand to its shoulder; right/left hand, palm side and thumb side are possible');
  lines.push('- sheet + heights: each face, hair, outfit and prop matches the lineup; order June, Walt, Roscoe, Margot/Augustus, Sam');
  lines.push('- depth: nobody passes through furniture; people at a counter are behind it or beside it; feet on the floor');
  lines.push('- props: built and used like the real thing (scanner window and trigger, coins through the slot, cords connected)');
  lines.push('- no_text: no words, letters or numbers anywhere; no logos');
  if (f) {
    lines.push(`- set: matches set-${f.set}-${f.cam}.webp (walls, windows, doors, furniture, colors), plus the continuity log`);
    lines.push('- blocking + gaze + feel + no_pointing, per person:');
    for (const w of f.who) lines.push(`    ${w.name}: ${w.does}${w.feel ? ' | feel: ' + w.feel : ''}`);
  } else lines.push('- set, blocking, feel: no storyboard frame, so check against the scene line in prompts.json');
  lines.push(`Record it in _art/sets/qa.json as "${id}": {"date": "...", "by": "...", "passed": [${R.qa_checks.map(c => '"' + c + '"').join(', ')}]}`);
  return lines.join('\n');
}
function lintAfter() {
  const ART = SIT.ART || [];
  const ids = new Set([...SB.map(f => f.id).filter(id => fs.existsSync(path.join(ROOT, 'app/art/guides', id + '.webp'))), ...Object.keys(QA)]);
  for (const id of ids) {
    if (only && id !== only) continue;
    const W = 'picture ' + id, p = path.join(ROOT, 'app/art/guides', id + '.webp');
    if (!fs.existsSync(p)) { add(W, 'FAIL', 'file', 'no app/art/guides/' + id + '.webp'); continue; }
    const sz = webpSize(p); if (!sz || !((sz[0] === 720 && sz[1] === 480) || (sz[0] === 600 && sz[1] === 600))) add(W, 'FAIL', 'file', `size ${sz} (720x480 landscape or 600x600 square)`);
    if (/^sitcom-/.test(id) && !ART.includes(id)) add(W, 'WARN', 'file', 'not listed in ART in app/sitcom-data.js, so it shows as a script card');
    const q = QA[id];
    if (!q) add(W, 'FAIL', 'qa', 'no QA sign-off in _art/sets/qa.json. Run: node tools/scene-lint.js --qa ' + id);
    else { const miss = R.qa_checks.filter(c => !(q.passed || []).includes(c)); if (miss.length) add(W, 'FAIL', 'qa', 'QA record missing checks: ' + miss.join(', ')); }
    const st = fs.statSync(p); if (q && q.date && new Date(q.date) < new Date(st.mtime.toISOString().slice(0, 10))) add(W, 'WARN', 'qa', 'picture changed after its QA date; check it again');
  }
}

// ---------- run ----------
if (flag('--qa')) { const id = args[args.indexOf('--qa') + 1]; console.log(qaChecklist(id)); process.exit(0); }
if (flag('--region') && !flag('--before')) lintRegion();
else if (doBefore) {
  SB.filter(f => !only || f.id === only).forEach(lintFrame);
  PROMPTS.images.filter(i => (!only || i.id === only) && /^sitcom-|^mentor/.test(i.id)).forEach(lintPrompt);
  if (!only) { lintScripts(); lintRegion(); }
}

if (doAfter) lintAfter();
const fails = out.filter(o => o.level === 'FAIL'), warns = out.filter(o => o.level === 'WARN');
if (flag('--json')) console.log(JSON.stringify(out, null, 1));
else {
  for (const o of out) console.log(`${o.level}  ${o.where}  [${o.rule}]  ${o.msg}`);
  if (!QUIET || out.length) console.log(`\n${fails.length} fail, ${warns.length} warn` + (fails.length || (STRICT && warns.length) ? '' : '  (clean)'));
}
process.exit(fails.length || (STRICT && warns.length) ? 1 : 0);
