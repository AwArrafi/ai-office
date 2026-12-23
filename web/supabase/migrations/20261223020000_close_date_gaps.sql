-- Closes ways around the fixed dates (PRD v2 §12.15) and saves a task with its checkpoints in one go.
-- Safe to run again; deletes nothing. auth.uid() is null in the SQL Editor, so corrections there are left alone.

-- A deadline is locked once set, so it cannot start out in the past.
create or replace function app.check_new_due() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and new.due < app.today() and (tg_op = 'INSERT' or new.due is distinct from old.due) then
    raise exception 'Tenggat tidak boleh sebelum hari ini.';
  end if;
  return new;
end $$;
drop trigger if exists check_new_due on public.tasks;
create trigger check_new_due before insert or update of due on public.tasks for each row execute function app.check_new_due();

-- The same for a checkpoint. A task already past its deadline can still get one, dated on that deadline.
create or replace function app.check_checkpoint_due() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.due < (select least(due, app.today()) from public.tasks where id = new.task_id) then
    raise exception 'Tanggal checkpoint tidak boleh sebelum hari ini.';
  end if;
  return new;
end $$;
drop trigger if exists check_due on public.checkpoints;
create trigger check_due before insert on public.checkpoints for each row execute function app.check_checkpoint_due();

-- A checkpoint past its date stays: it is ticked with a justification, not removed.
drop policy if exists "planner removes checkpoints" on public.checkpoints;
create policy "planner removes checkpoints" on public.checkpoints for delete to authenticated
  using (done_at is null and due >= app.today() and app.may_plan(task_id));

-- One task per person, each with its own copy of the checkpoints: everything is saved or nothing is.
-- Runs with the caller's rights, so the policies on tasks and checkpoints still decide.
create or replace function public.create_tasks(people uuid[], title text, description text, start_date date, due date, plan_id bigint, steps jsonb)
returns void language plpgsql set search_path = '' as $$
declare made bigint[];
begin
  with t as (
    insert into public.tasks (title, description, assignee, start_date, due, plan_id)
    select create_tasks.title, create_tasks.description, p, create_tasks.start_date, create_tasks.due, create_tasks.plan_id from unnest(people) p
    returning id)
  select array_agg(t.id) into made from t;
  insert into public.checkpoints (task_id, title, due)
  select m, s.title, s.due from unnest(made) m cross join jsonb_to_recordset(steps) as s(title text, due date);
end $$;
revoke execute on function public.create_tasks from public, anon;
grant execute on function public.create_tasks to authenticated;

notify pgrst, 'reload schema';
