<div align="center">

# Babylon

**Build a media library inside your Obsidian vault.**

Search anime, movies, series and games. Turn the results into notes with visual presets. Keep your AniList progress in two-way sync.

![Version](https://img.shields.io/badge/version-1.0.0-8b5cf6?style=flat-square)
![Obsidian](https://img.shields.io/badge/Obsidian-1.12%2B-7c3aed?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![Status](https://img.shields.io/badge/status-active%20development-f59e0b?style=flat-square)

</div>

> [!WARNING]
> **Babylon is in active development.** Version 1.0.0 is the first public release, so features, settings and note formats may still change between versions. Found a bug, a broken edge case or a missing field? [Open an issue](https://github.com/flassuu/obsidian-babylon-plugin/issues/new/choose) — reports directly shape the next release.

Babylon turns provider metadata into ordinary Markdown notes. You pick a media type, search a provider, and get a note whose frontmatter comes from a **preset** and whose body comes from an optional Markdown template. No database, no lock-in: delete the plugin and your notes stay readable.

![Anime metadata form](preview/anime-form.png)

## Features

### Providers

- **AniList** — search anime, fetch full details, import your personal list, and sync progress in both directions.
- **OMDb** — search movies and series and pull the full IMDb-style payload (requires a free API key).
- **RAWG** — search games and fetch cover, banner, platforms, developers, stores, ESRB, Metacritic and RAWG ratings (requires a free API key).
- **HowLongToBeat** — best-effort main story, main + extra and completionist times for games; a failure never blocks note creation.
- **Books and manga** — registered media types, visible in settings as "coming soon".

### Notes built from presets

- A visual **preset editor** defines which fields a note has, their property names, order, type, formatting, sync flag and whether they appear in the metadata form.
- Any number of presets per media type, with one default; a preset can supply its own `.md` body template.
- **Formatting engine**: value maps, letter case, date formats and number scaling, applied when writing a note and when comparing it during sync.
- **Templates** use the preset's property names as `{{placeholders}}`; arrays also get a `{{property_list}}` YAML form.
- **Surgical frontmatter** updates preserve quoting, YAML arrays, comments and the note body.

### Metadata form

- A themed editor with a banner header, an overlapping cover, title and subtitle.
- Widgets per field type: text, textarea, number, date, checkbox, list, select and a rating widget with configurable scale, numeric input and clickable stars.
- Advanced AniList scores expand into individual inputs; personal tracking fields are on by default.
- Only changed fields are written back, and `Mod+Enter` saves.
- Opens after adding content (optional) and from **Babylon: Edit metadata**.

### Two-way AniList sync

- Provider-agnostic sync engine with a three-way merge: pull, push or conflict per field.
- A review modal groups changes into **apply to notes**, **write to AniList** and **conflicts**; conflicts are resolved per field.
- Local edits are written back to AniList, queued for retry and inverted through the preset formatter, so `8.6` in a note becomes `86` on AniList.
- **Custom fields** with sync enabled travel inside a managed `babylon:custom-fields` block in the AniList entry notes, so values without an API field still sync both ways.
- Per-note ignore lists, a pending write queue and a JSON merge base in `Templates/.babylon-sync.json`.
- Movie, series and game tracking is local: those providers have no tracked user list to write back to.

### Rendering and UI

- `babylon-banner` and `babylon-cover` code blocks render artwork from frontmatter in reading mode.
- Interface available in **English and Russian**.
- Native Obsidian look: Lucide icons, theme-token colours, no hardcoded hues, light and dark themes, keyboard-accessible controls and no scroll jumps.

## Supported media types

| Media type | Provider | Search | Metadata | Personal tracking | Sync |
|---|---|---|---|---|---|
| Anime | AniList | Yes | Yes | Yes | Two-way |
| Movies | OMDb | Yes | Yes | Local | — |
| Series | OMDb | Yes | Yes | Local | — |
| Games | RAWG + HowLongToBeat | Yes | Yes | Local | — |
| Books | — | Planned | — | — | — |
| Manga | — | Planned | — | — | — |

## Screenshots

### Settings, one tab per media type

<img src="preview/settings.png" alt="Babylon settings page with the general options and the Anime tab" width="620">

The settings page keeps global options on top — interface language, time format, template folder and whether the metadata form opens after creation. Below them sit tabs for Anime, Movies & Series, Games, Books and Manga. Books and Manga are visible but muted until they get a provider.

### A media tab

<img src="preview/media-types.png" alt="Anime settings tab with enabled, provider, personalization, sync, presets and output cards" width="620">

Every media tab follows the same card order: enable the type, choose the provider, then personalization and sync (Anime), presets and the output folder. Cards fold with a chevron, and every provider control uses the native dropdown and folder suggestions.

### Preset editor

<img src="preview/custom-presets.png" alt="Preset editor with a field table listing property names, API keys, types, sync and form flags" width="520">

The preset editor is the note builder. Each row is a field: drag it to change order, rename the note-facing property, pick the API key and type, toggle sync and whether the field appears in the metadata form. The template file row points at the Markdown body that is appended after the generated frontmatter.

### Anime metadata form

<img src="preview/anime-form.png" alt="Metadata form for Frieren with a banner header, cover, rating stars and personal tracking fields" width="620">

The form opens after adding a title (or from the command palette) and shows the banner, cover, title and subtitle. Personal fields get real widgets: progress, a 0–10 score with stars, status, AniList advanced scores, start and finish dates, a review and the rewatch count. Delete sits on the left, Cancel and Save on the right.

### Game metadata form

<img src="preview/game-form.png" alt="Metadata form for Half-Life 2 with a HowLongToBeat link and local game tracking fields" width="620">

Games use the same form with a game-specific field set. HowLongToBeat contributes the completion-time link, while status, score, progress, review, dates, replay count and played-on platform are tracked locally.

### Add from your AniList account

<img src="preview/anilist-import.png" alt="Add from AniList modal listing completed anime with progress and scores" width="420">

When personalization is enabled, **Babylon: Add from AniList account** browses your own list. Entries show the cover, title, status, progress and your score; selecting one creates a note with that data already filled in.

## Install

Babylon is not in the Obsidian community plugin directory yet.

### With BRAT

1. Install and enable [BRAT](https://github.com/TfTHacker/obsidian42-brat).
2. Run **BRAT: Add a beta plugin for testing**.
3. Enter `flassuu/obsidian-babylon-plugin` and confirm.
4. Enable **Babylon** in **Settings → Community plugins**.

### Manually

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/flassuu/obsidian-babylon-plugin/releases).
2. Put all three files into `<Vault>/.obsidian/plugins/babylon/`.
3. Reload Obsidian and enable **Babylon** in **Settings → Community plugins**.

### From source

```bash
git clone https://github.com/flassuu/obsidian-babylon-plugin.git
cd obsidian-babylon-plugin
npm ci
npm run build
```

Copy `main.js`, `manifest.json` and `styles.css` into `<Vault>/.obsidian/plugins/babylon/`. `npm run deploy -- --vault <path>` does the copy for you.

## Setup

Babylon works offline for notes, but providers need credentials. Anime and movies are enabled by default; turn on **Series** or **Games** in their settings tabs before they appear in **Add content**.

### AniList (anime, personal data and sync)

1. Open **Settings → Babylon → Anime** and make sure Anime is enabled.
2. Turn on **Enable personalization**, press **Authorize**, approve the access on AniList and copy the token that is shown.
3. Paste the token into the masked field and press **Test connection**. You should see your username, entry count, episodes watched and mean score.
4. Turn on **Enable sync** to unlock **Sync AniList** and per-note sync.

### OMDb (movies and series)

Create a free key at [omdbapi.com/apikey.aspx](https://www.omdbapi.com/apikey.aspx), then paste it into **Settings → Babylon → API keys → OMDb API Key**.

### RAWG (games)

Create a free key at [rawg.io/apidocs](https://rawg.io/apidocs), then paste it into **Settings → Babylon → API keys → RAWG API Key**. The HowLongToBeat switch lives in the Games tab and needs no key.

## Usage

1. Press the library ribbon icon or run **Babylon: Add content**.
2. Pick a media type, then **Search** or, for anime, **From my list**.
3. Select a result. Babylon creates the note from the active preset and opens the metadata form.
4. Use **Babylon: Edit metadata** on any trackable note to change its fields later.
5. Run **Babylon: Sync AniList** to review pulls, pushes and conflicts for all enabled media types, or **Babylon: Sync this note** for a single note.

| Command | What it does |
|---|---|
| Babylon: Add content | Pick a media type and search a provider |
| Babylon: Add from AniList account | Import an entry from your AniList list |
| Babylon: Edit metadata | Open the metadata form for the active note |
| Babylon: Sync AniList | Review and apply sync changes for all enabled types |
| Babylon: Sync this note | Sync only the active note |

## Presets and templates

Presets are stored per media type in `{template folder}/{mediaType}.preset.json`, for example `Templates/anime.preset.json`. The plugin generates a sensible preset on first use, so you can start immediately and customize later.

- **Fields** — property name, API key, type, sync and "show in form" flag.
- **Formatting** — value map, case, date format and number scale.
- **Body** — an optional Markdown template per preset. `{{title}}` inserts a formatted value, `{{genres}}` joins a list and `{{genres_list}}` writes YAML list items.
- **Core fields** such as title, cover and banner stay in every preset.

Frontmatter property names follow [docs/FIELD_STANDARD.md](docs/FIELD_STANDARD.md). Existing presets keep their saved names, so renaming the standard never breaks old notes.

## Banner and cover blocks

A note with `banner` and `cover` properties can render its artwork in reading mode:

````markdown
```babylon-banner
```

```babylon-cover
```
````

The blocks read the conventional properties (`banner`, legacy `bannerImage`; `cover`, `poster`, `thumbnail`, `image`). Put a property name inside the block to point at a custom one.

## Sync model

Sync is review-first and never overwrites silently:

- every field is compared as **base / local / remote**;
- a provider-only change becomes a pull, a note-only change becomes a push, and a change on both sides becomes a conflict;
- pushes go into a retryable queue and are written through the provider's write adapter;
- notes are updated surgically, keeping YAML formatting and the body intact;
- per-note ignore lists can exclude noisy fields.

Only AniList offers a writable list today. Movies, series and games have local personal fields and do not sync.

## Data and privacy

- Notes and templates are plain Markdown and JSON in your vault.
- API keys and the AniList token are stored locally in the plugin's `data.json`.
- Babylon collects no telemetry. Network requests go only to the selected providers (AniList, OMDb, RAWG, HowLongToBeat).
- Removing the plugin leaves the notes, presets and templates readable.

## Development

```bash
npm install
npm run dev      # watch build
npm run build    # typecheck + production esbuild
npm run lint     # eslint
npm test         # vitest suite
```

Requirements: Node.js 20 or newer. The plugin is TypeScript with strict mode, bundled by esbuild into a single CommonJS `main.js`.

### Project structure

```text
src/
  main.ts                 plugin lifecycle, commands, sync orchestration
  types.ts                shared types and provider interfaces
  i18n.ts                 English and Russian strings
  providers/              AniList, OMDb, RAWG, HowLongToBeat, registry
  presets/                preset model, storage, formatting, editor
  fields/                 field registry and per-media definitions
  sync/                   merge engine, store, queue, notes bridge, review modal
  ui/                     add-content modals and the metadata form
  settings/               tabbed settings page and UI helpers
  rendering/              banner and cover code blocks
  services/               note creation
  utils/                  YAML, frontmatter, dates, sanitising, scrolling
tests/                    Vitest suite with an Obsidian stub
styles.css                plugin styles
docs/                     specification, roadmap, changelog, field standard
preview/                  README screenshots
```

## Documentation

- [Specification](docs/SPECIFICATION.md) — architecture, sync model, providers and settings
- [Field standard](docs/FIELD_STANDARD.md) — every frontmatter property and its API key
- [Templates](docs/TEMPLATE.md) — placeholder syntax and examples
- [Roadmap](docs/ROADMAP.md) — what shipped and what comes next
- [Changelog](docs/CHANGELOG.md) — release history
- [Bug log](docs/BUGLOG.md) — investigated bugs and prevention notes
- API references: [AniList](docs/api/anilist.md), [RAWG](docs/api/rawg.md), [HowLongToBeat](docs/api/hltb.md)
- [Development conventions](AGENTS.md)

## Support

Babylon is maintained in the open. Bug reports, provider suggestions and field requests are welcome.

- [Report a bug](https://github.com/flassuu/obsidian-babylon-plugin/issues/new/choose)
- [Ask a question or share a setup](https://github.com/flassuu/obsidian-babylon-plugin/discussions)
- [Roadmap and planned providers](docs/ROADMAP.md)

When reporting a problem, include the plugin version, Obsidian version, platform, the exact steps and any console errors. Do not paste API keys or AniList tokens.

## License

[MIT](LICENSE) © flassuu
