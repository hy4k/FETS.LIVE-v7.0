-- Additive migration. No grants on any existing operational table.
create schema fets_desk_duties;
revoke all on schema fets_desk_duties from public,anon,authenticated;
create table fets_desk_duties.revisions (
 centre text not null check(centre in ('calicut','cochin')),
 day date not null,
 revision integer not null check(revision>0),
 payload jsonb not null,
 roster jsonb not null,
 actor uuid not null,
 saved_at timestamptz not null default now(),
 primary key(centre,day,revision)
);
alter table fets_desk_duties.revisions enable row level security;
revoke all on fets_desk_duties.revisions from public,anon,authenticated;
create function fets_desk_duties.access_day(p_centre text,p_day date,p_version integer,p_plan jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 uid uuid:=auth.uid();
 allowed jsonb;
 times jsonb;
 prev jsonb;
 rev integer;
 t jsonb;
 x text;
 manager boolean;
 archived jsonb;
 log_entry jsonb;
 ends_at integer:=0;
 starts_at integer;
 duration integer;
 clock_pattern constant text:='^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
 if uid is null or p_centre is null or p_centre not in ('calicut','cochin') or p_day is null or not isfinite(p_day) then raise exception 'No centre access' using errcode='42501';end if;
 select coalesce(bool_or(p.role in ('admin','super_admin') and (p.branch_assigned=p_centre or (p.branch_assigned='global' and p.role='super_admin'))),false) into manager
 from public.staff_profiles p where p.user_id=uid and p.is_active and p.status='active';
 if not manager and not exists(
   select 1 from public.staff_profiles p where p.user_id=uid and p.is_active and p.status='active'
   and (p.branch_assigned=p_centre or exists(select 1 from public.roster_schedules r where r.profile_id=p.id and r.date=p_day and r.branch_location=p_centre and r.status='confirmed' and r.shift_code in ('D','HD','E')))
 ) then raise exception 'No centre access' using errcode='42501';end if;
 with possible as (
 select p.id,p.full_name,exists(select 1 from public.roster_schedules r where r.profile_id=p.id and r.date=p_day and r.branch_location=p_centre and r.status='confirmed' and r.shift_code in ('D','HD','E')) scheduled,
 p.branch_assigned=p_centre and not exists(select 1 from public.roster_schedules r where r.profile_id=p.id and r.date=p_day) available
 from public.staff_profiles p where p.is_active and p.status='active' and nullif(btrim(p.full_name),'') is not null)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',full_name,'cover',not scheduled) order by scheduled desc,full_name,id),'[]') into allowed
 from possible where scheduled or available;
 select coalesce(jsonb_agg(v order by v),'[]') into times from
 (select distinct to_char(start_time,'HH24:MI') v from public.calendar_sessions
 where branch_location=p_centre and date=p_day and start_time is not null and status='scheduled') q;
 select revision,payload,roster into rev,prev,archived from fets_desk_duties.revisions
 where centre=p_centre and day=p_day order by revision desc limit 1;
 rev:=coalesce(rev,0);
 if p_plan is not null then
   if p_version is distinct from rev then raise exception 'Reload latest duties' using errcode='40001'; end if;
   if octet_length(p_plan::text)>250000 or jsonb_typeof(p_plan) is distinct from 'object' or
   jsonb_typeof(p_plan->'team') is distinct from 'array' or jsonb_array_length(p_plan->'team')<>3 or
   jsonb_typeof(p_plan->'tasks') is distinct from 'array' or jsonb_array_length(p_plan->'tasks')>120 or
   jsonb_typeof(p_plan->'taken') is distinct from 'array' or not (p_plan?'pause') or jsonb_typeof(p_plan->'slots') is distinct from 'array' or jsonb_array_length(p_plan->'slots')<>9
   then raise exception 'Invalid plan'; end if;
   for t in select value from jsonb_array_elements(p_plan->'slots') order by value->>'time' loop
    if not coalesce(jsonb_typeof(t->'time')='string' and t->>'time' ~ clock_pattern and jsonb_typeof(t->'minutes')='number' and t->>'minutes' ~ '^[0-9]{1,3}$',false) then raise exception 'Invalid break';end if;
    starts_at:=split_part(t->>'time',':',1)::int*60+split_part(t->>'time',':',2)::int;
    duration:=(t->>'minutes')::int;
    if starts_at<ends_at or duration not between 1 and 120 or starts_at+duration>1440 then raise exception 'Overlapping or invalid breaks';end if;
    ends_at:=starts_at+duration;
   end loop;
   for t in select value from jsonb_array_elements(p_plan->'team') loop
    x:=t#>>'{}';
    if jsonb_typeof(t)<>'string' or (x<>'' and
     ((not exists(select 1 from jsonb_array_elements(allowed) a where a->>'id'=x) and not coalesce((prev->'team')?x,false))
      or (select count(*) from jsonb_array_elements_text(p_plan->'team') a where a=x)>1))
     then raise exception 'Duplicate or off-roster assignment';end if;
    if not manager and exists(select 1 from jsonb_array_elements(allowed) a where a->>'id'=x and a->>'cover'='true') and not coalesce((prev->'team')?x,false) then raise exception 'Manager must confirm cover' using errcode='42501'; end if;
   end loop;
   if (select count(distinct value->>'id') from jsonb_array_elements(p_plan->'tasks'))<>jsonb_array_length(p_plan->'tasks') then raise exception 'Duplicate duty';end if;
   for t in select value from jsonb_array_elements(p_plan->'tasks') loop
    if not coalesce(jsonb_typeof(t->'title')='string' and length(btrim(t->>'title')) between 1 and 90
     and jsonb_typeof(t->'detail')='string' and length(t->>'detail')<=450
     and jsonb_typeof(t->'logs')='array' and jsonb_array_length(t->'logs')<=500 and jsonb_typeof(t->'id')='string'
     and (t->'phase') in ('0','1','2','3') and (t->'role') in ('0','1','2'),false)
     then raise exception 'Invalid duty'; end if;
    for log_entry in select value from jsonb_array_elements(t->'logs') loop
     if not coalesce(jsonb_typeof(log_entry->'time')='string' and log_entry->>'time' ~ clock_pattern
        and jsonb_typeof(log_entry->'person')='string' and log_entry->>'person'<>''
        and ((p_plan->'team')?(log_entry->>'person') or exists(select 1 from jsonb_array_elements(prev->'tasks') oldtask cross join lateral jsonb_array_elements(oldtask->'logs') oldlog where oldtask->>'id'=t->>'id' and oldlog->>'person'=log_entry->>'person')),false)
     then raise exception 'Invalid time entry';end if;
    end loop;
   end loop;
   t:=p_plan->'pause';
   if prev->'pause' is not null and prev->'pause'<>'null'::jsonb then
    if p_plan->'team'<>prev->'team' or (t<>'null'::jsonb and t<>prev->'pause') then raise exception 'End current break first';end if;
   end if;
   if t<>'null'::jsonb then
     if exists(select 1 from jsonb_array_elements_text(p_plan->'team') m where not exists(select 1 from jsonb_array_elements(allowed) a where a->>'id'=m)) then raise exception 'Check roster before break'; end if;
     if not coalesce(jsonb_typeof(t)='object' and jsonb_typeof(t->'at')='number' and (t->>'at') ~ '^[0-9]{1,14}$' and not ((p_plan->'team')?'')
      and (t->'kind') in ('0','1','2') and (p_plan->'team')?(t->>'person')
      and (p_plan->'team')?(t->>'cover') and t->>'person'<>t->>'cover'
      and not ((p_plan->'taken')?((t->>'person')||'-'||(t->>'kind'))),false)
      then raise exception 'Check break coverage'; end if;
   end if;
   if (p_plan->'taken') is distinct from
     (case when prev->'pause'<>'null'::jsonb and t='null'::jsonb then
       (prev->'taken')||jsonb_build_array((prev#>>'{pause,person}')||'-'||(prev#>>'{pause,kind}'))
       else coalesce(prev->'taken','[]'::jsonb) end) then raise exception 'Invalid break history';end if;
   rev:=rev+1;
   select coalesce(jsonb_agg(distinct a),'[]') into archived from jsonb_array_elements(coalesce(archived,'[]')||allowed) a where (p_plan->'team')?(a->>'id') or exists(select 1 from jsonb_array_elements(p_plan->'tasks') d cross join lateral jsonb_array_elements(d->'logs') l where l->>'person'=a->>'id');
   insert into fets_desk_duties.revisions(centre,day,revision,payload,roster,actor) values(p_centre,p_day,rev,p_plan,archived,uid);
   prev:=p_plan;
 end if;
 return jsonb_build_object('version',rev,'manager',manager,'archived',coalesce(archived,'[]'::jsonb),'people',allowed,'plan',prev,'sessions',times);
end
$fn$;
revoke all on function fets_desk_duties.access_day(text,date,integer,jsonb) from public,anon,authenticated;
grant usage on schema fets_desk_duties to authenticated;
grant execute on function fets_desk_duties.access_day(text,date,integer,jsonb) to authenticated;
create function public.desk_daily_duties_v1(p_centre text,p_day date,p_version integer,p_plan jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select fets_desk_duties.access_day(p_centre,p_day,p_version,p_plan)
$$;
revoke all on function public.desk_daily_duties_v1(text,date,integer,jsonb) from public,anon;
grant execute on function public.desk_daily_duties_v1(text,date,integer,jsonb) to authenticated;
