// HowLongToBeat has no official API. The site exposes a token-gated search:
//   GET  /api/search/site/init?t=<ms>   -> { token }
//   POST /api/search/site               -> header x-auth-token: <token>
// The token encodes the client IP and User-Agent, so both requests must use the
// same agent, and an expired token answers 403 (refresh once and retry).
// This module is isolated and strictly best-effort: every failure returns null
// so note creation never depends on it.

import { requestUrl } from 'obsidian';

const HLTB_BASE = 'https://howlongtobeat.com';
const HLTB_USER_AGENT =
	'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const DEFAULT_TIMEOUT_MS = 7000;

export interface HltbTimes {
	mainStory: number | null;
	mainExtra: number | null;
	completionist: number | null;
	url: string | null;
}

// fields returned by the HLTB search endpoint; only the three standard buckets
// are mapped, other modes (co-op, speedruns) are ignored on purpose
export interface HltbRawItem {
	game_id?: number | string;
	game_name?: string;
	comp_main?: number;
	comp_plus?: number;
	comp_100?: number;
	release_world?: number;
}

const EMPTY_TIMES: HltbTimes = {
	mainStory: null,
	mainExtra: null,
	completionist: null,
	url: null,
};

function normalizeTitle(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-zа-я0-9]+/gi, ' ')
		.trim();
}

// HLTB returns completion times in seconds. The heuristic keeps hour values
// working too: no game lasts over 1000 hours, so larger values are seconds.
function toHours(value: unknown): number | null {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
	const hours = value > 1000 ? value / 3600 : value;
	return Math.round(hours * 10) / 10;
}

function titleScore(query: string, candidate: string): number {
	const q = normalizeTitle(query);
	const c = normalizeTitle(candidate);
	if (!q || !c) return 0;
	if (q === c) return 100;
	if (c.startsWith(q) || q.startsWith(c)) return 80;

	const qTokens = new Set(q.split(' ').filter(Boolean));
	const cTokens = new Set(c.split(' ').filter(Boolean));
	const shared = [...qTokens].filter((token) => cTokens.has(token)).length;
	const total = Math.max(qTokens.size, cTokens.size);
	return total === 0 ? 0 : (shared / total) * 60;
}

// pick the candidate whose title is the closest match; requires a minimum
// score so an unrelated result is never attached to a game
export function pickBestHltbMatch(
	items: HltbRawItem[],
	title: string,
): HltbRawItem | null {
	let best: HltbRawItem | null = null;
	let bestScore = 0;
	for (const item of items) {
		const name = typeof item.game_name === 'string' ? item.game_name : '';
		const score = titleScore(title, name);
		if (score > bestScore) {
			best = item;
			bestScore = score;
		}
	}
	return bestScore >= 40 ? best : null;
}

export function mapHltbTimes(item: HltbRawItem | null): HltbTimes {
	if (!item) return { ...EMPTY_TIMES };
	const id = item.game_id;
	return {
		mainStory: toHours(item.comp_main),
		mainExtra: toHours(item.comp_plus),
		completionist: toHours(item.comp_100),
		url:
			id !== undefined && id !== null && String(id) !== ''
				? `${HLTB_BASE}/game/${id}`
				: null,
	};
}

// exact payload shape the site sends; searchTerms is a word array
export function buildSearchPayload(title: string): Record<string, unknown> {
	const terms = title.trim().split(/\s+/).filter(Boolean);
	return {
		searchType: 'games',
		searchTerms: terms,
		searchPage: 1,
		size: 20,
		searchOptions: {
			games: {
				userId: 0,
				platform: '',
				sortCategory: 'popular',
				rangeCategory: 'main',
				rangeTime: { min: 0, max: 0 },
				gameplay: { perspective: '', flow: '', genre: '' },
				year: '',
				modifier: '',
			},
			users: { sortCategory: 'postcount' },
			lists: { sortCategory: 'follows' },
			filter: '',
			sort: 0,
			randomizer: 0,
		},
		useCache: true,
	};
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = window.setTimeout(() => reject(new Error('HowLongToBeat request timed out')), ms);
		promise.then(
			(value) => {
				window.clearTimeout(timer);
				resolve(value);
			},
			(error: unknown) => {
				window.clearTimeout(timer);
				reject(error instanceof Error ? error : new Error(String(error)));
			},
		);
	});
}

function baseHeaders(): Record<string, string> {
	return {
		Accept: 'application/json',
		'User-Agent': HLTB_USER_AGENT,
		Referer: `${HLTB_BASE}/`,
	};
}

async function parseJson(response: { json: unknown }): Promise<Record<string, unknown> | null> {
	try {
		const json = response.json;
		return json && typeof json === 'object' ? (json as Record<string, unknown>) : null;
	} catch {
		return null;
	}
}

async function fetchToken(): Promise<string | null> {
	const response = await requestUrl({
		url: `${HLTB_BASE}/api/search/site/init?t=${Date.now()}`,
		method: 'GET',
		headers: baseHeaders(),
		throw: false,
	});
	if (response.status >= 400) return null;
	const json = await parseJson(response);
	const token = json?.['token'];
	return typeof token === 'string' && token ? token : null;
}

interface SearchAttempt {
	status: number;
	items: HltbRawItem[] | null;
}

async function searchOnce(token: string, title: string): Promise<SearchAttempt> {
	const response = await requestUrl({
		url: `${HLTB_BASE}/api/search/site`,
		method: 'POST',
		headers: {
			...baseHeaders(),
			'Content-Type': 'application/json',
			'x-auth-token': token,
			Origin: HLTB_BASE,
		},
		body: JSON.stringify(buildSearchPayload(title)),
		throw: false,
	});
	if (response.status >= 400) return { status: response.status, items: null };
	const json = await parseJson(response);
	const data = json?.['data'];
	return { status: response.status, items: Array.isArray(data) ? (data as HltbRawItem[]) : [] };
}

async function lookup(title: string): Promise<HltbTimes | null> {
	let token = await fetchToken();
	if (!token) return null;

	let attempt = await searchOnce(token, title);
	// an expired/invalid token answers 403: fetch a fresh one once and retry
	if (attempt.status === 403) {
		token = await fetchToken();
		if (!token) return null;
		attempt = await searchOnce(token, title);
	}
	if (attempt.status === 403 || attempt.items === null) return null;

	const best = pickBestHltbMatch(attempt.items, title);
	return mapHltbTimes(best);
}

// Best-effort completion-time lookup. Returns null when the site is
// unreachable, changed shape, or nothing matched; callers must treat null as
// "no data" and continue.
export async function fetchHltbTimes(
	title: string,
	timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<HltbTimes | null> {
	if (!title.trim()) return null;
	try {
		return await withTimeout(lookup(title), timeoutMs);
	} catch (error) {
		console.warn('Babylon: HowLongToBeat lookup failed', error);
		return null;
	}
}
