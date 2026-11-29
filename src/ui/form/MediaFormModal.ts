// Schema-driven metadata editor. Reads the note's preset + frontmatter, renders
// one widget per field, and writes the edited values back surgically. The same
// modal opens after creating a note (pre-filled from the provider) and from the
// "Edit metadata" command on an existing note.

import { Modal, Notice, TFile, setIcon } from 'obsidian';
import type BabylonPlugin from '../../main';
import type { MediaType } from '../../types';
import { tr } from '../../i18n';
import { loadPresets, makePresetPath, resolveActivePreset } from '../../presets';
import type { MediaPreset } from '../../presets/types';
import { readFrontmatter, applySurgicalFrontmatterUpdates } from '../../utils/frontmatter';
import { buildFormSchema, humanize, type FormFieldModel } from './schema';
import { resolveImageUrl } from '../../rendering/images';
import { ConfirmModal } from '../modals/ConfirmModal';

type EditableValue = string | number | boolean | string[] | null;

export class MediaFormModal extends Modal {
	private plugin: BabylonPlugin;
	private file: TFile;
	private mediaType: MediaType;
	private preset: MediaPreset | null = null;
	private values = new Map<string, EditableValue>();
	private original = new Map<string, EditableValue>();
	private sourceId: string | null = null;

	constructor(plugin: BabylonPlugin, file: TFile, mediaType: MediaType) {
		super(plugin.app);
		this.plugin = plugin;
		this.file = file;
		this.mediaType = mediaType;
		this.titleEl.setText(tr('form-title'));
		this.modalEl.addClass('babylon-form-modal');
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('babylon-scope');
		this.modalEl.addClass('babylon-scope');

		const path = `${this.plugin.settings.templateFolder}/${makePresetPath(this.mediaType)}`;
		const collection = await loadPresets(this.plugin.app, path);
		this.preset = resolveActivePreset(collection);

		const fm = readFrontmatter(this.plugin.app, this.file);
		const rawId = fm['sourceId'];
		this.sourceId =
			typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : null;

		this.render(fm);
	}

	private render(fm: Record<string, unknown>): void {
		this.contentEl.empty();
		this.values.clear();
		this.original.clear();

		if (!this.preset) {
			this.contentEl.createEl('p', { text: tr('form-empty') });
			return;
		}

		const title = typeof fm['title'] === 'string' ? fm['title'] : this.file.basename;
		this.renderHeader(fm, title);

		const schema = buildFormSchema(this.mediaType, this.preset, fm);
		const body = this.contentEl.createDiv({ cls: 'babylon-form-body' });

		if (schema.groups.length === 0) {
			body.createEl('p', { text: tr('form-empty') });
		}

		for (const group of schema.groups) {
			const section = body.createDiv({ cls: 'babylon-form-group' });
			section.createEl('h4', { text: tr(group.labelKey), cls: 'babylon-form-group-title' });
			const grid = section.createDiv({ cls: 'babylon-form-grid' });
			for (const model of group.fields) {
				this.values.set(model.property, model.value);
				this.original.set(model.property, model.value);
				const fieldEl = grid.createDiv({ cls: 'babylon-form-field' });
				this.renderField(fieldEl, model);
			}
		}

		this.renderFooter();
	}

	private renderHeader(fm: Record<string, unknown>, title: string): void {
		const header = this.contentEl.createDiv({ cls: 'babylon-form-header' });

		const bannerUrl = resolveImageUrl(fm, 'banner');
		const banner = header.createDiv({ cls: 'babylon-form-banner' });
		if (bannerUrl) {
			banner.createEl('img', { attr: { src: bannerUrl, alt: title } });
		}

		const bar = header.createDiv({ cls: 'babylon-form-bar' });

		const coverUrl = resolveImageUrl(fm, 'cover');
		const cover = bar.createDiv({ cls: 'babylon-form-cover' });
		if (coverUrl) {
			cover.createEl('img', { attr: { src: coverUrl, alt: title } });
		} else {
			const icon = cover.createSpan({ cls: 'babylon-form-cover-empty' });
			setIcon(icon, 'image-off');
		}

		const heading = bar.createDiv({ cls: 'babylon-form-heading' });
		heading.createEl('h3', { text: title, cls: 'babylon-form-title' });
		const subtitle = this.subtitle(fm);
		if (subtitle) heading.createSpan({ text: subtitle, cls: 'babylon-form-subtitle' });

		const actions = bar.createDiv({ cls: 'babylon-form-header-actions' });
		const saveBtn = actions.createEl('button', {
			cls: 'mod-cta',
			text: tr('form-save'),
			attr: { type: 'button' },
		});
		saveBtn.addEventListener('click', () => void this.save());
	}

	private subtitle(fm: Record<string, unknown>): string {
		const parts: string[] = [];
		const year = fm['year'];
		if (typeof year === 'string' || typeof year === 'number') {
			if (String(year).trim()) parts.push(String(year));
		}
		const format = fm['format'];
		if (typeof format === 'string' && format.trim()) parts.push(format);
		return parts.join(' · ');
	}

	private renderFooter(): void {
		const footer = this.contentEl.createDiv({ cls: 'babylon-form-footer' });
		const left = footer.createDiv({ cls: 'babylon-form-footer-left' });
		const del = left.createEl('button', {
			cls: 'mod-warning',
			text: tr('form-delete'),
			attr: { type: 'button' },
		});
		del.addEventListener('click', () => this.confirmDelete());

		const right = footer.createDiv({ cls: 'babylon-form-footer-right' });
		const cancel = right.createEl('button', {
			text: tr('cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => this.close());
		const save = right.createEl('button', {
			cls: 'mod-cta',
			text: tr('form-save'),
			attr: { type: 'button' },
		});
		save.addEventListener('click', () => void this.save());
	}

	private labelFor(model: FormFieldModel): string {
		return model.labelKey ? tr(model.labelKey) : humanize(model.property);
	}

	private renderField(parent: HTMLElement, model: FormFieldModel): void {
		const wrap = parent.createDiv({ cls: 'babylon-form-control' });
		const label = wrap.createEl('label', {
			text: this.labelFor(model),
			cls: 'babylon-form-label',
		});

		switch (model.widget) {
			case 'textarea':
				this.renderTextarea(wrap, model);
				break;
			case 'date':
				this.renderDate(wrap, model);
				break;
			case 'checkbox':
				this.renderCheckbox(wrap, model);
				break;
			case 'list':
				this.renderList(wrap, model);
				break;
			case 'select':
				this.renderSelect(wrap, model);
				break;
			case 'rating':
				this.renderRating(wrap, model);
				break;
			case 'number':
				this.renderNumber(wrap, model);
				break;
			default:
				this.renderText(wrap, model, label);
		}
	}

	private renderText(wrap: HTMLElement, model: FormFieldModel, label: HTMLLabelElement): void {
		const input = wrap.createEl('input', { attr: { type: 'text' } });
		input.id = `babylon-form-${model.property}`;
		label.htmlFor = input.id;
		input.value = model.value === null ? '' : String(model.value);
		input.addEventListener('input', () => {
			this.values.set(model.property, input.value);
		});
	}

	private renderTextarea(wrap: HTMLElement, model: FormFieldModel): void {
		const area = wrap.createEl('textarea', { attr: { rows: '4' } });
		area.value = model.value === null ? '' : String(model.value);
		area.addEventListener('input', () => {
			this.values.set(model.property, area.value);
		});
	}

	private renderNumber(wrap: HTMLElement, model: FormFieldModel): void {
		const input = wrap.createEl('input', { attr: { type: 'number', step: 'any' } });
		if (model.value !== null && model.value !== '') input.value = String(model.value);
		input.addEventListener('input', () => {
			const raw = input.value.trim();
			this.values.set(model.property, raw === '' ? null : Number(raw));
		});
	}

	private renderDate(wrap: HTMLElement, model: FormFieldModel): void {
		const input = wrap.createEl('input', { attr: { type: 'date' } });
		if (typeof model.value === 'string') {
			const iso = model.value.match(/^\d{4}-\d{2}-\d{2}/) ? model.value.slice(0, 10) : model.value;
			input.value = iso;
		}
		input.addEventListener('input', () => {
			this.values.set(model.property, input.value || null);
		});
	}

	private renderCheckbox(wrap: HTMLElement, model: FormFieldModel): void {
		const label = wrap.createEl('label', { cls: 'checkbox-container' });
		const input = label.createEl('input', { attr: { type: 'checkbox' } });
		input.checked = model.value === true || model.value === 'true';
		label.toggleClass('is-enabled', input.checked);
		input.addEventListener('change', () => {
			label.toggleClass('is-enabled', input.checked);
			this.values.set(model.property, input.checked);
		});
	}

	private renderList(wrap: HTMLElement, model: FormFieldModel): void {
		const input = wrap.createEl('input', {
			attr: { type: 'text', placeholder: tr('form-list-placeholder') },
		});
		input.value = Array.isArray(model.value) ? model.value.join(', ') : model.value === null ? '' : String(model.value);
		input.addEventListener('input', () => {
			const parts = input.value.split(',').map((s) => s.trim()).filter(Boolean);
			this.values.set(model.property, parts);
		});
	}

	private renderSelect(wrap: HTMLElement, model: FormFieldModel): void {
		const select = wrap.createEl('select');
		const options = model.options ?? [];
		const empty = select.createEl('option', { value: '', text: '—' });
		empty.selected = model.value === null || model.value === '';
		for (const opt of options) {
			const option = select.createEl('option', { value: opt, text: humanize(opt) });
			if (String(model.value ?? '') === opt) option.selected = true;
		}
		select.addEventListener('change', () => {
			this.values.set(model.property, select.value || null);
		});
	}

	private renderRating(wrap: HTMLElement, model: FormFieldModel): void {
		const rating = model.rating ?? { scale: 10, step: 0.5, style: 'stars' };
		const scale = rating.scale ?? 10;
		const step = rating.step ?? 0.5;

		const host = wrap.createDiv({ cls: 'babylon-rating' });
		const numeric = host.createEl('input', {
			cls: 'babylon-rating-input',
			attr: { type: 'number', min: '0', max: String(scale), step: String(step) },
		});
		const current = model.value === null || model.value === '' ? '' : String(model.value);
		numeric.value = current;

		const starsHost = host.createDiv({ cls: 'babylon-rating-stars' });
		const starCount = scale <= 10 ? scale : 0;
		const starButtons: HTMLButtonElement[] = [];
		const paint = (value: number): void => {
			for (let i = 0; i < starButtons.length; i++) {
				const on = i + 1 <= Math.round(value);
				starButtons[i]?.toggleClass('is-filled', on);
			}
		};

		for (let i = 1; i <= starCount; i++) {
			const star = starsHost.createEl('button', {
				cls: 'babylon-rating-star',
				attr: { type: 'button', 'aria-label': tr('form-rating-value') + ' ' + i },
			});
			setIcon(star, 'star');
			starButtons.push(star);
			star.addEventListener('click', () => {
				numeric.value = String(i);
				this.values.set(model.property, i);
				paint(i);
			});
		}

		paint(Number(numeric.value) || 0);
		numeric.addEventListener('input', () => {
			const raw = numeric.value.trim();
			const value = raw === '' ? null : Number(raw);
			this.values.set(model.property, value);
			paint(typeof value === 'number' ? value : 0);
		});
	}

	private async save(): Promise<void> {
		const updates: Record<string, string | number | boolean | null> = {};
		for (const [property, value] of this.values) {
			// only write fields the user actually changed, so untouched lists and
			// quoted values keep their original formatting
			if (formValuesEqual(value, this.original.get(property))) continue;
			updates[property] = Array.isArray(value) ? value.join(', ') : value;
		}

		if (Object.keys(updates).length === 0) {
			this.close();
			return;
		}

		try {
			await applySurgicalFrontmatterUpdates(this.plugin.app, this.file, updates);
			new Notice(tr('form-saved'));

			// two-way sync: hand the edited personal values to the provider
			if (this.sourceId) {
				await this.plugin.pushFormChanges(this.mediaType, this.sourceId, updates);
			}

			this.close();
		} catch (err) {
			console.error('Babylon: failed to save metadata', err);
			new Notice(tr('form-error'));
		}
	}

	private confirmDelete(): void {
		new ConfirmModal(
			this.app,
			tr('form-delete'),
			tr('form-delete-confirm', { name: this.file.basename }),
			() => void this.deleteNote(),
		).open();
	}

	private async deleteNote(): Promise<void> {
		try {
			await this.app.fileManager.trashFile(this.file);
			new Notice(tr('form-deleted'));
			this.close();
		} catch (err) {
			console.error('Babylon: failed to delete note', err);
			new Notice(tr('form-error'));
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

function formValuesEqual(
	a: EditableValue | undefined,
	b: EditableValue | undefined,
): boolean {
	if (a === b) return true;
	if (a === null || a === undefined) return b === null || b === undefined;
	if (b === null || b === undefined) return false;
	if (Array.isArray(a) && Array.isArray(b)) {
		return a.length === b.length && a.every((v, i) => String(v) === String(b[i]));
	}
	return String(a) === String(b);
}
