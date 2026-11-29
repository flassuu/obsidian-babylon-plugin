// Frontmatter helpers shared by the form editor, the sync engine and the
// rendering pipeline. Everything here is surgical: a write touches only the
// top-level keys it is given and never rebuilds the body.

import { App, TFile, parseYaml } from 'obsidian';
import { serializeYamlChildValue, serializeYamlListLines, serializeYamlMapLines, serializeYamlValue } from './yaml';

export interface FrontmatterBlock {
	raw: string;
	body: string;
}

// split a note into its frontmatter block (without the --- fences) and the body.
export function splitFrontmatter(content: string): FrontmatterBlock | null {
	// tolerate a BOM and Windows line endings
	const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
	const match = normalized.match(/^---\n([\s\S]*?)\n---\n/);
	if (!match) return null;
	return { raw: match[1] ?? '', body: normalized.slice(match[0].length) };
}

// cached frontmatter for a file (Obsidian parses YAML for us).
export function readFrontmatter(app: App, file: TFile): Record<string, unknown> {
	const meta = app.metadataCache.getFileCache(file);
	return meta?.frontmatter ?? {};
}

// parse the frontmatter block of a raw note body
export function parseFrontmatterText(raw: string): Record<string, unknown> {
	if (!raw.trim()) return {};
	try {
		const parsed: unknown = parseYaml(raw);
		if (parsed && typeof parsed === 'object') {
			const obj = parsed as Record<string, unknown>;
			if (Object.keys(obj).length > 0) return obj;
		}
	} catch {
		// fall through to the simple parser below
	}
	return parseSimpleFrontmatter(raw);
}

// last-resort top-level scalar parser: enough for title/cover/banner/sourceId
// when the YAML parser is unavailable or rejects the block
function parseSimpleFrontmatter(raw: string): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const line of raw.split('\n')) {
		const match = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
		if (!match) continue;
		const key = match[1] ?? '';
		let value = (match[2] ?? '').trim();
		if (!key || value === '' || value === 'null' || value === '~') continue;
		if (value.startsWith('"') && value.endsWith('"')) {
			value = value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
		} else if (value.startsWith("'") && value.endsWith("'")) {
			value = value.slice(1, -1);
		}
		out[key] = value;
	}
	return out;
}

// read frontmatter straight from the file, so a note that was just created
// (and is not in the metadata cache yet) still yields its cover and banner
export async function readFrontmatterFromFile(
	app: App,
	file: TFile,
): Promise<Record<string, unknown>> {
	try {
		const content = await app.vault.read(file);
		const block = splitFrontmatter(content);
		if (!block) return {};
		return parseFrontmatterText(block.raw);
	} catch {
		return {};
	}
}

// find the line index of a top-level key, skipping indented children.
export function findTopLevelKeyLine(lines: string[], key: string): number {
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? '';
		const match = line.match(/^(\w[\w-]*):/);
		if (match && match[1] === key) return i;
	}
	return -1;
}

// update only the given top-level keys, preserving quoting, comments, arrays
// and everything else in the file.
export async function applySurgicalFrontmatterUpdates(
	app: App,
	file: TFile,
	updates: Record<string, string | number | boolean | null | string[]>,
	options?: { remove?: string[] },
): Promise<void> {
	let content: string;
	try {
		content = await app.vault.read(file);
	} catch (err) {
		console.error('[Babylon] applySurgical: failed to read', file.path, err);
		return;
	}

	const block = splitFrontmatter(content);
	if (!block) {
		console.warn('[Babylon] applySurgical: no frontmatter in', file.path);
		return;
	}

	const lines = block.raw.split('\n');

	for (const [key, val] of Object.entries(updates)) {
		// dotted keys address one child of a nested map, e.g. advancedScores.story
		const dot = key.indexOf('.');
		if (dot > 0) {
			const parent = key.slice(0, dot);
			const child = key.slice(dot + 1);
			const parentIdx = findTopLevelKeyLine(lines, parent);
			if (parentIdx === -1) {
				lines.push(serializeYamlMapLines(parent, [[child, val as string | number | boolean | null]]));
				continue;
			}

			// an old scalar/JSON value under the parent becomes a proper map
			const parentLine = lines[parentIdx] ?? '';
			const inlineValue = parentLine.slice(parentLine.indexOf(':') + 1).trim();
			if (inlineValue !== '') {
				lines[parentIdx] = serializeYamlMapLines(parent, [
					[child, val as string | number | boolean | null],
				]);
				continue;
			}

			let end = parentIdx + 1;
			while (end < lines.length && /^\s+\S/.test(lines[end] ?? '')) end++;

			let childLine = -1;
			for (let i = parentIdx + 1; i < end; i++) {
				const match = (lines[i] ?? '').match(/^\s+"?([^":]+)"?\s*:/);
				if (match && match[1] === child) {
					childLine = i;
					break;
				}
			}

			const serializedChild = `  ${serializeYamlChildValue(child, val as string | number | boolean | null)}`;
			if (childLine !== -1) {
				lines[childLine] = serializedChild;
			} else {
				lines.splice(end, 0, serializedChild);
			}
			continue;
		}

		const lineIdx = findTopLevelKeyLine(lines, key);
		const serialized =
			Array.isArray(val)
				? (val.length === 0 ? `${key}: []` : serializeYamlListLines(key, val))
				: serializeYamlValue(key, val);
		const serializedLines = serialized.split('\n');

		if (lineIdx !== -1) {
			// replace the old value including its indented children / list items
			let end = lineIdx + 1;
			while (end < lines.length) {
				const next = lines[end] ?? '';
				if (!/^\s+\S/.test(next)) break;
				end++;
			}
			lines.splice(lineIdx, end - lineIdx, ...serializedLines);
		} else {
			lines.push(...serializedLines);
		}
	}

	// drop legacy keys entirely, including their nested block
	for (const key of options?.remove ?? []) {
		let index = findTopLevelKeyLine(lines, key);
		while (index !== -1) {
			let end = index + 1;
			while (end < lines.length && /^\s+\S/.test(lines[end] ?? '')) end++;
			lines.splice(index, end - index);
			index = findTopLevelKeyLine(lines, key);
		}
	}

	const newContent = `---\n${lines.join('\n')}\n---\n${block.body}`;

	try {
		await app.vault.modify(file, newContent);
	} catch (err) {
		console.error('[Babylon] applySurgical: failed to write', file.path, err);
	}
}
