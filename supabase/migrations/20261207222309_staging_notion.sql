-- Staging migrasi Notion, tahap 1: tabel staging, fungsi baca properti,
-- transform unit organisasi dan personel, dan laporan validasi.
-- Schema stg_notion tidak terbuka lewat API dan hanya dipakai lewat koneksi database langsung.

create schema if not exists stg_notion;
revoke all on schema stg_notion from public, anon, authenticated;

create table stg_notion.pages (
  source            text not null,
  page_id           text not null,
  created_time      timestamptz,
  last_edited_time  timestamptz,
  archived          boolean not null default false,
  url               text,
  properties        jsonb not null,
  loaded_at         timestamptz not null default now(),
  primary key (source, page_id)
);
create index stg_pages_page_id_idx on stg_notion.pages (page_id);

create table stg_notion.runs (
  id    bigint generated always as identity primary key,
  step  text not null,
  note  text,
  at    timestamptz not null default now()
);

-- Personel Notion yang sudah terdaftar lebih dulu di aplikasi (misalnya Master Admin)
create table stg_notion.person_links (
  notion_id     text primary key,
  office_email  text not null
);

-- Halaman personel ganda di Notion yang digabung ke halaman lain
create table stg_notion.person_merge (
  from_notion_id  text primary key,
  into_notion_id  text not null,
  note            text
);

-- Koreksi manual untuk unit hasil turunan kode Division/Department
create table stg_notion.unit_overrides (
  code         text primary key,
  level        public.org_level,
  parent_code  text,
  name         text
);

alter table stg_notion.pages enable row level security;
alter table stg_notion.runs enable row level security;
alter table stg_notion.person_links enable row level security;
alter table stg_notion.person_merge enable row level security;
alter table stg_notion.unit_overrides enable row level security;

insert into stg_notion.person_links (notion_id, office_email) values
  ('99baf22d-672c-465a-b759-da7b6ae838a1', 'arief.s@gmf-aeroasia.co.id'),
  ('22d37c0a-5c48-8028-8394-d91467509ebd', 'hafid@gmf-aeroasia.co.id');

-- ---------------------------------------------------------------------
-- Baca properti halaman Notion (format API)
-- ---------------------------------------------------------------------

create or replace function stg_notion.p_text(props jsonb, name text) returns text
language sql immutable set search_path = '' as $$
  select nullif(trim(case props -> name ->> 'type'
    when 'title' then (select string_agg(x ->> 'plain_text', '') from jsonb_array_elements(props -> name -> 'title') x)
    when 'rich_text' then (select string_agg(x ->> 'plain_text', '') from jsonb_array_elements(props -> name -> 'rich_text') x)
    when 'select' then props -> name -> 'select' ->> 'name'
    when 'status' then props -> name -> 'status' ->> 'name'
    when 'email' then props -> name ->> 'email'
    when 'url' then props -> name ->> 'url'
    when 'phone_number' then props -> name ->> 'phone_number'
    when 'number' then props -> name ->> 'number'
    when 'unique_id' then concat_ws('-', props -> name -> 'unique_id' ->> 'prefix', props -> name -> 'unique_id' ->> 'number')
    when 'formula' then coalesce(props -> name -> 'formula' ->> 'string', props -> name -> 'formula' ->> 'number',
                                 props -> name -> 'formula' ->> 'boolean', props -> name -> 'formula' -> 'date' ->> 'start')
  end), '')
$$;

create or replace function stg_notion.p_num(props jsonb, name text) returns numeric
language sql immutable set search_path = '' as $$
  select case props -> name ->> 'type'
    when 'number' then (props -> name ->> 'number')::numeric
    when 'formula' then (props -> name -> 'formula' ->> 'number')::numeric
    when 'rollup' then (props -> name -> 'rollup' ->> 'number')::numeric
  end
$$;

create or replace function stg_notion.p_multi(props jsonb, name text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x ->> 'name'), '{}')
  from jsonb_array_elements(coalesce(props -> name -> 'multi_select', '[]')) x
$$;

create or replace function stg_notion.p_rel(props jsonb, name text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x ->> 'id'), '{}')
  from jsonb_array_elements(coalesce(props -> name -> 'relation', '[]')) x
$$;

create or replace function stg_notion.p_people(props jsonb, name text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x ->> 'id'), '{}')
  from jsonb_array_elements(coalesce(props -> name -> 'people', '[]')) x
$$;

create or replace function stg_notion.p_date_start(props jsonb, name text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(props -> name -> 'date' ->> 'start', props -> name -> 'formula' -> 'date' ->> 'start',
                  props -> name -> 'rollup' -> 'date' ->> 'start')
$$;

create or replace function stg_notion.p_date_end(props jsonb, name text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(props -> name -> 'date' ->> 'end', props -> name -> 'formula' -> 'date' ->> 'end')
$$;

create or replace function stg_notion.p_bool(props jsonb, name text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((props -> name ->> 'checkbox')::boolean, (props -> name -> 'formula' ->> 'boolean')::boolean, false)
$$;

-- ---------------------------------------------------------------------
-- Pemetaan id Notion ke id aplikasi
-- ---------------------------------------------------------------------

create or replace function stg_notion.person_target(p_notion_id text) returns text
language sql stable set search_path = '' as $$
  select coalesce((select m.into_notion_id from stg_notion.person_merge m where m.from_notion_id = p_notion_id), p_notion_id)
$$;

create or replace function stg_notion.personnel_id(p_notion_id text) returns uuid
language sql stable set search_path = '' as $$
  select p.id from public.personnel p where p.notion_id = stg_notion.person_target(p_notion_id)
$$;

-- ---------------------------------------------------------------------
-- Unit organisasi dari kode Division/Department
-- Aturan: kode dengan tanda hubung (TEL-2) = department, induknya bagian sebelum tanda hubung.
-- Tiga huruf (TEL) = division, induknya dua huruf pertama bila unit itu ada (TE).
-- Dua huruf (TE) = group. stg_notion.unit_overrides mengalahkan aturan ini.
-- ---------------------------------------------------------------------

create or replace function stg_notion.unit_code_level(p_code text) returns public.org_level
language sql stable set search_path = '' as $$
  select coalesce(
    (select o.level from stg_notion.unit_overrides o where o.code = p_code),
    case
      when p_code ~ '-' then 'department'
      when length(p_code) <= 2 then 'group'
      else 'division'
    end::public.org_level)
$$;

create or replace function stg_notion.unit_code_parent(p_code text) returns text
language sql stable set search_path = '' as $$
  select case
    when exists (select 1 from stg_notion.unit_overrides o where o.code = p_code and o.parent_code is not null)
      then (select o.parent_code from stg_notion.unit_overrides o where o.code = p_code)
    when p_code ~ '-' then split_part(p_code, '-', 1)
    when length(p_code) > 2 then left(p_code, 2)
  end
$$;

create or replace function stg_notion.person_unit_code(props jsonb) returns text
language sql immutable set search_path = '' as $$
  select upper(coalesce(stg_notion.p_text(props, 'Department'), stg_notion.p_text(props, 'Division')))
$$;

create or replace function stg_notion.transform_org_personnel()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
declare
  n integer;
begin
  -- 1. Unit organisasi
  with codes as (
    select distinct upper(c) as code
    from stg_notion.pages p,
         lateral unnest(array[stg_notion.p_text(p.properties, 'Division'), stg_notion.p_text(p.properties, 'Department')]) c
    where p.source = 'person' and not p.archived and c is not null
  )
  insert into public.org_units (code, name, level)
  select c.code,
         coalesce((select o.name from stg_notion.unit_overrides o where o.code = c.code), c.code),
         stg_notion.unit_code_level(c.code)
  from codes c
  where not exists (select 1 from public.org_units u where u.code = c.code);
  get diagnostics n = row_count;
  step := 'org_units baru'; affected := n; return next;

  update public.org_units u
  set parent_id = parent.id
  from public.org_units parent
  where parent.code = stg_notion.unit_code_parent(u.code)
    and u.parent_id is distinct from parent.id
    and parent.id <> u.id;
  get diagnostics n = row_count;
  step := 'org_units induk diisi'; affected := n; return next;

  -- 2. Tautkan personel yang sudah ada lebih dulu (lewat email kantor atau nama sama)
  update public.personnel per
  set notion_id = l.notion_id
  from stg_notion.person_links l
  where lower(per.office_email) = lower(l.office_email)
    and per.notion_id is null
    and not exists (select 1 from public.personnel x where x.notion_id = l.notion_id);

  update public.personnel per
  set notion_id = p.page_id
  from stg_notion.pages p
  where p.source = 'person' and not p.archived
    and per.notion_id is null
    and lower(trim(per.full_name)) = lower(trim(stg_notion.p_text(p.properties, 'Full Name')))
    and not exists (select 1 from public.personnel x where x.notion_id = p.page_id)
    and not exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p.page_id);

  -- 3. Sisipkan atau perbarui personel
  with src as (
    select p.page_id,
           coalesce(stg_notion.p_text(p.properties, 'Full Name'), '(tanpa nama)') as full_name,
           stg_notion.p_text(p.properties, 'Nick Name') as nick_name,
           stg_notion.p_text(p.properties, 'Nopeg') as nopeg,
           upper(stg_notion.p_text(p.properties, 'Department')) as dept,
           upper(stg_notion.p_text(p.properties, 'Division')) as division
    from stg_notion.pages p
    where p.source = 'person' and not p.archived
      and not exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p.page_id)
  ),
  upd as (
    update public.personnel per
    set nick_name = coalesce(per.nick_name, s.nick_name),
        nopeg = coalesce(per.nopeg, case
                  when s.nopeg is not null
                       and not exists (select 1 from public.personnel x where x.nopeg = s.nopeg and x.id <> per.id)
                       and (select count(*) from stg_notion.pages q where q.source = 'person' and not q.archived
                            and stg_notion.p_text(q.properties, 'Nopeg') = s.nopeg) = 1
                  then s.nopeg end),
        legacy_department = s.dept,
        legacy_division = s.division
    from src s
    where per.notion_id = s.page_id
    returning per.id
  )
  select count(*) into n from upd;
  step := 'personel diperbarui'; affected := n; return next;

  insert into public.personnel (notion_id, full_name, nick_name, nopeg, legacy_department, legacy_division)
  select s.page_id, s.full_name, s.nick_name,
         case when s.nopeg is not null
                   and not exists (select 1 from public.personnel x where x.nopeg = s.nopeg)
                   and (select count(*) from stg_notion.pages q where q.source = 'person' and not q.archived
                        and stg_notion.p_text(q.properties, 'Nopeg') = s.nopeg) = 1
              then s.nopeg end,
         s.dept, s.division
  from (
    select p.page_id,
           coalesce(stg_notion.p_text(p.properties, 'Full Name'), '(tanpa nama)') as full_name,
           stg_notion.p_text(p.properties, 'Nick Name') as nick_name,
           stg_notion.p_text(p.properties, 'Nopeg') as nopeg,
           upper(stg_notion.p_text(p.properties, 'Department')) as dept,
           upper(stg_notion.p_text(p.properties, 'Division')) as division
    from stg_notion.pages p
    where p.source = 'person' and not p.archived
      and not exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p.page_id)
  ) s
  where not exists (select 1 from public.personnel per where per.notion_id = s.page_id);
  get diagnostics n = row_count;
  step := 'personel baru'; affected := n; return next;

  -- 4. Penugasan unit (satu per personel per unit)
  insert into public.unit_assignments (personnel_id, org_unit_id, valid_from)
  select per.id, u.id, least(p.created_time::date, current_date)
  from stg_notion.pages p
  join public.personnel per on per.notion_id = p.page_id
  join public.org_units u on u.code = stg_notion.person_unit_code(p.properties)
  where p.source = 'person' and not p.archived
    and not exists (select 1 from public.unit_assignments ua
                    where ua.personnel_id = per.id and ua.org_unit_id = u.id);
  get diagnostics n = row_count;
  step := 'penugasan unit baru'; affected := n; return next;

  -- 5. Akun Notion (properti Account) ke personel, untuk properti bertipe person di database lain
  insert into public.notion_person_map (notion_user_id, personnel_id)
  select distinct on (acc) acc, stg_notion.personnel_id(p.page_id)
  from stg_notion.pages p, lateral unnest(stg_notion.p_people(p.properties, 'Account')) acc
  where p.source = 'person' and not p.archived
    and stg_notion.personnel_id(p.page_id) is not null
  on conflict (notion_user_id) do update set personnel_id = excluded.personnel_id;
  get diagnostics n = row_count;
  step := 'akun Notion dipetakan'; affected := n; return next;
end $$;

-- Jalankan semua tahap transform dalam satu transaksi. Aman diulang.
create or replace function stg_notion.transform_all()
returns table (step text, affected integer)
language plpgsql set search_path = '' as $$
begin
  perform set_config('app.migration', 'on', true);
  return query select * from stg_notion.transform_org_personnel();
  insert into stg_notion.runs (step) values ('transform');
  perform set_config('app.migration', 'off', true);
end $$;

-- ---------------------------------------------------------------------
-- Laporan validasi
-- status: OK = cocok, CEK = perlu keputusan/perbaikan, INFO = catatan
-- ---------------------------------------------------------------------

create or replace function stg_notion.validation_report()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language plpgsql stable set search_path = '' as $$
declare
  a integer; b integer; d text;
begin
  select count(*) into a from stg_notion.pages p
  where p.source = 'person' and not p.archived
    and not exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p.page_id);
  select count(*) into b from public.personnel per
  where exists (select 1 from stg_notion.pages p where p.source = 'person' and p.page_id = per.notion_id);
  pemeriksaan := 'Personel'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(distinct upper(c)) into a
  from stg_notion.pages p,
       lateral unnest(array[stg_notion.p_text(p.properties, 'Division'), stg_notion.p_text(p.properties, 'Department')]) c
  where p.source = 'person' and not p.archived and c is not null;
  select count(*), string_agg(u.code || ' (' || u.level || coalesce(', induk ' || par.code, '') || ')', '; ' order by u.code)
    into b, d
  from public.org_units u left join public.org_units par on par.id = u.parent_id;
  pemeriksaan := 'Unit organisasi'; notion := a; aplikasi := b;
  status := case when a <= b then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*) into a from stg_notion.pages p
  where p.source = 'person' and not p.archived and stg_notion.person_unit_code(p.properties) is not null
    and not exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p.page_id);
  select count(distinct ua.personnel_id) into b
  from public.unit_assignments ua join public.personnel per on per.id = ua.personnel_id
  where per.notion_id is not null;
  pemeriksaan := 'Personel dengan unit'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(stg_notion.p_text(p.properties, 'Full Name'), ', ' order by 1)
    into a, d
  from stg_notion.pages p
  where p.source = 'person' and not p.archived and stg_notion.person_unit_code(p.properties) is null
    and not exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p.page_id);
  pemeriksaan := 'Personel tanpa unit (mungkin bukan orang)'; notion := a; aplikasi := null;
  status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*), string_agg(nm || ' x' || c, ', ') into a, d
  from (select lower(stg_notion.p_text(p.properties, 'Full Name')) nm, count(*) c
        from stg_notion.pages p
        where p.source = 'person' and not p.archived
          and not exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p.page_id)
        group by 1 having count(*) > 1) x;
  pemeriksaan := 'Nama personel ganda'; notion := a; aplikasi := null;
  status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(distinct acc) into a
  from stg_notion.pages p, lateral unnest(stg_notion.p_people(p.properties, 'Account')) acc
  where p.source = 'person' and not p.archived;
  select count(*) into b from public.notion_person_map;
  pemeriksaan := 'Akun Notion terpetakan'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(per.full_name, ', ' order by per.full_name) into a, d
  from public.personnel per where per.office_email is null and per.is_active;
  pemeriksaan := 'Personel tanpa email kantor'; notion := null; aplikasi := a;
  status := case when a = 0 then 'OK' else 'INFO' end; rincian := d; return next;
end $$;

revoke all on all functions in schema stg_notion from public, anon, authenticated;
revoke all on all tables in schema stg_notion from public, anon, authenticated;
