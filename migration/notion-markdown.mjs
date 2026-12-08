// Mengubah isi halaman Notion (blok) menjadi markdown.
// Lampiran (gambar, file, PDF, video) belum dipindahkan: URL Notion untuk file itu kedaluwarsa
// dalam satu jam, jadi yang ditulis hanya penanda nama lampirannya.

export function richText(items = []) {
  return items.map((t) => {
    let s = t.plain_text ?? '';
    if (!s) return '';
    const a = t.annotations || {};
    if (a.code) s = '`' + s + '`';
    if (a.bold) s = `**${s}**`;
    if (a.italic) s = `*${s}*`;
    if (a.strikethrough) s = `~~${s}~~`;
    const href = t.href || t.text?.link?.url;
    if (href && !href.startsWith('/')) s = `[${s}](${href})`;
    return s;
  }).join('');
}

function fileName(b) {
  const f = b[b.type] || {};
  const cap = richText(f.caption);
  if (cap) return cap;
  if (f.name) return f.name;
  const url = f.file?.url || f.external?.url || '';
  return decodeURIComponent(url.split('?')[0].split('/').pop() || b.type);
}

// Beberapa blok (misalnya blok AI Notion) tidak bisa dibaca isinya lewat API; isinya dilewati
async function safeChildren(client, blockId, stats) {
  try {
    return await children(client, blockId);
  } catch (e) {
    if (!/Notion 400/.test(e.message)) throw e;
    stats.unsupported++;
    return null;
  }
}

async function children(client, blockId) {
  const out = [];
  let cursor;
  do {
    const q = `?page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ''}`;
    const data = await client.call('GET', `/blocks/${blockId}/children${q}`);
    out.push(...data.results);
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return out;
}

const LIST = new Set(['bulleted_list_item', 'numbered_list_item', 'to_do', 'toggle']);
const LABEL = { image: 'Gambar', file: 'File', pdf: 'PDF', video: 'Video', audio: 'Audio' };

// Mengembalikan baris-baris markdown untuk satu daftar blok
async function render(client, blocks, indent, stats) {
  const lines = [];
  let num = 0;
  let prevList = false;
  for (const b of blocks) {
    const v = b[b.type] || {};
    const text = richText(v.rich_text);
    const pad = '  '.repeat(indent);
    num = b.type === 'numbered_list_item' ? num + 1 : 0;
    if (indent === 0 && prevList && !LIST.has(b.type)) lines.push('');
    prevList = LIST.has(b.type);
    const kids = async (extra = 1) => {
      if (!b.has_children) return [];
      const list = await safeChildren(client, b.id, stats);
      return list ? render(client, list, indent + extra, stats) : [`${'  '.repeat(indent + extra)}[Isi blok ${b.type} tidak bisa dibaca dari Notion]`];
    };

    switch (b.type) {
      case 'paragraph':
        lines.push(pad + text, ...(await kids(0)));
        break;
      case 'heading_1': case 'heading_2': case 'heading_3': {
        const level = '#'.repeat(Number(b.type.slice(-1)));
        lines.push(`${pad}${level} ${text}`, ...(await kids(0)));
        break;
      }
      case 'bulleted_list_item':
        lines.push(`${pad}- ${text}`, ...(await kids()));
        break;
      case 'numbered_list_item':
        lines.push(`${pad}${num}. ${text}`, ...(await kids()));
        break;
      case 'to_do':
        lines.push(`${pad}- [${v.checked ? 'x' : ' '}] ${text}`, ...(await kids()));
        break;
      case 'toggle':
        lines.push(`${pad}- ${text}`, ...(await kids()));
        break;
      case 'quote':
        lines.push(`${pad}> ${text}`, ...(await kids(0)));
        break;
      case 'callout': {
        const icon = v.icon?.emoji ? `${v.icon.emoji} ` : '';
        lines.push(`${pad}> ${icon}${text}`, ...(await kids(0)));
        break;
      }
      case 'code':
        lines.push(`${pad}\`\`\`${v.language && v.language !== 'plain text' ? v.language : ''}`, ...richText(v.rich_text).split('\n').map((l) => pad + l), `${pad}\`\`\``);
        break;
      case 'equation':
        lines.push(`${pad}$$${v.expression}$$`);
        break;
      case 'divider':
        lines.push(`${pad}---`);
        break;
      case 'table': {
        const rows = (b.has_children && (await safeChildren(client, b.id, stats))) || [];
        rows.forEach((r, i) => {
          const cells = (r.table_row?.cells || []).map((c) => richText(c).replace(/\|/g, '\\|').replace(/\n/g, ' '));
          lines.push(`${pad}| ${cells.join(' | ')} |`);
          if (i === 0) lines.push(`${pad}|${cells.map(() => ' --- ').join('|')}|`);
        });
        break;
      }
      case 'image': case 'file': case 'pdf': case 'video': case 'audio':
        stats.attachments++;
        stats.files.push({
          block_id: b.id, block_type: b.type, name: fileName(b),
          kind: v.type, url: v.file?.url || v.external?.url || null,
        });
        lines.push(`${pad}[${LABEL[b.type]}: ${fileName(b)} — lampiran belum dipindahkan]`);
        break;
      case 'bookmark': case 'embed': case 'link_preview': {
        const cap = richText(v.caption);
        lines.push(`${pad}[${cap || v.url}](${v.url})`);
        break;
      }
      case 'child_page':
        lines.push(`${pad}[Halaman: ${v.title}]`);
        break;
      case 'child_database':
        lines.push(`${pad}[Database: ${v.title}]`);
        break;
      case 'link_to_page':
        lines.push(`${pad}[Tautan ke halaman Notion]`);
        break;
      case 'column_list': case 'column': case 'synced_block':
        lines.push(...(await kids(0)));
        break;
      case 'table_of_contents': case 'breadcrumb':
        break;
      default:
        stats.unsupported++;
        if (text) lines.push(pad + text);
        lines.push(...(await kids(0)));
    }
    // Blok selain butir daftar diberi baris kosong supaya terbaca sebagai paragraf terpisah
    if (!LIST.has(b.type) && indent === 0) lines.push('');
  }
  return lines;
}

export async function pageMarkdown(client, pageId) {
  const stats = { attachments: 0, unsupported: 0, files: [] };
  const lines = await render(client, await children(client, pageId), 0, stats);
  // Rapikan: buang baris kosong berlebih di awal, akhir, dan yang berurutan
  const md = lines.map((l) => (l.trim() ? l.replace(/\s+$/, '') : '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { md: md || null, ...stats };
}
