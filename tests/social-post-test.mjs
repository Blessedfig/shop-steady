// The social-post function's network calls (Facebook Page, Instagram, Pinterest) with a fake fetch, and its input check.
// Run: node tests/social-post-test.mjs
import assert from 'assert';
import * as N from '../supabase/functions/social-post/networks.js';

const calls = [];
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
function fake(routes) {
  return async (url, opt = {}) => {
    calls.push({ url, opt });
    for (const [re, fn] of routes) if (re.test(url)) return fn(url, opt);
    return reply(404, { error: { message: 'no route' } });
  };
}
const acct = { account_id: '12345', token: 'SECRET-TOKEN-abc' };
const p = {
  caption: 'Just in: Sample Novel.\n\n#shoplocal',
  title: 'Sample Novel',
  link: 'https://example.com',
  imageUrl: 'https://x.supabase.co/storage/v1/object/public/social-photos/main/p1.jpg',
};
const noToken = () => calls.forEach(c => assert(!c.url.includes('SECRET'), 'token must never be in a URL: ' + c.url));

// Facebook: photo post, token in the body
let r = await N.facebook(
  fake([
    [
      /\/12345\/photos$/,
      (u, o) => {
        assert.strictEqual(o.body.get('url'), p.imageUrl);
        assert.strictEqual(o.body.get('access_token'), acct.token);
        return reply(200, { id: '9', post_id: '12345_9' });
      },
    ],
  ]),
  acct,
  p,
);
assert.deepStrictEqual(r, { ok: true, id: '12345_9', url: 'https://www.facebook.com/12345_9' });
// Facebook: text only goes to /feed with the link
r = await N.facebook(
  fake([
    [
      /\/feed$/,
      (u, o) => {
        assert.strictEqual(o.body.get('link'), p.link);
        return reply(200, { id: '12345_10' });
      },
    ],
  ]),
  acct,
  { ...p, imageUrl: '' },
);
assert(r.ok && r.id === '12345_10');
// Facebook error comes back readable
r = await N.facebook(
  fake([
    [
      /photos/,
      () => reply(400, { error: { message: '(#200) Permissions error', error_user_msg: 'Your token has expired.' } }),
    ],
  ]),
  acct,
  p,
);
assert.deepStrictEqual(r, { ok: false, error: 'Your token has expired.' });

// Instagram: container, wait until FINISHED, publish, permalink
let polls = 0;
r = await N.instagram(
  fake([
    [
      /\/12345\/media$/,
      (u, o) => {
        assert.strictEqual(o.body.get('image_url'), p.imageUrl);
        return reply(200, { id: 'C1' });
      },
    ],
    [/\/C1\?fields=status_code/, () => reply(200, { status_code: ++polls < 2 ? 'IN_PROGRESS' : 'FINISHED' })],
    [
      /media_publish$/,
      (u, o) => {
        assert.strictEqual(o.body.get('creation_id'), 'C1');
        return reply(200, { id: 'M1' });
      },
    ],
    [/\/M1\?fields=permalink/, () => reply(200, { permalink: 'https://www.instagram.com/p/abc/' })],
  ]),
  acct,
  p,
  async () => {},
);
assert.deepStrictEqual(r, { ok: true, id: 'M1', url: 'https://www.instagram.com/p/abc/' });
assert.strictEqual(polls, 2);
assert.deepStrictEqual(await N.instagram(fake([]), acct, { ...p, imageUrl: '' }), {
  ok: false,
  error: 'Instagram needs a photo',
});
r = await N.instagram(
  fake([
    [/\/media$/, () => reply(200, { id: 'C2' })],
    [/C2\?fields/, () => reply(200, { status_code: 'ERROR' })],
  ]),
  acct,
  p,
  async () => {},
);
assert(!r.ok && /could not use the photo/.test(r.error));
// long captions are cut to Instagram's 2,200
await N.instagram(
  fake([
    [
      /\/media$/,
      (u, o) => {
        assert(o.body.get('caption').length <= 2200);
        return reply(200, { id: 'C3' });
      },
    ],
    [/C3\?/, () => reply(200, { status_code: 'FINISHED' })],
    [/publish/, () => reply(200, { id: 'M3' })],
    [/M3/, () => reply(200, {})],
  ]),
  acct,
  { ...p, caption: 'x'.repeat(3000) },
  async () => {},
);

// Pinterest: JSON body with the board, Bearer token in the header
r = await N.pinterest(
  fake([
    [
      /api\.pinterest\.com\/v5\/pins$/,
      (u, o) => {
        const b = JSON.parse(o.body);
        assert.strictEqual(b.board_id, '12345');
        assert.strictEqual(b.media_source.url, p.imageUrl);
        assert.strictEqual(b.link, p.link);
        assert(b.description.length <= 500);
        assert.strictEqual(o.headers.Authorization, 'Bearer ' + acct.token);
        return reply(201, { id: '777' });
      },
    ],
  ]),
  acct,
  p,
);
assert.deepStrictEqual(r, { ok: true, id: '777', url: 'https://www.pinterest.com/pin/777/' });
r = await N.pinterest(
  fake([
    [
      /pins/,
      (u, o) => {
        assert(!('link' in JSON.parse(o.body)), 'only https links');
        return reply(201, { id: '8' });
      },
    ],
  ]),
  acct,
  { ...p, link: 'javascript:alert(1)' },
);
assert(r.ok);
noToken();

// Input check
const ok = {
  site: 'main',
  post_id: 'abc-123',
  nets: ['facebook', 'instagram', 'bogus', 'facebook'],
  caption: 'Hi',
  image: 'data:image/jpeg;base64,QUJD',
};
const c = N.check(ok);
assert.deepStrictEqual(c.nets, ['facebook', 'instagram']);
assert.deepStrictEqual(c.image, { type: 'jpeg', b64: 'QUJD' });
assert.strictEqual(N.check({ ...ok, site: '../x' }).error, 'bad-site');
assert.strictEqual(N.check({ ...ok, nets: ['myspace'] }).error, 'no-networks');
assert.strictEqual(N.check({ ...ok, caption: '  ' }).error, 'caption');
assert.strictEqual(N.check({ ...ok, image: 'data:image/svg+xml;base64,PHN2Zz4=' }).error, 'image-type');
assert.strictEqual(N.check({ ...ok, link: 'http://insecure.example' }).link, '');
console.log('social-post: all checks passed');
