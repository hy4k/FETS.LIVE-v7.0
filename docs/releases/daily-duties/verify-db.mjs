import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`
create role authenticated; create role anon;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
create table public.staff_profiles(id uuid,user_id uuid,status text,is_active boolean,role text,branch_assigned text,full_name text);
create table public.roster_schedules(profile_id uuid,date date,branch_location text,status text,shift_code text);
create table public.calendar_sessions(date date,start_time time,branch_location text,status text);
insert into public.calendar_sessions values ('2027-01-04','08:00','calicut','scheduled');
insert into public.staff_profiles select lpad(i::text,32,'0')::uuid,lpad(i::text,32,'0')::uuid,'active',i<>4,'fetsian','calicut','Sample '||i from generate_series(1,5)i;
insert into public.roster_schedules select id,'2027-01-04','calicut','confirmed',case when full_name='Sample 5' then 'TP' else 'D' end from public.staff_profiles;
`);
await db.exec(readFileSync("../../../supabase/migrations/20261231004705_desk_daily_duties.sql", "utf8"));
await db.exec(
  "set role authenticated; set test.uid='00000000000000000000000000000001'",
);
async function call(v = null, p = null, c = "calicut") {
  return (
    await db.query(
      "select public.desk_daily_duties_v1($1,'2027-01-04',$2,$3) d",
      [c, v, p ? JSON.stringify(p) : null],
    )
  ).rows[0].d;
}
const data = await call();
assert.equal(data.people.length, 3);
assert.deepEqual(data.sessions, ["08:00"]);
const team = data.people.map((p) => p.id);
const p = {
  team,
  tasks: [
    {
      id: "test",
      title: "Open",
      role: 0,
      phase: 0,
      detail: "Check",
      logs: [{ person: team[0], time: "08:05" }],
    },
  ],
  pause: null,
  taken: [],
  slots: [
    "10:00",
    "10:15",
    "10:30",
    "12:30",
    "13:00",
    "13:30",
    "15:30",
    "15:45",
    "16:00",
  ].map((time, i) => ({ time, minutes: i >= 3 && i < 6 ? 30 : 15 })),
};
assert.equal((await call(0, p)).version, 1);
assert.deepEqual((await call()).plan, p);
const conflict = structuredClone(p);
conflict.slots[1].time = "10:10";
await assert.rejects(call(1, conflict), /Overlapping/);
const badTime = structuredClone(p);
badTime.tasks[0].logs[0].time = "26:00";
await assert.rejects(call(1, badTime), /Invalid time/);

await assert.rejects(call(0, p), /Reload/);
await assert.rejects(
  call(1, { ...p, team: [team[0], team[0], ""] }),
  /Duplicate/,
);
await assert.rejects(
  call(1, { ...p, team: [team[0], "fake", ""] }),
  /off-roster/,
);
await assert.rejects(call(1, { ...p, tasks: [{}] }));
await assert.rejects(call(null, null, "cochin"), /No centre access/);
p.pause = { person: team[0], kind: 0, cover: team[1], at: 1 };
assert.equal((await call(1, p)).version, 2);
await assert.rejects(
  call(2, { ...p, pause: { ...p.pause, person: team[2] } }),
  /End current/,
);
assert.equal(
  (await call(2, { ...p, pause: null, taken: [team[0] + "-0"] })).version,
  3,
);
await assert.rejects(
  db.query("select * from fets_desk_duties.revisions"),
  /permission/,
);
await db.exec("set test.uid='00000000000000000000000000000004'");
await assert.rejects(call(), /No centre access/);
await db.exec("set role anon");
await assert.rejects(call(), /permission/);
await db.exec("reset role");
assert.equal(
  (await db.query("select count(*) as n from fets_desk_duties.revisions"))
    .rows[0].n,
  3,
);
await db.exec(
  "set role authenticated; set test.uid='00000000000000000000000000000001'",
);
const next = async (version = null, plan = null) =>
  (
    await db.query(
      "select public.desk_daily_duties_v1('calicut','2027-01-05',$1,$2) d",
      [version, plan ? JSON.stringify(plan) : null],
    )
  ).rows[0].d;
assert.equal((await next()).version, 0);
const empty = { ...p, team: ["", "", ""], tasks: [], pause: null };
assert.equal((await next(0, empty)).version, 1);
await assert.rejects(next(1, { ...empty, team }), /Manager/);
await db.exec(
  "reset role; update public.staff_profiles set role='admin' where full_name='Sample 1'; set role authenticated",
);
assert.equal((await next(1, { ...empty, team })).version, 2);
assert.deepEqual((await next()).plan.team, team);
assert.equal((await call()).version, 3);
assert.equal((await call()).plan.tasks[0].logs[0].time, "08:05");
console.log(
  "All isolated PostgreSQL checks passed including independent dates and manager confirmed cover",
);
await db.close();
