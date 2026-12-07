#!/usr/bin/env python3
"""Génère supabase/schema.sql depuis le projet Supabase live (lecture seule)."""

import json
import os
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path


API = "https://api.supabase.com/v1/projects/{ref}/database/query/read-only"


def ident(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def fetch(ref: str, token: str, sql: str):
    request = urllib.request.Request(
        API.format(ref=ref),
        data=json.dumps({"query": sql}).encode(),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.load(response)


def main() -> int:
    ref = os.environ.get("SUPABASE_PROJECT_REF", "sxnljgluhkldmztgyopk")
    token = os.environ.get("SUPABASE_ACCESS_TOKEN")
    if not token:
        print("SUPABASE_ACCESS_TOKEN manquant", file=sys.stderr)
        return 1

    output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("supabase/schema.sql")

    version = fetch(ref, token, "select version() as version")[0]["version"]

    columns = fetch(
        ref,
        token,
        """
        select c.relname as table_name,
               a.attname,
               format_type(a.atttypid, a.atttypmod) as data_type,
               a.attnotnull,
               a.attidentity,
               a.attgenerated,
               pg_get_expr(d.adbin, d.adrelid) as default_expr
        from pg_attribute a
        join pg_class c on c.oid = a.attrelid
        join pg_namespace n on n.oid = c.relnamespace
        left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
        where n.nspname = 'public'
          and c.relkind = 'r'
          and a.attnum > 0
          and not a.attisdropped
        order by c.relname, a.attnum
        """,
    )

    tables = fetch(
        ref,
        token,
        """
        select c.relname, c.relrowsecurity, c.relforcerowsecurity
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
        order by c.relname
        """,
    )

    sequences = fetch(
        ref,
        token,
        """
        select s.relname as sequence_name,
               format_type(q.seqtypid, null) as data_type,
               q.seqstart,
               q.seqincrement,
               q.seqmin,
               q.seqmax,
               q.seqcache,
               q.seqcycle,
               t.relname as table_name,
               a.attname as column_name,
               d.deptype
        from pg_class s
        join pg_namespace n on n.oid = s.relnamespace
        join pg_sequence q on q.seqrelid = s.oid
        left join pg_depend d on d.objid = s.oid
             and d.classid = 'pg_class'::regclass
             and d.refclassid = 'pg_class'::regclass
             and d.deptype in ('a', 'i')
        left join pg_class t on t.oid = d.refobjid
        left join pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
        where n.nspname = 'public' and s.relkind = 'S'
        order by s.relname
        """,
    )

    constraints = fetch(
        ref,
        token,
        """
        select c.relname as table_name,
               con.conname,
               con.contype,
               pg_get_constraintdef(con.oid, true) as definition
        from pg_constraint con
        join pg_class c on c.oid = con.conrelid
        where con.connamespace = 'public'::regnamespace
          and con.contype in ('p', 'u', 'c', 'f')
        order by c.relname,
                 case con.contype when 'p' then 1 when 'u' then 2 when 'c' then 3 else 4 end,
                 con.conname
        """,
    )

    indexes = fetch(
        ref,
        token,
        """
        select pg_get_indexdef(i.indexrelid) as definition
        from pg_index i
        join pg_class c on c.oid = i.indrelid
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and not exists (
              select 1 from pg_constraint con where con.conindid = i.indexrelid
          )
        order by c.relname, i.indexrelid::regclass::text
        """,
    )

    functions = fetch(
        ref,
        token,
        """
        select p.proname,
               pg_get_function_identity_arguments(p.oid) as arguments,
               pg_get_functiondef(p.oid) as definition
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
        order by p.proname, arguments
        """,
    )

    triggers = fetch(
        ref,
        token,
        """
        select pg_get_triggerdef(t.oid, true) as definition
        from pg_trigger t
        join pg_class c on c.oid = t.tgrelid
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and not t.tgisinternal
        order by c.relname, t.tgname
        """,
    )

    views = fetch(
        ref,
        token,
        """
        select c.relname, c.reloptions, pg_get_viewdef(c.oid, true) as definition
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'v'
        order by c.relname
        """,
    )

    policies = fetch(
        ref,
        token,
        """
        select count(*)::int as total
        from pg_policy p
        join pg_class c on c.oid = p.polrelid
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
        """,
    )[0]["total"]

    lines = []
    lines.append("-- Baseline complète Maison Casa (schéma public).")
    lines.append(f"-- Source : projet Supabase {ref}, {version}.")
    lines.append(f"-- Générée le {datetime.now(timezone.utc).isoformat(timespec='seconds')}.")
    lines.append("-- Les migrations restent l'historique ; ce fichier décrit l'état final.")
    lines.append("")
    lines.append("begin;")
    lines.append("")
    lines.append("create schema if not exists public;")
    lines.append("set search_path = public, pg_catalog;")
    lines.append("")

    lines.append("-- Séquences non portées par une colonne identity")
    for sequence in sequences:
        if sequence["deptype"] == "i":
            continue
        cycle = "cycle" if sequence["seqcycle"] else "no cycle"
        lines.append(f"create sequence public.{ident(sequence['sequence_name'])}")
        lines.append(f"    as {sequence['data_type']}")
        lines.append(f"    increment by {sequence['seqincrement']}")
        lines.append(f"    minvalue {sequence['seqmin']}")
        lines.append(f"    maxvalue {sequence['seqmax']}")
        lines.append(f"    start with {sequence['seqstart']}")
        lines.append(f"    cache {sequence['seqcache']}")
        lines.append(f"    {cycle};")
    lines.append("")

    lines.append("-- Tables")
    current_table = None
    current_columns = []
    for column in columns:
        if column["table_name"] != current_table:
            if current_table is not None:
                lines.extend(",\n".join(current_columns).splitlines())
                lines.append(");")
                lines.append("")
                current_columns = []
            current_table = column["table_name"]
            lines.append(f"create table public.{ident(current_table)} (")
        parts = [f"    {ident(column['attname'])} {column['data_type']}"]
        if column["attidentity"] == "a":
            parts.append("generated always as identity")
        elif column["attidentity"] == "d":
            parts.append("generated by default as identity")
        elif column["attgenerated"] == "s":
            parts.append(f"generated always as ({column['default_expr']}) stored")
        else:
            if column["default_expr"] is not None:
                parts.append(f"default {column['default_expr']}")
            if column["attnotnull"]:
                parts.append("not null")
        current_columns.append(" ".join(parts))
    if current_table is not None:
        lines.extend(",\n".join(current_columns).splitlines())
        lines.append(");")
        lines.append("")

    lines.append("-- Contraintes")
    for constraint in constraints:
        if constraint["contype"] == "f":
            continue
        lines.append(
            f"alter table public.{ident(constraint['table_name'])} "
            f"add constraint {ident(constraint['conname'])} {constraint['definition']};"
        )
    lines.append("")
    lines.append("-- Clés étrangères")
    for constraint in constraints:
        if constraint["contype"] != "f":
            continue
        lines.append(
            f"alter table public.{ident(constraint['table_name'])} "
            f"add constraint {ident(constraint['conname'])} {constraint['definition']};"
        )
    lines.append("")

    lines.append("-- Index hors contraintes")
    for index in indexes:
        lines.append(index["definition"] + ";")
    lines.append("")

    lines.append("-- Fonctions")
    for function in functions:
        definition = function["definition"].rstrip()
        lines.append(definition + ";")
        lines.append("")

    lines.append("-- Vues")
    for view in views:
        options = []
        for option in view["reloptions"] or []:
            if option.startswith("security_invoker="):
                options.append(option)
        with_clause = f" with ({', '.join(options)})" if options else ""
        definition = view["definition"].rstrip()
        if definition.endswith(";"):
            definition = definition[:-1]
        lines.append(f"create or replace view public.{ident(view['relname'])}{with_clause} as")
        lines.append(definition)
        lines.append(";")
        lines.append("")

    lines.append("-- Triggers")
    for trigger in triggers:
        lines.append(trigger["definition"] + ";")
    lines.append("")

    lines.append("-- Row Level Security")
    for table in tables:
        if table["relrowsecurity"]:
            lines.append(
                f"alter table public.{ident(table['relname'])} enable row level security;"
            )
        if table["relforcerowsecurity"]:
            lines.append(
                f"alter table public.{ident(table['relname'])} force row level security;"
            )
    if policies == 0:
        lines.append("-- Aucune policy : accès direct réservé à service_role.")
    lines.append("")

    lines.append("-- Propriété des séquences sérial")
    for sequence in sequences:
        if sequence["deptype"] == "a" and sequence["table_name"]:
            lines.append(
                f"alter sequence public.{ident(sequence['sequence_name'])} "
                f"owned by public.{ident(sequence['table_name'])}.{ident(sequence['column_name'])};"
            )
    lines.append("")

    lines.append("-- Privilèges")
    lines.append(
        "revoke all on all tables in schema public from public, anon, authenticated;"
    )
    lines.append(
        "revoke all on all sequences in schema public from public, anon, authenticated;"
    )
    lines.append(
        "revoke all on all functions in schema public from public, anon, authenticated;"
    )
    lines.append("grant usage on schema public to anon, authenticated, service_role;")
    lines.append("grant all on all tables in schema public to service_role;")
    lines.append("grant all on all sequences in schema public to service_role;")
    lines.append("grant execute on all functions in schema public to service_role;")
    lines.append("")
    lines.append("-- Privilèges par défaut pour les futurs objets créés par postgres")
    lines.append(
        "alter default privileges for role postgres in schema public "
        "revoke all on tables from public, anon, authenticated;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "revoke all on sequences from public, anon, authenticated;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "revoke all on functions from public, anon, authenticated;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "grant all on tables to postgres;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "grant all on sequences to postgres;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "grant execute on functions to postgres;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "grant all on tables to service_role;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "grant all on sequences to service_role;"
    )
    lines.append(
        "alter default privileges for role postgres in schema public "
        "grant execute on functions to service_role;"
    )
    lines.append("")
    lines.append("commit;")
    lines.append("")

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("\n".join(lines), encoding="utf-8")
    print(f"{output} : {len(tables)} tables, {len(functions)} fonctions, {len(views)} vues")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
