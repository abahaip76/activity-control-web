# Rancangan tampilan aplikasi web (Fase 3)

Draf 8 Desember 2026, untuk dikoreksi Abah. Target go live sebelum 25 Desember 2026.

Acuan rancangan diambil dari repo `activity-control-powerapps`: `Rancangan-UX-Activity-Control.md`, `Spesifikasi-Timer-dan-Pomodoro.md`, `Ringkasan-Waktu-Kerja.md`, `Project-Activity-Progress.md`, serta mockup `design/activity-control-apple-preview.html` (gaya visual) dan `design/task-focus-timer.html` (timer). Mockup itu dibuat untuk Canvas App, jadi yang dipakai di sini tata letak dan alurnya. Datanya diganti tabel Supabase.

## Prinsip

- Laptop perangkat utama. Di HP, yang harus nyaman adalah Task saya, timer, dan update progress.
- Label layar memakai bahasa Inggris sederhana seperti di mockup: Home, Division, Department, Project, Personnel, My Tasks.
- Navigasi: sidebar kiri di desktop, menu ringkas di HP.
- Tombol dan menu hanya muncul bila peran pengguna boleh memakainya. Aturan sebenarnya tetap ditegakkan database (`docs/akses-per-peran.md`).
- Waktu tampil dalam zona Asia/Jakarta. Durasi kerja ditulis HH:MM:SS dan boleh lebih dari 24 jam.

## Layar untuk go live

| Layar | Isi | Sumber data |
| --- | --- | --- |
| Login | Masuk dengan email kantor (tautan atau kode lewat email, SMTP domain activity-control.web.id). Email yang belum terdaftar melihat pesan "akun belum terhubung, hubungi admin". | Supabase Auth, `personnel.office_email` |
| Home | Task saya yang aktif dan terlambat, timer yang sedang berjalan, project yang saya ikuti, usulan task yang menunggu persetujuan saya. | `tasks`, `time_logs`, `work_item_members`, `task_requests` |
| My Tasks | Daftar task milik saya dengan filter status dan project. Dari sini timer bisa dimulai. | `tasks`, `v_task_time` |
| Project list | Tabel project dengan filter Category, Customer, Status, PIC, unit. Pencarian nama. | `work_items`, `v_work_item_progress`, `v_work_item_mh` |
| Project detail | Kepala halaman: nama, category, customer, PM, status, periode, progress. Kartu waktu Last 7 Days, Last 28 Days, Total Work Time. Tab: Overview, Tasks, Time Log, Activity Progress, Checklist, Notes, PICA, Files, Team. | `work_items`, `tasks`, `time_logs`, `progress_reports`, `checklist_items`, `notes`, `pica`, `attachments`, `work_item_members` |
| Task detail | PIC, status, prioritas, tanggal, progress, bobot, parent/subtask, catatan waktu, lampiran. Tombol timer dan catatan manual. | `tasks`, `time_logs`, `attachments` |
| Timer | Start, Pause, Stop. Work Time HH:MM:SS. Bisa dibuka di jendela terpisah. Catatan manual untuk waktu lampau (maks. 1 bulan, wajib alasan). | `time_logs` |
| Koreksi waktu | Ubah catatan waktu sendiri, atau milik bawahan bagi Head, dengan alasan. | RPC `correct_time_log` |
| Usulan task | Member mengajukan task; PM atau Head menyetujui, mengembalikan, menolak. | `task_requests`, RPC `review_task_request` |
| Personnel | Profil, unit, project yang diikuti, task, waktu tercatat. | `personnel`, `unit_assignments`, `tasks`, `time_logs` |
| Division / Department | Satu template untuk keduanya: daftar project unit, personel, task terlambat. | `org_units`, `work_items`, `personnel` |
| Admin | Master Admin mengisi email kantor personel dan memberi peran. | `personnel`, `access_assignments` |

## Menyusul setelah go live

- Pomodoro (focus/break dan popup). Tabel `pomodoro_settings` sudah ada, tapi aturan jeda otomatisnya perlu diuji lebih lama.
- Billing dan keuangan project, Management Notes. Sampai fitur ini jadi, datanya tetap bisa dibaca di Notion arsip.
- Workload Settings, Load Index, Yearly, grafik Time Spent harian/mingguan per project.
- Library, Ideas, Internal Findings, Milestones.
- Notifikasi email (menunggu domain dan SMTP).

## Keputusan Abah, 8 Desember 2026

1. Navigasi sidebar kiri.
2. Daftar "Menyusul setelah go live" tetap menyusul.
3. Gaya visual mengikuti reel inspirasi dari Abah: kanvas krem, sidebar hangat bersudut besar, aksen ungu (#6D5DE8), tombol utama hitam berbentuk pil, chip status pastel, font Plus Jakarta Sans. Isi dan nama tetap milik Activity Control, merek dari reel tidak dipakai. Token warna di `web/src/index.css`.
4. Login lewat email memakai SMTP dari domain activity-control.web.id.
