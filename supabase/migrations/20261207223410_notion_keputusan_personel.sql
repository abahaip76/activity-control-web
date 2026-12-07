-- Keputusan personel Abah, 8 Desember 2026:
-- 1. Baris Person yang bukan staf (ACG, Citilink, Production x2, TFP, Syerli, Mas Dhany) dilewati dulu.
-- 2. "Fauzan" digabung ke "M Fauzan Hernowo".
-- 3. Ejaan nama Hafid mengikuti Notion: Hafid Pradhitya Jenie.
-- 4. MANTEL digabung ke data utama (dikerjakan di tahap transform project/task/notes).
-- Tambahan: pembuat halaman Notion ikut disimpan di staging.

-- Halaman Notion yang sengaja tidak dimigrasikan
create table stg_notion.page_skip (
  source   text not null,
  page_id  text not null,
  note     text,
  primary key (source, page_id)
);
alter table stg_notion.page_skip enable row level security;

alter table stg_notion.pages add column created_by text;

create or replace function stg_notion.person_excluded(p_page_id text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from stg_notion.person_merge m where m.from_notion_id = p_page_id)
      or exists (select 1 from stg_notion.page_skip s where s.source = 'person' and s.page_id = p_page_id)
$$;

insert into stg_notion.page_skip (source, page_id, note) values
  ('person', '36037c0a-5c48-8033-9ac5-c20ea6f81a95', 'ACG, bukan staf'),
  ('person', '34d37c0a-5c48-80bb-941b-fc354ae6e858', 'Citilink, bukan staf'),
  ('person', '34237c0a-5c48-8072-a8dc-fbcd0f02c402', 'Production, bukan staf'),
  ('person', '34237c0a-5c48-8043-91f4-e853d7ea5098', 'Production, bukan staf'),
  ('person', '34d37c0a-5c48-80ec-bdc4-eb6e839153a0', 'TFP, bukan staf'),
  ('person', '33d37c0a-5c48-80f7-a665-c9d9a73c3a12', 'Syerli, dilewati dulu'),
  ('person', '33e37c0a-5c48-8096-afea-ef2147d749fa', 'Mas Dhany, dilewati dulu');

insert into stg_notion.person_merge (from_notion_id, into_notion_id, note) values
  ('33e37c0a-5c48-80f5-9379-fbd5cbbc69da', '2fc37c0a-5c48-8014-9a55-ff63ff7b3768', 'Fauzan = M Fauzan Hernowo');

update public.personnel set full_name = 'Hafid Pradhitya Jenie'
where lower(office_email) = 'hafid@gmf-aeroasia.co.id' and full_name = 'Hafid Praditya Jenie';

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
    where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id) and c is not null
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
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id)
    and per.notion_id is null
    and lower(trim(per.full_name)) = lower(trim(stg_notion.p_text(p.properties, 'Full Name')))
    and not exists (select 1 from public.personnel x where x.notion_id = p.page_id);

  -- 3. Sisipkan atau perbarui personel
  with src as (
    select p.page_id,
           coalesce(stg_notion.p_text(p.properties, 'Full Name'), '(tanpa nama)') as full_name,
           stg_notion.p_text(p.properties, 'Nick Name') as nick_name,
           stg_notion.p_text(p.properties, 'Nopeg') as nopeg,
           upper(stg_notion.p_text(p.properties, 'Department')) as dept,
           upper(stg_notion.p_text(p.properties, 'Division')) as division
    from stg_notion.pages p
    where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id)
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
    where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id)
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
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id)
    and not exists (select 1 from public.unit_assignments ua
                    where ua.personnel_id = per.id and ua.org_unit_id = u.id);
  get diagnostics n = row_count;
  step := 'penugasan unit baru'; affected := n; return next;

  -- 5. Akun Notion (properti Account) ke personel, untuk properti bertipe person di database lain
  insert into public.notion_person_map (notion_user_id, personnel_id)
  select distinct on (acc) acc, stg_notion.personnel_id(p.page_id)
  from stg_notion.pages p, lateral unnest(stg_notion.p_people(p.properties, 'Account')) acc
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id)
    and stg_notion.personnel_id(p.page_id) is not null
  on conflict (notion_user_id) do update set personnel_id = excluded.personnel_id;
  get diagnostics n = row_count;
  step := 'akun Notion dipetakan'; affected := n; return next;
end $$;


create or replace function stg_notion.validation_report()
returns table (pemeriksaan text, notion integer, aplikasi integer, status text, rincian text)
language plpgsql stable set search_path = '' as $$
declare
  a integer; b integer; d text;
begin
  select count(*) into a from stg_notion.pages p
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id);
  select count(*) into b from public.personnel per
  where exists (select 1 from stg_notion.pages p where p.source = 'person' and p.page_id = per.notion_id);
  pemeriksaan := 'Personel'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(distinct upper(c)) into a
  from stg_notion.pages p,
       lateral unnest(array[stg_notion.p_text(p.properties, 'Division'), stg_notion.p_text(p.properties, 'Department')]) c
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id) and c is not null;
  select count(*), string_agg(u.code || ' (' || u.level || coalesce(', induk ' || par.code, '') || ')', '; ' order by u.code)
    into b, d
  from public.org_units u left join public.org_units par on par.id = u.parent_id;
  pemeriksaan := 'Unit organisasi'; notion := a; aplikasi := b;
  status := case when a <= b then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*) into a from stg_notion.pages p
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id) and stg_notion.person_unit_code(p.properties) is not null;
  select count(distinct ua.personnel_id) into b
  from public.unit_assignments ua join public.personnel per on per.id = ua.personnel_id
  where per.notion_id is not null;
  pemeriksaan := 'Personel dengan unit'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(stg_notion.p_text(p.properties, 'Full Name'), ', ' order by 1)
    into a, d
  from stg_notion.pages p
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id) and stg_notion.person_unit_code(p.properties) is null;
  pemeriksaan := 'Personel tanpa unit (mungkin bukan orang)'; notion := a; aplikasi := null;
  status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(*), string_agg(nm || ' x' || c, ', ') into a, d
  from (select lower(stg_notion.p_text(p.properties, 'Full Name')) nm, count(*) c
        from stg_notion.pages p
        where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id)
        group by 1 having count(*) > 1) x;
  pemeriksaan := 'Nama personel ganda'; notion := a; aplikasi := null;
  status := case when a = 0 then 'OK' else 'CEK' end; rincian := d; return next;

  select count(distinct acc) into a
  from stg_notion.pages p, lateral unnest(stg_notion.p_people(p.properties, 'Account')) acc
  where p.source = 'person' and not p.archived and not stg_notion.person_excluded(p.page_id);
  select count(*) into b from public.notion_person_map;
  pemeriksaan := 'Akun Notion terpetakan'; notion := a; aplikasi := b;
  status := case when a = b then 'OK' else 'CEK' end; rincian := null; return next;

  select count(*), string_agg(per.full_name, ', ' order by per.full_name) into a, d
  from public.personnel per where per.office_email is null and per.is_active;
  pemeriksaan := 'Personel tanpa email kantor'; notion := null; aplikasi := a;
  status := case when a = 0 then 'OK' else 'INFO' end; rincian := d; return next;

  select count(*), string_agg(coalesce(stg_notion.p_text(p.properties, 'Full Name'), p.page_id) || coalesce(' (' || s.note || ')', ''), ', ')
    into a, d
  from stg_notion.page_skip s join stg_notion.pages p on p.page_id = s.page_id and p.source = s.source
  where s.source = 'person';
  pemeriksaan := 'Personel dilewati (keputusan)'; notion := a; aplikasi := null;
  status := 'INFO'; rincian := d; return next;

  select count(*), string_agg(coalesce(stg_notion.p_text(f.properties, 'Full Name'), m.from_notion_id) || ' -> ' || coalesce(stg_notion.p_text(t.properties, 'Full Name'), m.into_notion_id), ', ')
    into a, d
  from stg_notion.person_merge m
  left join stg_notion.pages f on f.page_id = m.from_notion_id and f.source = 'person'
  left join stg_notion.pages t on t.page_id = m.into_notion_id and t.source = 'person';
  pemeriksaan := 'Personel digabung (keputusan)'; notion := a; aplikasi := null;
  status := 'INFO'; rincian := d; return next;
end $$;


revoke all on all functions in schema stg_notion from public, anon, authenticated;
revoke all on all tables in schema stg_notion from public, anon, authenticated;
