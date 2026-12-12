-- Leave goes through approval (PRD v2 §12.11, revised 12 Des 2026):
-- a member requests it, the leader who may assign them approves or rejects it.
-- Entered by that leader directly (or by the kadiv for themself) it is approved at once.
alter table public.absences
  add column status text not null default 'diajukan' check (status in ('diajukan', 'disetujui', 'ditolak')),
  add column decided_by uuid references public.profiles,
  add column decided_at timestamptz;
-- Entries made before this change were recorded without approval: keep them counting.
update public.absences set status = 'disetujui', decided_by = added_by, decided_at = created_at;

create function app.absence_status() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.can_assign(new.person) then
    new.status := 'disetujui'; new.decided_by := auth.uid(); new.decided_at := now();
  else
    new.status := 'diajukan'; new.decided_by := null; new.decided_at := null;
  end if;
  return new;
end $$;
create trigger absence_status before insert on public.absences
  for each row execute function app.absence_status();

-- Approve or reject a pending request; only a leader who may assign that person.
create function public.decide_absence(absence_id bigint, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.absences
     set status = case when approve then 'disetujui' else 'ditolak' end, decided_by = auth.uid(), decided_at = now()
   where id = absence_id and status = 'diajukan' and app.can_assign(person);
  if not found then raise exception 'Pengajuan tidak ditemukan atau kamu tidak berhak memutuskannya.' using errcode = '42501'; end if;
end $$;
revoke execute on function public.decide_absence from public, anon;
grant execute on function public.decide_absence to authenticated;

-- The member may withdraw their own request while it is pending; the leader may remove any entry of their people.
drop policy "self or leader removes absences" on public.absences;
create policy "self withdraws, leader removes absences" on public.absences for delete to authenticated
  using (added_by = auth.uid() and person = auth.uid() and status = 'diajukan' or app.can_assign(person));

create or replace function app.log_days_off() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'holidays' then
    perform app.log(case when tg_op = 'INSERT' then 'libur_ditambah' else 'libur_dihapus' end, 'holiday', null, null,
      jsonb_build_object('tanggal', coalesce(new.date, old.date), 'nama', coalesce(new.name, old.name)));
  elsif tg_op = 'INSERT' then
    perform app.log(case when new.status = 'disetujui' then 'izin_dicatat' else 'izin_diajukan' end, 'absence', new.id, new.person,
      jsonb_build_object('jenis', new.kind, 'mulai', new.start_date, 'selesai', new.end_date));
  elsif tg_op = 'UPDATE' then
    perform app.log(case when new.status = 'disetujui' then 'izin_disetujui' else 'izin_ditolak' end, 'absence', new.id, new.person,
      jsonb_build_object('jenis', new.kind, 'mulai', new.start_date, 'selesai', new.end_date));
  else
    perform app.log('izin_dihapus', 'absence', old.id, old.person,
      jsonb_build_object('jenis', old.kind, 'mulai', old.start_date, 'selesai', old.end_date));
  end if;
  return coalesce(new, old);
end $$;
create trigger log_absence_decision after update of status on public.absences
  for each row execute function app.log_days_off();

notify pgrst, 'reload schema';
