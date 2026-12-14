-- Targets and checkpoints (PRD v2 §12.3): Target → Task → Checkpoint.
-- Targets are made by the kadiv (whole division or any department) or a kadep (own department).
-- Checkpoints are optional; leaders add them, members only on their own side tasks.
-- A task with checkpoints gets its progress from them; all ticked means done.

create table public.targets (
  id bigint generated always as identity primary key,
  title text not null check (length(btrim(title)) between 1 and 200),
  period text not null check (period in ('tahun', 'bulan')),
  start_date date not null,
  end_date date not null,
  -- null = the whole division (kadiv only).
  department_id bigint references public.departments on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now(),
  constraint target_dates check (end_date >= start_date)
);
alter table public.targets enable row level security;
create policy "read visible targets" on public.targets for select to authenticated
  using (app.my_role() is not null and (department_id is null or app.my_role() = 'kadiv' or department_id = app.my_department()));
create policy "leaders add targets" on public.targets for insert to authenticated
  with check (created_by = auth.uid()
              and (app.my_role() = 'kadiv' or app.my_role() = 'kadep' and department_id = app.my_department()));
create policy "leaders remove targets" on public.targets for delete to authenticated
  using (app.my_role() = 'kadiv' or app.my_role() = 'kadep' and department_id = app.my_department());
revoke insert, update on public.targets from authenticated;
grant insert (title, period, start_date, end_date, department_id) on public.targets to authenticated;

alter table public.tasks add column target_id bigint references public.targets on delete set null;
create index on public.tasks (target_id);
grant update (target_id) on public.tasks to authenticated;
-- Runs as the caller, so a target the caller cannot read (another department's) is refused.
create function app.check_task_target() returns trigger language plpgsql as $$
begin
  if new.target_id is not null and not exists (select 1 from public.targets where id = new.target_id) then
    raise exception 'Target tidak ditemukan' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger check_target before insert or update of target_id on public.tasks
  for each row execute function app.check_task_target();

create table public.checkpoints (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.tasks on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  due date not null,
  done_at timestamptz,
  done_by uuid references public.profiles,
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now()
);
create index on public.checkpoints (task_id);
alter table public.checkpoints enable row level security;

-- Leader of the assignee, or the assignee on a side task they made themself.
create function app.may_plan(task bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.can_assign(t.assignee) or (t.assignee = auth.uid() and t.created_by = auth.uid() and app.my_role() is not null)
  from public.tasks t where t.id = task
$$;
grant execute on function app.may_plan(bigint) to authenticated;

create policy "read visible checkpoints" on public.checkpoints for select to authenticated
  using (app.can_see(app.task_assignee(task_id)));
create policy "planner adds checkpoints" on public.checkpoints for insert to authenticated
  with check (created_by = auth.uid() and app.may_plan(task_id));
create policy "planner removes checkpoints" on public.checkpoints for delete to authenticated
  using (app.may_plan(task_id));
-- Ticking goes through tick_checkpoint(), never a direct update.
revoke insert, update on public.checkpoints from authenticated;
grant insert (task_id, title, due) on public.checkpoints to authenticated;

-- Progress = ticked / total; all ticked = Selesai; unticking a done task reopens it.
create function app.sync_progress(task bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare total int; done int;
begin
  select count(*), count(done_at) into total, done from public.checkpoints where task_id = task;
  if total = 0 then return; end if;
  update public.tasks set
    progress = done * 100 / total,
    status = case when done = total then 'Selesai'::public.task_status
                  when status = 'Selesai' or (status = 'Belum mulai' and done > 0) then 'Dikerjakan'::public.task_status
                  else status end
  where id = task;
end $$;
revoke execute on function app.sync_progress(bigint) from authenticated;

create function app.after_checkpoint() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.checkpoints := case when tg_op = 'DELETE' then old else new end;
declare who uuid := app.task_assignee(c.task_id);
begin
  -- Removed together with its task: nothing left to sync or log.
  if who is null then return null; end if;
  perform app.sync_progress(c.task_id);
  if tg_op = 'INSERT' then
    perform app.log('checkpoint_ditambah', 'task', c.task_id, who, jsonb_build_object('judul', c.title, 'tanggal', c.due));
  elsif tg_op = 'DELETE' then
    perform app.log('checkpoint_dihapus', 'task', c.task_id, who, jsonb_build_object('judul', c.title));
  end if;
  return null;
end $$;
create trigger after_checkpoint after insert or delete on public.checkpoints
  for each row execute function app.after_checkpoint();

-- The assignee or their leader ticks / unticks a checkpoint.
create function public.tick_checkpoint(checkpoint_id bigint, done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.checkpoints;
declare who uuid;
begin
  select * into c from public.checkpoints where id = checkpoint_id;
  who := app.task_assignee(c.task_id);
  if who is null or not (who = auth.uid() and app.my_role() is not null or app.can_assign(who)) then
    raise exception 'Kamu tidak punya izin untuk itu.' using errcode = '42501';
  end if;
  if (c.done_at is not null) = done then return; end if;
  update public.checkpoints set done_at = case when done then now() end, done_by = case when done then auth.uid() end
  where id = checkpoint_id;
  perform app.sync_progress(c.task_id);
  perform app.log(case when done then 'checkpoint_selesai' else 'checkpoint_dibatalkan' end, 'task', c.task_id, who,
                  jsonb_build_object('judul', c.title, 'tanggal', c.due));
end $$;
revoke execute on function public.tick_checkpoint(bigint, boolean) from public, anon;
grant execute on function public.tick_checkpoint(bigint, boolean) to authenticated;

-- A progress update must not override the checkpoint count.
create or replace function app.apply_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set progress = new.progress, status = new.status, updated_at = now() where id = new.task_id;
  perform app.sync_progress(new.task_id);
  return null;
end $$;

create function app.log_target() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('target_dibuat', 'target', new.id, null, jsonb_build_object('judul', new.title));
    return new;
  end if;
  perform app.log('target_dihapus', 'target', old.id, null, jsonb_build_object('judul', old.title));
  return old;
end $$;
create trigger log_target after insert or delete on public.targets
  for each row execute function app.log_target();

notify pgrst, 'reload schema';
