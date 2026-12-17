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

const inputFiles = process.argv.slice(2);
if (inputFiles.length === 0) {
  console.error('Usage: node scripts/encrypt-vault.mjs <markdown-file> [...]');
  process.exit(1);
}

const items = inputFiles.map((filePath) => {
  const abs = path.resolve(filePath);
  const raw = fs.readFileSync(abs, 'utf8');
  const { meta, body } = parseFrontmatter(raw);
  const slug = path.basename(abs, path.extname(abs));
  return {
    id: slug,
    title: meta.title || slug,
    date: meta.pubDate || '',
    description: meta.description || '',
    html: markdownToHtml(body),
  };
});

const token = readToken();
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
const dataWithTag = Buffer.concat([encrypted, tag]);

const payload = {
  version: 1,
  kdf: 'PBKDF2-SHA256',
  iterations: ITERATIONS,
  alg: 'AES-256-GCM',
  salt: salt.toString('base64'),
  iv: iv.toString('base64'),
  data: dataWithTag.toString('base64'),
};

fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(`Encrypted ${items.length} vault item(s) -> ${OUT_PATH}`);
