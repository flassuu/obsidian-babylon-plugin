import { describe, expect, it } from 'vitest';
import { PresetFormatter } from '../src/presets/PresetFormatter';

describe('PresetFormatter.invert', () => {
	const formatter = new PresetFormatter();

	it('reverses a number scale', () => {
		const remote = formatter.invert(8.6, { number: { scaleFrom: 100, scaleTo: 10 } });
		expect(remote).toBeCloseTo(86);
	});

	it('reverses a value map', () => {
		expect(formatter.invert('Completed', { valueMap: { COMPLETED: 'Completed' } })).toBe('COMPLETED');
	});

	it('passes values through without a format', () => {
		expect(formatter.invert(5)).toBe(5);
		expect(formatter.invert('text')).toBe('text');
	});

	it('returns null for empty input', () => {
		expect(formatter.invert(null)).toBe(null);
		expect(formatter.invert(undefined)).toBe(null);
	});
});
