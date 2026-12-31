-- Preserve existing notification types, policies, and assignment flow.
create function fets_case_private.deliver_case_event_v1() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare closing boolean:=tg_op='UPDATE';
begin
 if closing and (new.status is distinct from 'closed' or old.status is not distinct from 'closed') then return new; end if;
 if coalesce(new.is_todo_task,false) then return new;end if;
 insert into public.notifications(recipient_id,type,title,message,link,priority,metadata,branch_location)
 select distinct on (s.user_id) s.id,
   case when closing then 'incident_resolved' else 'system_news' end,
   case when closing then 'Your case was resolved' else 'New case raised' end,
   format('%s · %s',initcap(coalesce(new.branch_location,'Centre')),left(new.title,140)),
   '/incident-log',case when not closing and new.severity='critical' then 'critical' else 'medium' end,
   jsonb_build_object('incident_id',new.id,'case_event',case when closing then 'resolved' else 'raised' end,'severity',new.severity),
   new.branch_location
 from public.staff_profiles s join auth.users u on u.id=s.user_id
 where (not closing or s.user_id=old.user_id)
 and s.is_active and coalesce(s.status,'active')='active' and lower(btrim(s.full_name))<>'guest'
 and s.role in ('fetsian','admin','staff','super_admin')
 and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<statement_timestamp())
 and not exists(select 1 from fets_case_private.inactive_at_setup d where d.user_id=s.user_id)
 and (exists(select 1 from public.centre_duty_members m where m.profile_id=s.id and m.user_id=s.user_id and m.branch in ('calicut','cochin','kannur','*'))
 or exists(select 1 from fets_case_private.extra_members e where e.profile_id=s.id and e.user_id=s.user_id)
 or (exists(select 1 from fets_actionables_private.members a where a.profile_id=s.id and a.user_id=s.user_id and a.enabled)
 and (s.branch_assigned in ('calicut','cochin','kannur') or s.base_centre in ('calicut','cochin','kannur'))
 and (s.employment_end_date is null or s.employment_end_date >= (now() at time zone 'Asia/Kolkata')::date)))
 order by s.user_id,s.id;
 return new;
end $fn$;
revoke all on function fets_case_private.deliver_case_event_v1() from public,anon,authenticated;
drop trigger trigger_notify_incident_resolved on public.incidents;
create trigger case_open_notice_v1 after insert on public.incidents for each row execute function fets_case_private.deliver_case_event_v1();
create trigger trigger_notify_incident_resolved after update of status on public.incidents
 for each row when (new.status='closed' and old.status is distinct from new.status)
 execute function fets_case_private.deliver_case_event_v1();

create function public.fets_case_inbox_v1(p_read uuid[] default null) returns jsonb
language plpgsql security invoker set search_path='' as $fn$
declare recipient uuid; result jsonb;
begin
 if not coalesce((public.fets_case_access()->>'can_read')::boolean,false) then return '[]'::jsonb;end if;
 select id into recipient from public.staff_profiles where user_id=auth.uid() and is_active limit 1;
 if p_read is not null then
   update public.notifications set is_read=true,read_at=now()
   where recipient_id=recipient and id=any(p_read) and not is_read and metadata->>'case_event' in ('raised','resolved');
 end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.is_read,q.created_at desc,q.id),'[]'::jsonb) into result
 from (select n.id,n.created_at,n.title,n.message,n.branch_location,n.is_read,n.metadata->>'case_event' as event
 from public.notifications n where n.recipient_id=recipient and n.metadata->>'case_event' in ('raised','resolved')
 order by n.is_read,n.created_at desc,n.id limit 100) q;
 return result;
end $fn$;
revoke all on function public.fets_case_inbox_v1(uuid[]) from public,anon;
grant execute on function public.fets_case_inbox_v1(uuid[]) to authenticated;
