# Babylon — Roadmap

> **Name:** Babylon (Obsidian Babylon Plugin)
> **ID:** `babylon`
> **Goal:** build a media library inside the vault — search a provider, create a
> note from a visual preset, keep selected fields in sync (one way).
> **Current target:** v1.0 — anime via AniList + movies/series via OMDb.

---

## Where we are

| Capability | Status |
|---|---|
| AniList search, details, OAuth, personal list import | ✅ |
| Presets: visual field editor, formatting, per-preset template | ✅ |
| Note creation from a preset (frontmatter + template body) | ✅ |
| One-way sync with batch review and per-note ignores | ✅ |
| OMDb search and details for movies and series | ✅ |
| Provider-agnostic core (list sync is a provider capability) | ✅ |
| Runtime pass in Obsidian (AniList + OMDb) | ⏳ pending |
| Community plugin release (version 1.0.0, screenshots, release action) | ⏳ pending |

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

### Presets (former stage 3.7)
- Single source of truth per media type: `{templateFolder}/{mediaType}.preset.json`.
- Fields with editable property names, order, type, sync flag and formatting
  (value map, case, date format, number scaling).
- Hybrid rendering: preset frontmatter + `.md` template body, aliases use the
  preset property names.
- `PresetManagerModal` (list + editor), `PresetPickerModal`, per-preset template.
- Auto-generation on first use and a readable default body.
- Verified headlessly; a GUI pass in a real vault is still pending (see Release).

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

---

## Release v1.0

- [x] OMDb provider and video fields
- [x] Vitest suite, type-checked tests
- [x] Specification, roadmap and template docs refreshed
- [ ] Runtime pass in Obsidian:
  - [ ] AniList: create a note from a preset, run sync, verify review diffs
  - [ ] OMDb: add a movie and a series with a valid API key
- [x] Version `1.0.0` in `manifest.json`/`versions.json`
- [x] CHANGELOG `[1.0.0]` entry
- [ ] README screenshots (OMDb setup is documented)
- [x] GitHub release action that attaches `main.js`, `manifest.json`, `styles.css`
- [ ] Submit to Obsidian Community Plugins

---

## Post-1.0 backlog

Ordered by expected value; not a commitment.

1. **More providers**
   - RAWG (games), Steam store (games, no key).
   - Google Books / OpenLibrary, and a combined book aggregator.
   - Register fields per media type; the core already supports it.
2. **Steam sync** — owned games, playtime, wishlist; review modal for imports.
3. **Library view** — embeddable widgets (card grid, filters, statistics) via
   `MarkdownPostProcessor`.
4. **Two-way sync** — write progress/score back to AniList; requires an explicit
   conflict model and mutation queue.
5. **Quality** — per-provider fixtures, mocked integration tests, performance
   pass for libraries with 1000+ notes.
6. **Nice-to-haves** — manual entry for provider-less media types, custom media
   types, AI tagging, share cards, public web widget.

---

## Principles

- The vault is the database: Markdown + JSON sidecars, readable without the
  plugin.
- Presets, not templates-with-placeholders, decide the shape of a note.
- Providers are adapters; the core never imports a provider by name.
- Sync is one way and review-first: nothing is overwritten silently.
- A feature is done when it compiles, is linted, has tests and is documented.
