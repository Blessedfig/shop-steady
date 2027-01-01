// A slow device drew the menus before the database had said which level the login is: the owner's level was written over
// with nothing, and the app opened as Front desk with most screens hidden. Run: node tests/slow-level-test.js
const { open, ok, end } = require('./helpers-signedin.js');
(async () => {
  const db = { roles: { 'o@test.local': 'owner', 'kay@test.local': 'staff' }, docs: { setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'bookstore' } } } } };
  const t = await open(db),
    p = t.p;
  let hold = true;
  await t.ctx.route(/\/rest\/v1\/rpc\/my_role/, async r => {
    while (hold) await new Promise(z => setTimeout(z, 50));
    r.fallback();
  });
  const started = t.start('o@test.local');
  for (let i = 0; i < 100; i++) {
    if (await p.evaluate(() => !!(window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && document.querySelector('.syncst'))).catch(() => false)) break;
    await p.waitForTimeout(100);
  }
  await p.evaluate(() => SSApp.fillSwitchers());
  const tier = () => p.evaluate(() => SSApp.state().tier);
  ok((await tier()) === 'staff', 'a person new on this device sees Front desk while the database has not answered');
  hold = false;
  await started;
  ok((await p.evaluate(() => SSApp.state().tier)) === 'owner', 'the owner opens as the owner');
  await p.evaluate(() => {
    delete SSApp.state().tier;
    SSApp.save(true);
  });
  await p.reload();
  await t.wait('in');
  for (let i = 0; i < 80 && (await tier()) !== 'owner'; i++) await p.waitForTimeout(100); // set once every answer is in
  ok((await tier()) === 'owner', 'a device it already happened to puts itself right');
  // the same person again, slow: their last level here counts
  hold = true;
  await p.reload();
  await p.waitForTimeout(2500);
  await p.evaluate(() => SSApp.fillSwitchers());
  ok((await tier()) === 'owner', 'the same person again: their own level stays while it waits');
  hold = false;
  await t.wait('in');
  // the owner signs out, a Front desk login signs in here, slow
  await p.evaluate(() => SSApp.sync.wipe());
  hold = true;
  const next = t.start('kay@test.local');
  await p.waitForTimeout(3000);
  await p.evaluate(() => SSApp.fillSwitchers()).catch(() => {});
  ok((await tier()) === 'staff' && !(await p.evaluate(() => [...document.getElementById('tierSel').options].some(o => o.value === 'owner'))), 'someone else on the owner’s device never gets the owner’s menus');
  hold = false;
  await next;
  ok((await tier()) === 'staff', 'and stays Front desk');
  await p.evaluate(() => SSApp.sync.wipe());
  await t.start('o@test.local');
  ok((await tier()) === 'owner' && !(await p.evaluate(() => SSApp.state().tierGuess)), 'the owner after them opens as the owner');
  await t.b.close();
  end();
})();
