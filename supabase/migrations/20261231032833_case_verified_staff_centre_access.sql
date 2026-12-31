-- Keep all explicit case grants, verification rules and delegated access.
-- Where a new hire lacks a legacy grant, use the protected staff directory
-- maintained by the existing manager-controlled profile_security_guard.
do $migration$
declare
  src text := pg_get_functiondef('fets_case_private.actor_access()'::regprocedure);
  marker constant text := 'if cardinality(allowed)>0 then';
begin
  if array_length(string_to_array(src,marker),1) <> 2 or position('case_staff_directory_v1' in src)>0
    or position('inactive_at_setup' in src)=0 or position('if elevated then' in src)=0
    or position('email_confirmed_at is not null' in src)=0 then
    raise exception 'Unexpected case access definition';
  end if;
  execute replace(src,marker,$insert$
  -- case_staff_directory_v1
  if cardinality(allowed)=0 then
    select coalesce(array_agg(distinct eligible.centre),array[]::text[]) into allowed
    from (
      select case when sp.branch_assigned in ('calicut','cochin','kannur')
                  then sp.branch_assigned else sp.base_centre end as centre
      from public.staff_profiles sp
      join fets_actionables_private.members directory
        on directory.user_id=sp.user_id and directory.profile_id=sp.id and directory.enabled
      where sp.id=p.id and sp.user_id=p.user_id and sp.is_active and sp.status='active'
        and sp.role in ('staff','fetsian','admin','super_admin')
        and lower(btrim(coalesce(sp.full_name,''))) not in ('','guest')
        and (sp.employment_end_date is null or sp.employment_end_date >= (now() at time zone 'Asia/Kolkata')::date)
    ) eligible where eligible.centre in ('calicut','cochin','kannur');
  end if;
  $insert$ || marker);
end
$migration$;
