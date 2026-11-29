import type { ContentProvider, MediaDetails, MediaType, ProviderId, SearchResult } from '../types';
import { fetchJson } from '../utils/fetcher';

const OMDB_API = 'https://www.omdbapi.com/';

type RawValue = string | number | boolean | null | undefined;

function text(value: RawValue): string | null {
	if (value === null || value === undefined) return null;
	const s = String(value).trim();
	return s === '' || s === 'N/A' ? null : s;
}

function number(value: RawValue): number | null {
	if (value === null || value === undefined) return null;
	const n = parseFloat(String(value).replace(/[^0-9.]/g, ''));
	return Number.isFinite(n) ? n : null;
}

function year(value: RawValue): number | null {
	if (value === null || value === undefined) return null;
	const m = String(value).match(/\d{4}/);
	return m ? Number(m[0]) : null;
}

function list(value: RawValue): string[] {
	const s = text(value);
	if (!s) return [];
	return s.split(',').map((v) => v.trim()).filter(Boolean);
}

function runtimeMinutes(value: RawValue): number | null {
	const s = text(value);
	if (!s) return null;
	const m = s.match(/(\d+)/);
	return m ? Number(m[1]) : null;
}

interface OmdSearchItem {
	Title?: string;
	Year?: string;
	imdbID?: string;
	Type?: string;
	Poster?: string;
}

// map a raw OMDb details response into the plugin's flat MediaDetails shape
export function buildOmdbDetails(data: Record<string, unknown>, imdbId: string): MediaDetails {
	const ratings = Array.isArray(data['Ratings']) ? data['Ratings'] : undefined;
	const imdbRating = number(data['imdbRating'] as RawValue);
	return {
		title: text(data['Title'] as RawValue) ?? 'Unknown',
		originalTitle: null,
		year: year(data['Year'] as RawValue),
		description: text(data['Plot'] as RawValue),
		cover: text(data['Poster'] as RawValue),
		genres: list(data['Genre'] as RawValue),
		studios: list(data['Production'] as RawValue),
		averageScore: imdbRating,
		siteUrl: `https://www.imdb.com/title/${imdbId}/`,
		format: text(data['Type'] as RawValue),
		episodes: null,
		sourceId: imdbId,
		provider: 'omdb',
		// provider-specific fields, keyed like the video field definitions
		released: text(data['Released'] as RawValue),
		rated: text(data['Rated'] as RawValue),
		runtime: runtimeMinutes(data['Runtime'] as RawValue),
		director: list(data['Director'] as RawValue),
		writer: list(data['Writer'] as RawValue),
		actors: list(data['Actors'] as RawValue),
		language: list(data['Language'] as RawValue),
		country: list(data['Country'] as RawValue),
		awards: text(data['Awards'] as RawValue),
		production: text(data['Production'] as RawValue),
		website: text(data['Website'] as RawValue),
		boxOffice: text(data['BoxOffice'] as RawValue),
		seasons: number(data['totalSeasons'] as RawValue),
		imdbRating,
		imdbVotes: text(data['imdbVotes'] as RawValue),
		metascore: number(data['Metascore'] as RawValue),
		ratings,
	};
}

export class OmdProvider implements ContentProvider {
	id: ProviderId = 'omdb';
	mediaTypes: MediaType[] = ['movie', 'series'];
	requiresKey = true;

	private apiKey = '';

	setApiKey(key: string): void {
		this.apiKey = key.trim();
	}

	isConfigured(): boolean {
		return this.apiKey !== '';
	}

	private async request(params: Record<string, string>): Promise<Record<string, unknown>> {
		if (!this.apiKey) throw new Error('OMDb API key is not configured');
		const query = new URLSearchParams({ apikey: this.apiKey, ...params });
		return await fetchJson(`${OMDB_API}?${query.toString()}`, 'GET') as Record<string, unknown>;
	}

	async search(query: string, mediaType?: MediaType): Promise<SearchResult[]> {
		if (!this.apiKey) throw new Error('OMDb API key is not configured');

		const params: Record<string, string> = { s: query };
		if (mediaType === 'movie' || mediaType === 'series') params['type'] = mediaType;

		const data = await this.request(params);
		if (data['Response'] === 'False') return [];

		const items = (data['Search'] as OmdSearchItem[] | undefined) ?? [];
		return items
			.filter((item) => !!item.imdbID && !!item.Title)
			.map((item) => ({
				provider: 'omdb',
				sourceId: String(item.imdbID),
				title: String(item.Title),
				year: year(item.Year),
				subtitle: text(item.Type),
				cover: text(item.Poster),
				raw: item,
			}));
	}

	async fetchDetails(sourceId: string, raw?: unknown): Promise<MediaDetails | null> {
		const rawItem = (raw ?? {}) as OmdSearchItem;
		const imdbId = String(rawItem.imdbID ?? sourceId);
		if (!imdbId) return null;

		const data = await this.request({ i: imdbId, plot: 'full' });
		if (data['Response'] === 'False') return null;

		return buildOmdbDetails(data, imdbId);
	}
}
