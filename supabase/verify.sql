-- Quick checks after applying migrations (run in the SQL editor).
select count(*) as medicine_count from public.medicines;                                   -- expect 55
select tablename, rowsecurity from pg_tables where schemaname='public' order by 1;        -- rowsecurity = true everywhere
select policyname, tablename from pg_policies where schemaname='public' order by tablename;
