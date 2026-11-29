import { describe, expect, it } from 'vitest';
import { translations } from '../src/i18n';

const { en, ru } = translations;

describe('translations', () => {
	it('has the same keys in English and Russian', () => {
		const enKeys = Object.keys(en).sort();
		const ruKeys = Object.keys(ru).sort();
		expect(ruKeys).toEqual(enKeys);
	});

	it('has no empty strings', () => {
		for (const [locale, table] of Object.entries(translations)) {
			for (const [key, value] of Object.entries(table)) {
				expect(value, `${locale}:${key}`).not.toBe('');
			}
		}
	});

	it('keeps the same placeholders in both languages', () => {
		const placeholders = (text: string): string[] =>
			[...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').sort();

		for (const key of Object.keys(en)) {
			expect(placeholders(ru[key] ?? ''), key).toEqual(placeholders(en[key] ?? ''));
		}
	});
});
