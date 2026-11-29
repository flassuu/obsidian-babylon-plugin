# Babylon

**Babylon** is an Obsidian plugin that builds a media library inside your vault. It searches AniList, creates notes from visual presets, and syncs your progress one way into frontmatter.

## Features

### Implemented

- **AniList provider** — search anime, fetch full details, and add notes from a preset.
- **OMDb provider** — search and add movies and series (API key required).
- **Preset system** — a visual note builder: define which fields a note has, their names, order, formatting, and sync behavior without editing templates by hand.
- **One-way sync** — pull AniList progress, scores, dates and notes into frontmatter with a batch review modal, per-note ignore lists, and surgical updates that preserve quoting, arrays, and comments.
- **Add from AniList** — browse and import your personal list in one flow.
- **OAuth flow** — token-based authorization with a test connection showing your username, entry count, episodes watched, and mean score.
- **Templates** — optional `.md` body templates per preset using the preset property names as placeholders.
- **i18n** — English and Russian interfaces.

### Planned

- More providers (RAWG, Steam, Google Books, OpenLibrary).
- Library view with a virtual grid, filtering, and stats.
- Steam library import and playtime sync.

## Status

Version 1.0: anime via AniList and movies/series via OMDb work end to end (search, note creation from presets, one-way sync). Games and books are registered media types without providers yet.

## Install

Copy `main.js`, `manifest.json`, and `styles.css` to `VaultFolder/.obsidian/plugins/babylon/` and enable the plugin in **Settings → Community plugins**.

For AniList setup see the [Getting Started](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Getting-Started) wiki page. For OMDb, create a free key at [omdbapi.com](https://www.omdbapi.com/apikey.aspx) and paste it in **Settings → Babylon → API keys**.

## Usage

1. Run **Babylon: Add content** from the command palette.
2. Pick a media type (e.g. Anime or Movie) and search for a title.
3. Select a result — a note is created from the active preset.
4. Run **Babylon: Add from AniList** to import your personal list.
5. Run **Babylon: Sync** to pull changes into your notes.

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
│   ├── providers/               # AniList and OMDb adapters
│   ├── services/                # Note creation
│   ├── sync/                    # Sync engine and review modal
│   ├── ui/                      # Modals
│   └── utils/                   # YAML, sanitize, fetcher, date, scroll
├── tests/                       # Vitest suite and Obsidian stub
├── styles.css
├── manifest.json
└── docs/
    ├── ROADMAP.md               # Development roadmap
    ├── SPECIFICATION.md         # Technical specification
    ├── TEMPLATE.md              # Template placeholder reference
    ├── BUGLOG.md                # Known bugs and fixes
    └── api/anilist.md           # AniList GraphQL API reference
```

## Documentation

- [Getting Started](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Getting-Started) — install and first note
- [Fields Reference](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Fields-Reference) — every AniList field and its Obsidian type
- [Changelog](https://github.com/flassuu/obsidian-babylon-plugin/wiki/Changelog) — release history
- [Roadmap](docs/ROADMAP.md)
- [Specification](docs/SPECIFICATION.md)
- [Templates](docs/TEMPLATE.md)
- [AniList API reference](docs/api/anilist.md)
- [Development conventions](AGENTS.md)

## Support

- [Discussions](https://github.com/flassuu/obsidian-babylon-plugin/discussions)
- [Issues](https://github.com/flassuu/obsidian-babylon-plugin/issues)

## License

MIT