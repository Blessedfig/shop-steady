// "Ready to open?" Reviews and Christian (Dec 19 2026): the card reader, scanner and printer drop out, and staff find
// out mid-sale with a line waiting. This checks them before opening.
// Dec 21 2026 rework ("make it automatic, show me where to tap"): everything POS can see is checked on its own and
// re-checked every few seconds (internet, printer, whether a scanner is attached, any scan). Only what Shopify hides
// from apps (card reader, did the drawer really open) asks a person, one thing at a time, with numbered taps.
// Shopify doesn't let add-ons open its Settings screens, so the steps say exactly where to tap. Today's answers are kept
// on this iPad, so closing the check to look at Settings and coming back doesn't start over. When everything is green
// it saves to the owner's log in Downtown Stube by itself.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, openSummary, openNext, OPEN_STEPS } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

const TEST_PAGE = 'https://blessedfig.github.io/shop-steady/app/print-test.html';
const NAMES = { internet: 'Internet', printer: 'Receipt printer', drawer: 'Cash drawer', scanner: 'Barcode scanner', reader: 'Card reader' };
const today = () => { const d = new Date(); return 'open-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };

function Modal() {
  const [r, setR] = useState({ internet: null, printer: null, scanner: null, reader: null, drawer: null });
  const [printers, setPrinters] = useState([]);
  const [popped, setPopped] = useState(false);
  const [sent, setSent] = useState(false);
  const loaded = useRef(false);
  const set = (k, v) => setR(x => (x[k] === v ? x : Object.assign({}, x, { [k]: v })));

  // Pick up where we left off today (the person may have closed this to look at POS Settings).
  useEffect(() => {
    const st = shopify.storage;
    (st ? st.get(today()) : Promise.resolve(null)).then(saved => {
      if (saved && saved.r) { setR(x => Object.assign({}, saved.r, pickLive(x))); setSent(!!saved.sent); }
      loaded.current = true;
    }).catch(() => { loaded.current = true; });
  }, []);
  useEffect(() => {
    if (loaded.current && shopify.storage) shopify.storage.set(today(), { r, sent }).catch(() => {});
  }, [r, sent]);

  // Automatic checks: internet, printer, scanner.
  useEffect(() => {
    const c = shopify.connectivity && shopify.connectivity.current;
    if (c && c.value) set('internet', c.value.internetConnected === 'Connected');
    const offC = c && c.subscribe ? c.subscribe(v => set('internet', v.internetConnected === 'Connected')) : null;

    let tries = 0;
    const lookPrinters = () => (shopify.printing ? shopify.printing.getPrinters() : Promise.resolve([])).then(ps => {
      ps = ps || []; tries++; setPrinters(ps);
      if (ps.some(p => p.connected)) set('printer', true);
      else if (tries >= 2) set('printer', false); // gave it a moment to wake up; keeps re-checking and turns green by itself
    }).catch(() => {});
    lookPrinters();
    const tP = setInterval(lookPrinters, 4000);

    const src = shopify.scanner && shopify.scanner.sources && shopify.scanner.sources.current;
    const hasExternal = v => Array.isArray(v) && v.indexOf('external') >= 0;
    if (src && hasExternal(src.value)) set('scanner', true);
    const offSrc = src && src.subscribe ? src.subscribe(v => { if (hasExternal(v)) set('scanner', true); }) : null;
    const s = shopify.scanner && shopify.scanner.scannerData && shopify.scanner.scannerData.current;
    const offS = s && s.subscribe ? s.subscribe(d => { if (d && d.data) set('scanner', true); }) : null;

    return () => { clearInterval(tP); [offC, offSrc, offS].forEach(f => { if (typeof f === 'function') f(); }); };
  }, []);

  const sum = openSummary(r);
  const next = openNext(r);

  // Everything green: save to the owner's log without another tap.
  useEffect(() => {
    if (sum.ready && !sent) finish();
  }, [sum.ready]);

  async function finish() {
    setSent(true);
    try { await call(() => shopify.session.getSessionToken(), { action: 'opened', checks: r, device: shopify.device ? shopify.device.name : '' }); } catch (e) {}
    shopify.toast.show(openSummary(r).ready ? 'Ready. Have a good day!' : 'Saved for the owner');
  }
  async function testPrint() {
    try { const p = printers.find(x => x.connected); await shopify.printing.print(TEST_PAGE, p ? { printer: p } : undefined); set('printer', true); }
    catch (e) { set('printer', false); }
  }
  async function popDrawer() {
    try { await shopify.cashDrawer.open(); setPopped(true); } catch (e) { set('drawer', false); }
  }
  function redo(k) { set(k, null); if (k === 'drawer') setPopped(false); }

  const steps = k => (
    <s-stack direction="block" gap="small">
      {OPEN_STEPS[k].map((t, i) => <s-text>{(i + 1) + '. ' + t}</s-text>)}
    </s-stack>
  );

  // The one thing to do now, with its own buttons.
  function nextCard(k) {
    const bad = r[k] === false;
    const head = (bad ? 'Fix: ' : 'Next: ') + NAMES[k];
    let body = null, buttons = null;
    if (k === 'reader') {
      body = bad ? steps('reader') : (
        <s-stack direction="block" gap="small">
          <s-text>Apps can't see the card reader, so take a quick look:</s-text>
          {steps('reader')}
        </s-stack>);
      buttons = (
        <s-stack direction="inline" gap="base">
          <s-button variant="primary" onClick={() => set('reader', true)}>It says Connected</s-button>
          {bad ? null : <s-button onClick={() => set('reader', false)}>It doesn't</s-button>}
        </s-stack>);
    } else if (k === 'scanner') {
      body = bad ? steps('scanner') : <s-text>Scan any book now. Nothing is added to a sale. This turns green by itself.</s-text>;
      buttons = bad ? null : <s-button onClick={() => set('scanner', false)}>It won't scan</s-button>;
    } else if (k === 'drawer') {
      body = bad ? steps('drawer') : <s-text>{popped ? 'Did the drawer open?' : 'Tap below. The drawer should pop open.'}</s-text>;
      buttons = popped && !bad ? (
        <s-stack direction="inline" gap="base">
          <s-button variant="primary" onClick={() => set('drawer', true)}>Yes, it opened</s-button>
          <s-button onClick={() => set('drawer', false)}>No</s-button>
        </s-stack>) : <s-button variant="primary" onClick={popDrawer}>Pop the drawer</s-button>;
    } else if (k === 'printer') {
      body = bad ? steps('printer') : <s-text>Looking for the printer…</s-text>;
      buttons = printers.some(p => p.connected) ? <s-button onClick={testPrint}>Print a test slip</s-button> : null;
    } else if (k === 'internet') {
      body = bad ? steps('internet') : <s-text>Checking…</s-text>;
    }
    return (
      <s-section heading={head}>
        <s-stack direction="block" gap="base">
          {bad ? <s-banner tone="critical" heading={NAMES[k] + ' needs fixing'} /> : null}
          {body}
          {buttons}
        </s-stack>
      </s-section>
    );
  }

  const keys = ['internet', 'printer', 'drawer', 'scanner', 'reader'];
  const done = keys.filter(k => r[k] === true && k !== next);
  const waiting = keys.filter(k => r[k] !== true && k !== next);

  return (
    <s-page heading="Ready to open?">
      <s-scroll-box>
        <s-stack direction="block" gap="base">
          <s-banner tone={sum.ready ? 'success' : sum.bad.length ? 'critical' : 'info'} heading={sum.line} />
          {next ? nextCard(next) : null}
          {waiting.length ? (
            <s-section heading="After that">
              <s-stack direction="block" gap="small">
                {waiting.map(k => <s-text>{NAMES[k] + (r[k] === false ? ': needs fixing' : ': not checked yet')}</s-text>)}
              </s-stack>
            </s-section>) : null}
          {done.length ? (
            <s-section heading="Already OK">
              <s-stack direction="block" gap="small">
                {done.map(k => (
                  <s-stack direction="inline" gap="base">
                    <s-badge tone="success">{NAMES[k]}</s-badge>
                    {k === 'printer' ? <s-button onClick={testPrint}>Test slip</s-button> : null}
                    {k === 'reader' || k === 'drawer' ? <s-button onClick={() => redo(k)}>Check again</s-button> : null}
                  </s-stack>))}
              </s-stack>
            </s-section>) : null}
          {sum.ready ? null : <s-button disabled={sent} onClick={finish}>{sent ? 'Saved for the owner' : 'Open anyway: tell the owner'}</s-button>}
        </s-stack>
      </s-scroll-box>
    </s-page>
  );
}

// Live readings (internet, printer, scanner) beat this morning's saved answers.
function pickLive(x) {
  const o = {};
  ['internet', 'printer', 'scanner'].forEach(k => { if (x[k] != null) o[k] = x[k]; });
  return o;
}
