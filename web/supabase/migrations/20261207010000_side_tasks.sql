-- Side tasks: work nobody assigned, which a member reports on themselves. They add it for themselves,
-- starting today and without a deadline; only a leader may set a deadline later (update policy unchanged).
alter table public.tasks alter column due drop not null;

create policy "members add own side tasks" on public.tasks for insert to authenticated
  with check (assignee = auth.uid() and created_by = auth.uid() and due is null
              and start_date = app.today() and app.my_role() is not null);

notify pgrst, 'reload schema';
