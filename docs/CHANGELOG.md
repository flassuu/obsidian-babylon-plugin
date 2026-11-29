# Babylon — Changelog

All notable changes to the **Babylon** plugin for Obsidian are documented on this page.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-29

### Added

- **OMDb provider** for movies and series: search, full details and an API-key field (`Settings → API keys`).
- **Video field set** (22 fields) shared by movie and series presets, with provider pickers in the media settings.
- **Preset system** — the single note-building pipeline:
  - JSON sidecars per media type (`{templateFolder}/{mediaType}.preset.json`) with multiple presets and one default.
  - Visual editor with drag-to-reorder fields, editable property names, API-key picker, per-field sync and formatting.
  - Formatting engine: value maps, case, date formats and number scaling, applied when writing and when comparing during sync.
  - Hybrid rendering: preset frontmatter plus a `.md` body template; aliases use the preset property names.
  - Per-preset template, preset picker at creation, automatic preset and default body for a fresh media type.
- **One-way sync** with batch review:
  - Provider-agnostic `ListSyncAdapter`; `Sync` walks every enabled media type instead of only anime.
  - Batch review with per-note and per-field checkboxes, ignore action and a clear-ignores setting.
  - Surgical frontmatter updates that keep quoting, arrays, comments and the body.
  - `sourceId` is read from frontmatter first, so renamed notes still sync.
- **Legacy migration**: an old field selection is converted into a default preset once on load.
- **Vitest suite** with an Obsidian stub; tests run with `npm test` and are type-checked.
- Settings navigation follows the native Obsidian contract: collapsible groups, keyboard-operable headers and theme tokens.

### Changed

- Media type pickers and search are provider-driven; the provider list for a type comes from the registry.
- Note identity relies on frontmatter `sourceId`; the ` - <id>.md` filename is only a fallback.
- Movies are enabled by default with OMDb pre-selected; series can be enabled in settings.
- Russian and English copy is kept in sync; the test suite enforces key and placeholder parity.

### Fixed

- The default template used `{{genre_list}}` while the renderer produced `genres_list`.
- The Google Books API key is consistently named `googlebooks`.
- Settings no longer rebuild the whole tab from click handlers; toggles update only their group.
- Raw buttons get an explicit `type="button"`; Unicode signifiers are replaced with Lucide icons.
- The sync review list updates surgically instead of re-rendering, so scroll and focus survive.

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
