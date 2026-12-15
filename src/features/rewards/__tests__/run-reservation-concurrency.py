"""Real concurrent PostgreSQL sessions in a disposable schema-only database.

Requires the running local Supabase Docker container. Copies no user data and
never resets the shared database. Fixture policies/awards exist only in the
throwaway database, which is dropped in finally even if an assertion fails.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import subprocess
import threading
import uuid

CONTAINER = "supabase_db_vedam_cohert_dashboard"
REPO = Path(__file__).resolve().parents[4]
DATABASE = "pr3_test_" + uuid.uuid4().hex[:12]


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
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier = threading.Barrier(2)
        outcomes = list(pool.map(lambda user: reserve(user, 19, f"f19-race-{user}", "Last unit", barrier), ["b1", "b2"]))
    assert sum(result.returncode == 0 for result in outcomes) == 1, [r.stderr for r in outcomes]
    loser = next(result for result in outcomes if result.returncode != 0)
    assert "Sold out" in loser.stderr, loser.stderr
    assert sql("select reserved_qty || ':' || available_qty from public.reward_variants where sku='F19-LAST';").stdout.strip() == "1:0"
    print("PASS: concurrent last-unit requests have exactly one winner and no oversell")
    winner = "b1" if outcomes[0].returncode == 0 else "b2"
    replay = reserve(winner, 19, f"f19-race-{winner}", "Last unit")
    assert replay.returncode == 0
    assert receipt(replay) == receipt(next(r for r in outcomes if r.returncode == 0))
    print("PASS: lost-response retry recovers the same sold-out receipt")
    with ThreadPoolExecutor(max_workers=2) as pool:
        barrier = threading.Barrier(2)
        retries = list(pool.map(lambda _: reserve("b1", 20, "f19-concurrent-retry", "Retry option", barrier), range(2)))
    assert all(result.returncode == 0 for result in retries), [r.stderr for r in retries]
    assert len({receipt(result) for result in retries}) == 1
    assert sql("select reserved_qty from public.reward_variants where sku='F19-RETRY';").stdout.strip() == "1"
    assert sql("select count(*) from public.vc_holds h join public.reward_reservations r on r.id=h.reservation_id where r.request_id='f19-concurrent-retry';").stdout.strip() == "1"
    assert sql("select count(*) from public.stock_movements s join public.reward_reservations r on r.id=s.reservation_id where r.request_id='f19-concurrent-retry' and s.movement='reservation';").stdout.strip() == "1"
    assert sql("select count(*) from public.vc_transactions where kind='redemption_debit';").stdout.strip() == "0"
    assert sql("select sum(amount) from public.xp_transactions;").stdout.strip() == "400"
    print("PASS: concurrent duplicate request IDs return one receipt/hold/movement; no debit or XP change")
finally:
    if created:
        sql(f'drop database "{DATABASE}" with (force);', "postgres")
        print("Disposed of isolated concurrency database")
