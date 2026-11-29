import type { MediaType, ProviderId } from '../types';

export interface FieldCategory {
	id: string;
	labelKey: string;
	icon: string;
}

export type ObsidianFormat = 'text' | 'number' | 'checkbox' | 'date' | 'datetime' | 'list';

// How the form editor renders a field. `auto` (or unset) derives the widget
// from the value type; the explicit values let a preset pick a richer control
// (a textarea for descriptions, a rating for scores).
export type FieldWidget = 'auto' | 'text' | 'textarea' | 'number' | 'rating' | 'select' | 'list' | 'date' | 'checkbox';

export interface RatingConfig {
	// highest value of the scale (e.g. 10, 100, 5)
	scale?: number;
	// smallest step between values
	step?: number;
	// stars are drawn in addition to the number input
	style?: 'stars' | 'number';
}

const FORMAT_FROM_TYPE: Record<string, ObsidianFormat> = {
	string: 'text',
	number: 'number',
	boolean: 'checkbox',
	date: 'date',
	array: 'list',
	object: 'text',
};

export function resolveFormat(def: FieldDefinition): ObsidianFormat {
	return def.format ?? FORMAT_FROM_TYPE[def.type] ?? 'text';
}

export interface FieldDefinition {
	// provider/canonical API key. Stable: sync, write-back and GraphQL lookups
	// use it, so it never changes when a property is renamed.
	key: string;
	// default frontmatter property name. When omitted it falls back to `key`.
	// This is the name a fresh preset writes; existing presets keep their own.
	property?: string;
	labelKey: string;
	category: string;
	type: 'string' | 'number' | 'array' | 'date' | 'boolean' | 'object';
	format?: ObsidianFormat;
	widget?: FieldWidget;
	rating?: RatingConfig;
	// fixed options for a `select` widget (raw value -> labelKey)
	options?: string[];
	personal: boolean;
	advanced?: boolean;
	provider?: ProviderId;
	graphql: string;
	always?: boolean;
	descriptionKey?: string;
}

export interface MediaFieldSet {
	mediaType: MediaType;
	categories: FieldCategory[];
	fields: FieldDefinition[];
}

// frontmatter property a fresh preset should use for this field
export function defaultProperty(def: FieldDefinition): string {
	return def.property ?? def.key;
}
