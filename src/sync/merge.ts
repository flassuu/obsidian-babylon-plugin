// Pure three-way merge for one synced field. `base` is the last value we know
// both sides agreed on; `local` is the note; `remote` is the provider. The
// decision tells the engine which direction to move the value.

export type MergeValue = string | number | null;
export type MergeDecision = 'equal' | 'pull' | 'push' | 'conflict';

export function coerceValue(val: unknown, type: string): MergeValue {
	if (val === null || val === undefined) return null;
	if (type === 'number') {
		if (typeof val === 'string' && val.trim() === '') return null;
		const n = Number(val);
		return Number.isNaN(n) ? null : n;
	}
	if (type === 'boolean') return val ? 'true' : 'false';
	if (type === 'date') {
		if (typeof val === 'object' && !Array.isArray(val)) {
			if ('getFullYear' in (val as Record<string, unknown>)) {
				const dt = val as Date;
				const y = dt.getFullYear();
				const mo = dt.getMonth() + 1;
				const da = dt.getDate();
				return y > 0 ? `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}` : null;
			}
			const ymd = val as { year?: number; month?: number; day?: number };
			const y = ymd.year ?? 0;
			const mo = ymd.month ?? 0;
			const da = ymd.day ?? 0;
			return y > 0 ? `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}` : null;
		}
		return typeof val === 'string' ? val : null;
	}
	if (typeof val === 'string' || typeof val === 'number') return val;
	return null;
}

export function valuesEqual(a: MergeValue, b: MergeValue, type: string): boolean {
	if (a === b) return true;
	if (a === null && b === null) return true;
	if (a === null || b === null) return false;
	if (type === 'number') {
		return Math.abs(Number(a) - Number(b)) < 0.01;
	}
	return String(a).toLowerCase() === String(b).toLowerCase();
}

// `base` is undefined when the field was never synced (first run).
export function mergeField(
	base: MergeValue | undefined,
	local: MergeValue,
	remote: MergeValue,
	type: string,
): MergeDecision {
	if (valuesEqual(local, remote, type)) return 'equal';

	// first sync: the provider is authoritative, matching the old one-way flow
	if (base === undefined) return 'pull';

	const localChanged = !valuesEqual(local, base, type);
	const remoteChanged = !valuesEqual(remote, base, type);

	if (localChanged && !remoteChanged) return 'push';
	if (!localChanged && remoteChanged) return 'pull';
	if (localChanged && remoteChanged) return 'conflict';
	return 'equal';
}
