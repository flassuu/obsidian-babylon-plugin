import type { MediaType } from '../types';
import { getFields } from '../fields/FieldRegistry';
import { defaultProperty } from '../fields/types';
import type { FieldDefinition } from '../fields/types';
import type { FieldFormat, MediaPreset, PresetField, PresetFieldType } from './types';
import { makeFieldId } from './types';

// default formatting applied per field when building a fresh preset
function defaultFormatFor(def: FieldDefinition): FieldFormat | undefined {
	if (def.type === 'date') {
		return { dateFormat: 'YYYY-MM-DD' };
	}
	if (def.key === 'myStatus') {
		return { case: 'capitalize' };
	}
	return undefined;
}

// a fresh default preset from the FieldRegistry: core/always fields first
// (read-only, sync off) then personal tracking fields (sync on).
// sourceId/provider are appended as non-sync identity fields since the
// registry has no definitions for them but every note needs them.
export function buildDefaultPreset(mediaType: MediaType, name = 'Main'): MediaPreset {
	const fields = getFields(mediaType);
	const result: PresetField[] = [];

	for (const def of fields) {
		if (!def.always && !def.personal) continue;
		result.push({
			id: makeFieldId(),
			apiKey: def.key,
			property: defaultProperty(def),
			type: def.type,
			order: result.length,
			sync: !!def.personal,
			format: defaultFormatFor(def),
			widget: def.widget,
			rating: def.rating,
			inForm: !!def.personal,
		});
	}

	for (const [apiKey, type] of [['sourceId', 'string'], ['provider', 'string']] as const) {
		result.push({
			id: makeFieldId(),
			apiKey,
			property: apiKey,
			type,
			order: result.length,
			sync: false,
			inForm: false,
		});
	}

	return { name, isDefault: true, fields: result };
}

// pick a unique preset name, appending " (copy)" when needed
export function makeCopyName(presetName: string): string {
	return `${presetName} (copy)`;
}

// build a preset from an explicit list of field keys. used to migrate the
// removed field-selector settings: always fields are kept, unknown legacy keys
// become plain string fields, and identity fields are appended.
export function buildPresetFromSelection(
	mediaType: MediaType,
	keys: string[],
	name = 'Main',
): MediaPreset {
	const selected = new Set(keys);
	const defs = getFields(mediaType);
	const fields: PresetField[] = [];

	const add = (
		apiKey: string,
		type: PresetFieldType,
		sync: boolean,
		format?: FieldFormat,
		widget?: PresetField['widget'],
		rating?: PresetField['rating'],
		inForm = false,
		property = apiKey,
	): void => {
		if (fields.some((f) => f.apiKey === apiKey)) return;
		fields.push({
			id: makeFieldId(),
			apiKey,
			property,
			type,
			order: fields.length,
			sync,
			format,
			widget,
			rating,
			inForm,
		});
	};

	for (const def of defs) {
		if (!def.always && !selected.has(def.key)) continue;
		add(
			def.key,
			def.type,
			!!def.personal,
			defaultFormatFor(def),
			def.widget,
			def.rating,
			!!def.personal,
			defaultProperty(def),
		);
	}

	for (const key of keys) {
		if (defs.some((d) => d.key === key)) continue;
		add(key, 'string', false);
	}

	add('sourceId', 'string', false);
	add('provider', 'string', false);

	return { name, isDefault: true, fields };
}
