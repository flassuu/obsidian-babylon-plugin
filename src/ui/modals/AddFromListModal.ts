import { App, Modal } from 'obsidian';
import { fetchAnilistUserId, requestAnilist } from '../../utils/fetcher';
import { stripHtml } from '../../utils/sanitize';
import { tr } from '../../i18n';
import type { MediaDetails } from '../../types';
import { preserveReRenderState } from '../../utils/scroll';

// anilist graphql: fetch the user's full anime list
const LIST_QUERY = `
query ($userId: Int!, $type: MediaType) {
  MediaListCollection(userId: $userId, type: $type) {
    lists {
      entries {
        id
        mediaId
        status
        score
        progress
        notes
		media {
		  id
		  title { romaji english native }
		  coverImage { large }
		  format
		  episodes
		  averageScore
		  genres
		  description(asHtml: false)
		  siteUrl
		  seasonYear
		  studios(isMain: true) { nodes { name } }
		}
      }
    }
  }
}`;

interface ListEntry {
	id: number;
	mediaId: number;
	status: string | null;
	score: number | null;
	progress: number | null;
	notes: string | null;
	media: {
		id: number;
		title: { romaji: string | null; english: string | null; native: string | null };
		coverImage: { large: string | null };
		format: string | null;
		episodes: number | null;
		averageScore: number | null;
		genres: string[] | null;
		description: string | null;
		siteUrl: string | null;
		seasonYear: number | null;
		studios: { nodes: Array<{ name: string }> | null } | null;
	};
}

// modal that lets the user browse and pick from their own anilist list
export class AddFromListModal extends Modal {
	private entries: ListEntry[] = [];
	private filtered: ListEntry[] = [];
	private searchInput!: HTMLInputElement;
	private listContainer!: HTMLElement;

	constructor(
		app: App,
		private token: string,
		private onSelect: (details: MediaDetails) => void,
		private fetchDetails: (sourceId: string) => Promise<MediaDetails | null>,
	) {
		super(app);
	}

	// load the user's list on open and render it
	async onOpen(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('babylon-scope');
		contentEl.createEl('h2', { text: tr('add-from-list') });

		const loadingEl = contentEl.createEl('p', { text: tr('add-from-list-loading') });

		try {
			const userId = await fetchAnilistUserId(this.token);
			const data = await requestAnilist(LIST_QUERY, { userId, type: 'ANIME' }, this.token) as Record<string, unknown>;

			const collection = data?.['MediaListCollection'] as Record<string, unknown> ?? {};
			const lists = (collection['lists'] as Array<Record<string, unknown>>) ?? [];

			this.entries = [];
			for (const list of lists) {
				const listEntries = (list['entries'] as ListEntry[]) ?? [];
				this.entries.push(...listEntries);
			}

			loadingEl.remove();
			this.renderList(contentEl);
		} catch (err) {
			loadingEl.addClass('babylon-list-error');
			loadingEl.textContent = tr('add-from-list-failed');
			console.error('Babylon: Failed to load AniList', err);
		}
	}

	private renderList(container: HTMLElement): void {
		this.searchInput = container.createEl('input', {
			type: 'text',
			placeholder: tr('search-placeholder'),
			cls: 'babylon-search-input',
		});
		this.searchInput.addEventListener('input', () => this.filterEntries());

		this.listContainer = container.createDiv({ cls: 'babylon-list-container' });

		this.filterEntries();
	}

	// filter local entries by title match in real time
	private filterEntries(): void {
		const q = this.searchInput.value.toLowerCase().trim();
		this.filtered = q
			? this.entries.filter((e) => {
				const title = this.pickTitle(e.media.title).toLowerCase();
				return title.includes(q);
			})
			: this.entries;

		this.renderEntries();
	}

	private renderEntries(): void {
		// keep the list scroll position while typing a filter or loading more
		preserveReRenderState(this.listContainer, () => {
			this.listContainer.empty();
			this.buildEntries();
		});
	}

	private buildEntries(): void {
		for (const entry of this.filtered) {
			const title = this.pickTitle(entry.media.title);
			const status = entry.status?.toLowerCase() ?? '';
			const media = entry.media;

			const card = this.listContainer.createDiv({
				cls: 'babylon-list-entry',
				attr: { role: 'button', tabindex: '0', 'aria-label': title },
			});

			if (media.coverImage?.large) {
				card.createEl('img', {
					attr: {
						src: media.coverImage.large,
						alt: title,
						width: '40',
						height: '56',
					},
				});
			}

			const info = card.createDiv();
			info.createEl('strong', { text: title });
			const meta: string[] = [];
			if (status) meta.push(status);
			if (media.format) meta.push(media.format);
			if (entry.progress !== null) meta.push(`${entry.progress}/${media.episodes ?? '?'}`);
			if (entry.score !== null) meta.push(`${tr('field-score')}: ${entry.score}`);
			if (meta.length) {
				info.createDiv({
					text: meta.join(' \u00b7 '),
					cls: 'babylon-search-meta',
				});
			}

			card.addEventListener('click', () => {
				void this.selectEntry(entry);
			});
			card.addEventListener('keydown', (event) => {
				if (event.key !== 'Enter' && event.key !== ' ') return;
				event.preventDefault();
				void this.selectEntry(entry);
			});
		}

		if (this.filtered.length === 0) {
			this.listContainer.createEl('p', { text: tr('search-no-results') });
		}
	}

	// select an entry: try fetchDetails first for full data, fall back to list data
	private async selectEntry(entry: ListEntry): Promise<void> {
		const sourceId = String(entry.media.id);

		let full: MediaDetails | null = null;
		try {
			full = await this.fetchDetails(sourceId);
		} catch (e) {
			console.warn('Babylon: fetchDetails failed, falling back to list data', e);
		}
		if (full) {
			// merge personal list fields on top of fetched details
			full.status = entry.status?.toLowerCase() ?? 'not_started';
			full.score = entry.score;
			full.progress = entry.progress;
			full.notes = entry.notes;
			this.close();
			this.onSelect(full);
			return;
		}

		// fallback: build details from the list query response
		const media = entry.media;
		const studios = media.studios?.nodes?.map((n) => n.name).filter(Boolean) ?? [];

		const details: MediaDetails = {
			title: this.pickTitle(media.title),
			originalTitle: media.title.romaji ?? media.title.native ?? null,
			year: media.seasonYear ?? null,
			description: media.description ? stripHtml(media.description) : null,
			cover: media.coverImage?.large ?? null,
			genres: media.genres ?? [],
			studios: studios,
			averageScore: media.averageScore ?? null,
			siteUrl: media.siteUrl ?? null,
			format: media.format ?? null,
			episodes: media.episodes ?? null,
			sourceId,
			provider: 'anilist',
			status: entry.status?.toLowerCase() ?? 'not_started',
			score: entry.score,
			progress: entry.progress,
			notes: entry.notes,
		};

		this.close();
		this.onSelect(details);
	}

	private pickTitle(title: { romaji?: string | null; english?: string | null; native?: string | null }): string {
		return title.english ?? title.romaji ?? title.native ?? 'Unknown';
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
