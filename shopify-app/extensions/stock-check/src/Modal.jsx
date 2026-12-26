// "Stock check" inside Shopify POS: scan or type, see price and how many are here. Nothing goes in the cart.
// Christian, Dec 19 2026: Shopify always drops a scan "right to the checkout"; staff need to just look.
// Dec 20 quality pass ("smooth and flawless"): answers come from POS's own product search on the iPad (live Shopify
// counts, no trip to our server), so it's instant and works even when our server is slow. The newest scan always wins.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, money, stockRows, hereWords, isbn13 } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

function Modal() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const seq = useRef(0), selling = useRef(false);
  async function look(text) {
    const s = isbn13(String(text != null ? text : q).trim()); if (s.length < 2) return;
    const mine = ++seq.current;
    setBusy(true); setErr(''); setItems(null); // the last book's button must not stay live under a new search
    let rows = null, e = '', none = false;
    try {
      if (shopify.productSearch) {
        const a = await Promise.race([shopify.productSearch.searchProducts({ queryString: s, first: 50 }), new Promise(res => setTimeout(res, 4000))]);
        if (a && a.items && a.items.length) rows = stockRows(a.items, s); else none = !!a;
      }
    } catch (x) { rows = null; }
    // nothing on this iPad (or no answer): our server's copy gets a say before the screen tells anyone we don't have it
    if (!rows && mine === seq.current) { const r = await call(() => shopify.session.getSessionToken(), { action: 'stock', q: s }, undefined, 4000); if (r.error) e = none ? 'Not found on this iPad, and the second look didn\'t answer. Check the shelf.' : r.error; else rows = r.items || []; }
    if (mine !== seq.current) return; // a newer scan came in; show that one instead
    setBusy(false);
    if (e) { setErr(e); return; }
    setItems(rows);
  }
  // Christian, Dec 22 2026: finish in one go. "They want it" puts it in the sale and closes, no going back to search.
  async function sell(it) {
    if (selling.current) return; selling.current = true;
    try { await shopify.cart.addLineItem(it.id, 1); shopify.toast.show('Added to the sale: ' + it.title); window.close(); }
    catch (e) { selling.current = false; setErr('Couldn\'t add it. Scan it on the main screen instead.'); }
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
                  <s-stack direction="inline" gap="base">
                    {it.img ? <s-image src={it.img} alt={it.title} inlineSize="64px" /> : null}
                    <s-stack direction="block" gap="small">
                      <s-heading>{it.title}</s-heading>
                      <s-text>{money(it.price) + ' · ' + hereWords(it)}</s-text>
                      {it.id && (it.here == null || it.here > 0) && shopify.cart ? <s-button onClick={() => sell(it)}>They want it: add to the sale</s-button> : null}
                    </s-stack>
                  </s-stack>
                </s-box>
              ))}
              {!items.length || items.every(it => !(it.here > 0)) ? <s-text>Not here? Use the Customer order button to order it for them.</s-text> : null}
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}
