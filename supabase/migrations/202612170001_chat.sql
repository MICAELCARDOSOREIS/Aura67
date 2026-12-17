begin;
create table public.members (
 user_id uuid primary key references auth.users on delete cascade
);
create table public.messages (
 id uuid primary key,
 room text not null check(room in ('geral','música','jogos')),
 body text not null check(length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
 author uuid not null default auth.uid() references auth.users on delete cascade,
 created timestamptz not null default now()
);
create index messages_history on public.messages(room,created desc,id desc);
alter table public.members enable row level security;
alter table public.messages enable row level security;
revoke all on public.messages,public.members from public,anon,authenticated;
grant select on public.members,public.messages to authenticated;
grant insert(id,room,body) on public.messages to authenticated;
create policy own_membership on public.members for select to authenticated using(user_id=(select auth.uid()));
create policy read_messages on public.messages for select to authenticated using(exists(select 1 from public.members where user_id=(select auth.uid())));
create policy write_messages on public.messages for insert to authenticated with check(author=(select auth.uid()) and exists(select 1 from public.members where user_id=(select auth.uid())));
alter publication supabase_realtime add table public.messages;
commit;
