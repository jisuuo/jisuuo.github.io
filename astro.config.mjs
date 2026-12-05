// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	site: 'https://jissuo.com',
	redirects: {
		'/blog/projects/nexora/architecture/optimistic-lock': '/blog/projects/nexora/application-design/concurrency/optimistic-lock',
	},
	integrations: [mdx(), sitemap()],
	markdown: {
		syntaxHighlight: { type: 'shiki', excludeLangs: ['mermaid', 'math'] },
		shikiConfig: {
			themes: { light: 'github-light', dark: 'github-dark' },
		},
	},
});
