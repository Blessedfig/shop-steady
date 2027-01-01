// Loaded before each feature test in the site check (NODE_OPTIONS=--require …/wait-again.js); not a test itself.
// page.waitForFunction asks again from inside the page. With the Playwright the site check uses (1.49.1), the app's own
// security rule (no eval) refuses that, so a wait that isn't true on the first look fails at once. This asks from here
// instead, again and again, with the same time limit and the same answer.
const Module = require('module');
const { launchWith } = require('./nowhere.js');
const load = Module._load;
const done = new WeakSet();

const moved = e => /context was destroyed|Cannot find context|navigat/i.test(String((e && e.message) || e));
async function waitForFunction(fn, arg, opts) {
  const ms = opts && opts.timeout != null ? opts.timeout : 30000,
    end = ms ? Date.now() + ms : Infinity;
  for (;;) {
    try {
      const h = await this.evaluateHandle(fn, arg);
      if (await h.evaluate(v => !!v)) return h;
      await h.dispose();
    } catch (e) {
      if (!moved(e)) throw e; // the page is loading again: look again
    }
    if (Date.now() > end) throw new Error('page.waitForFunction: Timeout ' + ms + 'ms exceeded. Waited for ' + fn);
    await new Promise(z => setTimeout(z, 50));
  }
}
const patchPage = page => {
  const P = Object.getPrototypeOf(page);
  if (!done.has(P)) (done.add(P), (P.waitForFunction = waitForFunction));
  return page;
};
const wrap = (obj, name, after) => {
  const P = Object.getPrototypeOf(obj),
    was = P[name];
  if (typeof was !== 'function' || was.again) return;
  P[name] = async function (...a) {
    return after(await was.apply(this, a));
  };
  P[name].again = true;
};
const patchContext = ctx => (wrap(ctx, 'newPage', patchPage), ctx);
const patchBrowser = b => (wrap(b, 'newContext', patchContext), wrap(b, 'newPage', patchPage), b);

Module._load = function (request, ...rest) {
  const m = load.call(this, request, ...rest);
  if (request === 'playwright' && m.chromium && !done.has(m)) {
    done.add(m);
    // no test browser reaches a real store's database, not even while it closes (nowhere.js)
    const P = Object.getPrototypeOf(m.chromium),
      launch = P.launch;
    P.launch = function (o) {
      return launch.call(this, this.name() === 'chromium' ? launchWith(o) : o);
    };
    wrap(m.chromium, 'launch', patchBrowser);
    wrap(m.chromium, 'launchPersistentContext', patchContext);
  }
  return m;
};
