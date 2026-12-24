// "Special orders" inside Shopify POS: every customer order from ask to pickup, the ones that need someone first.
// Red = a customer PAID a deposit and nobody placed the order (the mistake that costs a customer for good), or the date
// they needed it has passed. Amber = late from the seller, here but nobody told them, not picked up.
// One tap moves an order along: I ordered it (with the order number), It came in, I told them, Picked up. Money never
// moves here: deposits and the rest of the price are rung in POS as usual.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, NEXT, orderLine } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

function Modal() {
  const [t, setT] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [refFor, setRefFor] = useState('');
  const [ref, setRef] = useState('');
  const going = useRef(false);
  const token = () => shopify.session.getSessionToken();
  async function load() { const r = await call(token, { action: 'track' }); if (r.error) { setErr(r.error); return; }
    setErr(''); setT(r);
    // the home tile's count follows at once instead of at its next check
    try { await shopify.storage.set('track', { at: Date.now(), t: { red: r.red, amber: r.amber, open: (r.open || []).map(() => 1) } }); } catch (e) { /* the tile asks for itself later */ }
  }
  useEffect(() => { load(); }, []);
  // Buttons stay off until the new list is up and has sat still for a moment: a second tap in the same spot would land on
  // the next customer's order, and a move has no undo.
  async function go(o, to, extra) {
    if (going.current) return;
    if (to === 'ordered' && refFor !== o.id) { setRefFor(o.id); setRef(o.ref || ''); return; }
    going.current = true; setBusy(o.id + to);
    const r = await call(token, Object.assign({ action: 'move', id: o.id, to }, extra || {}));
    if (!r.error) shopify.toast.show(to === 'picked' ? 'Done. Nice work.' : 'Saved');
    setRefFor('');
    await load();
    if (r.error) setErr(r.error);
    await new Promise(res => setTimeout(res, 700));
    going.current = false; setBusy('');
  }
  const open = (t && t.open) || [];
  return (
    <s-page heading="Special orders">
      <s-scroll-box>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        {err && !t ? <s-button variant="primary" onClick={() => { setErr(''); load(); }}>Try again</s-button> : null}
        {!t && !err ? <s-text>Loading…</s-text> : null}
        {t && !open.length ? <s-section heading="No open orders"><s-text>New ones come from the Customer order button or the app.</s-text></s-section> : null}
        {open.map(o => (
          <s-section key={o.id} heading={o.title}>
            <s-stack direction="block" gap="small">
              <s-text>{o.stageT + (orderLine(o) ? ' · ' + orderLine(o) : '')}</s-text>
              {o.alarms.map(a => <s-banner tone={a.level === 'red' ? 'critical' : 'warning'} heading={a.t} />)}
              {o.contact && (o.stage === 'here' || o.alarms.some(a => a.k === 'missed' || a.k === 'late' || a.k === 'pickup')) ? <s-text>{'Reach them: ' + o.contact}</s-text> : null}
              {refFor === o.id ? (
                <s-stack direction="block" gap="small">
                  <s-text-field label="Order number from the seller (optional)" value={ref} onInput={e => setRef(e.currentTarget.value)} />
                  <s-button variant="primary" loading={busy === o.id + 'ordered'} onClick={() => go(o, 'ordered', { ref })}>Save: ordered</s-button>
                </s-stack>
              ) : (
                <s-stack direction="inline" gap="base">
                  {(NEXT[o.stage] || []).filter(([to]) => !(to === 'paid' && (o.paid || !o.deposit))).map(([to, words], i) => (
                    <s-button variant={i === 0 ? 'primary' : 'secondary'} loading={busy === o.id + to} disabled={!!busy} onClick={() => go(o, to)}>{words}</s-button>
                  ))}
                </s-stack>
              )}
            </s-stack>
          </s-section>
        ))}
      </s-scroll-box>
    </s-page>
  );
}
