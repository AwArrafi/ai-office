-- A task's dates are fixed once its deadline is set: lateness and the KPI are measured against them (PRD v2 §12.15).
-- A side task starts without a deadline, so a leader can still set it, once.
create or replace function app.lock_deadline() returns trigger language plpgsql as $$
begin
  -- auth.uid() is null in the SQL Editor, the only place left for a real correction.
  if auth.uid() is not null and old.due is not null and (new.start_date, new.due) is distinct from (old.start_date, old.due) then
    raise exception 'Tanggal mulai dan tenggat tugas ini sudah terkunci.';
  end if;
  return new;
end $$;
drop trigger if exists lock_deadline on public.tasks;
create trigger lock_deadline before update on public.tasks for each row execute function app.lock_deadline();
