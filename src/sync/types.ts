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
	// notes bridge context: the remote custom-field map and notes text, so a
	// push updates the managed block without dropping the user's own text
	customFields?: Record<string, string | number | boolean | null>;
	notesText?: string;
}

// a field changed on both sides; the user picks a direction
export interface NoteConflict {
	mediaType: MediaType;
	sourceId: string;
	title: string;
	filePath: string;
	changes: SyncFieldChange[];
	// notes bridge context, kept so resolving a custom-field conflict to "local"
	// does not drop the other values stored in the block
	customFields?: Record<string, string | number | boolean | null>;
	notesText?: string;
}

export interface SyncResult {
	mediaType: MediaType;
	changes: NoteSyncChange[];
	pushes: NotePushChange[];
	conflicts: NoteConflict[];
}
