# DiningProfile 2.0.0

The Node service stores one shared demo document in `backend/data/current-profile.json` by default. It is created on first save and replaced atomically. Clearing the profile deletes the document. This document stays local even with the [Supabase catalog and published menu](../docs/supabase.md). There is no login or per-visitor isolation. Run on a trusted demo machine with fictional data. Keep runtime files out of Git.

## Run

`npm run dev` and `npm run preview` automatically start the loopback service on a free port and proxy the profile, interpretation and catalog routes under `/api/v1`. For a separate backend process, run `npm run dev:backend` (port 3010 by default), then `PROFILE_API_URL=http://127.0.0.1:3010 npm run dev` in another terminal. Use one writer per document. Set `PROFILE_FILE` to use a separate file during a demo or test.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/v1/profile` | Current document or JSON `null` if empty |
| PUT | `/api/v1/profile` | Full v2 document in `application/json`, up to 256 KiB. Returns the stored profile |
| DELETE | `/api/v1/profile` | Removes the current document and returns JSON `null` |
| POST | `/api/v1/dietary/interpret` | Returns one bilingual draft for review. Does not read or save the profile |

## Optional DeepSeek interpretation

Copy [`.env.example`](../.env.example) to the project root as `.env.local`. Put a key in `AI_API_KEY` on the server, enable `AI_ENABLED=true` and restart Node. Never put a key in a `VITE_` variable. An existing `DEEPSEEK_API_KEY` is accepted when `AI_API_KEY` is empty. Process variables override `.env.local`, which overrides `.env`. Set `AI_ENABLED=false` to disable provider use. Without an enabled provider and a key, manual entry and the local profile API continue to work.

The default model is `deepseek-flash` with thinking disabled. Change `AI_MODEL` to select a different model. `AI_BASE_URL` defaults to `https://api.deepseek.com`, and the server appends `/chat/completions`. Use a trusted HTTPS endpoint that supports Chat Completions and JSON mode. Loopback HTTP is available for fixtures with dummy credentials. The server asks for one JSON object, limits output to 4,096 tokens, rejects blank or incomplete replies and checks the [shared schema](../src/ai/contract.js). See [DeepSeek's API guide](https://api-docs.deepseek.com/), [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) and [JSON output](https://api-docs.deepseek.com/guides/json_mode/).

Send only these three fields as `application/json`. Use `dietary_requirements` or `allergens` for `inputType`, and `en`, `zh-CN` or `zh` for `locale`.

```json
{
  "text": "I am allergic to peanuts.",
  "locale": "en",
  "inputType": "dietary_requirements"
}
```

Each accepted analysis can incur provider charges. The server makes one attempt per request, stores no interpretation cache and keeps a rolling quota of 12 attempts per minute per server instance. `AI_TIMEOUT_MS` defaults to 15,000 ms and accepts integers from 1 to 60,000. The server aborts the provider request on disconnect. An already submitted request may still be billable.

The body limit is 8 KiB and trimmed text is limited to 1,000 Unicode code points. Extra fields, obvious identity or contact information and HTML tags are rejected. The privacy checks cannot reliably detect all personal data. Enter only fictional dietary text. Only the three request fields, system instructions, schema and vocabulary are sent to the provider. No model or endpoint can be selected by the caller.

Responses use `Cache-Control: no-store`. Invalid input returns 400, an excessive payload returns 413 and unsupported content types return 415. A 429 signals rate limiting. A 502 means the provider or its reply failed validation, 503 means unavailable configuration and 504 means timeout. The client can continue with manual entry. No upstream error text is returned.

Run `npm test -- backend/ai/dietaryParser.test.mjs` to exercise offline provider fixtures, cancellation, profile round trips and rejected requests. Tests inject `{ env, fetch }` as the third argument of `createProfileServer(file, catalogDir, options)`. No live key or model billing is required.

## Catalog API

The service loads the bundled prototype dataset under `backend/catalog_data`. Use `GET /api/v1/catalog/meta` to inspect the active counts, cuisines, districts and options. Use `POST /api/v1/catalog/dishes/query` and `POST /api/v1/catalog/venues/query` for paged results, then `POST /api/v1/catalog/dishes/{id}` or `POST /api/v1/catalog/venues/{id}` for details. The [client](../src/api/catalogApi.ts) defines the request and response fields. These requests do not write the profile.

`GET /api/v1/taste-of-home/catalog` returns a read-only projection of that same dataset. Each restaurant lists recipe IDs. Recipes and ingredient labels travel once per snapshot. The service caches only this public data, with gzip when available. Restart the backend after changing the source files. No profile, location, filtering or recommendation decisions enter this endpoint.

The [Taste adapter](../src/taste-of-home/guangzhou.ts) assigns each menu entry a branch-specific ID. It maps explicitly selected ingredient exclusions into the existing profile format. Conditions with no equivalent rule remain pending. The worker calls `checkEligibility` with the branch catalog. Standard recipe tags and possible ingredients stay distinct, and merchant verification must be collected separately.

The larger 14,201-venue dataset is external. To use it, provide its directory via `CATALOG_DATA_DIR` with both the full venue file and the corresponding inverted index and set `CATALOG_VENUE_SET=complete_all`.

## Contract for the team

[TypeScript types](../src/profile/guide.ts) are inferred from the [shared serializer](../src/profile/document.js). Use [vegetarian](examples/vegetarian.json), [halal](examples/halal.json) and [allergy](examples/allergy.json) for offline integration. The sample data is fictional. The version number refers to this document, independently of the CanAcross browser key.

| Field | Type and use |
| --- | --- |
| `schemaVersion`, `updatedAt` | String `2.0.0` and an ISO timestamp |
| `basicInfo` | `name`, two-letter `country` or empty, `avatar` as a bundled path or a small JPEG data URL, and `language` as `en` or `zh-CN` |
| `restaurantMatching` | String arrays `certifications`, `restrictions`, `porkDetails`, `seaDetails`, `vegAvoid`, `vegExtra`, `customRestrictions`, plus the `vegetarian` string, `allergens` entries with name and confirmed status, and an independent `allergensUnknown` boolean |
| `crossCulturalRecommendation` | String arrays `modes`, `familiar` and `flavors`, plus the `explore` boolean. Multiple modes and dishes can coexist |
| `answers` | Editable source of truth. `completed` lists the sections visited and completed. Arrays contain the selected CanAcross labels. Free text stays in `other`, `customAllergy` and `customFamiliar`. Optional fields include `religionTaboos`, `tasteIntensity`, `tasteFlavors` and `tasteSpiciness` |
| `answers.dietaryInterpretation`, `answers.allergyInterpretation` | Optional user-confirmed bilingual requirements linked to the exact original `other` or `customAllergy` text. Source changes invalidate the associated interpretation. Manual selections remain separate |
| `restaurantMatching.interpreted` | Derived requirements from both confirmed sources. A caller cannot override this field by sending derived data in a PUT |

Read the two derived objects for matching and ranking. To update a preference, change `answers` in the full document and PUT it. The server re-derives the matching and recommendation objects and drops inactive detail fields. Only the final dietary requirements are shared. The adapter omits the guide's faith, other faith, location search and search query fields. Use synthetic text even in free-form answers.

The guide uses Chinese values even when Settings is displayed in English. Empty values indicate missing selections. A known allergy and uncertainty can both be present. The [matching engine](../docs/matching-engine.md) checks mock venue and kitchen evidence after loading the document. Temporary cuisine filters belong to the matching call and are omitted from saved v2 profiles.

## Example

To read a saved profile from the same origin in the browser, a teammate can use the following code.

```js
const response = await fetch('/api/v1/profile')
if (!response.ok) throw new Error('Profile API unavailable')
const profile = await response.json()
if (profile) {
  const { restaurantMatching, crossCulturalRecommendation } = profile
  // Check requirements before ranking the remaining dishes.
}
```

The four original demo users are independent read-only fixtures. Switching to one never overwrites the shared document. A failed save keeps the local edit and displays a retry control. Successful saves are shared by everyone using this demo server. Concurrent edits are last-write-wins.
