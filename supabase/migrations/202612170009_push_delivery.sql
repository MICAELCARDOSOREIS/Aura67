begin;
create schema if not exists aura_internal;
revoke all on schema aura_internal from public, anon, authenticated;
create table aura_internal.push_events(
  ticket uuid primary key default gen_random_uuid(),
  message_id uuid unique not null references public.messages(id) on delete cascade,
  expires timestamptz not null default now()+interval '5 minutes'
);
create table aura_internal.push_config(
  singleton boolean primary key default true check(singleton),
  endpoint text not null check(endpoint ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/push$')
);
revoke all on aura_internal.push_events,aura_internal.push_config from public,anon,authenticated;
create function public.claim_push(ticket uuid)
returns table(id uuid,endpoint text) language sql security definer set search_path='' as $$
  with event as (
    delete from aura_internal.push_events e where e.ticket=$1 and e.expires>now()
    returning message_id
  )
  select s.id,s.endpoint from public.push_subscriptions s
  join public.messages m on m.id in (select message_id from event)
  where s.user_id<>m.author and not (m.room=any(s.muted_rooms)) and (
    (m.room in ('geral','música','jogos') and exists(select from public.members u where u.user_id=s.user_id))
    or exists(select from public.channels c join public.roster r on r.space_id=c.space_id where c.id=m.room and r.user_id=s.user_id)
    or exists(select from public.contacts d where d.room=m.room and s.user_id in (d.sender,d.recipient))
  )
$$;
revoke all on function public.claim_push(uuid) from public,anon,authenticated;
grant execute on function public.claim_push(uuid) to service_role;
create function aura_internal.enqueue_push() returns trigger language plpgsql security definer set search_path='' as $$
declare destination text; token uuid;
begin
  select endpoint into destination from aura_internal.push_config;
  if destination is null or not exists(select from public.push_subscriptions where user_id<>new.author) then return new; end if;
  delete from aura_internal.push_events where expires<=now();
  insert into aura_internal.push_events(message_id) values(new.id) returning ticket into token;
  perform net.http_post(url:=destination,body:=jsonb_build_object('ticket',token),timeout_milliseconds:=30000);
  return new;
exception when others then
  raise warning 'Falha ao enfileirar notificação (%)',sqlstate;
  return new;
end $$;
revoke all on function aura_internal.enqueue_push() from public,anon,authenticated;
create trigger queue_push_after_insert after insert on public.messages for each row execute function aura_internal.enqueue_push();
commit;
