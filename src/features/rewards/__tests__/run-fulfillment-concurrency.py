"""PR4 lifecycle concurrent PostgreSQL sessions in a disposable schema-only database.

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
import time
import uuid

CONTAINER = os.environ.get("PR4_DATABASE_CONTAINER", "supabase_db_vedam_cohert_dashboard")
REPO = Path(__file__).resolve().parents[4]
DATABASE = "pr4_test_" + uuid.uuid4().hex[:12]


def command(args, data=None, timeout=40):
    return subprocess.run(args, input=data, text=True, capture_output=True, timeout=timeout)


def sql(statement, database=DATABASE, required=True):
    result = command(["docker", "exec", "-i", CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", database, "-At"], statement)
    if required and result.returncode:
        raise RuntimeError(result.stderr[-1500:])
    return result


def snapshot(label):
    return json.dumps({"item": "F19 fixture shirt", "variant": label, "vc_price": 30,
                      "terms_version": 19, "hold_duration": "1 day", "collection_window": "Fixture collection",
                      "cancellation_terms": "Fixture cancellation", "exchange_rules": "Member agreement required"})


def reserve(user, variant, request, label, barrier=None):
    if barrier:
        barrier.wait(timeout=10)
    # Constants are test fixture values, never user input or credentials.
    return sql(f"""begin;
set local role authenticated;
set local request.jwt.claims to '{{"sub":"00000000-0000-0000-0000-0000000000{user}","role":"authenticated"}}';
select public.reserve_reward_confirmed('42000000-0000-0000-0000-{variant:012d}', '{request}', '{snapshot(label)}'::jsonb);
select pg_sleep(0.3);
commit;""", required=False)


def receipt(result):
    return next(line for line in result.stdout.splitlines() if len(line) == 36 and line.count("-") == 4)


created = False
try:
    sql(f'create database "{DATABASE}";', "postgres")
    created = True
    dump = command(["docker", "exec", CONTAINER, "pg_dump", "-U", "postgres", "-d", "postgres",
                    "--schema-only", "--exclude-schema=supabase_migrations"])
    assert dump.returncode == 0, dump.stderr[-1500:]
    sql("create schema if not exists public;\n" + dump.stdout)
    fixture = (REPO / "supabase/tests/database/23_f19_reservation_confirmation.test.sql").read_text()
    fixture = fixture.split("-- BEGIN F19 FIXTURES\n", 1)[1].split("-- END F19 FIXTURES", 1)[0]
    sql(fixture)
    def transition(user, statement, barrier=None):
        if barrier:
            barrier.wait(timeout=10)
        return sql(f"""begin;
set local role authenticated;
set local request.jwt.claims to '{{"sub":"00000000-0000-0000-0000-0000000000{user}","role":"authenticated"}}';
{statement}
select pg_sleep(0.3);
commit;""", required=False)

    first=reserve("b1",20,"pr4-double-fulfillment","Retry option")
    assert first.returncode==0,first.stderr
    first_id=receipt(first)
    statement=f"select public.fulfill_reservation('{first_id}','Verified independent handover',true,'42000000-0000-0000-0000-000000000020');"
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        results=list(pool.map(lambda _:transition("c4",statement,barrier),range(2)))
    assert all(result.returncode==0 for result in results),[r.stderr for r in results]
    assert len({receipt(result) for result in results})==1
    assert sql(f"select count(*) from public.vc_transactions where reservation_id='{first_id}';").stdout.strip()=="1"
    assert sql(f"select count(*) from public.stock_movements where reservation_id='{first_id}' and movement='fulfillment';").stdout.strip()=="1"
    print("PASS: simultaneous acknowledged fulfillment retries produce exactly one debit and issue")

    cancel=reserve("b1",19,"pr4-cancel-vs-fulfill","Last unit")
    assert cancel.returncode==0,cancel.stderr
    cancel_id=receipt(cancel)
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        future_fulfill=pool.submit(transition,"c4",f"select public.fulfill_reservation('{cancel_id}','Verified handover',true,'42000000-0000-0000-0000-000000000019');",barrier)
        future_cancel=pool.submit(transition,"b1",f"select public.release_reservation('{cancel_id}','cancelled','Member cancellation');",barrier)
        results=[future_fulfill.result(),future_cancel.result()]
    assert sum(result.returncode==0 for result in results)==1,[r.stderr for r in results]
    state=sql(f"select status::text from public.reward_reservations where id='{cancel_id}';").stdout.strip()
    assert state in ["fulfilled","cancelled"]
    expected="converted" if state=="fulfilled" else "released"
    assert sql(f"select status::text from public.vc_holds where reservation_id='{cancel_id}';").stdout.strip()==expected
    assert sql(f"select count(*) from public.vc_transactions where reservation_id='{cancel_id}';").stdout.strip()==("1" if state=="fulfilled" else "0")
    assert sql("select reserved_qty from public.reward_variants where sku='F19-LAST';").stdout.strip()=="0"
    print("PASS: cancellation versus handover has one terminal winner and consistent VC/stock")

    sql("update public.reward_variants set received_qty=received_qty+1 where sku='F19-LAST'; update public.reward_variants set received_qty=fulfilled_qty+reserved_qty+quarantined_qty+1 where sku='F19-RETRY';")
    substitute=reserve("b1",19,"pr4-substitute-vs-reserve","Last unit")
    assert substitute.returncode==0,substitute.stderr
    sub_id=receipt(substitute)
    agreed=transition("b1",f"select public.agree_to_substitute('{sub_id}','42000000-0000-0000-0000-000000000020',0);")
    assert agreed.returncode==0,agreed.stderr
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        future_fulfill=pool.submit(transition,"c4",f"select public.fulfill_reservation('{sub_id}','Verified agreed substitute',true,'42000000-0000-0000-0000-000000000020');",barrier)
        future_reserve=pool.submit(reserve,"b2",20,"pr4-last-substitute-unit","Retry option",barrier)
        results=[future_fulfill.result(),future_reserve.result()]
    assert sum(result.returncode==0 for result in results)==1,[r.stderr for r in results]
    assert sql("select available_qty from public.reward_variants where sku='F19-RETRY';").stdout.strip()=="0"
    if results[0].returncode:
        assert "Agreed substitute unavailable" in results[0].stderr
        assert sql(f"select status::text from public.vc_holds where reservation_id='{sub_id}';").stdout.strip()=="active"
    else:
        assert "Sold out" in results[1].stderr
        assert sql(f"select fulfilled_variant_id from public.reward_reservations where id='{sub_id}';").stdout.strip()=="42000000-0000-0000-0000-000000000020"
    assert sql("select sum(amount) from public.xp_transactions;").stdout.strip()=="400"
    print("PASS: a substitute handover racing a new reservation cannot oversell; losing hold is preserved")

    # Keep scenarios independent: preserve/assert losing holds above, then release
    # unfinished test requests through the real owner command before the next race.
    for user, request in [("b1", "pr4-substitute-vs-reserve"), ("b2", "pr4-last-substitute-unit")]:
        cleanup=transition(user,f"select public.release_reservation(id,'cancelled','Race fixture cleanup') from public.reward_reservations where request_id='{request}' and status in ('reserved','ready_for_collection');")
        assert cleanup.returncode==0,cleanup.stderr

    # Force the member change to commit while fulfillment waits for its row lock.
    sql("update public.reward_variants set received_qty=fulfilled_qty+reserved_qty+quarantined_qty+2 where sku in ('F19-LAST','F19-RETRY');")
    stale=reserve("b2",19,"pr4-verified-variant-race","Last unit")
    assert stale.returncode==0,stale.stderr
    stale_id=receipt(stale)
    with ThreadPoolExecutor(max_workers=2) as pool:
        member=pool.submit(sql,f"""begin;
set local application_name='pr4_verified_variant_change';
set local role authenticated;
set local request.jwt.claims to '{{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}}';
select public.agree_to_substitute('{stale_id}','42000000-0000-0000-0000-000000000020',0);
select pg_sleep(1);
commit;""")
        for _ in range(100):
            if sql("select exists(select 1 from pg_stat_activity where application_name='pr4_verified_variant_change' and wait_event='PgSleep');").stdout.strip()=="t":
                break
            time.sleep(0.02)
        else:
            raise AssertionError("Member did not hold the reservation lock")
        handover=pool.submit(transition,"c4",f"select public.fulfill_reservation('{stale_id}','Verified original option',true,'42000000-0000-0000-0000-000000000019');")
        assert member.result().returncode==0
        outcome=handover.result()
    assert outcome.returncode!=0 and 'Verified handover option changed' in outcome.stderr,outcome.stderr
    assert sql(f"select count(*) from public.vc_transactions where reservation_id='{stale_id}';").stdout.strip()=="0"
    assert sql(f"select count(*) from public.stock_movements where reservation_id='{stale_id}' and movement='fulfillment';").stdout.strip()=="0"
    assert sql(f"select status::text from public.vc_holds where reservation_id='{stale_id}';").stdout.strip()=="active"
    refreshed=transition("c4",f"select public.fulfill_reservation('{stale_id}','Reverified current option',true,'42000000-0000-0000-0000-000000000020');")
    assert refreshed.returncode==0,refreshed.stderr
    assert sql(f"select count(*) from public.vc_transactions where reservation_id='{stale_id}';").stdout.strip()=="1"
    print("PASS: handover waiting on a member substitution rejects the stale verified option; reconfirmation settles once")
    sql("update public.reward_variants set received_qty=fulfilled_qty+reserved_qty+quarantined_qty+5 where sku in ('F19-LAST','F19-RETRY');")
    consent_receipt=reserve("b2",19,"pr4-consent-race","Last unit")
    assert consent_receipt.returncode==0,consent_receipt.stderr
    consent_id=receipt(consent_receipt)
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier=threading.Barrier(2)
        a=pool.submit(transition,"b2",f"select public.agree_to_substitute('{consent_id}','42000000-0000-0000-0000-000000000020',0);",barrier)
        b=pool.submit(transition,"b2",f"select public.agree_to_substitute('{consent_id}','42000000-0000-0000-0000-000000000021',0);",barrier)
        outcomes=[a.result(),b.result()]
    assert sum(r.returncode==0 for r in outcomes)==1,[r.stderr for r in outcomes]
    assert sql(f"select substitute_consent_version from public.reward_reservations where id='{consent_id}';").stdout.strip()=="1"
    assert sql(f"select count(*) from public.audit_events where entity_id='{consent_id}' and action='rewards.reservation.substitute_agreed';").stdout.strip()=="1"
    print("PASS: simultaneous different consent commands from one displayed version have exactly one winner")
    sql(f"update public.reward_reservations set expires_at=clock_timestamp()+interval '1 second' where id='{consent_id}';")
    with ThreadPoolExecutor(max_workers=2) as pool:
        locker=pool.submit(sql,"""begin; set local application_name='pr4_consent_stock_wait';
select 1 from public.reward_variants where id='42000000-0000-0000-0000-000000000019' for update;
select pg_sleep(2); commit;""")
        for _ in range(100):
            if sql("select exists(select 1 from pg_stat_activity where application_name='pr4_consent_stock_wait' and wait_event='PgSleep');").stdout.strip()=="t": break
            time.sleep(0.02)
        else: raise AssertionError("Stock lock was not acquired")
        waiting=pool.submit(transition,"b2",f"select public.agree_to_substitute('{consent_id}','42000000-0000-0000-0000-000000000019',1);")
        assert locker.result().returncode==0
        expired=waiting.result()
    assert expired.returncode!=0 and 'Reservation expired' in expired.stderr,expired.stderr
    assert sql(f"select substitute_consent_version from public.reward_reservations where id='{consent_id}';").stdout.strip()=="1"
    print("PASS: consent waiting on stock locks rechecks deadline and leaves expired agreement unchanged")
finally:
    if created:
        sql(f'drop database "{DATABASE}" with (force);', "postgres")
        print("Disposed of isolated concurrency database")
