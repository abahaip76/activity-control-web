# Akses per peran (Fase 2)

Ringkasan aturan yang ditegakkan database lewat RLS, trigger penjaga dan dua fungsi aksi. Dasar keputusan: `Keputusan-Model-Akses`, `Matriks-Kewenangan`, `Project-Membership-dan-Akses` dan `Alur-Approval-Task-dan-Koreksi-Waktu` di repo `activity-control-powerapps`.

## Sumber hak

| Sumber | Dari mana | Berlaku untuk |
| --- | --- | --- |
| Master Admin | `access_assignments`, tanpa unit | Seluruh Activity Control, terbatas pada administrasi |
| Group / Division / Department Head | `access_assignments` + unit sesuai level | Unit itu dan semua unit turunannya |
| Viewer | `access_assignments`, unit opsional | Unit dan turunannya; tanpa unit berarti semua |
| PM | `work_items.pm_id` | Work item yang dipimpin |
| Member | `work_item_members` | Work item yang diikuti |
| PIC | `tasks.pic_id` | Task itu dan project induknya (baca) |

Penugasan hanya berlaku di antara `valid_from` dan `valid_to` (tanggal Jakarta). Personel yang `is_active = false` kehilangan semua akses. `unit_assignments` tidak memberi hak manager. Satu-satunya pemakaiannya: menentukan Head mana yang boleh melihat dan mengoreksi waktu seseorang.

Akun login tertaut ke personel lewat email kantor (`personnel.office_email`), ke dua arah: akun yang dibuat setelah personel terdaftar, atau personel yang didaftarkan setelah akunnya ada. Email yang tidak terdaftar tetap bisa punya akun tetapi tidak melihat apa pun.

## Matriks yang ditegakkan

| Tindakan | Viewer | Member | PIC | PM | Dept Head | Div/Group Head | Master Admin |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Baca work item dan task | cakupan | project diikuti | project task | project sendiri | unit | unit dan turunan | semua |
| Buat work item | | | | | unit | unit dan turunan | |
| Edit work item | | | | ya | ya | ya | |
| Ubah Effort, ganti PM | | | | | ya | ya | |
| Pindah unit penanggung jawab | | | | | asal dan tujuan dalam cakupan | sama | |
| Buat task langsung | | | | ya | ya | ya | |
| Ajukan usulan task | | ya | | ya | | | |
| Setujui / kembalikan / tolak usulan | | | | ya, bukan usulan sendiri | ya | ya | |
| Update status/progress task sendiri | | | ya | ya | ya | ya | |
| Update task orang lain | | | | ya | ya | ya | |
| Timer dan catatan manual (maks. 1 bulan lalu) | | | milik sendiri, sebagai PIC | sama | sama | sama | |
| Koreksi waktu milik sendiri (maks. 1 bulan lalu) | | ya | ya | ya | ya | ya | |
| Koreksi waktu orang lain (maks. 1 bulan lalu) | | | | | personel di unitnya | personel di unitnya | |
| Lihat time log | project dalam cakupan | sesama anggota project | sama | semua time log anggotanya, lintas project | personel di unitnya | personel di unitnya | project yang dibaca |
| Kelola anggota | | | | peran Member | semua peran | semua peran | |
| Category, Weight, checklist template | | | | | ya | ya | |
| Customer, aset | | | | | ya | ya | ya |
| Struktur unit, personel, penugasan akses | | | | | | | ya |
| Catatan Manajemen | | | | | unit sendiri, di atas atau di bawahnya | Division Head saja | |
| Billing | | | | | project di unitnya | Division Head saja | |
| Hapus work item, task, time log | tidak ada | | | | | | |

Kolom kosong berarti tidak boleh.

## Aturan tambahan

- PIC yang bukan pengelola hanya boleh mengubah status, progress, tanggal selesai, remarks dan time block.
- Timer harus dimulai dari waktu sekarang. Waktu lampau dicatat sebagai catatan manual dengan alasan. Catatan yang tumpang tindih ditolak.
- Catatan waktu yang sudah selesai hanya bisa diubah lewat `correct_time_log`. Fungsi ini menyimpan nilai lama, nilai baru, pengoreksi dan alasan.
- Usulan task baru menjadi task setelah disetujui lewat `review_task_request`. Persetujuan membuat tepat satu task. Kembalikan dan tolak wajib beralasan. Usulan yang dikembalikan lalu diajukan ulang naik versinya.
- Master Admin terakhir yang aktif tidak bisa dicabut. Role Head harus memakai unit dengan level yang sama.
- Proses sistem dengan service role (migrasi data Notion, Edge Function email) tidak dibatasi aturan di atas.

## Keputusan Abah, 8 Desember 2026

1. Billing dibaca dan diubah Department Head dan Division Head pada unit project terkait. Group Head, PM dan Master Admin tidak. Billing harus tertaut ke project.
2. Koreksi waktu dan catatan manual paling jauh 1 bulan ke belakang (`private.correction_window()`).
3. Division dan Group Head juga boleh menyetujui usulan, mengoreksi waktu dan mengelola anggota dalam cakupannya.
4. Sesama anggota project melihat time log di project itu. PM melihat seluruh time log personel yang menjadi anggota project yang ia pimpin, termasuk di project lain.
5. Master Admin pertama: Arief Suwardiman (arief.s@gmf-aeroasia.co.id) dan Hafid Pradhitya Jenie (hafid@gmf-aeroasia.co.id). Lihat `supabase/seed/master_admin.sql`.

## Catatan Manajemen (keputusan 8 Desember 2026)

Catatan Manajemen (di Notion dulu bernama MANTEL) dan catatan baru bertanda `visibility = 'management'` hanya bisa dilihat dan diubah Department Head dan Division Head. Catatan itu terikat ke satu unit; seorang Head melihatnya bila unit catatan sama dengan unitnya, berada di bawahnya, atau di atasnya (Head TEL-1 melihat catatan unit TEL). Group Head, Master Admin, PM, anggota, dan Viewer tidak melihatnya, walaupun catatannya ditautkan ke project yang bisa mereka buka.

## Head yang terdaftar (8 Desember 2026)

| Nama | Peran | Unit |
| --- | --- | --- |
| Viona Nauvalisya | Division Head | TEL, TED |
| Hafid Pradhitya Jenie | Department Head | TEL-1 |
| Arief Suwardiman | Department Head | TEL-2 |

Lihat `supabase/seed/heads.sql`. Head unit lain (TEA, TEM, TER dan department-nya) belum diisi.

## Masih terbuka

- Penguncian time log setelah masuk laporan atau billing.
- Hapus record: belum ada jalurnya untuk peran mana pun.

## Uji

`tests/rls.test.mjs` menjalankan semua migrasi di PGlite lalu menguji 141 skenario per peran, termasuk skenario penerimaan di `Matriks-Kewenangan`. Jalankan dengan `cd tests && npm install && npm test`.
