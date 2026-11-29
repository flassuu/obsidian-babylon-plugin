import { beforeEach, describe, expect, it } from 'vitest';
import { makeTFile } from './helpers';
import type { TFile } from 'obsidian';
import { initFields } from '../src/fields';
import { SyncEngine } from '../src/sync/SyncEngine';
import type { RemoteDataMap } from '../src/types';

initFields();

const preset = {
	version: 1,
	mediaType: 'anime',
	presets: [
		{
			name: 'Main',
			isDefault: true,
			template: 'Templates/anime.md',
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

function noteText(): string {
	return [
		'---',
		'title: One Piece',
		'EpisodeWatched: 1000',
		'rating: 8.0',
		'MediaStatus: Current',
		'startedAt: 2024-01-01',
		'myStatus: OLD',
		'sourceId: 21',
		'# user comment',
		'tags:',
		'  - one-piece',
		'---',
		'# One Piece',
		'',
		'Body stays untouched.',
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

interface FakeEntry {
	file: TFile;
	content: string;
}

function makeHarness(overrides: { noteIgnoreOverrides?: Record<string, string[]>; noteName?: string } = {}) {
	const files = new Map<string, FakeEntry>();
	const presetFile = makeTFile('Templates/anime.preset.json');
	const activeNotePath = overrides.noteName ? `Content/Anime/${overrides.noteName}` : notePath;
	const noteFile = makeTFile(activeNotePath);
	files.set(presetFile.path, { file: presetFile, content: JSON.stringify(preset) });
	files.set(noteFile.path, { file: noteFile, content: noteText() });

	const app = {
		vault: {
			getAbstractFileByPath: (p: string) => files.get(p)?.file ?? null,
			getFiles: () => [...files.values()].map((e) => e.file).filter((f) => f.path.endsWith('.md')),
			read: async (f: TFile) => files.get(f.path)!.content,
			modify: async (f: TFile, content: string) => {
				files.get(f.path)!.content = content;
			},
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
			noteIgnoreOverrides: overrides.noteIgnoreOverrides ?? {},
			media: { anime: { folder: 'Content/Anime' } },
		},
		saveSettings: async () => {},
	};

	const remote: RemoteDataMap = new Map([
		['21', { title: 'One Piece', progress: 1050, score: 86, myStatus: 'CURRENT', startedAt: '2024-03-02' }],
	]);

	return { engine: new SyncEngine(plugin as never), remote, files, noteFile };
}

describe('SyncEngine (preset mode)', () => {
	beforeEach(() => {
		initFields();
	});

	it('detects changes using preset properties and formats', async () => {
		const { engine, remote } = makeHarness();
		const result = await engine.syncAll('anime', remote);

		expect(result.changes).toHaveLength(1);
		const note = result.changes[0]!;
		expect(note.changes.find((c) => c.fieldKey === 'progress')?.propertyName).toBe('EpisodeWatched');
		expect(note.changes.find((c) => c.fieldKey === 'progress')?.remoteValue).toBe(1050);
		expect(note.changes.find((c) => c.fieldKey === 'score')?.remoteValue).toBe(8.6);
		expect(note.changes.find((c) => c.fieldKey === 'startedAt')?.remoteValue).toBe('2024-03-02');
		// capitalized remote status equals the local one
		expect(note.changes.some((c) => c.fieldKey === 'myStatus')).toBe(false);
	});

	it('applies only changed properties and preserves the rest of the note', async () => {
		const { engine, remote, files } = makeHarness();
		const result = await engine.syncAll('anime', remote);
		await engine.applyChanges(result.changes);

		const written = files.get(notePath)!.content;
		expect(written).toMatch(/^EpisodeWatched: 1050$/m);
		expect(written).toMatch(/^rating: 8\.6$/m);
		expect(written).toMatch(/^startedAt: 2024-03-02$/m);
		expect(written).toContain('# user comment');
		expect(written).toContain('tags:\n  - one-piece');
		expect(written).toContain('Body stays untouched.');
		expect(written).toMatch(/^lastSyncAt: /m);
		expect(written).toMatch(/^title: One Piece$/m);
	});

	it('is idempotent on a second pass', async () => {
		const { engine, remote } = makeHarness();
		const first = await engine.syncAll('anime', remote);
		await engine.applyChanges(first.changes);

		const second = await engine.syncAll('anime', remote);
		expect(second.changes).toHaveLength(0);
	});

	it('skips fields ignored for a note', async () => {
		const { engine, remote } = makeHarness({ noteIgnoreOverrides: { '21': ['progress'] } });
		const result = await engine.syncAll('anime', remote);

		expect(result.changes).toHaveLength(1);
		expect(result.changes[0]!.changes.some((c) => c.fieldKey === 'progress')).toBe(false);
		expect(result.changes[0]!.changes).toHaveLength(2);
	});

	it('does nothing when the media type has no preset', async () => {
		const { engine, remote, files } = makeHarness();
		files.delete('Templates/anime.preset.json');
		const result = await engine.syncAll('anime', remote);
		expect(result.changes).toHaveLength(0);
	});

	it('finds notes by frontmatter sourceId when the filename has none', async () => {
		const { engine, remote } = makeHarness({ noteName: 'One Piece.md' });
		const result = await engine.syncAll('anime', remote);
		expect(result.changes).toHaveLength(1);
		expect(result.changes[0]!.sourceId).toBe('21');
	});
});
