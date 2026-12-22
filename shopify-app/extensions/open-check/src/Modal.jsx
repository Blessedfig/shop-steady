// "Ready to open?" Reviews and Christian (Dec 19 2026): the card reader, scanner and printer drop out, and staff find
// out mid-sale with a line waiting. Christian, Dec 20 2026: make it check itself and show a status on each thing.
// It tests everything it can on its own the moment it opens: internet, how fast the server answers, our server, the
// Shopify link (and how fresh the app's stock counts are), the printers POS knows about, whether a scanner is paired,
// today's opening checklist and schedule, the desk station and the last backup. What no app can see (the card reader,
// the drawer actually opening, a real scan) stays a short check by hand. Green = good, yellow = look at it when you can,
// red = fix before customers. The result goes to the owner's log in Downtown Stube. Rules: shared/api.js openCheck().
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { call, openCheck, OPEN_TONE, OPEN_WORD } from '../../../shared/api.js';

export default async () => { render(<Modal />, document.body); };

const TEST_PAGE = 'https://blessedfig.github.io/shop-steady/app/print-test.html';

function Modal() {
  const [x, setX] = useState({ internet: null, ping: null, health: null, printers: null, printed: null, sources: null, scanned: false, noScan: false, reader: null, drawerTry: null, drawer: null });
  const [sent, setSent] = useState(false);
  const [round, setRound] = useState(0);
  const set = (k, v) => setX(o => Object.assign({}, o, { [k]: v }));
  useEffect(() => {
    const c = shopify.connectivity && shopify.connectivity.current;
    if (c) set('internet', c.value ? c.value.internetConnected === 'Connected' : null);
    const offC = c && c.subscribe ? c.subscribe(v => set('internet', v.internetConnected === 'Connected')) : null;
    const s = shopify.scanner && shopify.scanner.scannerData && shopify.scanner.scannerData.current;
    const offS = s && s.subscribe ? s.subscribe(d => { if (d && d.data) set('scanned', true); }) : null;
    const src = shopify.scanner && shopify.scanner.sources && shopify.scanner.sources.current;
    if (src) set('sources', src.value || []);
    const offSrc = src && src.subscribe ? src.subscribe(v => set('sources', v || [])) : null;
    return () => [offC, offS, offSrc].forEach(f => { if (typeof f === 'function') f(); });
  }, []);
  // the self-tests; "Check again" runs them again
  useEffect(() => {
    setX(o => Object.assign({}, o, { ping: null, health: null, printers: null }));
    (shopify.printing ? shopify.printing.getPrinters() : Promise.resolve([])).then(ps => set('printers', (ps || []).map(p => ({ name: p.name, connected: !!p.connected })))).catch(() => set('printers', []));
    const t0 = Date.now();
    call(() => shopify.session.getSessionToken(), { action: 'health' }).then(j => {
      const ms = Date.now() - t0;
      setX(o => Object.assign({}, o, { ping: { ms: j.error && /internet/i.test(j.error) ? null : ms, error: j.error || '' }, health: j.error ? null : j }));
    });
  }, [round]);
  async function testPrint() {
    try { const ps = await shopify.printing.getPrinters(); const p = (ps || []).find(q => q.connected); await shopify.printing.print(TEST_PAGE, p ? { printer: p } : undefined); set('printed', true); }
    catch (e) { set('printed', false); }
  }
  async function drawer() {
    try { await shopify.cashDrawer.open(); set('drawerTry', 'ok'); } catch (e) { set('drawerTry', 'fail'); }
  }
  const sum = openCheck(x, Date.now());
  async function finish() {
    const st = {}; sum.items.forEach(i => { st[i.k] = i.st; });
    await call(() => shopify.session.getSessionToken(), { action: 'opened', st, checks: { internet: x.internet, reader: x.reader, scanner: x.scanned ? true : x.noScan ? false : null,
      printer: st.printer === 'ok' ? true : st.printer === 'bad' ? false : null, drawer: st.drawer === 'ok' ? true : st.drawer === 'bad' ? false : null }, device: shopify.device ? shopify.device.name : '' });
    setSent(true); shopify.toast.show(sum.ready ? 'Ready. Have a good day!' : 'Saved for the owner');
  }
  const yesNo = k => (
    <s-stack direction="inline" gap="base">
      <s-button variant={x[k] === true ? 'primary' : 'secondary'} onClick={() => set(k, true)}>Yes</s-button>
      <s-button variant={x[k] === false ? 'primary' : 'secondary'} onClick={() => set(k, false)}>No</s-button>
    </s-stack>
  );
  const buttons = {
    reader: yesNo('reader'),
    scanner: x.scanned ? null : <s-button onClick={() => set('noScan', true)}>It won't scan</s-button>,
    printer: <s-stack direction="inline" gap="base"><s-button onClick={testPrint}>Print a test slip</s-button><s-button onClick={() => set('printed', false)}>Nothing printed</s-button></s-stack>,
    drawer: <s-stack direction="block" gap="small"><s-button onClick={drawer}>Open the drawer</s-button>{yesNo('drawer')}</s-stack>,
  };
  const row = i => (
    <s-section key={i.k} heading={i.label + (i.owner ? ' (owner)' : '')}>
      <s-stack direction="block" gap="small">
        <s-stack direction="inline" gap="small"><s-badge tone={OPEN_TONE[i.st]}>{OPEN_WORD[i.st]}</s-badge>{i.st === 'hand' ? <s-text>{i.auto ? 'Half done: finish it by hand' : 'Apps can\'t see this one'}</s-text> : null}</s-stack>
        <s-text>{i.line}</s-text>
        {i.fix ? <s-banner tone={i.st === 'bad' ? 'critical' : 'warning'} heading={i.fix} /> : null}
        {buttons[i.k] || null}
      </s-stack>
    </s-section>
  );
  // problems first, then the ones to check by hand, then the rest, so the iPad shows what needs you at the top
  const ORDER = { bad: 0, hand: 1, warn: 2, wait: 3, ok: 4 };
  // the green ones fold into one short box so the screen stays calm; the printer keeps its test button there
  const items = sum.items.filter(i => i.st !== 'ok').sort((a, b) => ORDER[a.st] - ORDER[b.st]), good = sum.items.filter(i => i.st === 'ok');
  return (
    <s-page heading="Ready to open?">
      <s-scroll-box>
        <s-banner tone={sum.bad.length ? 'critical' : sum.ready ? 'success' : 'info'} heading={sum.line} />
        {items.map(row)}
        {good.length ? (
          <s-section heading={'Good (' + good.length + ')'}>
            <s-stack direction="block" gap="small">
              {good.map(i => <s-stack key={i.k} direction="inline" gap="small"><s-badge tone="success">Good</s-badge><s-text>{i.label + ': ' + i.line}</s-text></s-stack>)}
              {good.some(i => i.k === 'printer') && x.printed == null ? <s-button onClick={testPrint}>Print a test slip</s-button> : null}
            </s-stack>
          </s-section>) : null}
        <s-stack direction="inline" gap="base">
          <s-button onClick={() => setRound(n => n + 1)}>Check again</s-button>
          <s-button variant="primary" disabled={sent} onClick={finish}>{sent ? 'Saved' : sum.ready ? 'All good: save' : 'Save for the owner'}</s-button>
        </s-stack>
      </s-scroll-box>
    </s-page>
  );
}
