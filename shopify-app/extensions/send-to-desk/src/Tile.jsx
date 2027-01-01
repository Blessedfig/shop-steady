// "Send to desk" tile. Shows how many answers are waiting. It only asks the server while this iPad is waiting on the
// desk (every 15 seconds). With nothing waiting it just glances at this iPad's own list once a minute, so it costs
// next to nothing the rest of the day (Christian, Dec 24: the buttons slowed POS down).
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { call, deskMerge, deskWaiting, deskAnswered } from '../../../shared/api.js';

export default async () => { render(<Tile />, document.body); };
const WAITING = 15000, IDLE = 60000, KEEN = 10 * 60000; // after 10 minutes with no answer, once a minute is enough
function Tile() {
  const [p, setP] = useState([]);
  useEffect(() => {
    let alive = true, busy = false, last = [];
    const tick = async () => {
      if (busy) return; busy = true;
      try {
        let cur = (await shopify.storage.get('desk')) || [];
        let next = cur;
        if (deskWaiting(cur)) {
          const j = await call(() => shopify.session.getSessionToken(), { action: 'desk-check', ids: cur.filter(x => !x.answer).map(x => x.id) });
          if (!j.error) {
            next = cur = (await shopify.storage.get('desk')) || []; // it may have changed while we asked
            const m = deskMerge(cur, j.replies);
            if (m.fresh.length) { next = m.pending; await shopify.storage.set('desk', next); shopify.toast.show('The desk answered: ' + m.fresh[0].answer); }
          }
        }
        last = next;
        if (alive) setP(next);
      } catch (e) { /* the next tick tries again */ }
      busy = false;
    };
    let t = null;
    const loop = async () => { await tick(); if (alive) t = setTimeout(loop, last.some(x => !x.answer && Date.now() - Date.parse(x.at) < KEEN) ? WAITING : IDLE); };
    t = setTimeout(loop, 5000);
    return () => { alive = false; clearTimeout(t); };
  }, []);
  const got = deskAnswered(p).length, wait = deskWaiting(p);
  const sub = got ? got + ' answer' + (got === 1 ? '' : 's') + ' from the desk' : wait ? 'Waiting on the desk…' : 'Ask the owner or manager';
  return <s-tile heading="Send to desk" subheading={sub} itemCount={got || undefined} tone={got ? 'accent' : 'neutral'} onClick={() => { try { shopify.action.presentModal(); } catch (e) { shopify.toast.show("Couldn't open: " + ((e && e.message) || e)); } }} />;
}
