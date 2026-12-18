-- An RKA line may be added without a schedule; leaders fill it in later, once. From then on the line is fixed,
-- so nobody can move the plan to make the results look better (PRD v2 §12.15).
drop policy if exists "leaders edit plans" on public.plans;
create policy "leaders edit plans" on public.plans for update to authenticated
  using (plan_start is null and (app.my_role() = 'kadiv' or app.leads(department_id)))
  with check (app.my_role() = 'kadiv' or app.leads(department_id));
grant update (title, description, plan_start, plan_end) on public.plans to authenticated;

create or replace function app.log_plan() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('rencana_dibuat', 'plan', new.id, null, jsonb_build_object('judul', new.title));
  elsif tg_op = 'DELETE' then
    perform app.log('rencana_dihapus', 'plan', old.id, null, jsonb_build_object('judul', old.title, 'mulai', old.plan_start, 'sampai', old.plan_end));
  elsif (new.title, new.description, new.plan_start, new.plan_end) is distinct from (old.title, old.description, old.plan_start, old.plan_end) then
    perform app.log('rencana_diubah', 'plan', new.id, null, jsonb_build_object('judul', new.title, 'mulai', new.plan_start, 'sampai', new.plan_end));
  end if;
  return null;
end $$;
drop trigger if exists log_plan on public.plans;
create trigger log_plan after insert or update or delete on public.plans for each row execute function app.log_plan();

-- Work history never disappears. An RKA line with tasks cannot be deleted (nor the department above it) ...
alter table public.tasks drop constraint if exists tasks_plan_id_fkey;
alter table public.tasks add constraint tasks_plan_id_fkey foreign key (plan_id) references public.plans;
-- ... tasks, with their updates, comments and attachments, are never deleted ...
drop policy if exists "leaders delete tasks" on public.tasks;
-- ... and a ticked checkpoint stays.
drop policy if exists "planner removes checkpoints" on public.checkpoints;
create policy "planner removes checkpoints" on public.checkpoints for delete to authenticated
  using (done_at is null and app.may_plan(task_id));

-- Moving a task to another RKA line is logged too.
create or replace function app.log_task() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('tugas_dibuat', 'task', new.id, new.assignee, jsonb_build_object('judul', new.title, 'mulai', new.start_date, 'tenggat', new.due));
  elsif tg_op = 'DELETE' then
    perform app.log('tugas_dihapus', 'task', old.id, old.assignee, jsonb_build_object('judul', old.title));
    return old;
  else
    if new.start_date is distinct from old.start_date then
      perform app.log('mulai_diubah', 'task', new.id, new.assignee, jsonb_build_object('dari', old.start_date, 'ke', new.start_date));
    end if;
    if new.due is distinct from old.due then
      perform app.log('tenggat_diubah', 'task', new.id, new.assignee, jsonb_build_object('dari', old.due, 'ke', new.due));
    end if;
    if new.status is distinct from old.status then
      perform app.log('status_diubah', 'task', new.id, new.assignee, jsonb_build_object('dari', old.status, 'ke', new.status));
    end if;
    if new.assignee is distinct from old.assignee then
      perform app.log('tugas_dialihkan', 'task', new.id, new.assignee, jsonb_build_object('dari', old.assignee));
    end if;
    if new.plan_id is distinct from old.plan_id then
      perform app.log('rka_tugas_diubah', 'task', new.id, new.assignee, jsonb_build_object(
        'dari', (select title from public.plans where id = old.plan_id), 'ke', (select title from public.plans where id = new.plan_id)));
    end if;
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
