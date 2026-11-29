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
	type FieldFormat,
	type MediaPreset,
} from '../presets';
import { readFrontmatter, applySurgicalFrontmatterUpdates } from '../utils/frontmatter';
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
		const targets = preset ? this.toTargets(preset) : [];
		if (targets.length === 0) {
			new Notice(tr('sync-nothing'));
			return result;
		}

		const mediaSettings = this.plugin.settings.media[mediaType];
		const folder = mediaSettings?.folder || `Content/${mediaType.charAt(0).toUpperCase() + mediaType.slice(1)}`;
		const notes = this.scanFolder(folder);

		for (const [sourceId, file] of notes) {
			const remote = remoteData.get(sourceId);
			if (!remote) continue;

			const fm = readFrontmatter(this.app, file);
			const ignoredFields = this.ignoreStore.getIgnoredFields(sourceId);
			const base = await this.store.getBase(mediaType, sourceId);

			const pulls: SyncFieldChange[] = [];
			const pushes: SyncFieldChange[] = [];
			const conflicts: SyncFieldChange[] = [];
			const agreedBase: RemoteEntryValues = {};

			for (const target of targets) {
				if (ignoredFields.includes(target.apiKey)) continue;

				const localRaw = resolveFrontmatterValue(fm, target.property, target.apiKey);
				const remoteRaw = remote[target.apiKey] ?? null;

				const formatted = this.formatter.apply(remoteRaw, target.format);
				const localVal = coerceValue(localRaw, target.type);
				const remoteVal = coerceValue(formatted, target.type);
				const baseRaw = base[target.apiKey];
				const baseVal = baseRaw === undefined ? undefined : coerceValue(baseRaw, target.type);

				const decision = mergeField(baseVal, localVal, remoteVal, target.type);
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
				result.pushes.push({ mediaType, sourceId, title, filePath: file.path, changes: pushes });
			}
			if (conflicts.length > 0) {
				result.conflicts.push({ mediaType, sourceId, title, filePath: file.path, changes: conflicts });
			}
			if (Object.keys(agreedBase).length > 0) {
				await this.store.updateBase(mediaType, sourceId, agreedBase);
			}
		}

		return result;
	}

	private toTargets(preset: MediaPreset): SyncTarget[] {
		return preset.fields
			.filter((f) => f.sync)
			.map((f) => ({
				apiKey: remoteKeyFor(f.apiKey),
				property: f.property,
				type: f.type,
				format: f.format,
			}));
	}

	// write pulled values into the notes and remember the new merge base
	async applyChanges(changes: NoteSyncChange[]): Promise<void> {
		for (const noteChange of changes) {
			const file = this.app.vault.getAbstractFileByPath(noteChange.filePath);
			if (!file || !(file instanceof TFile)) continue;

			const fm = readFrontmatter(this.app, file);
			const updates: Record<string, string | number | boolean | null> = {};
			const baseUpdate: RemoteEntryValues = {};

			for (const change of noteChange.changes) {
				updates[change.propertyName] = change.remoteValue;
				baseUpdate[change.fieldKey] = change.remoteValue;
				if (change.propertyName !== change.fieldKey && fm[change.fieldKey] !== undefined) {
					updates[change.fieldKey] = null;
				}
			}

			updates['lastSyncAt'] = new Date().toISOString();
			await applySurgicalFrontmatterUpdates(this.app, file, updates);
			await this.store.updateBase(noteChange.mediaType, noteChange.sourceId, baseUpdate);
		}
	}

	// enqueue the selected writes and try to flush them immediately
	async applyPushes(pushes: NotePushChange[]): Promise<void> {
		for (const note of pushes) {
			const preset = await this.loadActivePreset(note.mediaType);
			const values = this.valuesForPush(preset, note);
			if (Object.keys(values).length === 0) continue;
			await this.store.enqueue(note.mediaType, note.sourceId, values);
		}
		await this.flushQueue();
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
		if (Object.keys(values).length === 0) return;
		await this.store.enqueue(mediaType, sourceId, values);
		await this.flushQueue(mediaType);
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
			if (!WRITABLE_KEYS.has(remoteKey) && !remoteKey.startsWith('advancedScores.')) continue;
			const field = preset.fields.find(
				(f) => remoteKeyFor(f.apiKey) === remoteKey || f.property === change.propertyName,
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
