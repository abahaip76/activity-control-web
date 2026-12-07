-- Angka keuangan project dipisah dari work_items (8 Desember 2026).
-- Alasan: keputusan Abah, billing hanya untuk Department Head dan Division Head pada unit project.
-- Estimated revenue, COGS, MH rate, budget dan status billing project tergolong billing,
-- jadi tidak boleh ikut terbaca oleh setiap anggota project lewat work_items.

create table work_item_finance (
  work_item_id       uuid primary key references work_items(id) on delete cascade,
  billing_status     billing_status not null default 'N/A',
  estimated_revenue  numeric,
  proposed_cogs      numeric,
  mh_rate            numeric,
  budget             numeric,
  amount             numeric,
  updated_at         timestamptz not null default now()
);
create trigger work_item_finance_updated_at before update on work_item_finance
  for each row execute function set_updated_at();

alter table work_item_finance enable row level security;

create policy work_item_finance_read on work_item_finance for select to authenticated
  using (work_item_id = any ((select private.billing_work_item_ids())::uuid[]));
create policy work_item_finance_insert on work_item_finance for insert to authenticated
  with check (work_item_id = any ((select private.billing_work_item_ids())::uuid[]));
create policy work_item_finance_update on work_item_finance for update to authenticated
  using (work_item_id = any ((select private.billing_work_item_ids())::uuid[]))
  with check (work_item_id = any ((select private.billing_work_item_ids())::uuid[]));

alter table work_items
  drop column estimated_revenue,
  drop column proposed_cogs,
  drop column mh_rate,
  drop column budget;
