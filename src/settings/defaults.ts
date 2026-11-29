import type { BabylonSettings, MediaType } from '../types';

// settings shape that older plugin versions wrote to data.json
interface LegacyMediaSettings {
	selectedFields?: string[];
	customFieldNames?: string[];
}

interface LegacyData {
	anilistSync?: { enabled?: boolean; syncOnStartup?: boolean };
	media?: Partial<Record<MediaType, LegacyMediaSettings>>;
	anilistAuth?: {
		customFields?: string;
		customFieldsPublic?: string;
		customFieldsPrivate?: string;
	};
}

export const DEFAULT_SETTINGS: BabylonSettings = {
	language: 'en',
	dateFormat: 'YYYY-MM-DD',
	templateFolder: 'Templates',
	apiKeys: {
		omdb: '',
		rawg: '',
		googlebooks: '',
		steam: '',
	},
	anilistAuth: {
		personalizationEnabled: false,
		accessToken: '',
	},
	sync: {
		enabled: false,
		syncOnStartup: false,
	},
	games: {
		hltbEnabled: true,
	},
	openFormOnCreate: true,
	noteIgnoreOverrides: {},
	// one-time explanation of how custom fields travel through AniList notes
	customFieldsNoticeShown: false,
	media: {
		anime: {
			enabled: true,
			folder: 'Content/Anime',
			provider: 'anilist',
			templatePath: '',
		},
		movie: {
			enabled: true,
			folder: 'Content/Movies',
			provider: 'omdb',
			templatePath: '',
		},
		series: {
			enabled: false,
			folder: 'Content/Series',
			provider: 'omdb',
			templatePath: '',
		},
		game: {
			enabled: false,
			folder: 'Content/Games',
			provider: 'rawg',
			templatePath: '',
		},
		book: {
			enabled: false,
			folder: 'Content/Books',
			provider: null,
			templatePath: '',
		},
		manga: {
			enabled: false,
			folder: 'Content/Manga',
			provider: null,
			templatePath: '',
		},
	},
};

// field keys a user picked in the removed field-selector / custom-field UI.
// collected once on load so they can be turned into a default preset.
export function collectLegacyFieldSelection(data: unknown): string[] {
	const d = (data ?? {}) as LegacyData;
	const keys = new Set<string>();

	const anime = d.media?.anime;
	for (const key of anime?.selectedFields ?? []) keys.add(key);
	for (const key of anime?.customFieldNames ?? []) keys.add(key);

	const auth = d.anilistAuth;
	for (const text of [auth?.customFields, auth?.customFieldsPublic, auth?.customFieldsPrivate]) {
		for (const line of (text ?? '').split('\n')) {
			const key = line.trim();
			if (key) keys.add(key);
		}
	}

	return [...keys];
}

export function migrateSettings(settings: BabylonSettings, data: unknown): void {
	const d = (data ?? {}) as LegacyData;

	// transfer the pre-v2 sync toggles
	const oldSync = d.anilistSync;
	if (oldSync) {
		settings.sync.enabled = !!oldSync.enabled;
		settings.sync.syncOnStartup = !!oldSync.syncOnStartup;
	}

	// game enrichment block did not exist before RAWG integration
	if (!settings.games) {
		settings.games = { hltbEnabled: true };
	} else if (typeof settings.games.hltbEnabled !== 'boolean') {
		settings.games.hltbEnabled = true;
	}

	// games used to be a provider-less placeholder; point it at RAWG so the
	// tab is ready as soon as the key is entered
	if (!settings.media.game) {
		settings.media.game = {
			enabled: false,
			folder: 'Content/Games',
			provider: 'rawg',
			templatePath: '',
		};
	} else if (!settings.media.game.provider) {
		settings.media.game.provider = 'rawg';
	}

	// drop fields that no longer exist in the settings model so they are not
	// written back to data.json on the next save
	for (const media of Object.values(settings.media)) {
		if (!media) continue;
		const record = media as unknown as Record<string, unknown>;
		delete record['selectedFields'];
		delete record['customFieldNames'];
		delete record['templateMode'];
	}

	const auth = settings.anilistAuth as unknown as Record<string, unknown>;
	delete auth['customFields'];
	delete auth['customFieldsPublic'];
	delete auth['customFieldsPrivate'];
}
