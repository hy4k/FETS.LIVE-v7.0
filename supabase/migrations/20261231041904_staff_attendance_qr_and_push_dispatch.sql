create table fets_mobile.codes(token uuid primary key default gen_random_uuid(),centre text not null,expires timestamptz not null,issuer uuid not null);
create table fets_mobile.scans(token uuid not null,staff uuid not null,centre text not null,action text not null,recorded timestamptz not null default now(),primary key(token,staff));
revoke all on fets_mobile.codes,fets_mobile.scans from public,anon,authenticated;
create function public.fets_attendance_qr_v1(p_mode text,p_centre text default null,p_token uuid default null,p_action text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare access jsonb:=public.fets_case_access();person public.staff_profiles; code fets_mobile.codes; rec public.staff_attendance; d date:=(now() at time zone 'Asia/Kolkata')::date; centre_name text; slot text; manager boolean;
begin
 if auth.uid() is null or not coalesce((access->>'can_read')::boolean,false) then raise exception 'Verified staff only';end if;
 select * into strict person from public.staff_profiles where user_id=auth.uid() and is_active;
 manager:=person.role in ('admin','super_admin');
 if p_mode='options' then
   return jsonb_build_object('centres',case when manager then access->'branches' else '[]'::jsonb end);
 elsif p_mode='display' then
   if not manager or p_centre is null or p_centre not in ('calicut','cochin','kannur') or not ((access->'branches')?p_centre) then raise exception 'Centre admin required';end if;
   delete from fets_mobile.codes where expires<now();
   select * into code from fets_mobile.codes where centre=p_centre and issuer=person.id and expires>now()+interval '30 seconds' limit 1;
   if not found then
    insert into fets_mobile.codes(issuer,centre,expires) values(person.id,p_centre,now()+interval '90 seconds') returning * into code;
   end if;
   return jsonb_build_object('token',code.token,'seconds',floor(extract(epoch from (code.expires-now()))));
 end if;
 select c.centre into centre_name from fets_mobile.codes c join public.staff_profiles i on i.id=c.issuer
 where c.token=p_token and c.expires>clock_timestamp() and i.is_active and i.status='active' and i.role in ('admin','super_admin');
 if not found then raise exception 'Code expired. Scan the current centre code.';end if;
 if not ((access->'branches')?centre_name) and not exists(select 1 from public.roster_schedules r where r.profile_id=person.id and r.date=d and r.branch_location=centre_name and r.status='confirmed' and r.shift_code in ('D','HD','E')) then raise exception 'This centre is not assigned to you.';end if;
 if exists(select 1 from public.roster_schedules r where r.profile_id=person.id and r.date=d and r.status='confirmed' and r.shift_code in ('D','HD','E') and r.branch_location<>centre_name) then raise exception 'Your roster is at another centre.';end if;
 if exists(select 1 from fets_mobile.scans sc where sc.token=p_token and sc.staff=person.id) then raise exception 'Already recorded with this code.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(person.id::text||d::text,1));
 select * into rec from public.staff_attendance where staff_id=person.id and date=d for update;
 if rec.check_out is not null then raise exception 'Attendance is already complete for today.';end if;
 if rec.check_in is not null and rec.branch_location in ('calicut','cochin','kannur') and rec.branch_location<>centre_name then raise exception 'Your check-in is at another centre.';end if;
 slot:=case when rec.check_in is null then 'in' else 'out' end;
 if p_mode='preview' then return jsonb_build_object('action',slot,'centre',centre_name);end if;
 if p_mode is distinct from 'confirm' or slot is distinct from p_action then raise exception 'Attendance changed. Scan again.';end if;
 insert into fets_mobile.scans(token,staff,centre,action) values(p_token,person.id,centre_name,slot);
 select * into rec from public.roster_attendance_action(slot);
 if rec.branch_location is distinct from centre_name then update public.staff_attendance set branch_location=centre_name where id=rec.id;end if;
 return jsonb_build_object('action',slot,'centre',centre_name,'time',to_char(case when slot='in' then rec.check_in else rec.check_out end,'HH24:MI'));
end $$;
revoke all on function public.fets_attendance_qr_v1(text,text,uuid,text) from public,anon;
grant execute on function public.fets_attendance_qr_v1(text,text,uuid,text) to authenticated;

select cron.schedule('fets-case-push-v1','30 seconds','select fets_mobile.dispatch()');
