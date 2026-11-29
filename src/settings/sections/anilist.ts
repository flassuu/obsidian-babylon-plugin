import { Notice, Setting, setIcon } from 'obsidian';
import type BabylonPlugin from '../../main';
import { tr } from '../../i18n';
import { getAnilistAuthUrl, testAnilistToken } from '../../utils/fetcher';
import { normalizePath } from './media';
import { addFolderPicker, addFilePicker } from '../ui/FolderPicker';
import { createCollapsible, createObsidianToggle } from '../ui/CollapsibleSection';
import { addSecretInput } from '../ui/SecretInput';
import { PresetManagerModal } from '../../presets/ui/PresetManagerModal';

const CLIENT_ID = '45744';

// the guide text shown in the token hint bubble
function getTokenGuideText(): string {
	return [
		`1. ${tr('settings-anilist-step-click')}`,
		`2. ${tr('settings-anilist-step-approve')}`,
		`3. ${tr('settings-anilist-step-copy')}`,
	].join('\n');
}

function createTokenUI(containerEl: HTMLElement, plugin: BabylonPlugin): void {
	const tokenSetting = new Setting(containerEl)
		.setName(tr('settings-anilist-token'))
		.setDesc(tr('settings-anilist-token-desc'));

	const tip = tokenSetting.nameEl.createSpan({
		cls: 'babylon-tip-icon',
		attr: { 'data-tip': getTokenGuideText() },
	});
	setIcon(tip, 'info');

	addSecretInput(
		tokenSetting,
		plugin.settings.anilistAuth.accessToken,
		tr('settings-anilist-token-placeholder'),
		async (value) => {
			plugin.settings.anilistAuth.accessToken = value;
			await plugin.saveSettings();
			await plugin.updateAnilistProvider();
		},
	);

	tokenSetting.addButton((btn) => {
		btn.setButtonText(tr('settings-anilist-authorize'));
		btn.onClick(() => {
			window.open(getAnilistAuthUrl(CLIENT_ID), '_blank');
		});
	});
}

function createConnectionUI(containerEl: HTMLElement, plugin: BabylonPlugin): void {
	const testSetting = new Setting(containerEl)
		.setName(tr('settings-test-btn'))
		.setDesc(tr('settings-test-desc'))
		.addButton((btn) => {
			btn.setButtonText(tr('settings-test-btn'));
			btn.onClick(async () => {
				const token = plugin.settings.anilistAuth.accessToken.trim();
				if (!token) {
					testSetting.setDesc(tr('settings-test-empty'));
					return;
				}
				testSetting.setDesc(tr('settings-test-running'));
				const result = await testAnilistToken(token);
				if (result.success) {
					const parts: string[] = [];
					parts.push(`${tr('settings-test-username')}: ${result.username ?? '?'}`);
					if (result.totalAnime !== undefined) parts.push(`${tr('settings-test-total')}: ${result.totalAnime}`);
					if (result.episodesWatched !== undefined) parts.push(`${tr('settings-test-episodes')}: ${result.episodesWatched}`);
					if (result.meanScore !== undefined) parts.push(`${tr('settings-test-score')}: ${result.meanScore}`);
					testSetting.setDesc(parts.join(' | '));
				} else {
					// error state: Lucide icon instead of a text symbol
					const descEl = testSetting.descEl;
					descEl.empty();
					const iconEl = descEl.createSpan({ cls: 'babylon-status-icon' });
					setIcon(iconEl, 'circle-x');
					descEl.createSpan({
						text: ' ' + (result.error ?? tr('settings-test-unknown-error')),
					});
				}
			});
		});
}

function createClearIgnoresUI(containerEl: HTMLElement, plugin: BabylonPlugin): void {
	new Setting(containerEl)
		.setName(tr('sync-clear-ignores'))
		.setDesc(tr('sync-clear-ignores-desc'))
		.addButton((btn) => {
			btn.setButtonText(tr('sync-clear-ignores'));
			btn.setDisabled(Object.keys(plugin.settings.noteIgnoreOverrides ?? {}).length === 0);
			btn.onClick(() => {
				const ignored = plugin.settings.noteIgnoreOverrides;
				if (!ignored || Object.keys(ignored).length === 0) {
					new Notice(tr('sync-no-ignores'));
					return;
				}
				plugin.settings.noteIgnoreOverrides = {};
				btn.setDisabled(true);
				void plugin.saveSettings().then(() => {
					new Notice(tr('sync-ignores-cleared'));
				});
			});
		});
}

function createSyncSettings(containerEl: HTMLElement, plugin: BabylonPlugin): void {
	new Setting(containerEl)
		.setName(tr('sync-all'))
		.setDesc(tr('sync-all-desc'))
		.addButton((btn) => {
			btn.setButtonText(tr('sync-all'));
			btn.setCta();
			btn.onClick(() => {
				void plugin.runSync();
			});
		});

	new Setting(containerEl)
		.setName(tr('settings-sync-on-startup'))
		.setDesc(tr('settings-sync-on-startup-desc'))
		.addToggle((toggle) => {
			toggle.setValue(plugin.settings.sync.syncOnStartup);
			toggle.onChange(async (value) => {
				plugin.settings.sync.syncOnStartup = value;
				await plugin.saveSettings();
			});
		});

	createClearIgnoresUI(containerEl, plugin);
}

function createPresetSection(containerEl: HTMLElement, plugin: BabylonPlugin): void {
	const mediaType = 'anime';

	new Setting(containerEl)
		.setName(tr('preset-manager-title'))
		.setDesc(tr('preset-manager-desc'))
		.addButton((btn) => {
			btn.setButtonText(tr('preset-manager-title'));
			btn.setCta();
			btn.onClick(() => {
				new PresetManagerModal(plugin, mediaType).open();
			});
		});
}

export function createAnimeSection(containerEl: HTMLElement, plugin: BabylonPlugin): void {
	const animeSettings = plugin.settings.media.anime;
	const personalizationOn = plugin.settings.anilistAuth.personalizationEnabled;
	const app = plugin.app;

	// Personalization - the card can only be opened when the feature is on:
	// off hides the chevron and folds the card, on shows the chevron and opens it
	const personalization = createCollapsible(containerEl, {
		title: tr('settings-anilist-personalization'),
		desc: tr('settings-anilist-personalization-desc'),
		icon: 'user',
		defaultOpen: false,
		key: 'anime-personalization',
		level: 3,
		toggleable: false,
		headerControl: (controls) => {
			createObsidianToggle(controls, personalizationOn, (value) => {
				plugin.settings.anilistAuth.personalizationEnabled = value;
				void plugin.saveSettings();
				personalization.setFoldable(value);
				renderPersonalizationBody();
				if (value) personalization.setOpen(true);
			}, tr('settings-anilist-personalization'));
		},
	});

	function renderPersonalizationBody(): void {
		personalization.body.empty();
		if (!plugin.settings.anilistAuth.personalizationEnabled) return;
		createTokenUI(personalization.body, plugin);
		createConnectionUI(personalization.body, plugin);
	}
	personalization.setFoldable(personalizationOn);
	renderPersonalizationBody();
	if (personalizationOn) personalization.setOpen(true);

	// Enable sync - same rule: off hides the chevron, on reveals and opens it
	const sync = createCollapsible(containerEl, {
		title: tr('settings-sync-enabled'),
		desc: tr('settings-sync-enabled-desc'),
		icon: 'refresh-cw',
		defaultOpen: false,
		key: 'anime-sync',
		level: 3,
		toggleable: false,
		headerControl: (controls) => {
			createObsidianToggle(controls, plugin.settings.sync.enabled, (value) => {
				plugin.settings.sync.enabled = value;
				void plugin.saveSettings();
				sync.setFoldable(value);
				renderSyncBody();
				if (value) sync.setOpen(true);
			}, tr('settings-sync-enabled'));
		},
	});

	function renderSyncBody(): void {
		sync.body.empty();
		if (!plugin.settings.sync.enabled) return;
		createSyncSettings(sync.body, plugin);
	}
	sync.setFoldable(plugin.settings.sync.enabled);
	renderSyncBody();
	if (plugin.settings.sync.enabled) sync.setOpen(true);

	// Presets - the visual note builder
	const presets = createCollapsible(containerEl, {
		title: tr('preset-section'),
		desc: tr('preset-section-desc'),
		icon: 'layout-list',
		defaultOpen: true,
		key: 'anime-presets',
		level: 3,
	});
	createPresetSection(presets.body, plugin);

	// Output folder - the folder picker lives in the group header, the body
	// carries the optional media-type template override
	// Output folder and body template, as regular rows inside one card
	const output = createCollapsible(containerEl, {
		title: tr('settings-output'),
		desc: tr('settings-output-desc'),
		icon: 'folder',
		key: 'anime-output',
		level: 3,
		defaultOpen: true,
	});

	if (animeSettings) {
		const folderSetting = new Setting(output.body)
			.setName(tr('settings-folder'))
			.setDesc(tr('settings-folder-desc'));
		addFolderPicker(folderSetting, app, animeSettings.folder, (value) => {
			animeSettings.folder = value;
			void plugin.saveSettings();
		});

		const templateSetting = new Setting(output.body)
			.setName(tr('settings-template'))
			.setDesc(tr('settings-template-desc'));

		addFilePicker(templateSetting, app, animeSettings.templatePath, (value) => {
			animeSettings.templatePath = normalizePath(app, value);
			void plugin.saveSettings();
		});
	}
}
