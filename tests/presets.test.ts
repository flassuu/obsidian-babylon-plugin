/* eslint-disable prefer-spread -- PresetFormatter#apply is a method, not Function#apply */
import { describe, expect, it } from 'vitest';
import { makeTFile } from './helpers';
import { initFields } from '../src/fields';
import { buildDefaultPreset } from '../src/presets/PresetFieldFactory';
import { PresetFormatter } from '../src/presets/PresetFormatter';
import { buildFrontmatter, resolveDetailsValue } from '../src/presets/PresetFrontmatter';
import { renderPresetBody, defaultBodyTemplate } from '../src/presets/PresetTemplate';
import type { MediaDetails } from '../src/types';
import type { MediaPreset } from '../src/presets/types';

initFields();

const details = {
	id: 21,
	title: 'One Piece',
	originalTitle: null,
	year: 1999,
	description: null,
	studios: [],
	siteUrl: null,
	cover: 'https://example.com/cover.jpg',
	genres: ['Action', 'Adventure'],
	synonyms: ['OP'],
	averageScore: 88,
	format: 'TV',
	status: 'RELEASING',
	episodes: 1000,
	progress: 1050,
	score: 86,
	myStatus: 'CURRENT',
	advancedScores: { Story: 8.5, Art: 9 },
	startedAt: { year: 2024, month: 3, day: 2 },
	completedAt: null,
	notes: 'note: with colon',
	repeat: 1,
	progressVolumes: null,
	sourceId: '21',
	provider: 'anilist',
} satisfies MediaDetails;

function renamedPreset(): MediaPreset {
	const base = buildDefaultPreset('anime');
	return {
		name: 'Main',
		isDefault: true,
		fields: base.fields.map((f) => {
			if (f.apiKey === 'myStatus') return { ...f, property: 'MediaStatus' };
			if (f.apiKey === 'score') {
				return { ...f, property: 'rating', format: { number: { scaleFrom: 100, scaleTo: 10, round: 1 } } };
			}
			return f;
		}),
	};
}

describe('default preset', () => {
	const preset = buildDefaultPreset('anime');

	it('includes core and personal fields exactly once', () => {
		expect(preset.fields).toHaveLength(22);
		const props = preset.fields.map((f) => f.property);
		expect(new Set(props).size).toBe(props.length);
		expect(preset.fields.map((f) => f.order)).toEqual([...Array(preset.fields.length).keys()]);
	});

	it('syncs personal fields and keeps identity fields read-only', () => {
		expect(preset.fields.filter((f) => f.sync)).toHaveLength(9);
		expect(preset.fields.find((f) => f.property === 'sourceId')?.sync).toBe(false);
	});

	it('applies sensible default formats', () => {
		expect(preset.fields.find((f) => f.property === 'myStatus')?.format).toEqual({ case: 'capitalize' });
		expect(preset.fields.find((f) => f.property === 'startedAt')?.format).toEqual({ dateFormat: 'YYYY-MM-DD' });
	});
});

describe('PresetFormatter', () => {
	const fmt = new PresetFormatter();

	it('applies case transforms', () => {
		expect(fmt.apply('CURRENT', { case: 'capitalize' })).toBe('Current');
		expect(fmt.apply('attack on titan', { case: 'title' })).toBe('Attack On Titan');
	});

	it('applies value maps and leaves misses untouched', () => {
		expect(fmt.apply('PLANNING', { valueMap: { PLANNING: 'Planning' } })).toBe('Planning');
		expect(fmt.apply('DROPPED', { valueMap: { PLANNING: 'Planning' } })).toBe('DROPPED');
	});

	it('formats dates from objects and ISO strings', () => {
		expect(fmt.apply({ year: 2024, month: 3, day: 2 }, { dateFormat: 'DD.MM.YYYY' })).toBe('02.03.2024');
		expect(fmt.apply('2024-03-02', { dateFormat: 'D MMM YYYY' })).toBe('2 Mar 2024');
	});

	it('scales numbers and rounds', () => {
		expect(fmt.apply(86, { number: { scaleFrom: 100, scaleTo: 10, round: 1 } })).toBe(8.6);
		expect(fmt.apply(85, { number: { scaleFrom: 100, scaleTo: 10, round: 1 } })).toBe(8.5);
	});

	it('is null safe', () => {
		expect(fmt.apply(null, { case: 'upper' })).toBeNull();
		expect(fmt.apply('', { case: 'upper' })).toBe('');
	});
});

describe('buildFrontmatter', () => {
	const preset = renamedPreset();
	const fm = buildFrontmatter(details, preset);
	const lines = fm.split('\n');

	it('keeps preset order and formats values', () => {
		expect(lines[0]).toBe('id: 21');
		expect(lines[1]).toBe('title: One Piece');
		expect(fm).toContain('rating: 8.6');
		expect(fm).toContain('MediaStatus: Current');
		expect(fm).toContain('startedAt: 2024-03-02');
	});

	it('uses the renamed property and drops the old one', () => {
		expect(fm).not.toMatch(/^myStatus:/m);
	});

	it('omits empty values and expands advanced scores into flat scalar keys', () => {
		expect(fm).not.toMatch(/^completedAt:/m);
		expect(fm).not.toMatch(/^advancedScores:/m);
		expect(fm).toContain('aS_story: 8.5');
		expect(fm).toContain('aS_art: 9');
	});

	it('expands advanced scores whatever type the preset stores', () => {
		const base = renamedPreset();
		const fields = base.fields.map((f) =>
			f.apiKey === 'advancedScores' ? { ...f, type: 'array' as const } : f,
		);
		const typedFm = buildFrontmatter(details, { ...base, fields });
		expect(typedFm).toContain('aS_story: 8.5');
		expect(typedFm).not.toContain('[object Object]');
		expect(typedFm).not.toContain('{"story"');
	});

	it('writes arrays as YAML block lists and quotes special strings', () => {
		expect(fm).toContain('genres:\n  - "Action"\n  - "Adventure"');
		expect(fm).toContain('review: "note: with colon"');
	});

	it('keeps identity fields at the end', () => {
		expect(lines.slice(-2)).toEqual(['sourceId: 21', 'provider: anilist']);
	});

	it('resolves advanced score sub-values from flat keys and raw objects', () => {
		expect(resolveDetailsValue({ advancedScore_story: 7.25 } as never, 'advancedScores.Story')).toBe(7.25);		expect(resolveDetailsValue({ advancedScores: { Story: 6.5 } } as never, 'advancedScores.Story')).toBe(6.5);
	});
});

describe('renderPresetBody', () => {
	const preset = renamedPreset();
	const template = [
		'---',
		'title: "{{title}}"',
		'---',
		'# {{title}}',
		'',
		'Status: {{MediaStatus}} | legacy: {{myStatus}} | rating {{rating}}/10',
		'Genres: {{genres}}',
		'',
		'```yaml',
		'{{genres_list}}',
		'```',
		'',
		'Unknown: {{nope}}',
	].join('\n');

	const app = {
		vault: {
			getAbstractFileByPath: () => makeTFile('Templates/anime.md'),
			read: async () => template,
		},
	};

	it('strips template frontmatter and renders aliases', async () => {
		const body = await renderPresetBody(app as never, 'Templates/anime.md', details, preset);
		expect(body.startsWith('# One Piece')).toBe(true);
		expect(body).toContain('Status: Current');
		expect(body).toContain('legacy: Current');
		expect(body).toContain('rating 8.6/10');
		expect(body).toContain('Genres: Action, Adventure');
		expect(body).toContain('  - "Action"\n  - "Adventure"');
		expect(body).toContain('Unknown: {{nope}}');
	});

	it('returns an empty body when the template is missing', async () => {
		const emptyApp = { vault: { getAbstractFileByPath: () => null, read: async () => '' } };
		expect(await renderPresetBody(emptyApp as never, 'Templates/none.md', details, preset)).toBe('');
	});

	it('exposes advanced scores as dotted placeholders', async () => {
		const app = {
			vault: {
				getAbstractFileByPath: () => makeTFile('Templates/anime.md'),
				read: async () => 'Story: {{advancedScores.story}} / Art: {{advancedScores.art}}',
			},
		};
		const body = await renderPresetBody(app as never, 'Templates/anime.md', details, preset);
		expect(body).toBe('Story: 8.5 / Art: 9');
	});
});

describe('defaultBodyTemplate', () => {
	it('puts a banner block above the title when the preset has one', () => {
		const body = defaultBodyTemplate(buildDefaultPreset('anime'));
		expect(body.startsWith('```babylon-banner\n```')).toBe(true);
		expect(body).toContain('# {{title}}');
	});
});

/* eslint-enable prefer-spread -- end of PresetFormatter#apply calls */
