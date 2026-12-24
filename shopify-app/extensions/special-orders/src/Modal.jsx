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
  const going = useRef(false), scans = useRef(0), board = useRef(null);
  const token = () => shopify.session.getSessionToken();
  function show(r) {
    board.current = r; setT(r);
    // the home tile's count follows at once instead of at its next check
    Promise.resolve().then(() => shopify.storage.set('track', { at: Date.now(), t: { red: r.red, amber: r.amber, open: (r.open || []).map(() => 1) } })).catch(() => { /* the tile asks for itself later */ });
  }
  async function load() { const r = await call(token, { action: 'track' }); if (r.error) { setErr(r.error); return; } setErr(''); show(r); }
  const still = () => new Promise(res => setTimeout(res, 700));
  // Buttons stay off until the new list is up and has sat still for a moment: a second tap in the same spot would land on
  // the next customer's order. One that still gets through can be undone.
  async function go(o, to, extra) {
    if (going.current) return;
    if (to === 'ordered' && refFor !== o.id) { setRefFor(o.id); setRef(o.ref || ''); return; }
    going.current = true; setBusy(o.id + to);
    const m = newRid();
    const r = await call(token, Object.assign({ action: 'move', id: o.id, to, rid: m }, extra || {}));
    if (!r.error) { shopify.toast.show(to === 'picked' ? 'Done. Nice work.' : 'Saved'); setDid({ id: o.id, m, to, title: o.title, name: o.name }); }
    setRefFor('');
    await load();
    if (r.error) setErr(r.error);
    await still();
    going.current = false; setBusy('');
  }
  async function undo(d) {
    if (going.current) return;
    going.current = true; setBusy('undo' + d.m);
    const r = await call(token, { action: 'undo', id: d.id, m: d.m });
    if (!r.error) { shopify.toast.show('Undone'); setDid(null); }
    await load();
    if (r.error) setErr(r.error);
    await still();
    going.current = false; setBusy('');
  }
  // A scan: the orders for that ISBN come up at once from the list on the screen. The server then says what the book is
  // called, for orders taken by title only, and sends the newest list.
  const scan = useRef(null);
  scan.current = async raw => {
    const code = bookCode(raw), mine = ++scans.current;
    const hold = async () => { if (going.current) return; going.current = true; setBusy('scan'); await still(); going.current = false; setBusy(''); };
    const put = (b, how) => { const hits = scanHits(board.current && board.current.open, b); if (how) hits.splice(0, hits.length, ...hits.filter(h => h.how === how));
      setBook(Object.assign({}, b, { ids: hits.map(h => h.o.id), how: Object.fromEntries(hits.map(h => [h.o.id, h.how])) })); };
    setRefFor(''); setErr('');
    put({ code, isbn: code, title: '', looking: true }, 'isbn'); hold();
    const r = await call(token, { action: 'scan', code });
    if (mine !== scans.current) return; // a newer scan came in; show that one instead
    while (going.current) { await new Promise(res => setTimeout(res, 50)); if (mine !== scans.current) return; }
    if (r.error) { put({ code, isbn: code, title: '', note: true }); hold(); return; }
    show(r); put({ code, isbn: r.isbn || code, title: r.title || '' }); hold();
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
  const recent = ((t && t.recent) || []).filter(m => !(did && did.m === m.m));
  const card = (o, scanned) => (
    <s-section key={o.id} heading={o.title}>
      <s-stack direction="block" gap="small">
        {scanned && HOW[book.how[o.id]] ? <s-banner tone="warning" heading={HOW[book.how[o.id]]} /> : null}
        <s-text>{o.stageT + (orderLine(o) ? ' · ' + orderLine(o) : '')}</s-text>
        {scanned && (o.stage === 'request' || o.stage === 'buying') ? <s-text>Nobody marked this one ordered.</s-text> : null}
        {scanned && matesLine(open, o) ? <s-text>{matesLine(open, o)}</s-text> : null}
        {o.alarms.map(a => <s-banner tone={a.level === 'red' ? 'critical' : 'warning'} heading={a.t} />)}
        {o.contact && (scanned || o.stage === 'here' || o.alarms.some(a => a.k === 'missed' || a.k === 'late' || a.k === 'pickup')) ? <s-text>{'Reach them: ' + o.contact}</s-text> : null}
        {refFor === o.id ? (
          <s-stack direction="block" gap="small">
            <s-text-field label="Order number from the seller (optional)" value={ref} onInput={e => setRef(e.currentTarget.value)} />
            <s-button variant="primary" loading={busy === o.id + 'ordered'} onClick={() => go(o, 'ordered', { ref })}>Save: ordered</s-button>
          </s-stack>
        ) : (
          <s-stack direction="inline" gap="base">
            {nextFor(o, scanned).map(([to, words], i) => (
              <s-button variant={i === 0 ? 'primary' : 'secondary'} loading={busy === o.id + to} disabled={!!busy} onClick={() => go(o, to, scanned && to === 'here' ? { scan: true, isbn: book.isbn } : null)}>{words}</s-button>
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
        {did ? (
          <s-stack direction="inline" gap="base">
            <s-text>{didLine(did)}</s-text>
            <s-button loading={busy === 'undo' + did.m} disabled={!!busy} onClick={() => undo(did)}>Undo</s-button>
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
              {book.note ? <s-text>Couldn't look up its title, so orders taken without an ISBN may be missing here. Scan it again in a minute.</s-text> : null}
              {book.looking && !hits.length ? <s-text>Looking for its customer…</s-text> : null}
              {none ? <s-text>{'No order matches this book.' + (hits.length ? ' These orders have no ISBN, so it could be one of them:' : ' It may be for the shelf.')}</s-text> : null}
              {!none && hits.length > 1 ? <s-text>{hits.length + ' orders match. Check the name. Paid ones and the soonest dates come first.'}</s-text> : null}
              <s-stack direction="inline" gap="base">
                {cam ? <s-button onClick={() => { try { shopify.scanner.showCameraScanner(); } catch (e) { setErr('The camera didn\'t open. Use the scanner.'); } }}>Scan the next one</s-button> : null}
                <s-button onClick={() => { scans.current++; setBook(null); }}>Show the whole list</s-button>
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
                  <s-button loading={busy === 'undo' + m.m} disabled={!!busy} onClick={() => undo(m)}>Undo</s-button>
                </s-stack>
              ))}
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}
