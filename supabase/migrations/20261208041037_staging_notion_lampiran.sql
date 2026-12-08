-- Migrasi Notion: daftar lampiran (file di properti dan di isi halaman) beserta ukurannya,
-- untuk menghitung kebutuhan Supabase Storage sebelum file dipindahkan.

create table stg_notion.files (
  id          bigint generated always as identity primary key,
  source      text not null,
  page_id     text not null,
  property    text,            -- nama properti files, atau null bila lampiran ada di isi halaman
  block_id    text,
  block_type  text,
  name        text,
  kind        text,            -- file (disimpan di Notion) atau external (tautan luar)
  url         text,            -- hanya untuk tautan luar; URL file Notion kedaluwarsa
  size_bytes  bigint,
  loaded_at   timestamptz not null default now()
);
alter table stg_notion.files enable row level security;

create or replace function stg_notion.validation_report_files()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language plpgsql stable set search_path = '' as $$
declare
  r record;
begin
  for r in
    select f.source,
           count(*) filter (where f.kind = 'file')::int n_file,
           count(*) filter (where f.kind = 'external')::int n_link,
           round(coalesce(sum(f.size_bytes) filter (where f.kind = 'file'), 0) / 1048576.0, 1) mb,
           count(*) filter (where f.kind = 'file' and f.size_bytes is null)::int tanpa_ukuran,
           count(*) filter (where f.size_bytes > 50 * 1048576)::int besar
    from stg_notion.files f
    join stg_notion.v_source s on s.source = f.source and s.page_id = f.page_id
    group by f.source order by f.source
  loop
    pemeriksaan := 'Lampiran: ' || r.source; notion := r.n_file; aplikasi := null; status := 'INFO';
    rincian := r.mb || ' MB, ' || r.n_link || ' tautan luar'
      || case when r.tanpa_ukuran > 0 then ', ' || r.tanpa_ukuran || ' tanpa ukuran' else '' end
      || case when r.besar > 0 then ', ' || r.besar || ' file di atas 50 MB' else '' end;
    return next;
  end loop;

  select count(*)::int, round(coalesce(sum(f.size_bytes), 0) / 1048576.0, 1)
    into notion, rincian
  from stg_notion.files f
  join stg_notion.v_source s on s.source = f.source and s.page_id = f.page_id
  where f.kind = 'file';
  pemeriksaan := 'Lampiran: total file di Notion'; aplikasi := null;
  status := case when rincian::numeric > 900 then 'CEK' else 'INFO' end;
  rincian := rincian || ' MB (paket gratis Supabase Storage 1 GB)';
  return next;
end $$;

create or replace function stg_notion.validation_report()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language sql stable set search_path = '' as $$
  select * from stg_notion.validation_report_personnel()
  union all
  select * from stg_notion.validation_report_work()
  union all
  select * from stg_notion.validation_report_activity()
  union all
  select * from stg_notion.validation_report_files()
$$;

revoke all on all functions in schema stg_notion from public, anon, authenticated;
revoke all on all tables in schema stg_notion from public, anon, authenticated;
