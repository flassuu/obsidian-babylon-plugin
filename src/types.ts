import type { App } from 'obsidian';

export type MediaType = 'anime' | 'manga' | 'movie' | 'series' | 'game' | 'book';

export type ProviderId = 'anilist' | 'omdb' | 'steam' | 'rawg' | 'howlongtobeat' | 'openlibrary' | 'googlebooks';

export type SupportedLocale = 'en' | 'ru';

export interface MediaTypeSettings {
	enabled: boolean;
	folder: string;
	provider: ProviderId | null;
	templatePath: string;
}

export interface AnilistAuthSettings {
	personalizationEnabled: boolean;
	accessToken: string;
}

export interface SyncSettings {
	enabled: boolean;
	syncOnStartup: boolean;
}

// game-specific enrichment switches (RAWG is the primary source)
export interface GamesSettings {
	// pull completion times from HowLongToBeat during note creation
	hltbEnabled: boolean;
}

export interface BabylonSettings {
	language: SupportedLocale;
	dateFormat: string;
	templateFolder: string;
	openFormOnCreate: boolean;
	apiKeys: {
		omdb: string;
		rawg: string;
		googlebooks: string;
		steam: string;
	};
	anilistAuth: AnilistAuthSettings;
	sync: SyncSettings;
	games: GamesSettings;
	noteIgnoreOverrides: Record<string, string[]>;
	media: Partial<Record<MediaType, MediaTypeSettings>>;
	// shown once, before the first custom-field sync
	customFieldsNoticeShown?: boolean;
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
	// the provider stores free text the sync engine can use to carry custom
	// (non-API) fields inside the list entry notes (AniList today)
	notesFields?: boolean;
}

// optional provider capability: write a tracked entry back. Two-way sync is
// only possible for providers that expose this (AniList today).
export interface ListWriteAdapter {
	isConfigured(settings: BabylonSettings): boolean;
	// push the given canonical values (same keys the list adapter returns)
	saveEntry(
		app: App,
		settings: BabylonSettings,
		sourceId: string,
		values: RemoteEntryValues,
	): Promise<void>;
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
	search(query: string, mediaType?: MediaType): Promise<SearchResult[]>;
	fetchDetails(sourceId: string, raw?: unknown): Promise<MediaDetails | null>;
	// providers that need configuration before they can answer
	isConfigured?(): boolean;
	// providers that can sync the user's own list expose this adapter
	listSync?: ListSyncAdapter;
	// providers that accept write-back expose this adapter (two-way sync)
	listWrite?: ListWriteAdapter;
}
