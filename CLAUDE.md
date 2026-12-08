# Activity Control Web

Aplikasi pengganti workspace Notion "Activity Control" untuk Divisi TEL GMF AeroAsia (manajemen proyek lease transition: project, task, time log, PICA, check list, notes). Backend Supabase; frontend belum dibuat.

## Pemilik dan cara bekerja

- Pemilik: Arief Suwardiman, Department Head TEL-2. Panggil beliau **Abah**.
- Bahasa percakapan, komentar kode, pesan commit dan dokumen: Bahasa Indonesia. Nama tabel, kolom dan kode tetap Inggris.
- Tulisan untuk Abah tidak boleh terbaca seperti tulisan AI: hindari tanda pisah berlebihan, daftar tiga serangkai, bahasa promosi, kalimat "bukan X, tapi Y", poin berawalan teks tebal, dan ringkasan tempelan di akhir bagian.
- Jelaskan singkat dan langsung. Abah sering membaca dari HP.
- Keputusan bisnis (akses, cara hitung, penamaan) ditanyakan ke Abah, jangan ditebak. Keputusan yang sudah diambil tercatat di `docs/akses-per-peran.md` dan `migration/README.md`.
- Jangan pakai design system "Roadmap Produk Digital 50+". Rancangan awal (model akses, alur approval, timer, tampilan) ada di repo `abahaip76/activity-control-powerapps`.

## Status (8 Desember 2026)

- Fase 1, skema database: terpasang di project Supabase **ac-dev** (`ovyzhsyttwfffdlizaji`, organisasi "Leased AC Management", paket gratis, ap-southeast-1).
- Fase 2, akses per peran: RLS, trigger penjaga, RPC `review_task_request` dan `correct_time_log` terpasang. Aturannya di `docs/akses-per-peran.md`.
- Migrasi Notion: rehearsal dengan data asli selesai di ac-dev. Semua 17 database Notion, isi halaman Notes/Management Notes/Library (markdown), dan 430 lampiran (bucket Storage privat `attachments`) sudah masuk dan cocok dengan Notion. Rincian di `migration/README.md`.
- Fase 3, aplikasi web: **berikutnya**. Rencana: React + TypeScript + Vite, Tailwind, deploy ke Netlify, login Supabase Auth dengan email kantor.
- Project produksi Supabase belum dibuat. Migrasi final ke produksi dilakukan setelah aplikasi siap.

## Struktur repo

```
supabase/migrations/   migrasi SQL, nama file = versi di supabase_migrations.schema_migrations ac-dev
supabase/seed/         Master Admin dan Head pertama
migration/             ekspor Notion (export.mjs), muat dan transform (migrate.mjs), isi halaman ke markdown
.github/workflows/     migrasi-notion.yml, dijalankan manual (workflow_dispatch), environment dev/prod
docs/                  akses-per-peran.md: matriks akses dan keputusan Abah
tests/                 uji PGlite: rls.test.mjs, migration.test.mjs, markdown.test.mjs
```

Jalankan semua uji: `cd tests && npm install && npm test`. Uji wajib lulus sebelum migrasi dipasang ke Supabase.

## Aturan database

- Semua waktu `timestamptz` UTC, ditampilkan Asia/Jakarta. Tanggal Notion tanpa jam dibaca sebagai tanggal Jakarta.
- RLS aktif di semua tabel. Fungsi bantu akses ada di schema `private` (security definer, `search_path = ''`). Di policy pakai pola `x = any ((select private.fn())::uuid[])`.
- Login baru memberi akses bila email akun sama dengan `personnel.office_email`. 78 dari 80 personel belum punya email kantor; Abah akan mengirim daftarnya.
- Tipe progress work item (`v_work_item_progress`): `weighted` (bobot x % progress task; task tanpa bobot tidak ikut dihitung), `status` (porsi bobot task Done, bobot kosong dihitung 1; dipakai project yang di Notion Progress Type-nya kosong), `manual`.
- Management Notes (`notes.visibility = 'management'`) hanya untuk Department Head dan Division Head. Keuangan project (`work_item_finance`) dan billing juga hanya untuk mereka.
- Selama migrasi data, `app.migration = 'on'` mematikan notifikasi dan audit. Penyimpangan guard untuk koreksi dan review memakai `app.correction` dan `app.review`.
- Lampiran: `attachments` menunjuk ke file di bucket `attachments` (`storage_path`) atau ke tautan luar (`external_url`). File hanya bisa dibaca oleh yang boleh membaca record induknya.

## Menambah migrasi

1. Tulis file SQL tanpa nomor versi, uji dengan `npm test` (uji memuat semua file di `supabase/migrations` urut nama).
2. Pasang ke ac-dev. Setelah terpasang, ganti nama file dengan versi dari `supabase_migrations.schema_migrations`, lalu catat di `README.md`.
3. Hindari `delete`, `drop` dan `truncate` di migrasi dan fungsi transform bila ada cara lain; transform harus aman diulang (upsert lewat `notion_id`) dan tidak menghapus data aplikasi.
4. Commit dan push ke branch kerja (`claude/...` untuk sesi Claude Code), lalu buka PR ke `main` di `abahaip76/activity-control-web`.

## Migrasi Notion

- Notion tetap hanya dibaca. Integrasi `Activity Control Export` (Read content saja) terhubung ke halaman Activity Control dan MANTEL.
- Secret GitHub di environment `dev`: `NOTION_TOKEN`, `SUPABASE_DB_URL` (Session pooler, port 5432), `SUPABASE_SERVICE_ROLE_KEY` (secret key `sb_secret_`). Jangan pernah menyalin nilai secret ke repo atau chat.
- Jalankan dari tab Actions: workflow "Migrasi Notion", langkah `semua`, target `dev`. Hasilnya dibaca lewat `select * from stg_notion.validation_report()`.

## Masih terbuka

- Email kantor 78 personel, nama lengkap unit (sekarang baru kode), Head untuk TEA, TEM, TER dan department-nya.
- Penguncian time log setelah masuk laporan atau billing; jalur hapus record untuk peran mana pun.
- Pengiriman email notifikasi (Edge Function + SMTP) ditunda; domain activity-control.web.id di Sumopod masih disiapkan.
- Laporan migrasi: 17 project dengan Actual Start setelah Actual End (Start dikosongkan), selisih 2 task di Phase-Out PK-GLE, 206 task dengan PIC yang dilewati, 12 project tanpa PM.
