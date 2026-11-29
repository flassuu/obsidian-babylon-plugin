export { SyncEngine, extractSourceId, resolveSourceId, readFrontmatter } from './SyncEngine';
export { NoteIgnoreStore } from './NoteIgnoreStore';
export { SyncStore, makeSyncStatePath } from './SyncStore';
export type { PendingMutation, SyncState } from './SyncStore';
export { mergeField, coerceValue, valuesEqual } from './merge';
export type { MergeDecision, MergeValue } from './merge';
export { SyncReviewModal } from './ui/SyncReviewModal';
export type { RemoteEntryValues, RemoteDataMap } from '../types';
export type { SyncFieldChange, NoteSyncChange, NotePushChange, NoteConflict, SyncResult } from './types';
