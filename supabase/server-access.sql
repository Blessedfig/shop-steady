-- Let the server functions (Shopify connect and sync, invites, Ask) read and write the app's tables.
-- Found Dec 2 2026: the server key had no rights on any public table, so "Connect Shopify" lost its sign-in
-- check and came back "expired". Only the server key gets these rights; nothing changes for the web app.
-- Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
