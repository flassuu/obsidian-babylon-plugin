import { describe, expect, it } from 'vitest';
import type { TFile } from 'obsidian';
import { makeTFile } from './helpers';
import { SyncStore } from '../src/sync/SyncStore';

interface FakeFile {
	file: TFile;
	content: string;
}

function makeVault() {
	const files = new Map<string, FakeFile>();
	const vault = {
		getAbstractFileByPath: (p: string) => files.get(p)?.file ?? null,
		getFiles: () => [...files.values()].map((e) => e.file),
		read: async (f: TFile) => files.get(f.path)!.content,
		modify: async (f: TFile, content: string) => {
			files.get(f.path)!.content = content;
		},
		create: async (p: string, content: string) => {
			const file = makeTFile(p);
			files.set(p, { file, content });
			return file;
		},
		createFolder: async () => undefined,
	};
	return { vault, files };
}

describe('SyncStore', () => {
	it('queues writes and merges them per note', async () => {
		const { vault } = makeVault();
		const store = new SyncStore({ vault } as never, 'Templates/.babylon-sync.json');

		await store.enqueue('anime', '21', { progress: 5 });
		await store.enqueue('anime', '21', { score: 8 });
		const queue = await store.listQueue();
		expect(queue).toHaveLength(1);
		expect(queue[0]!.values).toEqual({ progress: 5, score: 8 });
	});

	it('tracks base values and failures', async () => {
		const { vault } = makeVault();
		const store = new SyncStore({ vault } as never, 'Templates/.babylon-sync.json');

		await store.updateBase('anime', '21', { progress: 5 });
		await store.updateBase('anime', '21', { score: 8 });
		expect(await store.getBase('anime', '21')).toEqual({ progress: 5, score: 8 });

		await store.enqueue('anime', '21', { progress: 6 });
		await store.markFailed('anime', '21', 'boom');
		const queue = await store.listQueue();
		expect(queue[0]!.attempts).toBe(1);
		expect(queue[0]!.lastError).toBe('boom');

		await store.remove('anime', '21');
		expect(await store.listQueue()).toHaveLength(0);
	});

	it('persists state across instances', async () => {
		const { vault } = makeVault();
		const first = new SyncStore({ vault } as never, 'Templates/.babylon-sync.json');
		await first.updateBase('anime', '21', { progress: 5 });
		await first.enqueue('anime', '21', { score: 8 });

		const second = new SyncStore({ vault } as never, 'Templates/.babylon-sync.json');
		expect(await second.getBase('anime', '21')).toEqual({ progress: 5 });
		expect(await second.listQueue()).toHaveLength(1);
	});
});
