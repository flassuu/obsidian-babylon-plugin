import { describe, expect, it } from 'vitest';
import { resolveImageUrl } from '../src/rendering/images';

describe('image resolution', () => {
	it('finds a cover from the conventional property', () => {
		expect(resolveImageUrl({ cover: 'https://a/cover.jpg' }, 'cover')).toBe('https://a/cover.jpg');
	});

	it('is case-insensitive', () => {
		expect(resolveImageUrl({ Cover: 'https://a/c.jpg' }, 'cover')).toBe('https://a/c.jpg');
	});

	it('finds a banner from bannerImage', () => {
		expect(resolveImageUrl({ bannerImage: 'https://a/b.jpg' }, 'banner')).toBe('https://a/b.jpg');
	});

	it('prefers an explicit property', () => {
		const fm = { cover: 'https://a/cover.jpg', my_poster: 'https://a/mine.jpg' };
		expect(resolveImageUrl(fm, 'cover', 'my_poster')).toBe('https://a/mine.jpg');
	});

	it('returns null when nothing is set', () => {
		expect(resolveImageUrl({ title: 'x' }, 'cover')).toBe(null);
		expect(resolveImageUrl({}, 'banner', 'missing')).toBe(null);
	});
});
