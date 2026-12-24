-- Hand-over and first days (app/takeover.js, app/ramp.js). Run after hr.sql and opportunities.sql:
-- Supabase > SQL Editor > New query > paste > Run. Running it again is safe. (Also part 15 of go-live.sql.)
--
-- Shared areas this adds (no table changes, they live in app_docs like the rest):
--   handbook  : "How this store runs": hours, the weekly rhythm, who to call, what only the old manager knew. Everyone reads it.
--   ramp      : each new person's first-days plan and what they have ticked off. Everyone reads it.
--   handmoney : the money picture (sales, rent, payroll, bills, cash, loans). STORE MANAGER AND OWNER ONLY.
-- The app keeps 'handmoney' on the device until this file has run (it asks private_doc('handmoney') first).
-- Every file that defines private_doc lists 'handmoney' too, so running an older file again keeps it private.

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

select public.private_doc('handmoney') as handmoney_private;
