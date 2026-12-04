"""Real concurrent PostgreSQL sessions in a disposable schema-only database.

Requires the running local Supabase Docker container. Copies no user data and
never resets the shared database. Fixture policies/awards exist only in the
throwaway database, which is dropped in finally even if an assertion fails.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import os
import subprocess
import threading
import uuid

CONTAINER = os.environ.get("PR5_DATABASE_CONTAINER", "supabase_db_vedam_cohert_dashboard")
REPO = Path(__file__).resolve().parents[4]
DATABASE = "pr5_test_" + uuid.uuid4().hex[:12]


def command(args, data=None, timeout=40):
    return subprocess.run(args, input=data, text=True, capture_output=True, timeout=timeout)


def sql(statement, database=DATABASE, required=True):
    result = command(["docker", "exec", "-i", CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", database, "-At"], statement)
    if required and result.returncode:
        raise RuntimeError(result.stderr[-1500:])
    return result


def actor(user, statement, barrier=None):
    if barrier:
        barrier.wait(timeout=10)
    return sql(f"""begin;
set local role authenticated;
set local request.jwt.claims to '{{"sub":"00000000-0000-0000-0000-0000000000{user}","role":"authenticated"}}';
{statement};
select pg_sleep(0.3);
commit;""", required=False)

created = False
try:
    sql(f'create database "{DATABASE}";', "postgres")
    created = True
    dump = command(["docker", "exec", CONTAINER, "pg_dump", "-U", "postgres", "-d", "postgres", "--schema-only", "--exclude-schema=supabase_migrations"])
    assert dump.returncode == 0, dump.stderr[-1500:]
    sql("create schema if not exists public;\n" + dump.stdout)
    fixture = (REPO / "supabase/tests/database/25_f20_inventory_receiving.test.sql").read_text()
    fixture = fixture.split("-- BEGIN F20 FIXTURES\n", 1)[1].split("-- END F20 FIXTURES", 1)[0]
    sql(fixture)
    draft="select public.create_inventory_draft('50000000-0000-0000-0000-000000000099','PR5-RACE','Race',p_name=>'Race item',p_vc_price=>10)"
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        results=list(pool.map(lambda _:actor("c4",draft,barrier),range(2)))
    assert all(r.returncode==0 for r in results),[r.stderr for r in results]
    assert sql("select count(*) from public.reward_variants where sku='PR5-RACE';").stdout.strip()=="1"
    assert sql("select count(*) from public.reward_items where name='Race item';").stdout.strip()=="1"
    print("PASS: simultaneous draft retries create one item and variant")
    delivery="select public.record_inventory_delivery('52000000-0000-0000-0000-000000000099','50000000-0000-0000-0000-000000000099',10,6,2,'Race inspection')"
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        results=list(pool.map(lambda _:actor("c4",delivery,barrier),range(2)))
    assert all(r.returncode==0 for r in results),[r.stderr for r in results]
    assert sql("select count(*) from public.inventory_receipts where id='52000000-0000-0000-0000-000000000099';").stdout.strip()=="1"
    print("PASS: simultaneous delivery retries create one pending receipt")
    check="select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000099',true,'Race independent check')"
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        results=list(pool.map(lambda _:actor("c5",check,barrier),range(2)))
    assert all(r.returncode==0 for r in results),[r.stderr for r in results]
    assert sql("select received_qty||':'||quarantined_qty||':'||available_qty from public.reward_variants where sku='PR5-RACE';").stdout.strip()=="8:2:6"
    assert sql("select count(*) from public.stock_movements where receipt_id='52000000-0000-0000-0000-000000000099';").stdout.strip()=="2"
    assert sql("select count(*) from public.audit_events where entity_id='52000000-0000-0000-0000-000000000099' and action='inventory.receipt.confirmed';").stdout.strip()=="1"
    print("PASS: concurrent checks post stock, quarantine and audit exactly once")
    delivery2="select public.record_inventory_delivery('52000000-0000-0000-0000-000000000098','50000000-0000-0000-0000-000000000099',1,1,0,'Competing decisions')"
    assert actor("c4",delivery2).returncode==0
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        results=list(pool.map(lambda confirm:actor("c5",f"select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000098',{confirm},'Competing decision')",barrier),["true","false"]))
    assert sum(r.returncode==0 for r in results)==1,[r.stderr for r in results]
    assert "already checked differently" in next(r.stderr for r in results if r.returncode!=0)
    state=sql("select status::text from public.inventory_receipts where id='52000000-0000-0000-0000-000000000098';").stdout.strip()
    expected="9:2:7" if state=="confirmed" else "8:2:6"
    assert sql("select received_qty||':'||quarantined_qty||':'||available_qty from public.reward_variants where sku='PR5-RACE';").stdout.strip()==expected
    print("PASS: competing confirm/reject decisions have one immutable winner and correct stock")
finally:
    if created:
        sql(f'drop database "{DATABASE}" with (force);', "postgres")
        print("Disposed of isolated inventory concurrency database")
