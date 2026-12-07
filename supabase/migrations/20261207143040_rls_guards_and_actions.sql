-- Fase 2 bagian 2: trigger penjaga dan fungsi aksi (approval task, koreksi waktu)

-- =====================================================================
-- Trigger penjaga
-- =====================================================================

-- Penugasan akses: level unit sesuai role, dan Master Admin terakhir tidak boleh hilang
create or replace function private.guard_access_assignments() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  unit_level public.org_level;
  old_active_admin boolean;
  new_active_admin boolean := false;
  others integer;
begin
  if tg_op in ('INSERT', 'UPDATE') then
    if new.role = 'master_admin' and new.org_unit_id is not null then
      raise exception 'Master Admin tidak memakai cakupan unit' using errcode = 'check_violation';
    end if;
    if new.role in ('group_head', 'division_head', 'department_head') then
      select level into unit_level from public.org_units where id = new.org_unit_id;
      if (new.role = 'group_head' and unit_level <> 'group')
         or (new.role = 'division_head' and unit_level <> 'division')
         or (new.role = 'department_head' and unit_level <> 'department') then
        raise exception 'Level unit tidak sesuai dengan role %', new.role using errcode = 'check_violation';
      end if;
    end if;
    if tg_op = 'INSERT' and private.is_app_call() then
      new.granted_by := private.me();
    end if;
    new_active_admin := new.role = 'master_admin'
      and new.valid_from <= private.today()
      and (new.valid_to is null or new.valid_to >= private.today());
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    old_active_admin := old.role = 'master_admin'
      and old.valid_from <= private.today()
      and (old.valid_to is null or old.valid_to >= private.today());
    if old_active_admin and not new_active_admin then
      select count(*) into others
      from public.access_assignments a
      join public.personnel p on p.id = a.personnel_id and p.is_active
      where a.role = 'master_admin' and a.id <> old.id
        and a.valid_from <= private.today()
        and (a.valid_to is null or a.valid_to >= private.today());
      if others = 0 then
        raise exception 'Master Admin aktif terakhir tidak boleh dicabut' using errcode = 'check_violation';
      end if;
    end if;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger access_assignments_guard
  before insert or update or delete on access_assignments
  for each row execute function private.guard_access_assignments();

-- Work item: Effort, PM dan unit penanggung jawab hanya oleh Head dalam cakupan
create or replace function private.guard_work_items() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  heads uuid[];
begin
  if not private.is_app_call() then
    return new;
  end if;
  heads := private.head_unit_ids();

  if tg_op = 'INSERT' then
    new.created_by := private.me();
    return new;
  end if;

  new.created_by := old.created_by;
  if new.effort is distinct from old.effort and not (old.org_unit_id = any (heads)) then
    raise exception 'Effort hanya boleh diubah Head pada unit penanggung jawab' using errcode = 'insufficient_privilege';
  end if;
  if new.pm_id is distinct from old.pm_id and not (old.org_unit_id = any (heads)) then
    raise exception 'PM hanya boleh diganti Head pada unit penanggung jawab' using errcode = 'insufficient_privilege';
  end if;
  if new.org_unit_id is distinct from old.org_unit_id
     and not (old.org_unit_id = any (heads) and new.org_unit_id = any (heads)) then
    raise exception 'Pemindahan unit hanya oleh Head yang memegang unit asal dan tujuan' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

create trigger work_items_guard
  before insert or update on work_items
  for each row execute function private.guard_work_items();

-- Task: PIC yang bukan pengelola hanya boleh mengubah kolom pengerjaan
create or replace function private.guard_tasks() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  allowed text[] := array['status', 'progress', 'actual_end', 'remarks',
                          'time_block_start', 'time_block_end', 'updated_at'];
  old_rest jsonb;
  new_rest jsonb;
begin
  if not private.is_app_call() or current_setting('app.review', true) = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.created_by := private.me();
    return new;
  end if;

  new.created_by := old.created_by;
  if old.work_item_id = any (private.manageable_work_item_ids()) then
    return new;
  end if;

  old_rest := to_jsonb(old) - allowed;
  new_rest := to_jsonb(new) - allowed;
  if old_rest is distinct from new_rest then
    raise exception 'PIC hanya boleh mengubah status, progress, tanggal selesai, remarks dan time block'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

create trigger tasks_guard
  before insert or update on tasks
  for each row execute function private.guard_tasks();

-- Usulan task: kolom review hanya diisi lewat fungsi review
create or replace function private.guard_task_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_app_call() or current_setting('app.review', true) = 'on' then
    return new;
  end if;

  if new.proposed_parent_id is not null and not exists (
    select 1 from public.tasks t where t.id = new.proposed_parent_id and t.work_item_id = new.work_item_id
  ) then
    raise exception 'Parent usulan harus berada di work item yang sama' using errcode = 'check_violation';
  end if;

  if tg_op = 'INSERT' then
    new.requested_by := private.me();
    new.reviewer_id := null;
    new.reviewed_at := null;
    new.review_note := null;
    new.created_task_id := null;
    new.version := 1;
    new.submitted_at := case when new.status = 'submitted' then now() end;
    return new;
  end if;

  if new.requested_by is distinct from old.requested_by
     or new.work_item_id is distinct from old.work_item_id
     or new.reviewer_id is distinct from old.reviewer_id
     or new.reviewed_at is distinct from old.reviewed_at
     or new.review_note is distinct from old.review_note
     or new.created_task_id is distinct from old.created_task_id
     or new.version is distinct from old.version then
    raise exception 'Kolom ini tidak boleh diubah pemohon' using errcode = 'insufficient_privilege';
  end if;

  if new.status = 'submitted' and old.status <> 'submitted' then
    new.submitted_at := now();
    if old.status = 'returned' then
      new.version := old.version + 1;
    end if;
  end if;
  return new;
end $$;

create trigger task_requests_guard
  before insert or update on task_requests
  for each row execute function private.guard_task_requests();

-- Time log: timer berjalan dan catatan manual milik sendiri; koreksi lewat fungsi
create or replace function private.guard_time_logs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_app_call() or current_setting('app.correction', true) = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.personnel_id := private.me();
    if new.source = 'timer' then
      if new.ended_at is not null or abs(extract(epoch from (new.started_at - now()))) > 120 then
        raise exception 'Timer harus dimulai dari waktu sekarang; pakai catatan manual untuk waktu lampau'
          using errcode = 'check_violation';
      end if;
    elsif new.source = 'manual' then
      if new.ended_at is null or new.ended_at > now() then
        raise exception 'Catatan manual harus punya waktu selesai yang sudah lewat' using errcode = 'check_violation';
      end if;
    else
      raise exception 'Sumber time log tidak diizinkan dari aplikasi' using errcode = 'insufficient_privilege';
    end if;
    if private.time_overlaps(new.personnel_id, new.started_at, new.ended_at, null) then
      raise exception 'Waktu bertumpang tindih dengan catatan lain' using errcode = 'check_violation';
    end if;
    return new;
  end if;

  -- UPDATE langsung hanya untuk timer yang sedang berjalan: stop, batas fokus, aktivitas
  if old.ended_at is not null then
    raise exception 'Catatan yang sudah selesai dikoreksi lewat Koreksi waktu' using errcode = 'insufficient_privilege';
  end if;
  if (to_jsonb(new) - array['ended_at', 'focus_until', 'activity'])
     is distinct from (to_jsonb(old) - array['ended_at', 'focus_until', 'activity']) then
    raise exception 'Hanya waktu berhenti, batas fokus dan aktivitas yang boleh diubah' using errcode = 'insufficient_privilege';
  end if;
  if new.ended_at is not null and new.ended_at > now() + interval '1 minute' then
    raise exception 'Waktu berhenti tidak boleh di masa depan' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger time_logs_guard
  before insert or update on time_logs
  for each row execute function private.guard_time_logs();

-- =====================================================================
-- Fungsi aksi (dipanggil aplikasi lewat RPC)
-- =====================================================================

-- Setujui / kembalikan / tolak usulan task. Persetujuan membuat tepat satu task.
create or replace function public.review_task_request(p_request uuid, p_decision text, p_note text default null)
returns public.task_requests
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  req public.task_requests;
  new_task uuid;
begin
  if me is null then
    raise exception 'Akun tidak aktif' using errcode = 'insufficient_privilege';
  end if;

  select * into req from public.task_requests where id = p_request for update;
  if not found then
    raise exception 'Usulan tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if not (req.work_item_id = any (private.pm_work_item_ids() || private.dept_head_work_item_ids())) then
    raise exception 'Hanya PM atau Department Head pengelola yang boleh mereview' using errcode = 'insufficient_privilege';
  end if;
  if req.requested_by = me then
    raise exception 'Tidak boleh mereview usulan sendiri' using errcode = 'insufficient_privilege';
  end if;
  if req.status <> 'submitted' then
    raise exception 'Usulan berstatus % tidak bisa direview', req.status using errcode = 'check_violation';
  end if;
  if p_decision not in ('approve', 'return', 'reject') then
    raise exception 'Keputusan tidak dikenal: %', p_decision using errcode = 'invalid_parameter_value';
  end if;
  if p_decision in ('return', 'reject') and length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'Alasan wajib diisi' using errcode = 'check_violation';
  end if;

  perform set_config('app.review', 'on', true);

  if p_decision = 'approve' then
    insert into public.tasks (work_item_id, parent_id, name, pic_id, weight, task_start, task_end, created_by)
    values (req.work_item_id, req.proposed_parent_id, req.proposed_name, req.proposed_pic_id,
            req.proposed_weight, req.proposed_task_start, req.proposed_task_end, req.requested_by)
    returning id into new_task;
  end if;

  update public.task_requests
  set status = case p_decision when 'approve' then 'approved' when 'return' then 'returned' else 'rejected' end::public.task_request_status,
      reviewer_id = me,
      reviewed_at = now(),
      review_note = p_note,
      created_task_id = new_task
  where id = p_request
  returning * into req;

  perform set_config('app.review', 'off', true);
  return req;
end $$;

-- Koreksi waktu oleh pemilik atau Department Head personel tersebut
create or replace function public.correct_time_log(p_log uuid, p_start timestamptz, p_end timestamptz, p_reason text)
returns public.time_logs
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  log public.time_logs;
begin
  if me is null then
    raise exception 'Akun tidak aktif' using errcode = 'insufficient_privilege';
  end if;

  select * into log from public.time_logs where id = p_log for update;
  if not found then
    raise exception 'Catatan waktu tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if not (log.personnel_id = me or private.is_dept_head_of(log.personnel_id)) then
    raise exception 'Hanya pemilik atau Department Head yang boleh mengoreksi' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Alasan koreksi wajib diisi' using errcode = 'check_violation';
  end if;
  if p_end is null and log.ended_at is not null then
    raise exception 'Catatan yang sudah selesai harus tetap punya waktu selesai' using errcode = 'check_violation';
  end if;
  if p_end is not null and (p_end <= p_start or p_end > now()) then
    raise exception 'Waktu selesai harus sesudah mulai dan tidak di masa depan' using errcode = 'check_violation';
  end if;
  if private.time_overlaps(log.personnel_id, p_start, p_end, log.id) then
    raise exception 'Waktu bertumpang tindih dengan catatan lain' using errcode = 'check_violation';
  end if;

  insert into public.time_log_corrections
    (time_log_id, corrected_by, old_started_at, old_ended_at, new_started_at, new_ended_at, reason)
  values (log.id, me, log.started_at, log.ended_at, p_start, p_end, p_reason);

  perform set_config('app.correction', 'on', true);
  update public.time_logs
  set started_at = p_start,
      ended_at = p_end,
      focus_until = case when p_end is not null then null else focus_until end
  where id = log.id
  returning * into log;
  perform set_config('app.correction', 'off', true);

  return log;
end $$;

-- =====================================================================
-- Hak eksekusi
-- =====================================================================

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
revoke execute on function public.review_task_request(uuid, text, text) from public, anon;
revoke execute on function public.correct_time_log(uuid, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.review_task_request(uuid, text, text) to authenticated;
grant execute on function public.correct_time_log(uuid, timestamptz, timestamptz, text) to authenticated;

