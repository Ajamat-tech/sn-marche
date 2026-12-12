#!/usr/bin/env python3
"""Valide supabase/schema.sql sur un cluster PostgreSQL local jetable."""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SCHEMA = ROOT / "supabase" / "schema.sql"
PORT = "55432"


def run(command, env=None, check=True, capture=True):
    result = subprocess.run(
        command,
        env=env,
        check=False,
        text=True,
        capture_output=capture,
    )
    if check and result.returncode != 0:
        print(result.stdout or "", end="")
        print(result.stderr or "", end="", file=sys.stderr)
        raise SystemExit(result.returncode)
    return result


def psql(sql, env, check=True):
    return run(
        ["psql", "-v", "ON_ERROR_STOP=1", "-X", "-q", "-tA", "-c", sql],
        env=env,
        check=check,
    )


def scalar(sql, env):
    result = psql(sql, env)
    return result.stdout.strip()


def main() -> int:
    if not SCHEMA.exists():
        print(f"{SCHEMA} introuvable", file=sys.stderr)
        return 1

    temp = Path(tempfile.mkdtemp(prefix="mcv13-schema-"))
    data = temp / "data"
    log = temp / "postgres.log"
    env = os.environ.copy()
    env.update(
        {
            "PGHOST": "127.0.0.1",
            "PGPORT": PORT,
            "PGUSER": "postgres",
            "PGDATABASE": "mcv13",
        }
    )

    started = False
    try:
        run(["initdb", "-D", str(data), "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C"])
        run(["pg_ctl", "-D", str(data), "-l", str(log), "-o", f"-p {PORT} -h 127.0.0.1", "-w", "start"])
        started = True
        run(["createdb", "-h", "127.0.0.1", "-p", PORT, "-U", "postgres", "mcv13"])

        psql(
            """
            create role anon nologin noinherit;
            create role authenticated nologin noinherit;
            create role service_role nologin noinherit bypassrls;
            create schema auth;
            create table auth.users (id uuid primary key);
            """,
            env,
        )

        run(["psql", "-v", "ON_ERROR_STOP=1", "-X", "-q", "-f", str(SCHEMA)], env=env)

        checks = {
            "tables": ("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'", "35"),
            "vues": ("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v'", "5"),
            "fonctions": ("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'", "15"),
            "sequences": ("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='S'", "4"),
            "rls": ("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity", "35"),
            "policies": ("select count(*) from pg_policy p join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public'", "0"),
            "pk": ("select count(*) from pg_constraint where connamespace='public'::regnamespace and contype='p'", "35"),
            "unique": ("select count(*) from pg_constraint where connamespace='public'::regnamespace and contype='u'", "15"),
            "check": ("select count(*) from pg_constraint where connamespace='public'::regnamespace and contype='c'", "115"),
            "fk": ("select count(*) from pg_constraint where connamespace='public'::regnamespace and contype='f'", "64"),
            "index": ("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='i'", "100"),
            "triggers": ("select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal", "10"),
            "grants_anon": ("select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')", "0"),
            "exec_anon": ("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('anon', p.oid, 'EXECUTE')", "0"),
            "exec_auth": ("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('authenticated', p.oid, 'EXECUTE')", "0"),
            "security_definer": ("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef", "0"),
            "service_select": ("select has_table_privilege('service_role','public.paiements','SELECT')", "t"),
            "service_exec": ("select has_function_privilege('service_role','public.creer_commande_marketplace(jsonb)','EXECUTE')", "t"),
        }

        failures = []
        for name, (sql, expected) in checks.items():
            value = scalar(sql, env)
            if value != expected:
                failures.append(f"{name}: attendu {expected}, obtenu {value}")

        psql("select public.verifier_totaux_sous_commande(gen_random_uuid());", env)

        if failures:
            print("Échec de validation :", file=sys.stderr)
            for failure in failures:
                print(f"- {failure}", file=sys.stderr)
            return 1

        print("Schéma valide : 35 tables, 5 vues, 15 fonctions, 64 FK, 0 accès anon/authenticated.")
        return 0
    finally:
        if started:
            run(["pg_ctl", "-D", str(data), "-m", "fast", "-w", "stop"], check=False)
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
