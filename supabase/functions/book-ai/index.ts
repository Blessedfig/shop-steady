// Supabase Edge Function "book-ai": the optional AI behind "Old and rare books" (app/intake.js). Ported from Christian's
// Book Intake Apps Script (AppResearch.gs, Dec 2026). Off until the owner ticks "Turn on AI research" on that screen.
//   mode "identify": reads the book's photos (private bucket book-intake) against the store's knowledge database
//                    (reference/book-reference.json in the same bucket, built by tools/build-book-intake.py and loaded by
//                    the owner; never in this public repo) and fills in type, subject, era, edition, number line, first
//                    edition and so on, each with the database ids it rests on.
//   mode "comps":    searches the web for comparable copies (sold first, then asking), each with its link. Up to 5 searches.
//   mode "read":     reads prices out of a page a person opened themselves (pasted text and/or a screenshot). This keeps
//                    the searching in human hands, which is what AbeBooks' and viaLibri's terms expect.
//   mode "explain":  the database entries behind cited ids, for the "Why the AI thinks so" panel.
// Guards, in code after the model answers (never trusted from the model): only ids that exist in the database count;
// high confidence fills a box, medium fills it marked "check", low leaves it empty; the number line beats the words
// "First Edition" (Random House firsts start at 2); a stated first with book club signs is "Unconfirmed"; rarity is never
// set above Uncommon from photos; a signature is never called genuine; anything that needs a person goes to the owner.
// The Anthropic key lives only here, as the secret ANTHROPIC_API_KEY. Daily limit per person: ai_take('book-ai') (secure.sql).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AiCapError, gate, metered } from "../_shared/aimeter.mjs";

const MODEL = Deno.env.get("BOOK_AI_MODEL") ?? "claude-opus-5-5";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const BUCKET = "book-intake";
const ID_SLOTS = ["Title page", "Copyright page", "Cover", "Jacket flap", "Spine", "Signature", "Other"];
const SOURCES = ["eBay", "AbeBooks", "viaLibri", "Biblio", "Auction", "Points guide", "Other"];
const BINDINGS = ["Hardcover (cloth)", "Hardcover (boards)", "Leather", "Paperback", "Pamphlet", "Other", "Trade paperback", "Mass-market paperback", "Vellum", "Library binding", "Original wrappers", "Spiral"];
const clip = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

// deno-lint-ignore no-explicit-any
type Ref = any;
let REF: Ref | null = null, REF_AT = 0;

const ID_SYSTEM = [
  "You are a careful antiquarian bookseller who catalogues used, rare and pre-ISBN books for a bookstore.",
  "The first part of the message is the store's KNOWLEDGE REFERENCE. It is your rulebook. Every conclusion must rest on",
  "entries in it, cited by their exact id (clue and trait ids, pitfall ids, combo ids, rule ids, book club indicator ids,",
  "pub- publisher ids, type, subject, era and rarity ids). Never invent an id. If no entry supports a conclusion, say so",
  "in \"why\" and lower the confidence.",
  "",
  "How to work:",
  "1. Look at every photo. Describe only what the photos show. Read the title page and copyright page word for word.",
  "2. Classify in this order: type (a format id from FORMATS), then subject (a SUBJECTS id, child level when possible),",
  "   then era (an eraId from ERAS, plus a detail era id when you can), then rarity.",
  "3. Give evidence, not verdicts. For each field list the ids of the clues you actually SEE (not ones you only ruled",
  "   out), the photos where you saw them, and a confidence: high (0.8 or more), medium (0.5 to 0.8) or low. Give your",
  "   best value with an honest confidence; the app leaves low-confidence fields blank and asks staff to review medium ones.",
  "4. Put ids you checked and ruled out (traps, pitfalls, \"not if\" cases) in trapsChecked, never in a field's ids.",
  "",
  "Guards you must follow:",
  "- The lowest number in the number line, and any printing line, win over the words \"First Edition\"",
  "  (except the Random House rule in pub-random-house). Two-digit year groups in a line are years, not printings.",
  "- A stated first edition does not rule out a book club copy. Check the book club indicators.",
  "- A gutter code (blind stamp on the rear board) only dates a Doubleday printing. It does not by itself prove a book club copy.",
  "- Bindings can be up to about ten years later than the text; if the dating clues disagree, the book may be rebound,",
  "  a reprint or a facsimile: say so.",
  "- Never call a signature or inscription genuine from a photo. Report it as Signed (unverified) or Inscribed (unverified).",
  "- Never set rarity above uncommon from photos. Rarity needs copy counts from searches: use rarityNote instead.",
  "  You may say common when the type is plainly common (book club, condensed, modern reference).",
  "- Age is not value. Old sermons, Victorian Bibles and law reports are old and common.",
  "- Anything whose entry has signal flag or \"needs human\", anything sensitive (racist imagery, sacred Indigenous",
  "  material, private records) and anything you cannot settle goes in needsHuman with the ids as the reason. Describe",
  "  sensitive material in neutral words.",
  "- A blank is better than a guess. Leave text fields empty when they are not visible. Never guess an ISBN.",
].join("\n");

const field = (desc: string) => ({
  type: "object", additionalProperties: false, required: ["value", "confidence", "ids", "photos", "why"],
  properties: {
    value: { type: "string", description: desc }, confidence: { type: "string", enum: ["high", "medium", "low"] },
    ids: { type: "array", items: { type: "string" } }, photos: { type: "array", items: { type: "string" } }, why: { type: "string" },
  },
});
function idSchema() {
  const f = {
    type: field("A format id from FORMATS, or empty"), subject: field("A subject id from SUBJECTS, child level when possible, or empty"),
    era: field("An eraId from ERAS, or empty"), firstEdition: field("Yes, No or Unconfirmed: is this copy a first edition, first printing?"),
    printing: field("The printing as the evidence shows it, e.g. First printing, Second printing, or empty"),
    bookClub: field("yes, no or possible: is this a book club edition?"), rarity: field("common, uncommon or empty (never higher from photos)"),
  };
  const str = { type: "string" }, arr = { type: "array", items: { type: "string" } };
  const props: Record<string, unknown> = {
    title: str, author: str, publisher: str, place: str, year: { type: "string", description: "Four-digit year from the title or copyright page, or empty" },
    editionStatement: { type: "string", description: "Exactly as printed, or empty" }, numberLine: { type: "string", description: "The printer's number line exactly as printed, or empty" },
    jacketPrice: { type: "string", description: "Price printed on the jacket flap, \"clipped\", or empty" },
    binding: { type: "string", enum: [...BINDINGS, ""] }, signature: { type: "string", enum: ["Not signed", "Signed (unverified)", "Inscribed (unverified)", ""] },
    signatureNotes: str, isbn: str,
    fields: { type: "object", additionalProperties: false, required: Object.keys(f), properties: f },
    typeAlternatives: arr, subjectSecondary: arr, detailEraId: { type: "string", description: "A detail era id from DETAIL ERAS, or empty" }, rarityNote: str,
    trapsChecked: arr,
    needsHuman: { type: "array", items: { type: "object", additionalProperties: false, required: ["reason", "ids"], properties: { reason: str, ids: arr } } },
    suggestedSignal: { type: "string", enum: ["scan", "skip", "flag", "info"] },
    searchQuery: { type: "string", description: "Best search phrase for finding comparable copies" },
    summary: { type: "string", description: "Two or three sentences a bookseller can act on" },
  };
  return { type: "object", additionalProperties: false, required: Object.keys(props), properties: props };
}

const lowestPrinting = (line: string) => {
  const nums = String(line || "").match(/\d+/g); if (!nums) return 0;
  const small = nums.filter((n) => n.length === 1 || n === "10").map(Number).filter((n) => n > 0);
  return small.length ? Math.min(...small) : 0;
};

// deno-lint-ignore no-explicit-any
function guards(d: any, ref: Ref, typed: Record<string, string>) {
  const ids = ref.ids, L = ref.lists, warnings: string[] = [], dropped: string[] = [];
  const byId = (list: { id: string }[], v: string) => list.find((x) => x.id === v) || null;
  const eraFor = (y: unknown) => { const n = parseInt(String(y || "").replace(/[^0-9]/g, "").slice(0, 4), 10); return n ? L.eras.find((e: { from: number; to: number }) => n >= e.from && n <= e.to) || null : null; };
  const clean = (list: unknown) => (Array.isArray(list) ? list : []).map(String).filter((i) => { if (ids[i]) return true; if (i) dropped.push(i); return false; });
  const F = d.fields || {};
  // deno-lint-ignore no-explicit-any
  const fld = (k: string): any => { const x = F[k] || {}; return { value: clip(x.value, 120), confidence: /^(high|medium|low)$/.test(x.confidence) ? x.confidence : "low", ids: clean(x.ids), photos: (x.photos || []).map(String).slice(0, 8), why: clip(x.why, 500) }; };
  const g = { type: fld("type"), subject: fld("subject"), era: fld("era"), firstEd: fld("firstEdition"), printing: fld("printing"), bookClub: fld("bookClub"), rarity: fld("rarity") };
  // deno-lint-ignore no-explicit-any
  const needs = (Array.isArray(d.needsHuman) ? d.needsHuman : []).map((n: any) => ({ reason: clip(n.reason, 300), ids: clean(n.ids) })).filter((n: { reason: string }) => n.reason);

  let t = byId(L.types, g.type.value);
  if (g.type.value && !t) { warnings.push(`Type "${g.type.value}" is not in the list`); g.type.value = ""; }
  const s = byId(L.subjects, g.subject.value);
  if (g.subject.value && !s) { warnings.push(`Subject "${g.subject.value}" is not in the list`); g.subject.value = ""; }
  const e = byId(L.eras, g.era.value); if (g.era.value && !e) g.era.value = "";
  if (!/^(Yes|No|Unconfirmed)$/.test(g.firstEd.value)) g.firstEd.value = g.firstEd.value ? "Unconfirmed" : "";
  if (!/^(yes|no|possible)$/.test(g.bookClub.value)) g.bookClub.value = "";
  // A book club copy is the more specific type.
  if (g.bookClub.value === "yes" && g.bookClub.confidence !== "low" && t && t.group === "g-hardcover") {
    warnings.push(`Book club clues seen, so the type is Book club edition rather than ${t.name}`);
    g.type.value = "book-club-edition"; g.type.ids = g.type.ids.concat(g.bookClub.ids); t = byId(L.types, "book-club-edition");
  }
  // A stated first does not rule out a book club copy.
  if (g.firstEd.value === "Yes" && g.bookClub.value && g.bookClub.value !== "no") {
    g.firstEd.value = "Unconfirmed";
    needs.push({ reason: "Stated first but book club signs: check it is the trade edition", ids: ["pit-bce-with-number-line-1"].filter((i) => ids[i]).concat(g.bookClub.ids) });
  }
  // The number line wins over "First Edition" (Random House firsts start at 2).
  const low = lowestPrinting(d.numberLine), rh = /random\s*house/i.test(d.publisher || typed.publisher || "");
  if (low && g.firstEd.value === "Yes" && low > 1 && !(rh && low === 2 && /first/i.test(d.editionStatement || ""))) {
    g.firstEd.value = "Unconfirmed";
    needs.push({ reason: `Number line starts at ${low} but the AI read a first printing`, ids: ["number-line", "pit-first-edition-on-reprint"].filter((i) => ids[i]) });
  }
  if (low && low > 1 && !g.printing.value && !(rh && low === 2)) g.printing.value = "Printing " + low;
  // Rarity never above tier 1 from photos.
  let r = L.rarity.find((x: { id: string; label: string }) => x.id === g.rarity.value || x.label === g.rarity.value) || null;
  if (g.rarity.value && (!r || r.tier > 1)) { d.rarityNote = `${d.rarityNote || ""} AI suggested ${g.rarity.value}; needs copy counts.`.trim(); g.rarity.value = ""; r = null; }
  const yearEra = eraFor(d.year || typed.year);
  if (e && yearEra && e.id !== yearEra.id) warnings.push(`Dating clues point to ${e.name} but the printed date is ${yearEra.name} (rebound, reprint or facsimile?)`);
  // Cited clues with signal flag or "needs human" go to the owner.
  const hits: string[] = [];
  Object.values(g).forEach((x) => x.ids.forEach((i: string) => { const v = ids[i]; if (v && (v[4] === "flag" || v[5] === 1) && !hits.includes(i)) hits.push(i); }));
  if (hits.length) needs.push({ reason: "Clues that need a person", ids: hits });
  if (t && t.signal === "flag") needs.push({ reason: `${t.name} is always checked by the owner`, ids: [t.id] });
  if (s && s.signal === "flag") needs.push({ reason: `${s.name} is always checked by the owner`, ids: [s.id] });

  // Confidence rule: high fills, medium fills for review, low stays blank.
  const suggest: Record<string, string> = {}, review: string[] = [];
  const put = (key: string, value: string, conf: string) => { if (!value || conf === "low") return; suggest[key] = value; if (conf === "medium") review.push(key); };
  put("type", t && g.type.value ? t.name : "", g.type.confidence);
  put("subject", s && g.subject.value ? s.name : "", g.subject.confidence);
  put("era", e && g.era.value ? e.name : (yearEra ? yearEra.name : ""), e && g.era.value ? g.era.confidence : "high");
  put("firstEd", g.firstEd.value, g.firstEd.confidence === "low" && g.firstEd.value ? "medium" : g.firstEd.confidence);
  if (g.firstEd.value === "Unconfirmed") suggest.firstEd = "Unconfirmed";
  put("rarity", r ? r.label : "", g.rarity.confidence);
  for (const k of ["title", "author", "publisher", "place", "jacketPrice"]) if (d[k]) suggest[k] = clip(d[k], 300);
  if (/^\d{3,4}$/.test(String(d.year || "").trim())) suggest.year = String(d.year).trim();
  if (d.signatureNotes) suggest.sigNotes = clip(d.signatureNotes, 300);
  const isbn = String(d.isbn || "").replace(/[\s-]/g, ""); if (/^(\d{13}|\d{9}[\dX])$/.test(isbn)) suggest.isbn = isbn;
  if (d.editionStatement) suggest.edition = clip(d.editionStatement, 200);
  if (d.numberLine) suggest.numberLine = clip(d.numberLine, 80);
  if (d.binding && BINDINGS.includes(d.binding)) suggest.binding = d.binding;
  if (d.signature) suggest.signed = d.signature === "Not signed" ? "Not signed" : "Signed (unverified)"; // never genuine
  if (dropped.length) warnings.push(`${dropped.length} cited id(s) were not in the reference and were ignored`);
  needs.forEach((n: { ids: string[] }) => { n.ids = n.ids.filter((i, j) => n.ids.indexOf(i) === j); });

  const keep = (k: keyof typeof g, v: string) => ({ value: v || "", confidence: g[k].confidence, ids: g[k].ids, photos: g[k].photos, why: g[k].why });
  // deno-lint-ignore no-explicit-any
  const guess: any = {
    at: new Date().toISOString(), ref: ref.version, summary: clip(d.summary, 800), provider: "Claude " + MODEL,
    fields: { type: keep("type", suggest.type), subject: keep("subject", suggest.subject), era: keep("era", suggest.era), firstEd: keep("firstEd", suggest.firstEd),
      printing: g.printing, bookClub: g.bookClub, rarity: keep("rarity", suggest.rarity) },
    typeAlternatives: clean(d.typeAlternatives).slice(0, 3), subjectSecondary: clean(d.subjectSecondary).slice(0, 2),
    detailEraId: ids[d.detailEraId] ? d.detailEraId : "", rarityNote: clip(d.rarityNote, 300), trapsChecked: clean(d.trapsChecked).slice(0, 20),
    needsHuman: needs, suggestedSignal: clip(d.suggestedSignal, 10), dropped: dropped.slice(0, 10),
  };
  for (const k of ["title", "author", "publisher", "place", "year", "edition", "numberLine", "binding", "jacketPrice", "signed", "isbn"]) if (suggest[k]) guess.fields[k] = { value: suggest[k] };
  return { suggest, review, guess, warnings };
}

// deno-lint-ignore no-explicit-any
function finishComps(data: any, label: string) {
  const rank: Record<string, number> = { exact: 0, close: 1, loose: 2 };
  // deno-lint-ignore no-explicit-any
  const comps = (Array.isArray(data?.comps) ? data.comps : []).filter((c: any) => c && /^https?:\/\//.test(String(c.url || "")) && Number(c.priceUsd) > 0 && Number(c.priceUsd) < 1e7)
    // deno-lint-ignore no-explicit-any
    .map((c: any) => ({ source: SOURCES.includes(c.source) ? c.source : "Other", site: clip(c.site, 60), type: c.type === "Sold" ? "Sold" : "Asking",
      price: Math.round(Number(c.priceUsd) * 100) / 100, originalPrice: clip(c.originalPrice, 40), date: clip(c.date, 40), url: clip(c.url, 600),
      description: clip(c.description, 300), match: rank[c.match] !== undefined ? c.match : "loose", notes: clip(c.notes, 300) })).slice(0, 12);
  const sold = (c: { type: string }) => c.type === "Sold" ? 0 : 1;
  comps.sort((a: { match: string; type: string }, b: { match: string; type: string }) => (rank[a.match] - rank[b.match]) || (sold(a) - sold(b)));
  // Loose matches are listed but never used for the price.
  const best = comps.filter((c: { match: string }) => c.match !== "loose").sort((a: { match: string; type: string }, b: { match: string; type: string }) => (sold(a) - sold(b)) || (rank[a.match] - rank[b.match])).slice(0, 3);
  const note = `${label}, ${new Date().toISOString().slice(0, 10)}: ${clip(data?.summary, 600)}${data?.pointsFound ? " Points: " + clip(data.pointsFound, 400) : ""} Sources: ` +
    comps.map((c: { type: string; price: number; site: string; source: string; date: string; url: string }) => `${c.type} $${c.price} ${c.site || c.source}${c.date ? " (" + c.date + ")" : ""} ${c.url}`).join(" | ");
  return { comps, best, summary: clip(data?.summary, 600), pointsFound: clip(data?.pointsFound, 400), note: note.slice(0, 3000) };
}
const parseTagged = (text: string) => {
  const m = String(text).match(/<json>([\s\S]*?)<\/json>/), s = m ? m[1] : text, a = s.indexOf("{"), z = s.lastIndexOf("}");
  if (a < 0 || z < a) return null; try { return JSON.parse(s.slice(a, z + 1)); } catch { return null; }
};
const COMP_SHAPE = '{"comps":[{"source":"eBay|AbeBooks|viaLibri|Biblio|Auction|Other","site":"","type":"Sold|Asking","priceUsd":0,"originalPrice":"","date":"","url":"","description":"","match":"exact|close|loose","notes":""}],"summary":"","pointsFound":""}';
// deno-lint-ignore no-explicit-any
const describe = (d: any) => [
  `Title: ${clip(d.title, 300)}`, `Author: ${clip(d.author, 200)}`, `Publisher: ${clip(d.publisher, 200)}`, `Place: ${clip(d.place, 100)}`, `Year: ${clip(d.year, 10)}`,
  `Edition statement: ${clip(d.edition, 200)}`, `Number line: ${clip(d.numberLine, 80)}`, `First edition: ${clip(d.firstEd, 20) || "unknown"}`, `Binding: ${clip(d.binding, 60)}`,
  `Dust jacket: ${clip(d.jacket, 60)}`, `Jacket price: ${clip(d.jacketPrice, 40)}`, `Signed: ${clip(d.signed, 40) || "unknown"}${d.sigNotes ? " (" + clip(d.sigNotes, 200) + ")" : ""}`,
  `Condition: ${clip(d.condition, 40)}${d.jacketCondition ? ", jacket " + clip(d.jacketCondition, 40) : ""}${d.condNotes ? ". " + clip(d.condNotes, 300) : ""}`].join("\n");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const db = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: u } = await db.auth.getUser();
  if (!u?.user?.email) return json({ error: "signin" }, 401);
  const { data: member } = await db.rpc("is_desk_member");
  if (!member) return json({ error: "not-member" }, 403);
  // deno-lint-ignore no-explicit-any
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad-json" }, 400); }
  const mode = String(body.mode ?? "");
  if (!["identify", "comps", "read", "explain"].includes(mode)) return json({ error: "bad-mode" }, 400);

  // The owner's switch on the screen (shared area 'intake'): no AI unless it is on for a store.
  const { data: doc } = await admin.from("app_docs").select("data").eq("key", "intake").maybeSingle();
  // deno-lint-ignore no-explicit-any
  const on = !!doc?.data && Object.values(doc.data as Record<string, any>).some((m) => m && m.set && m.set.ai === true);
  if (!on) return json({ error: "ai-off", hint: "The owner turns AI on in Old and rare books > Settings." }, 403);
  // The store-wide AI help switch (Dec 18 2026, supabase/facts.sql ai_help_mode) wins over this screen's own switch.
  {
    const { data: aiMode, error: aiErr } = await admin.rpc("ai_help_mode", { p_site: "main" });
    if (!aiErr && aiMode != null && aiMode !== "built")
      return json({ error: "ai-off", hint: "This store runs without the app's AI (Settings > Your store, once > AI help)." }, 403);
  }

  // The store's knowledge database (owner loads it on the screen). Kept in memory for 10 minutes.
  if (!REF || Date.now() - REF_AT > 600000) {
    const { data: f, error } = await admin.storage.from(BUCKET).download("reference/book-reference.json");
    if (error || !f) return json({ error: "no-reference", hint: "Owner: load the knowledge file in Old and rare books > Settings." }, 409);
    try { REF = JSON.parse(await f.text()); REF_AT = Date.now(); } catch { return json({ error: "bad-reference", hint: "Load the knowledge file again: it looks cut short." }, 409); }
  }
  const ref = REF;
  if (mode === "explain") {
    const out = (Array.isArray(body.ids) ? body.ids : []).slice(0, 60).map(String).filter((i: string) => ref.ids[i]).map((i: string) => {
      const x = ref.ids[i]; return { id: i, kind: x[0], where: x[1], text: x[2], conf: x[3], signal: x[4], human: x[5] === 1, sources: (x[6] || []).map((n: number) => ref.src[n]) };
    });
    return json({ entries: out });
  }

  if (!apiKey) return json({ error: "not-configured", hint: "Add the ANTHROPIC_API_KEY secret in Supabase." }, 503);
  const { data: take, error: takeErr } = await db.rpc("ai_take", { p_kind: "book-ai" });
  if (takeErr) return json({ error: "not-set-up", hint: "Run supabase/secure.sql in Supabase once." }, 503);
  if (!take?.ok) return json({ error: "limit", limit: take?.limit ?? 0, hint: "That's today's AI limit for this login. It resets tomorrow." }, 429);
  const client = metered(new Anthropic({ apiKey }), admin, "book-ai");
  const typed = body.book ?? body.typed ?? {};

  try {
    if (mode === "identify") {
      // deno-lint-ignore no-explicit-any
      const want = (Array.isArray(body.photos) ? body.photos : []).filter((p: any) => /^photos\/[A-Za-z0-9_-]{1,40}\/[A-Za-z0-9._-]{1,80}$/.test(String(p?.path ?? "")))
        .sort((a: { slot: string }, b: { slot: string }) => ((ID_SLOTS.indexOf(a.slot) + 99) % 99) - ((ID_SLOTS.indexOf(b.slot) + 99) % 99)).slice(0, 8);
      if (!want.length) return json({ error: "no-photos", hint: "Take the title page and copyright page photos first." }, 400);
      const photos: { slot: string; mime: string; b64: string }[] = [];
      for (const p of want) {
        const { data: f } = await admin.storage.from(BUCKET).download(String(p.path)); if (!f) continue;
        const buf = new Uint8Array(await f.arrayBuffer()); if (buf.length > 4500000) continue;
        let bin = ""; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768));
        photos.push({ slot: ID_SLOTS.includes(p.slot) ? p.slot : "Other", mime: f.type && /^image\/(jpeg|png|webp)$/.test(f.type) ? f.type : "image/jpeg", b64: btoa(bin) });
      }
      if (!photos.length) return json({ error: "no-photos", hint: "The photos could not be read. Take them again." }, 400);
      // Reference first (never changes, cached), then the clue digests for the photographed slots in a fixed order, then the book.
      const P = ref.prompt, want2 = new Set<string>();
      photos.forEach((p) => (ref.slotFiles[p.slot] || ref.slotFiles.Other).forEach((f: string) => want2.add(f)));
      const order = ["cover", "spine", "title-page", "copyright-page", "jacket-flap", "signature", "rear-board", "edges", "endpapers", "other"].filter((f) => want2.has(f) && P.slots[f]);
      // deno-lint-ignore no-explicit-any
      const content: any[] = [
        { type: "text", text: `KNOWLEDGE REFERENCE (${ref.version})\n\n${P.core}` },
        { type: "text", text: P.taxonomy },
        { type: "text", text: P.publishers, cache_control: { type: "ephemeral" } },
        ...order.map((f, i) => ({ type: "text", text: `# PHOTO CLUES: ${f.toUpperCase()} (id | what the camera sees | era | edition | book club | meaning | value | not if | confidence | signal)\n${P.slots[f]}`,
          ...(i === order.length - 1 ? { cache_control: { type: "ephemeral" } } : {}) })),
        { type: "text", text: "END OF KNOWLEDGE REFERENCE. The book's photos follow." },
      ];
      photos.forEach((p, i) => { content.push({ type: "text", text: `Photo ${i + 1}: ${p.slot}` }, { type: "image", source: { type: "base64", media_type: p.mime, data: p.b64 } }); });
      const hints = ["title", "author", "publisher", "year", "edition", "numberLine", "binding", "jacket", "signed"].filter((k) => typed[k]).map((k) => `${k}: ${clip(typed[k], 200)}`);
      content.push({ type: "text", text: "Identify and classify this book from the photos, using only the knowledge reference above. Photos labelled \"Other\" may show the rear board, edges, endpapers or anything laid in." +
        (hints.length ? "\n\nStaff typed these (may be wrong; the photos win):\n" + hints.join("\n") : "") });
      // deno-lint-ignore no-explicit-any
      const params: any = {
        model: MODEL, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: idSchema() } },
        system: [{ type: "text", text: ID_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content }],
      };
      await gate(admin);
      const res = await client.beta.messages.stream(params).finalMessage();
      if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
      const block = res.content.find((b) => b.type === "text");
      if (!block) return json({ error: "no-output" }, 502);
      // deno-lint-ignore no-explicit-any
      const d = JSON.parse((block as any).text);
      const out = guards(d, ref, typed);
      return json({ ...out, note: `AI identify (${new Date().toISOString().slice(0, 10)}, reference ${ref.version}): ${clip(d.summary, 600)}${out.warnings.length ? " Check: " + out.warnings.join("; ") : ""}`,
        searchQuery: clip(d.searchQuery, 200) });
    }

    if (mode === "comps") {
      if (!clip(typed.title, 10)) return json({ error: "no-title", hint: "Type or identify the title first." }, 400);
      const prompt = "Find comparable copies of this book so a bookseller can price it fairly.\n\n" + describe(typed) + "\n\n" +
        "Search in this order and stop when you have enough good matches:\n1. Sold prices: eBay sold or completed listings, and auction results (LiveAuctioneers, Heritage, PBA Galleries, Swann, Bonhams, Christie's, Sotheby's).\n" +
        "2. Asking prices from dealers: AbeBooks, viaLibri, Biblio.\nOnly count copies of the same edition and printing. Note any difference in jacket, signature or condition. " +
        "Never invent a price: every comp must come from a page you actually saw, with its URL. Convert prices to US dollars and say the original currency. Up to 8 comps.\n\n" +
        "When done, reply with one JSON object inside <json></json> tags, shaped like:\n" + COMP_SHAPE;
      // deno-lint-ignore no-explicit-any
      const messages: any[] = [{ role: "user", content: prompt }];
      // deno-lint-ignore no-explicit-any
      let res: any;
      for (let turn = 0; turn < 4; turn++) {
        await gate(admin);
        res = await client.beta.messages.stream({
          model: MODEL, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: { effort: "low" },
          tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 5 }], messages,
        // deno-lint-ignore no-explicit-any
        } as any).finalMessage();
        if (res.stop_reason !== "pause_turn") break;
        messages.push({ role: "assistant", content: res.content }); // let the search finish
      }
      if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
      // deno-lint-ignore no-explicit-any
      const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n");
      const data = parseTagged(text);
      if (!data || !data.comps) return json({ error: "no-comps", hint: "No usable comps came back. Try again, or use the search buttons." }, 502);
      return json(finishComps(data, "AI comps (web search)"));
    }

    // mode "read": a page the person opened
    const pageUrl = /^https?:\/\//.test(String(body.url ?? "")) ? clip(body.url, 600) : "";
    const text = String(body.text ?? "").slice(0, 60000);
    const img = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.image ?? ""));
    if (!text.trim() && !img) return json({ error: "no-input", hint: "Paste the page text or add a screenshot first." }, 400);
    if (img && img[2].length > 6_000_000) return json({ error: "too-long", hint: "Take the screenshot again, a little smaller." }, 413);
    // deno-lint-ignore no-explicit-any
    const content: any[] = [];
    if (img) content.push({ type: "image", source: { type: "base64", media_type: `image/${img[1]}`, data: img[2] } });
    content.push({ type: "text", text:
      `A bookseller opened a search results or listing page and shared it here${pageUrl ? " (page: " + pageUrl + ")" : ""}. Pull out every copy of this book that has a price:\n` +
      `Title: ${clip(typed.title, 300)}\nAuthor: ${clip(typed.author, 200)}\nYear: ${clip(typed.year, 10)}\nPublisher: ${clip(typed.publisher, 200)}\nFirst edition: ${clip(typed.firstEd, 20) || "unknown"}\n\n` +
      "Mark each as Sold (sold, completed, realized or hammer price) or Asking (for sale). Rate how closely it matches this edition and printing. Convert to US dollars. Only use what is on the page. " +
      `If a listing has its own link, use it; otherwise use the page link ${pageUrl || "(none given)"}.\n\n` +
      (text ? `Page text:\n"""\n${text}\n"""\n\n` : "") + "Reply with one JSON object inside <json></json> tags: " + COMP_SHAPE });
    await gate(admin);
    const res = await client.beta.messages.stream({ model: MODEL, max_tokens: 8000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      // deno-lint-ignore no-explicit-any
      output_config: { effort: "low" }, messages: [{ role: "user", content }] } as any).finalMessage();
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    // deno-lint-ignore no-explicit-any
    const data = parseTagged(res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n"));
    if (!data || !data.comps) return json({ error: "no-comps", hint: "No prices could be read from that page." }, 502);
    // deno-lint-ignore no-explicit-any
    data.comps.forEach((c: any) => { if (!c.url && pageUrl) c.url = pageUrl; });
    return json(finishComps(data, "Comps read from a page" + (pageUrl ? " (" + pageUrl + ")" : "")));
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
    if (e instanceof AiCapError) return json({ error: "ai-cap" }, 402);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
    return json({ error: "server" }, 500);
  }
});
