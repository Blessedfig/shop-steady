// "Ready to open?" tile: checks the hardware before the first customer instead of in the middle of a sale.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';

export default async () => { render(<Tile />, document.body); };
function Tile() {
  return <s-tile heading="Ready to open?" subheading="Internet, card reader, scanner, printer" onClick={() => { try { shopify.action.presentModal(); } catch (e) { shopify.toast.show("Couldn't open: " + ((e && e.message) || e)); } }} />;
}
