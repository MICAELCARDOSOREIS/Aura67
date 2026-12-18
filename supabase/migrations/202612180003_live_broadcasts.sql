begin;

create table public.live_broadcasts (
  room text primary key
    check (room in ('geral', 'música', 'jogos') or room ~ '^[0-9a-f-]{36}$'),
  host uuid not null references auth.users on delete cascade,
  input_uid text not null unique check (input_uid ~ '^[0-9a-f]{32}$'),
  playback_url text not null check (playback_url like 'https://%'),
  heartbeat_at timestamptz not null default now()
);

alter table public.live_broadcasts enable row level security;
revoke all on public.live_broadcasts from public, anon, authenticated;
grant select on public.live_broadcasts to authenticated;
grant insert(room, host, input_uid, playback_url, heartbeat_at)
  on public.live_broadcasts to authenticated;
grant update(heartbeat_at), delete on public.live_broadcasts to authenticated;

create policy read_live_broadcasts on public.live_broadcasts
  for select to authenticated
  using (
    host = (select auth.uid())
    or (
      (room in ('geral', 'música', 'jogos')
        and exists(select 1 from public.members m where m.user_id = auth.uid()))
      or room in (select c.id from public.channels c)
    )
  );

create policy create_live_broadcasts on public.live_broadcasts
  for insert to authenticated
  with check (
    host = (select auth.uid())
    and (
      (room in ('geral', 'música', 'jogos')
        and exists(select 1 from public.members m where m.user_id = auth.uid()))
      or room in (select c.id from public.channels c)
    )
  );

create policy heartbeat_live_broadcasts on public.live_broadcasts
  for update to authenticated
  using (host = (select auth.uid()))
  with check (host = (select auth.uid()));

create policy stop_live_broadcasts on public.live_broadcasts
  for delete to authenticated
  using (
    host = (select auth.uid())
    or (
      heartbeat_at < now() - interval '45 seconds'
      and (
        (room in ('geral', 'música', 'jogos')
          and exists(select 1 from public.members m where m.user_id = auth.uid()))
        or room in (select c.id from public.channels c)
      )
    )
  );

alter publication supabase_realtime add table public.live_broadcasts;

commit;
