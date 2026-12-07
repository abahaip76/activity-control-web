-- Catatan manajemen (asal MANTEL), keputusan Abah 8 Desember 2026:
-- hanya Department Head dan Division Head yang boleh melihat.
-- Catatan manajemen terikat ke satu unit. Yang boleh melihat: Department/Division Head
-- yang unitnya sama dengan unit catatan, berada di bawahnya, atau di atasnya.
-- Group Head, Master Admin, PM, anggota, dan pembuat yang bukan Head tidak bisa melihat.
-- Tautan ke project atau task tidak membuka akses catatan manajemen.

alter table notes
  add column visibility text not null default 'normal' check (visibility in ('normal', 'management')),
  add column org_unit_id uuid references org_units(id);
alter table notes add constraint notes_management_unit
  check (visibility <> 'management' or org_unit_id is not null);
create index notes_org_unit_idx on notes (org_unit_id);
create index notes_visibility_idx on notes (visibility) where visibility = 'management';

-- Unit beserta seluruh induknya
create or replace function private.unit_ancestors(roots uuid[]) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with recursive up as (
    select u.id, u.parent_id from public.org_units u where u.id = any (roots)
    union
    select p.id, p.parent_id from public.org_units p join up on p.id = up.parent_id
  )
  select coalesce(array_agg(id), '{}') from up
$$;

-- Unit yang catatan manajemennya boleh saya lihat
create or replace function private.management_unit_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  with mine as (
    select coalesce(array_agg(r.org_unit_id), '{}') as units
    from private.active_roles() r
    where r.role in ('department_head', 'division_head')
  )
  select private.unit_subtree(mine.units) || private.unit_ancestors(mine.units) from mine
$$;

create or replace function private.note_readable(p_note uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when n.visibility = 'management' then n.org_unit_id = any (private.management_unit_ids())
    else n.created_by = private.me()
         or exists (select 1 from public.note_links l
                    where l.note_id = n.id and private.target_readable(l.work_item_id, l.task_id, l.pica_id))
  end
  from public.notes n where n.id = p_note
$$;

create or replace function private.note_manageable(p_note uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when n.visibility = 'management' then n.org_unit_id = any (private.management_unit_ids())
    else n.created_by = private.me()
         or exists (select 1 from public.note_links l
                    where l.note_id = n.id and private.target_manageable(l.work_item_id, l.task_id, l.pica_id))
  end
  from public.notes n where n.id = p_note
$$;

drop policy notes_read on notes;
drop policy notes_insert on notes;
drop policy notes_update on notes;

create policy notes_read on notes for select to authenticated
  using (case when visibility = 'management'
              then org_unit_id = any ((select private.management_unit_ids())::uuid[])
              else created_by = (select private.me()) or private.note_readable(id) end);
create policy notes_insert on notes for insert to authenticated
  with check (created_by = (select private.me())
              and (visibility = 'normal' or org_unit_id = any ((select private.management_unit_ids())::uuid[])));
create policy notes_update on notes for update to authenticated
  using (private.note_manageable(id))
  with check (case when visibility = 'management'
                   then org_unit_id = any ((select private.management_unit_ids())::uuid[])
                   else private.note_manageable(id) end);

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
