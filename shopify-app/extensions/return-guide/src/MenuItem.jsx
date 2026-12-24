// "Return or exchange guide" in an order's menu (Shopify POS > Orders > an order > ...).
import '@shopify/ui-extensions/preact';
import { render } from 'preact';

export default async () => { render(<Item />, document.body); };
function Item() {
  return <s-button onClick={() => { try { shopify.action.presentModal(); } catch (e) { shopify.toast.show("Couldn't open: " + ((e && e.message) || e)); } }}>Return or exchange guide</s-button>;
}
