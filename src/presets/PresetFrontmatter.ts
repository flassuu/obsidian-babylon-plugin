import type { MediaDetails } from '../types';
import type { MediaPreset } from './types';
import { PresetFormatter } from './PresetFormatter';
import { camelize, advancedScoreProperty, detailsKeyFor, isAdvancedScoreKey, isAdvancedScoresObject } from './types';
import { serializeYamlValue, serializeYamlListLines } from '../utils/yaml';

function camelSubKey(apiKey: string): string {
	return apiKey.slice('advancedScores.'.length);
}

// resolve the raw value for an apiKey from MediaDetails.
// advancedScores.<sub> keys map to the provider's flat "advancedScore_<camel>"
// keys, with a fallback scan of the raw advancedScores object.
export function resolveDetailsValue(details: MediaDetails, apiKey: string): unknown {
	if (isAdvancedScoreKey(apiKey)) {
		const flatKey = detailsKeyFor(apiKey);
		if (details[flatKey] !== undefined) return details[flatKey];

		const adv = details['advancedScores'];
		if (adv && typeof adv === 'object') {
			const target = camelSubKey(apiKey);
			for (const [k, v] of Object.entries(adv as Record<string, unknown>)) {
				if (k === target) return v;
			}
		}
		return undefined;
	}
	return details[apiKey];
}

// build the ordered YAML frontmatter block (without the surrounding ---) from a
// preset. fields without a value are omitted (v1 behavior).
export function buildFrontmatter(details: MediaDetails, preset: MediaPreset): string {
	const formatter = new PresetFormatter();
	const fields = [...preset.fields].sort((a, b) => a.order - b.order);
	const lines: string[] = [];

	for (const f of fields) {
		const raw = resolveDetailsValue(details, f.apiKey);
		if (raw === undefined || raw === null) continue;

		// the aggregate advancedScores field is always expanded, whatever type
		// the preset editor stored for it (users often pick "array" or "string").
		// Obsidian properties cannot show nested YAML maps, so each sub-score
		// becomes its own flat scalar key: advancedScores_story: 8.
		if (isAdvancedScoresObject(f.apiKey) && typeof raw === 'object' && !Array.isArray(raw)) {
			for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
				if (value === null || value === undefined) continue;
				const formatted = formatter.apply(value, f.format);
				if (formatted === null) continue;
				lines.push(serializeYamlValue(advancedScoreProperty(f.property, camelize(key)), formatted));
			}
			continue;
		}

		if (f.type === 'array') {
			const arr = Array.isArray(raw) ? raw : [raw];
			if (arr.length === 0) continue;
			lines.push(serializeYamlListLines(f.property, arr));
			continue;
		}

		if (f.type === 'object') {
			// other complex objects are not serialized in v1
			continue;
		}

		const formatted = formatter.apply(raw, f.format);
		if (formatted === null) continue;
		lines.push(serializeYamlValue(f.property, formatted));
	}

	return lines.join('\n');
}
