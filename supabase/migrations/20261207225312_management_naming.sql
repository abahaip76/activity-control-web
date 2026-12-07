-- Penamaan umum untuk data manajemen (keputusan Abah, 8 Desember 2026).
-- Di Notion wadahnya bernama MANTEL (Management TEL). Di aplikasi fiturnya dipakai semua unit,
-- jadi namanya menjadi "manajemen": Catatan Manajemen dan Penugasan Manajemen.

alter table notes drop constraint notes_source_check;
update notes set source = 'notion_management' where source = 'notion_mantel';
alter table notes add constraint notes_source_check
  check (source in ('app', 'notion_notes', 'notion_management'));

comment on column notes.visibility is
  'normal = catatan biasa; management = Catatan Manajemen, hanya untuk Department/Division Head pada unit terkait';
comment on column notes.org_unit_id is 'Unit pemilik Catatan Manajemen';
