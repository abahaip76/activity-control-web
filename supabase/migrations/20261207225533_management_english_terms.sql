-- Istilah fitur memakai bahasa Inggris (keputusan Abah, 8 Desember 2026):
-- Management Notes dan Management Task.

comment on column notes.visibility is
  'normal = regular note; management = Management Notes, only for Department/Division Heads of the related unit';
comment on column notes.org_unit_id is 'Owning unit of a Management Note';
