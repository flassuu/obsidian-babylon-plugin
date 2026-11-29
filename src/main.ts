import { Modal, Notice, Plugin, setIcon } from 'obsidian';
import { BabylonSettingTab } from './settings/SettingsTab';
import { ProviderRegistry } from './providers/registry';
import { AnilistProvider } from './providers/anilist';
import { OmdProvider } from './providers/omdb';
import { RawgProvider } from './providers/rawg';
import { ContentService } from './services/ContentService';
import { AddContentModal } from './ui/modals/AddContentModal';
import { AddFromListModal } from './ui/modals/AddFromListModal';
import { MediaFormModal } from './ui/form/MediaFormModal';
import { registerImageBlocks } from './rendering/images';
import { setLocale, tr } from './i18n';
import { DEFAULT_SETTINGS, migrateSettings, collectLegacyFieldSelection } from './settings/defaults';
import type { BabylonSettings, ContentProvider, MediaType } from './types';
import { initFields } from './fields';
import { getFields } from './fields/FieldRegistry';
import { SyncEngine, resolveSourceId } from './sync';
import type { NoteSyncChange, NotePushChange, NoteConflict } from './sync';
import { SyncReviewModal } from './sync/ui/SyncReviewModal';
import {
	loadPresets,
	resolveActivePreset,
	makePresetPath,
	makeCollection,
	savePresets,
	buildPresetFromSelection,
	isAdvancedScoreKey,
} from './presets';

const TYPE_ICONS: Record<MediaType, string> = {
	anime: 'tv',
	manga: 'book-open',
	movie: 'film',
	series: 'clapperboard',
	game: 'gamepad-2',
	book: 'book-open',
};

class TypePickerModal extends Modal {
	constructor(
		app: import('obsidian').App,
		private plugin: BabylonPlugin,
		private types: MediaType[],
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('babylon-scope');
		contentEl.createEl('h2', { text: tr('choose-type') });
		contentEl.createEl('p', { text: tr('choose-type-desc'), cls: 'babylon-modal-desc' });
		for (const type of this.types) {
			const btn = contentEl.createEl('button', {
				cls: 'babylon-choice-btn',
				attr: { type: 'button' },
			});
			const icon = btn.createSpan({ cls: 'babylon-choice-icon' });
			setIcon(icon, TYPE_ICONS[type] ?? 'file');
			btn.createSpan({ text: tr(type) });
			btn.addEventListener('click', () => {
				this.close();
				this.plugin.startTypeAction(type);
			});
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class SourcePickerModal extends Modal {
	constructor(
		app: import('obsidian').App,
		private plugin: BabylonPlugin,
		private type: MediaType,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('babylon-scope');
		contentEl.createEl('h2', { text: tr('choose-source') });
		contentEl.createEl('p', { text: tr('choose-source-desc'), cls: 'babylon-modal-desc' });

		const searchBtn = contentEl.createEl('button', {
			cls: 'babylon-choice-btn',
			attr: { type: 'button' },
		});
		const searchIcon = searchBtn.createSpan({ cls: 'babylon-choice-icon' });
		setIcon(searchIcon, 'search');
		searchBtn.createSpan({ text: tr('search-anilist') });
		searchBtn.addEventListener('click', () => {
			this.close();
			void this.plugin.startSearch(this.type);
		});

		const listBtn = contentEl.createEl('button', {
			cls: 'babylon-choice-btn',
			attr: { type: 'button' },
		});
		const listIcon = listBtn.createSpan({ cls: 'babylon-choice-icon' });
		setIcon(listIcon, 'list');
		listBtn.createSpan({ text: tr('from-my-list') });
		listBtn.addEventListener('click', () => {
			this.close();
			void this.plugin.startAddFromList();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

export default class BabylonPlugin extends Plugin {
	settings!: BabylonSettings;
	settingsTab!: BabylonSettingTab;
	registry = new ProviderRegistry();
	contentService!: ContentService;
	anilistProvider!: AnilistProvider;
	omdbProvider!: OmdProvider;
	rawgProvider!: RawgProvider;
	private legacyFieldSelection: string[] = [];

	async onload() {
		await this.loadSettings();
		setLocale(this.settings.language);
		initFields();

		await this.migrateLegacySelection();

		this.contentService = new ContentService(this.app);

		this.anilistProvider = new AnilistProvider();
		await this.updateAnilistProvider();
		this.registry.register(this.anilistProvider);

		this.omdbProvider = new OmdProvider();
		this.omdbProvider.setApiKey(this.settings.apiKeys.omdb);
		this.registry.register(this.omdbProvider);

		this.rawgProvider = new RawgProvider();
		this.rawgProvider.setApiKey(this.settings.apiKeys.rawg);
		this.rawgProvider.setHltbEnabled(this.settings.games.hltbEnabled);
		this.registry.register(this.rawgProvider);

		this.settingsTab = new BabylonSettingTab(this.app, this);
		this.addSettingTab(this.settingsTab);
		registerImageBlocks(this);

		this.addRibbonIcon('library', 'Babylon: Add content', () => {
			this.pickTypeAndAdd();
		});

		this.addCommand({
			id: 'add-content',
			name: tr('add-content'),
			callback: () => this.pickTypeAndAdd(),
		});

		this.addCommand({
			id: 'sync-anilist',
			name: tr('sync-anilist'),
			callback: () => this.runSync(),
		});

		this.addCommand({
			id: 'sync-note',
			name: tr('sync-note'),
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file) return false;
				if (checking) return true;
				void this.runSyncSingle(file);
				return true;
			},
		});

		this.addCommand({
			id: 'edit-metadata',
			name: tr('edit-metadata'),
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file) return false;
				const type = this.resolveMediaTypeForPath(file.path);
				if (!type) return false;
				if (checking) return true;
				this.openMetadataForm(file, type);
				return true;
			},
		});

		if (this.settings.anilistAuth.personalizationEnabled) {
			this.addCommand({
				id: 'add-from-list',
				name: tr('add-from-list'),
				callback: () => this.startAddFromList(),
			});
		}

		if (this.settings.sync.enabled && this.settings.sync.syncOnStartup && this.settings.anilistAuth.accessToken) {
			void this.runSync();
		}
	}

	onunload(): void {}

	async loadSettings(): Promise<void> {
		const data = (await this.loadData()) as Record<string, unknown> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
		if (data) {
			this.legacyFieldSelection = collectLegacyFieldSelection(data);
			migrateSettings(this.settings, data);
		}
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	// turn a pre-preset field selection into a default preset, once
	private async migrateLegacySelection(): Promise<void> {
		if (this.legacyFieldSelection.length === 0) return;
		this.legacyFieldSelection = [];

		const path = `${this.settings.templateFolder}/${makePresetPath('anime')}`;
		const existing = await loadPresets(this.app, path);
		if (existing && existing.presets.length > 0) return;

		try {
			await this.ensureVaultFolder(this.settings.templateFolder);
			const preset = buildPresetFromSelection('anime', this.legacyFieldSelection);
			await savePresets(this.app, path, makeCollection('anime', [preset]));
			new Notice(tr('notice-preset-migrated'));
		} catch (err) {
			console.error('Babylon: Failed to migrate the legacy field selection', err);
		}
	}

	private async ensureVaultFolder(folder: string): Promise<void> {
		if (!folder) return;
		let current = '';
		for (const part of folder.split('/')) {
			current = current ? `${current}/${part}` : part;
			if (!this.app.vault.getAbstractFileByPath(current)) {
				await this.app.vault.createFolder(current).catch(() => undefined);
			}
		}
	}

	async updateAnilistProvider(): Promise<void> {
		this.anilistProvider.setAccessToken(this.settings.anilistAuth.accessToken);
		const keys = await this.getRequestedFieldKeys('anime');
		this.anilistProvider.setRequestedFields(keys, !!this.settings.anilistAuth.accessToken);
	}

	// the fields requested in GraphQL come from the active preset's apiKeys
	private async getRequestedFieldKeys(type: MediaType): Promise<string[]> {
		const path = `${this.settings.templateFolder}/${makePresetPath(type)}`;
		const collection = await loadPresets(this.app, path);
		const preset = resolveActivePreset(collection);
		if (!preset) return [];

		const defs = getFields(type);
		const keys = new Set<string>();
		for (const f of preset.fields) {
			// internal identity fields are never GraphQL fields
			if (f.apiKey === 'sourceId' || f.apiKey === 'provider') continue;

			const key = isAdvancedScoreKey(f.apiKey)
				? 'advancedScores'
				: f.apiKey.replace(/[^a-zA-Z0-9_]/g, '');
			if (!key) continue;

			// derived fields (title_en/jp/ro/ru, originalTitle) have no
			// direct GraphQL field; they come from other fields
			const def = defs.find((d) => d.key === key);
			if (def && !def.graphql) continue;

			keys.add(key);
		}
		return [...keys];
	}

	private pickTypeAndAdd(): void {
		const enabledTypes = (
			Object.entries(this.settings.media) as [MediaType, { enabled: boolean }][]
		)
			.filter(([, s]) => s.enabled)
			.map(([type]) => type);

		if (enabledTypes.length === 0) {
			new Notice(tr('notice-no-media-types'));
			return;
		}

		if (enabledTypes.length === 1 && enabledTypes[0]) {
			this.startTypeAction(enabledTypes[0]);
			return;
		}

		new TypePickerModal(this.app, this, enabledTypes).open();
	}

	// route a picked media type: anime with personalization offers the
	// search-vs-my-list choice, everything else goes straight to search
	startTypeAction(type: MediaType): void {
		if (type === 'anime' && this.settings.anilistAuth.personalizationEnabled) {
			new SourcePickerModal(this.app, this, type).open();
		} else {
			void this.startSearch(type);
		}
	}

	private async handleSearchResult(
		provider: import('./types').ContentProvider,
		type: MediaType,
		result: import('./types').SearchResult,
	): Promise<void> {
		try {
			// refresh the requested fields + token before fetching, so personal
			// tracking data is always included in the detail query
			await this.updateAnilistProvider();
			const details = await provider.fetchDetails(result.sourceId, result.raw);
			if (!details) {
				new Notice(tr('notice-details-failed'));
				return;
			}
			const file = await this.contentService.createNote(type, details, this.settings);
			if (file && this.settings.openFormOnCreate) this.openMetadataForm(file, type);
		} catch (err) {
			console.error('Babylon: Error creating note', err);
			new Notice(tr('create-note-error'));
		}
	}

	private openMetadataForm(file: import('obsidian').TFile, type: MediaType): void {
		new MediaFormModal(this, file, type).open();
	}

	// write edited personal fields back to the provider (two-way sync)
	async pushFormChanges(
		type: MediaType,
		sourceId: string,
		updates: Record<string, string | number | boolean | null>,
	): Promise<void> {
		const provider = this.providerForType(type);
		if (!provider?.listWrite || !provider.listWrite.isConfigured(this.settings)) return;
		try {
			const engine = new SyncEngine(this);
			await engine.pushValues(type, sourceId, updates);
		} catch (err) {
			console.error('Babylon: write-back failed', err);
		}
	}

	async startSearch(type: MediaType): Promise<void> {
		const mediaSettings = this.settings.media[type];
		if (!mediaSettings?.provider) {
			new Notice(tr('notice-no-provider', { type: tr(type) }));
			return;
		}

		const provider = this.registry.get(mediaSettings.provider);
		if (!provider) {
			new Notice(tr('notice-provider-not-found', { provider: mediaSettings.provider }));
			return;
		}
		if (provider.isConfigured && !provider.isConfigured()) {
			new Notice(tr('notice-provider-not-configured', { provider: tr(`provider-${provider.id}`) }));
			return;
		}

		const modal = new AddContentModal(this.app, provider, type);
		modal.onSubmit = (result) => {
			void this.handleSearchResult(provider, type, result);
		};
		modal.open();
	}

	async startAddFromList(): Promise<void> {
		if (!this.settings.anilistAuth.accessToken) {
			new Notice(tr('notice-anilist-token-missing'));
			return;
		}

		// refresh the requested fields + token before the list modal fetches
		await this.updateAnilistProvider();

		const modal = new AddFromListModal(
			this.app,
			this.settings.anilistAuth.accessToken,
			(details) => {
				void (async () => {
					try {
						const file = await this.contentService.createNote('anime', details, this.settings);
						if (file && this.settings.openFormOnCreate) this.openMetadataForm(file, 'anime');
					} catch (err) {
						console.error('Babylon: Error creating note from list', err);
						new Notice(tr('create-note-error'));
					}
				})();
			},
			(sourceId) => this.anilistProvider.fetchDetails(sourceId),
		);
		modal.open();
	}

	private providerForType(type: MediaType): ContentProvider | null {
		const id = this.settings.media[type]?.provider;
		return id ? this.registry.get(id) : null;
	}

	// media types that are enabled and have a provider able to sync the user's list
	private listSyncTypes(): MediaType[] {
		return (Object.entries(this.settings.media) as [MediaType, { enabled: boolean }][])
			.filter(([type, s]) => s.enabled && !!this.providerForType(type)?.listSync)
			.map(([type]) => type);
	}

	// find the media type a note belongs to by matching its folder
	private resolveMediaTypeForPath(path: string): MediaType | null {
		let best: { type: MediaType; length: number } | null = null;
		for (const [type, s] of Object.entries(this.settings.media) as [MediaType, { folder?: string }][]) {
			const folder = s.folder?.replace(/\/+$/, '');
			if (!folder || !path.startsWith(`${folder}/`)) continue;
			if (!best || folder.length > best.length) best = { type, length: folder.length };
		}
		return best?.type ?? null;
	}

	async runSync(): Promise<void> {
		if (!this.settings.sync.enabled) {
			new Notice(tr('notice-sync-disabled'));
			return;
		}

		const types = this.listSyncTypes();
		if (types.length === 0) {
			new Notice(tr('notice-sync-no-providers'));
			return;
		}

		new Notice(tr('sync-in-progress'));
		try {
			const engine = new SyncEngine(this);

			// flush writes queued by the form editor or a previous failed run
			const written = await engine.flushQueue();
			if (written > 0) new Notice(tr('sync-push-success'));

			const pulls: NoteSyncChange[] = [];
			const pushes: NotePushChange[] = [];
			const conflicts: NoteConflict[] = [];

			for (const type of types) {
				const provider = this.providerForType(type);
				const adapter = provider?.listSync;
				if (!adapter) continue;
				if (!adapter.isConfigured(this.settings)) {
					new Notice(tr('notice-sync-not-configured', { type: tr(type) }));
					continue;
				}
				try {
					const remoteData = await adapter.fetchAll(this.app, this.settings);
					const result = await engine.syncAll(type, remoteData);
					pulls.push(...result.changes);
					pushes.push(...result.pushes);
					conflicts.push(...result.conflicts);
				} catch (err) {
					// one failing provider must not abort the others
					console.error(`Babylon: sync failed for ${type}`, err);
					new Notice(tr('sync-error'));
				}
			}

			if (pulls.length === 0 && pushes.length === 0 && conflicts.length === 0) {
				new Notice(tr('sync-nothing'));
				return;
			}
			new SyncReviewModal(this, pulls, pushes, conflicts).open();
		} catch (err) {
			console.error('Babylon: Sync failed', err);
			new Notice(tr('sync-error'));
		}
	}

	private async runSyncSingle(file: import('obsidian').TFile): Promise<void> {
		if (!this.settings.sync.enabled) {
			new Notice(tr('notice-sync-disabled'));
			return;
		}
		const sourceId = resolveSourceId(this.app, file);
		if (!sourceId) {
			new Notice(tr('notice-sync-no-source-id'));
			return;
		}

		const type = this.resolveMediaTypeForPath(file.path);
		if (!type) {
			new Notice(tr('notice-sync-unknown-type'));
			return;
		}

		const adapter = this.providerForType(type)?.listSync;
		if (!adapter?.isConfigured(this.settings)) {
			new Notice(tr('notice-sync-not-configured', { type: tr(type) }));
			return;
		}

		const remoteData = await adapter.fetchSingle(this.app, this.settings, sourceId);
		if (remoteData.size === 0) {
			new Notice(tr('notice-anilist-entry-not-found'));
			return;
		}
		const engine = new SyncEngine(this);
		const result = await engine.syncAll(type, remoteData);
		if (result.changes.length === 0 && result.pushes.length === 0 && result.conflicts.length === 0) {
			new Notice(tr('sync-nothing'));
			return;
		}
		new SyncReviewModal(this, result.changes, result.pushes, result.conflicts).open();
	}
}
