// "Stock check" inside Shopify POS: scan or type, see price and how many are here. Nothing goes in the cart.
// Christian, Dec 19 2026: Shopify always drops a scan "right to the checkout"; staff need to just look.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { call, money } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

function Modal() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function look(text) {
    const s = String(text != null ? text : q).trim(); if (s.length < 2) return;
    setBusy(true); setErr('');
    const r = await call(() => shopify.session.getSessionToken(), { action: 'stock', q: s });
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setItems(r.items || []);
  }
  useEffect(() => {
    const off = shopify.scanner && shopify.scanner.scannerData && shopify.scanner.scannerData.current.subscribe(d => { if (d && d.data){ setQ(String(d.data)); look(String(d.data)); } });
    return () => { if (typeof off === 'function') off(); };
  }, []);
  return (
    <s-page heading="Stock check">
      <s-scroll-box>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        <s-section>
          <s-stack direction="block" gap="base">
            <s-search-field label="Scan, or type a title or ISBN" value={q} onInput={e => setQ(e.currentTarget.value)} onChange={e => look(e.currentTarget.value)} />
            <s-button variant="primary" loading={busy} onClick={() => look()}>Check</s-button>
          </s-stack>
        </s-section>
        {items ? (
          <s-section heading={items.length ? 'Found' : 'Not in the store'}>
            <s-stack direction="block" gap="base">
              {items.map(it => (
                <s-box padding="small">
                  <s-heading>{it.title}</s-heading>
                  <s-text>{money(it.price) + ' · ' + (it.here > 0 ? it.here + ' here' : 'none here')}</s-text>
                </s-box>
              ))}
              {!items.length || items.every(it => it.here <= 0) ? <s-text>Not here? Use the Customer order button to order it for them.</s-text> : null}
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}
