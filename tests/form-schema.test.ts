import { describe, expect, it } from 'vitest';
import { initFields } from '../src/fields';
import { buildFormSchema, humanize, readFormValue } from '../src/ui/form/schema';
import type { MediaPreset } from '../src/presets/types';

initFields();

const preset: MediaPreset = {
	name: 'Main',
	isDefault: true,
	fields: [
		{ id: 'f1', apiKey: 'title', property: 'title', type: 'string', order: 0, sync: false, inForm: true },
		{ id: 'f2', apiKey: 'score', property: 'score', type: 'number', order: 1, sync: true },
		{ id: 'f3', apiKey: 'myStatus', property: 'MediaStatus', type: 'string', order: 2, sync: true },
		{ id: 'f4', apiKey: 'description', property: 'description', type: 'string', order: 3, sync: false, inForm: true },
		{ id: 'f5', apiKey: 'genres', property: 'genres', type: 'array', order: 4, sync: false, inForm: true },
		{ id: 'f6', apiKey: 'customThing', property: 'custom_thing', type: 'string', order: 5, sync: false, inForm: true },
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

	it('renders YAML Date values as an ISO string', () => {
		expect(readFormValue({ startedAt: new Date(2024, 2, 2) }, 'startedAt', 'startedAt')).toBe('2024-03-02');
	});

	it('humanizes unknown keys', () => {
		expect(humanize('advancedScores.Story')).toBe('Advanced Scores Story');
	});

	it('shows only fields marked inForm (personal fields fall back to on)', () => {
		const schema = buildFormSchema(
			'anime',
			{
				name: 'Main',
				isDefault: true,
				fields: [
					// personal, no explicit flag -> included by fallback
					{ id: 'a', apiKey: 'score', property: 'score', type: 'number', order: 0, sync: true },
					// identity, no flag -> excluded
					{ id: 'b', apiKey: 'title', property: 'title', type: 'string', order: 1, sync: false },
					// explicitly enabled non-personal -> included
					{ id: 'c', apiKey: 'description', property: 'description', type: 'string', order: 2, sync: false, inForm: true },
					// explicitly disabled -> excluded
					{ id: 'd', apiKey: 'notes', property: 'notes', type: 'string', order: 3, sync: true, inForm: false },
				],
			},
			{ score: 8, title: 'X', description: 'D', notes: 'n' },
		);
		const keys = schema.groups.flatMap((g) => g.fields).map((f) => f.apiKey).sort();
		expect(keys).toEqual(['description', 'score']);
	});

	it('expands custom advanced scores into editable numeric fields', () => {
		const schema = buildFormSchema(
			'anime',
			{
				name: 'Main',
				isDefault: true,
				fields: [
					{ id: 'a', apiKey: 'advancedScores', property: 'advancedScores', type: 'object', order: 0, sync: true, inForm: true },
				],
			},
			{ aS_story: 8, aS_visualDirection: 8.5, other: 'x' },
		);
		const fields = schema.groups.flatMap((g) => g.fields);
		const byProperty = (property: string) => fields.find((f) => f.property === property)!;
		expect(byProperty('aS_story').value).toBe(8);
		expect(byProperty('aS_story').widget).toBe('number');
		expect(byProperty('aS_story').label).toBe('Story');
		expect(byProperty('aS_visualDirection').label).toBe('Visual Direction');
		expect(fields.some((f) => f.property === 'other')).toBe(false);
	});
});
