import { Setting } from 'obsidian';
import type BabylonPlugin from '../../main';
import { tr } from '../../i18n';
import { addSecretInput } from '../ui/SecretInput';

export function createApiSection(
	containerEl: HTMLElement,
	plugin: BabylonPlugin,
): void {
	const omdbSetting = new Setting(containerEl)
		.setName(tr('settings-api-key-omdb'))
		.setDesc(tr('settings-api-key-omdb-desc'));

	addSecretInput(
		omdbSetting,
		plugin.settings.apiKeys.omdb,
		tr('settings-api-key-omdb-placeholder'),
		async (value) => {
			plugin.settings.apiKeys.omdb = value.trim();
			plugin.omdbProvider.setApiKey(value);
			await plugin.saveSettings();
		},
	);
}
