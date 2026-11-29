// AniList implementation of the list-write capability used by two-way sync.
// Only the scalar personal fields are written; advanced scores are read-only
// because AniList stores them as an ordered array whose order is per-user.

import type { App } from 'obsidian';
import type {
	BabylonSettings,
	ListWriteAdapter,
	RemoteEntryValues,
} from '../types';
import { requestAnilist } from '../utils/fetcher';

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

const STATUSES = new Set(['CURRENT', 'PLANNING', 'COMPLETED', 'PAUSED', 'DROPPED', 'REPEATING']);

const SAVE_MUTATION = `
mutation (
  $mediaId: Int!,
  $status: MediaListStatus,
  $score: Float,
  $progress: Int,
  $progressVolumes: Int,
  $repeat: Int,
  $notes: String,
  $startedAt: FuzzyDateInput,
  $completedAt: FuzzyDateInput
) {
  SaveMediaListEntry(
    mediaId: $mediaId,
    status: $status,
    score: $score,
    progress: $progress,
    progressVolumes: $progressVolumes,
    repeat: $repeat,
    notes: $notes,
    startedAt: $startedAt,
    completedAt: $completedAt
  ) {
    id
    status
    score
    progress
  }
}`;

interface FuzzyDate {
	year: number;
	month: number;
	day: number;
}

export function parseFuzzyDate(value: unknown): FuzzyDate | null {
	if (typeof value !== 'string') return null;
	const m = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
	if (!m) {
		const yearOnly = value.match(/^(\d{4})$/);
		if (yearOnly) return { year: Number(yearOnly[1]), month: 1, day: 1 };
		return null;
	}
	return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

// map the flattened remote keys to AniList mutation variables
export function buildSaveVariables(
	sourceId: string,
	values: RemoteEntryValues,
): Record<string, unknown> | null {
	const mediaId = Number(sourceId);
	if (!Number.isFinite(mediaId)) return null;

	const variables: Record<string, unknown> = { mediaId };

	for (const [key, raw] of Object.entries(values)) {
		if (!WRITABLE_KEYS.has(key)) continue;
		if (raw === null || raw === undefined || raw === '') continue;

		switch (key) {
			case 'myStatus': {
				const status = String(raw).toUpperCase();
				if (STATUSES.has(status)) variables['status'] = status;
				break;
			}
			case 'score':
				variables['score'] = Number(raw);
				break;
			case 'progress':
			case 'progressVolumes':
			case 'repeat':
				variables[key] = Math.trunc(Number(raw));
				break;
			case 'notes':
				variables['notes'] = String(raw);
				break;
			case 'startedAt': {
				const date = parseFuzzyDate(raw);
				if (date) variables['startedAt'] = date;
				break;
			}
			case 'completedAt': {
				const date = parseFuzzyDate(raw);
				if (date) variables['completedAt'] = date;
				break;
			}
		}
	}

	// nothing but the id means there is nothing to save
	if (Object.keys(variables).length <= 1) return null;
	return variables;
}

export const anilistListWrite: ListWriteAdapter = {
	isConfigured(settings: BabylonSettings): boolean {
		return !!settings.anilistAuth.accessToken;
	},

	async saveEntry(
		_app: App,
		settings: BabylonSettings,
		sourceId: string,
		values: RemoteEntryValues,
	): Promise<void> {
		const variables = buildSaveVariables(sourceId, values);
		if (!variables) return;
		await requestAnilist(SAVE_MUTATION, variables, settings.anilistAuth.accessToken);
	},
};
