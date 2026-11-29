import { App, TFile } from 'obsidian';
import type { MediaDetails } from '../types';
import type { MediaPreset } from './types';
import { camelize, isAdvancedScoresObject } from './types';
import { PresetFormatter } from './PresetFormatter';
import { resolveDetailsValue } from './PresetFrontmatter';
import { escapeYamlDoubleQuotes } from '../utils/yaml';

const PLACEHOLDER_RE = /\{\{([^{}]+)\}\}/g;

function toArray(raw: unknown): unknown[] {
	if (Array.isArray(raw)) return raw;
	if (typeof raw === 'string') {
		return raw.split(',').map((s) => s.trim()).filter(Boolean);
	}
	return raw === null || raw === undefined ? [] : [raw];
}

// build a flat property -> string map for template substitution. every preset
// property becomes an alias; for arrays the "_list" suffix renders a YAML list.
// the apiKey is kept as a secondary alias for smoother legacy-template use.
function buildValueMap(details: MediaDetails, preset: MediaPreset): Record<string, string> {
	const formatter = new PresetFormatter();
	const map: Record<string, string> = {};
	const fields = [...preset.fields].sort((a, b) => a.order - b.order);

	for (const f of fields) {
		const raw = resolveDetailsValue(details, f.apiKey);
		if (raw === undefined || raw === null) continue;

		const names: string[] = [f.property];
		if (f.apiKey !== f.property) names.push(f.apiKey);

		// the aggregate advancedScores object becomes {{advancedScores.story}}
		// style placeholders, whatever type the preset editor stored
		if (isAdvancedScoresObject(f.apiKey) && typeof raw === 'object' && !Array.isArray(raw)) {
			for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
				const formatted = formatter.apply(value, f.format);
				if (formatted === null) continue;
				for (const name of names) map[`${name}.${camelize(key)}`] = String(formatted);
			}
			continue;
		}

		if (f.type === 'array') {
			const arr = toArray(raw);
			const joined = arr.map(String).join(', ');
			const list = arr
				.map((v) => `  - "${escapeYamlDoubleQuotes(String(v))}"`)
				.join('\n');
			for (const name of names) {
				map[name] = joined;
				map[`${name}_list`] = list;
			}
			continue;
		}

		if (f.type === 'object') continue;

		const formatted = formatter.apply(raw, f.format);
		if (formatted === null) continue;
		const s = String(formatted);
		for (const name of names) {
			map[name] = s;
		}
	}

	return map;
}

// strip a leading YAML frontmatter block from a template body - the preset owns
// the frontmatter in the hybrid model.
function stripFrontmatter(template: string): string {
	const m = template.match(/^---\n[\s\S]*?\n---\n/);
	return m ? template.slice(m[0].length) : template;
}

// render a template body string: {{property}} -> formatted value.
// unknown placeholders are left as-is.
export function renderPresetBodyText(
	template: string,
	details: MediaDetails,
	preset: MediaPreset,
): string {
	const body = stripFrontmatter(template);
	const values = buildValueMap(details, preset);

	return body.replace(PLACEHOLDER_RE, (match: string, key: string): string => {
		const trimmed = key.trim();
		return values[trimmed] ?? match;
	});
}

// a minimal body template used when a preset has no template file yet, so new
// notes still get a readable body instead of frontmatter only
export function defaultBodyTemplate(preset: MediaPreset): string {
	const props = new Set(preset.fields.map((f) => f.property));
	const lines: string[] = [];

	// provider artwork: a banner renders right above the title when the preset
	// carries a banner property
	if (props.has('bannerImage') || props.has('banner')) {
		lines.push('```babylon-banner', '```', '');
	}

	lines.push(props.has('title') ? '# {{title}}' : '# Note title', '');

	if (props.has('description')) {
		lines.push('> {{description}}', '');
	}

	const meta: string[] = [];
	if (props.has('year')) meta.push('**Year:** {{year}}');
	if (props.has('format')) meta.push('**Format:** {{format}}');
	if (props.has('episodes')) meta.push('**Episodes:** {{episodes}}');
	if (props.has('averageScore')) meta.push('**Score:** {{averageScore}}');
	if (meta.length > 0) lines.push(meta.join(' | '), '');

	if (props.has('genres')) {
		lines.push('**Genres:** {{genres}}', '');
	}
	if (props.has('siteUrl')) {
		lines.push('[Source]({{siteUrl}})', '');
	}

	return lines.join('\n');
}

// render the note body from a template file: {{property}} -> formatted value.
// unknown placeholders are left as-is. an empty or missing file yields ''.
export async function renderPresetBody(
	app: App,
	templatePath: string,
	details: MediaDetails,
	preset: MediaPreset,
): Promise<string> {
	let template = '';
	if (templatePath) {
		const file = app.vault.getAbstractFileByPath(templatePath);
		if (file instanceof TFile) {
			try {
				template = await app.vault.read(file);
			} catch {
				template = '';
			}
		}
	}
	if (!template) return '';

	return renderPresetBodyText(template, details, preset);
}
