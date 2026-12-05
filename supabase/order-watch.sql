-- order-watch.sql
-- Order and bill emails read automatically, and received stock added to Shopify only after someone confirms the box.
-- Run after catalog.sql, shopify.sql and arrivals.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query >
-- paste > Run. Running it again is safe.
--
-- How it works
--   1. Every 30 minutes the "mailbox" Edge Function (already on its timer, see catalog.sql section 14) also looks for
--      order, shipping, receipt and bill emails from Faire, Penguin Random House, Amazon, eBay, AbeBooks and the banks,
--      in every mailbox that is connected: Zoho Mail (ZOHO_* secrets) and Gmail (GMAIL_* secrets). It only reads.
--      Each new email is kept once in public.order_mail (raw text, 45 days back).
--   2. When a manager or the owner opens the app, app/mailwatch.js reads each new email with the same readers the
--      "Are my orders all in?" and "Bills and accounts" screens use, adds what it found, and marks the email read here.
--      So there is one reader per vendor, and the paste boxes and the automatic path can't disagree.
--   3. Shopify counts change only from "Add to Shopify now" on a box someone checked in. Each add is logged in
--      public.stock_adds under one key per box and title, so pressing it twice never adds twice.
-- Nothing here sends, moves or deletes mail, and no mailbox password is stored (Zoho and Google give a read-only token).

create table if not exists public.order_mail (
  id          uuid primary key default gen_random_uuid(),
  source_id   text not null unique check (length(source_id) <= 200),  -- 'zoho:<message id>' or 'gmail:<message id>'
  mailbox     text not null check (mailbox in ('zoho','gmail')),
  sender      text check (length(sender) <= 200),
  subject     text check (length(subject) <= 300),
  received_at timestamptz not null,
  body        text check (length(body) <= 300000),
  read_at     timestamptz,
  read_by     text,
  result      text check (length(result) <= 500),
  created_at  timestamptz not null default now()
);
create index if not exists order_mail_new on public.order_mail (received_at) where read_at is null;
alter table public.order_mail enable row level security;
revoke all on public.order_mail from anon, authenticated;
grant select on public.order_mail to authenticated;
drop policy if exists "managers read order mail" on public.order_mail;
create policy "managers read order mail" on public.order_mail for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- The app marks emails read (with what it found) after it has added them.
create or replace function public.order_mail_read(p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  with x as (select (e->>'id')::uuid id, left(coalesce(e->>'result',''), 500) result from jsonb_array_elements(coalesce(p, '[]'::jsonb)) e limit 500)
  update public.order_mail m set read_at = now(), read_by = lower(auth.jwt() ->> 'email'), result = x.result
    from x where m.id = x.id and m.read_at is null;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.order_mail_read(jsonb) from public, anon;
grant execute on function public.order_mail_read(jsonb) to authenticated;

-- Bodies are only needed until they are read; keep the list (sender, subject, what was found) and drop old bodies.
create or replace function public.order_mail_trim() returns void
language sql security definer set search_path = public as $$
  update public.order_mail set body = null where read_at is not null and read_at < now() - interval '30 days' and body is not null;
  delete from public.order_mail where received_at < now() - interval '400 days';
$$;
revoke all on function public.order_mail_trim() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'order-mail-trim';
    perform cron.schedule('order-mail-trim', '17 4 * * *', 'select public.order_mail_trim()');
  end if;
end $$;

-- Stock added to Shopify from a checked-in box: one row per box and title, so it can't be added twice.
create table if not exists public.stock_adds (
  key         text primary key check (length(key) <= 200),         -- '<box id>:<ISBN or SKU>'
  item_key    text not null check (length(item_key) <= 80),
  qty         int not null check (qty between 1 and 9999),
  ref         text check (length(ref) <= 120),                      -- vendor and order number, for the Shopify history
  variant_id  bigint,
  before_qty  int,
  ok          boolean not null default false,
  note        text check (length(note) <= 300),
  by_email    text default lower(auth.jwt() ->> 'email'),
  at          timestamptz not null default now()
);
alter table public.stock_adds enable row level security;
revoke all on public.stock_adds from anon, authenticated;
grant select on public.stock_adds to authenticated;
drop policy if exists "managers read stock adds" on public.stock_adds;
create policy "managers read stock adds" on public.stock_adds for select to authenticated using (public.role_rank(public.my_role()) >= 3);
