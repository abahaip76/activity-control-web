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

Penugasan hanya berlaku di antara `valid_from` dan `valid_to` (tanggal Jakarta). Personel yang `is_active = false` kehilangan semua akses. `unit_assignments` tidak memberi hak manager. Satu-satunya pemakaiannya: menentukan Department Head mana yang boleh mengoreksi waktu seseorang.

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
| Setujui / kembalikan / tolak usulan | | | | ya, bukan usulan sendiri | ya | | |
| Update status/progress task sendiri | | | ya | ya | ya | ya | |
| Update task orang lain | | | | ya | ya | ya | |
| Timer dan catatan manual | | | milik sendiri, sebagai PIC | sama | sama | sama | |
| Koreksi waktu milik sendiri | | ya | ya | ya | ya | ya | |
| Koreksi waktu orang lain | | | | | personel di unitnya | | |
| Kelola anggota | | | | peran Member | semua peran | | |
| Category, Weight, checklist template | | | | | ya | ya | |
| Customer, aset | | | | | ya | ya | ya |
| Struktur unit, personel, penugasan akses | | | | | | | ya |
| Billing | tertutup untuk semua peran | | | | | | |
| Hapus work item, task, time log | tidak ada | | | | | | |

Kolom kosong berarti tidak boleh.

## Aturan tambahan

- PIC yang bukan pengelola hanya boleh mengubah status, progress, tanggal selesai, remarks dan time block.
- Timer harus dimulai dari waktu sekarang. Waktu lampau dicatat sebagai catatan manual dengan alasan. Catatan yang tumpang tindih ditolak.
- Catatan waktu yang sudah selesai hanya bisa diubah lewat `correct_time_log`. Fungsi ini menyimpan nilai lama, nilai baru, pengoreksi dan alasan.
- Usulan task baru menjadi task setelah disetujui lewat `review_task_request`. Persetujuan membuat tepat satu task. Kembalikan dan tolak wajib beralasan. Usulan yang dikembalikan lalu diajukan ulang naik versinya.
- Master Admin terakhir yang aktif tidak bisa dicabut. Role Head harus memakai unit dengan level yang sama.
- Proses sistem dengan service role (migrasi data Notion, Edge Function email) tidak dibatasi aturan di atas.

## Keputusan yang masih terbuka

Default-nya tertutup sampai diputuskan:

1. Siapa yang boleh membaca dan mengubah billing.
2. Batas hari koreksi waktu, dan penguncian setelah laporan atau billing.
3. Apakah Division/Group Head juga boleh menyetujui usulan, mengoreksi waktu dan mengelola anggota (sekarang hanya Department Head).
4. Apakah anggota project boleh melihat time log anggota lain di project yang sama (sekarang boleh, seperti di Notion).
5. Hapus record: belum ada jalurnya untuk peran mana pun.

## Uji

`tests/rls.test.mjs` menjalankan semua migrasi di PGlite lalu menguji 101 skenario per peran, termasuk skenario penerimaan di `Matriks-Kewenangan`. Jalankan dengan `cd tests && npm install && npm test`.
