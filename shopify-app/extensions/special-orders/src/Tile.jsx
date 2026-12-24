// The "Special orders" tile: shows how many orders need someone right now (a customer paid and nobody ordered it, late,
// here but nobody told them). Christian approved this as the base of the Shopify app, Dec 19 2026.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { call, tileLine } from '../../../shared/api.js';

export default async () => { render(<Tile />, document.body); };
function Tile() {
  const [t, setT] = useState(null);
  useEffect(() => { call(() => shopify.session.getSessionToken(), { action: 'track' }).then(setT); }, []);
  return <s-tile heading="Special orders" subheading={tileLine(t)} itemCount={t && (t.red + t.amber) ? t.red + t.amber : undefined} tone={t && t.red ? 'accent' : 'neutral'} onClick={() => { try { shopify.action.presentModal(); } catch (e) { shopify.toast.show("Couldn't open: " + ((e && e.message) || e)); } }} />;
}
