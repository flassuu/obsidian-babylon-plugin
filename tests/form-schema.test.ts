import { describe, expect, it } from 'vitest';
import { initFields } from '../src/fields';
import { buildFormSchema, humanize, readFormValue } from '../src/ui/form/schema';
import type { MediaPreset } from '../src/presets/types';

initFields();

const preset: MediaPreset = {
	name: 'Main',
	isDefault: true,
	fields: [
		{ id: 'f1', apiKey: 'title', property: 'title', type: 'string', order: 0, sync: false },
		{ id: 'f2', apiKey: 'score', property: 'score', type: 'number', order: 1, sync: true },
		{ id: 'f3', apiKey: 'myStatus', property: 'MediaStatus', type: 'string', order: 2, sync: true },
		{ id: 'f4', apiKey: 'description', property: 'description', type: 'string', order: 3, sync: false },
		{ id: 'f5', apiKey: 'genres', property: 'genres', type: 'array', order: 4, sync: false },
		{ id: 'f6', apiKey: 'customThing', property: 'custom_thing', type: 'string', order: 5, sync: false },
	],
};

describe('form schema', () => {
	it('resolves a widget per field', () => {
		const fm = {
			title: 'One Piece',
			score: 8.5,
			MediaStatus: 'CURRENT',
			description: 'Pirates',
			genres: ['Action', 'Adventure'],
			custom_thing: 'x',
		};
		const schema = buildFormSchema('anime', preset, fm);
		const fields = schema.groups.flatMap((g) => g.fields);
		const byKey = (key: string) => fields.find((f) => f.apiKey === key)!;

		expect(byKey('score').widget).toBe('rating');
		expect(byKey('myStatus').widget).toBe('select');
		expect(byKey('description').widget).toBe('textarea');
		expect(byKey('genres').widget).toBe('list');
		expect(byKey('title').widget).toBe('text');
		expect(byKey('customThing').widget).toBe('text');
	});

	it('reads values by property and apiKey', () => {
		const fm = { MediaStatus: 'CURRENT', score: 8.5, genres: ['Action'] };
		const schema = buildFormSchema('anime', preset, fm);
		const fields = schema.groups.flatMap((g) => g.fields);
		expect(fields.find((f) => f.apiKey === 'myStatus')?.value).toBe('CURRENT');
		expect(fields.find((f) => f.apiKey === 'score')?.value).toBe(8.5);
		expect(fields.find((f) => f.apiKey === 'genres')?.value).toEqual(['Action']);
	});

	it('groups fields in category order', () => {
		const schema = buildFormSchema('anime', preset, {});
		const categories = schema.groups.map((g) => g.category);
		// identity/title comes before personal score
		expect(categories.indexOf('identity')).toBeLessThan(categories.indexOf('personal'));
	});

	it('matches frontmatter keys case-insensitively', () => {
		expect(readFormValue({ Title: 'X' }, 'title', 'title')).toBe('X');
	});

	it('humanizes unknown keys', () => {
		expect(humanize('advancedScores.Story')).toBe('Advanced Scores Story');
	});
});
