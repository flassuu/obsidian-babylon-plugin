# Babylon

**Babylon** is an Obsidian plugin that builds a media library inside your vault. It searches AniList, OMDb and RAWG, creates notes from visual presets, and keeps your AniList progress in two-way sync.

## Features

### Implemented

- **AniList provider** — search anime, fetch full details, and add notes from a preset.
- **OMDb provider** — search and add movies and series (API key required).
- **RAWG provider** — search games, fetch full details (cover, banner, platforms, developers, Metacritic) and fill HowLongToBeat completion times (API key required).
- **Preset system** — a visual note builder: define which fields a note has, their names, order, formatting, and sync behavior without editing templates by hand.
- **Form editor** — a themed metadata window with a cover and banner header, widgets per field type and rating stars; opens after adding content and from **Babylon: Edit metadata**.
- **Two-way sync** — pull AniList progress into frontmatter and write local edits back to AniList with a three-way merge, a pending write queue and a review modal for pulls, pushes and conflicts.
- **Tabbed settings** — General, Anime, Movies & Series, Games, Books and Manga, built once and switched without scroll jumps.
- **Banner / cover** — `babylon-banner` and `babylon-cover` code blocks render an image from a frontmatter property.
- **Add from AniList** — browse and import your personal list in one flow.
- **OAuth flow** — token-based authorization with a test connection showing your username, entry count, episodes watched, and mean score.
- **Templates** — optional `.md` body templates per preset using the preset property names as placeholders.
- **i18n** — English and Russian interfaces.

### Planned

- More providers (Steam, Google Books, OpenLibrary).
- Library view with a virtual grid, filtering, and stats.
- Steam library import and playtime sync.

## Status

Version 1.1: anime via AniList, movies/series via OMDb and games via RAWG work end to end (search, note creation from presets, form editing, two-way sync for AniList). Books and manga are registered media types without providers yet.

## Install

Copy `main.js`, `manifest.json`, and `styles.css` to `VaultFolder/.obsidian/plugins/babylon/` and enable the plugin in **Settings → Community plugins**.

For AniList setup see the [Getting Started](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Getting-Started) wiki page. For OMDb, create a free key at [omdbapi.com](https://www.omdbapi.com/apikey.aspx). For RAWG, create a free key at [rawg.io/apidocs](https://rawg.io/apidocs). Paste either key in **Settings → Babylon → API keys**.

## Usage

1. Run **Babylon: Add content** from the command palette.
2. Pick a media type (e.g. Anime or Movie) and search for a title.
3. Select a result — a note is created from the active preset and the metadata form opens.
4. Run **Babylon: Edit metadata** on any note to adjust its fields.
5. Run **Babylon: Add from AniList** to import your personal list.
6. Run **Babylon: Sync AniList** to pull changes and write local edits back.

## Development

```bash
npm install
npm run dev    # watch mode
npm run build  # production build (typecheck + esbuild)
npm run lint   # eslint
npm test       # vitest suite
```

### Project structure

```
obsidian-babylon-plugin/
├── src/
│   ├── main.ts                  # Plugin lifecycle and commands
│   ├── types.ts                 # Core types and provider interfaces
│   ├── i18n.ts                  # Translation system (en/ru)
│   ├── settings/                # Settings tab, sections, UI helpers
│   ├── fields/                  # Field registry and definitions
│   ├── presets/                 # Preset model, storage, rendering, editor
│   ├── providers/               # AniList (read + write), OMDb and RAWG adapters
│   ├── rendering/               # Banner / cover code blocks
│   ├── services/                # Note creation
│   ├── sync/                    # Two-way engine, merge, store, review modal
│   ├── ui/                      # Modals and the form editor
│   └── utils/                   # YAML, frontmatter, sanitize, fetcher, date, scroll
├── tests/                       # Vitest suite and Obsidian stub
├── styles.css
├── manifest.json
└── docs/
    ├── ROADMAP.md               # Development roadmap
    ├── SPECIFICATION.md         # Technical specification
    ├── TEMPLATE.md              # Template placeholder reference
    ├── BUGLOG.md                # Known bugs and fixes
    └── api/                     # AniList, RAWG and HowLongToBeat references
```

## Documentation

- [Getting Started](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Getting-Started) — install and first note
- [Fields Reference](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Fields-Reference) — every AniList field and its Obsidian type
- [Changelog](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Changelog) — release history
- [Roadmap](docs/ROADMAP.md)
- [Specification](docs/SPECIFICATION.md)
- [Field standard](docs/FIELD_STANDARD.md)
- [Templates](docs/TEMPLATE.md)
- [AniList API reference](docs/api/anilist.md)
- [RAWG API reference](docs/api/rawg.md)
- [HowLongToBeat reference](docs/api/hltb.md)
- [Development conventions](AGENTS.md)

## Support

- [Discussions](https://github.com/flassuu/obsidian-babylon-plugin/discussions)
- [Issues](https://github.com/flassuu/obsidian-babylon-plugin/issues)

## License

MIT