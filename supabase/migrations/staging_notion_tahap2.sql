-- Migrasi Notion tahap 2: customer, kategori, aset, project (work item, anggota, keuangan),
-- task (hierarki, dependensi) dan Management Task (dari TEL Assignment di Notion).
-- Semua transform aman diulang: data dicocokkan lewat notion_id.

-- Catatan masalah per baris selama transform. Tiap transform_all memakai nomor run baru,
-- dan laporan hanya membaca catatan run terakhir (catatan lama dibiarkan sebagai riwayat).
create table stg_notion.issues (
  id        bigint generated always as identity primary key,
  run_id    bigint default nullif(current_setting('app.run_id', true), '')::bigint,
  entity    text not null,
  page_id   text,
  issue     text not null,
  severity  text not null default 'CEK' check (severity in ('CEK', 'INFO'))
);
alter table stg_notion.issues enable row level security;

-- ---------------------------------------------------------------------
-- Fungsi bantu
-- ---------------------------------------------------------------------

create or replace function stg_notion.skipped(p_source text, p_page_id text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from stg_notion.page_skip s where s.source = p_source and s.page_id = p_page_id)
$$;

-- Tanggal Notion: "2025-03-01" atau "2025-03-01T09:00:00.000+07:00". Tanggal tanpa jam dibaca sebagai tanggal Jakarta.
create or replace function stg_notion.to_date(p text) returns date
language sql immutable set search_path = '' as $$
  select case when p is null then null
              when p ~ 'T' then (p::timestamptz at time zone 'Asia/Jakarta')::date
              else p::date end
$$;

create or replace function stg_notion.to_ts(p text) returns timestamptz
language sql immutable set search_path = '' as $$
  select case when p is null then null
              when p ~ 'T' then p::timestamptz
              else (p::date)::timestamp at time zone 'Asia/Jakarta' end
$$;

create or replace function stg_notion.first_rel(props jsonb, name text) returns text
language sql immutable set search_path = '' as $$
  select (stg_notion.p_rel(props, name))[1]
$$;

create or replace function stg_notion.user_personnel(p_user_id text) returns uuid
language sql stable set search_path = '' as $$
  select m.personnel_id from public.notion_person_map m where m.notion_user_id = p_user_id
$$;

create or replace function stg_notion.personnel_unit(p_personnel uuid) returns uuid
language sql stable set search_path = '' as $$
  select ua.org_unit_id from public.unit_assignments ua
  where ua.personnel_id = p_personnel
  order by ua.valid_from desc
  limit 1
$$;

create or replace function stg_notion.clamp01(p numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when p is null then null else least(greatest(p, 0), 1) end
$$;

-- ---------------------------------------------------------------------
-- Baris Notion yang siap ditransform (tanpa yang diarsipkan dan yang dilewati)
-- ---------------------------------------------------------------------

create view stg_notion.v_project with (security_invoker = on) as
select p.page_id, p.properties as props, p.created_time,
       stg_notion.personnel_id(stg_notion.first_rel(p.properties, 'PIC Project')) as pm,
       stg_notion.user_personnel(p.created_by) as creator
from stg_notion.pages p
where p.source = 'project' and not p.archived and not stg_notion.skipped(p.source, p.page_id);

-- Anggota project menurut Notion (PM tidak dicatat ulang sebagai anggota)
create view stg_notion.v_project_member with (security_invoker = on) as
select distinct w.id as work_item_id, stg_notion.personnel_id(r) as personnel_id
from stg_notion.v_project t
join public.work_items w on w.notion_id = t.page_id,
lateral unnest(stg_notion.p_rel(t.props, 'Members - Project')) r
where stg_notion.personnel_id(r) is not null
  and stg_notion.personnel_id(r) is distinct from w.pm_id;

create view stg_notion.v_task with (security_invoker = on) as
select p.page_id, p.properties as props, p.created_time, p.created_by,
       stg_notion.first_rel(p.properties, 'Parent-task') as parent_native,
       stg_notion.first_rel(p.properties, 'Parent item') as parent_item
from stg_notion.pages p
where p.source = 'task' and not p.archived and not stg_notion.skipped(p.source, p.page_id);

create view stg_notion.v_assign with (security_invoker = on) as
select p.page_id, p.properties as props, p.created_time, p.created_by,
       stg_notion.p_people(p.properties, 'Assignee') as assignees,
       stg_notion.first_rel(p.properties, 'Parent task') as parent_page
from stg_notion.pages p
where p.source = 'management_assignment' and not p.archived and not stg_notion.skipped(p.source, p.page_id);

-- ---------------------------------------------------------------------
-- Customer, kategori, aset
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_master()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
begin
  insert into public.customers (notion_id, name, code)
  select p.page_id, coalesce(stg_notion.p_text(p.properties, 'Customer Name'), '(tanpa nama)'),
         stg_notion.p_text(p.properties, 'Customer Code')
  from stg_notion.pages p
  where p.source = 'customer' and not p.archived and not stg_notion.skipped(p.source, p.page_id)
  on conflict (notion_id) do update set name = excluded.name, code = excluded.code;
  get diagnostics n = row_count;
  step := 'customer'; affected := n; return next;

  insert into public.categories (notion_id, name, weight, standard_mh, standard_tat_days, created_at)
  select p.page_id, coalesce(stg_notion.p_text(p.properties, 'Category Name'), '(tanpa nama)'),
         stg_notion.p_num(p.properties, 'Weight'), stg_notion.p_num(p.properties, 'Standard MH'),
         stg_notion.p_num(p.properties, 'Standard TAT (days)'), coalesce(p.created_time, now())
  from stg_notion.pages p
  where p.source = 'category' and not p.archived and not stg_notion.skipped(p.source, p.page_id)
  on conflict (notion_id) do update
    set name = excluded.name, weight = excluded.weight,
        standard_mh = excluded.standard_mh, standard_tat_days = excluded.standard_tat_days;
  get diagnostics n = row_count;
  step := 'kategori'; affected := n; return next;

  -- Registrasi/MSN/ESN di task menjadi aset
  insert into public.assets (code)
  select distinct stg_notion.p_text(p.properties, 'REG/MSN/ESN')
  from stg_notion.pages p
  where p.source = 'task' and not p.archived
    and stg_notion.p_text(p.properties, 'REG/MSN/ESN') is not null
    and stg_notion.p_text(p.properties, 'REG/MSN/ESN') <> 'General'
  on conflict (code) do nothing;
  get diagnostics n = row_count;
  step := 'aset baru'; affected := n; return next;
end $$;

-- ---------------------------------------------------------------------
-- Project: work item, keuangan, anggota
-- Unit penanggung jawab tidak ada di Notion. Diturunkan dari unit PM, lalu unit pembuat
-- halaman, dan terakhir TEL. Yang memakai cadangan dicatat sebagai INFO.
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_work_items()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
  tel uuid := (select u.id from public.org_units u where u.code = 'TEL');
begin
  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'project_unit', t.page_id,
         case when t.pm is null and t.creator is null then 'Unit project memakai TEL (tanpa PM dan pembuat)'
              else 'Unit project dari pembuat halaman (tanpa PM)' end, 'INFO'
  from stg_notion.v_project t
  where t.pm is null or stg_notion.personnel_unit(t.pm) is null;

  insert into public.work_items (
    notion_id, type, name, description, customer_id, category_id, org_unit_id, pm_id, status, priority,
    plan_start, plan_end, actual_start, actual_end, progress_type, manual_progress, effort,
    standard_mh, standard_tat_days, tat_compliance, prerequisite, archived, created_by, created_at)
  select t.page_id, 'project',
         coalesce(stg_notion.p_text(t.props, 'Project Name'), '(tanpa nama)'),
         stg_notion.p_text(t.props, 'Project Description'),
         (select c.id from public.customers c where c.notion_id = stg_notion.first_rel(t.props, 'Customers')),
         (select c.id from public.categories c where c.notion_id = stg_notion.first_rel(t.props, 'Category')),
         coalesce(stg_notion.personnel_unit(t.pm), stg_notion.personnel_unit(t.creator), tel),
         t.pm,
         coalesce((select e from unnest(enum_range(null::public.work_item_status)) e
                   where e::text = stg_notion.p_text(t.props, 'Project Status')), 'Not started'),
         (select e from unnest(enum_range(null::public.priority_level)) e
          where e::text = stg_notion.p_text(t.props, 'Priority')),
         stg_notion.to_date(stg_notion.p_date_start(t.props, 'Plan Date')),
         stg_notion.to_date(coalesce(stg_notion.p_date_end(t.props, 'Plan Date'), stg_notion.p_date_start(t.props, 'Plan Date'))),
         stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual Start Date')),
         stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual End Date')),
         case when stg_notion.p_text(t.props, 'Progress Type') = 'Manual' then 'manual' else 'weighted' end,
         stg_notion.clamp01(stg_notion.p_num(t.props, '% Progress (Manual)')),
         stg_notion.p_num(t.props, 'Effort'),
         stg_notion.p_num(t.props, 'Standar MH '),
         stg_notion.p_num(t.props, 'Standard TAT (days)'),
         case when stg_notion.p_text(t.props, 'TAT Compliance') in ('Comply', 'Not Comply') then stg_notion.p_text(t.props, 'TAT Compliance') end,
         case when stg_notion.p_text(t.props, 'Pre Requisite') in ('No Need', 'Not Complete', 'Completed') then stg_notion.p_text(t.props, 'Pre Requisite') end,
         stg_notion.p_bool(t.props, 'Archive'),
         t.creator,
         coalesce(t.created_time, now())
  from stg_notion.v_project t
  on conflict (notion_id) do update set
    name = excluded.name, description = excluded.description, customer_id = excluded.customer_id,
    category_id = excluded.category_id, org_unit_id = excluded.org_unit_id, pm_id = excluded.pm_id,
    status = excluded.status, priority = excluded.priority, plan_start = excluded.plan_start,
    plan_end = excluded.plan_end, actual_start = excluded.actual_start, actual_end = excluded.actual_end,
    progress_type = excluded.progress_type, manual_progress = excluded.manual_progress, effort = excluded.effort,
    standard_mh = excluded.standard_mh, standard_tat_days = excluded.standard_tat_days,
    tat_compliance = excluded.tat_compliance, prerequisite = excluded.prerequisite, archived = excluded.archived;
  get diagnostics n = row_count;
  step := 'project'; affected := n; return next;

  insert into public.work_item_finance (work_item_id, billing_status, estimated_revenue, proposed_cogs, mh_rate, budget, amount)
  select w.id,
         coalesce((select e from unnest(enum_range(null::public.billing_status)) e
                   where e::text = replace(coalesce(stg_notion.p_text(t.props, 'Billing Status'),
                                                    stg_notion.p_text(t.props, 'Billing Status (1)')), 'Not Started', 'Not started')), 'N/A'),
         stg_notion.p_num(t.props, 'Estimated Revenue'), stg_notion.p_num(t.props, 'Proposed COGS'),
         stg_notion.p_num(t.props, 'MH Rate'), stg_notion.p_num(t.props, 'Budget'), stg_notion.p_num(t.props, 'Amount')
  from stg_notion.v_project t join public.work_items w on w.notion_id = t.page_id
  on conflict (work_item_id) do update set
    billing_status = excluded.billing_status, estimated_revenue = excluded.estimated_revenue,
    proposed_cogs = excluded.proposed_cogs, mh_rate = excluded.mh_rate, budget = excluded.budget, amount = excluded.amount;
  get diagnostics n = row_count;
  step := 'keuangan project'; affected := n; return next;

  -- Anggota dari Notion ditambahkan (PM tidak dicatat ulang sebagai anggota).
  -- Anggota yang sudah tidak ada di Notion tidak dihapus otomatis, hanya dicatat untuk dicek.
  insert into public.work_item_members (work_item_id, personnel_id, role)
  select m.work_item_id, m.personnel_id, 'member'::public.member_role from stg_notion.v_project_member m
  on conflict (work_item_id, personnel_id) do nothing;
  get diagnostics n = row_count;
  step := 'anggota project baru'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue)
  select 'project_member', w.notion_id, 'Anggota ' || p.full_name || ' tidak ada lagi di Notion; hapus manual bila perlu'
  from public.work_item_members m
  join public.work_items w on w.id = m.work_item_id
  join public.personnel p on p.id = m.personnel_id
  where w.notion_id in (select t.page_id from stg_notion.v_project t)
    and not exists (select 1 from stg_notion.v_project_member x where x.work_item_id = m.work_item_id and x.personnel_id = m.personnel_id);
end $$;

-- ---------------------------------------------------------------------
-- Task: dua hierarki di Notion (Parent-task bawaan dan Parent item buatan sendiri).
-- Parent-task dipakai lebih dulu; bila keduanya terisi dan berbeda, dicatat.
-- Parent yang beda project atau membentuk siklus tidak dipasang dan dicatat.
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_tasks()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
  r record;
begin
  insert into public.tasks (
    notion_id, work_item_id, parent_id, name, status, priority, pic_id, task_start, task_end, actual_end,
    time_block_start, time_block_end, weight, progress, task_category, stages, uic, asset_id, remarks,
    scheduled, created_by, created_at)
  select t.page_id,
         (select w.id from public.work_items w where w.notion_id = stg_notion.first_rel(t.props, 'Project Relation')),
         null,
         coalesce(stg_notion.p_text(t.props, 'Task Name'), '(tanpa nama)'),
         coalesce((select e from unnest(enum_range(null::public.task_status)) e
                   where e::text = stg_notion.p_text(t.props, 'Task Status')), 'Not started'),
         (select e from unnest(enum_range(null::public.priority_level)) e
          where e::text = replace(stg_notion.p_text(t.props, 'Priority'), 'Urgent !!', 'Urgent')),
         stg_notion.personnel_id(stg_notion.first_rel(t.props, 'PIC _Task')),
         stg_notion.to_date(stg_notion.p_date_start(t.props, 'Task Date')),
         stg_notion.to_date(coalesce(stg_notion.p_date_end(t.props, 'Task Date'), stg_notion.p_date_start(t.props, 'Task Date'))),
         stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual End Date')),
         stg_notion.to_ts(stg_notion.p_date_start(t.props, 'Time Blocking')),
         stg_notion.to_ts(stg_notion.p_date_end(t.props, 'Time Blocking')),
         stg_notion.p_num(t.props, 'Task Weight'),
         coalesce(stg_notion.clamp01(stg_notion.p_num(t.props, 'Task Progress')), 0),
         stg_notion.p_text(t.props, 'Task Category'),
         stg_notion.p_multi(t.props, 'Stages'),
         stg_notion.p_multi(t.props, 'UIC'),
         (select a.id from public.assets a where a.code = stg_notion.p_text(t.props, 'REG/MSN/ESN')),
         stg_notion.p_text(t.props, 'Remarks'),
         stg_notion.p_bool(t.props, 'Scheduled'),
         stg_notion.user_personnel(t.created_by),
         coalesce(t.created_time, now())
  from stg_notion.v_task t
  on conflict (notion_id) do update set
    work_item_id = excluded.work_item_id, parent_id = null, name = excluded.name, status = excluded.status,
    priority = excluded.priority, pic_id = excluded.pic_id, task_start = excluded.task_start,
    task_end = excluded.task_end, actual_end = excluded.actual_end, time_block_start = excluded.time_block_start,
    time_block_end = excluded.time_block_end, weight = excluded.weight, progress = excluded.progress,
    task_category = excluded.task_category, stages = excluded.stages, uic = excluded.uic,
    asset_id = excluded.asset_id, remarks = excluded.remarks, scheduled = excluded.scheduled;
  get diagnostics n = row_count;
  step := 'task'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'task_parent', t.page_id, 'Parent-task dan Parent item berbeda; dipakai Parent-task', 'INFO'
  from stg_notion.v_task t
  where t.parent_native is not null and t.parent_item is not null and t.parent_native <> t.parent_item;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'task_pic', t.page_id, 'PIC di Notion tidak ikut dimigrasikan (dilewati)', 'INFO'
  from stg_notion.v_task t
  where stg_notion.first_rel(t.props, 'PIC _Task') is not null
    and stg_notion.personnel_id(stg_notion.first_rel(t.props, 'PIC _Task')) is null;

  n := 0;
  for r in
    select c.id as child_id, par.id as parent_id, t.page_id
    from stg_notion.v_task t
    join public.tasks c on c.notion_id = t.page_id
    join public.tasks par on par.notion_id = coalesce(t.parent_native, t.parent_item)
    where par.id <> c.id
  loop
    begin
      update public.tasks set parent_id = r.parent_id where id = r.child_id;
      n := n + 1;
    exception when others then
      insert into stg_notion.issues (entity, page_id, issue)
      values ('task_parent', r.page_id, 'Parent tidak dipasang: ' || sqlerrm);
    end;
  end loop;
  step := 'hierarki task'; affected := n; return next;

  insert into public.task_dependencies (blocking_task_id, blocked_task_id)
  select distinct blocking.id, blocked.id
  from (
    select b as blocking_page, t.page_id as blocked_page
    from stg_notion.v_task t, lateral unnest(stg_notion.p_rel(t.props, 'Blocked by')) b
    union
    select t.page_id, b
    from stg_notion.v_task t, lateral unnest(stg_notion.p_rel(t.props, 'Blocking')) b
  ) d
  join public.tasks blocking on blocking.notion_id = d.blocking_page
  join public.tasks blocked on blocked.notion_id = d.blocked_page
  where blocking.id <> blocked.id
  on conflict do nothing;
  get diagnostics n = row_count;
  step := 'dependensi task'; affected := n; return next;
end $$;

-- ---------------------------------------------------------------------
-- Management Task (TEL Assignment di Notion)
-- Semua penugasan dikumpulkan dalam satu work item rutin "Management Task" milik unit TEL,
-- tanpa PM. Penugasan menjadi task dengan Assignee (Department Head) sebagai PIC.
-- ---------------------------------------------------------------------

create or replace function stg_notion.transform_management_tasks()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  n integer;
  r record;
  container uuid;
  tel uuid := (select u.id from public.org_units u where u.code = 'TEL');
begin
  if not exists (select 1 from stg_notion.pages p where p.source = 'management_assignment' and not p.archived) then
    step := 'management task'; affected := 0; return next;
    return;
  end if;

  insert into public.work_items (notion_id, type, name, description, org_unit_id, status, progress_type)
  values ('management-task:TEL', 'routine', 'Management Task',
          'Penugasan manajemen unit TEL (dari TEL Assignment di Notion)', tel, 'In progress', 'weighted')
  on conflict (notion_id) do update set name = excluded.name, org_unit_id = excluded.org_unit_id
  returning id into container;

  insert into public.tasks (
    notion_id, work_item_id, parent_id, name, status, priority, pic_id, task_start, task_end,
    time_block_start, time_block_end, weight, progress, stages, created_by, created_at)
  select a.page_id, container, null,
         coalesce(stg_notion.p_text(a.props, 'Assignment'), '(tanpa nama)'),
         case stg_notion.p_text(a.props, 'Status')
           when 'Done' then 'Done' when 'In progress' then 'In Progress' else 'Not started' end::public.task_status,
         (select e from unnest(enum_range(null::public.priority_level)) e where e::text = stg_notion.p_text(a.props, 'Priority')),
         stg_notion.user_personnel(a.assignees[1]),
         stg_notion.to_date(stg_notion.p_date_start(a.props, 'Plan Date ')),
         stg_notion.to_date(coalesce(stg_notion.p_date_end(a.props, 'Plan Date '), stg_notion.p_date_start(a.props, 'Plan Date '))),
         stg_notion.to_ts(stg_notion.p_date_start(a.props, 'Blocking Time')),
         stg_notion.to_ts(stg_notion.p_date_end(a.props, 'Blocking Time')),
         1,
         case when stg_notion.p_text(a.props, 'Status') = 'Done' then 1 else 0 end,
         stg_notion.p_multi(a.props, 'Tags'),
         stg_notion.user_personnel(a.created_by),
         coalesce(a.created_time, now())
  from stg_notion.v_assign a
  on conflict (notion_id) do update set
    work_item_id = excluded.work_item_id, parent_id = null, name = excluded.name, status = excluded.status,
    priority = excluded.priority, pic_id = excluded.pic_id, task_start = excluded.task_start,
    task_end = excluded.task_end, time_block_start = excluded.time_block_start,
    time_block_end = excluded.time_block_end, progress = excluded.progress, stages = excluded.stages;
  get diagnostics n = row_count;
  step := 'management task'; affected := n; return next;

  insert into stg_notion.issues (entity, page_id, issue, severity)
  select 'management_task', a.page_id,
         case when cardinality(a.assignees) = 0 then 'Penugasan tanpa Assignee'
              when stg_notion.user_personnel(a.assignees[1]) is null then 'Assignee tidak cocok dengan personel mana pun'
              else 'Assignee lebih dari satu; hanya yang pertama menjadi PIC' end,
         case when cardinality(a.assignees) > 1 and stg_notion.user_personnel(a.assignees[1]) is not null then 'INFO' else 'CEK' end
  from stg_notion.v_assign a
  where cardinality(a.assignees) <> 1 or stg_notion.user_personnel(a.assignees[1]) is null;

  n := 0;
  for r in
    select c.id as child_id, par.id as parent_id, a.page_id
    from stg_notion.v_assign a
    join public.tasks c on c.notion_id = a.page_id
    join public.tasks par on par.notion_id = a.parent_page
    where par.id <> c.id
  loop
    begin
      update public.tasks set parent_id = r.parent_id where id = r.child_id;
      n := n + 1;
    exception when others then
      insert into stg_notion.issues (entity, page_id, issue)
      values ('management_task', r.page_id, 'Parent tidak dipasang: ' || sqlerrm);
    end;
  end loop;
  step := 'hierarki management task'; affected := n; return next;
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
  perform set_config('app.migration', 'off', true);
end $$;

-- ---------------------------------------------------------------------
-- Laporan validasi
-- ---------------------------------------------------------------------

-- Laporan personel (isi sama dengan validation_report sebelumnya)
create or replace function stg_notion.validation_report_personnel()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language plpgsql stable set search_path = '' as $$
declare
  a integer; b integer; d text;
begin
  select count(*) into a from stg_notion.pages p
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id);
  select count(*) into b from public.personnel per
  where exists (select 1 from stg_notion.pages p where p.source = 'person' and p.page_id = per.notion_id);
  pemeriksaan := 'Personel'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(distinct upper(c)) into a
  from stg_notion.pages p,
       lateral unnest(array[stg_notion.p_text(p.properties, 'Division'), stg_notion.p_text(p.properties, 'Department')]) c
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id) and c is not null;
  select count(*), string_agg(u.code || ' (' || u.level || coalesce(', induk ' || par.code, '') || ')', '; ' order by u.code)
    into b, d
  from public.org_units u left join public.org_units par on par.id = u.parent_id;
  pemeriksaan := 'Unit organisasi'; notion := a; aplikasi := b;
  status := case when a <= b then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*) into a from stg_notion.pages p
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id) and stg_notion.person_unit_code(p.properties) is not null;
  select count(distinct ua.personnel_id) into b
  from public.unit_assignments ua join public.personnel per on per.id = ua.personnel_id
  where per.notion_id is not null;
  pemeriksaan := 'Personel dengan unit'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(stg_notion.p_text(p.properties, 'Full Name'), ', ' order by 1)
    into a, d
  from stg_notion.pages p
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id) and stg_notion.person_unit_code(p.properties) is null;
  pemeriksaan := 'Personel tanpa unit (mungkin bukan orang)'; notion := a; aplikasi := null;
  status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*), string_agg(nm || ' x' || c, ', ') into a, d
  from (select lower(stg_notion.p_text(p.properties, 'Full Name')) nm, count(*) c
        from stg_notion.pages p
        where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id)
        group by 1 having count(*) > 1) x;
  pemeriksaan := 'Nama personel ganda'; notion := a; aplikasi := null;
  status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(distinct acc) into a
  from stg_notion.pages p, lateral unnest(stg_notion.p_people(p.properties, 'Account')) acc
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id);
  select count(*) into b from public.notion_person_map;
  pemeriksaan := 'Akun Notion terpetakan'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(per.full_name, ', ' order by per.full_name) into a, d
  from public.personnel per where per.office_email is null and per.is_active;
  pemeriksaan := 'Personel tanpa email kantor'; notion := null; aplikasi := a;
  status := case when a = 0 then 'OK' else 'INFO' end; rincian := d; return next;

  select count(*), string_agg(coalesce(stg_notion.p_text(p.properties, 'Full Name'), p.page_id) || coalesce(' (' || s.note || ')', ''), ', ')
    into a, d
  from stg_notion.page_skip s join stg_notion.pages p on p.page_id = s.page_id and p.source = s.source
  where s.source = 'person';
  pemeriksaan := 'Personel dilewati (keputusan)'; notion := a; aplikasi := null;
  status := 'INFO'; rincian := d; return next;

  select count(*), string_agg(coalesce(stg_notion.p_text(f.properties, 'Full Name'), m.from_notion_id) || ' -> ' || coalesce(stg_notion.p_text(t.properties, 'Full Name'), m.into_notion_id), ', ')
    into a, d
  from stg_notion.person_merge m
  left join stg_notion.pages f on f.page_id = m.from_notion_id and f.source = 'person'
  left join stg_notion.pages t on t.page_id = m.into_notion_id and t.source = 'person';
  pemeriksaan := 'Personel digabung (keputusan)'; notion := a; aplikasi := null;
  status := 'INFO'; rincian := d; return next;
end $$;



create or replace function stg_notion.validation_report_work()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language plpgsql stable set search_path = '' as $$
declare
  a integer; b integer; d text;
begin
  select count(*) into a from stg_notion.pages p where p.source = 'customer' and not p.archived and not stg_notion.skipped(p.source, p.page_id);
  select count(*) into b from public.customers c where c.notion_id is not null;
  pemeriksaan := 'Customer'; notion := a; aplikasi := b; status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*) into a from stg_notion.pages p where p.source = 'category' and not p.archived and not stg_notion.skipped(p.source, p.page_id);
  select count(*) into b from public.categories c where c.notion_id is not null;
  pemeriksaan := 'Kategori'; notion := a; aplikasi := b; status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(code, ', ' order by code) into b, d from public.assets;
  pemeriksaan := 'Aset (dari REG/MSN/ESN)'; notion := null; aplikasi := b; status := 'INFO'; rincian := d; return next;

  select count(*) into a from stg_notion.pages p where p.source = 'project' and not p.archived and not stg_notion.skipped(p.source, p.page_id);
  select count(*) into b from public.work_items w where w.notion_id is not null and w.notion_id not like 'management-task:%';
  pemeriksaan := 'Project'; notion := a; aplikasi := b; status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(w.name, ', ' order by w.name) into b, d
  from public.work_items w where w.notion_id is not null and w.type = 'project' and w.pm_id is null;
  pemeriksaan := 'Project tanpa PM'; notion := null; aplikasi := b; status := case when b = 0 then 'OK' else 'INFO' end; rincian := d; return next;

  select count(*), string_agg(u.code || ': ' || cnt, ', ' order by u.code) into b, d
  from (select w.org_unit_id, count(*) cnt from public.work_items w where w.notion_id is not null group by 1) x
  join public.org_units u on u.id = x.org_unit_id;
  pemeriksaan := 'Sebaran project per unit'; notion := null; aplikasi := null; status := 'INFO'; rincian := d; return next;

  select count(*) into a
  from stg_notion.pages p
  join public.work_items w on w.notion_id = p.page_id,
  lateral unnest(stg_notion.p_rel(p.properties, 'Members - Project')) r
  where p.source = 'project' and not p.archived
    and stg_notion.personnel_id(r) is not null and stg_notion.personnel_id(r) is distinct from w.pm_id;
  select count(*) into b from public.work_item_members m join public.work_items w on w.id = m.work_item_id where w.notion_id is not null;
  pemeriksaan := 'Anggota project'; notion := a; aplikasi := b; status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*) into a from stg_notion.pages p where p.source = 'task' and not p.archived and not stg_notion.skipped(p.source, p.page_id);
  select count(*) into b from public.tasks t
  where exists (select 1 from stg_notion.pages p where p.source = 'task' and p.page_id = t.notion_id);
  pemeriksaan := 'Task'; notion := a; aplikasi := b; status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*) into b from public.tasks t
  where t.work_item_id is null and exists (select 1 from stg_notion.pages p where p.source = 'task' and p.page_id = t.notion_id);
  pemeriksaan := 'Task tanpa project'; notion := null; aplikasi := b; status := case when b = 0 then 'OK' else 'INFO' end; rincian := null; return next;

  select count(*), string_agg(nm || ' (Notion ' || nn || ', app ' || na || ')', '; ') into a, d
  from (
    select w.name nm, stg_notion.p_num(p.properties, 'Number of Tasks')::int nn,
           (select count(*) from public.tasks t where t.work_item_id = w.id)::int na
    from stg_notion.pages p join public.work_items w on w.notion_id = p.page_id
    where p.source = 'project' and not p.archived and stg_notion.p_num(p.properties, 'Number of Tasks') is not null
  ) x where nn <> na;
  pemeriksaan := 'Jumlah task per project beda'; notion := a; aplikasi := null; status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*), string_agg(nm || ' (Notion ' || round(np * 100) || '%, app ' || coalesce(round(ap * 100)::text, '-') || '%)', '; ') into a, d
  from (
    select w.name nm, stg_notion.p_num(p.properties, 'Progress') np, v.progress ap
    from stg_notion.pages p
    join public.work_items w on w.notion_id = p.page_id
    join public.v_work_item_progress v on v.work_item_id = w.id
    where p.source = 'project' and not p.archived and stg_notion.p_num(p.properties, 'Progress') is not null
  ) x where ap is null or abs(np - ap) > 0.01;
  pemeriksaan := 'Progress project beda dari Notion'; notion := a; aplikasi := null; status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*) into a from stg_notion.pages p where p.source = 'management_assignment' and not p.archived and not stg_notion.skipped(p.source, p.page_id);
  select count(*) into b from public.tasks t join public.work_items w on w.id = t.work_item_id where w.notion_id like 'management-task:%';
  pemeriksaan := 'Management Task'; notion := a; aplikasi := b; status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  for pemeriksaan, notion, status, rincian in
    select 'Catatan transform: ' || i.entity, count(*)::int, max(i.severity),
           string_agg(coalesce(i.page_id, '-') || ' ' || i.issue, '; ' order by i.id)
    from stg_notion.issues i
    where i.run_id = (select max(r.id) from stg_notion.runs r where r.step = 'transform')
    group by i.entity
  loop
    aplikasi := null; return next;
  end loop;
end $$;

create or replace function stg_notion.validation_report()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language sql stable set search_path = '' as $$
  select * from stg_notion.validation_report_personnel()
  union all
  select * from stg_notion.validation_report_work()
$$;

revoke all on all functions in schema stg_notion from public, anon, authenticated;
revoke all on all tables in schema stg_notion from public, anon, authenticated;
