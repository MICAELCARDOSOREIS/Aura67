begin;

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages on delete cascade,
  room text not null,
  uploader uuid not null default auth.uid() references auth.users on delete cascade,
  object_key text not null unique,
  filename text not null check (length(trim(filename)) between 1 and 180),
  mime_type text not null check (
    mime_type in (
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'text/plain'
    )
  ),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created timestamptz not null default now()
);

create index if not exists attachments_by_room on public.attachments(room, created desc);
alter table public.attachments enable row level security;

revoke all on public.attachments from public, anon, authenticated;
grant select on public.attachments to authenticated;
grant insert(id, message_id, room, object_key, filename, mime_type, size_bytes)
  on public.attachments to authenticated;

create policy read_attachments on public.attachments
  for select to authenticated
  using (
    (room in ('geral', 'música', 'jogos') and exists(select 1 from public.members where user_id = auth.uid()))
    or room in (select id from public.channels)
  );

create policy write_attachments on public.attachments
  for insert to authenticated
  with check (
    uploader = auth.uid()
    and starts_with(object_key, room || '/' || auth.uid()::text || '/')
    and exists (select 1 from public.messages m
      where m.id = attachments.message_id and m.room = attachments.room
        and m.author = auth.uid())
    and (
      (room in ('geral', 'música', 'jogos') and exists(select 1 from public.members where user_id = auth.uid()))
      or room in (select id from public.channels)
    )
  );

create function public.send_attachment(
  msg_id uuid, channel_id text, label text, storage_key text,
  file_name text, content_type text, bytes integer
) returns void language plpgsql security invoker set search_path='' as $$
begin
  insert into public.messages(id,room,body) values(msg_id,channel_id,label);
  insert into public.attachments(message_id,room,object_key,filename,mime_type,size_bytes)
    values(msg_id,channel_id,storage_key,file_name,content_type,bytes);
end $$;
revoke all on function public.send_attachment(uuid,text,text,text,text,text,integer) from public, anon;
grant execute on function public.send_attachment(uuid,text,text,text,text,text,integer) to authenticated;

commit;
