create schema fets_mobile;
revoke all on schema fets_mobile from public,anon,authenticated;
create table fets_mobile.settings(id boolean primary key default true check(id),pub text,priv uuid,token uuid not null);
insert into fets_mobile.settings(token) select vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),'fets_push_token_v1');
create table fets_mobile.devices(id uuid primary key default gen_random_uuid(),profile uuid not null references public.staff_profiles(id) on delete cascade,endpoint text unique not null,sub jsonb not null);
create table fets_mobile.queue(id uuid primary key default gen_random_uuid(),device uuid references fets_mobile.devices(id) on delete cascade,event text not null,attempts int not null default 0,due timestamptz default now(),created timestamptz default now(),status int);
create index mobile_due on fets_mobile.queue(due);
revoke all on all tables in schema fets_mobile from public,anon,authenticated;

create function public.fets_mobile_v1(p_action text,p_sub jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare staff uuid; url text:=p_sub->>'endpoint'; device_id uuid; k text;
begin
 if auth.uid() is null or not coalesce((public.fets_case_access()->>'can_read')::boolean,false) then raise exception 'Staff access required';end if;
 select id into strict staff from public.staff_profiles where user_id=auth.uid() and is_active;
 select pub into k from fets_mobile.settings;
 if p_action='enable' then
  if k is null or not coalesce(url ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]notify[.]windows[.]com|web[.]push[.]apple[.]com)/[^[:space:]]+$' and length(url)<1900 and octet_length(p_sub::text)<3600 and p_sub#>>'{keys,auth}' ~ '^[A-Za-z0-9_-]{22}={0,2}$' and p_sub#>>'{keys,p256dh}' ~ '^[A-Za-z0-9_-]{87}=?$',false) then raise exception 'Invalid subscription';end if;
  perform pg_advisory_xact_lock(hashtextextended(staff::text,893));
  if (select count(*) from fets_mobile.devices where profile=staff and endpoint<>url)>=10 then raise exception 'Device limit';end if;
  delete from fets_mobile.devices where endpoint=url and profile<>staff;
  insert into fets_mobile.devices(profile,endpoint,sub) values(staff,url,p_sub) on conflict(endpoint) do update set sub=excluded.sub;
 elsif p_action='disable' then
  delete from fets_mobile.devices where profile=staff and endpoint=url;
 elsif p_action='test' then
  select id into strict device_id from fets_mobile.devices where profile=staff and endpoint=url;
  if not exists(select 1 from fets_mobile.queue where device=device_id and event='test' and created>now()-interval '1 minute') then insert into fets_mobile.queue(device,event)values(device_id,'test');end if;
 elsif p_action<>'status' then raise exception 'Unknown action';end if;
 return jsonb_build_object('key',k,'enabled',exists(select 1 from fets_mobile.devices where profile=staff and endpoint=url));
end $$;
revoke all on function public.fets_mobile_v1(text,jsonb) from public,anon;
grant execute on function public.fets_mobile_v1(text,jsonb) to authenticated;

create function public.fets_mobile_worker_v1(p_token text,p_op text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg fets_mobile.settings; jobs jsonb; item jsonb; code int;
begin
 select s.* into cfg from fets_mobile.settings s join vault.decrypted_secrets v on v.id=s.token where v.decrypted_secret=p_token;
 if not found then return null;end if;
 if p_op='init' and cfg.pub is null then
   update fets_mobile.settings set pub=p_data->>'publicKey',priv=vault.create_secret(p_data->>'privateKey','fets_vapid_private_v1') where pub is null;
 elsif p_op='claim' then
   if cfg.pub is null then return '{"init":true}';end if;
   with picked as (select q.id from fets_mobile.queue q join fets_mobile.devices d on d.id=q.device join public.staff_profiles s on s.id=d.profile join auth.users u on u.id=s.user_id
    where q.due<=now() and q.attempts<5 and q.created>now()-interval '1 hour' and s.is_active and s.status='active' and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now()) order by q.due limit 30 for update of q skip locked),
   claimed as (update fets_mobile.queue q set attempts=attempts+1,due=now()+interval '90 seconds' from picked p where q.id=p.id returning q.*)
   select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'event',c.event,'sub',d.sub)),'[]') into jobs from claimed c join fets_mobile.devices d on d.id=c.device;
   return jsonb_build_object('jobs',jobs,'pub',cfg.pub,'priv',(select decrypted_secret from vault.decrypted_secrets where id=cfg.priv));
 elsif p_op='ack' then
   for item in select value from jsonb_array_elements(p_data) loop
     code:=(item->>'status')::int;
     if code in (404,410) then delete from fets_mobile.devices where id=(select device from fets_mobile.queue where id=(item->>'id')::uuid);
     else update fets_mobile.queue set status=code,due=case when code between 200 and 299 or attempts>=5 then null else now()+interval '1 min'*attempts end where id=(item->>'id')::uuid; end if;
   end loop;
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.fets_mobile_worker_v1(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.fets_mobile_worker_v1(text,text,jsonb) to service_role;

create function fets_mobile.queue_case() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if pg_trigger_depth()>1 then
   insert into fets_mobile.queue(device,event) select id,new.metadata->>'case_event' from fets_mobile.devices where profile=new.recipient_id;
 end if;
 return new;
exception when others then raise warning 'Mobile queue unavailable';return new;
end $$;
create trigger queue_case_push after insert on public.notifications for each row when (new.metadata->>'case_event' in ('raised','resolved')) execute function fets_mobile.queue_case();

create function fets_mobile.dispatch() returns bigint language plpgsql security definer set search_path='' as $$
declare ticket bigint;
begin
 delete from fets_mobile.queue where created<now()-interval '2 days';
 if exists(select 1 from fets_mobile.settings where pub is null) or exists(select 1 from fets_mobile.queue where due<=now() and attempts<5 and created>now()-interval '1 hour') then
  select net.http_post(url:='https://qqewusetilxxfvfkmsed.supabase.co/functions/v1/fets-case-push',headers:=jsonb_build_object('x-fets-dispatch',v.decrypted_secret,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=20000) into ticket from fets_mobile.settings s join vault.decrypted_secrets v on v.id=s.token;
 end if;
 return ticket;
end $$;
revoke all on all functions in schema fets_mobile from public,anon,authenticated;
select fets_mobile.dispatch();
