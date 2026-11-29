# Babylon — Technical Specification

> **Version:** 1.0.0
> **Last updated:** 2026-11-29
> **Platform:** Obsidian 1.12+ (cross-platform, desktop-focused)
> **ID:** `babylon`
> **Language:** TypeScript (strict), bundled via esbuild → CJS → `main.js`
> **Goal:** build a media library inside the vault: search a provider, create a
> note from a visual preset, and keep selected fields in sync.

---

## 1. Overview

Babylon turns provider metadata into ordinary Markdown notes:

```
provider search → MediaDetails → preset → frontmatter + template body → note
                                                    ↑
                              provider list sync → SyncEngine (one way)
```

Design rules:

- **Presets are the only note-building pipeline.** There is no parallel template
  mode, no field-map sidecar and no legacy field selector.
- **The vault owns the data.** Everything is plain Markdown and JSON; deleting
  the plugin leaves the notes readable.
- **Sync is one way.** Providers are read-only; Babylon never writes back.
- **Providers are plugged in, not special-cased.** The core does not know about
  AniList or OMDb.

---

## 2. Architecture

```
src/
├── main.ts                 # lifecycle, commands, sync orchestration
├── types.ts                # core types + provider interfaces
├── i18n.ts                 # EN/RU strings and tr()
├── fields/
│   ├── FieldRegistry.ts    # registry keyed by media type
│   ├── index.ts            # initFields() registration
│   └── definitions/        # anime.ts, video.ts
├── presets/
│   ├── types.ts            # preset model + advanced-score helpers
│   ├── PresetStore.ts      # JSON sidecars in the vault
│   ├── PresetFieldFactory.ts
│   ├── PresetFormatter.ts  # formatting engine (pure)
│   ├── PresetFrontmatter.ts
│   ├── PresetTemplate.ts   # body aliases + default body
│   └── ui/                 # PresetManagerModal, PresetPickerModal
├── providers/
│   ├── registry.ts
│   ├── anilist.ts          # AniList GraphQL (anime)
│   ├── anilistListSync.ts  # AniList list-sync capability
│   └── omdb.ts             # OMDb REST (movie, series)
├── services/
│   └── ContentService.ts   # note creation, duplicate handling, auto-open
├── sync/
│   ├── SyncEngine.ts       # scan → compare → changes
│   ├── NoteIgnoreStore.ts  # per-note ignored fields
│   ├── types.ts            # change/result shapes
│   └── ui/SyncReviewModal.ts
├── settings/
│   ├── SettingsTab.ts
│   ├── defaults.ts         # defaults + legacy migration
│   ├── sections/           # general, media, anime, api
│   └── ui/                 # collapsible groups, folder picker
├── ui/modals/              # add content, add from list, confirm
└── utils/                  # yaml, sanitize, fetcher, date, scroll
```

---

## 3. Core types (`src/types.ts`)

```ts
type MediaType = 'anime' | 'movie' | 'series' | 'game' | 'book';

type ProviderId =
  | 'anilist' | 'omdb' | 'steam' | 'rawg'
  | 'howlongtobeat' | 'openlibrary' | 'googlebooks';

interface SearchResult {
  provider: ProviderId;
  sourceId: string;
  title: string;
  year: number | null;
  subtitle: string | null;   // usually the format/type
  cover: string | null;
  raw: unknown;              // provider payload for fetchDetails
}

interface MediaDetails {
  title: string;
  originalTitle: string | null;
  year: number | null;
  description: string | null;
  cover: string | null;
  genres: string[];
  studios: string[];
  averageScore: number | null;
  siteUrl: string | null;
  format: string | null;
  episodes: number | null;
  sourceId: string;          // canonical id used in filenames and sync
  provider: ProviderId;
  [key: string]: unknown;    // provider-specific fields, see the field registry
}
```

`RemoteEntryValues`/`RemoteDataMap` are the flattened list of the user's own
tracked entries, keyed by `sourceId`, used by the sync engine.

---

## 4. Providers

### 4.1 Interface

```ts
interface ContentProvider {
  id: ProviderId;
  mediaTypes: MediaType[];
  requiresKey: boolean;
  search(query: string, mediaType?: MediaType): Promise<SearchResult[]>;
  fetchDetails(sourceId: string, raw?: unknown): Promise<MediaDetails | null>;
  isConfigured?(): boolean;          // false blocks the search command
  listSync?: ListSyncAdapter;        // providers that sync a personal list
}

interface ListSyncAdapter {
  isConfigured(settings: BabylonSettings): boolean;
  fetchAll(app: App, settings): Promise<RemoteDataMap>;
  fetchSingle(app: App, settings, sourceId: string): Promise<RemoteDataMap>;
}
```

- `ProviderRegistry` maps providers by id and by media type (`forTypeAll()` lists
  every provider that serves a type, for the settings picker).
- `media.search` is given the media type so one provider can serve several
  types with different endpoints (OMDb `type=movie|series`).

### 4.2 AniList (`anime`)

- GraphQL at `https://graphql.anilist.co`.
- The detail query is assembled from the active preset's `apiKey`s plus a fixed
  core fragment. A single invalid field triggers a retry that drops the field
  (`badFieldKeys`) instead of failing the whole query.
- Personal data lives in `mediaListEntry` and is flattened into `MediaDetails`
  (`progress`, `score`, `myStatus`, `startedAt`, `completedAt`, `notes`,
  `repeat`, `progressVolumes`, `advancedScores`, plus `advancedScore_<camel>`).
- `listSync` reads `MediaListCollection` (all) or `Media.mediaListEntry`
  (single) and flattens entries for sync.
- Authentication: OAuth implicit flow. The user pastes a token; it is verified
  with the `Viewer` query.
- Required fields are kept in `always` (title, year, cover, genres, …), so the
  core note is complete even with an empty custom selection.

### 4.3 OMDb (`movie`, `series`)

- REST at `https://www.omdbapi.com/`, API key in settings (`apiKeys.omdb`).
- Search: `?s=<query>&type=movie|series`; results map `imdbID` → `sourceId`.
- Details: `?i=<imdbID>&plot=full`; the flat response is normalized by
  `buildOmdbDetails()` into `MediaDetails` plus provider fields:
  `released`, `rated`, `runtime` (minutes), `director`, `writer`, `actors`,
  `language`, `country`, `awards`, `production`, `website`, `boxOffice`,
  `seasons`, `imdbRating`, `imdbVotes`, `metascore`, `ratings`.
- `N/A` values become `null` or `[]`; years are parsed from `"2008–2013"`.
- No list sync (OMDb has no user list).

---

## 5. Field registry

`FieldDefinition` describes every value a note can contain:

```ts
interface FieldDefinition {
  key: string;               // canonical id (usually the API key)
  labelKey: string;          // i18n label
  category: string;          // category id in the media field set
  type: 'string' | 'number' | 'array' | 'date' | 'boolean' | 'object';
  format?: ObsidianFormat;   // text | number | checkbox | date | datetime | list
  personal: boolean;         // requires the user's own account
  advanced?: boolean;        // hidden from the picker, still usable
  provider?: ProviderId;
  graphql: string;           // GraphQL fragment ('' for REST providers)
  always?: boolean;          // kept in a fresh preset
  descriptionKey?: string;
}
```

`initFields()` registers:

| Media type | Categories | Fields |
|---|---|---|
| `anime` | identity, info, ratings, technical, personal | ~50 AniList fields |
| `movie`, `series` | info, technical, ratings | ~22 OMDb fields |

Notes:

- `graphql: ''` means “derived or REST field”; the AniList provider skips those
  when building its query and fills them from other fields or the REST payload.
- `always` fields are always included in a generated preset and therefore in
  every new note.

---

## 6. Presets

### 6.1 Model

```ts
interface PresetField {
  id: string;
  apiKey: string;     // FieldDefinition.key, a flat details key, or advancedScores.<sub>
  property: string;   // frontmatter name == template alias
  type: PresetFieldType;
  order: number;
  sync: boolean;
  format?: FieldFormat;
}

interface FieldFormat {
  case?: 'none' | 'lower' | 'upper' | 'capitalize' | 'title';
  valueMap?: Record<string, string>;      // PLANNING → Planning
  dateFormat?: 'YYYY-MM-DD' | 'DD.MM.YYYY' | 'YYYY/MM/DD' | 'D MMM YYYY';
  number?: { scaleFrom?: number; scaleTo?: number; round?: number };
}

interface MediaPreset {
  name: string;
  isDefault: boolean;
  fields: PresetField[];
  template?: string;  // optional body template, falls back to the media template
}

interface PresetCollection {
  version: 1;
  mediaType: MediaType;
  presets: MediaPreset[];
}
```

Storage: `{templateFolder}/{mediaType}.preset.json` (e.g.
`Templates/movie.preset.json`). Exactly one preset can be the default.

### 6.2 Formatting

`PresetFormatter.apply(value, format)` is pure and applies, in order:

1. `valueMap` — exact match, misses pass through;
2. `case` — lower/upper/capitalize/title;
3. `dateFormat` — Date, `{year,month,day}` or ISO string;
4. `number` — multiply by `scaleTo / scaleFrom`, round.

The same formatter runs when writing frontmatter **and** when normalizing the
remote value before a sync comparison, so `score: 86` (AniList 100-scale) can be
stored and compared as `8.6`.

### 6.3 Note creation (hybrid)

```
active preset resolved (default → only → picker)
frontmatter = buildFrontmatter(details, preset)
body        = preset.template || mediaType.templatePath
              ? renderPresetBody(file)
              : renderPresetBodyText(defaultBodyTemplate(preset))
note        = --- \n {frontmatter} \n --- \n {body}
```

- `buildFrontmatter` writes fields in `order`, omits empty scalars and object
  fields, and writes arrays as YAML block lists.
- `renderPresetBody` replaces `{{property}}` with the formatted value, plus the
  `apiKey` as a secondary alias; arrays get `{{property}}` (comma joined) and
  `{{property_list}}` (YAML list). Unknown placeholders are left as-is.
- If a media type has no preset, `ContentService` generates one from the field
  registry (and a readable default body) on first use.

### 6.4 Editor

`PresetManagerModal` has two views:

- **List**: default flag, name, field count, template path; create/edit/
  duplicate/delete/set-default.
- **Editor**: preset name, template picker (+ create file), and a field table
  (`Row`, `Property`, `API key`, `Type`, `Sync`, `Actions`). Formatting lives in
  an expandable block per row. Field-level interactions re-render only the inner
  list through `preserveReRenderState`.

Validation: preset name required and unique, `property`/`apiKey` non-empty,
`property` unique.

---

## 7. Note creation service

`ContentService.createNote(type, details, settings)`:

1. resolve the media settings and filename
   `${sanitizeFilename(title)} - ${sourceId}.md`;
2. ensure the output folder;
3. if the file exists, confirm overwrite;
4. resolve the preset (auto-generate when missing);
5. build frontmatter + body and create/update the file;
6. notify and open the note.

---

## 8. Sync (one way)

Goal: pull changes from the provider's list into frontmatter, never write back.

### 8.1 Flow

```
main.runSync()
  for each enabled media type with a listSync provider:
      verify adapter.isConfigured(settings)
      remote = adapter.fetchAll(app, settings)
      result = SyncEngine.syncAll(type, remote)
  merge changes → SyncReviewModal
```

Single-note sync resolves the media type from the note's folder and the source
id from frontmatter (`sourceId`), falling back to the ` - <id>.md` filename.

### 8.2 SyncEngine

- Targets = active preset fields with `sync: true`, mapped to
  `{ apiKey: remoteKeyFor(apiKey), property, type, format }`.
- No preset → no targets (there is no field-map fallback anymore).
- For each note in the media folder (matched by `sourceId`):
  - read frontmatter;
  - skip fields ignored for this note (`NoteIgnoreStore`);
  - `remoteFormatted = PresetFormatter.apply(remoteValue, format)`;
  - coerce both sides by type (`number`, `boolean`, `date`, else string);
  - compare (numbers with 0.01 tolerance, strings case-insensitively);
  - collect changed fields.
- `advancedScores` (legacy object field) expands into sub-field changes; preset
  sub-fields use `apiKey = advancedScores.<Name>` and resolve via
  `detailsKeyFor()` / `remoteKeyFor()`.
- `applyChanges` writes only changed properties via
  `applySurgicalFrontmatterUpdates`: it rewrites matching top-level keys, appends
  new ones, keeps comments, arrays, quoting and the body intact, and sets
  `lastSyncAt`. A renamed property removes the old key when it was present.
- Per-note ignores live in settings (`noteIgnoreOverrides`) and can be cleared
  from the sync group.

---

## 9. Settings

```ts
interface BabylonSettings {
  language: 'en' | 'ru';
  dateFormat: string;
  templateFolder: string;
  apiKeys: { omdb; rawg; googlebooks; steam };
  anilistAuth: { personalizationEnabled; accessToken };
  sync: { enabled; syncOnStartup };
  noteIgnoreOverrides: Record<string, string[]>;
  media: Partial<Record<MediaType, MediaTypeSettings>>;
}

interface MediaTypeSettings {
  enabled: boolean;
  folder: string;
  provider: ProviderId | null;
  templatePath: string;
}
```

- Anime has a dedicated section (provider, personalization, sync, presets,
  output folder).
- Movie/series/game/book use a generic section: provider picker (when any
  provider serves the type), output folder, optional template.
- Groups are collapsible; toggles in headers drive the open state.

### 9.1 Migration

On load, `collectLegacyFieldSelection()` gathers the removed
`selectedFields`/`customFieldNames`/custom field lists. If there is no preset
yet, they are converted into a default preset (`buildPresetFromSelection`).
`migrateSettings()` also carries the old `anilistSync` toggles over and removes
the legacy keys so they are not written back.

---

## 10. UI contract

All UI follows the `obsidian-native-ui` skill:

- no `this.display()` from change/click handlers — update the affected subtree;
- interactive actions are `<button type="button">`, not anchors/divs;
- icons come from Lucide via `setIcon()`; no emoji or Unicode signifiers;
- colours, borders, radii and motion come from `--babylon-*` tokens on
  `.babylon-scope`;
- collapsible headers expose `aria-expanded` and keyboard activation;
- heavy updates preserve scroll/focus (`preserveReRenderState`).

---

## 11. i18n

- Single `tr(key, vars?)` lookup over `translations.en` / `translations.ru`.
- `translations` is exported for tests.
- The test suite asserts EN/RU key parity, no empty strings, and identical
  placeholders in both languages.

---

## 12. Testing

- `vitest` with a stubbed `obsidian` module (`tests/mocks/obsidian.ts`).
- `npm test` runs the suite; `npm run test:watch` for development.
- Covered: preset formatting/frontmatter/body, YAML helpers, sync comparison
  and application, legacy migration, OMDb mapping, i18n parity.
- `tsc` type-checks `src/`, `tests/` and `vitest.config.ts`.

---

## 13. Release and versioning

Semantic versioning for the plugin artifact; the roadmap may group work into
stages but those numbers are not versions.

- `manifest.json` / `versions.json` carry the release version.
- `npm run build` → typecheck + esbuild → `main.js`.
- `npm run deploy -- --vault <path>` copies `main.js`, `styles.css`,
  `manifest.json` into `<vault>/.obsidian/plugins/babylon` (symlinked plugin
  folders are recognised and skipped).
- `docs/CHANGELOG.md` follows Keep a Changelog.

---

## 14. Out of scope for 1.0

- Additional providers (RAWG, Steam, Google Books, OpenLibrary, HLTB).
- Steam library import and playtime sync.
- Library view widgets and statistics.
- Write-back to providers (two-way sync).
- AI tagging, shared cards, public web widget.
