-- Membuang tulisan "[Contoh] " dari judul; datanya tetap ada.
-- Kalau datanya terlanjur dihapus, datanya diisi lagi tanpa tulisan itu. Aman dijalankan ulang.
do $$
declare
  software bigint; infra bigint; kadep uuid; rafi uuid; fatha uuid; jahis uuid; cahya uuid;
  beli bigint; aplikasi bigint; p bigint; t bigint; hari_ini date := app.today();
begin
  update public.tasks set title = replace(title, '[Contoh] ', '') where title like '[Contoh] %';
  update public.plans set title = replace(title, '[Contoh] ', '') where title like '[Contoh] %';
  update public.targets set title = replace(title, '[Contoh] ', '') where title like '[Contoh] %';
  update public.ai_jobs set result = replace(result, '[Contoh] ', '') where result like '%[Contoh] %';

  if exists (select 1 from public.tasks where title = 'Modul laporan e-proc')
     or exists (select 1 from public.plans where title = 'Modul laporan e-proc') then
    return; -- datanya masih ada, cukup ganti judul
  end if;

  select id into software from public.departments where name = 'Software';
  select id into infra from public.departments where name = 'Infra';
  select id into kadep from public.profiles where active and role = 'kadep' order by created_at limit 1;
  select id into rafi from public.profiles where active and lower(name) = 'rafi';
  select id into fatha from public.profiles where active and lower(name) = 'fatha';
  select id into jahis from public.profiles where active and lower(name) = 'jahis';
  select id into cahya from public.profiles where active and lower(name) = 'cahya';
  if software is null or infra is null or kadep is null or rafi is null or fatha is null or jahis is null or cahya is null then
    raise exception 'Departemen Software/Infra, Kadep, Rafi, Fatha, Jahis, atau Cahya tidak ketemu. Tidak ada yang diubah.';
  end if;

  insert into public.targets (title, period, start_date, end_date, department_id, created_by)
  values ('Pengadaan', 'tahun', '2026-01-01', '2026-12-31', infra, kadep) returning id into beli;
  insert into public.targets (title, period, start_date, end_date, department_id, created_by)
  values ('Pengembangan aplikasi', 'tahun', '2026-01-01', '2026-12-31', software, kadep) returning id into aplikasi;

  insert into public.plans (title, department_id, target_id, plan_start, plan_end, created_by)
  values ('Pengadaan server', infra, beli, '2026-01-01', '2026-03-31', kadep) returning id into p;
  insert into public.tasks (title, assignee, created_by, start_date, due, target_id, plan_id)
  values ('Pengadaan server', jahis, kadep, '2026-02-02', '2026-04-30', beli, p) returning id into t;
  insert into public.task_updates (task_id, author, date, note, progress, status) values
    (t, jahis, '2026-03-02', 'Spesifikasi dan penawaran vendor sudah masuk.', 40, 'Dikerjakan'),
    (t, jahis, '2026-04-28', 'Server terpasang dan sudah diuji.', 100, 'Selesai');

  insert into public.plans (title, department_id, target_id, plan_start, plan_end, created_by)
  values ('Pengadaan laptop staff', infra, beli, '2026-08-01', '2026-10-31', kadep) returning id into p;
  insert into public.tasks (title, assignee, created_by, start_date, due, target_id, plan_id)
  values ('Pengadaan laptop staff', cahya, kadep, '2026-10-05', '2026-12-31', beli, p) returning id into t;
  insert into public.task_updates (task_id, author, date, note, progress, status) values
    (t, cahya, hari_ini - 6, 'Laptop datang sebagian, sisanya menunggu kiriman vendor.', 60, 'Dikerjakan');

  insert into public.plans (title, department_id, target_id, plan_start, plan_end, created_by)
  values ('Aplikasi inventaris', software, aplikasi, '2026-03-01', '2026-06-30', kadep) returning id into p;
  insert into public.tasks (title, assignee, created_by, start_date, due, target_id, plan_id)
  values ('Aplikasi inventaris', fatha, kadep, '2026-05-04', '2026-08-31', aplikasi, p) returning id into t;
  insert into public.task_updates (task_id, author, date, note, progress, status) values
    (t, fatha, '2026-08-14', 'Aplikasi sudah dipakai bagian umum.', 100, 'Selesai');

  -- Rafi: lewat tenggat dan belum selesai.
  insert into public.plans (title, department_id, target_id, plan_start, plan_end, created_by)
  values ('Modul laporan e-proc', software, aplikasi, '2026-09-01', '2026-11-30', kadep) returning id into p;
  insert into public.tasks (title, assignee, created_by, start_date, due, target_id, plan_id)
  values ('Modul laporan e-proc', rafi, kadep, '2026-11-22', '2026-12-13', aplikasi, p) returning id into t;
  insert into public.task_updates (task_id, author, date, note, progress, status) values
    (t, rafi, '2026-12-02', 'Desain tabel laporan selesai, mulai membuat halaman filter.', 35, 'Dikerjakan'),
    (t, rafi, '2026-12-11', 'Ekspor Excel terhambat karena format data vendor berbeda-beda.', 60, 'Terkendala'),
    (t, rafi, '2026-12-15', 'Format data vendor sudah disamakan, lanjut uji ekspor.', 70, 'Dikerjakan');

  insert into public.plans (title, department_id, target_id, plan_start, plan_end, created_by) values
    ('Peremajaan access point', infra, beli, '2026-07-01', '2026-09-30', kadep),
    ('Perpanjangan kontrak internet', infra, beli, '2026-11-01', '2026-12-31', kadep),
    ('Dashboard KPI', software, aplikasi, '2026-10-01', '2026-12-31', kadep);
end $$;
