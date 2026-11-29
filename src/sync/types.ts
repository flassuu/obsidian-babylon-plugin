import type { MediaType } from '../types';

export interface SyncFieldChange {
	fieldKey: string;
	propertyName: string;
	localValue: string | number | null;
	remoteValue: string | number | null;
}

export interface NoteSyncChange {
	sourceId: string;
	title: string;
	filePath: string;
	changes: SyncFieldChange[];
}

export interface SyncResult {
	mediaType: MediaType;
	changes: NoteSyncChange[];
}
