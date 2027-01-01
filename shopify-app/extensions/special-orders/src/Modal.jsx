// "Special orders" inside Shopify POS: every customer order from ask to pickup, the ones that need someone first.
// Red = a customer PAID a deposit and nobody placed the order (the mistake that costs a customer for good), or the date
// they needed it has passed. Amber = late from the seller, here but nobody told them, not picked up.
// One tap moves an order along: I ordered it (with the order number), It came in, I told them, Picked up. Money never
// moves here: deposits and the rest of the price are rung in POS as usual.
// Scan a book that came in and its customer comes to the top; a wrong tap can be undone (Christian, Dec 24 2026).
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, newRid, nextFor, orderLine, onScan, bookCode, scanHits, matesLine, didLine, HOW } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

function Modal() {
  const [t, setT] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [refFor, setRefFor] = useState('');
  const [ref, setRef] = useState('');
  const [book, setBook] = useState(null); // the book just scanned: {isbn, title, ids, how, looking, note}
  const [did, setDid] = useState(null); // the tap just made, for Undo
  const [cam, setCam] = useState(false);
  const [quiet, setQuiet] = useState(false); // the list just moved: every button off for a moment
  const [slow, setSlow] = useState(false); // a longer moment for the buttons after "It came in", and for Undo after an undo
  const [miss, setMiss] = useState([]); // taps that didn't save: {o, to, extra, m, error}, kept until they do
  const [skip, setSkip] = useState([]); // books scanned and not marked before the next scan: {code, id, title}
  const missed = useRef([]); missed.current = miss;
  const going = useRef(false), scans = useRef(0), board = useRef(null), last = useRef(null);
  const asked = useRef(0), shown = useRef(0), calm = useRef(0), calmer = useRef(0), sig = useRef('');
  const token = () => shopify.session.getSessionToken();
  // Whenever the list moves, the buttons go off for 0.7 s counted from that move, so a tap meant for one customer can't
  // land on the next one.
  function settle(ms = 700) { const u = calm.current = Date.now() + ms; setQuiet(true); setTimeout(() => { if (calm.current === u) setQuiet(false); }, ms); }
  function wait() { const u = calmer.current = Date.now() + 2500; setSlow(true); setTimeout(() => { if (calmer.current === u) setSlow(false); }, 2500); }
  function moved() {
    const b = last.current, ids = (b && b.ids) || [], open = (board.current && board.current.open) || [];
    const now = ids.map(id => id + b.how[id]).join() + '|' + open.map(o => o.id + o.stage).join();
    if (now !== sig.current) { if (sig.current) settle(); sig.current = now; }
  }
  // n = when it was asked for. An older answer that arrives late never replaces a newer list.
  function show(r, n) {
    if (n <= shown.current) return;
    shown.current = n; board.current = r; setT(r); moved();
    // the home tile's count follows at once instead of at its next check
    Promise.resolve().then(() => shopify.storage.set('track', { at: Date.now(), t: { red: r.red, amber: r.amber, open: (r.open || []).map(() => 1) } })).catch(() => { /* the tile asks for itself later */ });
  }
  async function load() { const n = ++asked.current, r = await call(token, { action: 'track' }); if (r.error) { if (!board.current) setErr(r.error); return r; } setErr(''); show(r, n);
    const ok = missed.current.find(x => (r.recent || []).some(y => y.m === x.m)); // the answer was lost, but it did save
    if (ok) { setMiss(l => l.filter(x => x.m !== ok.m)); setDid({ id: ok.o.id, m: ok.m, to: ok.to, title: ok.o.title, name: ok.o.name }); shopify.toast.show('Saved'); wait(); }
    return r; }
  async function go(o, to, extra, again) {
    if (going.current || Date.now() < calm.current) return;
    if (to === 'ordered' && !again && refFor !== o.id) { setRefFor(o.id); setRef(o.ref || ''); return; }
    going.current = true; setBusy(o.id + to);
    const m = again || newRid();
    let r = await call(token, Object.assign({ action: 'move', id: o.id, to, rid: m }, extra || {}));
    setMiss(l => l.filter(x => x.o.id !== o.id).concat(r.error ? { o, to, extra, m, error: r.error, retry: r.retry || /same moment/.test(r.error) } : []));
    if (r.error) load(); // not waited for: with no internet that would keep every button off twice as long
    else {
      if (to === 'here') wait();
      shopify.toast.show(to === 'picked' ? 'Done. Nice work.' : 'Saved'); setDid({ id: o.id, m, to, title: o.title, name: o.name });
      if (to === 'ordered') setRefFor('');
      // the answer brings the new list; an older server doesn't, so ask for it
      if (r.open) { setErr(''); show(r, ++asked.current); } else r = await load();
      if (r.error) setErr('Saved, but the list below is old. Scan or open this again in a minute.');
      else if (!(r.recent || []).some(x => x.m === m)) setDid(null); // someone else had already done it: nothing of ours to undo
    }
    settle(last.current ? 700 : 1000); going.current = false; setBusy('');
  }
  async function undo(d) {
    if (going.current || Date.now() < calm.current) return;
    going.current = true; setBusy('undo' + d.m);
    const r = await call(token, { action: 'undo', id: d.id, m: d.m });
    if (!r.error) { shopify.toast.show('Undone'); setDid(x => x && x.m === d.m ? null : x); wait(); }
    if (r.open) { setErr(''); show(r, ++asked.current); } else await load();
    if (r.error) setErr('Not undone: ' + d.title + '. ' + r.error);
    settle(); going.current = false; setBusy('');
  }
  // A scan: the orders for that ISBN come up at once from the list on the screen. The server then says what the book is
  // called, for orders taken by title only, and sends the newest list.
  const scan = useRef(null);
  scan.current = async raw => {
    const code = bookCode(raw), mine = ++scans.current, n = ++asked.current;
    const put = (b, how) => { const hits = scanHits(board.current && board.current.open, b); if (how) hits.splice(0, hits.length, ...hits.filter(h => h.how === how));
      last.current = Object.assign({}, b, { ids: hits.map(h => h.o.id), how: Object.fromEntries(hits.map(h => [h.o.id, h.how])) }); setBook(last.current); moved(); };
    const p = last.current, first = p && p.ids.find(id => p.how[id] !== 'check');
    setSkip(l => l.concat(p && p.code !== code && (first || p.looking) ? { code: p.code, id: first, title: p.title } : []).filter((x, i, all) => x.code !== code && all.findIndex(y => y.code === x.code) === i));
    if (board.current) setErr('');
    settle(); wait();
    put({ code, isbn: code, title: '', looking: true }, 'isbn');
    const r = await call(token, { action: 'scan', code });
    if (!r.error) show(r, n);
    if (mine !== scans.current) return; // a newer scan came in; show that one instead
    if (r.error) { put({ code, isbn: code, title: '', note: r.retry ? 'net' : r.error }); return; }
    setErr(''); put({ code, isbn: r.isbn || code, title: r.title || '' });
  };
  useEffect(() => {
    load();
    const src = shopify.scanner && shopify.scanner.sources && shopify.scanner.sources.current;
    setCam(!!(src && src.value && src.value.includes('camera') && shopify.scanner.showCameraScanner));
    return onScan(shopify.scanner, code => { try { shopify.scanner.hideCameraScanner(); } catch (e) { /* wasn't open */ } scan.current(code); });
  }, []);

  const open = (t && t.open) || [], ids = (book && book.ids) || [];
  const hits = ids.map(id => open.find(o => o.id === id)).filter(Boolean);
  const none = book && !book.looking && !ids.some(id => book.how[id] !== 'check');
  const waited = o => ['request', 'buying', 'ordered'].includes(o.stage);
  const left = skip.map(x => ({ x, o: x.id && open.find(o => o.id === x.id) })).filter(({ x, o }) => !x.id || (o && waited(o)));
  const off = !!busy || quiet;
  const rest = open.filter(o => !o.isbn && !ids.includes(o.id) && waited(o)).length;
  const recent = ((t && t.recent) || []).filter(m => !(did && did.m === m.m));
  const card = (o, scanned) => (
    <s-section key={o.id} heading={o.title}>
      <s-stack direction="block" gap="small">
        {scanned && !waited(o) ? <s-text>Already marked as here. Nothing to tap for a new arrival.</s-text> : null}
        {scanned && HOW[book.how[o.id]] ? <s-banner tone="warning" heading={HOW[book.how[o.id]]} /> : null}
        <s-text>{o.stageT + (orderLine(o) ? ' · ' + orderLine(o) : '')}</s-text>
        {scanned && (o.stage === 'request' || o.stage === 'buying') ? <s-text>Nobody marked this one ordered.</s-text> : null}
        {scanned && matesLine(open, o) ? <s-text>{matesLine(open, o)}</s-text> : null}
        {o.alarms.map(a => <s-banner tone={a.level === 'red' ? 'critical' : 'warning'} heading={a.t} />)}
        {o.contact && (scanned || o.stage === 'here' || o.alarms.some(a => a.k === 'missed' || a.k === 'late' || a.k === 'pickup')) ? <s-text>{'Reach them: ' + o.contact}</s-text> : null}
        {refFor === o.id && !scanned ? (
          <s-stack direction="block" gap="small">
            <s-text-field label="Order number from the seller (optional)" value={ref} onInput={e => setRef(e.currentTarget.value)} />
            <s-button variant="primary" loading={busy === o.id + 'ordered'} disabled={off} onClick={() => go(o, 'ordered', { ref })}>Save: ordered</s-button>
          </s-stack>
        ) : (
          <s-stack direction="inline" gap="base">
            {nextFor(o, scanned).map(([to, words], i) => (
              <s-button variant={i === 0 ? 'primary' : 'secondary'} loading={busy === o.id + to} disabled={off || (slow && scanned && !waited(o))} onClick={() => go(o, to, scanned && to === 'here' ? { scan: true, isbn: book.isbn } : null)}>{words}</s-button>
            ))}
          </s-stack>
        )}
      </s-stack>
    </s-section>
  );
  return (
    <s-page heading="Special orders">
      <s-scroll-box>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        {err && !t ? <s-button variant="primary" onClick={() => { setErr(''); load(); }}>Try again</s-button> : null}
        {!t && !err ? <s-text>Loading…</s-text> : null}
        {t && !open.length ? <s-section heading="No open orders"><s-text>New ones come from the Customer order button or the app.</s-text></s-section> : null}
        {miss.map(x => (
          <s-stack key={x.m} direction="block" gap="small">
            <s-banner tone="critical" heading={(x.retry ? 'May not be saved: ' : 'NOT saved: ') + didLine({ title: x.o.title, name: x.o.name, to: x.to }) + '. ' + x.error} />
            {x.retry ? <s-button disabled={off} onClick={() => go(x.o, x.to, x.extra, x.m)}>Try again</s-button> : <s-button onClick={() => setMiss(l => l.filter(y => y !== x))}>OK</s-button>}
          </s-stack>
        ))}
        {left.length ? (
          <s-stack direction="inline" gap="base">
            <s-text>{'Scanned but not marked: ' + left.map(({ x, o }) => o ? o.title : x.title || x.code).join(', ') + '. Scan again to mark.'}</s-text>
            <s-button onClick={() => setSkip([])}>OK</s-button>
          </s-stack>
        ) : null}
        {did ? (
          <s-stack direction="inline" gap="base">
            <s-text>{didLine(did)}</s-text>
            <s-button loading={busy === 'undo' + did.m} disabled={off} onClick={() => undo(did)}>Undo</s-button>
          </s-stack>
        ) : null}
        {t && open.length && !book ? (
          <s-stack direction="inline" gap="base">
            <s-text>Book came in? Scan it and its customer comes up here.</s-text>
            {cam ? <s-button onClick={() => { try { shopify.scanner.showCameraScanner(); } catch (e) { setErr('The camera didn\'t open. Use the scanner.'); } }}>Scan with the camera</s-button> : null}
          </s-stack>
        ) : null}
        {book ? (
          <s-section heading={'Scanned: ' + (book.title || book.code)}>
            <s-stack direction="block" gap="small">
              {book.note ? <s-text>{book.note === 'net' ? 'Couldn\'t look up its title, so orders taken without an ISBN may be missing here. Scan it again in a minute.' : book.note}</s-text> : null}
              {book.looking && !hits.length ? <s-text>Looking for its customer…</s-text> : null}
              {none && !t ? <s-text>The order list isn't here yet. Keep this book out and scan it again.</s-text> : null}
              {none && t && !(book.note && book.note !== 'net') ? <s-text>{'No order matches this ' + (book.title ? 'book.' : 'number.') + (hits.length ? ' These orders have no ISBN, so it could be one of them:' : book.title ? ' It may be for the shelf.' : ' We don\'t know its title, so check the list before it goes on the shelf.')}</s-text> : null}
              {t && !book.looking && rest ? <s-text>{rest + (rest > 1 ? ' other waiting orders have' : ' other waiting order has') + ' no ISBN and didn\'t match by title. Not the right one? Look below.'}</s-text> : null}
              {!none && hits.length > 1 ? <s-text>{hits.length + ' orders match. Check the name. Paid ones and the soonest dates come first.'}</s-text> : null}
              <s-stack direction="inline" gap="base">
                {cam ? <s-button onClick={() => { try { shopify.scanner.showCameraScanner(); } catch (e) { setErr('The camera didn\'t open. Use the scanner.'); } }}>Scan the next one</s-button> : null}
                <s-button onClick={() => { scans.current++; last.current = null; setBook(null); moved(); }}>Show the whole list</s-button>
              </s-stack>
            </s-stack>
          </s-section>
        ) : null}
        {hits.map(o => card(o, true))}
        {open.filter(o => !hits.includes(o)).map(o => card(o, false))}
        {recent.length ? (
          <s-section heading="Tapped wrong? Undo it here">
            <s-stack direction="block" gap="small">
              {recent.map(m => (
                <s-stack key={m.m + m.id} direction="inline" gap="base">
                  <s-text>{didLine(m)}</s-text>
                  <s-button loading={busy === 'undo' + m.m} disabled={off || slow} onClick={() => undo(m)}>Undo</s-button>
                </s-stack>
              ))}
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}
