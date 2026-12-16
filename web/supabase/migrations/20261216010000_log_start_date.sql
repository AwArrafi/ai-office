-- Tugas inti, step 1 (PRD v2 §12.15): performance is measured from the start date the leader sets to the deadline,
-- so a change of the start date is logged, like a change of the deadline.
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
  end if;
  return new;
end $$;
