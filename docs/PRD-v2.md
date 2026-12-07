# AI OFFICE
## Product Requirements Document (PRD) — v2.0

**Versi:** 2.2 (v2.0 disetujui user 3 Desember 2026; v2.1 3 Desember 2026: AI pindah ke cloud lewat OpenRouter, tugas multi-hari dengan laporan harian per tugas; v2.2 7 Desember 2026: hierarki dikoreksi user, Divisi (Kadiv) di atas Departemen (Kadep))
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
4. **Laporan harian staff.** Setiap hari kerja, satu catatan progres per tugas aktif (apa yang dikerjakan, progres %, status) + catatan umum opsional. Progres tugas hanya berubah lewat laporan ini. Hari kerja tanpa laporan ditandai "bolong". AI merapikan → staff bisa edit. Dibaca Kadep & Kadiv. [DECIDED]
5. **Rekap AI per anggota.** Ringkasan tugas & laporan satu orang untuk periode tertentu (default: 1 minggu).
6. **Pengingat sederhana (tanpa AI).** Daftar tugas yang mendekati atau lewat tenggat, tampil di aplikasi.
7. **Kantor virtual 3D.** Meja per staff dibuat otomatis; klik meja → lihat tugas & laporan orang itu. Indikator sederhana (mis. ada tugas terlambat).
8. **Tampilan biasa (2D/daftar)** untuk semua fungsi di atas, sebagai fallback dan untuk kerja cepat.
9. **Log aktivitas.** Siapa melakukan apa dan kapan (tugas dibuat, status diubah, laporan dikirim, rekap diminta).

## 4.2 Di luar MVP (nanti)
Notifikasi email/WhatsApp, chat antar pengguna, upload file/lampiran [OPEN], rekap departemen/divisi otomatis terjadwal, aplikasi mobile, multi-divisi, integrasi kalender, avatar yang bisa dikustom.

# 5. AI

## 5.1 Fitur AI MVP
| Fitur | Untuk | Input | Output |
|---|---|---|---|
| Rapikan laporan harian | Staff | Catatan poin-poin staff hari itu + tugas yang disentuh hari itu | Draft laporan rapi (maks ±200 kata) |
| Rekap anggota | Kadiv, Kadep, staff (dirinya) | Tugas & laporan satu orang dalam periode | Ringkasan: selesai, sedang dikerjakan, kendala, saran tindak lanjut |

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
- `task_updates` — id, task_id, tanggal, catatan, progres, status (satu per tugas per hari).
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
3. Perlu upload lampiran/foto dokumentasi di MVP? (Supabase gratis punya penyimpanan file terbatas.)
4. Akun pertama (Kadiv) dibuat bagaimana — oleh admin saat setup?
5. Lupa password: reset lewat email (Supabase) atau direset oleh Kadiv?
6. Hari libur nasional: dihitung sebagai hari tanpa kewajiban laporan? (sekarang hanya Sabtu–Minggu)
7. Aset 3D final & lisensinya.
8. Frekuensi backup.

# 11. KRITERIA MVP BERHASIL
Kadiv membuat departemen & anggota → Kadep memberi tugas → staff mengirim laporan progres harian per tugas yang dirapikan AI → Kadep/Kadiv membaca laporan dan meminta rekap AI per anggota → Kadep tidak bisa melihat departemen lain → kantor 3D menampilkan meja setiap staff → semuanya Rp0 dan bisa diakses dari rumah.
