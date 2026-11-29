import { Setting } from 'obsidian';
import type BabylonPlugin from '../../main';
import { tr } from '../../i18n';

export function createApiSection(
	containerEl: HTMLElement,
	plugin: BabylonPlugin,
): void {
	new Setting(containerEl)
		.setName(tr('settings-api-key-omdb'))
		.setDesc(tr('settings-api-key-omdb-desc'))
		.addText((text) =>
			text
				.setPlaceholder(tr('settings-api-key-omdb-placeholder'))
				.setValue(plugin.settings.apiKeys.omdb)
				.onChange(async (value) => {
					plugin.settings.apiKeys.omdb = value.trim();
					plugin.omdbProvider.setApiKey(value);
					await plugin.saveSettings();
				}),
		);
}
