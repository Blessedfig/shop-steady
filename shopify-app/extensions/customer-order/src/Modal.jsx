// "Customer order" inside Shopify POS. Christian, Dec 19 2026: listen to what the customer (or the employee) says, then
// immediately look up where it can be ordered from, the margin and the delivery date; read it back so everyone agrees.
// Steps (one primary button each, big targets, Laws of UX rules in book-intake/design/ux-rules.md):
//   0. Shelf first (Dec 26, Christian folded Stock check in here): a scan or a typed title checks POS's own product
//      search on the iPad (instant, live counts, nothing added to the sale). On the shelf: cover, price, count and
//      "They want it: add to the sale". Not on the shelf: straight on to the order quote below.
//   1. What do they want? Type, or tap the 🎤 on the iPad keyboard and say it ("the third Wandering Inn by Christmas,
//      used is fine, for Heidi"). Scanning a barcode fills the ISBN. Shopify POS doesn't let apps use the microphone,
//      so the keyboard's own dictation is the voice path; no sound is ever kept, only the words.
//   2. The answer: on the shelf? Every way to get it with cost WITH shipping, margin, arrival and in time or not; the
//      recommended one first and the words to say. Tap another to choose it. Price is raised to keep 50% if needed.
//   3. Read it back: the book, price, deposit, date, and the store's statement, out loud. Name and phone. "They said yes".
//   4. Saved to the owner's list in Downtown Stube; add the deposit to the cart as a custom sale in one tap.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, money, optionLine, quoteView, depositFor, day } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

function Modal() {
  const [step, setStep] = useState('ask');
  const [text, setText] = useState('');
  const [isbn, setIsbn] = useState('');
  const [list, setList] = useState('');
  const [q, setQ] = useState(null);
  const [pick, setPick] = useState('');
  const [typed, setTyped] = useState({});
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [yes, setYes] = useState(false);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [savedId, setSavedId] = useState('');
  const [shelf, setShelf] = useState(null); // in-stock matches from the shelf check, or null
  const asked = useRef({ code: '', words: '' });
  const token = () => shopify.session.getSessionToken();
  // the store's deposit share (the quote's deposit over its price), 50% if unknown
  const share = () => q && q.price > 0 && q.deposit != null ? q.deposit / q.price : 0.5;

  // a scanned barcode fills the ISBN (and starts the lookup when nothing was typed). One subscription for the whole
  // modal; the typed text is read through a ref so typing doesn't resubscribe on every key.
  const textRef = useRef(''); textRef.current = text;
  const lookRef = useRef(null);
  const seq = useRef(0);
  const [added, setAdded] = useState(false);
  // Speed (Christian, Dec 26: "takes forever to load"): while staff are still typing, fetch the Shopify sign-in and wake
  // our server, so the first lookup doesn't also pay for those. Nothing shows; a failure here is ignored.
  useEffect(() => { call(token, { action: 'plan' }).catch(() => {}); }, []);
  useEffect(() => {
    const off = shopify.scanner && shopify.scanner.scannerData && shopify.scanner.scannerData.current.subscribe(d => { if (d && d.data){ setIsbn(String(d.data)); startRef.current(String(d.data), textRef.current ? null : ''); } });
    return () => { if (typeof off === 'function') off(); };
  }, []);

  async function look(code, words, extra) {
    const mine = ++seq.current;
    setBusy(true); setErr('');
    const r = await call(token, Object.assign({ action: 'quote', text: words != null ? words : text, isbn: code != null ? code : isbn, list: +list || undefined, typed }, extra || {}));
    if (mine !== seq.current) return; // an older lookup finished after a newer one started
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setQ(r); setPick(r.pick); if (r.said && r.said.name && !name) setName(r.said.name); if (!list && r.list) setList(String(r.list));
    setStep('quote');
  }
  lookRef.current = look;
  // shelf first: POS's own search on the iPad; anything here -> show it; nothing here -> the order quote
  const startRef = useRef(null);
  async function start(code, words) {
    const c = String(code != null ? code : isbn).trim(), w = words != null ? words : text, s = c || String(w).trim();
    if (!s) return;
    asked.current = { code: c, words: w };
    const mine = ++seq.current;
    setBusy(true); setErr(''); setShelf(null);
    let rows = null;
    try { if (shopify.productSearch && s.length <= 60) rows = stockRows((await shopify.productSearch.searchProducts({ queryString: s, first: 6 })).items, s); } catch (e) { rows = null; }
    if (mine !== seq.current) return; // a newer scan came in
    const here = (rows || []).filter(r => r.here > 0 && r.id);
    if (here.length) { setBusy(false); setShelf(here.slice(0, 4)); return; }
    look(c, w);
  }
  startRef.current = start;
  async function sell(it) {
    try { await shopify.cart.addLineItem(it.id, 1); shopify.toast.show('Added to the sale: ' + it.title); window.close(); }
    catch (e) { setErr('Couldn\'t add it. Scan it on the main screen instead.'); }
  }
  async function save(tapped, opt) {
    const o = opt || {};
    const v = quoteView(q, pick); if (!v.chosen) return '';
    setBusy(true); setErr('');
    const dep = depositFor(v.charge, share());
    const r = await call(token, { action: 'save', req: { text, title: q.ask, author: q.author, isbn: q.isbn, list: q.list, price: v.charge, deposit: dep, needBy: q.needBy,
      name, contact: phone, agreed: !o.declined, agreedBy: o.declined ? '' : tapped === true ? 'customer tapped I agree' : 'said yes out loud', declined: !!o.declined, why: o.why || '', said: q.readBack ? q.readBack.text : '', pick: { id: v.chosen.id, t: v.chosen.t, cost: v.chosen.cost, margin: v.chosen.margin, at: v.chosen.at, used: v.chosen.used } } });
    setBusy(false);
    if (r.error) { setErr(r.error); return ''; }
    setSavedId(r.id || '');
    if (!o.stay) setStep('done');
    return r.id || 'saved';
  }
  // the customer's yes: save, put the charge in the cart, close. Shopify's Checkout is the next tap.
  async function agreeAndPay(fullNow) {
    if (added || busy) return;
    const id = await save(true, { stay: true });
    if (!id) return;
    if (await toCart(fullNow, id === 'saved' ? '' : id)) { try { window.close(); } catch (e) { setStep('done'); } }
    else setStep('done');
  }
  async function noThanks(why) {
    if (busy) return;
    const id = await save(false, { declined: true, why, stay: true });
    if (!id) return;
    shopify.toast.show('Noted. Thanks for asking!');
    try { window.close(); } catch (e) { setStep('ask'); setQ(null); }
  }
  const addDeposit = () => toCart(full, savedId);
  async function toCart(full, savedId) {
    if (added) return false; // one charge per order, even on a double tap
    setAdded(true);
    const v = quoteView(q, pick), dep = full ? v.charge : depositFor(v.charge, share());
    // a deposit isn't taxed until the sale is finished; paid in full is the sale, so it's taxed now
    try { const uuid = await shopify.cart.addCustomSale({ title: (full ? 'Special order (paid in full): ' : 'Special order deposit: ') + q.ask + ' (about ' + day(v.chosen.at) + ')', price: (+dep).toFixed(2), quantity: 1, taxable: !!full });
      // tag the line with the order's id so the sale can be matched to this order exactly (order tracker, sales sync)
      if (uuid && savedId) { try { await shopify.cart.addLineItemProperties(uuid, { 'Special order': savedId }); } catch (e) { /* matching falls back to amount + date */ } }
      shopify.toast.show(full ? 'Added to the cart, paid in full' : 'Deposit added to the cart');
      // mark it paid on the Special orders board, so the alarm rings if nobody orders it
      if (savedId) call(token, { action: 'move', id: savedId, to: 'paid', full });
      return true; }
    catch (e) { setAdded(false); setErr('Couldn\'t add it to the cart. Ring a custom sale for ' + money(dep) + ' called "Special order deposit".'); return false; }
  }

  const v = quoteView(q, pick);
  const choices = customerChoices(q, pick);
  return (
    <s-page heading="Customer order">
      <s-scroll-box>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        {step === 'ask' ? (
          <s-section heading="What do they want?">
            <s-stack direction="block" gap="base">
              <s-text-area label="Say it or type it" details="Tap the 🎤 on the keyboard to talk. Title, which one, when they need it, if used is OK, their name." value={text} onInput={e => setText(e.currentTarget.value)} />
              <s-text-field label="ISBN (or scan the barcode)" value={isbn} onInput={e => setIsbn(e.currentTarget.value)} />
              <s-number-field label="Cover price, if you know it" value={list} onInput={e => setList(e.currentTarget.value)} />
              <s-button variant="primary" disabled={busy || (!text.trim() && !isbn.trim())} loading={busy} onClick={() => start()}>Look it up</s-button>
              <s-text>Scan a book any time: it checks the shelf first and never adds it to the sale by itself.</s-text>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'ask' && shelf ? (
          <s-section heading="On the shelf now">
            <s-stack direction="block" gap="base">
              {shelf.map(it => (
                <s-box padding="small">
                  <s-stack direction="inline" gap="base">
                    {it.img ? <s-image src={it.img} alt={it.title} inlineSize="64px" /> : null}
                    <s-stack direction="block" gap="small">
                      <s-heading>{it.title}</s-heading>
                      <s-text>{money(it.price) + ' · ' + hereWords(it)}</s-text>
                      {shopify.cart ? <s-button variant="primary" onClick={() => sell(it)}>They want it: add to the sale</s-button> : null}
                    </s-stack>
                  </s-stack>
                </s-box>
              ))}
              <s-button onClick={() => { setShelf(null); look(asked.current.code, asked.current.words); }} disabled={busy}>Not the right one, or they want it ordered</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'quote' && v ? (
          <s-section heading={q.ask + (q.author ? ' by ' + q.author : '')}>
            <s-stack direction="block" gap="base">
              {coverUrl(q.isbn) ? <s-image src={coverUrl(q.isbn)} alt={'Cover of ' + q.ask} inlineSize="auto" /> : null}
              <s-text>{(q.isbn ? 'ISBN ' + q.isbn + ' · ' : '') + v.tags.join(' · ')}</s-text>
              {(q.cands || []).length > 1 ? <s-text>Other books with that name: {q.cands.slice(1, 4).map(c => c.title + (c.author ? ' (' + c.author + ')' : '')).join('; ')}. Ask which one they mean.</s-text> : null}
              {v.shelf ? <s-banner tone="success" heading={v.shelf} /> : null}
              {v.warn ? <s-banner tone="warning" heading={v.warn} /> : null}
              {!q.list ? <s-number-field label="Cover price (needed for the margin)" value={list} onChange={e => { setList(e.currentTarget.value); }} /> : null}
              {v.chosen ? (
                <s-box padding="base">
                  <s-heading>{'Recommended: ' + v.chosen.t}</s-heading>
                  <s-text>{optionLine(v.chosen)}</s-text>
                  <s-text>{'Say: "' + v.say + '"'}</s-text>
                  {v.raised ? <s-text>{'Price raised from ' + money(q.list) + ' to keep the margin with this shipping.'}</s-text> : null}
                </s-box>
              ) : <s-text>No way to price it yet. Type the cover price, or the price with shipping for one of these:</s-text>}
              {v.others.map(o => (
                <s-clickable onClick={() => setPick(o.id)}>
                  <s-box padding="small"><s-text>{optionLine(o)}</s-text></s-box>
                </s-clickable>
              ))}
              {v.others.concat(v.chosen ? [v.chosen] : []).filter(o => o.typeIt).map(o => (
                <s-number-field label={o.t + ': price with shipping'} value={typed[o.id] || ''} onChange={e => setTyped(Object.assign({}, typed, { [o.id]: e.currentTarget.value }))} />
              ))}
              <s-stack direction="inline" gap="base">
                <s-button onClick={() => look(q.isbn, null, { usedOk: q.usedOk })} disabled={busy}>Update</s-button>
                <s-button variant="primary" disabled={!v.chosen} onClick={() => setStep('read')}>Read it back</s-button>
              </s-stack>
              <s-button variant="secondary" onClick={() => { setStep('ask'); setQ(null); }}>Start over</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'read' && v ? (
          <s-section heading="Read it back to them">
            <s-stack direction="block" gap="base">
              {(q.readBack.lines || []).map(l => <s-text>{l.replace(/Price \$[\d.]+/, 'Price ' + money(v.charge))}</s-text>)}
              <s-box padding="base"><s-text>{'Say: "' + (q.readBack.say || []).join(' ') + '"'}</s-text></s-box>
              <s-text-field label="Their name" value={name} onInput={e => setName(e.currentTarget.value)} />
              <s-text-field label="Phone or email (for the 'it's here' message)" value={phone} onInput={e => setPhone(e.currentTarget.value)} />
              <s-button variant="primary" disabled={!name.trim()} onClick={() => setStep('agree')}>Turn the iPad to them: "Agree to the order"</s-button>
              <s-switch label="They said yes out loud instead (phone order)" checked={yes} onChange={e => setYes(e.currentTarget.checked)} />
              {yes ? <s-button disabled={!name.trim() || busy} loading={busy} onClick={save}>Save the order</s-button> : null}
              <s-button variant="secondary" onClick={() => setStep('quote')}>Back</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'agree' && v ? (
          <s-section heading="Your special order">
            <s-stack direction="block" gap="base">
              {coverUrl(q.isbn) ? <s-image src={coverUrl(q.isbn)} alt={'Cover of ' + q.ask} inlineSize="auto" /> : null}
              <s-heading>{q.ask + (q.author ? ' by ' + q.author : '')}</s-heading>
              {choices.length > 1 ? (
                <s-stack direction="inline" gap="base">
                  {choices.map(c => <s-button variant={v.chosen && v.chosen.id === c.id ? 'primary' : 'secondary'} onClick={() => setPick(c.id)}>{c.t + ': ' + money(c.charge) + ', about ' + day(c.at)}</s-button>)}
                </s-stack>
              ) : null}
              <s-text>{(v.chosen && v.chosen.used ? 'Used copy' : 'New copy') + ' · ' + money(v.charge) + ' · should be here about ' + day(v.chosen.at) + ' · for ' + name}</s-text>
              {(q.readBack.say || []).map(t => <s-text>{t}</s-text>)}
              <s-button variant="primary" loading={busy} disabled={busy || added} onClick={() => agreeAndPay(false)}>{'Yes, I agree: pay the ' + money(depositFor(v.charge, share())) + ' deposit'}</s-button>
              <s-button variant="primary" loading={busy} disabled={busy || added} onClick={() => agreeAndPay(true)}>{'Yes, I agree: pay all ' + money(v.charge) + ' now'}</s-button>
              <s-text>Next: the register's Checkout screen takes the payment.</s-text>
              <s-button variant="secondary" disabled={busy} onClick={() => setStep('nothanks')}>No thanks</s-button>
              <s-button variant="secondary" onClick={() => setStep('read')}>Hand it back to the store</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'nothanks' && v ? (
          <s-section heading="No problem. What's the reason?">
            <s-stack direction="block" gap="base">
              {[['slow', 'Takes too long'], ['price', 'Too expensive'], ['used', 'Wanted it used'], ['elsewhere', 'Getting it elsewhere'], ['browsing', 'Just asking'], ['other', 'Other']].map(r =>
                <s-button disabled={busy} onClick={() => noThanks(r[0])}>{r[1]}</s-button>)}
              <s-button variant="secondary" onClick={() => setStep('agree')}>Back</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'done' && v ? (
          <s-section heading="Saved">
            <s-stack direction="block" gap="base">
              <s-text>{'On the owner\'s order list in Downtown Stube: ' + q.ask + ' for ' + name + '.'}</s-text>
              <s-switch label={'Charge it all now (' + money(v.charge) + ') instead of a deposit'} checked={full} onChange={e => setFull(e.currentTarget.checked)} />
              <s-button variant="primary" disabled={added} onClick={addDeposit}>{full ? 'Add ' + money(v.charge) + ' (paid in full) to the cart' : 'Add the ' + money(depositFor(v.charge, share())) + ' deposit to the cart'}</s-button>
              <s-text>Then check out as usual. No charge today? Close this with the X at the top.</s-text>
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}
