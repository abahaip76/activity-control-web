// Muat hasil ekspor ke staging, jalankan transform, dan cetak laporan validasi.
//
//   SUPABASE_DB_URL=postgresql://... node migrate.mjs load [exportDir]
//   SUPABASE_DB_URL=postgresql://... node migrate.mjs transform
//   SUPABASE_DB_URL=postgresql://... node migrate.mjs report
//
// SUPABASE_DB_URL adalah connection string Postgres project (Session pooler) dari
// dashboard Supabase. Koneksi ini berperan sebagai pemilik database, jadi aturan RLS
// dan trigger penjaga aplikasi tidak berlaku, dan notifikasi email tidak dibuat.

import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const BATCH = 200;

async function load(client, dir) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
  if (!files.length) throw new Error(`Tidak ada file .jsonl di ${dir}`);
  await client.query('begin');
  for (const file of files) {
    const source = path.basename(file, '.jsonl');
    const lines = fs.readFileSync(path.join(dir, file), 'utf8').split('\n').filter(Boolean);
    await client.query('delete from stg_notion.pages where source = $1', [source]);
    for (let i = 0; i < lines.length; i += BATCH) {
      const chunk = `[${lines.slice(i, i + BATCH).join(',')}]`;
      await client.query(
        `insert into stg_notion.pages (source, page_id, created_time, last_edited_time, archived, url, created_by, properties, body_md, attachments)
         select $1, p->>'id', (p->>'created_time')::timestamptz, (p->>'last_edited_time')::timestamptz,
                coalesce((p->>'archived')::boolean, false), p->>'url', p->>'created_by', p->'properties',
                p->>'body_md', coalesce((p->>'attachments')::int, 0)
         from jsonb_array_elements($2::jsonb) p`,
        [source, chunk]
      );
    }
    console.log(`${source.padEnd(18)} ${String(lines.length).padStart(6)} baris`);
  }
  const filesPath = path.join(dir, 'files.ndjson');
  if (fs.existsSync(filesPath)) {
    const lines = fs.readFileSync(filesPath, 'utf8').split('\n').filter(Boolean);
    await client.query('delete from stg_notion.files');
    for (let i = 0; i < lines.length; i += BATCH) {
      await client.query(
        `insert into stg_notion.files (source, page_id, property, block_id, block_type, name, kind, url, size_bytes,
                                       storage_path, mime_type, notion_key)
         select f->>'source', f->>'page_id', f->>'property', f->>'block_id', f->>'block_type', f->>'name',
                f->>'kind', f->>'url', (f->>'size_bytes')::bigint, f->>'storage_path', f->>'mime_type', f->>'notion_key'
         from jsonb_array_elements($1::jsonb) f`,
        [`[${lines.slice(i, i + BATCH).join(',')}]`]
      );
    }
    console.log(`${'lampiran'.padEnd(18)} ${String(lines.length).padStart(6)} baris`);
  }
  await client.query(`insert into stg_notion.runs (step, note) values ('load', $1)`, [dir]);
  await client.query('commit');
}

async function report(client) {
  const { rows } = await client.query('select * from stg_notion.validation_report()');
  console.table(rows);
  const failed = rows.filter((r) => r.status === 'CEK');
  if (failed.length) console.log(`${failed.length} baris perlu dicek.`);
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error('SUPABASE_DB_URL belum diisi');
  const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    if (cmd === 'load') await load(client, arg || 'export');
    else if (cmd === 'transform') {
      const { rows } = await client.query('select * from stg_notion.transform_all()');
      console.table(rows);
      await report(client);
    } else if (cmd === 'report') await report(client);
    else throw new Error('Perintah: load | transform | report');
  } finally {
    await client.end();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
