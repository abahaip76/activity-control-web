-- Hitungan progress tipe 'status' di view dan transform (lihat progress_type_status_constraint).

create or replace view public.v_work_item_progress with (security_invoker = true) as
select
  w.id as work_item_id,
  w.progress_type,
  case
    when w.progress_type = 'manual' then w.manual_progress
    when w.progress_type = 'status' then
      sum(coalesce(t.weight, 1) * (t.status = 'Done')::int) / nullif(sum(coalesce(t.weight, 1)), 0)
    else sum(t.weight * t.progress) / nullif(sum(t.weight), 0)
  end as progress,
  count(t.id) as task_count,
  count(t.id) filter (where t.weight is null) as tasks_without_weight
from public.work_items w
left join public.tasks t on t.work_item_id = w.id
group by w.id, w.progress_type, w.manual_progress;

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

  insert into stg_notion.issues (entity, page_id, issue)
  select 'project_actual_date', t.page_id,
         'Actual Start ' || stg_notion.p_date_start(t.props, 'Actual Start Date') || ' setelah Actual End '
         || stg_notion.p_date_start(t.props, 'Actual End Date') || '; Actual Start dikosongkan, mohon dicek di aplikasi'
  from stg_notion.v_project t
  where stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual End Date'))
        < stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual Start Date'));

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
         case when stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual End Date'))
                   < stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual Start Date')) then null
              else stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual Start Date')) end,
         stg_notion.to_date(stg_notion.p_date_start(t.props, 'Actual End Date')),
         case stg_notion.p_text(t.props, 'Progress Type') when 'Manual' then 'manual' when 'Weighed Task' then 'weighted' else 'status' end,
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

revoke all on all functions in schema stg_notion from public, anon, authenticated;
