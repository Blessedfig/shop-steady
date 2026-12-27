// Cozy music for the game look and Opening Day (Christian, Dec 26 2026: "Stardew Valley type music for the app.
// Themed to the places"). Original tunes, written here note by note and played live by the browser (Web Audio), so
// there are no sound files to license, download or cache. Off by default; one tap turns it on (browsers only allow
// sound after a tap), and the choice is remembered on this device.
//
//   SSMusic.place('shop-C')  pick the theme for a painted set (crossfades if it's playing)
//   SSMusic.on() / set(bool) / toggle()   on/off, saved in localStorage 'ss.music'
//   SSMusic.button()         a ready-made 48px 🎵 toggle button
//
// A theme: key (MIDI root), tempo, a chord per bar, and a melody per bar written as 8 eighth-note steps.
// Melody tokens are scale degrees: 1..7 (with ' for an octave up, , for an octave down), '-' holds, '.' rests.
// Voices are small synths (music box, pluck, flute, marimba, keys, reed, bass, brush) kept quiet and soft.
(function(){
  'use strict';
  const KEY = 'ss.music';
  const MAJOR = [0,2,4,5,7,9,11], MINOR = [0,2,3,5,7,8,10], DORIAN = [0,2,3,5,7,9,10];

  // Chords are scale-degree triads/sevenths: '1' = I, '6' = vi ... '7th' adds the seventh.
  const THEMES = {
    // Out front on a snowy Main Street: music box over a soft pad, a little sleigh-bell sparkle.
    'shop-E': {name:'Snow on Main Street', root:65, scale:MAJOR, bpm:88, lead:'box', arp:'pad', bass:true, perc:'bell',
      chords:['1','5','6','4','1','5','4','1'],
      mel:['3 - 5 - 1\' - 7 6','5 - - - 2 - 3 -','1 - 3 - 6 - 5 3','4 - - - . . . .','3 - 5 - 1\' - 2\' 1\'','7 - 5 - 6 - 7 -','6 - 4 - 3 - 2 -','1 - - - . . . .']},
    // The counter: bouncy guitar plucks and marimba, the "shop's open" theme.
    'shop-C': {name:'Open for Business', root:60, scale:MAJOR, bpm:104, lead:'marimba', arp:'pluck', bass:true, perc:'shaker',
      chords:['1','6','4','5','1','6','2','5'],
      mel:['5 . 3 5 6 5 3 .','1\' . 7 6 5 - . .','6 . 4 6 1\' 6 4 .','5 - 4 - 3 - 2 -','5 . 3 5 6 5 3 .','1\' . 2\' 1\' 6 - . .','4 5 6 . 2 3 4 .','5 - - - . . . .']},
    // The reading nook: slow flute over harp, armchair-and-blanket.
    'shop-B': {name:'Reading Nook', root:67, scale:MAJOR, bpm:76, lead:'flute', arp:'harp', bass:true, perc:null,
      chords:['1M7','4M7','6m7','4M7','1M7','4M7','2m7','5'],
      mel:['3 - - 5 - - 7 -','6 - - - 4 - - -','3 - 2 - 1 - 6, -','4 - - - - - . .','3 - - 5 - - 1\' -','7 - 6 - 4 - - -','2 - 3 - 4 - 6 -','5 - - - - - . .']},
    // The back room: busy dorian marimba and a walking bass, boxes to unpack.
    'shop-D': {name:'Back Room Shuffle', root:62, scale:DORIAN, bpm:98, lead:'marimba', arp:'pluck', bass:true, perc:'shaker',
      chords:['1m7','4','1m7','4','7','4','1m7','5m7'],
      mel:['1 . 3 . 5 4 3 .','4 . 6 . 5 - . .','1 . 3 . 5 6 7 .','6 - 5 - 4 - . .','7, . 2 . 4 3 2 .','4 . 6 . 5 4 3 .','1 . 3 5 1\' - 7 .','5 - - - . . . .']},
    // Margot's high-rise office: tidy staccato keys, upbeat and orderly.
    'margot-A': {name:'Corner Office', root:58, scale:MAJOR, bpm:100, lead:'keys', arp:'pluck', bass:true, perc:'tick',
      chords:['1','3m','4','5','1','3m','4','5'],
      mel:['1 . 3 . 5 . 3 .','2 . 5 . 7 . 5 .','1\' . 6 . 4 . 6 .','5 - 7 - 2\' - . .','1\' . 7 . 6 . 5 .','3 . 5 . 7 . 5 .','6 . 1\' . 6 . 4 .','5 - - - 1 - . .']},
    // Augustus's den: fireside lounge, warm keys, brushed drums, slow swing.
    'den-A': {name:'Fireside', root:57, scale:MINOR, bpm:70, lead:'keys', arp:'pad', bass:true, perc:'brush', swing:0.18,
      chords:['1m7','4m7','7','3M7','6M7','2m7b5','5','5'],
      mel:['5 - 3 - 1 - 7, -','1 - - - . . 3 4','5 - 4 - 3 - 2 -','3 - - - . . . .','1\' - 7 - 6 - 5 -','4 - 3 - 2 - . .','7, - 2 - 4 - 6 -','5 - - - . . . .']},
    // Roscoe's strip-mall office: a sly reed tune with a sneaky bass line.
    'roscoe-A': {name:'Fine Print', root:64, scale:MINOR, bpm:86, lead:'reed', arp:'pluck', bass:true, perc:'brush', swing:0.15,
      chords:['1m','1m','4m','5','1m','6','4m','5'],
      mel:['1 . 3 . 5 - 4 3','2 - . . 1 . 7, .','4 . 6 . 1\' - 7 6','5 - . . . . . .','1 . 3 . 5 - 6 7','1\' - 7 - 6 - 5 -','4 . 3 . 2 . 1 .','7, - - - . . . .']}
  };
  const ALIAS = {'shop-A':'shop-C', 'den-B':'den-A', 'den-C':'den-A'};

  const on = () => { try { return localStorage.getItem(KEY) === 'on'; } catch(e){ return false; } };
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ctx = null, master = null, bus = null, current = null, wanted = 'shop-C', timer = null, step = 0, nextAt = 0, voiceGain = null;
  const buttons = new Set();

  function audio(){
    if (ctx && bus) return ctx;
    if (!ctx){ const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
    master = ctx.createGain(); master.gain.value = 0.28;
    // A little room: a short feedback delay, filtered, so it sounds warm instead of bare.
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000;
    const dl = ctx.createDelay(); dl.delayTime.value = 0.23; const fb = ctx.createGain(); fb.gain.value = 0.22;
    const wet = ctx.createGain(); wet.gain.value = 0.25; const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2500;
    bus = ctx.createGain();
    bus.connect(lp); lp.connect(master); lp.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(wet); wet.connect(master);
    master.connect(ctx.destination);
    return ctx;
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // ---------- voices ----------
  function env(g, t, a, peak, d, sus, rel, end){ g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sus), t + a + d); g.gain.setValueAtTime(Math.max(0.0001, peak * sus), end); g.gain.exponentialRampToValueAtTime(0.0001, end + rel); }
  function osc(type, f, t, end, out, detune){ const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune; o.connect(out); o.start(t); o.stop(end + 0.05); return o; }
  function voice(kind, m, t, len, vel){
    const f = hz(m), g = ctx.createGain(); g.connect(voiceGain); vel = vel || 1;
    const end = t + len;
    if (kind === 'box'){ env(g, t, 0.004, 0.32 * vel, 0.5, 0.01, 0.6, t + 0.5); osc('sine', f * 2, t, t + 1.2, g); const g2 = ctx.createGain(); g2.gain.value = 0.25; g2.connect(g); osc('sine', f * 6.02, t, t + 0.4, g2); }
    else if (kind === 'marimba'){ env(g, t, 0.003, 0.45 * vel, 0.25, 0.01, 0.2, t + 0.25); osc('sine', f, t, t + 0.6, g); const g2 = ctx.createGain(); g2.gain.value = 0.15; g2.connect(g); osc('sine', f * 4, t, t + 0.15, g2); }
    else if (kind === 'pluck' || kind === 'harp'){ const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(kind === 'harp' ? 3000 : 2400, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.4); lp.connect(g);
      env(g, t, 0.003, (kind === 'harp' ? 0.22 : 0.18) * vel, 0.35, 0.05, 0.4, t + 0.35); osc('triangle', f, t, t + 1, lp); osc('sawtooth', f, t, t + 0.3, lp, 4); }
    else if (kind === 'flute'){ env(g, t, 0.09, 0.3 * vel, 0.2, 0.75, 0.25, end); const o = osc('sine', f, t, end + 0.3, g); const lfo = ctx.createOscillator(); lfo.frequency.value = 5; const lg = ctx.createGain(); lg.gain.value = reduce() ? 0 : f * 0.006; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.15); lfo.stop(end + 0.3);
      const g2 = ctx.createGain(); g2.gain.value = 0.08; g2.connect(g); osc('triangle', f * 2, t, end + 0.3, g2); }
    else if (kind === 'keys'){ env(g, t, 0.005, 0.3 * vel, 0.6, 0.25, 0.3, end); osc('sine', f, t, end + 0.4, g); const g2 = ctx.createGain(); g2.gain.value = 0.3; g2.connect(g); osc('triangle', f * 2, t, end + 0.4, g2, 3); }
    else if (kind === 'reed'){ const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 2; lp.connect(g); env(g, t, 0.03, 0.12 * vel, 0.1, 0.8, 0.15, end); osc('square', f, t, end + 0.2, lp); }
    else if (kind === 'pad'){ const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(g); env(g, t, 0.4, 0.07 * vel, 0.5, 0.8, 0.8, end); osc('sawtooth', f, t, end + 0.9, lp, -6); osc('sawtooth', f, t, end + 0.9, lp, 6); }
    else if (kind === 'bass'){ const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(g); env(g, t, 0.01, 0.4 * vel, 0.3, 0.4, 0.12, end); osc('triangle', f, t, end + 0.2, lp); osc('sine', f / 2, t, end + 0.2, lp); }
  }
  let noiseBuf = null;
  function perc(kind, t, accent){
    if (!noiseBuf){ noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const g = ctx.createGain(); g.connect(voiceGain);
    if (kind === 'bell'){ if (!accent) return; env(g, t, 0.002, 0.05, 0.3, 0.01, 0.2, t + 0.3); osc('sine', 2637, t, t + 0.6, g); osc('sine', 3520, t, t + 0.4, g); return; }
    if (kind === 'tick'){ env(g, t, 0.001, accent ? 0.06 : 0.03, 0.03, 0.01, 0.02, t + 0.03); osc('square', 1800, t, t + 0.08, g); return; }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = kind === 'brush' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 'brush' ? 3000 : 7000; s.connect(f); f.connect(g);
    const v = kind === 'brush' ? (accent ? 0.1 : 0.05) : (accent ? 0.07 : 0.035);
    env(g, t, kind === 'brush' ? 0.02 : 0.003, v, kind === 'brush' ? 0.15 : 0.05, 0.01, 0.05, t + 0.06); s.start(t); s.stop(t + 0.3);
  }

  // ---------- notes from the theme ----------
  function degree(th, tok){ // "5", "1'", "6,"
    let oct = 0; tok = tok.replace(/'/g, () => { oct++; return ''; }).replace(/,/g, () => { oct--; return ''; });
    const d = +tok - 1; return th.root + 12 * (oct + Math.floor(d / 7)) + th.scale[((d % 7) + 7) % 7];
  }
  function chordNotes(th, c){ // "1", "6m7", "4M7", "2m7b5", "5": stack thirds from the scale
    const d = +c[0], seventh = /7/.test(c);
    return [0, 2, 4].concat(seventh ? [6] : []).map(k => degree(th, String(d + k)));
  }
  function bar(th, b){ return th.mel[b % th.mel.length].trim().split(/\s+/); }

  // A gentle lookahead scheduler: every 25 ms, queue the eighth-notes due in the next 150 ms.
  function tick(ahead){
    if (!ctx || !current) return;
    const th = THEMES[current], e = 60 / th.bpm / 2; // one eighth
    while (nextAt < ctx.currentTime + (ahead || 0.15)){
      const b = Math.floor(step / 8), s = step % 8, chord = chordNotes(th, th.chords[b % th.chords.length]);
      let t = nextAt + (s % 2 && th.swing ? e * th.swing : 0);
      // melody (with how long it holds)
      const toks = bar(th, b), tok = toks[s];
      if (tok && tok !== '-' && tok !== '.'){ let n = 1; while (s + n < 8 && toks[s + n] === '-') n++; voice(th.lead, degree(th, tok) + 12, t, n * e * 0.95, s === 0 ? 1 : 0.85); }
      // accompaniment
      if (th.arp === 'pad'){ if (s === 0) chord.forEach(m => voice('pad', m, t, 8 * e)); }
      else { const pat = [0, 1, 2, 1, 3 % chord.length, 1, 2, 1]; if (th.arp === 'harp' ? s % 2 === 0 || s === 7 : true) voice(th.arp, chord[pat[s] % chord.length], t, e * 1.5, 0.7); }
      if (th.bass && (s === 0 || s === 4 || (th.swing && s === 6))) voice('bass', chord[s === 4 ? 2 : 0] - 24, t, e * (s === 0 ? 3.5 : 1.8));
      if (th.perc) perc(th.perc, t, s === 0 || s === 4);
      nextAt += e; step++;
    }
  }

  function start(place){
    if (!audio()) return;
    if (ctx.state === 'suspended' && !ctx.startRendering) ctx.resume().catch(() => {});
    const th = THEMES[place] ? place : 'shop-C';
    if (current === th && timer) return;
    // Crossfade: fade the old voices out, start the new theme on a fresh voice bus.
    if (voiceGain){ const old = voiceGain; old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(() => old.disconnect(), 2500); }
    voiceGain = ctx.createGain(); voiceGain.gain.setValueAtTime(0.0001, ctx.currentTime); voiceGain.gain.setTargetAtTime(1, ctx.currentTime + 0.3, 0.5); voiceGain.connect(bus);
    current = th; step = 0; nextAt = ctx.currentTime + 0.35;
    if (!timer) timer = setInterval(tick, 25);
    paintButtons();
  }
  function stop(){
    if (timer){ clearInterval(timer); timer = null; }
    if (voiceGain && ctx){ const old = voiceGain; old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); setTimeout(() => old.disconnect(), 1500); voiceGain = null; }
    current = null; paintButtons();
  }
  function place(p){ wanted = ALIAS[p] || p; if (on() && timer) start(wanted); }
  function set(v){ try { if (v) localStorage.setItem(KEY, 'on'); else localStorage.removeItem(KEY); } catch(e){} if (v) start(wanted); else stop(); paintButtons(); }
  const toggle = () => set(!on() || !timer);
  // Browsers block sound until a tap. If music was left on, the first tap anywhere starts it again.
  const here = () => document.body.classList.contains('game') || !!document.querySelector('.play');
  const resume = e => { if (e && e.target && e.target.closest && e.target.closest('[aria-label=Music]')) return; if (on() && !timer && here()) start(wanted); };
  document.addEventListener('pointerdown', resume, {capture:true});
  document.addEventListener('keydown', resume, {capture:true});
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (timer) ctx.resume().catch(() => {}); });

  function paintButtons(){ const playing = !!timer; buttons.forEach(b => { if (!b.isConnected){ buttons.delete(b); return; }
    b.setAttribute('aria-pressed', String(playing)); b.textContent = '🎵';
    b.title = playing ? 'Music on: ' + THEMES[current].name + '. Tap to turn it off.' : 'Music off. Tap for music.'; }); }
  function button(cls){
    const b = document.createElement('button'); b.type = 'button'; b.className = cls || 'plbtn'; b.setAttribute('aria-label', 'Music');
    b.addEventListener('click', toggle); buttons.add(b); paintButtons(); return b;
  }

  // pause(): stop without changing the saved choice (leaving the game screens). resume(): pick up again if it's on.
  window.SSMusic = {place, on, set, toggle, button, pause:stop, resume:() => { if (on() && here()) start(wanted); }, themes:THEMES, playing:() => current,
    _render:{start, tick, get ctx(){ return ctx; }, set ctx(c){ ctx = c; bus = null; master = null; voiceGain = null; noiseBuf = null; current = null; }}};
})();
