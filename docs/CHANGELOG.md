# Babylon — Changelog

All notable changes to the **Babylon** plugin for Obsidian are documented on this page.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-29

First public release. Babylon builds a media library inside the vault: search a provider, create a note from a visual preset, edit its metadata, and keep AniList progress in two-way sync.

### Added

**Providers and media types**
- AniList provider for anime: search, full details assembled from the active preset, and a cached popularity fallback so partial words like `fri` still find Frieren.
- OMDb provider for movies and series with a free API key, including plot, runtime, directors, writers, actors, awards, box office, IMDb and Metacritic scores.
- RAWG provider for games with cover and banner artwork, platforms, developers, publishers, stores, tags, ESRB rating, RAWG rating and Metacritic.
- HowLongToBeat enrichment for games: main story, main + extra and completionist hours plus a source link, fetched best-effort behind a timeout.
- Media types for anime, movies, series, games, books and manga; books and manga are visible placeholders without a provider yet.
- AniList OAuth flow with a masked token field and a test connection that reports username, entry count, episodes watched and mean score.
- AniList personal list import with status, score, progress, rewatch count, dates and notes.

**Presets and templates**
- Visual preset editor: per-field property name, API key, type, order, sync flag, form visibility, widget and rating scale.
- Multiple presets per media type with one default and a preset picker before note creation.
- JSON sidecars at `{templateFolder}/{mediaType}.preset.json`, generated automatically on first use.
- Formatting engine with value maps, letter case, date formats and number scaling, also used when comparing values during sync.
- Optional `.md` body template per preset, with `{{property}}` and `{{property_list}}` placeholders and a generated default body.
- Standardized frontmatter names (`banner`, camelCase properties, plural lists, `review`, `runtimeMinutes`, `playtimeHours`), documented in `docs/FIELD_STANDARD.md`.
- Core fields stay in every preset; personal tracking fields appear in the form by default.

**Metadata form**
- Themed editor with a banner header, overlapping cover, title and subtitle.
- Widgets for text, textarea, number, date, checkbox, list, select and rating, with clickable stars and a configurable scale.
- AniList advanced scores expand into individual inputs stored as flat `aS_<sub>` properties.
- Only changed fields are written back, surgically, so untouched YAML keeps its quoting, lists and comments.
- `Mod+Enter` saves; delete moves the note to the trash through Obsidian.
- Opens after note creation (optional) and from **Babylon: Edit metadata**.

**Two-way AniList sync**
- Three-way merge (`base` / `local` / `remote`) with pull, push and conflict decisions per field.
- Review modal with separate sections for applying changes to notes, writing to AniList and resolving conflicts.
- Pending write queue with retry, stored with the merge base in `{templateFolder}/.babylon-sync.json`.
- Write-back for status, score, progress, progress volumes, repeat count, notes, start and finish dates, and advanced scores merged into the user's existing score order.
- Values are inverted through the preset formatter, so a local `8.6` is sent as `86`.
- Custom preset fields without an API counterpart sync inside a managed `babylon:custom-fields` block in the AniList entry notes; the user's own text is preserved.
- Sync works per media type, per note and on startup; per-note ignore lists can exclude noisy fields.
- Note identity comes from frontmatter `sourceId`, so renamed notes still sync.

**Rendering, settings and UX**
- `babylon-banner` and `babylon-cover` code blocks render artwork from frontmatter in reading mode.
- Tabbed settings page: General, Anime, Movies & Series, Games, Books and Manga, built once and switched without scroll jumps.
- Provider cards, foldable groups, native folder and file suggestions, masked secrets and Lucide icons throughout.
- English and Russian interface with enforced translation parity.
- New notes open in a new tab of the active window.

**Engineering**
- Strict TypeScript bundled by esbuild, plus an ESLint setup with Obsidian rules.
- Vitest suite with an Obsidian stub, 115 tests covering formatting, frontmatter, sync, merge, providers, the form schema and i18n.
- GitHub Actions for build/test/lint and a tag-driven release that attaches `main.js`, `manifest.json` and `styles.css`.

### Changed

- Presets are the only note-building pipeline; frontmatter and body come from a preset and its optional template.
- Movie and series tracking fields are local because OMDb has no user list.
- Search and media pickers are provider-driven; the provider list for a type comes from the registry.
- The settings page uses tabs instead of collapsible media groups, and every media tab follows the same card order.
- API keys moved to the bottom of the settings page; template paths live on presets, folders in the Output card.
- Empty numeric frontmatter is treated as empty rather than `0` during sync comparison.

### Fixed

- AniList sync failed because `MediaListCollection` was queried without a user id; the adapter now resolves and caches the viewer.
- Advanced scores saved as nested maps or JSON strings were migrated to flat Obsidian-compatible keys and are written back into AniList's ordered array.
- AniList tags are normalized to Obsidian tag rules and stored as a list instead of a comma-joined string.
- Multi-line descriptions no longer corrupt frontmatter; newlines are escaped inside the quoted scalar.
- Editing a list field in the form writes YAML block lists instead of collapsing the value into a comma string.
- The form reads cover and banner from the file before the metadata cache updates and falls back to the provider by `sourceId`.
- Select widgets match capitalized values case-insensitively.
- A newly appearing scrollbar no longer shifts the settings page, and list updates preserve scroll and focus.
- The AniList import writes the correct watch status and keeps dates and rewatch counts.

### Removed

- The legacy field selector, template mode, custom-field textareas, field-map sidecar and editor.
- `TemplateService`; note creation always goes through a preset.
- The unused `custom` media type, dead constants and obsolete translation keys.

## [0.1.0-beta.1] - 2026-07-19

### Added

- AniList provider with search and details via GraphQL, using a dynamic query assembled from the selected fields.
- "Add content" command with a type picker, search modal, and automatic note creation.
- Template system with `{{placeholder}}` syntax, a built-in default anime template, and configurable output folders per media type.
- Settings tab with an About box (author, GitHub/Discord/Discussions/Donate links), General section (language en/ru, template folder), Media Types section, and API key storage.
- i18n system with English and Russian translations.
- Field registry with ~40 AniList fields across six categories (identity, info, ratings, technical, personal, advanced).
- Visual field selector and template generator modal.
- `advancedScores` exposed as individual template fields.
- Title fields split into `title_en`, `title_jp`, `title_ro`, and `title_ru` (the latter extracted from AniList synonyms).
- AniList OAuth flow with token validation and account statistics display.
- "Add from AniList" import of the user's personal list.
- Overwrite-confirm modals for templates and notes, and auto-open of created notes.
- Type-aware YAML generation (quoted strings, bare numbers, YAML lists for arrays, ISO dates).

### Changed

- Settings UI restructured around the About box and per-media-type layout.
- Media fields split into identity and info categories; complex fields (trailer, rankings, etc.) marked advanced and hidden from the field selector.
- Note filename format `{Title} - {sourceId}.md`.

### Fixed

- 400 errors on detail fetch by simplifying the AniList GraphQL query.
- Template files not being applied — now read through the vault adapter.
- Template path normalization for absolute and vault-relative paths.
- A single invalid GraphQL field no longer failing the whole query (retry mechanism).
- Arrays of objects flattened correctly; empty values kept as placeholders.
- Date values padded to two digits for the Obsidian Date type.
