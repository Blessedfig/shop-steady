-- Rental money (app/staymoney.js), Dec 6 2026. Run once: Supabase > SQL Editor > New query > paste > Run. Safe to run again.
-- (Also part of go-live-everything.sql.)
--
-- Airbnb and Vrbo income per unit (guest names, payouts, what each unit earned) is kept in the shared area 'stays'.
-- Only a store manager or the owner can read or save it, like expenses and the cash forecast, so staff phones never get
-- it. The app shares rental money only after this has run; until then it stays on the device where it was brought in.
-- Every other file that lists the private areas (secure.sql, customers.sql...) lists 'stays' too, so running an older
-- file again never makes it readable by staff.
create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;
