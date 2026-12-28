import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkCallouts from './src/plugins/remark-callouts.mjs';
import remarkArticleCards from './src/plugins/remark-article-cards.mjs';
import rehypeOptimizeImages from './src/plugins/rehype-optimize-images.mjs';

export default defineConfig({
  site: 'https://unendev.github.io',
  output: 'static',
  integrations: [
    tailwind({
      applyBaseStyles: false,
    }),
    mdx(),
    sitemap({
      filter: (page) => !page.includes('/vault/'),
    }),
  ],
  markdown: {
    gfm: false,
    remarkPlugins: [[remarkGfm, { singleTilde: false }], remarkMath, remarkCallouts, remarkArticleCards],
    rehypePlugins: [rehypeKatex, rehypeOptimizeImages],
    shikiConfig: {
      theme: 'one-dark-pro',
      wrap: true,
    },
  },
});
