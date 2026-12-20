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
const put = (u, o) => { const b = JSON.parse(o.body); assert.strictEqual(b.sha, 'abc'); assert.strictEqual(b.branch, 'main'); assert(/store app \(sam@x.com\)/.test(b.message));
  assert.deepStrictEqual(JSON.parse(Buffer.from(b.content, 'base64').toString()), r); assert.strictEqual(o.headers.Authorization, 'Bearer ' + cfg.token); return reply(200, { commit: { html_url: 'https://github.com/c/1' } }); };
put.m = 'PUT';
assert.deepStrictEqual(await P.save(fake([[/contents\/site\.json$/, put]]), cfg, 'abc', r, 'sam@x.com'), { ok: true, url: 'https://github.com/c/1' });
const bad = () => reply(409, { message: 'sha does not match' }); bad.m = 'PUT';
assert.deepStrictEqual(await P.save(fake([[/contents/, bad]]), cfg, 'old', r, 'x'), { ok: false, error: 'sha does not match' });
calls.forEach(c => assert(!c.url.includes('SECRET'), 'token never in a URL'));
assert.strictEqual(P.check({ site: 'Main!' }).error, 'bad-site');
assert(P.allowed('owner', null) && !P.allowed('manager', null) && P.allowed('staff', { active: true, can_site: true }) && !P.allowed('staff', { active: true, can_site: false }), 'who may publish');
console.log('site-publish: all passed');
