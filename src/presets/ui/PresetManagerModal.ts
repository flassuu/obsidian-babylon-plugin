import { App, FuzzySuggestModal, Modal, Notice, Setting, setIcon, TFile } from 'obsidian';
import type BabylonPlugin from '../../main';
import type { MediaType } from '../../types';
import { getFields, getFieldsByCategory, getCategories, getFieldByKey } from '../../fields/FieldRegistry';
import { defaultProperty } from '../../fields/types';
import type { FieldCase, FieldFormat, MediaPreset, PresetCollection, PresetField, PresetFieldType } from '../types';
import { makeFieldId, isAdvancedScoresObject, PRESET_COLLECTION_VERSION } from '../types';
import {
	loadPresets,
	savePresets,
	makePresetPath,
	ensureSingleDefault,
} from '../PresetStore';
import { buildDefaultPreset, makeCopyName } from '../PresetFieldFactory';
import { tr } from '../../i18n';
import { ConfirmModal } from '../../ui/modals/ConfirmModal';
import { addFilePicker } from '../../settings/ui/FolderPicker';
import { preserveReRenderState } from '../../utils/scroll';

const FIELD_TYPES: PresetFieldType[] = ['string', 'number', 'date', 'boolean', 'array', 'object'];
const CASE_OPTIONS: FieldCase[] = ['none', 'lower', 'upper', 'capitalize', 'title'];
const DATE_OPTIONS = ['', 'YYYY-MM-DD', 'DD.MM.YYYY', 'YYYY/MM/DD', 'D MMM YYYY'];

interface MapRow {
	from: string;
	to: string;
}

// pick an apiKey from the registered fields (or type your own)
class FieldSuggestModal extends FuzzySuggestModal<string> {
	constructor(
		app: App,
		private items: string[],
		private onSelect: (key: string) => void,
	) {
		super(app);
		this.setPlaceholder(tr('preset-field-pick-placeholder'));
	}

	getItems(): string[] {
		return this.items;
	}

	getItemText(item: string): string {
		return item;
	}

	onChooseItem(item: string): void {
		this.onSelect(item);
	}
}

// quick field-selector, mirroring the legacy FieldSelector mechanics:
// categories with per-category "select all" + per-field checkboxes; personal
// fields are locked out while personalization is disabled.
class FieldQuickPickModal extends Modal {
	private catCheckboxes: Map<string, HTMLInputElement> = new Map();
	private fieldCheckboxes: Map<string, HTMLInputElement> = new Map();
	private selected: Set<string>;

	constructor(
		app: App,
		private mediaType: MediaType,
		private initial: string[],
		private personalOn: boolean,
		private onApply: (selected: string[]) => void,
	) {
		super(app);
		this.selected = new Set(initial);
		this.titleEl.setText(tr('preset-fields-add-title'));
	}

	onOpen(): void {
		this.contentEl.addClass('babylon-scope');
		this.render();
	}

	private findCategoryForField(key: string): string | undefined {
		const byCategory = getFieldsByCategory(this.mediaType);
		for (const [catId, fields] of byCategory) {
			if (fields.some((f) => f.key === key)) return catId;
		}
		return undefined;
	}

	private updateSelectAll(categoryId: string): void {
		const fields = getFieldsByCategory(this.mediaType).get(categoryId) ?? [];
		const all = fields.every((f) => {
			if (f.advanced) return true;
			const disabled = f.personal && !this.personalOn;
			return disabled || this.selected.has(f.key);
		});
		const chk = this.catCheckboxes.get(categoryId);
		if (chk) chk.checked = all;
	}

	private toggleField(key: string): void {
		const def = getFields(this.mediaType).find((f) => f.key === key);
		if (def?.always) return;
		if (this.selected.has(key)) {
			this.selected.delete(key);
		} else {
			this.selected.add(key);
		}
		const cb = this.fieldCheckboxes.get(key);
		if (cb) cb.checked = this.selected.has(key);
		const cat = this.findCategoryForField(key);
		if (cat) this.updateSelectAll(cat);
	}

	private selectCategory(categoryId: string, select: boolean): void {
		const fields = getFieldsByCategory(this.mediaType).get(categoryId) ?? [];
		for (const f of fields) {
			if (f.advanced) continue;
			const disabled = f.always || (f.personal && !this.personalOn);
			if (f.always) this.selected.add(f.key);
			if (select) {
				this.selected.add(f.key);
			} else if (disabled) {
				continue;
			} else {
				this.selected.delete(f.key);
			}
			const cb = this.fieldCheckboxes.get(f.key);
			if (cb) cb.checked = this.selected.has(f.key);
		}
		this.updateSelectAll(categoryId);
	}

	private render(): void {
		this.contentEl.empty();

		const categories = getCategories(this.mediaType);
		const byCategory = getFieldsByCategory(this.mediaType);
		this.catCheckboxes.clear();
		this.fieldCheckboxes.clear();

		const container = this.contentEl.createDiv({ cls: 'babylon-field-selector' });
		const footer = this.contentEl.createDiv({ cls: 'babylon-field-pick-footer' });

		for (const cat of categories) {
			const fields = byCategory.get(cat.id) ?? [];
			if (fields.length === 0) continue;

			const details = container.createEl('details');
			details.open = true;

			const summary = details.createEl('summary');
			summary.addClass('babylon-field-summary');
			const iconSpan = summary.createSpan({ cls: 'babylon-field-cat-icon' });
			setIcon(iconSpan, cat.icon);
			summary.createSpan({ text: tr(cat.labelKey) });

			const allSelected = fields.every((f) => {
				const disabled = f.personal && !this.personalOn;
				return disabled || this.selected.has(f.key);
			});
			const chkLabel = summary.createEl('label', { cls: 'babylon-cat-select-all' });
			const chk = chkLabel.createEl('input', { attr: { type: 'checkbox' } });
			chk.checked = allSelected;
			chk.addEventListener('change', (e) => {
				e.stopPropagation();
				this.selectCategory(cat.id, chk.checked);
			});
			chkLabel.createSpan({ text: tr('field-select-all') });
			this.catCheckboxes.set(cat.id, chk);

			const grid = details.createDiv({ cls: 'babylon-field-grid' });
			for (const field of fields) {
				if (field.advanced) continue;
				const disabled = field.always || (field.personal && !this.personalOn);
				const label = grid.createEl('label', { cls: 'babylon-field-item' });
				if (disabled) label.addClass('babylon-field-disabled');
				const cb = label.createEl('input', { attr: { type: 'checkbox' } });
				cb.checked = field.always ? true : this.selected.has(field.key);
				cb.disabled = disabled;
				cb.addEventListener('change', () => this.toggleField(field.key));
				label.createSpan({ text: tr(field.labelKey) });
				this.fieldCheckboxes.set(field.key, cb);
			}
		}

		new Setting(footer)
			.addButton((b) => b.setButtonText(tr('cancel')).onClick(() => this.close()))
			.addButton((b) =>
				b
					.setButtonText(tr('preset-apply'))
					.setCta()
					.onClick(() => {
						this.onApply([...this.selected]);
						this.close();
					}),
			);
	}
}

// transient editing state for the preset currently open in the editor view
interface EditState {
	preset: MediaPreset;
	originalName: string;
	isNew: boolean;
	vmaps: Map<string, MapRow[]>;
	numberInputs: Map<string, { scaleFrom: string; scaleTo: string; round: string }>;
	expandedFormat: Set<string>;
}

/**
 * Standalone "Preset Editor" window opened from the settings. Lists all presets
 * of a media type and lets you create, select (set default), edit, duplicate and
 * delete them, as well as attach a template file to each preset. Field editing
 * happens in place, in the same window.
 */
export class PresetManagerModal extends Modal {
	private plugin: BabylonPlugin;
	private mediaType: MediaType;
	private collection: PresetCollection | null = null;
	private edit: EditState | null = null;
	private backEl: HTMLElement | null = null;
	private templateInput: HTMLInputElement | null = null;
	private dragFieldId: string | null = null;
	private dragoverFieldId: string | null = null;
	private activeFieldId: string | null = null;

	constructor(plugin: BabylonPlugin, mediaType: MediaType = 'anime') {
		super(plugin.app);
		this.plugin = plugin;
		this.mediaType = mediaType;
		this.titleEl.setText(tr('preset-manager-title'));
		this.modalEl.addClass('babylon-preset-manager-modal');
	}

	private get personalOn(): boolean {
		// only AniList personal fields depend on an account; movie/series
		// personal tracking is purely local
		if (this.mediaType !== 'anime') return true;
		return this.plugin.settings.anilistAuth.personalizationEnabled;
	}

	private presetPath(): string {
		return `${this.plugin.settings.templateFolder}/${makePresetPath(this.mediaType)}`;
	}

	private editorTitle(name: string): string {
		const base = `${tr('preset-manager-title')} · ${tr(this.mediaType)}`;
		return name ? `${base}: ${name}` : base;
	}

	async onOpen(): Promise<void> {
		// tokens live on .babylon-scope; the modal root also hosts the back button
		this.modalEl.addClass('babylon-scope');
		this.ensureBackEl();
		this.collection = await loadPresets(this.plugin.app, this.presetPath());
		this.renderList();
	}

	// the back arrow mirrors the modal close button: transparent icon at the top-left
	private ensureBackEl(): void {
		if (this.backEl) return;
		const btn = this.modalEl.createEl('button', {
			cls: 'babylon-preset-back-button',
			attr: { 'aria-label': tr('preset-back'), type: 'button' },
		});
		setIcon(btn, 'arrow-left');
		btn.addEventListener('click', () => this.renderList());
		this.backEl = btn;
	}

	private async persist(collection: PresetCollection): Promise<void> {
		this.collection = collection;
		await savePresets(this.plugin.app, this.presetPath(), collection);
		await this.plugin.updateAnilistProvider();
	}

	// ── list view ──────────────────────────────────────────────

	private renderList(): void {
		this.edit = null;
		this.contentEl.empty();
		this.titleEl.setText(`${tr('preset-manager-title')} · ${tr(this.mediaType)}`);
		if (this.backEl) this.backEl.addClass('babylon-hidden');

		const wrapper = this.contentEl.createDiv({ cls: 'babylon-preset-manager' });

		new Setting(wrapper)
			.setName(tr('preset-section'))
			.setDesc(tr('preset-create-desc'))
			.addButton((btn) => {
				btn.setButtonText(tr('preset-create'));
				btn.setCta();
				btn.onClick(() => this.startCreate());
			});

		const list = wrapper.createDiv({ cls: 'babylon-preset-settings-list' });

		// table header
		const th = list.createDiv({ cls: 'babylon-preset-table-th' });
		const thDefault = th.createSpan({ cls: 'babylon-preset-table-th-default', text: tr('preset-column-default') });
		thDefault.setAttribute('title', tr('preset-set-default'));
		const thName = th.createSpan({ cls: 'babylon-preset-table-th-name', text: tr('preset-column-name') });
		thName.setAttribute('title', tr('preset-name'));
		th.createSpan({ cls: 'babylon-preset-table-th-actions', text: '' });

		const presets = this.collection?.presets ?? [];
		if (presets.length === 0) {
			list.createDiv({ cls: 'babylon-preset-empty', text: tr('preset-none-found') });
		}
		for (const preset of presets) {
			this.renderListRow(list, preset);
		}
	}

	private renderListRow(container: HTMLElement, preset: MediaPreset): void {
		const row = container.createDiv({ cls: 'babylon-preset-settings-row' });

		// leading default radio: only one preset can be the default
		const defInput = row.createEl('input', {
			cls: 'babylon-preset-default-radio',
			attr: {
				type: 'radio',
				name: `babylon-preset-default-${this.mediaType}`,
				'aria-label': tr('preset-set-default'),
			},
		});
		defInput.checked = preset.isDefault;
		defInput.addEventListener('change', () => {
			if (defInput.checked) void this.setDefault(preset);
		});

		const info = row.createDiv({ cls: 'babylon-preset-settings-info' });
		info.createSpan({ text: preset.name, cls: 'babylon-preset-settings-name' });
		const meta: string[] = [
			tr('preset-field-count', { count: preset.fields.length }),
			preset.template ? preset.template : tr('preset-no-template'),
		];
		info.createSpan({ text: meta.join(' · '), cls: 'babylon-preset-settings-count' });

		const btns = row.createDiv({ cls: 'babylon-preset-settings-btns' });
		const editBtn = btns.createEl('button', { cls: 'mod-muted', text: '', attr: { type: 'button' } });
		setIcon(editBtn, 'pencil');
		editBtn.append(tr('preset-edit'));
		editBtn.setAttribute('title', tr('preset-edit'));
		editBtn.addEventListener('click', () => this.startEdit(preset));
		const dupBtn = btns.createEl('button', { cls: 'mod-muted', text: '', attr: { type: 'button' } });
		setIcon(dupBtn, 'copy');
		dupBtn.append(tr('preset-duplicate'));
		dupBtn.setAttribute('title', tr('preset-duplicate'));
		dupBtn.addEventListener('click', () => void this.duplicate(preset));
		const delBtn = btns.createEl('button', { cls: 'mod-warning', text: '', attr: { type: 'button' } });
		setIcon(delBtn, 'trash');
		delBtn.append(tr('preset-delete'));
		delBtn.setAttribute('title', tr('preset-delete'));
		delBtn.addEventListener('click', () => this.confirmDelete(preset));
	}

	private async setDefault(preset: MediaPreset): Promise<void> {
		if (!this.collection) return;
		ensureSingleDefault(this.collection, preset.name);
		await this.persist(this.collection);
		this.renderList();
	}

	private async duplicate(preset: MediaPreset): Promise<void> {
		if (!this.collection) return;
		const copyName = makeCopyName(preset.name);
		if (this.collection.presets.some((p) => p.name === copyName)) {
			new Notice(tr('preset-name-clash'));
			return;
		}
		const copy: MediaPreset = JSON.parse(JSON.stringify(preset)) as MediaPreset;
		copy.name = copyName;
		copy.isDefault = false;
		copy.fields = copy.fields.map((f) => ({ ...f, id: makeFieldId() }));
		this.collection.presets.push(copy);
		await this.persist(this.collection);
		this.renderList();
	}

	private confirmDelete(preset: MediaPreset): void {
		new ConfirmModal(
			this.app,
			tr('preset-delete'),
			tr('preset-delete-confirm', { name: preset.name }),
			() => void this.delete(preset),
		).open();
	}

	private async delete(preset: MediaPreset): Promise<void> {
		if (!this.collection) return;
		this.collection.presets = this.collection.presets.filter((p) => p.name !== preset.name);
		await this.persist(this.collection);
		new Notice(tr('preset-deleted'));
		this.renderList();
	}

	private startCreate(): void {
		const hasDefault = this.collection?.presets.some((p) => p.isDefault) ?? false;
		const preset = buildDefaultPreset(this.mediaType, '');
		if (hasDefault) preset.isDefault = false;
		this.beginEdit(preset, true);
	}

	private startEdit(preset: MediaPreset): void {
		this.beginEdit(JSON.parse(JSON.stringify(preset)) as MediaPreset, false);
	}

	private beginEdit(preset: MediaPreset, isNew: boolean): void {
		this.edit = {
			preset,
			originalName: preset.name,
			isNew,
			vmaps: new Map(),
			numberInputs: new Map(),
			expandedFormat: new Set(),
		};
		this.renderEditor();
	}

	// ── editor view ───────────────────────────────────────────

	private renderEditor(): void {
		const state = this.edit;
		if (!state) {
			this.renderList();
			return;
		}
		this.contentEl.empty();
		this.titleEl.setText(this.editorTitle(state.preset.name));
		if (this.backEl) this.backEl.removeClass('babylon-hidden');

		const wrapper = this.contentEl.createDiv({ cls: 'babylon-preset-manager' });
		const editor = wrapper.createDiv({ cls: 'babylon-preset-editor' });

		// name + template fields share the native settings-group structure so
		// the rows get the exact same padding/font/desc as the settings menu
		const configGroup = editor.createDiv({ cls: 'setting-group babylon-preset-config-box' });
		configGroup.createDiv({ cls: 'setting-group-search', attr: { tabindex: '-1' } });
		const configBody = configGroup.createDiv({ cls: 'setting-items' });

		// name - heading-styled row (title + desc) like the Enable sync group
		// header, but keeps its text input in the control half
		const nameSetting = new Setting(configBody).setName(tr('preset-name')).setDesc(tr('preset-name-desc'));
		nameSetting.settingEl.addClass('babylon-preset-name-heading');
		nameSetting.descEl.createDiv({ cls: 'babylon-preset-name-error babylon-hidden' });
		let nameInput: HTMLInputElement | null = null;
		nameSetting.addText((text) => {
			text.setValue(state.preset.name);
			text.setPlaceholder(tr('preset-name-placeholder'));
			text.inputEl.addClass('babylon-preset-name-input');
			nameInput = text.inputEl;
			text.onChange((v) => {
				state.preset.name = v.trim();
				this.titleEl.setText(this.editorTitle(v.trim()));
			});
		});
		if (state.isNew) {
			// focus right away so the user can start typing the name
			window.setTimeout(() => nameInput?.focus(), 50);
		}

		// per-preset template file + quick create button
		const templateSetting = new Setting(configBody)
			.setName(tr('preset-template'))
			.setDesc(tr('preset-template-desc'));
		addFilePicker(templateSetting, this.app, state.preset.template ?? '', (value) => {
			state.preset.template = value || undefined;
		});
		this.templateInput = templateSetting.controlEl.querySelector('input');
		if (this.templateInput) this.templateInput.placeholder = tr('preset-template-placeholder');

		// create-template button placed to the LEFT of the file field
		const createBtn = templateSetting.controlEl.createEl('button', {
			cls: 'babylon-preset-create-template',
			attr: { type: 'button' },
		});
		setIcon(createBtn, 'file-plus');
		createBtn.setAttribute('aria-label', tr('preset-template-create'));
		createBtn.addEventListener('click', () => void this.createTemplateFile());
		if (this.templateInput) {
			templateSetting.controlEl.insertBefore(createBtn, this.templateInput);
		}

		// fields — bordered frame like the field-selector identity picker
		const fieldsFrame = editor.createDiv({ cls: 'babylon-preset-fieldsbox' });
		const fieldsHeader = fieldsFrame.createDiv({ cls: 'babylon-preset-fields-header' });
		const iconEl = fieldsHeader.createDiv({ cls: 'babylon-preset-fields-title-icon' });
		setIcon(iconEl, 'list');
		fieldsHeader.createDiv({ cls: 'babylon-preset-fields-title-text', text: tr('preset-fields') });
		const pickBtn = fieldsHeader.createEl('button', { cls: 'babylon-preset-pick-many', attr: { type: 'button' } });
		setIcon(pickBtn, 'list-plus');
		pickBtn.append(tr('preset-fields-add'));
		pickBtn.setAttribute('aria-label', tr('preset-fields-add-desc'));
		pickBtn.addEventListener('click', () => this.openQuickPick());

		const fieldsList = fieldsFrame.createDiv({ cls: 'babylon-preset-fields-list' });
		this.renderFields(fieldsList, state, true);

		const actions = new Setting(editor);
		actions.settingEl.addClass('babylon-preset-editor-actions');
		actions
			.addButton((b) =>
				b.setButtonText(tr('preset-save')).setCta().onClick(() => void this.saveEdit()),
			)
			.addButton((b) => b.setButtonText(tr('cancel')).onClick(() => this.renderList()));
	}

	// re-render only the field list, preserving scroll (see docs/BUGLOG.md)
	private renderFields(box: HTMLElement, state: EditState, initial = false): void {
		const render = () => {
			box.empty();
			const th = box.createDiv({ cls: 'babylon-preset-th' });
			th.createSpan({
				cls: 'babylon-preset-th-move',
				text: tr('preset-column-move'),
				attr: { 'aria-label': tr('preset-column-move-tip') },
			});
			th.createSpan({
				cls: 'babylon-preset-th-property',
				text: tr('preset-column-property'),
				attr: { 'aria-label': tr('preset-column-property-tip') },
			});
			th.createSpan({
				cls: 'babylon-preset-th-apikey',
				text: tr('preset-column-apikey'),
				attr: { 'aria-label': tr('preset-column-apikey-tip') },
			});
			th.createSpan({
				cls: 'babylon-preset-th-type',
				text: tr('preset-column-type'),
				attr: { 'aria-label': tr('preset-column-type-tip') },
			});
			th.createSpan({
				cls: 'babylon-preset-th-sync',
				text: tr('preset-column-sync'),
				attr: { 'aria-label': tr('preset-column-sync-tip') },
			});
			th.createSpan({
				cls: 'babylon-preset-th-form',
				text: tr('preset-column-form'),
				attr: { 'aria-label': tr('preset-column-form-tip') },
			});
			th.createSpan({
				cls: 'babylon-preset-th-actions',
				text: tr('preset-column-actions'),
				attr: { 'aria-label': tr('preset-column-actions-tip') },
			});

			const listEl = box.createDiv({ cls: 'babylon-preset-list' });
			const sorted = [...state.preset.fields].sort((a, b) => a.order - b.order);
			if (sorted.length === 0) {
				listEl.createDiv({ cls: 'babylon-preset-empty', text: tr('preset-no-fields') });
			}
			for (const field of sorted) {
				this.renderFieldRow(listEl, state, field);
			}
		};
		if (initial) {
			render();
			return;
		}
		preserveReRenderState(box, render, '.babylon-preset-list');
	}

	// reveal a name error under the input with a smooth fade-in (used on save)
	private showNameError(msg: string): void {
		const input = this.contentEl.querySelector('.babylon-preset-name-input');
		if (input instanceof HTMLElement) {
			input.addClass('babylon-preset-name-error-input');
			input.focus();
		}
		const el = this.contentEl.querySelector('.babylon-preset-name-error');
		if (!(el instanceof HTMLElement)) return;
		el.textContent = msg;
		el.classList.remove('babylon-hidden');
		// restart the fade-in animation on every show
		el.classList.remove('babylon-animate-in');
		void el.offsetWidth;
		el.classList.add('babylon-animate-in');
	}

	private clearNameError(): void {
		const input = this.contentEl.querySelector('.babylon-preset-name-input');
		if (input instanceof HTMLElement) input.removeClass('babylon-preset-name-error-input');
		const el = this.contentEl.querySelector('.babylon-preset-name-error');
		if (!el) return;
		el.textContent = '';
		el.classList.add('babylon-hidden');
	}

	private isDuplicateName(name: string): boolean {
		if (!this.collection || !this.edit) return false;
		return this.collection.presets.some(
			(p) => p.name === name && p.name !== this.edit!.originalName,
		);
	}

	private openQuickPick(): void {
		const state = this.edit;
		if (!state) return;
		const currentKeys = state.preset.fields.map((f) => f.apiKey);
		new FieldQuickPickModal(this.app, this.mediaType, currentKeys, this.personalOn, (selected) => {
			this.applyFieldSelection(selected);
		}).open();
	}

	// align the preset's fields with the selection from the quick picker.
	// new fields are inserted at their canonical (legacy field-map) position,
	// keeping the relative order of the already-present fields.
	private applyFieldSelection(selected: string[]): void {
		const state = this.edit;
		if (!state) return;
		const selectedSet = new Set(selected);
		const canonical = getFields(this.mediaType);
		const defs = new Map(canonical.map((f) => [f.key, f]));
		// core identity fields (cover, banner, title, …) are never dropped
		for (const def of canonical) {
			if (def.always) selectedSet.add(def.key);
		}

		const kept = state.preset.fields.filter((f) => selectedSet.has(f.apiKey));
		const existingKeys = new Set(kept.map((f) => f.apiKey));
		const newKeys = selected.filter((k) => !existingKeys.has(k) && defs.has(k));

		// canonical slot of a key; unknown/custom keys sort to the end
		const canIndex = (apiKey: string): number => {
			const idx = canonical.findIndex((f) => f.key === apiKey);
			return idx === -1 ? Number.POSITIVE_INFINITY : idx;
		};

		const result: PresetField[] = [...kept];
		const sortedNew = [...newKeys].sort((a, b) => canIndex(a) - canIndex(b));

		for (const key of sortedNew) {
			const def = defs.get(key);
			const ins = canIndex(key);
			let pos = result.length;
			for (let i = 0; i < result.length; i++) {
				if (canIndex(result[i]!.apiKey) > ins) {
					pos = i;
					break;
				}
			}
			result.splice(pos, 0, {
				id: makeFieldId(),
				apiKey: key,
				property: def ? defaultProperty(def) : key,
				type: def ? def.type : 'string',
				order: 0,
				sync: def ? def.personal && this.personalOn : false,
				inForm: def ? !!def.personal : false,
			});
		}

		state.preset.fields = result.map((f, i) => ({ ...f, order: i }));

		const box = this.contentEl.querySelector('.babylon-preset-fields-list');
		if (box) this.renderFields(box as HTMLElement, state);
	}

	private confirmDeleteEdit(): void {
		const state = this.edit;
		if (!state) return;
		// a preset that was never saved has no row to delete - just back out
		const exists = this.collection?.presets.some((p) => p.name === state.originalName) ?? false;
		if (!exists) {
			this.renderList();
			return;
		}
		new ConfirmModal(
			this.app,
			tr('preset-delete'),
			tr('preset-delete-confirm', { name: state.preset.name }),
			() => void this.deleteEdit(),
		).open();
	}

	private async deleteEdit(): Promise<void> {
		const state = this.edit;
		if (!state) return;
		if (this.collection) {
			this.collection.presets = this.collection.presets.filter((p) => p.name !== state.originalName);
			await this.persist(this.collection);
		}
		new Notice(tr('preset-deleted'));
		this.renderList();
	}

	private async saveEdit(): Promise<void> {
		const state = this.edit;
		if (!state) return;

		if (!state.preset.name.trim()) {
			this.showNameError(tr('preset-name-required'));
			return;
		}
		if (this.isDuplicateName(state.preset.name)) {
			this.showNameError(tr('preset-name-clash'));
			return;
		}

		const err = this.validate(state);
		if (err) {
			new Notice(err);
			return;
		}
		this.clearNameError();

		this.normalize(state.preset);

		const collection = this.collection ?? {
			version: PRESET_COLLECTION_VERSION,
			mediaType: this.mediaType,
			presets: [],
		};
		if (!this.collection) this.collection = collection;

		if (state.isNew) {
			collection.presets.push(state.preset);
		} else {
			const existing = collection.presets.find((p) => p.name === state.originalName);
			if (existing) {
				Object.assign(existing, state.preset);
			} else {
				collection.presets.push(state.preset);
			}
		}
		ensureSingleDefault(collection, state.preset.name);

		await this.persist(collection);
		new Notice(tr('preset-saved'));
		this.renderList();
	}

	private validate(state: EditState): string | null {
		if (!state.preset.name.trim()) return tr('preset-name-required');
		if (this.isDuplicateName(state.preset.name)) return tr('preset-name-clash');
		const seen = new Set<string>();
		for (const f of state.preset.fields) {
			const p = f.property.trim();
			if (!p) return tr('preset-field-property-empty');
			if (seen.has(p)) return tr('preset-field-duplicate-property', { name: p });
			seen.add(p);
			if (!f.apiKey.trim()) return tr('preset-field-apikey-empty');
		}
		return null;
	}

	private normalize(preset: MediaPreset): void {
		const fields = [...preset.fields].sort((a, b) => a.order - b.order);
		fields.forEach((f, i) => {
			f.order = i;
			if (f.format && Object.keys(f.format).length === 0) {
				delete f.format;
			}
		});
		const state = this.edit!;
		for (const f of fields) {
			const rows = state.vmaps.get(f.id);
			if (rows && rows.some((r) => r.from.trim())) {
				const valueMap: Record<string, string> = {};
				for (const r of rows) {
					if (r.from.trim()) valueMap[r.from.trim()] = r.to.trim();
				}
				f.format = f.format ?? {};
				f.format.valueMap = valueMap;
			} else if (f.format?.valueMap) {
				delete f.format.valueMap;
			}

			const num = state.numberInputs.get(f.id);
			if (num) {
				const scaleFrom = num.scaleFrom.trim() !== '' ? Number(num.scaleFrom) : undefined;
				const scaleTo = num.scaleTo.trim() !== '' ? Number(num.scaleTo) : undefined;
				const round = num.round.trim() !== '' ? Number(num.round) : undefined;
				if (scaleFrom !== undefined || scaleTo !== undefined || round !== undefined) {
					f.format = f.format ?? {};
					f.format.number = {};
					if (scaleFrom !== undefined && !isNaN(scaleFrom)) f.format.number.scaleFrom = scaleFrom;
					if (scaleTo !== undefined && !isNaN(scaleTo)) f.format.number.scaleTo = scaleTo;
					if (round !== undefined && !isNaN(round)) f.format.number.round = round;
				} else if (f.format?.number) {
					delete f.format.number;
				}
			}
		}
	}

	private removeField(id: string): void {
		const state = this.edit;
		if (!state) return;
		state.preset.fields = state.preset.fields.filter((f) => f.id !== id);
		if (this.activeFieldId === id) this.activeFieldId = null;
		state.vmaps.delete(id);
		state.numberInputs.delete(id);
		state.expandedFormat.delete(id);
		const box = this.contentEl.querySelector('.babylon-preset-fields-list');
		if (box) this.renderFields(box as HTMLElement, state);
	}

	private moveFieldTo(dragId: string, targetId: string, pos: 'before' | 'after', focusHandle = false): void {
		const state = this.edit;
		if (!state) return;
		if (dragId === targetId) return;
		const fields = [...state.preset.fields].sort((a, b) => a.order - b.order);
		const from = fields.findIndex((f) => f.id === dragId);
		if (from === -1) return;
		const [moved] = fields.splice(from, 1);
		let to = fields.findIndex((f) => f.id === targetId);
		if (to === -1) return;
		if (pos === 'after') to += 1;
		fields.splice(to, 0, moved!);
		fields.forEach((f, i) => {
			f.order = i;
		});
		this.reRenderFields();
		if (focusHandle) {
			const handle = this.contentEl.querySelector<HTMLElement>(
				`.babylon-preset-row[data-field-id="${dragId}"] .babylon-preset-drag-handle`,
			);
			handle?.focus();
		}
	}

	// the drop target row for the cursor: in the upper half the gap is above this row,
	// in the lower half the gap is above the NEXT row (unless this is the last row).
	private dropTargetRow(container: HTMLElement, row: HTMLElement, lowerHalf: boolean): HTMLElement | null {
		if (!lowerHalf) return row;
		const rows = Array.from(container.querySelectorAll<HTMLElement>('.babylon-preset-row'));
		return rows[rows.indexOf(row) + 1] ?? null;
	}

	private clearDropMarks(container: HTMLElement): void {
		container.querySelectorAll('.babylon-preset-drop-before, .babylon-preset-drop-after').forEach((el) => {
			el.removeClass('babylon-preset-drop-before');
			el.removeClass('babylon-preset-drop-after');
		});
	}

	private reRenderFields(): void {
		const box = this.contentEl.querySelector('.babylon-preset-fields-list');
		const state = this.edit;
		if (!box || !state) return;
		this.renderFields(box as HTMLElement, state);
	}

	private renderFieldRow(container: HTMLElement, state: EditState, field: PresetField): void {
		const row = container.createDiv({
			cls: 'babylon-preset-row babylon-preset-draggable',
			attr: { 'data-field-id': field.id },
		});

		// drag handle: reorder the field by dragging the grip (icon only)
		const move = row.createDiv({ cls: 'babylon-preset-move' });
		const handle = move.createEl('button', { cls: 'babylon-preset-drag-handle', attr: { type: 'button' } });
		setIcon(handle, 'grip-vertical');
		handle.setAttribute('aria-label', tr('preset-drag-handle'));
		handle.addEventListener('mousedown', () => {
			row.draggable = true;
		});
		handle.addEventListener('mouseup', () => {
			row.draggable = false;
		});
		// keyboard reordering: focus the handle and use the arrow keys
		handle.addEventListener('keydown', (event) => {
			if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
			event.preventDefault();
			const fields = [...state.preset.fields].sort((a, b) => a.order - b.order);
			const index = fields.findIndex((f) => f.id === field.id);
			const target = fields[index + (event.key === 'ArrowUp' ? -1 : 1)];
			if (!target) return;
			this.moveFieldTo(field.id, target.id, event.key === 'ArrowUp' ? 'before' : 'after', true);
		});

		row.addEventListener('dragstart', (e) => {
			if (!row.draggable) e.preventDefault();
			this.dragFieldId = field.id;
			row.addClass('babylon-preset-row-dragging');
			e.dataTransfer?.setData('text/plain', field.id);
			e.dataTransfer!.effectAllowed = 'move';
		});
		row.addEventListener('dragend', () => {
			this.dragFieldId = null;
			this.dragoverFieldId = null;
			row.draggable = false;
			row.removeClass('babylon-preset-row-dragging');
			container.querySelectorAll('.babylon-preset-drop-before, .babylon-preset-drop-after').forEach((el) => {
				el.removeClass('babylon-preset-drop-before');
				el.removeClass('babylon-preset-drop-after');
			});
		});
		row.addEventListener('dragover', (e) => {
			if (!this.dragFieldId || this.dragFieldId === field.id) return;
			e.preventDefault();
			e.dataTransfer!.dropEffect = 'move';
			this.clearDropMarks(container);
			const rect = row.getBoundingClientRect();
			const lower = e.clientY - rect.top >= rect.height / 2;
			const target = this.dropTargetRow(container, row, lower);
			if (target) {
				target.addClass('babylon-preset-drop-before');
			} else {
				row.addClass('babylon-preset-drop-after');
			}
			this.dragoverFieldId = field.id;
		});
		row.addEventListener('drop', (e) => {
			e.preventDefault();
			if (!this.dragFieldId || this.dragFieldId === field.id) return;
			const rect = row.getBoundingClientRect();
			const lower = e.clientY - rect.top >= rect.height / 2;
			const target = this.dropTargetRow(container, row, lower);
			if (target) {
				this.moveFieldTo(this.dragFieldId, target.getAttribute('data-field-id') ?? '', 'before');
			} else {
				this.moveFieldTo(this.dragFieldId, field.id, 'after');
			}
			row.draggable = false;
		});

		const prop = row.createEl('input', {
			cls: 'babylon-preset-property',
			attr: { type: 'text', placeholder: tr('preset-property-placeholder') },
		});
		prop.value = field.property;
		prop.setAttribute('aria-label', tr('preset-property'));
		prop.addEventListener('focus', () => {
			this.activeFieldId = field.id;
		});
		prop.addEventListener('input', () => {
			field.property = prop.value.trim();
		});

		const apiBox = row.createDiv({ cls: 'babylon-preset-apikey-box' });
		const api = apiBox.createEl('input', {
			cls: 'babylon-preset-apikey',
			attr: { type: 'text', placeholder: tr('preset-apikey-placeholder') },
		});
		api.value = field.apiKey;
		api.setAttribute('aria-label', tr('preset-apikey'));
		api.addEventListener('focus', () => {
			this.activeFieldId = field.id;
		});
		api.addEventListener('input', () => {
			field.apiKey = api.value.trim();
		});
		const pickBtn = apiBox.createEl('button', { cls: 'babylon-preset-pick', attr: { type: 'button' } });
		setIcon(pickBtn, 'search');
		pickBtn.setAttribute('aria-label', tr('preset-pick-field'));
		pickBtn.addEventListener('click', () => {
			this.activeFieldId = field.id;
			const items = getFields(this.mediaType).map((f) => f.key);
			items.push('advancedScores');
			new FieldSuggestModal(this.app, items, (key) => {
				field.apiKey = key;
				if (isAdvancedScoresObject(key)) field.type = 'object';
				const box = this.contentEl.querySelector('.babylon-preset-fields-list');
				if (box) this.renderFields(box as HTMLElement, state);
			}).open();
		});

		const typeSel = row.createEl('select', { cls: 'babylon-preset-type' });
		typeSel.setAttribute('aria-label', tr('preset-type'));
		for (const t of FIELD_TYPES) {
			const opt = typeSel.createEl('option', { value: t, text: t });
			if (t === field.type) opt.selected = true;
		}
		typeSel.addEventListener('focus', () => {
			this.activeFieldId = field.id;
		});
		typeSel.addEventListener('change', () => {
			field.type = typeSel.value as PresetFieldType;
			const box = this.contentEl.querySelector('.babylon-preset-fields-list');
			if (box) this.renderFields(box as HTMLElement, state);
		});

		const syncBox = row.createDiv({ cls: 'babylon-preset-sync' });
		const sync = syncBox.createEl('input', { attr: { type: 'checkbox' } });
		sync.checked = field.sync;
		sync.disabled = !this.personalOn || !this.plugin.settings.sync.enabled;
		sync.setAttribute('aria-label', tr('preset-sync'));
		syncBox.setAttribute('aria-label', tr('preset-sync-desc'));
		if (!this.personalOn || !this.plugin.settings.sync.enabled) syncBox.addClass('babylon-preset-sync-disabled');
		const toggleSync = (): void => {
			if (sync.disabled) return;
			sync.checked = !sync.checked;
			field.sync = sync.checked;
			window.requestAnimationFrame(() => {
				const box = this.contentEl.querySelector('.babylon-preset-fields-list');
				if (box) this.renderFields(box as HTMLElement, state);
			});
		};
		syncBox.addEventListener('click', (e) => {
			if (e.target === sync) return;
			e.preventDefault();
			toggleSync();
		});
		sync.addEventListener('change', () => {
			field.sync = sync.checked;
			window.requestAnimationFrame(() => {
				const box = this.contentEl.querySelector('.babylon-preset-fields-list');
				if (box) this.renderFields(box as HTMLElement, state);
			});
		});

		// "add to form" checkbox: personal fields start editable, the rest opt in
		const formBox = row.createDiv({ cls: 'babylon-preset-form' });
		const form = formBox.createEl('input', { attr: { type: 'checkbox' } });
		form.checked = field.inForm ?? !!getFieldByKey(this.mediaType, field.apiKey)?.personal;
		form.setAttribute('aria-label', tr('preset-column-form'));
		formBox.setAttribute('aria-label', tr('preset-column-form-tip'));
		form.addEventListener('change', () => {
			field.inForm = form.checked;
		});

		const actions = row.createDiv({ cls: 'babylon-preset-column-actions' });
		const expandBtn = actions.createEl('button', { cls: 'babylon-preset-expand', attr: { type: 'button' } });
		const isExpanded = state.expandedFormat.has(field.id);
		setIcon(expandBtn, isExpanded ? 'chevron-down' : 'chevron-right');
		expandBtn.setAttribute('aria-label', tr('preset-format'));
		expandBtn.addEventListener('click', () => {
			this.activeFieldId = field.id;
			if (isExpanded) {
				state.expandedFormat.delete(field.id);
			} else {
				state.expandedFormat.add(field.id);
			}
			const box = this.contentEl.querySelector('.babylon-preset-fields-list');
			if (box) this.renderFields(box as HTMLElement, state);
		});

		const removeBtn = actions.createEl('button', { cls: 'babylon-preset-remove', attr: { type: 'button' } });
		setIcon(removeBtn, 'x');
		removeBtn.setAttribute('aria-label', tr('preset-remove-field'));
		removeBtn.addEventListener('click', () => this.removeField(field.id));

		if (isExpanded) {
			this.renderFormatBlock(row, state, field);
		}
	}

	private renderFormatBlock(container: HTMLElement, state: EditState, field: PresetField): void {
		const fmt = container.createDiv({ cls: 'babylon-preset-format' });
		const format = field.format ?? (field.format = {});
		const sub = fmt.createDiv({ cls: 'babylon-preset-format-grid' });

		const caseSetting = new Setting(sub).setName(tr('preset-format-case'));
		caseSetting.addDropdown((dropdown) => {
			for (const c of CASE_OPTIONS) {
				dropdown.addOption(c, c === 'none' ? tr('preset-none') : c);
			}
			dropdown.setValue(format.case ?? 'none');
			dropdown.onChange((v) => {
				const val = v as FieldCase;
				format.case = val === 'none' ? undefined : val;
			});
		});

		// form widget + rating scale (custom rating types)
		const widgetSetting = new Setting(sub).setName(tr('preset-widget'));
		widgetSetting.addDropdown((dropdown) => {
			dropdown.addOption('auto', tr('preset-widget-auto'));
			for (const w of ['text', 'textarea', 'number', 'rating', 'select', 'list', 'date', 'checkbox']) {
				dropdown.addOption(w, w);
			}
			dropdown.setValue(field.widget ?? 'auto');
			dropdown.onChange((v) => {
				field.widget = v === 'auto' ? undefined : (v as PresetField['widget']);
				if (field.widget === 'rating' && !field.rating) {
					field.rating = { scale: 10, step: 0.5, style: 'stars' };
				}
				this.rerenderFields(state);
			});
		});

		if (field.widget === 'rating') {
			const scaleSetting = new Setting(sub).setName(tr('preset-rating-scale'));
			const scaleInput = scaleSetting.controlEl.createEl('input', {
				cls: 'babylon-preset-num-input',
				attr: { type: 'number', min: '1', step: '1' },
			});
			scaleInput.value = String(field.rating?.scale ?? 10);
			scaleInput.addEventListener('input', () => {
				const parsed = Number(scaleInput.value);
				field.rating = {
					...(field.rating ?? {}),
					scale: Number.isFinite(parsed) && parsed > 0 ? parsed : 10,
				};
			});
		}

		const mapSetting = new Setting(sub)
			.setName(tr('preset-format-value-map'))
			.setDesc(tr('preset-format-value-map-desc'));
		const mapEl = mapSetting.controlEl.createDiv({ cls: 'babylon-preset-vmap' });
		const rows = state.vmaps.get(field.id) ?? [];
		if (state.vmaps.get(field.id) === undefined) {
			state.vmaps.set(
				field.id,
				Object.entries(format.valueMap ?? {}).map(([from, to]) => ({ from, to })),
			);
		}
		for (let i = 0; i < rows.length; i++) {
			this.renderVmapRow(mapEl, state, field, i);
		}
		const addRowBtn = mapEl.createEl('button', {
			cls: 'babylon-preset-vmap-add',
			attr: { type: 'button' },
		});
		setIcon(addRowBtn, 'plus');
		addRowBtn.append(tr('preset-format-value-map-add'));
		addRowBtn.addEventListener('click', () => {
			state.vmaps.get(field.id)!.push({ from: '', to: '' });
			this.rerenderFields(state);
		});

		const dateSetting = new Setting(sub).setName(tr('preset-format-date'));
		dateSetting.addDropdown((dropdown) => {
			for (const d of DATE_OPTIONS) {
				dropdown.addOption(d || 'none', d || tr('preset-none'));
			}
			dropdown.setValue(format.dateFormat ?? '');
			dropdown.onChange((v) => {
				format.dateFormat = v === 'none' || v === '' ? undefined : v as FieldFormat['dateFormat'];
			});
		});

		const numSetting = new Setting(sub).setName(tr('preset-format-number'));
		const numEl = numSetting.controlEl.createDiv({ cls: 'babylon-preset-num' });
		const num = state.numberInputs.get(field.id) ?? { scaleFrom: '', scaleTo: '', round: '' };
		if (state.numberInputs.get(field.id) === undefined) {
			state.numberInputs.set(field.id, {
				scaleFrom: format.number?.scaleFrom !== undefined ? String(format.number.scaleFrom) : '',
				scaleTo: format.number?.scaleTo !== undefined ? String(format.number.scaleTo) : '',
				round: format.number?.round !== undefined ? String(format.number.round) : '',
			});
		}
		for (const [key, placeholder] of [
			['scaleFrom', tr('preset-number-scale-from')],
			['scaleTo', tr('preset-number-scale-to')],
			['round', tr('preset-number-round')],
		] as const) {
			const input = numEl.createEl('input', {
				cls: 'babylon-preset-num-input',
				attr: { type: 'number', placeholder },
			});
			input.value = num[key];
			input.addEventListener('input', () => {
				num[key] = input.value;
			});
		}
	}

	private renderVmapRow(container: HTMLElement, state: EditState, field: PresetField, idx: number): void {
		const rows = state.vmaps.get(field.id)!;
		const row = container.createDiv({ cls: 'babylon-preset-vmap-row' });
		const from = row.createEl('input', { attr: { type: 'text', placeholder: tr('preset-vmap-from') } });
		from.value = rows[idx]!.from;
		from.addEventListener('input', () => {
			rows[idx]!.from = from.value;
		});
		const arrow = row.createSpan({ cls: 'babylon-preset-vmap-arrow' });
		setIcon(arrow, 'arrow-right');
		const to = row.createEl('input', { attr: { type: 'text', placeholder: tr('preset-vmap-to') } });
		to.value = rows[idx]!.to;
		to.addEventListener('input', () => {
			rows[idx]!.to = to.value;
		});
		const removeBtn = row.createEl('button', { cls: 'babylon-preset-vmap-remove', attr: { type: 'button' } });
		setIcon(removeBtn, 'x');
		removeBtn.addEventListener('click', () => {
			rows.splice(idx, 1);
			this.rerenderFields(state);
		});
	}

	// re-render only the field list: rows stay in place, scroll and focus survive
	private rerenderFields(state: EditState): void {
		const box = this.contentEl.querySelector('.babylon-preset-fields-list');
		if (box) this.renderFields(box as HTMLElement, state);
	}

	// create (or overwrite) the preset's .md template in the templates folder
	private async createTemplateFile(): Promise<void> {
		const state = this.edit;
		if (!state) return;

		const folder = (this.plugin.settings.templateFolder || '').replace(/^\/+|\/+$/g, '');
		if (!folder) {
			new Notice(tr('preset-template-folder-required'));
			return;
		}
		if (!state.preset.name.trim()) {
			new Notice(tr('preset-template-name-required'));
			return;
		}

		const presetSlug = state.preset.name
			.trim()
			.toLowerCase()
			.replace(/[\\/:*?"<>|]+/g, '-')
			.replace(/\s+/g, '-')
			.replace(/-+/g, '-')
			.replace(/^-|-$/g, '');
		const fileName = `template-${this.mediaType}-${presetSlug || 'preset'}.md`;
		const filePath = `${folder}/${fileName}`;

		const props = [...state.preset.fields]
			.sort((a, b) => a.order - b.order)
			.map((f) => f.property);

		const lines: string[] = [
			this.plugin.settings.language === 'en'
				? '# auto-generated by Babylon - note body'
				: '# авто-сгенерировано Babylon - тело заметки',
			'',
		];
		if (props.includes('bannerImage') || props.includes('banner')) {
			lines.push('```babylon-banner', '```', '');
		}
		lines.push('# {{title}}', '');
		if (props.includes('description')) {
			lines.push('> {{description}}', '');
		}
		lines.push('---', '');
		lines.push(tr('template-instruction-p4', { fields: props.join(', ') }), '');
		lines.push(tr('template-instruction-p5'), '');

		const content = lines.join('\n');

		try {
			await this.ensureFolder(folder);
		} catch {
			new Notice(tr('preset-template-folder-error'));
			return;
		}

		try {
			const existing = this.app.vault.getAbstractFileByPath(filePath);
			if (existing instanceof TFile) {
				await this.app.vault.modify(existing, content);
			} else {
				await this.app.vault.create(filePath, content);
			}

			state.preset.template = filePath;
			if (this.templateInput) this.templateInput.value = filePath;
			const mediaSettings = this.plugin.settings.media[this.mediaType];
			if (mediaSettings) {
				mediaSettings.templatePath = filePath;
			}
			await this.plugin.saveSettings();
			new Notice(tr('preset-template-created', { path: filePath }));
		} catch (err) {
			console.error('Babylon: Template creation failed', err);
			new Notice(tr('preset-template-error'));
		}
	}

	private async ensureFolder(folder: string): Promise<void> {
		const parts = folder.split('/');
		let current = '';
		for (const part of parts) {
			current = current ? `${current}/${part}` : part;
			if (!current) continue;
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

	onClose(): void {
		this.contentEl.empty();
	}
}
