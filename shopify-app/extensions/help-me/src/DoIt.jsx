// "Do it for me" inside Help me. Christian, Dec 26 2026: guides that only show how are hard to remember ("if it can do
// the gift card for them and put it in the cart ... that'd be cool"). Shopify POS lets an app put things INTO the sale
// (a product such as a gift card, a custom item, a whole-sale discount), but it can't open Shopify's own screens. So for
// these jobs Help me does the work itself, then closes and leaves the clerk on the sale with the next tap in a toast.
// Everything here only adds to the sale; nothing is charged until the clerk takes payment in Shopify's Checkout.
import '@shopify/ui-extensions/preact';
import { useState, useEffect } from 'preact/hooks';
import { money, stockRows, hereWords } from '../../../shared/api.js';

// which guides can be done for them, and the words on the big button
export const DOABLE = { giftcard: 'Add the gift card to the sale', discount: 'Put the discount on the sale', lookup: 'Find it and add it to the sale', custom: 'Add an item that isn\'t in the system' };

const done = (msg) => { shopify.toast.show(msg); try { window.close(); } catch (e) { /* the clerk closes it */ } };
const fail = (e) => 'Shopify said no: ' + ((e && e.message) || e) + '. Use the steps instead.';

export function DoIt({ id, onSteps }) {
  if (id === 'giftcard') return <GiftCard onSteps={onSteps} />;
  if (id === 'discount') return <Discount onSteps={onSteps} />;
  if (id === 'lookup') return <Lookup onSteps={onSteps} />;
  if (id === 'custom') return <Custom onSteps={onSteps} />;
  return null;
}

function Steps({ onSteps }) {
  return <s-button variant="secondary" onClick={onSteps}>Show me the steps instead</s-button>;
}

// the store's gift card product (Shopify makes one with set amounts); each amount is one tap
function GiftCard({ onSteps }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const r = await shopify.productSearch.searchProducts({ queryString: 'gift card', first: 10 });
        const all = stockRows(r.items, '').filter(x => /gift\s*card/i.test(x.title));
        all.sort((a, b) => a.price - b.price);
        setRows(all);
      } catch (e) { setRows([]); setErr(fail(e)); }
    })();
  }, []);
  async function add(it) {
    try { await shopify.cart.addLineItem(it.id, 1); done('Gift card ' + money(it.price) + ' is in the sale. Next: tap Checkout. If it asks for the card number, scan or type the one on the card.'); }
    catch (e) { setErr(fail(e)); }
  }
  return (
    <s-section heading="Which amount?">
      <s-stack direction="block" gap="base">
        {rows == null ? <s-text>Finding your gift cards…</s-text> : null}
        {rows && !rows.length && !err ? <s-banner tone="warning" heading="No gift card found in your products. Use the steps for now; the owner can turn on gift cards in Shopify (Products › Gift cards)." /> : null}
        {(rows || []).map(it => <s-button variant="primary" onClick={() => add(it)}>{money(it.price) + (/\d/.test(it.title.replace(/gift\s*card/i, '')) ? '' : ' · ' + it.title)}</s-button>)}
        {err ? <s-banner tone="critical" heading={err} /> : null}
        <Steps onSteps={onSteps} />
      </s-stack>
    </s-section>
  );
}

// whole-sale discount: the usual ones are one tap; any other number typed once
function Discount({ onSteps }) {
  const [n, setN] = useState('');
  const [err, setErr] = useState('');
  async function put(type, amount) {
    const title = type === 'Percentage' ? amount + '% off' : money(+amount) + ' off';
    try { await shopify.cart.applyCartDiscount(type, title, String(amount)); done(title + ' is on the whole sale. Next: tap Checkout. One item only? Tap that item in the cart instead.'); }
    catch (e) { setErr(fail(e)); }
  }
  return (
    <s-section heading="How much off the whole sale?">
      <s-stack direction="block" gap="base">
        <s-stack direction="inline" gap="base">
          {[10, 15, 20].map(p => <s-button variant="primary" onClick={() => put('Percentage', p)}>{p + '% off'}</s-button>)}
          {[5, 10].map(d => <s-button onClick={() => put('FixedAmount', d)}>{'$' + d + ' off'}</s-button>)}
        </s-stack>
        <s-number-field label="Other: dollars off" value={n} onInput={e => setN(e.currentTarget.value)} />
        <s-button disabled={!(+n > 0)} onClick={() => put('FixedAmount', (+n).toFixed(2))}>Take that off</s-button>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        <Steps onSteps={onSteps} />
      </s-stack>
    </s-section>
  );
}

// find a product (scan or type) and add it; the same search Shopify's own uses, on this iPad
function Lookup({ onSteps }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  async function look(s) {
    if (!s.trim()) return;
    try { const r = await shopify.productSearch.searchProducts({ queryString: s, first: 8 }); setRows(stockRows(r.items, s)); setErr(''); }
    catch (e) { setErr(fail(e)); }
  }
  useEffect(() => {
    const sc = shopify.scanner && shopify.scanner.scannerData && shopify.scanner.scannerData.current;
    const off = sc && sc.subscribe ? sc.subscribe(d => { if (d && d.data) { setQ(String(d.data)); look(String(d.data)); } }) : null;
    return () => { if (typeof off === 'function') off(); };
  }, []);
  async function add(it) {
    try { await shopify.cart.addLineItem(it.id, 1); done('In the sale: ' + it.title + '. Next: tap Checkout, or scan the next one.'); }
    catch (e) { setErr(fail(e)); }
  }
  return (
    <s-section heading="Scan it, or type the title">
      <s-stack direction="block" gap="base">
        <s-search-field label="Title, author or barcode" value={q} onInput={e => setQ(e.currentTarget.value)} onChange={e => look(e.currentTarget.value)} />
        <s-button variant="primary" disabled={!q.trim()} onClick={() => look(q)}>Find it</s-button>
        {rows && !rows.length ? <s-text>Nothing in Shopify by that. Check the spelling, or use Customer order to order it in.</s-text> : null}
        {(rows || []).map(it => <s-button onClick={() => add(it)}>{it.title + ' · ' + money(it.price) + ' · ' + hereWords(it)}</s-button>)}
        {err ? <s-banner tone="critical" heading={err} /> : null}
        <Steps onSteps={onSteps} />
      </s-stack>
    </s-section>
  );
}

// an item with no barcode or listing: name + price, added as a custom sale (taxed, like a normal item)
function Custom({ onSteps }) {
  const [t, setT] = useState('');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  async function add() {
    try { await shopify.cart.addCustomSale({ title: t.trim() || 'Item', price: (+p).toFixed(2), quantity: 1, taxable: true }); done('Added ' + (t.trim() || 'the item') + ' for ' + money(+p) + '. Next: tap Checkout.'); }
    catch (e) { setErr(fail(e)); }
  }
  return (
    <s-section heading="What is it, and the price?">
      <s-stack direction="block" gap="base">
        <s-text-field label="What it is" value={t} onInput={e => setT(e.currentTarget.value)} />
        <s-number-field label="Price" value={p} onInput={e => setP(e.currentTarget.value)} />
        <s-button variant="primary" disabled={!(+p > 0)} onClick={add}>Add to the sale</s-button>
        <s-text>Tip for the owner: give it a real listing later, so it counts in stock and reports.</s-text>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        <Steps onSteps={onSteps} />
      </s-stack>
    </s-section>
  );
}
