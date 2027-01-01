// Launch options for every test browser: nothing it asks for reaches a real store's database. Routes alone are not enough:
// while a browser closes, Playwright has already let go of them, and a last save went out (Jan 1 2027). Every supabase.co
// address gets a dead proxy; everything else goes the way it always did. Used by helpers-signedin.js and wait-again.js.
const env = (process.env.HTTPS_PROXY || process.env.https_proxy || '').replace(/^\w+:\/\//, '').replace(/\/$/, '');
const pac = `function FindProxyForURL(u, h) {
  if (/(^|\\.)supabase\\.(co|in)$/.test(h)) return 'PROXY 127.0.0.1:9';
  return ${env ? `/^(localhost|127\\.0\\.0\\.1|\\[?::1\\]?)$/.test(h) ? 'DIRECT' : 'PROXY ${env}'` : `'DIRECT'`};
}`;
// adds it to what a test asks for, unless it is there already
const launchWith = (o = {}) => {
  const args = o.args || [];
  return args.includes(arg) ? o : Object.assign({}, o, { args: args.concat([arg]) });
};
const arg = '--proxy-pac-url=data:application/x-ns-proxy-autoconfig;base64,' + Buffer.from(pac).toString('base64');
module.exports = { launchWith };
