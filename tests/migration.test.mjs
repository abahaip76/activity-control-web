// Uji pipeline migrasi Notion: ekspor (dengan API tiruan) dan transform personel/unit di PGlite.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import { makeClient, exportSource } from '../migration/export.mjs';

const MIG = process.argv[2] || '../supabase/migrations';
let pass = 0, fail = 0;
const ok = (c, label, extra = '') => { if (c) { pass++; console.log('  ok  ', label); } else { fail++; console.log('  FAIL', label, extra); } };

// ---------------- Ekspor dengan API Notion tiruan ----------------
console.log('# Ekspor');
{
  const calls = [];
  const pages = (ids) => ids.map((id) => ({
    id, created_time: '2025-01-01T00:00:00.000Z', last_edited_time: '2025-01-02T00:00:00.000Z', archived: false, url: `u/${id}`,
    properties: {
      Name: { id: 'title', type: 'title', title: [{ plain_text: `Halaman ${id}` }] },
      Task: id === 'p2'
        ? { id: 'rel1', type: 'relation', relation: [{ id: 't1' }], has_more: true }
        : { id: 'rel1', type: 'relation', relation: [], has_more: false },
    },
  }));
  const fakeFetch = async (url, opts) => {
    calls.push(`${opts.method} ${url.replace('https://api.notion.com/v1', '')}`);
    const json = (body, status = 200, headers = {}) => ({ ok: status < 400, status, headers: { get: (k) => headers[k] }, json: async () => body });
    if (url.endsWith('/query')) {
      const body = JSON.parse(opts.body);
      if (!body.start_cursor && !calls.some((c) => c === 'RATE')) { calls.push('RATE'); return json({}, 429, { 'retry-after': '0' }); }
      return body.start_cursor
        ? json({ results: pages(['p3']), has_more: false })
        : json({ results: pages(['p1', 'p2']), has_more: true, next_cursor: 'c2' });
    }
    if (url.includes('/properties/rel1')) {
      return url.includes('start_cursor')
        ? json({ results: [{ relation: { id: 't3' } }], has_more: false })
        : json({ results: [{ relation: { id: 't1' } }, { relation: { id: 't2' } }], has_more: true, next_cursor: 'r2' });
    }
    return json({ code: 'x', message: 'tak dikenal' }, 404);
  };
  const client = makeClient('token', fakeFetch, async () => {});
  const out = [];
  const n = await exportSource(client, 'ds1', (p) => out.push(p), ['Task']);
  ok(n === 3 && out.map((p) => p.id).join() === 'p1,p2,p3', 'Semua halaman terambil lintas halaman hasil');
  ok(out[1].properties.Task.relation.map((r) => r.id).join() === 't1,t2,t3', 'Relasi panjang dilengkapi dari endpoint properti');
  ok(calls.includes('RATE'), 'Respons 429 dicoba ulang');
}

// ---------------- Transform di PGlite ----------------
const db = new PGlite();
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
`);
for (const f of fs.readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort()) {
  try { await db.exec(fs.readFileSync(`${MIG}/${f}`, 'utf8').replace('create extension if not exists pgcrypto;', '')); }
  catch (e) { console.error('migrasi gagal', f, e.message); process.exit(2); }
}
await db.exec(fs.readFileSync(`${MIG}/../seed/master_admin.sql`, 'utf8'));

const person = (id, name, { nick, nopeg, dept, div, account, created = '2025-03-01T02:00:00.000Z', archived = false } = {}) => ({
  id, created_time: created, archived,
  properties: {
    'Full Name': { type: 'title', title: name ? [{ plain_text: name }] : [] },
    'Nick Name': { type: 'rich_text', rich_text: nick ? [{ plain_text: nick }] : [] },
    Nopeg: { type: 'rich_text', rich_text: nopeg ? [{ plain_text: nopeg }] : [] },
    Department: { type: 'rich_text', rich_text: dept ? [{ plain_text: dept }] : [] },
    Division: { type: 'rich_text', rich_text: div ? [{ plain_text: div }] : [] },
    Account: { type: 'people', people: account ? [{ object: 'user', id: account }] : [] },
  },
});
const rows = [
  person('99baf22d-672c-465a-b759-da7b6ae838a1', 'Arief Suwardiman', { nick: 'Arief', nopeg: '532975', dept: 'TEL-2', div: 'TEL', account: '123bbb7c-c836-4baa-8a42-bf63940bfc23' }),
  person('22d37c0a-5c48-8028-8394-d91467509ebd', 'Hafid Pradhitya Jenie', { nick: 'Hafid', dept: 'TEL-1', div: 'TEL', account: 'a86732e4-c07a-4b4a-bb8d-9f957fc10368' }),
  person('n-viona', 'Viona Nauvalisya', { nick: 'Viona', dept: 'TEL', div: 'TEL', account: 'u-viona' }),
  person('n-diki', 'Diki Hartanto', { dept: 'TE', div: 'TE' }),
  person('n-yudi', 'Yudi Anom P', { nopeg: '581334', dept: 'TEL-1', div: 'TEL' }),
  person('n-arsha', 'Arsha Dwiparizka Chandranegara', { dept: 'tea-1', div: 'TEA' }),
  person('n-mahan', 'Mahan Mahendar Puspito', { dept: 'TFC-3', div: 'TFC' }),
  person('n-andrew', 'Andrew Christian L', { nopeg: '583278', div: 'GA' }),
  person('n-prod1', 'Production'),
  person('n-prod2', 'Production'),
  person('n-fauzan', 'Fauzan'),
  person('n-oza', 'M Fauzan Hernowo', { nick: 'Oza', dept: 'TEL-1', div: 'TEL' }),
  person('n-old', 'Sudah Dihapus', { dept: 'TEL-2', div: 'TEL', archived: true }),
  person('n-dupnopeg', 'Nopeg Kembar', { nopeg: '581334', dept: 'TEL-2', div: 'TEL' }),
  person('n-acg', 'ACG'),
];
for (const r of rows) {
  await db.query(`insert into stg_notion.pages (source, page_id, created_time, archived, properties) values ('person', $1, $2, $3, $4)`,
    [r.id, r.created_time, r.archived, JSON.stringify(r.properties)]);
}

await db.exec(`insert into stg_notion.page_skip values ('person','n-acg','bukan staf')`);

console.log('\n# Fungsi baca properti');
const pr = (await db.query(`select stg_notion.p_text(properties,'Full Name') n, stg_notion.p_people(properties,'Account') a,
  stg_notion.p_text(properties,'Department') d, stg_notion.p_text(properties,'Nick Name') k from stg_notion.pages where page_id='n-diki'`)).rows[0];
ok(pr.n === 'Diki Hartanto' && pr.d === 'TE' && pr.k === null && Array.isArray(pr.a) && pr.a.length === 0, 'Teks, teks kosong dan people terbaca benar', JSON.stringify(pr));
const pv = (await db.query(`select stg_notion.p_num('{"x":{"type":"formula","formula":{"type":"number","number":0.75}}}'::jsonb,'x') a,
  stg_notion.p_date_start('{"d":{"type":"date","date":{"start":"2025-02-03","end":"2025-02-05"}}}'::jsonb,'d') b,
  stg_notion.p_multi('{"m":{"type":"multi_select","multi_select":[{"name":"A"},{"name":"B"}]}}'::jsonb,'m') c,
  stg_notion.p_rel('{"r":{"type":"relation","relation":[{"id":"x1"}]}}'::jsonb,'r') d,
  stg_notion.p_text('{"s":{"type":"status","status":{"name":"Done"}}}'::jsonb,'s') e,
  stg_notion.p_bool('{"c":{"type":"checkbox","checkbox":true}}'::jsonb,'c') f`)).rows[0];
ok(Number(pv.a) === 0.75 && pv.b === '2025-02-03' && pv.c.join() === 'A,B' && pv.d.join() === 'x1' && pv.e === 'Done' && pv.f === true,
  'Formula, tanggal, multi-select, relasi, status dan checkbox terbaca benar', JSON.stringify(pv));

console.log('\n# Transform personel dan unit');
const run1 = (await db.query('select * from stg_notion.transform_all()')).rows;
console.log('   ', run1.map((r) => `${r.step}=${r.affected}`).join(', '));
const units = Object.fromEntries((await db.query(`select u.code, u.level, p.code parent from org_units u left join org_units p on p.id=u.parent_id`)).rows.map((r) => [r.code, r]));
ok(units.TE?.level === 'group' && units.TE.parent === null, 'TE menjadi group');
ok(units.TEL?.level === 'division' && units.TEL.parent === 'TE', 'TEL menjadi division di bawah TE');
ok(units['TEL-2']?.level === 'department' && units['TEL-2'].parent === 'TEL', 'TEL-2 menjadi department di bawah TEL');
ok(units['TEA-1']?.parent === 'TEA' && units.TEA?.parent === 'TE', 'Kode huruf kecil dinormalkan (tea-1 → TEA-1)');
ok(units.TFC?.level === 'division' && units.TFC.parent === null && units['TFC-3']?.parent === 'TFC', 'Division di luar TE tanpa group induk tetap dibuat');
ok(units.GA?.level === 'group', 'GA menjadi group');

const arief = (await db.query(`select * from personnel where office_email='arief.s@gmf-aeroasia.co.id'`)).rows;
ok(arief.length === 1 && arief[0].notion_id === '99baf22d-672c-465a-b759-da7b6ae838a1' && arief[0].nopeg === '532975' && arief[0].nick_name === 'Arief',
  'Master Admin Arief tertaut ke halaman Notion-nya, tidak dibuat ganda', JSON.stringify(arief));
const hafid = (await db.query(`select * from personnel where office_email='hafid@gmf-aeroasia.co.id'`)).rows;
ok(hafid.length === 1 && hafid[0].notion_id === '22d37c0a-5c48-8028-8394-d91467509ebd' && hafid[0].full_name === 'Hafid Pradhitya Jenie',
  'Hafid tertaut lewat email kantor dengan ejaan nama mengikuti Notion');
const adminCount = (await db.query(`select count(*)::int n from access_assignments where role='master_admin'`)).rows[0].n;
ok(adminCount === 2, 'Penugasan Master Admin tetap utuh');
ok((await db.query(`select count(*)::int n from personnel`)).rows[0].n === 13, 'Personel: 13 halaman aktif, yang diarsipkan tidak ikut');
ok((await db.query(`select count(*)::int n from personnel where notion_id='n-old'`)).rows[0].n === 0, 'Halaman yang diarsipkan dilewati');
ok((await db.query(`select count(*)::int n from personnel where notion_id='n-acg'`)).rows[0].n === 0, 'Halaman yang diputuskan dilewati (ACG) tidak dibuat');
const kembar = (await db.query(`select nopeg from personnel where notion_id in ('n-yudi','n-dupnopeg') order by notion_id`)).rows;
ok(kembar.every((r) => r.nopeg === null), 'Nopeg yang dipakai dua orang di Notion tidak dipaksakan (dikosongkan untuk dicek)', JSON.stringify(kembar));
const ua = (await db.query(`select u.code from unit_assignments a join personnel p on p.id=a.personnel_id join org_units u on u.id=a.org_unit_id where p.notion_id='n-viona'`)).rows;
ok(ua.length === 1 && ua[0].code === 'TEL', 'Viona ditugaskan ke unit TEL (Department sama dengan Division)');
const ariefUnit = (await db.query(`select u.code, a.valid_from::text from unit_assignments a join org_units u on u.id=a.org_unit_id where a.personnel_id='${arief[0].id}'`)).rows;
ok(ariefUnit.length === 1 && ariefUnit[0].code === 'TEL-2' && ariefUnit[0].valid_from === '2025-03-01', 'Arief di TEL-2, berlaku sejak halaman Notion dibuat');
ok((await db.query(`select count(*)::int n from notion_person_map`)).rows[0].n === 3, 'Tiga akun Notion dipetakan ke personel');
ok((await db.query(`select count(*)::int n from notification_outbox`)).rows[0].n === 0, 'Tidak ada notifikasi dibuat selama migrasi');

console.log('\n# Diulang (rehearsal kedua)');
await db.query('select * from stg_notion.transform_all()');
ok((await db.query(`select count(*)::int n from personnel`)).rows[0].n === 13, 'Transform kedua tidak membuat personel ganda');
ok((await db.query(`select count(*)::int n from unit_assignments`)).rows[0].n === 10, 'Transform kedua tidak membuat penugasan ganda');
ok((await db.query(`select count(*)::int n from org_units`)).rows[0].n === 9, 'Transform kedua tidak membuat unit ganda');

console.log('\n# Penggabungan personel ganda');
await db.exec(`insert into stg_notion.person_merge values ('n-prod2','n-prod1','Production ganda'), ('n-fauzan','n-oza','Fauzan = M Fauzan Hernowo')`);
// Simulasikan rehearsal ulang dari database bersih untuk personel yang digabung
await db.exec(`delete from personnel where notion_id in ('n-prod2','n-fauzan')`);
await db.query('select * from stg_notion.transform_all()');
ok((await db.query(`select count(*)::int n from personnel where notion_id in ('n-prod2','n-fauzan')`)).rows[0].n === 0, 'Halaman yang digabung tidak dibuat ulang');
const target = (await db.query(`select stg_notion.personnel_id('n-fauzan') = (select id from personnel where notion_id='n-oza') ok`)).rows[0].ok;
ok(target === true, 'Rujukan ke halaman yang digabung diarahkan ke personel tujuan');

console.log('\n# Tahap 2: master data, project, task, Management Task');
const T = (v) => ({ type: 'title', title: v ? [{ plain_text: v }] : [] });
const R = (v) => ({ type: 'rich_text', rich_text: v ? [{ plain_text: v }] : [] });
const S = (v) => ({ type: 'select', select: v ? { name: v } : null });
const ST = (v) => ({ type: 'status', status: v ? { name: v } : null });
const N = (v) => ({ type: 'number', number: v ?? null });
const D = (start, end = null) => ({ type: 'date', date: start ? { start, end } : null });
const REL = (...ids) => ({ type: 'relation', relation: ids.map((id) => ({ id })), has_more: false });
const PPL = (...ids) => ({ type: 'people', people: ids.map((id) => ({ object: 'user', id })) });
const MS = (...v) => ({ type: 'multi_select', multi_select: v.map((name) => ({ name })) });
const CB = (v) => ({ type: 'checkbox', checkbox: v });
const F = (v) => ({ type: 'formula', formula: { type: 'number', number: v } });
const RU = (v) => ({ type: 'rollup', rollup: { type: 'number', number: v } });
async function page(source, id, props, createdBy = null, created = '2025-05-01T01:00:00.000Z') {
  await db.query(`insert into stg_notion.pages (source, page_id, created_time, created_by, properties) values ($1,$2,$3,$4,$5)
                  on conflict (source, page_id) do update set properties = excluded.properties`,
    [source, id, created, createdBy, JSON.stringify(props)]);
}
await page('customer', 'c-gia', { 'Customer Name': T('Garuda Indonesia'), 'Customer Code': R('GIA') });
await page('category', 'k-phin', { 'Category Name': T('Phase In'), Weight: N(0.3), 'Standard MH': N(120), 'Standard TAT (days)': N(30) });
await page('project', 'p-1', {
  'Project Name': T('Phase In PK-GUK'), 'Project Description': R('Delivery MSN 41357'),
  Customers: REL('c-gia'), Category: REL('k-phin'), 'PIC Project': REL('99baf22d-672c-465a-b759-da7b6ae838a1'),
  'Members - Project': REL('n-yudi', '99baf22d-672c-465a-b759-da7b6ae838a1', 'n-acg'),
  'Project Status': ST('In progress'), Priority: S('High'), 'Plan Date': D('2025-05-01', '2025-06-30'),
  'Actual Start Date': D('2025-05-02T08:00:00.000+07:00'), 'Progress Type': S('Weighed Task'), Effort: N(0.25),
  'Billing Status': ST('Not Started'), 'Estimated Revenue': N(15000), 'MH Rate': N(45), 'Standar MH ': N(120),
  'TAT Compliance': S('Comply'), 'Pre Requisite': S('Completed'), Archive: CB(false),
  'Number of Tasks': RU(4), Progress: F(0.625),
}, '123bbb7c-c836-4baa-8a42-bf63940bfc23');
await page('project', 'p-2', {
  'Project Name': T('Tanpa PM'), 'Project Status': ST('Status Aneh'), 'Progress Type': S('Manual'),
  '% Progress (Manual)': N(1.4), 'Billing Status': ST('Billed'), 'Number of Tasks': RU(1), Progress: F(1),
}, 'u-viona');
await page('task', 't-1', { 'Task Name': T('Records review'), 'Project Relation': REL('p-1'), 'Task Status': ST('Done'),
  Priority: S('Urgent !!'), 'PIC _Task': REL('n-yudi'), 'Task Date': D('2025-05-05'), 'Task Weight': N(2), 'Task Progress': N(1),
  'REG/MSN/ESN': S('41357'), UIC: MS('TEL-2'), Stages: MS('02. Document Review'), Scheduled: CB(true) }, '123bbb7c-c836-4baa-8a42-bf63940bfc23');
await page('task', 't-2', { 'Task Name': T('AD/SB'), 'Project Relation': REL('p-1'), 'Task Status': ST('In Progress'),
  'PIC _Task': REL('n-acg'), 'Parent-task': REL('t-1'), 'Parent item': REL('t-3'), 'Task Weight': N(1), 'Task Progress': N(0.5),
  'Blocked by': REL('t-1'), 'REG/MSN/ESN': S('General'), 'Time Blocking': D('2025-05-06T09:00:00.000+07:00', '2025-05-06T11:00:00.000+07:00') });
await page('task', 't-3', { 'Task Name': T('LLP'), 'Project Relation': REL('p-1'), 'Task Status': ST('Not started'), 'Task Weight': N(1), 'Task Progress': N(0), 'Blocking': REL('t-2') });
await page('task', 't-4', { 'Task Name': T('Beda project'), 'Project Relation': REL('p-1'), 'Parent-task': REL('t-5'), 'Task Weight': N(0) });
await page('task', 't-5', { 'Task Name': T('Di project 2'), 'Project Relation': REL('p-2') });
await page('task', 't-6', { 'Task Name': T('Tanpa project') });
await page('task', 't-7', { 'Task Name': T('Siklus A'), 'Project Relation': REL('p-2'), 'Parent-task': REL('t-8') });
await page('task', 't-8', { 'Task Name': T('Siklus B'), 'Project Relation': REL('p-2'), 'Parent-task': REL('t-7') });
await page('management_assignment', 'a-1', { Assignment: T('Review KPI TEL'), Assignee: PPL('123bbb7c-c836-4baa-8a42-bf63940bfc23'),
  Status: ST('In progress'), Priority: S('High'), 'Plan Date ': D('2025-06-01'), Tags: MS('SAG') }, 'u-viona');
await page('management_assignment', 'a-2', { Assignment: T('Sub penugasan'), Assignee: PPL('a86732e4-c07a-4b4a-bb8d-9f957fc10368', 'u-viona'),
  Status: ST('Done'), 'Parent task': REL('a-1') }, 'u-viona');
await page('management_assignment', 'a-3', { Assignment: T('Tanpa assignee'), Assignee: PPL(), Status: ST('Not started') }, 'u-viona');

const run2 = (await db.query('select * from stg_notion.transform_all()')).rows;
console.log('   ', run2.map((r) => `${r.step}=${r.affected}`).join(', '));
const w1 = (await db.query(`select w.*, u.code unit, c.name cust, k.name cat, p.full_name pm from work_items w
  left join org_units u on u.id=w.org_unit_id left join customers c on c.id=w.customer_id
  left join categories k on k.id=w.category_id left join personnel p on p.id=w.pm_id where w.notion_id='p-1'`)).rows[0];
ok(w1 && w1.name === 'Phase In PK-GUK' && w1.cust === 'Garuda Indonesia' && w1.cat === 'Phase In' && w1.pm === 'Arief Suwardiman',
  'Project terbentuk dengan customer, kategori dan PM', JSON.stringify(w1 && { cust: w1.cust, cat: w1.cat, pm: w1.pm }));
ok(w1.unit === 'TEL-2', 'Unit project mengikuti unit PM (TEL-2)', w1.unit);
ok(w1.status === 'In progress' && w1.priority === 'High' && new Date(w1.plan_end).toISOString().startsWith('2025-06-30'), 'Status, prioritas dan rencana selesai terisi');
ok(new Date(w1.actual_start).toISOString().startsWith('2025-05-02') && Number(w1.effort) === 0.25 && w1.progress_type === 'weighted', 'Tanggal mulai aktual, effort dan tipe progress benar', JSON.stringify({ a: w1.actual_start, e: w1.effort }));
ok(w1.estimated_revenue === undefined && w1.mh_rate === undefined, 'Angka keuangan tidak lagi ada di work_items');
const fin = (await db.query(`select f.* from work_item_finance f join work_items w on w.id=f.work_item_id where w.notion_id='p-1'`)).rows[0];
ok(fin && fin.billing_status === 'Not started' && Number(fin.estimated_revenue) === 15000 && Number(fin.mh_rate) === 45, 'Keuangan pindah ke work_item_finance, "Not Started" dinormalkan', JSON.stringify(fin));
const w2 = (await db.query(`select w.*, u.code unit from work_items w join org_units u on u.id=w.org_unit_id where w.notion_id='p-2'`)).rows[0];
ok(w2.status === 'Not started' && w2.progress_type === 'manual' && Number(w2.manual_progress) === 1, 'Status tak dikenal jadi Not started; progress manual dibatasi 0..1');
ok(w2.unit === 'TEL', 'Project tanpa PM memakai unit pembuat halaman (Viona, TEL)', w2.unit);
const mem = (await db.query(`select p.full_name from work_item_members m join personnel p on p.id=m.personnel_id join work_items w on w.id=m.work_item_id where w.notion_id='p-1'`)).rows.map((r) => r.full_name);
ok(mem.length === 1 && mem[0] === 'Yudi Anom P', 'Anggota project: PM tidak dobel, personel yang dilewati tidak ikut', JSON.stringify(mem));

const tasks = Object.fromEntries((await db.query(`select t.notion_id, t.*, par.notion_id parent, a.code asset, p.full_name pic
  from tasks t left join tasks par on par.id=t.parent_id left join assets a on a.id=t.asset_id left join personnel p on p.id=t.pic_id`)).rows.map((r) => [r.notion_id, r]));
ok(tasks['t-1'].priority === 'Urgent' && tasks['t-1'].status === 'Done' && tasks['t-1'].pic === 'Yudi Anom P' && tasks['t-1'].asset === '41357' && tasks['t-1'].scheduled === true,
  'Task: prioritas "Urgent !!" dinormalkan, PIC, aset dan Scheduled terisi');
ok(tasks['t-1'].uic.join() === 'TEL-2' && tasks['t-1'].stages.join() === '02. Document Review', 'UIC dan Stages terbawa');
ok(tasks['t-2'].parent === 't-1', 'Parent-task bawaan Notion dipakai lebih dulu');
ok(tasks['t-2'].pic === null && tasks['t-2'].asset === null, 'PIC yang dilewati jadi kosong; REG "General" bukan aset');
ok(tasks['t-2'].time_block_start && new Date(tasks['t-2'].time_block_start).toISOString() === '2025-05-06T02:00:00.000Z', 'Time block bertanggal-jam dikonversi ke UTC');
ok(tasks['t-4'].parent === null, 'Parent di project lain tidak dipasang');
ok(tasks['t-6'].work_item_id === null, 'Task tanpa project tetap dimigrasikan');
ok([tasks['t-7'].parent, tasks['t-8'].parent].filter(Boolean).length === 1, 'Siklus parent diputus: hanya satu arah yang dipasang');
const deps = (await db.query(`select b1.notion_id a, b2.notion_id b from task_dependencies d join tasks b1 on b1.id=d.blocking_task_id join tasks b2 on b2.id=d.blocked_task_id order by 1,2`)).rows.map((r) => `${r.a}>${r.b}`);
ok(deps.join() === 't-1>t-2,t-3>t-2', 'Dependensi dari "Blocked by" dan "Blocking" tergabung tanpa ganda', deps.join());
const prog = (await db.query(`select v.progress from v_work_item_progress v join work_items w on w.id=v.work_item_id where w.notion_id='p-1'`)).rows[0].progress;
ok(Math.abs(Number(prog) - (2 * 1 + 1 * 0.5 + 1 * 0 + 0 * 0) / 4) < 1e-9, 'Progress project dihitung ulang dari bobot task', prog);

const mt = (await db.query(`select t.notion_id, t.status, t.progress, p.full_name pic, par.notion_id parent, w.name wi, w.type, u.code unit, w.pm_id
  from tasks t join work_items w on w.id=t.work_item_id join org_units u on u.id=w.org_unit_id
  left join personnel p on p.id=t.pic_id left join tasks par on par.id=t.parent_id where w.notion_id='management-task:TEL' order by 1`)).rows;
ok(mt.length === 3 && mt[0].wi === 'Management Task' && mt[0].type === 'routine' && mt[0].unit === 'TEL' && mt[0].pm_id === null,
  'Penugasan masuk work item rutin "Management Task" unit TEL tanpa PM');
ok(mt[0].pic === 'Arief Suwardiman' && mt[0].status === 'In Progress', 'Assignee (Department Head) menjadi PIC; status dinormalkan');
ok(mt[1].parent === 'a-1' && mt[1].pic === 'Hafid Pradhitya Jenie' && Number(mt[1].progress) === 1, 'Sub penugasan menjadi task turunan; Done = progress 100%');
ok(mt[2].pic === null, 'Penugasan tanpa Assignee tetap masuk, PIC kosong');
ok((await db.query(`select count(*)::int n from notification_outbox`)).rows[0].n === 0, 'Tidak ada notifikasi penugasan selama migrasi');
const iss = (await db.query(`select entity, severity, issue from stg_notion.issues order by id`)).rows;
ok(iss.some((i) => i.entity === 'task_parent' && i.issue.includes('berbeda')), 'Parent ganda (Parent-task vs Parent item) dicatat');
ok(iss.some((i) => i.entity === 'task_parent' && i.issue.includes('work item yang sama')), 'Parent beda project dicatat');
ok(iss.some((i) => i.entity === 'task_parent' && i.issue.includes('siklus')), 'Siklus parent dicatat');
ok(iss.some((i) => i.entity === 'management_task' && i.issue.includes('lebih dari satu') && i.severity === 'INFO'), 'Assignee ganda dicatat sebagai INFO');
ok(iss.some((i) => i.entity === 'management_task' && i.issue.includes('tanpa Assignee') && i.severity === 'CEK'), 'Penugasan tanpa Assignee dicatat untuk dicek');

await db.query('select * from stg_notion.transform_all()');
ok((await db.query(`select count(*)::int n from tasks`)).rows[0].n === 11, 'Transform diulang: task tidak ganda (8 task + 3 Management Task)');
ok((await db.query(`select count(*)::int n from work_items`)).rows[0].n === 3, 'Transform diulang: work item tidak ganda');
ok((await db.query(`select count(*)::int n from work_item_members`)).rows[0].n === 1, 'Transform diulang: anggota tidak ganda');
ok((await db.query(`select count(*)::int n from tasks t join tasks p on p.id=t.parent_id`)).rows[0].n === 3, 'Transform diulang: hierarki tetap sama');

// Anggota yang tidak ada lagi di Notion tidak dihapus otomatis, hanya dicatat
await db.query(`insert into work_item_members (work_item_id, personnel_id)
  select w.id, p.id from work_items w, personnel p where w.notion_id='p-1' and p.full_name='Hafid Pradhitya Jenie'`);
await db.query('select * from stg_notion.transform_all()');
ok((await db.query(`select count(*)::int n from work_item_members`)).rows[0].n === 2, 'Anggota di luar Notion tidak dihapus transform');
const lastIss = (await db.query(`select i.entity, i.issue from stg_notion.issues i
  where i.run_id = (select max(id) from stg_notion.runs where step='transform')`)).rows;
ok(lastIss.some((i) => i.entity === 'project_member' && i.issue.includes('Hafid')), 'Anggota yang tidak ada di Notion dicatat untuk dicek');
ok(lastIss.filter((i) => i.entity === 'management_task' && i.issue.includes('tanpa Assignee')).length === 1, 'Catatan transform tidak menumpuk di run terakhir');
await db.query(`delete from work_item_members m using personnel p where p.id=m.personnel_id and p.full_name='Hafid Pradhitya Jenie'`);
await db.query('select * from stg_notion.transform_all()');

console.log('\n# Laporan validasi');
const rep = (await db.query('select * from stg_notion.validation_report()')).rows;
for (const r of rep) console.log(`    ${r.status.padEnd(4)} ${r.pemeriksaan}: notion=${r.notion ?? '-'} app=${r.aplikasi ?? '-'}${r.rincian ? ' | ' + r.rincian.slice(0, 90) : ''}`);
const st = Object.fromEntries(rep.map((r) => [r.pemeriksaan, r.status]));
ok(st['Personel'] === 'OK', 'Jumlah personel cocok');
ok(st['Personel dengan unit'] === 'OK', 'Penugasan unit cocok');
ok(st['Akun Notion terpetakan'] === 'OK', 'Akun Notion cocok');
ok(st['Personel tanpa unit (mungkin bukan orang)'] === 'CEK', 'Baris tanpa unit (Production) dilaporkan untuk dicek');
ok(st['Personel tanpa email kantor'] === 'INFO', 'Personel tanpa email kantor dilaporkan');
ok(rep.find((r) => r.pemeriksaan === 'Personel dilewati (keputusan)')?.rincian?.includes('ACG'), 'Daftar personel yang dilewati ikut dilaporkan');
ok(rep.find((r) => r.pemeriksaan === 'Personel digabung (keputusan)')?.rincian?.includes('Fauzan -> M Fauzan Hernowo'), 'Daftar penggabungan ikut dilaporkan');
for (const k of ['Customer', 'Kategori', 'Project', 'Anggota project', 'Task', 'Management Task']) ok(st[k] === 'OK', `Laporan: ${k} cocok`, st[k]);
ok(st['Jumlah task per project beda'] === 'CEK', 'Laporan: beda jumlah task per project terdeteksi (p-2: Notion 1, app 3)');
ok(st['Progress project beda dari Notion'] === 'OK', 'Laporan: progress p-1 cocok dengan Notion (62,5%) dan p-2 manual 100%');

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
