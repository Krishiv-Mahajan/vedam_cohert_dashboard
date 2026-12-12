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

CONTAINER = os.environ.get("PR6_DATABASE_CONTAINER", "supabase_db_vedam_cohert_dashboard")
REPO = Path(__file__).resolve().parents[4]
DATABASE = "pr6_test_" + uuid.uuid4().hex[:12]


def command(args, data=None, timeout=40):
    return subprocess.run(args, input=data, text=True, capture_output=True, timeout=timeout)


def sql(statement, database=DATABASE, required=True):
    result = command(["docker", "exec", "-i", CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", database, "-At"], statement)
    if required and result.returncode:
        raise RuntimeError(result.stderr[-1500:])
    return result


def actor(user,statement,barrier=None):
    if barrier:
        barrier.wait(timeout=10)
    return sql(f"""begin;
set local role authenticated;
set local request.jwt.claims to '{{"sub":"00000000-0000-0000-0000-0000000000{user}","role":"authenticated"}}';
{statement};
select pg_sleep(0.2);
commit;""",required=False)

def snapshot(sku):
    return f"(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='{sku}')"

def parallel(statement,user="c5"):
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        results=list(pool.map(lambda _:actor(user,statement,barrier),range(2)))
    assert all(result.returncode==0 for result in results),[r.stderr for r in results]

created=False
try:
    sql(f'create database "{DATABASE}";',"postgres");created=True
    dump=command(["docker","exec",CONTAINER,"pg_dump","-U","postgres","-d","postgres","--schema-only","--exclude-schema=supabase_migrations"])
    assert dump.returncode==0,dump.stderr[-1500:]
    sql("create schema if not exists public;\n"+dump.stdout)
    fixtures=(REPO/"supabase/tests/database/26_f20_stock_reconciliation.test.sql").read_text().split("-- BEGIN PR6 FIXTURES\n")[1].split("-- END PR6 FIXTURES")[0]
    sql(fixtures)
    variant="42000000-0000-0000-0000-000000000020"
    count="60000000-0000-4000-8000-000000000099"
    adjustment="61000000-0000-4000-8000-000000000099"
    parallel(f"select public.record_stock_count('{count}','{variant}',2,'Counted shortage',{snapshot('F19-RETRY')})",user="c4")
    assert sql(f"select count(*) from public.inventory_counts where id='{count}';").stdout.strip()=="1"
    assert sql(f"select count(*) from public.audit_events where entity_id='{count}' and action='inventory.count.recorded';").stdout.strip()=="1"
    print("PASS: simultaneous count retries create one observation and suspension")
    assert actor("c4",f"select public.request_stock_adjustment('{adjustment}','{variant}','count_correction',-1,'Correct shortage',{snapshot('F19-RETRY')},'{count}')").returncode==0
    assert actor("c5",f"select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='{adjustment}'),1,'approved','Independent F38 approval')").returncode==0
    parallel(f"select public.decide_stock_adjustment('{adjustment}',true,'Independent check')")
    assert sql(f"select count(*) from public.stock_movements where adjustment_id='{adjustment}';").stdout.strip()=="1"
    assert sql("select received_qty from public.reward_variants where sku='F19-RETRY';").stdout.strip()=="2"
    print("PASS: simultaneous adjustment decisions change stock and history once")
    parallel(f"select public.reconcile_stock_count('{count}','Independent reconciliation')")
    assert sql(f"select count(*) from public.audit_events where entity_id='{count}' and action='inventory.count.reconciled';").stdout.strip()=="1"
    assert sql("select reconciliation_blocked from public.reward_variants where sku='F19-RETRY';").stdout.strip()=="f"
    print("PASS: simultaneous reconciliations clear the gate once")
    original="42000000-0000-0000-0000-000000000019"
    sql("update public.reward_variants set received_qty=3 where sku='F19-LAST';")
    result=actor("b1",f"select public.reserve_reward('{original}','pr6-handover-race')")
    assert result.returncode==0,result.stderr
    reservation=next(line for line in result.stdout.splitlines() if len(line)==36 and line.count('-')==4)
    import time
    with ThreadPoolExecutor(max_workers=2) as pool:
        pending=pool.submit(sql,f"""begin;
set local application_name='pr6_count_suspension';
set local role authenticated;
set local request.jwt.claims to '{{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}}';
select public.record_stock_count('60000000-0000-4000-8000-000000000098','{original}',2,'Physical shortage',{snapshot('F19-LAST')});
select pg_sleep(1);
commit;""")
        for _ in range(100):
            if sql("select exists(select 1 from pg_stat_activity where application_name='pr6_count_suspension' and wait_event='PgSleep');").stdout.strip()=="t":
                break
            time.sleep(0.02)
        else:
            raise AssertionError("Count did not acquire stock lock")
        handover=pool.submit(actor,"c5",f"select public.fulfill_reservation('{reservation}','Verified actual option',true,'{original}')")
        assert pending.result().returncode==0
        outcome=handover.result()
    assert outcome.returncode!=0 and 'Inventory count mismatch' in outcome.stderr,outcome.stderr
    assert sql(f"select count(*) from public.vc_transactions where reservation_id='{reservation}';").stdout.strip()=="0"
    assert sql(f"select status::text from public.vc_holds where reservation_id='{reservation}';").stdout.strip()=="active"
    assert actor("b1",f"select public.release_reservation('{reservation}','cancelled','Explicit cancellation during suspension')").returncode==0
    assert sql("select reconciliation_blocked from public.reward_variants where sku='F19-LAST';").stdout.strip()=="t"
    print("PASS: count versus handover rejects issue without debit; explicit cancellation releases the hold but not the count suspension")
finally:
    if created:
        sql(f'drop database "{DATABASE}" with (force);',"postgres")
        print("Disposed of isolated reconciliation database")
