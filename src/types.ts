import type { App } from 'obsidian';

export type MediaType = 'anime' | 'movie' | 'series' | 'game' | 'book' | 'custom';

export type ProviderId = 'anilist' | 'omdb' | 'steam' | 'rawg' | 'howlongtobeat' | 'openlibrary' | 'googlebooks';

export type SupportedLocale = 'en' | 'ru';

export type TemplateMode = 'simple' | 'advanced';

export interface MediaTypeSettings {
	enabled: boolean;
	folder: string;
	provider: ProviderId | null;
	templatePath: string;
	selectedFields: string[];
	customFieldNames: string[];
	templateMode: TemplateMode;
}

export interface AnilistAuthSettings {
	personalizationEnabled: boolean;
	accessToken: string;
	customFields: string;
	customFieldsPublic: string;
	customFieldsPrivate: string;
}

export interface SyncSettings {
	enabled: boolean;
	syncOnStartup: boolean;
}

export interface BabylonSettings {
	language: SupportedLocale;
	dateFormat: string;
	templateFolder: string;
	apiKeys: {
		omdb: string;
		rawg: string;
		googlebooks: string;
		steam: string;
	};
	anilistAuth: AnilistAuthSettings;
	sync: SyncSettings;
	noteIgnoreOverrides: Record<string, string[]>;
	media: Partial<Record<MediaType, MediaTypeSettings>>;
}

export interface SearchResult {
	provider: ProviderId;
	sourceId: string;
	title: string;
	year: number | null;
	subtitle: string | null;
	cover: string | null;
	raw: unknown;
}

// flattened remote list values keyed by canonical API key
export type RemoteEntryValues = Record<string, string | number | null>;
export type RemoteDataMap = Map<string, RemoteEntryValues>;

// optional provider capability: pull the user's own list of tracked items and
// flatten it into values the sync engine can compare field by field
export interface ListSyncAdapter {
	isConfigured(settings: BabylonSettings): boolean;
	fetchAll(app: App, settings: BabylonSettings): Promise<RemoteDataMap>;
	fetchSingle(app: App, settings: BabylonSettings, sourceId: string): Promise<RemoteDataMap>;
}

export interface MediaDetails {
	title: string;
	originalTitle: string | null;
	year: number | null;
	description: string | null;
	cover: string | null;
	genres: string[];
	studios: string[];
	averageScore: number | null;
	siteUrl: string | null;
	format: string | null;
	episodes: number | null;
	sourceId: string;
	provider: ProviderId;
	[key: string]: unknown;
}

export interface ContentProvider {
	id: ProviderId;
	mediaTypes: MediaType[];
	requiresKey: boolean;
	search(query: string): Promise<SearchResult[]>;
	fetchDetails(sourceId: string, raw?: unknown): Promise<MediaDetails | null>;
	// providers that can sync the user's own list expose this adapter
	listSync?: ListSyncAdapter;
}
