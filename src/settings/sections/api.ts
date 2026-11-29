import { Setting } from 'obsidian';
import type BabylonPlugin from '../../main';
import { tr } from '../../i18n';
import { addSecretInput } from '../ui/SecretInput';

// The link line sits under the description: the label is a real anchor that
// opens the provider's API page in a new tab.
function addLinkedDesc(
	setting: Setting,
	descKey: string,
	linkKey: string,
	url: string,
	label: string,
): void {
	setting.descEl.createSpan({ text: tr(descKey) });
	setting.descEl.createEl('br');
	const [before = '', after = ''] = tr(linkKey).split('{url}');
	setting.descEl.createSpan({ text: before });
	setting.descEl.createEl('a', {
		text: label,
		href: url,
		attr: { target: '_blank', rel: 'noopener' },
	});
	if (after) setting.descEl.createSpan({ text: after });
}

export function createApiSection(
	containerEl: HTMLElement,
	plugin: BabylonPlugin,
): void {
	const omdbSetting = new Setting(containerEl).setName(tr('settings-api-key-omdb'));
	addLinkedDesc(
		omdbSetting,
		'settings-api-key-omdb-desc',
		'settings-api-key-omdb-link',
		'https://www.omdbapi.com/apikey.aspx',
		'omdbapi.com',
	);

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

	const rawgSetting = new Setting(containerEl).setName(tr('settings-api-key-rawg'));
	addLinkedDesc(
		rawgSetting,
		'settings-api-key-rawg-desc',
		'settings-api-key-rawg-link',
		'https://rawg.io/apidocs',
		'rawg.io/apidocs',
	);

	addSecretInput(
		rawgSetting,
		plugin.settings.apiKeys.rawg,
		tr('settings-api-key-rawg-placeholder'),
		async (value) => {
			plugin.settings.apiKeys.rawg = value.trim();
			plugin.rawgProvider.setApiKey(value);
			await plugin.saveSettings();
		},
	);
}
