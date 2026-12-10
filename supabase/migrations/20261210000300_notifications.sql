create table public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
 ticket_id uuid not null references public.tickets, message_key text not null, is_read boolean not null default false,
 created_at timestamptz not null default now(), unique(ticket_id,message_key)
);
create index notification_inbox on public.notifications(user_id,created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from public,anon,authenticated;
grant select,update(is_read) on public.notifications to authenticated;
create policy own_inbox on public.notifications for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create function private.notify_ticket() returns trigger language plpgsql set search_path='' as $$
begin
 if new.event_type in ('ticket_created','ticket_called','ticket_completed','ticket_cancelled','ticket_skipped') then
 insert into public.notifications(user_id,ticket_id,message_key)
 select user_id,id,new.event_type from public.tickets where id=new.ticket_id on conflict do nothing;
 end if;
 if new.ticket_id is not null then
 insert into public.notifications(user_id,ticket_id,message_key)
 select user_id,id,'turn_approaching' from public.tickets where queue_id=new.queue_id and status='waiting'
 order by number limit 1 on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function private.notify_ticket() from public,anon,authenticated;
create trigger ticket_notification after insert on public.queue_events for each row execute function private.notify_ticket();
alter publication supabase_realtime add table public.notifications;
