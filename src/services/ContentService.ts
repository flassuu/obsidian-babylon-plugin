import { Notice, TFile, type App } from 'obsidian';
import type { BabylonSettings, MediaDetails, MediaType } from '../types';
import { sanitizeFilename } from '../utils/sanitize';
import { tr } from '../i18n';
import { ConfirmModal } from '../ui/modals/ConfirmModal';
import type { MediaPreset } from '../presets/types';
import {
	makePresetPath,
	loadPresets,
	resolveActivePreset,
	makeCollection,
	savePresets,
	buildDefaultPreset,
	buildFrontmatter,
	renderPresetBody,
	renderPresetBodyText,
	defaultBodyTemplate,
} from '../presets';
import { PresetPickerModal } from '../presets/ui/PresetPickerModal';

// creates and manages note files for tracked media
export class ContentService {
	private app: App;

	constructor(app: App) {
		this.app = app;
	}

	// create a note file from media details, rendering through the user's template
	async createNote(
		type: MediaType,
		details: MediaDetails,
		settings: BabylonSettings,
	): Promise<TFile | null> {
		const mediaSettings = settings.media[type];
		if (!mediaSettings) {
			new Notice(tr('create-note-error'));
			return null;
		}

		const folder = mediaSettings.folder || 'Content';
		const filename = `${sanitizeFilename(details.title)} - ${details.sourceId}.md`;
		const filePath = `${folder}/${filename}`;

		await this.ensureFolder(folder);

		const existing = this.app.vault.getAbstractFileByPath(filePath);

		if (existing) {
			const confirmed = await new Promise<boolean>((resolve) => {
				new ConfirmModal(
					this.app,
					tr('file-exists'),
					filePath,
					() => resolve(true),
					() => resolve(false),
				).open();
			});
			if (!confirmed) return null;
		}

		// hybrid render: preset generates the frontmatter, the .md template only
		// provides the body
		const preset = await this.resolvePreset(type, settings);
		if (!preset) return null;
		const fm = buildFrontmatter(details, preset);
		const templatePath = preset.template ?? mediaSettings.templatePath;
		const body = templatePath
			? await renderPresetBody(this.app, templatePath, details, preset)
			: renderPresetBodyText(defaultBodyTemplate(preset), details, preset);
		const rendered = `---\n${fm}\n---\n${body}`;

		try {
			let file: TFile | null = null;

			if (existing instanceof TFile) {
				await this.app.vault.modify(existing, rendered);
				file = existing;
			} else {
				file = await this.app.vault.create(filePath, rendered);
			}

			new Notice(`${tr('create-note-success')}: ${details.title}`);

			// auto-open newly created anime notes
			if (file && type === 'anime') {
				const leaf = this.app.workspace.getLeaf();
				if (leaf) {
					await leaf.openFile(file);
				}
			}

			return file;
		} catch (err) {
			console.error('Babylon: Failed to create note', err);
			new Notice(tr('create-note-error'));
			return null;
		}
	}

	// resolve which preset to use when creating a note: the marked default,
	// the only one, or let the user pick when several exist without a default.
	// a media type with no preset gets one generated from the field registry.
	private async resolvePreset(
		type: MediaType,
		settings: BabylonSettings,
	): Promise<MediaPreset | null> {
		const path = `${settings.templateFolder}/${makePresetPath(type)}`;
		let collection = await loadPresets(this.app, path);

		if (!collection || collection.presets.length === 0) {
			await this.ensureFolder(settings.templateFolder);
			const preset = buildDefaultPreset(type);
			collection = makeCollection(type, [preset]);
			await savePresets(this.app, path, collection);
		}

		const active = resolveActivePreset(collection);
		if (!active) return null;
		const hasDefault = collection.presets.some((p) => p.isDefault);
		if (hasDefault || collection.presets.length === 1) return active;

		return await new PresetPickerModal(this.app, collection.presets).openAndGet();
	}

	// ensure a nested folder path exists, creating parents as needed
	private async ensureFolder(folder: string): Promise<void> {
		if (!folder) return;
		const parts = folder.split('/');
		let current = '';
		for (const part of parts) {
			current = current ? `${current}/${part}` : part;
			const exists = this.app.vault.getAbstractFileByPath(current);
			if (!exists) {
				try {
					await this.app.vault.createFolder(current);
				} catch (e) {
					console.warn('Babylon: Failed to create folder', current, e);
				}
			}
		}
	}
}
