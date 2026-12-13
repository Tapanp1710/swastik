-- Table privileges. Newer Supabase projects don't grant the API roles access to new tables, so the server's
-- service role got "permission denied" even though RLS doesn't apply to it. Grant exactly what's needed.
grant usage on schema public to anon, authenticated, service_role;

-- server (service role): full access to the shop's tables
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

-- browsers: read the catalogue only (RLS limits it to active products); orders, messages, settings stay server-only
grant select on public.products to anon, authenticated;
