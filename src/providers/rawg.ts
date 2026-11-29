import type { ContentProvider, MediaDetails, MediaType, ProviderId, SearchResult } from '../types';
import { fetchJson } from '../utils/fetcher';
import { stripHtml } from '../utils/sanitize';
import { fetchHltbTimes } from './hltb';

const RAWG_API = 'https://api.rawg.io/api';

type RawValue = string | number | boolean | null | undefined;

function text(value: RawValue): string | null {
	if (value === null || value === undefined) return null;
	const s = String(value).trim();
	return s === '' ? null : s;
}

function number(value: RawValue): number | null {
	if (value === null || value === undefined || value === '') return null;
	const n = typeof value === 'number' ? value : parseFloat(String(value));
	return Number.isFinite(n) ? n : null;
}

function year(value: RawValue): number | null {
	const s = text(value);
	if (!s) return null;
	const match = s.match(/\d{4}/);
	return match ? Number(match[0]) : null;
}

// pull string names out of RAWG's nested arrays (list -> {name} or
// {platform: {name}}), skipping empty and malformed entries
function names(
	value: unknown,
	pick: (item: Record<string, unknown>) => unknown,
): string[] {
	if (!Array.isArray(value)) return [];
	const out: string[] = [];
	for (const entry of value) {
		if (!entry || typeof entry !== 'object') continue;
		const picked = pick(entry as Record<string, unknown>);
		if (typeof picked === 'string' && picked.trim()) out.push(picked.trim());
	}
	return out;
}

function nested(obj: unknown, key: string): unknown {
	if (!obj || typeof obj !== 'object') return undefined;
	return (obj as Record<string, unknown>)[key];
}

// map a raw RAWG details response into the plugin's flat MediaDetails shape
export function buildRawgDetails(data: Record<string, unknown>, sourceId: string): MediaDetails {
	const released = text(data['released'] as RawValue);
	const slug = text(data['slug'] as RawValue);
	const id = number(data['id'] as RawValue) ?? Number(sourceId);
	const esrb = data['esrb_rating'];
	// the additional image is the wide backdrop; fall back to the cover so a
	// note always has a banner, mirroring the form header behavior
	const cover = text(data['background_image'] as RawValue);
	const banner = text(data['background_image_additional'] as RawValue) ?? cover;

	const details: MediaDetails = {
		title: text(data['name'] as RawValue) ?? 'Unknown',
		originalTitle: text(data['name_original'] as RawValue),
		year: year(released),
		description:
			text(data['description_raw'] as RawValue) ??
			(text(data['description'] as RawValue) ? stripHtml(String(data['description'])) : null),
		cover,
		genres: names(data['genres'], (item) => item['name']),
		studios: names(data['developers'], (item) => item['name']),
		averageScore: number(data['rating'] as RawValue),
		siteUrl: slug ? `https://rawg.io/games/${slug}` : id ? `https://rawg.io/games/${id}` : null,
		format: 'game',
		episodes: null,
		sourceId: id ? String(id) : sourceId,
		provider: 'rawg',
		// provider-specific fields, keyed like the game field definitions
		id: id || null,
		slug,
		banner,
		released,
		platforms: names(data['platforms'], (item) => nested(item['platform'], 'name')),
		developers: names(data['developers'], (item) => item['name']),
		publishers: names(data['publishers'], (item) => item['name']),
		tags: names(data['tags'], (item) => item['name']),
		stores: names(data['stores'], (item) => nested(item['store'], 'name')),
		website: text(data['website'] as RawValue),
		esrb_rating: text(nested(esrb, 'name') as RawValue),
		rating: number(data['rating'] as RawValue),
		ratings_count: number(data['ratings_count'] as RawValue),
		metacritic: number(data['metacritic'] as RawValue),
		metacritic_url: text(data['metacritic_url'] as RawValue),
		added: number(data['added'] as RawValue),
		playtime: number(data['playtime'] as RawValue),
	};

	return details;
}

interface RawgSearchItem {
	id?: number;
	name?: string;
	slug?: string;
	released?: string;
	background_image?: string;
	genres?: Array<{ name?: string }>;
}

export class RawgProvider implements ContentProvider {
	id: ProviderId = 'rawg';
	mediaTypes: MediaType[] = ['game'];
	requiresKey = true;

	private apiKey = '';
	private hltbEnabled = true;

	setApiKey(key: string): void {
		this.apiKey = key.trim();
	}

	setHltbEnabled(enabled: boolean): void {
		this.hltbEnabled = enabled;
	}

	isConfigured(): boolean {
		return this.apiKey !== '';
	}

	private async request(path: string, params: Record<string, string> = {}): Promise<Record<string, unknown>> {
		if (!this.apiKey) throw new Error('RAWG API key is not configured');
		const query = new URLSearchParams({ key: this.apiKey, ...params });
		return (await fetchJson(`${RAWG_API}${path}?${query.toString()}`, 'GET')) as Record<string, unknown>;
	}

	async search(query: string): Promise<SearchResult[]> {
		if (!this.apiKey) throw new Error('RAWG API key is not configured');

		const data = await this.request('/games', { search: query, page_size: '20' });
		const items = (data['results'] as RawgSearchItem[] | undefined) ?? [];

		return items
			.filter((item) => item.id !== undefined && !!text(item.name))
			.map((item) => {
				const genres = (item.genres ?? [])
					.map((g) => text(g.name))
					.filter((g): g is string => !!g)
					.slice(0, 2)
					.join(', ');
				return {
					provider: 'rawg',
					sourceId: String(item.id),
					title: text(item.name) ?? 'Unknown',
					year: year(item.released),
					subtitle: genres || null,
					cover: text(item.background_image),
					raw: item,
				};
			});
	}

	async fetchDetails(sourceId: string, raw?: unknown): Promise<MediaDetails | null> {
		const rawItem = (raw ?? {}) as RawgSearchItem;
		const id = String(rawItem.id ?? sourceId);
		if (!id) return null;

		const data = await this.request(`/games/${encodeURIComponent(id)}`);
		if (data['id'] === undefined) return null;

		const details = buildRawgDetails(data, id);
		await this.enrichWithHltb(details);
		return details;
	}

	// HowLongToBeat is optional enrichment: it never throws and never blocks
	// note creation, it only fills completion times when a match is found
	private async enrichWithHltb(details: MediaDetails): Promise<void> {
		if (!this.hltbEnabled) return;
		const title = typeof details.title === 'string' ? details.title : '';
		if (!title) return;

		const times = await fetchHltbTimes(title);
		if (!times) return;
		if (times.mainStory !== null) details['mainStoryTime'] = times.mainStory;
		if (times.mainExtra !== null) details['mainExtraTime'] = times.mainExtra;
		if (times.completionist !== null) details['completionistTime'] = times.completionist;
		if (times.url) details['howLongToBeatUrl'] = times.url;
	}
}
