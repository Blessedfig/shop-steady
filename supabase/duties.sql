-- Owner duties (app/duties.js, #/duties): the owner's standing checklist, its ticks and dates, and the owner's own
-- to-dos live in the shared area 'duties'. OWNER ONLY: store managers and staff can't read or save it.
-- The app keeps it on the owner's device until this has run (it asks owner_doc('duties') first).
-- Running it again is safe. payroll.sql defines the same list; keep both in step.
create or replace function public.owner_doc(k text) returns boolean language sql immutable as $$
  select k in ('payroll','duties','household','bizplan','building','loanready') $$;
grant execute on function public.owner_doc(text) to authenticated;

select public.owner_doc('duties') as duties_owner_only;
