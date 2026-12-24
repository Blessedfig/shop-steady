// The "Special orders" tile: shows how many orders need someone right now (a customer paid and nobody ordered it, late,
// here but nobody told them). Christian approved this as the base of the Shopify app, Dec 19 2026.
// Speed (Christian, Dec 24: "they slow it down quite a bit"): the tile shows the last count from this iPad at once,
// waits until POS has finished starting before asking the server, and asks at most every 10 minutes.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { call, tileLine, tileFresh } from '../../../shared/api.js';

export default async () => { render(<Tile />, document.body); };
const EVERY = 10 * 60 * 1000, SETTLE = 8000;
function Tile() {
  const [t, setT] = useState(null);
  useEffect(() => {
    let alive = true, timer = null;
    const refresh = async () => {
      try {
        const saved = await shopify.storage.get('track');
        if (saved && alive) setT(saved.t);
        if (tileFresh(saved, Date.now(), EVERY)) return;
        const r = await call(() => shopify.session.getSessionToken(), { action: 'track' });
        if (r && !r.error) {
          const slim = { red: r.red, amber: r.amber, open: (r.open || []).map(() => 1) };
          await shopify.storage.set('track', { at: Date.now(), t: slim });
          if (alive) setT(slim);
        }
      } catch (e) { /* the tile keeps its last count */ }
    };
    timer = setTimeout(() => { refresh(); timer = setInterval(refresh, EVERY); }, SETTLE);
    shopify.storage.get('track').then(s => { if (s && alive) setT(s.t); }).catch(() => {});
    return () => { alive = false; clearTimeout(timer); clearInterval(timer); };
  }, []);
  return <s-tile heading="Special orders" subheading={tileLine(t)} itemCount={t && (t.red + t.amber) ? t.red + t.amber : undefined} tone={t && t.red ? 'accent' : 'neutral'} onClick={() => { try { shopify.action.presentModal(); } catch (e) { shopify.toast.show("Couldn't open: " + ((e && e.message) || e)); } }} />;
}
