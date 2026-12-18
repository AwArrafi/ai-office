-- A task under an RKA line cannot start before that line's schedule. A line without a schedule yet has no limit.
create or replace function app.check_task_start() returns trigger language plpgsql security definer set search_path = '' as $$
declare first date;
begin
  select plan_start into first from public.plans where id = new.plan_id;
  if new.start_date < first then
    raise exception 'Tanggal mulai tugas tidak boleh sebelum jadwal RKA-nya (%).', to_char(first, 'DD-MM-YYYY');
  end if;
  return new;
end $$;
drop trigger if exists check_start on public.tasks;
create trigger check_start before insert or update of plan_id, start_date on public.tasks
  for each row execute function app.check_task_start();
