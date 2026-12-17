begin;
create table public.spaces(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 48),
 owner_id uuid not null references auth.users on delete cascade
);
create table public.roster(
 space_id uuid references public.spaces on delete cascade,
 user_id uuid references auth.users on delete cascade,
 primary key(space_id,user_id)
);
create index roster_by_user on public.roster(user_id);
create table public.channels(
 id text primary key default gen_random_uuid()::text,
 space_id uuid references public.spaces on delete cascade,
 name text not null check(length(trim(name)) between 1 and 32),
 unique(space_id,name)
);
create table public.passes(
 token uuid primary key default gen_random_uuid(),
 space_id uuid not null references public.spaces on delete cascade,
 expires timestamptz not null default now()+interval '24 hours'
);
create table public.profiles(
 user_id uuid primary key default auth.uid() references auth.users on delete cascade,
 nickname text not null check(length(trim(nickname)) between 1 and 32)
);
create table public.contacts(
 sender uuid not null references auth.users on delete cascade,
 recipient uuid not null references auth.users on delete cascade,
 room text unique references public.channels on delete cascade,
 check(sender<>recipient), primary key(sender,recipient)
);
create unique index contact_pair on public.contacts(least(sender,recipient),greatest(sender,recipient));
alter table public.spaces enable row level security;
alter table public.roster enable row level security;
alter table public.channels enable row level security;
alter table public.passes enable row level security;
alter table public.profiles enable row level security;
alter table public.contacts enable row level security;
revoke all on public.spaces,public.roster,public.channels,public.passes,public.contacts,public.profiles from public,anon,authenticated;
grant select on public.spaces,public.roster,public.channels,public.contacts,public.profiles to authenticated;
grant insert(user_id,nickname),update(nickname,user_id) on public.profiles to authenticated;
create policy self_profile on public.profiles for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own_contact on public.contacts for select to authenticated using(auth.uid() in (sender,recipient));
create policy known_profiles on public.profiles for select to authenticated using(exists(select from public.contacts c where profiles.user_id in(c.sender,c.recipient)));
create policy own_roster on public.roster for select to authenticated using(user_id=auth.uid());
create policy visible_spaces on public.spaces for select to authenticated using(id in(select space_id from public.roster));
create policy visible_channels on public.channels for select to authenticated using(
 space_id in(select space_id from public.roster) or id in(select room from public.contacts)
);
alter table public.messages drop constraint messages_room_check;
drop policy read_messages on public.messages;
drop policy write_messages on public.messages;
create policy read_room on public.messages for select to authenticated using(
 (room in ('geral','música','jogos') and exists(select from public.members)) or room in(select id from public.channels)
);
create policy send_room on public.messages for insert to authenticated with check(
 author=auth.uid() and ((room in ('geral','música','jogos') and exists(select from public.members)) or room in(select id from public.channels))
);
create function public.manage_space(operation text, label text default '', target uuid default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid uuid; result text;
begin
 if actor is null then raise exception 'Sessão inválida'; end if;
 case operation
 when 'create' then
  insert into public.spaces(name,owner_id) values(trim(label),actor) returning id into sid;
  insert into public.roster values(sid,actor);
  insert into public.channels(space_id,name) values(sid,'geral');
  return sid::text;
 when 'channel','invite' then
  if not exists(select from public.spaces where id=target and owner_id=actor) then raise exception 'Acesso negado'; end if;
  if operation='channel' then
   insert into public.channels(space_id,name) values(target,trim(label)) returning id into result;
  else
   insert into public.passes(space_id) values(target) returning token::text into result;
  end if;
 when 'join' then
  delete from public.passes where token=target and expires>now() returning space_id into sid;
  if sid is null then raise exception 'Convite inválido'; end if;
  insert into public.roster values(sid,actor);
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
revoke all on function public.manage_space(text,text,uuid) from public,anon;
grant execute on function public.manage_space(text,text,uuid) to authenticated;
alter publication supabase_realtime add table public.contacts,public.channels;
commit;
