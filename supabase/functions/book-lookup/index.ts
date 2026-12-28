// Supabase Edge Function "book-lookup": the fast, specialized book search behind "Order a book for a customer".
// Christian, Dec 11 2026: "can the app do it faster and specialized?" and "This needs to be something we can offer easy
// and cheap". No chat AI here: three book lists at once, merged by ISBN, cached.
//   body: { q: "Richard Kadrey Sandman slim", qn: "Richard Kadrey Sandman slim 18", isbn: "", newest: true }
//   back: { found: [{isbn, title, sub, author, pub, date, fmt, list, cover, src}], cached: bool, ms }
// Sources, all at the same time, 3.5 seconds at most each:
//   Google Books   free; GOOGLE_BOOKS_KEY (a free Google Cloud key, 1,000 searches a day) keeps it from being refused.
//                  Knows new releases (Open Library didn't know a Nov 2026 book on Dec 11).
//   Open Library   free, no key; older and out-of-print books.
//   ISBNdb         optional, paid (ISBNDB_KEY): the publisher's list price for nearly every book, so the 50% price is
//                  ready without anyone typing it.
// Answers are kept 3 days in book_lookup_cache (supabase/booklookup.sql), so repeat asks cost nothing and come back in
// well under a second. Any signed-in desk member can use it: it reads public book facts only.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const isbn13 = (raw: unknown) => {
  const s = String(raw ?? "").replace(/[^0-9Xx]/g, "");
  if (/^97[89]\d{10}$/.test(s)) return s;
  if (/^\d{9}[\dXx]$/.test(s)) {
    const b = "978" + s.slice(0, 9);
    let t = 0;
    for (let i = 0; i < 12; i++) t += Number(b[i]) * (i % 2 ? 3 : 1);
    return b + ((10 - (t % 10)) % 10);
  }
  return "";
};
type Book = {
  isbn: string; title: string; sub: string; author: string; pub: string; date: string; fmt: string; list: number;
  cover: string; src: string;
};
// deno-lint-ignore no-explicit-any
const getJson = async (u: string, headers: Record<string, string> = {}): Promise<any> => {
  try {
    const r = await fetch(u, { headers, signal: AbortSignal.timeout(3500) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
};
// deno-lint-ignore no-explicit-any
const google = (j: any): Book[] =>
  // deno-lint-ignore no-explicit-any
  ((j && j.items) || []).map((it: any) => {
    const v = it.volumeInfo ?? {}, s = it.saleInfo ?? {};
    const ids = v.industryIdentifiers ?? [];
    // deno-lint-ignore no-explicit-any
    const id = (t: string) => (ids.find((x: any) => x.type === t) ?? {}).identifier;
    const lp = s.listPrice && s.listPrice.currencyCode === "USD" && !s.isEbook ? Number(s.listPrice.amount) : 0;
    return {
      isbn: isbn13(id("ISBN_13") ?? id("ISBN_10")), title: v.title ?? "", sub: v.subtitle ?? "",
      author: (v.authors ?? []).join(", "), pub: v.publisher ?? "", date: v.publishedDate ?? "", fmt: "", list: lp,
      cover: String(v.imageLinks?.thumbnail ?? "").replace(/^http:/, "https:"), src: "Google Books",
    };
  }).filter((b: Book) => b.isbn && b.title);
// deno-lint-ignore no-explicit-any
const openLibrary = (j: any): Book[] =>
  // deno-lint-ignore no-explicit-any
  ((j && j.docs) || []).map((d: any) => ({
    // deno-lint-ignore no-explicit-any
    isbn: isbn13((d.isbn ?? []).find((i: any) => /^97[89]/.test(i)) ?? (d.isbn ?? [])[0]), title: d.title ?? "", sub: "",
    author: (d.author_name ?? []).join(", "), pub: (d.publisher ?? [])[0] ?? "",
    date: d.first_publish_year ? String(d.first_publish_year) : "", fmt: "", list: 0,
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "", src: "Open Library",
  })).filter((b: Book) => b.title);
// deno-lint-ignore no-explicit-any
const isbndb = (j: any): Book[] =>
  // deno-lint-ignore no-explicit-any
  ((j && (j.books ?? (j.book ? [j.book] : []))) || []).map((b: any) => ({
    isbn: isbn13(b.isbn13 ?? b.isbn), title: b.title ?? "", sub: "", author: (b.authors ?? []).join(", "),
    pub: b.publisher ?? "", date: b.date_published ?? "", fmt: b.binding ?? "", list: Number(b.msrp) > 0 ? Number(b.msrp) : 0,
    cover: b.image ?? "", src: "ISBNdb",
  })).filter((b: Book) => b.isbn && b.title);

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const t0 = Date.now();
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await db.auth.getUser();
  if (!u?.user?.email) return json({ error: "signin" }, 401);
  const { data: member } = await db.rpc("is_desk_member");
  if (!member) return json({ error: "not-member" }, 403);

  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try {
    body = await req.json();
  } catch { /* empty */ }
  const isbn = isbn13(body.isbn);
  const q = String(body.q ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  const qn = String(body.qn ?? "").replace(/\s+/g, " ").trim().slice(0, 170);
  const newest = !!body.newest;
  if (!isbn && q.length < 2) return json({ error: "empty" }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const key = (isbn ? "isbn:" + isbn : (newest ? "new:" : "q:") + q.toLowerCase() + (qn ? "|" + qn.toLowerCase() : "")).slice(0, 400);
  try {
    const { data: hit } = await admin.from("book_lookup_cache").select("data, at").eq("key", key).maybeSingle();
    if (hit && Date.now() - new Date(hit.at).getTime() < 3 * 864e5)
      return json({ found: hit.data, cached: true, ms: Date.now() - t0 });
  } catch { /* no cache table yet: carry on */ }

  const gk = Deno.env.get("GOOGLE_BOOKS_KEY") ?? "";
  const ik = Deno.env.get("ISBNDB_KEY") ?? "";
  const g = (qq: string, extra = "") =>
    getJson(
      "https://www.googleapis.com/books/v1/volumes?country=US&printType=books&maxResults=20" + extra + "&q=" +
        encodeURIComponent(qq) + (gk ? "&key=" + encodeURIComponent(gk) : ""),
    );
  const jobs: Promise<Book[]>[] = [
    g(isbn ? "isbn:" + isbn : q, newest ? "&orderBy=newest" : "").then(google),
    getJson(
      "https://openlibrary.org/search.json?limit=15&fields=title,author_name,first_publish_year,isbn,publisher,cover_i" +
        (newest ? "&sort=new" : "") + "&q=" + encodeURIComponent(isbn || q),
    ).then(openLibrary),
  ];
  if (qn) jobs.push(g(qn).then(google));
  if (ik)
    jobs.push(
      getJson(
        isbn ? `https://api2.isbndb.com/book/${isbn}` : `https://api2.isbndb.com/books/${encodeURIComponent(qn || q)}?pageSize=20`,
        { Authorization: ik },
      ).then(isbndb),
    );
  const found = (await Promise.all(jobs)).flat().slice(0, 80);
  if (found.length)
    try {
      await admin.from("book_lookup_cache").upsert({ key, data: found, at: new Date().toISOString() });
    } catch { /* cache is a nice-to-have */ }
  return json({ found, cached: false, down: !found.length, ms: Date.now() - t0 });
});
