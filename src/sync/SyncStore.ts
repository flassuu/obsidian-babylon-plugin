// Persistent sync state: the last remote value per field (the merge base) and a
// queue of pending writes to the provider. Stored as a JSON sidecar next to the
// presets so it lives with the vault and survives restarts / offline periods.

import { App, TFile } from 'obsidian';
import type { MediaType, RemoteEntryValues } from '../types';

export interface PendingMutation {
	mediaType: MediaType;
	sourceId: string;
	values: RemoteEntryValues;
	updatedAt: string;
	attempts: number;
	lastError?: string;
}

export interface SyncState {
	version: 1;
	base: Partial<Record<MediaType, Record<string, RemoteEntryValues>>>;
	queue: PendingMutation[];
}

const EMPTY_STATE: SyncState = { version: 1, base: {}, queue: [] };

export function makeSyncStatePath(templateFolder: string): string {
	return `${templateFolder}/.babylon-sync.json`;
}

export class SyncStore {
	private app: App;
	private path: string;
	private state: SyncState | null = null;

	constructor(app: App, path: string) {
		this.app = app;
		this.path = path;
	}

	private async ensure(): Promise<SyncState> {
		if (this.state) return this.state;
		const file = this.app.vault.getAbstractFileByPath(this.path);
		if (!file || !(file instanceof TFile)) {
			this.state = { version: 1, base: {}, queue: [] };
			return this.state;
		}
		try {
			const raw = await this.app.vault.read(file);
			const parsed = JSON.parse(raw) as Partial<SyncState>;
			this.state = {
				version: 1,
				base: parsed.base ?? {},
				queue: Array.isArray(parsed.queue) ? parsed.queue : [],
			};
		} catch {
			this.state = { version: 1, base: {}, queue: [] };
		}
		return this.state;
	}

	private async persist(): Promise<void> {
		const state = await this.ensure();
		const content = JSON.stringify(state, null, 2);
		try {
			const file = this.app.vault.getAbstractFileByPath(this.path);
			if (file && file instanceof TFile) {
				await this.app.vault.modify(file, content);
				return;
			}
			const parent = this.path.split('/').slice(0, -1).join('/');
			if (parent) await this.ensureFolder(parent);
			if (typeof this.app.vault.create !== 'function') return;
			await this.app.vault.create(this.path, content);
		} catch (err) {
			// a read-only or stubbed vault must never break a sync pass; the
			// in-memory state is still correct for the current session
			console.warn('Babylon: could not persist sync state', err);
		}
	}

	private async ensureFolder(folder: string): Promise<void> {
		if (typeof this.app.vault.createFolder !== 'function') return;
		let current = '';
		for (const part of folder.split('/')) {
			current = current ? `${current}/${part}` : part;
			if (!current) continue;
			if (!this.app.vault.getAbstractFileByPath(current)) {
				await this.app.vault.createFolder(current).catch(() => undefined);
			}
		}
	}

	async getBase(mediaType: MediaType, sourceId: string): Promise<RemoteEntryValues> {
		const state = await this.ensure();
		return state.base[mediaType]?.[sourceId] ?? {};
	}

	// merge new base values into the stored record
	async updateBase(mediaType: MediaType, sourceId: string, values: RemoteEntryValues): Promise<void> {
		const state = await this.ensure();
		const byType = state.base[mediaType] ?? {};
		byType[sourceId] = { ...(byType[sourceId] ?? {}), ...values };
		state.base[mediaType] = byType;
		await this.persist();
	}

	async enqueue(mediaType: MediaType, sourceId: string, values: RemoteEntryValues): Promise<void> {
		const state = await this.ensure();
		if (Object.keys(values).length === 0) return;
		const existing = state.queue.find((m) => m.mediaType === mediaType && m.sourceId === sourceId);
		const now = new Date().toISOString();
		if (existing) {
			existing.values = { ...existing.values, ...values };
			existing.updatedAt = now;
			existing.attempts = 0;
			delete existing.lastError;
		} else {
			state.queue.push({ mediaType, sourceId, values, updatedAt: now, attempts: 0 });
		}
		await this.persist();
	}

	async listQueue(mediaType?: MediaType): Promise<PendingMutation[]> {
		const state = await this.ensure();
		return mediaType ? state.queue.filter((m) => m.mediaType === mediaType) : [...state.queue];
	}

	async remove(mediaType: MediaType, sourceId: string): Promise<void> {
		const state = await this.ensure();
		state.queue = state.queue.filter((m) => !(m.mediaType === mediaType && m.sourceId === sourceId));
		await this.persist();
	}

	async markFailed(mediaType: MediaType, sourceId: string, error: string): Promise<void> {
		const state = await this.ensure();
		const entry = state.queue.find((m) => m.mediaType === mediaType && m.sourceId === sourceId);
		if (entry) {
			entry.attempts += 1;
			entry.lastError = error;
		}
		await this.persist();
	}

	async pendingCount(mediaType?: MediaType): Promise<number> {
		const queue = await this.listQueue(mediaType);
		return queue.length;
	}
}

export { EMPTY_STATE };
