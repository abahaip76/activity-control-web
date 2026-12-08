-- Tipe progress ketiga, 'status': porsi task berstatus Done, dengan bobot task (kosong dihitung 1).
-- Ini cara Notion menghitung progress project yang Progress Type-nya kosong (124 project),
-- jadi project hasil migrasi menampilkan angka yang sama dengan Notion.
--   weighted : jumlah(bobot x % progress task) / jumlah bobot (task tanpa bobot tidak ikut)
--   status   : jumlah(bobot task Done) / jumlah bobot (task tanpa bobot dihitung 1)
--   manual   : angka yang diisi manual

alter table public.work_items drop constraint work_items_progress_type_check;
alter table public.work_items add constraint work_items_progress_type_check
  check (progress_type in ('weighted', 'manual', 'status'));
comment on column public.work_items.progress_type is
  'weighted: bobot x % progress task; status: porsi bobot task Done (bobot kosong = 1); manual: manual_progress';
