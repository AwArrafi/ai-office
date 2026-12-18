-- Justification for late work (PRD v2 §12.15): a checkpoint ticked after its date, or a task finished
-- after its deadline, needs a written reason first. One per item, locked once written; still counts as late.
create table if not exists public.justifications (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.tasks on delete cascade,
  checkpoint_id bigint references public.checkpoints, -- null = the task itself; a justified checkpoint cannot be deleted
  note text not null check (length(btrim(note)) between 5 and 1000),
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now()
);
create unique index if not exists justifications_task on public.justifications (task_id) where checkpoint_id is null;
create unique index if not exists justifications_checkpoint on public.justifications (checkpoint_id) where checkpoint_id is not null;
alter table public.justifications enable row level security;

drop policy if exists "read visible justifications" on public.justifications;
create policy "read visible justifications" on public.justifications for select to authenticated
  using (app.can_see(app.task_assignee(task_id)));
-- Whoever may tick or finish the work: the assignee or their leader.
drop policy if exists "assignee or leader justifies" on public.justifications;
create policy "assignee or leader justifies" on public.justifications for insert to authenticated
  with check (created_by = auth.uid() and (app.task_assignee(task_id) = auth.uid() and app.my_role() is not null or app.can_assign(app.task_assignee(task_id))));
revoke insert, update, delete on public.justifications from authenticated;
grant insert (task_id, checkpoint_id, note) on public.justifications to authenticated;

-- Only for work that really is late, and a checkpoint only under its own task.
create or replace function app.check_justification() returns trigger language plpgsql security definer set search_path = '' as $$
declare late boolean;
begin
  if new.checkpoint_id is null then
    select app.today() > due into late from public.tasks where id = new.task_id;
  else
    select app.today() > due into late from public.checkpoints where id = new.checkpoint_id and task_id = new.task_id;
  end if;
  if late is not true then raise exception 'Justifikasi hanya untuk pekerjaan yang lewat tanggalnya.'; end if;
  perform app.log('justifikasi_ditulis', 'task', new.task_id, app.task_assignee(new.task_id),
                  jsonb_build_object('alasan', new.note, 'checkpoint', (select title from public.checkpoints where id = new.checkpoint_id)));
  return new;
end $$;
drop trigger if exists check_justification on public.justifications;
create trigger check_justification before insert on public.justifications for each row execute function app.check_justification();

-- auth.uid() is null in the SQL Editor (sample data, corrections), so it is left alone there.
create or replace function app.require_checkpoint_reason() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and old.done_at is null and new.done_at is not null and app.today() > new.due
     and not exists (select 1 from public.justifications where checkpoint_id = new.id) then
    raise exception 'Checkpoint ini lewat tanggalnya. Tulis justifikasinya dulu.';
  end if;
  return new;
end $$;
drop trigger if exists require_reason on public.checkpoints;
create trigger require_reason before update on public.checkpoints for each row execute function app.require_checkpoint_reason();

create or replace function app.require_task_reason() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.status = 'Selesai' and old.status is distinct from 'Selesai' and app.today() > old.due
     and not exists (select 1 from public.justifications where task_id = new.id and checkpoint_id is null) then
    raise exception 'Tugas ini lewat tenggat. Tulis justifikasinya dulu.';
  end if;
  return new;
end $$;
drop trigger if exists require_reason on public.tasks;
create trigger require_reason before update on public.tasks for each row execute function app.require_task_reason();

notify pgrst, 'reload schema';
