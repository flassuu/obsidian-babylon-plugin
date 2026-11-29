import { Setting, type App } from 'obsidian';
import type BabylonPlugin from '../../main';
import { tr } from '../../i18n';
import type { MediaType, ProviderId } from '../../types';
import { createAnimeSection } from './anilist';
import { addFolderPicker } from '../ui/FolderPicker';
import { createCollapsible, createObsidianToggle } from '../ui/CollapsibleSection';
import { PresetManagerModal } from '../../presets/ui/PresetManagerModal';

const MEDIA_TYPES: { key: MediaType; labelKey: string }[] = [
	{ key: 'anime', labelKey: 'settings-media-anime' },
	{ key: 'movie', labelKey: 'settings-media-movie' },
	{ key: 'series', labelKey: 'settings-media-series' },
	{ key: 'game', labelKey: 'settings-media-game' },
	{ key: 'book', labelKey: 'settings-media-book' },
];

export function normalizePath(app: App, input: string): string {
	let path = input.trim();
	if (!path) return '';
	const vaultPath = (app.vault.adapter as { basePath?: string }).basePath;
	if (vaultPath && path.startsWith(vaultPath)) {
		path = path.slice(vaultPath.length).replace(/^[/\\]+/, '');
	}
	return path;
}

function ensureMediaSettings(plugin: BabylonPlugin, key: MediaType): void {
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

function createBasicSettings(
	section: HTMLElement,
	plugin: BabylonPlugin,
	key: MediaType,
): void {
	const settings = plugin.settings.media[key];
	if (!settings) return;
	const app = plugin.app;

	// provider picker for every media type that has at least one provider
	const providers = plugin.registry.forTypeAll(key);
	if (providers.length > 0) {
		new Setting(section)
			.setName(tr('settings-provider'))
			.setDesc(tr('settings-provider-desc'))
			.addDropdown((dropdown) => {
				dropdown.addOption('', tr('settings-provider-none'));
				for (const p of providers) dropdown.addOption(p.id, tr(`provider-${p.id}`));
				dropdown.setValue(settings.provider ?? '');
				dropdown.onChange(async (value) => {
					settings.provider = (value || null) as ProviderId | null;
					await plugin.saveSettings();
				});
			});
	}

	const folderSetting = new Setting(section)
		.setName(tr('settings-folder'))
		.setDesc(tr('settings-folder-desc'));

	addFolderPicker(
		folderSetting,
		plugin.app,
		settings.folder,
		(value) => {
			settings.folder = value;
			void plugin.saveSettings();
		},
	);

	new Setting(section)
		.setName(tr('settings-template'))
		.setDesc(tr('settings-template-desc'))
		.addText((text) =>
			text
				.setPlaceholder('TEMPLATES/' + key + '-template.md')
				.setValue(settings.templatePath)
				.onChange(async (value) => {
					settings.templatePath = normalizePath(app, value);
					await plugin.saveSettings();
				}),
		);

	// presets for every media type that has a provider (and therefore fields)
	if (plugin.registry.forTypeAll(key).length === 0) return;
	const presets = createCollapsible(section, {
		title: tr('preset-section'),
		desc: tr('preset-section-desc'),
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

export function createMediaSection(
	containerEl: HTMLElement,
	plugin: BabylonPlugin,
): void {
	for (const mt of MEDIA_TYPES) {
		ensureMediaSettings(plugin, mt.key);
		const settings = plugin.settings.media[mt.key];
		if (!settings) continue;

		// each media type is a collapsible group with an enable toggle in the header;
		// open state follows the toggle (no manual folding)
		const section = createCollapsible(containerEl, {
			title: tr(mt.labelKey),
			defaultOpen: settings.enabled,
			key: `media-${mt.key}`,
			level: 2,
			toggleable: false,
			headerControl: (controls) => {
				createObsidianToggle(controls, settings.enabled, (value) => {
					settings.enabled = value;
					void plugin.saveSettings();
					section.setOpen(value);
				}, tr(mt.labelKey));
			},
		});

		if (mt.key === 'anime') {
			createAnimeSection(section.body, plugin);
		} else {
			createBasicSettings(section.body, plugin, mt.key);
			if (plugin.registry.forTypeAll(mt.key).length === 0) {
				section.body.createEl('p', {
					text: tr('settings-coming-soon'),
					cls: 'setting-item-description',
				});
			}
		}
	}
}
