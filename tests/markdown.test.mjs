// Uji konversi isi halaman Notion ke markdown, memakai klien Notion tiruan.
import { pageMarkdown, richText } from '../migration/notion-markdown.mjs';
import { propertyFiles, fileSize } from '../migration/export.mjs';

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  GAGAL ${name}${detail ? `\n       ${detail}` : ''}`); }
}

const rt = (text, ann = {}, href = null) => ({ plain_text: text, annotations: ann, href });
const blk = (id, type, value = {}, hasChildren = false) => ({ id, type, has_children: hasChildren, [type]: value });

// Pohon blok tiruan: halaman -> daftar blok, dan blok dengan anak
const tree = {
  page: [
    blk('h', 'heading_2', { rich_text: [rt('Notulen')] }),
    blk('p', 'paragraph', { rich_text: [rt('Hadir: '), rt('Arief', { bold: true }), rt(' dan '), rt('Hafid', { italic: true })] }),
    blk('b1', 'bulleted_list_item', { rich_text: [rt('Records lengkap')] }, true),
    blk('b2', 'bulleted_list_item', { rich_text: [rt('Cek '), rt('AD', { code: true })] }),
    blk('n1', 'numbered_list_item', { rich_text: [rt('Kirim OIL')] }),
    blk('n2', 'numbered_list_item', { rich_text: [rt('Follow up lessor')] }),
    blk('t1', 'to_do', { rich_text: [rt('Tanda tangan')], checked: true }),
    blk('p2', 'paragraph', { rich_text: [rt('Lihat '), rt('portal', {}, 'https://contoh.id')] }),
    blk('tbl', 'table', {}, true),
    blk('img', 'image', { caption: [], file: { url: 'https://s3.example/abc/foto%20hangar.png?X=1' } }),
    blk('cl', 'column_list', {}, true),
    blk('cp', 'child_page', { title: 'Lampiran rapat' }),
    blk('pg', 'paragraph', { rich_text: [] }),
  ],
  b1: [blk('b1a', 'bulleted_list_item', { rich_text: [rt('LLP back-to-birth')] })],
  tbl: [
    blk('r1', 'table_row', { cells: [[rt('Item')], [rt('Status')]] }),
    blk('r2', 'table_row', { cells: [[rt('ARC')], [rt('Valid | 2026')]] }),
  ],
  cl: [blk('c1', 'column', {}, true)],
  c1: [blk('cq', 'callout', { rich_text: [rt('Penting')], icon: { emoji: '⚠️' } })],
};

let calls = 0;
const client = {
  async call(method, url) {
    calls++;
    const id = url.match(/\/blocks\/([^/]+)\/children/)[1];
    return { results: tree[id] || [], has_more: false };
  },
};

console.log('\n# Isi halaman Notion ke markdown');
const { md, attachments } = await pageMarkdown(client, 'page');
const expect = [
  '## Notulen',
  '',
  'Hadir: **Arief** dan *Hafid*',
  '',
  '- Records lengkap',
  '  - LLP back-to-birth',
  '- Cek `AD`',
  '1. Kirim OIL',
  '2. Follow up lessor',
  '- [x] Tanda tangan',
  '',
  'Lihat [portal](https://contoh.id)',
  '',
  '| Item | Status |',
  '| --- | --- |',
  '| ARC | Valid \\| 2026 |',
  '',
  '[Gambar: foto hangar.png — lampiran belum dipindahkan]',
  '',
  '> ⚠️ Penting',
  '',
  '[Halaman: Lampiran rapat]',
].join('\n');
ok(md === expect, 'Judul, paragraf, daftar bertingkat, to-do, tautan, tabel, kolom, callout, halaman anak', `\n--- dapat ---\n${md}\n--- harap ---\n${expect}`);
ok(attachments === 1, 'Lampiran dihitung');
ok(calls === 5, 'Hanya blok yang punya anak yang dibaca ulang', `panggilan ${calls}`);

// Anak dari judul atau paragraf tidak diindentasi, supaya judul di dalam toggle heading tidak jadi blok kode
const nested = await pageMarkdown({ async call(m, url) {
  const id = url.match(/\/blocks\/([^/]+)\/children/)[1];
  const t = { root: [blk('th', 'heading_3', { rich_text: [rt('Meeting notes')] }, true)],
              th: [blk('sub', 'heading_3', { rich_text: [rt('Critical')] }), blk('li', 'bulleted_list_item', { rich_text: [rt('Valve')] })] };
  return { results: t[id] || [], has_more: false };
} }, 'root');
ok(nested.md === '### Meeting notes\n### Critical\n\n- Valve', 'Isi toggle heading tidak diindentasi', JSON.stringify(nested.md));

// Blok yang anaknya ditolak API (misalnya ai_block) tidak menghentikan ekspor
const errClient = {
  async call(method, url) {
    const id = url.match(/\/blocks\/([^/]+)\/children/)[1];
    if (id === 'ai') throw new Error('Notion 400 validation_error: Block type ai_block is not supported via the API');
    return { results: id === 'pg2' ? [blk('ai', 'ai_block', {}, true), blk('pp', 'paragraph', { rich_text: [rt('Sesudah')] })] : [], has_more: false };
  },
};
const withAi = await pageMarkdown(errClient, 'pg2');
ok(withAi.md.includes('[Isi blok ai_block tidak bisa dibaca dari Notion]') && withAi.md.endsWith('Sesudah') && withAi.unsupported >= 1,
  'Blok yang ditolak API ditandai dan ekspor berlanjut', withAi.md);

const empty = await pageMarkdown({ async call() { return { results: [], has_more: false }; } }, 'x');
ok(empty.md === null, 'Halaman kosong menjadi null');
ok(richText([rt('x', { bold: true, italic: true })]) === '***x***', 'Tebal dan miring sekaligus');

const { files } = await pageMarkdown(client, 'page');
ok(files.length === 1 && files[0].name === 'foto hangar.png' && files[0].block_type === 'image', 'Lampiran di isi halaman tercatat', JSON.stringify(files));

console.log('\n# Daftar lampiran');
const pf = propertyFiles({ properties: {
  'Files ': { type: 'files', files: [{ name: 'LA.pdf', type: 'file', file: { url: 'https://s3/x' } }, { name: 'drive', type: 'external', external: { url: 'https://drive/y' } }] },
  Title: { type: 'title', title: [] },
} });
ok(pf.length === 2 && pf[0].property === 'Files ' && pf[0].kind === 'file' && pf[1].url === 'https://drive/y', 'File dan tautan luar di properti files tercatat');
const fakeFetch = async (url, opt) => ({
  headers: new Map([['content-range', opt.headers.Range === 'bytes=0-0' ? 'bytes 0-0/123456' : null]]),
  body: { cancel: async () => {} },
});
ok(await fileSize('https://s3/x', fakeFetch) === 123456, 'Ukuran file dibaca dari Content-Range');
ok(await fileSize('https://s3/x', async () => { throw new Error('putus'); }) === null, 'Gagal membaca ukuran tidak menghentikan ekspor');

console.log(`\n${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
