import { describe, expect, it } from 'vitest';
import type { TFile } from 'obsidian';
import { makeTFile } from './helpers';
import { initFields } from '../src/fields';
import { SyncEngine } from '../src/sync/SyncEngine';
import type { RemoteDataMap, RemoteEntryValues } from '../src/types';

initFields();

const preset = {
	version: 1,
	mediaType: 'anime',
	presets: [
		{
			name: 'Main',
			isDefault: true,
			fields: [
				{ id: 'f1', apiKey: 'title', property: 'title', type: 'string', order: 0, sync: false },
				{ id: 'f2', apiKey: 'progress', property: 'EpisodeWatched', type: 'number', order: 1, sync: true },
				{ id: 'f3', apiKey: 'score', property: 'rating', type: 'number', order: 2, sync: true, format: { number: { scaleFrom: 100, scaleTo: 10, round: 1 } } },
				{ id: 'f4', apiKey: 'myStatus', property: 'MediaStatus', type: 'string', order: 3, sync: true, format: { case: 'capitalize' } },
				{ id: 'f5', apiKey: 'startedAt', property: 'startedAt', type: 'date', order: 4, sync: true, format: { dateFormat: 'YYYY-MM-DD' } },
				{ id: 'f6', apiKey: 'sourceId', property: 'sourceId', type: 'number', order: 5, sync: false },
			],
		},
	],
};

const notePath = 'Content/Anime/One Piece - 21.md';

function noteText(progress: number): string {
	return [
		'---',
		'title: One Piece',
		`EpisodeWatched: ${progress}`,
		'rating: 8.0',
		'MediaStatus: Current',
		'startedAt: 2024-01-01',
		'sourceId: 21',
		'---',
		'# One Piece',
	].join('\n');
}

function frontmatterOf(text: string): Record<string, unknown> {
	const m = text.match(/^---\n([\s\S]*?)\n---/);
	const fm: Record<string, unknown> = {};
	if (!m) return fm;
	for (const line of m[1]!.split('\n')) {
		const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
		if (!kv) continue;
		let v = kv[2]!.trim();
		if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
		if (v === '') fm[kv[1]!] = null;
		else if (!isNaN(Number(v)) && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fm[kv[1]!] = Number(v);
		else fm[kv[1]!] = v;
	}
	return fm;
}

interface FakeFile {
	file: TFile;
	content: string;
}

function makeHarness(opts: {
	noteProgress: number;
	remote: RemoteEntryValues;
	base?: RemoteEntryValues;
}) {
	const files = new Map<string, FakeFile>();
	const presetFile = makeTFile('Templates/anime.preset.json');
	const noteFile = makeTFile(notePath);
	files.set(presetFile.path, { file: presetFile, content: JSON.stringify(preset) });
	files.set(noteFile.path, { file: noteFile, content: noteText(opts.noteProgress) });

	if (opts.base) {
		const baseFile = makeTFile('Templates/.babylon-sync.json');
		files.set(baseFile.path, {
			file: baseFile,
			content: JSON.stringify({ version: 1, base: { anime: { '21': opts.base } }, queue: [] }),
		});
	}

	const saved: RemoteEntryValues[] = [];
	const app = {
		vault: {
			getAbstractFileByPath: (p: string) => files.get(p)?.file ?? null,
			getFiles: () => [...files.values()].map((e) => e.file).filter((f) => f.path.endsWith('.md')),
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
		},
		metadataCache: {
			getFileCache: (f: TFile) => {
				const entry = files.get(f.path);
				if (!entry) return null;
				return { frontmatter: frontmatterOf(entry.content) };
			},
		},
	};

	const plugin = {
		app,
		settings: {
			templateFolder: 'Templates',
			noteIgnoreOverrides: {},
			media: { anime: { folder: 'Content/Anime', provider: 'anilist' } },
			anilistAuth: { accessToken: 'token' },
			sync: { enabled: true },
		},
		saveSettings: async () => {},
		registry: {
			get: () => ({
				listWrite: {
					isConfigured: () => true,
					saveEntry: async (_a: unknown, _s: unknown, _id: string, values: RemoteEntryValues) => {
						saved.push(values);
					},
				},
			}),
		},
	};

	const remote: RemoteDataMap = new Map([['21', opts.remote]]);
	const engine = new SyncEngine(plugin as never);
	return { engine, remote, files, saved, noteFile };
}

const base: RemoteEntryValues = {
	progress: 1000,
	score: 8.0,
	myStatus: 'Current',
	startedAt: '2024-01-01',
};

const remoteAt = (progress: number): RemoteEntryValues => ({
	progress,
	score: 80,
	myStatus: 'CURRENT',
	startedAt: '2024-01-01',
});

describe('two-way sync', () => {
	it('pushes a field changed only in the note', async () => {
		const { engine, remote } = makeHarness({ noteProgress: 1050, remote: remoteAt(1000), base });
		const result = await engine.syncAll('anime', remote);
		expect(result.changes).toHaveLength(0);
		expect(result.conflicts).toHaveLength(0);
		expect(result.pushes).toHaveLength(1);
		expect(result.pushes[0]!.changes.map((c) => c.fieldKey)).toEqual(['progress']);
	});

	it('pulls a field changed only on the provider', async () => {
		const { engine, remote } = makeHarness({ noteProgress: 1000, remote: remoteAt(1100), base });
		const result = await engine.syncAll('anime', remote);
		expect(result.pushes).toHaveLength(0);
		expect(result.conflicts).toHaveLength(0);
		expect(result.changes).toHaveLength(1);
		expect(result.changes[0]!.changes.find((c) => c.fieldKey === 'progress')?.remoteValue).toBe(1100);
	});

	it('flags a conflict when both sides changed', async () => {
		const { engine, remote } = makeHarness({ noteProgress: 1050, remote: remoteAt(1100), base });
		const result = await engine.syncAll('anime', remote);
		expect(result.changes).toHaveLength(0);
		expect(result.pushes).toHaveLength(0);
		expect(result.conflicts).toHaveLength(1);
	});

	it('pulls on the first sync when there is no base', async () => {
		const { engine, remote } = makeHarness({ noteProgress: 1050, remote: remoteAt(1000) });
		const result = await engine.syncAll('anime', remote);
		expect(result.changes).toHaveLength(1);
		expect(result.pushes).toHaveLength(0);
	});

	it('writes pushes to the provider and records the new base', async () => {
		const { engine, remote, saved, files } = makeHarness({
			noteProgress: 1050,
			remote: remoteAt(1000),
			base,
		});
		const result = await engine.syncAll('anime', remote);
		await engine.applyPushes(result.pushes);

		expect(saved).toHaveLength(1);
		expect(saved[0]!.progress).toBe(1050);

		const state = JSON.parse(files.get('Templates/.babylon-sync.json')!.content) as {
			base: { anime: Record<string, RemoteEntryValues> };
			queue: unknown[];
		};
		expect(state.base.anime['21']!.progress).toBe(1050);
		expect(state.queue).toHaveLength(0);
	});
});
