import type { MediaType } from '../types';

export interface SyncFieldChange {
	fieldKey: string;
	propertyName: string;
	localValue: string | number | null;
	remoteValue: string | number | null;
}

export interface NoteSyncChange {
	mediaType: MediaType;
	sourceId: string;
	title: string;
	filePath: string;
	changes: SyncFieldChange[];
}

// a note whose local values should be written back to the provider
export interface NotePushChange {
	mediaType: MediaType;
	sourceId: string;
	title: string;
	filePath: string;
	changes: SyncFieldChange[];
}

// a field changed on both sides; the user picks a direction
export interface NoteConflict {
	mediaType: MediaType;
	sourceId: string;
	title: string;
	filePath: string;
	changes: SyncFieldChange[];
}

export interface SyncResult {
	mediaType: MediaType;
	changes: NoteSyncChange[];
	pushes: NotePushChange[];
	conflicts: NoteConflict[];
}
