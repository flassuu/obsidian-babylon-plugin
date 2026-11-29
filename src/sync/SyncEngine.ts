import { App, Notice, TFile } from 'obsidian';
import type { MediaType, RemoteDataMap, RemoteEntryValues } from '../types';
import { tr } from '../i18n';
import type { SyncFieldChange, NoteSyncChange, NotePushChange, SyncResult } from './types';
import { NoteIgnoreStore } from './NoteIgnoreStore';
import { SyncStore, makeSyncStatePath } from './SyncStore';
import { coerceValue, valuesEqual, mergeField } from './merge';
import {
	loadPresets,
	resolveActivePreset,
	makePresetPath,
	PresetFormatter,
	remoteKeyFor,
	isAdvancedScoresObject,
	isAdvancedScoreKey,
	advancedScoreProperty,
	advancedScorePropertyPrefix,
	type FieldFormat,
	type MediaPreset,
	type PresetField,
} from '../presets';
import { readFrontmatter, readFrontmatterFromFile, applySurgicalFrontmatterUpdates } from '../utils/frontmatter';
import { getFieldByKey } from '../fields/FieldRegistry';
import {
	mergeNotesBlock,
	mergeCustomField,
	splitNotesBlock,
	type CustomFieldMap,
} from './notesBridge';
import { migrateAdvancedScoreProperties } from './advancedScores';
import type BabylonPlugin from '../main';

const SOURCE_ID_RE = / - (\d+)\.md$/;

// fields the two-way engine is allowed to write back to a provider
const WRITABLE_KEYS = new Set([
	'progress',
	'score',
	'myStatus',
	'repeat',
	'notes',
	'progressVolumes',
	'startedAt',
	'completedAt',
]);

// filename fallback for notes created before sourceId was written to frontmatter
export function extractSourceId(filename: string): string | null {
	const m = filename.match(SOURCE_ID_RE);
	return m?.[1] ?? null;
}

// frontmatter is the source of truth; the filename pattern is only a fallback
export function resolveSourceId(app: App, file: TFile): string | null {
	const raw = readFrontmatter(app, file)['sourceId'];
	if (typeof raw === 'string' || typeof raw === 'number') {
		const id = String(raw).trim();
		if (id !== '') return id;
	}
	return extractSourceId(file.name);
}

export { readFrontmatter } from '../utils/frontmatter';
export type { RemoteEntryValues, RemoteDataMap } from '../types';

interface SyncTarget {
	apiKey: string;
	property: string;
	type: string;
	format?: FieldFormat;
	// a user-created field with no provider API counterpart; synced through the
	// notes bridge instead of a mutation argument
	custom?: boolean;
}

export class SyncEngine {
	private app: App;
	private plugin: BabylonPlugin;
	private ignoreStore: NoteIgnoreStore;
	private formatter = new PresetFormatter();
	private store: SyncStore;

	constructor(plugin: BabylonPlugin) {
		this.app = plugin.app;
		this.plugin = plugin;
		this.ignoreStore = new NoteIgnoreStore(plugin);
		this.store = new SyncStore(this.app, makeSyncStatePath(plugin.settings.templateFolder));
	}

	// compare every note with the provider and classify each field as a pull,
	// a push or a conflict.
	async syncAll(mediaType: MediaType, remoteData: RemoteDataMap): Promise<SyncResult> {
		const result: SyncResult = { mediaType, changes: [], pushes: [], conflicts: [] };

		const preset = await this.loadActivePreset(mediaType);
		if (!preset) {
			new Notice(tr('sync-nothing'));
			return result;
		}
		const provider = this.providerForType(mediaType);
		const notesBridge = provider?.listSync?.notesFields === true;
		const customTargets = notesBridge ? this.toCustomTargets(mediaType, preset) : [];
		if (customTargets.length > 0) this.explainCustomFieldsOnce();
		const targets = this.toTargets(mediaType, preset);
		if (targets.length === 0 && customTargets.length === 0) {
			new Notice(tr('sync-nothing'));
			return result;
		}

		const mediaSettings = this.plugin.settings.media[mediaType];
		const folder = mediaSettings?.folder || `Content/${mediaType.charAt(0).toUpperCase() + mediaType.slice(1)}`;
		const notes = this.scanFolder(folder);

		for (const [sourceId, file] of notes) {
			const remote = remoteData.get(sourceId);
			if (!remote) continue;

			// notes written before the flat-key change carry a nested map that
			// Obsidian cannot display; rewrite it once per sync
			await migrateAdvancedScoreProperties(this.app, file, preset, this.formatter);

			const fm = await readFrontmatterFromFile(this.app, file);
			const ignoredFields = this.ignoreStore.getIgnoredFields(sourceId);
			const base = await this.store.getBase(mediaType, sourceId);

			// separate the managed custom-field block from the user's notes text
			let remoteNotesText = '';
			let remoteCustom: CustomFieldMap = {};
			if (notesBridge) {
				const rawNotes = remote['notes'];
				const split = splitNotesBlock(typeof rawNotes === 'string' ? rawNotes : '');
				remoteNotesText = split.text;
				remoteCustom = split.fields;
				remote['notes'] = split.text ? split.text : null;
			}

			const noteTargets = this.expandAdvancedScores(targets, preset, remote).concat(customTargets);

			const pulls: SyncFieldChange[] = [];
			const pushes: SyncFieldChange[] = [];
			const conflicts: SyncFieldChange[] = [];
			const agreedBase: RemoteEntryValues = {};

			for (const target of noteTargets) {
				if (ignoredFields.includes(target.apiKey)) continue;

				const localRaw = resolveFrontmatterValue(
					fm,
					target.property,
					target.custom ? target.property : target.apiKey,
				);
				const remoteRaw = target.custom ? (remoteCustom[target.property] ?? null) : (remote[target.apiKey] ?? null);

				const formatted = target.custom ? remoteRaw : this.formatter.apply(remoteRaw, target.format);
				const localVal = coerceValue(localRaw, target.type);
				const remoteVal = coerceValue(formatted, target.type);
				const baseRaw = base[target.apiKey];
				const baseVal = baseRaw === undefined ? undefined : coerceValue(baseRaw, target.type);

				const decision = target.custom
					? mergeCustomField(baseVal, localVal, remoteVal, target.type)
					: mergeField(baseVal, localVal, remoteVal, target.type);
				const change: SyncFieldChange = {
					fieldKey: target.apiKey,
					propertyName: target.property,
					localValue: localVal,
					remoteValue: remoteVal,
				};

				switch (decision) {
					case 'pull':
						pulls.push(change);
						break;
					case 'push':
						pushes.push(change);
						break;
					case 'conflict':
						conflicts.push(change);
						break;
					case 'equal':
						agreedBase[target.apiKey] = remoteVal;
						break;
				}
			}

			const title = (fm['title'] as string) ?? file.basename;
			if (pulls.length > 0) {
				result.changes.push({ mediaType, sourceId, title, filePath: file.path, changes: pulls });
			}
			if (pushes.length > 0) {
				result.pushes.push({
					mediaType,
					sourceId,
					title,
					filePath: file.path,
					changes: pushes,
					...(notesBridge ? { customFields: remoteCustom, notesText: remoteNotesText } : {}),
				});
			}
			if (conflicts.length > 0) {
				result.conflicts.push({
					mediaType,
					sourceId,
					title,
					filePath: file.path,
					changes: conflicts,
					...(notesBridge ? { customFields: remoteCustom, notesText: remoteNotesText } : {}),
				});
			}
			if (Object.keys(agreedBase).length > 0) {
				await this.store.updateBase(mediaType, sourceId, agreedBase);
			}
		}

		return result;
	}

	// one-time explanation the first time a custom field is about to sync
	private explainCustomFieldsOnce(): void {
		if (this.plugin.settings.customFieldsNoticeShown) return;
		this.plugin.settings.customFieldsNoticeShown = true;
		void this.plugin.saveSettings();
		new Notice(tr('notice-custom-fields-sync'), 15000);
	}

	// Obsidian properties only support scalars and lists, so legacy advanced
	// maps are migrated to flat `aS_<sub>` keys before comparing (see
	// sync/advancedScores.ts).
	private toTargets(mediaType: MediaType, preset: MediaPreset): SyncTarget[] {
		return preset.fields
			.filter((f) => f.sync && !this.isCustomField(mediaType, f))
			.map((f) => ({
				apiKey: remoteKeyFor(f.apiKey),
				property: f.property,
				type: f.type,
				format: f.format,
			}));
	}

	// a custom field has no FieldDefinition for this media type, so the provider
	// API knows nothing about it; it travels inside the notes bridge instead
	private isCustomField(mediaType: MediaType, field: PresetField): boolean {
		if (!field.sync) return false;
		if (field.apiKey === 'sourceId' || field.apiKey === 'provider') return false;
		if (isAdvancedScoreKey(field.apiKey) || isAdvancedScoresObject(field.apiKey)) return false;
		if (field.type === 'array' || field.type === 'object') return false;
		return !getFieldByKey(mediaType, field.apiKey);
	}

	private toCustomTargets(mediaType: MediaType, preset: MediaPreset): SyncTarget[] {
		return preset.fields
			.filter((f) => this.isCustomField(mediaType, f))
			.map((f) => ({
				apiKey: `custom:${f.property}`,
				property: f.property,
				type: f.type,
				custom: true,
			}));
	}

	// the aggregate advancedScores field syncs per sub-score: expand it into one
	// target per remote key, reading the local value from the flat frontmatter
	// key written at note creation (advancedScores_story).
	private expandAdvancedScores(
		targets: SyncTarget[],
		preset: MediaPreset,
		remote: RemoteEntryValues,
	): SyncTarget[] {
		const hasAggregate = preset.fields.some((f) => f.sync && isAdvancedScoresObject(f.apiKey));
		if (!hasAggregate) return targets;

		const aggregate = preset.fields.find((f) => f.sync && isAdvancedScoresObject(f.apiKey));
		if (!aggregate) return targets;

		const expanded: SyncTarget[] = targets.filter((t) => t.apiKey !== 'advancedScores');
		const present = new Set(expanded.map((t) => t.apiKey));
		for (const remoteKey of Object.keys(remote)) {
			if (!remoteKey.startsWith('advancedScores.')) continue;
			if (present.has(remoteKey)) continue;
			if (remote[remoteKey] === null || remote[remoteKey] === undefined) continue;
			expanded.push({
				apiKey: remoteKey,
				property: advancedScoreProperty(aggregate.property, remoteKey.slice('advancedScores.'.length)),
				type: 'number',
				format: aggregate.format,
			});
		}
		return expanded;
	}

	// write pulled values into the notes and remember the new merge base
	async applyChanges(changes: NoteSyncChange[]): Promise<void> {
		for (const noteChange of changes) {
			const file = this.app.vault.getAbstractFileByPath(noteChange.filePath);
			if (!file || !(file instanceof TFile)) continue;

			const fm = readFrontmatter(this.app, file);
			const updates: Record<string, string | number | boolean | null> = {};
			const baseUpdate: RemoteEntryValues = {};
			const remove: string[] = [];

			for (const change of noteChange.changes) {
				updates[change.propertyName] = change.remoteValue;
				baseUpdate[change.fieldKey] = change.remoteValue;
				if (change.propertyName !== change.fieldKey && fm[change.fieldKey] !== undefined) {
					remove.push(change.fieldKey);
				}
			}

			updates['lastSyncAt'] = new Date().toISOString();
			await applySurgicalFrontmatterUpdates(this.app, file, updates, { remove });
			await this.store.updateBase(noteChange.mediaType, noteChange.sourceId, baseUpdate);
		}
	}

	// enqueue the selected writes and try to flush them immediately
	async applyPushes(pushes: NotePushChange[]): Promise<void> {
		for (const note of pushes) {
			const preset = await this.loadActivePreset(note.mediaType);
			const values = this.valuesForPush(preset, note);
			this.mergeCustomFieldsIntoValues(preset, note, values);
			if (Object.keys(values).length === 0) continue;
			await this.store.enqueue(note.mediaType, note.sourceId, values);
		}
		await this.flushQueue();
	}

	// custom fields travel inside the notes block: rebuild the map from the
	// remote snapshot, apply the pushed values, then write the merged notes
	private mergeCustomFieldsIntoValues(
		preset: MediaPreset | null,
		note: NotePushChange,
		values: RemoteEntryValues,
	): void {
		const customChanges = note.changes.filter((ch) => ch.fieldKey.startsWith('custom:'));
		const notesChange = note.changes.find((ch) => ch.fieldKey === 'notes');
		// only rewrite the notes when we actually touch the block or its text
		if (customChanges.length === 0 && !notesChange) return;
		const hasContext = note.customFields !== undefined || note.notesText !== undefined;
		if (!hasContext && customChanges.length === 0) return;

		const map: CustomFieldMap = { ...(note.customFields ?? {}) };
		for (const change of customChanges) {
			const field = preset?.fields.find((f) => f.property === change.propertyName);
			map[change.propertyName] = field?.type === 'boolean'
				? change.localValue === 'true'
				: change.localValue;
		}

		let text = note.notesText ?? '';
		if (notesChange) text = String(notesChange.localValue ?? '');

		values['notes'] = mergeNotesBlock(text, map);
		for (const [key, value] of Object.entries(map)) {
			if (value === null || value === undefined) continue;
			// keep the merge base in step with what the block now holds
			values[`custom:${key}`] = typeof value === 'boolean' ? (value ? 'true' : 'false') : value;
		}
	}

	// push arbitrary frontmatter values for one note (used by the form editor)
	async pushValues(
		mediaType: MediaType,
		sourceId: string,
		updates: Record<string, string | number | boolean | null>,
	): Promise<void> {
		const preset = await this.loadActivePreset(mediaType);
		if (!preset) return;
		const values: RemoteEntryValues = {};
		for (const field of preset.fields) {
			if (!field.sync) continue;
			const remoteKey = remoteKeyFor(field.apiKey);
			if (!WRITABLE_KEYS.has(remoteKey) && !remoteKey.startsWith('advancedScores.')) continue;
			if (!(field.property in updates)) continue;
			const raw = updates[field.property];
			if (raw === null || raw === undefined || raw === '') continue;
			const inverted = this.formatter.invert(raw, field.format);
			if (inverted === null || typeof inverted === 'boolean') continue;
			values[remoteKey] = inverted;
		}

		await this.pushCustomFieldsFromForm(mediaType, sourceId, preset, updates, values);
		this.collectAdvancedScoreUpdates(preset, updates, values);

		if (Object.keys(values).length === 0) return;
		await this.store.enqueue(mediaType, sourceId, values);
		await this.flushQueue(mediaType);
	}

	// the form edits each custom score as its own aS_<sub> property, so map those
	// back to the canonical advancedScores.<sub> payload keys
	private collectAdvancedScoreUpdates(
		preset: MediaPreset,
		updates: Record<string, string | number | boolean | null>,
		values: RemoteEntryValues,
	): void {
		for (const field of preset.fields) {
			if (!isAdvancedScoresObject(field.apiKey)) continue;
			const prefix = advancedScorePropertyPrefix(field.property);
			for (const [property, raw] of Object.entries(updates)) {
				if (!property.startsWith(prefix)) continue;
				const sub = property.slice(prefix.length);
				const inverted = this.formatter.invert(raw, field.format);
				const num = Number(inverted);
				if (inverted === null || Number.isNaN(num)) continue;
				values[`advancedScores.${sub}`] = num;
			}
		}
	}

	// the form editor has no remote snapshot, so fetch the entry notes once and
	// merge the edited custom fields into the existing block
	private async pushCustomFieldsFromForm(
		mediaType: MediaType,
		sourceId: string,
		preset: MediaPreset,
		updates: Record<string, string | number | boolean | null>,
		values: RemoteEntryValues,
	): Promise<void> {
		const provider = this.providerForType(mediaType);
		const adapter = provider?.listSync;
		if (!adapter?.notesFields) return;

		const customFields = preset.fields.filter(
			(f) => this.isCustomField(mediaType, f) && f.property in updates,
		);
		const notesEdited = typeof updates['notes'] === 'string';
		if (customFields.length === 0 && !notesEdited) return;

		let notesText = '';
		const map: CustomFieldMap = {};
		try {
			const remote = await adapter.fetchSingle(this.app, this.plugin.settings, sourceId);
			const rawNotes = remote.get(sourceId)?.['notes'];
			const split = splitNotesBlock(typeof rawNotes === 'string' ? rawNotes : '');
			notesText = split.text;
			Object.assign(map, split.fields);
		} catch (err) {
			// without the current notes we cannot merge safely; skip the custom
			// push rather than risk dropping the user's text on AniList
			console.warn('Babylon: could not read AniList notes for custom fields', err);
			return;
		}

		for (const field of customFields) {
			const raw = updates[field.property];
			if (raw === undefined) continue;
			map[field.property] = field.type === 'boolean' ? raw === true || raw === 'true' : raw;
		}
		if (typeof updates['notes'] === 'string') notesText = updates['notes'];
		values['notes'] = mergeNotesBlock(notesText, map);
		for (const [key, value] of Object.entries(map)) {
			if (value === null || value === undefined) continue;
			values[`custom:${key}`] = typeof value === 'boolean' ? (value ? 'true' : 'false') : value;
		}
	}

	// run pending writes for a media type (or everything)
	async flushQueue(mediaType?: MediaType): Promise<number> {
		const pending = await this.store.listQueue(mediaType);
		if (pending.length === 0) return 0;
		let written = 0;

		for (const entry of pending) {
			const provider = this.providerForType(entry.mediaType);
			const write = provider?.listWrite;
			if (!write || !write.isConfigured(this.plugin.settings)) continue;
			try {
				await write.saveEntry(this.app, this.plugin.settings, entry.sourceId, entry.values);
				// base lives in the note's (formatted) value space, so record what
				// the note currently holds rather than the raw provider payload
				await this.updateBaseFromNote(entry.mediaType, entry.sourceId, Object.keys(entry.values));
				await this.store.remove(entry.mediaType, entry.sourceId);
				written += 1;
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err);
				await this.store.markFailed(entry.mediaType, entry.sourceId, message);
				console.error('Babylon: write-back failed', entry.sourceId, err);
			}
		}
		return written;
	}

	// after a successful push, record the note's local values as the merge base
	private async updateBaseFromNote(
		mediaType: MediaType,
		sourceId: string,
		remoteKeys: string[],
	): Promise<void> {
		const preset = await this.loadActivePreset(mediaType);
		if (!preset) return;
		const mediaSettings = this.plugin.settings.media[mediaType];
		const folder = mediaSettings?.folder || `Content/${mediaType.charAt(0).toUpperCase() + mediaType.slice(1)}`;
		const file = this.scanFolder(folder).get(sourceId);
		if (!file) return;

		const fm = readFrontmatter(this.app, file);
		const base: RemoteEntryValues = {};
		for (const field of preset.fields) {
			if (this.isCustomField(mediaType, field)) {
				const key = `custom:${field.property}`;
				if (!remoteKeys.includes(key)) continue;
				const local = resolveFrontmatterValue(fm, field.property, field.property);
				const value = coerceValue(local, field.type);
				if (value !== null) base[key] = value;
				continue;
			}
			if (isAdvancedScoresObject(field.apiKey)) {
				for (const remoteKey of remoteKeys) {
					if (!remoteKey.startsWith('advancedScores.')) continue;
					const sub = remoteKey.slice('advancedScores.'.length);
					const local = fm[advancedScoreProperty(field.property, sub)];
					const value = coerceValue(local, 'number');
					if (value !== null) base[remoteKey] = value;
				}
				continue;
			}
			const key = remoteKeyFor(field.apiKey);
			if (!remoteKeys.includes(key)) continue;
			const local = resolveFrontmatterValue(fm, field.property, field.apiKey);
			const value = coerceValue(local, field.type);
			if (value !== null) base[key] = value;
		}
		if (Object.keys(base).length > 0) {
			await this.store.updateBase(mediaType, sourceId, base);
		}
	}

	async pendingCount(mediaType?: MediaType): Promise<number> {
		return this.store.pendingCount(mediaType);
	}

	private valuesForPush(preset: MediaPreset | null, note: NotePushChange): RemoteEntryValues {
		const values: RemoteEntryValues = {};
		if (!preset) return values;
		for (const change of note.changes) {
			const remoteKey = change.fieldKey;
			if (remoteKey.startsWith('custom:')) {
				// stored in the notes block, not in the mutation payload
				if (change.localValue !== null) values[remoteKey] = change.localValue;
				continue;
			}
			if (!WRITABLE_KEYS.has(remoteKey) && !remoteKey.startsWith('advancedScores.')) continue;
			const field = preset.fields.find(
				(f) => remoteKeyFor(f.apiKey) === remoteKey
					|| f.property === change.propertyName
					|| (remoteKey.startsWith('advancedScores.') && isAdvancedScoresObject(f.apiKey)),
			);
			const inverted = this.formatter.invert(change.localValue, field?.format);
			if (inverted === null || typeof inverted === 'boolean') continue;
			values[remoteKey] = inverted;
		}
		return values;
	}

	private providerForType(mediaType: MediaType) {
		const id = this.plugin.settings.media[mediaType]?.provider;
		if (!id) return null;
		const registry = this.plugin.registry;
		return registry ? registry.get(id) : null;
	}

	private async loadActivePreset(mediaType: MediaType): Promise<MediaPreset | null> {
		const path = `${this.plugin.settings.templateFolder}/${makePresetPath(mediaType)}`;
		const collection = await loadPresets(this.app, path);
		return resolveActivePreset(collection);
	}

	private scanFolder(folder: string): Map<string, TFile> {
		const files = this.app.vault.getFiles();
		const result = new Map<string, TFile>();
		for (const file of files) {
			if (!file.path.startsWith(folder)) continue;
			const sourceId = resolveSourceId(this.app, file);
			if (sourceId) result.set(sourceId, file);
		}
		return result;
	}
}

function resolveFrontmatterValue(
	fm: Record<string, unknown>,
	property: string,
	key: string,
): string | number | null {
	const val = getNestedValue(fm, property);
	if (val !== undefined) return val as string | number;

	if (key !== property) {
		const keyVal = getNestedValue(fm, key);
		if (keyVal !== undefined) return keyVal as string | number;
	}

	const lowerProperty = property.toLowerCase();
	const lowerKey = key.toLowerCase();
	for (const [k, v] of Object.entries(fm)) {
		const lower = k.toLowerCase();
		if (lower === lowerProperty || lower === lowerKey) {
			return v as string | number;
		}
	}

	return null;
}

// legacy advancedScores values are handled by sync/advancedScores.ts

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
	if (!path.includes('.')) return obj[path];
	const parts = path.split('.');
	let current: unknown = obj;
	for (const part of parts) {
		if (current === null || current === undefined || typeof current !== 'object') return undefined;
		current = (current as Record<string, unknown>)[part];
	}
	return current;
}

export { valuesEqual };
