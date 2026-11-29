import { describe, expect, it } from 'vitest';
import { normalizeTag, normalizeTags } from '../src/utils/sanitize';

describe('Obsidian tag normalization', () => {
	it('turns provider tags into Obsidian-valid tags', () => {
		expect(normalizeTag('Coming of Age')).toBe('coming-of-age');
		expect(normalizeTag('Sci-Fi & Fantasy')).toBe('sci-fi-and-fantasy');
		expect(normalizeTag('#Action')).toBe('action');
		expect(normalizeTag('Slice  of Life')).toBe('slice-of-life');
	});

	it('drops duplicates and empties', () => {
		expect(normalizeTags(['Action', 'action', '', '  '])).toEqual(['action']);
	});
});
