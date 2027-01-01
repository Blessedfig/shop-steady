// The site-publish function's rules: merging the app's edits into site.json, the GitHub read/save calls (fake fetch),
// the input check and who may publish. Run: node tests/site-publish-test.mjs
import assert from 'assert';
import * as P from '../supabase/functions/site-publish/site.js';

const cur = { updated: '2026-12-20', sections: [{ id: 'bookjar', t: 'Book jar' }, { id: 'visit', t: 'Visit' }, { id: 'stay', t: 'Stay' }], order: ['bookjar', 'visit', 'stay'], hidden: [], notice: { text: '', link: '', until: '' } };
let r = P.merge(cur, { order: ['stay', 'nope', 'stay'], hidden: ['visit', 'x'], notice: { text: '  Closed  Christmas Day. ', link: '#visit', until: '2026-12-26' } }, '2026-12-21');
assert.deepStrictEqual(r.order, ['stay', 'bookjar', 'visit'], 'unknown ids dropped, missing ones kept at the end');
assert.deepStrictEqual(r.hidden, ['visit']);
assert.deepStrictEqual(r.notice, { text: 'Closed Christmas Day.', link: '#visit', until: '2026-12-26' });
assert.strictEqual(r.updated, '2026-12-21'); assert.deepStrictEqual(r.sections, cur.sections, 'sections come from the site, not the app');
assert(P.merge(cur, { hidden: ['bookjar', 'visit', 'stay'] }, 'd').error, 'at least one section shows');
assert(P.merge(cur, { notice: { text: 'x', link: 'javascript:alert(1)' } }, 'd').error, 'bad link refused');
assert(P.merge(cur, { notice: { text: 'x'.repeat(241) } }, 'd').error, 'long notice refused');
assert.deepStrictEqual(P.merge(cur, { notice: { text: '', link: 'https://x.com', until: '2026-01-01' } }, 'd').notice, { text: '', link: '', until: '' }, 'no text, no link or date');
assert(P.merge({}, {}, 'd').error, 'needs a sections list');

const calls = [], reply = (s, b) => ({ ok: s < 300, status: s, json: async () => b });
const fake = routes => async (url, o = {}) => { calls.push({ url, o }); for (const [re, fn] of routes) if (re.test(url) && (fn.m || 'GET') === (o.method || 'GET')) return fn(url, o); return reply(404, { message: 'Not Found' }); };
const cfg = { repo: 'Blessedfig/blessedfig-shop', branch: 'main', token: 'ghp_SECRET_TOKEN_abcdefghij' };
const content = Buffer.from(JSON.stringify(cur)).toString('base64');
const get = () => reply(200, { sha: 'abc', content }); get.m = 'GET';
let l = await P.load(fake([[/contents\/site\.json\?ref=main$/, get]]), cfg);
assert.strictEqual(l.sha, 'abc'); assert.deepStrictEqual(l.json, cur);
const put = (u, o) => { const b = JSON.parse(o.body); assert.strictEqual(b.sha, 'abc'); assert.strictEqual(b.branch, 'main'); assert.strictEqual(b.message, 'Home page settings from the store app', 'no name or email in public history');
  assert.deepStrictEqual(JSON.parse(Buffer.from(b.content, 'base64').toString()), r); assert.strictEqual(o.headers.Authorization, 'Bearer ' + cfg.token); return reply(200, { commit: { html_url: 'https://github.com/c/1' } }); };
put.m = 'PUT';
assert.deepStrictEqual(await P.save(fake([[/contents\/site\.json$/, put]]), cfg, 'abc', r), { ok: true, url: 'https://github.com/c/1' });
const bad = () => reply(409, { message: 'sha does not match' }); bad.m = 'PUT';
assert.deepStrictEqual(await P.save(fake([[/contents/, bad]]), cfg, 'old', r), { ok: false, error: 'sha does not match' });
calls.forEach(c => assert(!c.url.includes('SECRET'), 'token never in a URL'));
assert.strictEqual(P.check({ site: 'Main!' }).error, 'bad-site');
assert(P.allowed('owner', null) && !P.allowed('manager', null) && P.allowed('staff', { active: true, can_site: true }) && !P.allowed('staff', { active: true, can_site: false }), 'who may publish');
assert(!P.allowed(null, { active: true, can_site: true }) && !P.allowed('', { active: true, can_site: true }), 'someone who left, still on the social team list: no');

// "Is it up?" look (council r113): server side, saved address only, never "down" unless it didn't answer twice
assert.strictEqual(P.safeUrl('https://Shop.Example.com/'), 'https://shop.example.com');
['http://example.com', 'https://127.0.0.1', 'https://localhost', 'https://printer.local', 'https://a:b@example.com', 'https://example.com:8443', 'javascript:alert(1)', ''].forEach(u => assert.strictEqual(P.safeUrl(u), null, 'refused: ' + u));
assert(P.privateIp('10.0.0.1') && P.privateIp('192.168.1.5') && P.privateIp('169.254.169.254') && P.privateIp('::1') && P.privateIp('fd00::1') && !P.privateIp('93.184.216.34'), 'private addresses');
const pub = async () => ['93.184.216.34'], priv = async () => ['10.0.0.5'];
const page = (status, body, loc) => ({ status, ok: status < 300, headers: { get: k => (k === 'location' ? loc || null : null) }, text: async () => body || '' });
const site = { sections: [{ id: 'visit', t: 'Visit', evil: 'x' }], order: ['visit', 'nope'], hidden: [], notice: { text: 'Closed Monday', link: 'javascript:x', until: '2026-12-28' }, secret: 'y' };
let n = 0, L = await P.lookSite(async u => (n++, u.endsWith('/site.json') ? page(200, JSON.stringify(site)) : page(200, '<html>')), pub, 'https://shop.example.com');
assert.strictEqual(L.status, 'up'); assert.deepStrictEqual(L.json.sections, [{ id: 'visit', t: 'Visit' }]); assert.deepStrictEqual(L.json.order, ['visit']);
assert.strictEqual(L.json.notice.link, '', 'bad link dropped'); assert(!('secret' in L.json), 'only the fields the app shows');
n = 0; L = await P.lookSite(async () => { n++; throw new Error('timeout'); }, pub, 'https://shop.example.com');
assert.strictEqual(L.status, 'down'); assert.strictEqual(n, 2, 'checked twice before saying down');
L = await P.lookSite(async () => page(403, 'cf challenge'), pub, 'https://shop.example.com'); assert.strictEqual(L.status, 'blocked', '403 is not "down"');
L = await P.lookSite(async () => page(502, 'bad gateway'), pub, 'https://shop.example.com'); assert.strictEqual(L.status, 'error');
L = await P.lookSite(async () => page(200, 'x'), priv, 'https://shop.example.com'); assert.strictEqual(L.status, 'unknown', 'a name that points at a private address is not fetched');
let hops = 0; L = await P.lookSite(async u => (hops++, u.startsWith('https://shop.example.com') ? page(301, '', 'https://127.0.0.1/admin') : page(200, 'x')), pub, 'https://shop.example.com');
assert.strictEqual(L.status, 'unknown', 'a redirect to a private address is refused'); assert.strictEqual(hops, 1);
assert.strictEqual(P.savedAddress({ settings: { main: { hub: { web: { url: 'https://shop.example.com/' } } } } }, '', 'main'), 'https://shop.example.com');
assert.strictEqual(P.savedAddress(null, 'https://fact.example.com', 'main'), 'https://fact.example.com');
assert.strictEqual(P.savedAddress({ settings: { main: { hub: { web: { url: 'http://10.0.0.1' } } } } }, '', 'main'), null);
console.log('site-publish: all passed');
