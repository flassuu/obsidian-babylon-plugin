// Pure mapping from a preset + a note's frontmatter to the form editor model.
// Keeping this out of the modal makes the widget resolution testable.

import type { MediaType } from '../../types';
import type { MediaPreset, PresetField, PresetFieldType } from '../../presets/types';
import type { FieldWidget, RatingConfig } from '../../fields/types';
import { getFieldByKey, getCategories } from '../../fields/FieldRegistry';

export interface FormFieldModel {
	field: PresetField;
	apiKey: string;
	property: string;
	type: PresetFieldType;
	widget: FieldWidget;
	labelKey: string | null;
	category: string;
	value: string | number | boolean | string[] | null;
	options?: string[];
	rating?: RatingConfig;
}

export interface FormSchema {
	groups: Array<{ category: string; labelKey: string; fields: FormFieldModel[] }>;
}

const RATING_KEY_RE = /(?:^score$|score$|rating$|_score|Score$|Rating$)/;

export function looksLikeRating(apiKey: string): boolean {
	if (/votes?$/i.test(apiKey)) return false;
	return RATING_KEY_RE.test(apiKey) || /^(?:score|rating|averageScore|imdbRating|metascore)$/i.test(apiKey);
}

export function humanize(key: string): string {
	const words = key
		.replace(/[._-]+/g, ' ')
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.trim()
		.split(/\s+/)
		.filter(Boolean);
	return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function inferWidget(field: PresetField, apiKey: string, hasDef: boolean, defWidget?: FieldWidget): FieldWidget {
	if (field.widget && field.widget !== 'auto') return field.widget;
	if (defWidget && defWidget !== 'auto') return defWidget;
	if (field.type === 'number' && looksLikeRating(apiKey)) return 'rating';
	if (field.type === 'array') return 'list';
	if (field.type === 'date') return 'date';
	if (field.type === 'boolean') return 'checkbox';
	if (field.type === 'string' && /^(?:description|notes|review|plot|overview)$/i.test(apiKey)) {
		return 'textarea';
	}
	if (field.type === 'object') return 'text';
	if (!hasDef && /status$/i.test(apiKey)) return 'select';
	return 'text';
}

// resolve a value from frontmatter: exact property, then apiKey, then a
// case-insensitive scan (Obsidian lowercases nothing, but hand edits vary).
export function readFormValue(
	fm: Record<string, unknown>,
	property: string,
	apiKey: string,
): string | number | boolean | string[] | null {
	const direct = fm[property];
	if (direct !== undefined) return normalizeValue(direct);
	if (apiKey !== property) {
		const byKey = fm[apiKey];
		if (byKey !== undefined) return normalizeValue(byKey);
	}
	const lowerProperty = property.toLowerCase();
	const lowerKey = apiKey.toLowerCase();
	for (const [k, v] of Object.entries(fm)) {
		const lower = k.toLowerCase();
		if (lower === lowerProperty || lower === lowerKey) return normalizeValue(v);
	}
	return null;
}

function normalizeValue(value: unknown): string | number | boolean | string[] | null {
	if (value === null || value === undefined) return null;
	if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
		return value;
	}
	if (Array.isArray(value)) {
		return value.map((v) => String(v));
	}
	return null;
}

export function buildFormSchema(
	mediaType: MediaType,
	preset: MediaPreset,
	fm: Record<string, unknown>,
): FormSchema {
	const fields = [...preset.fields].sort((a, b) => a.order - b.order);
	const models: FormFieldModel[] = [];

	for (const field of fields) {
		if (field.type === 'object') continue; // complex objects are not editable in 1.0
		const def = getFieldByKey(mediaType, field.apiKey);
		const apiKey = field.apiKey;
		models.push({
			field,
			apiKey,
			property: field.property,
			type: field.type,
			widget: inferWidget(field, apiKey, !!def, def?.widget),
			labelKey: def?.labelKey ?? null,
			category: def?.category ?? 'other',
			value: readFormValue(fm, field.property, apiKey),
			options: def?.options,
			rating: field.rating ?? def?.rating,
		});
	}

	const categories = getCategories(mediaType);
	const order = new Map(categories.map((c, i) => [c.id, i]));
	const labelFor = new Map(categories.map((c) => [c.id, c.labelKey]));

	const grouped = new Map<string, FormFieldModel[]>();
	for (const model of models) {
		const list = grouped.get(model.category) ?? [];
		list.push(model);
		grouped.set(model.category, list);
	}

	const groups = [...grouped.entries()]
		.sort((a, b) => (order.get(a[0]) ?? 999) - (order.get(b[0]) ?? 999))
		.map(([category, fieldsInGroup]) => ({
			category,
			labelKey: labelFor.get(category) ?? category,
			fields: fieldsInGroup,
		}));

	return { groups };
}
