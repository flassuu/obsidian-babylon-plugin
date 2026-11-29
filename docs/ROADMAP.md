# Babylon — Roadmap

> **Name:** Babylon (Obsidian Babylon Plugin)
> **ID:** `babylon`
> **Goal:** build a media library inside the vault — search a provider, create a
> note from a visual preset, edit metadata in a form, and keep selected fields
> in sync.
> **Current release:** 1.0.0 — AniList, OMDb and RAWG end to end, the metadata
> form and two-way AniList sync.
> **Next:** 1.1 — more providers, books and manga, a library view.

---

## Where we are

| Capability | Status |
|---|---|
| AniList search, details, OAuth, personal list import | Done |
| Presets: visual field editor, formatting, per-preset template | Done |
| Note creation from a preset (frontmatter + template body) | Done |
| Review-first sync with batch review and per-note ignores | Done |
| OMDb search and details for movies and series | Done |
| Provider-agnostic core (list sync is a provider capability) | Done |
| Tabbed settings page + Books/Manga placeholders | Done |
| Form editor with rating widgets | Done |
| Two-way sync with AniList (write-back, conflicts, queue) | Done |
| Banner / cover code blocks | Done |
| Movie/series personal tracking fields | Done |
| Games via RAWG: search, details, cover/banner, metadata | Done |
| HowLongToBeat completion times (best-effort) | Done |
| Game personal tracking fields (local) | Done |
| Runtime pass in Obsidian: anime, form, games, list import | Done (see `preview/`) |
| Runtime pass in Obsidian: OMDb movie and series with a live key | Pending |
| Community plugin release (1.0.0, screenshots, release action) | Done |
| Submit to Obsidian Community Plugins | Pending owner action |

---

## Done

### Foundation and AniList (0.1.0-beta.1)
- esbuild + strict TypeScript + Obsidian API setup.
- Core types, provider registry, modular folders.
- AniList search and details with a dynamic GraphQL query and bad-field retry.
- Note creation with a template system and per-type folders.
- Settings tab, About box, API key storage, EN/RU i18n.
- AniList OAuth (token paste), token validation, personal list import.

### Sync v2
- One-way AniList → vault, batch review modal, per-note ignore list.
- Surgical frontmatter updates that keep quoting, arrays and comments.
- Property-name resolution (property → key → case-insensitive).

### Presets
- Single source of truth per media type: `{templateFolder}/{mediaType}.preset.json`.
- Fields with editable property names, order, type, sync flag and formatting
  (value map, case, date format, number scaling).
- Hybrid rendering: preset frontmatter + `.md` template body, aliases use the
  preset property names.
- `PresetManagerModal` (list + editor), `PresetPickerModal`, per-preset template.
- Auto-generation on first use and a readable default body.

### Core refactor (v1.0 foundation)
- List sync is a provider capability (`ListSyncAdapter`); the engine and
  `runSync` iterate enabled media types instead of hard-coding AniList/anime.
- Single note identity: `sourceId` comes from frontmatter, filename is a
  fallback; renamed notes still sync.
- Legacy pipeline removed: field selector, template mode, custom fields, field
  map, `TemplateService`. Old selections migrate into a default preset once.
- UI follows the native contract: no tab re-renders from handlers, typed
  buttons, Lucide icons, `--babylon-*` tokens, keyboard-accessible groups.
- Vitest suite with an Obsidian stub (`npm test`); tests are type-checked.

### OMDb (movies and series)
- REST provider with API-key configuration (`apiKeys.omdb`).
- Video field definitions shared by `movie` and `series`.
- Provider picker for media types, media type passed through search.
- Default presets for movie/series; movies enabled by default.

### Phase 2 — Form editor, tabs, two-way sync
- Browser-style media tabs built once and switched with a class.
- Banner / cover code blocks and a shared image resolver.
- Schema-driven metadata form with widgets, rating stars and surgical writes.
- Two-way AniList sync: `SaveMediaListEntry`, three-way merge, queue, review
  modal with pulls, pushes and conflicts.
- Movie/series personal fields, local only.

### Phase 3 — Games
- `game` field set and `RawgProvider`; the numeric RAWG id is `sourceId`.
- HowLongToBeat enrichment with a timeout and silent degradation.
- Games settings tab and local tracking fields.
- Custom preset fields synced through the managed AniList notes block.
- Advanced scores stored as flat `aS_<sub>` keys and written back into AniList's
  ordered array.

---

## Release 1.0.0

- [x] AniList, OMDb and RAWG providers end to end
- [x] Presets, templates and the metadata form
- [x] Two-way AniList sync with review, queue and conflicts
- [x] Vitest suite (115 tests), type-checked tests
- [x] Specification, roadmap, changelog, field standard and README refreshed
- [x] README screenshots in `preview/`
- [x] Version `1.0.0` in `manifest.json`/`versions.json`
- [x] CHANGELOG `[1.0.0]` entry
- [x] GitHub release action that attaches `main.js`, `manifest.json`, `styles.css`
- [x] Tag `1.0.0` and publish the GitHub release
- [ ] Runtime pass in Obsidian for OMDb (add a movie and a series with a live key)
- [ ] Submit to Obsidian Community Plugins

---

## Post-1.0 backlog

Ordered by expected value; not a commitment.

1. **More providers**
   - Steam store (games, no key).
   - Google Books / OpenLibrary, and a combined book aggregator.
   - Manga through AniList, so the Manga tab becomes usable.
   - Register fields per media type; the core already supports it.
2. **Steam sync** — owned games, playtime, wishlist; review modal for imports.
3. **Library view** — embeddable widgets (card grid, filters, statistics) via
   `MarkdownPostProcessor`.
4. **Quality** — per-provider fixtures, mocked integration tests, performance
   pass for libraries with 1000+ notes.
5. **Nice-to-haves** — manual entry for provider-less media types, custom media
   types, AI tagging, share cards, public web widget.

---

## Principles

- The vault is the database: Markdown + JSON sidecars, readable without the
  plugin.
- Presets, not templates-with-placeholders, decide the shape of a note.
- Providers are adapters; the core never imports a provider by name.
- Sync is review-first: nothing is overwritten silently.
- A feature is done when it compiles, is linted, has tests and is documented.
