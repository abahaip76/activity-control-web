// Ekspor semua data source Activity Control dari Notion ke file JSONL.
// Notion tetap hanya dibaca. Hasil: <outDir>/<nama>.jsonl, satu halaman per baris,
// berisi id, waktu dibuat/diubah, status arsip dan properti mentah dari API.
//
// Pemakaian: NOTION_TOKEN=... node export.mjs [outDir]
// Token berasal dari integrasi internal Notion yang sudah diberi akses ke halaman Activity Control.

import fs from 'node:fs';
import path from 'node:path';
import { pageMarkdown } from './notion-markdown.mjs';

const API = 'https://api.notion.com/v1';
const VERSION = '2025-09-03';
const MIN_INTERVAL_MS = 350; // batas Notion sekitar 3 permintaan per detik

export function makeClient(token, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  let last = 0;
  async function call(method, url, body) {
    for (let attempt = 1; ; attempt++) {
      const wait = last + MIN_INTERVAL_MS - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      let res;
      try {
        res = await fetchImpl(`${API}${url}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            'Notion-Version': VERSION,
            'Content-Type': 'application/json',
          },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch (e) {
        // Koneksi putus sesaat: coba lagi seperti respons 5xx
        if (attempt >= 6) throw new Error(`Koneksi ke Notion gagal setelah ${attempt} percobaan: ${e.message} (${url})`);
        await sleep(2 ** attempt * 1000);
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        if (attempt >= 6) throw new Error(`Notion ${res.status} setelah ${attempt} percobaan: ${url}`);
        const retry = Number(res.headers.get('retry-after')) || 2 ** attempt;
        await sleep(retry * 1000);
        continue;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(`Notion ${res.status} ${data.code}: ${data.message} (${url})`);
      return data;
    }
  }
  return { call };
}

// Relasi dan people yang panjang dipotong di respons query (25 item pertama).
// Hanya properti yang dipakai transform (daftar `complete` di sources.json) yang dilengkapi,
// supaya relasi balik yang besar (misalnya Task Time Log) tidak memakan ribuan panggilan API.
async function completeProperties(client, page, complete) {
  for (const [name, prop] of Object.entries(page.properties)) {
    if (!complete.includes(name)) continue;
    if (!(prop.has_more && (prop.type === 'relation' || prop.type === 'people'))) continue;
    const items = [];
    let cursor;
    do {
      const q = cursor ? `?start_cursor=${encodeURIComponent(cursor)}` : '';
      const data = await client.call('GET', `/pages/${page.id}/properties/${encodeURIComponent(prop.id)}${q}`);
      for (const r of data.results) items.push(r[prop.type]);
      cursor = data.has_more ? data.next_cursor : null;
    } while (cursor);
    page.properties[name] = { ...prop, [prop.type]: items, has_more: false };
  }
  return page;
}

// Lampiran di properti bertipe files dan di isi halaman. URL file Notion kedaluwarsa dalam satu jam,
// jadi ukurannya dicatat sekarang (permintaan Range satu byte) untuk menghitung kebutuhan Storage.
export function propertyFiles(page) {
  const out = [];
  for (const [name, prop] of Object.entries(page.properties || {})) {
    if (prop.type !== 'files') continue;
    for (const f of prop.files || []) {
      out.push({ property: name, name: f.name, kind: f.type, url: f.file?.url || f.external?.url || null });
    }
  }
  return out;
}

export async function fileSize(url, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(url, { headers: { Range: 'bytes=0-0' } });
    const range = res.headers.get('content-range');
    const total = range ? Number(range.split('/')[1]) : Number(res.headers.get('content-length'));
    try { await res.body?.cancel(); } catch { /* abaikan */ }
    return Number.isFinite(total) && total >= 0 ? total : null;
  } catch {
    return null;
  }
}

export async function exportSource(client, dataSourceId, onPage, complete = [], withBody = false, onFile = null) {
  let cursor;
  let count = 0;
  do {
    const body = { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) };
    const data = await client.call('POST', `/data_sources/${dataSourceId}/query`, body);
    for (const page of data.results) {
      await completeProperties(client, page, complete);
      const content = withBody && !(page.archived || page.in_trash) ? await pageMarkdown(client, page.id) : null;
      if (onFile && !(page.archived || page.in_trash)) {
        const files = [...propertyFiles(page), ...(content?.files || []).map((f) => ({ ...f, property: null }))];
        for (const f of files) {
          const size = f.kind === 'file' && f.url ? await fileSize(f.url) : null;
          onFile({ page_id: page.id, ...f, url: f.kind === 'external' ? f.url : null, size_bytes: size });
        }
      }
      onPage({
        id: page.id,
        created_time: page.created_time,
        last_edited_time: page.last_edited_time,
        archived: Boolean(page.archived || page.in_trash),
        created_by: page.created_by?.id ?? null,
        url: page.url,
        properties: page.properties,
        ...(content ? { body_md: content.md, attachments: content.attachments } : {}),
      });
      count++;
    }
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return count;
}

async function main() {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error('NOTION_TOKEN belum diisi');
  const outDir = process.argv[2] || 'export';
  fs.mkdirSync(outDir, { recursive: true });
  const sources = JSON.parse(fs.readFileSync(new URL('./sources.json', import.meta.url), 'utf8'));
  const client = makeClient(token);
  const summary = {};

  // Cek akses semua sumber dulu, supaya yang belum dibagikan ke koneksi terlihat sekaligus
  const missing = [];
  for (const [name, { id }] of Object.entries(sources)) {
    try {
      await client.call('POST', `/data_sources/${id}/query`, { page_size: 1 });
      console.log(`akses ok   ${name}`);
    } catch (e) {
      missing.push(name);
      console.log(`TIDAK BISA ${name} (${id}): ${e.message.split('.')[0]}`);
    }
  }
  if (missing.length) throw new Error(`${missing.length} sumber belum bisa dibaca koneksi Notion: ${missing.join(', ')}`);

  const fileOut = fs.createWriteStream(path.join(outDir, 'files.ndjson'));
  for (const [name, { id, complete, body }] of Object.entries(sources)) {
    const file = path.join(outDir, `${name}.jsonl`);
    const out = fs.createWriteStream(file);
    const n = await exportSource(client, id, (page) => out.write(JSON.stringify(page) + '\n'), complete, Boolean(body),
      (f) => { fileOut.write(JSON.stringify({ source: name, ...f }) + '\n'); });
    await new Promise((r) => out.end(r));
    summary[name] = n;
    console.log(`${name.padEnd(18)} ${String(n).padStart(6)} halaman`);
  }

  await new Promise((r) => fileOut.end(r));
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ exported_at: new Date().toISOString(), counts: summary }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
