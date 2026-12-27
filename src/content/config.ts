import { defineCollection, z } from 'astro:content';

const blogCollection = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string().default(''),
    pubDate: z.coerce.date(),
    pillar: z.enum(['engineering', 'narrative', 'world']).default('engineering'),
    format: z.enum(['essay', 'note', 'observation']).default('essay'),
    topics: z
      .array(z.string().trim().min(1))
      .default([])
      .transform((items) => [...new Set(items.map((t) => t.replace(/\s+/g, ' ')))]),
    tags: z.array(z.string()).default([]),
    entities: z.array(z.string()).default([]),
    series: z.object({
      name: z.string().trim().min(1),
      order: z.number().optional(),
      label: z.string().trim().min(1).optional(),
    }).optional(),
    author: z.string().default('渥奇'),
    aiCompanion: z.string().default('Antigravity'),
    comments: z.boolean().default(true),
    layout: z.string().optional(),
    legacySlug: z.string().optional(),
  })
});

export const collections = {
  blog: blogCollection,
};
