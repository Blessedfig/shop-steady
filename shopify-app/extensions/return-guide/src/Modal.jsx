// Return or exchange guide, opened from an order in Shopify POS. Christian, Dec 19 2026: the returns screen is
// confusing (no select-all), and staff should be guided to do it right in Shopify, not have it done for them.
// Reviews add: the blue Refund bar refunds at once to the way they paid (gift cards they threw away), and exchanges
// need POS Pro. So, BEFORE anyone taps Refund, this shows: exactly what to tap per item ("return all" done for them),
// where the money will go and what to say, warnings (gift card, two payments, past the store's days, open return),
// and for an exchange on Basic: refund to store credit, then a new sale. It never moves money itself.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { call, money, returnPlan } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

const WAYS = { card: 'their card', cash: 'cash from the drawer', gift: 'the gift card they paid with', credit: 'store credit', other: 'the way they paid' };

function Modal() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [want, setWant] = useState('');
  const load = () => { setErr(''); call(() => shopify.session.getSessionToken(), { action: 'order', id: shopify.order && shopify.order.id }).then(r => { if (r.error) setErr(r.error); else setD(r); }); };
  useEffect(() => { load(); }, []);
  const p = d ? returnPlan(d.order, d.today, d.days, want || 'all') : null;
  return (
    <s-page heading={'Return guide' + (d ? ' · ' + d.order.name : '')}>
      <s-scroll-box>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        {err && !d ? <s-button variant="primary" onClick={load}>Try again</s-button> : null}
        {!d && !err ? <s-text>Looking up the order…</s-text> : null}
        {p && !want ? (
          <s-section heading="What are they doing?">
            <s-stack direction="block" gap="base">
              {p.warn.map(w => <s-banner tone={w.level === 'red' ? 'critical' : 'warning'} heading={w.t} />)}
              <s-text>{'Still returnable: ' + (p.taps.length ? p.taps.map(t => t.title + ' x' + t.n).join(', ') + '. Shopify shows the exact amount, with tax and discounts, before you tap Refund.' : 'nothing')}</s-text>
              <s-text>{'Paid with ' + (p.ways.length ? p.ways.map(w => WAYS[w]).join(' and ') : 'unknown') + '.'}</s-text>
              <s-button variant="primary" disabled={!p.can} onClick={() => setWant('all')}>Returning everything</s-button>
              <s-button disabled={!p.can} onClick={() => setWant('some')}>Returning some items</s-button>
              <s-button disabled={!p.can} onClick={() => setWant('exchange')}>Swapping for something else</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {p && want ? (
          <s-section heading={want === 'exchange' ? 'Exchange, step by step' : 'Return, step by step'}>
            <s-stack direction="block" gap="base">
              {p.warn.map(w => <s-banner tone={w.level === 'red' ? 'critical' : 'warning'} heading={w.t} />)}
              {p.steps.map((s, i) => <s-text>{(i + 1) + '. ' + s}</s-text>)}
              <s-box padding="base">
                <s-text>{want === 'exchange' ? 'The refund goes to store credit on their customer profile.' : 'Shopify will send the money back to ' + (p.ways.length ? p.ways.map(w => WAYS[w]).join(' and ') : 'the way they paid') + ' unless you pick store credit.'}</s-text>
                {p.say.map(s => <s-text>{'Say: "' + s + '"'}</s-text>)}
              </s-box>
              {p.alt ? <s-banner tone="info" heading={p.alt} /> : null}
              <s-text>Close this with the X, then follow the steps on the order.</s-text>
              <s-button variant="secondary" onClick={() => setWant('')}>Back</s-button>
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}
