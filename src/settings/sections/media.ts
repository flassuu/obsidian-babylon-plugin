import { DropdownComponent, Setting } from 'obsidian';
import type BabylonPlugin from '../../main';
import { tr } from '../../i18n';
import type { MediaType, ProviderId } from '../../types';
import { createAnimeSection } from './anilist';
import { addFolderPicker } from '../ui/FolderPicker';
import { createCollapsible, createObsidianToggle } from '../ui/CollapsibleSection';
import { PresetManagerModal } from '../../presets/ui/PresetManagerModal';

export function ensureMediaSettings(plugin: BabylonPlugin, key: MediaType): void {
	const existing = plugin.settings.media[key];
	if (!existing) {
		plugin.settings.media[key] = {
			enabled: key === 'anime',
			folder: '',
			provider: null,
			templatePath: '',
		};
	}
}

// a media-type header: a foldable card that can only be opened while enabled
function createMediaGroup(
	container: HTMLElement,
	plugin: BabylonPlugin,
	key: MediaType,
	title: string,
	desc: string,
	icon: string,
): ReturnType<typeof createCollapsible> {
	const settings = plugin.settings.media[key];
	const group = createCollapsible(container, {
		title,
		desc,
		icon,
		key: `media-group-${key}`,
		level: 2,
		defaultOpen: false,
		toggleable: false,
		headerControl: (controls) => {
			if (!settings) return;
			createObsidianToggle(controls, settings.enabled, (value) => {
				settings.enabled = value;
				void plugin.saveSettings();
				group.setFoldable(value);
				if (value) group.setOpen(true);
			}, title);
		},
	});
	if (!settings) return group;
	group.setFoldable(settings.enabled);
	if (settings.enabled) group.setOpen(true);
	return group;
}

function createProviderGroup(
	container: HTMLElement,
	plugin: BabylonPlugin,
	key: MediaType,
): void {
	const settings = plugin.settings.media[key];
	if (!settings) return;
	const providers = plugin.registry.forTypeAll(key);
	if (providers.length === 0) return;

	createCollapsible(container, {
		title: tr('settings-provider'),
		desc: tr('settings-provider-desc'),
		icon: 'database',
		key: `media-provider-${key}`,
		level: 3,
		toggleable: false,
		headerControl: (controls) => {
			const dropdown = new DropdownComponent(controls);
			dropdown.addOption('', tr('settings-provider-none'));
			for (const p of providers) dropdown.addOption(p.id, tr(`provider-${p.id}`));
			dropdown.setValue(settings.provider ?? '');
			dropdown.onChange(async (value) => {
				settings.provider = (value || null) as ProviderId | null;
				await plugin.saveSettings();
			});
		},
	});
}

// output folder lives in its own group, always last in a media card; the body
// template is per-preset
function createOutputGroup(
	container: HTMLElement,
	plugin: BabylonPlugin,
	key: MediaType,
): void {
	const settings = plugin.settings.media[key];
	if (!settings) return;

	const output = createCollapsible(container, {
		title: tr('settings-output'),
		desc: tr('settings-output-desc'),
		icon: 'folder',
		key: `media-output-${key}`,
		level: 3,
		defaultOpen: true,
	});

	const folderSetting = new Setting(output.body)
		.setName(tr('settings-folder'))
		.setDesc(tr('settings-folder-desc'));

	addFolderPicker(folderSetting, plugin.app, settings.folder, (value) => {
		settings.folder = value;
		void plugin.saveSettings();
	});
}

function createBasicSettings(
	section: HTMLElement,
	plugin: BabylonPlugin,
	key: MediaType,
): void {
	const settings = plugin.settings.media[key];
	if (!settings) return;

	createProviderGroup(section, plugin, key);

	// one order everywhere: provider -> presets -> output
	const hasProvider = plugin.registry.forTypeAll(key).length > 0;
	if (hasProvider) {
		const presets = createCollapsible(section, {
			title: tr('preset-section'),
			desc: tr('preset-section-desc'),
			icon: 'layout-list',
			key: `media-presets-${key}`,
			level: 3,
			defaultOpen: false,
		});
		new Setting(presets.body)
			.setName(tr('preset-manager-title'))
			.setDesc(tr('preset-manager-desc'))
			.addButton((btn) => {
				btn.setButtonText(tr('preset-manager-title'));
				btn.setCta();
				btn.onClick(() => new PresetManagerModal(plugin, key).open());
			});
	}

	createOutputGroup(section, plugin, key);
}

// the anime tab keeps its dedicated provider / personalization / sync blocks
export function renderAnimeTab(container: HTMLElement, plugin: BabylonPlugin): void {
	container.createEl('p', {
		cls: 'setting-item-description babylon-media-tab-desc',
		text: tr('settings-anime-desc'),
	});
	ensureMediaSettings(plugin, 'anime');
	const anime = createMediaGroup(
		container,
		plugin,
		'anime',
		tr('settings-media-anime'),
		tr('settings-media-enabled-desc', { type: tr('settings-media-anime') }),
		'tv',
	);
	createProviderGroup(anime.body, plugin, 'anime');
	createAnimeSection(anime.body, plugin);
}

// movies and series share one tab; each type is a switch card followed by its
// own provider, output and presets cards
export function renderMovieSeriesTab(container: HTMLElement, plugin: BabylonPlugin): void {
	container.createEl('p', {
		cls: 'setting-item-description babylon-media-tab-desc',
		text: tr('settings-video-desc'),
	});
	for (const key of ['movie', 'series'] as const) {
		ensureMediaSettings(plugin, key);
		const group = createMediaGroup(
			container,
			plugin,
			key,
			tr(key),
			tr('settings-media-enabled-desc', { type: tr(key) }),
			key === 'movie' ? 'film' : 'clapperboard',
		);
		createBasicSettings(group.body, plugin, key);
	}
}

// games: RAWG provider, output and presets, plus the HowLongToBeat switch
export function renderGamesTab(container: HTMLElement, plugin: BabylonPlugin): void {
	container.createEl('p', {
		cls: 'setting-item-description babylon-media-tab-desc',
		text: tr('settings-games-desc'),
	});

	ensureMediaSettings(plugin, 'game');
	const section = createMediaGroup(
		container,
		plugin,
		'game',
		tr('game'),
		tr('settings-media-enabled-desc', { type: tr('game') }),
		'gamepad-2',
	);
	createBasicSettings(section.body, plugin, 'game');

	createCollapsible(container, {
		title: tr('settings-games-hltb'),
		desc: tr('settings-games-hltb-desc'),
		icon: 'clock',
		key: 'games-hltb',
		level: 2,
		toggleable: false,
		headerControl: (controls) => {
			createObsidianToggle(controls, plugin.settings.games.hltbEnabled, (value) => {
				plugin.settings.games.hltbEnabled = value;
				plugin.rawgProvider.setHltbEnabled(value);
				void plugin.saveSettings();
			}, tr('settings-games-hltb'));
		},
	});
}

// placeholder body for media types that are announced but not implemented yet
export function renderComingSoonTab(container: HTMLElement, _plugin: BabylonPlugin): void {
	const box = container.createDiv({ cls: 'babylon-coming-soon' });
	box.createEl('p', { text: tr('settings-coming-soon') });
}
