// "Ready to open?" Reviews and Christian (Dec 19 2026): the card reader, scanner and printer drop out, and staff find
// out mid-sale with a line waiting. This checks them before opening. Internet and printers are checked by POS itself;
// the scanner is checked by scanning anything; the card reader and drawer are a look-and-tap (Shopify doesn't tell
// apps about the reader). Each problem says how to fix it. The result goes to the owner's log in Downtown Stube.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { call, openSummary, OPEN_FIX } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

const TEST_PAGE = 'https://blessedfig.github.io/shop-steady/app/print-test.html';

function Modal() {
  const [r, setR] = useState({ internet: null, printer: null, scanner: null, reader: null, drawer: null });
  const [printers, setPrinters] = useState([]);
  const [sent, setSent] = useState(false);
  const [noScanner, setNoScanner] = useState(false);
  const going = useRef(false);
  const set = (k, v) => { setSent(false); setR(x => Object.assign({}, x, { [k]: v })); };
  useEffect(() => {
    const c = shopify.connectivity && shopify.connectivity.current;
    if (c) { set('internet', c.value ? c.value.internetConnected === 'Connected' : null); }
    const offC = c && c.subscribe ? c.subscribe(v => set('internet', v.internetConnected === 'Connected')) : null;
    (shopify.printing ? shopify.printing.getPrinters() : Promise.resolve([])).then(ps => { setPrinters(ps || []); if ((ps || []).length && !ps.some(p => p.connected)) set('printer', false); } /* listed as connected isn't proof: it's OK once a slip prints */).catch(() => {});
    const s = shopify.scanner && shopify.scanner.scannerData && shopify.scanner.scannerData.current;
    let live = false; // POS can hand over the last scan from earlier the moment we listen; that one proves nothing
    const offS = s && s.subscribe ? s.subscribe(d => { if (live && d && d.data) set('scanner', true); }) : null;
    live = true;
    return () => { if (typeof offC === 'function') offC(); if (typeof offS === 'function') offS(); };
  }, []);
  async function testPrint() {
    if (!canPrint) { shopify.toast.show('Print a receipt from POS the usual way, then answer below.'); return; }
    try { const p = printers.find(x => x.connected); await shopify.printing.print(TEST_PAGE, p ? { printer: p } : undefined); set('printer', true); }
    catch (e) { set('printer', false); }
  }
  // Christian, Dec 22 2026: a hardware step must never block the rest. If POS doesn't offer the drawer or printing
  // to apps on this iPad, say so and let the person answer Yes/No themselves; every row stands on its own.
  const canDrawer = !!(shopify.cashDrawer && shopify.cashDrawer.open), canPrint = !!(shopify.printing && shopify.printing.print);
  async function drawer() {
    try { await shopify.cashDrawer.open(); } catch (e) { shopify.toast.show('POS didn\'t open it from here. Open it the usual way and answer below.'); }
  }
  const sum = openSummary(r);
  async function finish() {
    if (going.current) return; going.current = true;
    const res = await call(() => shopify.session.getSessionToken(), { action: 'opened', checks: noScanner ? Object.assign({}, r, { scanner: null }) : r, device: shopify.device ? shopify.device.name : '' });
    if (res.error) { try { const old = (await shopify.storage.get('opened')) || []; await shopify.storage.set('opened', old.concat([{ at: new Date().toISOString(), checks: r }]).slice(-14)); } catch (e) { /* still fine */ } }
    going.current = false; setSent(true); shopify.toast.show(sum.ready ? 'Ready. Have a good day!' : res.error ? 'Saved on this iPad' : 'Saved for the owner');
  }
  const row = (k, label, how, buttons) => (
    <s-section heading={label + (r[k] === true ? ': OK' : r[k] === false ? ': PROBLEM' : '')}>
      <s-stack direction="block" gap="small">
        <s-text>{how}</s-text>
        {r[k] === false ? <s-banner tone="critical" heading={OPEN_FIX[k]} /> : null}
        {buttons}
      </s-stack>
    </s-section>
  );
  const yesNo = k => (
    <s-stack direction="inline" gap="base">
      <s-button variant={r[k] === true ? 'primary' : 'secondary'} onClick={() => set(k, true)}>Yes</s-button>
      <s-button variant={r[k] === false ? 'primary' : 'secondary'} onClick={() => set(k, false)}>No</s-button>
    </s-stack>
  );
  return (
    <s-page heading="Ready to open?">
      <s-scroll-box>
        <s-banner tone={sum.ready ? 'success' : sum.bad.length ? 'critical' : 'info'} heading={sum.line} />
        {row('internet', 'Internet', r.internet == null ? 'Checking…' : r.internet ? 'This iPad is online.' : 'This iPad is offline.', null)}
        {row('reader', 'Card reader', 'In POS: Settings > Hardware > Card readers. Does it say Connected?', yesNo('reader'))}
        {row('scanner', 'Barcode scanner', r.scanner ? (noScanner ? 'No scanner at this register.' : 'Got a scan.') : 'Scan any book now. Nothing is added to a sale.', r.scanner ? null : <s-stack direction="inline" gap="base"><s-button onClick={() => { setNoScanner(true); set('scanner', true); }}>No scanner here</s-button><s-button onClick={() => set('scanner', false)}>It won't scan</s-button></s-stack>)}
        {row('printer', 'Receipt printer', printers.length ? printers.map(p => p.name + (p.connected ? ' (connected)' : ' (not connected)')).join(', ') : 'No printer found yet.',
          <s-stack direction="inline" gap="base"><s-button onClick={testPrint}>Print a test slip</s-button><s-button onClick={() => set('printer', true)}>It printed</s-button><s-button onClick={() => set('printer', false)}>Nothing printed</s-button></s-stack>)}
        {row('drawer', 'Cash drawer', 'Tap to pop it open, then say if it opened.',
          <s-stack direction="block" gap="small">{canDrawer ? <s-button onClick={drawer}>Open the drawer</s-button> : null}{yesNo('drawer')}</s-stack>)}
        <s-button variant="primary" disabled={sent} onClick={finish}>{sent ? 'Saved' : sum.ready ? 'All good: save' : 'Save for the owner'}</s-button>
      </s-scroll-box>
    </s-page>
  );
}
