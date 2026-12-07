-- Keputusan akses Abah, 8 Desember 2026
-- 1. Billing: dibaca dan diubah Department Head dan Division Head pada unit project terkait.
-- 2. Koreksi waktu dan catatan manual: paling jauh 1 bulan ke belakang.
-- 3. Approval usulan task, koreksi waktu anggota, dan kelola anggota:
--    semua Head (Department, Division, Group) dalam cakupannya, bukan hanya Department Head.
-- 4. Time log terlihat oleh sesama anggota project. PM juga melihat seluruh time log
--    personel yang menjadi anggota project yang ia pimpin.
-- 5. Master Admin pertama diisi lewat seed, bukan migrasi.
-- Tambahan: akun login otomatis ditautkan ke personel lewat email kantor.

-- ---------------------------------------------------------------------
-- Fungsi bantu baru
-- ---------------------------------------------------------------------

-- Batas mundur koreksi waktu dan catatan manual
create or replace function private.correction_window() returns interval
language sql immutable set search_path = '' as $$
  select interval '1 month'
$$;

-- Work item dalam cakupan Head mana pun (Department, Division, Group)
create or replace function private.head_work_item_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(w.id), '{}')
  from public.work_items w
  where w.org_unit_id = any (private.head_unit_ids())
$$;

-- Apakah saya Head atas personel ini (lewat penugasan unit aktif)
create or replace function private.is_head_of(p_personnel uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.unit_assignments ua
    where ua.personnel_id = p_personnel
      and ua.valid_from <= private.today()
      and (ua.valid_to is null or ua.valid_to >= private.today())
      and ua.org_unit_id = any (private.head_unit_ids())
  )
$$;

-- Personel yang menjadi anggota project yang saya pimpin
create or replace function private.my_member_personnel_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.personnel_id), '{}')
  from public.work_item_members m
  join public.work_items w on w.id = m.work_item_id
  where w.pm_id = private.me()
$$;

-- Work item yang billing-nya boleh diakses: unit Department Head atau Division Head
create or replace function private.billing_work_item_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(w.id), '{}')
  from public.work_items w
  where w.org_unit_id = any (
    private.unit_subtree(coalesce((
      select array_agg(r.org_unit_id) from private.active_roles() r
      where r.role in ('department_head', 'division_head')
    ), '{}'))
  )
$$;

-- ---------------------------------------------------------------------
-- 3. Semua Head: kelola anggota dan baca usulan
-- ---------------------------------------------------------------------

drop policy work_item_members_insert on work_item_members;
drop policy work_item_members_delete on work_item_members;
create policy work_item_members_insert on work_item_members for insert to authenticated
  with check ((work_item_id = any ((select private.pm_work_item_ids())::uuid[]) and role = 'member')
              or work_item_id = any ((select private.head_work_item_ids())::uuid[]));
create policy work_item_members_delete on work_item_members for delete to authenticated
  using ((work_item_id = any ((select private.pm_work_item_ids())::uuid[]) and role = 'member')
         or work_item_id = any ((select private.head_work_item_ids())::uuid[]));

drop policy task_requests_read on task_requests;
create policy task_requests_read on task_requests for select to authenticated
  using (requested_by = (select private.me())
         or work_item_id = any ((select private.pm_work_item_ids())::uuid[])
         or work_item_id = any ((select private.head_work_item_ids())::uuid[]));

-- ---------------------------------------------------------------------
-- 4. Time log: anggota project, PM atas anggotanya, Head atas personelnya
-- ---------------------------------------------------------------------

drop policy time_logs_read on time_logs;
create policy time_logs_read on time_logs for select to authenticated
  using (personnel_id = (select private.me())
         or coalesce(work_item_id, private.task_work_item_id(task_id)) = any ((select private.readable_work_item_ids())::uuid[])
         or personnel_id = any ((select private.my_member_personnel_ids())::uuid[])
         or private.is_head_of(personnel_id));

-- ---------------------------------------------------------------------
-- 1. Billing
-- ---------------------------------------------------------------------

create policy billings_read on billings for select to authenticated
  using (work_item_id = any ((select private.billing_work_item_ids())::uuid[]));
create policy billings_insert on billings for insert to authenticated
  with check (work_item_id = any ((select private.billing_work_item_ids())::uuid[]));
create policy billings_update on billings for update to authenticated
  using (work_item_id = any ((select private.billing_work_item_ids())::uuid[]))
  with check (work_item_id = any ((select private.billing_work_item_ids())::uuid[]));

-- ---------------------------------------------------------------------
-- 2 dan 3. Fungsi aksi dengan aturan baru
-- ---------------------------------------------------------------------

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
  if not (req.work_item_id = any (private.pm_work_item_ids() || private.head_work_item_ids())) then
    raise exception 'Hanya PM atau Head pengelola yang boleh mereview' using errcode = 'insufficient_privilege';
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
  if not (log.personnel_id = me or private.is_head_of(log.personnel_id)) then
    raise exception 'Hanya pemilik atau Head personel ini yang boleh mengoreksi' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Alasan koreksi wajib diisi' using errcode = 'check_violation';
  end if;
  if log.started_at < now() - private.correction_window() or p_start < now() - private.correction_window() then
    raise exception 'Koreksi hanya untuk catatan dalam 1 bulan terakhir' using errcode = 'check_violation';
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

-- Catatan manual juga dibatasi 1 bulan ke belakang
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
      if new.started_at < now() - private.correction_window() then
        raise exception 'Catatan manual hanya untuk 1 bulan terakhir' using errcode = 'check_violation';
      end if;
    else
      raise exception 'Sumber time log tidak diizinkan dari aplikasi' using errcode = 'insufficient_privilege';
    end if;
    if private.time_overlaps(new.personnel_id, new.started_at, new.ended_at, null) then
      raise exception 'Waktu bertumpang tindih dengan catatan lain' using errcode = 'check_violation';
    end if;
    return new;
  end if;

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

-- Fungsi khusus Department Head tidak dipakai lagi
drop function private.is_dept_head_of(uuid);
drop function private.dept_head_work_item_ids();
drop function private.dept_head_unit_ids();

-- ---------------------------------------------------------------------
-- Tautan akun login ke personel lewat email kantor
-- ---------------------------------------------------------------------

create or replace function private.link_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null then
    update public.personnel
    set user_id = new.id
    where user_id is null
      and lower(office_email) = lower(new.email);
  end if;
  return new;
end $$;

create trigger on_auth_user_link_personnel
  after insert or update of email on auth.users
  for each row execute function private.link_auth_user();

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- Arah sebaliknya: personel baru didaftarkan setelah akunnya sudah ada
create or replace function private.link_personnel_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null and new.office_email is not null then
    select u.id into new.user_id
    from auth.users u
    where lower(u.email) = lower(new.office_email)
      and not exists (select 1 from public.personnel p where p.user_id = u.id)
    limit 1;
  end if;
  return new;
end $$;

create trigger personnel_link_user
  before insert or update of office_email on personnel
  for each row execute function private.link_personnel_user();

revoke all on function private.link_personnel_user() from public, anon;
grant execute on function private.link_personnel_user() to authenticated, service_role;
