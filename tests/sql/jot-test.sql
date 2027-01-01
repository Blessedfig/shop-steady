-- Quick-note link: a note sent again (its answer got lost) is added once. Run by tests/sql-apply.sh.
do $$
declare k text := repeat('ab', 18); k2 text := repeat('cd', 18); n int; was int; o jsonb;
begin
  insert into public.jot_links (site, label, key_hash) values ('jottest', 'Phone', encode(digest(k, 'sha256'), 'hex')), ('jottest', 'Phone 2', encode(digest(k2, 'sha256'), 'hex'));
  select data into o from public.app_docs where key = 'wants';
  set local role anon;
  if public.jot_add(k, 'Dune', 'Ann', '555', 'note-0001') <> 'ok' then raise exception 'FAIL jot: first send'; end if;
  if public.jot_add(k, 'Dune', 'Ann', '555', 'note-0001') <> 'ok' then raise exception 'FAIL jot: the second send is answered ok'; end if;
  if public.jot_add(k2, 'Dune', 'Ann', '555', 'note-0001') <> 'ok' then raise exception 'FAIL jot: again on a new link'; end if;
  if public.jot_add(p_key => k, p_text => 'Dune', p_name => '', p_contact => '') <> 'ok' then raise exception 'FAIL jot: a page without the number'; end if;
  if public.jot_add(k, 'Emma', null, null, 'note-0002') <> 'ok' then raise exception 'FAIL jot: another note'; end if;
  if public.jot_add(repeat('ef', 18), 'x', null, null, 'note-0001') <> 'no' then raise exception 'FAIL jot: an unknown link learns nothing'; end if;
  reset role;
  select count(*) into n from public.app_docs d, jsonb_array_elements(d.data -> 'list') x where d.key = 'wants' and x ->> 'site' = 'jottest';
  if n <> 3 then raise exception 'FAIL jot: % notes, not 3', n; end if;
  select uses into was from public.jot_links where key_hash = encode(digest(k, 'sha256'), 'hex');
  if was <> 3 then raise exception 'FAIL jot: a repeat counts toward the hour (%)', was; end if;
  -- over the hour's limit: the note is not marked as in, so it goes through later
  update public.jot_links set hour_uses = 60 where site = 'jottest';
  if public.jot_add(k, 'Later', null, null, 'note-0003') <> 'slow' then raise exception 'FAIL jot: limit'; end if;
  if public.jot_add(k, 'Dune', null, null, 'note-0001') <> 'ok' then raise exception 'FAIL jot: a repeat at the limit is still ok'; end if;
  update public.jot_links set hour_uses = 0 where site = 'jottest';
  if public.jot_add(k, 'Later', null, null, 'note-0003') <> 'ok' then raise exception 'FAIL jot: after the limit'; end if;
  select count(*) into n from public.app_docs d, jsonb_array_elements(d.data -> 'list') x where d.key = 'wants' and x ->> 'text' = 'Later';
  if n <> 1 then raise exception 'FAIL jot: the late note is in once (%)', n; end if;
  if has_table_privilege('anon', 'public.jot_seen', 'select') or has_table_privilege('authenticated', 'public.jot_seen', 'select') then raise exception 'FAIL jot: jot_seen is readable'; end if;
  raise exception using errcode = 'ZZ001', message = 'undo';
exception when sqlstate 'ZZ001' then raise notice 'PASS quick-note link: a note sent twice is added once';
end $$;
