import { describe, expect, it } from 'vitest';
import { mergeField, coerceValue, valuesEqual } from '../src/sync/merge';

describe('three-way merge', () => {
	it('reports equal when both sides match', () => {
		expect(mergeField(5, 5, 5, 'number')).toBe('equal');
	});

	it('pulls on the first sync when there is no base', () => {
		expect(mergeField(undefined, 5, 7, 'number')).toBe('pull');
	});

	it('pushes when only the note changed', () => {
		expect(mergeField(100, 120, 100, 'number')).toBe('push');
	});

	it('pulls when only the provider changed', () => {
		expect(mergeField(100, 100, 130, 'number')).toBe('pull');
	});

	it('flags a conflict when both sides changed', () => {
		expect(mergeField(100, 120, 130, 'number')).toBe('conflict');
	});

	it('treats nearby numbers as equal', () => {
		expect(valuesEqual(8.6, 8.6001, 'number')).toBe(true);
		expect(mergeField(8.6, 8.6, 8.6001, 'number')).toBe('equal');
	});

	it('compares strings case-insensitively', () => {
		expect(valuesEqual('current', 'CURRENT', 'string')).toBe(true);
	});

	it('coerces dates, numbers and booleans', () => {
		expect(coerceValue({ year: 2024, month: 3, day: 2 }, 'date')).toBe('2024-03-02');
		expect(coerceValue('12', 'number')).toBe(12);
		expect(coerceValue('', 'number')).toBe(null);
		expect(coerceValue(true, 'boolean')).toBe('true');
	});
});
