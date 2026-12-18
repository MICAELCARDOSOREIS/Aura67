begin;

create table if not exists public.rate_limits (
  user_id uuid not null references auth.users on delete cascade,
  room text not null,
  window_start timestamptz not null default now(),
  hits integer not null default 1,
  primary key (user_id, room)
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;

create or replace function public.enforce_message_rate_limit()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  current_hits integer;
begin
  insert into public.rate_limits as limits(user_id, room, window_start, hits)
  values (new.author, new.room, statement_timestamp(), 1)
  on conflict (user_id, room) do update set
    (window_start, hits) = (
      select case when expired then excluded.window_start else limits.window_start end,
             case when expired then 1 else limits.hits + 1 end
      from (select excluded.window_start >= limits.window_start + interval '10 seconds' as expired) w
    )
  returning hits into current_hits;
  if current_hits > 15 then
    raise exception 'Limite de envio excedido. Aguarde alguns segundos.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Reenvios ignorados por ON CONFLICT não consomem a cota.
create trigger enforce_message_rate_limit_after_insert
  after insert on public.messages
  for each row execute function public.enforce_message_rate_limit();

commit;
