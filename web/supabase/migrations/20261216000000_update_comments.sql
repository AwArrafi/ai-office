-- Comments on a progress update, between the task's assignee and their leaders. PRD §12.14.
create table public.update_comments (
  id bigint generated always as identity primary key,
  update_id bigint not null references public.task_updates on delete cascade,
  author uuid not null default auth.uid() references public.profiles,
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.update_comments (update_id);
alter table public.update_comments enable row level security;

create function app.update_assignee(upd bigint) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.assignee from public.task_updates u join public.tasks t on t.id = u.task_id where u.id = upd
$$;
grant execute on function app.update_assignee to authenticated;

-- Whoever may see the task reads its comments.
create policy "read visible comments" on public.update_comments for select to authenticated
  using (app.can_see(app.update_assignee(update_id)));
-- The assignee, or a leader who may assign that person, writes in their own name.
create policy "assignee or leader comments" on public.update_comments for insert to authenticated
  with check (author = auth.uid()
              and (app.update_assignee(update_id) = auth.uid() or app.can_assign(app.update_assignee(update_id))));
create policy "author removes own comment" on public.update_comments for delete to authenticated
  using (author = auth.uid() and app.can_see(app.update_assignee(update_id)));

-- No edits: remove and write again.
revoke all on public.update_comments from anon;
revoke insert, update on public.update_comments from authenticated;
grant insert (update_id, body) on public.update_comments to authenticated;

create function app.log_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.update_comments := case when tg_op = 'INSERT' then new else old end;
  task bigint := (select u.task_id from public.task_updates u where u.id = c.update_id);
begin
  -- No task: removed together with it, which is already logged.
  if task is not null then
    perform app.log(case when tg_op = 'INSERT' then 'komentar_ditambah' else 'komentar_dihapus' end, 'task', task,
                    app.task_assignee(task), jsonb_build_object('judul', left(c.body, 100)));
  end if;
  return c;
end $$;
create trigger log_comment after insert or delete on public.update_comments
  for each row execute function app.log_comment();

notify pgrst, 'reload schema';
