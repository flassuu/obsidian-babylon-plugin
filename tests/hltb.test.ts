import { describe, expect, it } from 'vitest';
import { buildSearchPayload, mapHltbTimes, pickBestHltbMatch } from '../src/providers/hltb';

const items = [
	{ game_id: 26286, game_name: 'Hollow Knight', comp_main: 97148, comp_plus: 149902, comp_100: 236285 },
	{ game_id: 66081, game_name: 'Hollow Knight - The Grimm Troupe', comp_main: 8723 },
	{ game_id: 65945, game_name: 'Hollow Knight: Silksong', comp_main: 101615 },
];

describe('HowLongToBeat matching', () => {
	it('picks the base game over its DLC', () => {
		expect(pickBestHltbMatch(items, 'Hollow Knight')?.game_id).toBe(26286);
	});

	it('picks the sequel for a longer query', () => {
		expect(pickBestHltbMatch(items, 'Hollow Knight Silksong')?.game_id).toBe(65945);
	});

	it('is case and punctuation insensitive', () => {
		const match = pickBestHltbMatch(
			[{ game_id: 5, game_name: 'Hollow Knight: Silksong' }],
			'hollow knight silksong',
		);
		expect(match?.game_id).toBe(5);
	});

	it('rejects an unrelated result', () => {
		expect(pickBestHltbMatch([{ game_id: 1, game_name: 'Chess' }], 'Hollow Knight')).toBeNull();
	});
});

describe('completion time mapping', () => {
	it('converts second values to rounded hours', () => {
		const times = mapHltbTimes({ game_id: 26286, comp_main: 97148, comp_plus: 149902, comp_100: 236285 });
		expect(times.mainStory).toBe(27);
		expect(times.mainExtra).toBe(41.6);
		expect(times.completionist).toBe(65.6);
		expect(times.url).toBe('https://howlongtobeat.com/game/26286');
	});

	it('keeps hour values as hours', () => {
		expect(mapHltbTimes({ game_id: 1, comp_main: 12.5 }).mainStory).toBe(12.5);
	});

	it('treats zero and missing values as no data', () => {
		expect(mapHltbTimes({ game_id: 1, comp_main: 0, comp_plus: 0, comp_100: 0 })).toEqual({
			mainStory: null,
			mainExtra: null,
			completionist: null,
			url: 'https://howlongtobeat.com/game/1',
		});
		expect(mapHltbTimes(null)).toEqual({
			mainStory: null,
			mainExtra: null,
			completionist: null,
			url: null,
		});
	});
});

describe('search payload', () => {
	it('matches the site request shape', () => {
		const payload = buildSearchPayload('  Hollow Knight  ');
		expect(payload['searchType']).toBe('games');
		expect(payload['searchTerms']).toEqual(['Hollow', 'Knight']);
		expect(payload['size']).toBe(20);
		expect(payload['useCache']).toBe(true);
		const options = payload['searchOptions'] as {
			games: { rangeCategory: string; sortCategory: string };
		};
		expect(options.games.rangeCategory).toBe('main');
		expect(options.games.sortCategory).toBe('popular');
	});
});
