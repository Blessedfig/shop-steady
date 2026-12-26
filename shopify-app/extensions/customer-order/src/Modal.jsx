// "Customer order" inside Shopify POS: talk the order in, it fills itself in, tap to check out.
// Christian, Dec 22 2026: "A talk to order in thing, and then I could click to checkout. But it populates from that."
//   0. Talked in on a phone (Dec 26 2026)? The app's "Send to the register" puts it at the top here: one tap fills this
//      screen with today's stock and prices, then the cart. No keyboard.
//      One book, scanned or typed (Dec 26, Stock check folded in): POS's own search on the iPad shows it at once if it is on
//      the shelf, with "They want it: add to the sale". A scan never adds anything to the sale by itself.
//   1. Say it all at once, any number of books: "after god one through ten, death note all in one, kuma bear one, by
//      Christmas, for Heidi". Shopify doesn't let apps use the microphone, so the 🎤 on the iPad keyboard is the voice
//      path; no sound is kept, only the words. A second after the words stop, the books fill in below. A scan adds a book.
//   2. Each book: on the shelf, or where to order it, our cost, the price and the day it gets here. The store's own books
//      answer first; ones never carried are looked up after, while the screen already shows the rest. Tap a book to change it.
//   3. All on the shelf? One tap puts them in the sale. Something to order? Name, then the customer taps yes on their screen.
//   4. Shelf books go in the cart as real products, ordered ones as a deposit or paid in full, and the orders are saved to
//      the owner's list. The next tap is Shopify's own Checkout (apps can't take the payment).
// Rules: app/fastorder.js on the server (pos-api "fast"). Words and cart: shopify-app/shared/api.js.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, money, optionLine, day, coverUrl, customerChoices, lineView, cartPlan, fillCart, liveCounts, bookCount, newRid, onScan, tillLine, stockRows, hereWords } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

const PAUSE = 900; // ms after the last word before looking
const AGAIN = n => n < 36 ? 5000 : 30000; // an empty, open screen checks for an order sent from a phone: every 5 s for 3 minutes, then every 30 s
const NO = [['slow', 'Takes too long'], ['price', 'Too expensive'], ['used', 'Wanted it used'], ['elsewhere', 'Getting it elsewhere'], ['browsing', 'Just asking'], ['other', 'Other']];

function Modal() {
  const [step, setStep] = useState('ask');
  const [text, setText] = useState('');
  const [ans, setAns] = useState(null);
  const [fix, setFix] = useState({});
  const [used, setUsed] = useState(null); // null = whatever they said
  const [open, setOpen] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  const [err, setErr] = useState('');
  const [stale, setStale] = useState(false); // the words changed and the list below hasn't caught up: nothing can be sold from it
  const [waiting, setWaiting] = useState([]); // orders sent from a phone
  const [till, setTill] = useState(null); // the one of them on this screen
  const [shelf, setShelf] = useState(null); // one book asked for, and it's here
  const [saved, setSaved] = useState(null); // ids once the orders are on the owner's list
  const token = () => shopify.session.getSessionToken();
  const seq = useRef(0), timer = useRef(null), live = useRef({}), now = useRef({}), going = useRef(false), rid = useRef(newRid()), rung = useRef(false);
  now.current = { text, fix, used, name, till };

  // Three passes, each shown as soon as it's in: our own data, Shopify's count this second, then books we never carried.
  async function look(change) {
    clearTimeout(timer.current);
    const mine = ++seq.current, s = Object.assign({}, now.current, change || {});
    if (s.till && rung.current) return; // it's in the cart or on the list now: nothing here may change
    setShelf(null);
    if (!s.text.trim() && !s.till) { setAns(null); setStale(false); setBusy(false); setFinding(false); return; }
    const ask = extra => call(token, Object.assign({ action: 'fast', text: s.text, fix: s.fix, live: live.current }, s.till ? { till: s.till.id } : {}, s.used == null ? {} : { usedOk: s.used }, extra || {}));
    const show = r => { setAns(r); setStale(false); if (r.name && !now.current.name) setName(r.name); };
    setBusy(true); setStale(true); setErr('');
    const q = s.text.trim();
    if (!s.till && !Object.keys(s.fix).length && q.length <= 60 && !q.includes('\n') && shopify.productSearch) {
      shopify.productSearch.searchProducts({ queryString: q, first: 6 }).then(f => {
        const here = stockRows(f && f.items, q).filter(x => x.here > 0 && x.id).slice(0, 4);
        if (mine === seq.current && here.length) setShelf(here);
      }).catch(() => {}); // the server's answer below covers it
    }
    let r = await ask();
    if (mine !== seq.current) return; // newer words are already being looked up
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    show(r);
    const ids = r.lines.map(l => +l.variantId).filter(Boolean).slice(0, 50);
    let changed = false;
    try {
      const got = ids.length ? await shopify.productSearch.fetchProductVariantsWithIds(ids) : null;
      const diff = liveCounts(got && got.fetchedResources, r.lines);
      changed = Object.keys(diff).length > 0;
      live.current = Object.assign({}, live.current, diff);
    } catch (e) { /* the server's count (up to 15 minutes old) stays */ }
    if (mine !== seq.current || (!changed && !r.looking)) return;
    setFinding(r.looking);
    r = await ask(r.looking ? { find: true } : null);
    if (mine !== seq.current) return;
    setFinding(false);
    if (!r.error) show(r);
  }
  const say = t => { setText(t); setStale(true); clearTimeout(timer.current); timer.current = setTimeout(() => look({ text: t }), PAUSE); };
  const change = (key, f) => { const next = Object.assign({}, fix, { [key]: Object.assign({}, fix[key], f) }); setFix(next); look({ fix: next }); };

  // one scanner subscription for the whole screen; a scanned book is added to what was said
  const scanRef = useRef(null);
  scanRef.current = code => { if (step !== 'ask') return; const t = (now.current.text.trim() + '\n' + code).trim(); setText(t); look({ text: t }); };
  // Orders sent from a phone: asked for when this opens, then only while it is open and empty.
  useEffect(() => {
    if (step !== 'ask' || text || till) return;
    let on = true, t = null, n = 0;
    const check = async () => {
      const r = await call(token, { action: 'till' });
      if (!on) return;
      if (r && r.list) setWaiting(r.list);
      t = setTimeout(check, AGAIN(n++));
    };
    check();
    return () => { on = false; clearTimeout(t); };
  }, [step, !text, !till]);
  function take(x) { setTill(x); setName(x.name || ''); setPhone(x.contact || ''); setFix(x.fix || {}); look({ till: x, fix: x.fix || {}, text: '' }); }
  async function sell(it) {
    try { await shopify.cart.addLineItem(it.id, 1); shopify.toast.show('Added to the sale: ' + it.title); window.close(); }
    catch (e) { setErr('Couldn\'t add it. Scan it on the main screen instead.'); }
  }
  // a phone order with nothing to save (all off the shelf) is marked as rung up before the cart is filled, so only one iPad can
  async function claim() {
    if (!till || rung.current) return true;
    const r = await call(token, { action: 'till-done', id: till.id, rid: rid.current });
    if (r.error) { setErr(r.error); return false; }
    rung.current = true;
    return true;
  }
  useEffect(() => {
    const off = onScan(shopify.scanner, code => scanRef.current(code)); // not the last customer's scan
    return () => { clearTimeout(timer.current); off(); };
  }, []);

  const t = ans && ans.totals;
  const priced = !!t && !busy && !stale && !t.unknown && t.pull + t.get > 0; // enough to go on to their name
  const ready = priced && !finding; // everything looked up: only then can they say yes
  const statement = ans && ans.statement ? [ans.statement.all, ans.lines.some(l => l.order && l.pick && l.pick.used) ? ans.statement.used : ''].filter(Boolean) : [];

  async function save(extra) {
    const r = await call(token, Object.assign({ action: 'saveall', rid: rid.current, till: till ? till.id : '', text, name, contact: phone, needBy: ans.needBy, lines: ans.lines.filter(l => l.order && l.state === 'ok'), said: ans.say + '\n' + statement.concat(ans.statement.deposit).join(' ') }, extra));
    if (r.error) setErr(r.error); else rung.current = true;
    return r.error ? null : r.ids;
  }
  // saves the orders once, fills the cart, closes: Checkout is the next tap
  const once = f => async (...a) => { if (busy || going.current) return; going.current = true; try { await f(...a); } finally { going.current = false; } };
  const checkOut = once(async (full, agreedBy) => {
    clearTimeout(timer.current); seq.current++; // no lookup may change the order while it's being rung
    setBusy(true); setErr('');
    let ids = saved;
    if (!ids && t.get) { ids = await save({ agreedBy }); if (!ids) { setBusy(false); return; } setSaved(ids); }
    if (!t.get && !(await claim())) { setBusy(false); return; }
    const plan = cartPlan(ans, full, ids), r = await fillCart(shopify.cart, plan);
    if (!r.ok) {
      setBusy(false); setStep('stuck');
      setErr('"' + r.failed + '" wouldn\'t go in the cart, so ' + (r.left ? 'some items may still be there. Check the cart.' : 'nothing was added.'));
      return;
    }
    // In the cart isn't paid. The finished sale marks it paid by itself (shopify-sync, within about 5 minutes); this only
    // notes that it was rung up, so the board can say so when no payment follows.
    if (ids && ids.length) await call(token, { action: 'move', ids, to: 'cart', titles: plan.filter(x => /^Special order/.test(x.title)).map(x => x.title) }, undefined, 4000);
    shopify.toast.show(bookCount(t) + ' in the cart. Tap Checkout.');
    setBusy(false);
    try { window.close(); } catch (e) { setStep('done'); }
  });
  const noThanks = once(async why => {
    setBusy(true);
    const ids = orders.length ? await save({ declined: true, why }) : await claim();
    setBusy(false);
    if (!ids) return;
    shopify.toast.show('Noted. Thanks for asking!');
    try { window.close(); } catch (e) { restart(); }
  });
  function restart() { seq.current++; rid.current = newRid(); rung.current = false; setTill(null); setShelf(null); setWaiting([]); setStale(false); live.current = {}; setText(''); setAns(null); setFix({}); setUsed(null); setName(''); setPhone(''); setSaved(null); setErr(''); setBusy(false); setFinding(false); setStep('ask'); }

  const line = ans && ans.lines.find(l => l.key === open);
  const orders = ans ? ans.lines.filter(l => l.order) : [], solo = ans && ans.lines.length === 1 && orders.length === 1 ? orders[0] : null;
  const choices = solo && solo.pick ? customerChoices({ options: solo.options, pick: solo.pick.id, usedOk: ans.usedOk }) : [];
  return (
    <s-page heading="Customer order">
      <s-scroll-box>
        {err ? <s-banner tone="critical" heading={err} /> : null}
        {step === 'ask' ? (
          <s-section heading="What do they want?">
            <s-stack direction="block" gap="base">
              {!text && !till ? waiting.map(x => { const v = tillLine(x); return (
                <s-clickable onClick={() => take(x)}>
                  <s-box padding="base">
                    <s-heading>{'From the phone: ' + v.name}</s-heading>
                    <s-text>{v.detail + '. Tap to ring it up.'}</s-text>
                  </s-box>
                </s-clickable>); }) : null}
              {till ? <s-heading>{'From the phone: ' + tillLine(till).name}</s-heading> : null}
              {till ? <s-text>{[till.contact, till.cond ? 'used copy OK if ' + till.cond.toLowerCase() : '', 'Scan to add a book'].filter(Boolean).join(' · ')}</s-text> : (
              <s-text-area label="Say it all, or type it" details="Tap the 🎤 on the keyboard and talk: every book, when they need it, their name. Or scan. It fills in below." maxLength={1500} value={text} onInput={e => say(e.currentTarget.value)} />)}
              {err && stale && !busy ? <s-button variant="primary" onClick={() => look()}>Try again</s-button> : null}
              {shelf ? <s-heading>On the shelf now</s-heading> : null}
              {shelf ? shelf.map(it => (
                <s-box padding="small">
                  <s-stack direction="inline" gap="base">
                    {it.img ? <s-image src={it.img} alt={it.title} inlineSize="64px" /> : null}
                    <s-stack direction="block" gap="small">
                      <s-heading>{it.title}</s-heading>
                      <s-text>{money(it.price) + ' · ' + hereWords(it)}</s-text>
                      <s-button variant="primary" onClick={() => sell(it)}>They want it: add to the sale</s-button>
                    </s-stack>
                  </s-stack>
                </s-box>)) : null}
              {shelf ? <s-button onClick={() => setShelf(null)}>Not the right one, or they want it ordered</s-button> : null}
              {busy && !ans && !shelf ? <s-text>Looking…</s-text> : null}
              {ans && !ans.lines.length ? <s-text>No book in that yet. Say a title, or put each book on its own line.</s-text> : null}
              {ans && ans.lines.length ? <s-text>{[ans.needBy ? 'Needs it by ' + day(ans.needBy) : till && till.norush ? 'No rush' : 'No date said: ask when they need it', ans.usedOk ? 'used is OK' : 'new copies only'].join(' · ')}</s-text> : null}
              {ans && !shelf ? ans.lines.map(l => { const v = lineView(l); return (
                <s-clickable onClick={() => { setOpen(l.key); setStep('line'); }}>
                  <s-box padding="small">
                    <s-heading>{v.price + '  ' + v.name}</s-heading>
                    <s-text tone={v.alert ? 'critical' : 'auto'}>{v.detail}</s-text>
                  </s-box>
                </s-clickable>); }) : null}
              {finding ? <s-text>Looking up the ones we've never carried…</s-text> : null}
              {t && t.late ? <s-banner tone="warning" heading={'Something here arrives after ' + day(ans.needBy) + '. Tell them before they say yes.'} /> : null}
              {ans && ans.say && !shelf ? <s-box padding="base"><s-text>{'Say: "' + ans.say + '"'}</s-text></s-box> : null}
              {till && ready && Math.abs(t.total - till.total) >= 0.01 ? <s-banner tone="warning" heading={'It was ' + money(till.total) + ' on the phone and is ' + money(t.total) + ' now. Tell them first.'} /> : null}
              {till && t && t.get && name.trim() ? (
                <s-stack direction="block" gap="base">
                  {(till.paid === 'full' ? [true, false] : [false, true]).map((full, i) => (
                    <s-button variant={i ? 'secondary' : 'primary'} loading={busy} disabled={!ready} onClick={() => checkOut(full, 'said yes out loud, order talked in on a phone')}>{full ? 'Put it in the cart, paying in full: ' + money(t.total) : 'Put it in the cart with a deposit: ' + money(t.today) + ' today'}</s-button>
                  ))}
                  <s-button variant="secondary" disabled={!ready} onClick={() => setStep('agree')}>Let them read it and tap yes</s-button>
                </s-stack>
              ) : ans && ans.lines.length && !shelf ? (
                t.get || t.unknown
                  ? <s-button variant="primary" disabled={!priced} onClick={() => setStep('who')}>They want it</s-button>
                  : <s-button variant="primary" loading={busy} disabled={!ready} onClick={() => checkOut(true)}>{'Put ' + bookCount(t) + ' in the sale'}</s-button>
              ) : null}
              {ans && ans.lines.length && !shelf ? <s-switch label="Used copies are fine" checked={ans.usedOk} onChange={e => { const u = e.currentTarget.checked; setUsed(u); look({ used: u }); }} /> : null}
              {till ? <s-button variant="secondary" disabled={busy} onClick={() => setStep('nothanks')}>They don't want it now</s-button> : null}
              {text || till ? <s-button variant="secondary" disabled={busy && !!till} onClick={restart}>{till ? 'Go back, leave it waiting' : 'Start over'}</s-button> : null}
            </s-stack>
          </s-section>
        ) : null}
        {step === 'line' && line ? (
          <s-section heading={line.title || line.ask}>
            <s-stack direction="block" gap="base">
              {coverUrl(line.isbn) ? <s-image src={coverUrl(line.isbn)} alt={'Cover of ' + (line.title || line.ask)} inlineSize="auto" /> : null}
              <s-text>{(line.isbn ? 'ISBN ' + line.isbn + ' · ' : 'No ISBN yet · ') + lineView(line).detail}</s-text>
              <s-number-field label="How many" min={1} max={99} value={String(line.qty)} onChange={e => change(line.key, { qty: +e.currentTarget.value })} />
              {line.shelf && line.list ? null : <s-number-field label="Cover price" value={line.list ? String(line.list) : ''} onChange={e => change(line.key, { list: +e.currentTarget.value })} />}
              {line.shelf ? <s-button onClick={() => change(line.key, { orderAll: true })}>It isn't on the shelf: order it</s-button> : null}
              {!line.shelf && line.have ? <s-button onClick={() => change(line.key, { orderAll: false })}>Found it on the shelf</s-button> : null}
              {line.raised ? <s-button onClick={() => change(line.key, { cover: true })}>{'Charge the cover price, ' + money(line.list) + ', instead'}</s-button> : null}
              {!line.isbn ? <s-text-field label="ISBN, if you have it" onChange={e => change(line.key, { isbn: e.currentTarget.value })} /> : null}
              {line.order ? <s-heading>Where to get it (tap to choose)</s-heading> : null}
              {line.options.map(o => o.typeIt ? (
                <s-number-field label={o.t + ': price with shipping'} onChange={e => change(line.key, { pick: o.id, typed: Object.assign({}, (fix[line.key] || {}).typed, { [o.id]: +e.currentTarget.value }) })} />
              ) : (
                <s-clickable onClick={() => change(line.key, { pick: o.id })}>
                  <s-box padding="small"><s-text>{(line.pick && line.pick.id === o.id ? '✓ ' : '') + optionLine(o) + ' · charge ' + money(o.charge)}</s-text></s-box>
                </s-clickable>
              ))}
              <s-button variant="primary" onClick={() => setStep('ask')}>Done</s-button>
              <s-button variant="secondary" tone="critical" onClick={() => { change(line.key, { off: true }); setStep('ask'); }}>Take it off the order</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'line' && !line ? <s-section heading="Updating"><s-button onClick={() => setStep('ask')}>Back to the order</s-button></s-section> : null}
        {step === 'who' ? (
          <s-section heading="Who is it for?">
            <s-stack direction="block" gap="base">
              <s-text-field label="Their name" value={name} onInput={e => setName(e.currentTarget.value)} />
              <s-text-field label="Phone or email (for the 'it's here' message)" value={phone} onInput={e => setPhone(e.currentTarget.value)} />
              <s-button variant="primary" disabled={!name.trim() || !priced} onClick={() => setStep('agree')}>Turn the iPad to them</s-button>
              <s-text>{'On the phone? Read this to them: "' + ans.say + ' ' + statement.join(' ') + '"'}</s-text>
              <s-button loading={busy} disabled={!name.trim() || !ready} onClick={() => checkOut(false, 'said yes out loud')}>{'They said yes out loud: ' + money(t.today) + ' today'}</s-button>
              <s-button variant="secondary" onClick={() => setStep('ask')}>Back</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'agree' && ans ? (
          <s-section heading={'Your order, ' + name}>
            <s-stack direction="block" gap="base">
              {solo && coverUrl(solo.isbn) ? <s-image src={coverUrl(solo.isbn)} alt={'Cover of ' + (solo.title || solo.ask)} inlineSize="auto" /> : null}
              {ans.lines.map(l => <s-text>{money(l.price * l.qty) + '  ' + (l.title || l.ask) + (l.qty > 1 ? ' × ' + l.qty : '') + (l.order ? ' · ' + (l.pick && l.pick.used ? 'used, ' : '') + 'here about ' + day(l.pick && l.pick.at) : ' · here now')}</s-text>)}
              {choices.length > 1 ? (
                <s-stack direction="inline" gap="base">
                  {choices.map(c => <s-button variant={solo.pick.id === c.id ? 'primary' : 'secondary'} disabled={busy} onClick={() => change(solo.key, { pick: c.id })}>{c.t + ': ' + money(c.charge) + ', about ' + day(c.at)}</s-button>)}
                </s-stack>
              ) : null}
              <s-heading>{money(t.total) + ' plus tax'}</s-heading>
              {statement.concat(ans.statement.deposit).map(x => <s-text>{x}</s-text>)}
              <s-button variant="primary" loading={busy} disabled={!ready} onClick={() => checkOut(false, 'customer tapped I agree')}>{'Yes, I agree: pay ' + money(t.today) + ' today, ' + money(t.total - t.today) + ' at pickup'}</s-button>
              <s-button variant="primary" loading={busy} disabled={!ready} onClick={() => checkOut(true, 'customer tapped I agree')}>{'Yes, I agree: pay all ' + money(t.total) + ' now'}</s-button>
              <s-button variant="secondary" disabled={busy} onClick={() => setStep('nothanks')}>No thanks</s-button>
              <s-button variant="secondary" disabled={busy} onClick={() => setStep(till ? 'ask' : 'who')}>Hand it back to the store</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'nothanks' ? (
          <s-section heading="No problem. What's the reason?">
            <s-stack direction="block" gap="base">
              {NO.map(r => <s-button disabled={busy} onClick={() => noThanks(r[0])}>{r[1]}</s-button>)}
              <s-button variant="secondary" onClick={() => setStep(till ? 'ask' : 'agree')}>Back</s-button>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'stuck' ? (
          <s-section heading={saved ? 'The order is saved. The cart isn\'t filled.' : 'The cart isn\'t filled'}>
            <s-stack direction="block" gap="base">
              <s-button variant="primary" loading={busy} onClick={() => checkOut(false)}>{t.get ? 'Try again: ' + money(t.today) + ' today' : 'Try again'}</s-button>
              {t.get ? <s-button loading={busy} onClick={() => checkOut(true)}>{'Try again: all ' + money(t.total) + ' now'}</s-button> : null}
              <s-text>Still stuck? Ring it by hand: scan the shelf books, and add a custom sale with the title for each ordered one.</s-text>
            </s-stack>
          </s-section>
        ) : null}
        {step === 'done' ? (
          <s-section heading="In the cart">
            <s-stack direction="block" gap="base">
              <s-text>Close this with the X at the top, then tap Checkout.</s-text>
              <s-button onClick={restart}>Next customer</s-button>
            </s-stack>
          </s-section>
        ) : null}
      </s-scroll-box>
    </s-page>
  );
}
