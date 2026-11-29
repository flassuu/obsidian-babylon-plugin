// Frontmatter helpers shared by the form editor, the sync engine and the
// rendering pipeline. Everything here is surgical: a write touches only the
// top-level keys it is given and never rebuilds the body.

import { App, TFile } from 'obsidian';
import { serializeYamlValue } from './yaml';

export interface FrontmatterBlock {
	raw: string;
	body: string;
}

// split a note into its frontmatter block (without the --- fences) and the body.
export function splitFrontmatter(content: string): FrontmatterBlock | null {
	const match = content.match(/^---\n([\s\S]*?)\n---\n/);
	if (!match) return null;
	return { raw: match[1] ?? '', body: content.slice(match[0].length) };
}

// cached frontmatter for a file (Obsidian parses YAML for us).
export function readFrontmatter(app: App, file: TFile): Record<string, unknown> {
	const meta = app.metadataCache.getFileCache(file);
	return meta?.frontmatter ?? {};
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
	updates: Record<string, string | number | boolean | null>,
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
		const lineIdx = findTopLevelKeyLine(lines, key);
		const serialized = serializeYamlValue(key, val);

		if (lineIdx !== -1) {
			lines[lineIdx] = serialized;
		} else {
			lines.push(serialized);
		}
	}

	const newContent = `---\n${lines.join('\n')}\n---\n${block.body}`;

	try {
		await app.vault.modify(file, newContent);
	} catch (err) {
		console.error('[Babylon] applySurgical: failed to write', file.path, err);
	}
}
