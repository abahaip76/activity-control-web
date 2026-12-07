-- Activity Control: skema inti
-- Sumber: database Notion Activity Control (16 database) dan rancangan di repo
-- activity-control-powerapps. Semua waktu disimpan dalam UTC (timestamptz),
-- ditampilkan Asia/Jakarta. Setiap tabel yang menerima data Notion punya
-- kolom notion_id untuk melacak asal record.

create extension if not exists pgcrypto;

-- =====================================================================
-- Enum (nilai sama dengan opsi di Notion supaya migrasi satu banding satu)
-- =====================================================================

create type work_item_type as enum ('project', 'ad_hoc', 'routine');

create type work_item_status as enum (
  'Dummy', 'Not started', 'Re-Open', 'Waiting Customer Feedback',
  'Billing In Progress', 'Idle', 'In progress', 'Canceled', 'Closed'
);

create type billing_status as enum (
  'N/A', 'Not started', 'Non Revenue Project', 'Project Inprogress',
  'Prepare COGS', 'CSSM Informed', 'COGS Submitted to CSSM',
  'Collecting Billing Documents', 'Submitted to Customer', 'Partially Billed',
  'Under Negotiation', 'Approved by Customer', 'IBT Submitted',
  'Rejected by Customer', 'PBTH', 'Billed'
);

create type priority_level as enum ('Low', 'Medium', 'High', 'Urgent');

create type task_status as enum ('Not started', 'Waiting', 'In Progress', 'Doing', 'Done');

create type task_request_status as enum ('draft', 'submitted', 'approved', 'returned', 'rejected');

create type milestone_status as enum ('Not started', 'In progress', 'Done');

create type pica_status as enum ('Open', 'In progress', 'Info', 'Cancel', 'Closed');

create type checklist_status as enum (
  'Not Provided', 'Not Requested', 'Not Applicable', 'Operator Responsibility',
  'Requested', 'Submitted', 'Partially Submitted', 'Need Revision',
  'Not Required', 'Closed'
);

create type finding_status as enum ('Recorded', 'Followed Up', 'Closed');

create type note_category as enum ('Meeting Note', 'Lesson Learn', 'Document', 'Progress Activity');

create type org_level as enum ('group', 'division', 'department');

create type app_role as enum (
  'master_admin', 'group_head', 'division_head', 'department_head', 'viewer'
);

create type member_role as enum ('pm', 'member');

create type asset_type as enum ('aircraft', 'engine', 'apu', 'propeller', 'other');

create type notification_state as enum ('pending', 'sent', 'failed');

-- =====================================================================
-- Fungsi umum
-- =====================================================================

create or replace function set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- =====================================================================
-- Organisasi dan personel
-- =====================================================================

create table org_units (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,            -- contoh: TEL, TEL-1, TEL-2
  name        text not null,
  level       org_level not null,
  parent_id   uuid references org_units(id),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint org_units_not_own_parent check (parent_id is null or parent_id <> id)
);

create table personnel (
  id            uuid primary key default gen_random_uuid(),
  notion_id     text unique,
  full_name     text not null,
  nick_name     text,
  nopeg         text unique,
  office_email  text,                           -- tujuan notifikasi, terpisah dari email login
  user_id       uuid unique references auth.users(id) on delete set null,
  legacy_department text,                       -- teks bebas dari Notion, dipetakan ke org_units saat migrasi
  legacy_division   text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index personnel_office_email_key on personnel (lower(office_email)) where office_email is not null;
create trigger personnel_updated_at before update on personnel for each row execute function set_updated_at();

create table unit_assignments (
  id            uuid primary key default gen_random_uuid(),
  personnel_id  uuid not null references personnel(id) on delete cascade,
  org_unit_id   uuid not null references org_units(id),
  position      text,
  valid_from    date not null default current_date,
  valid_to      date,
  constraint unit_assignments_valid_range check (valid_to is null or valid_to >= valid_from)
);

-- Role tingkat unit dan aplikasi. Peran PM dan Member per work item ada di work_item_members.
create table access_assignments (
  id            uuid primary key default gen_random_uuid(),
  personnel_id  uuid not null references personnel(id) on delete cascade,
  role          app_role not null,
  org_unit_id   uuid references org_units(id),
  valid_from    date not null default current_date,
  valid_to      date,
  granted_by    uuid references personnel(id),
  created_at    timestamptz not null default now(),
  constraint access_scope_matches_role check (
    (role in ('group_head', 'division_head', 'department_head') and org_unit_id is not null)
    or (role in ('master_admin', 'viewer'))
  ),
  constraint access_valid_range check (valid_to is null or valid_to >= valid_from)
);

-- Pemetaan akun Notion (kolom person) ke personel, dipakai saat migrasi
create table notion_person_map (
  notion_user_id  text primary key,
  personnel_id    uuid not null references personnel(id)
);

-- =====================================================================
-- Master data
-- =====================================================================

create table customers (
  id          uuid primary key default gen_random_uuid(),
  notion_id   text unique,
  code        text,
  name        text not null,
  created_at  timestamptz not null default now()
);

create table categories (
  id                 uuid primary key default gen_random_uuid(),
  notion_id          text unique,
  name               text not null,
  weight             numeric,                  -- Weight di Notion (persen dalam bentuk 0..1)
  standard_mh        numeric,
  standard_tat_days  numeric,
  created_at         timestamptz not null default now()
);

-- Registrasi pesawat, ESN, APU dan propeller. Sebelumnya berupa select di Notion.
create table assets (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,            -- contoh: PK-GJP, ESN 858671, APU P-10227
  type        asset_type not null default 'other',
  msn         text,
  notes       text,
  created_at  timestamptz not null default now()
);

-- Standard MH berversi per unit (dipakai penuh setelah go-live)
create table work_standards (
  id           uuid primary key default gen_random_uuid(),
  org_unit_id  uuid references org_units(id),
  category_id  uuid references categories(id),
  name         text not null,
  created_at   timestamptz not null default now()
);

create table standard_versions (
  id                uuid primary key default gen_random_uuid(),
  work_standard_id  uuid not null references work_standards(id) on delete cascade,
  version           integer not null,
  standard_mh       numeric not null,
  standard_tat_days numeric,
  valid_from        date not null default current_date,
  created_at        timestamptz not null default now(),
  unique (work_standard_id, version)
);

-- =====================================================================
-- Pekerjaan
-- =====================================================================

create table work_items (
  id                 uuid primary key default gen_random_uuid(),
  notion_id          text unique,
  type               work_item_type not null default 'project',
  name               text not null,
  description        text,
  customer_id        uuid references customers(id),
  category_id        uuid references categories(id),
  org_unit_id        uuid references org_units(id),
  pm_id              uuid references personnel(id),
  status             work_item_status not null default 'Not started',
  priority           priority_level,
  plan_start         date,
  plan_end           date,
  actual_start       date,
  actual_end         date,
  progress_type      text not null default 'weighted' check (progress_type in ('weighted', 'manual')),
  manual_progress    numeric check (manual_progress between 0 and 1),
  effort             numeric,                  -- Effort, hanya Department Head yang boleh ubah (diatur di RLS)
  mh_rate            numeric,
  estimated_revenue  numeric,
  proposed_cogs      numeric,
  budget             numeric,
  standard_mh        numeric,
  standard_tat_days  numeric,
  tat_compliance     text check (tat_compliance in ('Comply', 'Not Comply')),
  prerequisite       text check (prerequisite in ('No Need', 'Not Complete', 'Completed')),
  archived           boolean not null default false,
  created_by         uuid references personnel(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint work_items_plan_range check (plan_end is null or plan_start is null or plan_end >= plan_start),
  constraint work_items_actual_range check (actual_end is null or actual_start is null or actual_end >= actual_start)
);
create index work_items_pm_idx on work_items (pm_id);
create index work_items_status_idx on work_items (status);
create trigger work_items_updated_at before update on work_items for each row execute function set_updated_at();

create table work_item_members (
  work_item_id  uuid not null references work_items(id) on delete cascade,
  personnel_id  uuid not null references personnel(id) on delete cascade,
  role          member_role not null default 'member',
  added_at      timestamptz not null default now(),
  primary key (work_item_id, personnel_id)
);

create table tasks (
  id               uuid primary key default gen_random_uuid(),
  notion_id        text unique,
  work_item_id     uuid references work_items(id) on delete cascade,
  parent_id        uuid references tasks(id) on delete set null,
  name             text not null,
  status           task_status not null default 'Not started',
  priority         priority_level,
  pic_id           uuid references personnel(id),
  task_start       date,
  task_end         date,
  actual_end       date,
  time_block_start timestamptz,
  time_block_end   timestamptz,
  weight           numeric check (weight >= 0),  -- kosong = belum ditinjau, tidak dianggap nol
  progress         numeric not null default 0 check (progress between 0 and 1),
  task_category    text,
  stages           text[] not null default '{}',
  uic              text[] not null default '{}',
  asset_id         uuid references assets(id),
  remarks          text,
  scheduled        boolean not null default false,
  created_by       uuid references personnel(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint tasks_not_own_parent check (parent_id is null or parent_id <> id),
  constraint tasks_date_range check (task_end is null or task_start is null or task_end >= task_start)
);
create index tasks_work_item_idx on tasks (work_item_id);
create index tasks_parent_idx on tasks (parent_id);
create index tasks_pic_idx on tasks (pic_id);
create trigger tasks_updated_at before update on tasks for each row execute function set_updated_at();

-- Validasi hierarki: parent harus di work item yang sama dan tidak boleh membentuk siklus.
-- Menggantikan plugin C# di rancangan Power Apps.
create or replace function check_task_hierarchy() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  parent_work_item uuid;
  cursor_id uuid;
  depth integer := 0;
begin
  if new.parent_id is null then
    return new;
  end if;

  select work_item_id into parent_work_item from tasks where id = new.parent_id;
  if parent_work_item is distinct from new.work_item_id then
    raise exception 'Parent task harus berada di work item yang sama'
      using errcode = 'check_violation';
  end if;

  cursor_id := new.parent_id;
  while cursor_id is not null loop
    if cursor_id = new.id then
      raise exception 'Hierarki task membentuk siklus'
        using errcode = 'check_violation';
    end if;
    depth := depth + 1;
    if depth > 50 then
      raise exception 'Hierarki task terlalu dalam' using errcode = 'check_violation';
    end if;
    select parent_id into cursor_id from tasks where id = cursor_id;
  end loop;

  return new;
end $$;

create trigger tasks_hierarchy_check
  before insert or update of parent_id, work_item_id on tasks
  for each row execute function check_task_hierarchy();

create table task_dependencies (
  blocking_task_id  uuid not null references tasks(id) on delete cascade,
  blocked_task_id   uuid not null references tasks(id) on delete cascade,
  primary key (blocking_task_id, blocked_task_id),
  constraint task_dependencies_distinct check (blocking_task_id <> blocked_task_id)
);

-- Usulan task dari Member (alur approval, dipakai setelah go-live)
create table task_requests (
  id                  uuid primary key default gen_random_uuid(),
  work_item_id        uuid not null references work_items(id) on delete cascade,
  requested_by        uuid not null references personnel(id),
  proposed_name       text not null,
  proposed_parent_id  uuid references tasks(id),
  note                text,
  status              task_request_status not null default 'draft',
  reviewer_id         uuid references personnel(id),
  reviewed_at         timestamptz,
  review_note         text,
  created_task_id     uuid references tasks(id),
  created_at          timestamptz not null default now()
);

create table milestones (
  id            uuid primary key default gen_random_uuid(),
  notion_id     text unique,
  work_item_id  uuid references work_items(id) on delete cascade,
  parent_id     uuid references milestones(id) on delete set null,
  name          text not null,
  seq_no        integer,
  status        milestone_status not null default 'Not started',
  plan_start    timestamptz,
  plan_end      timestamptz,
  actual_date   date,
  uic           text[] not null default '{}',
  created_at    timestamptz not null default now(),
  constraint milestones_not_own_parent check (parent_id is null or parent_id <> id)
);

create table milestone_tasks (
  milestone_id  uuid not null references milestones(id) on delete cascade,
  task_id       uuid not null references tasks(id) on delete cascade,
  primary key (milestone_id, task_id)
);

create table milestone_dependencies (
  blocking_id  uuid not null references milestones(id) on delete cascade,
  blocked_id   uuid not null references milestones(id) on delete cascade,
  primary key (blocking_id, blocked_id),
  constraint milestone_dependencies_distinct check (blocking_id <> blocked_id)
);

-- =====================================================================
-- Waktu kerja
-- =====================================================================

create table pomodoro_settings (
  personnel_id   uuid primary key references personnel(id) on delete cascade,
  focus_minutes  integer not null default 25 check (focus_minutes between 5 and 120),
  break_minutes  integer not null default 5 check (break_minutes between 1 and 60),
  enabled        boolean not null default false
);

-- Satu baris = satu interval kerja. ended_at kosong = timer sedang berjalan.
create table time_logs (
  id             uuid primary key default gen_random_uuid(),
  notion_id      text unique,
  task_id        uuid references tasks(id) on delete cascade,
  work_item_id   uuid references work_items(id) on delete cascade, -- hanya untuk log tanpa task
  personnel_id   uuid not null references personnel(id),
  started_at     timestamptz not null,
  ended_at       timestamptz,
  focus_until    timestamptz,                 -- batas fokus Pomodoro; timer berhenti di titik ini
  activity       text,
  source         text not null default 'timer' check (source in ('timer', 'manual', 'migration')),
  created_at     timestamptz not null default now(),
  constraint time_logs_target check (task_id is not null or work_item_id is not null),
  constraint time_logs_range check (ended_at is null or ended_at > started_at)
);
create unique index time_logs_one_running_per_person on time_logs (personnel_id) where ended_at is null;
create index time_logs_task_idx on time_logs (task_id);
create index time_logs_person_started_idx on time_logs (personnel_id, started_at);

create table time_log_corrections (
  id               uuid primary key default gen_random_uuid(),
  time_log_id      uuid not null references time_logs(id) on delete cascade,
  corrected_by     uuid not null references personnel(id),
  old_started_at   timestamptz not null,
  old_ended_at     timestamptz,
  new_started_at   timestamptz not null,
  new_ended_at     timestamptz,
  reason           text not null check (length(trim(reason)) > 0),
  created_at       timestamptz not null default now()
);

-- =====================================================================
-- Progress, billing
-- =====================================================================

-- Snapshot Activity Progress (satu baris per laporan)
create table progress_reports (
  id            uuid primary key default gen_random_uuid(),
  notion_id     text unique,
  work_item_id  uuid not null references work_items(id) on delete cascade,
  report_date   date not null,
  progress      numeric check (progress between 0 and 1),
  effort        numeric,
  load_index    numeric,
  mh_last_7d    numeric,
  total_mh      numeric,
  note          text,
  created_by    uuid references personnel(id),
  created_at    timestamptz not null default now()
);
create index progress_reports_item_date_idx on progress_reports (work_item_id, report_date);

create table billings (
  id                    uuid primary key default gen_random_uuid(),
  notion_id             text unique,
  work_item_id          uuid references work_items(id) on delete set null,
  description           text not null,
  status                billing_status not null default 'Not started',
  billing_period_start  date,
  billing_period_end    date,
  estimated_revenue     numeric,
  billed_revenue        numeric,
  proposed_cogs         numeric,
  mh_rate_cogs          numeric,
  so_number             text,
  cssm                  text,
  remarks               text,
  created_at            timestamptz not null default now()
);

-- =====================================================================
-- Kualitas: checklist, temuan internal, PICA
-- =====================================================================

create table checklist_templates (
  id                  uuid primary key default gen_random_uuid(),
  notion_id           text unique,
  category_id         uuid references categories(id) on delete cascade,
  code                text,
  title               text not null,
  checklist_category  text check (checklist_category in ('Documents', 'Post Project', 'Prerequisite', 'Reminder')),
  checklist_group     text,
  priority            text check (priority in ('Mandatory', 'Optional')),
  instructions        text
);

create table checklist_items (
  id                  uuid primary key default gen_random_uuid(),
  notion_id           text unique,
  work_item_id        uuid references work_items(id) on delete cascade,
  task_id             uuid references tasks(id) on delete set null,
  template_id         uuid references checklist_templates(id),
  code                text,
  title               text not null,
  checklist_category  text check (checklist_category in ('Documents', 'Post Project', 'Prerequisite', 'Reminder')),
  checklist_group     text,
  status              checklist_status not null default 'Not Provided',
  required            boolean not null default false,
  provided            boolean not null default false,
  date_provided       date,
  asset_id            uuid references assets(id),
  uic                 text,
  instructions        text,
  remarks             text,
  created_at          timestamptz not null default now()
);
create index checklist_items_work_item_idx on checklist_items (work_item_id);

create table internal_findings (
  id            uuid primary key default gen_random_uuid(),
  notion_id     text unique,
  work_item_id  uuid references work_items(id) on delete cascade,
  finding       text not null,
  follow_up     text,
  status        finding_status not null default 'Recorded',
  found_by      uuid references personnel(id),
  uic           text,
  created_at    timestamptz not null default now()
);

create table finding_checklist_items (
  finding_id         uuid not null references internal_findings(id) on delete cascade,
  checklist_item_id  uuid not null references checklist_items(id) on delete cascade,
  primary key (finding_id, checklist_item_id)
);

create table pica (
  id                   uuid primary key default gen_random_uuid(),
  notion_id            text unique,
  seq_no               integer,
  problem_description  text not null,
  issue_agenda         text,
  category             text check (category in ('Hard Time Component', 'General')),
  tags                 text[] not null default '{}',
  status               pica_status not null default 'Open',
  raised_date          date,
  due_date             date,
  closed_date          date,
  follow_up_action     text,
  lessor_comments      text,
  operator_comments    text,                   -- "Comments by Garuda" di Notion
  pic_uic              text,
  asset_text           text,                   -- teks bebas AC REG/MSN/ESN dari Notion
  ata                  text,
  component            text,
  part_number          text,
  serial_number        text,
  document_number      text,
  link                 text,
  notes                text,
  highlight            boolean not null default false,
  created_at           timestamptz not null default now()
);

create table pica_work_items (
  pica_id       uuid not null references pica(id) on delete cascade,
  work_item_id  uuid not null references work_items(id) on delete cascade,
  primary key (pica_id, work_item_id)
);

-- =====================================================================
-- Dokumen: notes (gabungan dua database Notes), library, ideas, lampiran
-- =====================================================================

create table notes (
  id             uuid primary key default gen_random_uuid(),
  notion_id      text unique,
  source         text not null default 'app' check (source in ('app', 'notion_notes', 'notion_mantel')),
  subject        text not null,
  category       note_category,
  note_date      timestamptz,
  body_md        text,                         -- isi halaman Notion, diubah ke markdown
  tags           text[] not null default '{}',
  uic            text[] not null default '{}',
  meeting_place  text,
  follow_up      text,
  remarks        text,
  created_by     uuid references personnel(id),
  created_at     timestamptz not null default now()
);

create table note_links (
  id             uuid primary key default gen_random_uuid(),
  note_id        uuid not null references notes(id) on delete cascade,
  work_item_id   uuid references work_items(id) on delete cascade,
  task_id        uuid references tasks(id) on delete cascade,
  pica_id        uuid references pica(id) on delete cascade,
  constraint note_links_exactly_one check (num_nonnulls(work_item_id, task_id, pica_id) = 1)
);
create unique index note_links_unique on note_links (note_id, coalesce(work_item_id, task_id, pica_id));

create table library_items (
  id            uuid primary key default gen_random_uuid(),
  notion_id     text unique,
  name          text not null,
  description   text,
  categories    text[] not null default '{}',
  tags          text[] not null default '{}',
  submitted_by  uuid references personnel(id),
  created_at    timestamptz not null default now()
);

create table library_work_items (
  library_item_id  uuid not null references library_items(id) on delete cascade,
  work_item_id     uuid not null references work_items(id) on delete cascade,
  primary key (library_item_id, work_item_id)
);

create table ideas (
  id            uuid primary key default gen_random_uuid(),
  notion_id     text unique,
  idea          text not null,
  status        text not null default 'Brain Dump',
  topics        text[] not null default '{}',
  tags          text[] not null default '{}',
  submitted_by  uuid references personnel(id),
  created_on    date,
  task_id       uuid references tasks(id) on delete set null,
  archived      boolean not null default false,
  created_at    timestamptz not null default now()
);

-- Lampiran di Supabase Storage, ditautkan ke record mana pun
create table attachments (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text not null unique,
  file_name     text not null,
  mime_type     text,
  size_bytes    bigint,
  entity_table  text not null,
  entity_id     uuid not null,
  uploaded_by   uuid references personnel(id),
  created_at    timestamptz not null default now()
);
create index attachments_entity_idx on attachments (entity_table, entity_id);

-- =====================================================================
-- Sistem: antrean notifikasi dan audit
-- =====================================================================

create table notification_outbox (
  id                      uuid primary key default gen_random_uuid(),
  event                   text not null,          -- 'work_item_pm_assigned', 'task_pic_assigned'
  entity_table            text not null,
  entity_id               uuid not null,
  recipient_personnel_id  uuid not null references personnel(id),
  recipient_email         text,
  assigned_by             uuid references personnel(id),
  dedupe_key              text not null unique,
  payload                 jsonb not null default '{}',
  status                  notification_state not null default 'pending',
  attempts                integer not null default 0,
  last_error              text,
  created_at              timestamptz not null default now(),
  sent_at                 timestamptz
);
create index notification_outbox_pending_idx on notification_outbox (created_at) where status = 'pending';

-- Personel yang sedang login (null untuk proses sistem dan migrasi)
create or replace function current_personnel_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from personnel where user_id = auth.uid()
$$;

create or replace function enqueue_assignment_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  recipient uuid;
  evt text;
  label text;
  due date;
begin
  if tg_table_name = 'tasks' then
    recipient := new.pic_id;
    evt := 'task_pic_assigned';
    label := new.name;
    due := new.task_end;
    if tg_op = 'UPDATE' and new.pic_id is not distinct from old.pic_id then
      return new;
    end if;
  else
    recipient := new.pm_id;
    evt := 'work_item_pm_assigned';
    label := new.name;
    due := new.plan_end;
    if tg_op = 'UPDATE' and new.pm_id is not distinct from old.pm_id then
      return new;
    end if;
  end if;

  if recipient is null then
    return new;
  end if;

  -- Data hasil migrasi tidak memicu email
  if current_setting('app.migration', true) = 'on' then
    return new;
  end if;

  insert into notification_outbox
    (event, entity_table, entity_id, recipient_personnel_id, recipient_email,
     assigned_by, dedupe_key, payload)
  select evt, tg_table_name, new.id, p.id, p.office_email,
         current_personnel_id(),
         evt || ':' || new.id || ':' || p.id || ':' || extract(epoch from clock_timestamp())::text,
         jsonb_build_object('title', label, 'due', due)
  from personnel p
  where p.id = recipient
  on conflict (dedupe_key) do nothing;

  return new;
end $$;

create trigger tasks_pic_notification
  after insert or update of pic_id on tasks
  for each row execute function enqueue_assignment_notification();

create trigger work_items_pm_notification
  after insert or update of pm_id on work_items
  for each row execute function enqueue_assignment_notification();

create table audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   uuid not null,
  action      text not null,
  changed     jsonb not null,                  -- {"kolom": {"old": ..., "new": ...}}
  actor_id    uuid,
  at          timestamptz not null default now()
);
create index audit_log_record_idx on audit_log (table_name, record_id);

-- Catat perubahan kolom penting: Effort, PIC/PM, status, progress
create or replace function audit_key_fields() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  diff jsonb := '{}';
  col text;
  watched text[];
begin
  if current_setting('app.migration', true) = 'on' then
    return new;
  end if;

  if tg_table_name = 'tasks' then
    watched := array['pic_id', 'status', 'progress', 'weight', 'parent_id'];
  else
    watched := array['pm_id', 'status', 'effort', 'manual_progress'];
  end if;

  foreach col in array watched loop
    if (to_jsonb(old) -> col) is distinct from (to_jsonb(new) -> col) then
      diff := diff || jsonb_build_object(col, jsonb_build_object('old', to_jsonb(old) -> col, 'new', to_jsonb(new) -> col));
    end if;
  end loop;

  if diff <> '{}' then
    insert into audit_log (table_name, record_id, action, changed, actor_id)
    values (tg_table_name, new.id, 'update', diff, current_personnel_id());
  end if;
  return new;
end $$;

create trigger tasks_audit after update on tasks
  for each row execute function audit_key_fields();
create trigger work_items_audit after update on work_items
  for each row execute function audit_key_fields();

-- =====================================================================
-- View pengganti formula dan rollup Notion
-- =====================================================================

-- Menit kerja per interval; timer yang berjalan dihitung sampai sekarang
-- atau sampai batas fokus Pomodoro, mana yang lebih dulu
create view v_time_log_minutes with (security_invoker = true) as
select
  tl.id,
  tl.task_id,
  coalesce(tl.work_item_id, t.work_item_id) as work_item_id,
  tl.personnel_id,
  tl.started_at,
  coalesce(tl.ended_at, least(now(), coalesce(tl.focus_until, now()))) as effective_end,
  extract(epoch from (coalesce(tl.ended_at, least(now(), coalesce(tl.focus_until, now()))) - tl.started_at)) / 60.0 as minutes,
  tl.ended_at is null as running
from time_logs tl
left join tasks t on t.id = tl.task_id;

create view v_task_time with (security_invoker = true) as
select
  t.id as task_id,
  t.work_item_id,
  coalesce(sum(m.minutes), 0) as total_minutes,
  coalesce(sum(m.minutes) filter (where m.started_at >= now() - interval '7 days'), 0) as minutes_last_7d
from tasks t
left join v_time_log_minutes m on m.task_id = t.id
group by t.id, t.work_item_id;

create view v_work_item_mh with (security_invoker = true) as
select
  w.id as work_item_id,
  coalesce(sum(m.minutes), 0) / 60.0 as total_mh,
  coalesce(sum(m.minutes) filter (where m.started_at >= now() - interval '7 days'), 0) / 60.0 as mh_last_7d
from work_items w
left join v_time_log_minutes m on m.work_item_id = w.id
group by w.id;

-- Progress berbobot: semua task terkait ikut dihitung, termasuk parent dan child.
-- Task tanpa bobot tidak ikut pembagi. Progress manual dipakai bila progress_type = 'manual'.
create view v_work_item_progress with (security_invoker = true) as
select
  w.id as work_item_id,
  w.progress_type,
  case
    when w.progress_type = 'manual' then w.manual_progress
    else sum(t.weight * t.progress) / nullif(sum(t.weight), 0)
  end as progress,
  count(t.id) as task_count,
  count(t.id) filter (where t.weight is null) as tasks_without_weight
from work_items w
left join tasks t on t.work_item_id = w.id
group by w.id, w.progress_type, w.manual_progress;

-- Jam kerja per personel per minggu (minggu dimulai Senin, waktu Jakarta)
create view v_weekly_mh with (security_invoker = true) as
select
  m.personnel_id,
  date_trunc('week', m.started_at at time zone 'Asia/Jakarta')::date as week_start,
  sum(m.minutes) / 60.0 as hours
from v_time_log_minutes m
group by m.personnel_id, date_trunc('week', m.started_at at time zone 'Asia/Jakarta')::date;

-- =====================================================================
-- RLS: aktif di semua tabel (tolak semua). Policy per peran ditulis di
-- migrasi Fase 2.
-- =====================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'org_units', 'personnel', 'unit_assignments', 'access_assignments', 'notion_person_map',
    'customers', 'categories', 'assets', 'work_standards', 'standard_versions',
    'work_items', 'work_item_members', 'tasks', 'task_dependencies', 'task_requests',
    'milestones', 'milestone_tasks', 'milestone_dependencies',
    'pomodoro_settings', 'time_logs', 'time_log_corrections',
    'progress_reports', 'billings',
    'checklist_templates', 'checklist_items', 'internal_findings', 'finding_checklist_items',
    'pica', 'pica_work_items',
    'notes', 'note_links', 'library_items', 'library_work_items', 'ideas', 'attachments',
    'notification_outbox', 'audit_log'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
