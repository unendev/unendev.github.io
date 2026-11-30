import type { CollectionEntry } from 'astro:content';

export type BlogPost = CollectionEntry<'blog'>;

export function getPostUrl(post: BlogPost): string {
  return `/${post.data.legacySlug || post.slug}/`;
}

export function formatPostDate(pubDate: Date | string): string {
  const d = pubDate instanceof Date ? pubDate : new Date(pubDate);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
  }
  return String(pubDate).slice(0, 10);
}

export function getPostReadStats(post: BlogPost): { wordCount: number; readTimeMin: number } {
  const textBody = post.body || '';
  const wordCount = textBody.replace(/\s+/g, '').length;
  const readTimeMin = Math.max(1, Math.ceil(wordCount / 400));
  return { wordCount, readTimeMin };
}

export interface SeriesContext {
  name: string;
  items: BlogPost[];
  currentIndex: number;
}

export function getSeriesContext(allPosts: BlogPost[], currentPost: BlogPost): SeriesContext | null {
  const seriesName = currentPost.data.series?.name?.trim();
  if (!seriesName) return null;

  const items = allPosts
    .filter((p) => p.data.series?.name?.trim() === seriesName)
    .sort((a, b) => {
      const orderA = a.data.series?.order ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.data.series?.order ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return new Date(a.data.pubDate).getTime() - new Date(b.data.pubDate).getTime();
    });

  if (items.length < 2) return null;

  const currentIndex = items.findIndex((p) => p.slug === currentPost.slug);
  return {
    name: seriesName,
    items,
    currentIndex,
  };
}

export interface RelatedPostItem {
  post: BlogPost;
  score: number;
  sharedTopics: string[];
  sharedEntities: string[];
}

export function getRelatedPosts(
  allPosts: BlogPost[],
  currentPost: BlogPost,
  options: { excludeSlugs?: Set<string>; limit?: number } = {},
): RelatedPostItem[] {
  const { excludeSlugs = new Set<string>(), limit = 4 } = options;
  const currentTopics = new Set(currentPost.data.topics || []);
  const currentEntities = new Set(currentPost.data.entities || []);

  const candidates: RelatedPostItem[] = [];

  for (const post of allPosts) {
    if (post.slug === currentPost.slug || excludeSlugs.has(post.slug)) continue;

    const sharedTopics = (post.data.topics || []).filter((t) => currentTopics.has(t));
    const sharedEntities = (post.data.entities || []).filter((e) => currentEntities.has(e));
    const samePillar = post.data.pillar === currentPost.data.pillar;
    const sameFormat = post.data.format === currentPost.data.format;

    const score =
      sharedTopics.length * 5 +
      sharedEntities.length * 3 +
      (samePillar ? 2 : 0) +
      (sameFormat ? 1 : 0);

    // Require genuine topical or entity overlap so unrelated posts never appear as filler
    if (sharedTopics.length > 0 || sharedEntities.length >= 2 || (sharedEntities.length >= 1 && samePillar)) {
      candidates.push({ post, score, sharedTopics, sharedEntities });
    }
  }

  return candidates
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(b.post.data.pubDate).getTime() - new Date(a.post.data.pubDate).getTime();
    })
    .slice(0, limit);
}
