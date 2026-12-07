-- Head unit TEL dan TED (keputusan Abah, 8 Desember 2026).
-- Jalankan setelah transform personel dan unit dari Notion, karena memakai notion_id dan kode unit.
--   Viona Nauvalisya       Division Head TEL dan TED
--   Hafid Pradhitya Jenie  Department Head TEL-1
--   Arief Suwardiman       Department Head TEL-2

insert into access_assignments (personnel_id, role, org_unit_id)
select p.id, x.role::app_role, u.id
from (values
  ('1d137c0a-5c48-8054-b22b-db876333ac76', 'division_head',   'TEL'),
  ('1d137c0a-5c48-8054-b22b-db876333ac76', 'division_head',   'TED'),
  ('22d37c0a-5c48-8028-8394-d91467509ebd', 'department_head', 'TEL-1'),
  ('99baf22d-672c-465a-b759-da7b6ae838a1', 'department_head', 'TEL-2')
) as x(notion_id, role, unit_code)
join personnel p on p.notion_id = x.notion_id
join org_units u on u.code = x.unit_code
where not exists (select 1 from access_assignments a
                  where a.personnel_id = p.id and a.role = x.role::app_role and a.org_unit_id = u.id);
