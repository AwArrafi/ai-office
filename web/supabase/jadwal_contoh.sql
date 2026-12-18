-- Merapikan tanggal data contoh supaya pelaksanaannya mengikuti jadwal RKA. Tidak ada data yang dihapus.
-- Hanya baris yang tanggalnya masih sama dengan contoh awal yang diubah; yang sudah kamu ubah sendiri dibiarkan.
do $$
declare r record;
begin
  -- Supaya log aktivitas tidak penuh dan progres tugas tidak ikut berubah. Dinyalakan lagi di bawah.
  alter table public.tasks disable trigger log_task;
  alter table public.task_updates disable trigger apply;

  for r in select * from (values
    ('Pengadaan server',      date '2026-02-02', date '2026-04-30', date '2026-01-05', date '2026-03-31'),
    ('Aplikasi inventaris',   '2026-05-04', '2026-08-31', '2026-03-02', '2026-06-30'),
    ('Modul laporan e-proc',  '2026-11-22', '2026-12-13', '2026-09-07', '2026-11-30')
  ) v(judul, mulai_lama, tenggat_lama, mulai, tenggat) loop
    update public.tasks set start_date = r.mulai, due = r.tenggat
    where title = r.judul and start_date = r.mulai_lama and due = r.tenggat_lama;
  end loop;

  for r in select * from (values
    ('Pengadaan server',     'Spesifikasi dan penawaran vendor sudah masuk.',                  date '2026-03-02', date '2026-02-10'),
    ('Pengadaan server',     'Server terpasang dan sudah diuji.',                              '2026-04-28', '2026-03-26'),
    ('Aplikasi inventaris',  'Aplikasi sudah dipakai bagian umum.',                            '2026-08-14', '2026-06-24'),
    ('Modul laporan e-proc', 'Desain tabel laporan selesai, mulai membuat halaman filter.',    '2026-12-02', '2026-10-14'),
    ('Modul laporan e-proc', 'Ekspor Excel terhambat karena format data vendor berbeda-beda.', '2026-12-11', '2026-11-20')
  ) v(judul, catatan, lama, baru) loop
    update public.task_updates u set date = r.baru
    from public.tasks t where t.id = u.task_id and t.title = r.judul and u.note = r.catatan and u.date = r.lama;
  end loop;

  for r in select * from (values
    ('Pengadaan laptop staff',      date '2026-08-01', date '2026-10-31', date '2026-10-01', date '2026-12-31'),
    ('Peremajaan access point',     '2026-07-01', '2026-09-30', '2026-12-01', '2026-12-31'),
    ('Perpanjangan kontrak internet', '2026-11-01', '2026-12-31', '2026-12-01', '2026-12-31'),
    ('Dashboard KPI',               '2026-10-01', '2026-12-31', '2026-11-01', '2026-12-31')
  ) v(judul, dari_lama, sampai_lama, dari, sampai) loop
    update public.plans set plan_start = r.dari, plan_end = r.sampai
    where title = r.judul and plan_start = r.dari_lama and plan_end = r.sampai_lama;
  end loop;

  alter table public.tasks enable trigger log_task;
  alter table public.task_updates enable trigger apply;
end $$;

-- Hasilnya:
select p.title as rka, p.plan_start, p.plan_end, t.start_date as mulai, t.due as tenggat, t.progress, t.status
from public.plans p left join public.tasks t on t.plan_id = p.id
where p.plan_start < '2027-01-01'
order by p.department_id, p.plan_start;
