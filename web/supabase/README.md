# Supabase (Phase 1)

Skema database, aturan akses (Row Level Security), dan log aktivitas untuk AI Office v2. Acuannya `docs/PRD-v2.md` v2.1.

- `migrations/20261203000000_init.sql`: tabel, aturan akses per peran, dan trigger (progres tugas mengikuti laporan harian, log aktivitas).
- `tests/`: tes aturan akses yang dijalankan di Postgres lokal. `auth_stub.sql` hanya untuk tes, **jangan** dijalankan di Supabase.

## Aturan yang dites (`sh tests/run.sh`)

Butuh `initdb`, `pg_ctl`, dan `psql` di PATH (Postgres Laragon sudah cukup). Database sementara dibuat di folder temp, hanya bisa diakses dari localhost, lalu dihapus. Hasil terakhir: 55 cek lulus.

- **Kadep** hanya melihat orang, tugas, laporan, dan progres di departemennya sendiri. Dia memberi tugas dan mengubah tenggat staff departemennya, tapi tidak bisa mengubah tenggat tugasnya sendiri.
- **Staff** hanya melihat miliknya sendiri. Dia tidak bisa membuat tugas, mengubah tenggat, mengisi progres langsung, melapor untuk hari kemarin, menulis draft AI, atau menulis log.
- **Kadiv** melihat dan mengatur semuanya.
- Akun yang dinonaktifkan tidak melihat apa pun. Pengunjung tanpa login ditolak.
- Job AI tidak bisa dipakai untuk "menyelundupkan" laporan orang yang tidak boleh dilihat peminta.

## Setup di Supabase (dilakukan user)

1. Buat project gratis di supabase.com. Region: Singapore (terdekat).
2. Di **SQL Editor**, jalankan isi `migrations/20261203000000_init.sql` sekali.
3. Di **Authentication → Sign In / Providers**, matikan "Allow new users to sign up" (akun hanya dibuat pimpinan).
4. Buat akun Kadiv pertama: **Authentication → Users → Add user** (email + password). Lalu jalankan di SQL Editor dengan id user tadi:
   ```sql
   insert into public.profiles (id, name, title, role) values ('<id-user>', 'Nama Kadiv', 'Kepala Divisi', 'kadiv');
   ```
5. Isi `web/.env.local` (file ini tidak masuk git) dari **Project Settings → API**:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...   # rahasia: hanya dipakai di server, jangan pernah di kode browser
   ```
   Nanti di Vercel, isi tiga variabel yang sama di Environment Variables. API key OpenRouter menyusul di Phase 3.
