-- Master Admin pertama (keputusan Abah, 8 Desember 2026).
-- Jalankan sekali per project dengan service role / SQL editor.
-- Akun login tertaut otomatis ke personel lewat email kantor saat undangan diterima.

insert into personnel (full_name, office_email)
select 'Arief Suwardiman', 'arief.s@gmf-aeroasia.co.id'
where not exists (select 1 from personnel where lower(office_email) = 'arief.s@gmf-aeroasia.co.id');

insert into personnel (full_name, office_email)
select 'Hafid Pradhitya Jenie', 'hafid@gmf-aeroasia.co.id'
where not exists (select 1 from personnel where lower(office_email) = 'hafid@gmf-aeroasia.co.id');

insert into access_assignments (personnel_id, role)
select p.id, 'master_admin'
from personnel p
where p.full_name in ('Arief Suwardiman', 'Hafid Pradhitya Jenie')
  and not exists (select 1 from access_assignments a where a.personnel_id = p.id and a.role = 'master_admin');
