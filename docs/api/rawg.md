# Babylon — RAWG API Reference

> **Source:** https://api.rawg.io/docs
> **Base:** `https://api.rawg.io/api`
> **Auth:** API key as the `key` query parameter (free tier at rawg.io/apidocs)

---

## Endpoints used

| Purpose | Method | Path | Main params |
|---|---|---|---|
| Search | `GET` | `/games` | `search`, `page_size`, `key` |
| Details | `GET` | `/games/{id}` | `key` |

The numeric RAWG `id` is the stable identity Babylon stores as `sourceId`; the
`slug` builds the human-facing source URL (`https://rawg.io/games/<slug>`).

---

## Game object (detail fields we consume)

| Field | Type | Description |
|---|---|---|
| `id` | `number` | RAWG game id |
| `slug` | `string` | URL slug |
| `name` | `string` | Title |
| `name_original` | `string` | Original title |
| `description` | `string` | HTML description |
| `description_raw` | `string` | Plain-text description (preferred) |
| `released` | `string` | Release date, `YYYY-MM-DD` or empty |
| `background_image` | `string` | Cover image URL |
| `background_image_additional` | `string` | Wide banner/backdrop URL |
| `website` | `string` | Official site |
| `rating` | `number` | RAWG rating, **0–5** |
| `ratings_count` | `number` | Number of RAWG ratings |
| `metacritic` | `number` | Metacritic score, **0–100** |
| `metacritic_url` | `string` | Metacritic page |
| `playtime` | `number` | Average playtime in **hours** (Steam) |
| `added` | `number` | Users who added the game |
| `genres` | `[{ id, name, slug }]` | Genres |
| `platforms` | `[{ platform: { id, name, slug } }]` | Platforms |
| `developers` | `[{ id, name, slug }]` | Developers |
| `publishers` | `[{ id, name, slug }]` | Publishers |
| `tags` | `[{ id, name, slug }]` | Tags |
| `stores` | `[{ store: { id, name, slug } }]` | Stores |
| `esrb_rating` | `{ id, name, slug }` | ESRB rating |

Babylon flattens the nested arrays to plain name lists (`[{ platform: { name } }]`
→ `["PC", "PlayStation 4"]`). `banner` uses `background_image_additional`, and
falls back to `background_image` when the wide image is missing.

---

## Example requests

```http
GET https://api.rawg.io/api/games?key=KEY&search=grand%20theft%20auto&page_size=20
GET https://api.rawg.io/api/games/3498?key=KEY
```

---

## Important notes

1. **Two different scores.** `rating` is 0–5, `metacritic` is 0–100. The game
   field set keeps them in separate fields with matching rating widgets.
2. **`playtime` is not HowLongToBeat.** It is the average Steam playtime in
   hours; completion buckets come from the HLTB enrichment (see `hltb.md`).
3. **Images are hotlinked** from `media.rawg.io`; the note stores the URL, the
   vault does not download the file.
4. **Attribution.** The RAWG terms require a link back to the game page; the
   `siteUrl` field carries it.
5. **Rate limits** depend on the plan; search is a single request per query.
6. RAWG has no tracked user list in scope, so Babylon does not implement list
   sync or write-back for games.
