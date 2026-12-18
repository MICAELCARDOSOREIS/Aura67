begin;
alter table public.profiles add column photo text check(length(photo)<=64000 and photo like 'data:image/jpeg;base64,%'),
 add column presence text check(presence in ('Online','Ausente','Ocupado','Invisível')), add column seen timestamptz;
grant insert(photo,presence,seen),update(photo,presence,seen) on public.profiles to authenticated;
alter table public.messages add column edited boolean default false, add column reactions jsonb not null default '{}';
create function public.change_message(mid uuid, replacement text default null, emoji text default null)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); msg public.messages;
begin
 select * into msg from public.messages where id=mid for update;
 if actor is null or msg.id is null or not (
 (msg.room in ('geral','música','jogos') and exists(select from public.members where user_id=actor))
 or exists(select from public.channels c join public.roster r on r.space_id=c.space_id where c.id=msg.room and r.user_id=actor)
 or exists(select from public.contacts where room=msg.room and actor in(sender,recipient))
 ) then raise exception 'Sem acesso'; end if;
 if replacement is not null and msg.author=actor then
 update public.messages set body=trim(replacement),edited=true where id=mid;
 elsif emoji in ('👍','❤️','😂') then
 update public.messages set reactions=case when reactions->>actor::text=emoji then reactions-actor::text else reactions||jsonb_build_object(actor::text,emoji) end where id=mid;
 else raise exception 'Alteração inválida'; end if;
end $$;
revoke all on function public.change_message(uuid,text,text) from public,anon;
grant execute on function public.change_message(uuid,text,text) to authenticated;
commit;
