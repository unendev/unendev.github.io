import fs from 'node:fs';
import path from 'node:path';
import { PILLARS } from '../data/pillars.mjs';

const BLOG_DIR = path.resolve('src/content/blog');
const INTERNAL_ORIGINS = new Set(['https://unendev.github.io', 'https://helpfulcraft.github.io']);

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripYamlQuotes(raw = '') {
  const s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  return s;
}

function parseFrontmatterBlock(rawContent = '') {
  const match = rawContent.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return { fields: {}, body: rawContent };

  const lines = match[1].split(/\r?\n/);
  const fields = {};
  let currentKey = null;
  let currentMode = null; // 'scalar' | 'list' | 'map'

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const topMatch = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (topMatch && !line.startsWith(' ') && !line.startsWith('\t')) {
      currentKey = topMatch[1];
      const val = topMatch[2].trim();
      if (val === '' || val === '|' || val === '>') {
        fields[currentKey] = val === '|' || val === '>' ? '' : undefined;
        currentMode = val === '|' || val === '>' ? 'scalar' : 'pending';
      } else if (val.startsWith('[') && val.endsWith(']')) {
        fields[currentKey] = val
          .slice(1, -1)
          .split(',')
          .map((item) => stripYamlQuotes(item))
          .filter(Boolean);
        currentMode = null;
      } else {
        fields[currentKey] = stripYamlQuotes(val);
        currentMode = 'scalar';
      }
      continue;
    }

    if (!currentKey) continue;

    const listMatch = line.match(/^\s+-\s+(.*)$/);
    if (listMatch) {
      if (!Array.isArray(fields[currentKey])) fields[currentKey] = [];
      fields[currentKey].push(stripYamlQuotes(listMatch[1]));
      currentMode = 'list';
      continue;
    }

    const nestedMapMatch = line.match(/^\s+([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (nestedMapMatch && (currentMode === 'pending' || currentMode === 'map')) {
      if (!fields[currentKey] || typeof fields[currentKey] !== 'object' || Array.isArray(fields[currentKey])) {
        fields[currentKey] = {};
      }
      fields[currentKey][nestedMapMatch[1]] = stripYamlQuotes(nestedMapMatch[2]);
      currentMode = 'map';
      continue;
    }

    if (/^\s+\S/.test(line) && (currentMode === 'scalar' || currentMode === 'pending')) {
      const prev = typeof fields[currentKey] === 'string' ? fields[currentKey] : '';
      fields[currentKey] = prev ? `${prev} ${line.trim()}` : line.trim();
      currentMode = 'scalar';
    }
  }

  return { fields, body: rawContent.slice(match[0].length) };
}

/**
 * Mirrors github-slugger / Astro content collection slug generation for Unicode filenames.
 */
function toAstroSlug(stem = '') {
  return String(stem)
    .trim()
    .toLowerCase()
    .replace(/\s/g, '-')
    .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '');
}

let cachedSignature = '';
let cachedIndex = null;

function buildPostIndex() {
  if (!fs.existsSync(BLOG_DIR)) return new Map();

  const entries = fs
    .readdirSync(BLOG_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(md|mdx|markdown)$/i.test(entry.name));

  let maxMtime = 0;
  for (const entry of entries) {
    const stat = fs.statSync(path.join(BLOG_DIR, entry.name));
    if (stat.mtimeMs > maxMtime) maxMtime = stat.mtimeMs;
  }

  const sig = `${entries.length}:${maxMtime}`;
  if (cachedIndex && cachedSignature === sig) {
    return cachedIndex;
  }

  const index = new Map();

  for (const entry of entries) {
    const filePath = path.join(BLOG_DIR, entry.name);
    const raw = fs.readFileSync(filePath, 'utf8');
    const { fields, body } = parseFrontmatterBlock(raw);

    const stem = entry.name.replace(/\.(md|mdx|markdown)$/i, '');
    const astroSlug = toAstroSlug(stem);
    const legacySlug = typeof fields.legacySlug === 'string' ? fields.legacySlug.trim() : '';
    const canonicalSlug = legacySlug || astroSlug;
    const pillarId = PILLARS[fields.pillar] ? fields.pillar : 'engineering';
    const wordCount = body.replace(/\s+/g, '').length;
    const readTimeMin = Math.max(1, Math.ceil(wordCount / 400));
    const dateStr = fields.pubDate ? String(fields.pubDate).slice(0, 10) : '';

    const meta = {
      filePath: path.resolve(filePath),
      canonicalSlug,
      href: `/${canonicalSlug}/`,
      title: fields.title || stem,
      description: fields.description || '',
      dateStr,
      readTimeMin,
      pillarId,
      pillar: PILLARS[pillarId],
      format: fields.format === 'note' ? 'note' : 'essay',
      seriesName: fields.series && typeof fields.series === 'object' ? fields.series.name || '' : '',
      seriesLabel: fields.series && typeof fields.series === 'object' ? fields.series.label || '' : '',
    };

    const keys = new Set([
      canonicalSlug.toLowerCase(),
      astroSlug.toLowerCase(),
      stem.toLowerCase(),
      stem.toLowerCase().replace(/[：:《》？?，,！!（）()\s]+/g, '-').replace(/^-+|-+$/g, ''),
    ]);
    if (legacySlug) keys.add(legacySlug.toLowerCase());

    for (const key of keys) {
      if (key) index.set(key, meta);
    }
  }

  cachedSignature = sig;
  cachedIndex = index;
  return index;
}

function resolveInternalPost(url, postIndex, currentFilePath = '') {
  if (!url || typeof url !== 'string') return null;

  let pathname = '';
  let hash = '';

  if (url.startsWith('/') && !url.startsWith('//')) {
    const hashIdx = url.indexOf('#');
    pathname = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
    hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  } else if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (!INTERNAL_ORIGINS.has(parsed.origin)) return null;
      pathname = parsed.pathname;
      hash = parsed.hash || '';
    } catch {
      return null;
    }
  } else {
    return null;
  }

  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    // Keep raw pathname if percent-decoding fails
  }

  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  if (!trimmed || trimmed.includes('/')) return null;

  const meta = postIndex.get(trimmed.toLowerCase());
  if (!meta) return null;
  if (currentFilePath && path.resolve(currentFilePath) === meta.filePath && !hash) return null;

  return { meta, hash };
}

function extractNodeText(node) {
  if (!node || typeof node !== 'object') return '';
  if (typeof node.value === 'string') return node.value;
  if (Array.isArray(node.children)) {
    return node.children.map(extractNodeText).join('');
  }
  return '';
}

function deriveKicker(linkText, metaTitle) {
  const clean = (linkText || '').trim();
  if (!clean) return '';

  const prefixMatch = clean.match(/^(返回总论|继续阅读|延伸阅读|专题深读|阅读总论|相关阅读|见续篇|见第三篇|见)[：:\s]*(.+)$/);
  if (prefixMatch) {
    return prefixMatch[1];
  }

  if (clean.length < 18 && !metaTitle.includes(clean)) {
    return clean;
  }

  return '';
}

function extractStandaloneInternalLink(paragraphNode, postIndex, currentFilePath) {
  if (!paragraphNode || paragraphNode.type !== 'paragraph' || !Array.isArray(paragraphNode.children)) {
    return null;
  }

  const meaningful = paragraphNode.children.filter(
    (child) => !(child.type === 'text' && !child.value.trim()),
  );

  if (meaningful.length !== 1 || meaningful[0].type !== 'link') return null;

  const linkNode = meaningful[0];
  const resolved = resolveInternalPost(linkNode.url, postIndex, currentFilePath);
  if (!resolved) return null;

  const linkText = extractNodeText(linkNode);
  return {
    ...resolved,
    kicker: deriveKicker(linkText, resolved.meta.title),
  };
}

function collectInternalLinks(node, postIndex, currentFilePath, seen = new Map()) {
  if (!node || typeof node !== 'object') return seen;

  if (node.type === 'link' && node.url) {
    const resolved = resolveInternalPost(node.url, postIndex, currentFilePath);
    if (resolved) {
      const key = `${resolved.meta.canonicalSlug}${resolved.hash}`;
      if (!seen.has(key)) {
        seen.set(key, {
          ...resolved,
          kicker: deriveKicker(extractNodeText(node), resolved.meta.title),
        });
      }
    }
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      collectInternalLinks(child, postIndex, currentFilePath, seen);
    }
  }

  return seen;
}

function renderArticleCardHtml(meta, { hash = '', kicker = '', compact = false } = {}) {
  const href = `${meta.href}${hash}`;
  const pillar = meta.pillar;
  const formatLabel = meta.format === 'note' ? '短札' : meta.format === 'observation' ? '外部观察' : '正文';
  const badgeStyle = `color:${pillar.color};background-color:${pillar.badgeBg};border-color:${pillar.color}40;`;
  const kickerHtml = kicker
    ? `<span class="article-embed-kicker">${escapeHtml(kicker)}</span>`
    : '';
  const seriesHtml = meta.seriesName
    ? `<span class="article-embed-series">${escapeHtml(meta.seriesName)}${meta.seriesLabel ? ` · ${escapeHtml(meta.seriesLabel)}` : ''}</span>`
    : '';
  const descHtml = !compact && meta.description
    ? `<p class="article-embed-desc">${escapeHtml(meta.description)}</p>`
    : '';

  return `<a class="article-embed-card${compact ? ' is-compact' : ''} not-prose" href="${escapeHtml(href)}" style="--embed-accent:${pillar.color};">
  <div class="article-embed-top">
    <div class="article-embed-badges">
      ${kickerHtml}
      <span class="article-embed-pillar" style="${badgeStyle}">${escapeHtml(pillar.icon)} ${escapeHtml(pillar.name)}</span>
      <span class="article-embed-format">${formatLabel}</span>
    </div>
    <span class="article-embed-meta">${meta.dateStr ? `${escapeHtml(meta.dateStr)} · ` : ''}约 ${meta.readTimeMin} 分钟</span>
  </div>
  <div class="article-embed-title">${escapeHtml(meta.title)}</div>
  ${descHtml}
  <div class="article-embed-footer">
    <div class="article-embed-footer-left">${seriesHtml}</div>
    <span class="article-embed-cta">阅读全文 →</span>
  </div>
</a>`;
}

function transformListNode(listNode, postIndex, currentFilePath) {
  if (listNode.ordered || !Array.isArray(listNode.children) || listNode.children.length === 0) {
    return null;
  }

  const segments = [];
  let currentNormalItems = [];
  let currentCards = [];
  let hasAnyCard = false;

  function flushNormal() {
    if (currentNormalItems.length > 0) {
      segments.push({
        type: 'list',
        ordered: false,
        start: listNode.start,
        spread: listNode.spread,
        children: currentNormalItems,
      });
      currentNormalItems = [];
    }
  }

  function flushCards() {
    if (currentCards.length > 0) {
      const gridClass = currentCards.length > 1 ? 'article-embed-grid not-prose' : 'article-embed-single not-prose';
      const cardsHtml = currentCards
        .map(({ meta, hash, kicker }) =>
          renderArticleCardHtml(meta, { hash, kicker, compact: currentCards.length > 2 }),
        )
        .join('\n');
      segments.push({
        type: 'html',
        value: `<div class="${gridClass}">\n${cardsHtml}\n</div>`,
      });
      currentCards = [];
    }
  }

  for (const item of listNode.children) {
    if (
      item.type === 'listItem' &&
      Array.isArray(item.children) &&
      item.children.length === 1 &&
      item.children[0].type === 'paragraph'
    ) {
      const extracted = extractStandaloneInternalLink(item.children[0], postIndex, currentFilePath);
      if (extracted) {
        flushNormal();
        currentCards.push(extracted);
        hasAnyCard = true;
        continue;
      }
    }

    flushCards();
    currentNormalItems.push(item);
  }

  flushNormal();
  flushCards();

  return hasAnyCard ? segments : null;
}

export default function remarkArticleCards() {
  return (tree, file) => {
    const postIndex = buildPostIndex();
    if (postIndex.size === 0) return;

    const currentFilePath = file?.history?.[0] || '';

    function walkChildren(parent) {
      if (!parent || !Array.isArray(parent.children)) return;

      const nextChildren = [];

      for (const child of parent.children) {
        if (!child || typeof child !== 'object') {
          nextChildren.push(child);
          continue;
        }

        // 1. Standalone internal post link paragraph -> Embed Card
        if (child.type === 'paragraph' && parent.type === 'root') {
          const standalone = extractStandaloneInternalLink(child, postIndex, currentFilePath);
          if (standalone) {
            nextChildren.push({
              type: 'html',
              value: `<div class="article-embed-single not-prose">\n${renderArticleCardHtml(standalone.meta, {
                hash: standalone.hash,
                kicker: standalone.kicker,
              })}\n</div>`,
            });
            continue;
          }
        }

        // 2. Unordered list containing standalone internal post links -> Card Grid
        if (child.type === 'list' && parent.type === 'root') {
          const transformedSegments = transformListNode(child, postIndex, currentFilePath);
          if (transformedSegments) {
            nextChildren.push(...transformedSegments);
            continue;
          }
        }

        // 3. Cross-reference blockquote (excluding GFM callouts already converted by remarkCallouts)
        if (child.type === 'blockquote' && !child.data?.hName) {
          const refs = [...collectInternalLinks(child, postIndex, currentFilePath).values()];
          if (refs.length > 0) {
            const cardsHtml = refs
              .map(({ meta, hash }) => renderArticleCardHtml(meta, { hash, compact: refs.length > 1 }))
              .join('\n');

            const noteWrapper = {
              type: 'blockquote',
              data: {
                hName: 'div',
                hProperties: { className: 'article-ref-note' },
              },
              children: child.children,
            };

            const boxNode = {
              type: 'blockquote',
              data: {
                hName: 'div',
                hProperties: { className: 'article-ref-box' },
              },
              children: [
                noteWrapper,
                {
                  type: 'html',
                  value: `<div class="article-ref-cards ${refs.length > 1 ? 'is-multi ' : ''}not-prose">\n${cardsHtml}\n</div>`,
                },
              ],
            };

            nextChildren.push(boxNode);
            continue;
          }
        }

        walkChildren(child);
        nextChildren.push(child);
      }

      parent.children = nextChildren;
    }

    walkChildren(tree);
  };
}
