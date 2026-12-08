-- Task links: a URL + title attached to a task (e.g. a Google Drive / OneDrive document).
-- Only links for now; file uploads are still undecided.
create table public.task_links (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.tasks on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  -- http(s) only, so a "javascript:" link can never be stored and clicked.
  url text not null check (url ~* '^https?://[^\s]+$' and length(url) <= 2000),
  added_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now()
);
create index on public.task_links (task_id);
alter table public.task_links enable row level security;

create policy "read visible links" on public.task_links for select to authenticated
  using (app.can_see(app.task_assignee(task_id)));
-- The assignee, or a leader who may assign that person, adds links in their own name.
create policy "assignee or leader adds links" on public.task_links for insert to authenticated
  with check (added_by = auth.uid()
              and (app.task_assignee(task_id) = auth.uid() or app.can_assign(app.task_assignee(task_id))));
create policy "adder or leader removes links" on public.task_links for delete to authenticated
  using (added_by = auth.uid() and app.can_see(app.task_assignee(task_id)) or app.can_assign(app.task_assignee(task_id)));

-- No edits: remove and add again.
revoke insert, update on public.task_links from authenticated;
grant insert (task_id, title, url) on public.task_links to authenticated;

create function app.log_link() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if tg_op = 'INSERT' then
    perform app.log('lampiran_ditambah', 'task', new.task_id, app.task_assignee(new.task_id), jsonb_build_object('judul', new.title));
    return new;
  end if;
  who := app.task_assignee(old.task_id);
  -- Removed together with its task: the task deletion is already logged.
  if who is not null then
    perform app.log('lampiran_dihapus', 'task', old.task_id, who, jsonb_build_object('judul', old.title));
  end if;
  return old;
end $$;
create trigger log_link after insert or delete on public.task_links
  for each row execute function app.log_link();

notify pgrst, 'reload schema';
