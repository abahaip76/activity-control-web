-- Migrasi Notion tahap 3: time log, milestone, activity progress, billing, check list,
-- internal findings, PICA, Notes, Management Notes, Library dan Ideas.
-- Sama seperti tahap 2: dicocokkan lewat notion_id, aman diulang, tidak pernah menghapus data aplikasi.

-- ---------------------------------------------------------------------
-- Baris Notion per sumber (tanpa yang diarsipkan dan yang dilewati)
-- ---------------------------------------------------------------------

create view stg_notion.v_source with (security_invoker = on) as
select p.source, p.page_id, p.properties as props, p.created_time, p.created_by
from stg_notion.pages p
where not p.archived and not stg_notion.skipped(p.source, p.page_id);

create or replace function stg_notion.work_item_of(p_page text) returns uuid
language sql stable set search_path = '' as $$
  select w.id from public.work_items w where w.notion_id = p_page
$$;

create or replace function stg_notion.task_of(p_page text) returns uuid
language sql stable set search_path = '' as $$
  select t.id from public.tasks t where t.notion_id = p_page
$$;

-- ---------------------------------------------------------------------
-- Time log
-- Orang diambil dari "Triggered by", atau PIC task bila kosong. Log harus punya jam mulai
-- dan jam selesai yang masuk akal; log yang masih "Running" di Notion tidak ikut, karena
-- di aplikasi akan terbaca sebagai timer yang masih berjalan.
-- ---------------------------------------------------------------------

create view stg_notion.v_time_log with (security_invoker = on) as
select x.*,
       coalesce(x.triggered_by, (select t.pic_id from public.tasks t where t.id = x.task_id)) as personnel_id,
       case when x.task_id is null then x.project_id end as work_item_id
from (
  select s.page_id, s.props, s.created_time,
         stg_notion.task_of(stg_notion.first_rel(s.props, 'Task')) as task_id,
         stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project Related')) as project_id,
         stg_notion.user_personnel((stg_notion.p_people(s.props, 'Triggered by'))[1]) as triggered_by,
         stg_notion.to_ts(stg_notion.p_date_start(s.props, 'Task Start')) as started_at,
         stg_notion.to_ts(coalesce(stg_notion.p_date_start(s.props, 'Task End'), stg_notion.p_date_end(s.props, 'Task Start'))) as ended_at
  from stg_notion.v_source s
  where s.source = 'time_log'
) x;

create or replace function stg_notion.transform_time_logs()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
begin
  insert into public.time_logs (notion_id, task_id, work_item_id, personnel_id, started_at, ended_at, activity, source, created_at)
  select v.page_id, v.task_id, v.work_item_id, v.personnel_id, v.started_at, v.ended_at,
         stg_notion.p_text(v.props, 'Detailed Activity'), 'migration', coalesce(v.created_time, now())
  from stg_notion.v_time_log v
  where v.personnel_id is not null and (v.task_id is not null or v.work_item_id is not null)
    and v.started_at is not null and v.ended_at is not null and v.ended_at > v.started_at
  on conflict (notion_id) do update set
    task_id = excluded.task_id, work_item_id = excluded.work_item_id, personnel_id = excluded.personnel_id,
    started_at = excluded.started_at, ended_at = excluded.ended_at, activity = excluded.activity;
  get diagnostics n = row_count;
  step := 'time log'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'time_log', v.page_id,
         case when v.task_id is null and v.work_item_id is null then 'Time log tanpa task dan project; tidak dimigrasikan'
              when v.personnel_id is null then 'Time log tanpa orang (Triggered by dan PIC task kosong); tidak dimigrasikan'
              when v.started_at is null then 'Time log tanpa jam mulai; tidak dimigrasikan'
              when v.ended_at is null then 'Time log tanpa jam selesai (masih Running?); tidak dimigrasikan'
              else 'Jam selesai tidak setelah jam mulai; tidak dimigrasikan' end,
         case when v.started_at is null and v.ended_at is null then 'INFO' else 'CEK' end
  from stg_notion.v_time_log v
  where v.personnel_id is null or (v.task_id is null and v.work_item_id is null)
     or v.started_at is null or v.ended_at is null or v.ended_at <= v.started_at;
end $$;

-- ---------------------------------------------------------------------
-- Milestone: hierarki, task terkait (TEL Task) dan dependensi
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_milestones()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
  r record;
begin
  insert into public.milestones (notion_id, work_item_id, parent_id, name, seq_no, status, plan_start, plan_end, actual_date, uic, created_at)
  select s.page_id, stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project')), null,
         coalesce(stg_notion.p_text(s.props, 'Milestone'), '(tanpa nama)'),
         stg_notion.p_num(s.props, 'No')::int,
         coalesce((select e from unnest(enum_range(null::public.milestone_status)) e
                   where e::text = stg_notion.p_text(s.props, 'Status')), 'Not started'),
         stg_notion.to_ts(stg_notion.p_date_start(s.props, 'Plan Date')),
         stg_notion.to_ts(coalesce(stg_notion.p_date_end(s.props, 'Plan Date'), stg_notion.p_date_start(s.props, 'Plan Date'))),
         stg_notion.to_date(stg_notion.p_date_start(s.props, 'Actual Date')),
         stg_notion.p_multi(s.props, 'UIC'),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'milestone'
  on conflict (notion_id) do update set
    work_item_id = excluded.work_item_id, parent_id = null, name = excluded.name, seq_no = excluded.seq_no,
    status = excluded.status, plan_start = excluded.plan_start, plan_end = excluded.plan_end,
    actual_date = excluded.actual_date, uic = excluded.uic;
  get diagnostics n = row_count;
  step := 'milestone'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'milestone', s.page_id, 'Milestone tanpa project', 'CEK'
  from stg_notion.v_source s
  where s.source = 'milestone' and stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project')) is null;

  -- Parent hanya dipasang bila satu project dan tidak membentuk siklus
  n := 0;
  for r in
    select c.id as child_id, par.id as parent_id, s.page_id, c.work_item_id as child_wi, par.work_item_id as parent_wi
    from stg_notion.v_source s
    join public.milestones c on c.notion_id = s.page_id
    join public.milestones par on par.notion_id = stg_notion.first_rel(s.props, 'Parent item')
    where s.source = 'milestone' and par.id <> c.id
  loop
    if r.child_wi is distinct from r.parent_wi then
      insert into stg_notion.issues (entity, page_id, issue)
      values ('milestone', r.page_id, 'Parent milestone di project lain; tidak dipasang');
    elsif exists (
      with recursive up as (
        select m.id, m.parent_id from public.milestones m where m.id = r.parent_id
        union
        select m.id, m.parent_id from public.milestones m join up on m.id = up.parent_id
      ) select 1 from up where up.id = r.child_id) then
      insert into stg_notion.issues (entity, page_id, issue)
      values ('milestone', r.page_id, 'Parent milestone membentuk siklus; tidak dipasang');
    else
      update public.milestones set parent_id = r.parent_id where id = r.child_id;
      n := n + 1;
    end if;
  end loop;
  step := 'hierarki milestone'; affected := n; return next;

  insert into public.milestone_tasks (milestone_id, task_id)
  select distinct m.id, t.id
  from stg_notion.v_source s
  join public.milestones m on m.notion_id = s.page_id,
  lateral unnest(stg_notion.p_rel(s.props, 'TEL Task')) r
  join public.tasks t on t.notion_id = r
  where s.source = 'milestone'
  on conflict do nothing;
  get diagnostics n = row_count;
  step := 'task milestone'; affected := n; return next;

  insert into public.milestone_dependencies (blocking_id, blocked_id)
  select distinct a.id, b.id
  from (
    select r as blocking_page, s.page_id as blocked_page
    from stg_notion.v_source s, lateral unnest(stg_notion.p_rel(s.props, 'Blocked by')) r where s.source = 'milestone'
    union
    select s.page_id, r
    from stg_notion.v_source s, lateral unnest(stg_notion.p_rel(s.props, 'Blocking')) r where s.source = 'milestone'
  ) d
  join public.milestones a on a.notion_id = d.blocking_page
  join public.milestones b on b.notion_id = d.blocked_page
  where a.id <> b.id
  on conflict do nothing;
  get diagnostics n = row_count;
  step := 'dependensi milestone'; affected := n; return next;
end $$;

-- ---------------------------------------------------------------------
-- Catatan project: Activity Progress, Billing, Check List, Internal Findings
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_project_records()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
begin
  -- Activity Progress
  insert into public.progress_reports (notion_id, work_item_id, report_date, progress, effort, load_index, mh_last_7d, total_mh, created_at)
  select s.page_id, stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project')),
         coalesce(stg_notion.to_date(stg_notion.p_date_start(s.props, 'Date updated')), (s.created_time at time zone 'Asia/Jakarta')::date),
         stg_notion.clamp01(stg_notion.p_num(s.props, 'Progress')),
         stg_notion.p_num(s.props, 'Effort'), stg_notion.p_num(s.props, 'Load Index'),
         stg_notion.p_num(s.props, 'MH L7D'), stg_notion.p_num(s.props, 'Total MH'),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'activity_progress' and stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project')) is not null
  on conflict (notion_id) do update set
    work_item_id = excluded.work_item_id, report_date = excluded.report_date, progress = excluded.progress,
    effort = excluded.effort, load_index = excluded.load_index, mh_last_7d = excluded.mh_last_7d, total_mh = excluded.total_mh;
  get diagnostics n = row_count;
  step := 'activity progress'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue)
  select 'activity_progress', s.page_id, 'Activity Progress tanpa project; tidak dimigrasikan'
  from stg_notion.v_source s
  where s.source = 'activity_progress' and stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project')) is null;

  -- Billing
  insert into public.billings (notion_id, work_item_id, description, status, billing_period_start, billing_period_end,
                               estimated_revenue, billed_revenue, proposed_cogs, mh_rate_cogs, so_number, cssm, remarks, created_at)
  select s.page_id, stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project')),
         coalesce(stg_notion.p_text(s.props, 'Billing Description'), '(tanpa deskripsi)'),
         coalesce((select e from unnest(enum_range(null::public.billing_status)) e
                   where e::text = stg_notion.p_text(s.props, 'Billing Status')), 'Not started'),
         stg_notion.to_date(stg_notion.p_date_start(s.props, 'Billing Periode')),
         stg_notion.to_date(coalesce(stg_notion.p_date_end(s.props, 'Billing Periode'), stg_notion.p_date_start(s.props, 'Billing Periode'))),
         stg_notion.p_num(s.props, 'Estimated Revenue'), stg_notion.p_num(s.props, 'Billed Revenue'),
         stg_notion.p_num(s.props, 'Proposed COGS'), stg_notion.p_num(s.props, 'MH Rate (COGS)'),
         stg_notion.p_text(s.props, 'SO Number'), stg_notion.p_text(s.props, 'CSSM'), stg_notion.p_text(s.props, 'Remarks'),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'billing'
  on conflict (notion_id) do update set
    work_item_id = excluded.work_item_id, description = excluded.description, status = excluded.status,
    billing_period_start = excluded.billing_period_start, billing_period_end = excluded.billing_period_end,
    estimated_revenue = excluded.estimated_revenue, billed_revenue = excluded.billed_revenue,
    proposed_cogs = excluded.proposed_cogs, mh_rate_cogs = excluded.mh_rate_cogs,
    so_number = excluded.so_number, cssm = excluded.cssm, remarks = excluded.remarks;
  get diagnostics n = row_count;
  step := 'billing'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'billing', s.page_id,
         case when cardinality(stg_notion.p_rel(s.props, 'Project')) = 0 then 'Billing tanpa project'
              else 'Billing terkait lebih dari satu project; hanya yang pertama dipakai' end, 'INFO'
  from stg_notion.v_source s
  where s.source = 'billing' and cardinality(stg_notion.p_rel(s.props, 'Project')) <> 1;

  -- Check List: baris tanpa project dan tanpa task tetapi terkait kategori adalah template
  insert into public.checklist_templates (notion_id, category_id, code, title, checklist_category, checklist_group, priority, instructions)
  select s.page_id,
         (select c.id from public.categories c where c.notion_id = stg_notion.first_rel(s.props, 'Related to Category (Prerequisites)')),
         stg_notion.p_text(s.props, 'Checklist Code'),
         coalesce(stg_notion.p_text(s.props, 'Title'), '(tanpa judul)'),
         stg_notion.p_text(s.props, 'Checklist Category'),
         stg_notion.p_text(s.props, 'Checklist Group'),
         stg_notion.p_text(s.props, 'Priority'),
         stg_notion.p_text(s.props, 'Instructions')
  from stg_notion.v_source s
  where s.source = 'checklist'
    and cardinality(stg_notion.p_rel(s.props, 'Project Relation')) = 0
    and cardinality(stg_notion.p_rel(s.props, 'Task')) = 0
    and cardinality(stg_notion.p_rel(s.props, 'Related to Category (Prerequisites)')) > 0
  on conflict (notion_id) do update set
    category_id = excluded.category_id, code = excluded.code, title = excluded.title,
    checklist_category = excluded.checklist_category, checklist_group = excluded.checklist_group,
    priority = excluded.priority, instructions = excluded.instructions;
  get diagnostics n = row_count;
  step := 'template check list'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'checklist', s.page_id, 'Template terkait lebih dari satu kategori; hanya yang pertama dipakai', 'INFO'
  from stg_notion.v_source s
  where s.source = 'checklist'
    and cardinality(stg_notion.p_rel(s.props, 'Project Relation')) = 0
    and cardinality(stg_notion.p_rel(s.props, 'Task')) = 0
    and cardinality(stg_notion.p_rel(s.props, 'Related to Category (Prerequisites)')) > 1;

  -- Registrasi pesawat/ESN di check list menjadi aset
  insert into public.assets (code)
  select distinct stg_notion.p_text(s.props, 'A/C Reg or ESN')
  from stg_notion.v_source s
  where s.source = 'checklist' and stg_notion.p_text(s.props, 'A/C Reg or ESN') is not null
  on conflict (code) do nothing;
  get diagnostics n = row_count;
  step := 'aset baru dari check list'; affected := n; return next;

  insert into public.checklist_items (notion_id, work_item_id, task_id, template_id, code, title, checklist_category, checklist_group,
                                      status, required, provided, date_provided, asset_id, uic, instructions, remarks, created_at)
  select x.page_id, x.work_item_id, x.task_id,
         (select ct.id from public.checklist_templates ct
          join public.work_items w on w.id = x.work_item_id
          where ct.code = x.code and ct.category_id = w.category_id
          order by ct.notion_id limit 1),
         x.code, coalesce(stg_notion.p_text(x.props, 'Title'), '(tanpa judul)'),
         stg_notion.p_text(x.props, 'Checklist Category'), stg_notion.p_text(x.props, 'Checklist Group'),
         coalesce((select e from unnest(enum_range(null::public.checklist_status)) e
                   where e::text = stg_notion.p_text(x.props, 'Status')), 'Not Provided'),
         stg_notion.p_bool(x.props, 'Required'), stg_notion.p_bool(x.props, 'Provided'),
         stg_notion.to_date(stg_notion.p_date_start(x.props, 'Date Provided')),
         (select a.id from public.assets a where a.code = stg_notion.p_text(x.props, 'A/C Reg or ESN')),
         stg_notion.p_text(x.props, 'UIC'), stg_notion.p_text(x.props, 'Instructions'), stg_notion.p_text(x.props, 'Remarks'),
         coalesce(stg_notion.to_ts(stg_notion.p_date_start(x.props, 'Created Date')), x.created_time, now())
  from (
    select s.page_id, s.props, s.created_time,
           stg_notion.p_text(s.props, 'Checklist Code') as code,
           stg_notion.task_of(stg_notion.first_rel(s.props, 'Task')) as task_id,
           coalesce(stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project Relation')),
                    (select t.work_item_id from public.tasks t where t.notion_id = stg_notion.first_rel(s.props, 'Task'))) as work_item_id
    from stg_notion.v_source s
    where s.source = 'checklist'
      and not (cardinality(stg_notion.p_rel(s.props, 'Project Relation')) = 0
               and cardinality(stg_notion.p_rel(s.props, 'Task')) = 0
               and cardinality(stg_notion.p_rel(s.props, 'Related to Category (Prerequisites)')) > 0)
  ) x
  on conflict (notion_id) do update set
    work_item_id = excluded.work_item_id, task_id = excluded.task_id, template_id = excluded.template_id,
    code = excluded.code, title = excluded.title, checklist_category = excluded.checklist_category,
    checklist_group = excluded.checklist_group, status = excluded.status, required = excluded.required,
    provided = excluded.provided, date_provided = excluded.date_provided, asset_id = excluded.asset_id,
    uic = excluded.uic, instructions = excluded.instructions, remarks = excluded.remarks;
  get diagnostics n = row_count;
  step := 'item check list'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'checklist', c.notion_id, 'Item check list tanpa project', 'INFO'
  from public.checklist_items c
  where c.work_item_id is null and exists (select 1 from stg_notion.pages p where p.source = 'checklist' and p.page_id = c.notion_id);

  -- Internal Findings
  insert into public.internal_findings (notion_id, work_item_id, finding, follow_up, status, found_by, uic, created_at)
  select s.page_id, stg_notion.work_item_of(stg_notion.first_rel(s.props, 'Project')),
         coalesce(stg_notion.p_text(s.props, 'Findings'), '(tanpa uraian)'),
         stg_notion.p_text(s.props, 'Follow Up'),
         coalesce((select e from unnest(enum_range(null::public.finding_status)) e
                   where e::text = stg_notion.p_text(s.props, 'Status')), 'Recorded'),
         stg_notion.user_personnel((stg_notion.p_people(s.props, 'Finding by'))[1]),
         stg_notion.p_text(s.props, 'UIC'),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'internal_finding'
  on conflict (notion_id) do update set
    work_item_id = excluded.work_item_id, finding = excluded.finding, follow_up = excluded.follow_up,
    status = excluded.status, found_by = excluded.found_by, uic = excluded.uic;
  get diagnostics n = row_count;
  step := 'internal findings'; affected := n; return next;

  insert into public.finding_checklist_items (finding_id, checklist_item_id)
  select distinct f.id, c.id
  from stg_notion.v_source s
  join public.internal_findings f on f.notion_id = s.page_id,
  lateral unnest(stg_notion.p_rel(s.props, 'Check List')) r
  join public.checklist_items c on c.notion_id = r
  where s.source = 'internal_finding'
  on conflict do nothing;
  get diagnostics n = row_count;
  step := 'findings ke check list'; affected := n; return next;
end $$;

-- ---------------------------------------------------------------------
-- PICA
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_pica()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
begin
  insert into public.pica (notion_id, seq_no, problem_description, issue_agenda, category, tags, status, raised_date, due_date,
                           closed_date, follow_up_action, lessor_comments, operator_comments, pic_uic, asset_text, ata, component,
                           part_number, serial_number, document_number, link, notes, highlight, created_by, created_at)
  select s.page_id, stg_notion.p_num(s.props, 'No')::int,
         coalesce(stg_notion.p_text(s.props, 'Problem Description'), '(tanpa uraian)'),
         stg_notion.p_text(s.props, 'Issue/Agenda'),
         case when stg_notion.p_text(s.props, 'Category') in ('Hard Time Component', 'General') then stg_notion.p_text(s.props, 'Category') end,
         stg_notion.p_multi(s.props, 'Tag'),
         coalesce((select e from unnest(enum_range(null::public.pica_status)) e
                   where e::text = stg_notion.p_text(s.props, 'Status')), 'Open'),
         stg_notion.to_date(stg_notion.p_date_start(s.props, 'Raised Date')),
         stg_notion.to_date(stg_notion.p_date_start(s.props, 'Due Date')),
         stg_notion.to_date(stg_notion.p_date_start(s.props, 'Closed Date')),
         stg_notion.p_text(s.props, 'Follow Up Action'), stg_notion.p_text(s.props, 'Lessor Comments'),
         stg_notion.p_text(s.props, 'Comments by Garuda'), stg_notion.p_text(s.props, 'PIC/UIC'),
         stg_notion.p_text(s.props, 'AC REG/MSN/ESN'), stg_notion.p_text(s.props, 'ATA'), stg_notion.p_text(s.props, 'Component'),
         stg_notion.p_text(s.props, 'Part Number'), stg_notion.p_text(s.props, 'Serial Number'),
         stg_notion.p_text(s.props, 'Document Number'), stg_notion.p_text(s.props, 'LInk'), stg_notion.p_text(s.props, 'Notes'),
         stg_notion.p_bool(s.props, 'Highlight'),
         stg_notion.user_personnel(s.created_by),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'pica'
  on conflict (notion_id) do update set
    seq_no = excluded.seq_no, problem_description = excluded.problem_description, issue_agenda = excluded.issue_agenda,
    category = excluded.category, tags = excluded.tags, status = excluded.status, raised_date = excluded.raised_date,
    due_date = excluded.due_date, closed_date = excluded.closed_date, follow_up_action = excluded.follow_up_action,
    lessor_comments = excluded.lessor_comments, operator_comments = excluded.operator_comments, pic_uic = excluded.pic_uic,
    asset_text = excluded.asset_text, ata = excluded.ata, component = excluded.component, part_number = excluded.part_number,
    serial_number = excluded.serial_number, document_number = excluded.document_number, link = excluded.link,
    notes = excluded.notes, highlight = excluded.highlight;
  get diagnostics n = row_count;
  step := 'PICA'; affected := n; return next;

  insert into public.pica_work_items (pica_id, work_item_id)
  select distinct pc.id, w.id
  from stg_notion.v_source s
  join public.pica pc on pc.notion_id = s.page_id,
  lateral unnest(stg_notion.p_rel(s.props, 'Project')) r
  join public.work_items w on w.notion_id = r
  where s.source = 'pica'
  on conflict do nothing;
  get diagnostics n = row_count;
  step := 'PICA ke project'; affected := n; return next;
end $$;

-- ---------------------------------------------------------------------
-- Notes, Management Notes, Library, Ideas
-- Isi halaman (body) belum ikut; hanya properti. Tautan catatan ditambahkan bila belum ada.
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_knowledge()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
  tel uuid := (select u.id from public.org_units u where u.code = 'TEL');
begin
  -- Notes (Notes & Lesson Learn)
  insert into public.notes (notion_id, source, visibility, subject, category, note_date, uic, meeting_place, follow_up, remarks, created_by, created_at)
  select s.page_id, 'notion_notes', 'normal',
         coalesce(stg_notion.p_text(s.props, 'Subject'), '(tanpa judul)'),
         (select e from unnest(enum_range(null::public.note_category)) e
          where e::text = replace(stg_notion.p_text(s.props, 'Category'), 'Meeting Notes', 'Meeting Note')),
         stg_notion.to_ts(stg_notion.p_date_start(s.props, 'Date')),
         stg_notion.p_multi(s.props, 'UIC'),
         stg_notion.p_text(s.props, 'Meeting Place'), stg_notion.p_text(s.props, 'Follow Up'), stg_notion.p_text(s.props, 'Remarks'),
         stg_notion.user_personnel(s.created_by),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'notes'
  on conflict (notion_id) do update set
    subject = excluded.subject, category = excluded.category, note_date = excluded.note_date, uic = excluded.uic,
    meeting_place = excluded.meeting_place, follow_up = excluded.follow_up, remarks = excluded.remarks;
  get diagnostics n = row_count;
  step := 'notes'; affected := n; return next;

  -- Management Notes: hanya untuk Department Head dan Division Head unit TEL
  insert into public.notes (notion_id, source, visibility, org_unit_id, subject, category, note_date, tags, remarks, created_by, created_at)
  select s.page_id, 'notion_management', 'management', tel,
         coalesce(stg_notion.p_text(s.props, 'Name'), '(tanpa judul)'),
         (select e from unnest(enum_range(null::public.note_category)) e where e::text = stg_notion.p_text(s.props, 'Category')),
         stg_notion.to_ts(stg_notion.p_date_start(s.props, 'Date')),
         stg_notion.p_multi(s.props, 'Tags'),
         (select 'Peserta: ' || string_agg(per.full_name, ', ' order by per.full_name)
          from unnest(stg_notion.p_people(s.props, 'Attendees')) u
          join public.personnel per on per.id = stg_notion.user_personnel(u)),
         stg_notion.user_personnel(s.created_by),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'management_notes'
  on conflict (notion_id) do update set
    visibility = excluded.visibility, org_unit_id = excluded.org_unit_id, subject = excluded.subject,
    category = excluded.category, note_date = excluded.note_date, tags = excluded.tags, remarks = excluded.remarks;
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
  insert into public.library_items (notion_id, name, description, categories, tags, submitted_by, created_at)
  select s.page_id, coalesce(stg_notion.p_text(s.props, 'Name'), '(tanpa nama)'),
         stg_notion.p_text(s.props, 'Description'),
         stg_notion.p_multi(s.props, 'Category'), stg_notion.p_multi(s.props, 'Tags'),
         coalesce(stg_notion.user_personnel((stg_notion.p_people(s.props, 'Submited by'))[1]), stg_notion.user_personnel(s.created_by)),
         coalesce(s.created_time, now())
  from stg_notion.v_source s
  where s.source = 'library'
  on conflict (notion_id) do update set
    name = excluded.name, description = excluded.description, categories = excluded.categories,
    tags = excluded.tags, submitted_by = excluded.submitted_by;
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

-- ---------------------------------------------------------------------
-- Rangkaian transform
-- ---------------------------------------------------------------------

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
  perform set_config('app.migration', 'off', true);
end $$;

-- ---------------------------------------------------------------------
-- Laporan validasi tahap 3: jumlah baris Notion dibanding jumlah baris aplikasi
-- ---------------------------------------------------------------------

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

  pemeriksaan := 'Isi halaman Notes, Management Notes dan Library'; notion := null; aplikasi := null;
  status := 'INFO'; rincian := 'Belum ikut; baru properti yang dimigrasikan'; return next;
end $$;

create or replace function stg_notion.validation_report()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language sql stable set search_path = '' as $$
  select * from stg_notion.validation_report_personnel()
  union all
  select * from stg_notion.validation_report_work()
  union all
  select * from stg_notion.validation_report_activity()
$$;

revoke all on all functions in schema stg_notion from public, anon, authenticated;
revoke all on all tables in schema stg_notion from public, anon, authenticated;
