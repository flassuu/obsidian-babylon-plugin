// Obsidian properties only support scalars and lists, so AniList advanced
// scores are stored as flat `aS_<sub>` keys. Notes written by earlier builds
// may still hold a nested map, a JSON string, or the long `advancedScores_`
// prefix; this module rewrites those once, in place.

import type { App, TFile } from 'obsidian';
import type { MediaPreset } from '../presets/types';
import { PresetFormatter } from '../presets/PresetFormatter';
import {
	advancedScoreProperty,
	advancedScorePropertyPrefix,
	camelize,
	isAdvancedScoresObject,
} from '../presets/types';
import { applySurgicalFrontmatterUpdates, readFrontmatterFromFile } from '../utils/frontmatter';

// legacy advancedScores values: a nested object, or the JSON string written by
// an earlier build that treated the field as an array
export function legacyAdvancedMap(raw: unknown): Record<string, number> | null {
	if (raw === null || raw === undefined) return null;

	let value: unknown = raw;
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (!trimmed.startsWith('{')) return null;
		try {
			value = JSON.parse(trimmed);
		} catch {
			return null;
		}
	}

	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

	const map: Record<string, number> = {};
	for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
		const num = typeof entry === 'number' ? entry : Number(entry);
		if (!Number.isNaN(num)) map[key] = num;
	}
	return Object.keys(map).length > 0 ? map : null;
}

export async function migrateAdvancedScoreProperties(
	app: App,
	file: TFile,
	preset: MediaPreset,
	formatter = new PresetFormatter(),
): Promise<void> {
	const fm = await readFrontmatterFromFile(app, file);
	const updates: Record<string, string | number> = {};
	const remove: string[] = [];

	for (const field of preset.fields) {
		if (!isAdvancedScoresObject(field.apiKey)) continue;

		const legacy = legacyAdvancedMap(fm[field.property]);
		if (legacy) {
			for (const [key, value] of Object.entries(legacy)) {
				const property = advancedScoreProperty(field.property, camelize(key));
				if (fm[property] !== undefined) continue;
				const formatted = formatter.apply(value, field.format);
				if (typeof formatted === 'number' || typeof formatted === 'string') {
					updates[property] = formatted;
				}
			}
			remove.push(field.property);
		}

		// rename the long flat prefix (advancedScores_story) to the short one
		const oldPrefix = `${field.property}_`;
		if (oldPrefix === advancedScorePropertyPrefix(field.property)) continue;
		for (const key of Object.keys(fm)) {
			if (!key.startsWith(oldPrefix)) continue;
			const sub = key.slice(oldPrefix.length);
			const target = advancedScoreProperty(field.property, sub);
			if (updates[target] === undefined && fm[target] === undefined) {
				const value = fm[key];
				if (typeof value === 'number' || typeof value === 'string') updates[target] = value;
			}
			if (!remove.includes(key)) remove.push(key);
		}
	}

	if (remove.length === 0 && Object.keys(updates).length === 0) return;
	await applySurgicalFrontmatterUpdates(app, file, updates, { remove });
}
