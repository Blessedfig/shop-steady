// The "Customer order" tile on the Shopify POS home screen. Tapping it opens the order screen (Modal.jsx).
import '@shopify/ui-extensions/preact';
import { render } from 'preact';

export default async () => { render(<Tile />, document.body); };
function Tile() {
  return <s-tile heading="Customer order" subheading="Say the whole order: it fills in, then checkout" onClick={() => { try { shopify.action.presentModal(); } catch (e) { shopify.toast.show("Couldn't open: " + ((e && e.message) || e)); } }} />;
}
