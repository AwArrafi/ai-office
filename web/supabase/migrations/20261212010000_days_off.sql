-- Days without a reporting duty (PRD v2 §12.11): office holidays for everyone, and absences per person.

-- Holidays: national holidays, cuti bersama, office days off. One list; kadiv and kadep keep it.
create table public.holidays (
  date date primary key,
  name text not null check (length(btrim(name)) between 1 and 100),
  added_by uuid not null default auth.uid() references public.profiles
);
alter table public.holidays enable row level security;
create policy "everyone reads holidays" on public.holidays for select to authenticated
  using (app.my_role() is not null);
create policy "leaders add holidays" on public.holidays for insert to authenticated
  with check (added_by = auth.uid() and app.my_role() in ('kadiv', 'kadep'));
create policy "leaders remove holidays" on public.holidays for delete to authenticated
  using (app.my_role() in ('kadiv', 'kadep'));
revoke insert, update on public.holidays from authenticated;
grant insert (date, name) on public.holidays to authenticated;

-- Absences: izin / sakit / cuti / dinas luar, over a date range. No approval flow; no edits (remove and add again).
create table public.absences (
  id bigint generated always as identity primary key,
  person uuid not null default auth.uid() references public.profiles,
  start_date date not null,
  end_date date not null,
  kind text not null check (kind in ('izin', 'sakit', 'cuti', 'dinas')),
  note text not null default '' check (length(note) <= 200),
  added_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 60)
);
create index on public.absences (person, start_date);
alter table public.absences enable row level security;
create policy "read visible absences" on public.absences for select to authenticated
  using (app.can_see(person));
-- The person themself, or a leader who may assign them, records it in their own name.
create policy "self or leader records absences" on public.absences for insert to authenticated
  with check (added_by = auth.uid() and (person = auth.uid() or app.can_assign(person)));
-- One's own entry, or any entry of someone the leader may assign.
create policy "self or leader removes absences" on public.absences for delete to authenticated
  using (added_by = auth.uid() and person = auth.uid() or app.can_assign(person));
revoke insert, update on public.absences from authenticated;
grant insert (person, start_date, end_date, kind, note) on public.absences to authenticated;

create function app.log_days_off() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'holidays' then
    perform app.log(case when tg_op = 'INSERT' then 'libur_ditambah' else 'libur_dihapus' end, 'holiday', null, null,
      jsonb_build_object('tanggal', coalesce(new.date, old.date), 'nama', coalesce(new.name, old.name)));
  elsif tg_op = 'INSERT' then
    perform app.log('izin_dicatat', 'absence', new.id, new.person,
      jsonb_build_object('jenis', new.kind, 'mulai', new.start_date, 'selesai', new.end_date));
  else
    perform app.log('izin_dihapus', 'absence', old.id, old.person,
      jsonb_build_object('jenis', old.kind, 'mulai', old.start_date, 'selesai', old.end_date));
  end if;
  return coalesce(new, old);
end $$;
create trigger log_holiday after insert or delete on public.holidays
  for each row execute function app.log_days_off();
create trigger log_absence after insert or delete on public.absences
  for each row execute function app.log_days_off();

notify pgrst, 'reload schema';
