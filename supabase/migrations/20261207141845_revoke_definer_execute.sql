-- Fungsi security definer tidak boleh dipanggil lewat /rest/v1/rpc.
-- current_personnel_id() tetap boleh untuk user login karena dipakai policy RLS.

revoke execute on function public.audit_key_fields() from public, anon, authenticated;
revoke execute on function public.check_task_hierarchy() from public, anon, authenticated;
revoke execute on function public.enqueue_assignment_notification() from public, anon, authenticated;
revoke execute on function public.current_personnel_id() from public, anon;
grant execute on function public.current_personnel_id() to authenticated;
