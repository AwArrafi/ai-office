-- Every progress update is its own entry in the history (PRD v2 §12.12). Until now a second one on the same day
-- replaced the first. Sent updates can no longer be changed. Safe to run again; deletes nothing.
alter table public.task_updates drop constraint if exists task_updates_task_id_date_key;
create index if not exists task_updates_task_id_idx on public.task_updates (task_id);
drop policy if exists "assignee edits today" on public.task_updates;
revoke insert, update on public.task_updates from authenticated;
-- The day and time are set by the database, never by the sender.
grant insert (task_id, note, progress, status, ai_assisted) on public.task_updates to authenticated;

notify pgrst, 'reload schema';
