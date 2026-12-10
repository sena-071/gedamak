create function private.record_event(q uuid,t uuid,e text) returns void language plpgsql set search_path='' as $$
begin
 insert into public.queue_events(queue_id,ticket_id,event_type,actor_id) values(q,t,e,auth.uid());
 insert into public.queue_public_state as st(queue_id,current_display_number,waiting_count,queue_status,revision,updated_at)
 select q,(select display_number from public.tickets where queue_id=q and status in ('called','serving')),
 (select count(*) from public.tickets where queue_id=q and status='waiting'),status,1,clock_timestamp() from public.queues where id=q
 on conflict(queue_id) do update set current_display_number=excluded.current_display_number,waiting_count=excluded.waiting_count,
 queue_status=excluded.queue_status,revision=st.revision+1,updated_at=excluded.updated_at;
end $$;
revoke all on function private.record_event(uuid,uuid,text) from public,anon,authenticated;
create function public.daily_queue(p_service_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;svc public.services;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select * into svc from public.services where id=p_service_id and active for share;
 if not found or not exists(select from public.institutions where id=svc.institution_id and active for share) then raise sqlstate 'PT404' using message='unavailable_service'; end if;
 insert into public.queues(institution_id,service_id,name) values(svc.institution_id,svc.id,svc.name_fr)
 on conflict(service_id,queue_date) do nothing returning * into q;
 if found then perform private.record_event(q.id,null,'queue_opened');
 else select * into strict q from public.queues where service_id=svc.id and queue_date=(now() at time zone 'Africa/Nouakchott')::date; end if;
 return to_jsonb(q);
end $$;
revoke all on function public.daily_queue(uuid) from public,anon,authenticated;
grant execute on function public.daily_queue(uuid) to authenticated;
create function public.join_queue(p_queue_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;t public.tickets;svc public.services;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select * into q from public.queues where id=p_queue_id for update;
 if not found then raise sqlstate 'PT404' using message='queue_missing'; end if;
 select * into t from public.tickets where queue_id=q.id and user_id=auth.uid() and status in ('waiting','called','serving');
 if found then return to_jsonb(t); end if;
 if q.status<>'open' then raise sqlstate 'PT409' using message='queue_unavailable'; end if;
 select * into svc from public.services where id=q.service_id and active for share;
 if not found or q.queue_date<>(now() at time zone 'Africa/Nouakchott')::date or not exists(select from public.institutions where id=q.institution_id and active for share)
 then raise sqlstate 'PT409' using message='queue_unavailable'; end if;
 update public.queues set last_ticket_number=last_ticket_number+1 where id=q.id returning * into q;
 insert into public.tickets(queue_id,user_id,number,display_number) values(q.id,auth.uid(),q.last_ticket_number,
 svc.ticket_prefix||'-'||lpad(q.last_ticket_number::text,greatest(3,length(q.last_ticket_number::text)),'0')) returning * into t;
 perform private.record_event(q.id,t.id,'ticket_created'); return to_jsonb(t);
end $$;
revoke all on function public.join_queue(uuid) from public,anon,authenticated;
grant execute on function public.join_queue(uuid) to authenticated;
create function public.call_next(p_queue_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;t public.tickets;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select * into q from public.queues where id=p_queue_id for update;
 if not found then raise sqlstate 'PT404' using message='queue_missing'; end if; if not private.staff(q.institution_id,q.service_id) then raise sqlstate 'PT403' using message='assignment_required'; end if; if q.status<>'open' then raise sqlstate 'PT409' using message='queue_unavailable'; end if;
 select * into t from public.tickets where queue_id=q.id and status in ('called','serving');
 if found then return to_jsonb(t); end if;
 select * into t from public.tickets where queue_id=q.id and status='waiting' order by number limit 1 for update;
 if not found then return null; end if;
 begin
 update public.tickets set status='called',called_at=clock_timestamp(),assigned_employee_id=auth.uid() where id=t.id returning * into t;
 exception when unique_violation then raise sqlstate 'PT409' using message='employee_busy'; end;
 perform private.record_event(q.id,t.id,'ticket_called'); return to_jsonb(t);
end $$;
revoke all on function public.call_next(uuid) from public,anon,authenticated;
grant execute on function public.call_next(uuid) to authenticated;
create function public.cancel_ticket(p_ticket_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;t public.tickets;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select qu.* into q from public.queues qu join public.tickets ti on ti.queue_id=qu.id where ti.id=p_ticket_id
 and ti.user_id=auth.uid() for update of qu;
 if not found then raise sqlstate 'PT404' using message='ticket_missing'; end if;
 select * into strict t from public.tickets where id=p_ticket_id;
 if t.status='cancelled' then return to_jsonb(t); end if;
 if t.status<>'waiting' then raise sqlstate 'PT409' using message='invalid_transition'; end if;
 update public.tickets set status='cancelled',cancelled_at=clock_timestamp() where id=t.id returning * into t;
 perform private.record_event(q.id,t.id,'ticket_cancelled'); return to_jsonb(t);
end $$;
revoke all on function public.cancel_ticket(uuid) from public,anon,authenticated;
grant execute on function public.cancel_ticket(uuid) to authenticated;
create function public.start_service(p_ticket_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;t public.tickets;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select qu.* into q from public.queues qu join public.tickets ti on ti.queue_id=qu.id where ti.id=p_ticket_id
 and private.staff(qu.institution_id,qu.service_id) for update of qu;
 if not found then raise sqlstate 'PT404' using message='ticket_missing'; end if;
 select * into strict t from public.tickets where id=p_ticket_id;
 if t.status='serving' then return to_jsonb(t); end if;
 if t.status<>'called' then raise sqlstate 'PT409' using message='invalid_transition'; end if;
 update public.tickets set status='serving',service_started_at=clock_timestamp() where id=t.id returning * into t;
 perform private.record_event(q.id,t.id,'service_started'); return to_jsonb(t);
end $$;
revoke all on function public.start_service(uuid) from public,anon,authenticated;
grant execute on function public.start_service(uuid) to authenticated;
create function public.complete_ticket(p_ticket_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;t public.tickets;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select qu.* into q from public.queues qu join public.tickets ti on ti.queue_id=qu.id where ti.id=p_ticket_id
 and private.staff(qu.institution_id,qu.service_id) for update of qu;
 if not found then raise sqlstate 'PT404' using message='ticket_missing'; end if;
 select * into strict t from public.tickets where id=p_ticket_id;
 if t.status='completed' then return to_jsonb(t); end if;
 if t.status<>'serving' then raise sqlstate 'PT409' using message='invalid_transition'; end if;
 update public.tickets set status='completed',completed_at=clock_timestamp() where id=t.id returning * into t;
 perform private.record_event(q.id,t.id,'ticket_completed'); return to_jsonb(t);
end $$;
revoke all on function public.complete_ticket(uuid) from public,anon,authenticated;
grant execute on function public.complete_ticket(uuid) to authenticated;
create function public.skip_ticket(p_ticket_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;t public.tickets;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select qu.* into q from public.queues qu join public.tickets ti on ti.queue_id=qu.id where ti.id=p_ticket_id
 and private.staff(qu.institution_id,qu.service_id) for update of qu;
 if not found then raise sqlstate 'PT404' using message='ticket_missing'; end if;
 select * into strict t from public.tickets where id=p_ticket_id;
 if t.status='skipped' then return to_jsonb(t); end if;
 if t.status<>'called' then raise sqlstate 'PT409' using message='invalid_transition'; end if;
 update public.tickets set status='skipped' where id=t.id returning * into t;
 perform private.record_event(q.id,t.id,'ticket_skipped'); return to_jsonb(t);
end $$;
revoke all on function public.skip_ticket(uuid) from public,anon,authenticated;
grant execute on function public.skip_ticket(uuid) to authenticated;
create function public.serve_next(p_queue_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 result:=public.call_next(p_queue_id);
 if result->>'status'='called' then return public.start_service((result->>'id')::uuid); end if; return result;
end $$;
revoke all on function public.serve_next(uuid) from public,anon,authenticated;
grant execute on function public.serve_next(uuid) to authenticated;
create function public.set_queue_status(p_queue_id uuid,p_status text) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q public.queues;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select * into q from public.queues where id=p_queue_id for update;
 if not found then raise sqlstate 'PT404' using message='queue_missing'; end if;
 if not private.staff(q.institution_id,null,true) then raise sqlstate 'PT403' using message='admin_required'; end if;
 if p_status is null or p_status not in ('open','paused','closed') then raise sqlstate 'PT400' using message='invalid_status'; end if;
 if q.status<>p_status then
 update public.queues set status=p_status where id=q.id returning * into q;
 perform private.record_event(q.id,null,'queue_'||case when p_status='open' then 'opened' else p_status end); end if; return to_jsonb(q);
end $$;
revoke all on function public.set_queue_status(uuid,text) from public,anon,authenticated;
grant execute on function public.set_queue_status(uuid,text) to authenticated;
create function public.ticket_position(p_ticket_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 t public.tickets;q public.queues;st public.queue_public_state; ahead int; minutes numeric;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select * into t from public.tickets where id=p_ticket_id and user_id=auth.uid();
 if not found then raise sqlstate 'PT404' using message='ticket_missing'; end if;
 select * into strict q from public.queues where id=t.queue_id;
 select * into strict st from public.queue_public_state where queue_id=q.id;
 select count(*) into ahead from public.tickets where queue_id=q.id and status='waiting' and number<t.number and t.status='waiting';
 select coalesce((select avg(d) from (select extract(epoch from (ti.completed_at-ti.service_started_at))/60 as d
 from public.tickets ti join public.queues qu on qu.id=ti.queue_id where qu.service_id=q.service_id and ti.status='completed'
 and ti.completed_at>ti.service_started_at order by ti.completed_at desc limit 20) history),s.default_service_duration_minutes)
 into minutes from public.services s where s.id=q.service_id;
 return jsonb_build_object('ticket',to_jsonb(t),'waiting_ahead',ahead,'current_display_number',st.current_display_number,
 'queue_status',q.status,'updated_at',st.updated_at,'estimated_minutes',case when t.status in ('called','serving') then 0
 when t.status='waiting' and q.status='open' then ceil((ahead+(st.current_display_number is not null)::int)*greatest(1,minutes))::bigint end);
end $$;
revoke all on function public.ticket_position(uuid) from public,anon,authenticated;
grant execute on function public.ticket_position(uuid) to authenticated;
create function public.queue_stats(p_queue_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 q public.queues;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 select * into q from public.queues where id=p_queue_id;
 if not found then raise sqlstate 'PT404' using message='queue_missing'; end if; if not private.staff(q.institution_id,q.service_id) then raise sqlstate 'PT403' using message='assignment_required'; end if;
 return (select jsonb_build_object('total',count(*),'waiting',count(*) filter(where status='waiting'),
'called',count(*) filter(where status='called'),
'serving',count(*) filter(where status='serving'),
'completed',count(*) filter(where status='completed'),
'skipped',count(*) filter(where status='skipped'),
'cancelled',count(*) filter(where status='cancelled'),
 'average_wait_minutes',avg(extract(epoch from(called_at-created_at))/60),'average_service_minutes',avg(extract(epoch from(completed_at-service_started_at))/60)) from public.tickets where queue_id=q.id);
end $$;
revoke all on function public.queue_stats(uuid) from public,anon,authenticated;
grant execute on function public.queue_stats(uuid) to authenticated;
create function public.institution_stats(p_institution_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 result jsonb;
begin
 if auth.uid() is null then raise sqlstate 'PT401' using message='authentication_required'; end if;
 if not private.staff(p_institution_id,null,true) then raise sqlstate 'PT403' using message='admin_required'; end if;
 with daily as (select * from public.queues where institution_id=p_institution_id and queue_date=(now() at time zone 'Africa/Nouakchott')::date),
 tickets as (select t.* from public.tickets t join daily q on q.id=t.queue_id)
 select jsonb_build_object('total',count(*),'waiting',count(*) filter(where status='waiting'),
'called',count(*) filter(where status='called'),
'serving',count(*) filter(where status='serving'),
'completed',count(*) filter(where status='completed'),
'skipped',count(*) filter(where status='skipped'),
'cancelled',count(*) filter(where status='cancelled'),
 'average_wait_minutes',avg(extract(epoch from(called_at-created_at))/60),'average_service_minutes',avg(extract(epoch from(completed_at-service_started_at))/60),
 'by_service',coalesce((select jsonb_object_agg(service_id,public.queue_stats(id)) from daily),'{}'),
 'by_hour',coalesce((select jsonb_object_agg(hour,n) from (select extract(hour from created_at at time zone 'Africa/Nouakchott')::int as hour,count(*) n from tickets group by 1) h),'{}'))
 into result from tickets; return result;
end $$;
revoke all on function public.institution_stats(uuid) from public,anon,authenticated;
grant execute on function public.institution_stats(uuid) to authenticated;
alter publication supabase_realtime add table public.queues,public.queue_public_state,public.tickets;
