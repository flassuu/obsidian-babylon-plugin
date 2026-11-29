// Banner and cover rendering. A note points at an image through a frontmatter
// property; the `babylon-banner` / `babylon-cover` code blocks turn that value
// into an image in reading mode. The same resolver feeds the form header, so
// the note and the editor always show the same picture.

import { App, TFile, setIcon } from 'obsidian';
import { tr } from '../i18n';
import { readFrontmatter } from '../utils/frontmatter';
import type BabylonPlugin from '../main';

export type ImageKind = 'cover' | 'banner';

const COVER_KEYS = ['cover', 'poster', 'thumbnail', 'image'];
const BANNER_KEYS = ['banner', 'bannerImage', 'bannerUrl', 'banner_url'];

function firstString(fm: Record<string, unknown>, keys: string[]): string | null {
	for (const key of keys) {
		// exact match first, then case-insensitive
		const direct = fm[key];
		if (typeof direct === 'string' && direct.trim()) return direct.trim();
		for (const [k, v] of Object.entries(fm)) {
			if (k.toLowerCase() === key.toLowerCase() && typeof v === 'string' && v.trim()) {
				return v.trim();
			}
		}
	}
	return null;
}

// explicit property wins; otherwise fall back to the conventional keys for the
// image kind.
export function resolveImageUrl(
	fm: Record<string, unknown>,
	kind: ImageKind,
	explicitProperty?: string,
): string | null {
	if (explicitProperty) {
		const value = fm[explicitProperty];
		if (typeof value === 'string' && value.trim()) return value.trim();
		return null;
	}
	return firstString(fm, kind === 'banner' ? BANNER_KEYS : COVER_KEYS);
}

// render a banner/cover image block for a note
export function renderImageBlock(
	parent: HTMLElement,
	kind: ImageKind,
	url: string | null,
	title?: string,
	scope = true,
): void {
	if (scope) parent.addClass('babylon-scope');
	const host = parent.createDiv({
		cls: `babylon-media-image babylon-media-${kind}` + (url ? '' : ' is-empty'),
	});
	if (!url) {
		const empty = host.createDiv({ cls: 'babylon-media-image-empty' });
		const icon = empty.createSpan({ cls: 'babylon-media-image-empty-icon' });
		setIcon(icon, kind === 'banner' ? 'image' : 'image-off');
		empty.createSpan({ text: tr('form-no-cover') });
		return;
	}
	const img = host.createEl('img', {
		attr: { src: url, alt: title ?? kind, loading: 'lazy' },
	});
	img.addClass('babylon-media-image-img');
}

// register the `babylon-banner` / `babylon-cover` code block processors
export function registerImageBlocks(plugin: BabylonPlugin): void {
	for (const kind of ['banner', 'cover'] as const) {
		plugin.registerMarkdownCodeBlockProcessor(`babylon-${kind}`, (source, el, ctx) => {
			const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
			if (!(file instanceof TFile)) return;
			const fm = readFrontmatter(plugin.app, file);
			const explicit = source.trim() || undefined;
			const url = resolveImageUrl(fm, kind, explicit);
			const rawTitle = fm['title'];
			const title = typeof rawTitle === 'string' ? rawTitle : file.basename;
			renderImageBlock(el, kind, url, title);
		});
	}
}

// frontmatter for a source path (used by code blocks and previews)
export function frontmatterForPath(app: App, sourcePath: string): Record<string, unknown> {
	const file = app.vault.getAbstractFileByPath(sourcePath);
	if (!(file instanceof TFile)) return {};
	return readFrontmatter(app, file);
}
