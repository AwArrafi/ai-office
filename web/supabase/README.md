# Supabase

Skema database, aturan akses (Row Level Security), dan log aktivitas untuk AI Office v2. Acuannya `docs/PRD-v2.md` v2.1.

- `migrations/`: jalankan berurutan sesuai nama file.
  - `20261203000000_init.sql`: tabel, aturan akses per peran, dan trigger (progres tugas mengikuti laporan harian, log aktivitas).
  - `20261203010000_phase2.sql`: daftar nama untuk kantor 3D.
  - `20261207000000_gender.sql`: jenis kelamin (figur 3D).
  - `20261207010000_side_tasks.sql`: staff boleh menambah tugas sampingan untuk dirinya sendiri, tanpa tenggat.
  - `20261207020000_ai_assist.sql`: tanda "kalimat dibantu AI" di catatan progres + jenis job `perbaiki_catatan`.
  - `20261208000000_task_links.sql`: lampiran link per tugas (hanya http/https), ditambah oleh staff pemilik tugas atau pimpinannya.
  - `20261212000000_look.sql`: template tampilan (avatar 2D + figur 3D). Tiap orang hanya bisa mengganti tampilannya sendiri lewat `set_my_look`.
  - `20261212010000_days_off.sql`: kalender libur kantor (Kadiv/Kadep) dan izin/sakit/cuti/dinas per orang (orangnya sendiri atau pimpinannya). Hari itu tidak wajib lapor.
  - `20261212020000_absence_approval.sql`: izin lewat pengajuan. Staff mengajukan, pimpinan yang berhak (`decide_absence`) menyetujui/menolak; dicatat pimpinan langsung = disetujui. Hanya yang disetujui dihitung libur.
  - `20261214000000_task_files.sql`: lampiran file. Bucket Storage privat `lampiran` (maks 10 MB, PDF/Office/gambar/teks/zip), file di folder `<id tugas>/…`, aturan akses sama dengan lampiran link; dicatat di `task_links` (`file_path`, `size`). Tes lokal memakai tiruan `storage` di `auth_stub.sql`.
  - `20261214010000_targets_checkpoints.sql`: target (Kadiv/Kadep), `tasks.target_id`, checkpoint per tugas; progres otomatis dari checkpoint (`sync_progress`), centang lewat `tick_checkpoint`.
  - `20261216000000_update_comments.sql`: komentar per update progres, antara pemilik tugas dan pimpinannya. Tidak bisa diedit; hanya penulisnya yang bisa menghapus; tercatat di log.
  - `20261216010000_log_start_date.sql`: perubahan tanggal mulai tugas ikut tercatat di log (`mulai_diubah`).
  - `20261216020000_department_rooms.sql`: fungsi `target_tasks()` (sub tugas dari tugas inti, terbuka untuk satu departemen) dan log pindah departemen (`anggota_dipindah`). **Wajib dijalankan**, aplikasi memanggil fungsi ini saat memuat data.
  - `20261216030000_acting_head.sql`: Kadep sementara (`departments.acting_head`, fungsi `app.leads`), dan nama departemen terbuka untuk semua anggota. **Wajib dijalankan**, aplikasi membaca kolom ini saat memuat data.
  - `20261216040000_plans.sql`: rencana RKA (`plans`, `tasks.plan_id`) dan `target_tasks()` versi baru. **Wajib dijalankan**, aplikasi membacanya saat memuat data.
  - `20261217000000_rka_is_core_work.sql`: uraian RKA = tugas inti. Pimpinan bisa menautkan tugas ke RKA, dan tugas di bawah tugas inti lama dipindah ke RKA. Tabel `targets` tetap ada, tapi tidak dipakai aplikasi lagi. Aman dijalankan ulang.
  - `20261218000000_edit_plans.sql`: pimpinan bisa mengisi jadwal RKA yang masih kosong, sekali saja; setelah itu RKA terkunci. Riwayat kerja tidak bisa hilang: RKA yang punya tugas, tugas, dan checkpoint yang sudah dicentang tidak bisa dihapus. Semua perubahan tercatat di log. Aman dijalankan ulang.
  - `20261218010000_lock_deadlines.sql`: tanggal mulai dan tenggat tugas terkunci begitu tenggatnya ada; tugas sampingan boleh diberi tenggat sekali. Koreksi hanya lewat SQL Editor. Aman dijalankan ulang.
  - `20261218020000_justifications.sql`: justifikasi wajib untuk checkpoint yang dicentang lewat tanggalnya dan tugas yang selesai lewat tenggat; terkunci setelah dikirim. Aman dijalankan ulang.
  - `20261218030000_task_starts_with_plan.sql`: tugas di bawah RKA tidak boleh mulai sebelum jadwal RKA-nya. Aman dijalankan ulang.
  - `20261223000000_plan_justifications.sql`: justifikasi untuk RKA yang lewat jadwalnya, ditulis Kadep/Kadiv sekali dan terkunci. Aman dijalankan ulang.
  - `20261223010000_every_update_kept.sql`: tiap update progres jadi entri sendiri (boleh lebih dari satu per hari) dan tidak bisa diubah setelah dikirim. Aman dijalankan ulang.
- `tests/`: tes aturan akses yang dijalankan di Postgres lokal. `auth_stub.sql` hanya untuk tes, **jangan** dijalankan di Supabase.

## Aturan yang dites (`sh tests/run.sh`)

Butuh `initdb`, `pg_ctl`, dan `psql` di PATH (Postgres Laragon sudah cukup). Database sementara dibuat di folder temp, hanya bisa diakses dari localhost, lalu dihapus. Hasil terakhir: 262 cek lulus.

- **Kadep** hanya melihat orang, tugas, laporan, dan progres di departemen yang dia pimpin (miliknya, plus yang dia pegang sementara). Dia memberi tugas dan mengubah tenggat staff departemennya, tapi tidak bisa mengubah tenggat tugasnya sendiri.
- **Staff** hanya melihat miliknya sendiri. Dia hanya bisa membuat tugas sampingan untuk dirinya sendiri (mulai hari ini, tanpa tenggat); dia tidak bisa mengubah tenggat, mengisi progres langsung, melapor untuk hari kemarin, menulis draft AI, atau menulis log.
- **Kadiv** melihat dan mengatur semuanya.
- Akun yang dinonaktifkan tidak melihat apa pun. Pengunjung tanpa login ditolak.
- **Lampiran link** hanya terlihat oleh yang boleh melihat tugasnya. Staff menambah di tugasnya sendiri; pimpinan di tugas staffnya. Link tidak bisa diedit (hapus lalu tambah lagi), dan tambah/hapus tercatat di log.
- Job AI tidak bisa dipakai untuk "menyelundupkan" laporan orang yang tidak boleh dilihat peminta.

## Setup di Supabase (dilakukan user)

1. Buat project gratis di supabase.com. Region: Singapore (terdekat).
2. Di **SQL Editor**, jalankan isi setiap file di `migrations/` sekali, berurutan.
3. Di **Authentication → Sign In / Providers**, matikan "Allow new users to sign up" (akun hanya dibuat pimpinan).
4. Buat akun Kadiv pertama: **Authentication → Users → Add user** (email + password). Lalu jalankan di SQL Editor dengan id user tadi:
   ```sql
   insert into public.profiles (id, name, title, role) values ('<id-user>', 'Nama Kadiv', 'Kepala Divisi', 'kadiv');
   ```
5. Isi `web/.env.local` (file ini tidak masuk git) dari **Project Settings → API**:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...   # rahasia: hanya dipakai di server, jangan pernah di kode browser
   ```
   Nanti di Vercel, isi tiga variabel yang sama di Environment Variables. API key OpenRouter menyusul di Phase 3.
