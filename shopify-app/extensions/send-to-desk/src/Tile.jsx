// "Send to desk" tile. Shows how many answers are waiting. It only asks the server while this iPad is waiting on the
// desk (every 15 seconds), so it costs nothing the rest of the day.
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { call, deskMerge, deskWaiting, deskAnswered } from '../../../shared/api.js';

export default async () => { render(<Tile />, document.body); };
const EVERY = 15000;
function Tile() {
  const [p, setP] = useState([]);
  useEffect(() => {
    let alive = true, busy = false;
    const tick = async () => {
      if (busy) return; busy = true;
      try {
        const cur = (await shopify.storage.get('desk')) || [];
        let next = cur;
        if (deskWaiting(cur)) {
          const j = await call(() => shopify.session.getSessionToken(), { action: 'desk-check', ids: cur.filter(x => !x.answer).map(x => x.id) });
          if (!j.error) {
            const m = deskMerge(cur, j.replies);
            if (m.fresh.length) { next = m.pending; await shopify.storage.set('desk', next); shopify.toast.show('The desk answered: ' + m.fresh[0].answer); }
          }
        }
        if (alive) setP(next);
      } catch (e) { /* the next tick tries again */ }
      busy = false;
    };
    tick(); const t = setInterval(tick, EVERY);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const got = deskAnswered(p).length, wait = deskWaiting(p);
  const sub = got ? got + ' answer' + (got === 1 ? '' : 's') + ' from the desk' : wait ? 'Waiting on the desk…' : 'Ask the owner or manager';
  return <s-tile heading="Send to desk" subheading={sub} itemCount={got || undefined} tone={got ? 'accent' : 'neutral'} onClick={() => { try { shopify.action.presentModal(); } catch (e) { shopify.toast.show("Couldn't open: " + ((e && e.message) || e)); } }} />;
}
