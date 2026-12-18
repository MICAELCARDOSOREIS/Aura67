begin;

alter table public.roster
  add column if not exists role text not null default 'member'
  check (role in ('owner', 'admin', 'moderator', 'member'));

update public.roster r
set role = 'owner'
from public.spaces s
where r.space_id = s.id and r.user_id = s.owner_id;

create or replace function public.member_role(sid uuid)
returns text language sql security definer stable set search_path='' as $$
  select r.role
  from public.roster r
  where r.space_id = sid and r.user_id = auth.uid()
$$;

revoke all on function public.member_role(uuid) from public, anon;
grant execute on function public.member_role(uuid) to authenticated;

drop policy if exists own_roster on public.roster;
create policy space_roster on public.roster
  for select to authenticated
  using (public.member_role(space_id) is not null);

drop policy if exists known_profiles on public.profiles;
create policy known_profiles on public.profiles
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists(
      select 1 from public.contacts c
      where profiles.user_id in (c.sender, c.recipient)
        and auth.uid() in (c.sender, c.recipient)
    )
    or exists(
      select 1 from public.roster r
      where r.user_id = profiles.user_id
        and public.member_role(r.space_id) is not null
    )
  );

create or replace function public.manage_space(operation text, label text default '', target uuid default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid uuid; result text; actor_role text;
begin
  if actor is null then raise exception 'Sessão inválida'; end if;
  case operation
  when 'create' then
    insert into public.spaces(name,owner_id) values(trim(label),actor) returning id into sid;
    insert into public.roster(space_id,user_id,role) values(sid,actor,'owner');
    insert into public.channels(space_id,name) values(sid,'geral');
    return sid::text;
  when 'channel','invite' then
    select r.role into actor_role from public.roster r
    where r.space_id = target and r.user_id = actor for share;
    if actor_role is null or actor_role not in ('owner', 'admin') then raise exception 'Acesso negado'; end if;
    if operation='channel' then
      insert into public.channels(space_id,name) values(target,trim(label)) returning id into result;
    else
      insert into public.passes(space_id) values(target) returning token::text into result;
    end if;
  when 'join' then
    delete from public.passes where token=target and expires>now() returning space_id into sid;
    if sid is null then raise exception 'Convite inválido'; end if;
    insert into public.roster(space_id,user_id,role) values(sid,actor,'member') on conflict do nothing;
    return sid::text;
  when 'request' then
    insert into public.contacts(sender,recipient) values(actor,target);
  when 'accept' then
    perform from public.contacts where recipient=actor and sender=target and room is null for update;
    if not found then raise exception 'Pedido inválido'; end if;
    insert into public.channels(name) values('Privado') returning id into result;
    update public.contacts set room=result where recipient=actor and sender=target;
  when 'decline' then
    delete from public.contacts where recipient=actor and sender=target and room is null;
  else raise exception 'Operação inválida';
  end case;
  return result;
end $$;

create or replace function public.set_member_role(space_id uuid, member_id uuid, next_role text)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  actor_role text;
  target_role text;
begin
  if actor is null then raise exception 'Sessão inválida'; end if;
  if next_role is null or next_role not in ('admin', 'moderator', 'member') then
    raise exception 'Cargo inválido';
  end if;
  perform 1 from public.roster r
    where r.space_id = set_member_role.space_id and r.user_id in (actor, member_id)
    order by r.user_id for update;
  actor_role := public.member_role(space_id);
  select r.role into target_role from public.roster r
    where r.space_id = set_member_role.space_id and r.user_id = member_id;
  if actor_role is null or target_role is null then
    raise exception 'Acesso negado';
  end if;
  if target_role = 'owner' then
    raise exception 'Não é possível alterar o proprietário';
  end if;
  if actor_role = 'owner' then
    update public.roster r set role = next_role
    where r.space_id = set_member_role.space_id and r.user_id = set_member_role.member_id;
  elsif actor_role = 'admin' and target_role <> 'admin' and next_role <> 'admin' then
    update public.roster r set role = next_role
    where r.space_id = set_member_role.space_id and r.user_id = set_member_role.member_id;
  else
    raise exception 'Permissão insuficiente';
  end if;
end $$;

revoke all on function public.set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;

create or replace function public.delete_message(message_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  msg_author uuid;
  msg_room text;
  sid uuid;
  actor_role text;
begin
  if actor is null then raise exception 'Sessão inválida'; end if;
  select author, room into msg_author, msg_room
  from public.messages
  where id = message_id;
  if msg_room is null then raise exception 'Mensagem não encontrada'; end if;
  if msg_author = actor then
    delete from public.messages where id = message_id;
    return;
  end if;
  select space_id into sid from public.channels where id = msg_room;
  if sid is not null then
    select r.role into actor_role from public.roster r
      where r.space_id = sid and r.user_id = actor for share;
    if actor_role in ('owner', 'admin', 'moderator') then
      delete from public.messages where id = message_id;
      return;
    end if;
  end if;
  raise exception 'Permissão insuficiente';
end $$;

revoke all on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;

commit;
