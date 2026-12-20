// The "Stock check" tile on the Shopify POS home screen: price and count without putting anything in the cart.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';

export default async () => { render(<Tile />, document.body); };
function Tile() {
  return <s-tile heading="Stock check" subheading="Scan or type: price and how many here" onClick={() => shopify.action.presentModal()} />;
}
