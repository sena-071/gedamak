-- Admin SQL editor, after running demo-accounts.mjs on the verified new project.
do $$
declare emp uuid; adm uuid;
begin
 select id into strict emp from auth.users where email='employee@gedamak.example'
  and email_confirmed_at is not null and raw_app_meta_data->>'gedamak_demo'='v1';
 select id into strict adm from auth.users where email='admin@gedamak.example'
  and email_confirmed_at is not null and raw_app_meta_data->>'gedamak_demo'='v1';
 insert into public.staff_assignments(user_id,institution_id,staff_role)
 values(emp,'10000000-0000-4000-8000-000000000001','employee'),(adm,'10000000-0000-4000-8000-000000000001','admin')
 on conflict(user_id,institution_id,service_id,staff_role) do update set active=true;
end $$;
