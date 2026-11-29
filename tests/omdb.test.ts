import { describe, expect, it } from 'vitest';
import { buildOmdbDetails } from '../src/providers/omdb';
import { initFields } from '../src/fields';
import { buildDefaultPreset } from '../src/presets/PresetFieldFactory';
import { buildFrontmatter } from '../src/presets/PresetFrontmatter';

initFields();

const raw = {
	Title: 'Inception',
	Year: '2010',
	Rated: 'PG-13',
	Released: '16 Jul 2010',
	Runtime: '148 min',
	Genre: 'Action, Sci-Fi',
	Director: 'Christopher Nolan',
	Writer: 'Christopher Nolan',
	Actors: 'Leonardo DiCaprio, Joseph Gordon-Levitt',
	Plot: 'A thief who steals corporate secrets through dream-sharing.',
	Language: 'English, French',
	Country: 'United States',
	Awards: 'Won 4 Oscars.',
	Poster: 'https://example.com/inception.jpg',
	Ratings: [{ Source: 'Internet Movie Database', Value: '8.8/10' }],
	Metascore: '74',
	imdbRating: '8.8',
	imdbVotes: '2,000,000',
	imdbID: 'tt1375666',
	Type: 'movie',
	Production: 'N/A',
	Website: 'N/A',
	BoxOffice: '$836,836,967',
	Response: 'True',
};

describe('OMDb mapping', () => {
	const details = buildOmdbDetails(raw, 'tt1375666');

	it('maps flat OMDb fields into MediaDetails', () => {
		expect(details.title).toBe('Inception');
		expect(details.year).toBe(2010);
		expect(details.provider).toBe('omdb');
		expect(details.sourceId).toBe('tt1375666');
		expect(details.genres).toEqual(['Action', 'Sci-Fi']);
		expect(details.runtime).toBe(148);
		expect(details.imdbRating).toBe(8.8);
		expect(details.metascore).toBe(74);
		expect(details.siteUrl).toBe('https://www.imdb.com/title/tt1375666/');
	});

	it('normalizes N/A values to null or empty arrays', () => {
		expect(details.production).toBeNull();
		expect(details.website).toBeNull();
		expect(buildOmdbDetails({ ...raw, Genre: 'N/A' }, 'tt1').genres).toEqual([]);
	});

	it('parses series years, seasons and comma lists', () => {
		const series = buildOmdbDetails(
			{ ...raw, Type: 'series', Year: '2008–2013', totalSeasons: '5', Runtime: '49 min' },
			'tt0903747',
		);
		expect(series.year).toBe(2008);
		expect(series.seasons).toBe(5);
		expect(series.runtime).toBe(49);
		expect(series.format).toBe('series');
	});
});

describe('movie preset', () => {
	it('builds a default preset from the video field set', () => {
		const preset = buildDefaultPreset('movie');
		const apiKeys = preset.fields.map((f) => f.apiKey);
		expect(apiKeys).toEqual(expect.arrayContaining(['title', 'year', 'cover', 'genres', 'runtime', 'imdbRating']));
		expect(apiKeys.slice(-2)).toEqual(['sourceId', 'provider']);
	});

	it('renders OMDb details through the preset', () => {
		const details = buildOmdbDetails(raw, 'tt1375666');
		const fm = buildFrontmatter(details, buildDefaultPreset('movie'));
		expect(fm).toContain('title: Inception');
		expect(fm).toContain('year: 2010');
		expect(fm).toContain('genres:\n  - "Action"\n  - "Sci-Fi"');
		expect(fm).toContain('runtimeMinutes: 148');
		expect(fm).toContain('imdbRating: 8.8');
		expect(fm).toContain('sourceId: tt1375666');
		expect(fm).toContain('provider: omdb');
	});
});
