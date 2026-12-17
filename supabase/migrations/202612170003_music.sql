begin;
create table public.music(
 room text primary key,
 videos text[] not null default '{}',
 started timestamptz,
 revision integer not null default 0
);
alter table public.music enable row level security;
revoke all on public.music from public,anon,authenticated;
grant select on public.music to authenticated;
create policy listen on public.music for select to authenticated using(
 (room in ('geral','música','jogos') and exists(select from public.members)) or room in(select id from public.channels)
);
create function public.playlist(channel_id text, video text default null, expected integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); current_list public.music%rowtype;
begin
 if actor is null or not (
 (channel_id in ('geral','música','jogos') and exists(select from public.members where user_id=actor))
 or exists(select from public.channels c join public.roster r on r.space_id=c.space_id where c.id=channel_id and r.user_id=actor)
 or exists(select from public.contacts where room=channel_id and actor in(sender,recipient))
 ) or channel_id is null then raise exception 'Acesso negado'; end if;
 insert into public.music(room) values(channel_id) on conflict do nothing;
 select * into current_list from public.music where room=channel_id for update;
 if video is not null then
  if video !~ '^[a-zA-Z0-9_-]{11}$' or cardinality(current_list.videos)>=50 then raise exception 'Vídeo inválido ou fila cheia';end if;
  update public.music set videos=array_append(videos,video),started=coalesce(started,now()) where room=channel_id;
 elsif expected=current_list.revision and cardinality(current_list.videos)>0 then
  update public.music set videos=videos[2:],started=case when cardinality(videos)>1 then now() end,revision=revision+1 where room=channel_id;
 end if;
end $$;
revoke all on function public.playlist(text,text,integer) from public,anon;
grant execute on function public.playlist(text,text,integer) to authenticated;
alter publication supabase_realtime add table public.music;
commit;
