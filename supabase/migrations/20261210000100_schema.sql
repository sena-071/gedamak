create schema if not exists private;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade, full_name text not null default '', phone text,
 preferred_language text not null default 'ar' check(preferred_language in ('ar','fr')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create function private.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,full_name) values(new.id,left(coalesce(new.raw_user_meta_data->>'full_name',''),200));
 return new;
end $$;
create trigger create_gedamak_profile after insert on auth.users for each row execute function private.create_profile();
create table public.institutions (
 id uuid primary key default gen_random_uuid(), name_ar text not null, name_fr text not null,
 description_ar text not null default '', description_fr text not null default '',
 category text not null check(category in ('government','healthcare','banking','education','customer_service','other')),
 address text not null default '', active boolean not null default true,
 opening_hours jsonb not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.services (
 id uuid primary key default gen_random_uuid(), institution_id uuid not null references public.institutions,
 name_ar text not null,name_fr text not null, description_ar text not null default '', description_fr text not null default '',
 ticket_prefix text not null check(ticket_prefix ~ '^[A-Z]{1,4}$'), active boolean not null default true,
 default_service_duration_minutes int not null default 10 check(default_service_duration_minutes between 1 and 480),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(), unique(institution_id,id)
);
create table public.staff_assignments (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
 institution_id uuid not null references public.institutions,service_id uuid,
 staff_role text not null check(staff_role in ('employee','admin')),active boolean not null default true,
 created_at timestamptz not null default now(), check(staff_role='employee' or service_id is null),
 foreign key(institution_id,service_id) references public.services(institution_id,id),
 unique nulls not distinct(user_id,institution_id,service_id,staff_role)
);
create table public.queues (
 id uuid primary key default gen_random_uuid(), institution_id uuid not null,service_id uuid not null,
 foreign key(institution_id,service_id) references public.services(institution_id,id),
 name text not null,queue_date date not null default ((now() at time zone 'Africa/Nouakchott')::date),
 status text not null default 'open' check(status in ('open','paused','closed')),
 is_open boolean generated always as (status='open') stored,
 last_ticket_number int not null default 0 check(last_ticket_number>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(), unique(service_id,queue_date)
);
create table public.tickets (
 id uuid primary key default gen_random_uuid(),queue_id uuid not null references public.queues,
 user_id uuid not null references auth.users,number int not null check(number>0),display_number text not null,
 status text not null default 'waiting' check(status in ('waiting','called','serving','completed','skipped','cancelled')),
 assigned_employee_id uuid references auth.users,created_at timestamptz not null default now(),
 called_at timestamptz,service_started_at timestamptz,completed_at timestamptz,cancelled_at timestamptz,
 updated_at timestamptz not null default now(),unique(queue_id,number)
);
create unique index one_active_ticket on public.tickets(queue_id,user_id) where status in ('waiting','called','serving');
create unique index one_counter on public.tickets(queue_id) where status in ('called','serving');
create unique index one_employee_session on public.tickets(assigned_employee_id) where status in ('called','serving');
create index ticket_fifo on public.tickets(queue_id,status,number);
create index ticket_history on public.tickets(user_id,created_at desc);
create index queue_reporting on public.queues(institution_id,queue_date);
create table public.queue_events (
 id uuid primary key default gen_random_uuid(),queue_id uuid not null references public.queues,
 ticket_id uuid references public.tickets,actor_id uuid references auth.users,event_type text not null,created_at timestamptz not null default now()
);
create table public.queue_public_state (
 queue_id uuid primary key references public.queues,current_display_number text,waiting_count int not null,
 queue_status text not null,revision bigint not null,updated_at timestamptz not null
);
create function private.staff(i uuid,s uuid,admin_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.staff_assignments a where a.user_id=auth.uid() and a.active and a.institution_id=i
 and (a.staff_role='admin' or (not admin_only and (a.service_id is null or a.service_id=s))))
$$;
create function private.touch_row() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=clock_timestamp(); return new; end $$;
create trigger touch before update on public.profiles for each row execute function private.touch_row();
create trigger touch before update on public.institutions for each row execute function private.touch_row();
create trigger touch before update on public.services for each row execute function private.touch_row();
create trigger touch before update on public.queues for each row execute function private.touch_row();
create trigger touch before update on public.tickets for each row execute function private.touch_row();
alter table public.profiles enable row level security;
revoke all on public.profiles from public,anon,authenticated;
alter table public.institutions enable row level security;
revoke all on public.institutions from public,anon,authenticated;
alter table public.services enable row level security;
revoke all on public.services from public,anon,authenticated;
alter table public.queues enable row level security;
revoke all on public.queues from public,anon,authenticated;
alter table public.tickets enable row level security;
revoke all on public.tickets from public,anon,authenticated;
alter table public.queue_events enable row level security;
revoke all on public.queue_events from public,anon,authenticated;
alter table public.queue_public_state enable row level security;
revoke all on public.queue_public_state from public,anon,authenticated;
alter table public.staff_assignments enable row level security;
revoke all on public.staff_assignments from public,anon,authenticated;
revoke all on function private.create_profile(),private.touch_row(),private.staff(uuid,uuid,boolean) from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.staff(uuid,uuid,boolean) to authenticated;
grant select on public.institutions,public.services,public.queues,public.queue_public_state to anon,authenticated;
grant select on public.profiles,public.staff_assignments,public.tickets,public.queue_events to authenticated;
create policy own_profile on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
grant update(full_name,phone,preferred_language) on public.profiles to authenticated;
create policy browse on public.institutions for select using(active);
create policy browse on public.services for select using(active and exists(select from public.institutions i where i.id=institution_id and i.active));
create policy browse on public.queues for select using(true);
create policy browse on public.queue_public_state for select using(true);
create policy roster on public.staff_assignments for select to authenticated using(user_id=auth.uid() or private.staff(institution_id,null,true));
create policy read_ticket on public.tickets for select to authenticated using(user_id=auth.uid() or exists(select from public.queues q where q.id=queue_id and private.staff(q.institution_id,q.service_id)));
create policy read_audit on public.queue_events for select to authenticated using(exists(select from public.queues q where q.id=queue_id and private.staff(q.institution_id,null,true)));
create policy administer on public.institutions for all to authenticated using(private.staff(id,null,true)) with check(private.staff(id,null,true));
grant update(name_ar,name_fr,description_ar,description_fr,category,address,active,opening_hours) on public.institutions to authenticated;
create policy administer on public.services for all to authenticated using(private.staff(institution_id,null,true)) with check(private.staff(institution_id,null,true));
grant insert(institution_id,name_ar,name_fr,description_ar,description_fr,ticket_prefix,default_service_duration_minutes,active),
 update(name_ar,name_fr,description_ar,description_fr,ticket_prefix,default_service_duration_minutes,active) on public.services to authenticated;
create policy manage_staff on public.staff_assignments for all to authenticated using(staff_role='employee' and private.staff(institution_id,null,true))
 with check(staff_role='employee' and private.staff(institution_id,null,true));
grant insert(user_id,institution_id,service_id,staff_role,active),update(active) on public.staff_assignments to authenticated;
create policy own_service on public.services for select to authenticated using(private.staff(institution_id,id));
create policy assigned_institution on public.institutions for select to authenticated using(exists(select from public.staff_assignments a where a.institution_id=institutions.id and a.active and a.user_id=auth.uid()));
