// Schema-driven metadata editor. Reads the note's preset + frontmatter, renders
// one widget per field, and writes the edited values back surgically. The same
// modal opens after creating a note (pre-filled from the provider) and from the
// "Edit metadata" command on an existing note.

import { Modal, Notice, TFile, setIcon } from 'obsidian';
import type BabylonPlugin from '../../main';
import type { MediaType } from '../../types';
import { tr } from '../../i18n';
import { loadPresets, makePresetPath, resolveActivePreset } from '../../presets';
import { getFieldByKey } from '../../fields/FieldRegistry';
import type { MediaPreset } from '../../presets/types';
import { applySurgicalFrontmatterUpdates, readFrontmatter, readFrontmatterFromFile } from '../../utils/frontmatter';
import { normalizeTags } from '../../utils/sanitize';
import { buildFormSchema, humanize, type FormFieldModel } from './schema';
import { resolveImageUrl } from '../../rendering/images';
import { ConfirmModal } from '../modals/ConfirmModal';
import { migrateAdvancedScoreProperties } from '../../sync/advancedScores';

type EditableValue = string | number | boolean | string[] | null;

export class MediaFormModal extends Modal {
	private plugin: BabylonPlugin;
	private file: TFile;
	private mediaType: MediaType;
	private preset: MediaPreset | null = null;
	private values = new Map<string, EditableValue>();
	private original = new Map<string, EditableValue>();
	private sourceId: string | null = null;
	private bannerHost: HTMLElement | null = null;
	private coverHost: HTMLElement | null = null;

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

		// convert legacy advanced-score shapes before the schema reads the file,
		// so custom scores show up as normal numeric fields
		if (this.preset) {
			await migrateAdvancedScoreProperties(this.plugin.app, this.file, this.preset);
		}

		const fileFm = await readFrontmatterFromFile(this.plugin.app, this.file);
		const cacheFm = readFrontmatter(this.plugin.app, this.file);
		const fm = Object.keys(fileFm).length > 0 ? fileFm : cacheFm;

		const rawId = fm['sourceId'];
		this.sourceId =
			typeof rawId === 'string' || typeof rawId === 'number'
				? String(rawId)
				: (this.file.name.match(/ - ([A-Za-z0-9]+)\.md$/)?.[1] ?? null);

		this.render(fm);
		// if the file has no artwork, fetch it from the provider in the background
		void this.fillMissingImages(fm);

		this.scope.register(['Mod'], 'Enter', () => {
			void this.save();
			return false;
		});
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
				const wide = model.widget === 'textarea' || model.widget === 'list';
				const fieldEl = grid.createDiv({ cls: 'babylon-form-field' + (wide ? ' is-wide' : '') });
				this.renderField(fieldEl, model);
			}
		}

		this.renderFooter();
	}

	private renderHeader(fm: Record<string, unknown>, title: string): void {
		const header = this.contentEl.createDiv({ cls: 'babylon-form-header' });

		const coverUrl = resolveImageUrl(fm, 'cover');
		// movies have no banner and anime only stores one when the preset does;
		// fall back to the cover so the header always has a backdrop
		const bannerUrl = resolveImageUrl(fm, 'banner') ?? coverUrl;

		const banner = header.createDiv({ cls: 'babylon-form-banner' });
		this.bannerHost = banner.createDiv({ cls: 'babylon-form-banner-image' });
		this.setBannerImage(bannerUrl, title);
		banner.createDiv({ cls: 'babylon-form-banner-fade' });

		const bar = header.createDiv({ cls: 'babylon-form-bar' });

		this.coverHost = bar.createDiv({ cls: 'babylon-form-cover' });
		this.setCoverImage(coverUrl, title);

		const heading = bar.createDiv({ cls: 'babylon-form-heading' });
		heading.createEl('h3', { text: title, cls: 'babylon-form-title' });
		const subtitle = this.subtitle(fm);
		if (subtitle) heading.createSpan({ text: subtitle, cls: 'babylon-form-subtitle' });
	}

	// the edit form shows one save action, in the footer

	private setBannerImage(url: string | null, title: string): void {
		const host = this.bannerHost;
		if (!host) return;
		host.empty();
		if (url) host.createEl('img', { attr: { src: url, alt: title } });
	}

	private setCoverImage(url: string | null, title: string): void {
		const host = this.coverHost;
		if (!host) return;
		host.empty();
		if (url) {
			host.createEl('img', { attr: { src: url, alt: title } });
			return;
		}
		const icon = host.createSpan({ cls: 'babylon-form-cover-empty' });
		setIcon(icon, 'image-off');
	}

	// When the note has no cover/banner, fetch them straight from the provider
	// by sourceId, so the header still shows the media artwork.
	private async fillMissingImages(fm: Record<string, unknown>): Promise<void> {
		const cover = resolveImageUrl(fm, 'cover');
		// a present cover already serves as the banner fallback, so stop here
		if (cover) return;
		if (!this.sourceId) return;

		const providerId = this.plugin.settings.media[this.mediaType]?.provider;
		const provider = providerId ? this.plugin.registry.get(providerId) : null;
		if (!provider) return;

		try {
			const details = await provider.fetchDetails(this.sourceId);
			if (!details) return;

			const remoteCover =
				typeof details.cover === 'string' && details.cover.trim() ? details.cover.trim() : null;
			const rawBanner = details['banner'] ?? details['bannerImage'];
			const remoteBanner =
				typeof rawBanner === 'string' && rawBanner.trim() ? rawBanner.trim() : null;

			const alt = this.file.basename;
			if (remoteCover) this.setCoverImage(remoteCover, alt);
			if (!resolveImageUrl(fm, 'banner')) {
				this.setBannerImage(remoteBanner ?? remoteCover, alt);
			}
		} catch (err) {
			console.warn('Babylon: remote cover fallback failed', err);
		}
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
		if (model.label) return model.label;
		return model.labelKey ? tr(model.labelKey) : humanize(model.property);
	}

	private renderField(parent: HTMLElement, model: FormFieldModel): void {
		const wrap = parent.createDiv({ cls: 'babylon-form-control' });
		const label = wrap.createEl('label', {
			text: this.labelFor(model),
			cls: 'babylon-form-label',
		});
		const id = `babylon-form-${model.field.id}`;
		label.htmlFor = id;

		switch (model.widget) {
			case 'textarea':
				this.renderTextarea(wrap, model, id);
				break;
			case 'date':
				this.renderDate(wrap, model, id);
				break;
			case 'checkbox':
				label.htmlFor = '';
				this.renderCheckbox(wrap, model);
				break;
			case 'list':
				this.renderList(wrap, model, id);
				break;
			case 'select':
				this.renderSelect(wrap, model, id);
				break;
			case 'rating':
				this.renderRating(wrap, model, id);
				break;
			case 'number':
				this.renderNumber(wrap, model, id);
				break;
			default:
				this.renderText(wrap, model, id);
		}
	}

	private renderText(wrap: HTMLElement, model: FormFieldModel, id: string): void {
		const input = wrap.createEl('input', { cls: 'babylon-form-input', attr: { type: 'text' } });
		input.id = id;
		input.value = model.value === null ? '' : String(model.value);
		input.addEventListener('input', () => {
			this.values.set(model.property, input.value);
		});
	}

	private renderTextarea(wrap: HTMLElement, model: FormFieldModel, id: string): void {
		const area = wrap.createEl('textarea', {
			cls: 'babylon-form-input babylon-form-textarea',
			attr: { rows: '3' },
		});
		area.id = id;
		area.value = model.value === null ? '' : String(model.value);
		area.addEventListener('input', () => {
			this.values.set(model.property, area.value);
		});
	}

	private renderNumber(wrap: HTMLElement, model: FormFieldModel, id: string): void {
		const input = wrap.createEl('input', {
			cls: 'babylon-form-input',
			attr: { type: 'number', step: 'any' },
		});
		input.id = id;
		if (model.value !== null && model.value !== '') input.value = String(model.value);
		input.addEventListener('input', () => {
			const raw = input.value.trim();
			this.values.set(model.property, raw === '' ? null : Number(raw));
		});
	}

	private renderDate(wrap: HTMLElement, model: FormFieldModel, id: string): void {
		const input = wrap.createEl('input', {
			cls: 'babylon-form-input babylon-form-date',
			attr: { type: 'date' },
		});
		input.id = id;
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

	private renderList(wrap: HTMLElement, model: FormFieldModel, id: string): void {
		const input = wrap.createEl('input', {
			cls: 'babylon-form-input',
			attr: { type: 'text', placeholder: tr('form-list-placeholder') },
		});
		input.id = id;
		input.value = Array.isArray(model.value) ? model.value.join(', ') : model.value === null ? '' : String(model.value);
		input.addEventListener('input', () => {
			const parts = input.value.split(',').map((s) => s.trim()).filter(Boolean);
			this.values.set(model.property, parts);
		});
	}

	private renderSelect(wrap: HTMLElement, model: FormFieldModel, id: string): void {
		const select = wrap.createEl('select', { cls: 'babylon-form-input' });
		select.id = id;
		const options = model.options ?? [];
		// values may arrive capitalized by the preset formatter (Backlog), while
		// the option list is canonical lowercase - compare case-insensitively
		const current = String(model.value ?? '').toLowerCase();
		const empty = select.createEl('option', { value: '', text: '—' });
		empty.selected = current === '';
		for (const opt of options) {
			const option = select.createEl('option', { value: opt, text: humanize(opt) });
			if (current === opt.toLowerCase()) option.selected = true;
		}
		select.addEventListener('change', () => {
			this.values.set(model.property, select.value || null);
		});
	}

	private renderRating(wrap: HTMLElement, model: FormFieldModel, id: string): void {
		const rating = model.rating ?? { scale: 10, step: 0.5, style: 'stars' };
		const scale = rating.scale ?? 10;
		const step = rating.step ?? 0.5;

		const host = wrap.createDiv({ cls: 'babylon-rating' });
		const current = model.value === null || model.value === '' ? '' : String(model.value);

		const inputHost = host.createDiv({ cls: 'babylon-rating-value' });
		const numeric = inputHost.createEl('input', {
			cls: 'babylon-form-input babylon-rating-input',
			attr: { type: 'number', min: '0', max: String(scale), step: String(step) },
		});
		numeric.id = id;
		numeric.value = current;
		inputHost.createSpan({ cls: 'babylon-rating-scale', text: `/ ${scale}` });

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
		const updates: Record<string, string | number | boolean | null | string[]> = {};
		const pushable: Record<string, string | number | boolean | null> = {};
		for (const [property, value] of this.values) {
			// only write fields the user actually changed, so untouched lists and
			// quoted values keep their original formatting
			if (formValuesEqual(value, this.original.get(property))) continue;
			const normalized = property.toLowerCase() === 'tags' && Array.isArray(value)
				? normalizeTags(value)
				: value;
			updates[property] = normalized;
			if (!Array.isArray(normalized)) pushable[property] = normalized;
		}

		if (Object.keys(updates).length === 0) {
			this.close();
			return;
		}

		try {
			// a standardized property may have an older canonical key beside it;
			// drop that alias when the new name is written so the note does not
			// keep two properties for one value
			const remove: string[] = [];
			const seen = new Set<string>();
			for (const field of this.preset?.fields ?? []) {
				const def = getFieldByKey(this.mediaType, field.apiKey);
				if (!def?.property || def.property === def.key) continue;
				if (!(def.property in updates)) continue;
				if (seen.has(def.key)) continue;
				seen.add(def.key);
				remove.push(def.key);
			}

			await applySurgicalFrontmatterUpdates(this.plugin.app, this.file, updates, { remove });
			new Notice(tr('form-saved'));

			// two-way sync: hand the edited personal values to the provider
			if (this.sourceId && Object.keys(pushable).length > 0) {
				await this.plugin.pushFormChanges(this.mediaType, this.sourceId, pushable);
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
