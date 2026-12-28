// One meter for every AI call the app makes (Dec 20 2026, Christian: "fund that on our end in our subscription cost").
// The store never brings its own Claude key: every Edge Function uses the one ANTHROPIC_API_KEY secret, and this
// meter keeps each store inside the monthly AI budget its plan pays for (ok_settings.cap_usd, supabase/okay.sql).
//
//   const client = metered(new Anthropic({ apiKey }), admin, "ask", email);
//
// Before each call it holds the most that call could cost (ai_reserve, supabase/ai-budget.sql), so many calls at the
// same moment can't all be promised the last of the money; after it, the hold becomes the real cost (ai_settle). With
// an email, a login below store manager also stays inside its own share of the month. A refusal throws AiCapError and
// no call goes out, so the screens fall back to their by-hand version (the same path as "No AI"). Its code says why:
//   ai-cap     the month's money is spent         ai-share   this person's part of it is
//   busy       other calls are holding the rest right now; trying again soon works
// Before ai-budget.sql has run it checks ok_budget() and records with ok_spend_add(), as before. If okay.sql hasn't run
// either, calls go through unmetered.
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
  constructor(left, code = 'ai-cap') {
    super(code);
    this.left = left;
    this.code = code;
    this.status = code === 'busy' ? 429 : 402; // what the function answers with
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

// Throws AiCapError when the month's AI budget is used up. metered() checks every call itself; this is for a function
// that wants to stop before doing other work.
export async function gate(admin) {
  const r = await room(admin);
  if (!r.ok) throw new AiCapError(r.left);
}

// The most one call could cost, in dollars: everything sent plus the longest answer it may write. Photos and PDFs are
// counted by size, never by their letters. It is only a hold; the real cost replaces it.
export function estimate(params) {
  const p = params || {};
  let extra = 0;
  const text = JSON.stringify([p.system, p.tools, p.messages, p.output_config], (k, v) => {
    if (v && typeof v === 'object' && v.type === 'image') {
      extra += 5000;
      return 0;
    }
    if (v && typeof v === 'object' && v.type === 'document' && v.source && v.source.type === 'base64') {
      extra += Math.min(200000, Math.ceil(String(v.source.data || '').length / 20));
      return 0;
    }
    return v;
  });
  const hunts = (p.tools || []).reduce((n, t) => n + (/web_search/.test(t.type || '') ? t.max_uses || 5 : 0), 0);
  const inTok = 1.25 * ((text || '').length / 3 + extra) + hunts * 8000;
  return usd(p.model, inTok, p.max_tokens || 4096) + hunts * SEARCH_USD;
}

// Holds the cost. Returns the hold's id, or null when this database can't hold yet (then record() writes it after).
async function reserve(admin, job, params, email) {
  let out = null;
  try {
    const { data, error } = await admin.rpc('ai_reserve', {
      p_job: String(job).slice(0, 40),
      p_model: String((params && params.model) || '').slice(0, 60),
      p_usd: estimate(params),
      p_email: email || null,
    });
    if (!error) out = data;
  } catch {
    /* fall through to the older check */
  }
  if (!out) {
    await gate(admin);
    return null;
  }
  if (!out.ok) throw new AiCapError(out.left, { share: 'ai-share', busy: 'busy' }[out.why] || 'ai-cap');
  return out.id ?? null;
}
async function settle(admin, id, job, model, usage) {
  if (id == null) return record(admin, job, model, usage);
  const { inTok, outTok } = tokens(usage);
  try {
    await admin.rpc('ai_settle', {
      p_id: id,
      p_model: String(model || '').slice(0, 60),
      p_in: inTok,
      p_out: outTok,
      p_usd: usd(model, inTok, outTok) + searches(usage) * SEARCH_USD,
    });
  } catch {
    /* the hold stays, which counts too much rather than too little */
  }
}
// The call failed. A clear "no" from Claude costs nothing, so the hold goes. When we stopped waiting, Claude may still
// have charged for it, so the hold stays.
async function release(admin, id, e) {
  if (id == null || /timeout|abort/i.test(String((e && (e.name + ' ' + e.message)) || ''))) return;
  try {
    await admin.rpc('ai_settle', { p_id: id, p_model: null, p_in: 0, p_out: 0, p_usd: null });
  } catch {
    /* the hold stays */
  }
}

// Wraps messages.create, beta.messages.create and beta.messages.stream(...).finalMessage() on one client.
// A stream starts when finalMessage() is asked for, after its cost is held.
/**
 * @template T
 * @param {T} client
 * @param {any} admin
 * @param {string} job
 * @param {string} [email] whose call it is; leave it out for work that runs by itself
 * @returns {T}
 */
export function metered(client, admin, job, email) {
  /** @type {any} */
  const c = client;
  const paid = async (params, go) => {
    const id = await reserve(admin, job, params, email);
    let res;
    try {
      res = await go();
    } catch (e) {
      await release(admin, id, e);
      throw e;
    }
    await settle(admin, id, job, (res && res.model) || params.model, res && res.usage);
    return res;
  };
  const wrapCreate = obj => {
    if (!obj || typeof obj.create !== 'function') return;
    const orig = obj.create.bind(obj);
    obj.create = (params, opts) => paid(params, () => orig(params, opts));
  };
  wrapCreate(c.messages);
  if (c.beta && c.beta.messages) {
    wrapCreate(c.beta.messages);
    const m = c.beta.messages;
    if (typeof m.stream === 'function') {
      const orig = m.stream.bind(m);
      m.stream = (params, opts) => ({ finalMessage: () => paid(params, () => orig(params, opts).finalMessage()) });
    }
  }
  return client;
}
