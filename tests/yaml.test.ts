import { describe, expect, it } from 'vitest';
import {
	needsYamlQuoting,
	serializeYamlListLines,
	serializeYamlMapLines,
	serializeYamlValue,
} from '../src/utils/yaml';

describe('YAML serialization', () => {
	it('quotes strings with YAML-significant characters', () => {
		expect(needsYamlQuoting('https://example.com/a')).toBe(true);
		expect(needsYamlQuoting('note: colon')).toBe(true);
		expect(needsYamlQuoting('plain text')).toBe(false);
		expect(needsYamlQuoting('"already quoted"')).toBe(false);
	});

	it('keeps numbers and booleans bare', () => {
		expect(serializeYamlValue('year', 1999)).toBe('year: 1999');
		expect(serializeYamlValue('done', true)).toBe('done: true');
		expect(serializeYamlValue('done', false)).toBe('done: false');
	});

	it('quotes and escapes strings when needed', () => {
		expect(serializeYamlValue('url', 'https://example.com/a')).toBe('url: "https://example.com/a"');
		expect(serializeYamlValue('text', 'say "hi"')).toBe('text: "say \\"hi\\""');
	});

	it('escapes newlines so multi-line descriptions stay valid YAML', () => {
		expect(needsYamlQuoting('line one\nline two')).toBe(true);
		expect(serializeYamlValue('description', 'line one\nline two')).toBe(
			'description: "line one\\nline two"',
		);
	});

	it('writes nested maps for advanced scores', () => {
		expect(serializeYamlMapLines('advancedScores', [['story', 8.5], ['art', 9]])).toBe(
			'advancedScores:\n  story: 8.5\n  art: 9',
		);
	});

	it('writes arrays as block lists', () => {
		expect(serializeYamlListLines('genres', ['Action', 'Adventure'])).toBe(
			'genres:\n  - "Action"\n  - "Adventure"',
		);
	});

	it('keeps empty values as an empty scalar', () => {
		expect(serializeYamlValue('empty', null)).toBe('empty: ');
	});
});
