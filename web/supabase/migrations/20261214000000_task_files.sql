-- File attachments (PDF, Word, Excel, ...) next to the links of a task (PRD v2 §12.13).
-- The file lives in the private Storage bucket "lampiran" under "<task_id>/<random>/<name>";
-- the task_links row points at it, so listing, logging and removal reuse the link rules.

alter table public.task_links
  alter column url drop not null,
  add column file_path text check (length(file_path) <= 400),
  add column size bigint check (size between 1 and 10485760),
  -- Either a link or a file; a file must sit in its own task's folder.
  add constraint link_or_file check (
    (url is null) <> (file_path is null)
    and (file_path is null or (size is not null and file_path like task_id::text || '/%'))
  );
grant insert (task_id, title, url, file_path, size) on public.task_links to authenticated;

-- 10 MB per file keeps the free 1 GB quota in reach; only office documents, images, text and zip.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (
  'lampiran', 'lampiran', false, 10485760, array[
    'application/pdf', 'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/csv',
    'application/zip', 'application/x-zip-compressed'
  ]
) on conflict (id) do nothing;

-- The task a stored object belongs to (its first folder), or null for a malformed name.
create function app.file_task(name text) returns bigint language sql immutable as $$
  select case when name ~ '^[0-9]{1,18}/' then split_part(name, '/', 1)::bigint end
$$;
grant execute on function app.file_task(text) to authenticated;

-- Same rules as links: whoever sees the task downloads; assignee or their leader uploads;
-- the uploader or the leader removes. No update policy, so a file is never overwritten.
create policy "lampiran read" on storage.objects for select to authenticated
  using (bucket_id = 'lampiran' and app.can_see(app.task_assignee(app.file_task(name))));
create policy "lampiran upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'lampiran'
              and (app.task_assignee(app.file_task(name)) = auth.uid() or app.can_assign(app.task_assignee(app.file_task(name)))));
create policy "lampiran remove" on storage.objects for delete to authenticated
  using (bucket_id = 'lampiran'
         and (owner_id = auth.uid()::text and app.can_see(app.task_assignee(app.file_task(name)))
              or app.can_assign(app.task_assignee(app.file_task(name)))));

-- Log files as "file", links as "link".
create or replace function app.log_link() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if tg_op = 'INSERT' then
    perform app.log('lampiran_ditambah', 'task', new.task_id, app.task_assignee(new.task_id),
                    jsonb_build_object('judul', new.title, 'jenis', case when new.file_path is null then 'link' else 'file' end));
    return new;
  end if;
  who := app.task_assignee(old.task_id);
  if who is not null then
    perform app.log('lampiran_dihapus', 'task', old.task_id, who, jsonb_build_object('judul', old.title));
  end if;
  return old;
end $$;

notify pgrst, 'reload schema';
