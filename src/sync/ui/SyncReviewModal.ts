import { Modal, Notice, Setting, setIcon } from 'obsidian';
import type { NoteSyncChange, NotePushChange, NoteConflict, SyncFieldChange } from '../types';
import { tr } from '../../i18n';
import { SyncEngine } from '../SyncEngine';
import { NoteIgnoreStore } from '../NoteIgnoreStore';
import type BabylonPlugin from '../../main';

export interface SyncReviewResult {
	applied: boolean;
}

type ConflictSide = 'local' | 'remote';

export class SyncReviewModal extends Modal {
	private plugin: BabylonPlugin;
	private pulls: NoteSyncChange[];
	private pushes: NotePushChange[];
	private conflicts: NoteConflict[];
	private engine: SyncEngine;
	private ignoreStore: NoteIgnoreStore;

	private selectedPull: Set<string> = new Set();
	private selectedPush: Set<string> = new Set();
	private conflictChoice: Map<string, ConflictSide> = new Map();
	private expanded: Set<string> = new Set();

	constructor(
		plugin: BabylonPlugin,
		pulls: NoteSyncChange[],
		pushes: NotePushChange[] = [],
		conflicts: NoteConflict[] = [],
	) {
		super(plugin.app);
		this.plugin = plugin;
		this.pulls = pulls;
		this.pushes = pushes;
		this.conflicts = conflicts;
		this.engine = new SyncEngine(plugin);
		this.ignoreStore = new NoteIgnoreStore(plugin);

		for (const nc of pulls) {
			for (const ch of nc.changes) this.selectedPull.add(this.key(nc.sourceId, ch));
		}
		for (const nc of pushes) {
			for (const ch of nc.changes) this.selectedPush.add(this.key(nc.sourceId, ch));
		}
		for (const nc of conflicts) {
			for (const ch of nc.changes) this.conflictChoice.set(this.key(nc.sourceId, ch), 'local');
		}

		this.titleEl.setText(tr('sync-review-title'));
	}

	private key(sourceId: string, change: SyncFieldChange): string {
		return `${sourceId}::${change.fieldKey}`;
	}

	onOpen(): void {
		this.contentEl.addClass('babylon-scope');
		this.render();
	}

	private render(): void {
		const { contentEl } = this;
		contentEl.empty();

		const total = this.pulls.length + this.pushes.length + this.conflicts.length;
		if (total === 0) {
			contentEl.createEl('p', { text: tr('sync-no-changes') });
			return;
		}

		const summary = contentEl.createDiv({ cls: 'babylon-sync-summary' });
		if (this.pulls.length > 0) {
			summary.createEl('p', { text: tr('sync-pull-summary', { count: this.pulls.length }) });
		}
		if (this.pushes.length > 0) {
			summary.createEl('p', { text: tr('sync-push-summary', { count: this.pushes.length }) });
		}

		if (this.pulls.length > 0) {
			this.renderPullSection(contentEl);
		}
		if (this.pushes.length > 0) {
			this.renderPushSection(contentEl);
		}
		if (this.conflicts.length > 0) {
			this.renderConflictSection(contentEl);
		}

		const btnEl = contentEl.createDiv({ cls: 'babylon-sync-actions' });
		new Setting(btnEl)
			.addButton((b) =>
				b.setButtonText(tr('sync-apply-selected')).setCta().onClick(() => void this.applySelected()),
			)
			.addButton((b) => b.setButtonText(tr('sync-apply-all')).onClick(() => void this.applyAll()))
			.addButton((b) => b.setButtonText(tr('sync-skip-all')).onClick(() => this.close()));
	}

	private renderPullSection(contentEl: HTMLElement): void {
		contentEl.createEl('h4', { text: tr('sync-apply-selected'), cls: 'babylon-sync-section-title' });
		const listEl = contentEl.createDiv({ cls: 'babylon-sync-list' });

		for (const nc of this.pulls) {
			const noteEl = this.noteGroup(listEl, nc.sourceId, nc.title, nc.changes.length);
			for (const ch of nc.changes) {
				this.renderPullRow(noteEl.fields, nc.sourceId, ch, noteEl.toggle);
			}
			this.wireToggle(noteEl, nc.changes.map((ch) => this.selectedPull.has(this.key(nc.sourceId, ch))), (on) => {
				for (const ch of nc.changes) {
					const k = this.key(nc.sourceId, ch);
					if (on) this.selectedPull.add(k);
					else this.selectedPull.delete(k);
				}
			});
		}
	}

	private renderPushSection(contentEl: HTMLElement): void {
		contentEl.createEl('h4', { text: tr('sync-push-apply'), cls: 'babylon-sync-section-title' });
		const listEl = contentEl.createDiv({ cls: 'babylon-sync-list' });

		for (const nc of this.pushes) {
			const noteEl = this.noteGroup(listEl, nc.sourceId, nc.title, nc.changes.length);
			for (const ch of nc.changes) {
				const row = noteEl.fields.createDiv({ cls: 'babylon-sync-field-row' });
				const cb = row.createEl('input', { attr: { type: 'checkbox' } });
				cb.checked = this.selectedPush.has(this.key(nc.sourceId, ch));
				cb.addEventListener('change', () => {
					const k = this.key(nc.sourceId, ch);
					if (cb.checked) this.selectedPush.add(k);
					else this.selectedPush.delete(k);
				});
				const label = row.createSpan({ cls: 'babylon-sync-field-label' });
				label.appendText(`${ch.propertyName}: ${ch.localValue ?? '-'} `);
				setIcon(label, 'arrow-right');
				label.appendText(` ${ch.remoteValue ?? '-'}`);
			}
			this.wireToggle(noteEl, nc.changes.map((ch) => this.selectedPush.has(this.key(nc.sourceId, ch))), (on) => {
				for (const ch of nc.changes) {
					const k = this.key(nc.sourceId, ch);
					if (on) this.selectedPush.add(k);
					else this.selectedPush.delete(k);
				}
			});
		}
	}

	private renderConflictSection(contentEl: HTMLElement): void {
		contentEl.createEl('h4', { text: tr('sync-conflict-title'), cls: 'babylon-sync-section-title' });
		contentEl.createEl('p', { text: tr('sync-conflict-desc'), cls: 'babylon-sync-conflict-desc' });
		const listEl = contentEl.createDiv({ cls: 'babylon-sync-list' });

		for (const nc of this.conflicts) {
			const noteEl = this.noteGroup(listEl, nc.sourceId, nc.title, nc.changes.length);
			for (const ch of nc.changes) {
				const row = noteEl.fields.createDiv({ cls: 'babylon-sync-field-row babylon-sync-conflict-row' });
				const label = row.createSpan({ cls: 'babylon-sync-field-label' });
				label.appendText(`${ch.propertyName}: ${ch.localValue ?? '-'} / ${ch.remoteValue ?? '-'}`);
				const select = row.createEl('select', { cls: 'babylon-sync-conflict-select' });
				const localOpt = select.createEl('option', { value: 'local', text: tr('sync-conflict-local') });
				select.createEl('option', { value: 'remote', text: tr('sync-conflict-remote') });
				select.value = this.conflictChoice.get(this.key(nc.sourceId, ch)) ?? 'local';
				localOpt.selected = select.value === 'local';
				select.addEventListener('change', () => {
					this.conflictChoice.set(this.key(nc.sourceId, ch), select.value as ConflictSide);
				});
			}
			noteEl.fields.removeClass('is-hidden');
			this.wireToggle(noteEl, nc.changes.map(() => true), () => undefined);
		}
	}

	// build a collapsible note group; returns its field container and toggle
	private noteGroup(
		listEl: HTMLElement,
		sourceId: string,
		title: string,
		count: number,
	): { fields: HTMLElement; toggle: HTMLInputElement } {
		const noteEl = listEl.createDiv({ cls: 'babylon-sync-note' });
		const headerEl = noteEl.createDiv({ cls: 'babylon-sync-note-header' });

		const toggle = headerEl.createEl('input', { attr: { type: 'checkbox' } });

		const fields = noteEl.createDiv({ cls: 'babylon-sync-fields' });
		const isExpanded = this.expanded.has(sourceId);
		fields.toggleClass('is-hidden', !isExpanded);

		const openBtn = headerEl.createEl('button', {
			cls: 'babylon-sync-note-toggle',
			attr: { type: 'button', 'aria-expanded': String(isExpanded) },
		});
		const arrowSpan = openBtn.createSpan({ cls: 'babylon-sync-arrow' });
		setIcon(arrowSpan, isExpanded ? 'chevron-down' : 'chevron-right');
		openBtn.createSpan({
			text: `${title} (${tr('sync-note-changes', { count })})`,
			cls: 'babylon-sync-note-title',
		});
		openBtn.addEventListener('click', () => {
			const open = !this.expanded.has(sourceId);
			if (open) this.expanded.add(sourceId);
			else this.expanded.delete(sourceId);
			fields.toggleClass('is-hidden', !open);
			setIcon(arrowSpan, open ? 'chevron-down' : 'chevron-right');
			openBtn.setAttribute('aria-expanded', String(open));
		});

		return { fields, toggle };
	}

	private wireToggle(
		noteEl: { fields: HTMLElement; toggle: HTMLInputElement },
		selected: boolean[],
		onChange: (on: boolean) => void,
	): void {
		const all = selected.length > 0 && selected.every(Boolean);
		const some = selected.some(Boolean);
		noteEl.toggle.checked = all;
		noteEl.toggle.indeterminate = some && !all;
		noteEl.toggle.addEventListener('change', () => {
			onChange(noteEl.toggle.checked);
			noteEl.toggle.indeterminate = false;
			noteEl.fields
				.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
				.forEach((cb) => {
					cb.checked = noteEl.toggle.checked;
				});
		});
	}

	private renderPullRow(
		container: HTMLElement,
		sourceId: string,
		change: SyncFieldChange,
		noteToggle: HTMLInputElement,
	): void {
		const k = this.key(sourceId, change);
		const row = container.createDiv({ cls: 'babylon-sync-field-row' });
		const cb = row.createEl('input', { attr: { type: 'checkbox' } });
		cb.checked = this.selectedPull.has(k);
		cb.addEventListener('change', () => {
			if (cb.checked) this.selectedPull.add(k);
			else this.selectedPull.delete(k);
		});

		const label = row.createSpan({ cls: 'babylon-sync-field-label' });
		label.appendText(`${change.propertyName}: ${change.localValue ?? '-'} `);
		setIcon(label, 'arrow-right');
		label.appendText(` ${change.remoteValue ?? '-'}`);

		const ignoreBtn = row.createEl('button', {
			cls: 'babylon-sync-ignore-btn',
			attr: { type: 'button' },
		});
		setIcon(ignoreBtn, 'eye-off');
		ignoreBtn.addEventListener('click', () => {
			void this.ignoreStore.addIgnoredField(sourceId, change.fieldKey).then(() => {
				this.selectedPull.delete(k);
				row.remove();
				new Notice(tr('sync-field-ignored', { field: change.fieldKey }));
			});
		});
		void noteToggle;
	}

	private collectPulls(): NoteSyncChange[] {
		const out: NoteSyncChange[] = [];
		for (const nc of this.pulls) {
			const changes = nc.changes.filter((ch) => this.selectedPull.has(this.key(nc.sourceId, ch)));
			if (changes.length > 0) out.push({ ...nc, changes });
		}
		// conflicts resolved to "take AniList" become pulls
		for (const nc of this.conflicts) {
			const changes = nc.changes.filter(
				(ch) => this.conflictChoice.get(this.key(nc.sourceId, ch)) === 'remote',
			);
			if (changes.length > 0) out.push({ ...nc, changes });
		}
		return out;
	}

	private collectPushes(): NotePushChange[] {
		const out: NotePushChange[] = [];
		for (const nc of this.pushes) {
			const changes = nc.changes.filter((ch) => this.selectedPush.has(this.key(nc.sourceId, ch)));
			if (changes.length > 0) out.push({ ...nc, changes });
		}
		// conflicts resolved to "keep note" become pushes
		for (const nc of this.conflicts) {
			const changes = nc.changes.filter(
				(ch) => this.conflictChoice.get(this.key(nc.sourceId, ch)) === 'local',
			);
			if (changes.length > 0) out.push({ ...nc, changes });
		}
		return out;
	}

	private async applySelected(): Promise<void> {
		await this.apply(this.collectPulls(), this.collectPushes());
	}

	private async applyAll(): Promise<void> {
		for (const nc of this.pulls) {
			for (const ch of nc.changes) this.selectedPull.add(this.key(nc.sourceId, ch));
		}
		for (const nc of this.pushes) {
			for (const ch of nc.changes) this.selectedPush.add(this.key(nc.sourceId, ch));
		}
		await this.apply(this.collectPulls(), this.collectPushes());
	}

	private async apply(pulls: NoteSyncChange[], pushes: NotePushChange[]): Promise<void> {
		if (pulls.length === 0 && pushes.length === 0) return;
		if (pulls.length > 0) await this.engine.applyChanges(pulls);
		if (pushes.length > 0) await this.engine.applyPushes(pushes);
		this.close();
	}
}
