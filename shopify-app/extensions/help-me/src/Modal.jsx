// "Help me" inside Shopify POS. Christian, Dec 20 2026: "Can it highlight them to press? And give an audio rundown of
// what to do next if stuck with a voice command? 'Order book for guest, gift card, checkout, look up, etc'".
// What Shopify allows: an app can't draw over Shopify's own screens, and POS apps can't use the microphone or play
// speech. So: staff tap the box and press the 🎤 on the iPad keyboard to SAY what they need (or tap a big button); each
// step shows a picture of the POS screen with the button circled, what to tap, and "I'm stuck" tips. Read-aloud uses
// the iPad's own Speak Screen (two-finger swipe down), which reads this screen. Every start/stuck/done is counted
// (no names) for the owner's "Where people get stuck" map.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { DoIt, DOABLE } from './DoIt.jsx';
import { call } from '../../../shared/api.js';
import P from '../../../../app/posguide-data.js';

export default async () => { render(<Modal />, document.body); };

const ART = 'https://blessedfig.github.io/shop-steady/app/';
const QUICK = ['checkout', 'giftcard', 'return', 'lookup', 'order', 'exchange', 'discount', 'remove'];
// Pick up where you left off (Dec 26): closing Help me to tap Shopify's own buttons used to lose your place. The guide
// and step are kept on this iPad for 10 minutes and reopen there.
const KEEP_MS = 10 * 60 * 1000;

function Modal() {
  const [text, setText] = useState('');
  const [g, setG] = useState(null);
  const [i, setI] = useState(0);
  const [stuck, setStuck] = useState(false);
  const [miss, setMiss] = useState('');
  const [guess, setGuess] = useState([]);
  const [tile, setTile] = useState('');
  const [run] = useState(() => 'p' + Date.now().toString(36));
  const [doit, setDoit] = useState(''); // a job Help me does itself (gift card, discount, find + add, custom item)
  const lastTap = useRef(0);
  // one tap counts once: a quick double tap on Next skipped a step, and on Done counted it twice
  const once = fn => () => { const t = Date.now(); if (t - lastTap.current < 400) return; lastTap.current = t; fn(); };
  useEffect(() => {
    shopify.storage.get('helpme').then(k => {
      if (!k || !k.g || Date.now() - k.at > KEEP_MS) return;
      const q = P.guideById(k.g); if (!q) return;
      setG(q); setI(Math.min(k.i || 0, P.stepsFor(q, false).length - 1));
    }).catch(() => {});
  }, []);
  const keep = (gg, ii) => { shopify.storage.set('helpme', gg ? { g: gg.id, i: ii, at: Date.now() } : null).catch(() => {}); };
  // close Help me and leave the next tap on screen for a few seconds, then reopen here
  const goDo = st => { keep(g, i); shopify.toast.show('Now: ' + st.do.split('. ')[0].slice(0, 120)); try { window.close(); } catch (e) { /* the clerk closes it */ } };
  const token = () => shopify.session.getSessionToken();
  const log = (k, s) => { if (g || k === 'start') call(token, { action: 'guide-ev', g: (g && g.id) || s, s: k === 'start' ? '' : s, k, d: run }); };
  function open(id) {
    const m = typeof id === 'string' && P.guideById(id) ? { guide: P.guideById(id), tile: (P.guideById(id) || {}).tile || '' } : P.matchCommand(text);
    if (!m) {
      setTile('');
      const gs = P.guessCommands(text, 3); setGuess(gs);
      setMiss(gs.length ? 'Did you mean one of these?' : 'Didn\'t catch that. Say what the customer wants, like "ring them up", "money back" or "do we have it", or tap one below.');
      call(token, { action: 'guide-ev', g: 'miss', s: String(text).slice(0, 80), k: 'miss', d: run });
      return;
    }
    setMiss(''); setGuess([]); setStuck(false); setI(0); setTile(m.tile || '');
    if (m.guide) {
      setG(m.guide); keep(m.guide, 0); setDoit(DOABLE[m.guide.id] ? m.guide.id : '');
      call(token, { action: 'guide-ev', g: m.guide.id, s: '', k: 'start', d: run });
    } else {
      setG(null); setDoit('');
      // sent to another button: still counted, so the owner's map sees these asks too
      call(token, { action: 'guide-ev', g: 'tile', s: String(m.tile || '').slice(0, 20), k: 'start', d: run });
    }
  }
  const steps = g ? P.stepsFor(g, false) : [];
  const s = steps[i];
  return (
    <s-page heading={g ? g.t : 'Help me'}>
      <s-scroll-box>
        {!g && !doit ? (
          <s-section heading="What do you need?">
            <s-stack direction="block" gap="base">
              <s-text-field label="Say it or type it" details="Tap here, then the 🎤 on the keyboard. Like: “order a book for a guest”, “gift card”, “check out”." value={text} onInput={e => setText(e.currentTarget.value)} />
              <s-button variant="primary" disabled={!text.trim()} onClick={() => open()}>Show me how</s-button>
              {miss ? <s-banner tone="warning" heading={miss} /> : null}
              {guess.map(id => { const q = P.guideById(id); return q ? <s-button variant="primary" onClick={() => open(id)}>{q.ic + ' ' + q.t}</s-button> : null; })}
              {tile && !g ? <s-banner tone="info" heading={'Close this and tap the ' + tile + ' tile on the home screen.'} /> : null}
              {QUICK.map(id => { const q = P.guideById(id); return q ? <s-button onClick={() => open(id)}>{q.ic + ' ' + q.t}</s-button> : null; })}
              <s-button onClick={() => { setG(null); setDoit('custom'); }}>➕ Add an item that isn't in the system</s-button>
              <s-text>Want it read out loud? Turn on Speak Screen once (iPad Settings › Accessibility › Spoken Content), then swipe down from the top with two fingers.</s-text>
            </s-stack>
          </s-section>
        ) : null}
        {doit ? (
          <s-stack direction="block" gap="base">
            <DoIt id={doit} onSteps={() => { setDoit(''); if (!g) { setText(''); } }} />
            <s-button variant="secondary" onClick={() => { setDoit(''); setG(null); keep(null); setText(''); }}>Something else</s-button>
          </s-stack>
        ) : null}
        {!doit && g && s ? (
          <s-section heading={'Step ' + (i + 1) + ' of ' + steps.length}>
            <s-stack direction="block" gap="base">
              {(g.id === 'return' || g.id === 'exchange') && i === 0 ? <s-banner tone="info" heading="Faster with the real sale: close this, open the order (Orders), tap ••• and pick Return or exchange guide. It reads that sale and says exactly what to tap." /> : null}
              {tile && i === 0 ? <s-banner tone="info" heading={'This uses the ' + tile + ' tile. Close this (X) and tap it on the home screen.'} /> : null}
              <s-text>{'You see: ' + s.see}</s-text>
              {P.artFor(g, s) ? <s-image src={ART + P.artFor(g, s)} alt={'Where to tap: ' + s.do} /> : null}
              <s-heading>{posWords(s.do)}</s-heading>
              {s.why ? <s-text>{'Why: ' + s.why}</s-text> : null}
              {stuck ? (s.stuck && s.stuck.length ? s.stuck.map(t => <s-banner tone="warning" heading={t} />) : <s-banner tone="warning" heading="Ask a manager to look with you." />) : null}
              <s-stack direction="inline" gap="base">
                {i + 1 < steps.length
                  ? <s-button variant="primary" onClick={once(() => { setI(i + 1); keep(g, i + 1); setStuck(false); log('step', steps[i + 1].id); })}>Next</s-button>
                  : <s-button variant="primary" onClick={once(() => { log('done', s.id); shopify.toast.show('Done. Nice work!'); setG(null); keep(null); setText(''); })}>Done</s-button>}
                <s-button onClick={() => goDo(s)}>Go do it</s-button>
                <s-button onClick={() => { setStuck(true); log('stuck', s.id); }}>I'm stuck</s-button>
                {i > 0 ? <s-button variant="secondary" onClick={once(() => { setI(i - 1); keep(g, i - 1); setStuck(false); })}>Back</s-button> : null}
              </s-stack>
              {DOABLE[g.id] ? <s-button variant="secondary" onClick={() => setDoit(g.id)}>{'Do it for me: ' + DOABLE[g.id]}</s-button> : null}
              <s-button variant="secondary" onClick={() => { setG(null); keep(null); setText(''); }}>Something else</s-button>
              <s-text>{'Simplified picture. Steps checked ' + g.checked + ' against Shopify\'s help pages.'}</s-text>
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}

// the shared steps mention parts of the store app's own screen ("Our rule" above, "Check it" below) that this POS
// pop-up doesn't have; say it so it makes sense here
function posWords(t) {
  return String(t).replace(/ \(see "Our rule" above\)/g, ' (ask a manager if unsure)').replace(/ Then tap "Check it" below\./g, '').replace(/ Then tap "Check it"\./g, '');
}
