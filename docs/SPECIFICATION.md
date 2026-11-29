# Babylon — Technical Specification

> **Version:** 1.1.0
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
│   ├── PresetFormatter.ts  # formatting engine (pure) + invert()
│   ├── PresetFrontmatter.ts
│   ├── PresetTemplate.ts   # body aliases + default body
│   └── ui/                 # PresetManagerModal, PresetPickerModal
├── providers/
│   ├── registry.ts
│   ├── anilist.ts          # AniList GraphQL (anime)
│   ├── anilistListSync.ts  # AniList list-sync capability
│   ├── anilistListWrite.ts # AniList write-back (two-way sync)
│   └── omdb.ts             # OMDb REST (movie, series)
├── rendering/
│   └── images.ts           # banner/cover code blocks + resolver
├── services/
│   └── ContentService.ts   # note creation, duplicate handling, auto-open
├── sync/
│   ├── SyncEngine.ts       # scan → merge → changes/pushes/conflicts
│   ├── SyncStore.ts        # merge base + pending write queue (JSON sidecar)
│   ├── merge.ts            # pure three-way merge decisions
│   ├── NoteIgnoreStore.ts  # per-note ignored fields
│   ├── types.ts            # change/result shapes
│   └── ui/SyncReviewModal.ts
├── settings/
│   ├── SettingsTab.ts
│   ├── defaults.ts         # defaults + legacy migration
│   ├── sections/           # general, media, anime, api
│   └── ui/                 # tabs, collapsible groups, folder picker
├── ui/
│   ├── form/               # MediaFormModal, schema, rating widgets
│   └── modals/             # add content, add from list, confirm
└── utils/                  # yaml, frontmatter, sanitize, fetcher, date, scroll
```

---

## 3. Core types (`src/types.ts`)

```ts
type MediaType = 'anime' | 'manga' | 'movie' | 'series' | 'game' | 'book';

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
  listWrite?: ListWriteAdapter;      // providers that accept write-back
}

interface ListSyncAdapter {
  isConfigured(settings: BabylonSettings): boolean;
  fetchAll(app: App, settings): Promise<RemoteDataMap>;
  fetchSingle(app: App, settings, sourceId: string): Promise<RemoteDataMap>;
}

// optional write-back capability used by two-way sync (AniList today)
interface ListWriteAdapter {
  isConfigured(settings: BabylonSettings): boolean;
  saveEntry(app: App, settings, sourceId: string, values: RemoteEntryValues): Promise<void>;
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

### 4.4 AniList write-back (`listWrite`)

- `anilistListWrite` implements `SaveMediaListEntry` with `status`, `score`,
  `progress`, `progressVolumes`, `repeat`, `notes`, `startedAt` and
  `completedAt`.
- Values arrive in the flat remote shape; `buildSaveVariables` maps them to
  GraphQL variables, validates the status enum and parses `YYYY-MM-DD` into a
  fuzzy date.
- Score/write values are produced with `PresetFormatter.invert`, so a local
  `8.6` (from an AniList `86`) is written back as `86`.
- Advanced scores are intentionally not written: AniList stores them as an
  ordered array whose order is per user.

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
  widget?: FieldWidget;      // form control: auto | text | textarea | rating | select | list | date | checkbox
  rating?: RatingConfig;     // scale, step and star/number style
  options?: string[];        // fixed choices for a select widget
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
| `movie`, `series` | info, technical, ratings, personal | ~29 OMDb fields + local tracking |

Notes:

- `graphql: ''` means “derived or REST field”; the AniList provider skips those
  when building its query and fills them from other fields or the REST payload.
- `always` fields are always included in a generated preset and therefore in
  every new note.
- `widget`/`rating` drive the form editor. Movie and series add local personal
  fields (`myStatus`, `score`, `progress`, `review`, `startedAt`, `completedAt`,
  `repeat`); OMDb has no user list, so these are never written back.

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
  widget?: FieldWidget;   // form editor control; unset = auto
  rating?: RatingConfig;  // scale/step/style for the rating widget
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

### 7.1 Form editor (`ui/form/`)

- `MediaFormModal` opens after content is added and from the `Edit metadata`
  command on an open note.
- `buildFormSchema(mediaType, preset, frontmatter)` is pure and testable:
  it resolves a widget per preset field from `field.widget`/`def.widget`, or by
  value type, and reads values by property, then apiKey, then case-insensitively.
- Widgets: text, textarea, number, date, checkbox, comma list, select and
  rating. The rating widget has a configurable scale, a numeric input and
  clickable stars.
- Only fields whose value changed are written back, surgically, so untouched
  lists and quoting keep their original form.
- Saving calls `plugin.pushFormChanges(...)`; for AniList it enqueues an inverted
  write through the two-way sync queue.
- The header shows the note's banner, cover, title and subtitle.

---

## 8. Sync (two-way)

Sync now reconciles three values per field — `base`, `local`, `remote` — and can
write back to AniList. OMDb has no user list, so movie/series never sync.

### 8.1 Flow

```
main.runSync()
  SyncEngine.flushQueue()                        # push pending writes first
  for each enabled media type with a listSync provider:
      verify adapter.isConfigured(settings)
      remote = adapter.fetchAll(app, settings)
      result = SyncEngine.syncAll(type, remote)   # pull / push / conflict
  SyncReviewModal(changes, pushes, conflicts)
```

Single-note sync resolves the media type from the note's folder and the source
id from frontmatter (`sourceId`), falling back to the ` - <id>.md` filename.

### 8.2 SyncEngine

- Targets = active preset fields with `sync: true`, mapped to
  `{ apiKey: remoteKeyFor(apiKey), property, type, format }`.
- No preset → no targets (there is no field-map fallback anymore).
- For each note in the media folder (matched by `sourceId`):
  - read frontmatter and the merge base from `SyncStore`;
  - skip fields ignored for this note (`NoteIgnoreStore`);
  - `remoteFormatted = PresetFormatter.apply(remoteValue, format)`;
  - coerce `base`/`local`/`remote` by type (`number`, `boolean`, `date`, else
    string);
  - `mergeField(base, local, remote, type)` returns:
    - `equal` — record the remote value as the new base;
    - `pull` — provider changed, note did not (`changes`);
    - `push` — note changed, provider did not (`pushes`);
    - `conflict` — both changed.
- Per-note ignores live in settings (`noteIgnoreOverrides`).

### 8.3 Three-way merge (`sync/merge.ts`)

```
base undefined → pull   (first sync; provider is authoritative)
local == remote → equal
local == base, remote != base → pull
remote == base, local != base → push
both differ → conflict
```

Numbers compare with a 0.01 tolerance, strings case-insensitively. The merge
base is stored in the note's formatted value space, so the same scale is
compared on both sides.

### 8.4 SyncStore (base + queue)

`{templateFolder}/.babylon-sync.json`:

```json
{
  "version": 1,
  "base": { "anime": { "21": { "progress": 1050, "score": 8.6 } } },
  "queue": [
    { "mediaType": "anime", "sourceId": "21",
      "values": { "progress": 1050 }, "updatedAt": "...", "attempts": 0 }
  ]
}
```

- `updateBase` merges the new base values per note.
- `enqueue` merges pending writes per note; `markFailed` increments attempts and
  records the error; `remove` clears a flushed entry.
- `flushQueue` pushes each pending entry through `listWrite.saveEntry`, then
  records the note's local values as the new base and clears the entry.
- Writes are inverted with `PresetFormatter.invert` so an `8.6` note value is
  sent to AniList as `86`.

### 8.5 Applying

- `applyChanges` writes only pulled properties via
  `applySurgicalFrontmatterUpdates` (utils/frontmatter): it rewrites matching
  top-level keys, appends new ones, keeps comments, arrays, quoting and the body
  intact, sets `lastSyncAt`, and records the new base.
- `applyPushes` enqueues the selected local values and flushes the queue.
- The review modal shows three sections: apply to notes, write to AniList, and
  conflicts. A conflict is resolved per field (`Keep note` → push,
  `Take AniList` → pull).

---

## 8.6 Banner and cover

- `rendering/images.ts` resolves an image URL from frontmatter
  (`bannerImage`/`banner`, `cover`/`poster`, or an explicit property).
- The `babylon-banner` and `babylon-cover` code blocks render the image in
  reading mode; the form header uses the same resolver.
- Everything is CSS-token driven and adapts to light/dark themes.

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

- Settings puts a standalone General block (language, date format, template
  folder, API keys) above a single-row browser-style tab bar
  (`SettingsTab` + `settings/ui/Tabs.ts`) for Anime, Movies & Series, Games,
  Books and Manga.
- All panels are built once; switching tabs toggles a class, so scroll, focus
  and inner form state survive.
- Movies & Series share one tab with two sub-groups, each with its own provider,
  output folder, template and presets.
- Games, Books and Manga are muted, non-clickable tabs with a "coming soon"
  tooltip; their panels stay unreachable.
- Inside a panel, groups are collapsible; toggles in headers drive the open state.
- Folder and template fields use Obsidian's native folder/file suggestions
  (`AbstractInputSuggest`); secrets (the OMDb key and the AniList token) are
  password-masked with an eye reveal button (`settings/ui/SecretInput.ts`).
- Each media type has an "Output" group holding its folder and body template;
  provider and presets are separate groups above/below it.
- Group headers carry a Lucide icon and follow one layout: icon + title, a muted
  description, and the primary control on the right (toggle/dropdown/button).
- Foldable groups render a chevron that rotates when open; provider, output and
  presets are cards, so the provider row never floats without a background.
- One fold rule: media-type headers (Anime, Movie, Series) and the
  Personalization/Sync cards show a right-aligned chevron and expand only while
  enabled; disabling hides the chevron and folds the card. Presets and Output are
  always foldable; a single-control row (Provider) does not fold. The chevron
  sits in the control area, vertically on the title line.
- The active tab is outlined with the accent colour and its icon is accented.
- Global API keys live at the bottom of the settings page, below the tabs.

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
- Covered: preset formatting/frontmatter/body, `PresetFormatter.invert`, YAML
  helpers, sync comparison and application, three-way merge decisions, the sync
  store (base + queue), push-value mapping (`buildSaveVariables`), the form
  schema, image resolution, legacy migration, OMDb mapping and i18n parity.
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

## 14. Out of scope for 1.1

- Additional providers (RAWG, Steam, Google Books, OpenLibrary, HLTB).
- Steam library import and playtime sync.
- Library view widgets and statistics.
- Write-back for providers other than AniList.
- Advanced-score write-back (AniList stores them as a per-user ordered array).
- AI tagging, shared cards, public web widget.
