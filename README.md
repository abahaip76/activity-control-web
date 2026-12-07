# Activity Control Web

Pengganti workspace Notion "Activity Control" untuk TEL-2 GMF AeroAsia, dibangun di atas Supabase.

## Status

- Fase 1 (fondasi): skema database sudah terpasang di project Supabase `ac-dev` (paket gratis, region ap-southeast-1).
- Fase 2 (berikutnya): policy RLS per peran dan tes akses.

## Struktur

```
supabase/
  migrations/
    20261207141734_core_schema.sql            37 tabel, enum, trigger, view
    20261207141845_revoke_definer_execute.sql hak eksekusi fungsi security definer
    20261207142051_fk_indexes.sql             index untuk foreign key
```

Nama file migrasi mengikuti versi yang tercatat di `supabase_migrations.schema_migrations` pada project `ac-dev`, supaya `supabase db push` tidak menjalankan ulang migrasi yang sudah ada.

## Catatan skema

- Semua waktu disimpan UTC (`timestamptz`) dan ditampilkan dalam Asia/Jakarta.
- Setiap tabel yang menerima data Notion punya kolom `notion_id` untuk melacak asal record.
- Penugasan PM (work item) dan PIC (task) masuk ke `notification_outbox`. Pengiriman email ke `personnel.office_email` dikerjakan Edge Function terpisah.
- Saat migrasi data dari Notion, jalankan `set app.migration = 'on'` agar trigger tidak mengirim notifikasi dan tidak menulis audit.
- RLS aktif di semua tabel. Sebelum policy Fase 2 dibuat, aplikasi tidak bisa membaca data apa pun lewat API.
- Progress work item dihitung di view `v_work_item_progress`: rata-rata berbobot semua task terkait, termasuk parent dan child. Task tanpa bobot tidak ikut pembagi.

Rancangan awal (model akses, alur approval, timer, bobot kategori) ada di repo `activity-control-powerapps`.
