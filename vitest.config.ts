import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: {
		alias: {
			// the plugin is only meaningful inside Obsidian, so tests use a stub
			obsidian: new URL('./tests/mocks/obsidian.ts', import.meta.url).pathname,
		},
	},
	test: {
		environment: 'node',
		include: ['tests/**/*.test.ts'],
	},
});
