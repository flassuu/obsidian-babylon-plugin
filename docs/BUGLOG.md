# Babylon — Bug Log

## [fixed] Placeholders not replaced due to a single invalid GraphQL field

### Symptom

User picks fields in settings → creates a note → placeholders like `{{bannerImage}}`, `{{synonyms}}`, `{{nextAiringEpisode}}` remain unreplaced. Console shows: `fetchDetails failed, falling back to list data Error: HTTP 400`.

### Root cause (3 levels)

1. **Deleted field still in user settings.**  
   Field `trendingAmount` was removed from `src/fields/definitions/anime.ts` (field definitions), but the user still has it saved in Obsidian `data.json` → `requestedFields`.

2. **No field definition found → name goes into GraphQL "as-is".**  
   `getSelectedGraphQLFragments()` finds no `def` for `trendingAmount`, falls into the `else if (!def)` branch, and pushes raw `trendingAmount` as a query fragment. AniList has no such field.

3. **GraphQL: one invalid field kills the entire response.**  
   AniList returns HTTP 400 with `"data": null`. `fetchDetails` sees `null` → returns `null`. The code falls back to `raw` search data, which only has basic fields (`title`, `year`, `cover`, `format`, `id`). All extended fields (`bannerImage`, `synonyms`, `nextAiringEpisode`, etc.) are absent → placeholders stay unreplaced.

### Why some fields "always work"

`title`, `year`, `description`, `cover`, `episodes` etc. come not from GraphQL (which failed), but from `raw` — the search-result data that already carried them. So it appeared to the user that "some fields arrive, others don't."

### Solution

**1. Remove the field** — drop `trendingAmount` from field definitions, extraKeys, i18n.  
**2. Retry mechanism** — when a GraphQL query fails with `Cannot query field "X" on type "Media"`, automatically:

- Parse the field name from the error.
- Search `requestedFields` for the key that maps to that name.
- Add the key to `badFieldKeys: Set<string>`.
- Rebuild the query without that key and retry (up to 3 attempts).

**3. Split logic** — `fetchDetails` → `queryDetails` (query only) + `buildDetails` (parse only), so the retry doesn't duplicate code.

**4. Filter in `buildDetails`** — skip keys present in `badFieldKeys` when copying fields.

**5. Reset `badFieldKeys`** in `setRequestedFields` — errors live only within a single call.

### Bugs discovered along the way

- **Regex didn't account for JSON-escaped quotes.**  
  Error from `fetchJson()`: `"HTTP 400: {...,\"message\":\"Cannot query field \\\"trendingAmount\\\"...\"}"`.  
  In the Error string: `Cannot query field \"trendingAmount\" on type \"Media\"`.  
  Regex `/Cannot query field "([^"]+)" on type "Media"/` looked for `"trendingAmount"` (plain quotes), but the string had `\"trendingAmount\"` (escaped). Fixed to `/Cannot query field ["\\]+(\w+)["\\]+ on type/`.

- **Array index `[0]` in strict TS is `string | undefined`.**  
  `def.graphql.split(/[\s(]/)[0]` returns `string | undefined`, not assignable to `string | null`. Added `?? null`.

- **`fetchJson` throws two types of errors:**  
  (a) HTTP status >= 400 — `Error("HTTP NNN: <raw body>")` — contains JSON with escaped quotes.  
  (b) GraphQL errors with 200 status — `Error(errors[0].message)` — plain text, quotes already parsed.  
  Both are covered by the new regex.

### How to prevent recurrence

- When loading `requestedFields` from settings, validate keys against field definitions and drop dead ones.
- Add a preflight check: send a minimal query with a single field `query { Media(id: 1) { <field> } }` when adding a new field in the UI.
- In `getSelectedGraphQLFragments` for `!def` fields, either validate first or rely on retry (already done).

## [fixed] UI scrolls back to the top on every re-render in menus/modals

### Symptom

Opening any re-rendering modal (Preset editor, Field map editor, Sync review) and pressing the ✕ remove button, expanding/collapsing a row, moving a field, or typing a filter — the whole list jumps back to the top. The same happened in the main settings tab on `display()`.

### Root cause

Modals rebuild their whole body via `contentEl.empty()` + re-render on every small interaction (e.g. `PresetManagerModal.render()` after remove/move/expand). The inner scrollable list (`.babylon-preset-list`, `.babylon-field-map-list`, `.babylon-list-container`) is destroyed and recreated, resetting `scrollTop` to 0.

### Solution

Shared helper `src/utils/scroll.ts` → `preserveReRenderState(container, render, scrollerSelector?)`:

1. Before rendering, snapshot:
   - scroll position of the nearest scrollable ancestor (`findScrollContainer`, walks up from `container`),
   - scroll position of an optional inner scrollable list (`scrollerSelector`),
   - open/closed state of all `<details>` elements (keyed by `textContent`).
2. Run the render.
3. Restore `scrollTop` on the (recreated) elements and re-apply `<details>` states.

Applied to every re-rendering surface:
- `SettingsTab.display()` — replaced the old inline snapshot/restore (commit `5d5be2a` pattern) with the util;
- `PresetManagerModal.render()` — selector `.babylon-preset-list`;
- `FieldMapEditorModal.render()` — selector `.babylon-field-map-list`;
- `SyncReviewModal.render()` — walk-up scroller only;
- `AddFromListModal.renderEntries()` — preserves the `.babylon-list-container` list scroll while typing a filter.

### Also fixed (found from the same console dump)

**`badFieldKeys ['sourceId', 'provider']` noise** — `getRequestedFieldKeys()` (main.ts) fed the preset's internal identity fields into the GraphQL query, causing 2 failed requests per fetch. Now it skips `sourceId`/`provider` and derived registry fields with an empty `graphql` (`title_en/jp/ro/ru`, `originalTitle`).

### Note (not a bug)

Log line `notes: L=67 R=67 ★` looked suspicious but was real data: the AniList `notes` field actually contains `"67 v2"` vs local `67`. Sync correctly flagged and applied it.

### How to prevent recurrence

- Any modal that calls `contentEl.empty()` + rebuilds its body should wrap the render in `preserveReRenderState` (with a `scrollerSelector` if it has an inner scrollable list).
- Don't add fields to GraphQL `requestedFields` that have no `graphql` mapping or are internal identity keys.

## [fixed] Creating a second preset overwrites the first one

### Symptom

After creating one preset, creating another overwrote the existing one instead of adding a new card next to it.

### Root cause

The new `PresetManagerModal` used the preset **name** as the identity key for saving (`originalName`). A freshly created preset carried the same default name as the first one (e.g. `Main`), so on save the save logic found an existing row by that name and `Object.assign`-ed over it instead of pushing a new entry. Two different presets could never coexist.

### Solution

- Track whether the open editor is a brand-new preset with an explicit `isNew` flag in the edit state.
- On save: `push` when `isNew`; otherwise locate the row by `originalName` (only for edits of an existing preset) and update it.
- New presets start with an **empty** name (no more `Main` default) and duplicate names are rejected (live red-highlighted input + blocked save), which also removes the accidental "same name → overwrite" path.

## [fixed] Field-list scroll jumps in the Preset Editor on small interactions

### Symptom

In the new `PresetManagerModal`, toggling sync, changing the type, expanding format, moving or removing a field reset the field list's scroll position.

### Solution

The fix was already documented above (`src/utils/scroll.ts` → `preserveReRenderState`). The new manager now follows it: field-level interactions re-render **only** the inner field list (`.babylon-preset-list`) wrapped in `preserveReRenderState(scope, render, '.babylon-preset-list')` instead of rebuilding the entire editor body. The name/template inputs are kept stable so they also don't lose focus.

### How to prevent recurrence

Keep field rows and the "Fields" header in a stable container; any re-render triggered from inside a field row must target that container only and go through `preserveReRenderState`.
