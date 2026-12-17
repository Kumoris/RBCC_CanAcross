# DiningProfile 2.0.0

The Node service stores one shared demo document in `backend/data/current-profile.json`. It is created on first save and replaced atomically. Clearing the profile deletes the document. No database, login or per-visitor isolation is provided. Run on a trusted demo machine with fictional data. Keep runtime files out of Git.

## Run

`npm run dev` and `npm run preview` automatically start the loopback service on a free port and proxy the profile and catalog routes under `/api/v1`. For a separate backend process, run `npm run dev:backend` (port 3010 by default), then `PROFILE_API_URL=http://127.0.0.1:3010 npm run dev` in another terminal. Use one writer per document.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/v1/profile` | Current document or JSON `null` if empty |
| PUT | `/api/v1/profile` | Full v2 document in `application/json`, up to 256 KiB. Returns the stored profile |
| DELETE | `/api/v1/profile` | Removes the current document and returns JSON `null` |

## Catalog API

The service loads the bundled prototype dataset under `backend/catalog_data`. Use `GET /api/v1/catalog/meta` to inspect the active counts, cuisines, districts and options. Use `POST /api/v1/catalog/dishes/query` and `POST /api/v1/catalog/venues/query` for paged results, then `POST /api/v1/catalog/dishes/{id}` or `POST /api/v1/catalog/venues/{id}` for details. The [client](../src/api/catalogApi.ts) defines the request and response fields. These requests do not write the profile.

The larger 14,201-venue dataset is external. To use it, provide its directory via `CATALOG_DATA_DIR` with both the full venue file and the corresponding inverted index and set `CATALOG_VENUE_SET=complete_all`.

## Contract for the team

[TypeScript types](../src/profile/guide.ts) are inferred from the [shared serializer](../src/profile/document.js). Use [vegetarian](examples/vegetarian.json), [halal](examples/halal.json) and [allergy](examples/allergy.json) for offline integration. The sample data is fictional. The version number refers to this document, independently of the CanAcross browser key.

| Field | Type and use |
| --- | --- |
| `schemaVersion`, `updatedAt` | String `2.0.0` and an ISO timestamp |
| `basicInfo` | `name`, two-letter `country` or empty, `avatar` as a bundled path or a small JPEG data URL, and `language` as `en` or `zh-CN` |
| `restaurantMatching` | String arrays `certifications`, `restrictions`, `porkDetails`, `seaDetails`, `vegAvoid`, `vegExtra`, `customRestrictions`, plus the `vegetarian` string, `allergens` entries with name and confirmed status, and an independent `allergensUnknown` boolean |
| `crossCulturalRecommendation` | String arrays `modes`, `familiar` and `flavors`, plus the `explore` boolean. Multiple modes and dishes can coexist |
| `answers` | Editable source of truth. `completed` lists the sections visited and completed. Arrays contain the selected CanAcross labels. Free text stays in `other` and `customFamiliar`. Optional fields include `religionTaboos`, `tasteIntensity`, `tasteFlavors` and `tasteSpiciness` |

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
