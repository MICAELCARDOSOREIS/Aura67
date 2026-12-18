begin;

alter table public.channels
  add column kind text not null default 'text'
    check (kind in ('text', 'voice')),
  add column topic text check (topic is null or length(trim(topic)) <= 120);

alter table public.passes
  add column max_uses integer,
  add column uses integer not null default 0 check (uses >= 0);
alter table public.passes alter column expires drop not null;
update public.passes set max_uses = 1;
alter table public.passes
  add constraint pass_max_uses check (max_uses is null or max_uses between 1 and 1000);

create or replace function public.create_channel(
  target_space_id uuid,
  channel_name text,
  channel_kind text default 'text',
  channel_topic text default null
)
returns text language plpgsql security definer set search_path='' as $$
declare actor_role text; result text;
begin
  if auth.uid() is null then raise exception 'Sessão inválida'; end if;
  select r.role into actor_role from public.roster r
    where r.space_id = target_space_id and r.user_id = auth.uid() for share;
  if actor_role is null or actor_role not in ('owner', 'admin') then
    raise exception 'Acesso negado';
  end if;
  if channel_kind not in ('text', 'voice') then raise exception 'Tipo de canal inválido'; end if;
  insert into public.channels(space_id, name, kind, topic)
    values(target_space_id, trim(channel_name), channel_kind, nullif(trim(channel_topic), ''))
    returning id into result;
  return result;
end $$;

create or replace function public.create_invite(
  target_space_id uuid,
  invite_max_uses integer default null,
  invite_expires_in_hours integer default null
)
returns text language plpgsql security definer set search_path='' as $$
declare actor_role text; result text; expiry timestamptz;
begin
  if auth.uid() is null then raise exception 'Sessão inválida'; end if;
  select r.role into actor_role from public.roster r
    where r.space_id = target_space_id and r.user_id = auth.uid() for share;
  if actor_role is null or actor_role not in ('owner', 'admin') then
    raise exception 'Acesso negado';
  end if;
  if invite_max_uses is not null and invite_max_uses not between 1 and 1000 then
    raise exception 'Limite de usos inválido';
  end if;
  if invite_expires_in_hours is not null and invite_expires_in_hours not between 1 and 8760 then
    raise exception 'Validade inválida';
  end if;
  if invite_expires_in_hours is not null then
    expiry := now() + make_interval(hours => invite_expires_in_hours);
  end if;
  insert into public.passes(space_id, max_uses, expires)
    values(target_space_id, invite_max_uses, expiry)
    returning token::text into result;
  return result;
end $$;

create or replace function public.join_space(invite_token uuid)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); sid uuid;
begin
  if actor is null then raise exception 'Sessão inválida'; end if;
  select p.space_id into sid from public.passes p
    where p.token = invite_token
      and (p.expires is null or p.expires > now())
      and (p.max_uses is null or p.uses < p.max_uses)
    for update;
  if sid is null then raise exception 'Convite inválido'; end if;
  if exists(select 1 from public.roster r where r.space_id = sid and r.user_id = actor) then
    return sid::text;
  end if;
  update public.passes set uses = uses + 1 where token = invite_token;
  insert into public.roster(space_id, user_id, role)
    values(sid, actor, 'member') on conflict do nothing;
  return sid::text;
end $$;

create or replace function public.manage_community(
  operation text,
  space_id uuid,
  community_name text default ''
)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); actor_role text; owner_id uuid;
begin
  if actor is null then raise exception 'Sessão inválida'; end if;
  select s.owner_id, r.role into owner_id, actor_role
    from public.spaces s left join public.roster r
      on r.space_id = s.id and r.user_id = actor
    where s.id = manage_community.space_id for update of s;
  if owner_id is null then raise exception 'Comunidade não encontrada'; end if;
  if operation = 'rename' then
    if actor_role is null or actor_role not in ('owner', 'admin') then
      raise exception 'Acesso negado';
    end if;
    update public.spaces set name = trim(community_name) where id = manage_community.space_id;
  elsif operation = 'leave' then
    if actor_role is null then raise exception 'Acesso negado'; end if;
    if actor_role = 'owner' then raise exception 'O proprietário não pode sair sem transferir a propriedade'; end if;
    delete from public.roster r
      where r.space_id = manage_community.space_id and r.user_id = actor;
  elsif operation = 'delete' then
    if owner_id <> actor then raise exception 'Somente o proprietário pode excluir a comunidade'; end if;
    delete from public.messages where room in (
      select c.id from public.channels c where c.space_id = manage_community.space_id
    );
    delete from public.spaces where id = manage_community.space_id;
  else
    raise exception 'Operação inválida';
  end if;
  return manage_community.space_id::text;
end $$;

create or replace function public.search_profiles(search_text text)
returns table(user_id uuid, nickname text, username text)
language plpgsql stable security definer set search_path='' as $$
declare term text := lower(trim(regexp_replace(search_text, '^@', '')));
begin
  if auth.uid() is null then raise exception 'Sessão inválida'; end if;
  if length(term) < 2 or length(term) > 32 then return; end if;
  return query
    select u.id,
      coalesce(p.nickname, split_part(u.email, '@', 1))::text,
      lower(split_part(u.email, '@', 1))::text
    from auth.users u
      left join public.profiles p on p.user_id = u.id
    where u.id <> auth.uid()
      and (
        position(term in lower(split_part(u.email, '@', 1))) = 1
        or position(term in lower(coalesce(p.nickname, ''))) > 0
      )
    order by
      (lower(split_part(u.email, '@', 1)) = term) desc,
      lower(split_part(u.email, '@', 1))
    limit 20;
end $$;

create or replace function public.manage_space(operation text, label text default '', target uuid default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); sid uuid; result text;
begin
  if actor is null then raise exception 'Sessão inválida'; end if;
  case operation
  when 'create' then
    insert into public.spaces(name,owner_id) values(trim(label),actor) returning id into sid;
    insert into public.roster(space_id,user_id,role) values(sid,actor,'owner');
    insert into public.channels(space_id,name,kind) values(sid,'geral','text');
    return sid::text;
  when 'channel' then
    return public.create_channel(target, label, 'text', null);
  when 'invite' then
    return public.create_invite(target, null, null);
  when 'join' then
    return public.join_space(target);
  when 'request' then
    insert into public.contacts(sender,recipient) values(actor,target);
  when 'accept' then
    perform from public.contacts where recipient=actor and sender=target and room is null for update;
    if not found then raise exception 'Pedido inválido'; end if;
    insert into public.channels(name,kind) values('Privado','text') returning id into result;
    update public.contacts set room=result where recipient=actor and sender=target;
  when 'decline' then
    delete from public.contacts where recipient=actor and sender=target and room is null;
  else raise exception 'Operação inválida';
  end case;
  return result;
end $$;

revoke all on function public.create_channel(uuid,text,text,text) from public, anon;
revoke all on function public.create_invite(uuid,integer,integer) from public, anon;
revoke all on function public.join_space(uuid) from public, anon;
revoke all on function public.manage_community(text,uuid,text) from public, anon;
revoke all on function public.search_profiles(text) from public, anon;
grant execute on function public.create_channel(uuid,text,text,text) to authenticated;
grant execute on function public.create_invite(uuid,integer,integer) to authenticated;
grant execute on function public.join_space(uuid) to authenticated;
grant execute on function public.manage_community(text,uuid,text) to authenticated;
grant execute on function public.search_profiles(text) to authenticated;
revoke all on function public.manage_space(text,text,uuid) from public, anon;
grant execute on function public.manage_space(text,text,uuid) to authenticated;

alter publication supabase_realtime add table public.spaces, public.roster;

commit;
