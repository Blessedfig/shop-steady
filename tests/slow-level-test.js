// A slow device drew the menus before the database had said which level the login is: the owner's level was written over
// with nothing, and the app opened as Front desk with most screens hidden. Run: node tests/slow-level-test.js
const { open, ok, end } = require('./helpers-signedin.js');
(async () => {
  const db = { roles: { 'o@test.local': 'owner' }, docs: { setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'bookstore' } } } } };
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
  ok((await p.evaluate(() => SSApp.state().tier)) === 'owner', 'the level stays while the database has not answered');
  hold = false;
  await started;
  ok((await p.evaluate(() => SSApp.state().tier)) === 'owner', 'the owner opens as the owner');
  await p.evaluate(() => {
    delete SSApp.state().tier;
    SSApp.save(true);
  });
  await p.reload();
  await t.wait('in');
  ok((await p.evaluate(() => SSApp.state().tier)) === 'owner', 'a device it already happened to puts itself right');
  await t.b.close();
  end();
})();
