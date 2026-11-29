# AGENTS.md — Babylon

## What this is

An Obsidian plugin that builds a media library inside the vault: search a
provider, create a note from a template or preset, keep metadata in sync.
Currently AniList only.

## Commands

| Task | Command |
|---|---|
| dev build (watch) | `npm run dev` |
| production build | `npm run build` — typecheck plus esbuild |
| lint | `npm run lint` |
| deploy to a vault | `npm run deploy` |
| bump version | `npm run version` |

`main.js` is a build artifact. Never edit it; change `src/` and rebuild.

## Layout

```text
src/
  main.ts        plugin entry, command registration
  types.ts       shared types: MediaType, ProviderId, SearchResult, MediaDetails
  providers/     one module per source, registered in a registry
  services/      note creation, sync, request handling
  sync/          AniList -> vault sync, field mapping, batching
  presets/       preset model and storage
  fields/        custom field definitions
  settings/      settings tab
  ui/            modals, pickers, previews
  i18n.ts        EN and RU strings
  constants.ts   ids, defaults
docs/            specification, roadmap, changelog, API notes
```

## Rules

- TypeScript strict; no `any` without a comment saying why.
- All code, comments and identifiers in English. UI strings go through `i18n.ts`.
- A new provider implements the existing provider interface and registers itself;
  it does not special-case the UI.
- Every field has a stable API `key` and, when the note-facing name differs, a
  `property`; follow `docs/FIELD_STANDARD.md`. New properties are lowerCamelCase,
  shared across media types, and documented there before they ship.
- Sync never rewrites a note wholesale: frontmatter updates preserve quoting,
  arrays and comments.
- No new dependency without asking.
- Conventional commits. Keep `docs/CHANGELOG.md` updated for user-visible
  changes.

## UI and design

All settings, modals, and `styles.css` follow the `obsidian-native-ui` skill:
`.opencode/skills/obsidian-native-ui/SKILL.md`. Load it before any UI or CSS
work; it is the design contract, not a suggestion.

- Never call `this.display()` from a change or click handler. Update the
  affected container (or its class) instead.
- No emojis or Unicode symbols as signifiers. Icons come from Lucide through
  `setIcon()`; brand marks that Lucide lacks are the only exception.
- Every raw `<button>` gets `type="button"`. Interactive actions are buttons,
  not anchors with `href="#"`.
- No hardcoded colours. Every rule consumes `--babylon-*` tokens defined on
  `.babylon-scope`; raw Obsidian colour variables belong only in that block.
- Accordion headers expose `aria-expanded` and keyboard activation, and fold
  through a class instead of destroying their contents.
- Check the result with `npm run build` and `npm run lint`.

## Docs

`docs/` is the only place for explanations: `SPECIFICATION.md`, `ROADMAP.md`,
`CHANGELOG.md`, `FIELD_STANDARD.md`, `api/anilist.md`, `TEMPLATE.md`,
`BUGLOG.md`. When behaviour changes, update the file that owns it in the same
commit. The old `.opencode/AGENTS.md` is archived under `docs/archive/` and is
not an instruction.

## Vault context

The owner keeps product notes in an Obsidian vault. The vault is the source for
*what* and *why*; this repository is the source for *how*.

| Read | Path (relative to `$HOME`) |
|---|---|
| Intent, scope, current state | `Documents/Obsidian/kernel.v02/06 - Projects/203_BABYLON-PLUGIN/Description.md` |
| Owner's ideas and open questions | `Documents/Obsidian/kernel.v02/06 - Projects/203_BABYLON-PLUGIN/Ideas.md` |
| Work log | `Documents/Obsidian/kernel.v02/06 - Projects/203_BABYLON-PLUGIN/Sessions.md` |

- At the start of a session read `Description.md` and the last two entries of
  `Sessions.md`.
- `Ideas.md` is read-only. Never rewrite or reorder it.
- At the end of a session append one entry to `Sessions.md` before its
  `## Related` section: `## YYYY-MM-DD — title`, then `Done`, `Decided`, `Next`,
  one line each, in Russian, short.
- Do not edit anything else in the vault. `docs/` there is a symlink back here.
