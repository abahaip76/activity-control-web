// Uji RLS Fase 2 dengan PGlite. Menjalankan semua migrasi lalu skenario per peran.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';

const MIG = process.argv[2];
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, label, extra = '') => { if (c) { pass++; console.log('  ok  ', label); } else { fail++; console.log('  FAIL', label, extra); } };

// Tiruan lingkungan Supabase: schema auth, role API, hak tabel bawaan
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create schema storage; create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint); create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text); alter table storage.objects enable row level security;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`);
for (const f of fs.readdirSync(MIG).filter(f => f.endsWith('.sql')).sort()) {
  try { await db.exec(fs.readFileSync(`${MIG}/${f}`, 'utf8').replace('create extension if not exists pgcrypto;', '')); }
  catch (e) { console.error('migrasi gagal', f, e.message, e.where || ''); process.exit(2); }
  console.log('migrasi', f);
}

// ---------- data uji (sebagai superuser, seperti proses migrasi) ----------
const U = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
const P = (n) => `10000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
const users = { admin: 1, gh: 2, dvTEL: 3, dh2: 4, dh1: 5, pmA: 6, memA: 7, cross: 8, vpm: 9, x: 10 };
const uid = (k) => U(users[k]);
const pid = (k) => P(users[k]);
const OU = { TE: 'a0000000-0000-0000-0000-000000000001', TEL: 'a0000000-0000-0000-0000-000000000002', TEL1: 'a0000000-0000-0000-0000-000000000003', TEL2: 'a0000000-0000-0000-0000-000000000004', TX: 'a0000000-0000-0000-0000-000000000005', TXD: 'a0000000-0000-0000-0000-000000000006', TX1: 'a0000000-0000-0000-0000-000000000007' };
const WI = { A: 'b0000000-0000-0000-0000-00000000000a', B: 'b0000000-0000-0000-0000-00000000000b', C: 'b0000000-0000-0000-0000-00000000000c', D: 'b0000000-0000-0000-0000-00000000000d' };
const T = { a1: 'c0000000-0000-0000-0000-0000000000a1', a2: 'c0000000-0000-0000-0000-0000000000a2', c1: 'c0000000-0000-0000-0000-0000000000c1' };

await db.exec(`
insert into auth.users(id) select ('00000000-0000-0000-0000-0000000000' || lpad(g::text,2,'0'))::uuid from generate_series(1,10) g;
insert into org_units(id, code, name, level, parent_id) values
 ('${OU.TE}','TE','Group TE','group',null), ('${OU.TEL}','TEL','Divisi TEL','division','${OU.TE}'),
 ('${OU.TEL1}','TEL-1','Dept TEL-1','department','${OU.TEL}'), ('${OU.TEL2}','TEL-2','Dept TEL-2','department','${OU.TEL}'),
 ('${OU.TX}','TX','Group lain','group',null), ('${OU.TXD}','TXD','Divisi lain','division','${OU.TX}'),
 ('${OU.TX1}','TX-1','Dept lain','department','${OU.TXD}');
insert into personnel(id, full_name, office_email, user_id)
 select ('10000000-0000-0000-0000-0000000000' || lpad(g::text,2,'0'))::uuid, 'Orang ' || g, 'p' || g || '@example.com',
        ('00000000-0000-0000-0000-0000000000' || lpad(g::text,2,'0'))::uuid
 from generate_series(1,10) g;
insert into access_assignments(personnel_id, role, org_unit_id) values
 ('${pid('admin')}','master_admin',null),
 ('${pid('gh')}','group_head','${OU.TE}'),
 ('${pid('dvTEL')}','division_head','${OU.TEL}'),
 ('${pid('dh2')}','department_head','${OU.TEL2}'),
 ('${pid('dh1')}','department_head','${OU.TEL1}'),
 ('${pid('vpm')}','viewer','${OU.TEL}');
insert into unit_assignments(personnel_id, org_unit_id) values
 ('${pid('memA')}','${OU.TEL2}'), ('${pid('pmA')}','${OU.TEL2}'), ('${pid('cross')}','${OU.TEL1}'), ('${pid('x')}','${OU.TEL1}');
insert into work_items(id, name, org_unit_id, pm_id, effort) values
 ('${WI.A}','Project A','${OU.TEL2}','${pid('pmA')}',2),
 ('${WI.B}','Project B','${OU.TEL2}','${pid('dh2')}',1),
 ('${WI.C}','Project C','${OU.TX1}',null,1),
 ('${WI.D}','Project D','${OU.TEL1}','${pid('vpm')}',1);
insert into work_item_members(work_item_id, personnel_id, role) values
 ('${WI.A}','${pid('memA')}','member'), ('${WI.A}','${pid('cross')}','member');
insert into tasks(id, work_item_id, name, pic_id, weight) values
 ('${T.a1}','${WI.A}','Records review','${pid('memA')}',1),
 ('${T.a2}','${WI.A}','AD/SB review','${pid('pmA')}',1),
 ('${T.c1}','${WI.C}','Task C',null,1);
insert into billings(work_item_id, description) values ('${WI.A}','Billing A');
insert into work_item_finance(work_item_id, estimated_revenue, mh_rate) values ('${WI.A}', 15000, 45);
insert into pica(id, problem_description) values ('d0000000-0000-0000-0000-000000000001','PICA terkait A');
insert into pica_work_items values ('d0000000-0000-0000-0000-000000000001','${WI.A}');
delete from notification_outbox;
`);

// Jalankan sebagai pengguna tertentu dalam satu transaksi
async function as(who, sql) {
  const sub = who === 'anon' ? '' : uid(who);
  const role = who === 'anon' ? 'anon' : 'authenticated';
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true)`, [sub, role]);
    await db.exec(`set local role ${role}`);
    const r = await db.query(sql);
    await db.exec('commit');
    return { rows: r.rows, count: r.affectedRows ?? r.rows.length };
  } catch (e) {
    await db.exec('rollback');
    return { error: e.message };
  }
}
const names = (r) => (r.rows || []).map(x => x.name).sort().join(',');
const denied = (r) => !!r.error || r.count === 0;

console.log('\n# Baca work item sesuai cakupan');
ok(names(await as('memA', 'select name from work_items')) === 'Project A', 'Member A hanya melihat Project A');
ok(names(await as('cross', 'select name from work_items')) === 'Project A', 'Anggota lintas unit TEL-1 hanya melihat project yang diikuti');
ok(names(await as('dh1', 'select name from work_items')) === 'Project D', 'Dept Head TEL-1 tidak melihat project TEL-2');
ok(names(await as('dh2', 'select name from work_items')) === 'Project A,Project B', 'Dept Head TEL-2 melihat project TEL-2');
ok(names(await as('dvTEL', 'select name from work_items')) === 'Project A,Project B,Project D', 'Division Head TEL melihat department turunannya, bukan group lain');
ok(names(await as('gh', 'select name from work_items')) === 'Project A,Project B,Project D', 'Group Head TE tidak melihat group lain');
ok(names(await as('admin', 'select name from work_items')) === 'Project A,Project B,Project C,Project D', 'Master Admin membaca seluruh pekerjaan');
ok(names(await as('x', 'select name from work_items')) === '', 'Personel tanpa penugasan tidak melihat apa pun');
ok(names(await as('anon', 'select name from work_items')) === '', 'Pengunjung tanpa login tidak melihat apa pun');
ok((await as('memA', `select * from tasks where id='${T.c1}'`)).rows.length === 0, 'Member A tidak bisa membaca task Project C lewat ID langsung');

console.log('\n# Edit work item');
ok(denied(await as('vpm', `update work_items set name='X' where id='${WI.A}'`)), 'Viewer TEL + PM D tidak bisa edit Project A');
ok((await as('vpm', `update work_items set name='Project D' where id='${WI.D}'`)).count === 1, 'PM D bisa edit project sendiri');
ok((await as('pmA', `update work_items set description='ok' where id='${WI.A}'`)).count === 1, 'PM A bisa edit Project A');
ok(!!(await as('pmA', `update work_items set effort=5 where id='${WI.A}'`)).error, 'PM A tidak bisa ubah Effort');
ok(!!(await as('pmA', `update work_items set pm_id='${pid('memA')}' where id='${WI.A}'`)).error, 'PM A tidak bisa mengganti PM');
ok((await as('dh2', `update work_items set effort=3 where id='${WI.A}'`)).count === 1, 'Dept Head TEL-2 bisa ubah Effort Project A');
ok(!!(await as('dh2', `update work_items set org_unit_id='${OU.TEL1}' where id='${WI.A}'`)).error, 'Dept Head TEL-2 tidak bisa memindah project ke TEL-1');
ok(denied(await as('admin', `update work_items set name='X' where id='${WI.A}'`)), 'Master Admin tanpa role bisnis tidak bisa edit project');
ok(denied(await as('pmA', `insert into work_items(name, org_unit_id) values ('Baru','${OU.TEL2}')`)), 'PM tidak bisa membuat project');
ok((await as('dh2', `insert into work_items(name, org_unit_id) values ('Baru','${OU.TEL2}')`)).count === 1, 'Dept Head bisa membuat project di unitnya');
ok(denied(await as('dh2', `insert into work_items(name, org_unit_id) values ('Baru','${OU.TEL1}')`)), 'Dept Head tidak bisa membuat project di unit lain');
ok(denied(await as('dh2', `delete from work_items where id='${WI.B}'`)), 'Hapus project tidak dibuka');

console.log('\n# Task dan PIC');
ok((await as('pmA', `insert into tasks(work_item_id, name, pic_id) values ('${WI.A}','Task baru','${pid('memA')}')`)).count === 1, 'PM A membuat task dengan PIC Member A');
ok(denied(await as('memA', `insert into tasks(work_item_id, name) values ('${WI.A}','Task langsung')`)), 'Member tidak bisa membuat task langsung');
ok((await as('memA', `update tasks set status='In Progress', progress=0.5 where id='${T.a1}'`)).count === 1, 'PIC bisa update status dan progress task sendiri');
ok(!!(await as('memA', `update tasks set name='ganti' where id='${T.a1}'`)).error, 'PIC tidak bisa mengganti nama task');
ok(!!(await as('memA', `update tasks set weight=9 where id='${T.a1}'`)).error, 'PIC tidak bisa mengubah bobot');
ok(denied(await as('memA', `update tasks set progress=1 where id='${T.a2}'`)), 'Member tidak bisa update task orang lain');
ok((await as('dh2', `update tasks set progress=0.7 where id='${T.a1}'`)).count === 1, 'Dept Head bisa mengoreksi progress');
const outbox = await as('memA', 'select event from notification_outbox');
ok(outbox.rows.length === 1 && outbox.rows[0].event === 'task_pic_assigned', 'Member A hanya melihat notifikasi miliknya', JSON.stringify(outbox));
ok((await as('pmA', 'select * from notification_outbox')).rows.length === 0, 'PM A tidak melihat notifikasi orang lain');

console.log('\n# Usulan task dan approval');
const req = await as('memA', `insert into task_requests(work_item_id, proposed_name, proposed_pic_id, proposed_weight, status) values ('${WI.A}','Usulan member','${pid('memA')}',1,'submitted') returning id, version, requested_by`);
ok(!req.error && req.rows[0].requested_by === pid('memA'), 'Member mengajukan usulan task', JSON.stringify(req));
const reqId = req.rows?.[0]?.id;
ok(denied(await as('x', `insert into task_requests(work_item_id, proposed_name) values ('${WI.A}','Bukan anggota')`)), 'Bukan anggota tidak bisa mengajukan');
ok(denied(await as('vpm', `insert into task_requests(work_item_id, proposed_name) values ('${WI.A}','Viewer')`)), 'Viewer tidak bisa mengajukan');
ok(denied(await as('memA', `update task_requests set proposed_name='diam-diam' where id='${reqId}'`)), 'Usulan yang sudah diajukan tidak bisa diubah pemohon');
ok(denied(await as('memA', `update task_requests set status='approved' where id='${reqId}'`)), 'Pemohon tidak bisa menyetujui lewat update');
ok(!!(await as('memA', `select review_task_request('${reqId}','approve')`)).error, 'Member tidak bisa approve lewat RPC');
ok((await as('dh1', `select * from task_requests`)).rows.length === 0, 'Dept Head TEL-1 tidak melihat usulan TEL-2');
ok(!!(await as('pmA', `select review_task_request('${reqId}','return','')`)).error, 'Kembalikan tanpa alasan ditolak');
ok(!(await as('pmA', `select review_task_request('${reqId}','return','Tambahkan target')`)).error, 'PM mengembalikan usulan dengan alasan');
const resub = await as('memA', `update task_requests set proposed_task_end='2027-01-31', status='submitted' where id='${reqId}' returning version`);
ok(resub.rows?.[0]?.version === 2, 'Revisi dan ajukan ulang menaikkan versi', JSON.stringify(resub));
const appr = await as('dh2', `select (review_task_request('${reqId}','approve')).created_task_id as t`);
ok(!appr.error && appr.rows[0].t, 'Dept Head menyetujui, task operasional dibuat', JSON.stringify(appr));
ok(!!(await as('pmA', `select review_task_request('${reqId}','approve')`)).error, 'Persetujuan kedua ditolak (tepat satu task)');
const made = await as('pmA', `select count(*)::int n from tasks where name='Usulan member'`);
ok(made.rows[0].n === 1, 'Hanya satu task tercipta dari usulan');
const own = await as('pmA', `insert into task_requests(work_item_id, proposed_name, status) values ('${WI.A}','Usulan PM','submitted') returning id`);
ok(!!(await as('pmA', `select review_task_request('${own.rows[0].id}','approve')`)).error, 'PM tidak bisa menyetujui usulan sendiri');

console.log('\n# Timer dan koreksi waktu');
const t1 = await as('memA', `insert into time_logs(task_id, started_at) values ('${T.a1}', now()) returning id`);
ok(!t1.error, 'PIC memulai timer', JSON.stringify(t1));
ok(!!(await as('memA', `insert into time_logs(task_id, started_at) values ('${T.a1}', now())`)).error, 'Tidak bisa dua timer berjalan');
ok(!!(await as('memA', `insert into time_logs(task_id, started_at) values ('${T.a1}', now() - interval '2 hours')`)).error, 'Timer tidak bisa dimundurkan');
ok(denied(await as('memA', `insert into time_logs(task_id, started_at) values ('${T.a2}', now())`)), 'Bukan PIC tidak bisa menjalankan timer');
await as('memA', `insert into time_logs(task_id, personnel_id, started_at) values ('${T.a1}','${pid('pmA')}', now())`);
const forged = await as('pmA', `select count(*)::int n from time_logs where personnel_id='${pid('pmA')}'`);
ok(forged.rows[0].n === 0, 'Tidak ada log atas nama PM yang tercipta');
ok(!(await as('memA', `update time_logs set ended_at=now() where id='${t1.rows[0].id}'`)).error, 'PIC menghentikan timer');
ok(denied(await as('memA', `update time_logs set started_at=now()-interval '5 hours' where id='${t1.rows[0].id}'`)), 'Catatan selesai tidak bisa diubah langsung');
ok(!!(await as('memA', `insert into time_logs(task_id, source, started_at, ended_at) values ('${T.a1}','manual', now()-interval '5 hours', now()-interval '4 hours')`)).error, 'Catatan manual tanpa alasan ditolak');
const man = await as('memA', `insert into time_logs(task_id, source, manual_reason, started_at, ended_at) values ('${T.a1}','manual','Lupa start', now()-interval '5 hours', now()-interval '4 hours') returning id`);
ok(!man.error, 'Catatan manual dengan alasan diterima', JSON.stringify(man));
ok(!!(await as('memA', `insert into time_logs(task_id, source, manual_reason, started_at, ended_at) values ('${T.a1}','manual','dobel', now()-interval '270 minutes', now()-interval '200 minutes')`)).error, 'Catatan yang tumpang tindih ditolak');
const manId = man.rows[0].id;
ok(!(await as('memA', `select correct_time_log('${manId}', now()-interval '6 hours', now()-interval '5 hours 30 minutes', 'Salah jam')`)).error, 'Pemilik mengoreksi waktu sendiri');
ok(!!(await as('memA', `select correct_time_log('${manId}', now()-interval '6 hours', now()-interval '5 hours 30 minutes', ' ')`)).error, 'Koreksi tanpa alasan ditolak');
ok(!!(await as('pmA', `select correct_time_log('${manId}', now()-interval '7 hours', now()-interval '6 hours 30 minutes', 'PM')`)).error, 'PM bukan Dept Head tidak bisa mengoreksi waktu anggota');
ok(!!(await as('dh1', `select correct_time_log('${manId}', now()-interval '7 hours', now()-interval '6 hours 30 minutes', 'Dept lain')`)).error, 'Dept Head TEL-1 tidak bisa mengoreksi personel TEL-2');
ok(!!(await as('admin', `select correct_time_log('${manId}', now()-interval '7 hours', now()-interval '6 hours 30 minutes', 'Admin')`)).error, 'Master Admin tidak bisa mengoreksi waktu orang lain');
ok(!(await as('dh2', `select correct_time_log('${manId}', now()-interval '7 hours', now()-interval '6 hours 30 minutes', 'Dikoreksi Dept Head')`)).error, 'Dept Head TEL-2 mengoreksi waktu anggotanya');
ok(!(await as('dvTEL', `select correct_time_log('${manId}', now()-interval '8 hours', now()-interval '7 hours 30 minutes', 'Dikoreksi Division Head')`)).error, 'Division Head TEL mengoreksi waktu personel TEL-2');
ok(!(await as('gh', `select correct_time_log('${manId}', now()-interval '7 hours', now()-interval '6 hours 30 minutes', 'Dikoreksi Group Head')`)).error, 'Group Head TE mengoreksi waktu personel di bawahnya');
ok(!!(await as('memA', `select correct_time_log('${manId}', now()-interval '40 days', now()-interval '40 days' + interval '1 hour', 'Terlalu lama')`)).error, 'Koreksi ke lebih dari 1 bulan lalu ditolak');
ok(!!(await as('memA', `insert into time_logs(task_id, source, manual_reason, started_at, ended_at) values ('${T.a1}','manual','Lama sekali', now()-interval '40 days', now()-interval '40 days' + interval '1 hour')`)).error, 'Catatan manual lebih dari 1 bulan lalu ditolak');
await db.exec(`insert into time_logs(task_id, personnel_id, source, started_at, ended_at) values ('${T.a1}','${pid('memA')}','migration', now()-interval '45 days', now()-interval '45 days' + interval '1 hour')`);
ok(!!(await as('dh2', `select correct_time_log(id, started_at, ended_at - interval '10 minutes', 'Log lama') from time_logs where source='migration'`)).error, 'Log yang lebih dari 1 bulan tidak bisa dikoreksi lagi');
const corr = await as('memA', `select corrected_by from time_log_corrections order by created_at`);
ok(corr.rows.length === 4 && corr.rows[1].corrected_by === pid('dh2') && corr.rows[2].corrected_by === pid('dvTEL'), 'Riwayat koreksi mencatat pengoreksi sebenarnya', JSON.stringify(corr));
ok((await as('x', `select * from time_logs`)).rows.length === 0, 'Personel lain tidak melihat log waktu Member A');
ok((await as('dh2', `select * from time_logs where personnel_id='${pid('memA')}'`)).rows.length === 3, 'Dept Head melihat log waktu anggotanya');

console.log('\n# Akses administrasi');
ok(denied(await as('pmA', `insert into access_assignments(personnel_id, role, org_unit_id) values ('${pid('pmA')}','group_head','${OU.TE}')`)), 'PM tidak bisa mengangkat dirinya Group Head');
ok(!!(await as('admin', `insert into access_assignments(personnel_id, role, org_unit_id) values ('${pid('x')}','department_head','${OU.TEL}')`)).error, 'Role Department Head pada unit Division ditolak');
const g = await as('admin', `insert into access_assignments(personnel_id, role, org_unit_id) values ('${pid('x')}','viewer','${OU.TEL1}') returning granted_by`);
ok(g.rows?.[0]?.granted_by === pid('admin'), 'Pemberi akses tercatat otomatis', JSON.stringify(g));
ok(!!(await as('admin', `delete from access_assignments where role='master_admin'`)).error, 'Master Admin terakhir tidak bisa dicabut');
ok((await as('memA', `select * from access_assignments`)).rows.length === 0, 'Member tidak melihat penugasan akses orang lain');

console.log('\n# Master data, billing, PICA, notes');
ok(denied(await as('pmA', `insert into categories(name) values ('Kat PM')`)), 'PM tidak bisa menambah Category');
ok(denied(await as('admin', `insert into categories(name) values ('Kat admin')`)), 'Master Admin tanpa Head tidak bisa menambah Category');
ok((await as('dh2', `insert into categories(name, weight) values ('Kat baru', 0.5)`)).count === 1, 'Dept Head menambah Category');
ok((await as('dh2', `select * from billings`)).rows.length === 1, 'Dept Head TEL-2 membaca billing project unitnya');
ok((await as('dvTEL', `select * from billings`)).rows.length === 1, 'Division Head TEL membaca billing project di bawahnya');
ok((await as('gh', `select * from billings`)).rows.length === 0, 'Group Head tidak membaca billing');
ok((await as('pmA', `select * from billings`)).rows.length === 0, 'PM tidak membaca billing');
ok((await as('admin', `select * from billings`)).rows.length === 0, 'Master Admin tidak membaca billing');
ok((await as('dh1', `select * from billings`)).rows.length === 0, 'Dept Head TEL-1 tidak membaca billing TEL-2');
ok((await as('dh2', `insert into billings(work_item_id, description) values ('${WI.A}','Billing tambahan A')`)).count === 1, 'Dept Head TEL-2 menambah billing Project A');
ok(denied(await as('dh2', `insert into billings(work_item_id, description) values ('${WI.D}','Billing D')`)), 'Dept Head TEL-2 tidak bisa menambah billing project TEL-1');
ok(denied(await as('dh2', `insert into billings(description) values ('Tanpa project')`)), 'Billing tanpa project tidak bisa dibuat dari aplikasi');
ok((await as('dvTEL', `update billings set status='Billed' where work_item_id='${WI.A}'`)).count === 2, 'Division Head mengubah status billing');
ok((await as('dh2', `select * from work_item_finance`)).rows.length === 1, 'Dept Head TEL-2 membaca keuangan Project A');
ok((await as('pmA', `select * from work_item_finance`)).rows.length === 0, 'PM tidak membaca keuangan project (estimated revenue, MH rate)');
ok((await as('memA', `select * from work_item_finance`)).rows.length === 0, 'Anggota tidak membaca keuangan project');
ok((await as('gh', `select * from work_item_finance`)).rows.length === 0, 'Group Head tidak membaca keuangan project');
ok(denied(await as('pmA', `update work_item_finance set mh_rate=1 where work_item_id='${WI.A}'`)), 'PM tidak bisa mengubah keuangan project');
ok((await as('dvTEL', `update work_item_finance set billing_status='Billed' where work_item_id='${WI.A}'`)).count === 1, 'Division Head mengubah status billing project');
ok((await as('memA', `select * from pica`)).rows.length === 1, 'Member A membaca PICA yang tertaut ke Project A');
ok((await as('dh1', `select * from pica`)).rows.length === 1, 'Head membaca semua PICA');
ok((await as('x', `select * from pica`)).rows.length === 0, 'Personel tanpa akses tidak membaca PICA');
const newPica = await as('pmA', `insert into pica(problem_description) values ('PICA baru PM') returning id`);
ok(!newPica.error, 'PM membuat PICA dan tetap bisa melihatnya sebelum ditautkan', JSON.stringify(newPica));
ok(!(await as('pmA', `insert into pica_work_items values ('${newPica.rows?.[0]?.id}','${WI.A}')`)).error, 'PM menautkan PICA ke project-nya');
ok(denied(await as('memA', `insert into pica(problem_description) values ('PICA member')`)), 'Member biasa tidak membuat PICA');
const note = await as('memA', `insert into notes(subject, category) values ('Catatan rapat','Meeting Note') returning id`);
ok(!note.error, 'Member membuat catatan', JSON.stringify(note));
const nid = note.rows[0].id;
ok(!(await as('memA', `insert into note_links(note_id, work_item_id) values ('${nid}','${WI.A}')`)).error, 'Catatan ditautkan ke Project A');
ok(denied(await as('memA', `insert into note_links(note_id, work_item_id) values ('${nid}','${WI.C}')`)), 'Tidak bisa menautkan ke project yang tidak bisa dibaca');
ok((await as('pmA', `select * from notes`)).rows.length === 1, 'PM A membaca catatan yang tertaut ke project-nya');
ok((await as('dh1', `select * from notes`)).rows.length === 0, 'Dept Head TEL-1 tidak membaca catatan Project A');

console.log('\n# View dan audit');
const prog = await as('memA', `select work_item_id from v_work_item_progress`);
ok(prog.rows.length === 1 && prog.rows[0].work_item_id === WI.A, 'View progress hanya memuat project yang bisa dibaca');
ok((await as('pmA', `select * from audit_log`)).rows.length > 0, 'PM membaca riwayat perubahan project-nya');
ok((await as('memA', `select * from audit_log`)).rows.length === 0, 'Member tidak membaca riwayat perubahan');

console.log('\n# Keanggotaan project');
ok((await as('pmA', `insert into work_item_members(work_item_id, personnel_id, role) values ('${WI.A}','${pid('x')}','member')`)).count === 1, 'PM menambah Member ke project sendiri');
ok(!!(await as('x', 'select name from work_items')).rows.length, 'Member baru langsung bisa membaca project');
ok(denied(await as('pmA', `insert into work_item_members(work_item_id, personnel_id, role) values ('${WI.A}','${pid('dh1')}','pm')`)), 'PM tidak bisa menambah peran PM');
ok(denied(await as('pmA', `insert into work_item_members(work_item_id, personnel_id, role) values ('${WI.B}','${pid('x')}','member')`)), 'PM A tidak bisa menambah anggota Project B');
ok((await as('dh2', `insert into work_item_members(work_item_id, personnel_id, role) values ('${WI.B}','${pid('x')}','pm')`)).count === 1, 'Dept Head mengelola semua peran anggota di unitnya');
ok((await as('pmA', `delete from work_item_members where work_item_id='${WI.A}' and personnel_id='${pid('x')}'`)).count === 1, 'PM mengeluarkan Member');
const xr = await as('x', 'select name from work_items');
ok(names(xr) === 'Project B,Project D', 'Akses Project A hilang setelah dikeluarkan; akses B (peran PM) dan D (Viewer TEL-1) tetap');
ok(denied(await as('pmA', `update tasks set work_item_id='${WI.B}' where id='${T.a2}'`)), 'PM A tidak bisa memindah task ke Project B');

console.log('\n# Management Notes');
const mn = await as('dh2', `insert into notes(subject, category, visibility, org_unit_id) values ('Rapat manajemen TEL','Meeting Note','management','${OU.TEL}') returning id`);
ok(!mn.error, 'Dept Head TEL-2 membuat Management Notes unit TEL', JSON.stringify(mn));
const mnId = mn.rows?.[0]?.id;
ok(!(await as('dh2', `insert into note_links(note_id, work_item_id) values ('${mnId}','${WI.A}')`)).error, 'Catatan manajemen ditautkan ke Project A');
ok((await as('dvTEL', `select * from notes where id='${mnId}'`)).rows.length === 1, 'Division Head TEL melihat Management Notes');
ok((await as('dh1', `select * from notes where id='${mnId}'`)).rows.length === 1, 'Dept Head TEL-1 (di bawah TEL) melihat Management Notes');
ok((await as('gh', `select * from notes where id='${mnId}'`)).rows.length === 0, 'Group Head tidak melihat Management Notes');
ok((await as('admin', `select * from notes where id='${mnId}'`)).rows.length === 0, 'Master Admin tidak melihat Management Notes');
ok((await as('pmA', `select * from notes where id='${mnId}'`)).rows.length === 0, 'PM Project A tidak melihat walau catatan tertaut ke project-nya');
ok((await as('memA', `select * from notes where id='${mnId}'`)).rows.length === 0, 'Anggota project tidak melihat Management Notes');
ok((await as('pmA', `select * from note_links where note_id='${mnId}'`)).rows.length === 0, 'Tautan Management Notes juga tersembunyi');
ok((await as('vpm', `select * from notes where id='${mnId}'`)).rows.length === 0, 'Viewer TEL tidak melihat Management Notes');
ok(denied(await as('memA', `insert into notes(subject, visibility, org_unit_id) values ('Coba','management','${OU.TEL}')`)), 'Bukan Head tidak bisa membuat Management Notes');
ok(denied(await as('dh1', `insert into notes(subject, visibility, org_unit_id) values ('Unit lain','management','${OU.TX1}')`)), 'Head tidak bisa membuat Management Notes untuk unit di luar cakupannya');
ok(!!(await as('dh2', `insert into notes(subject, visibility) values ('Tanpa unit','management')`)).error, 'Catatan manajemen wajib punya unit');
ok(denied(await as('memA', `update notes set visibility='normal' where id='${mnId}'`)), 'Bukan Head tidak bisa membuka Management Notes');
ok((await as('dvTEL', `update notes set follow_up='Tindak lanjut' where id='${mnId}'`)).count === 1, 'Division Head bisa memperbarui Management Notes');
ok((await as('pmA', `select * from notes where subject='Catatan rapat'`)).rows.length === 1, 'Catatan biasa tetap mengikuti aturan lama');

console.log('\n# Masa berlaku role');
await db.exec(`update access_assignments set valid_from=current_date-30, valid_to=current_date-1 where personnel_id='${pid('dh1')}'`);
ok(names(await as('dh1', 'select name from work_items')) === '', 'Role yang sudah berakhir tidak memberi akses');
const vr = await as('vpm', 'select name from work_items');
ok(names(vr) === 'Baru,Project A,Project B,Project D', 'Viewer TEL membaca seluruh cabang TEL');
ok(denied(await as('vpm', `update tasks set progress=1 where id='${T.a1}'`)), 'Viewer tidak bisa mengubah task');

console.log('\n# PM melihat time log anggotanya');
const tD = 'c0000000-0000-0000-0000-0000000000d1';
await db.exec(`insert into tasks(id, work_item_id, name, pic_id) values ('${tD}','${WI.D}','Task D untuk cross','${pid('cross')}')`);
const crossLog = await as('cross', `insert into time_logs(task_id, source, manual_reason, started_at, ended_at) values ('${tD}','manual','Kerja di D', now()-interval '3 days', now()-interval '3 days' + interval '2 hours') returning id`);
ok(!crossLog.error, 'Anggota lintas unit mencatat waktu di project lain (D)', JSON.stringify(crossLog));
ok((await as('pmA', `select * from time_logs where task_id='${tD}'`)).rows.length === 1, 'PM A melihat time log anggotanya di project lain');
ok((await as('memA', `select * from time_logs where task_id='${tD}'`)).rows.length === 0, 'Sesama anggota tidak melihat time log rekan di project lain');
ok((await as('dh2', `select * from time_logs where task_id='${tD}'`)).rows.length === 0, 'Dept Head TEL-2 tidak melihat log personel TEL-1 di project TEL-1');

console.log('\n# Approval oleh Division Head');
const req2 = await as('memA', `insert into task_requests(work_item_id, proposed_name, status) values ('${WI.A}','Usulan kedua','submitted') returning id`);
ok((await as('dvTEL', `select * from task_requests where id='${req2.rows[0].id}'`)).rows.length === 1, 'Division Head melihat usulan di unit bawahnya');
ok(!(await as('dvTEL', `select review_task_request('${req2.rows[0].id}','approve')`)).error, 'Division Head menyetujui usulan');
ok(!!(await as('dh1', `select review_task_request('${req2.rows[0].id}','approve')`)).error, 'Head unit lain tidak bisa mereview');
ok((await as('gh', `insert into work_item_members(work_item_id, personnel_id, role) values ('${WI.A}','${pid('dh1')}','member')`)).count === 1, 'Group Head mengelola anggota project di bawahnya');

console.log('\n# Tautan akun login');
await db.exec(`insert into personnel(id, full_name, office_email) values ('10000000-0000-0000-0000-000000000099','Calon Pengguna','calon@example.com')`);
await db.exec(`insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000000099','Calon@Example.com')`);
const linked = await db.query(`select user_id from personnel where id='10000000-0000-0000-0000-000000000099'`);
ok(linked.rows[0].user_id === '00000000-0000-0000-0000-000000000099', 'Akun baru tertaut ke personel lewat email kantor');
await db.exec(`insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000000098','telat@example.com')`);
await db.exec(`insert into personnel(id, full_name, office_email) values ('10000000-0000-0000-0000-000000000098','Didaftarkan belakangan','telat@example.com')`);
const linked2 = await db.query(`select user_id from personnel where id='10000000-0000-0000-0000-000000000098'`);
ok(linked2.rows[0].user_id === '00000000-0000-0000-0000-000000000098', 'Personel yang didaftarkan setelah akun ada juga tertaut');
await db.exec(`insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000000097','asing@example.com')`);
ok((await db.query(`select count(*)::int n from personnel where user_id='00000000-0000-0000-0000-000000000097'`)).rows[0].n === 0, 'Email yang tidak terdaftar tidak mendapat personel');

console.log('\n# Penonaktifan');
await db.exec(`update personnel set is_active=false where id='${pid('memA')}'`);
ok((await as('memA', 'select * from work_items')).rows.length === 0, 'Personel nonaktif kehilangan semua akses');
ok((await as('memA', 'select * from personnel')).rows.length === 0, 'Personel nonaktif tidak bisa membaca daftar personel');

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
