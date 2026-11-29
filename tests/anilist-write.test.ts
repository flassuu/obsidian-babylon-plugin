import { describe, expect, it } from 'vitest';
import { buildSaveVariables, mergeAdvancedScoreArray, parseFuzzyDate } from '../src/providers/anilistListWrite';

describe('AniList write adapter', () => {
	it('maps the flattened values to mutation variables', () => {
		const vars = buildSaveVariables('21', {
			progress: 12,
			score: 86,
			myStatus: 'current',
			notes: 'great',
			startedAt: '2024-01-02',
		});
		expect(vars).toMatchObject({
			mediaId: 21,
			status: 'CURRENT',
			progress: 12,
			score: 86,
			notes: 'great',
			startedAt: { year: 2024, month: 1, day: 2 },
		});
	});

	it('ignores unknown keys', () => {
		const vars = buildSaveVariables('21', { progress: 3, advancedScores: 'ignored' });
		expect(vars).not.toHaveProperty('advancedScores');
	});

	it('returns null when only the id is present', () => {
		expect(buildSaveVariables('21', {})).toBe(null);
		expect(buildSaveVariables('not-a-number', { progress: 1 })).toBe(null);
	});

	it('parses fuzzy dates', () => {
		expect(parseFuzzyDate('2024-03-02')).toEqual({ year: 2024, month: 3, day: 2 });
		expect(parseFuzzyDate('2024')).toEqual({ year: 2024, month: 1, day: 1 });
		expect(parseFuzzyDate('nope')).toBe(null);
	});

	it('merges advanced scores into the existing order', () => {
		const current = { Story: 8, 'Visual Direction': 8.5, Enjoyment: 9 };
		expect(mergeAdvancedScoreArray(current, { visualDirection: 7, enjoyment: 10 }))
			.toEqual([8, 7, 10]);
		expect(mergeAdvancedScoreArray(current, { unknown: 5 })).toBe(null);
		expect(mergeAdvancedScoreArray({}, { story: 5 })).toBe(null);
	});
});
