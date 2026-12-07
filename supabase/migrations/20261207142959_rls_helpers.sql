-- Fase 2: kewenangan per peran (RLS)
-- Dasar: Keputusan-Model-Akses, Matriks-Kewenangan, Project-Membership-dan-Akses
-- dan Alur-Approval-Task-dan-Koreksi-Waktu di repo activity-control-powerapps.
--
-- Prinsip:
-- * Akses dihitung dari penugasan aktif (access_assignments) dan hubungan record
--   (PM, keanggotaan). Unit Assignment tidak memberi hak manager.
-- * Head (Group/Division/Department) berlaku untuk unitnya dan semua unit turunan.
-- * Hak baca luas tidak memberi hak edit luas. Viewer hanya membaca.
-- * Master Admin mengelola akses dan struktur. Ia membaca seluruh pekerjaan,
--   tetapi tidak mendapat hak operasional (edit project, koreksi waktu, billing,
--   kategori) tanpa role bisnis tambahan.
-- * Operasi yang belum diputuskan tidak dibuka: hapus permanen, billing, ekspor.
-- * Semua penjaga hanya berlaku untuk panggilan aplikasi (role authenticated).
--   Proses sistem dengan service role, termasuk migrasi data Notion, tidak dibatasi.


-- =====================================================================
-- Kolom tambahan
-- =====================================================================

alter table task_requests
  add column proposed_pic_id     uuid references personnel(id),
  add column proposed_weight     numeric check (proposed_weight >= 0),
  add column proposed_task_start date,
  add column proposed_task_end   date,
  add column version             integer not null default 1,
  add column submitted_at        timestamptz;
create index task_requests_proposed_pic_idx on task_requests (proposed_pic_id);

-- Pembuat PICA, supaya PICA yang belum ditautkan tetap terlihat oleh pembuatnya
alter table pica add column created_by uuid references personnel(id);
create index pica_created_by_idx on pica (created_by);

-- Catatan waktu manual (lupa start) wajib beralasan
alter table time_logs add column manual_reason text;
alter table time_logs add constraint time_logs_manual_reason
  check (source <> 'manual' or length(trim(coalesce(manual_reason, ''))) > 0);

-- =====================================================================
-- Fungsi bantu (schema private, tidak terbuka lewat API)
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create or replace function private.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Jakarta')::date
$$;

-- Personel yang sedang login, hanya bila aktif
create or replace function private.me() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.personnel p
  where p.user_id = auth.uid() and p.is_active
$$;

create or replace function private.active_roles()
returns table (role public.app_role, org_unit_id uuid)
language sql stable security definer set search_path = '' as $$
  select a.role, a.org_unit_id
  from public.access_assignments a
  where a.personnel_id = private.me()
    and a.valid_from <= private.today()
    and (a.valid_to is null or a.valid_to >= private.today())
$$;

create or replace function private.is_master_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.active_roles() r where r.role = 'master_admin')
$$;

-- Unit beserta seluruh turunannya
create or replace function private.unit_subtree(roots uuid[]) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with recursive tree as (
    select u.id from public.org_units u where u.id = any (roots)
    union
    select c.id from public.org_units c join tree t on c.parent_id = t.id
  )
  select coalesce(array_agg(id), '{}') from tree
$$;

-- Unit yang dipegang sebagai Head (Group, Division, Department) beserta turunannya
create or replace function private.head_unit_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select private.unit_subtree(coalesce(array_agg(r.org_unit_id), '{}'))
  from private.active_roles() r
  where r.role in ('group_head', 'division_head', 'department_head')
$$;

create or replace function private.is_head() returns boolean
language sql stable security definer set search_path = '' as $$
  select cardinality(private.head_unit_ids()) > 0
$$;

-- Khusus Department Head: approval task, koreksi waktu, kelola anggota
create or replace function private.dept_head_unit_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select private.unit_subtree(coalesce(array_agg(r.org_unit_id), '{}'))
  from private.active_roles() r
  where r.role = 'department_head'
$$;

-- Viewer tanpa unit = seluruh Activity Control
create or replace function private.viewer_all() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.active_roles() r where r.role = 'viewer' and r.org_unit_id is null)
$$;

create or replace function private.viewer_unit_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select private.unit_subtree(coalesce(array_agg(r.org_unit_id), '{}'))
  from private.active_roles() r
  where r.role = 'viewer' and r.org_unit_id is not null
$$;

-- Work item yang dipimpin sebagai PM
create or replace function private.pm_work_item_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(w.id), '{}')
  from public.work_items w
  where w.pm_id = private.me()
$$;

-- Work item yang diikuti (PM atau anggota): boleh mengajukan task dan mencatat waktu
create or replace function private.participant_work_item_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x.id), '{}') from (
    select w.id from public.work_items w where w.pm_id = private.me()
    union
    select m.work_item_id from public.work_item_members m where m.personnel_id = private.me()
  ) x
$$;

-- Work item yang boleh dibaca
create or replace function private.readable_work_item_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  with me as (select private.me() as id),
  scope as (
    select private.head_unit_ids() || private.viewer_unit_ids() as units,
           private.is_master_admin() or private.viewer_all() as everything
  )
  select coalesce(array_agg(w.id), '{}')
  from public.work_items w, me, scope
  where me.id is not null
    and (
      scope.everything
      or w.pm_id = me.id
      or w.org_unit_id = any (scope.units)
      or exists (select 1 from public.work_item_members m
                 where m.work_item_id = w.id and m.personnel_id = me.id)
      or exists (select 1 from public.tasks t
                 where t.work_item_id = w.id and t.pic_id = me.id)
    )
$$;

-- Work item yang boleh dikelola: PM-nya, atau Head pada unit penanggung jawab
create or replace function private.manageable_work_item_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  with me as (select private.me() as id), heads as (select private.head_unit_ids() as units)
  select coalesce(array_agg(w.id), '{}')
  from public.work_items w, me, heads
  where me.id is not null
    and (w.pm_id = me.id or w.org_unit_id = any (heads.units))
$$;

-- Work item di bawah Department Head
create or replace function private.dept_head_work_item_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(w.id), '{}')
  from public.work_items w
  where w.org_unit_id = any (private.dept_head_unit_ids())
$$;

-- Apakah saya Department Head atas personel ini (lewat penugasan unit aktif)
create or replace function private.is_dept_head_of(p_personnel uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.unit_assignments ua
    where ua.personnel_id = p_personnel
      and ua.valid_from <= private.today()
      and (ua.valid_to is null or ua.valid_to >= private.today())
      and ua.org_unit_id = any (private.dept_head_unit_ids())
  )
$$;

create or replace function private.task_work_item_id(p_task uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.work_item_id from public.tasks t where t.id = p_task
$$;

-- PICA dibaca Head, Master Admin, atau siapa pun yang boleh membaca work item tautannya
create or replace function private.pica_readable(p_pica uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_head() or private.is_master_admin() or exists (
    select 1 from public.pica_work_items pw
    where pw.pica_id = p_pica and pw.work_item_id = any (private.readable_work_item_ids())
  )
$$;

create or replace function private.pica_manageable(p_pica uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_head() or exists (
    select 1 from public.pica_work_items pw
    where pw.pica_id = p_pica and pw.work_item_id = any (private.manageable_work_item_ids())
  )
$$;

-- Target tautan (work item, task, PICA) boleh dibaca / dikelola
create or replace function private.target_readable(p_work_item uuid, p_task uuid, p_pica uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_work_item is not null then p_work_item = any (private.readable_work_item_ids())
    when p_task is not null then private.task_work_item_id(p_task) = any (private.readable_work_item_ids())
    when p_pica is not null then private.pica_readable(p_pica)
    else false
  end
$$;

create or replace function private.target_manageable(p_work_item uuid, p_task uuid, p_pica uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_work_item is not null then p_work_item = any (private.manageable_work_item_ids())
    when p_task is not null then private.task_work_item_id(p_task) = any (private.manageable_work_item_ids())
    when p_pica is not null then private.pica_manageable(p_pica)
    else false
  end
$$;

create or replace function private.note_readable(p_note uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.notes n where n.id = p_note and n.created_by = private.me())
      or exists (select 1 from public.note_links l
                 where l.note_id = p_note and private.target_readable(l.work_item_id, l.task_id, l.pica_id))
$$;

create or replace function private.note_manageable(p_note uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.notes n where n.id = p_note and n.created_by = private.me())
      or exists (select 1 from public.note_links l
                 where l.note_id = p_note and private.target_manageable(l.work_item_id, l.task_id, l.pica_id))
$$;

-- Lampiran ikut hak baca record induknya
create or replace function private.entity_readable(p_table text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_table
    when 'work_items' then p_id = any (private.readable_work_item_ids())
    when 'tasks' then private.task_work_item_id(p_id) = any (private.readable_work_item_ids())
    when 'pica' then private.pica_readable(p_id)
    when 'notes' then private.note_readable(p_id)
    when 'checklist_items' then exists (select 1 from public.checklist_items c
      where c.id = p_id and c.work_item_id = any (private.readable_work_item_ids()))
    when 'internal_findings' then exists (select 1 from public.internal_findings f
      where f.id = p_id and f.work_item_id = any (private.readable_work_item_ids()))
    when 'library_items' then private.me() is not null
    else false
  end
$$;

-- Tumpang tindih interval waktu milik satu personel
create or replace function private.time_overlaps(p_personnel uuid, p_start timestamptz, p_end timestamptz, p_exclude uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.time_logs tl
    where tl.personnel_id = p_personnel
      and (p_exclude is null or tl.id <> p_exclude)
      and tl.started_at < coalesce(p_end, 'infinity'::timestamptz)
      and coalesce(tl.ended_at, 'infinity'::timestamptz) > p_start
  )
$$;

-- Hanya panggilan aplikasi (pengguna login) yang dijaga trigger
create or replace function private.is_app_call() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.role(), '') = 'authenticated'
$$;

-- =====================================================================
-- Default kolom pelaku
-- =====================================================================

alter table work_items          alter column created_by   set default private.me();
alter table tasks               alter column created_by   set default private.me();
alter table task_requests       alter column requested_by set default private.me();
alter table time_logs           alter column personnel_id set default private.me();
alter table notes               alter column created_by   set default private.me();
alter table progress_reports    alter column created_by   set default private.me();
alter table internal_findings   alter column found_by     set default private.me();
alter table library_items       alter column submitted_by set default private.me();
alter table ideas               alter column submitted_by set default private.me();
alter table attachments         alter column uploaded_by  set default private.me();
alter table access_assignments  alter column granted_by   set default private.me();
alter table pica                alter column created_by   set default private.me();

