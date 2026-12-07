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
  const n = await exportSource(client, 'ds1', (p) => out.push(p));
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

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
