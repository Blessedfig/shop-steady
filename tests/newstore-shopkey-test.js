// Keeping a store's Shopify link alive. Apps made since December 1, 2026 get access that lasts an hour and is renewed;
// a link made before has no end and must be used exactly as it is. The real server functions (shopify-auth,
// shopify-sync, rewards, pos-api) run against a fake database and a fake Shopify that keeps Shopify's own rules:
// a new pair at each renewal, the old key dead once the new one is used, 401 invalid_grant for a dead key.
// Then the Shopify screen. No real Shopify, no real database.
// Run: node tests/newstore-shopkey-test.js [screenshot folder]
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  crypto = require('crypto'),
  { pathToFileURL } = require('url'),
  { spawnSync } = require('child_process');
if (!process.execArgv.includes('--experimental-strip-types')) {
  const flags = ['--experimental-strip-types', '--no-warnings'];
  const r = spawnSync(process.execPath, [...flags, __filename, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
const FN = path.join(__dirname, '..', 'supabase', 'functions');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'shopkey-'));
const SHOP = 'zed.myshopify.com',
  MIN = 60e3,
  iso = ms => new Date(Date.now() + ms).toISOString();
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// ---------- the fake database: shopify_conn with or without the newest columns ----------
const NEW = ['refresh_token', 'token_expires_at', 'refresh_expires_at', 'refreshing_at', 'relink_at'];
let conn,
  log = [],
  before = false, // true: the database has not had this update yet
  failSave = false,
  writes = [];
const setConn = o => {
  conn = {
    id: 1,
    shop: SHOP,
    scope: 'write_discounts',
    cron_key: 'timer',
    access_token: 'OLD',
    oauth_state: null,
    state_at: null,
    ...o,
  };
  if (!before) for (const k of NEW) conn[k] ??= null;
  log = [];
  writes = [];
  S.calls = [];
  S.renewals = 0;
};
const from = table => {
  const tests = [];
  let act = 'select',
    val,
    cols = '*';
  const run = () => {
    if (act === 'insert') {
      if (table === 'shopify_sync_log') log.push(val);
      return { data: null, error: null };
    }
    if (table !== 'shopify_conn') return { data: null, error: null };
    if (act === 'update') {
      const gone = Object.keys(val).find(k => !(k in conn) && NEW.includes(k));
      if (gone) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${gone}' column` } };
      if (failSave && val.access_token) return { data: null, error: { code: 'XX000', message: 'down' } };
      if (!tests.every(f => f(conn))) return { data: [], error: null };
      writes.push(val);
      Object.assign(conn, val);
      return { data: [{ id: 1 }], error: null };
    }
    const gone = cols !== '*' && cols.split(',').find(k => !(k.trim() in conn) && NEW.includes(k.trim()));
    if (gone) return { data: null, error: { code: '42703', message: `column ${gone} does not exist` } };
    return { data: { ...conn }, error: null };
  };
  const q = {
    select: c => ((cols = act === 'select' ? c : cols), q),
    single: () => q,
    maybeSingle: () => q,
    eq: (k, v) => (tests.push(r => r[k] === v), q),
    is: (k, v) => (tests.push(r => (r[k] ?? null) === v), q),
    insert: v => ((act = 'insert'), (val = v), q),
    update: v => ((act = 'update'), (val = v), q),
    then: (a, b) => new Promise(r => setTimeout(() => r(run()), 1)).then(a, b),
  };
  return q;
};
globalThis.__createClient = () => ({
  from,
  auth: { getUser: async () => ({ data: { user: { id: 'u', email: 'zed@zed.test' } } }) },
  rpc: async fn => ({
    error: null,
    data:
      fn === 'my_role'
        ? 'owner'
        : fn === 'rewards_start_redeem'
          ? { id: 1, program: 'Zed', expires_at: iso(MIN), reward: { kind: 'amount', value: 5, title: '$5 off' } }
          : null,
  }),
});

// ---------- the fake Shopify ----------
const S = { calls: [], renewals: 0, n: 0, mode: 'ok', slow: 30, access: new Map(), keys: new Map(), asks: [] };
const J = (status, b) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const pair = prev => {
  const a = 'shpat_' + ++S.n,
    k = 'shprt_' + S.n;
  S.access.set(a, Date.now() + 60 * MIN);
  S.keys.set(k, { prev });
  return {
    access_token: a,
    refresh_token: k,
    expires_in: 3600,
    refresh_token_expires_in: 7776000,
    scope: 'write_discounts',
  };
};
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (!u.startsWith('https://' + SHOP + '/')) throw new Error('nothing else may be called: ' + u);
  if (u.endsWith('/admin/oauth/access_token')) {
    const f = Object.fromEntries(new URLSearchParams(o.body));
    S.asks.push(f);
    await new Promise(r => setTimeout(r, S.slow));
    if (f.client_id !== 'cid' || f.client_secret !== 'sec') return J(400, { error: 'invalid_client' });
    if (f.code) {
      if (f.expiring === '1') return J(200, pair());
      S.access.set('shpat_forever', Infinity);
      return J(200, { access_token: 'shpat_forever', scope: 'write_discounts' });
    }
    S.renewals++;
    if (S.mode === 'down') return J(503, {});
    if (S.mode === 'net') throw new TypeError('network');
    const key = f.grant_type === 'refresh_token' && S.keys.get(f.refresh_token);
    if (!key || S.mode === 'refuse') return J(401, { error: 'invalid_grant' });
    if (key.prev) S.keys.delete(key.prev); // using the new one proves it arrived: the one before is over
    const t = pair(f.refresh_token);
    if (S.mode === 'lost') {
      S.mode = 'ok';
      throw new TypeError('the answer never came');
    }
    return J(200, t);
  }
  const tok = o.headers['X-Shopify-Access-Token'];
  S.calls.push(tok);
  if (tok !== 'OLD' && !(S.access.get(tok) > Date.now())) return J(401, { errors: 'bad token' });
  const q = JSON.parse(o.body).query;
  if (/discountCodeBasicCreate/.test(q))
    return J(200, { data: { discountCodeBasicCreate: { codeDiscountNode: { id: 'gid://1' }, userErrors: [] } } });
  return J(200, { data: { orders: { nodes: [] }, order: null } });
};
const ENV = {
  SUPABASE_URL: 'https://db',
  SUPABASE_ANON_KEY: 'a',
  SUPABASE_SERVICE_ROLE_KEY: 's',
  SHOPIFY_CLIENT_ID: 'cid',
  SHOPIFY_CLIENT_SECRET: 'sec',
};
let handler;
globalThis.Deno = { env: { get: k => ENV[k] }, serve: f => (handler = f) };
async function load(name) {
  const src = fs
    .readFileSync(path.join(FN, name, 'index.ts'), 'utf8')
    .replace(
      /^import \{ createClient \} from "npm:[^"]+";/m,
      'const createClient = (globalThis as any).__createClient;',
    )
    .replace(/from "(\.\.?\/[^"]+)"/g, (_, p) => `from "${pathToFileURL(path.join(FN, name, p)).href}"`);
  const f = path.join(TMP, name + '.mts');
  fs.writeFileSync(f, src);
  await import(pathToFileURL(f).href);
  return handler;
}
const signed = more => {
  const p = Object.entries({ shop: SHOP, timestamp: String(Math.floor(Date.now() / 1000)), ...more }).sort(
    ([a], [b]) => (a < b ? -1 : 1),
  );
  const hmac = crypto
    .createHmac('sha256', 'sec')
    .update(p.map(([k, v]) => k + '=' + v).join('&'))
    .digest('hex');
  return 'https://fn/shopify-auth?' + new URLSearchParams([...p, ['hmac', hmac]]);
};
const b64 = x => Buffer.from(x).toString('base64url');
const posKey = () => {
  const now = Math.floor(Date.now() / 1000);
  const body =
    b64('{"alg":"HS256","typ":"JWT"}') +
    '.' +
    b64(
      JSON.stringify({
        iss: `https://${SHOP}/admin`,
        dest: `https://${SHOP}`,
        aud: 'cid',
        sub: '1',
        exp: now + 60,
        nbf: now - 5,
      }),
    );
  return body + '.' + crypto.createHmac('sha256', 'sec').update(body).digest('base64url');
};

(async () => {
  const auth = await load('shopify-auth'),
    syncFn = await load('shopify-sync'),
    rewardsFn = await load('rewards'),
    posFn = await load('pos-api');
  const post = async (h, body, auth = 'x') => {
    const r = await h(
      new Request('https://fn/', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + auth },
        body: JSON.stringify(body),
      }),
    );
    return { status: r.status, j: await r.json() };
  };
  const sync = () => post(syncFn, { action: 'order-check', name: '#1' }),
    redeem = () => post(rewardsFn, { action: 'redeem', reward_id: 'r' }),
    pos = () => post(posFn, { action: 'order', id: '1' }, posKey());
  // the owner taps Connect, approves at Shopify, and comes back
  const connect = async () => {
    const { j } = await post(auth, { action: 'start', shop: SHOP });
    const r = await auth(new Request(signed({ code: 'c', state: new URL(j.url).searchParams.get('state') })));
    return decodeURIComponent(r.headers.get('location').split('/').pop());
  };
  const due = o => {
    S.mode = 'ok';
    const t = pair();
    setConn({
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      token_expires_at: iso(2 * MIN),
      refresh_expires_at: iso(80 * 864e5),
      ...o,
    });
    return t;
  };
  const mins = at => (new Date(at) - Date.now()) / MIN;

  // ---------- 1. a link made before: used as it is ----------
  for (before of [false, true]) {
    const w = before ? ' (database update not in yet)' : '';
    setConn();
    const was = JSON.stringify(conn),
      asked = S.asks.length;
    const rs = [await sync(), await redeem(), await pos()];
    ok(rs[0].status === 200 && rs[1].j.ok && rs[2].status === 404, 'an old link works in all three functions' + w);
    ok(S.calls.length === 3 && S.calls.every(t => t === 'OLD'), 'with the same access as always' + w);
    ok(
      S.asks.length === asked && JSON.stringify(conn) === was && !log.length,
      'never renewed, never swapped, nothing written' + w,
    );
  }
  // still before the database update: connecting works the way it did
  setConn({ access_token: null });
  ok(
    (await connect()) === 'connected' && conn.access_token === 'shpat_forever',
    'before the database update, connecting still works as it did',
  );
  ok(!('expiring' in S.asks.at(-1)) && !('refresh_token' in conn), 'and asks for the old kind, which it can keep');
  before = false;

  // ---------- 2. a new link ----------
  setConn({ access_token: null, relink_at: iso(-MIN), refreshing_at: iso(-MIN) });
  ok(
    (await connect()) === 'connected' && S.asks.at(-1).expiring === '1',
    'a new link asks Shopify for access that renews',
  );
  ok(/^shpat_/.test(conn.access_token) && /^shprt_/.test(conn.refresh_token), 'both keys are kept');
  ok(mins(conn.token_expires_at) > 58 && mins(conn.token_expires_at) <= 60, 'with when the access ends');
  ok(
    Math.round(mins(conn.refresh_expires_at) / 1440) === 90 && !conn.relink_at && !conn.refreshing_at,
    'and when the renewal key ends; "connect again" is cleared',
  );
  ok((await sync()).status === 200 && !S.renewals, 'fresh access is used without renewing');
  failSave = true;
  setConn({ access_token: null });
  ok((await connect()) === 'not-saved', 'a link that could not be saved is not called connected');
  failSave = false;

  // ---------- 3. renewing ----------
  let t = due();
  ok((await sync()).status === 200 && S.renewals === 1, 'access about to end is renewed first');
  ok(
    S.calls[0] === conn.access_token && conn.access_token !== t.access_token && conn.refresh_token !== t.refresh_token,
    'the new pair is kept and used',
  );
  ok(
    mins(conn.token_expires_at) > 58 && !conn.refreshing_at && !log.length,
    'with its new end, and the claim is let go',
  );
  Object.assign(conn, { token_expires_at: iso(-MIN) });
  ok((await redeem()).j.ok && S.renewals === 2, 'a second renewal uses the newest key');

  due({ token_expires_at: iso(-MIN) });
  let all = await Promise.all([sync(), redeem(), pos(), sync(), redeem()]);
  ok(S.renewals === 1, 'five at once renew once (' + S.renewals + ')');
  ok(
    all.every(r => [200, 404].includes(r.status)) &&
      S.calls.length === 5 &&
      S.calls.every(x => x === conn.access_token),
    'and all five use the new access',
  );
  due();
  all = await Promise.all([sync(), sync(), pos()]);
  ok(
    S.renewals === 1 && all.every(r => [200, 404].includes(r.status)),
    'while the old access still works, nobody waits and one renews',
  );
  due({ refreshing_at: iso(-2 * MIN), token_expires_at: iso(-MIN) });
  all = await Promise.all([sync(), sync()]);
  ok(
    S.renewals === 1 && all.every(r => r.status === 200),
    'a claim left behind by a function that stopped is taken over, once',
  );

  // ---------- 4. Shopify is slow, down, or loses the answer ----------
  due({ token_expires_at: iso(-MIN) });
  S.mode = 'lost';
  ok((await sync()).status === 200 && S.renewals === 2, 'a lost answer: asks again with the same key and carries on');
  for (const mode of ['down', 'net']) {
    t = due();
    S.mode = mode;
    ok(
      (await sync()).status === 200 && S.calls[0] === t.access_token && !conn.relink_at && !conn.refreshing_at,
      mode + ': the old access is used while it lasts',
    );
    conn.token_expires_at = iso(-MIN);
    let r = await sync();
    ok(
      r.status === 409 && /didn't answer/.test(r.j.error) && !conn.relink_at,
      mode + ': after that it says to try again, not to connect again',
    );
    S.mode = 'ok';
    ok((await sync()).status === 200, mode + ': and heals by itself');
  }
  t = due({ token_expires_at: iso(-MIN) });
  failSave = true;
  ok(
    (await sync()).status === 200 && conn.refresh_token === t.refresh_token,
    'the new pair could not be saved: this run still works',
  );
  failSave = false;
  conn.refreshing_at = null;
  ok(
    (await sync()).status === 200 && conn.refresh_token !== t.refresh_token,
    'and the next one renews with the key it has',
  );

  // ---------- 5. Shopify says no ----------
  due({ token_expires_at: iso(-MIN) });
  S.mode = 'refuse';
  all = await Promise.all([sync(), pos(), redeem()]);
  ok(
    all.every(r => r.status === 409 && /connect(ed)? (again|Shopify)|reconnect Shopify/.test(r.j.error)) &&
      S.renewals === 1,
    'a refused renewal says to connect again, asked once',
  );
  ok(
    conn.relink_at && log.length === 1 && /connected again/.test(log[0].note) && !S.calls.length,
    'it is noted once for the Shopify screen',
  );
  await sync();
  ok(S.renewals === 1 && log.length === 1, 'and Shopify is not asked over and over');
  ok(!/shp(at|rt)_/.test(JSON.stringify([log, all])), 'no key in a message or the log');
  S.mode = 'ok';
  ok(
    (await connect()) === 'connected' && !conn.relink_at && (await sync()).status === 200,
    'connecting again brings it back',
  );
  // the owner connects again while a renewal with the old key is on its way
  due({ token_expires_at: iso(-MIN) });
  S.mode = 'refuse';
  const going = sync(),
    fresh = pair();
  await new Promise(r => setTimeout(r, 15));
  Object.assign(conn, { ...fresh, token_expires_at: iso(60 * MIN), refreshing_at: null });
  ok(
    (await going).status === 200 && S.calls[0] === fresh.access_token && !conn.relink_at,
    'a late "no" for the old key never spoils a new link',
  );
  S.mode = 'ok';

  // ---------- 6. nobody reads the key around the helper ----------
  const walk = d =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const around = walk(FN).filter(f =>
    /X-Shopify-Access-Token["']?\s*:\s*(?!\s|token\b)/.test(fs.readFileSync(f, 'utf8')),
  );
  ok(!around.length, 'every call to Shopify takes its access from the helper ' + around.join(' '));

  await screen();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed.');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});

// ---------- 7. the Shopify screen ----------
async function screen() {
  const { open } = require('./helpers-signedin.js');
  const OUT = process.argv[2];
  const base = {
    shop: SHOP,
    connected: true,
    scope: '',
    variants: 12,
    full_at: iso(-60 * MIN),
    orders_at: iso(-180 * MIN),
    last: { at: iso(-MIN), ok: true, note: 'Synced' },
  };
  for (const [role, st, want, name] of [
    ['owner', base, false, 'old link'],
    [
      'owner',
      { ...base, relink: false, last: { ...base.last, ok: false, note: 'Shopify answered 502' } },
      false,
      'a passing problem',
    ],
    ['owner', { ...base, relink: true }, true, 'refused renewal'],
    ['manager', { ...base, relink: true }, true, 'refused renewal, manager'],
    [
      'owner',
      {
        ...base,
        last: { ...base.last, ok: false, note: 'Shopify refused the connection (403). Connect the store again.' },
      },
      true,
      'Shopify turns the calls down',
    ],
  ]) {
    const me = role + '@zed.test';
    const x = await open({ roles: { [me]: role }, docs: {}, rpc: { shopify_status: () => st } });
    await x.blank();
    await x.setLogin(me, 3600);
    await x.p.goto(require('./helpers-signedin.js').APP + '#/shopify');
    await x.wait('in');
    await x.wait('text', 'Connection');
    await x.p.waitForTimeout(400);
    const main = await x.p.locator('main').innerText(),
      btn = await x.p
        .getByRole('button', { name: 'Connect Shopify' })
        .isVisible()
        .catch(() => false),
      said = /Shopify needs your OK again/.test(main);
    if (OUT) await x.p.screenshot({ path: path.join(OUT, 'shopkey-' + name.replace(/\W+/g, '-') + '.png') });
    ok(
      said === want && btn === (want && role === 'owner'),
      `the Shopify screen, ${name}: ` + (want ? 'asks to connect again' : 'reads as connected'),
    );
    if (want && role !== 'owner') ok(/Ask the owner/.test(main), 'a manager is told who can');
    ok(!x.errs?.length, 'no script errors');
    await x.b.close();
  }
}
