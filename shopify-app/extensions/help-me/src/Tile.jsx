// "Help me" tile: say or type what you need, get the steps with a picture of where to tap.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';

export default async () => { render(<Tile />, document.body); };
function Tile() {
  return <s-tile heading="Help me" subheading="Say what you need: gift card, return, look up…" onClick={() => shopify.action.presentModal()} />;
}
