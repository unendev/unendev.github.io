import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BLOG_ROOT = path.resolve(__dirname, '..');
const PULSE_CONFIG_PATH = path.resolve(BLOG_ROOT, '..', '..', 'pulse-monitor', 'config.json');
const DEFAULT_SRC_PATH = path.resolve(BLOG_ROOT, '..', '..', 'pulse-monitor', 'data', 'showcase-private.json');
const OUT_PATH = path.resolve(BLOG_ROOT, 'src', 'data', 'showcase-private.json');

const ITERATIONS = 100000;

function readPoolToken() {
  if (!fs.existsSync(PULSE_CONFIG_PATH)) {
    throw new Error(`找不到 Pulse 配置文件: ${PULSE_CONFIG_PATH}`);
  }
  const config = JSON.parse(fs.readFileSync(PULSE_CONFIG_PATH, 'utf-8'));
  const token = String(config?.pool?.token || '').trim();
  if (!token) {
    throw new Error('pulse-monitor/config.json 中缺少 pool.token');
  }
  return token;
}

function main() {
  const srcArg = process.argv[2];
  const srcPath = srcArg ? path.resolve(srcArg) : DEFAULT_SRC_PATH;
  if (!fs.existsSync(srcPath)) {
    throw new Error(`找不到私密橱窗源文件: ${srcPath}`);
  }

  const raw = JSON.parse(fs.readFileSync(srcPath, 'utf-8'));
  const characters = Array.isArray(raw?.characters) ? raw.characters : [];
  const comics = Array.isArray(raw?.comics) ? raw.comics : [];

  const token = readPoolToken();
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(token, salt, ITERATIONS, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify({ characters, comics });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const packed = Buffer.concat([encrypted, authTag]);

  const payload = {
    version: 1,
    algo: 'PBKDF2-SHA256+AES-256-GCM',
    iterations: ITERATIONS,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    data: packed.toString('base64'),
    updatedAt: new Date().toISOString(),
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf-8');
  console.log(`Encrypted ${characters.length} character(s) and ${comics.length} comic(s) -> ${OUT_PATH}`);
}

main();
