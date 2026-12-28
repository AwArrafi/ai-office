# AI OFFICE
## Product Requirements Document (PRD) — v2.0

**Versi:** 2.8 (v2.8 28 Desember 2026: laporan bulanan Word §12.16; v2.7 23 Desember 2026: RKA sebagai tugas inti & ruangan departemen §12.15, riwayat per update §12.12, tugas per bulan/minggu §12.5, perbaikan celah KPI & tanggal §12.4 dan §12.15; v2.6 14 Desember 2026: target & checkpoint jadi, lihat §12.3; v2.5 14 Desember 2026: lampiran file, lihat §12.13; v2.4 12 Desember 2026: update progres tidak wajib harian, fokus tenggat, lihat §12.12; v2.3 11 Desember 2026: fokus KPI, lihat §12; v2.0 disetujui user 3 Desember 2026; v2.1 3 Desember 2026: AI pindah ke cloud lewat OpenRouter, tugas multi-hari dengan laporan harian per tugas; v2.2 7 Desember 2026: hierarki dikoreksi user, Divisi (Kadiv) di atas Departemen (Kadep))
**Tanggal:** 3 Desember 2026
**Jenis produk:** Aplikasi pencatatan & rekap kerja tim dengan asisten AI
**Menggantikan:** PRD v1.0 (`docs/PRD.md`, kantor multi-agent pribadi) — v1.0 disimpan sebagai arsip
**Bahasa:** Indonesia

Tanda: **[DECIDED]** = sudah diputuskan user. **[PROPOSED]** = usulan, perlu persetujuan. **[OPEN]** = belum diputuskan.

---

# 1. RINGKASAN PRODUK

AI Office adalah aplikasi web untuk satu divisi. Pimpinan memberi dan memantau tugas, staff mencatat progres dan laporan harian, dan **AI** membantu merapikan laporan serta merekap pekerjaan setiap anggota.

Tampilan utamanya berupa **kantor virtual 3D low-poly**: setiap staff punya meja sendiri yang dibuat otomatis dari data. Tampilan 3D bersifat "asik-asikan"; semua fungsi tetap bisa dipakai lewat tampilan biasa.

Prinsip:
1. **Fungsi dulu, tampilan kemudian.** 3D tidak boleh menghalangi pekerjaan.
2. **AI lewat API cloud (OpenRouter, model gratis).** Data laporan dikirim ke penyedia model; nama orang disamarkan dulu. User menilai data kantor aman untuk ini. [DECIDED 3 Des 2026, menggantikan "AI di laptop kantor"]
3. **Biaya Rp0.** Hanya memakai paket gratis dan perangkat yang sudah ada. [DECIDED]
4. **AI membantu, manusia memutuskan.** Hasil AI selalu berupa draft yang bisa diedit.
5. **Sederhana dan bertahap.** MVP kecil yang benar-benar dipakai, baru diperluas.

# 2. MASALAH

- Pimpinan sulit melihat apa yang sedang dikerjakan setiap anggota dan progresnya.
- Merekap pekerjaan banyak orang tiap minggu itu manual dan makan waktu.
- Staff butuh waktu untuk menyusun laporan harian yang rapi dari catatan seadanya.

# 3. PENGGUNA & PERAN [DECIDED, dikoreksi 7 Des 2026]

Pengguna awal: **±8 orang**, satu divisi. Bisa diakses **dari kantor maupun dari rumah**.

| Peran | Bisa melihat | Bisa melakukan |
|---|---|---|
| **Kadiv** | Semua departemen, semua staff | Menambah Kadep & staff, membuat departemen, memberi tugas ke siapa saja, membaca semua laporan, meminta rekap AI siapa saja |
| **Kadep** | Hanya departemennya sendiri | Menambah staff di departemennya, memberi tugas ke staff departemennya, membaca laporan departemennya, meminta rekap AI staff departemennya |
| **Staff** | Tugas & laporannya sendiri | Mengubah status/progres tugasnya, menulis laporan harian (dibantu AI), melihat rekap dirinya sendiri |

Aturan akses **wajib ditegakkan di database/server**, bukan hanya disembunyikan di tampilan.

# 4. SCOPE MVP

## 4.1 Masuk MVP
1. **Login & peran.** Akun dibuat oleh Kadiv/Kadep (tidak ada pendaftaran bebas).
2. **Departemen & anggota.** Kadiv membuat departemen; Kadiv/Kadep menambah anggota.
3. **Tugas.** Buat, assign, tenggat, status (Belum mulai, Dikerjakan, Selesai, Terkendala). Tugas boleh berjalan beberapa hari; **tenggat diatur Kadep/Kadiv**, staff tidak bisa mengubahnya. [DECIDED]
4. **Laporan harian staff.** Setiap hari kerja, satu catatan progres per tugas aktif (apa yang dikerjakan, progres %, status) + catatan umum opsional. Progres tugas hanya berubah lewat laporan ini. Hari kerja tanpa laporan ditandai "bolong". AI merapikan → staff bisa edit. Dibaca Kadep & Kadiv. [DECIDED] *(v2.4: tidak wajib tiap hari lagi, lihat §12.12.)*
5. **Rekap AI per anggota.** Ringkasan tugas & laporan satu orang untuk periode tertentu (default: 1 minggu).
6. **Pengingat sederhana (tanpa AI).** Daftar tugas yang mendekati atau lewat tenggat, tampil di aplikasi.
7. **Kantor virtual 3D.** Meja per staff dibuat otomatis; klik meja → lihat tugas & laporan orang itu. Indikator sederhana (mis. ada tugas terlambat).
8. **Tampilan biasa (2D/daftar)** untuk semua fungsi di atas, sebagai fallback dan untuk kerja cepat.
9. **Log aktivitas.** Siapa melakukan apa dan kapan (tugas dibuat, status diubah, laporan dikirim, rekap diminta). *(16 Des 2026, permintaan user: menu Aktivitas dibuka dengan **Rekap pekerjaan** — filter tanggal, anggota, status, jenis, kata kunci + grafik; log ini jadi tab "Log sistem".)*

## 4.2 Di luar MVP (nanti)
Notifikasi email/WhatsApp, chat antar pengguna, ~~upload file/lampiran~~ (masuk di v2.5, §12.13), rekap departemen/divisi otomatis terjadwal, aplikasi mobile, multi-divisi, integrasi kalender, avatar yang bisa dikustom.

# 5. AI

## 5.1 Fitur AI MVP
| Fitur | Untuk | Input | Output |
|---|---|---|---|
| ~~Rapikan laporan harian~~ | — | Dihapus di v2.3 (§12.2) | — |
| Rekap anggota | Kadiv, Kadep | Catatan progres satu orang dalam 7 / 30 / 90 hari | Bagian tetap: Selesai, Berjalan, Kendala (dari AI) + Izin/libur (dari data) |

## 5.2 Aturan AI [DECIDED]
- Dipanggil dari **server aplikasi (Vercel)** ke **OpenRouter**, memakai model gratis (`:free`). Aktif 24 jam.
- Akun OpenRouter **dibuat user sebagai akun kantor** (bukan akun pribadi), tanpa kartu kredit. API key hanya di environment Vercel.
- **Nama orang disamarkan** sebelum dikirim (mis. "Staff A") dan dikembalikan setelah hasil diterima.
- Permintaan tetap dicatat di `ai_jobs` dengan status *Menunggu AI*, *Diproses*, *Selesai*, *Gagal*, agar bisa diulang bila kena batas pemakaian gratis.
- Ditolak: **9Router** (memakai langganan pribadi, melanggar aturan penyedia), **Hermes Agent** untuk MVP (butuh mesin yang nyala terus; tugas kita cukup satu panggilan API). Hermes bisa dipertimbangkan setelah MVP (mis. bot pengingat).
- AI **tidak boleh mengarang**: hanya merangkum data yang diberikan; hasil selalu ditandai sebagai buatan AI dan bisa diedit.
- Model: **[OPEN]** — dipilih dari model gratis OpenRouter lewat tes contoh laporan bahasa Indonesia (disamarkan). Batas gratis dan syarat data dicek saat memilih.

# 6. ARSITEKTUR [DECIDED: full cloud, 3 Des 2026]

```
Kadiv / Kadep / Staff (browser, dari kantor atau rumah)
      │
      ▼
Aplikasi web (Next.js) — Vercel, paket gratis, nyala 24 jam
      │
      ▼
Supabase — database Postgres + login + aturan akses (paket gratis)

Server Vercel ──► OpenRouter ──► model AI gratis
```

Cara kerja AI:
1. Pengguna mengirim laporan / meminta rekap → server menyimpan **job** di `ai_jobs` (*Menunggu*).
2. Server langsung memanggil OpenRouter (nama disamarkan), lalu menulis hasilnya ke Supabase (*Selesai* / *Gagal*).
3. Job yang gagal (mis. kena batas gratis) bisa diulang dari tampilan.

Laptop kantor **tidak dipakai lagi** sebagai server AI.

## 6.1 Stack [DECIDED]
| Bagian | Teknologi | Alasan |
|---|---|---|
| Aplikasi web | Next.js + React + TypeScript + Tailwind | Sudah dipakai di v1; gratis di Vercel |
| Database + login + aturan akses | Supabase (Postgres, Auth, Row Level Security) | Login aman siap pakai; aturan Kadiv/Kadep/Staff ditegakkan di database |
| AI | OpenRouter (API OpenAI-compatible, model gratis), dipanggil dari server Next.js | Tanpa mesin sendiri; model bisa diganti tanpa ubah kode |
| Kantor 3D | React Three Fiber (Three.js) + aset glTF low-poly CC0 | Jalan di browser masing-masing pengguna, bukan di server |
| Hosting | Vercel (gratis) + Supabase (gratis) + OpenRouter (model gratis) | Rp0 |

Yang **tidak dipakai lagi** dari v1: backend FastAPI, SQLite, orchestrator Manager→Developer→QA, sandbox Docker, sistem approval eksekusi kode.

# 7. DATA MODEL AWAL [PROPOSED]

- `departments` — id, nama.
- `profiles` — id (= akun login), nama, peran (`kadiv`/`kadep`/`staff`), department_id (kosong untuk Kadiv), aktif, posisi meja.
- `tasks` — id, judul, deskripsi, assigned_to, created_by, tenggat, status, dibuat/diubah.
- `task_updates` — id, task_id, tanggal, catatan, progres, status, jam kirim (boleh beberapa per hari sejak 23 Des 2026, §12.12).
- `daily_reports` — id, staff_id, tanggal, catatan umum, draft AI, isi final, dikirim_pada (satu per staff per hari).
- `ai_jobs` — id, jenis (`rapikan_laporan`/`rekap_anggota`), diminta_oleh, target_staff, periode, status, hasil, error, model, waktu diminta/mulai/selesai.
- `activity_logs` — id, pelaku, aksi, objek, waktu.

Meja di kantor 3D **dibuat dari `profiles`** (satu meja per staff aktif), dikelompokkan per departemen.

# 8. KEBUTUHAN NON-FUNGSIONAL

- **Keamanan:** login wajib; password dikelola Supabase Auth; HTTPS; aturan akses lewat Row Level Security; kunci rahasia (service key Supabase, API key OpenRouter) **hanya** di environment server Vercel, tidak pernah di browser; tidak ada pendaftaran publik.
- **Privasi:** isi laporan dikirim ke OpenRouter/penyedia model dengan nama disamarkan. Data tersimpan di Supabase. User menilai aman; konfirmasi ke kantor disarankan. [OPEN: konfirmasi kantor]
- **Performa:** halaman biasa < 2 dtk; rapikan laporan & rekap target < 30 dtk.
- **Ketersediaan:** aplikasi & AI 24 jam (AI dibatasi kuota gratis harian penyedia).
- **Perangkat pengguna:** kantor 3D harus jalan di laptop kantor biasa (low-poly, tanpa efek berat). Jika perangkat lemah → otomatis/manual pindah ke tampilan biasa.
- **Backup:** ekspor database berkala [OPEN: frekuensi & tempat].
- **Batas paket gratis:** dipantau (ukuran database, kuota bandwidth). Supabase gratis bisa dijeda jika lama tidak dipakai — perlu dicek. [OPEN]

# 9. ROADMAP

| Phase | Isi | Selesai jika |
|---|---|---|
| 0 | ~~Tes model di laptop kantor~~ — dibatalkan (AI pindah ke cloud). Pemilihan model pindah ke Phase 3 | — |
| 1 | Supabase: skema, login, peran, Row Level Security + test aturan akses | Kadep tidak bisa membaca departemen lain (terbukti lewat test) |
| 2 | Aplikasi web tampilan biasa: departemen, anggota, tugas, laporan harian, pengingat, log | Alur Kadiv→Kadep→Staff jalan tanpa AI |
| 3 | Integrasi OpenRouter + `ai_jobs` + penyamaran nama + rapikan laporan & rekap anggota; pilih model gratis lewat tes | Laporan dirapikan < 30 dtk; job gagal bisa diulang |
| 4 | Kantor virtual 3D (meja otomatis, klik meja → detail) | Jalan lancar di laptop pengguna biasa |
| 5 | Deploy (Vercel + Supabase), backup, uji dari rumah | 8 pengguna memakai selama 1–2 minggu |

# 10. PERTANYAAN TERBUKA
1. Model AI final (model gratis OpenRouter, dari tes di Phase 3).
2. Persetujuan kantor bahwa data laporan disimpan di Supabase (cloud).
3. ~~Perlu upload lampiran/foto dokumentasi di MVP?~~ Diputuskan 14 Des 2026: ya, lihat §12.13.
4. Akun pertama (Kadiv) dibuat bagaimana — oleh admin saat setup?
5. Lupa password: reset lewat email (Supabase) atau direset oleh Kadiv? *(14 Des 2026: anggota bisa **ganti password sendiri** dari menu akun, wajib isi password lama; password awal tetap dari pimpinan. Lupa password masih lewat pimpinan.)*
6. ~~Hari libur nasional~~ — diputuskan 12 Des 2026, lihat §12.11.
7. Aset 3D final & lisensinya.
8. Frekuensi backup.

# 11. KRITERIA MVP BERHASIL
Kadiv membuat departemen & anggota → Kadep memberi tugas → staff mengirim laporan progres harian per tugas yang dirapikan AI → Kadep/Kadiv membaca laporan dan meminta rekap AI per anggota → Kadep tidak bisa melihat departemen lain → kantor 3D menampilkan meja setiap staff → semuanya Rp0 dan bisa diakses dari rumah.

---

# 12. v2.3 — FOKUS KPI [DECIDED 11 Des 2026]

Ide user setelah mencoba Phase 3, disetujui user 11 Des 2026. Jika bertentangan dengan bagian di atas (mis. §5.1 "Rapikan laporan harian"), bagian ini yang berlaku. Pertanyaan di §12.9 tetap [OPEN].

## 12.1 Tujuan
Kalau aplikasi ini dipakai kantor, nilai utamanya adalah **membantu KPI**: riwayat pengerjaan tiap anggota tersimpan rapi, sehingga saat penilaian pimpinan punya bukti (tugas apa, kapan selesai, tepat waktu atau tidak, seberapa rutin melapor).

**Angka KPI dihitung dari data, bukan dari AI.** AI hanya merangkum. Angka adalah bahan diskusi untuk pimpinan, bukan nilai akhir. Bobot dan indikator resmi kantor [OPEN].

## 12.2 AI dipangkas (hemat kuota, lebih bermanfaat)
- **Dihapus:** AI di sisi staff (✦ Perbaiki kalimat). Tambahannya kecil dibanding kuota yang dipakai. Staff cukup menulis apa adanya.
- **Dihapus dari tampilan:** draft lama "Dirapikan AI" (format Markdown berantakan) dan tombol "Minta rekap AI (segera)" di kantor 3D.
- **Tetap, untuk pimpinan saja:** rekap per anggota per periode (minggu / bulan / triwulan). Format diperbaiki: model diminta mengisi struktur tetap (Selesai, Berjalan, Kendala, Catatan), lalu aplikasi yang menampilkannya sebagai daftar rapi, bukan teks mentah.
- **Pengingat tetap tanpa AI.** Pengingat (tenggat dekat, lewat tenggat, belum lapor, checkpoint terlewat) dihitung dari data: lebih pasti, tidak pernah salah tangkap, dan tidak makan kuota.

## 12.3 Target & checkpoint
Tiga tingkat, tidak lebih:

```
Target (tahunan / bulanan, dibuat Kadiv/Kadep, opsional)
  └─ Tugas (seperti sekarang: penerima, tenggat, laporan harian)
       └─ Checkpoint (langkah kecil dengan tanggal target, dicentang staff saat lapor)
```

- Contoh: Target "Digitalisasi arsip 2027" → Tugas "Scan arsip 2020" → Checkpoint "Gedung A selesai (15 Jan)", "Gedung B selesai (31 Jan)".
- Tugas yang punya checkpoint: progres % dihitung otomatis dari checkpoint yang selesai. Tugas tanpa checkpoint: progres diisi staff seperti sekarang.
- Checkpoint dibuat pimpinan saat memberi tugas (atau sesudahnya di detail tugas); staff hanya boleh menambah di tugas sampingannya sendiri. [DECIDED 14 Des 2026]
- Tanggal checkpoint tidak boleh melewati tenggat tugas (dicek di form). Tugas telat hanya dinilai dari tenggat; checkpoint terlewat cuma peringatan dan **tidak memengaruhi KPI** [DECIDED 23 Des 2026, menggantikan KPI "Checkpoint tepat waktu"].
- Target dibuat Kadiv (seluruh divisi atau departemen mana pun) dan Kadep (departemennya sendiri). Checkpoint selalu opsional. [DECIDED 14 Des 2026]
- Centang checkpoint: pemegang tugas atau atasannya (fungsi `tick_checkpoint`). Semua dicentang = Selesai; batal centang membuka lagi tugasnya. Update progres staff tidak bisa menimpa progres dari checkpoint.
- Tidak ada edit target/checkpoint: hapus lalu buat ulang. Progres target = rata-rata progres tugas yang dikaitkan; menghapus target tidak menghapus tugasnya.

## 12.4 Indikator per anggota (dari data)
| Indikator | Cara hitung |
|---|---|
| Tugas selesai | jumlah tugas Selesai di periode |
| Tepat waktu | % tugas selesai ≤ tenggat |
| Rata-rata telat | hari lewat tenggat, untuk tugas yang telat |
| Kedisiplinan lapor | hari ada laporan ÷ hari kerja |
| Terkendala | jumlah tugas yang pernah berstatus Terkendala |
| Tugas sampingan | jumlah tugas yang ditambah sendiri |

- **Tanggal selesai** (23 Des 2026): checkpoint terakhir dicentang, atau tanpa checkpoint, update yang membuat tugas jadi Selesai. Tugas yang **dibuka lagi** tidak dihitung selesai; kalau diselesaikan lagi, yang dipakai tanggal selesai yang baru.
- **Checkpoint tidak memengaruhi KPI** [DECIDED 23 Des 2026]; yang dilihat selesai atau tidaknya pekerjaan. Checkpoint hanya alat bantu progres.
- **Jumlah update** di kartu, Mingguan, dan Bulanan menghitung catatan tertulis, file, dan centang checkpoint dari pengerjanya sendiri (di tab KPI hanya catatan tertulis), sama dengan "Update hari ini" di Ringkasan dan Laporan Tim serta Rekap Pekerjaan.

## 12.5 Tugas Tim (pimpinan)
- Bagian atas: **"Perlu perhatian"**, yaitu tugas lewat tenggat, tanpa laporan 2 hari kerja, Terkendala, atau checkpoint terlewat. Pimpinan langsung tahu harus menanyakan apa ke siapa.
- Bisa dilihat **per anggota** (baris per orang, tugasnya di dalam) atau **per target** (progres target = gabungan tugasnya).
- Klik tugas → detail: checkpoint, riwayat laporan, lampiran, tenggat.
- **Dikelompokkan per bulan atau per minggu** [DECIDED 23 Des 2026] menurut **tenggat** tugas (minggu = Senin–Minggu), periode terbaru di atas, "Tanpa tenggat" paling bawah. Judul periode memuat jumlah selesai dan lewat tenggat (dari semua status, mengikuti filter anggota). Periode berjalan dan yang punya tugas lewat tenggat langsung terbuka; sisanya dibuka dengan klik. Ada pilihan **tahun, bulan, dan minggu** (minggu hanya di "Per minggu"), masing-masing dengan "Semua"; tugas tanpa tenggat hanya tampil saat semuanya "Semua". **Tugas Saya** (staff) memakai kelompok yang sama; di tab Aktif semua periode terbuka dan tenggat terdekat di atas, supaya pekerjaan mendesak tidak tersembunyi.
- **Filter jenis tugas** [DECIDED 28 Des 2026], di Tugas Tim dan Tugas Saya: semua jenis, tugas RKA, tugas sampingan, atau tugas lain dari pimpinan di luar RKA.
- **Tampilan Kalender** [DECIDED 28 Des 2026], di Tugas Tim dan Tugas Saya (pilihan Daftar/Kalender). Toolbar: judul periode dengan ‹ Hari ini ›; pilihan **Bulan / Minggu / Hari / Agenda** dan tombol **+ Tugas baru** (pimpinan); kotak cari (judul tugas, dan nama anggota di Tugas Tim); filter anggota, status, dan jenis. Tugas ditaruh di tanggal **tenggatnya** (tugas tidak punya jam, jadi Minggu dan Hari tanpa slot jam) dengan warna lewat tenggat/terkendala/berjalan/selesai; hari libur ditandai. Klik tugas → detail di bawah kalender; klik tanggal atau "+n lagi" → tampilan Hari. Pimpinan bisa klik **+** di tanggal hari ini atau sesudahnya untuk membuka form tugas baru dengan tenggat itu. Tugas tanpa tenggat tidak tampil di kalender.

## 12.6 Laporan Tim jadi galeri kartu anggota
- Grid **kartu ala ID card**: foto/inisial, nama, jabatan, departemen, jumlah tugas aktif, status hari ini (sudah/belum lapor), dan 2–3 angka singkat (tepat waktu %, kedisiplinan lapor %).
- Klik kartu → **halaman anggota** dengan tab: **Hari ini**, **Mingguan**, **Bulanan**, **Per tugas**, **KPI**. Tombol Rekap AI ada di halaman ini.
- **Kartu per tanggal** [DECIDED 28 Des 2026]: tanggal yang dipilih mengubah kartu, yaitu status update hari itu ("Update …" atau "Tidak ada update …") dan angka 30 hari sampai tanggal itu. Jumlah tugas aktif tetap kondisi sekarang.
- Foto profil butuh penyimpanan file (Supabase Storage) [OPEN]; sementara pakai inisial berwarna atau wajah figur 3D.

## 12.7 Tambahan data
- `targets`: id, judul, jenis periode (tahun/bulan), mulai, akhir, department_id, dibuat_oleh.
- `tasks.target_id` (opsional).
- `checkpoints`: id, task_id, judul, tanggal target, selesai_pada, diselesaikan_oleh.
- Aturan akses mengikuti tugas/departemen yang sudah ada (RLS), dan perubahan dicatat di log aktivitas.

## 12.8 Urutan kerja usulan
| Langkah | Isi |
|---|---|
| A | Bersih-bersih AI: hapus AI staff & tampilan draft lama, rapikan format rekap |
| B | Laporan Tim: galeri kartu + halaman anggota (Hari ini / Mingguan / Bulanan / Per tugas) + angka KPI |
| C | Target & checkpoint |
| D | Tugas Tim: "Perlu perhatian", tampilan per anggota / per target |
| — | Lanjut Phase 4 (3D) dan Phase 5 (deploy) |

## 12.9 Pertanyaan terbuka v2.3
1. Indikator KPI resmi kantor apa saja, dan bobotnya?
2. Staff boleh melihat angka KPI dirinya sendiri?
3. ~~Target tahunan dibuat siapa?~~ Kadiv & Kadep (14 Des 2026).
4. ~~Checkpoint wajib?~~ Selalu opsional (14 Des 2026).
5. ~~Foto profil~~ — diputuskan: template tampilan, lihat §12.10.

## 12.10 Template tampilan anggota [DECIDED 12 Des 2026]
- 8 template jadi (pria rapi, pria berkacamata, pria ikal, pria botak berjenggot, berjilbab navy, berjilbab dusty pink, wanita rambut panjang, wanita rambut sebahu). Tiap orang memilih sendiri lewat menu akun; tidak ada editor bebas, tidak ada upload foto.
- Satu template dipakai di avatar 2D (kartu Laporan Tim, dll.) dan figur kantor 3D.
- Belum memilih → default dari jenis kelamin. Ganti tampilan hanya untuk diri sendiri (fungsi `set_my_look`).

## 12.11 Hari libur & ketidakhadiran [DECIDED 12 Des 2026]
- ~~Hari wajib lapor~~ (dihapus di v2.4, §12.12). Hari kerja = Senin–Jumat, bukan hari libur kantor, dan orang itu tidak sedang izin yang disetujui. Dipakai untuk menghitung tanda "sepi update" (§12.12) dan bagian "Izin/libur" di rekap AI.
- **Kalender libur** (libur nasional, cuti bersama, libur kantor): satu daftar untuk semua orang, diisi manual oleh **Kadiv dan Kadep** (±20 tanggal per tahun). Tidak menarik dari API luar.
- **Ketidakhadiran** per orang: Izin / Sakit / Cuti / Dinas luar, rentang tanggal, keterangan singkat. **Alur pengajuan (direvisi 12 Des 2026):** staff mengajukan → Kadep departemennya (atau Kadiv) **Setujui / Tolak**. Kadep mengajukan ke Kadiv. Pimpinan yang mencatat langsung untuk anggotanya (pilih orang di form) → otomatis disetujui; izin Kadiv sendiri juga langsung disetujui. **Hanya yang disetujui** dihitung tidak wajib lapor. Pengajuan yang masih menunggu boleh dibatalkan pengajunya; pimpinan boleh menghapus catatan anggotanya. Tidak bisa diubah, hapus lalu ajukan ulang. Semua (ajukan, setujui, tolak, hapus) masuk log aktivitas.
- Update di hari libur/izin tetap boleh. Tenggat yang jatuh di hari libur tidak digeser otomatis. Tidak ada izin setengah hari.

## 12.12 Update progres tidak wajib harian [DECIDED 12 Des 2026]
- Yang dipantau **tenggat**, bukan laporan harian. Staff tetap bisa update progres per tugas kapan saja (boleh beberapa kali sehari, tidak bisa mundur tanggal); kumpulannya jadi **riwayat pengerjaan** yang dilihat atasan.
- **Riwayat per update** [DECIDED 23 Des 2026]: tiap simpan jadi entri sendiri dengan hari, jam, dan tanggal; tidak menimpa update sebelumnya dan tidak bisa diubah setelah dikirim (ditegakkan di database). Klik satu update = pop up berisi catatan, lampiran, checkpoint yang dicentang, dan komentar update itu. **Update yang sudah dikirim terkunci**: file dan centang yang datang sesudahnya jadi entri baru dengan jamnya sendiri, tidak masuk ke update lama. File/centang maksimal 15 menit sebelum update disimpan dianggap bagian dari update itu. Di halaman update staff riwayat tampil mendatar (kiri ke kanan dari yang paling awal, bisa digeser, terbuka di yang terbaru), di antara kartu tugas dan Lampiran. Tombol "+ Update baru" ada di kartu tugas (juga yang sudah selesai), di riwayat, dan di pop up update. Centang dan lampiran staff juga dihitung sebagai aktivitas (tanda "Update hari ini" dan "hari kerja tanpa update"). Tanggal selesai tugas ber-checkpoint = centang terakhir, jadi update susulan tidak menggeser KPI. Arahan pimpinan tetap hanya di Lampiran.
- Dihapus: "Belum lapor hari ini", "Bolong X hari", banner "belum dilaporkan", daftar "Belum lapor" di Ringkasan, KPI "rajin lapor", bagian "Tidak lapor" di rekap AI.
- Pengingat: lewat tenggat, tenggat ≤2 hari, Terkendala.
- Sinyal lunak untuk atasan: tugas belum selesai yang **tidak ada update ≥5 hari kerja** (akhir pekan, hari libur, izin yang disetujui tidak dihitung). Hanya tanda, bukan pelanggaran.
- KPI: tugas selesai, % tepat waktu, rata-rata telat, pernah terkendala, tugas sampingan, dan **jumlah update** (info saja).
- Izin/libur tetap dicatat dan di-ACC (§12.11) sebagai catatan kehadiran; tidak lagi memengaruhi KPI.

## 12.13 Lampiran file [DECIDED 14 Des 2026]
- Di kartu Lampiran tugas, selain link bisa **unggah file**: PDF, Word, Excel, PowerPoint, gambar (PNG/JPG/WebP), TXT/CSV, ZIP. Maks **10 MB per file** (kuota Supabase gratis 1 GB total); file besar tetap lewat link Drive.
- Disimpan di Supabase Storage, bucket **privat** `lampiran`; diunduh lewat link bertanda tangan yang berlaku 60 detik.
- **Pratinjau di aplikasi** (14 Des 2026): PDF, gambar, TXT, Word (.docx, lewat `docx-preview`) dan Excel/CSV (lewat SheetJS resmi dari cdn.sheetjs.com, maks 500 baris) ditampilkan di browser tanpa disimpan ke perangkat; file tidak dikirim ke layanan lain. .doc, .ppt/.pptx, .zip tetap diunduh. Pratinjau tidak menambah penyimpanan Supabase, hanya kuota transfer.
- Aturan akses sama dengan link: yang bisa melihat tugas bisa mengunduh; pemegang tugas atau atasannya mengunggah; pengunggah atau atasannya menghapus. File tidak bisa ditimpa. Unggah/hapus dicatat di log.
- Batasan: file tidak ikut terhapus otomatis saat tugasnya dihapus (sisa file di Storage dibersihkan manual bila perlu). Persetujuan kantor soal data di Supabase tetap [OPEN].
- Lampiran dipisah otomatis menurut pengunggah (16 Des 2026): dari Kadiv/Kadep = **Arahan pimpinan**, dari pengerja tugas = **Hasil kerja**.

## 12.14 Komentar per update [DECIDED 16 Des 2026]
- Atasan dan pemegang tugas bisa berkomentar di tiap update progres. Bukan chat bebas (chat tetap di luar MVP).
- Yang bisa melihat tugas bisa membaca; komentar tidak bisa diedit, hanya dihapus penulisnya; tercatat di log.
- Staff melihat tanda di Tugas Saya sampai dia membalas. Tidak ada notifikasi email/WA atau tanda "dibaca".

## 12.15 Tugas inti, ruangan departemen & RKA [DISETUJUI bertahap; Tahap 1 & 2: 16 Des 2026]
- **RKA = tugas inti** [DECIDED 17 Des 2026, menggantikan lapisan "Tugas inti"/"Target" §12.3]: satu uraian kegiatan RKA (`plans`) = satu tugas inti departemen. Persentasenya = rata-rata progres tugas anggota di bawahnya, tanpa bobot. Persentase departemen = rata-rata RKA yang sudah dibuat tugas. Tabel `targets` dibiarkan, tetapi tidak dipakai aplikasi lagi.
- **Yang dihitung di persentase RKA** [DECIDED sementara, 23 Des 2026]: hanya tugas yang terhubung ke RKA (`tasks.plan_id`). Tugas sampingan dan tugas pimpinan tanpa RKA **tidak ikut**. Staff tidak bisa menghubungkan tugas sampingannya ke RKA (ditolak database); Kadep/Kadiv bisa, lewat pilihan RKA di detail tugas, dan sejak itu tugasnya ikut dihitung (label "Sampingan" tetap). Untuk KPI orangnya, semua tugas tetap masuk hitungan selesai, aktif, dan jumlah update; tepat waktu hanya dinilai pada tugas yang punya tenggat dan checkpoint yang bertanggal.
- **Tanggal mulai dan tenggat ditetapkan Kadep/Kadiv** per tugas, **sekali saja** [DECIDED 18 Des 2026]: setelah pop up peringatan, keduanya terkunci untuk siapa pun (ditegakkan di database) supaya KPI tidak bisa diubah-ubah. Tugas sampingan boleh diberi tenggat satu kali.
- **Justifikasi keterlambatan** [DECIDED 18 Des 2026]: checkpoint yang dicentang lewat tanggalnya, atau tugas yang diselesaikan lewat tenggat, wajib diberi alasan dulu oleh staff atau atasannya (ditegakkan di database). Satu justifikasi per checkpoint/tugas, terkunci setelah dikirim, tercatat di log. Tidak ada terima/tolak: tugas yang telat tetap dihitung telat di KPI, justifikasi hanya keterangan.
- **Kolom Justifikasi di RKA** [DECIDED 23 Des 2026]: RKA yang lewat akhir jadwalnya (belum selesai, belum dibuat tugas, atau selesai sesudahnya) ditandai "Lewat jadwal" dan perlu alasan dari Kadep departemennya atau Kadiv. Satu per RKA, terkunci setelah dikirim, tercatat di log (`justifikasi_rka`), terbaca oleh anggota departemen di tabel Roadmap. Tidak memblokir pekerjaan dan tidak mengubah KPI.
- **Tanggal tidak bisa diakali** (23 Des 2026, ditegakkan di database): tenggat baru tidak boleh sebelum hari ini; checkpoint baru juga tidak, kecuali di tugas yang sudah lewat tenggat (tanggalnya = tenggat itu). Checkpoint yang sudah lewat tanggalnya tidak bisa dihapus siapa pun, hanya dicentang dengan justifikasi. Tugas dan checkpoint-nya disimpan sekaligus: berhasil semua atau tidak sama sekali.
- **Tugas tidak boleh mulai sebelum jadwal RKA-nya** [DECIDED 18 Des 2026] (ditegakkan di database). Tenggat boleh melewati akhir jadwal RKA; telat tetap dinilai dari tenggat tugas. Ketepatan waktu dinilai dari tenggat itu; jadwal RKA hanya pedoman dan tidak dipakai menilai. Penetapan tercatat di log.
- Tahap: 1) tugas inti + tanggal mulai (jadi); 2) ruangan 3D per departemen yang bisa diklik (jadi); 3) import RKA dari Excel (jadi); 4) riwayat per RKA (belum dimulai).
- **Ruangan:** tiap departemen punya ruangan bersekat berisi staffnya; Kadep punya ruang sendiri di sebelah ruang Kadiv; klik lantai atau tombol ruangan = RKA per tahun, persentase, dan tugas anggotanya. Ruang Kadiv = RKA semua departemen, hanya untuk Kadiv. Staff juga melihat RKA departemennya di Beranda (tanpa 3D).
- **Staff boleh melihat semua tugas RKA di departemennya** [DECIDED 16 Des 2026]: judul, nama, status, progres, jadwal (fungsi `target_tasks`). Update, komentar, lampiran, checkpoint tetap tertutup.
- **Kadep sementara** [DECIDED 16 Des 2026]: satu Kadep bisa memimpin departemen lain yang belum punya Kadep (`departments.acting_head`), dengan hak yang sama seperti di departemennya sendiri. Diatur Kadiv di Anggota → Departemen; tercatat di log. Dipakai untuk Software dan Infra selama Kadep masih satu.
- Nama semua departemen terlihat oleh semua anggota (untuk ruangan di kantor); isinya tetap tertutup.
- **Kadep punya halaman Tugas Saya** (23 Des 2026) untuk mengerjakan tugas dari Kadiv.
- **Anggota nonaktif** (23 Des 2026): tercantum di halaman Anggota dengan tombol **Aktifkan lagi**; tugasnya tetap tampil di Tugas Tim dengan tanda "(nonaktif)". Mengalihkan atau membatalkan tugas belum ada [OPEN].
- **Pindah departemen** diatur Kadiv di kartu Anggota, atau Kadep antar departemen yang dia pimpin. Tugas ikut orangnya; tercatat di log (`anggota_dipindah`).
- **RKA tidak berjalan sendiri** [DECIDED 17 Des 2026]: selama belum dibuat tugas, uraian RKA tanpa orang dan tenggat, tidak dihitung telat, tidak masuk KPI maupun persentase. Kadep/Kadiv membuat tugas dari acuan lewat **Buat tugas**: judul dan rincian terisi dari RKA (bisa diubah), sedangkan orang (satu atau beberapa), tanggal mulai, dan tenggat selalu diisi sendiri. Tiap orang mendapat tugas sendiri (`tasks.plan_id`). Satu acuan boleh dipakai berkali-kali.
- **Papan roadmap** di dinding kantor 3D (dan tombol di panel Kantor serta Tugas Tim): RKA per tahun sebagai roadmap atau tabel. Anggota melihat departemennya, Kadiv semua.
- **Lewat tenggat** tampil di kartu Laporan Tim, KPI, dan rekap AI. Di rekap AI bagian ini ditambahkan dari data, bukan ditulis model.
- **Jadwal RKA sekali tetap** [DECIDED 18 Des 2026]: jadwal boleh kosong saat RKA dibuat, tetapi wajib diisi sebelum **Buat tugas**. Sekali ditetapkan (dengan pop up peringatan), RKA terkunci: judul, rincian, dan jadwalnya tidak bisa diubah siapa pun, ditegakkan di database. Penetapan tercatat di log (`rencana_diubah`).
- **Riwayat kerja tidak boleh hilang** [DECIDED 18 Des 2026], ditegakkan di database: RKA yang sudah punya tugas, tugas beserta update-nya, dan checkpoint yang sudah dicentang tidak bisa dihapus siapa pun lewat aplikasi. RKA tanpa tugas masih bisa dihapus (salah input) dan tercatat di log beserta jadwalnya. Pindah RKA pada tugas juga tercatat (`rka_tugas_diubah`).
- Form tugas punya pilihan RKA (opsional, "Di luar RKA" boleh); isinya hanya RKA departemen anggota itu.
- **Halaman Kantor penuh** [DECIDED 17 Des 2026]: 3D memenuhi halaman. Panel kanan hanya muncul saat karyawan diklik; klik ruangan (lantai atau tombolnya) membuka pop up besar berisi RKA dan tugas anggotanya.
- **Import RKA** [DECIDED 17 Des 2026]: dari file RKA kantor (.xlsx), sheet "Kertas Kerja", kolom Uraian Kegiatan. Satu kegiatan = satu acuan; bulan yang berisi anggaran jadi jadwal RKA dan ditulis di rincian. Departemen dipilih pimpinan per baris sebelum disimpan. File hanya dibaca di browser; nilai rupiah tidak disimpan. Kegiatan berjudul sama di tahun yang sama tidak diimpor ulang.

## 12.16 Laporan bulanan Word [DECIDED 28 Des 2026, tahap 1 tanpa AI]

Pimpinan mengunduh laporan bulanan divisi sebagai file Word (.docx) yang bisa diedit, mengikuti bentuk laporan bulanan kantor. Tahap 1 disusun seluruhnya dari data oleh kode, tanpa AI.

- **Tempat:** halaman Laporan Tim, pilih bulan dan tahun, lalu **Unduh Word**. Kadiv mendapat semua departemen; Kadep hanya departemen yang ia pimpin (mengikuti hak akses data).
- **Isi dari data:** memo internal mengikuti template kantor (tabel Nomor/Tanggal/Dari/Kepada/Perihal, isi dan tanda tangan di dalam tabel, tembusan, kotak paraf per Kepala Departemen untuk memo Kadiv; nomor urut memo diisi manual; memo Kadep ditujukan ke Kepala Divisi), lalu per departemen: RKA yang dikerjakan pada bulan itu (status, progres per akhir bulan, jadwal RKA, tabel tugas, catatan update dan kendala bulan itu), kegiatan di luar RKA, dan rekap jumlah tugas selesai per bulan sejak Januari dibanding bulan sebelumnya. Teks tetap memo (nama perusahaan, memo dasar, tembusan) ada di `OFFICE` pada `web/lib/monthly.ts`.
- **Sampul:** Kadiv menyimpan satu **sampul tetap** (PNG/JPG maks 10 MB) di bucket privat Supabase `sampul` (Kadiv & Kadep bisa membaca, hanya Kadiv yang mengganti; staff tidak melihat). Saat unduh, baris bulan di sampul ditimpa pita terang bertuliskan bulan laporan (posisi disesuaikan dengan desain sampul 2026; tahun di gambar tidak diganti, jadi sampul diganti tiap tahun). Pimpinan juga bisa memilih gambar lain untuk sekali unduh (dipakai apa adanya, tidak disimpan). Sampul satu halaman penuh di antara memo dan laporan. Nomor halaman laporan mulai dari 1; memo dan sampul tanpa header/footer. Logo kop surat di memo belum ikut [OPEN].
- **Diisi manual di Word:** anggaran dan prognosa, pemakaian fotokopi, dokumentasi foto. Bagian ini muncul sebagai judul dengan teks penanda kuning. Nilai rupiah tetap tidak disimpan di aplikasi.
- File dibuat di browser, tidak disimpan di server. Tanpa library baru (memakai pembuat zip dari SheetJS yang sudah ada).
- **Tahap 2 [OPEN]:** paragraf ringkasan per kegiatan ditulis AI dari catatan update, ditandai buatan AI.
