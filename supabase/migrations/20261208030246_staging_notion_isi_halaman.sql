-- Migrasi Notion: isi halaman Notes, Management Notes dan Library ikut dipindahkan sebagai markdown.
-- Ekspor membaca blok halaman dan menyimpannya di stg_notion.pages.body_md. Lampiran di dalam
-- halaman belum ikut dan hanya ditandai di markdown.

alter table stg_notion.pages add column body_md text;
alter table stg_notion.pages add column attachments integer not null default 0;
alter table public.library_items add column body_md text;
comment on column public.library_items.body_md is 'Isi halaman Notion, diubah ke markdown';

create or replace view stg_notion.v_source with (security_invoker = on) as
select p.source, p.page_id, p.properties as props, p.created_time, p.created_by, p.body_md, p.attachments
from stg_notion.pages p
where not p.archived and not stg_notion.skipped(p.source, p.page_id);

create or replace function stg_notion.transform_knowledge()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
  tel uuid := (select u.id from public.org_units u where u.code = 'TEL');
begin
  -- Notes (Notes & Lesson Learn)
  insert into public.notes (notion_id, source, visibility, subject, category, note_date, uic, meeting_place, follow_up, remarks, created_by, created_at, body_md)
  select s.page_id, 'notion_notes', 'normal',
         coalesce(stg_notion.p_text(s.props, 'Subject'), '(tanpa judul)'),
         (select e from unnest(enum_range(null::public.note_category)) e
          where e::text = replace(stg_notion.p_text(s.props, 'Category'), 'Meeting Notes', 'Meeting Note')),
         stg_notion.to_ts(stg_notion.p_date_start(s.props, 'Date')),
         stg_notion.p_multi(s.props, 'UIC'),
         stg_notion.p_text(s.props, 'Meeting Place'), stg_notion.p_text(s.props, 'Follow Up'), stg_notion.p_text(s.props, 'Remarks'),
         stg_notion.user_personnel(s.created_by),
         coalesce(s.created_time, now()),
         s.body_md
  from stg_notion.v_source s
  where s.source = 'notes'
  on conflict (notion_id) do update set
    subject = excluded.subject, category = excluded.category, note_date = excluded.note_date, uic = excluded.uic,
    meeting_place = excluded.meeting_place, follow_up = excluded.follow_up, remarks = excluded.remarks,
    body_md = excluded.body_md;
  get diagnostics n = row_count;
  step := 'notes'; affected := n; return next;

  -- Management Notes: hanya untuk Department Head dan Division Head unit TEL
  insert into public.notes (notion_id, source, visibility, org_unit_id, subject, category, note_date, tags, remarks, created_by, created_at, body_md)
  select s.page_id, 'notion_management', 'management', tel,
         coalesce(stg_notion.p_text(s.props, 'Name'), '(tanpa judul)'),
         (select e from unnest(enum_range(null::public.note_category)) e where e::text = stg_notion.p_text(s.props, 'Category')),
         stg_notion.to_ts(stg_notion.p_date_start(s.props, 'Date')),
         stg_notion.p_multi(s.props, 'Tags'),
         (select 'Peserta: ' || string_agg(per.full_name, ', ' order by per.full_name)
          from unnest(stg_notion.p_people(s.props, 'Attendees')) u
          join public.personnel per on per.id = stg_notion.user_personnel(u)),
         stg_notion.user_personnel(s.created_by),
         coalesce(s.created_time, now()),
         s.body_md
  from stg_notion.v_source s
  where s.source = 'management_notes'
  on conflict (notion_id) do update set
    visibility = excluded.visibility, org_unit_id = excluded.org_unit_id, subject = excluded.subject,
    category = excluded.category, note_date = excluded.note_date, tags = excluded.tags, remarks = excluded.remarks,
    body_md = excluded.body_md;
  get diagnostics n = row_count;
  step := 'management notes'; affected := n; return next;

  -- Tautan catatan ke project, task (termasuk Management Task) dan PICA
  insert into public.note_links (note_id, work_item_id)
  select distinct nt.id, w.id
  from stg_notion.v_source s
  join public.notes nt on nt.notion_id = s.page_id,
  lateral unnest(stg_notion.p_rel(s.props, case s.source when 'notes' then 'Project Related' else 'Project' end)) r
  join public.work_items w on w.notion_id = r
  where s.source in ('notes', 'management_notes')
    and not exists (select 1 from public.note_links l where l.note_id = nt.id and l.work_item_id = w.id);
  get diagnostics n = row_count;
  step := 'tautan catatan ke project'; affected := n; return next;

  insert into public.note_links (note_id, task_id)
  select distinct nt.id, t.id
  from stg_notion.v_source s
  join public.notes nt on nt.notion_id = s.page_id,
  lateral unnest(stg_notion.p_rel(s.props, 'Task') || stg_notion.p_rel(s.props, 'Assignment')) r
  join public.tasks t on t.notion_id = r
  where s.source = 'management_notes'
    and not exists (select 1 from public.note_links l where l.note_id = nt.id and l.task_id = t.id);
  get diagnostics n = row_count;
  step := 'tautan catatan ke task'; affected := n; return next;

  insert into public.note_links (note_id, pica_id)
  select distinct nt.id, pc.id
  from stg_notion.v_source s
  join public.notes nt on nt.notion_id = s.page_id,
  lateral unnest(stg_notion.p_rel(s.props, 'Related PICA')) r
  join public.pica pc on pc.notion_id = r
  where s.source = 'notes'
    and not exists (select 1 from public.note_links l where l.note_id = nt.id and l.pica_id = pc.id);
  get diagnostics n = row_count;
  step := 'tautan catatan ke PICA'; affected := n; return next;

  -- Library
  insert into public.library_items (notion_id, name, description, categories, tags, submitted_by, created_at, body_md)
  select s.page_id, coalesce(stg_notion.p_text(s.props, 'Name'), '(tanpa nama)'),
         stg_notion.p_text(s.props, 'Description'),
         stg_notion.p_multi(s.props, 'Category'), stg_notion.p_multi(s.props, 'Tags'),
         coalesce(stg_notion.user_personnel((stg_notion.p_people(s.props, 'Submited by'))[1]), stg_notion.user_personnel(s.created_by)),
         coalesce(s.created_time, now()),
         s.body_md
  from stg_notion.v_source s
  where s.source = 'library'
  on conflict (notion_id) do update set
    name = excluded.name, description = excluded.description, categories = excluded.categories,
    tags = excluded.tags, submitted_by = excluded.submitted_by, body_md = excluded.body_md;
  get diagnostics n = row_count;
  step := 'library'; affected := n; return next;

  insert into public.library_work_items (library_item_id, work_item_id)
  select distinct li.id, w.id
  from stg_notion.v_source s
  join public.library_items li on li.notion_id = s.page_id,
  lateral unnest(stg_notion.p_rel(s.props, 'Project Related')) r
  join public.work_items w on w.notion_id = r
  where s.source = 'library'
  on conflict do nothing;
  get diagnostics n = row_count;
  step := 'library ke project'; affected := n; return next;

  -- Ideas
  insert into public.ideas (notion_id, idea, status, topics, tags, submitted_by, created_on, task_id, archived, created_at)
  select s.page_id, coalesce(stg_notion.p_text(s.props, 'Idea'), '(tanpa judul)'),
         coalesce(stg_notion.p_text(s.props, 'Status'), 'Brain Dump'),
         stg_notion.p_multi(s.props, 'Topics'), stg_notion.p_multi(s.props, 'Tag'),
         coalesce(stg_notion.user_personnel((stg_notion.p_people(s.props, 'Submitted by'))[1]), stg_notion.user_personnel(s.created_by)),
         stg_notion.to_date(stg_notion.p_date_start(s.props, 'Creation Date')),
         stg_notion.task_of(stg_notion.first_rel(s.props, 'Task')),
         stg_notion.p_bool(s.props, 'Archieve'),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'idea'
  on conflict (notion_id) do update set
    idea = excluded.idea, status = excluded.status, topics = excluded.topics, tags = excluded.tags,
    submitted_by = excluded.submitted_by, created_on = excluded.created_on, task_id = excluded.task_id, archived = excluded.archived;
  get diagnostics n = row_count;
  step := 'ideas'; affected := n; return next;
end $$;

create or replace function stg_notion.validation_report_activity()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language plpgsql stable set search_path = '' as $$
declare
  r record;
  a integer; b integer;
begin
  for r in
    select * from (values
      ('Time log', 'time_log', 'time_logs', 1),
      ('Milestone', 'milestone', 'milestones', 2),
      ('Activity Progress', 'activity_progress', 'progress_reports', 3),
      ('Billing', 'billing', 'billings', 4),
      ('Check List (template)', 'checklist', 'checklist_templates', 5),
      ('Check List (item project)', 'checklist', 'checklist_items', 6),
      ('Internal Findings', 'internal_finding', 'internal_findings', 7),
      ('PICA', 'pica', 'pica', 8),
      ('Notes', 'notes', 'notes', 9),
      ('Management Notes', 'management_notes', 'notes', 10),
      ('Library', 'library', 'library_items', 11),
      ('Ideas', 'idea', 'ideas', 12)
    ) v(label, src, tbl, ord) order by ord
  loop
    select count(*) into a from stg_notion.v_source s where s.source = r.src;
    execute format('select count(*) from public.%I t where exists (select 1 from stg_notion.pages p where p.source = %L and p.page_id = t.notion_id)',
                   r.tbl, r.src) into b;
    pemeriksaan := r.label; notion := a; aplikasi := b;
    if r.src = 'checklist' then
      -- Jumlah Notion check list dibagi dua: template dan item
      select count(*) into a from stg_notion.v_source s
      where s.source = 'checklist'
        and (cardinality(stg_notion.p_rel(s.props, 'Project Relation')) = 0
             and cardinality(stg_notion.p_rel(s.props, 'Task')) = 0
             and cardinality(stg_notion.p_rel(s.props, 'Related to Category (Prerequisites)')) > 0) = (r.tbl = 'checklist_templates');
      notion := a;
    end if;
    status := case when notion = aplikasi then 'OK' else 'CEK' end;
    rincian := case when notion <> aplikasi then 'Lihat Catatan transform untuk baris yang tidak ikut' end;
    return next;
  end loop;

  -- Isi halaman: jumlah halaman Notion yang berisi dibanding jumlah baris aplikasi yang berisi
  select count(*) into a from stg_notion.v_source s
  where s.source in ('notes', 'management_notes', 'library') and s.body_md is not null;
  select (select count(*) from public.notes n where n.body_md is not null and n.source in ('notion_notes', 'notion_management'))
       + (select count(*) from public.library_items l where l.body_md is not null and l.notion_id is not null) into b;
  pemeriksaan := 'Isi halaman Notes, Management Notes dan Library'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select coalesce(sum(s.attachments), 0), string_agg(distinct s.source, ', ') into a, rincian
  from stg_notion.v_source s where s.attachments > 0;
  pemeriksaan := 'Lampiran di isi halaman (belum dipindahkan)'; notion := a; aplikasi := null;
  status := 'INFO'; return next;
end $$;

revoke all on all functions in schema stg_notion from public, anon, authenticated;
revoke all on all tables in schema stg_notion from public, anon, authenticated;
