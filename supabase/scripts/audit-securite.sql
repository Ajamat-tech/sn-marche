select jsonb_build_object(
  'tables_publiques', (
    select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  ),
  'tables_sans_rls', (
    select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  'policies_publiques', (
    select count(*) from pg_policies where schemaname = 'public'
  ),
  'grants_anon', (
    select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'
  ),
  'grants_authenticated', (
    select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
  ),
  'grants_public', (
    select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'PUBLIC'
  ),
  'fonctions_executables_anon', (
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')
  ),
  'fonctions_executables_authenticated', (
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'EXECUTE')
  ),
  'fonctions_security_definer', (
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  )
) as audit;
