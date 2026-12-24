// One meter for every AI call the app makes (Dec 20 2026, Christian: "fund that on our end in our subscription cost").
// The store never brings its own Claude key: every Edge Function uses the one ANTHROPIC_API_KEY secret, and this
// meter keeps each store inside the monthly AI budget its plan pays for (ok_settings.cap_usd, supabase/okay.sql).
//
//   const client = metered(new Anthropic({ apiKey }), admin, "ask");
//
// Before each call it asks ok_budget(); with less than MIN_LEFT dollars left it throws AiCapError and no call goes
// out, so the screens fall back to their by-hand version (the same path as "No AI"). After each call it records the
// model, tokens and dollars with ok_spend_add(). If okay.sql hasn't run yet, calls go through unmetered, as before.
// Plain JavaScript with no imports, so tests/aimeter-test.mjs runs it in Node.

// Dollars per million tokens (platform.claude.com pricing, checked Dec 20 2026). Unknown models cost as Opus,
// so the cap is never under-counted.
export const PRICES = {
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-sonnet-5-5': [2, 10],
  'claude-sonnet-5': [2, 10],
  'claude-opus-5-5': [4, 20],
  'claude-opus-5': [5, 25],
  'claude-opus-4-8': [5, 25],
};
export function usd(model, inTok, outTok) {
  const p = PRICES[model] || PRICES['claude-opus-5-5'];
  return Math.round((((inTok || 0) * p[0] + (outTok || 0) * p[1]) / 1e6) * 1e6) / 1e6;
}
// Cache writes cost more than plain input and reads less; counting all of them as input at 1.25x never under-counts.
export function tokens(u) {
  u = u || {};
  const inTok = Math.ceil(
    (u.input_tokens || 0) + 1.25 * (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0),
  );
  return { inTok, outTok: u.output_tokens || 0 };
}

// Web searches are billed on top of tokens ($10 per 1,000).
export const SEARCH_USD = 0.01;
export function searches(u) {
  return (u && u.server_tool_use && u.server_tool_use.web_search_requests) || 0;
}

export const MIN_LEFT = 0.02;
export class AiCapError extends Error {
  constructor(left) {
    super('ai-cap');
    this.left = left;
  }
}

// { ok, left, cap }. ok is true when the meter isn't set up (okay.sql not run) so nothing breaks before it is.
export async function room(admin) {
  try {
    const { data, error } = await admin.rpc('ok_budget');
    if (error || !data) return { ok: true, left: null, cap: null };
    return { ok: Number(data.left) >= MIN_LEFT, left: Number(data.left), cap: Number(data.cap) };
  } catch {
    return { ok: true, left: null, cap: null };
  }
}

export async function record(admin, job, model, usage) {
  const { inTok, outTok } = tokens(usage);
  try {
    await admin.rpc('ok_spend_add', {
      p_job: String(job).slice(0, 40),
      p_model: String(model || '').slice(0, 60),
      p_in: inTok,
      p_out: outTok,
      p_usd: usd(model, inTok, outTok) + searches(usage) * SEARCH_USD,
    });
  } catch {
    /* never fail the answer because the meter couldn't write */
  }
}

// Throws AiCapError when the month's AI budget is used up. A stream starts the moment it is made, so code that
// streams calls this first; create() calls are checked by metered() itself.
export async function gate(admin) {
  const r = await room(admin);
  if (!r.ok) throw new AiCapError(r.left);
}

// Wraps messages.create, beta.messages.create and beta.messages.stream(...).finalMessage() on one client.
// Streams are recorded when they finish; call gate() before making one.
/**
 * @template T
 * @param {T} client
 * @param {any} admin
 * @param {string} job
 * @returns {T}
 */
export function metered(client, admin, job) {
  /** @type {any} */
  const c = client;
  const wrapCreate = (obj, key) => {
    if (!obj || typeof obj[key] !== 'function') return;
    const orig = obj[key].bind(obj);
    obj[key] = async (params, opts) => {
      await gate(admin);
      const res = await orig(params, opts);
      await record(admin, job, (res && res.model) || params.model, res && res.usage);
      return res;
    };
  };
  wrapCreate(c.messages, 'create');
  if (c.beta && c.beta.messages) {
    wrapCreate(c.beta.messages, 'create');
    const m = c.beta.messages;
    if (typeof m.stream === 'function') {
      const orig = m.stream.bind(m);
      m.stream = (params, opts) => {
        const s = orig(params, opts);
        const fin = s.finalMessage.bind(s);
        s.finalMessage = async () => {
          const res = await fin();
          await record(admin, job, (res && res.model) || params.model, res && res.usage);
          return res;
        };
        return s;
      };
    }
  }
  return client;
}
