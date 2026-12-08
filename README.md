# Activity Control Web

Pengganti workspace Notion "Activity Control" untuk TEL-2 GMF AeroAsia, dibangun di atas Supabase.

## Status

- Fase 1 (fondasi): skema database terpasang di project Supabase `ac-dev` (paket gratis, region ap-southeast-1).
- Fase 2 (akses per peran): RLS, trigger penjaga, fungsi approval task dan koreksi waktu terpasang di `ac-dev`. Aturannya ada di `docs/akses-per-peran.md`.
- Migrasi Notion: rehearsal dengan data asli selesai di `ac-dev`, termasuk isi halaman dan lampiran. Lihat `migration/README.md`.
- Fase 3 (aplikasi web): berikutnya. Panduan kerja untuk Claude Code ada di `CLAUDE.md`.

## Struktur

```
supabase/
  migrations/
    20261207141734_core_schema.sql            37 tabel, enum, trigger, view
    20261207141845_revoke_definer_execute.sql hak eksekusi fungsi security definer
    20261207142051_fk_indexes.sql             index untuk foreign key
    20261207142959_rls_helpers.sql            fungsi bantu akses di schema private
    20261207143040_rls_guards_and_actions.sql trigger penjaga, RPC review_task_request dan correct_time_log
    20261207143123_rls_policies.sql           policy per tabel
    20261207221119_keputusan_akses.sql        keputusan Abah 8 Des 2026: billing, batas 1 bulan, semua Head, tautan akun
    20261207222309_staging_notion.sql         staging migrasi Notion, transform personel dan unit, laporan validasi
    20261207223410_notion_keputusan_personel.sql  personel dilewati/digabung, ejaan Hafid, pembuat halaman
    20261207224104_notes_management.sql       Management Notes hanya untuk Department/Division Head
    20261207225312_management_naming.sql      nama umum menggantikan MANTEL
    20261207225533_management_english_terms.sql istilah Inggris: Management Notes, Management Task
    20261207231630_work_item_finance.sql      keuangan project dipisah, hanya untuk Dept/Div Head
    20261208000029_staging_notion_tahap2.sql  transform customer, kategori, project, task, Management Task
    20261208001040_staging_notion_tahap3.sql  transform time log, milestone, billing, check list, findings, PICA, notes, library, ideas
    20261208025706_staging_notion_rehearsal_fix.sql  Actual Start yang jatuh setelah Actual End dikosongkan dan dicatat
    20261208030246_staging_notion_isi_halaman.sql  isi halaman Notes, Management Notes dan Library sebagai markdown
    20261208040531_progress_type_status_constraint.sql  tipe progress ketiga: status (porsi task Done)
    20261208040602_progress_type_status.sql  hitungan progress status di view dan transform
    20261208041037_staging_notion_lampiran.sql  daftar lampiran Notion dan ukurannya
    20261208044857_lampiran_storage.sql  bucket Storage attachments, lampiran Notion ke public.attachments
  seed/
    master_admin.sql                          Master Admin pertama
    heads.sql                                 Head TEL dan TED (setelah transform personel)
migration/                                    ekspor Notion, muat staging, transform (lihat migration/README.md)
  notion-markdown.mjs                         isi halaman Notion menjadi markdown
.github/workflows/migrasi-notion.yml          menjalankan migrasi dari GitHub Actions
docs/
  akses-per-peran.md                          matriks akses yang ditegakkan dan keputusan yang masih terbuka
tests/
  rls.test.mjs                                uji akses per peran (PGlite)
  migration.test.mjs                          uji ekspor dan transform migrasi
  markdown.test.mjs                           uji isi halaman ke markdown dan lampiran; jalankan semua: cd tests && npm install && npm test
```

Nama file migrasi mengikuti versi yang tercatat di `supabase_migrations.schema_migrations` pada project `ac-dev`, supaya `supabase db push` tidak menjalankan ulang migrasi yang sudah ada.

## Catatan skema

- Semua waktu disimpan UTC (`timestamptz`) dan ditampilkan dalam Asia/Jakarta.
- Setiap tabel yang menerima data Notion punya kolom `notion_id` untuk melacak asal record.
- Penugasan PM (work item) dan PIC (task) masuk ke `notification_outbox`. Pengiriman email ke `personnel.office_email` dikerjakan Edge Function terpisah.
- Saat migrasi data dari Notion, jalankan `set app.migration = 'on'` agar trigger tidak mengirim notifikasi dan tidak menulis audit.
- RLS aktif di semua tabel. Login hanya memberi akses kalau email akun cocok dengan `personnel.office_email`.
- Progress work item dihitung di view `v_work_item_progress` menurut `progress_type`: `weighted` (rata-rata berbobot % progress semua task, task tanpa bobot tidak ikut), `status` (porsi bobot task Done, bobot kosong dihitung 1) atau `manual`.

Rancangan awal (model akses, alur approval, timer, bobot kategori) ada di repo `activity-control-powerapps`.
