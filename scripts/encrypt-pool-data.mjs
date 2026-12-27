import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BLOG_ROOT = path.resolve(__dirname, '..');
const PULSE_CONFIG_PATH = path.resolve(BLOG_ROOT, '..', '..', 'pulse-monitor', 'config.json');
const IN_PATH = path.resolve(BLOG_ROOT, 'src', 'data', 'pool.json');
const OUT_PATH = path.resolve(BLOG_ROOT, 'src', 'data', 'pool-encrypted.json');

const ITERATIONS = 100000;

const cfg = JSON.parse(fs.readFileSync(PULSE_CONFIG_PATH, 'utf8'));
const token = String(cfg?.pool?.token || '').trim();
if (!token) {
  throw new Error('Missing pool.token in pulse-monitor config.json');
}

const poolData = JSON.parse(fs.readFileSync(IN_PATH, 'utf8'));
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(token, salt, ITERATIONS, 32, 'sha256');
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const encrypted = Buffer.concat([cipher.update(JSON.stringify(poolData), 'utf8'), cipher.final()]);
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
console.log(`Encrypted pool data -> ${OUT_PATH}`);
