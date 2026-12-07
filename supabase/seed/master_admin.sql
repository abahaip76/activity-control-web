-- Master Admin pertama (keputusan Abah, 8 Desember 2026).
-- Jalankan sekali per project dengan service role / SQL editor.
-- Akun login tertaut otomatis ke personel lewat email kantor saat undangan diterima.
-- Email kantor Hafid belum ada: isi lewat update office_email begitu diketahui.

insert into personnel (full_name, office_email)
select 'Arief Suwardiman', 'arief.s@gmf-aeroasia.co.id'
where not exists (select 1 from personnel where lower(office_email) = 'arief.s@gmf-aeroasia.co.id');

insert into personnel (full_name)
select 'Hafid Praditya Jenie'
where not exists (select 1 from personnel where full_name = 'Hafid Praditya Jenie');

insert into access_assignments (personnel_id, role)
select p.id, 'master_admin'
from personnel p
where p.full_name in ('Arief Suwardiman', 'Hafid Praditya Jenie')
  and not exists (select 1 from access_assignments a where a.personnel_id = p.id and a.role = 'master_admin');
