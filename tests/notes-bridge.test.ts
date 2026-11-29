import { describe, expect, it } from 'vitest';
import {
	mergeCustomField,
	mergeNotesBlock,
	splitNotesBlock,
} from '../src/sync/notesBridge';

describe('notes bridge', () => {
	it('adds a block and keeps the user text untouched', () => {
		const notes = mergeNotesBlock('My own notes', { mood: 'great', weight: 4.5 });
		expect(notes.startsWith('My own notes')).toBe(true);
		expect(notes).toContain('"mood": "great"');
		expect(notes).toContain('"weight": 4.5');
	});

	it('round-trips text and fields', () => {
		const merged = mergeNotesBlock('Line one\nLine two', { first: 'A', second: 2, done: true });
		const split = splitNotesBlock(merged);
		expect(split.text).toBe('Line one\nLine two');
		expect(split.fields).toEqual({ done: true, first: 'A', second: 2 });
	});

	it('replaces an existing block without duplicating it', () => {
		const first = mergeNotesBlock('Text', { a: 'one' });
		const second = mergeNotesBlock(first, { a: 'two', b: 3 });
		expect(second.match(/babylon:custom-fields/g)?.length).toBe(2);
		expect(splitNotesBlock(second).fields).toEqual({ a: 'two', b: 3 });
	});

	it('drops removed keys and keeps unknown ones', () => {
		const notes = mergeNotesBlock('', { keep: 'x', remove: 'y' });
		const split = splitNotesBlock(notes);
		const updated = mergeNotesBlock(notes, { ...split.fields, remove: null });
		expect(splitNotesBlock(updated).fields).toEqual({ keep: 'x' });
	});

	it('parses a hand-edited key: value block', () => {
		const notes = [
			'<!-- babylon:custom-fields -->',
			'mood: cozy',
			'weight: 4.5',
			'favorite: true',
			'<!-- /babylon:custom-fields -->',
		].join('\n');
		expect(splitNotesBlock(notes).fields).toEqual({ mood: 'cozy', weight: 4.5, favorite: true });
	});

	it('first sync uploads local values instead of pulling empty remotes', () => {
		expect(mergeCustomField(undefined, 'local', null, 'string')).toBe('push');
		expect(mergeCustomField(undefined, null, 'remote', 'string')).toBe('pull');
		expect(mergeCustomField(undefined, 'local', 'remote', 'string')).toBe('conflict');
		expect(mergeCustomField(undefined, 'same', 'same', 'string')).toBe('equal');
	});
});
