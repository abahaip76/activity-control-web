# Rancangan tampilan aplikasi web (Fase 3)

Draf 8 Desember 2026, untuk dikoreksi Abah. Target go live sebelum 25 Desember 2026.

Acuan rancangan diambil dari repo `activity-control-powerapps`: `Rancangan-UX-Activity-Control.md`, `Spesifikasi-Timer-dan-Pomodoro.md`, `Ringkasan-Waktu-Kerja.md`, `Project-Activity-Progress.md`, serta mockup `design/activity-control-apple-preview.html` (gaya visual) dan `design/task-focus-timer.html` (timer). Mockup itu dibuat untuk Canvas App, jadi yang dipakai di sini tata letak dan alurnya. Datanya diganti tabel Supabase.

## Prinsip

- Laptop perangkat utama. Di HP, yang harus nyaman adalah Task saya, timer, dan update progress.
- Label layar memakai bahasa Inggris sederhana seperti di mockup: Home, Division, Department, Project, Personnel, My Tasks.
- Navigasi: sidebar kiri di desktop, menu ringkas di HP (menunggu pilihan Abah).
- Tombol dan menu hanya muncul bila peran pengguna boleh memakainya. Aturan sebenarnya tetap ditegakkan database (`docs/akses-per-peran.md`).
- Waktu tampil dalam zona Asia/Jakarta. Durasi kerja ditulis HH:MM:SS dan boleh lebih dari 24 jam.

## Layar untuk go live

| Layar | Isi | Sumber data |
| --- | --- | --- |
| Login | Masuk dengan email kantor (cara masuk menunggu pertanyaan 4). Email yang belum terdaftar melihat pesan "akun belum terhubung, hubungi admin". | Supabase Auth, `personnel.office_email` |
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

## Pertanyaan untuk Abah

1. Navigasi sidebar atau per unit.
2. Apakah daftar "Layar untuk go live" sudah cukup, atau ada yang dari daftar "Menyusul" harus ada di hari pertama (misalnya Billing atau Pomodoro).
3. Warna: mengikuti mockup Apple (biru, latar abu muda) atau mockup UX lama (hijau teal).
4. Cara login. Tautan atau kode login lewat email butuh SMTP sendiri, karena SMTP bawaan Supabase hanya mengirim ke anggota tim project Supabase. Pilihannya: SMTP dari domain activity-control.web.id (misalnya Resend), atau login Microsoft kantor yang butuh pendaftaran aplikasi oleh IT GMF.
