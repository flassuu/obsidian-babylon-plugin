import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, collectLegacyFieldSelection, migrateSettings } from '../src/settings/defaults';
import { initFields } from '../src/fields';
import { buildPresetFromSelection } from '../src/presets/PresetFieldFactory';
import type { BabylonSettings } from '../src/types';

initFields();

const legacyData = {
	media: {
		anime: {
			selectedFields: ['title', 'progress', 'score'],
			customFieldNames: ['myCustomField'],
		},
	},
	anilistAuth: {
		customFieldsPublic: 'bannerImage\nduration',
		customFieldsPrivate: '',
	},
	anilistSync: { enabled: true, syncOnStartup: true },
};

describe('legacy settings migration', () => {
	it('collects every legacy field key exactly once', () => {
		const keys = collectLegacyFieldSelection(legacyData);
		expect(keys).toEqual(
			expect.arrayContaining(['title', 'progress', 'score', 'myCustomField', 'bannerImage', 'duration']),
		);
		expect(new Set(keys).size).toBe(keys.length);
	});

	it('drops removed settings and carries the old sync toggles over', () => {
		const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as BabylonSettings;
		migrateSettings(settings, legacyData);

		expect(settings.sync.enabled).toBe(true);
		expect(settings.sync.syncOnStartup).toBe(true);
		expect((settings.media.anime as unknown as Record<string, unknown>)['selectedFields']).toBeUndefined();
		expect((settings.anilistAuth as unknown as Record<string, unknown>)['customFieldsPublic']).toBeUndefined();
	});

	it('turns a legacy selection into a usable preset', () => {
		const keys = collectLegacyFieldSelection(legacyData);
		const preset = buildPresetFromSelection('anime', keys);

		expect(preset.isDefault).toBe(true);
		expect(preset.fields.find((f) => f.apiKey === 'title')).toBeDefined();
		expect(preset.fields.find((f) => f.apiKey === 'progress')?.sync).toBe(true);
		expect(preset.fields.find((f) => f.apiKey === 'myCustomField')?.type).toBe('string');
		expect(preset.fields.slice(-2).map((f) => f.apiKey)).toEqual(['sourceId', 'provider']);

		const properties = preset.fields.map((f) => f.property);
		expect(new Set(properties).size).toBe(properties.length);
		expect(preset.fields.map((f) => f.order)).toEqual([...Array(preset.fields.length).keys()]);
	});
});
