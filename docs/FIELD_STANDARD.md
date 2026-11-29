# Field Standard

This page defines how Babylon names **frontmatter properties** and how a field is
described in code. It is the contract for every new provider, media type and
preset field. If a change touches a property name, update this file in the same
commit.

## 1. Three names for one value

A value can be addressed by three names, and they have different jobs:

| Layer | Where it lives | Changes when | Example |
|---|---|---|---|
| **API key** | `FieldDefinition.key` | almost never; it is the provider contract | `bannerImage` |
| **Property** | `FieldDefinition.property` → a fresh `PresetField.property` | when the note-facing standard is renamed | `banner` |
| **Stored property** | `preset.json` → `PresetField.property` | only when the user edits the preset | `banner`, or a custom name |

Rules:

- `key` is what providers fill in `MediaDetails`, what GraphQL queries request,
  what sync compares and what write-back sends. **Never rename a key to fix a
  property name.**
- `property` is only the default for a **new** preset. Existing `preset.json`
  files are not rewritten.
- Readers resolve the stored property first, then fall back to `key`
  (`readFormValue`, `resolveFrontmatterValue`, template aliases). This is why
  notes created before a rename keep working.
- When `property` is omitted, it falls back to `key`. Omit it when both names
  are identical; declare it when they differ.

## 2. Naming rules

1. **lowerCamelCase ASCII only**: `/^[a-z][a-zA-Z0-9]*$/`. No `snake_case`, no
   spaces, no dots (dots are reserved for advanced-score sub-paths).
2. **One concept, one name** across anime, movies, series and games. A personal
   score is always `score`; a wide image is always `banner`.
3. **Arrays are plural**: `genres`, `directors`, `languages`, `countries`,
   `platforms`. Collective nouns that are already plural in meaning may stay
   singular (`airingSchedule`, `stats`).
4. **Units are part of the name** when the type is a number and the unit is not
   obvious: `runtimeMinutes`, `playtimeHours`, `mainStoryHours`. Years stay
   `year`; calendar dates end with `Date` (`releaseDate`); event dates keep `At`
   (`startedAt`, `completedAt`, `updatedAt`).
5. **Personal fields keep one vocabulary**: `myStatus`, `score`, `progress`,
   `review`, `repeat`, `startedAt`, `completedAt`.
6. **Community ratings keep their source**: `averageScore` (AniList, 0–100),
   `imdbRating` (0–10), `rawgRating` (0–5), `metacritic` (0–100). A bare
   `rating` is never used for a provider average; `score` is always personal.
7. **Images**: `cover` is the portrait artwork, `banner` is the wide backdrop.
   A media type whose provider has no wide artwork does not define a `banner`
   field; the UI falls back to `cover` for display. Accepted legacy aliases when
   reading a note: `poster`, `thumbnail`, `image` for cover; `bannerImage`,
   `bannerUrl`, `banner_url` for banner.
8. **Provider identity is not a property of the work**: `sourceId` and
   `provider` are internal identity fields added to every preset; they are never
   requested from an API.
9. **`format` is the media format** (TV, movie, series, game). AniList's
   `type` (ANIME/MANGA) stays a separate, optional field; it is not a shared
   concept.
10. **Age ratings keep their system**: `rated` is the MPAA value from OMDb,
    `esrbRating` is the ESRB label from RAWG. They are not flattened into a
    generic `ageRating`, because the scales are not comparable.
11. **Provider spelling is kept when it is the source term**: AniList
    `favourites` stays British; RAWG `slug` stays `slug`. Do not "fix" these
    without a rename row and a read alias.

## 3. Shared properties

These names mean the same thing in every media type that uses them.

| Property | Type | Meaning |
|---|---|---|
| `title` | string | display title |
| `originalTitle` | string | native / original title |
| `year` | number | release year |
| `releaseDate` | date | full release date |
| `description` | string | synopsis |
| `cover` | string | portrait artwork URL |
| `banner` | string | wide artwork URL |
| `genres` | list | genre names |
| `studios` | list | production companies / studios |
| `siteUrl` | string | provider page |
| `website` | string | official website |
| `format` | string | media format |
| `myStatus` | string | personal tracking status |
| `score` | number | personal score |
| `progress` | number | personal progress |
| `review` | string | personal free-text review |
| `repeat` | number | rewatch / replay count |
| `startedAt` | date | personal start date |
| `completedAt` | date | personal finish date |
| `sourceId` | string | provider identity (internal) |
| `provider` | string | provider id (internal) |

## 4. Anime (`anime`, AniList)

| Property | API key | Type | Notes |
|---|---|---|---|
| `id` | `id` | number | AniList id |
| `malId` | `idMal` | number | MyAnimeList id |
| `title` | `title` | string | preferred title |
| `originalTitle` | `originalTitle` | string | |
| `titleEn` | `title_en` | string | English title |
| `titleJp` | `title_jp` | string | native title |
| `titleRo` | `title_ro` | string | romaji title |
| `titleRu` | `title_ru` | string | derived from synonyms |
| `siteUrl` | `siteUrl` | string | AniList page |
| `year` | `seasonYear` | number | |
| `season` | `season` | string | |
| `seasonInt` | `seasonNumber` | number | season number from AniList |
| `startDate` | `startDate` | date | airing start |
| `endDate` | `endDate` | date | airing end |
| `type` | `type` | string | AniList media type |
| `description` | `description` | string | |
| `cover` | `cover` | string | |
| `banner` | `bannerImage` | string | |
| `genres` | `genres` | list | |
| `synonyms` | `synonyms` | list | |
| `country` | `countryOfOrigin` | string | ISO country code |
| `averageScore` | `averageScore` | number | 0–100 |
| `meanScore` | `meanScore` | number | 0–100 |
| `popularity` | `popularity` | number | |
| `favourites` | `favourites` | number | |
| `trending` | `trending` | number | rank |
| `format` | `format` | string | TV, movie, OVA, … |
| `status` | `status` | string | provider status |
| `episodes` | `episodes` | number | |
| `runtimeMinutes` | `duration` | number | minutes per episode |
| `chapters` | `chapters` | number | manga |
| `volumes` | `volumes` | number | manga |
| `source` | `sourceMaterial` | string | source material |
| `hashtag` | `hashtag` | string | |
| `updatedAt` | `updatedAt` | number | provider timestamp |
| `isAdult` | `isAdult` | boolean | |
| `isLicensed` | `isLicensed` | boolean | |
| `tags` | `tags` | list | normalized names |
| `studios` | `studios` | list | main studios |
| `trailer` | `trailer` | object | advanced |
| `streamingEpisodes` | `streamingEpisodes` | list | advanced |
| `nextAiringEpisode` | `nextAiringEpisode` | object | advanced |
| `airingSchedule` | `airingSchedule` | list | advanced |
| `trends` | `trends` | list | advanced |
| `externalLinks` | `externalLinks` | list | advanced |
| `reviews` | `reviews` | list | advanced |
| `recommendations` | `recommendations` | list | advanced |
| `stats` | `stats` | object | advanced |
| `rankings` | `rankings` | list | advanced |
| `progress` | `progress` | number | personal |
| `score` | `score` | number | personal, 0–10 |
| `myStatus` | `status` | string | personal, AniList enum |
| `advancedScores` | `advancedScores` | object | expands to `aS_<sub>` |
| `startedAt` | `startedAt` | date | personal |
| `completedAt` | `completedAt` | date | personal |
| `review` | `notes` | string | personal; AniList key is `notes` |
| `repeat` | `repeat` | number | personal |
| `progressVolumes` | `progressVolumes` | number | personal |

## 5. Movies and series (`movie`, `series`, OMDb)

| Property | API key | Type | Notes |
|---|---|---|---|
| `title` | `title` | string | |
| `year` | `year` | number | |
| `cover` | `cover` | string | |
| `genres` | `genres` | list | |
| `description` | `description` | string | |
| `releaseDate` | `released` | date | |
| `rated` | `rated` | string | age rating (MPAA) |
| `directors` | `director` | list | |
| `writers` | `writer` | list | |
| `actors` | `actors` | list | |
| `languages` | `language` | list | |
| `countries` | `country` | list | |
| `awards` | `awards` | string | |
| `studios` | `studios` | list | replaces the old scalar `production` |
| `website` | `website` | string | official site |
| `boxOffice` | `boxOffice` | string | |
| `runtimeMinutes` | `runtime` | number | minutes |
| `seasons` | `seasons` | number | series |
| `imdbRating` | `imdbRating` | number | 0–10 |
| `imdbVotes` | `imdbVotes` | string | |
| `metacritic` | `metascore` | number | 0–100 |
| `ratingSources` | `ratings` | list | advanced; source/value rows |
| `myStatus` | `myStatus` | string | local |
| `score` | `score` | number | local |
| `progress` | `progress` | number | local |
| `review` | `review` | string | local |
| `startedAt` | `startedAt` | date | local |
| `completedAt` | `completedAt` | date | local |
| `repeat` | `repeat` | number | local |

The old `production` field was a string duplicate of `studios`; it is gone from
the field set. The OMDb provider still returns the raw `production` detail key,
so a manually added field with `apiKey: production` still resolves, but a fresh
preset uses the `studios` list.

OMDb has no wide artwork, so the video field set has **no `banner` field**. The
form header and the note body fall back to `cover`, and no empty `banner`
property is written. Anime and games expose a real wide image and therefore use
`banner`.

## 6. Games (`game`, RAWG + HowLongToBeat)

| Property | API key | Type | Notes |
|---|---|---|---|
| `id` | `id` | number | RAWG id |
| `slug` | `slug` | string | RAWG slug |
| `title` | `title` | string | |
| `originalTitle` | `originalTitle` | string | |
| `siteUrl` | `siteUrl` | string | RAWG page |
| `year` | `year` | number | |
| `releaseDate` | `released` | date | |
| `description` | `description` | string | |
| `cover` | `cover` | string | |
| `banner` | `banner` | string | falls back to cover |
| `genres` | `genres` | list | |
| `platforms` | `platforms` | list | available platforms |
| `developers` | `developers` | list | |
| `publishers` | `publishers` | list | |
| `tags` | `tags` | list | |
| `stores` | `stores` | list | |
| `website` | `website` | string | |
| `esrbRating` | `esrb_rating` | string | ESRB label |
| `rawgRating` | `rating` | number | 0–5 |
| `ratingsCount` | `ratings_count` | number | |
| `metacritic` | `metacritic` | number | 0–100 |
| `metacriticUrl` | `metacritic_url` | string | |
| `addedCount` | `added` | number | users who added the game |
| `playtimeHours` | `playtime` | number | average hours |
| `mainStoryHours` | `mainStoryTime` | number | HowLongToBeat |
| `mainExtraHours` | `mainExtraTime` | number | HowLongToBeat |
| `completionistHours` | `completionistTime` | number | HowLongToBeat |
| `howLongToBeatUrl` | `howLongToBeatUrl` | string | |
| `myStatus` | `myStatus` | string | local |
| `score` | `score` | number | local |
| `progress` | `progress` | number | local |
| `review` | `review` | string | local |
| `startedAt` | `startedAt` | date | local |
| `completedAt` | `completedAt` | date | local |
| `repeat` | `repeat` | number | replay count |
| `playedOn` | `platform` | string | platform the user played on |

## 7. Rename map

Old **default properties** and their replacements. The left column still works
as a read alias because it is also the API key, or because the image resolver
lists it. An old preset also keeps its own field entry, so it keeps resolving
even when the new field set no longer defines that key.

| Media type | Old property | New property |
|---|---|---|
| all | `bannerImage` | `banner` |
| anime | `idMal` | `malId` |
| anime | `title_en` | `titleEn` |
| anime | `title_jp` | `titleJp` |
| anime | `title_ro` | `titleRo` |
| anime | `title_ru` | `titleRu` |
| anime | `seasonInt` | `seasonNumber` |
| anime | `countryOfOrigin` | `country` |
| anime | `duration` | `runtimeMinutes` |
| anime | `source` | `sourceMaterial` |
| anime | `notes` | `review` |
| movie / series | `released` | `releaseDate` |
| movie / series | `director` | `directors` |
| movie / series | `writer` | `writers` |
| movie / series | `language` | `languages` |
| movie / series | `country` | `countries` |
| movie / series | `runtime` | `runtimeMinutes` |
| movie / series | `metascore` | `metacritic` |
| movie / series | `ratings` | `ratingSources` |
| movie / series | `production` | `studios` |
| game | `released` | `releaseDate` |
| game | `esrb_rating` | `esrbRating` |
| game | `rating` | `rawgRating` |
| game | `ratings_count` | `ratingsCount` |
| game | `metacritic_url` | `metacriticUrl` |
| game | `added` | `addedCount` |
| game | `playtime` | `playtimeHours` |
| game | `mainStoryTime` | `mainStoryHours` |
| game | `mainExtraTime` | `mainExtraHours` |
| game | `completionistTime` | `completionistHours` |
| game | `platform` | `playedOn` |

Existing `preset.json` files are intentionally not migrated. A field whose
stored property is still an old name keeps writing that name; only freshly
generated presets use the new one. Notes written before the rename remain
readable through the key fallback and the image aliases.

## 8. Adding or changing a field

1. Choose `key` = the provider key exactly as the API returns it. Do not
   translate or camelize it.
2. Check the shared table first. If the concept already exists, reuse the same
   property name.
3. Add `property` only when it differs from `key`; follow the rules in §2.
4. Fill `type`, `format`, `widget`, `rating`, `options`, `always`, `personal`
   and `advanced`. A new field without `always` or `personal` is not in a fresh
   preset until the user selects it.
5. Add a `labelKey` and both EN/RU strings in `src/i18n.ts`.
6. Run `npm test`. `tests/field-standard.test.ts` enforces camelCase,
   uniqueness and the documented renames; update it together with this page.
7. Update `docs/SPECIFICATION.md` if the registry contract changed, and add a
   `docs/CHANGELOG.md` entry for a user-visible rename.
8. If you rename a property, keep the old key as the read alias, add the row to
   §7, and do not rewrite user notes or existing presets.

## 9. Compatibility checklist for a rename

- [ ] `FieldDefinition.key` is unchanged.
- [ ] `property` holds the new name.
- [ ] A read path resolves the property, then the key
      (`readFormValue`, `resolveFrontmatterValue`, `renderPresetBody`).
- [ ] Image fields are in `BANNER_KEYS` / `COVER_KEYS`.
- [ ] Write-back still maps the key, not the property.
- [ ] A fresh preset writes the new name; an existing preset keeps the old one.
- [ ] Tests and this page are updated.
