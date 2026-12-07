// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	site: 'https://jissuo.com',
	redirects: {
		'/blog/projects/nexora/architecture/optimistic-lock': '/blog/projects/nexora/application-design/concurrency/optimistic-lock',
		'/blog/ai': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/architecture/context-manager-flow': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/architecture/llm-code-responsibility': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/architecture/rag-context-engineering': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/evaluation/ablation-dashboard': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/evaluation/latency-slo': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/evaluation/quality-observability': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/evaluation/retrieval-metrics': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/memory/atomic-memory': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/memory/entity-resolution': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/memory/source-provenance': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/memory/structured-output': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/memory/temporal-memory': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/pipeline/incremental-ingestion': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/pipeline/job-claim-lease': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/pipeline/queue-dual-write': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/pipeline/retry-backpressure': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/retrieval/adaptive-retrieval': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/retrieval/hybrid-graph': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/security/data-boundaries': '/blog/ai/architecture/from-rag-to-context-manager',
		'/blog/ai/security/injection-poisoning': '/blog/ai/architecture/from-rag-to-context-manager',
		'/series/ai-context-manager': '/blog/ai/architecture/from-rag-to-context-manager',
		'/topics/ai/evaluation': '/blog/ai/architecture/from-rag-to-context-manager',
		'/topics/ai/memory': '/blog/ai/architecture/from-rag-to-context-manager',
		'/topics/ai/pipeline': '/blog/ai/architecture/from-rag-to-context-manager',
		'/topics/ai/retrieval': '/blog/ai/architecture/from-rag-to-context-manager',
		'/topics/ai/security': '/blog/ai/architecture/from-rag-to-context-manager',
	},
	integrations: [mdx(), sitemap()],
	markdown: {
		syntaxHighlight: { type: 'shiki', excludeLangs: ['mermaid', 'math'] },
		shikiConfig: {
			themes: { light: 'github-light', dark: 'github-dark' },
		},
	},
});
