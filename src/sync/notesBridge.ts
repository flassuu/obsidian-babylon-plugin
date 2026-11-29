// Custom (non-API) fields are stored on AniList inside the list entry's notes,
// in a small fenced block. The block is plain text, so the user can edit it on
// AniList and pull the values back into frontmatter.
//
//   <!-- babylon:custom-fields -->
//   {
//     "myField": "value",
//     "weight": 4.5
//   }
//   <!-- /babylon:custom-fields -->
//
// The rest of the notes text is never touched by the bridge.

import type { MergeDecision, MergeValue } from './merge';
import { mergeField, valuesEqual } from './merge';

export const CUSTOM_FIELDS_START = '<!-- babylon:custom-fields -->';
export const CUSTOM_FIELDS_END = '<!-- /babylon:custom-fields -->';

export type CustomFieldValue = string | number | boolean | null;
export type CustomFieldMap = Record<string, CustomFieldValue>;

// split notes into the user's text and the parsed custom-field map
export function splitNotesBlock(notes: string): { text: string; fields: CustomFieldMap } {
	const start = notes.indexOf(CUSTOM_FIELDS_START);
	if (start === -1) return { text: notes, fields: {} };

	const end = notes.indexOf(CUSTOM_FIELDS_END, start + CUSTOM_FIELDS_START.length);
	if (end === -1) return { text: notes, fields: {} };

	const body = notes.slice(start + CUSTOM_FIELDS_START.length, end);
	const fields = parseBlock(body);
	const text = (notes.slice(0, start) + notes.slice(end + CUSTOM_FIELDS_END.length))
		.replace(/\n{3,}/g, '\n\n')
		.trim();

	return { text, fields };
}

// replace (or insert) the block inside the notes, keeping the text around it
export function mergeNotesBlock(notes: string, fields: CustomFieldMap): string {
	const { text } = splitNotesBlock(notes);
	const entries = Object.entries(fields)
		.filter(([, value]) => value !== null && value !== undefined)
		.sort(([a], [b]) => a.localeCompare(b));

	if (entries.length === 0) return text;

	const body = JSON.stringify(Object.fromEntries(entries), null, 2);
	const block = `${CUSTOM_FIELDS_START}\n${body}\n${CUSTOM_FIELDS_END}`;
	return text ? `${text}\n\n${block}` : block;
}

// JSON first (what we write); a tolerant `key: value` parser second, so a
// hand-edited block on AniList still round-trips.
function parseBlock(raw: string): CustomFieldMap {
	const trimmed = raw.trim();
	if (!trimmed) return {};

	try {
		const parsed: unknown = JSON.parse(trimmed);
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
			return sanitizeMap(parsed as Record<string, unknown>);
		}
	} catch {
		// fall through to the line parser
	}

	const map: CustomFieldMap = {};
	for (const line of trimmed.split('\n')) {
		const match = line.match(/^\s*([^:#][^:]*?)\s*:\s*(.*)$/);
		if (!match) continue;
		const key = match[1]?.trim();
		if (!key) continue;
		const value = parseScalar(match[2]?.trim() ?? '');
		if (value !== null) map[key] = value;
	}
	return map;
}

function sanitizeMap(raw: Record<string, unknown>): CustomFieldMap {
	const map: CustomFieldMap = {};
	for (const [key, value] of Object.entries(raw)) {
		if (value === null) {
			map[key] = null;
			continue;
		}
		if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
			map[key] = value;
		}
	}
	return map;
}

function parseScalar(raw: string): CustomFieldValue {
	if (!raw || raw === 'null' || raw === '~') return null;
	if (raw === 'true') return true;
	if (raw === 'false') return false;
	if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
	if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
		return raw.slice(1, -1);
	}
	return raw;
}

// First sync has no merge base. For custom fields the local note is the source
// of truth, so a local value is uploaded instead of being wiped by an empty
// remote; two different values become a conflict.
export function mergeCustomField(
	base: MergeValue | undefined,
	local: MergeValue,
	remote: MergeValue,
	type: string,
): MergeDecision {
	if (valuesEqual(local, remote, type)) return 'equal';
	if (base === undefined) {
		if (local === null && remote !== null) return 'pull';
		if (local !== null && remote === null) return 'push';
		return 'conflict';
	}
	return mergeField(base, local, remote, type);
}
