import { describe, expect, it } from 'vitest';
import { parseFrontmatterText, splitFrontmatter } from '../src/utils/frontmatter';

describe('frontmatter parsing', () => {
	it('parses top-level scalars when the YAML parser yields nothing', () => {
		const raw = [
			'title: Frieren',
			'cover: "https://x/c.jpg"',
			'sourceId: 182255',
			'bannerImage: "https://x/b.jpg"',
			'description: null',
		].join('\n');
		const fm = parseFrontmatterText(raw);
		expect(fm['title']).toBe('Frieren');
		expect(fm['cover']).toBe('https://x/c.jpg');
		expect(fm['sourceId']).toBe('182255');
		expect(fm['bannerImage']).toBe('https://x/b.jpg');
		expect(fm['description']).toBeUndefined();
	});

	it('splits a block that carries a BOM and CRLF line endings', () => {
		const content = '\uFEFF---\r\ntitle: X\r\ncover: "https://x/c.jpg"\r\n---\r\n# Body';
		const block = splitFrontmatter(content);
		expect(block).not.toBeNull();
		expect(block?.raw).toContain('cover: "https://x/c.jpg"');
		expect(block?.body).toContain('# Body');
	});

	it('returns null when there is no frontmatter', () => {
		expect(splitFrontmatter('# Just a note')).toBeNull();
	});
});
