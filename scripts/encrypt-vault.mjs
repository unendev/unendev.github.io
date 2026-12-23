import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BLOG_ROOT = path.resolve(__dirname, '..');
const PULSE_CONFIG_PATH = path.resolve(BLOG_ROOT, '..', '..', 'pulse-monitor', 'config.json');
const OUT_PATH = path.resolve(BLOG_ROOT, 'src', 'data', 'private-vault.json');

const ITERATIONS = 100000;

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderInline(text) {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(normalized);
  if (!match) {
    return { meta: {}, body: normalized.trim() };
  }
  const meta = {};
  for (const line of match[1].split('\n')) {
    const kv = /^([A-Za-z0-9_]+):\s*(.+)$/.exec(line);
    if (kv) {
      meta[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return { meta, body: match[2].trim() };
}

function markdownToHtml(md) {
  const lines = md.split('\n');
  const out = [];
  let inList = false;
  let inSubList = false;

  const closeSubList = () => {
    if (inSubList) {
      out.push('</ul></li>');
      inSubList = false;
    }
  };

  const closeLists = () => {
    closeSubList();
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      closeLists();
      out.push('<hr />');
      continue;
    }
    const h3 = /^###\s+(.+)$/.exec(trimmed);
    if (h3) {
      closeLists();
      out.push(`<h3>${renderInline(h3[1])}</h3>`);
      continue;
    }
    const h2 = /^##\s+(.+)$/.exec(trimmed);
    if (h2) {
      closeLists();
      out.push(`<h2>${renderInline(h2[1])}</h2>`);
      continue;
    }
    const subBullet = /^\s{2,}[-*]\s+(.+)$/.exec(rawLine);
    if (subBullet && inList) {
      if (!inSubList) {
        const last = out.pop();
        if (last && last.endsWith('</li>')) {
          out.push(last.slice(0, -5) + '<ul>');
        } else {
          if (last) out.push(last);
          out.push('<li><ul>');
        }
        inSubList = true;
      }
      out.push(`<li>${renderInline(subBullet[1])}</li>`);
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(trimmed);
    if (bullet) {
      closeSubList();
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${renderInline(bullet[1])}</li>`);
      continue;
    }
    closeLists();
    out.push(`<p>${renderInline(trimmed)}</p>`);
  }

  closeLists();
  return out.join('\n');
}

function readToken() {
  if (process.env.VAULT_TOKEN && process.env.VAULT_TOKEN.trim()) {
    return process.env.VAULT_TOKEN.trim();
  }
  const cfg = JSON.parse(fs.readFileSync(PULSE_CONFIG_PATH, 'utf8'));
  const token = String(cfg?.pool?.token || '').trim();
  if (!token) {
    throw new Error('Missing pool.token in pulse-monitor config.json');
  }
  return token;
}

function decryptExisting(token) {
  if (!fs.existsSync(OUT_PATH)) return [];
  const payload = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
  const salt = Buffer.from(payload.salt, 'base64');
  const iv = Buffer.from(payload.iv, 'base64');
  const buf = Buffer.from(payload.data, 'base64');
  const key = crypto.pbkdf2Sync(token, salt, payload.iterations || ITERATIONS, 32, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(buf.subarray(buf.length - 16));
  const plaintext = Buffer.concat([decipher.update(buf.subarray(0, buf.length - 16)), decipher.final()]).toString('utf8');
  const parsed = JSON.parse(plaintext);
  return Array.isArray(parsed.items) ? parsed.items : [];
}

function encryptAndWrite(items, token) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(token, salt, ITERATIONS, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify({
    generatedAt: new Date().toISOString(),
    items,
  });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = {
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    alg: 'AES-256-GCM',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    data: Buffer.concat([encrypted, tag]).toString('base64'),
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

function loadMdItem(filePath) {
  const abs = path.resolve(filePath);
  const raw = fs.readFileSync(abs, 'utf8');
  const { meta, body } = parseFrontmatter(raw);
  const slug = path.basename(abs, path.extname(abs));
  return {
    id: meta.id || slug,
    title: meta.title || slug,
    date: meta.pubDate || '',
    description: meta.description || '',
    html: markdownToHtml(body),
  };
}

function printUsage() {
  console.log([
    'Usage:',
    '  node scripts/encrypt-vault.mjs <md1> [md2 ...]    # 默认安全合并（同 id 更新，其他保留）',
    '  node scripts/encrypt-vault.mjs --list             # 查看当前加密条目',
    '  node scripts/encrypt-vault.mjs --remove <id...>   # 按 id 删除指定条目',
    '  node scripts/encrypt-vault.mjs --replace <md...>  # 显式整包替换（危险操作）',
  ].join('\n'));
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  printUsage();
  process.exit(args.length === 0 ? 1 : 0);
}

const token = readToken();

if (args.includes('--list')) {
  const items = decryptExisting(token);
  console.log(`Vault items (${items.length}):`);
  for (const it of items) {
    console.log(`  - ${it.id} | ${it.title} | ${it.date || '-'}`);
  }
  process.exit(0);
}

const isReplace = args.includes('--replace');
const removeIds = [];
const files = [];

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--replace') continue;
  if (a === '--remove' || a === '--delete') {
    while (i + 1 < args.length && !args[i + 1].startsWith('--')) {
      removeIds.push(args[++i]);
    }
    continue;
  }
  files.push(a);
}

let items = isReplace ? [] : decryptExisting(token);

if (removeIds.length > 0) {
  const before = items.length;
  const rmSet = new Set(removeIds);
  items = items.filter((it) => !rmSet.has(it.id));
  console.log(`Removed ${before - items.length} item(s).`);
}

if (files.length > 0) {
  const incoming = files.map(loadMdItem);
  for (const next of incoming) {
    const idx = items.findIndex((it) => it.id === next.id);
    if (idx >= 0) items[idx] = next;
    else items.unshift(next);
  }
}

encryptAndWrite(items, token);
console.log(`${isReplace ? 'Replaced' : 'Synced'} vault -> ${items.length} item(s) saved to ${OUT_PATH}`);
