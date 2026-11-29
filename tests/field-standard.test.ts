import { describe, expect, it } from 'vitest';
import { initFields } from '../src/fields';
import { getFields } from '../src/fields/FieldRegistry';
import { defaultProperty } from '../src/fields/types';
import { buildDefaultPreset } from '../src/presets/PresetFieldFactory';
import type { MediaType } from '../src/types';

initFields();

const mediaTypes: MediaType[] = ['anime', 'movie', 'series', 'game'];

// properties that intentionally keep a provider-specific spelling or are the
// canonical key itself; everything else must follow the camelCase rule.
const property = (type: MediaType, key: string): string =>
	defaultProperty(getFields(type).find((f) => f.key === key)!);

describe('field property standard', () => {
	it('uses camelCase ASCII names without underscores', () => {
		for (const type of mediaTypes) {
			for (const field of getFields(type)) {
				const name = defaultProperty(field);
				expect(name, `${type}.${field.key}`).toMatch(/^[a-z][a-zA-Z0-9]*$/);
			}
		}
	});

	it('never repeats a property inside one field set', () => {
		for (const type of mediaTypes) {
			const names = getFields(type).map(defaultProperty);
			expect(new Set(names).size, type).toBe(names.length);
		}
	});

	it('renames provider keys to the shared default properties', () => {
		expect(property('anime', 'bannerImage')).toBe('banner');
		expect(property('anime', 'idMal')).toBe('malId');
		expect(property('anime', 'title_en')).toBe('titleEn');
		expect(property('anime', 'title_jp')).toBe('titleJp');
		expect(property('anime', 'title_ro')).toBe('titleRo');
		expect(property('anime', 'title_ru')).toBe('titleRu');
		expect(property('anime', 'countryOfOrigin')).toBe('country');
		expect(property('anime', 'duration')).toBe('runtimeMinutes');
		expect(property('anime', 'notes')).toBe('review');
		expect(property('anime', 'seasonInt')).toBe('seasonNumber');
		expect(property('anime', 'source')).toBe('sourceMaterial');

		expect(property('game', 'banner')).toBe('banner');
		expect(property('game', 'esrb_rating')).toBe('esrbRating');
		expect(property('game', 'ratings_count')).toBe('ratingsCount');
		expect(property('game', 'metacritic_url')).toBe('metacriticUrl');
		expect(property('game', 'playtime')).toBe('playtimeHours');
		expect(property('game', 'platform')).toBe('playedOn');

		expect(property('movie', 'runtime')).toBe('runtimeMinutes');
		expect(property('movie', 'director')).toBe('directors');
		expect(property('movie', 'writer')).toBe('writers');
		expect(property('movie', 'language')).toBe('languages');
		expect(property('movie', 'country')).toBe('countries');
		expect(property('movie', 'metascore')).toBe('metacritic');
		expect(property('movie', 'released')).toBe('releaseDate');
	});

	it('names list properties in the plural', () => {
		// collective nouns are already plural in meaning and stay as-is
		const collective = new Set(['airingSchedule']);
		for (const type of mediaTypes) {
			for (const field of getFields(type)) {
				if (field.type !== 'array') continue;
				const name = defaultProperty(field);
				if (collective.has(name)) continue;
				expect(name, `${type}.${field.key}`).toMatch(/s$/);
			}
		}
	});

	it('writes the standard names into a fresh preset', () => {
		const preset = buildDefaultPreset('anime');
		expect(preset.fields.find((f) => f.apiKey === 'bannerImage')?.property).toBe('banner');
		expect(preset.fields.find((f) => f.apiKey === 'notes')?.property).toBe('review');
	});

	it('replaces the duplicate production field with studios', () => {
		const keys = getFields('movie').map((f) => f.key);
		expect(keys).toContain('studios');
		expect(keys).not.toContain('production');
	});

	it('has no banner field for OMDb media without wide artwork', () => {
		for (const type of ['movie', 'series'] as const) {
			expect(getFields(type).some((f) => defaultProperty(f) === 'banner')).toBe(false);
		}
	});
});
