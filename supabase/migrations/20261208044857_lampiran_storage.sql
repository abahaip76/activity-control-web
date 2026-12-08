-- Lampiran Notion dipindahkan ke Supabase Storage (bucket privat "attachments").
-- Ekspor mengunduh file dari Notion dan mengunggahnya ke Storage, lalu transform mencatatnya
-- di public.attachments dan menautkannya ke project, task, check list, notes atau library.
-- Tautan luar (Google Drive, SharePoint, dan sejenisnya) disimpan sebagai tautan saja.

alter table public.attachments add column notion_key text unique;
alter table public.attachments add column external_url text;
alter table public.attachments alter column storage_path drop not null;
alter table public.attachments add constraint attachments_location
  check (storage_path is not null or external_url is not null);
comment on column public.attachments.notion_key is 'Asal lampiran di Notion (halaman dan blok/properti), untuk migrasi ulang';
comment on column public.attachments.external_url is 'Tautan luar bila lampiran tidak disimpan di Storage';

insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 52428800)
on conflict (id) do nothing;

-- File di Storage bisa dibaca oleh siapa pun yang boleh membaca record lampirannya
create policy attachments_storage_read on storage.objects for select to authenticated
  using (
    bucket_id = 'attachments'
    and exists (
      select 1 from public.attachments a
      where a.storage_path = name
        and (a.uploaded_by = (select private.me()) or private.entity_readable(a.entity_table, a.entity_id))
    )
  );

alter table stg_notion.files add column storage_path text;
alter table stg_notion.files add column mime_type text;
alter table stg_notion.files add column notion_key text;

-- Tabel aplikasi untuk tiap sumber Notion yang punya lampiran
create or replace function stg_notion.entity_of(p_source text, p_page text, out entity_table text, out entity_id uuid)
language plpgsql stable set search_path = '' as $$
begin
  entity_table := case p_source
    when 'project' then 'work_items'
    when 'task' then 'tasks'
    when 'management_assignment' then 'tasks'
    when 'checklist' then 'checklist_items'
    when 'notes' then 'notes'
    when 'management_notes' then 'notes'
    when 'library' then 'library_items'
    when 'pica' then 'pica'
    when 'internal_finding' then 'internal_findings'
  end;
  if entity_table is not null then
    execute format('select id from public.%I where notion_id = $1', entity_table) into entity_id using p_page;
  end if;
end $$;

create or replace function stg_notion.transform_attachments()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
begin
  insert into public.attachments (notion_key, storage_path, external_url, file_name, mime_type, size_bytes,
                                  entity_table, entity_id, created_at)
  select f.notion_key, f.storage_path, case when f.kind = 'external' then f.url end,
         coalesce(nullif(f.name, ''), 'lampiran'), f.mime_type, f.size_bytes,
         e.entity_table, e.entity_id, coalesce(s.created_time, now())
  from stg_notion.files f
  join stg_notion.v_source s on s.source = f.source and s.page_id = f.page_id
  cross join lateral stg_notion.entity_of(f.source, f.page_id) e
  where f.notion_key is not null and e.entity_id is not null
    and (f.storage_path is not null or (f.kind = 'external' and f.url is not null))
  on conflict (notion_key) do update set
    storage_path = excluded.storage_path, external_url = excluded.external_url, file_name = excluded.file_name,
    mime_type = excluded.mime_type, size_bytes = excluded.size_bytes,
    entity_table = excluded.entity_table, entity_id = excluded.entity_id;
  get diagnostics n = row_count;
  step := 'lampiran'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue)
  select 'attachment', f.page_id, 'File ' || coalesce(f.name, '?') || ' belum terunggah ke Storage'
  from stg_notion.files f
  join stg_notion.v_source s on s.source = f.source and s.page_id = f.page_id
  where f.kind = 'file' and f.storage_path is null;

  -- Penanda lampiran di isi halaman diganti bila semua file di halaman itu sudah terunggah
  update public.notes nt set body_md = replace(nt.body_md, ' — lampiran belum dipindahkan]', ' — lihat lampiran]')
  where nt.body_md like '%lampiran belum dipindahkan]%'
    and not exists (select 1 from stg_notion.files f
                    where f.page_id = nt.notion_id and f.block_id is not null and f.kind = 'file' and f.storage_path is null);
  update public.library_items li set body_md = replace(li.body_md, ' — lampiran belum dipindahkan]', ' — lihat lampiran]')
  where li.body_md like '%lampiran belum dipindahkan]%'
    and not exists (select 1 from stg_notion.files f
                    where f.page_id = li.notion_id and f.block_id is not null and f.kind = 'file' and f.storage_path is null);
end $$;

create or replace function stg_notion.transform_all()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
declare
  run bigint;
begin
  perform set_config('app.migration', 'on', true);
  insert into stg_notion.runs (step) values ('transform') returning id into run;
  perform set_config('app.run_id', run::text, true);
  return query select * from stg_notion.transform_org_personnel();
  return query select * from stg_notion.transform_master();
  return query select * from stg_notion.transform_work_items();
  return query select * from stg_notion.transform_tasks();
  return query select * from stg_notion.transform_management_tasks();
  return query select * from stg_notion.transform_time_logs();
  return query select * from stg_notion.transform_milestones();
  return query select * from stg_notion.transform_project_records();
  return query select * from stg_notion.transform_pica();
  return query select * from stg_notion.transform_knowledge();
  return query select * from stg_notion.transform_attachments();
  perform set_config('app.migration', 'off', true);
end $$;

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

  select count(*)::int into notion
  from stg_notion.files f join stg_notion.v_source s on s.source = f.source and s.page_id = f.page_id
  where f.kind = 'file';
  select count(*)::int into aplikasi from public.attachments a where a.notion_key is not null and a.storage_path is not null;
  pemeriksaan := 'Lampiran: file tersimpan di Storage';
  status := case when notion = aplikasi then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*)::int into notion
  from stg_notion.files f join stg_notion.v_source s on s.source = f.source and s.page_id = f.page_id
  where f.kind = 'external' and f.url is not null;
  select count(*)::int into aplikasi from public.attachments a where a.notion_key is not null and a.external_url is not null;
  pemeriksaan := 'Lampiran: tautan luar';
  status := case when notion = aplikasi then 'OK' else 'CEK' end; rincian := null; return next;
end $$;

revoke all on all functions in schema stg_notion from public, anon, authenticated;
revoke all on all tables in schema stg_notion from public, anon, authenticated;
