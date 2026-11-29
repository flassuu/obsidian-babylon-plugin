# Babylon — Roadmap

> **Name:** Babylon (Obsidian Babylon Plugin)
> **ID:** `babylon`
> **Goal:** build a media library inside the vault — search a provider, create a
> note from a visual preset, keep selected fields in sync (one way).
> **Current target:** v1.1 — form editor, tabbed settings and two-way sync for AniList.
> **Next:** v1.2 — games via RAWG and HowLongToBeat.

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
| Tabbed settings page + Manga placeholder | ✅ |
| Form editor with rating widgets | ✅ |
| Two-way sync with AniList (write-back) | ✅ |
| Banner / cover code blocks | ✅ |
| Movie/series personal tracking fields | ✅ |
| Games via RAWG: search, details, cover/banner, metadata | ✅ |
| HowLongToBeat completion times (best-effort) | ✅ |
| Game personal tracking fields (local) | ✅ |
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

## Phase 2 — Form editor, tabs, two-way sync

Built on top of v1.0. Each stage compiles, is linted, has tests and updates the
docs in the same change.

### A — Tabbed settings + Manga
- Browser-style tabs: General, Anime, Movies & Series, Games, Books, Manga.
- Panels are built once; switching only toggles a class (`createTabs`).
- Movie and Series share one tab with two sub-groups.
- `manga` added to `MediaType` as a "coming soon" placeholder.

### B — Banner / cover
- `babylon-banner` / `babylon-cover` code blocks resolve an image URL from
  frontmatter (`banner`, legacy `bannerImage`, `cover`, or an explicit property).
- The same resolver feeds the form header.

### C — Form editor
- `MediaFormModal`: preset + frontmatter → form schema (`buildFormSchema`).
- Widgets: text, textarea, number, date, checkbox, list, select, rating.
- Only changed fields are written back, surgically.
- Opened after adding content and by the `Edit metadata` command.

### D — Two-way sync (AniList)
- `ListWriteAdapter.saveEntry` → `SaveMediaListEntry`.
- Three-way merge (`base` / `local` / `remote`) with `pull` / `push` / `conflict`.
- JSON sidecar `{templateFolder}/.babylon-sync.json`: merge base + pending queue.
- Review modal shows pulls, pushes and conflicts; conflicts choose a direction.

### E — Movie/series personal fields
- Watch status, my score, progress, review, start/finish dates, rewatch count.
- Local only: OMDb has no user list, so there is nothing to write back.

---

## Phase 3 — Games (RAWG + HowLongToBeat)

### A — Game fields and provider
- `game` field set spanning identity, info, ratings, time and personal groups;
  cover and banner come from RAWG, completion times from HLTB.
- `RawgProvider`: search and details, `buildRawgDetails()` flattening nested
  RAWG arrays; the numeric RAWG `id` is the stable `sourceId`, the `slug` builds
  the source URL.
- RAWG API key in settings; the provider registers for the `game` type.

### B — HowLongToBeat enrichment
- Best-effort `fetchHltbTimes()` with a short timeout; any failure returns no
  data and never blocks note creation.
- `games.hltbEnabled` switch in the Games tab.

### C — Games settings and local tracking
- Games tab: enable switch, provider, output folder, presets and the HLTB
  switch.
- Local tracking: backlog / wishlist / playing / completed / paused / dropped /
  replaying, score, progress, review, dates, replay count and played-on
  platform. RAWG has no tracked user list, so nothing is written back.

---

## Post-1.0 backlog

Ordered by expected value; not a commitment.

1. **More providers**
   - Steam store (games, no key).
   - Google Books / OpenLibrary, and a combined book aggregator.
   - Register fields per media type; the core already supports it.
2. **Steam sync** — owned games, playtime, wishlist; review modal for imports.
3. **Library view** — embeddable widgets (card grid, filters, statistics) via
   `MarkdownPostProcessor`.
4. **Advanced-score write-back** — AniList stores advanced scores as an ordered
   array; write them back once the per-user order is known.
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
