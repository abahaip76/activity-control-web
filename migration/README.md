# Migrasi data dari Notion

Alurnya: ekspor dari Notion (hanya baca), muat ke tabel staging `stg_notion.pages`, ubah ke tabel aplikasi lewat `stg_notion.transform_all()`, lalu cocokkan hasilnya dengan `stg_notion.validation_report()`.

Transform bisa diulang kapan saja. Data yang sudah ada dicocokkan lewat `notion_id`, jadi tidak ada yang tercipta ganda. Selama transform, notifikasi email dan audit log dimatikan.

## Status per data

| Data Notion | Tabel aplikasi | Status |
| --- | --- | --- |
| Person | `personnel`, `org_units`, `unit_assignments`, `notion_person_map` | siap, rehearsal di ac-dev 8 Des 2026: 80 personel, 25 unit, semua cocok |
| Customers, Category | `customers`, `categories`, `assets` (dari REG/MSN/ESN) | transform siap |
| Project | `work_items`, `work_item_members`, `work_item_finance` | transform siap |
| Task | `tasks`, `task_dependencies` | transform siap |
| Time Log | `time_logs` | transform siap. Log tanpa orang, tanpa jam selesai, atau yang masih Running tidak ikut dan tercatat di laporan |
| Milestone, Check List, Internal Findings, PICA, Billing, Activity Progress | tabel masing-masing | transform siap. Check List tanpa project dan task tapi terkait kategori menjadi template |
| Notes, Management Notes, Library, Ideas | `notes`, `note_links`, `library_items`, `ideas` | properti, isi halaman (markdown) dan lampiran siap |
| Management Task | `work_items` (rutin) dan `tasks` | transform siap |

Semua 17 data source diekspor, dimuat ke staging (`sources.json`) dan sudah punya transform. Isi halaman Notes, Management Notes dan Library ikut sebagai markdown, dan lampiran diunggah ke Storage.

## Persiapan sekali saja

1. **Integrasi Notion.** Buka notion.so/profile/integrations, buat integrasi internal bernama `Activity Control Export` dengan kemampuan *Read content* saja. Salin tokennya. Lalu di halaman Notion **Activity Control** dan **MANTEL** (wadah data manajemen di Notion): menu `...` → *Connections* → tambahkan integrasi itu.
2. **Connection string Supabase.** Dashboard project → *Connect* → *Session pooler*. Salin URI-nya dan ganti `[YOUR-PASSWORD]` dengan password database.
3. **Secret GitHub.** Repo → *Settings* → *Environments* → buat environment `dev` (dan nanti `prod`). Di masing-masing isi secret `NOTION_TOKEN`, `SUPABASE_DB_URL` dan `SUPABASE_SERVICE_ROLE_KEY` (secret key `sb_secret_`, dipakai untuk mengunggah lampiran ke Storage; tanpa secret ini lampiran hanya dicatat).

## Menjalankan

Repo → *Actions* → **Migrasi Notion** → *Run workflow*. Pilih langkah `semua` dan target `dev`. Hasil laporan validasi muncul di log langkah *Transform*. File ekspor disimpan sebagai artifact selama 7 hari.

Bisa juga dari komputer sendiri (Node 20+):

```
cd migration
npm install
NOTION_TOKEN=... node export.mjs export
SUPABASE_DB_URL=... node migrate.mjs load export
SUPABASE_DB_URL=... node migrate.mjs transform
```

## Keputusan yang sudah diambil (8 Desember 2026)

- Baris Person yang bukan staf (ACG, Citilink, Production x2, TFP, Syerli, Mas Dhany) dilewati dulu, tercatat di `stg_notion.page_skip`.
- "Fauzan" digabung ke "M Fauzan Hernowo".
- Ejaan nama mengikuti Notion: Hafid Pradhitya Jenie.
- Data manajemen (di Notion bernama MANTEL, singkatan Management TEL) digabung ke data utama dengan nama umum karena fiturnya dipakai semua unit: Management Notes dan Management Task.
- Management Notes (`visibility = 'management'`, `source = 'notion_management'`) hanya bisa dilihat Department Head dan Division Head pada unit terkait. Data hasil migrasi memakai unit TEL.
- Assignee di Management Task adalah Department Head, bukan PM.
- Transform tidak pernah menghapus data di aplikasi. Anggota project yang sudah tidak ada di Notion tetap tersimpan dan muncul di laporan sebagai `Catatan transform: project_member` untuk dihapus manual bila perlu. Catatan transform disimpan per run; laporan hanya membaca run terakhir.

## Keputusan manual sebelum transform

Isi lewat SQL editor Supabase:

- **Halaman yang tidak ikut dimigrasikan:**
  `insert into stg_notion.page_skip values ('person', '<id halaman>', 'alasan');`
- **Personel ganda.** Gabungkan halaman ganda:
  `insert into stg_notion.person_merge values ('<id halaman yang dibuang>', '<id halaman yang dipakai>', 'alasan');`
- **Personel yang sudah terdaftar lebih dulu** (misalnya Master Admin) ditautkan lewat email kantor di `stg_notion.person_links`. Arief dan Hafid sudah terisi.
- **Koreksi unit** kalau aturan kode otomatis salah:
  `insert into stg_notion.unit_overrides values ('TFC', 'division', 'TF', 'Nama lengkap unit');`

Aturan kode unit: kode bertanda hubung (TEL-2) jadi department di bawah TEL, kode tiga huruf (TEL) jadi division di bawah dua huruf pertamanya (TE) bila unit itu ada, kode dua huruf (TE, GA, QG) jadi group.

## Uji

`tests/migration.test.mjs` menguji ekspor dengan API Notion tiruan (paging, relasi panjang, batas 429) dan transform personel/unit di PGlite, termasuk pengulangan dan penggabungan. `tests/markdown.test.mjs` menguji pengubahan isi halaman Notion ke markdown, daftar lampiran dan unggah ke Storage.

## Rehearsal pertama dengan data asli (8 Des 2026, ac-dev)

Ekspor 17 sumber (11.481 halaman), muat, dan transform berhasil. Semua jumlah cocok kecuali:

- Time log 4.328 di Notion, 4.198 masuk. 112 log berdurasi nol (jam mulai sama dengan jam selesai), 13 tanpa task dan project, 2 masih Running, 1 terbalik, 1 tanpa jam mulai, 1 tanpa orang.
- Activity Progress 294, masuk 288. Enam tidak punya project.
- 17 project punya Actual Start setelah Actual End. Actual Start dikosongkan, Actual End dipertahankan.
- Progress project: Notion memakai tiga cara. Manual, Weighed Task (bobot x % progress task), dan untuk Progress Type kosong porsi task berstatus Done dengan bobot kosong dihitung 1. Aplikasi mendapat tipe ketiga `status` untuk yang terakhir (keputusan Abah: samakan dengan Notion). Setelah itu semua progress project cocok dengan Notion.
- Phase-Out PK-GLE: 889 task di Notion, 887 di aplikasi.
- 206 task punya PIC yang tidak ikut migrasi (personel yang dilewati), 88 task tanpa project, 12 project tanpa PM.
- Tidak ada Check List yang terdeteksi sebagai template; 3.140 baris semuanya item project.
- Isi halaman: 257 halaman Notes, Management Notes dan Library yang berisi ikut sebagai markdown. Satu blok AI Notion tidak bisa dibaca lewat API dan ditandai di teksnya.
- Lampiran: 430 file (393,6 MB, terbesar 30 MB) dan 209 tautan luar. File diunggah ke bucket privat `attachments` saat ekspor bila secret `SUPABASE_SERVICE_ROLE_KEY` diisi; tanpa secret itu lampiran hanya dicatat.
- Unggah lampiran (8 Des 2026, ac-dev): 430 file (393,6 MB) masuk bucket `attachments`, 207 tautan luar tercatat, total 637 baris di `attachments`. Penanda lampiran di isi halaman sudah diganti menjadi "lihat lampiran".
