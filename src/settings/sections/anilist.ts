import { DropdownComponent, Notice, Setting, setIcon } from 'obsidian';
import type BabylonPlugin from '../../main';
import { tr } from '../../i18n';
import { getAnilistAuthUrl, testAnilistToken } from '../../utils/fetcher';
import { normalizePath } from './media';
import { addFolderPickerToControl, addFilePicker } from '../ui/FolderPicker';
import { createCollapsible, createObsidianToggle } from '../ui/CollapsibleSection';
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

	tokenSetting.addText((text) => {
		text.setPlaceholder(tr('settings-anilist-token-placeholder'));
		text.setValue(plugin.settings.anilistAuth.accessToken);
		text.inputEl.type = 'password';
		text.onChange(async (value) => {
			plugin.settings.anilistAuth.accessToken = value;
			await plugin.saveSettings();
			await plugin.updateAnilistProvider();
		});
	});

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

	// Provider - the dropdown lives in the group header
	createCollapsible(containerEl, {
		title: tr('settings-provider'),
		desc: tr('settings-provider-desc'),
		key: 'anime-provider',
		level: 3,
		toggleable: false,
		headerControl: (controls) => {
			const dropdown = new DropdownComponent(controls);
			dropdown.addOption('anilist', tr('provider-anilist'));
			dropdown.setValue(animeSettings?.provider ?? 'anilist');
			dropdown.onChange(async (value) => {
				if (animeSettings) {
					animeSettings.provider = value as 'anilist';
					await plugin.saveSettings();
				}
			});
		},
	});

	// Personalization - collapsible group whose header carries the enable toggle;
	// open state follows the toggle (no manual folding)
	const personalization = createCollapsible(containerEl, {
		title: tr('settings-anilist-personalization'),
		desc: tr('settings-anilist-personalization-desc'),
		defaultOpen: personalizationOn,
		key: 'anime-personalization',
		level: 3,
		toggleable: false,
		headerControl: (controls) => {
			createObsidianToggle(controls, personalizationOn, (value) => {
				plugin.settings.anilistAuth.personalizationEnabled = value;
				void plugin.saveSettings();
				renderPersonalizationBody();
				personalization.setOpen(value);
			}, tr('settings-anilist-personalization'));
		},
	});

	function renderPersonalizationBody(): void {
		personalization.body.empty();
		if (!plugin.settings.anilistAuth.personalizationEnabled) return;

		createTokenUI(personalization.body, plugin);
		createConnectionUI(personalization.body, plugin);
	}
	renderPersonalizationBody();

	// Enable sync - collapsible group whose header carries the enable toggle;
	// sub-parameters expand when sync is on and close when it is off
	const sync = createCollapsible(containerEl, {
		title: tr('settings-sync-enabled'),
		desc: tr('settings-sync-enabled-desc'),
		defaultOpen: plugin.settings.sync.enabled,
		key: 'anime-sync',
		level: 3,
		toggleable: false,
		headerControl: (controls) => {
			createObsidianToggle(controls, plugin.settings.sync.enabled, (value) => {
				plugin.settings.sync.enabled = value;
				void plugin.saveSettings();
				renderSyncBody();
				sync.setOpen(value);
			}, tr('settings-sync-enabled'));
		},
	});

	function renderSyncBody(): void {
		sync.body.empty();
		if (!plugin.settings.sync.enabled) return;
		createSyncSettings(sync.body, plugin);
	}
	renderSyncBody();

	// Presets - the visual note builder
	const presets = createCollapsible(containerEl, {
		title: tr('preset-section'),
		desc: tr('preset-section-desc'),
		defaultOpen: true,
		key: 'anime-presets',
		level: 3,
	});
	createPresetSection(presets.body, plugin);

	// Output folder - the folder picker lives in the group header, the body
	// carries the optional media-type template override
	const output = createCollapsible(containerEl, {
		title: tr('settings-folder'),
		key: 'anime-output',
		level: 3,
		headerControl: (controls) => {
			addFolderPickerToControl(controls, plugin.app, animeSettings?.folder ?? '', (value) => {
				if (animeSettings) {
					animeSettings.folder = value;
					void plugin.saveSettings();
				}
			});
		},
	});

	if (animeSettings) {
		const templateSetting = new Setting(output.body)
			.setName(tr('settings-template'))
			.setDesc(tr('settings-template-desc'));

		addFilePicker(templateSetting, app, animeSettings.templatePath, (value) => {
			animeSettings.templatePath = normalizePath(app, value);
			void plugin.saveSettings();
		});
	}
}
