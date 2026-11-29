# Babylon — HowLongToBeat Reference

> **Source:** https://howlongtobeat.com
> **Official API:** none
> **Status in Babylon:** best-effort enrichment, never required

---

## Why it is not a provider

HowLongToBeat does not publish an API. Babylon uses the site's token-gated
search endpoint as a completion-time enrichment inside the RAWG provider, not
as a registered `ContentProvider`:

```
rawg.fetchDetails(id)
  → RAWG details
  → hltb.fetchHltbTimes(title)   # optional, best-effort
  → mainStoryTime / mainExtraTime / completionistTime / howLongToBeatUrl
```

The enrichment switch is `settings.games.hltbEnabled` (Games tab).

---

## Lookup flow

1. `GET https://howlongtobeat.com/api/search/site/init?t=<ms>` → `{ token }`.
   The token encodes the client IP and User-Agent, so both requests must share
   the same agent.
2. `POST https://howlongtobeat.com/api/search/site` with the header
   `x-auth-token: <token>` and a `searchType: "games"` payload. An expired token
   answers **403**: Babylon fetches a fresh token once and retries.
3. Pick the closest title match (`pickBestHltbMatch`) and map the three
   standard buckets.

## Response fields consumed

| Field | Meaning |
|---|---|
| `game_id` | HLTB id, used to build `https://howlongtobeat.com/game/<id>` |
| `game_name` | Title, used for matching |
| `release_world` | Release year, available for disambiguation |
| `comp_main` | Main story |
| `comp_plus` | Main + extra |
| `comp_100` | Completionist |

Completion times arrive in **seconds** on the current endpoint (e.g. `97148`
→ `27.0` h). Babylon divides by 3600, but still tolerates hour values: no game
lasts over 1000 hours, so larger values are treated as seconds.

---

## Failure handling

- A short timeout (4.5 s) wraps the whole lookup.
- Any network, parsing or matching failure returns `null`; the note is still
  created with the RAWG data and the HLTB fields are simply absent.
- A weak title match (score below the threshold) is rejected, so an unrelated
  game is never attached.

**This endpoint is unofficial and its shape has changed several times.** Keep
the module isolated, cover the pure helpers with fixtures/tests, and never let
it block note creation.
