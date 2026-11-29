import { describe, expect, it } from 'vitest';
import { buildRawgDetails } from '../src/providers/rawg';
import { initFields } from '../src/fields';
import { getFields } from '../src/fields/FieldRegistry';
import { buildDefaultPreset } from '../src/presets/PresetFieldFactory';
import { buildFrontmatter } from '../src/presets/PresetFrontmatter';
import { translations } from '../src/i18n';

initFields();

const raw = {
	id: 3498,
	slug: 'grand-theft-auto-v',
	name: 'Grand Theft Auto V',
	name_original: 'Grand Theft Auto V',
	description: '<p>An action-adventure game.</p>',
	description_raw: 'An action-adventure game set in Los Santos.',
	released: '2013-09-17',
	background_image: 'https://media.rawg.io/gta5.jpg',
	background_image_additional: 'https://media.rawg.io/gta5-banner.jpg',
	website: 'https://www.rockstargames.com/V/',
	rating: 4.47,
	ratings_count: 6500,
	metacritic: 92,
	metacritic_url: 'https://www.metacritic.com/game/grand-theft-auto-v/',
	playtime: 70,
	added: 20000,
	esrb_rating: { id: 4, name: 'Mature', slug: 'mature' },
	genres: [{ id: 4, name: 'Action' }, { id: 3, name: 'Adventure' }],
	platforms: [{ platform: { id: 4, name: 'PC' } }, { platform: { id: 18, name: 'PlayStation 4' } }],
	developers: [{ id: 1, name: 'Rockstar North' }],
	publishers: [{ id: 1, name: 'Rockstar Games' }],
	tags: [{ id: 1, name: 'Open World' }, { id: 2, name: 'Action' }],
	stores: [{ id: 1, store: { name: 'Steam' } }, { id: 2, store: { name: 'PlayStation Store' } }],
};

describe('RAWG mapping', () => {
	const details = buildRawgDetails(raw, '3498');

	it('maps the core fields into MediaDetails', () => {
		expect(details.title).toBe('Grand Theft Auto V');
		expect(details.originalTitle).toBe('Grand Theft Auto V');
		expect(details.year).toBe(2013);
		expect(details.provider).toBe('rawg');
		expect(details.sourceId).toBe('3498');
		expect(details.siteUrl).toBe('https://rawg.io/games/grand-theft-auto-v');
		expect(details.cover).toBe('https://media.rawg.io/gta5.jpg');
		expect(details.description).toBe('An action-adventure game set in Los Santos.');
	});

	it('flattens nested RAWG arrays into names', () => {
		expect(details.genres).toEqual(['Action', 'Adventure']);
		expect(details.platforms).toEqual(['PC', 'PlayStation 4']);
		expect(details.developers).toEqual(['Rockstar North']);
		expect(details.publishers).toEqual(['Rockstar Games']);
		expect(details.tags).toEqual(['Open World', 'Action']);
		expect(details.stores).toEqual(['Steam', 'PlayStation Store']);
	});

	it('maps ratings, banner and the ESRB label', () => {
		expect(details.banner).toBe('https://media.rawg.io/gta5-banner.jpg');
		expect(details.rating).toBe(4.47);
		expect(details.metacritic).toBe(92);
		expect(details.playtime).toBe(70);
		expect(details.esrb_rating).toBe('Mature');
	});

	it('falls back to stripping the HTML description', () => {
		const htmlOnly = buildRawgDetails({ ...raw, description_raw: undefined }, '3498');
		expect(htmlOnly.description).toBe('An action-adventure game.');
	});

	it('normalizes missing fields to null or empty arrays', () => {
		const sparse = buildRawgDetails({ id: 1, name: 'Mystery' }, '1');
		expect(sparse.year).toBeNull();
		expect(sparse.platforms).toEqual([]);
		expect(sparse.genres).toEqual([]);
		expect(sparse.esrb_rating).toBeNull();
	});
});

describe('game preset', () => {
	it('builds a default preset from the game field set', () => {
		const preset = buildDefaultPreset('game');
		const apiKeys = preset.fields.map((f) => f.apiKey);
		expect(apiKeys).toEqual(
			expect.arrayContaining([
				'title',
				'year',
				'cover',
				'banner',
				'genres',
				'platforms',
				'developers',
				'publishers',
				'rating',
				'metacritic',
				'playtime',
				'mainStoryTime',
				'completionistTime',
			]),
		);
		expect(apiKeys.slice(-2)).toEqual(['sourceId', 'provider']);
	});

	it('renders RAWG details through the preset', () => {
		const details = buildRawgDetails(raw, '3498');
		const fm = buildFrontmatter(details, buildDefaultPreset('game'));
		expect(fm).toContain('title: Grand Theft Auto V');
		expect(fm).toContain('year: 2013');
		expect(fm).toContain('platforms:\n  - "PC"\n  - "PlayStation 4"');
		expect(fm).toContain('metacritic: 92');
		expect(fm).toContain('playtimeHours: 70');
		expect(fm).toContain('sourceId: 3498');
		expect(fm).toContain('provider: rawg');
	});
});

describe('game field labels', () => {
	it('has an EN and RU label for every game field', () => {
		for (const field of getFields('game')) {
			expect(translations.en[field.labelKey], field.labelKey).toBeTruthy();
			expect(translations.ru[field.labelKey], field.labelKey).toBeTruthy();
		}
	});
});
