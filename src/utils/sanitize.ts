export function sanitizeFilename(name: string): string {
	return name
		.replace(/[\\/:*?"<>|]/g, '')
		.replace(/\s+/g, ' ')
		.replace(/\n/g, ' ')
		.trim()
		.substring(0, 200);
}

export function stripHtml(html: string): string {
	return html.replace(/<[^>]*>/g, '').trim();
}

// Obsidian tags may only contain letters, numbers, `_`, `-` and `/`; spaces and
// symbols are not allowed. Provider tags such as "Coming of Age" therefore
// become "coming-of-age" before they reach the frontmatter.
export function normalizeTag(tag: string): string {
	return tag
		.trim()
		.replace(/^#+/, '')
		.replace(/&/g, ' and ')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}_\-/\s]+/gu, '')
		.trim()
		.replace(/\s+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
}

export function normalizeTags(tags: string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const tag of tags) {
		const normalized = normalizeTag(tag);
		if (!normalized || seen.has(normalized)) continue;
		seen.add(normalized);
		result.push(normalized);
	}
	return result;
}
