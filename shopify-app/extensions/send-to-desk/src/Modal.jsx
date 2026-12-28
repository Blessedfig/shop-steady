// "Send to desk": the counter asks, the owner or manager answers from the desk computer or their phone (Downtown Stube >
// Desk), and the answer shows here with what to do next. Two taps to ask: pick what it's about, say it (iPad keyboard
// dictation works), Send. Phone numbers and emails are taken out on the server; a first name is all the desk needs.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, newRid, DESK_KINDS, deskAdd, deskMerge, deskAnswered, deskDrop, deskNext } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };
const EVERY = 5000;
function Modal() {
  const [kind, setKind] = useState('');
  const [text, setText] = useState('');
  const [p, setP] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const going = useRef(false), ask = useRef({ key: '', rid: '' });
  const token = () => shopify.session.getSessionToken();
  const keep = async next => { setP(next); try { await shopify.storage.set('desk', next); } catch (e) { /* storage full: still shown */ } };
  useEffect(() => {
    let alive = true, inFlight = false, cur = [];
    shopify.storage.get('desk').then(v => { cur = v || []; if (alive) setP(cur); }).catch(() => {});
    const tick = async () => {
      if (inFlight) return; inFlight = true;
      try {
        cur = (await shopify.storage.get('desk')) || [];
        const ids = cur.filter(x => !x.answer).map(x => x.id);
        if (ids.length) {
          const j = await call(token, { action: 'desk-check', ids });
          // read the list again: something may have been sent or cleared while the desk was being asked
          if (!j.error) { cur = (await shopify.storage.get('desk')) || []; const m = deskMerge(cur, j.replies); if (m.fresh.length) { cur = m.pending; await shopify.storage.set('desk', cur); } }
        }
        if (alive) setP(cur);
      } catch (e) { /* next tick */ }
      inFlight = false;
    };
    const t = setInterval(tick, EVERY);
    return () => { alive = false; clearInterval(t); };
  }, []);
  async function send() {
    if (going.current || !kind) return;
    going.current = true; setBusy(true); setErr('');
    if (ask.current.key !== kind + text) ask.current = { key: kind + text, rid: newRid() }; // same question again = same id
    const j = await call(token, { action: 'desk-ask', rid: ask.current.rid, kind, text, device: shopify.device ? shopify.device.name : '' });
    going.current = false; setBusy(false);
    if (j.error) { setErr(j.error); return; }
    ask.current = { key: '', rid: '' };
    const cur = (await shopify.storage.get('desk').catch(() => p)) || [];
    await keep(deskAdd(cur, { id: j.id, kind, text: text || (DESK_KINDS.find(k => k[0] === kind) || [])[1] }));
    setText(''); setKind('');
    shopify.toast.show('Sent. The answer will show on this button.');
  }
  const answered = deskAnswered(p), waiting = p.filter(x => !x.answer);
  return (
    <s-page heading="Send to desk">
      <s-scroll-box>
        {answered.map(x => (
          <s-section key={x.id} heading={'Desk: ' + x.answer}>
            <s-stack direction="block" gap="small">
              <s-text>{'You asked: ' + x.text}</s-text>
              {deskNext(x) ? <s-banner tone="info" heading={deskNext(x)} /> : null}
              <s-button onClick={() => keep(deskDrop(p, x.id))}>Got it</s-button>
            </s-stack>
          </s-section>
        ))}
        <s-section heading="What's it about?">
          <s-stack direction="block" gap="small">
            {DESK_KINDS.map(k => <s-button key={k[0]} variant={kind === k[0] ? 'primary' : 'secondary'} onClick={() => setKind(k[0])}>{k[1]}</s-button>)}
          </s-stack>
        </s-section>
        {kind ? (
          <s-section heading="Say it in a few words">
            <s-stack direction="block" gap="small">
              <s-text-area label="Your question" value={text} onInput={e => setText(e.currentTarget.value)} placeholder="Tap the mic on the keyboard to talk. First names only." />
              {err ? <s-banner tone="critical" heading={err} /> : null}
              <s-button variant="primary" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send to desk'}</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {waiting.length ? <s-section heading={'Waiting on the desk (' + waiting.length + ')'}>
          <s-stack direction="block" gap="small">{waiting.map(x => <s-text key={x.id}>{x.text}</s-text>)}</s-stack>
        </s-section> : null}
        <s-text>Questions and answers are kept by the store for 90 days so the owner can see what comes up. Nothing is recorded.</s-text>
      </s-scroll-box>
    </s-page>
  );
}
