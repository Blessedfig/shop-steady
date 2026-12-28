// How well does the order listener read a counter talk it has never heard? Scores app/listen.js alone (no AI), and with the
// optional AI reader laid over it, on the invented talks in tests/reader-talks.js.
//   node tools/score-reader.mjs                       the rules alone: free, no network
//   ANTHROPIC_API_KEY=... node tools/score-reader.mjs --ai     both. Costs money. Only invented talk is sent, never a customer's.
// Needs @anthropic-ai/sdk for --ai (npm i --no-save @anthropic-ai/sdk). --show prints what was missed.
import { createRequire } from "node:module";
import { ask } from "../supabase/functions/order-listen/reader.mjs";
const need = createRequire(import.meta.url);
const L = need("../app/listen.js");
const TODAY = "2026-12-26";
const MODEL = process.env.LISTEN_MODEL || "claude-sonnet-5-5";
const PRICE = { "claude-sonnet-5-5": [2, 10], "claude-sonnet-5-6": [2, 10] }; // $ per million tokens in, out (Dec 2026)

const plain = s =>
  String(s || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(?:the|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const has = (a, b) => plain(a).includes(plain(b));

// [what, was it right] for every detail, and how many things would be ordered that nobody asked for
export function grade(want, r) {
  const sure = r.items.filter(i => i.sure),
    out = [],
    ok = (what, yes) => out.push([what, !!yes]);
  (want.items || []).forEach(([title, w]) => {
    const it = sure.find(i => has(i.title, title));
    ok(title, it);
    Object.entries(w).forEach(([k, v]) =>
      ok(title + " " + k, it && (k === "vols" ? String(it.vols) === v : k === "all" ? !!it.all === v : it[k] === v)),
    );
  });
  if (!want.items.length) ok("nothing new is ordered", !sure.length);
  if (want.name) ok("name", has(r.who.name, want.name));
  if (want.by) ok("by when", want.by.includes(r.needBy));
  if ("used" in want) ok("used or new", r.usedOk === want.used);
  if (want.paid) ok("paid", r.paid === want.paid);
  if (want.norush) ok("no rush", r.norush);
  if (want.described) ok("described", has(r.described, want.described));
  if ("change" in want) {
    const c = want.change;
    ok(c ? "a change to an order" : "not a change", !!r.change === !!c);
    if (c) ok("which book changes", r.change && new RegExp(c.about, "i").test(r.change.about + " " + r.change.author));
    if (c && c.color) ok("cover color", r.change && r.change.color === c.color);
    if (c && c.other) ok("another author", r.change && r.change.otherAuthor);
  }
  const extra = sure.filter(i => !(want.items || []).some(([t]) => has(i.title, t))).map(i => i.title);
  return { out, extra };
}

export async function main(args, talks) {
  const ai = args.includes("--ai"),
    show = args.includes("--show");
  let client = null;
  if (ai) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("Set ANTHROPIC_API_KEY first. Nothing was sent.");
    client = new (need("@anthropic-ai/sdk").default)();
  }
  const sum = { rules: [0, 0, 0], both: [0, 0, 0] },
    used = [0, 0],
    slow = [];
  let failed = 0;
  const add = (k, want, r, n) => {
    const g = grade(want, r);
    sum[k][0] += g.out.filter(x => x[1]).length;
    sum[k][1] += g.out.length;
    sum[k][2] += g.extra.length;
    const miss = g.out.filter(x => !x[1]).map(x => x[0]);
    if (show && (miss.length || g.extra.length))
      console.log(`${n} ${k}: missed ${miss.join(", ") || "nothing"}${g.extra.length ? "; not asked for: " + g.extra.join(", ") : ""}`);
  };
  for (const [i, t] of talks.entries()) {
    const rules = L.read(t.talk, { today: TODAY, spoken: true });
    add("rules", t.want, rules, i + 1);
    if (!ai) continue;
    let both = rules;
    const from = Date.now();
    try {
      const res = await client.beta.messages.create(ask(t.talk, TODAY, "book", MODEL));
      used[0] += res.usage.input_tokens + (res.usage.cache_creation_input_tokens || 0) + (res.usage.cache_read_input_tokens || 0);
      used[1] += res.usage.output_tokens;
      if (res.stop_reason !== "end_turn") throw new Error(res.stop_reason);
      both = L.merge(rules, JSON.parse(res.content.find(b => b.type === "text").text));
    } catch (e) {
      failed++; // the screen keeps the rules' answer too, so that is what gets scored
      console.log(`${i + 1} the AI reader gave no answer: ${e.status || ""} ${e.message}`);
    }
    slow.push(Date.now() - from);
    add("both", t.want, both, i + 1);
  }
  const line = (name, [a, b, c]) => console.log(`${name}: ${a} of ${b} details, ${c} things nobody asked for`);
  line("No AI", sum.rules);
  if (ai) {
    line("With the AI reader (" + MODEL + ")", sum.both);
    slow.sort((a, b) => a - b);
    const p = PRICE[MODEL];
    console.log(
      `${failed} failed, middle time ${(slow[slow.length >> 1] / 1000).toFixed(1)} s, tokens ${used.join(" in, ")} out` +
        (p ? `, about $${((used[0] * p[0] + used[1] * p[1]) / 1e6).toFixed(2)} at most` : ""),
    );
  }
  return sum;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()))
  await main(process.argv.slice(2), need("../tests/reader-talks.js"));
