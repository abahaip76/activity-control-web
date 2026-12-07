-- Fase 2 bagian 3: policy per tabel

-- =====================================================================
-- Policy
-- =====================================================================

-- Organisasi dan master data: dibaca semua pengguna aktif
create policy org_units_read on org_units for select to authenticated
  using ((select private.me()) is not null);
create policy org_units_admin on org_units for all to authenticated
  using ((select private.is_master_admin())) with check ((select private.is_master_admin()));

create policy personnel_read on personnel for select to authenticated
  using ((select private.me()) is not null);
create policy personnel_admin_insert on personnel for insert to authenticated
  with check ((select private.is_master_admin()));
create policy personnel_admin_update on personnel for update to authenticated
  using ((select private.is_master_admin())) with check ((select private.is_master_admin()));

create policy unit_assignments_read on unit_assignments for select to authenticated
  using ((select private.me()) is not null);
create policy unit_assignments_admin on unit_assignments for all to authenticated
  using ((select private.is_master_admin())) with check ((select private.is_master_admin()));

create policy access_assignments_read on access_assignments for select to authenticated
  using (personnel_id = (select private.me()) or (select private.is_master_admin()));
create policy access_assignments_admin on access_assignments for all to authenticated
  using ((select private.is_master_admin())) with check ((select private.is_master_admin()));

create policy notion_person_map_admin on notion_person_map for all to authenticated
  using ((select private.is_master_admin())) with check ((select private.is_master_admin()));

create policy customers_read on customers for select to authenticated
  using ((select private.me()) is not null);
create policy customers_write on customers for all to authenticated
  using ((select private.is_master_admin()) or (select private.is_head()))
  with check ((select private.is_master_admin()) or (select private.is_head()));

create policy assets_read on assets for select to authenticated
  using ((select private.me()) is not null);
create policy assets_write on assets for all to authenticated
  using ((select private.is_master_admin()) or (select private.is_head()))
  with check ((select private.is_master_admin()) or (select private.is_head()));

-- Category dan Weight Index: hanya Head (keputusan Workload Settings)
create policy categories_read on categories for select to authenticated
  using ((select private.me()) is not null);
create policy categories_write on categories for all to authenticated
  using ((select private.is_head())) with check ((select private.is_head()));

create policy work_standards_read on work_standards for select to authenticated
  using ((select private.me()) is not null);
create policy work_standards_write on work_standards for all to authenticated
  using (org_unit_id = any ((select private.head_unit_ids())::uuid[]))
  with check (org_unit_id = any ((select private.head_unit_ids())::uuid[]));

-- Versi standar hanya ditambah, tidak diubah
create policy standard_versions_read on standard_versions for select to authenticated
  using ((select private.me()) is not null);
create policy standard_versions_insert on standard_versions for insert to authenticated
  with check (exists (select 1 from work_standards s
                      where s.id = work_standard_id and s.org_unit_id = any ((select private.head_unit_ids())::uuid[])));

create policy checklist_templates_read on checklist_templates for select to authenticated
  using ((select private.me()) is not null);
create policy checklist_templates_write on checklist_templates for all to authenticated
  using ((select private.is_head())) with check ((select private.is_head()));

-- Work item
create policy work_items_read on work_items for select to authenticated
  using (id = any ((select private.readable_work_item_ids())::uuid[]));
create policy work_items_insert on work_items for insert to authenticated
  with check (org_unit_id = any ((select private.head_unit_ids())::uuid[]));
create policy work_items_update on work_items for update to authenticated
  using (id = any ((select private.manageable_work_item_ids())::uuid[]))
  with check (id = any ((select private.manageable_work_item_ids())::uuid[])
              or org_unit_id = any ((select private.head_unit_ids())::uuid[]));

-- Anggota: PM menambah/mengeluarkan Member; Department Head mengelola semua peran
create policy work_item_members_read on work_item_members for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));
create policy work_item_members_insert on work_item_members for insert to authenticated
  with check ((work_item_id = any ((select private.pm_work_item_ids())::uuid[]) and role = 'member')
              or work_item_id = any ((select private.dept_head_work_item_ids())::uuid[]));
create policy work_item_members_delete on work_item_members for delete to authenticated
  using ((work_item_id = any ((select private.pm_work_item_ids())::uuid[]) and role = 'member')
         or work_item_id = any ((select private.dept_head_work_item_ids())::uuid[]));

-- Task
create policy tasks_read on tasks for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[])
         or (work_item_id is null and (pic_id = (select private.me())
                                       or created_by = (select private.me())
                                       or (select private.is_master_admin()))));
create policy tasks_insert on tasks for insert to authenticated
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]));
create policy tasks_update on tasks for update to authenticated
  using (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]) or pic_id = (select private.me()))
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]) or pic_id = (select private.me()));

create policy task_dependencies_read on task_dependencies for select to authenticated
  using (private.task_work_item_id(blocking_task_id) = any ((select private.readable_work_item_ids())::uuid[]));
create policy task_dependencies_write on task_dependencies for insert to authenticated
  with check (private.task_work_item_id(blocking_task_id) = any ((select private.manageable_work_item_ids())::uuid[])
              and private.task_work_item_id(blocked_task_id) = any ((select private.manageable_work_item_ids())::uuid[]));
create policy task_dependencies_delete on task_dependencies for delete to authenticated
  using (private.task_work_item_id(blocking_task_id) = any ((select private.manageable_work_item_ids())::uuid[]));

-- Usulan task anggota
create policy task_requests_read on task_requests for select to authenticated
  using (requested_by = (select private.me())
         or work_item_id = any ((select private.pm_work_item_ids())::uuid[])
         or work_item_id = any ((select private.dept_head_work_item_ids())::uuid[]));
create policy task_requests_insert on task_requests for insert to authenticated
  with check (work_item_id = any ((select private.participant_work_item_ids())::uuid[])
              and status in ('draft', 'submitted'));
create policy task_requests_update on task_requests for update to authenticated
  using (requested_by = (select private.me()) and status in ('draft', 'returned'))
  with check (requested_by = (select private.me()) and status in ('draft', 'submitted'));
create policy task_requests_delete on task_requests for delete to authenticated
  using (requested_by = (select private.me()) and status = 'draft');

-- Milestone
create policy milestones_read on milestones for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));
create policy milestones_write on milestones for all to authenticated
  using (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]))
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]));

create policy milestone_tasks_read on milestone_tasks for select to authenticated
  using (exists (select 1 from milestones m where m.id = milestone_id));
create policy milestone_tasks_write on milestone_tasks for all to authenticated
  using (exists (select 1 from milestones m where m.id = milestone_id
                 and m.work_item_id = any ((select private.manageable_work_item_ids())::uuid[])))
  with check (exists (select 1 from milestones m where m.id = milestone_id
                      and m.work_item_id = any ((select private.manageable_work_item_ids())::uuid[])));

create policy milestone_dependencies_read on milestone_dependencies for select to authenticated
  using (exists (select 1 from milestones m where m.id = blocking_id));
create policy milestone_dependencies_write on milestone_dependencies for all to authenticated
  using (exists (select 1 from milestones m where m.id = blocking_id
                 and m.work_item_id = any ((select private.manageable_work_item_ids())::uuid[])))
  with check (exists (select 1 from milestones m where m.id = blocking_id
                      and m.work_item_id = any ((select private.manageable_work_item_ids())::uuid[])));

-- Pengaturan Pomodoro milik sendiri
create policy pomodoro_settings_own on pomodoro_settings for all to authenticated
  using (personnel_id = (select private.me())) with check (personnel_id = (select private.me()));

-- Time log: dibaca pemilik, pembaca project terkait, dan Department Head pemiliknya
create policy time_logs_read on time_logs for select to authenticated
  using (personnel_id = (select private.me())
         or coalesce(work_item_id, private.task_work_item_id(task_id)) = any ((select private.readable_work_item_ids())::uuid[])
         or private.is_dept_head_of(personnel_id));
-- Mencatat waktu: pada task sebagai PIC, atau langsung pada work item yang diikuti
create policy time_logs_insert on time_logs for insert to authenticated
  with check (personnel_id = (select private.me())
              and ((task_id is not null and exists (select 1 from tasks t
                                                    where t.id = task_id and t.pic_id = (select private.me())))
                   or (task_id is null and work_item_id = any ((select private.participant_work_item_ids())::uuid[]))));
create policy time_logs_update on time_logs for update to authenticated
  using (personnel_id = (select private.me()) and ended_at is null)
  with check (personnel_id = (select private.me()));

create policy time_log_corrections_read on time_log_corrections for select to authenticated
  using (corrected_by = (select private.me())
         or exists (select 1 from time_logs tl where tl.id = time_log_id));

-- Laporan progress mingguan
create policy progress_reports_read on progress_reports for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));
create policy progress_reports_insert on progress_reports for insert to authenticated
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]));

-- Billing: belum ada role yang disetujui. Tanpa policy = tertutup untuk aplikasi.

-- Checklist, temuan internal
create policy checklist_items_read on checklist_items for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));
create policy checklist_items_write on checklist_items for insert to authenticated
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[])
              or exists (select 1 from tasks t where t.id = task_id
                         and t.pic_id = (select private.me()) and t.work_item_id = checklist_items.work_item_id));
create policy checklist_items_update on checklist_items for update to authenticated
  using (work_item_id = any ((select private.manageable_work_item_ids())::uuid[])
         or exists (select 1 from tasks t where t.id = task_id and t.pic_id = (select private.me())))
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[])
              or exists (select 1 from tasks t where t.id = task_id
                         and t.pic_id = (select private.me()) and t.work_item_id = checklist_items.work_item_id));

create policy internal_findings_read on internal_findings for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));
create policy internal_findings_write on internal_findings for insert to authenticated
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]));
create policy internal_findings_update on internal_findings for update to authenticated
  using (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]))
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]));

create policy finding_checklist_items_read on finding_checklist_items for select to authenticated
  using (exists (select 1 from internal_findings f where f.id = finding_id));
create policy finding_checklist_items_write on finding_checklist_items for all to authenticated
  using (exists (select 1 from internal_findings f where f.id = finding_id
                 and f.work_item_id = any ((select private.manageable_work_item_ids())::uuid[])))
  with check (exists (select 1 from internal_findings f where f.id = finding_id
                      and f.work_item_id = any ((select private.manageable_work_item_ids())::uuid[])));

-- PICA
create policy pica_read on pica for select to authenticated
  using (created_by = (select private.me()) or private.pica_readable(id));
create policy pica_insert on pica for insert to authenticated
  with check ((select private.is_head()) or cardinality((select private.pm_work_item_ids())::uuid[]) > 0);
create policy pica_update on pica for update to authenticated
  using (created_by = (select private.me()) or private.pica_manageable(id))
  with check (created_by = (select private.me()) or private.pica_manageable(id));

create policy pica_work_items_read on pica_work_items for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));
create policy pica_work_items_write on pica_work_items for all to authenticated
  using (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]))
  with check (work_item_id = any ((select private.manageable_work_item_ids())::uuid[]));

-- Notes: pembuat, atau pembaca record yang ditautkan
create policy notes_read on notes for select to authenticated
  using (created_by = (select private.me()) or private.note_readable(id));
create policy notes_insert on notes for insert to authenticated
  with check (created_by = (select private.me()));
create policy notes_update on notes for update to authenticated
  using (private.note_manageable(id)) with check (private.note_manageable(id));

create policy note_links_read on note_links for select to authenticated
  using (private.note_readable(note_id));
create policy note_links_write on note_links for insert to authenticated
  with check (private.note_manageable(note_id) and private.target_readable(work_item_id, task_id, pica_id));
create policy note_links_delete on note_links for delete to authenticated
  using (private.note_manageable(note_id));

-- Library dan ide: terbuka untuk pengguna aktif, diubah pengirim atau Head
create policy library_items_read on library_items for select to authenticated
  using ((select private.me()) is not null);
create policy library_items_insert on library_items for insert to authenticated
  with check (submitted_by = (select private.me()));
create policy library_items_update on library_items for update to authenticated
  using (submitted_by = (select private.me()) or (select private.is_head()))
  with check (submitted_by = (select private.me()) or (select private.is_head()));

create policy library_work_items_read on library_work_items for select to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));
create policy library_work_items_write on library_work_items for all to authenticated
  using (work_item_id = any ((select private.readable_work_item_ids())::uuid[]))
  with check (work_item_id = any ((select private.readable_work_item_ids())::uuid[]));

create policy ideas_read on ideas for select to authenticated
  using ((select private.me()) is not null);
create policy ideas_insert on ideas for insert to authenticated
  with check (submitted_by = (select private.me()));
create policy ideas_update on ideas for update to authenticated
  using (submitted_by = (select private.me()) or (select private.is_head()))
  with check (submitted_by = (select private.me()) or (select private.is_head()));

-- Lampiran mengikuti record induk
create policy attachments_read on attachments for select to authenticated
  using (uploaded_by = (select private.me()) or private.entity_readable(entity_table, entity_id));
create policy attachments_insert on attachments for insert to authenticated
  with check (uploaded_by = (select private.me()) and private.entity_readable(entity_table, entity_id));
create policy attachments_delete on attachments for delete to authenticated
  using (uploaded_by = (select private.me()));

-- Notifikasi milik penerima; pengiriman dikerjakan Edge Function dengan service role
create policy notification_outbox_own on notification_outbox for select to authenticated
  using (recipient_personnel_id = (select private.me()));

-- Riwayat perubahan: Master Admin, atau pengelola work item terkait
create policy audit_log_read on audit_log for select to authenticated
  using ((select private.is_master_admin())
         or (table_name = 'work_items' and record_id = any ((select private.manageable_work_item_ids())::uuid[]))
         or (table_name = 'tasks' and private.task_work_item_id(record_id) = any ((select private.manageable_work_item_ids())::uuid[])));
