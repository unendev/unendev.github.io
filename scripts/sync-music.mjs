import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'src', 'data', 'showcase-music.json');
const COVER_DIR = path.join(ROOT, 'public', 'images', 'showcase');
const PLAYLIST_ID = process.env.NETEASE_PLAYLIST_ID || '18727120284';

function formatDuration(ms = 0) {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

async function downloadCoverIfMissing(id, picUrl) {
  if (!picUrl) return '';
  const filename = `music-${id}.jpg`;
  const target = path.join(COVER_DIR, filename);
  try {
    await fs.access(target);
    return `/images/showcase/${filename}`;
  } catch {
    // Not cached yet
  }
  const url = picUrl.includes('?') ? picUrl : `${picUrl}?param=400y400`;
  const res = await fetch(url, {
    headers: { Referer: 'https://music.163.com/', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return picUrl;
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(target, buf);
  return `/images/showcase/${filename}`;
}

async function main() {
  let existing = [];
  try {
    existing = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
  } catch {
    existing = [];
  }
  const existingMap = new Map(existing.map((t) => [String(t.id), t]));

  try {
    const res = await fetch(`https://music.163.com/api/v6/playlist/detail?id=${PLAYLIST_ID}`, {
      headers: {
        Referer: 'https://music.163.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.warn(`[sync-music] HTTP ${res.status}, keeping existing showcase-music.json`);
      return;
    }
    const data = await res.json();
    const tracks = data?.playlist?.tracks;
    if (data?.code !== 200 || !Array.isArray(tracks) || tracks.length === 0) {
      console.warn(`[sync-music] Unexpected payload (code=${data?.code}), keeping existing showcase-music.json`);
      return;
    }

    await fs.mkdir(COVER_DIR, { recursive: true });
    const playlistName = data.playlist.name || '逝去';
    const synced = [];
    const seen = new Set();

    for (const t of tracks.slice(0, 12)) {
      const id = String(t.id);
      seen.add(id);
      const prev = existingMap.get(id);
      const cover = await downloadCoverIfMissing(id, t.al?.picUrl || '');
      synced.push({
        id,
        title: t.name,
        artist: (t.ar || []).map((a) => a.name).filter(Boolean).join(' / ') || 'Unknown',
        album: t.al?.name || '',
        cover: cover || prev?.cover || '',
        duration: formatDuration(t.dt || 0),
        tag: prev?.tag || playlistName,
        note: prev?.note || `来自歌单「${playlistName}」`,
      });
    }

    // Preserve curated fallback tracks not in the playlist
    for (const prev of existing) {
      if (!seen.has(String(prev.id))) {
        synced.push(prev);
      }
    }

    await fs.writeFile(DATA_FILE, JSON.stringify(synced, null, 2) + '\n', 'utf8');
    console.log(`[sync-music] Synced ${tracks.length} playlist tracks (total ${synced.length} in showcase-music.json)`);
  } catch (err) {
    console.warn(`[sync-music] Skipped due to network/API error: ${err?.message || err}`);
  }
}

main();
